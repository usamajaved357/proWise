// @ts-check
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://snagai.pro',
  outDir: './publish',
  // Keep the addresses Google and the extension already use: /privacy.html, /checkout-embed.html ...
  build: { format: 'file' },
  compressHTML: false,
  devToolbar: { enabled: false },
  server: { port: 5500 },
  // On this computer the server runs separately (worker/, port 8787). Live, both share one address.
  vite: { server: { proxy: { '/api': 'http://localhost:8787' } } }
});
