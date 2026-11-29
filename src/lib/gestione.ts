// Operazioni della gestione (lato server, solo dietro verifica dell'accesso).

import type { D1Database, R2Bucket } from '@cloudflare/workers-types';
import { urlImmagine } from './dati';

export function slugify(testo: string): string {
  return testo
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export interface CategoriaGestione {
  id: string;
  slug: string;
  nome: string;
  visibile: boolean;
  numeroFoto: number;
  copertina?: string; // URL della miniatura 400px
  primoPianoFino?: string;
}

/** Tutte le categorie, anche quelle nascoste, nell'ordine della Home. */
export async function categorieGestione(db: D1Database): Promise<CategoriaGestione[]> {
  const { results } = await db.prepare(`
    SELECT c.id, c.slug, c.nome, c.visibile, c.primo_piano_fino,
      (SELECT COUNT(*) FROM foto f WHERE f.categoria_id = c.id) AS numero_foto,
      (SELECT f.chiave_400 FROM foto f
        WHERE f.id = COALESCE(c.copertina_foto_id,
          (SELECT f2.id FROM foto f2 WHERE f2.categoria_id = c.id ORDER BY f2.pubblicata_il DESC LIMIT 1))) AS chiave_copertina
    FROM categorie c ORDER BY c.ordine, c.nome`).all<{
      id: string; slug: string; nome: string; visibile: number; primo_piano_fino: string | null; numero_foto: number; chiave_copertina: string | null;
    }>();
  return results.map((r) => ({
    id: r.id,
    slug: r.slug,
    nome: r.nome,
    visibile: r.visibile === 1,
    numeroFoto: r.numero_foto,
    copertina: r.chiave_copertina ? urlImmagine(r.chiave_copertina) : undefined,
    primoPianoFino: r.primo_piano_fino ?? undefined,
  }));
}

/** Trova uno slug libero: base, base-2, base-3… */
async function slugLibero(esiste: (s: string) => Promise<boolean>, base: string): Promise<string> {
  const radice = base || 'senza-nome';
  for (let n = 1; n < 1000; n++) {
    const prova = n === 1 ? radice : `${radice}-${n}`;
    if (!(await esiste(prova))) return prova;
  }
  return `${radice}-${crypto.randomUUID().slice(0, 8)}`;
}

export async function creaCategoria(db: D1Database, nome: string): Promise<CategoriaGestione> {
  const pulito = nome.trim().replace(/\s+/g, ' ').slice(0, 60);
  if (!pulito) throw new ErroreGestione('Scrivi il nome della categoria.');

  const doppione = await db.prepare('SELECT 1 FROM categorie WHERE lower(nome) = lower(?)').bind(pulito).first();
  if (doppione) throw new ErroreGestione(`Esiste già una categoria che si chiama "${pulito}".`);

  const slug = await slugLibero(
    async (s) => !!(await db.prepare('SELECT 1 FROM categorie WHERE slug = ?').bind(s).first()),
    slugify(pulito),
  );
  const id = crypto.randomUUID();
  const { ordine } = (await db.prepare('SELECT COALESCE(MAX(ordine), 0) + 1 AS ordine FROM categorie').first<{ ordine: number }>())!;
  await db.prepare('INSERT INTO categorie (id, slug, nome, ordine, visibile) VALUES (?, ?, ?, ?, 1)')
    .bind(id, slug, pulito, ordine).run();
  return { id, slug, nome: pulito, visibile: true, numeroFoto: 0 };
}

export interface NuovaFoto {
  categoriaId: string;
  titolo?: string;
  descrizione?: string;
  larghezza: number;
  altezza: number;
  file: { s400: Blob; s1200: Blob; s2400: Blob };
}

const TIPI = new Map([['image/webp', 'webp'], ['image/jpeg', 'jpg']]);
const MAX_BYTE = 15 * 1024 * 1024;

/** Salva le tre varianti su R2 e registra la foto in D1. Le nuove foto vanno in cima alla galleria. */
export async function pubblicaFoto(db: D1Database, r2: R2Bucket, f: NuovaFoto) {
  const categoria = await db.prepare('SELECT id, slug, nome FROM categorie WHERE id = ?').bind(f.categoriaId)
    .first<{ id: string; slug: string; nome: string }>();
  if (!categoria) throw new ErroreGestione('La categoria scelta non esiste più. Ricarica la pagina.');

  for (const blob of Object.values(f.file)) {
    if (!TIPI.has(blob.type)) throw new ErroreGestione('Formato della foto non valido.');
    if (blob.size === 0 || blob.size > MAX_BYTE) throw new ErroreGestione('La foto è vuota o troppo pesante.');
  }
  if (!Number.isInteger(f.larghezza) || !Number.isInteger(f.altezza) || f.larghezza < 1 || f.altezza < 1 || f.larghezza > 10000 || f.altezza > 10000) {
    throw new ErroreGestione('Dimensioni della foto non valide.');
  }

  const titolo = f.titolo?.trim().replace(/\s+/g, ' ').slice(0, 120) || null;
  const descrizione = f.descrizione?.trim().slice(0, 1000) || null;
  const id = crypto.randomUUID();
  const slug = await slugLibero(
    async (s) => !!(await db.prepare('SELECT 1 FROM foto WHERE categoria_id = ? AND slug = ?').bind(categoria.id, s).first()),
    titolo ? slugify(titolo) : `foto-${id.slice(0, 6)}`,
  );

  const chiavi = {} as Record<'s400' | 's1200' | 's2400', string>;
  for (const [variante, blob] of Object.entries(f.file) as [keyof NuovaFoto['file'], Blob][]) {
    const chiave = `foto/${id}/${variante.slice(1)}.${TIPI.get(blob.type)}`;
    await r2.put(chiave, await blob.arrayBuffer(), { httpMetadata: { contentType: blob.type } });
    chiavi[variante] = chiave;
  }

  const { ordine } = (await db.prepare('SELECT COALESCE(MIN(ordine), 0) - 1 AS ordine FROM foto WHERE categoria_id = ?')
    .bind(categoria.id).first<{ ordine: number }>())!;
  const pubblicataIl = new Date().toISOString();

  try {
    await db.prepare(`INSERT INTO foto (id, categoria_id, slug, titolo, descrizione, chiave_400, chiave_1200, chiave_2400,
        larghezza, altezza, in_evidenza, ordine, pubblicata_il) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`)
      .bind(id, categoria.id, slug, titolo, descrizione, chiavi.s400, chiavi.s1200, chiavi.s2400, f.larghezza, f.altezza, ordine, pubblicataIl)
      .run();
  } catch (e) {
    await r2.delete(Object.values(chiavi)); // niente file orfani su R2
    throw e;
  }

  return { id, slug, url: `/lavori/${categoria.slug}/${slug}`, categoria: categoria.nome };
}

// --- Categorie: dettaglio, modifica, ordine, eliminazione

export interface CategoriaDettaglio {
  id: string;
  slug: string;
  nome: string;
  descrizione: string | null;
  visibile: boolean;
  primoPianoFino: string | null;      // AAAA-MM-GG
  primoPianoMessaggio: string | null;
  numeroFoto: number;
  copertina?: string;
}

export async function categoriaDettaglio(db: D1Database, id: string): Promise<CategoriaDettaglio | null> {
  const r = await db.prepare(`
    SELECT c.id, c.slug, c.nome, c.descrizione, c.visibile, c.primo_piano_fino, c.primo_piano_messaggio,
      (SELECT COUNT(*) FROM foto f WHERE f.categoria_id = c.id) AS numero_foto,
      (SELECT f.chiave_400 FROM foto f WHERE f.id = COALESCE(c.copertina_foto_id,
        (SELECT f2.id FROM foto f2 WHERE f2.categoria_id = c.id ORDER BY f2.pubblicata_il DESC LIMIT 1))) AS chiave_copertina
    FROM categorie c WHERE c.id = ?`).bind(id).first<{
      id: string; slug: string; nome: string; descrizione: string | null; visibile: number;
      primo_piano_fino: string | null; primo_piano_messaggio: string | null; numero_foto: number; chiave_copertina: string | null;
    }>();
  if (!r) return null;
  return {
    id: r.id, slug: r.slug, nome: r.nome, descrizione: r.descrizione, visibile: r.visibile === 1,
    primoPianoFino: r.primo_piano_fino, primoPianoMessaggio: r.primo_piano_messaggio, numeroFoto: r.numero_foto,
    copertina: r.chiave_copertina ? urlImmagine(r.chiave_copertina) : undefined,
  };
}

export interface ModificheCategoria {
  nome: string;
  descrizione: string;
  visibile: boolean;
  primoPianoFino: string;      // '' = non in primo piano
  primoPianoMessaggio: string;
}

/**
 * Salva una categoria. L'indirizzo (/lavori/{slug}) resta quello di prima anche se cambia il nome:
 * così i link già condivisi non si rompono.
 * Una sola categoria alla volta può essere in primo piano.
 */
export async function aggiornaCategoria(db: D1Database, id: string, m: ModificheCategoria): Promise<void> {
  const nome = m.nome.trim().replace(/\s+/g, ' ').slice(0, 60);
  if (!nome) throw new ErroreGestione('Il nome non può essere vuoto.');
  if (await db.prepare('SELECT 1 FROM categorie WHERE lower(nome) = lower(?) AND id <> ?').bind(nome, id).first()) {
    throw new ErroreGestione(`Esiste già una categoria che si chiama "${nome}".`);
  }
  const fino = m.primoPianoFino.trim();
  if (fino && !/^\d{4}-\d{2}-\d{2}$/.test(fino)) throw new ErroreGestione('Data del primo piano non valida.');
  const istruzioni = [
    db.prepare(`UPDATE categorie SET nome = ?, descrizione = ?, visibile = ?, primo_piano_fino = ?, primo_piano_messaggio = ? WHERE id = ?`)
      .bind(nome, m.descrizione.trim().replace(/\s+/g, ' ').slice(0, 200) || null, m.visibile ? 1 : 0, fino || null,
        m.primoPianoMessaggio.trim().replace(/\s+/g, ' ').slice(0, 200) || null, id),
  ];
  if (fino) istruzioni.push(db.prepare('UPDATE categorie SET primo_piano_fino = NULL WHERE id <> ?').bind(id));
  const r = await db.batch(istruzioni);
  if (!r[0].meta.changes) throw new ErroreGestione('Questa categoria non esiste più.');
}

/** Sposta la categoria di un posto in su o in giù nell'ordine della Home. */
export async function spostaCategoria(db: D1Database, id: string, direzione: 'su' | 'giu'): Promise<void> {
  const { results } = await db.prepare('SELECT id FROM categorie ORDER BY ordine, nome').all<{ id: string }>();
  const ids = results.map((r) => r.id);
  const i = ids.indexOf(id);
  const j = direzione === 'su' ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= ids.length) return;
  [ids[i], ids[j]] = [ids[j], ids[i]];
  await db.batch(ids.map((x, n) => db.prepare('UPDATE categorie SET ordine = ? WHERE id = ?').bind(n + 1, x)));
}

/** Elimina una categoria vuota (con foto dentro non si può: prima vanno spostate). */
export async function eliminaCategoria(db: D1Database, id: string): Promise<void> {
  const r = await db.prepare('SELECT (SELECT COUNT(*) FROM foto WHERE categoria_id = ?) AS n').bind(id).first<{ n: number }>();
  if (r && r.n > 0) throw new ErroreGestione(`Dentro ci sono ancora ${r.n === 1 ? '1 lavoro' : `${r.n} lavori`}: spostali in un'altra categoria prima di eliminarla.`);
  await db.prepare('DELETE FROM categorie WHERE id = ?').bind(id).run();
}

// --- Lavori già pubblicati: elenco, modifica, eliminazione

export interface FotoGestione {
  id: string;
  categoriaId: string | null;
  categoriaSlug: string | null;
  categoriaNome: string | null;
  slug: string;
  titolo: string | null;
  descrizione: string | null;
  disponibilita: 'disponibile' | 'su-richiesta' | null;
  inEvidenza: boolean;
  copertina: boolean; // è la copertina scelta per la sua categoria
  miPiace: number;
  miniatura: string;
  media: string;
  larghezza: number;
  altezza: number;
  url: string | null; // pagina pubblica
}

interface RigaFotoGestione {
  id: string; categoria_id: string | null; categoria_slug: string | null; categoria_nome: string | null;
  slug: string; titolo: string | null; descrizione: string | null; disponibilita: FotoGestione['disponibilita'];
  in_evidenza: number; copertina: number; mi_piace: number; chiave_400: string; chiave_1200: string; larghezza: number; altezza: number;
}

const SELECT_FOTO_GESTIONE = `
  SELECT f.id, f.categoria_id, c.slug AS categoria_slug, c.nome AS categoria_nome, f.slug, f.titolo, f.descrizione,
    f.disponibilita, f.in_evidenza, (c.copertina_foto_id = f.id) AS copertina, f.mi_piace, f.chiave_400, f.chiave_1200, f.larghezza, f.altezza
  FROM foto f LEFT JOIN categorie c ON c.id = f.categoria_id`;

function inFotoGestione(r: RigaFotoGestione): FotoGestione {
  return {
    id: r.id,
    categoriaId: r.categoria_id,
    categoriaSlug: r.categoria_slug,
    categoriaNome: r.categoria_nome,
    slug: r.slug,
    titolo: r.titolo,
    descrizione: r.descrizione,
    disponibilita: r.disponibilita,
    inEvidenza: r.in_evidenza === 1,
    copertina: r.copertina === 1,
    miPiace: r.mi_piace ?? 0,
    miniatura: urlImmagine(r.chiave_400),
    media: urlImmagine(r.chiave_1200),
    larghezza: r.larghezza,
    altezza: r.altezza,
    url: r.categoria_slug ? `/lavori/${r.categoria_slug}/${r.slug}` : null,
  };
}

/** Foto di una categoria nell'ordine della galleria (null = senza categoria). */
export async function fotoGestione(db: D1Database, categoriaId: string | null): Promise<FotoGestione[]> {
  const { results } = categoriaId
    ? await db.prepare(`${SELECT_FOTO_GESTIONE} WHERE f.categoria_id = ? ORDER BY f.ordine, f.pubblicata_il DESC`).bind(categoriaId).all<RigaFotoGestione>()
    : await db.prepare(`${SELECT_FOTO_GESTIONE} WHERE f.categoria_id IS NULL ORDER BY f.pubblicata_il DESC`).all<RigaFotoGestione>();
  return results.map(inFotoGestione);
}

export async function unaFoto(db: D1Database, id: string): Promise<FotoGestione | null> {
  const r = await db.prepare(`${SELECT_FOTO_GESTIONE} WHERE f.id = ?`).bind(id).first<RigaFotoGestione>();
  return r ? inFotoGestione(r) : null;
}

export interface ModificheFoto {
  titolo: string;
  descrizione: string;
  disponibilita: '' | 'disponibile' | 'su-richiesta';
  categoriaId: string;
  inEvidenza: boolean;
  copertina: boolean;
}

/**
 * Salva le modifiche. Se cambiano titolo o categoria cambia anche l'indirizzo della pagina:
 * quello vecchio viene ricordato in foto_alias e rimanda al nuovo.
 */
export async function aggiornaFoto(db: D1Database, id: string, m: ModificheFoto): Promise<FotoGestione> {
  const prima = await unaFoto(db, id);
  if (!prima) throw new ErroreGestione('Questa foto non esiste più.');

  const titolo = m.titolo.trim().replace(/\s+/g, ' ').slice(0, 120) || null;
  const descrizione = m.descrizione.trim().replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').slice(0, 1000) || null;
  if (!['', 'disponibile', 'su-richiesta'].includes(m.disponibilita)) throw new ErroreGestione('Disponibilità non valida.');
  const disponibilita = m.disponibilita || null;

  const categoria = await db.prepare('SELECT id, slug FROM categorie WHERE id = ?').bind(m.categoriaId).first<{ id: string; slug: string }>();
  if (!categoria) throw new ErroreGestione('Scegli una categoria.');

  // nuovo slug solo se cambia il titolo o la categoria
  let slug = prima.slug;
  const cambiaCategoria = categoria.id !== prima.categoriaId;
  if (cambiaCategoria || (titolo ?? '') !== (prima.titolo ?? '')) {
    const base = titolo ? slugify(titolo) : `foto-${id.replace(/^wp-/, '').slice(0, 6)}`;
    slug = base === prima.slug && !cambiaCategoria ? prima.slug : await slugLibero(
      async (s) => !!(await db.prepare('SELECT 1 FROM foto WHERE categoria_id = ? AND slug = ? AND id <> ?').bind(categoria.id, s, id).first()),
      base,
    );
  }

  const istruzioni = [];
  if (cambiaCategoria) {
    // in cima alla nuova categoria; non è più copertina di quella vecchia
    const { ordine } = (await db.prepare('SELECT COALESCE(MIN(ordine), 0) - 1 AS ordine FROM foto WHERE categoria_id = ?').bind(categoria.id).first<{ ordine: number }>())!;
    istruzioni.push(db.prepare('UPDATE foto SET ordine = ? WHERE id = ?').bind(ordine, id));
    istruzioni.push(db.prepare('UPDATE categorie SET copertina_foto_id = NULL WHERE copertina_foto_id = ?').bind(id));
  }
  istruzioni.push(db.prepare('UPDATE foto SET titolo = ?, descrizione = ?, disponibilita = ?, categoria_id = ?, slug = ?, in_evidenza = ? WHERE id = ?')
    .bind(titolo, descrizione, disponibilita, categoria.id, slug, m.inEvidenza ? 1 : 0, id));
  if (m.copertina) istruzioni.push(db.prepare('UPDATE categorie SET copertina_foto_id = ? WHERE id = ?').bind(id, categoria.id));
  else if (prima.copertina && !cambiaCategoria) istruzioni.push(db.prepare('UPDATE categorie SET copertina_foto_id = NULL WHERE id = ?').bind(categoria.id));

  const nuovoIndirizzo = `${categoria.slug}/${slug}`;
  if (prima.categoriaSlug && `${prima.categoriaSlug}/${prima.slug}` !== nuovoIndirizzo) {
    istruzioni.push(db.prepare('INSERT OR REPLACE INTO foto_alias (categoria_slug, slug, foto_id, creato_il) VALUES (?, ?, ?, ?)')
      .bind(prima.categoriaSlug, prima.slug, id, new Date().toISOString()));
  }
  // se il nuovo indirizzo era un vecchio alias (anche di un'altra foto), ora appartiene a questa foto
  istruzioni.push(db.prepare('DELETE FROM foto_alias WHERE categoria_slug = ? AND slug = ?').bind(categoria.slug, slug));

  await db.batch(istruzioni);
  return (await unaFoto(db, id))!;
}

/** Elimina la foto: riga in D1, vecchi indirizzi e i tre file su R2. */
export async function eliminaFoto(db: D1Database, r2: R2Bucket, id: string): Promise<{ categoriaSlug: string | null }> {
  const r = await db.prepare('SELECT f.chiave_400, f.chiave_1200, f.chiave_2400, c.slug AS categoria_slug FROM foto f LEFT JOIN categorie c ON c.id = f.categoria_id WHERE f.id = ?')
    .bind(id).first<{ chiave_400: string; chiave_1200: string; chiave_2400: string; categoria_slug: string | null }>();
  if (!r) throw new ErroreGestione('Questa foto non esiste più.');
  await db.batch([
    db.prepare('UPDATE categorie SET copertina_foto_id = NULL WHERE copertina_foto_id = ?').bind(id),
    db.prepare('DELETE FROM foto_alias WHERE foto_id = ?').bind(id),
    db.prepare('DELETE FROM foto WHERE id = ?').bind(id),
  ]);
  await r2.delete([r.chiave_400, r.chiave_1200, r.chiave_2400]);
  return { categoriaSlug: r.categoria_slug };
}

/** Errore da mostrare così com'è a Maria Carla. */
export class ErroreGestione extends Error {}
