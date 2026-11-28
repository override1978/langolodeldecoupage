/// <reference types="astro/client" />

// Binding del Worker (vedi wrangler.jsonc)
interface Env {
  DB: import('@cloudflare/workers-types').D1Database;
  FOTO: import('@cloudflare/workers-types').R2Bucket;
  ASSETS: import('@cloudflare/workers-types').Fetcher;
}

type Runtime = import('@astrojs/cloudflare').Runtime<Env>;

declare namespace App {
  interface Locals extends Runtime {}
}
