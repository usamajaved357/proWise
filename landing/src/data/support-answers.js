// What the support chat can answer, by topic. Answers may contain HTML links.
export const SUPPORT_TREE = {
  billing: {
    label: 'Credits & Payments',
    qas: [
      { q: 'How do credits work?', a: "A cover letter or a job audit uses 1 credit, and a profile audit uses 10. Smart alerts are free. Buy more whenever you need them. They never expire." },
      { q: 'Is there a subscription?', a: 'No. You buy credits once and use them on any feature. Nothing renews, so there is nothing to cancel.' },
      { q: 'Where do I see my credits?', a: 'On <a href="/account.html">your account page</a>. It shows how many are left, what you used them for, and lets you buy more.' },
      { q: 'Can I get a refund?', a: 'If you bought credits in the last 7 days and used fewer than 5 of them, you can ask for a full refund, no questions asked. See our <a href="/refund.html" target="_blank">Refund Policy</a> for the full terms.' },
      { q: 'What payment methods do you accept?', a: 'All major credit and debit cards, plus Apple Pay and Google Pay where available, processed securely by Stripe. Sales tax or VAT is added at checkout where it applies.' }
    ]
  },
  account: {
    label: 'Account & Syncing',
    qas: [
      { q: 'How do I verify my account?', a: 'After you sign up, open the link we send to your inbox. If it has expired, sign in and we send you a new one.' },
      { q: 'How do I sync my profile?', a: 'A circular logo button appears bottom-right on your Upwork profile page. Click Sync and it reads your rate, JSS, skills, bio, history and portfolio in a single pass, it glows green when done.' },
      { q: 'How many profiles can I add?', a: 'Two: your freelancer profile and your agency profile. Paste the Upwork profile URL in Settings, standard or custom URLs both work.' },
      { q: 'What happens if I switch Upwork accounts?', a: "Just re-sync from the new profile page, Snag AI overwrites the stored profile data so everything stays accurate to whichever account you're currently using." }
    ]
  },
  proposals: {
    label: 'Cover Letters & Proposals',
    qas: [
      { q: 'Will the cover letters sound like me?', a: 'Snag AI drafts using your real portfolio, rate and tone settings, then lets you refine in place with one-click commands like "shorter" or "more confident" before you send anything.' },
      { q: 'What quick commands can I use to refine a draft?', a: 'Shorter, more confident, better hook, and add rate, right inside the cover letter box, no need to rewrite from scratch.' },
      { q: 'How many revisions do I get per proposal?', a: 'Every cover letter includes 1 free revision. It uses no extra credit.' },
      { q: "What if the AI misses something from the job post?", a: "Edit the draft directly in the Upwork text box before sending, or use a refine command to steer it. Nothing ever sends automatically." }
    ]
  },
  audits: {
    label: 'Job & Profile Audits',
    qas: [
      { q: 'What does a job audit actually check?', a: 'Competition level on the job post, publicly listed client stats like hire history and spend, and how your rate and skills line up, then gives you a plain recommendation on whether the job is worth a connect.' },
      { q: 'What does a profile audit check?', a: 'Your profile copy is reviewed across 9 sections individually, title, bio, portfolio, credibility and more, with a literal copy-paste fix for anything that needs it. You can also export a real PDF report.' },
      { q: 'Do audits work for agency profiles too?', a: "Yes. Every feature (cover letter writing, job audits, profile audits and smart alerts) works the same way whether you're applying as a freelancer or through an agency profile." },
      { q: 'Can I re-run an audit on the same job or profile?', a: "Yes, re-running uses credits again (1 for a job, 10 for a profile) and reflects any changes made since the last run." }
    ]
  },
  bug: { label: 'Report a Bug', qas: [] },
  other: { label: 'Something else', qas: [] }
};
