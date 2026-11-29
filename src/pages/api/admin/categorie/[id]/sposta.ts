// POST /api/admin/categorie/{id}/sposta  { direzione: 'su' | 'giu' } → ordine delle categorie in Home
import type { APIRoute } from 'astro';
import { spostaCategoria } from '../../../../../lib/gestione';

export const prerender = false;

export const POST: APIRoute = async ({ params, request, locals }) => {
  const d = (await request.json().catch(() => null)) as { direzione?: string } | null;
  if (d?.direzione !== 'su' && d?.direzione !== 'giu') return Response.json({ errore: 'Richiesta non valida.' }, { status: 400 });
  await spostaCategoria(locals.runtime.env.DB, params.id!, d.direzione);
  return Response.json({ ok: true });
};
