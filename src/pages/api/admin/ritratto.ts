// POST   /api/admin/ritratto  (multipart: immagine, larghezza, altezza) → nuova foto di Maria Carla
// DELETE /api/admin/ritratto                                          → torna alla foto predefinita
import type { APIRoute } from 'astro';
import type { D1Database } from '@cloudflare/workers-types';

export const prerender = false;

const TIPI = new Map([['image/webp', 'webp'], ['image/jpeg', 'jpg']]);

async function vecchiaChiave(db: D1Database): Promise<string | null> {
  const r = await db.prepare("SELECT valore FROM testi WHERE chiave = 'ritratto'").first<{ valore: string }>();
  try { return r ? JSON.parse(r.valore).chiave ?? null : null; } catch { return null; }
}

export const POST: APIRoute = async ({ request, locals }) => {
  const { DB, FOTO } = locals.runtime.env;
  const form = await request.formData().catch(() => null);
  const img = form?.get('immagine');
  const larghezza = Number(form?.get('larghezza')), altezza = Number(form?.get('altezza'));
  if (!(img instanceof Blob) || !TIPI.has(img.type) || img.size === 0 || img.size > 8 * 1024 * 1024) {
    return Response.json({ errore: 'Foto non valida.' }, { status: 400 });
  }
  if (!Number.isInteger(larghezza) || !Number.isInteger(altezza) || larghezza < 50 || altezza < 50 || larghezza > 5000 || altezza > 5000) {
    return Response.json({ errore: 'Dimensioni non valide.' }, { status: 400 });
  }
  const chiave = `sito/ritratto-${crypto.randomUUID()}.${TIPI.get(img.type)}`;
  await FOTO.put(chiave, await img.arrayBuffer(), { httpMetadata: { contentType: img.type } });
  const vecchia = await vecchiaChiave(DB);
  await DB.prepare("INSERT INTO testi (chiave, valore, aggiornato_il) VALUES ('ritratto', ?, ?) ON CONFLICT (chiave) DO UPDATE SET valore = excluded.valore, aggiornato_il = excluded.aggiornato_il")
    .bind(JSON.stringify({ chiave, larghezza, altezza }), new Date().toISOString()).run();
  if (vecchia) await FOTO.delete(vecchia);
  return Response.json({ url: `/img/${chiave}` });
};

export const DELETE: APIRoute = async ({ locals }) => {
  const { DB, FOTO } = locals.runtime.env;
  const vecchia = await vecchiaChiave(DB);
  await DB.prepare("DELETE FROM testi WHERE chiave = 'ritratto'").run();
  if (vecchia) await FOTO.delete(vecchia);
  return Response.json({ ok: true });
};
