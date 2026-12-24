// The Snag AI server. Everything is under /api on the same address as the website.
import { Hono } from 'hono';
import { createMiddleware } from 'hono/factory';
import { secureHeaders } from 'hono/secure-headers';
import { COSTS } from '../../landing/src/data/plans.js';
import { getAuth, googleReady, trustedOrigins, type Auth } from './auth';
import { PaymentsOff, billingOf, catchUp, checkoutUrl, handleWebhook, isItem, paymentsReady, portalUrl, sync } from './billing';
import { balance, history } from './credits';
import type { Env } from './env';

type Session = NonNullable<Awaited<ReturnType<Auth['api']['getSession']>>>;
type App = { Bindings: Env; Variables: { user: Session['user'] } };

/** Lets a request through only with a valid sign-in. The account always comes from here, never from the request. */
export const signedIn = createMiddleware<App>(async (c, next) => {
  const session = await getAuth(c.env).api.getSession({ headers: c.req.raw.headers });
  if (!session) return c.json({ error: 'Please sign in.', code: 'SIGN_IN' }, 401);
  c.set('user', session.user);
  await next();
});

/** Anything that changes something must come from our own site or extension, not from a page somebody else made. */
const fromUs = createMiddleware<App>(async (c, next) => {
  if (!trustedOrigins(c.env).includes(c.req.header('origin') ?? '')) return c.json({ error: 'Not allowed.' }, 403);
  await next();
});

const notTooOften = createMiddleware<App>(async (c, next) => {
  const { success } = await c.env.BILLING_LIMIT.limit({ key: c.get('user').id });
  if (!success) return c.json({ error: 'Too many tries.' }, 429);
  await next();
});

const app = new Hono<App>();
app.use('/api/*', secureHeaders());
app.use('/api/*', async (c, next) => {
  await next();
  c.header('Cache-Control', 'no-store');
});

app.get('/api/health', (c) => c.json({ ok: true }));
app.get('/api/options', (c) => c.json({ google: googleReady(c.env) }));
app.on(['GET', 'POST'], '/api/auth/*', (c) => getAuth(c.env).handler(c.req.raw));

app.get('/api/me', signedIn, (c) => {
  const { id, name, email, emailVerified, image, createdAt } = c.get('user');
  return c.json({ user: { id, name, email, emailVerified, image, createdAt } });
});

// Plan and credits
app.get('/api/billing', signedIn, async (c) => {
  const user = c.get('user');
  const [credits, billing, entries] = [await balance(c.env, user), await billingOf(c.env, user.id), await history(c.env, user.id)];
  const { plan = null, status = null, periodEnd = null, endsAt = null, nextPlan = null } = billing ?? {};
  return c.json({ ready: paymentsReady(c.env), plan, status, periodEnd, endsAt, nextPlan, credits, history: entries, costs: COSTS });
});
app.post('/api/billing/checkout', signedIn, fromUs, notTooOften, async (c) => {
  const { item } = await c.req.json<{ item?: unknown }>().catch(() => ({ item: undefined }));
  if (!isItem(item)) return c.json({ error: 'Unknown plan.' }, 400);
  return c.json({ url: await checkoutUrl(c.env, c.get('user'), item) });
});
app.post('/api/billing/portal', signedIn, fromUs, notTooOften, async (c) => c.json({ url: await portalUrl(c.env, c.get('user')) }));
// Back from Stripe: read the result now instead of waiting for its message.
app.post('/api/billing/refresh', signedIn, fromUs, notTooOften, async (c) => {
  await sync(c.env, c.get('user').id);
  return c.json({ ok: true });
});
app.post('/api/stripe/webhook', async (c) => {
  const result = await handleWebhook(c.env, await c.req.text(), c.req.header('stripe-signature'));
  return result === 'ok' ? c.json({ ok: true }) : c.json({ error: 'Bad signature.' }, 400);
});

app.notFound((c) => c.json({ error: 'Not found.' }, 404));
app.onError((error, c) => {
  if (error instanceof PaymentsOff) return c.json({ error: "Payments aren't set up yet.", code: 'PAYMENTS_OFF' }, 503);
  console.error(error);
  return c.json({ error: 'Something went wrong. Please try again.' }, 500);
});

/** Every night: forget expired sign-ins, old links and old attempt counts. */
export async function cleanUp(db: D1Database, now = new Date()): Promise<void> {
  const time = now.toISOString();
  await db.batch([
    db.prepare('delete from "session" where "expiresAt" < ?').bind(time),
    db.prepare('delete from "verification" where "expiresAt" < ?').bind(time),
    db.prepare('delete from "rateLimit" where "lastRequest" < ?').bind(now.getTime() - 24 * 60 * 60 * 1000)
  ]);
}

export default {
  fetch: app.fetch,
  scheduled: async (_event, env) => {
    await cleanUp(env.DB);
    await catchUp(env);
  }
} satisfies ExportedHandler<Env>;
