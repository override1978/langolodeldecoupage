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
}

/** Tutte le categorie, anche quelle nascoste, nell'ordine della Home. */
export async function categorieGestione(db: D1Database): Promise<CategoriaGestione[]> {
  const { results } = await db.prepare(`
    SELECT c.id, c.slug, c.nome, c.visibile,
      (SELECT COUNT(*) FROM foto f WHERE f.categoria_id = c.id) AS numero_foto,
      (SELECT f.chiave_400 FROM foto f
        WHERE f.id = COALESCE(c.copertina_foto_id,
          (SELECT f2.id FROM foto f2 WHERE f2.categoria_id = c.id ORDER BY f2.pubblicata_il DESC LIMIT 1))) AS chiave_copertina
    FROM categorie c ORDER BY c.ordine, c.nome`).all<{
      id: string; slug: string; nome: string; visibile: number; numero_foto: number; chiave_copertina: string | null;
    }>();
  return results.map((r) => ({
    id: r.id,
    slug: r.slug,
    nome: r.nome,
    visibile: r.visibile === 1,
    numeroFoto: r.numero_foto,
    copertina: r.chiave_copertina ? urlImmagine(r.chiave_copertina) : undefined,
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
    await db.prepare(`INSERT INTO foto (id, categoria_id, slug, titolo, chiave_400, chiave_1200, chiave_2400,
        larghezza, altezza, in_evidenza, ordine, pubblicata_il) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`)
      .bind(id, categoria.id, slug, titolo, chiavi.s400, chiavi.s1200, chiavi.s2400, f.larghezza, f.altezza, ordine, pubblicataIl)
      .run();
  } catch (e) {
    await r2.delete(Object.values(chiavi)); // niente file orfani su R2
    throw e;
  }

  return { id, slug, url: `/lavori/${categoria.slug}/${slug}`, categoria: categoria.nome };
}

/** Errore da mostrare così com'è a Maria Carla. */
export class ErroreGestione extends Error {}
