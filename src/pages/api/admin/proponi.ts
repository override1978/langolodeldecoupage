// POST /api/admin/proponi → { titolo, descrizione } proposti da Claude guardando la foto.
// - JSON { fotoId }: foto già pubblicata (letta da R2)
// - multipart { immagine, categoriaId }: foto appena scelta, non ancora pubblicata (versione 1200px)
import type { APIRoute } from 'astro';
import { proponiTesti } from '../../../lib/proposte';

export const prerender = false;

const TIPI = new Set(['image/webp', 'image/jpeg']);

export const POST: APIRoute = async ({ request, locals }) => {
  const env = locals.runtime.env;
  if (!env.ANTHROPIC_API_KEY) return Response.json({ errore: 'Proposte automatiche non attive.' }, { status: 503 });
  const db = env.DB;

  let dati: ArrayBuffer, tipo: string, categoriaId: string | null, escludi: string | null = null;
  try {
    if ((request.headers.get('Content-Type') ?? '').includes('application/json')) {
      const { fotoId } = (await request.json()) as { fotoId?: string };
      const f = await db.prepare('SELECT chiave_1200, categoria_id FROM foto WHERE id = ?').bind(String(fotoId)).first<{ chiave_1200: string; categoria_id: string | null }>();
      if (!f) return Response.json({ errore: 'Foto non trovata.' }, { status: 404 });
      const ogg = await env.FOTO.get(f.chiave_1200);
      if (!ogg) return Response.json({ errore: 'Foto non trovata.' }, { status: 404 });
      dati = await ogg.arrayBuffer();
      tipo = ogg.httpMetadata?.contentType ?? (f.chiave_1200.endsWith('.jpg') ? 'image/jpeg' : 'image/webp');
      categoriaId = f.categoria_id;
      escludi = String(fotoId);
    } else {
      const form = await request.formData();
      const img = form.get('immagine');
      if (!(img instanceof Blob)) return Response.json({ errore: 'Foto mancante.' }, { status: 400 });
      if (img.size > 5 * 1024 * 1024) return Response.json({ errore: 'Foto troppo pesante.' }, { status: 400 });
      dati = await img.arrayBuffer();
      tipo = img.type;
      categoriaId = String(form.get('categoriaId') ?? '') || null;
    }
  } catch {
    return Response.json({ errore: 'Richiesta non valida.' }, { status: 400 });
  }
  if (!TIPI.has(tipo)) return Response.json({ errore: 'Formato della foto non valido.' }, { status: 400 });

  const categoria = categoriaId
    ? await db.prepare('SELECT nome FROM categorie WHERE id = ?').bind(categoriaId).first<{ nome: string }>()
    : null;
  const { results } = categoriaId
    ? await db.prepare('SELECT titolo FROM foto WHERE categoria_id = ? AND titolo IS NOT NULL AND id <> ? ORDER BY ordine LIMIT 200')
        .bind(categoriaId, escludi ?? '').all<{ titolo: string }>()
    : { results: [] as { titolo: string }[] };

  try {
    const proposta = await proponiTesti(env.ANTHROPIC_API_KEY, { dati, tipo: tipo as 'image/webp' | 'image/jpeg' }, {
      categoria: categoria?.nome ?? 'non indicata',
      titoliEsistenti: results.map((r) => r.titolo),
    });
    return Response.json(proposta);
  } catch (e) {
    console.error('Proposta non riuscita', e);
    return Response.json({ errore: 'Non è stato possibile proporre un titolo. Scrivilo tu o riprova.' }, { status: 502 });
  }
};
