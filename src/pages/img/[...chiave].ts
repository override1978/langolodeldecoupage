// Serve le foto da R2: /img/{chiave}
// Le chiavi non cambiano mai (una foto nuova = chiave nuova), quindi cache lunga e immutabile.
import type { APIRoute } from 'astro';

export const prerender = false;

export const GET: APIRoute = async ({ params, locals, request }) => {
  const chiave = params.chiave;
  if (!chiave || chiave.includes('..')) return new Response('Non trovata', { status: 404 });

  // Richiesta condizionale: se il browser ha già questa versione, R2 non rimanda il file
  const etag = request.headers.get('If-None-Match')?.replace(/^W\//, '').replace(/"/g, '');
  const oggetto = await locals.runtime.env.FOTO.get(chiave, etag ? { onlyIf: { etagDoesNotMatch: etag } } : {});
  if (!oggetto) return new Response('Non trovata', { status: 404 });

  const headers = new Headers();
  headers.set('Content-Type', oggetto.httpMetadata?.contentType ?? 'application/octet-stream');
  headers.set('Cache-Control', 'public, max-age=31536000, immutable');
  headers.set('ETag', oggetto.httpEtag);

  // Risposta a una richiesta condizionale (If-None-Match): niente corpo
  if (!('body' in oggetto)) return new Response(null, { status: 304, headers });
  return new Response(oggetto.body as unknown as ReadableStream, { headers });
};
