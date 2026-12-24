// Creates or updates the plans, the extra pack and the billing page in Stripe, to
// match landing/src/data/plans.js. Safe to run again after any price change:
//   npm run stripe
// Uses STRIPE_SECRET_KEY from .dev.vars. For the live account:
//   STRIPE_SECRET_KEY=... SITE_URL=https://snagai.pro node scripts/stripe-setup.mjs
import Stripe from 'stripe';
import { PACK, PLANS } from '../../landing/src/data/plans.js';

const { STRIPE_SECRET_KEY: key, SITE_URL: site = 'https://snagai.pro' } = process.env;
if (!key) {
  console.error('Add your Stripe test key to worker/.dev.vars first (STRIPE_SECRET_KEY=...).');
  process.exit(1);
}
const stripe = new Stripe(key);
const APP = 'snagai';
// "AI service, cloud-based with a downloaded part, business use": decides the sales tax.
const TAX_CODE = 'txcd_10105004';

async function product(item, name, description, recurring) {
  const id = `${APP}_${item.id}`;
  const details = { name, description, tax_code: TAX_CODE, metadata: { app: APP } };
  const found = await stripe.products.retrieve(id, { expand: ['default_price'] }).catch((error) => {
    if (error.code === 'resource_missing') return null;
    throw error;
  });
  if (found) await stripe.products.update(id, { ...details, active: true });
  else await stripe.products.create({ id, ...details });

  let price = found?.default_price;
  if (price?.unit_amount !== item.price * 100 || price.currency !== 'usd' || !price.active) {
    const old = price;
    price = await stripe.prices.create({ product: id, currency: 'usd', unit_amount: item.price * 100, tax_behavior: 'exclusive', ...(recurring ? { recurring: { interval: 'month' } } : {}) });
    await stripe.products.update(id, { default_price: price.id });
    // People who already have the plan keep their old price until you move them in Stripe.
    if (old?.active) await stripe.prices.update(old.id, { active: false });
  }
  console.log(`  ${name}: $${item.price}${recurring ? ' a month' : ''}, ${item.credits} credits`);
  return { product: id, prices: [price.id] };
}

console.log(`Stripe ${key.includes('_live_') ? 'LIVE' : 'test'} account:`);
const plans = [];
for (const plan of PLANS) plans.push(await product(plan, `Snag AI ${plan.name}`, `${plan.credits} credits a month`, true));
await product(PACK, `Snag AI: ${PACK.name}`, 'Bought once, never expire', false);

const page = {
  business_profile: { privacy_policy_url: 'https://snagai.pro/privacy.html', terms_of_service_url: 'https://snagai.pro/terms.html' },
  default_return_url: `${site}/account.html`,
  metadata: { app: APP },
  features: {
    customer_update: { enabled: true, allowed_updates: ['name', 'address'] },
    invoice_history: { enabled: true },
    payment_method_update: { enabled: true },
    subscription_cancel: { enabled: true, mode: 'at_period_end', cancellation_reason: { enabled: true, options: ['too_expensive', 'missing_features', 'switched_service', 'unused', 'low_quality', 'other'] } },
    subscription_update: {
      enabled: true,
      default_allowed_updates: ['price'],
      products: plans,
      // A bigger plan starts now and charges the difference; a smaller one starts next month.
      proration_behavior: 'always_invoice',
      schedule_at_period_end: { conditions: [{ type: 'decreasing_item_amount' }] }
    }
  }
};
const pages = await stripe.billingPortal.configurations.list({ active: true, limit: 100 });
const ours = pages.data.find((p) => p.metadata?.app === APP);
if (ours) await stripe.billingPortal.configurations.update(ours.id, page);
else await stripe.billingPortal.configurations.create(page);
console.log('  Billing page: change plan, cancel, cards and invoices\nDone.');
