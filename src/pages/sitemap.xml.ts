// /sitemap.xml generata a ogni richiesta dal database: Home, Chi sono, categorie visibili e tutti i lavori,
// con le foto (estensione image) così compaiono anche in Google Immagini.
import type { APIRoute } from 'astro';
import { creaDati } from '../lib/dati';

export const prerender = false;

const xml = (s: string) => s.replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c]!);

export const GET: APIRoute = async ({ locals, site }) => {
  const base = site!;
  const dati = creaDati(locals.runtime.env.DB);
  const categorie = await dati.categorie();
  const tutte = await Promise.all(categorie.map((c) => dati.fotoCategoria(c.id)));

  const voci: string[] = [];
  const voce = (percorso: string, opzioni: { lastmod?: string; immagini?: { loc: string; titolo?: string }[] } = {}) => {
    const img = (opzioni.immagini ?? []).filter((i) => !i.loc.endsWith('.svg'))
      .map((i) => `<image:image><image:loc>${xml(new URL(i.loc, base).href)}</image:loc>${i.titolo ? `<image:title>${xml(i.titolo)}</image:title>` : ''}</image:image>`).join('');
    voci.push(`<url><loc>${xml(new URL(percorso, base).href)}</loc>${opzioni.lastmod ? `<lastmod>${opzioni.lastmod.slice(0, 10)}</lastmod>` : ''}${img}</url>`);
  };

  const recente = (fs: { pubblicataIl: string }[]) => fs.map((f) => f.pubblicataIl).sort().at(-1);
  voce('/', { lastmod: recente(tutte.flat()) });
  voce('/chi-sono');
  categorie.forEach((c, i) => {
    voce(`/lavori/${c.slug}`, { lastmod: recente(tutte[i]), immagini: c.copertina ? [{ loc: c.copertina.varianti.s1200, titolo: c.nome }] : [] });
    for (const f of tutte[i]) {
      voce(`/lavori/${c.slug}/${f.slug}`, { lastmod: f.pubblicataIl, immagini: [{ loc: f.varianti.s2400, titolo: f.titolo }] });
    }
  });

  const corpo = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${voci.join('\n')}
</urlset>`;
  return new Response(corpo, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
};
