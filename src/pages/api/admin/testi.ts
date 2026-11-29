// PUT /api/admin/testi  { valori: { chiave: testo } } → salva i testi del sito
import type { APIRoute } from 'astro';
import { salvaTesti } from '../../../lib/testi';

export const prerender = false;

export const PUT: APIRoute = async ({ request, locals }) => {
  const d = (await request.json().catch(() => null)) as { valori?: Record<string, unknown> } | null;
  if (!d?.valori || typeof d.valori !== 'object') return Response.json({ errore: 'Richiesta non valida.' }, { status: 400 });
  const valori = Object.fromEntries(Object.entries(d.valori).filter(([, v]) => typeof v === 'string')) as Record<string, string>;
  await salvaTesti(locals.runtime.env.DB, valori);
  return Response.json({ ok: true });
};
