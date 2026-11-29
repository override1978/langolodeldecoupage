# L'Angolo del Decoupage

Nuovo sito vetrina di langolodeldecoupage.app (sostituisce langolodeldecoupage.it). Astro su un Cloudflare Worker, con D1 (categorie e foto) e R2 (file delle foto). Specifiche: hand-off di progettazione in Claude Docs.

## Avvio in locale

Serve Node 20 (`.nvmrc`). D1 e R2 locali stanno in `.wrangler/` (non versionata).

```bash
nvm use
npm install
npm run db:migra     # crea le tabelle nel D1 locale
npm run db:prova     # carica 8 categorie e 53 foto segnaposto (D1 + R2 locali)
npm run importa      # importa i lavori dal vecchio sito WordPress (D1 + R2 locali)
npm run dev          # http://localhost:4321
npm run preview      # build + Worker locale come in produzione: http://localhost:8787
```

Anteprima delle palette per Maria Carla: aggiungere `?palette=blu` o `?palette=prugna` all'indirizzo (base: terracotta).

## Cloudflare

| Risorsa | Nome | Binding |
| --- | --- | --- |
| Worker | `langolodeldecoupage` | – |
| D1 | `langolodeldecoupage` | `DB` |
| R2 | `langolodeldecoupage-foto` | `FOTO` |

- Deploy automatico da GitHub (Workers Builds): comando di build `npm run build`, comando di deploy `npm run deploy:cloudflare` (applica le migrazioni D1 e pubblica).
- Deploy a mano: `npm run deploy`.
- Dati di prova sul D1/R2 veri: `npm run db:prova:remoto` (cancella e riscrive tutto: non usarlo dopo la migrazione delle foto vere).
- Lavori dal vecchio sito sul D1/R2 veri: `npm run importa:remoto` (rilanciabile: sostituisce solo le foto importate `wp-…` e toglie i segnaposto `prova/…`; le foto caricate dalla gestione restano).
- Proposte di titolo e descrizione con Claude: secret `ANTHROPIC_API_KEY` (`npx wrangler secret put ANTHROPIC_API_KEY`; in locale in `.dev.vars`). Senza chiave i pulsanti non compaiono. Per i lavori importati: `node scripts/proponi-titoli.mjs --remote` (crea `revisione-titoli.html`), poi `--remote --applica`.
- Modulo contatti: i messaggi finiscono sempre nella tabella D1 `messaggi`, poi partono per email con Email Routing (mittente `EMAIL_MITTENTE`, destinatario nel secret `EMAIL_DESTINAZIONE`: `npx wrangler secret put EMAIL_DESTINAZIONE`). Il destinatario va verificato in Email Routing → Destination addresses.

## Struttura

- `migrations/` – schema D1 (una migrazione per file, in ordine)
- `scripts/dati-di-prova.mjs` – dati di prova per D1 e R2
- `src/lib/dati.ts` – letture da D1 (`creaDati(env.DB)`)
- `src/pages/` – Home, categorie e schede foto generate dal Worker; Chi sono statica; `img/` serve le foto da R2; `api/` le API pubbliche in sola lettura
- `src/styles/tokens.css` – design system; l'accento si cambia con `data-palette`
- `src/config.ts` – contatti e `preLancio` (noindex finché è `true`)

## Da fare

- Gestione "Aggiungi nuovi lavori" (API di scrittura protette da Cloudflare Access, ridimensionamento nel browser)
- `POST /api/contatti` (il modulo è pronto, l'endpoint no)
- Testi di Home e Chi sono da far rileggere a Maria Carla
- Migrazione da WordPress, redirect 301 dal .it, sitemap
