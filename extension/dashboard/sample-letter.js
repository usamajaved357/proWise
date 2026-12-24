// The example on the Letters page. It shows what each choice does, with the person's own
// projects and facts. Real letters are written by the AI for one job at a time.
Snag.sampleLetter = (p, l) => {
  const we = p?.type === 'agency', own = (s) => (we ? s.replace(/\bI've\b/g, "We've").replace(/\bI'd\b/g, "We'd").replace(/\bI'll\b/g, "We'll").replace(/\bI\b/g, 'We').replace(/\bmy\b/g, 'our').replace(/\bMy\b/g, 'Our') : s);
  const pieces = p ? Snag.linked(p).sort((a, b) => (b.use === 'Always') - (a.use === 'Always')).slice(0, 2) : [], short = (x) => x.name.split(/\s+\|\s+/)[0], best = pieces[0] ? short(pieces[0]) : 'your best project', raw = p?.raw ?? {}, rate = Snag.rateOf(raw), jss = String(raw.jss ?? raw.jobSuccessScore ?? '').replace('%', '');
  const open = {
    proof: `I built [${best}], and your project needs the same kind of work.`, client: 'The hard part of your project is [getting the first version right]. That is what I would solve first.',
    numbers: `[${jss || 98}% job success]${raw.jobs || raw.totalJobs ? ` over [${raw.jobs || raw.totalJobs} jobs]` : ''}. Yours is work I know well.`, experience: "Taking over a project like yours is [work I've done before], so I know where it usually goes wrong.",
    extra: "I'd deliver what you asked for, and [show you one thing to improve] that you may not have noticed.", call: 'Could we look at your project together for 15 minutes? I can [show you how I would start].'
  }[l.open || 'proof'];
  const body = { Professional: 'I would begin with a short plan, [agree the milestones] and keep you informed at every step.', Friendly: "I'd love to start with a quick look at what you have, [sort out the tricky bits first] and build it up with you from there.", Direct: 'My plan: [fix the biggest problem first], then the rest, then hand it over.', Enthusiastic: "This is my favourite kind of project. I can't wait to [make the hard part feel easy] for the people who use it." }[l.tone];
  const more = ['In the first week I would test it the way your customers use it, so we fix causes and not symptoms.', 'After that you get something new to try each week, so nothing is a surprise at the end.', 'I would also leave short notes on how it works, so your team can look after it later.', 'If something takes longer than planned, you will hear it from me early, with a way forward.'];
  const count = (s) => s.split(/\s+/).filter((w) => /\w/.test(w)).length, facts = p?.facts ?? {};
  const proofs = pieces.map((x) => `[${short(x)}]${x.about ? `: ${x.about.split(/(?<=[.!?])\s/)[0].slice(0, 110)}` : ' is close to what you need.'}\n${x.url.replace(/^https?:\/\//, '')}`);
  const badge = l.badge ? [facts.jss && jss && `${jss}% job success`, facts.tier && raw.tier, facts.earned && (raw.earnings ?? '') && `${raw.earnings} earned`, facts.country && raw.country].filter(Boolean).join(' · ') : '';
  const end = [l.weekly && "You'll get [a written update every week].", l.price === 'rate' && facts.rate && rate && `My rate is [$${rate}/hr].`, l.price === 'other' && l.priceText && `I can do this for [${l.priceText}].`, l.ask && 'What have you tried so far?', l.call && 'Could we talk this week?', `${badge ? `${badge}\n` : ''}${(raw.name ?? 'Your name').split(we ? /$/ : ' ')[0]}`].filter(Boolean);
  const top = ['Hi Alex,', open], middle = [], size = (list) => count([...top, ...list, ...end].join(' '));
  for (const s of [proofs[0], body, proofs[1], ...more].filter(Boolean)) if (Math.abs(size([...middle, s]) - l.words) <= Math.abs(size(middle) - l.words)) middle.push(s);
  const place = (s) => (s === body ? 0 : proofs.includes(s) ? 1 : 2);
  return own([...top, ...middle.sort((a, b) => place(a) - place(b)), ...end].join('\n\n'));
};
