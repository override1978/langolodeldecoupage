// PATCH  /api/admin/categorie/{id}  (JSON) → nome, descrizione, visibile, primo piano
// DELETE /api/admin/categorie/{id}         → elimina (solo se vuota)
import type { APIRoute } from 'astro';
import { aggiornaCategoria, eliminaCategoria, ErroreGestione } from '../../../../lib/gestione';

export const prerender = false;

function errore(e: unknown) {
  if (e instanceof ErroreGestione) return Response.json({ errore: e.message }, { status: 400 });
  console.error(e);
  return Response.json({ errore: 'Qualcosa non ha funzionato. Riprova tra poco.' }, { status: 500 });
}

export const PATCH: APIRoute = async ({ params, request, locals }) => {
  try {
    const d = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!d) throw new ErroreGestione('Richiesta non valida.');
    await aggiornaCategoria(locals.runtime.env.DB, params.id!, {
      nome: String(d.nome ?? ''),
      descrizione: String(d.descrizione ?? ''),
      visibile: d.visibile === true,
      primoPianoFino: String(d.primoPianoFino ?? ''),
      primoPianoMessaggio: String(d.primoPianoMessaggio ?? ''),
    });
    return Response.json({ ok: true });
  } catch (e) {
    return errore(e);
  }
};

export const DELETE: APIRoute = async ({ params, locals }) => {
  try {
    await eliminaCategoria(locals.runtime.env.DB, params.id!);
    return Response.json({ ok: true });
  } catch (e) {
    return errore(e);
  }
};
