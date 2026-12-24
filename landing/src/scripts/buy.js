// <button data-buy="pro">: buying a plan or extra credits. Visitors create an
// account first; the plan they chose waits for them in the address (?buy=pro).
import { api } from './api.js';

export async function buy(item) {
  try {
    const { url } = await api('/billing/checkout', { item });
    location.assign(url);
  } catch (error) {
    if (error.status !== 401) throw error;
    location.assign(`/sign-up.html?buy=${encodeURIComponent(item)}`);
  }
}

/** Every [data-buy] button on the page. `fail(message, button)` shows what went wrong. */
export function buyButtons(fail) {
  const buttons = document.querySelectorAll('[data-buy]');
  const busy = (on) => buttons.forEach((b) => { b.disabled = on; });
  const start = async (item, button) => {
    fail('');
    busy(true);
    button?.setAttribute('aria-busy', 'true');
    try {
      await buy(item);
    } catch (error) {
      fail(error.message, button);
      busy(false);
    }
    button?.removeAttribute('aria-busy');
  };
  buttons.forEach((button) => button.addEventListener('click', () => start(button.dataset.buy, button)));
  // Coming back with the browser's Back button: the page is as we left it, so wake the buttons up.
  addEventListener('pageshow', (event) => { if (event.persisted) busy(false); });
  return start;
}
