// Accesso ai dati su D1. Uso nelle pagine:
//   const dati = creaDati(Astro.locals.runtime.env.DB);
//   const categorie = await dati.categorie();

import type { D1Database } from '@cloudflare/workers-types';
import type { CategoriaConCopertina, Foto, Disponibilita } from './tipi';

interface RigaCategoria {
  id: string; slug: string; nome: string; descrizione: string | null; copertina_foto_id: string | null;
  ordine: number; visibile: number; primo_piano_fino: string | null; primo_piano_messaggio: string | null;
  numero_foto: number; copertina_id: string | null;
}

interface RigaFoto {
  id: string; categoria_id: string | null; categoria_slug: string | null; categoria_nome: string | null;
  slug: string; titolo: string | null; descrizione: string | null; disponibilita: Disponibilita | null;
  chiave_400: string; chiave_1200: string; chiave_2400: string;
  larghezza: number; altezza: number; in_evidenza: number; mi_piace: number; ordine: number; pubblicata_il: string;
}

const SELECT_FOTO = `
  SELECT f.*, c.slug AS categoria_slug, c.nome AS categoria_nome
  FROM foto f LEFT JOIN categorie c ON c.id = f.categoria_id`;

/** Indirizzo pubblico di un oggetto su R2 (servito da /img/…) */
export const urlImmagine = (chiave: string) => `/img/${chiave}`;

function inFoto(r: RigaFoto): Foto {
  return {
    id: r.id,
    categoriaId: r.categoria_id,
    categoriaSlug: r.categoria_slug,
    categoriaNome: r.categoria_nome,
    slug: r.slug,
    titolo: r.titolo ?? undefined,
    descrizione: r.descrizione ?? undefined,
    disponibilita: r.disponibilita ?? undefined,
    varianti: { s400: urlImmagine(r.chiave_400), s1200: urlImmagine(r.chiave_1200), s2400: urlImmagine(r.chiave_2400) },
    larghezza: r.larghezza,
    altezza: r.altezza,
    inEvidenza: r.in_evidenza === 1,
    miPiace: r.mi_piace ?? 0,
    ordine: r.ordine,
    pubblicataIl: r.pubblicata_il,
  };
}

/** Data di oggi in Italia, AAAA-MM-GG: il primo piano scade da solo il giorno giusto. */
export function oggi(): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Rome' }).format(new Date());
}

export function creaDati(db: D1Database) {
  let cacheCategorie: Promise<CategoriaConCopertina[]> | undefined;

  /** Categorie visibili: quella in primo piano per prima, poi l'ordine scelto in gestione. */
  function categorie(): Promise<CategoriaConCopertina[]> {
    cacheCategorie ??= (async () => {
      const { results } = await db.prepare(`
        SELECT c.*,
          (SELECT COUNT(*) FROM foto f WHERE f.categoria_id = c.id) AS numero_foto,
          COALESCE(c.copertina_foto_id,
            (SELECT f.id FROM foto f WHERE f.categoria_id = c.id ORDER BY f.pubblicata_il DESC LIMIT 1)) AS copertina_id
        FROM categorie c WHERE c.visibile = 1`).all<RigaCategoria>();

      const idCopertine = results.map((r) => r.copertina_id).filter(Boolean);
      const copertine = new Map<string, Foto>();
      if (idCopertine.length) {
        const { results: righe } = await db
          .prepare(`${SELECT_FOTO} WHERE f.id IN (SELECT value FROM json_each(?))`)
          .bind(JSON.stringify(idCopertine))
          .all<RigaFoto>();
        for (const r of righe) copertine.set(r.id, inFoto(r));
      }

      const giorno = oggi();
      return results
        .map((r) => ({
          id: r.id,
          slug: r.slug,
          nome: r.nome,
          descrizione: r.descrizione ?? undefined,
          copertinaFotoId: r.copertina_foto_id ?? undefined,
          ordine: r.ordine,
          visibile: r.visibile === 1,
          primoPianoFino: r.primo_piano_fino ?? undefined,
          primoPianoMessaggio: r.primo_piano_messaggio ?? undefined,
          copertina: r.copertina_id ? copertine.get(r.copertina_id) : undefined,
          numeroFoto: r.numero_foto,
          inPrimoPiano: !!r.primo_piano_fino && r.primo_piano_fino >= giorno,
        }))
        .sort((a, b) => Number(b.inPrimoPiano) - Number(a.inPrimoPiano) || a.ordine - b.ordine);
    })();
    return cacheCategorie;
  }

  async function categoria(slug: string) {
    return (await categorie()).find((c) => c.slug === slug);
  }

  async function categoriaInPrimoPiano() {
    return (await categorie()).find((c) => c.inPrimoPiano);
  }

  async function fotoCategoria(categoriaId: string): Promise<Foto[]> {
    const { results } = await db
      .prepare(`${SELECT_FOTO} WHERE f.categoria_id = ? ORDER BY f.ordine, f.pubblicata_il DESC`)
      .bind(categoriaId)
      .all<RigaFoto>();
    return results.map(inFoto);
  }

  async function recenti(n = 4): Promise<Foto[]> {
    const { results } = await db
      .prepare(`${SELECT_FOTO} WHERE c.visibile = 1 ORDER BY f.pubblicata_il DESC LIMIT ?`)
      .bind(n)
      .all<RigaFoto>();
    return results.map(inFoto);
  }

  /** Foto del collage in Home: se c'è una categoria in primo piano, le sue (prima quelle in evidenza). */
  async function inEvidenza(n = 3): Promise<Foto[]> {
    const primoPiano = await categoriaInPrimoPiano();
    const { results } = primoPiano
      ? await db.prepare(`${SELECT_FOTO} WHERE f.categoria_id = ? ORDER BY f.in_evidenza DESC, f.pubblicata_il DESC LIMIT ?`)
          .bind(primoPiano.id, n).all<RigaFoto>()
      : await db.prepare(`${SELECT_FOTO} WHERE c.visibile = 1 ORDER BY f.in_evidenza DESC, f.pubblicata_il DESC LIMIT ?`)
          .bind(n).all<RigaFoto>();
    return results.map(inFoto);
  }

  /** I lavori con più cuori (solo quelli che ne hanno almeno uno). */
  async function piuAmati(n = 4): Promise<Foto[]> {
    const { results } = await db
      .prepare(`${SELECT_FOTO} WHERE c.visibile = 1 AND f.mi_piace > 0 ORDER BY f.mi_piace DESC, f.pubblicata_il DESC LIMIT ?`)
      .bind(n)
      .all<RigaFoto>();
    return results.map(inFoto);
  }

  /** Vecchio indirizzo di una foto (titolo o categoria cambiati): restituisce quello attuale. */
  async function indirizzoAttuale(categoriaSlug: string, slug: string): Promise<string | null> {
    const r = await db.prepare(`
      SELECT c.slug AS categoria_slug, f.slug FROM foto_alias a
      JOIN foto f ON f.id = a.foto_id JOIN categorie c ON c.id = f.categoria_id
      WHERE a.categoria_slug = ? AND a.slug = ? AND c.visibile = 1`).bind(categoriaSlug, slug).first<{ categoria_slug: string; slug: string }>();
    return r ? `/lavori/${r.categoria_slug}/${r.slug}` : null;
  }

  return { categorie, categoria, categoriaInPrimoPiano, fotoCategoria, recenti, inEvidenza, piuAmati, indirizzoAttuale };
}

/** Indirizzo assoluto della variante 1200px, per l'anteprima nei link condivisi (Facebook, WhatsApp). I segnaposto SVG non valgono. */
export function immagineAnteprima(f: Foto | undefined, sito: URL | undefined): string | undefined {
  if (!f || f.varianti.s1200.endsWith('.svg')) return undefined;
  return new URL(f.varianti.s1200, sito).href;
}

/** Indirizzo della pagina di una foto: /lavori/{categoria}/{foto} */
export function urlFoto(f: Foto): string {
  return `/lavori/${f.categoriaSlug}/${f.slug}`;
}

/** Testo alternativo: il titolo, altrimenti "[categoria] – lavoro di decoupage". */
export function altFoto(f: Foto): string {
  return f.titolo?.trim() || `${f.categoriaNome ?? 'Senza categoria'} – lavoro di decoupage`;
}

export function titoloFoto(f: Foto): string {
  return f.titolo?.trim() || `${f.categoriaNome ?? 'Lavoro'}, lavoro di decoupage`;
}

export const etichettaDisponibilita: Record<Disponibilita, string> = {
  'disponibile': 'Disponibile',
  'su-richiesta': 'Su richiesta',
};
