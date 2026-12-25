// The example on the Letters page. It shows what each choice does, with the person's own
// projects and facts. Real letters are written by the AI for one job at a time.
// Gives every part of the letter as [key, name, text], always in the same order; a part that is left out
// has no text. What comes from the profile stands in [brackets].
Snag.badgeLine = (p) => {
  const raw = p?.raw ?? {}, facts = p?.facts ?? {}, jss = String(raw.jss ?? raw.jobSuccessScore ?? '').replace('%', '');
  return [facts.jss && jss && `${jss}% job success`, facts.tier && raw.tier, facts.earned && raw.earnings && `${raw.earnings} earned`, facts.country && raw.country].filter(Boolean).join(' · ');
};
Snag.sampleLetter = (p, l) => {
  const we = p?.type === 'agency', own = (s) => (we ? s.replace(/\bI've\b/g, "We've").replace(/\bI'd\b/g, "We'd").replace(/\bI'll\b/g, "We'll").replace(/\bI\b/g, 'we').replace(/\bmy\b/g, 'our').replace(/\bMy\b/g, 'Our').replace(/(^|[.!?]\s)we\b/g, '$1We') : s);
  const pieces = p ? Snag.linked(p).sort((a, b) => (b.use === 'Always') - (a.use === 'Always')).slice(0, 2) : [], short = (x) => Snag.shortName(x.name), best = pieces[0] ? `[${short(pieces[0])}]` : 'something very close to this', raw = p?.raw ?? {}, facts = p?.facts ?? {}, rate = Snag.rateOf(raw), jss = String(raw.jss ?? raw.jobSuccessScore ?? '').replace('%', '');
  const open = {
    proof: `I built ${best}, and your project needs the same kind of work.`, client: 'The hard part of your project is getting the first version right. That is what I would solve first.',
    numbers: jss && facts.jss ? `[${jss}% job success]${raw.jobs || raw.totalJobs ? ` over [${raw.jobs || raw.totalJobs} jobs]` : ''}. Yours is work I know well.` : 'Yours is work I know well.', experience: "Taking over a project like yours is work I've done before, so I know where it usually goes wrong.",
    extra: "I'd deliver what you asked for, and show you one thing to improve that you may not have noticed.", call: 'Could we look at your project together for 15 minutes? I can show you how I would start.'
  }[l.open || (pieces.length ? 'proof' : 'client')]; // without a project to show, Snag would not open with one
  const plan = { Professional: 'I would begin with a short plan, agree the milestones and keep you informed at every step.', Friendly: "I'd love to start with a quick look at what you have, sort out the tricky bits first and build it up with you from there.", Direct: 'My plan: fix the biggest problem first, then the rest, then hand it over.', Enthusiastic: "This is my favourite kind of project. I can't wait to make the hard part feel easy for the people who use it." }[l.tone];
  const more = ['In the first week I would test it the way your customers use it, so we fix causes and not symptoms.', 'After that you get something new to try each week, so nothing is a surprise at the end.', 'I would also leave short notes on how it works, so your team can look after it later.', 'If something takes longer than planned, you will hear it from me early, with a way forward.'];
  const proofs = pieces.map((x) => `[${short(x)}]${x.about ? `: ${x.about.split(/(?<=[.!?])\s/)[0].slice(0, 110)}` : ' is close to what you need.'}\n${x.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}`), badge = l.badge && Snag.badgeLine(p);
  const fixed = {
    hi: 'Hi Alex,', open: own(open), weekly: l.weekly && own("You'll get a written update from me every week."), say: l.always.trim().replace(/([^.!?])$/, '$1.'),
    price: own((l.price === 'rate' && facts.rate && rate && `My rate is [$${rate}/hr].`) || (l.price === 'other' && l.priceText && `I can do this for [${l.priceText}].`) || ''),
    ask: l.ask && 'What have you tried so far?', call: l.call && 'Could we talk this week?', sign: `${badge ? `[${badge}]\n` : ''}${(raw.name ?? 'Your name').split(we ? /$/ : ' ')[0]}`
  };
  // The parts that make it longer come in one by one, as long as that brings it closer to the length they want.
  const fill = { proof: proofs[0], plan: own(plan), proof2: proofs[1], more: own(more[0]), more2: own(more[1]), more3: own(more[2]), more4: own(more[3]) }, inside = {};
  const size = (parts) => Snag.countWords(Object.values({ ...fixed, ...parts }).filter(Boolean).join(' '));
  for (const [k, text] of Object.entries(fill)) if (text && Math.abs(size({ ...inside, [k]: text }) - l.words) <= Math.abs(size(inside) - l.words)) inside[k] = text;
  const all = { ...fixed, ...inside };
  return [['hi', ''], ['open', 'Opening'], ['plan', 'Plan'], ['proof', 'Proof'], ['proof2', ''], ['more', 'Details'], ['more2', ''], ['more3', ''], ['more4', ''], ['weekly', 'Updates'], ['say', 'Your line'], ['price', 'Price'], ['ask', 'Question'], ['call', 'Call'], ['sign', badge ? 'Badge' : '']].map(([k, name]) => [k, name, all[k] || '']);
};
Snag.countWords = (s) => s.split(/\s+/).filter((w) => /\w/.test(w.normalize('NFKC'))).length;
