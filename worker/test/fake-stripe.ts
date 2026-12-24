// A pretend Stripe that lives in memory: just the parts billing.ts uses.
import Stripe from 'stripe';
import { vi } from 'vitest';
import { PACK, PLANS } from '../../landing/src/data/plans.js';
import { Browser, SITE } from './helpers';

export const DAY = 86400;
export const now = () => Math.floor(Date.now() / 1000);
type Thing = Record<string, any>;
export const stripe = {
  customers: [] as Thing[], subscriptions: [] as Thing[], invoices: [] as Thing[], charges: [] as Thing[],
  sessions: [] as Thing[], schedules: [] as Thing[], calls: [] as { method: string; path: string; body: Thing }[], down: false, wrongPrice: false
};
let n = 0;
const id = (prefix: string) => `${prefix}_${++n}`;
const price = (item: string) => [...PLANS, PACK].find((p) => p.id === item)!.price * 100;

/** "a[b][0]=c" to { a: { b: { 0: 'c' } } } */
function unpack(text: string): Thing {
  const out: Thing = {};
  for (const [key, value] of new URLSearchParams(text)) {
    const parts = key.split(/\[|\]\[|\]/).filter(Boolean);
    let at = out;
    parts.slice(0, -1).forEach((part) => (at = at[part] ??= {}));
    at[parts.at(-1)!] = value;
  }
  return out;
}

function answer(method: string, path: string, body: Thing): Thing | null {
  const list = (all: Thing[]) => ({ object: 'list', has_more: false, url: path, data: structuredClone(all) });
  const mine = (all: Thing[]) => all.filter((x) => x.customer === body.customer);
  const [, first, second, third] = /^\/v1\/(\w+)(?:\/([\w:]+))?(?:\/(\w+))?/.exec(path)!;
  if (path === '/v1/customers') { const c = { id: id('cus'), object: 'customer', ...body }; stripe.customers.push(c); return c; }
  if (first === 'customers') return Object.assign(stripe.customers.find((c) => c.id === second)!, body);
  if (first === 'products') {
    const item = second!.replace('snagai_', '');
    return { id: second, default_price: { id: `price_${item}`, active: true, currency: 'usd', unit_amount: price(item) + (stripe.wrongPrice ? 100 : 0) } };
  }
  if (path === '/v1/checkout/sessions' && method === 'GET') return list(mine(stripe.sessions).filter((s) => s.status === body.status));
  if (path === '/v1/checkout/sessions') { const s = { id: id('cs'), object: 'checkout.session', status: 'open', payment_status: 'unpaid', url: `https://checkout.stripe.test/${n}`, ...body }; stripe.sessions.push(s); return s; }
  if (path.endsWith('/expire')) { const s = stripe.sessions.find((x) => path.includes(`/${x.id}/`))!; s.status = 'expired'; return s; }
  if (path === '/v1/billing_portal/configurations') return list([{ id: 'bpc_other', metadata: {} }, { id: 'bpc_ours', metadata: { app: 'snagai' } }]);
  if (path === '/v1/billing_portal/sessions') return { id: id('bps'), url: 'https://billing.stripe.test/p' };
  if (path === '/v1/subscriptions') return list(mine(stripe.subscriptions).filter((s) => body.status === 'all' || s.status !== 'canceled'));
  if (first === 'subscriptions' && method === 'DELETE') { const s = stripe.subscriptions.find((x) => x.id === second)!; s.status = 'canceled'; return s; }
  if (path === '/v1/invoices') return list(stripe.invoices.filter((i) => i.subscription === body.subscription && i.status === body.status));
  if (path === '/v1/invoice_payments') return list(stripe.invoices.filter((i) => i.pi === body.payment.payment_intent).map((i) => ({ id: id('inpay'), invoice: i.id })));
  if (path === '/v1/charges') return list(mine(stripe.charges));
  if (first === 'charges') return stripe.charges.find((c) => c.id === second)!;
  if (first === 'subscription_schedules') return stripe.schedules.find((s) => s.id === second)!;
  void third;
  return null;
}

const realFetch = globalThis.fetch;
vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input));
  if (url.hostname !== 'api.stripe.com') return realFetch(input, init);
  const method = init?.method ?? 'GET';
  const body = unpack(method === 'POST' ? String(init?.body ?? '') : url.search.slice(1));
  stripe.calls.push({ method, path: url.pathname, body });
  const reply = stripe.down ? null : answer(method, url.pathname, body);
  return Response.json(reply ?? { error: { type: 'invalid_request_error', message: `pretend Stripe says no to ${method} ${url.pathname}` } }, { status: reply ? 200 : 400 });
});

const line = (item: string, start: number, end: number, amount: number, proration = false) => ({
  amount, period: { start, end }, pricing: { price_details: { price: `price_${item}`, product: `snagai_${item}` } }, parent: { subscription_item_details: { proration } }
});

function pay(sub: Thing, lines: Thing[], status = 'paid') {
  const pi = id('pi');
  const invoice = { id: id('in'), subscription: sub.id, customer: sub.customer, created: now() + n, status, pi, lines: { data: lines } };
  stripe.invoices.push(invoice);
  if (status === 'paid') stripe.charges.push({ id: id('ch'), customer: sub.customer, payment_intent: pi, refunded: false, disputed: false });
  return invoice;
}
const itemFor = (item: string, start: number, end: number) => ({ data: [{ id: id('si'), price: { id: `price_${item}`, product: `snagai_${item}` }, current_period_start: start, current_period_end: end }] });

/** The customer types their card into the open checkout and pays. */
export function payCheckout(startedDaysAgo = 0) {
  const session = stripe.sessions.findLast((s) => s.status === 'open')!;
  Object.assign(session, { status: 'complete', payment_status: 'paid', payment_intent: id('pi') });
  if (session.mode === 'payment') {
    stripe.charges.push({ id: id('ch'), customer: session.customer, payment_intent: session.payment_intent, refunded: false, disputed: false });
    return { session, sub: undefined as never };
  }
  const item = session.metadata.item, start = now() - startedDaysAgo * DAY, end = start + 30 * DAY;
  const sub: Thing = { id: id('sub'), object: 'subscription', customer: session.customer, status: 'active', cancel_at: null, cancel_at_period_end: false, schedule: null, items: itemFor(item, start, end) };
  stripe.subscriptions.unshift(sub);
  pay(sub, [line(item, start, end, price(item))]);
  return { session, sub };
}

/** A month later: Stripe charges again. */
export function renew(sub: Thing, item: string, paid = true) {
  const start = now(), end = start + 30 * DAY;
  stripe.invoices.filter((i) => i.subscription === sub.id).forEach((i) => i.lines.data.forEach((l: Thing) => (l.period = { start: start - 30 * DAY, end: start - 1 })));
  sub.items = itemFor(item, start, end);
  sub.status = paid ? 'active' : 'past_due';
  return pay(sub, [line(item, start, end, price(item))], paid ? 'paid' : 'open');
}

/** The customer picks a bigger plan on Stripe's billing page. */
export function upgrade(sub: Thing, from: string, to: string) {
  const { current_period_start: start, current_period_end: end } = sub.items.data[0];
  const left = (end - now()) / (end - start);
  sub.items = itemFor(to, start, end);
  return pay(sub, [line(from, now(), end, -Math.round(price(from) * left), true), line(to, now(), end, Math.round(price(to) * left), true)]);
}

export function refund(payment_intent: string) {
  const charge = stripe.charges.find((c) => c.payment_intent === payment_intent)!;
  charge.refunded = true;
  return charge;
}

const signer = new Stripe('sk_test_pretend');
export async function webhook(type: string, object: Thing, secret = 'whsec_pretend') {
  const body = JSON.stringify({ id: id('evt'), object: 'event', type, data: { object } });
  const header = await signer.webhooks.generateTestHeaderStringAsync({ payload: body, secret });
  const { exports } = await import('cloudflare:workers');
  return exports.default.fetch(`${SITE}/api/stripe/webhook`, { method: 'POST', headers: { 'stripe-signature': header }, body });
}

export const billing = async (b: Browser) => (await b.go('/api/billing')).data;
export const buy = (b: Browser, item: string) => b.go('/api/billing/checkout', { item });
