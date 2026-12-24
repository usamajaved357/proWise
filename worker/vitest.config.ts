import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [
    cloudflareTest(async () => ({
      wrangler: { configPath: './wrangler.jsonc' },
      miniflare: {
        bindings: {
          SITE_URL: 'https://snagai.test',
          EMAIL_MODE: 'log',
          BETTER_AUTH_SECRET: 'test-secret-test-secret-test-secret-1234',
          GOOGLE_CLIENT_SECRET: '',
          MIGRATIONS: await readD1Migrations('./migrations')
        }
      }
    }))
  ],
  test: { setupFiles: ['./test/setup.ts'] }
});
