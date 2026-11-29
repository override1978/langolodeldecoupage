// Proposta di titolo e descrizione per un lavoro, a partire dalla foto (Claude, API Anthropic).
// La chiave sta nel secret ANTHROPIC_API_KEY del Worker (in locale: .dev.vars). Senza chiave la funzione è spenta.

import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import * as z from 'zod/v4';
// istruzioni condivise con scripts/proponi-titoli.mjs: stesso testo per sito e script
import { ISTRUZIONI, richiesta } from './proposte-istruzioni.mjs';

const Proposta = z.object({
  titolo: z.string().describe('Titolo breve in italiano, 2-6 parole, solo la prima lettera maiuscola'),
  descrizione: z.string().describe('Una o due frasi in italiano che descrivono il lavoro'),
});
export type Proposta = z.infer<typeof Proposta>;

let client: Anthropic | undefined;

function inBase64(dati: ArrayBuffer): string {
  const byte = new Uint8Array(dati);
  let bin = '';
  for (let i = 0; i < byte.length; i += 0x8000) bin += String.fromCharCode(...byte.subarray(i, i + 0x8000));
  return btoa(bin);
}

export async function proponiTesti(
  apiKey: string,
  foto: { dati: ArrayBuffer; tipo: 'image/webp' | 'image/jpeg' },
  contesto: { categoria: string; titoliEsistenti: string[] },
): Promise<Proposta> {
  client ??= new Anthropic({ apiKey, maxRetries: 1, timeout: 45_000 });

  const risposta = await client.beta.messages.parse({
    model: 'claude-opus-5-5',
    max_tokens: 4096,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default', // se il modello rifiuta, l'API riprova da sola con un altro modello
    output_config: { effort: 'low', format: betaZodOutputFormat(Proposta) },
    system: ISTRUZIONI,
    messages: [{
      role: 'user',
      content: [
        { type: 'image', source: { type: 'base64', media_type: foto.tipo, data: inBase64(foto.dati) } },
        { type: 'text', text: richiesta(contesto.categoria, contesto.titoliEsistenti) },
      ],
    }],
  });

  if (risposta.stop_reason === 'refusal') throw new Error('rifiuto');
  const p = risposta.parsed_output;
  if (!p) throw new Error('risposta non valida');
  return {
    titolo: p.titolo.trim().replace(/^["«“]|["»”.]$/g, '').slice(0, 120),
    descrizione: p.descrizione.trim().slice(0, 1000),
  };
}

// --- Testi delle categorie (solo testo: nome, titoli e descrizioni dei lavori, testo attuale)

const ISTRUZIONI_CATEGORIA = `Scrivi testi brevi per il portfolio online di Maria Carla, che realizza lavori di decoupage fatti a mano. Il sito è in italiano, il tono è semplice, caldo e personale, mai pubblicitario: niente punti esclamativi, niente superlativi, niente parole come "unico", "esclusivo", "imperdibile".

Ti viene indicato che cosa scrivere:
- "descrizione": una sola riga (al massimo 110 caratteri) che dice che cosa si trova nella categoria, guardando i lavori elencati. Esempio del tono giusto: "Vasi in vetro e ceramica con fiori, paesaggi e motivi etnici."
- "primo-piano": il messaggio della fascia in evidenza nella Home (al massimo 140 caratteri), che invita a guardare la categoria in questo periodo. Può parlare in prima persona come Maria Carla. Se nell'elenco ci sono lavori disponibili, puoi dire che alcuni si possono avere.

Descrivi solo ciò che risulta dai titoli e dalle descrizioni dei lavori: non inventare materiali, prezzi o tempi. Se c'è un testo attuale, tienine lo spirito e miglioralo.`;

const TestoCategoria = z.object({ testo: z.string() });

export async function proponiTestoCategoria(
  apiKey: string,
  tipo: 'descrizione' | 'primo-piano',
  c: { nome: string; attuale: string | null; lavori: { titolo: string | null; descrizione: string | null; disponibile: boolean }[]; fino?: string },
): Promise<string> {
  client ??= new Anthropic({ apiKey, maxRetries: 1, timeout: 45_000 });
  const lavori = c.lavori.slice(0, 60).map((l) => `- ${l.titolo ?? 'senza titolo'}${l.disponibile ? ' (disponibile)' : ''}${l.descrizione ? `: ${l.descrizione}` : ''}`).join('\n');
  const testo = [
    `Da scrivere: ${tipo}`,
    `Categoria: ${c.nome}`,
    c.fino ? `In primo piano fino al: ${c.fino}` : null,
    `Oggi è il ${new Date().toISOString().slice(0, 10)}.`,
    `Testo attuale: ${c.attuale || '(nessuno)'}`,
    `Lavori della categoria:\n${lavori || '(nessuno)'}`,
  ].filter(Boolean).join('\n\n');

  const r = await client.beta.messages.parse({
    model: 'claude-opus-5-5',
    max_tokens: 4096,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'low', format: betaZodOutputFormat(TestoCategoria) },
    system: ISTRUZIONI_CATEGORIA,
    messages: [{ role: 'user', content: testo }],
  });
  if (r.stop_reason === 'refusal' || !r.parsed_output) throw new Error('proposta non riuscita');
  return r.parsed_output.testo.trim().replace(/^["«“]|["»”]$/g, '').slice(0, tipo === 'descrizione' ? 200 : 200);
}

// --- Testi del sito (Home, Chi sono): stessa voce di Maria Carla, solo fatti già presenti

const ISTRUZIONI_TESTO_SITO = `Riscrivi un testo del sito di Maria Carla Vallino, che realizza lavori di decoupage fatti a mano nella mansarda di casa a Saluggia. Scrivi in italiano, in prima persona come Maria Carla, dando del tu a chi legge. Il tono è semplice, caldo e personale, mai pubblicitario: niente punti esclamativi, niente superlativi, niente parole come "unico", "esclusivo", "imperdibile".

Usa solo i fatti che compaiono nel testo attuale e negli altri testi del sito che ti vengono dati (per esempio che è infermiera, che il laboratorio è in mansarda, i materiali, i gatti). Non inventare date, premi, corsi, numeri o altri fatti nuovi. Tieni lo spirito e le espressioni personali del testo attuale (anche le battute), migliorandone la scorrevolezza. Rispetta la lunghezza massima indicata. Se ti viene chiesto un elenco, rispondi con voci brevi separate da virgola.`;

export async function proponiTestoSito(
  apiKey: string,
  campo: { sezione: string; etichetta: string; tipo: string; max: number; attuale: string },
  altri: { etichetta: string; testo: string }[],
): Promise<string> {
  client ??= new Anthropic({ apiKey, maxRetries: 1, timeout: 45_000 });
  const contesto = altri.map((a) => `- ${a.etichetta}: ${a.testo}`).join('\n');
  const r = await client.beta.messages.parse({
    model: 'claude-opus-5-5',
    max_tokens: 4096,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'low', format: betaZodOutputFormat(TestoCategoria) },
    system: ISTRUZIONI_TESTO_SITO,
    messages: [{
      role: 'user',
      content: `Testo da riscrivere: ${campo.sezione} – ${campo.etichetta}\nTipo: ${campo.tipo === 'elenco' ? 'elenco di voci separate da virgola' : campo.tipo === 'riga' ? 'una sola frase breve' : 'una o poche frasi'}\nLunghezza massima: ${campo.max} caratteri\n\nTesto attuale:\n${campo.attuale || '(vuoto)'}\n\nAltri testi del sito, per contesto e per i fatti:\n${contesto}`,
    }],
  });
  if (r.stop_reason === 'refusal' || !r.parsed_output) throw new Error('proposta non riuscita');
  return r.parsed_output.testo.trim().replace(/^["«“]|["»”]$/g, '').slice(0, campo.max);
}
