// POST /api/admin/proponi-testo  { chiave, attuale, testi: { chiave: testo } } → { testo }
import type { APIRoute } from 'astro';
import { proponiTestoSito } from '../../../lib/proposte';
import { TESTI, definizione } from '../../../lib/testi';

export const prerender = false;

export const POST: APIRoute = async ({ request, locals }) => {
  const env = locals.runtime.env;
  if (!env.ANTHROPIC_API_KEY) return Response.json({ errore: 'Proposte automatiche non attive.' }, { status: 503 });
  const d = (await request.json().catch(() => null)) as { chiave?: string; attuale?: string; testi?: Record<string, string> } | null;
  const def = d?.chiave ? definizione(d.chiave) : undefined;
  if (!def) return Response.json({ errore: 'Richiesta non valida.' }, { status: 400 });

  const altri = TESTI.filter((x) => x.chiave !== def.chiave).map((x) => ({
    etichetta: `${x.sezione} – ${x.etichetta}`,
    testo: String(d!.testi?.[x.chiave] ?? x.predefinito).slice(0, x.max),
  }));
  try {
    const testo = await proponiTestoSito(env.ANTHROPIC_API_KEY, { ...def, attuale: String(d!.attuale ?? '').slice(0, 2000) }, altri);
    return Response.json({ testo });
  } catch (e) {
    console.error('Proposta testo non riuscita', e);
    return Response.json({ errore: 'Non è stato possibile proporre un testo. Riprova.' }, { status: 502 });
  }
};
