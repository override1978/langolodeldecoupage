/// <reference types="astro/client" />

// Binding e variabili del Worker (vedi wrangler.jsonc e .dev.vars)
interface Env {
  DB: import('@cloudflare/workers-types').D1Database;
  FOTO: import('@cloudflare/workers-types').R2Bucket;
  ASSETS: import('@cloudflare/workers-types').Fetcher;
  ACCESS_TEAM_DOMAIN?: string;
  ACCESS_AUD?: string;
  ADMIN_SVILUPPO?: string;
  // Modulo contatti
  EMAIL?: import('@cloudflare/workers-types').SendEmail;     // Email Routing (send_email)
  EMAIL_MITTENTE?: string;                                   // es. sito@langolodeldecoupage.app
  EMAIL_DESTINAZIONE?: string;                               // secret: casella di Maria Carla
  ANTHROPIC_API_KEY?: string;                                // secret: proposte di titolo e descrizione
  LIMITE_CONTATTI?: import('@cloudflare/workers-types').RateLimit;
  LIMITE_MI_PIACE?: import('@cloudflare/workers-types').RateLimit;
}

type Runtime = import('@astrojs/cloudflare').Runtime<Env>;

declare namespace App {
  interface Locals extends Runtime {
    utente?: string; // email di chi è entrato nella gestione
  }
}
