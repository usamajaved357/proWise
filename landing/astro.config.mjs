// @ts-check
import { defineConfig, envField } from 'astro/config';

// Paddle's values are set in Netlify (Site configuration > Environment variables).
// A build without them stops, so a broken checkout can never go live. While
// developing they are optional: put sandbox values in landing/.env to try checkout.
const developing = process.argv.includes('dev');
const paddle = (/** @type {string} */ name) =>
  envField.string({ context: 'client', access: 'public', ...(developing ? { default: `${name} is not set` } : {}) });

export default defineConfig({
  site: 'https://snagai.pro',
  outDir: './publish',
  // Keep the addresses Google and the extension already use: /privacy.html, /checkout-embed.html ...
  build: { format: 'file' },
  compressHTML: false,
  devToolbar: { enabled: false },
  server: { port: 5500 },
  // On this computer the server runs separately (worker/, port 8787). Live, both share one address.
  vite: { server: { proxy: { '/api': 'http://localhost:8787' } } },
  env: {
    schema: {
      PADDLE_ENVIRONMENT: paddle('PADDLE_ENVIRONMENT'),
      PADDLE_CLIENT_TOKEN: paddle('PADDLE_CLIENT_TOKEN'),
      PADDLE_PRICE_STARTER: paddle('PADDLE_PRICE_STARTER'),
      PADDLE_PRICE_PRO: paddle('PADDLE_PRICE_PRO'),
      PADDLE_PRICE_AGENCY: paddle('PADDLE_PRICE_AGENCY')
    }
  }
});
