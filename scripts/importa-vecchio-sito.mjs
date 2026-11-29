// Importa i lavori dal vecchio sito WordPress (langolodeldecoupage.it).
//
//   node scripts/importa-vecchio-sito.mjs           → D1 e R2 locali (.wrangler/)
//   node scripts/importa-vecchio-sito.mjs --remote  → D1 e R2 su Cloudflare (serve `wrangler login`)
//
// Cosa fa:
// - legge le 8 pagine del portfolio, nell'ordine in cui le foto compaiono;
// - scarica gli originali (una volta sola: restano in .wrangler/importazione/originali);
// - prepara 400 / 1200 / 2400px in WebP, senza EXIF, mai ingranditi (come la gestione);
// - li carica su R2 in foto/wp-xxxxxxxx/{400,1200,2400}.webp e li registra in D1;
// - imposta descrizione e copertina delle 8 categorie;
// - toglie le foto segnaposto (prova/…). Le foto caricate dalla gestione non vengono toccate.
//
// Si può rilanciare: le foto importate hanno id fissi (wp-…) e vengono sostituite.

import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const remoto = process.argv.includes('--remote');
const SITO = 'https://www.langolodeldecoupage.it';
const BUCKET = 'langolodeldecoupage-foto';
const CARTELLA = join('.wrangler', 'importazione');
const LATI = [400, 1200, 2400];

// Pagina del vecchio portfolio → categoria del nuovo sito.
// Le descrizioni vengono dal vecchio sito, con i refusi corretti; dove il vecchio testo
// ripeteva solo il nome della categoria resta la descrizione nuova.
const CATEGORIE = [
  { pagina: 'cappelli_girasoli', id: 'c1', descrizione: 'Cappelli di paglia e girasoli decorati a mano.' },
  { pagina: 'maschere-e-bambole', id: 'c2', descrizione: 'Maschere e bambole dipinte e rifinite in decoupage.' },
  { pagina: 'centrotavola', id: 'c3', descrizione: 'Composizioni per la tavola di tutti i giorni e delle feste.' },
  { pagina: 'piatti', id: 'c4', descrizione: 'Piatti decorativi e piatti centrotavola.' },
  { pagina: 'tegoline', id: 'c5', descrizione: 'Selezione di tegoline con soggetti diversi.' },
  { pagina: 'vasi', id: 'c6', descrizione: 'Selezione di vasi etnici.' },
  { pagina: 'quadri', id: 'c7', descrizione: 'Selezione di quadri con soggetti vari.' },
  { pagina: 'natale', id: 'c8', descrizione: 'Presepi, casette e composizioni natalizie.' },
];

// Correzioni ai titoli ricavati dai nomi dei file
const PAROLE = { caffe: 'caffè', tonalita: 'tonalità' };
const NESSUN_TITOLO = new Set(['template', 'image']);
// Titoli scelti a mano (il nome del file non dice nulla)
const TITOLI = { '2022/01/template.jpg': 'Coppia di tegoline Egitto' };
// Escluse: sul vecchio sito esistono solo in miniatura (150px)
const ESCLUSE = new Set(['2021/12/image.jpeg']);

const slugify = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const decodifica = (s) => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#039;|&apos;/g, "'");

function titoloDa(alt, url) {
  let t = alt.trim();
  if (!t) {
    const nome = url.split('/').pop().replace(/\.\w+$/, '').replace(/-\d+$/, '');
    if (NESSUN_TITOLO.has(nome.toLowerCase())) return null;
    t = nome;
  }
  t = t.replace(/[_-]+/g, ' ').replace(/\s+\d+$/, '').replace(/\s+/g, ' ').trim().toLowerCase();
  t = t.split(' ').map((p) => PAROLE[p] ?? p).join(' ');
  return t ? t[0].toUpperCase() + t.slice(1) : null;
}

async function scarica(url) {
  const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (importazione L\'Angolo del Decoupage)' } });
  if (!r.ok) throw new Error(`${r.status} su ${url}`);
  return r;
}

// 1. Elenco delle foto, pagina per pagina
async function elencoFoto() {
  // date di caricamento dal vecchio sito (servono per "Appena aggiunti")
  const date = new Map();
  for (let p = 1; ; p++) {
    const r = await fetch(`${SITO}/wp-json/wp/v2/media?per_page=100&page=${p}&_fields=source_url,date_gmt`);
    if (!r.ok) break;
    const lista = await r.json();
    for (const m of lista) date.set(m.source_url.replace(/^http:/, 'https:'), m.date_gmt + 'Z');
    if (lista.length < 100) break;
  }

  const foto = [];
  for (const cat of CATEGORIE) {
    const html = await (await scarica(`${SITO}/portfolio/${cat.pagina}/`)).text();
    const visti = new Set();
    const slugs = new Set();
    for (const [tag] of html.matchAll(/<img[^>]+>/g)) {
      const src = tag.match(/src="([^"]+)"/)?.[1];
      if (!src || !src.includes('/wp-content/uploads/')) continue;
      const url = src.replace(/^http:/, 'https:').replace(/-\d+x\d+(?=\.\w+$)/, '');
      const percorso = url.split('/uploads/')[1];
      if (visti.has(url) || ESCLUSE.has(percorso)) continue;
      visti.add(url);
      const titolo = TITOLI[percorso] ?? titoloDa(decodifica(tag.match(/alt="([^"]*)"/)?.[1] ?? ''), url);
      const id = 'wp-' + createHash('sha1').update(url).digest('hex').slice(0, 10);
      let base = titolo ? slugify(titolo) : `foto-${id.slice(3, 9)}`, slug = base;
      for (let n = 2; slugs.has(slug); n++) slug = `${base}-${n}`;
      slugs.add(slug);
      foto.push({
        id, url, titolo, slug,
        categoriaId: cat.id,
        copertina: tag.includes('wp-post-image'),
        ordine: visti.size - 1,
        pubblicataIl: date.get(url) ?? new Date(Date.UTC(+url.match(/uploads\/(\d{4})\/(\d{2})/)[1], +url.match(/uploads\/(\d{4})\/(\d{2})/)[2] - 1, 1)).toISOString(),
      });
    }
    console.log(`${cat.pagina}: ${visti.size} foto`);
  }
  return foto;
}

// 2. Originali e varianti
async function preparaFile(f) {
  const orig = join(CARTELLA, 'originali', f.url.split('/uploads/')[1].replace(/\//g, '_'));
  if (!existsSync(orig)) writeFileSync(orig, Buffer.from(await (await scarica(f.url)).arrayBuffer()));
  const sorgente = sharp(readFileSync(orig), { failOn: 'none' }).rotate(); // applica l'orientamento EXIF
  f.file = {};
  for (const lato of LATI) {
    const { data, info } = await sorgente.clone()
      .resize({ width: lato, height: lato, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82 })  // sharp non copia i metadati se non richiesto: niente EXIF/GPS
      .toBuffer({ resolveWithObject: true });
    const chiave = `foto/${f.id}/${lato}.webp`;
    const percorso = join(CARTELLA, 'varianti', `${f.id}_${lato}.webp`);
    writeFileSync(percorso, data);
    f.file[lato] = { chiave, percorso, data };
    if (lato === 2400) { f.larghezza = info.width; f.altezza = info.height; }
  }
}

async function aGruppi(lista, quanti, fn) {
  let i = 0, fatti = 0;
  await Promise.all(Array.from({ length: quanti }, async () => {
    while (i < lista.length) {
      const el = lista[i++];
      await fn(el);
      process.stdout.write(`\r  ${++fatti}/${lista.length}`);
    }
  }));
  console.log();
}

// 3. SQL
const q = (v) => (v === null || v === undefined ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`);

function istruzioniSql(foto) {
  return [
    `DELETE FROM foto WHERE chiave_400 LIKE 'prova/%';`,
    `UPDATE categorie SET copertina_foto_id = NULL WHERE copertina_foto_id LIKE 'wp-%';`,
    `DELETE FROM foto WHERE id LIKE 'wp-%';`,
    ...foto.map((f) =>
      `INSERT INTO foto (id, categoria_id, slug, titolo, chiave_400, chiave_1200, chiave_2400, larghezza, altezza, in_evidenza, ordine, pubblicata_il) VALUES (${[
        f.id, f.categoriaId, f.slug, f.titolo, f.file[400].chiave, f.file[1200].chiave, f.file[2400].chiave, f.larghezza, f.altezza, 0, f.ordine, f.pubblicataIl,
      ].map(q).join(', ')});`),
    ...CATEGORIE.map((c) => {
      const cop = foto.find((f) => f.categoriaId === c.id && f.copertina) ?? foto.find((f) => f.categoriaId === c.id);
      return `UPDATE categorie SET descrizione = ${q(c.descrizione)}, copertina_foto_id = ${q(cop?.id)} WHERE id = ${q(c.id)};`;
    }),
  ];
}

// --- Esecuzione
for (const d of ['originali', 'varianti']) mkdirSync(join(CARTELLA, d), { recursive: true });

console.log('Leggo il vecchio portfolio…');
const foto = await elencoFoto();
console.log(`Totale: ${foto.length} foto. Scarico e preparo le varianti…`);
await aGruppi(foto, 4, preparaFile);
const sql = istruzioniSql(foto);
writeFileSync(join(CARTELLA, 'importazione.sql'), sql.join('\n'));
writeFileSync(join(CARTELLA, 'elenco.json'), JSON.stringify(foto.map(({ file, ...f }) => f), null, 1));

if (!remoto) {
  const { getPlatformProxy } = await import('wrangler');
  const { env, dispose } = await getPlatformProxy();
  console.log('Carico su R2 locale…');
  await aGruppi(foto, 4, async (f) => {
    for (const lato of LATI) await env.FOTO.put(f.file[lato].chiave, new Uint8Array(f.file[lato].data).buffer, { httpMetadata: { contentType: 'image/webp' } });
  });
  await env.DB.batch(sql.map((s) => env.DB.prepare(s)));
  await dispose();
  console.log(`Locale: ${foto.length} foto importate.`);
} else {
  const run = promisify(execFile);
  const wrangler = (args) => run('npx', ['wrangler', ...args], { maxBuffer: 1 << 24 });
  console.log('Carico su R2 (Cloudflare)…');
  const file = foto.flatMap((f) => LATI.map((l) => f.file[l]));
  await aGruppi(file, 6, async (v) => {
    for (let t = 1; ; t++) {
      try { await wrangler(['r2', 'object', 'put', `${BUCKET}/${v.chiave}`, '--file', v.percorso, '--content-type', 'image/webp', '--remote']); return; }
      catch (e) { if (t >= 3) throw e; }
    }
  });
  console.log('Aggiorno D1 (Cloudflare)…');
  await wrangler(['d1', 'execute', 'DB', '--remote', '--file', join(CARTELLA, 'importazione.sql'), '--yes']);
  console.log(`Cloudflare: ${foto.length} foto importate.`);
}
