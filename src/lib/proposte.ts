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
