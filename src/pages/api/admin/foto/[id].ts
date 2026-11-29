// PATCH  /api/admin/foto/{id}  (JSON) → salva titolo, descrizione, disponibilità, categoria, evidenza, copertina
// DELETE /api/admin/foto/{id}         → elimina la foto (D1 + R2)
import type { APIRoute } from 'astro';
import { aggiornaFoto, eliminaFoto, ErroreGestione, type ModificheFoto } from '../../../../lib/gestione';

export const prerender = false;

function errore(e: unknown) {
  if (e instanceof ErroreGestione) return Response.json({ errore: e.message }, { status: 400 });
  console.error(e);
  return Response.json({ errore: 'Qualcosa non ha funzionato. Riprova tra poco.' }, { status: 500 });
}

export const PATCH: APIRoute = async ({ params, request, locals }) => {
  try {
    const d = (await request.json().catch(() => null)) as Partial<Record<keyof ModificheFoto, unknown>> | null;
    if (!d) throw new ErroreGestione('Richiesta non valida.');
    const foto = await aggiornaFoto(locals.runtime.env.DB, params.id!, {
      titolo: String(d.titolo ?? ''),
      descrizione: String(d.descrizione ?? ''),
      disponibilita: String(d.disponibilita ?? '') as ModificheFoto['disponibilita'],
      categoriaId: String(d.categoriaId ?? ''),
      inEvidenza: d.inEvidenza === true,
      copertina: d.copertina === true,
    });
    return Response.json({ foto });
  } catch (e) {
    return errore(e);
  }
};

export const DELETE: APIRoute = async ({ params, locals }) => {
  try {
    const r = await eliminaFoto(locals.runtime.env.DB, locals.runtime.env.FOTO, params.id!);
    return Response.json({ ok: true, ...r });
  } catch (e) {
    return errore(e);
  }
};
