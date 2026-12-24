// The plan buttons on the homepage, and links that open a checkout: /?checkout=pro (used by the extension).
import { PLANS } from '../data/plans.js';
import { say } from './api.js';
import { buyButtons } from './buy.js';

const box = document.getElementById('plans-msg');
const start = buyButtons((message, button) => {
  // Right under the button that was pressed
  if (button) (button.closest('.who-foot') ?? button).after(box);
  say(box, message);
});
const wanted = new URLSearchParams(location.search).get('checkout');
if (PLANS.some((plan) => plan.id === wanted)) {
  history.replaceState(null, '', location.pathname + location.hash);
  start(wanted);
}
