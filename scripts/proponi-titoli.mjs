// Titoli e descrizioni proposti da Claude per i lavori importati dal vecchio sito.
//
//   node scripts/proponi-titoli.mjs --remote            → propone (sito vero) e crea revisione-titoli.html
//   node scripts/proponi-titoli.mjs --remote --applica  → scrive in D1 le proposte (dopo averle riviste)
//   (senza --remote lavora sul D1 locale e prende le foto da http://localhost:4321)
//
// Serve ANTHROPIC_API_KEY (variabile d'ambiente oppure .dev.vars).
// Le proposte restano in .wrangler/proposte/proposte.json: si possono correggere a mano prima di applicarle.
// Si può interrompere e rilanciare: le foto già proposte vengono saltate.

import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import * as z from 'zod/v4';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ISTRUZIONI, richiesta } from '../src/lib/proposte-istruzioni.mjs';

const remoto = process.argv.includes('--remote');
const applica = process.argv.includes('--applica');
const tutte = process.argv.includes('--tutte'); // anche le foto caricate dalla gestione, non solo quelle importate
const SITO = remoto ? 'https://langolodeldecoupage.app' : 'http://localhost:4321';
const CARTELLA = join('.wrangler', 'proposte');
const FILE = join(CARTELLA, 'proposte.json');
mkdirSync(CARTELLA, { recursive: true });

const slugify = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
const q = (v) => (v === null || v === undefined ? 'NULL' : `'${String(v).replace(/'/g, "''")}'`);

function d1(sql) {
  const out = execFileSync('npx', ['wrangler', 'd1', 'execute', 'DB', remoto ? '--remote' : '--local', '--json', '--command', sql], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
  return JSON.parse(out)[0].results;
}

const foto = d1(`SELECT f.id, f.slug, f.titolo, f.descrizione, f.chiave_400, f.chiave_1200, f.ordine, f.categoria_id, c.slug AS categoria_slug, c.nome AS categoria, c.ordine AS ordine_cat
  FROM foto f JOIN categorie c ON c.id = f.categoria_id ORDER BY c.ordine, f.ordine`);
const daFare = foto.filter((f) => tutte || f.id.startsWith('wp-'));
const proposte = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : {};

if (!applica) {
  let apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey && existsSync('.dev.vars')) apiKey = readFileSync('.dev.vars', 'utf8').match(/^ANTHROPIC_API_KEY=(.+)$/m)?.[1]?.trim();
  if (!apiKey) { console.error('Manca ANTHROPIC_API_KEY (variabile d\'ambiente o .dev.vars).'); process.exit(1); }
  const client = new Anthropic({ apiKey });
  const Proposta = z.object({ titolo: z.string(), descrizione: z.string() });

  const categorie = [...new Set(daFare.map((f) => f.categoria_id))];
  let fatte = 0;
  // una categoria per volta in sequenza (così ogni titolo tiene conto dei precedenti), categorie in parallelo
  await Promise.all(categorie.map(async (catId) => {
    const lista = daFare.filter((f) => f.categoria_id === catId);
    const fisse = foto.filter((f) => f.categoria_id === catId && !daFare.includes(f) && f.titolo).map((f) => f.titolo);
    for (const f of lista) {
      if (proposte[f.id]) { fatte++; continue; }
      const giaProposti = lista.map((x) => proposte[x.id]?.titolo).filter(Boolean);
      const img = await fetch(`${SITO}/img/${f.chiave_1200}`);
      if (!img.ok) { console.error(`\n${f.id}: foto non trovata (${img.status})`); continue; }
      const dati = Buffer.from(await img.arrayBuffer()).toString('base64');
      const tipo = f.chiave_1200.endsWith('.jpg') ? 'image/jpeg' : 'image/webp';
      try {
        const r = await client.beta.messages.parse({
          model: 'claude-opus-5-5',
          max_tokens: 4096,
          betas: ['server-side-fallback-2026-07-01'],
          fallbacks: 'default',
          output_config: { effort: 'low', format: betaZodOutputFormat(Proposta) },
          system: ISTRUZIONI,
          messages: [{ role: 'user', content: [
            { type: 'image', source: { type: 'base64', media_type: tipo, data: dati } },
            { type: 'text', text: richiesta(f.categoria, [...fisse, ...giaProposti]) },
          ] }],
        });
        if (r.stop_reason === 'refusal' || !r.parsed_output) throw new Error(r.stop_reason);
        proposte[f.id] = {
          titolo: r.parsed_output.titolo.trim().replace(/^["«“]|["»”.]$/g, ''),
          descrizione: r.parsed_output.descrizione.trim(),
        };
        writeFileSync(FILE, JSON.stringify(proposte, null, 1));
      } catch (e) {
        console.error(`\n${f.id}: proposta non riuscita (${e.message ?? e})`);
      }
      process.stdout.write(`\r${++fatte}/${daFare.length}`);
    }
  }));
  console.log(`\nProposte salvate in ${FILE}`);

  // Pagina di revisione: foto, titolo attuale → proposto, descrizione
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  let html = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Revisione titoli</title>
<style>body{font:16px/1.5 system-ui,sans-serif;max-width:1000px;margin:0 auto;padding:16px;background:#F7F4EF;color:#2B2622}
h2{margin-top:32px}.r{display:grid;grid-template-columns:120px 1fr;gap:16px;padding:12px;background:#fff;border-radius:12px;margin:10px 0}
img{width:120px;height:120px;object-fit:cover;border-radius:8px}.v{color:#8a7f76;text-decoration:line-through}.n{font-weight:600;font-size:18px}.d{color:#4a423c}.id{color:#b0a69d;font-size:12px}</style>
<h1>Titoli e descrizioni proposti</h1><p>${Object.keys(proposte).length} lavori. Le proposte non sono ancora sul sito.</p>`;
  let cat = '';
  for (const f of daFare) {
    if (f.categoria !== cat) { cat = f.categoria; html += `<h2>${esc(cat)}</h2>`; }
    const p = proposte[f.id];
    html += `<div class="r"><img src="${SITO}/img/${esc(f.chiave_400 ?? f.chiave_1200)}" loading="lazy" alt=""><div>
<div class="v">${esc(f.titolo ?? 'senza titolo')}</div><div class="n">${esc(p?.titolo ?? '— nessuna proposta —')}</div>
<div class="d">${esc(p?.descrizione ?? '')}</div><div class="id">${f.id}</div></div></div>`;
  }
  writeFileSync('revisione-titoli.html', html);
  console.log('Pagina di revisione: revisione-titoli.html');
} else {
  // Applica: nuovi titoli, descrizioni e indirizzi; i vecchi indirizzi rimandano ai nuovi
  const sql = [];
  const ora = new Date().toISOString();
  const occupati = new Map(); // categoria → slug già usati
  for (const f of foto) {
    if (!occupati.has(f.categoria_id)) occupati.set(f.categoria_id, new Set());
    if (!proposte[f.id] || !daFare.includes(f)) occupati.get(f.categoria_id).add(f.slug);
  }
  let n = 0;
  for (const f of daFare) {
    const p = proposte[f.id];
    if (!p) continue;
    const usati = occupati.get(f.categoria_id);
    const base = slugify(p.titolo) || f.slug;
    let slug = base;
    for (let i = 2; usati.has(slug); i++) slug = `${base}-${i}`;
    usati.add(slug);
    sql.push(`UPDATE foto SET titolo = ${q(p.titolo.slice(0, 120))}, descrizione = ${q(p.descrizione.slice(0, 1000))}, slug = ${q(slug)} WHERE id = ${q(f.id)};`);
    if (slug !== f.slug) sql.push(`INSERT OR REPLACE INTO foto_alias (categoria_slug, slug, foto_id, creato_il) VALUES (${q(f.categoria_slug)}, ${q(f.slug)}, ${q(f.id)}, ${q(ora)});`);
    n++;
  }
  // un indirizzo nuovo non può restare anche un alias
  sql.push(`DELETE FROM foto_alias WHERE EXISTS (SELECT 1 FROM foto f JOIN categorie c ON c.id = f.categoria_id WHERE c.slug = foto_alias.categoria_slug AND f.slug = foto_alias.slug);`);
  const fileSql = join(CARTELLA, 'applica.sql');
  writeFileSync(fileSql, sql.join('\n'));
  execFileSync('npx', ['wrangler', 'd1', 'execute', 'DB', remoto ? '--remote' : '--local', '--file', fileSql, '--yes'], { stdio: ['ignore', 'ignore', 'inherit'] });
  console.log(`${n} lavori aggiornati (${remoto ? 'sito vero' : 'locale'}).`);
}
