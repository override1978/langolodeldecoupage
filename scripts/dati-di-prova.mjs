// Carica i DATI DI PROVA: 8 categorie e 53 foto segnaposto (SVG colorati, come nei mockup).
// Cancella e riscrive tutto: da NON usare dopo la migrazione delle foto vere.
//
//   node scripts/dati-di-prova.mjs           → D1 e R2 locali (.wrangler/)
//   node scripts/dati-di-prova.mjs --remote  → D1 e R2 su Cloudflare (serve `wrangler login`)

import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const remoto = process.argv.includes('--remote');
const BUCKET = 'langolodeldecoupage-foto';

// Descrizioni provvisorie: da sostituire con quelle del sito attuale (refusi corretti).
const categorie = [
  { id: 'c1', slug: 'cappelli-e-girasoli', nome: 'Cappelli e Girasoli', descrizione: 'Cappelli di paglia e girasoli decorati a mano.', ordine: 1 },
  { id: 'c2', slug: 'maschere-e-bambole', nome: 'Maschere e Bambole', descrizione: 'Maschere e bambole dipinte e rifinite in decoupage.', ordine: 2 },
  { id: 'c3', slug: 'centrotavola', nome: 'Centrotavola', descrizione: 'Composizioni per la tavola di tutti i giorni e delle feste.', ordine: 3 },
  { id: 'c4', slug: 'piatti', nome: 'Piatti', descrizione: 'Piatti decorativi e piatti centrotavola.', ordine: 4 },
  { id: 'c5', slug: 'tegoline', nome: 'Tegoline', descrizione: 'Piccole tegole decorate, da appendere o regalare.', ordine: 5 },
  { id: 'c6', slug: 'vasi', nome: 'Vasi', descrizione: 'Vasi in vetro e ceramica con decori in carta.', ordine: 6 },
  { id: 'c7', slug: 'quadri', nome: 'Quadri', descrizione: 'Quadri su legno con stucco, malta e carta.', ordine: 7 },
  {
    id: 'c8', slug: 'natale', nome: 'Natale', descrizione: 'Presepi e decorazioni natalizie in decoupage.', ordine: 8,
    primoPianoFino: '2027-01-06',
    primoPianoMessaggio: 'È tempo di Natale: guarda presepi e decorazioni fatti a mano, alcuni sono disponibili.',
  },
];

const quanteFoto = { c1: 6, c2: 5, c3: 7, c4: 6, c5: 5, c6: 6, c7: 6, c8: 12 };
const tinte = ['#C98B6B', '#B9785A', '#D6A57E', '#9C6B53', '#C7A28A', '#A7867A', '#8E6E7E', '#7C8AA6', '#D2B48C', '#B07D62'];
const proporzioni = [[4, 3], [3, 4], [1, 1], [4, 5], [3, 2], [2, 3], [5, 4]];

const slugify = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

function segnaposto(w, h, colore, etichetta) {
  const m = Math.min(w, h) / 6;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${colore}"/><stop offset="1" stop-color="${colore}" stop-opacity=".72"/></linearGradient></defs>
<rect width="${w}" height="${h}" fill="url(#g)"/>
<g fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="${Math.round(w / 160)}">
<circle cx="${w / 2}" cy="${h / 2}" r="${m}"/><path d="M${w / 2 - m} ${h / 2}h${2 * m}M${w / 2} ${h / 2 - m}v${2 * m}"/></g>
<text x="${w / 2}" y="${h - h / 10}" font-family="Georgia,serif" font-size="${Math.round(w / 18)}" fill="#fff" fill-opacity=".85" text-anchor="middle">${etichetta}</text>
</svg>`;
}

// Genera foto e file
const foto = [];
let n = 0;
const base = Date.parse('2026-11-20T10:00:00Z');
for (const cat of categorie) {
  for (let i = 0; i < quanteFoto[cat.id]; i++) {
    const [pw, ph] = proporzioni[(n * 3 + i) % proporzioni.length];
    const w = 1200, h = Math.round((w * ph) / pw);
    const titolo = i % 3 === 2 ? null : `${cat.nome} n. ${i + 1}`;
    const id = `${cat.id}-f${i + 1}`;
    foto.push({
      id,
      categoriaId: cat.id,
      slug: titolo ? slugify(titolo) : `foto-${i + 1}`,
      titolo,
      disponibilita: cat.id === 'c8' ? (i % 4 === 0 ? 'disponibile' : i % 4 === 1 ? 'su-richiesta' : null) : null,
      chiave: `prova/${id}.svg`,
      svg: segnaposto(w, h, tinte[(n + i * 2) % tinte.length], titolo ?? cat.nome),
      larghezza: w,
      altezza: h,
      inEvidenza: (cat.id === 'c8' && i === 0) || (cat.id === 'c6' && i === 1) || (cat.id === 'c7' && i === 0) ? 1 : 0,
      ordine: i,
      // date mescolate, così "Appena aggiunti" mostra categorie diverse
      pubblicataIl: new Date(base - ((n * 37) % 97) * 36e5 * 5).toISOString(),
    });
    n++;
  }
}

// SQL
const q = (v) => (v === null || v === undefined ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`);
const sql = [
  'DELETE FROM foto;',
  'DELETE FROM categorie;',
  ...categorie.map((c) =>
    `INSERT INTO categorie (id, slug, nome, descrizione, ordine, visibile, primo_piano_fino, primo_piano_messaggio) VALUES (${[c.id, c.slug, c.nome, c.descrizione, c.ordine, 1, c.primoPianoFino, c.primoPianoMessaggio].map(q).join(', ')});`),
  ...foto.map((f) =>
    `INSERT INTO foto (id, categoria_id, slug, titolo, disponibilita, chiave_400, chiave_1200, chiave_2400, larghezza, altezza, in_evidenza, ordine, pubblicata_il) VALUES (${[f.id, f.categoriaId, f.slug, f.titolo, f.disponibilita, f.chiave, f.chiave, f.chiave, f.larghezza, f.altezza, f.inEvidenza, f.ordine, f.pubblicataIl].map(q).join(', ')});`),
];

if (!remoto) {
  const { getPlatformProxy } = await import('wrangler');
  const { env, dispose } = await getPlatformProxy();
  for (const f of foto) await env.FOTO.put(f.chiave, f.svg, { httpMetadata: { contentType: 'image/svg+xml' } });
  await env.DB.batch(sql.map((s) => env.DB.prepare(s)));
  await dispose();
  console.log(`Locale: ${categorie.length} categorie e ${foto.length} foto caricate.`);
} else {
  const cartella = join('.wrangler', 'dati-di-prova');
  mkdirSync(cartella, { recursive: true });
  const fileSql = join(cartella, 'dati.sql');
  writeFileSync(fileSql, sql.join('\n'));
  const wrangler = (args) => execFileSync('npx', ['wrangler', ...args], { stdio: ['ignore', 'ignore', 'inherit'] });
  for (const [i, f] of foto.entries()) {
    const file = join(cartella, f.chiave.replace('/', '_'));
    writeFileSync(file, f.svg);
    wrangler(['r2', 'object', 'put', `${BUCKET}/${f.chiave}`, '--file', file, '--content-type', 'image/svg+xml', '--remote']);
    process.stdout.write(`\rR2: ${i + 1}/${foto.length}`);
  }
  console.log();
  wrangler(['d1', 'execute', 'DB', '--remote', '--file', fileSql, '--yes']);
  console.log(`Cloudflare: ${categorie.length} categorie e ${foto.length} foto caricate.`);
}
