// "Credits" on the account page: how many are left, buying more, and what they were used for.
import { PACKS } from '../data/credits.js';
import { api, say } from './api.js';
import { buyButtons } from './buy.js';

const $ = (id) => document.getElementById(id);
const box = $('bl-msg');
const KINDS = {
  welcome: 'Free credits', bought: 'Credits bought', refund: 'Payment refunded', back: 'Given back',
  letter: 'Cover letter', job: 'Job audit', feed: 'Jobs for you', profile: 'Profile audit'
};
const number = (n) => n.toLocaleString('en');
const start = buyButtons((message) => say(box, message));

async function load() {
  const { balance, history } = await api('/credits');
  $('bl-total').textContent = number(balance);
  $('bl-history').hidden = !history.length;
  $('bl-history').querySelector('ul').replaceChildren(...history.slice(0, 8).map((entry) => {
    const li = document.createElement('li'), what = document.createElement('span'), when = document.createElement('small'), amount = document.createElement('b');
    what.textContent = KINDS[entry.kind] ?? entry.kind;
    when.textContent = new Date(entry.at).toLocaleDateString('en', { day: 'numeric', month: 'short' });
    amount.textContent = (entry.amount > 0 ? '+' : '−') + number(Math.abs(entry.amount));
    amount.className = entry.amount > 0 ? 'plus' : '';
    li.append(what, when, amount);
    return li;
  }));
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Fill the card. `query` says why the visitor is here: about to buy, or back from paying. */
export async function showCredits(query) {
  await load();
  $('ap-billing').ariaBusy = 'false';
  const buying = query.get('buy'), checkout = query.get('paid');
  if (PACKS.some((pack) => pack.id === buying)) return start(buying);
  if (!checkout) return;
  say(box, 'Checking your payment…', 'ok');
  // Some ways of paying take a few seconds to confirm.
  for (const pause of [0, 2000, 4000, 8000]) {
    await wait(pause);
    if ((await api('/credits/refresh', { checkout })).arrived) {
      await load();
      return say(box, 'Payment received. Your credits are ready to use.', 'ok');
    }
  }
  say(box, 'Your payment is still being confirmed. Your credits will appear here as soon as it is.', 'ok');
}
