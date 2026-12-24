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
          ANTHROPIC_API_KEY: 'sk-ant-pretend',
          STRIPE_SECRET_KEY: 'sk_test_pretend',
          STRIPE_WEBHOOK_SECRET: 'whsec_pretend',
          STRIPE_MANAGED_PAYMENTS: 'on',
          MIGRATIONS: await readD1Migrations('./migrations')
        }
      }
    }))
  ],
  test: { setupFiles: ['./test/setup.ts'] }
});
