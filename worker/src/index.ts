// The Snag AI server. Everything is under /api on the same address as the website.
import { Hono } from 'hono';
import { createMiddleware } from 'hono/factory';
import { secureHeaders } from 'hono/secure-headers';
import { getAuth, googleReady, type Auth } from './auth';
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

app.notFound((c) => c.json({ error: 'Not found.' }, 404));
app.onError((error, c) => {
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
  scheduled: (_event, env) => cleanUp(env.DB)
} satisfies ExportedHandler<Env>;
