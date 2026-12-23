// The checkout drawer on the homepage.
// <button data-checkout="pro"> opens it, [data-checkout-close] closes it.
import { PADDLE_CLIENT_TOKEN, PADDLE_ENVIRONMENT } from 'astro:env/client';
import { PLANS } from '../data/plans.js';
import { CHECKOUT_SETTINGS, PRICE_IDS } from './paddle.js';

// Paddle's SDK is ~1.8s of render-blocking weight and isn't needed until
// someone actually opens checkout — load it lazily on first use instead of
// eagerly in <head> on every single page load, most of which never buy.
let paddleReadyPromise = null;
function ensurePaddleReady() {
  if (paddleReadyPromise) return paddleReadyPromise;
  paddleReadyPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://cdn.paddle.com/paddle/v2/paddle.js';
    script.onload = () => {
      Paddle.Environment.set(PADDLE_ENVIRONMENT);
      Paddle.Initialize({
        token: PADDLE_CLIENT_TOKEN,
        eventCallback(data) {
          if (data.name === 'checkout.closed') closeCheckoutDrawer();
        }
      });
      resolve();
    };
    script.onerror = reject;
    document.head.appendChild(script);
  });
  return paddleReadyPromise;
}
const PLAN_LABELS = Object.fromEntries(PLANS.map((plan) => [plan.id, plan.name]));
const PLAN_BADGE_STYLES = {
  starter: { color: '#101828', background: '#F1F3F8' },
  pro:     { color: '#3A34C4', background: '#EFEFFE' },
  agency:  { color: '#101828', background: '#F1F3F8' }
};

async function openPaddleCheckout(plan) {
  const label = document.getElementById('checkout-plan-label');
  const badge = PLAN_BADGE_STYLES[plan] || PLAN_BADGE_STYLES.pro;
  label.textContent = PLAN_LABELS[plan] || '';
  label.style.color = badge.color;
  label.style.background = badge.background;
  openCheckoutDrawer();
  await ensurePaddleReady();
  Paddle.Checkout.open({
    items: [{ priceId: PRICE_IDS[plan], quantity: 1 }],
    settings: CHECKOUT_SETTINGS
  });
}

function openCheckoutDrawer() {
  document.getElementById('checkout-backdrop').style.opacity = '1';
  document.getElementById('checkout-backdrop').style.pointerEvents = 'auto';
  document.getElementById('checkout-drawer').style.transform = 'translateX(0)';
  document.body.style.overflow = 'hidden';
}

function closeCheckoutDrawer() {
  document.getElementById('checkout-backdrop').style.opacity = '0';
  document.getElementById('checkout-backdrop').style.pointerEvents = 'none';
  document.getElementById('checkout-drawer').style.transform = 'translateX(100%)';
  document.body.style.overflow = '';
}

function closePaddleCheckout() {
  if (window.Paddle) Paddle.Checkout.close();
  closeCheckoutDrawer();
}

// Opens the inline checkout automatically when arriving with ?checkout=<plan>,
// e.g. from the extension's "Upgrade" buttons — reuses this exact drawer
// instead of maintaining a separate checkout page.
(function autoOpenCheckoutFromQuery() {
  const plan = new URLSearchParams(window.location.search).get('checkout');
  if (plan && PRICE_IDS[plan]) {
    document.addEventListener('DOMContentLoaded', () => openPaddleCheckout(plan));
  }
})();

document.querySelectorAll('[data-checkout]').forEach((btn) => btn.addEventListener('click', () => openPaddleCheckout(btn.dataset.checkout)));
document.querySelectorAll('[data-checkout-close]').forEach((el) => el.addEventListener('click', closePaddleCheckout));
