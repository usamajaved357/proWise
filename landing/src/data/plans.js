// The plans: the one place to change a name, a price, credits or a feature. The
// pricing cards, the account page, the server (worker/) and the details Google
// reads all use this file. After changing a price, run "npm run stripe" in
// worker/ so Stripe charges the same amount.
export const PLANS = [
  {
    id: 'starter',
    name: 'Basic',
    price: 19,
    credits: 150,
    uses: 'Up to 150 letters, 1 free revision each',
    features: ['1 Upwork profile (freelancer or agency)', 'Smart job matching alerts'],
    missing: ['AI job audits', 'Profile audits', 'Priority support']
  },
  {
    id: 'pro',
    name: 'Pro',
    price: 35,
    credits: 800,
    uses: 'Letters, job audits and profile audits',
    popular: true,
    features: ['1 Upwork profile (freelancer or agency)', 'Smart job matching alerts', 'AI job audits', 'Profile audits'],
    missing: ['Priority support']
  },
  {
    id: 'agency',
    name: 'Agency',
    price: 55,
    credits: 1500,
    uses: 'Shared by both profiles',
    features: ['Both freelancer and agency profiles', 'Smart job matching alerts', 'AI job audits', 'Audits for both profiles', 'Priority support'],
    missing: []
  },
];

/** Extra credits, bought once. They never expire. */
export const PACK = { id: 'pack', name: '100 extra credits', price: 15, credits: 100 };

/** What each thing uses. */
export const COSTS = { letter: 1, job: 1, profile: 10 };

/** Given once to every new account, to try it out. */
export const FREE_CREDITS = 2;

export const MAX_CREDITS = Math.max(...PLANS.map((plan) => plan.credits));
