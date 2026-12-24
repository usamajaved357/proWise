import { env as testEnv } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { catchUp } from '../src/billing';
import { giveBack, spend } from '../src/credits';
import type { Env } from '../src/env';
import app from '../src/index';
import { buy, credits, pay, stripe, webhook } from './fake-stripe';
import { Browser, SITE, member } from './helpers';

const env = testEnv as unknown as Env;
let count = 0;
async function person() {
  const email = `payer${++count}@example.com`;
  const b = await member(email);
  return { b, user: (await b.me()).data.user as { id: string; email: string } };
}
/** Someone who bought 200 credits, so has 202 with the free ones. */
async function customer() {
  const p = await person();
  await buy(p.b, 'credits_200');
  const paid = pay();
  await webhook('checkout.session.completed', paid.session);
  return { ...p, ...paid };
}
beforeEach(() => { stripe.down = false; stripe.wrongPrice = false; });

describe('free credits', () => {
  it('gives 2 once, and not again after deleting the account', async () => {
    const { b, user } = await person();
    expect((await credits(b)).balance).toBe(2);
    expect((await credits(b)).balance).toBe(2);
    expect((await b.go('/api/auth/delete-user', { password: 'correct horse' })).status).toBe(200);
    const again = await member(user.email);
    expect((await credits(again)).balance).toBe(0);
  });
});

describe('using credits', () => {
  it('takes what the feature costs, and stops when there is not enough', async () => {
    const { b, user } = await customer();
    for (let i = 0; i < 20; i++) expect(await spend(env, user, 'profile', `a${i}`)).toBe('ok');
    expect((await credits(b)).balance).toBe(2);
    expect(await spend(env, user, 'profile', 'too much')).toBe('empty');
    expect(await spend(env, user, 'letter', 'one')).toBe('ok');
    expect((await credits(b)).balance).toBe(1);
  });

  it('gives them back once if the feature fails', async () => {
    const { b, user } = await customer();
    await spend(env, user, 'profile', 'failed');
    expect((await credits(b)).balance).toBe(192);
    await giveBack(env, user.id, 'failed');
    await giveBack(env, user.id, 'failed');
    expect((await credits(b)).balance).toBe(202);
  });

  it('never charges the same request twice', async () => {
    const { b, user } = await person();
    expect(await spend(env, user, 'letter', 'same')).toBe('ok');
    expect(await spend(env, user, 'letter', 'same')).toBe('repeat');
    expect((await credits(b)).balance).toBe(1);
  });

  it('never lets 20 requests at once use more than there is', async () => {
    const { b, user } = await person();
    const results = await Promise.all(Array.from({ length: 20 }, (_, i) => spend(env, user, 'letter', `rush${i}`)));
    expect(results.filter((r) => r === 'ok')).toHaveLength(2);
    expect((await credits(b)).balance).toBe(0);
  });
});

describe('buying credits', () => {
  it('sends the right pack to Stripe, once only, with Stripe handling the tax', async () => {
    const { b, user } = await person();
    const { status, data } = await buy(b, 'credits_1200');
    expect(status).toBe(200);
    expect(data.url).toMatch(/^https:\/\/checkout\.stripe\.test/);
    expect(stripe.sessions.at(-1)).toMatchObject({
      mode: 'payment', line_items: { 0: { price: 'price_credits_1200', quantity: '1' } }, managed_payments: { enabled: 'true' },
      metadata: { app: 'snagai', userId: user.id, pack: 'credits_1200', credits: '1200' }
    });
  });

  it('adds the credits when it is paid, and only once however often Stripe says so', async () => {
    const { b } = await person();
    await buy(b, 'credits_500');
    const open = stripe.sessions.at(-1)!;
    expect((await b.go('/api/credits/refresh', { checkout: open.id })).data).toEqual({ arrived: false });
    expect((await credits(b)).balance).toBe(2);
    const { session } = pay();
    expect((await b.go('/api/credits/refresh', { checkout: session.id })).data).toEqual({ arrived: true });
    await Promise.all([1, 2, 3].map(() => webhook('checkout.session.completed', session)));
    expect(await credits(b)).toMatchObject({ balance: 502, history: [{ kind: 'bought', amount: 500 }, { kind: 'welcome', amount: 2 }] });
  });

  it('adds up when someone buys again', async () => {
    const { b } = await customer();
    await buy(b, 'credits_200');
    await webhook('checkout.session.completed', pay().session);
    expect((await credits(b)).balance).toBe(402);
    expect(stripe.customers.filter((c) => c.id === stripe.sessions.at(-1)!.customer)).toHaveLength(1);
  });

  it('waits for slow payments, such as a bank transfer', async () => {
    const { b } = await person();
    await buy(b, 'credits_200');
    const { session } = pay(false);
    await webhook('checkout.session.completed', session);
    expect((await credits(b)).balance).toBe(2);
    session.payment_status = 'paid';
    await webhook('checkout.session.async_payment_succeeded', session);
    expect((await credits(b)).balance).toBe(202);
  });

  it('catches up at night if a message from Stripe got lost', async () => {
    const { b } = await person();
    await buy(b, 'credits_200');
    pay();
    await catchUp(env);
    expect((await credits(b)).balance).toBe(202);
  });

  it("refuses to charge a price that isn't the one on the site", async () => {
    const { b } = await person();
    stripe.wrongPrice = true;
    const before = stripe.sessions.length;
    expect((await buy(b, 'credits_200')).status).toBe(500);
    expect(stripe.sessions).toHaveLength(before);
  });

  it('says so when payments are not set up', async () => {
    const { b } = await person();
    const cookie = [...b.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
    const request = new Request(`${SITE}/api/credits/buy`, { method: 'POST', headers: { cookie, origin: SITE }, body: '{"pack":"credits_200"}' });
    const reply = await app.fetch(request as never, { ...env, STRIPE_SECRET_KEY: '' }, {} as never);
    expect(reply.status).toBe(503);
    expect(await reply.json()).toMatchObject({ code: 'PAYMENTS_OFF' });
  });
});

describe('refunds', () => {
  it('takes back only what is left, and only once', async () => {
    const { b, user, charge } = await customer();
    await spend(env, user, 'profile', 'r1'); // 192 left
    charge.refunded = true;
    await webhook('charge.refunded', charge);
    expect((await credits(b)).balance).toBe(0);
    await buy(b, 'credits_200');
    await webhook('checkout.session.completed', pay().session);
    await webhook('charge.refunded', charge);
    expect((await credits(b)).balance).toBe(200);
  });

  it('does the same when the bank disputes the payment', async () => {
    const { b, charge } = await customer();
    charge.disputed = true;
    await webhook('charge.dispute.created', { id: 'dp_1', object: 'dispute', charge: charge.id });
    expect((await credits(b)).balance).toBe(2);
  });
});

describe('misuse', () => {
  it('needs a sign-in and our own site', async () => {
    const stranger = new Browser();
    expect((await stranger.go('/api/credits')).status).toBe(401);
    expect((await buy(stranger, 'credits_200')).status).toBe(401);
    const { b } = await person();
    for (const origin of ['https://evil.example', null]) {
      b.origin = origin;
      for (const path of ['buy', 'refresh']) expect((await b.go(`/api/credits/${path}`, { pack: 'credits_200' })).status).toBe(403);
    }
  });

  it("refuses packs that don't exist, and ignores a made-up price, amount or person", async () => {
    const { b, user } = await person();
    for (const pack of ['free', '', 5, null, { id: 'credits_200' }]) expect((await buy(b, pack)).status).toBe(400);
    await b.go('/api/credits/buy', { pack: 'credits_200', price: 1, credits: 99999, userId: 'someone-else' });
    expect(stripe.sessions.at(-1)!.metadata).toMatchObject({ userId: user.id, credits: '200' });
  });

  it("can't claim somebody else's payment", async () => {
    const { session } = await customer();
    const { b } = await person();
    expect((await b.go('/api/credits/refresh', { checkout: session.id })).data).toEqual({ arrived: false });
    expect((await credits(b)).balance).toBe(2);
  });

  it('refuses a forged message from "Stripe"', async () => {
    const { b } = await person();
    await buy(b, 'credits_2500');
    const { session } = pay();
    expect((await webhook('checkout.session.completed', session, 'whsec_guess')).status).toBe(400);
    expect((await new Browser(null).go('/api/stripe/webhook', { type: 'checkout.session.completed', data: { object: session } })).status).toBe(400);
    expect((await credits(b)).balance).toBe(2);
  });

  it('ignores payments that belong to another app', async () => {
    expect((await webhook('checkout.session.completed', { id: 'cs_x', object: 'checkout.session', customer: 'cus_of_other_app' })).status).toBe(200);
    const { b } = await person();
    await buy(b, 'credits_200');
    const { session } = pay();
    session.metadata.app = 'other';
    await webhook('checkout.session.completed', session);
    expect((await credits(b)).balance).toBe(2);
  });

  it('asks Stripe to send the message again if something breaks', async () => {
    const { session } = await customer();
    stripe.down = true;
    expect((await webhook('checkout.session.completed', session)).status).toBe(500);
  });
});
