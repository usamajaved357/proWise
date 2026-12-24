import { env as testEnv } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { catchUp } from '../src/billing';
import { giveBack, spend } from '../src/credits';
import type { Env } from '../src/env';
import app from '../src/index';
import { DAY, billing, buy, now, payCheckout, refund, renew, stripe, upgrade, webhook } from './fake-stripe';
import { Browser, DB, SITE, member } from './helpers';

const env = testEnv as unknown as Env;
let count = 0;
async function person() {
  const email = `payer${++count}@example.com`;
  const b = await member(email);
  return { b, user: (await b.me()).data.user as { id: string; email: string } };
}
async function subscriber(item: string, daysAgo = 0) {
  const p = await person();
  await buy(p.b, item);
  const { sub, session } = payCheckout(daysAgo);
  await webhook('customer.subscription.created', sub);
  return { ...p, sub, session };
}
beforeEach(() => { stripe.down = false; stripe.wrongPrice = false; });

describe('free credits', () => {
  it('gives 2 once, and not again after deleting the account', async () => {
    const { b, user } = await person();
    expect((await billing(b)).credits).toMatchObject({ monthly: 0, extra: 2 });
    expect((await billing(b)).credits.extra).toBe(2);
    expect((await b.go('/api/auth/delete-user', { password: 'correct horse' })).status).toBe(200);
    const again = await member(user.email);
    expect((await billing(again)).credits).toMatchObject({ monthly: 0, extra: 0 });
  });
});

describe('using credits', () => {
  it('uses monthly credits first, then extra ones', async () => {
    const { b, user } = await subscriber('starter');
    for (let i = 0; i < 14; i++) expect(await spend(env, user, 'profile', `a${i}`)).toBe('ok');
    expect(await spend(env, user, 'profile', 'last')).toBe('ok'); // 150 used
    expect((await billing(b)).credits).toMatchObject({ monthly: 0, extra: 2, allowance: 150 });
    expect(await spend(env, user, 'profile', 'too much')).toBe('empty');
    expect(await spend(env, user, 'letter', 'one')).toBe('ok');
    expect((await billing(b)).credits.extra).toBe(1);
  });

  it('splits one audit across both kinds, and gives both back if it fails', async () => {
    const { b, user } = await subscriber('starter');
    for (let i = 0; i < 14; i++) await spend(env, user, 'profile', `b${i}`);
    await spend(env, user, 'letter', 'x'); // 9 monthly + 2 extra left
    expect(await spend(env, user, 'profile', 'split')).toBe('ok');
    expect((await billing(b)).credits).toMatchObject({ monthly: 0, extra: 1 });
    await giveBack(env, user.id, 'split');
    await giveBack(env, user.id, 'split');
    expect((await billing(b)).credits).toMatchObject({ monthly: 9, extra: 2 });
  });

  it('never charges the same request twice', async () => {
    const { b, user } = await person();
    expect(await spend(env, user, 'letter', 'same')).toBe('ok');
    expect(await spend(env, user, 'letter', 'same')).toBe('repeat');
    expect((await billing(b)).credits.extra).toBe(1);
  });

  it('never lets 20 requests at once use more than there is', async () => {
    const { b, user } = await person();
    const results = await Promise.all(Array.from({ length: 20 }, (_, i) => spend(env, user, 'letter', `rush${i}`)));
    expect(results.filter((r) => r === 'ok')).toHaveLength(2);
    expect((await billing(b)).credits.extra).toBe(0);
  });
});

describe('buying a plan', () => {
  it('sends the right plan to Stripe and fills the credits once it is paid', async () => {
    const { b, user } = await person();
    const { status, data } = await buy(b, 'pro');
    expect(status).toBe(200);
    expect(data.url).toMatch(/^https:\/\/checkout\.stripe\.test/);
    expect(stripe.calls.findLast((c) => c.path === '/v1/checkout/sessions' && c.method === 'POST')!.body).toMatchObject({
      mode: 'subscription', line_items: { 0: { price: 'price_pro', quantity: '1' } }, metadata: { app: 'snagai', userId: user.id, item: 'pro' },
      managed_payments: { enabled: 'true' }, success_url: `${SITE}/account.html?paid=pro`
    });
    await b.go('/api/billing/refresh', {}); // back without paying
    expect(await billing(b)).toMatchObject({ plan: null, credits: { monthly: 0 } });

    const { sub } = payCheckout();
    await b.go('/api/billing/refresh', {});
    expect(await billing(b)).toMatchObject({ plan: 'pro', status: 'active', credits: { monthly: 800, extra: 2, allowance: 800 } });
    // Stripe's own messages arrive later, all at once and more than once
    await Promise.all(['customer.subscription.created', 'invoice.paid', 'customer.subscription.updated', 'invoice.paid'].map((type) => webhook(type, sub)));
    expect((await billing(b)).credits.monthly).toBe(800);
  });

  it('never sells a second plan: it opens the billing page instead', async () => {
    const { b, sub } = await subscriber('starter');
    expect((await buy(b, 'pro')).data.url).toBe('https://billing.stripe.test/p');
    expect(stripe.calls.at(-1)!.body).toMatchObject({ configuration: 'bpc_ours', flow_data: { type: 'subscription_update', subscription_update: { subscription: sub.id } } });
  });

  it('closes a checkout left open in another tab', async () => {
    const { b } = await person();
    await buy(b, 'pro');
    const first = stripe.sessions.at(-1)!;
    await buy(b, 'agency');
    expect(first.status).toBe('expired');
    expect(stripe.sessions.at(-1)!.status).toBe('open');
  });

  it("refuses to charge a price that isn't the one on the site", async () => {
    const { b } = await person();
    stripe.wrongPrice = true;
    const before = stripe.sessions.length;
    expect((await buy(b, 'pro')).status).toBe(500);
    expect(stripe.sessions).toHaveLength(before);
  });

  it('says so when payments are not set up', async () => {
    const { b } = await person();
    const cookie = [...b.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
    const request = new Request(`${SITE}/api/billing/checkout`, { method: 'POST', headers: { cookie, origin: SITE }, body: '{"item":"pro"}' });
    const reply = await app.fetch(request as never, { ...env, STRIPE_SECRET_KEY: '' }, {} as never);
    expect(reply.status).toBe(503);
    expect(await reply.json()).toMatchObject({ code: 'PAYMENTS_OFF' });
  });
});

describe('month by month', () => {
  it('replaces the leftovers when the next month is paid', async () => {
    const { b, user, sub } = await subscriber('pro');
    await spend(env, user, 'profile', 'm1');
    expect((await billing(b)).credits.monthly).toBe(790);
    await webhook('invoice.paid', renew(sub, 'pro'));
    expect((await billing(b)).credits).toMatchObject({ monthly: 800, allowance: 800 });
  });

  it('gives nothing new when the payment fails', async () => {
    const { b, user, sub } = await subscriber('pro');
    await spend(env, user, 'profile', 'f1');
    await webhook('invoice.payment_failed', renew(sub, 'pro', false));
    expect(await billing(b)).toMatchObject({ status: 'past_due', credits: { monthly: 790 } });
  });

  it('adds a fair share of credits for an upgrade halfway through', async () => {
    const { b, user, sub } = await subscriber('starter', 15);
    await spend(env, user, 'profile', 'u1');
    const invoice = upgrade(sub, 'starter', 'pro');
    await webhook('invoice.paid', invoice);
    await webhook('customer.subscription.updated', sub);
    expect(await billing(b)).toMatchObject({ plan: 'pro', credits: { monthly: 140 + 325, allowance: 150 + 325 } });
  });

  it('shows a smaller plan that starts next month, without changing this one', async () => {
    const { b, sub } = await subscriber('agency');
    const { current_period_start: start, current_period_end: end } = sub.items.data[0];
    stripe.schedules.push({ id: 'sched1', current_phase: { start_date: start }, phases: [
      { start_date: start, items: [{ price: { product: 'snagai_agency' } }] }, { start_date: end, items: [{ price: { product: 'snagai_starter' } }] }] });
    sub.schedule = 'sched1';
    await webhook('customer.subscription.updated', sub);
    expect(await billing(b)).toMatchObject({ plan: 'agency', nextPlan: 'starter', credits: { monthly: 1500 } });
  });

  it('keeps a cancelled plan until its last day, then stops it but keeps extra credits', async () => {
    const { b, sub } = await subscriber('pro');
    sub.cancel_at_period_end = true;
    await webhook('customer.subscription.updated', sub);
    expect(await billing(b)).toMatchObject({ plan: 'pro', endsAt: sub.items.data[0].current_period_end, credits: { monthly: 800 } });
    sub.status = 'canceled';
    await webhook('customer.subscription.deleted', sub);
    expect(await billing(b)).toMatchObject({ plan: null, credits: { monthly: 0, extra: 2, allowance: 0 } });
  });

  it('catches up at night if a message from Stripe got lost', async () => {
    const { b, user, sub } = await subscriber('pro');
    await spend(env, user, 'profile', 'n1');
    renew(sub, 'pro');
    await DB.prepare('update billing set periodEnd = ? where userId = ?').bind(now() - DAY, user.id).run();
    await catchUp(env);
    expect((await billing(b)).credits.monthly).toBe(800);
  });
});

describe('extra credits and refunds', () => {
  it('adds a pack once, and takes back only what is left after a refund', async () => {
    const { b, user } = await person();
    await buy(b, 'pack');
    expect(stripe.sessions.at(-1)).toMatchObject({ mode: 'payment', line_items: { 0: { price: 'price_pack' } } });
    const { session } = payCheckout();
    await webhook('checkout.session.completed', session);
    await webhook('checkout.session.completed', session);
    expect((await billing(b)).credits.extra).toBe(102);
    await spend(env, user, 'profile', 'p1');
    await spend(env, user, 'profile', 'p2'); // 82 left
    const charge = refund(session.payment_intent);
    await webhook('charge.refunded', charge);
    await webhook('charge.refunded', charge);
    expect((await billing(b)).credits.extra).toBe(0);
  });

  it('gives nothing for a pack that is not paid yet', async () => {
    const { b } = await person();
    await buy(b, 'pack');
    const { session } = payCheckout();
    session.payment_status = 'unpaid';
    await webhook('checkout.session.completed', session);
    expect((await billing(b)).credits.extra).toBe(2);
  });

  it('takes back the monthly credits of a refunded or disputed month', async () => {
    const { b, sub } = await subscriber('pro');
    const charge = refund(stripe.invoices.find((i) => i.subscription === sub.id)!.pi);
    charge.refunded = false; charge.disputed = true;
    await webhook('charge.dispute.created', { id: 'dp_1', object: 'dispute', charge: charge.id });
    expect((await billing(b)).credits).toMatchObject({ monthly: 0, extra: 2 });
  });
});

describe('misuse', () => {
  it('needs a sign-in and our own site', async () => {
    const stranger = new Browser();
    expect((await stranger.go('/api/billing')).status).toBe(401);
    expect((await buy(stranger, 'pro')).status).toBe(401);
    const { b } = await person();
    for (const origin of ['https://evil.example', null]) {
      b.origin = origin;
      for (const path of ['checkout', 'portal', 'refresh']) expect((await b.go(`/api/billing/${path}`, { item: 'pro' })).status).toBe(403);
    }
  });

  it("refuses items that don't exist, and ignores a made-up price or person", async () => {
    const { b, user } = await person();
    for (const item of ['free', '', 5, null, { id: 'pro' }]) expect((await b.go('/api/billing/checkout', { item })).status).toBe(400);
    await b.go('/api/billing/checkout', { item: 'pro', price: 1, credits: 99999, userId: 'someone-else' });
    expect(stripe.sessions.at(-1)!.metadata).toMatchObject({ userId: user.id, credits: '800' });
  });

  it('refuses a forged message from "Stripe"', async () => {
    const { b, sub } = await subscriber('starter');
    expect((await webhook('invoice.paid', sub, 'whsec_guess')).status).toBe(400);
    expect((await new Browser(null).go('/api/stripe/webhook', { type: 'invoice.paid', data: { object: sub } })).status).toBe(400);
    expect((await billing(b)).credits.monthly).toBe(150);
  });

  it('ignores the other app in the same Stripe account', async () => {
    expect((await webhook('customer.subscription.created', { id: 'sub_x', object: 'subscription', customer: 'cus_of_other_app' })).status).toBe(200);
    const { b } = await person();
    await buy(b, 'pro');
    const { sub } = payCheckout();
    sub.items.data[0].price.product = 'prod_other_app';
    await webhook('customer.subscription.created', sub);
    expect(await billing(b)).toMatchObject({ plan: null, credits: { monthly: 0 } });
  });

  it('asks Stripe to send the message again if something breaks', async () => {
    const { sub } = await subscriber('starter');
    stripe.down = true;
    expect((await webhook('invoice.paid', sub)).status).toBe(500);
  });
});

describe('deleting an account', () => {
  it('stops the plan first', async () => {
    const { b, sub } = await subscriber('pro');
    expect((await b.go('/api/auth/delete-user', { password: 'correct horse' })).status).toBe(200);
    expect(sub.status).toBe('canceled');
  });

  it('keeps the account if the plan could not be stopped', async () => {
    const { b, sub } = await subscriber('pro');
    stripe.down = true;
    const reply = await b.go('/api/auth/delete-user', { password: 'correct horse' });
    expect(reply.status).toBe(503);
    expect(reply.data.code).toBe('PLAN_NOT_STOPPED');
    expect((await b.me()).status).toBe(200);
    expect(sub.status).toBe('active');
  });

  it('a wrong password stops nothing', async () => {
    const { b, sub } = await subscriber('pro');
    expect((await b.go('/api/auth/delete-user', { password: 'wrong password' })).status).toBe(400);
    expect(sub.status).toBe('active');
  });
});
