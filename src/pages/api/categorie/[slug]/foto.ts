// GET /api/categorie/{slug}/foto – foto di una categoria
import type { APIRoute } from 'astro';
import { creaDati } from '../../../../lib/dati';
import { json } from '../../../../lib/api';

export const prerender = false;

export const GET: APIRoute = async ({ params, locals }) => {
  const dati = creaDati(locals.runtime.env.DB);
  const categoria = await dati.categoria(params.slug!);
  if (!categoria) return json({ errore: 'Categoria non trovata' }, 404);
  return json(await dati.fotoCategoria(categoria.id));
};
