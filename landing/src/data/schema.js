// What Google reads about Snag AI (schema.org), built from the same prices and
// questions the page shows.
import { FAQ } from './faq.js';
import { PLANS } from './plans.js';
import { SITE_URL } from './site.js';

export const HOME_SCHEMA = [
  {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'Snag AI',
    url: SITE_URL,
    logo: `${SITE_URL}/assets/logo.png`,
    description: "Snag AI is a Chrome extension that helps Upwork freelancers and agencies write AI cover letters, audit jobs and profiles, and get smart job alerts."
  },
  {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'Snag AI',
    applicationCategory: 'BrowserApplication',
    operatingSystem: 'Chrome',
    url: SITE_URL,
    description: "AI-powered Chrome extension for Upwork freelancers and agencies: writes cover letters, audits jobs and profiles, and sends smart job alerts right on the page you apply from.",
    offers: PLANS.map((plan) => ({ '@type': 'Offer', name: plan.name, price: String(plan.price), priceCurrency: 'USD', url: `${SITE_URL}/#pricing` }))
  },
  {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FAQ.map(({ q, a }) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } }))
  }
];
