// The facts under a profile audit. They must be right for a newcomer, a specialist and an agency alike.
import { describe, expect, it } from 'vitest';
import { readApplicant, type Applicant } from '../src/ai/input';
import { problems, score, WEIGHTS, type ProfileAudit } from '../src/ai/profile-audit';
import { complete, measure, proofs, verdicts, type Measured } from '../src/ai/profile-facts';

const TODAY = '2026-12-29';
const job = (title: string, from: string, to: string, paid: number, skills: string[], more: object = {}) => ({ title, from, to, paid, skills, stars: to ? 5 : null, words: to ? 60 : 0, ...(to ? {} : { open: true }), ...more });
const person = (over: object = {}): Applicant => readApplicant({ type: 'freelancer', profile: { name: 'Sam Lee', title: 'React Developer', bio: 'I build shops in React. '.repeat(20), hourlyRate: '30', skillsArr: ['React', 'Node.js', 'CSS'], employmentCount: 1, ...over } }, [])!;
const swift = ['Swift', 'SwiftUI', 'iOS'], many = [1, 2, 3, 4, 5, 6].map((n) => job(`iPhone fix ${n}`, `2026-0${n}-01`, `2026-0${n}-20`, 100, swift));
const look = (who: Applicant) => { const m = measure(who, TODAY), p = proofs(who, m); return { m, p, v: verdicts(who, m), says: (id: string) => p[id]!.map((x) => x.text).join(' ') }; };
const audit = (over: Record<string, Partial<ProfileAudit['sections'][number]>> = {}): ProfileAudit => ({ overallScore: 0, status: '', headline: 'h', topWins: [], topFixes: [], rateInsight: '', sections: Object.keys(WEIGHTS.freelancer).map((id) => ({ id, label: id, score: 8, verdict: 'Good', short: 's', now: null, finding: 'Fine.', fix: null, ...over[id] })) });
const wrong = (who: Applicant, m: Measured, id: string, fix: string, finding = 'Fine.') => problems(audit({ [id]: { fix, finding } }), who, m, JSON.stringify(who.raw));

describe('what an audit knows for sure', () => {
  it('weighs both numbers when they add up to 1', () => {
    for (const set of Object.values(WEIGHTS)) expect(Object.values(set).reduce((a, b) => a + b, 0)).toBeCloseTo(1);
  });

  it('never counts missing jobs, reviews or badges against a newcomer', () => {
    const { m, p, v, says } = look(person({ memberSince: '2026-11-20', portfolioTotal: 6, skillsArr: 'React,Vue,CSS,HTML,Node.js,Figma,Git,Jest,Sass,Vite'.split(',') }));
    expect(m.stage).toBe('new');
    expect(v.scores).toMatchObject({ history: null, credibility: null });
    expect([...p.history!, ...p.credibility!].filter((x) => x.mood === 'bad')).toEqual([]);
    expect(says('history')).toContain("isn't counted against you");
    const total = score(audit({ history: { score: 0 }, credibility: { score: 0 }, completeness: { score: 8 } }), WEIGHTS.freelancer, v);
    expect(total.overallScore).toBeGreaterThan(6); // the two zeros count for nothing
    expect(total.sections.find((s) => s.id === 'history')).toMatchObject({ early: true, weight: 0 });
    expect(total.sections.reduce((t, s) => t + s.weight!, 0)).toBeCloseTo(1, 2);
  });

  it('sees when the title promises other work than clients hired them for', () => {
    const { m, v, says } = look(person({ completedJobs: 6, jobs: '6', jss: '100%', tier: 'Top Rated', contracts: many }));
    expect(m).toMatchObject({ stage: 'established', mismatch: 'fully' });
    expect(says('title')).toContain('Swift (6), SwiftUI (6) and iOS (6) across 6 jobs. Your title names none of these.');
    expect(says('title')).toContain('names React, but no Upwork job of yours shows it yet');
    expect(v.caps).toMatchObject({ title: 6, positioning: 5.5 });
    expect(look(person({ title: 'iOS Developer | Swift', completedJobs: 6, contracts: many })).m.mismatch).toBe('');
  });

  it('looks at the money too, not only at the number of jobs', () => {
    const { m, says } = look(person({ completedJobs: 6, contracts: [...many, job('Shop in React', '2025-10-08', '', 7000, [])] }));
    expect(m.mismatch).toBe('partly');
    expect(says('positioning')).toContain('92% of your income comes from React');
    expect(says('history')).toContain('$7,000, 92% of what your contracts show, is in "Shop in React". It has been open since 8 October 2025 and has no public review yet.');
  });

  it('counts the days and the 24 months itself', () => {
    const old = [job('Old one', '2024-09-01', '2024-10-18', 900, swift), job('Newer', '2025-03-01', '2025-04-10', 300, swift)];
    const { m, says, v } = look(person({ memberSince: '2020-09-29', lastWorked: '2026-09-25', completedJobs: 2, contracts: old, tier: 'Top Rated' }));
    expect(m).toMatchObject({ recent: 1, quiet: 95, first: '2024-09-01', last: '2025-04-10' });
    expect(says('history')).toContain('You joined Upwork on 29 September 2020');
    expect(says('completeness')).toContain('Your badge needs activity in the last 90 days');
    expect(v.scores.completeness).toBe(9.5); // a badge means a complete profile, video or not
  });

  it('finds claims that do not add up, and contact details', () => {
    const work = 'Developer | Orbit (Mar 2022 - Present)\n\nLead | Nexa (Jan 2023 - Present)';
    const { m, says, v } = look(person({ bio: 'I have 12 years of experience. Write to sam@shop.example.', employmentSummary: work, employmentCount: 2 }));
    expect(m).toMatchObject({ claim: 12, years: 4, contact: 'sam@shop.example' });
    expect(m.overlaps).toEqual([{ a: 'Orbit', b: 'Nexa', months: 47 }]);
    expect(says('bio')).toContain('You state 12 years, but the oldest job you list started 4 years ago.');
    expect(v.caps.bio).toBe(4);
    expect(look(person({ bio: '4 years of React.', employmentSummary: work })).says('bio')).not.toContain('You state');
  });

  it('knows how many projects there are, even when only some were read', () => {
    const { m, says, v } = look(person({ portfolioCount: 1, portfolioTotal: 10, portfolios: [{ title: 'Shop', urls: [], desc: 'x' }] }));
    expect(m).toMatchObject({ total: 10, read: 1 });
    expect(says('portfolio')).toContain('This audit read 1 of them');
    expect(v.caps.portfolio).toBe(10);
    expect(wrong(person(), m, 'portfolio', 'Add a SwiftUI project with a link.')).toHaveLength(1);
  });

  it("adds up Upwork's own list for a complete profile", () => {
    const bare = person(), full = person({ employmentCount: 3, education: 'BSc', portfolioTotal: 4, certificationCount: 1 });
    expect(complete(bare, measure(bare, TODAY))).toBe(60);
    expect(complete(full, measure(full, TODAY))).toBe(100);
  });

  it('says nothing it cannot know after an older sync', () => {
    const { m, p, v } = look(person({ jobs: '11', jss: '98%', tier: 'Top Rated', completedJobs: null }));
    expect(m).toMatchObject({ stage: 'established', mismatch: '', joined: '', quiet: null });
    expect(p.title!.every((x) => x.mood === 'ok')).toBe(true);
    expect(v.scores.credibility).toBe(7.5);
  });

  it("doesn't call someone quiet while work is running", () => {
    const { m, says, v } = look(person({ completedJobs: 6, openContracts: 1, contracts: [...many.slice(0, 5), job('Old', '2025-01-01', '2025-02-01', 100, swift)] }));
    expect(m.quiet).toBeNull();
    expect(says('history')).toContain('and you have work running');
    expect(v.scores.history).toBe(7);
  });

  it('judges an agency by its own rules', () => {
    const who = readApplicant({ type: 'agency', profile: { name: 'Pixel Co', summary: 'Apps for clinics', description: 'x'.repeat(400), skills: ['React'], services: [{}], members: [{ name: 'A' }, { name: 'B' }], numberOfEmployees: '10-20', memberSinceDateTime: '2021-05-01', jobSuccessScore: 92, workHistory: { closedTotal: 40, activeTotal: 0, items: [{ title: 'Clinic app', startedOn: '2026-08-01', endedOn: '2026-12-01', rating: 5, totalCost: 4000 }] } } }, [])!;
    const { says, v, p } = look(who);
    expect(says('credibility')).toContain('Your Job Success Score is 92%');
    expect(says('team')).toContain('Clients see 2 people in your team, and you state a size of 10-20.');
    expect(p.team![0]!.mood).toBe('warn');
    expect(v.scores.workHistory).toBe(10);
    expect(Object.keys(p).sort()).toEqual(Object.keys(WEIGHTS.agency).sort());
  });
});

describe('what an audit may not say', () => {
  const who = person({ completedJobs: 6, contracts: many }), m = measure(who, TODAY);
  it.each([
    ['Request two more testimonials from past clients.'], ['Create a Specialized Profile for iOS.'], ['Switch on "Available Now" so clients see you.'], ['Turn on Open for work.'],
    ['This will boost your ranking in search.'], ['The algorithm rewards fresh profiles.'], ['Close your old contracts to raise your Job Success Score.'], ['Raise your rate to the market rate.']
  ])('stops: %s', (fix) => { expect(wrong(who, m, 'completeness', fix)).toHaveLength(1); });

  it('stops titles over 70 characters and numbers that are nowhere on the profile', () => {
    expect(wrong(who, m, 'title', `"${'Senior React Developer '.repeat(4)}"`)[0]!.why).toContain('70 at most');
    expect(wrong(who, m, 'bio', 'Open with: "I built shops for 250 brands."')[0]!.why).toContain('250');
    expect(wrong(who, m, 'positioning', 'Raise your rate to "$45/hr".')).toEqual([]);
  });

  it('lets honest advice through', () => {
    for (const fix of ['Replace your title with "iOS Developer | Swift and SwiftUI".', 'When the work is finished, ask the client to leave feedback.', 'Put your SwiftUI app first in your portfolio.', 'Send a proposal this week.', 'Your published testimonial names SwiftUI, so quote that skill in your title.']) expect(wrong(who, m, 'credibility', fix)).toEqual([]);
  });
});
