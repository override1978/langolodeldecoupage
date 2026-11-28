// @ts-check
import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';

// Pagine statiche per default (Chi sono, 404); Home, categorie e schede foto
// sono generate dal Worker a ogni visita leggendo D1 (export const prerender = false).
export default defineConfig({
  site: 'https://langolodeldecoupage.app',
  // Indirizzi senza barra finale (/lavori/natale), come da hand-off: un solo URL per pagina
  trailingSlash: 'never',
  build: { format: 'file' },
  adapter: cloudflare({
    // in sviluppo `astro dev` usa D1 e R2 locali (cartella .wrangler/)
    platformProxy: { enabled: true },
    imageService: 'passthrough',
  }),
  devToolbar: { enabled: false },
});
