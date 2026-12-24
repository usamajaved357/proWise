// The plans: the one place to change a name, a price, credits or what things cost.
// The pricing cards, the account page, the server (worker/) and the details Google
// reads all use this file. After changing a price, run "npm run stripe" in
// worker/ so Stripe charges the same amount.
//
// Every plan does everything. A plan only decides how many credits arrive each month.
export const PLANS = [
  { id: 'starter', name: 'Starter', price: 9, credits: 200, for: 'A few proposals a week' },
  { id: 'basic', name: 'Basic', price: 19, credits: 500, for: 'Applying most days' },
  { id: 'pro', name: 'Pro', price: 35, credits: 1200, for: 'Applying every day', popular: true },
  { id: 'agency', name: 'Agency', price: 55, credits: 2500, for: 'Teams, with priority support' }
];

/** Extra credits, bought once, with or without a plan. They never expire. */
export const PACK = { id: 'pack', name: '200 extra credits', price: 10, credits: 200 };

/** What each thing uses. */
export const COSTS = { letter: 1, job: 1, profile: 10 };

/** Given once to every new account, to try it out. */
export const FREE_CREDITS = 2;

export const MAX_CREDITS = Math.max(...PLANS.map((plan) => plan.credits));
