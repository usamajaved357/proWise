// The example on the Letters page. It shows what each choice does, with the person's own
// project and rate. Real letters are written by the AI for one job at a time, by the same rules.
// Gives every part of the letter as [key, name, text], always in the same order; a part that is left out
// has no text. What comes from the profile stands in [brackets].
Snag.sampleLetter = (p, l) => {
  const we = p?.type === 'agency', own = (s) => (we ? s.replace(/\bI've\b/g, "We've").replace(/\bI'd\b/g, "We'd").replace(/\bI'll\b/g, "We'll").replace(/\bI\b/g, 'we').replace(/\bme\b/g, 'us').replace(/\bmy\b/g, 'our').replace(/\bMy\b/g, 'Our').replace(/(^|[.!?]\s)we\b/g, '$1We') : s);
  const best = p && Snag.linked(p).sort((a, b) => (b.use === 'Always') - (a.use === 'Always'))[0], raw = p?.raw ?? {}, rate = p?.facts?.rate && Snag.rateOf(raw), weeks = Math.ceil(100 / l.week);
  const plan = {
    Professional: 'I would start with a short plan, agree on the first milestone with you, and finish that part completely before moving on.',
    Friendly: "I'd start with the one thing your customers do most, get it working in a few days, and let you try it before we build the rest.",
    Direct: "First I'd build the one screen that matters most. You try it. Then I do the rest.",
    Enthusiastic: "I'd love to start with the one thing your customers do most. Getting that right early is the fun part, and you can try it within days."
  }[l.tone];
  const about = best?.about?.split(/(?<=[.!?])\s/)[0].replace(/[.!?]$/, '').slice(0, 110);
  const parts = {
    hi: 'Hi Alex,', open: 'The hard part of a project like this is the first version: if it tries to do everything at once, nobody gets to test it.', plan: own(plan),
    proof: best && `[${Snag.shortName(best.name)}] comes closest${about ? `: ${about[0].toLowerCase()}${about.slice(1)}` : ''}. You can see it at [${best.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}].`,
    price: own((l.price === 'rate' && rate && `My rate is [$${rate}/hr], and I work about ${l.week} hours a week, so 100 hours of work takes about ${weeks} week${weeks === 1 ? '' : 's'}.`) || (l.price === 'other' && l.priceText && `I can do this for [${l.priceText}].`) || ''),
    weekly: l.weekly && own("You'll get a short written update from me every week."), say: l.always.trim().replace(/([^.!?])$/, '$1.'),
    ask: l.free ? 'When are you free in the coming days to talk it through?' : 'Which part should your customers be able to use first?', sign: `Best regards,\n${(raw.name ?? 'Your name').split(we ? /$/ : ' ')[0]}`
  };
  // Every letter has 600 to 900 characters, so a short one says more about the work.
  const more = { more: "I'd test it the way your customers will use it, on real phones and with slow internet, so we find the problems before they do.", more2: 'If something turns out to be bigger than it looked, you will hear it early from me, together with a way forward.', more3: 'At the end I hand over short notes on how it works, so your team can look after it.' };
  for (const [k, text] of Object.entries(more)) if (Snag.letterLength(parts) < 600) parts[k] = own(text);
  return [['hi', ''], ['open', 'Problem'], ['plan', 'Approach'], ['more', ''], ['more2', ''], ['more3', ''], ['proof', 'Proof'], ['price', 'Price'], ['weekly', 'Updates'], ['say', 'Your line'], ['ask', 'Ending'], ['sign', '']].map(([k, name]) => [k, name, parts[k] || '']);
};
/** In characters, with an empty line between the parts, the way Upwork counts. */
Snag.letterLength = (parts) => Object.values(parts).filter(Boolean).join('\n\n').replace(/[[\]]/g, '').length;
Snag.countWords = (s) => s.split(/\s+/).filter((w) => /\w/.test(w.normalize('NFKC'))).length;
