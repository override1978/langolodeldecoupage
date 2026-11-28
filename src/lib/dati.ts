// Accesso ai dati. Oggi legge i dati di prova; domani D1 / API (stesse firme).

import { categorie, foto } from '../data/prova';
import type { CategoriaConCopertina, Foto } from './tipi';

const piuRecentiPrima = (a: Foto, b: Foto) => b.pubblicataIl.localeCompare(a.pubblicataIl);

export function getCategorie(): CategoriaConCopertina[] {
  return categorie
    .filter((c) => c.visibile)
    .sort((a, b) => a.ordine - b.ordine)
    .map((c) => {
      const sue = foto.filter((f) => f.categoriaId === c.id).sort(piuRecentiPrima);
      const copertina = sue.find((f) => f.id === c.copertinaFotoId) ?? sue[0];
      return { ...c, copertina, numeroFoto: sue.length };
    });
}

export function getCategoria(slug: string) {
  return getCategorie().find((c) => c.slug === slug);
}

export function getFotoCategoria(categoriaId: string): Foto[] {
  return foto.filter((f) => f.categoriaId === categoriaId).sort((a, b) => a.ordine - b.ordine || piuRecentiPrima(a, b));
}

export function getRecenti(n = 4): Foto[] {
  const visibili = new Set(getCategorie().map((c) => c.id));
  return foto.filter((f) => visibili.has(f.categoriaId)).sort(piuRecentiPrima).slice(0, n);
}

export function getInEvidenza(n = 3): Foto[] {
  const scelte = foto.filter((f) => f.inEvidenza).sort(piuRecentiPrima);
  return (scelte.length >= n ? scelte : [...scelte, ...getRecenti(n + scelte.length)]).slice(0, n);
}

export function nomeCategoria(categoriaId: string): string {
  return categorie.find((c) => c.id === categoriaId)?.nome ?? '';
}

export function slugCategoria(categoriaId: string): string {
  return categorie.find((c) => c.id === categoriaId)?.slug ?? '';
}

/** Testo alternativo: il titolo, altrimenti "[categoria] – lavoro di decoupage". */
export function altFoto(f: Foto): string {
  return f.titolo?.trim() || `${nomeCategoria(f.categoriaId)} – lavoro di decoupage`;
}
