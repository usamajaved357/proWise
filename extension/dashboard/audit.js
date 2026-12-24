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
      ...[['PORTFOLIO ITEMS', 'portfolioCount'], ['CERTIFICATIONS', 'certificationCount'], ['EMPLOYMENT HISTORY', 'employmentCount']].filter(([, k]) => k in is).map(([n, k]) => `${n}: ${was[k] === is[k] ? `unchanged (${is[k] ?? 0})` : `${was[k] ?? 0} before, ${is[k] ?? 0} now`}`)
    ].join('\n');
  }

  Snag.auditProfile = async (p) => {
    const before = Snag.data.audits[p.id], who = Snag.who(p, { all: true });
    if (p.type === 'freelancer') Object.assign(who.profile, { portfolioCount: p.pieces.length, portfolioTitles: p.pieces.map((x) => [x.name, x.role, x.skills.length && `Skills: ${x.skills.join(', ')}`, x.about, x.url ? `URL: ${x.url}` : 'No link'].filter(Boolean).join(' | ')) });
    const snapshot = { ...who.profile };
    if (before) Object.assign(who.profile, { previousAudit: before.audit, profileChanges: changes(before.snapshot, snapshot) });
    const { aim } = Snag.data.prefs, answer = await Snag.api('/ai/profile-audit', { id: crypto.randomUUID(), who, categories: p.fields, aim: { field: aim.field, rate: aim.rate || null } });
    if (answer.code) return answer;
    delete snapshot.portfolio; delete snapshot.portfolios;
    Snag.data.audits[p.id] = { at: Date.now(), audit: answer.audit, done: {}, snapshot, before: before?.audit.overallScore ?? null };
    await Snag.save('audits');
    return answer;
  };

  // How much each section counts. The server uses the same numbers.
  const WEIGHTS = {
    title: 0.08, bio: 0.15, skills: 0.08, portfolio: 0.15, history: 0.15, credibility: 0.08, certificates: 0.08, completeness: 0.08, positioning: 0.15,
    agency: { summary: 0.1, description: 0.12, skills: 0.08, services: 0.08, portfolio: 0.15, featuredClients: 0.07, workHistory: 0.12, credibility: 0.1, team: 0.1, positioning: 0.08 }
  };
  Snag.sectionScore = (s, done) => (done[s.id] ? Math.max(9, s.score) : s.score);
  /** The total, with fixed sections counted as 9 until the next audit. */
  Snag.auditScore = ({ audit, done }, type) => {
    const w = type === 'agency' ? WEIGHTS.agency : WEIGHTS;
    return Object.values(done).some(Boolean) ? Math.round(audit.sections.reduce((t, s) => t + Snag.sectionScore(s, done) * (w[s.id] ?? 0), 0) * 10) / 10 : audit.overallScore;
  };
}
