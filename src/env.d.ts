/// <reference types="astro/client" />

// Binding e variabili del Worker (vedi wrangler.jsonc e .dev.vars)
interface Env {
  DB: import('@cloudflare/workers-types').D1Database;
  FOTO: import('@cloudflare/workers-types').R2Bucket;
  ASSETS: import('@cloudflare/workers-types').Fetcher;
  ACCESS_TEAM_DOMAIN?: string;
  ACCESS_AUD?: string;
  ADMIN_SVILUPPO?: string;
}

type Runtime = import('@astrojs/cloudflare').Runtime<Env>;

declare namespace App {
  interface Locals extends Runtime {
    utente?: string; // email di chi è entrato nella gestione
  }
}
