import { describe, expect, it } from 'vitest';
import { cleanUp } from '../src/index';
import { Browser, DB, SITE, email, inbox, member } from './helpers';

describe('signing up and in', () => {
  it('needs the email confirmed before anything works', async () => {
    const b = new Browser();
    expect((await b.signUp('new@example.com')).status).toBe(200);
    expect((await b.me()).status).toBe(401);
    expect((await b.signIn('new@example.com')).status).toBe(403);
    const confirmed = await b.go((await email('new@example.com', /Confirm/)).url);
    expect(confirmed.status).toBe(302);
    expect(confirmed.headers.get('location')).toBe('/account.html');
    expect((await b.me()).data.user).toMatchObject({ email: 'new@example.com', emailVerified: true });
  });

  it('treats capital letters in an email as the same account', async () => {
    await member('Capital@Example.com');
    const b = new Browser();
    expect((await b.signIn('CAPITAL@example.com')).status).toBe(200);
    expect((await b.me()).data.user.email).toBe('capital@example.com');
  });

  it('keeps the sign-in cookie away from scripts and plain connections', async () => {
    const b = await member('cookie@example.com');
    const cookie = (await b.signIn('cookie@example.com')).headers.getSetCookie().find((c) => c.includes('session_token'))!;
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/Secure/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
  });

  it('stores passwords scrambled', async () => {
    await member('stored@example.com', 'my secret password');
    const { results } = await DB.prepare('select password from account').all<{ password: string }>();
    expect(results.length).toBeGreaterThan(0);
    for (const row of results) expect(row.password).toMatch(/^[0-9a-f]{32}:[0-9a-f]{128}$/);
  });

  it('refuses short passwords', async () => {
    expect((await new Browser().signUp('short@example.com', '1234567')).status).toBe(400);
  });

  it('signs out', async () => {
    const b = await member('out@example.com');
    const copy = new Map(b.cookies);
    await b.go('/api/auth/sign-out', {});
    expect((await b.me()).status).toBe(401);
    b.cookies = copy; // the old cookie is dead too, not just forgotten
    expect((await b.me()).status).toBe(401);
  });
});

describe('trying to get into someone else\'s account', () => {
  it('knowing an email gives nothing (the hole in the old server)', async () => {
    await member('victim@example.com');
    const thief = new Browser();
    for (const attempt of [
      thief.go('/api/me?email=victim@example.com'),
      thief.go('/api/me', undefined, { 'x-license-key': 'victim@example.com', authorization: 'Bearer victim@example.com' })
    ]) expect((await attempt).status).toBe(401);
  });

  it('a made-up or changed cookie is refused', async () => {
    const b = await member('forge@example.com');
    const [name, value] = [...b.cookies].find(([k]) => k.includes('session_token'))!;
    b.cookies.set(name, value.replace(/^./, (c) => (c === 'a' ? 'b' : 'a')));
    expect((await b.me()).status).toBe(401);
  });

  it('sign-up does not reveal who has an account, and tells the owner', async () => {
    await member('known@example.com');
    const known = await new Browser().signUp('known@example.com', 'another password');
    const unknown = await new Browser().signUp('unknown@example.com', 'another password');
    expect(known.status).toBe(unknown.status);
    expect(Object.keys(known.data).sort()).toEqual(Object.keys(unknown.data).sort());
    expect(Object.keys(known.data.user).sort()).toEqual(Object.keys(unknown.data.user).sort());
    await email('known@example.com', /already have/);
    expect((await new Browser().signIn('known@example.com', 'another password')).status).toBe(401);
  });

  it('signing up again without having confirmed gives a link to finish, never the new password', async () => {
    const first = await new Browser().signUp('twice@example.com', 'the first password');
    const b = new Browser();
    const again = await b.signUp('twice@example.com', 'the second password');
    expect([again.status, Object.keys(again.data.user).sort()]).toEqual([first.status, Object.keys(first.data.user).sort()]);
    const landed = await b.go((await email('twice@example.com', /Finish your/)).url);
    expect(inbox.some((m) => m.to === 'twice@example.com' && /already have/.test(m.subject))).toBe(false);
    const target = new URL(landed.headers.get('location')!, SITE);
    expect([target.pathname, target.searchParams.get('new')]).toEqual(['/reset-password.html', '1']);
    // Until the link is used, neither password opens anything.
    expect((await b.signIn('twice@example.com', 'the first password')).status).toBe(403);
    expect((await b.signIn('twice@example.com', 'the second password')).status).toBe(401);
    expect((await b.go('/api/auth/reset-password', { newPassword: 'chosen from my inbox', token: target.searchParams.get('token') })).status).toBe(200);
    expect((await b.signIn('twice@example.com', 'the first password')).status).toBe(401);
    expect((await b.signIn('twice@example.com', 'chosen from my inbox')).status).toBe(200);
    expect((await b.me()).data.user).toMatchObject({ email: 'twice@example.com', emailVerified: true });
  });

  it('"forgot password" finishes an account that was never confirmed', async () => {
    const b = new Browser();
    await b.signUp('forgot@example.com');
    await b.go('/api/auth/request-password-reset', { email: 'forgot@example.com', redirectTo: '/reset-password.html' });
    const landed = await b.go((await email('forgot@example.com', /Finish your/)).url);
    const token = new URL(landed.headers.get('location')!, SITE).searchParams.get('token');
    expect((await b.go('/api/auth/reset-password', { newPassword: 'a brand new one', token })).status).toBe(200);
    expect((await b.signIn('forgot@example.com', 'a brand new one')).status).toBe(200);
  });

  it('wrong password and unknown email look the same', async () => {
    await member('same@example.com');
    const wrong = await new Browser().signIn('same@example.com', 'not the password');
    const nobody = await new Browser().signIn('nobody@example.com', 'not the password');
    expect([wrong.status, wrong.data]).toEqual([nobody.status, nobody.data]);
  });

  it('guessing passwords gets blocked, and only for the guesser', async () => {
    await member('guess@example.com');
    const guesser = new Browser();
    const codes: number[] = [];
    for (let i = 0; i < 12; i++) codes.push((await guesser.signIn('guess@example.com', `guess number ${i}`)).status);
    expect(codes.slice(0, 8).every((c) => c === 401)).toBe(true);
    expect(codes.slice(8).every((c) => c === 429)).toBe(true);
    expect((await new Browser().signIn('guess@example.com')).status).toBe(200);
  });

  it('another website cannot act with a visitor\'s cookies', async () => {
    const b = await member('csrf@example.com');
    b.origin = 'https://evil.example';
    expect((await b.go('/api/auth/change-email', { newEmail: 'evil@example.com' })).status).toBe(403);
    expect((await b.go('/api/auth/sign-out', {})).status).toBe(403);
    expect((await b.me()).headers.get('access-control-allow-origin')).toBeNull();
  });

  it('links in emails cannot send people to another website', async () => {
    const b = new Browser();
    expect((await b.go('/api/auth/request-password-reset', { email: 'a@example.com', redirectTo: 'https://evil.example/x' })).status).toBe(403);
    expect((await b.go('/api/auth/sign-in/email', { email: 'a@example.com', password: 'whatever1', callbackURL: 'https://evil.example' })).status).toBe(403);
  });

  it('only our extension is trusted, not any extension', async () => {
    const b = await member('ext@example.com');
    b.origin = 'chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
    expect((await b.go('/api/auth/sign-out', {})).status).toBe(403);
    b.origin = 'chrome-extension://ofkoamemnfkojlpbdbpdfpampppgodde';
    expect((await b.go('/api/auth/sign-out', {})).status).toBe(200);
  });
});

describe('changing things', () => {
  it('resets a forgotten password once, and signs out every browser', async () => {
    const old = await member('reset@example.com');
    const b = new Browser();
    expect((await b.go('/api/auth/request-password-reset', { email: 'reset@example.com', redirectTo: '/reset-password.html' })).status).toBe(200);
    const landed = await b.go((await email('reset@example.com', /Reset/)).url);
    const target = new URL(landed.headers.get('location')!, SITE);
    expect(target.pathname).toBe('/reset-password.html');
    const token = target.searchParams.get('token');
    expect((await b.go('/api/auth/reset-password', { newPassword: 'a brand new one', token })).status).toBe(200);
    expect((await b.go('/api/auth/reset-password', { newPassword: 'used it twice!', token })).status).toBe(400);
    expect((await old.me()).status).toBe(401);
    expect((await b.signIn('reset@example.com')).status).toBe(401);
    expect((await b.signIn('reset@example.com', 'a brand new one')).status).toBe(200);
  });

  it('asking to reset an unknown email says the same and sends nothing', async () => {
    await member('real@example.com');
    const ask = (address: string) => new Browser().go('/api/auth/request-password-reset', { email: address, redirectTo: '/reset-password.html' });
    const [real, ghost] = [await ask('real@example.com'), await ask('ghost@example.com')];
    expect([real.status, real.data]).toEqual([ghost.status, ghost.data]);
    await email('real@example.com', /Reset/);
    expect(inbox.some((m) => m.to === 'ghost@example.com')).toBe(false);
  });

  it('changes the password only with the current one, and can sign out the others', async () => {
    const a = await member('change@example.com');
    const other = new Browser();
    await other.signIn('change@example.com');
    expect((await a.go('/api/auth/change-password', { currentPassword: 'wrong one', newPassword: 'the next password' })).status).toBe(400);
    expect((await a.go('/api/auth/change-password', { currentPassword: 'correct horse', newPassword: 'the next password', revokeOtherSessions: true })).status).toBe(200);
    expect((await a.me()).status).toBe(200);
    expect((await other.me()).status).toBe(401);
  });

  it('changes the email only after both addresses agree', async () => {
    const b = await member('before@example.com');
    expect((await b.go('/api/auth/change-email', { newEmail: 'after@example.com', callbackURL: '/account.html' })).status).toBe(200);
    expect((await b.me()).data.user.email).toBe('before@example.com');
    await b.go((await email('before@example.com', /new email/)).url);
    expect((await b.me()).data.user.email).toBe('before@example.com');
    await b.go((await email('after@example.com', /Confirm your email/)).url);
    expect((await b.me()).data.user.email).toBe('after@example.com');
  });

  it('deletes the account and everything with it', async () => {
    const b = await member('delete@example.com');
    const id = (await b.me()).data.user.id;
    expect((await b.go('/api/auth/delete-user', { password: 'wrong one' })).status).toBe(400);
    expect((await b.go('/api/auth/delete-user', { password: 'correct horse' })).status).toBe(200);
    for (const table of ['user', 'session', 'account']) {
      const left = await DB.prepare(`select count(*) as n from "${table}" where ${table === 'user' ? 'id' : '"userId"'} = ?`).bind(id).first<{ n: number }>();
      expect(left!.n).toBe(0);
    }
  });
});

describe('the rest', () => {
  it('clears out what has expired, and only that', async () => {
    const b = await member('clean@example.com');
    const id = (await b.me()).data.user.id;
    const stored = await DB.prepare('select "expiresAt" from "session" where "userId" = ?').bind(id).first<{ expiresAt: string }>();
    expect(stored!.expiresAt).toMatch(/^\d{4}-\d\d-\d\dT[\d:.]+Z$/); // the clean-up compares dates in this form
    await cleanUp(DB);
    expect((await b.me()).status).toBe(200);
    await cleanUp(DB, new Date(Date.now() + 31 * 24 * 60 * 60 * 1000));
    expect((await b.me()).status).toBe(401);
    expect(await DB.prepare('select count(*) as n from "rateLimit"').first()).toEqual({ n: 0 });
  });
  it('hides the Google button until it is set up', async () => {
    expect((await new Browser().go('/api/options')).data).toEqual({ google: false });
  });
  it('answers unknown addresses plainly', async () => {
    expect(await new Browser().go('/api/nope')).toMatchObject({ status: 404, data: { error: 'Not found.' } });
  });
});
