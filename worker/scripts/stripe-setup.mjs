// Sets up Stripe: the credit packs, to match landing/src/data/credits.js, and the ways to pay.
// Safe to run again after any change:
//   npm run stripe
// Uses STRIPE_SECRET_KEY from .dev.vars. For the live account:
//   STRIPE_SECRET_KEY=... node scripts/stripe-setup.mjs
import Stripe from 'stripe';
import { PACKS } from '../../landing/src/data/credits.js';

const key = process.env.STRIPE_SECRET_KEY;
if (!key) {
  console.error('Add your Stripe test key to worker/.dev.vars first (STRIPE_SECRET_KEY=...).');
  process.exit(1);
}
const stripe = new Stripe(key);
const APP = 'snagai';
// "AI service, cloud-based with a downloaded part, business use": decides the sales tax.
const TAX_CODE = 'txcd_10105004';

console.log(`Stripe ${key.includes('_live_') ? 'LIVE' : 'test'} account:`);
for (const pack of PACKS) {
  const id = `${APP}_${pack.id}`, name = `${pack.credits.toLocaleString('en')} Snag AI credits`;
  const details = { name, description: 'Paid once. Use them on any feature. They never expire.', images: ['https://snagai.pro/assets/logo-square.png'], tax_code: TAX_CODE, metadata: { app: APP } };
  const found = await stripe.products.retrieve(id, { expand: ['default_price'] }).catch((error) => {
    if (error.code === 'resource_missing') return null;
    throw error;
  });
  if (found) await stripe.products.update(id, { ...details, active: true });
  else await stripe.products.create({ id, ...details });

  const old = found?.default_price;
  if (old?.unit_amount !== pack.price * 100 || old.currency !== 'usd' || !old.active) {
    // "exclusive": tax is added on top of the price where a country charges it.
    const price = await stripe.prices.create({ product: id, currency: 'usd', unit_amount: pack.price * 100, tax_behavior: 'exclusive' });
    await stripe.products.update(id, { default_price: price.id });
    if (old?.active) await stripe.prices.update(old.id, { active: false });
  }
  console.log(`  ${name}: $${pack.price}`);
}

// Only the common ways to pay. This counts when Managed Payments is off; when it is
// on, Stripe always offers these four and only Stripe Support can remove the others.
const COMMON = ['card', 'apple_pay', 'google_pay', 'link'];
const settings = (await stripe.paymentMethodConfigurations.list({ limit: 100 })).data.find((c) => c.is_default && !c.application);
if (settings) {
  const change = {};
  for (const [method, value] of Object.entries(settings)) {
    if (!value?.display_preference) continue;
    const preference = COMMON.includes(method) ? 'on' : 'off';
    if (value.display_preference.value !== preference) change[method] = { display_preference: { preference } };
  }
  if (Object.keys(change).length) await stripe.paymentMethodConfigurations.update(settings.id, change);
  console.log('  Ways to pay: cards, Apple Pay, Google Pay and Link');
}
console.log('Done.');
