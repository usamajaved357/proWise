// Buying credits, through Stripe. Packs and prices live in landing/src/data/credits.js.
//
// Stripe is always right: sync() reads what a person paid for (and what was refunded)
// from Stripe and adds what is missing here. Every webhook, every return from checkout
// and the nightly check all call it, so late, repeated or missing messages do no harm.
import Stripe from 'stripe';
import { PACKS } from '../../landing/src/data/credits.js';
import { addBought, balance, takeBack } from './credits';
import type { Env } from './env';

interface User { id: string; email: string; name: string }

const APP = 'snagai';
const MINUTE = 60, DAY = 24 * 60 * MINUTE;
const idOf = (thing: string | { id: string } | null | undefined) => (typeof thing === 'string' ? thing : thing?.id);

export class PaymentsOff extends Error {}
export const paymentsReady = (env: Env) => Boolean(env.STRIPE_SECRET_KEY);
function stripeFor(env: Env): Stripe {
  if (!env.STRIPE_SECRET_KEY) throw new PaymentsOff('STRIPE_SECRET_KEY is not set.');
  return new Stripe(env.STRIPE_SECRET_KEY, { maxNetworkRetries: 2, timeout: 20_000 });
}

export const packOf = (id: unknown) => PACKS.find((pack) => pack.id === id);
type Pack = NonNullable<ReturnType<typeof packOf>>;

const billingOf = (env: Env, userId: string) =>
  env.DB.prepare('select customerId, customerEmail from billing where userId = ?').bind(userId).first<{ customerId: string; customerEmail: string }>();

async function customerFor(env: Env, stripe: Stripe, user: User): Promise<string> {
  const known = await billingOf(env, user.id);
  if (known) {
    if (known.customerEmail !== user.email) {
      await stripe.customers.update(known.customerId, { email: user.email });
      await env.DB.prepare('update billing set customerEmail = ? where userId = ?').bind(user.email, user.id).run();
    }
    return known.customerId;
  }
  // The key makes two clicks at once share one customer.
  const customer = await stripe.customers.create({ email: user.email, name: user.name, metadata: { app: APP, userId: user.id } }, { idempotencyKey: `${APP}-customer-${user.id}` });
  await env.DB.prepare('insert into billing (userId, customerId, customerEmail) values (?, ?, ?) on conflict (userId) do nothing').bind(user.id, customer.id, user.email).run();
  return customer.id;
}

/** Stripe's payment page for one pack of credits. */
export async function checkoutUrl(env: Env, user: User, pack: Pack): Promise<string> {
  const stripe = stripeFor(env);
  const customer = await customerFor(env, stripe, user);
  const product = await stripe.products.retrieve(`${APP}_${pack.id}`, { expand: ['default_price'] });
  const price = product.default_price as Stripe.Price | null;
  if (!price?.active || price.currency !== 'usd' || price.unit_amount !== pack.price * 100) {
    throw new Error(`Stripe's price for "${pack.id}" doesn't match credits.js. Run: npm run stripe`);
  }
  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    customer,
    line_items: [{ price: price.id, quantity: 1 }],
    // What they get is fixed here, so changing a pack later doesn't change what was already paid for.
    metadata: { app: APP, userId: user.id, pack: pack.id, credits: String(pack.credits) },
    // Stripe becomes the seller: it works out, charges and pays the sales tax or VAT in every country.
    ...(env.STRIPE_MANAGED_PAYMENTS === 'on' ? { managed_payments: { enabled: true } } : {}),
    expires_at: Math.floor(Date.now() / 1000) + 45 * MINUTE,
    success_url: `${env.SITE_URL}/account.html?paid={CHECKOUT_SESSION_ID}`,
    cancel_url: `${env.SITE_URL}/account.html`
  });
  return session.url!;
}

/** Add what this person paid for, and take back what was refunded. Safe to run any time, any number of times. */
export async function sync(env: Env, userId: string): Promise<void> {
  const user = await env.DB.prepare('select id, email from user where id = ?').bind(userId).first<{ id: string; email: string }>();
  const customer = (await billingOf(env, userId))?.customerId;
  if (!user || !customer) return;
  const stripe = stripeFor(env);
  await balance(env, user); // make sure there is a balance to add to

  const [checkouts, charges] = await Promise.all([
    stripe.checkout.sessions.list({ customer, status: 'complete', limit: 100 }),
    stripe.charges.list({ customer, limit: 100 })
  ]);
  const undone = new Set(charges.data.filter((charge) => charge.refunded || charge.disputed).map((charge) => idOf(charge.payment_intent)));
  for (const checkout of checkouts.data) {
    const credits = Number(checkout.metadata?.credits);
    if (checkout.metadata?.app !== APP || checkout.payment_status !== 'paid' || !(credits > 0)) continue;
    if (undone.has(idOf(checkout.payment_intent))) await takeBack(env, userId, checkout.id, credits);
    else await addBought(env, userId, checkout.id, credits);
  }
}

/** Whether this checkout's credits have arrived. */
export const arrived = async (env: Env, userId: string, checkout: string) =>
  Boolean(await env.DB.prepare('select 1 from credit_entry where ref = ? and userId = ?').bind(`bought:${checkout}`, userId).first());

/** A message from Stripe. We only read who it is about, then ask Stripe for the rest. */
export async function handleWebhook(env: Env, body: string, signature: string | undefined): Promise<'ok' | 'refused'> {
  if (!env.STRIPE_WEBHOOK_SECRET) throw new PaymentsOff('STRIPE_WEBHOOK_SECRET is not set.');
  const stripe = stripeFor(env);
  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(body, signature ?? '', env.STRIPE_WEBHOOK_SECRET);
  } catch {
    return 'refused';
  }
  const about = event.data.object as { object: string; customer?: string | { id: string } | null; charge?: string | { id: string } };
  let customer = idOf(about.customer);
  if (about.object === 'dispute' && about.charge) customer = idOf((await stripe.charges.retrieve(idOf(about.charge)!)).customer);
  const known = customer && await env.DB.prepare('select userId from billing where customerId = ?').bind(customer).first<{ userId: string }>();
  if (known) await sync(env, known.userId);
  else if (event.type === 'checkout.session.completed') console.error(`[billing] paid, but there is no account for ${customer}`);
  return 'ok';
}

/** Every night: look again at the last three days of payments, in case a message from Stripe got lost. */
export async function catchUp(env: Env): Promise<void> {
  if (!paymentsReady(env)) return;
  const recent = stripeFor(env).checkout.sessions.list({ status: 'complete', created: { gte: Math.floor(Date.now() / 1000) - 3 * DAY }, limit: 100 });
  const people = new Set<string>();
  for await (const checkout of recent) if (checkout.metadata?.app === APP && checkout.metadata.userId) people.add(checkout.metadata.userId);
  for (const userId of people) await sync(env, userId).catch((error) => console.error('[billing]', userId, error));
}
