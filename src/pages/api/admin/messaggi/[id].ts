// PATCH /api/admin/messaggi/{id}  { letto: boolean }
import type { APIRoute } from 'astro';

export const prerender = false;

export const PATCH: APIRoute = async ({ params, request, locals }) => {
  const d = (await request.json().catch(() => null)) as { letto?: unknown } | null;
  if (typeof d?.letto !== 'boolean') return Response.json({ errore: 'Richiesta non valida.' }, { status: 400 });
  await locals.runtime.env.DB.prepare('UPDATE messaggi SET letto = ? WHERE id = ?').bind(d.letto ? 1 : 0, params.id!).run();
  return Response.json({ ok: true });
};
