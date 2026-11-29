// Dati strutturati (JSON-LD, schema.org) per i motori di ricerca.
// Ogni pagina ne inserisce uno nel <head> con <script type="application/ld+json" slot="head" set:html={...} />.

import { sito } from '../config';

const abs = (percorso: string, base: URL) => new URL(percorso, base).href;

/** Maria Carla: stessa identità (@id) su tutte le pagine, così Google collega lavori, sito e Chi sono. */
export function persona(base: URL, ritratto?: string) {
  return {
    '@type': 'Person',
    '@id': abs('/chi-sono#maria-carla', base),
    name: sito.autrice,
    url: abs('/chi-sono', base),
    ...(ritratto ? { image: abs(ritratto, base) } : {}),
    knowsAbout: 'Decoupage',
    address: { '@type': 'PostalAddress', addressLocality: 'Saluggia', addressRegion: 'VC', addressCountry: 'IT' },
    ...(sito.facebookUrl ? { sameAs: [sito.facebookUrl] } : {}),
  };
}

export function sitoWeb(base: URL) {
  return {
    '@type': 'WebSite',
    '@id': abs('/#sito', base),
    name: sito.nome,
    url: abs('/', base),
    inLanguage: 'it-IT',
    author: { '@id': abs('/chi-sono#maria-carla', base) },
  };
}

/** Briciole di pane: Home › Categoria › Lavoro */
export function briciole(base: URL, passi: { nome: string; percorso: string }[]) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: passi.map((p, i) => ({ '@type': 'ListItem', position: i + 1, name: p.nome, item: abs(p.percorso, base) })),
  };
}

export function opera(base: URL, o: { nome: string; descrizione?: string; percorso: string; immagini: string[]; categoria: string; pubblicata: string }) {
  return {
    '@type': 'VisualArtwork',
    name: o.nome,
    ...(o.descrizione ? { description: o.descrizione } : {}),
    url: abs(o.percorso, base),
    image: o.immagini.filter((i) => !i.endsWith('.svg')).map((i) => abs(i, base)),
    artform: 'Decoupage',
    artMedium: 'Decoupage fatto a mano',
    genre: o.categoria,
    creator: { '@id': abs('/chi-sono#maria-carla', base) },
    dateCreated: o.pubblicata.slice(0, 10),
    inLanguage: 'it-IT',
  };
}

/** Più oggetti nella stessa pagina: un unico blocco con @graph.
 *  "<" diventa \u003c: un testo con "</script>" (es. in una descrizione) non può chiudere il blocco. */
export const grafo = (...nodi: object[]) =>
  JSON.stringify({ '@context': 'https://schema.org', '@graph': nodi }).replace(/</g, '\\u003c');
