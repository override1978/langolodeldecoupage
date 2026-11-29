// Testi del sito modificabili dalla Gestione. Il valore salvato in D1 (tabella testi) vince sul predefinito.
// Per aggiungere un testo: una voce qui, poi usarla nella pagina con t('chiave').

import type { D1Database } from '@cloudflare/workers-types';
import { urlImmagine } from './dati';

export type TipoTesto = 'riga' | 'paragrafo' | 'elenco';

export interface DefinizioneTesto {
  chiave: string;
  sezione: string;     // gruppo nella pagina "Testi" della Gestione
  etichetta: string;
  tipo: TipoTesto;     // riga = una frase; paragrafo = più frasi; elenco = voci separate da virgola
  max: number;
  predefinito: string;
}

export const TESTI: DefinizioneTesto[] = [
  { chiave: 'home.occhiello', sezione: 'Home · apertura', etichetta: 'Scritta piccola sopra il titolo', tipo: 'riga', max: 40, predefinito: 'Il mio pensiero' },
  { chiave: 'home.titolo', sezione: 'Home · apertura', etichetta: 'Titolo grande', tipo: 'riga', max: 70, predefinito: 'Immaginare, creare, condividere.' },
  { chiave: 'home.sottotitolo', sezione: 'Home · apertura', etichetta: 'Frase sotto il titolo', tipo: 'paragrafo', max: 200, predefinito: 'Vasi, piatti, tegole e quadri decorati a mano nella mia mansarda, con carta, stucco e colori.' },

  { chiave: 'me.titolo', sezione: 'Home · Qualcosa su di me', etichetta: 'Titolo', tipo: 'riga', max: 70, predefinito: 'Benvenuta, o benvenuto, sul mio sito.' },
  { chiave: 'me.testo', sezione: 'Home · Qualcosa su di me', etichetta: 'Testo', tipo: 'paragrafo', max: 400, predefinito: 'Sono Maria Carla. Se vuoi sapere qualcosa in più su di me e su come è nata la mia passione, questa pagina è per te.' },

  { chiave: 'contatti.titolo', sezione: 'Home · Contattami', etichetta: 'Titolo', tipo: 'riga', max: 40, predefinito: 'Contattami' },
  { chiave: 'contatti.testo', sezione: 'Home · Contattami', etichetta: 'Frase accanto al modulo', tipo: 'paragrafo', max: 300, predefinito: 'Se hai piacere di scrivermi per confrontarti su idee e lavori, o semplicemente per parlare di decoupage, compila il modulo: ti risponderò con molto piacere.' },

  { chiave: 'chisono.apertura', sezione: 'Chi sono · apertura', etichetta: 'Frase di apertura', tipo: 'paragrafo', max: 400, predefinito: "Benvenuta, o benvenuto. Sono Maria Carla Vallino, un'infermiera professionale che a un certo punto è stata folgorata da questo creativo e stimolante hobby." },
  { chiave: 'chisono.lab.titolo', sezione: 'Chi sono · primo riquadro', etichetta: 'Titolo', tipo: 'riga', max: 60, predefinito: 'Il mio laboratorio in mansarda' },
  { chiave: 'chisono.lab.testo', sezione: 'Chi sono · primo riquadro', etichetta: 'Testo', tipo: 'paragrafo', max: 600, predefinito: "Da allora la mansarda di casa, all'inizio condivisa con mio marito, è diventata il mio laboratorio: qui sperimento nuove idee e do libero sfogo alla creatività." },
  { chiave: 'chisono.pensiero.titolo', sezione: 'Chi sono · secondo riquadro', etichetta: 'Titolo', tipo: 'riga', max: 60, predefinito: 'Immaginare, creare, condividere' },
  { chiave: 'chisono.pensiero.testo', sezione: 'Chi sono · secondo riquadro', etichetta: 'Testo', tipo: 'paragrafo', max: 600, predefinito: "È quello che c'è dietro questo sito. Qui trovi i miei lavori: spero che ti piacciano. Se vuoi condividere pareri e idee, scrivimi." },
  { chiave: 'chisono.materiali.titolo', sezione: 'Chi sono · terzo riquadro', etichetta: 'Titolo', tipo: 'riga', max: 60, predefinito: 'Con cosa lavoro' },
  { chiave: 'chisono.materiali.testo', sezione: 'Chi sono · terzo riquadro', etichetta: 'Testo', tipo: 'paragrafo', max: 600, predefinito: 'Tra stucco, malta, pennelli, carta e colori, anche i gatti hanno rischiato di essere decoupageati 🙂' },
  { chiave: 'chisono.materiali.elenco', sezione: 'Chi sono · terzo riquadro', etichetta: 'Materiali (separati da virgola)', tipo: 'elenco', max: 200, predefinito: 'Stucco, Malta, Pennelli, Carta, Colori' },
  { chiave: 'chisono.invito.titolo', sezione: 'Chi sono · invito finale', etichetta: 'Titolo', tipo: 'riga', max: 60, predefinito: "Ti va di dare un'occhiata?" },
  { chiave: 'chisono.invito.testo', sezione: 'Chi sono · invito finale', etichetta: 'Testo', tipo: 'paragrafo', max: 300, predefinito: 'Sfoglia i miei lavori per categoria e, se qualcosa ti incuriosisce, scrivimi.' },
];

export const RITRATTO_PREDEFINITO = { url: '/immagini/maria-carla.webp', larghezza: 451, altezza: 429 };

const PER_CHIAVE = new Map(TESTI.map((d) => [d.chiave, d]));
export const definizione = (chiave: string) => PER_CHIAVE.get(chiave);

export interface TestiSito {
  t: (chiave: string) => string;
  elenco: (chiave: string) => string[];
  ritratto: { url: string; larghezza: number; altezza: number };
  personalizzati: Set<string>; // chiavi cambiate rispetto al predefinito
}

/** Legge tutti i testi (una sola query). In caso di errore usa i predefiniti: il sito non si rompe. */
export async function leggiTesti(db: D1Database): Promise<TestiSito> {
  const salvati = new Map<string, string>();
  try {
    const { results } = await db.prepare('SELECT chiave, valore FROM testi').all<{ chiave: string; valore: string }>();
    for (const r of results) salvati.set(r.chiave, r.valore);
  } catch { /* tabella non ancora creata: predefiniti */ }

  const t = (chiave: string) => salvati.get(chiave) ?? PER_CHIAVE.get(chiave)?.predefinito ?? '';
  let ritratto = RITRATTO_PREDEFINITO;
  try {
    const r = JSON.parse(salvati.get('ritratto') ?? 'null');
    if (r?.chiave) ritratto = { url: urlImmagine(r.chiave), larghezza: r.larghezza, altezza: r.altezza };
  } catch { /* predefinito */ }
  return {
    t,
    elenco: (chiave) => t(chiave).split(',').map((s) => s.trim()).filter(Boolean),
    ritratto,
    personalizzati: new Set([...salvati.keys()].filter((k) => k !== 'ritratto')),
  };
}

/** Salva i testi cambiati. Un testo uguale al predefinito (o vuoto) torna al predefinito. */
export async function salvaTesti(db: D1Database, valori: Record<string, string>): Promise<void> {
  const ora = new Date().toISOString();
  const istruzioni = [];
  for (const [chiave, grezzo] of Object.entries(valori)) {
    const d = PER_CHIAVE.get(chiave);
    if (!d) continue;
    const valore = (d.tipo === 'paragrafo' ? grezzo.replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n') : grezzo.replace(/\s+/g, ' ')).trim().slice(0, d.max);
    istruzioni.push(!valore || valore === d.predefinito
      ? db.prepare('DELETE FROM testi WHERE chiave = ?').bind(chiave)
      : db.prepare('INSERT INTO testi (chiave, valore, aggiornato_il) VALUES (?, ?, ?) ON CONFLICT (chiave) DO UPDATE SET valore = excluded.valore, aggiornato_il = excluded.aggiornato_il').bind(chiave, valore, ora));
  }
  if (istruzioni.length) await db.batch(istruzioni);
}
