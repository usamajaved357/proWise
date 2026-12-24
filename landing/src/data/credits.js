// Credits: the one place to change a pack, a price or what a feature uses. The
// pricing section, the account page, the server (worker/) and the details Google
// reads all use this file. After changing a pack or a price, run "npm run stripe"
// in worker/ so Stripe charges the same amount.
//
// There are no plans. People buy credits once, use them on anything, and they never expire.
export const PACKS = [
  { id: 'credits_200', credits: 200, price: 9, for: 'For applying now and then' },
  { id: 'credits_500', credits: 500, price: 19, for: 'For applying every week' },
  { id: 'credits_1200', credits: 1200, price: 35, for: 'For applying every day', popular: true },
  { id: 'credits_2500', credits: 2500, price: 55, for: 'For agencies and teams' }
];

/** What each feature uses. `feed` is one check of a page of jobs, up to 30 at once. */
export const COSTS = { letter: 1, job: 1, feed: 1, profile: 10 };

/** Given once to every new account, to try it out. */
export const FREE_CREDITS = 2;
