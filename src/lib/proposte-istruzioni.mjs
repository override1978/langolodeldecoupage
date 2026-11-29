// Istruzioni per Claude: proposta di titolo e descrizione di un lavoro.
// Usate dal sito (src/lib/proposte.ts) e dallo script scripts/proponi-titoli.mjs.

export const ISTRUZIONI = `Scrivi titoli e brevi descrizioni per il portfolio online di Maria Carla, che realizza lavori di decoupage fatti a mano (vasi, piatti, tegole, quadri, maschere, centrotavola, decorazioni natalizie). Il sito è in italiano e lo leggono persone curiose di vedere i suoi lavori.

Per il titolo:
- 2-6 parole, solo la prima lettera maiuscola, senza punto finale né virgolette.
- Nomina l'oggetto e ciò che lo distingue a colpo d'occhio: soggetto del decoro, colori, stile. Esempi del tono giusto: "Vaso con rose blu", "Tegola con casetta innevata", "Piatto con girasoli".
- Deve distinguersi dagli altri titoli già presenti nella categoria, che ti vengono elencati: se l'oggetto è simile a uno di questi, scegli un dettaglio diverso.

Per la descrizione:
- Una o due frasi semplici e calde, senza toni da pubblicità e senza punti esclamativi.
- Descrivi solo ciò che si vede nella foto. Non inventare misure, prezzi, materiali o tecniche che non sono visibili; se un dettaglio è incerto, lascialo fuori.
- Non ripetere il titolo parola per parola e non cominciare con "Questo".`;

/** Testo della richiesta: categoria e titoli già presenti, per evitare doppioni. */
export function richiesta(categoria, titoliEsistenti) {
  const elenco = titoliEsistenti.length ? titoliEsistenti.map((t) => `- ${t}`).join('\n') : '(nessuno)';
  return `Categoria: ${categoria}\n\nTitoli già presenti in questa categoria:\n${elenco}\n\nProponi titolo e descrizione per il lavoro nella foto.`;
}
