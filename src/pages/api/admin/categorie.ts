// POST /api/admin/categorie  { nome }  → crea una categoria (solo gestione)
import type { APIRoute } from 'astro';
import { creaCategoria, ErroreGestione } from '../../../lib/gestione';

export const prerender = false;

export const POST: APIRoute = async ({ request, locals }) => {
  try {
    const { nome } = (await request.json()) as { nome?: string };
    const categoria = await creaCategoria(locals.runtime.env.DB, String(nome ?? ''));
    return Response.json({ categoria }, { status: 201 });
  } catch (e) {
    if (e instanceof ErroreGestione) return Response.json({ errore: e.message }, { status: 400 });
    console.error(e);
    return Response.json({ errore: 'Qualcosa non ha funzionato. Riprova tra poco.' }, { status: 500 });
  }
};
