// "Plan and credits" on the account page.
import { PACK, PLANS } from '../data/plans.js';
import { api, say } from './api.js';
import { buyButtons } from './buy.js';

const $ = (id) => document.getElementById(id);
const box = $('bl-msg');
const KINDS = {
  welcome: 'Free credits', plan: 'Monthly credits topped up', upgrade: 'Plan upgrade', pack: 'Extra credits bought',
  letter: 'Cover letter', job: 'Job audit', profile: 'Profile audit', back: 'Given back', refund: 'Payment refunded', end: 'Plan ended'
};
const number = (n) => n.toLocaleString('en');
const day = (seconds) => new Date(seconds * 1000).toLocaleDateString('en', { day: 'numeric', month: 'long' });
const nameOf = (id) => PLANS.find((plan) => plan.id === id)?.name;

const start = buyButtons((message) => say(box, message));
$('bl-manage').addEventListener('click', async (event) => {
  const button = event.currentTarget;
  button.disabled = true;
  say(box, '');
  try {
    location.assign((await api('/billing/portal', {})).url);
  } catch (error) {
    say(box, error.message);
  }
  button.disabled = false;
});

function show({ plan, status, periodEnd, endsAt, nextPlan, credits, history }) {
  const mine = PLANS.find((p) => p.id === plan);
  $('bl-total').textContent = number(credits.monthly + credits.extra);
  $('bl-meter').hidden = !mine;
  $('bl-meter').firstElementChild.style.width = `${credits.allowance ? Math.min(100, (credits.monthly / credits.allowance) * 100) : 0}%`;
  $('bl-monthly').hidden = !mine;
  $('bl-monthly').querySelector('b').textContent = `${number(credits.monthly)} of ${number(credits.allowance)}`;
  $('bl-extra').querySelector('b').textContent = number(credits.extra);

  $('bl-name').textContent = mine ? mine.name : 'Free';
  $('bl-price').textContent = mine ? `$${mine.price} a month` : '';
  $('bl-when').textContent = !mine ? 'Choose a plan for new credits every month, or add credits only when you need them.'
    : status === 'past_due' ? "Your last payment didn't go through. Update your card to keep your plan."
    : endsAt ? `Ends on ${day(endsAt)}. Your extra credits stay.`
    : nextPlan ? `${nameOf(nextPlan)} starts on ${day(periodEnd)}.`
    : `Renews on ${day(periodEnd)}.`;
  $('bl-when').classList.toggle('bad', status === 'past_due');
  $('bl-manage').hidden = !mine;
  $('bl-manage').textContent = status === 'past_due' ? 'Update card' : 'Manage plan';
  $('bl-plans').hidden = Boolean(mine);

  $('bl-history').hidden = !history.length;
  $('bl-history').querySelector('ul').replaceChildren(...history.map((entry) => {
    const li = document.createElement('li'), what = document.createElement('span'), when = document.createElement('small'), amount = document.createElement('b');
    what.textContent = KINDS[entry.kind] ?? entry.kind;
    when.textContent = new Date(entry.at).toLocaleDateString('en', { day: 'numeric', month: 'short' });
    amount.textContent = (entry.amount > 0 ? '+' : '−') + number(Math.abs(entry.amount));
    amount.className = entry.amount > 0 ? 'plus' : '';
    li.append(what, when, amount);
    return li;
  }));
}

const load = async () => { const now = await api('/billing'); show(now); return now; };
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Fill the card. `query` says why the visitor is here: just paid, back from the billing page, or about to buy. */
export async function showBilling(query) {
  await load();
  $('ap-billing').ariaBusy = 'false';
  const paid = query.get('paid'), buying = query.get('buy');
  if (buying && [...PLANS, PACK].some((item) => item.id === buying)) return start(buying);
  if (query.has('billing')) {
    await api('/billing/refresh', {});
    await load();
  } else if (paid) {
    say(box, 'Checking your payment…', 'ok');
    // Some ways of paying take a few seconds to confirm.
    for (const pause of [0, 2000, 4000, 8000]) {
      await wait(pause);
      await api('/billing/refresh', {});
      const now = await load();
      const latest = now.history.find((entry) => ['plan', 'pack'].includes(entry.kind));
      const fresh = latest && Date.now() - latest.at < 10 * 60 * 1000;
      if (fresh && (paid === PACK.id ? latest.kind === 'pack' : now.plan)) {
        const added = paid === PACK.id ? `${number(PACK.credits)} credits added.` : `You're on ${nameOf(now.plan)}.`;
        return say(box, `Payment received. ${added}`, 'ok');
      }
    }
    say(box, "Your payment is still being confirmed. Your credits will appear here as soon as it is.", 'ok');
  }
}
