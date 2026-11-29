// /robots.txt: la gestione e le API restano fuori dai motori di ricerca; indica dov'è la sitemap.
// Durante il pre-lancio l'esclusione dall'indice la fa il meta "noindex" nelle pagine
// (se qui bloccassimo tutto, Google non vedrebbe nemmeno il noindex e gli strumenti di verifica non funzionerebbero).
import type { APIRoute } from 'astro';

export const prerender = false;

export const GET: APIRoute = ({ site }) => new Response(
  `User-agent: *
Disallow: /admin
Disallow: /api/

Sitemap: ${new URL('/sitemap.xml', site).href}
`,
  { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } },
);
