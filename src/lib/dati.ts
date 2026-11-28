// Accesso ai dati. Oggi legge i dati di prova; domani D1 / API (stesse firme).

import { categorie, foto } from '../data/prova';
import type { Categoria, CategoriaConCopertina, Foto, Disponibilita } from './tipi';

const piuRecentiPrima = (a: Foto, b: Foto) => b.pubblicataIl.localeCompare(a.pubblicataIl);

/** Data di oggi in Italia, AAAA-MM-GG. Con il sito statico vale il giorno della build:
 *  quando Home sarà generata dal Worker, il primo piano scadrà da solo il giorno giusto. */
function oggi(): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Rome' }).format(new Date());
}

function eInPrimoPiano(c: Categoria, giorno = oggi()): boolean {
  return !!c.primoPianoFino && c.primoPianoFino >= giorno;
}

/** Categorie visibili: quella in primo piano per prima, poi l'ordine scelto in gestione. */
export function getCategorie(): CategoriaConCopertina[] {
  const giorno = oggi();
  return categorie
    .filter((c) => c.visibile)
    .map((c) => {
      const sue = foto.filter((f) => f.categoriaId === c.id).sort(piuRecentiPrima);
      const copertina = sue.find((f) => f.id === c.copertinaFotoId) ?? sue[0];
      return { ...c, copertina, numeroFoto: sue.length, inPrimoPiano: eInPrimoPiano(c, giorno) };
    })
    .sort((a, b) => Number(b.inPrimoPiano) - Number(a.inPrimoPiano) || a.ordine - b.ordine);
}

export function getCategoriaInPrimoPiano(): CategoriaConCopertina | undefined {
  return getCategorie().find((c) => c.inPrimoPiano);
}

export function getCategoria(slug: string) {
  return getCategorie().find((c) => c.slug === slug);
}

export function getFotoCategoria(categoriaId: string): Foto[] {
  return foto.filter((f) => f.categoriaId === categoriaId).sort((a, b) => a.ordine - b.ordine || piuRecentiPrima(a, b));
}

export function getFoto(slugCat: string, slugFoto: string): Foto | undefined {
  const cat = categorie.find((c) => c.slug === slugCat);
  return cat ? foto.find((f) => f.categoriaId === cat.id && f.slug === slugFoto) : undefined;
}

export function getRecenti(n = 4): Foto[] {
  const visibili = new Set(getCategorie().map((c) => c.id));
  return foto.filter((f) => visibili.has(f.categoriaId)).sort(piuRecentiPrima).slice(0, n);
}

/** Foto del collage in Home: se c'è una categoria in primo piano, le sue (prima quelle in evidenza). */
export function getInEvidenza(n = 3): Foto[] {
  const primoPiano = getCategoriaInPrimoPiano();
  const base = primoPiano ? foto.filter((f) => f.categoriaId === primoPiano.id) : foto;
  const ordinate = [...base].sort((a, b) => Number(b.inEvidenza) - Number(a.inEvidenza) || piuRecentiPrima(a, b));
  const scelte = primoPiano ? ordinate : ordinate.filter((f) => f.inEvidenza);
  return (scelte.length >= n ? scelte : [...scelte, ...getRecenti(n + scelte.length).filter((f) => !scelte.includes(f))]).slice(0, n);
}

export function nomeCategoria(categoriaId: string): string {
  return categorie.find((c) => c.id === categoriaId)?.nome ?? '';
}

export function slugCategoria(categoriaId: string): string {
  return categorie.find((c) => c.id === categoriaId)?.slug ?? '';
}

/** Indirizzo della pagina di una foto: /lavori/{categoria}/{foto} */
export function urlFoto(f: Foto): string {
  return `/lavori/${slugCategoria(f.categoriaId)}/${f.slug}`;
}

/** Testo alternativo: il titolo, altrimenti "[categoria] – lavoro di decoupage". */
export function altFoto(f: Foto): string {
  return f.titolo?.trim() || `${nomeCategoria(f.categoriaId)} – lavoro di decoupage`;
}

export function titoloFoto(f: Foto): string {
  return f.titolo?.trim() || `${nomeCategoria(f.categoriaId)}, lavoro di decoupage`;
}

export const etichettaDisponibilita: Record<Disponibilita, string> = {
  'disponibile': 'Disponibile',
  'su-richiesta': 'Su richiesta',
};
