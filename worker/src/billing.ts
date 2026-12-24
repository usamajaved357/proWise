// Payments, through Stripe. Plans and prices live in landing/src/data/plans.js.
//
// Stripe is always right: sync() reads a customer's plan, payments and refunds from
// Stripe and brings our database in line. Every webhook, every return from checkout
// and the nightly check all call it, so late, repeated or missing messages do no harm.
import Stripe from 'stripe';
import { PACK, PLANS } from '../../landing/src/data/plans.js';
import { addPack, balance, endPlan, startMonth, takeBack, topUpMonth } from './credits';
import type { Env } from './env';

interface User { id: string; email: string; name: string }
interface Billing {
  userId: string; customerId: string | null; customerEmail: string | null; subscriptionId: string | null;
  plan: string | null; status: string | null; periodEnd: number | null; endsAt: number | null; nextPlan: string | null;
}

const APP = 'snagai';
/** Our products have fixed ids in Stripe, so another app in the same Stripe account is never mixed up with this one. */
const productId = (item: string) => `${APP}_${item}`;
const planOf = (product: unknown) => {
  const id = typeof product === 'string' ? product : (product as { id?: string } | null)?.id;
  return PLANS.find((plan) => productId(plan.id) === id);
};
const idOf = (thing: string | { id: string } | null | undefined) => (typeof thing === 'string' ? thing : thing?.id);
/** Plan is running. "past_due" means a payment failed and Stripe is trying again. */
const RUNNING = ['active', 'trialing', 'past_due'];

export class PaymentsOff extends Error {}
export const paymentsReady = (env: Env) => Boolean(env.STRIPE_SECRET_KEY);
function stripeFor(env: Env): Stripe {
  if (!env.STRIPE_SECRET_KEY) throw new PaymentsOff('STRIPE_SECRET_KEY is not set.');
  return new Stripe(env.STRIPE_SECRET_KEY, { maxNetworkRetries: 2, timeout: 20_000 });
}

export const isItem = (item: unknown): item is string => item === PACK.id || PLANS.some((plan) => plan.id === item);
export const billingOf = (env: Env, userId: string) => env.DB.prepare('select * from billing where userId = ?').bind(userId).first<Billing>();

async function customerFor(env: Env, stripe: Stripe, user: User): Promise<string> {
  const known = await billingOf(env, user.id);
  if (known?.customerId) {
    if (known.customerEmail !== user.email) {
      await stripe.customers.update(known.customerId, { email: user.email });
      await env.DB.prepare('update billing set customerEmail = ? where userId = ?').bind(user.email, user.id).run();
    }
    return known.customerId;
  }
  // The key makes two clicks at once share one customer.
  const customer = await stripe.customers.create({ email: user.email, name: user.name, metadata: { app: APP, userId: user.id } }, { idempotencyKey: `${APP}-customer-${user.id}` });
  await env.DB.prepare(
    `insert into billing (userId, customerId, customerEmail) values (?1, ?2, ?3)
     on conflict (userId) do update set customerId = ?2, customerEmail = ?3 where customerId is null`
  ).bind(user.id, customer.id, user.email).run();
  return customer.id;
}

/** Close checkouts left open in other tabs, so nobody can pay for two plans. */
async function closeOpenCheckouts(stripe: Stripe, customer: string, mode?: string) {
  const open = await stripe.checkout.sessions.list({ customer, status: 'open', limit: 100 });
  for (const session of open.data) {
    if (session.metadata?.app === APP && (!mode || session.mode === mode)) await stripe.checkout.sessions.expire(session.id);
  }
}

/** Where to send someone who wants a plan or a pack. Someone with a plan goes to change it, never to buy a second. */
export async function checkoutUrl(env: Env, user: User, item: string): Promise<string> {
  const stripe = stripeFor(env);
  const customer = await customerFor(env, stripe, user);
  const wanted = PLANS.find((plan) => plan.id === item) ?? PACK;
  const isPack = wanted === PACK;
  if (!isPack) {
    await sync(env, user.id);
    const now = await billingOf(env, user.id);
    if (now?.plan) return portalUrl(env, user, now.plan !== item);
  }
  const product = await stripe.products.retrieve(productId(item), { expand: ['default_price'] });
  const price = product.default_price as Stripe.Price | null;
  if (!price?.active || price.currency !== 'usd' || price.unit_amount !== wanted.price * 100) {
    throw new Error(`Stripe's price for "${item}" doesn't match plans.js. Run: npm run stripe`);
  }
  await closeOpenCheckouts(stripe, customer, isPack ? 'payment' : 'subscription');
  const metadata = { app: APP, userId: user.id, item, credits: String(wanted.credits) };
  const session = await stripe.checkout.sessions.create({
    mode: isPack ? 'payment' : 'subscription',
    customer,
    line_items: [{ price: price.id, quantity: 1 }],
    metadata,
    ...(isPack ? {} : { subscription_data: { metadata: { app: APP, userId: user.id } } }),
    // Stripe becomes the seller and handles sales tax and VAT worldwide.
    ...(env.STRIPE_MANAGED_PAYMENTS === 'on' ? { managed_payments: { enabled: true } } : {}),
    success_url: `${env.SITE_URL}/account.html?paid=${item}`,
    cancel_url: `${env.SITE_URL}/account.html`
  });
  return session.url!;
}

/** Stripe's own billing page: cards, invoices, changing and cancelling a plan. */
export async function portalUrl(env: Env, user: User, changePlan = false): Promise<string> {
  const stripe = stripeFor(env);
  const customer = await customerFor(env, stripe, user);
  const configurations = await stripe.billingPortal.configurations.list({ active: true, limit: 100 });
  const ours = configurations.data.find((c) => c.metadata?.app === APP);
  if (!ours) throw new Error('The billing page is not set up in Stripe. Run: npm run stripe');
  const now = await billingOf(env, user.id);
  // Stripe can't open the "change plan" step directly while a change is already waiting.
  const direct = changePlan && now?.subscriptionId && now.status === 'active' && !now.endsAt && !now.nextPlan;
  const session = await stripe.billingPortal.sessions.create({
    customer,
    configuration: ours.id,
    return_url: `${env.SITE_URL}/account.html?billing=back`,
    ...(direct ? { flow_data: { type: 'subscription_update' as const, subscription_update: { subscription: now.subscriptionId! } } } : {})
  });
  return session.url;
}

/** Bring one person's plan and credits in line with Stripe. Safe to run any time, any number of times. */
export async function sync(env: Env, userId: string): Promise<void> {
  const user = await env.DB.prepare('select id, email from user where id = ?').bind(userId).first<{ id: string; email: string }>();
  const customer = (await billingOf(env, userId))?.customerId;
  if (!user || !customer) return;
  const stripe = stripeFor(env);
  await balance(env, user); // make sure there is a balance to add to

  const asOf = Date.now(), now = Math.floor(asOf / 1000);
  const [subscriptions, charges, checkouts] = await Promise.all([
    stripe.subscriptions.list({ customer, status: 'all', limit: 100 }),
    stripe.charges.list({ customer, limit: 100 }),
    stripe.checkout.sessions.list({ customer, status: 'complete', limit: 100 })
  ]);

  // 1. The plan
  const ours = subscriptions.data.flatMap((subscription) => {
    const item = subscription.items.data.find((i) => planOf(i.price.product));
    return item ? [{ subscription, item, plan: planOf(item.price.product)! }] : [];
  });
  const running = ours.filter((s) => RUNNING.includes(s.subscription.status)).sort((a, b) => b.plan.credits - a.plan.credits);
  if (running.length > 1) console.error(`[billing] ${customer} has ${running.length} running plans`);
  const current = running[0];
  const endsAt = current && (current.subscription.cancel_at ?? (current.subscription.cancel_at_period_end ? current.item.current_period_end : null));
  const saved = await env.DB.prepare(
    `update billing set subscriptionId = ?1, "plan" = ?2, status = ?3, periodEnd = ?4, endsAt = ?5, nextPlan = ?6, asOf = ?7
     where userId = ?8 and asOf <= ?7 returning userId`
  ).bind(
    current?.subscription.id ?? null, current?.plan.id ?? null, current?.subscription.status ?? null, current?.item.current_period_end ?? null,
    endsAt ?? null, current ? await nextPlan(stripe, current.subscription) : null, asOf, userId
  ).first();
  if (!saved) return; // something newer was saved while we were reading

  // 2. Payments that were refunded or disputed
  const undone = new Set(charges.data.filter((c) => c.refunded || c.disputed).map((c) => idOf(c.payment_intent)).filter(Boolean) as string[]);

  // 3. Monthly credits: one paid invoice, one filling
  if (current) {
    const refunded = new Set<string>();
    for (const payment_intent of undone) {
      const payments = await stripe.invoicePayments.list({ payment: { type: 'payment_intent', payment_intent } });
      payments.data.forEach((p) => refunded.add(idOf(p.invoice)!));
    }
    const month = current.item.current_period_end - current.item.current_period_start;
    const invoices = await stripe.invoices.list({ subscription: current.subscription.id, status: 'paid', limit: 24 });
    for (const invoice of invoices.data.sort((a, b) => a.created - b.created)) {
      const lines = invoice.lines.data.flatMap((line) => {
        const plan = planOf(line.pricing?.price_details?.product);
        // Months that are already over don't count any more.
        return plan && line.period.end > now ? [{ line, plan, prorated: Boolean(line.parent?.subscription_item_details?.proration) }] : [];
      });
      if (!lines.length) continue;
      const whole = lines.find((l) => !l.prorated);
      // An upgrade pays for the rest of the month, so it adds that share of the difference in credits.
      const credits = whole ? whole.plan.credits : Math.round(lines.reduce((sum, { line, plan }) =>
        sum + Math.sign(line.amount) * plan.credits * Math.min(1, (line.period.end - line.period.start) / month), 0));
      if (credits <= 0) continue;
      if (refunded.has(invoice.id!)) await takeBack(env, userId, `invoice:${invoice.id}`, 'monthly', credits);
      else if (whole) await startMonth(env, userId, invoice.id!, credits);
      else await topUpMonth(env, userId, invoice.id!, credits);
    }
  } else if (ours[0]) {
    await endPlan(env, userId, `${ours[0].subscription.id}:${ours[0].item.current_period_end}`);
  }

  // 4. Extra credits
  for (const session of checkouts.data) {
    if (session.metadata?.app !== APP || session.metadata.item !== PACK.id || session.payment_status !== 'paid') continue;
    const credits = Number(session.metadata.credits);
    if (undone.has(idOf(session.payment_intent) ?? '')) await takeBack(env, userId, `pack:${session.id}`, 'extra', credits);
    else await addPack(env, userId, session.id, credits);
  }
}

/** The smaller plan that takes over next month, when someone chose one. */
async function nextPlan(stripe: Stripe, subscription: Stripe.Subscription): Promise<string | null> {
  const id = idOf(subscription.schedule);
  if (!id) return null;
  const schedule = await stripe.subscriptionSchedules.retrieve(id, { expand: ['phases.items.price'] });
  const next = schedule.phases.find((phase) => phase.start_date > (schedule.current_phase?.start_date ?? Infinity));
  return planOf((next?.items[0]?.price as Stripe.Price | undefined)?.product)?.id ?? null;
}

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
  const about = event.data.object as { id: string; object: string; customer?: string | { id: string } | null; charge?: string | { id: string } };
  let customer = idOf(about.customer);
  if (about.object === 'dispute' && about.charge) customer = idOf((await stripe.charges.retrieve(idOf(about.charge)!)).customer);
  const known = customer && await env.DB.prepare('select userId from billing where customerId = ?').bind(customer).first<{ userId: string }>();
  if (known) await sync(env, known.userId);
  return 'ok';
}

/** Every night: look again at plans whose month is over, in case a message from Stripe got lost. */
export async function catchUp(env: Env): Promise<void> {
  if (!paymentsReady(env)) return;
  const { results } = await env.DB.prepare('select userId from billing where "plan" is not null and periodEnd < ? order by asOf limit 100')
    .bind(Math.floor(Date.now() / 1000)).all<{ userId: string }>();
  for (const { userId } of results) await sync(env, userId).catch((error) => console.error('[billing]', userId, error));
}

/** Before an account is deleted: stop its plan, so nobody is charged for an account they no longer have. */
export async function stopBilling(env: Env, userId: string): Promise<void> {
  const customer = (await billingOf(env, userId))?.customerId;
  if (!customer) return;
  const stripe = stripeFor(env);
  await closeOpenCheckouts(stripe, customer);
  const subscriptions = await stripe.subscriptions.list({ customer, limit: 100 }); // all that haven't ended
  for (const subscription of subscriptions.data) {
    if (subscription.items.data.some((i) => planOf(i.price.product))) await stripe.subscriptions.cancel(subscription.id);
  }
}
