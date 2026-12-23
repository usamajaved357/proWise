// checkout-embed.html?plan=pro&email=...: checkout inside the extension's
// Subscription page. It tells the extension when a payment completes or closes.
import { PADDLE_CLIENT_TOKEN, PADDLE_ENVIRONMENT } from 'astro:env/client';
import { CHECKOUT_SETTINGS, PRICE_IDS } from './paddle.js';

const params = new URLSearchParams(window.location.search);
const plan   = params.get('plan') || 'pro';
const email  = params.get('email') || undefined;
const priceId = PRICE_IDS[plan];

function postToParent(payload) {
  try { window.parent.postMessage(Object.assign({ source: 'snagai-checkout' }, payload), '*'); } catch (e) {}
}

if (!priceId) {
  document.getElementById('error').style.display = 'block';
} else {
  Paddle.Environment.set(PADDLE_ENVIRONMENT);
  Paddle.Initialize({
    token: PADDLE_CLIENT_TOKEN,
    eventCallback(data) {
      if (data.name === 'checkout.completed') {
        postToParent({ event: 'checkout.completed' });
      }
      if (data.name === 'checkout.closed') {
        postToParent({ event: 'checkout.closed' });
      }
    }
  });

  const checkoutSettings = {
    items: [{ priceId: priceId, quantity: 1 }],
    settings: CHECKOUT_SETTINGS
  };
  if (email) checkoutSettings.customer = { email: email };

  Paddle.Checkout.open(checkoutSettings);
}
