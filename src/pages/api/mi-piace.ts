// POST /api/mi-piace  { fotoId, metti: boolean } → { conteggio }
// Il cuore sui lavori. Un voto per foto per impronta (IP + giorno), limite di clic al minuto.
import type { APIRoute } from 'astro';
import { stessaOrigine } from '../../lib/accesso';
import { impronta } from '../../lib/contatti';

export const prerender = false;

const risposta = (dati: object, status = 200) =>
  new Response(JSON.stringify(dati), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

export const POST: APIRoute = async ({ request, locals }) => {
  const env = locals.runtime.env;
  if (!stessaOrigine(request)) return risposta({ errore: 'Richiesta non valida.' }, 403);

  const ip = request.headers.get('CF-Connecting-IP') ?? 'locale';
  if (env.LIMITE_MI_PIACE) {
    const { success } = await env.LIMITE_MI_PIACE.limit({ key: ip });
    if (!success) return risposta({ errore: 'Troppi clic, riprova tra poco.' }, 429);
  }

  const d = (await request.json().catch(() => null)) as { fotoId?: unknown; metti?: unknown } | null;
  const fotoId = typeof d?.fotoId === 'string' ? d.fotoId.slice(0, 64) : '';
  if (!fotoId || typeof d?.metti !== 'boolean') return risposta({ errore: 'Richiesta non valida.' }, 400);

  const db = env.DB;
  if (!(await db.prepare('SELECT 1 FROM foto WHERE id = ?').bind(fotoId).first())) return risposta({ errore: 'Lavoro non trovato.' }, 404);

  const hash = await impronta(ip);
  if (d.metti) {
    const r = await db.prepare('INSERT OR IGNORE INTO mi_piace_voti (foto_id, mittente_hash) VALUES (?, ?)').bind(fotoId, hash).run();
    if (r.meta.changes) await db.prepare('UPDATE foto SET mi_piace = mi_piace + 1 WHERE id = ?').bind(fotoId).run();
  } else {
    const r = await db.prepare('DELETE FROM mi_piace_voti WHERE foto_id = ? AND mittente_hash = ?').bind(fotoId, hash).run();
    if (r.meta.changes) await db.prepare('UPDATE foto SET mi_piace = MAX(mi_piace - 1, 0) WHERE id = ?').bind(fotoId).run();
  }
  const { mi_piace } = (await db.prepare('SELECT mi_piace FROM foto WHERE id = ?').bind(fotoId).first<{ mi_piace: number }>())!;
  return risposta({ conteggio: mi_piace });
};
