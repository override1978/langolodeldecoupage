// POST /api/admin/proponi-categoria  { categoriaId, tipo: 'descrizione' | 'primo-piano', fino? } → { testo }
import type { APIRoute } from 'astro';
import { proponiTestoCategoria } from '../../../lib/proposte';

export const prerender = false;

export const POST: APIRoute = async ({ request, locals }) => {
  const env = locals.runtime.env;
  if (!env.ANTHROPIC_API_KEY) return Response.json({ errore: 'Proposte automatiche non attive.' }, { status: 503 });
  const d = (await request.json().catch(() => null)) as { categoriaId?: string; tipo?: string; fino?: string } | null;
  if (!d?.categoriaId || (d.tipo !== 'descrizione' && d.tipo !== 'primo-piano')) return Response.json({ errore: 'Richiesta non valida.' }, { status: 400 });

  const c = await env.DB.prepare('SELECT nome, descrizione, primo_piano_messaggio FROM categorie WHERE id = ?').bind(d.categoriaId)
    .first<{ nome: string; descrizione: string | null; primo_piano_messaggio: string | null }>();
  if (!c) return Response.json({ errore: 'Categoria non trovata.' }, { status: 404 });
  const { results } = await env.DB.prepare('SELECT titolo, descrizione, disponibilita FROM foto WHERE categoria_id = ? ORDER BY ordine LIMIT 60')
    .bind(d.categoriaId).all<{ titolo: string | null; descrizione: string | null; disponibilita: string | null }>();

  try {
    const testo = await proponiTestoCategoria(env.ANTHROPIC_API_KEY, d.tipo, {
      nome: c.nome,
      attuale: d.tipo === 'descrizione' ? c.descrizione : c.primo_piano_messaggio,
      lavori: results.map((r) => ({ titolo: r.titolo, descrizione: r.descrizione, disponibile: r.disponibilita === 'disponibile' })),
      fino: /^\d{4}-\d{2}-\d{2}$/.test(d.fino ?? '') ? d.fino : undefined,
    });
    return Response.json({ testo });
  } catch (e) {
    console.error('Proposta categoria non riuscita', e);
    return Response.json({ errore: 'Non è stato possibile proporre un testo. Scrivilo tu o riprova.' }, { status: 502 });
  }
};
