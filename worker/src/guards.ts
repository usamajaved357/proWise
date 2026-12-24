// Who may call us.
import { createMiddleware } from 'hono/factory';
import type { App } from './app';
import { getAuth, trustedOrigins } from './auth';

/** Lets a request through only with a valid sign-in. The account always comes from here, never from the request. */
export const signedIn = createMiddleware<App>(async (c, next) => {
  const session = await getAuth(c.env).api.getSession({ headers: c.req.raw.headers });
  if (!session) return c.json({ error: 'Please sign in.', code: 'SIGN_IN' }, 401);
  c.set('user', session.user);
  await next();
});

/** Anything that changes something must come from our own site or extension, not from a page somebody else made. */
export const fromUs = createMiddleware<App>(async (c, next) => {
  if (!trustedOrigins(c.env).includes(c.req.header('origin') ?? '')) return c.json({ error: 'Not allowed.' }, 403);
  await next();
});
