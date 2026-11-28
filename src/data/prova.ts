// DATI DI PROVA – da sostituire con D1/API e con le foto vere durante la migrazione.
// Le foto sono segnaposto colorati (SVG), come nei mockup.
// Le descrizioni sono provvisorie: vanno sostituite con quelle del sito attuale (refusi corretti).

import type { Categoria, Foto } from '../lib/tipi';

export const categorie: Categoria[] = [
  { id: 'c1', slug: 'cappelli-e-girasoli', nome: 'Cappelli e Girasoli', descrizione: 'Cappelli di paglia e girasoli decorati a mano.', ordine: 1, visibile: true },
  { id: 'c2', slug: 'maschere-e-bambole', nome: 'Maschere e Bambole', descrizione: 'Maschere e bambole dipinte e rifinite in decoupage.', ordine: 2, visibile: true },
  { id: 'c3', slug: 'centrotavola', nome: 'Centrotavola', descrizione: 'Composizioni per la tavola di tutti i giorni e delle feste.', ordine: 3, visibile: true },
  { id: 'c4', slug: 'piatti', nome: 'Piatti', descrizione: 'Piatti decorativi e piatti centrotavola.', ordine: 4, visibile: true },
  { id: 'c5', slug: 'tegoline', nome: 'Tegoline', descrizione: 'Piccole tegole decorate, da appendere o regalare.', ordine: 5, visibile: true },
  { id: 'c6', slug: 'vasi', nome: 'Vasi', descrizione: 'Vasi in vetro e ceramica con decori in carta.', ordine: 6, visibile: true },
  { id: 'c7', slug: 'quadri', nome: 'Quadri', descrizione: 'Quadri su legno con stucco, malta e carta.', ordine: 7, visibile: true },
  {
    id: 'c8', slug: 'natale', nome: 'Natale', descrizione: 'Presepi e decorazioni natalizie in decoupage.', ordine: 8, visibile: true,
    primoPianoFino: '2027-01-06',
    primoPianoMessaggio: 'È tempo di Natale: guarda presepi e decorazioni fatti a mano, alcuni sono disponibili.',
  },
];

// Tinte calde dei segnaposto (niente verde)
const tinte = ['#C98B6B', '#B9785A', '#D6A57E', '#9C6B53', '#C7A28A', '#A7867A', '#8E6E7E', '#7C8AA6', '#D2B48C', '#B07D62'];
// Proporzioni varie, per vedere la galleria a colonne
const proporzioni: [number, number][] = [[4, 3], [3, 4], [1, 1], [4, 5], [3, 2], [2, 3], [5, 4]];

function segnaposto(w: number, h: number, colore: string, etichetta: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${colore}"/><stop offset="1" stop-color="${colore}" stop-opacity=".72"/></linearGradient></defs>
<rect width="${w}" height="${h}" fill="url(#g)"/>
<g fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="${Math.round(w / 160)}">
<circle cx="${w / 2}" cy="${h / 2}" r="${Math.min(w, h) / 6}"/>
<path d="M${w / 2 - Math.min(w, h) / 6} ${h / 2}h${Math.min(w, h) / 3}M${w / 2} ${h / 2 - Math.min(w, h) / 6}v${Math.min(w, h) / 3}"/></g>
<text x="${w / 2}" y="${h - h / 10}" font-family="Georgia,serif" font-size="${Math.round(w / 18)}" fill="#fff" fill-opacity=".85" text-anchor="middle">${etichetta}</text>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function slugify(testo: string): string {
  return testo
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

const quanteFoto: Record<string, number> = { c1: 6, c2: 5, c3: 7, c4: 6, c5: 5, c6: 6, c7: 6, c8: 12 };

function generaFoto(): Foto[] {
  const elenco: Foto[] = [];
  let n = 0;
  const base = Date.parse('2026-11-20T10:00:00Z');
  for (const cat of categorie) {
    for (let i = 0; i < quanteFoto[cat.id]; i++) {
      const [pw, ph] = proporzioni[(n * 3 + i) % proporzioni.length];
      const w = 1200;
      const h = Math.round((w * ph) / pw);
      const colore = tinte[(n + i * 2) % tinte.length];
      const titolo = i % 3 === 2 ? undefined : `${cat.nome} n. ${i + 1}`;
      const src = segnaposto(w, h, colore, titolo ?? cat.nome);
      elenco.push({
        id: `${cat.id}-f${i + 1}`,
        categoriaId: cat.id,
        slug: titolo ? slugify(titolo) : `foto-${i + 1}`,
        titolo,
        disponibilita: cat.id === 'c8' ? (i % 4 === 0 ? 'disponibile' : i % 4 === 1 ? 'su-richiesta' : undefined) : undefined,
        varianti: { s400: src, s1200: src, s2400: src },
        larghezza: w,
        altezza: h,
        inEvidenza: (cat.id === 'c8' && i === 0) || (cat.id === 'c6' && i === 1) || (cat.id === 'c7' && i === 0),
        ordine: i,
        // date mescolate, così "Appena aggiunti" mostra categorie diverse
        pubblicataIl: new Date(base - ((n * 37) % 97) * 36e5 * 5).toISOString(),
      });
      n++;
    }
  }
  return elenco;
}

export const foto: Foto[] = generaFoto();
