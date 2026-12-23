// The plans: the one place to change a name, a price or a feature. The pricing
// cards and the details Google reads are built from this. Checkout uses the same
// ids; the Paddle price behind each id is set in Netlify (see astro.config.mjs).
export const PLANS = [
  {
    id: 'starter',
    name: 'Basic',
    price: 19,
    letters: 150,
    features: ['1 Upwork profile (freelancer or agency)', 'Smart job matching alerts'],
    missing: ['AI job audits', 'Profile audit', 'Priority support']
  },
  {
    id: 'pro',
    name: 'Pro',
    price: 35,
    letters: 400,
    popular: true,
    features: ['1 Upwork profile (freelancer or agency)', 'Smart job matching alerts', 'AI job audits', 'Monthly profile audit'],
    missing: ['Priority support']
  },
  {
    id: 'agency',
    name: 'Agency',
    price: 55,
    letters: 700,
    features: ['Both freelancer and agency profiles', 'Smart job matching alerts', 'AI job audits', 'Audits for both profiles', 'Priority support'],
    missing: []
  },
];

export const MAX_LETTERS = Math.max(...PLANS.map((plan) => plan.letters));
