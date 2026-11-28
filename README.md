# L'Angolo del decoupage

Nuovo sito vetrina di langolodeldecoupage.app (sostituisce langolodeldecoupage.it; Astro). Specifiche: hand-off di progettazione in Claude Docs.

## Avvio

Serve Node 20 (`.nvmrc`).

```bash
nvm use
npm install
npm run dev      # http://localhost:4321
npm run build    # sito statico in dist/
```

Anteprima delle palette per Maria Carla: aggiungere `?palette=blu` o `?palette=prugna` all'indirizzo (base: terracotta).

## Struttura

- `src/styles/tokens.css` – design system (colori, font, misure); l'accento si cambia con `data-palette`
- `src/data/prova.ts` – **dati di prova** (segnaposto colorati, descrizioni provvisorie)
- `src/lib/dati.ts` – accesso ai dati: oggi i dati di prova, domani D1/API con le stesse funzioni
- `src/config.ts` – contatti (email, Facebook, Flickr ancora da compilare)
- `src/pages/` – Home, Chi sono, `/lavori/[slug]` (galleria + lightbox), 404

## Da fare

- Testi di Home e Chi sono da far rileggere a Maria Carla (oggi provvisori)
- Backend su Cloudflare: Worker + D1 + R2, login gestione con Cloudflare Access
- `POST /api/contatti` (il modulo è pronto, l'endpoint no)
- Gestione "Aggiungi nuovi lavori", migrazione da WordPress, redirect 301, sitemap
