// POST /api/admin/foto  (multipart) → pubblica una foto (solo gestione)
// Campi: categoriaId, titolo?, larghezza, altezza, s400, s1200, s2400 (file già ridimensionati nel browser)
import type { APIRoute } from 'astro';
import { pubblicaFoto, ErroreGestione } from '../../../lib/gestione';

export const prerender = false;

export const POST: APIRoute = async ({ request, locals }) => {
  try {
    const dati = await request.formData();
    const file = (nome: string) => {
      const v = dati.get(nome);
      if (!(v instanceof Blob)) throw new ErroreGestione('Foto incompleta: riprova.');
      return v;
    };
    const foto = await pubblicaFoto(locals.runtime.env.DB, locals.runtime.env.FOTO, {
      categoriaId: String(dati.get('categoriaId') ?? ''),
      titolo: String(dati.get('titolo') ?? ''),
      descrizione: String(dati.get('descrizione') ?? ''),
      larghezza: Number(dati.get('larghezza')),
      altezza: Number(dati.get('altezza')),
      file: { s400: file('s400'), s1200: file('s1200'), s2400: file('s2400') },
    });
    return Response.json({ foto }, { status: 201 });
  } catch (e) {
    if (e instanceof ErroreGestione) return Response.json({ errore: e.message }, { status: 400 });
    console.error(e);
    return Response.json({ errore: 'Qualcosa non ha funzionato. Riprova tra poco.' }, { status: 500 });
  }
};
