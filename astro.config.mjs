// @ts-check
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://langolodeldecoupage.app',
  // Indirizzi senza barra finale (/lavori/natale), come da hand-off: un solo URL per pagina
  trailingSlash: 'never',
  build: { format: 'file' },
  devToolbar: { enabled: false },
});
