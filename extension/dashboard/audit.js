// What a profile audit sends to the server, and what changed since the last one.
{
  const same = (a, b) => String(a ?? '') === String(b ?? ''), key = (s) => String(s).trim().toLowerCase();

  /** Worked out here, not by the AI, so credit for a fix is never a guess. */
  function changes(was, is) {
    const skills = (r) => r.skillsArr ?? r.skills ?? [], added = skills(is).filter((s) => !skills(was).some((x) => key(x) === key(s))), removed = skills(was).filter((s) => !skills(is).some((x) => key(x) === key(s)));
    const line = (name, a, b) => `${name}: ${same(a, b) ? 'unchanged' : `changed from "${String(a ?? '').slice(0, 300)}" to "${String(b ?? '').slice(0, 300)}"`}`;
    return [
      line('TITLE', was.title ?? was.summary, is.title ?? is.summary), `SKILLS ADDED: ${added.join(', ') || 'none'}`, `SKILLS REMOVED: ${removed.join(', ') || 'none'}`,
      line('BIO', was.bio ?? was.description, is.bio ?? is.description), line('RATE', was.rate ?? was.minRate, is.rate ?? is.minRate),
      ...[['PORTFOLIO ITEMS', 'portfolioTotal'], ['FINISHED UPWORK JOBS', 'completedJobs'], ['CERTIFICATIONS', 'certificationCount'], ['EMPLOYMENT HISTORY', 'employmentCount']].filter(([, k]) => k in is).map(([n, k]) => `${n}: ${was[k] === is[k] ? `unchanged (${is[k] ?? 0})` : `${was[k] ?? 0} before, ${is[k] ?? 0} now`}`)
    ].join('\n');
  }

  /** The words of a role, to tell goals apart however they were typed. Empty for an audit of the profile as it is. */
  Snag.goalKey = (goal) => (goal ? goal.role.trim().toLowerCase().replace(/\s+/g, ' ') : '');
  Snag.auditsOf = (p) => Snag.data.audits[p?.id] ?? { list: [], scores: [], use: {} };
  Snag.lastAudit = (p, key) => Snag.auditsOf(p).list.find((x) => key === undefined || Snag.goalKey(x.goal) === key);

  /** All that is needed later to say what changed. The newest audit of each goal keeps everything it read. */
  const KEEP = ['title', 'summary', 'skillsArr', 'skills', 'hourlyRate', 'rate', 'minRate', 'maxRate', 'portfolioTotal', 'completedJobs', 'certificationCount', 'employmentCount', 'names'];
  const slim = (s = {}) => ({ ...Object.fromEntries(KEEP.filter((k) => k in s).map((k) => [k, s[k]])), ...('bio' in s ? { bio: String(s.bio ?? '').slice(0, 600) } : {}), ...('description' in s ? { description: String(s.description ?? '').slice(0, 600) } : {}) });
  const MOST = 24;

  /** `goal` is null for the profile as it is, or { role, way, words: [{ word, n }], jobs }. `wish` is { note, from, to }. */
  Snag.auditProfile = async (p, goal, wish, onStep) => {
    const key = Snag.goalKey(goal), before = Snag.lastAudit(p, key), who = Snag.who(p, { all: true }), use = Snag.auditsOf(p).use ?? {};
    if (p.type === 'freelancer') Object.assign(who.profile, { portfolioCount: p.pieces.length, portfolioTotal: Math.max(p.total ?? 0, p.pieces.length), portfolioTitles: p.pieces.map((x) => [x.name, x.role, x.skills.length && `Skills: ${x.skills.join(', ')}`, x.about, x.url ? `URL: ${x.url}` : 'No link'].filter(Boolean).join(' | ')) });
    const snapshot = { ...who.profile, names: p.pieces.map((x) => x.name) };
    if (before) Object.assign(who.profile, { previousAudit: before.audit, profileChanges: changes(before.snapshot, snapshot) });
    const answer = await Snag.api('/ai/profile-audit', { id: crypto.randomUUID(), who, categories: p.fields, aim: { rate: wish.from, top: wish.to, note: wish.note }, ...(goal ? { goal: { ...goal, uses: goal.words.map((w) => w.word).filter((w) => use[Snag.plainWord(w)] === 'y') } } : {}) }, onStep);
    if (answer.code) return answer;
    delete snapshot.portfolio; delete snapshot.portfolios;
    const at = Date.now(), { list, ...rest } = Snag.auditsOf(p), seen = new Set([key]);
    const kept = { id: `a${at}`, at, goal, wish, audit: answer.audit, done: {}, steps: {}, edits: {}, snapshot, before: before?.audit.overallScore ?? null };
    Snag.data.audits[p.id] = { ...rest, list: [kept, ...list.map((x) => { const k = Snag.goalKey(x.goal), first = !seen.has(k); seen.add(k); return first ? x : { ...x, snapshot: slim(x.snapshot) }; })].slice(0, MOST) };
    await Snag.save('audits');
    return { ...answer, kept };
  };

  /** What is different between two audits, in words, by section: [section, short, in full]. */
  Snag.changesBetween = (was = {}, is = {}) => {
    const skills = (r) => [r.skillsArr ?? r.skills ?? []].flat(), added = skills(is).filter((s) => !skills(was).some((x) => key(x) === key(s))), removed = skills(was).filter((s) => !skills(is).some((x) => key(x) === key(s)));
    const flat = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, 600), differ = (k) => k in was && k in is && flat(was[k]) !== flat(is[k]), more = (k, one) => { const d = (+is[k] || 0) - (+was[k] || 0); return k in was && k in is && d ? `${Math.abs(d)} ${one}${Math.abs(d) === 1 ? '' : 's'} ${d > 0 ? 'added' : 'gone'}` : ''; };
    const agency = 'summary' in is, few = (l) => (l.length > 4 ? `${l.slice(0, 4).join(', ')} and ${l.length - 4} more` : l.join(', '));
    return [
      differ('title') && ['title', 'New title', `New title: "${flat(is.title)}"`], differ('summary') && ['summary', 'New tagline', `New tagline: "${flat(is.summary)}"`],
      differ('bio') && ['bio', 'Rewritten', 'Overview rewritten'], differ('description') && ['description', 'Rewritten', 'Description rewritten'],
      (added.length || removed.length) && ['skills', added.length ? `${added.length} added` : `${removed.length} removed`, [added.length && `Skills added: ${few(added)}`, removed.length && `${added.length ? 'taken out' : 'Skills taken out'}: ${few(removed)}`].filter(Boolean).join('; ')],
      more('portfolioTotal', 'project') && ['portfolio', more('portfolioTotal', 'project'), more('portfolioTotal', 'project')], more('completedJobs', 'job') && [agency ? 'workHistory' : 'history', more('completedJobs', 'job').replace('added', 'finished'), more('completedJobs', 'job').replace('added', 'finished')],
      more('certificationCount', 'certificate') && ['certificates', more('certificationCount', 'certificate'), more('certificationCount', 'certificate')], (differ('hourlyRate') || differ('minRate') || differ('maxRate')) && ['positioning', 'New rate', `New rate: ${agency ? `$${is.minRate} to $${is.maxRate}` : `$${Snag.rateOf(is)} an hour`}`]
    ].filter(Boolean);
  };

  // How much each section counts. The server uses the same numbers, and sends them along with every new audit.
  const WEIGHTS = {
    title: 0.11, bio: 0.14, skills: 0.1, portfolio: 0.15, history: 0.19, credibility: 0.12, certificates: 0.02, completeness: 0.06, positioning: 0.11,
    agency: { summary: 0.1, description: 0.12, skills: 0.08, services: 0.08, portfolio: 0.15, featuredClients: 0.05, workHistory: 0.16, credibility: 0.12, team: 0.07, positioning: 0.07 }
  };
  Snag.sectionScore = (s, done) => (done[s.id] ? Math.max(9, s.score) : s.score);
  /** The total, with fixed sections counted as 9 until the next audit. `other` sets the score of a section, to see what it would do. */
  Snag.auditScore = ({ audit, done }, type, other = {}) => (Object.values(done).some(Boolean) || Object.keys(other).length ? Math.round(audit.sections.reduce((t, s) => t + (other[s.id] ?? Snag.sectionScore(s, done)) * Snag.weightOf(s, type), 0) * 10) / 10 : audit.overallScore);

  // ── What the page shows ────────────────────────────────────────────────
  Snag.SECTIONS = {
    freelancer: ['Title', 'Overview', 'Skills', 'Portfolio', 'Work history', 'Credibility', 'Certifications', 'Completeness', 'Rate and niche'],
    agency: ['Tagline', 'Description', 'Skills', 'Services', 'Portfolio', 'Featured clients', 'Work history', 'Credibility', 'Team', 'Positioning']
  };
  /** The same sections by id, in the same order. */
  Snag.SECTION_IDS = { freelancer: Object.keys(WEIGHTS).filter((k) => k !== 'agency'), agency: Object.keys(WEIGHTS.agency) };
  /** Sections where a paste on Upwork is all it takes. The others need new work, clients or time. */
  Snag.QUICK = ['title', 'bio', 'summary', 'description', 'skills', 'services', 'positioning'];
  Snag.weightOf = (s, type) => s.weight ?? (type === 'agency' ? WEIGHTS.agency : WEIGHTS)[s.id] ?? 0;
  Snag.standing = (n) => [[9, 'Elite'], [7.5, 'Strong'], [6, 'Good'], [4.5, 'Average'], [3, 'Weak'], [0, 'Critical']].find(([from]) => n >= from)[1];
  /**
   * A fix is advice with the text to paste in quotes, sometimes more than one. This takes it apart:
   * `{ say }` is what to do, `{ paste }` is a text for the profile. Names and numbers in quotes, like "React Native" or "$30/hr", stay in the advice.
   */
  Snag.fixParts = (fix, id) => {
    const out = [], tell = (s) => { const t = s.replace(/^[\s.,;:)]+/, '').replace(/[ \t]+/g, ' ').trim(); if (/[a-z]{3}/i.test(t)) out.push({ say: t[0].toUpperCase() + t.slice(1) }); };
    const whole = ['title', 'bio', 'summary', 'description'].includes(id), text = (t) => (whole ? t.length >= 12 : /,\s/.test(t) || t.split(/\s+/).length >= 5);
    let at = 0;
    for (const m of fix.matchAll(/["“]([^"“”]*)["”]/g)) {
      if (!text(m[1].trim())) continue;
      tell(fix.slice(at, m.index)); out.push({ paste: m[1].trim() }); at = m.index + m[0].length;
    }
    tell(fix.slice(at));
    return at || !whole ? out : [{ paste: fix.trim() }]; // these are all text, even without quotes
  };

  /** Free and at once: is the profile complete? Only about what the last sync saw, so what is missing is "not seen". [name, fine, what was found] */
  Snag.basics = (p) => {
    const r = p.raw, n = (x) => (Array.isArray(x) ? x.length : +x || 0), many = (k, one, most = `${one}s`) => `${k} ${k === 1 ? one : most}`, not = 'Not seen';
    const title = String(r.title ?? '').trim(), about = String(r.bio ?? r.description ?? '').trim(), skills = n(r.skillsArr ?? r.skills), items = Math.max(p.pieces.length, p.total ?? 0), links = p.pieces.filter((x) => x.url).length;
    const text = (name, t) => [name, t.length >= 300, t ? `${t.length < 300 ? 'Short: ' : ''}${t.length.toLocaleString('en-US')} characters` : not], some = (name, k, one, most) => [name, k > 0, k ? many(k, one, most) : not], has = (name, x) => [name, !!String(x ?? '').trim(), String(x ?? '').replace(/\s*\|\s*/g, ', ').trim() || not];
    const common = [['Skills', skills >= 10, skills ? `${many(skills, 'skill')}${skills < 10 ? ', room for more' : ''}` : not], ['Portfolio', items >= 5, items ? `${many(items, 'project')}${items < 5 ? ', room for more' : ''}` : not], ['Project links', p.pieces.length > 0 && links === p.pieces.length, p.pieces.length ? `${links} of ${p.pieces.length} have a link` : 'No projects yet']];
    if (p.type === 'agency') return [has('Tagline', r.summary), text('Description', about), ...common, some('Services', n(r.services), 'service'), some('Featured clients', n(r.featuredClients), 'client'), some('Team', n(r.members), 'member'), some('Awards', n(r.awards), 'award'), has('Languages', (r.languages ?? []).join?.(', ') ?? r.languages), has('Smallest project', r.minimumProjectSize), has('Year founded', r.agencyYearFounded)];
    return [
      ['Title', title.length > 0 && title.length <= 70, title ? `${title.length > 70 ? 'Too long: ' : ''}${title.length} of 70 characters` : not], text('Overview', about), ...common,
      some('Upwork jobs', n(r.completedJobs) || n(r.jobs), 'finished job'), some('Experience', n(r.show?.work) || n(r.employmentCount), 'job'), some('Certifications', n(r.certificationCount), 'certificate'), 
      ['Education', !!r.education, r.education ? 'Listed' : not], has('Languages', Array.isArray(r.languages) ? r.languages.join(', ') : r.languages), ['Intro video', !!r.hasVideoIntro, r.hasVideoIntro ? 'Added' : not], ['ID check', !!r.idVerified, r.idVerified ? 'Verified' : not]
    ];
  };

  /** What the last sync read for each section, in a few words. Shown while the AI works. */
  Snag.readFor = (p) => {
    const r = p.raw, l = Snag.basics(p), of = (name) => l.find((x) => x[0] === name)?.[2], jss = String(r.jss ?? r.jobSuccessScore ?? '').replace('%', ''), agency = p.type === 'agency', closed = +r.workHistory?.closedTotal || 0;
    const trust = [r.tier, jss && `${jss}% job success`].filter(Boolean).join(', ') || (r.idVerified ? 'ID verified' : 'No badge yet'), skills = [r.skillsArr ?? r.skills ?? []].flat().length, rate = Snag.rateOf(r), some = (n, w) => (n ? `${n} ${w}${n === 1 ? '' : 's'}` : 'None yet');
    return agency ? { summary: r.summary ? `${r.summary.length} characters` : 'None yet', description: of('Description'), skills: some(skills, 'skill'), services: of('Services'), portfolio: of('Portfolio'), featuredClients: of('Featured clients'), workHistory: some(closed, 'finished job'), credibility: trust, team: of('Team'), positioning: r.minRate ? `$${r.minRate} to $${r.maxRate} an hour` : 'No rate seen' }
      : { title: of('Title'), bio: of('Overview'), skills: some(skills, 'skill'), portfolio: of('Portfolio'), history: of('Upwork jobs'), credibility: trust, certificates: of('Certifications'), completeness: `${l.filter((x) => x[1]).length} of ${l.length} basics in place`, positioning: rate ? `$${rate} an hour now` : 'No rate seen' };
  };

  /** Sections whose part of the profile is different from what the audit read. */
  Snag.changedSince = (p, { at, snapshot: was }) => {
    if (!was || p.savedAt <= at) return [];
    const flat = (x) => JSON.stringify(Array.isArray(x) ? [...x].sort() : x ?? '').replace(/\\n|\s+/g, ' ').toLowerCase(), is = { ...p.raw, portfolioCount: p.pieces.length, portfolioTotal: Math.max(p.total ?? 0, p.pieces.length), names: p.pieces.map((x) => x.name) };
    const reads = p.type === 'agency' ? { summary: ['summary'], description: ['description'], skills: ['skills', 'skillsArr'], services: ['services'], featuredClients: ['featuredClients'], team: ['members', 'managers'], positioning: ['minRate', 'maxRate', 'minimumProjectSize'] }
      : { title: ['title'], bio: ['bio'], skills: ['skillsArr'], portfolio: ['portfolioTotal', 'names'], credibility: ['idVerified', 'testimonialCount'], certificates: ['certificationCount'], completeness: ['hasVideoIntro', 'githubLinked', 'languages', 'availability'], positioning: ['hourlyRate'] };
    return Object.entries(reads).filter(([, keys]) => keys.some((k) => k in was && k in is && flat(was[k]) !== flat(is[k]))).map(([id]) => id);
  };
}
