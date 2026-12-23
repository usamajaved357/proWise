// Paddle settings shared by the homepage drawer and checkout-embed.html (the
// page the extension opens). The values come from Netlify, see astro.config.mjs.
import { PADDLE_PRICE_AGENCY, PADDLE_PRICE_PRO, PADDLE_PRICE_STARTER } from 'astro:env/client';

export const PRICE_IDS = {
  starter: PADDLE_PRICE_STARTER,
  pro: PADDLE_PRICE_PRO,
  agency: PADDLE_PRICE_AGENCY
};

export const CHECKOUT_SETTINGS = {
  displayMode: 'inline',
  frameTarget: 'paddle-checkout-frame',
  frameInitialHeight: '450',
  frameStyle: 'width:100%;min-width:286px;background-color:transparent;border:none;',
  theme: 'light',
  locale: 'en'
};
