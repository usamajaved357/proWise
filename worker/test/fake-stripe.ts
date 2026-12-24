// A pretend Stripe that lives in memory: just the parts billing.ts uses.
import { exports } from 'cloudflare:workers';
import Stripe from 'stripe';
import { vi } from 'vitest';
import { packOf } from '../src/billing';
import { Browser, SITE } from './helpers';

type Thing = Record<string, any>;
export const stripe = { customers: [] as Thing[], charges: [] as Thing[], sessions: [] as Thing[], down: false, wrongPrice: false };
let n = 0;
const id = (prefix: string) => `${prefix}_${++n}`;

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
  const last = path.split('/').at(-1)!;
  if (path === '/v1/customers') { const c = { id: id('cus'), object: 'customer', ...body }; stripe.customers.push(c); return c; }
  if (path.startsWith('/v1/customers/')) return Object.assign(stripe.customers.find((c) => c.id === last)!, body);
  if (path.startsWith('/v1/products/')) {
    const pack = packOf(last.replace('snagai_', ''))!;
    return { id: last, default_price: { id: `price_${pack.id}`, active: true, currency: 'usd', unit_amount: pack.price * 100 + (stripe.wrongPrice ? 100 : 0) } };
  }
  if (path === '/v1/checkout/sessions' && method === 'GET') return list(stripe.sessions.filter((s) => (!body.customer || s.customer === body.customer) && s.status === body.status));
  if (path === '/v1/checkout/sessions') { const s = { id: id('cs'), object: 'checkout.session', status: 'open', payment_status: 'unpaid', url: `https://checkout.stripe.test/${n}`, ...body }; stripe.sessions.push(s); return s; }
  if (path === '/v1/charges') return list(stripe.charges.filter((c) => c.customer === body.customer));
  if (path.startsWith('/v1/charges/')) return stripe.charges.find((c) => c.id === last)!;
  return null;
}

const realFetch = globalThis.fetch;
vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input));
  if (url.hostname !== 'api.stripe.com') return realFetch(input, init);
  const method = init?.method ?? 'GET';
  const reply = stripe.down ? null : answer(method, url.pathname, unpack(method === 'POST' ? String(init?.body ?? '') : url.search.slice(1)));
  return Response.json(reply ?? { error: { type: 'invalid_request_error', message: `pretend Stripe says no to ${method} ${url.pathname}` } }, { status: reply ? 200 : 400 });
});

/** The customer types their card into the open checkout and pays. */
export function pay(paid = true) {
  const session = stripe.sessions.findLast((s) => s.status === 'open')!;
  Object.assign(session, { status: 'complete', payment_status: paid ? 'paid' : 'unpaid', payment_intent: id('pi') });
  const charge: Thing = { id: id('ch'), object: 'charge', customer: session.customer, payment_intent: session.payment_intent, refunded: false, disputed: false };
  stripe.charges.push(charge);
  return { session, charge };
}

const signer = new Stripe('sk_test_pretend');
export async function webhook(type: string, object: Thing, secret = 'whsec_pretend') {
  const body = JSON.stringify({ id: id('evt'), object: 'event', type, data: { object } });
  const header = await signer.webhooks.generateTestHeaderStringAsync({ payload: body, secret });
  return exports.default.fetch(`${SITE}/api/stripe/webhook`, { method: 'POST', headers: { 'stripe-signature': header }, body });
}

export const credits = async (b: Browser) => (await b.go('/api/credits')).data;
export const buy = (b: Browser, pack: unknown) => b.go('/api/credits/buy', { pack });
