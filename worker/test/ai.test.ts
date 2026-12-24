import { env as testEnv } from 'cloudflare:workers';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bold, polish, quote, readAnswers, trueQuotes } from '../src/ai/letter';
import { describe as feedPrompt, settle } from '../src/ai/feed';
import { mentions, readApplicant, readJob } from '../src/ai/input';
import { alreadyFilled, competition, correct, facts, trimHook, type JobAudit } from '../src/ai/job-audit';
import { WEIGHTS, score, type ProfileAudit } from '../src/ai/profile-audit';
import { addBought } from '../src/credits';
import type { Env } from '../src/env';
import app from '../src/index';
import { Browser, SITE, member } from './helpers';

const env = testEnv as unknown as Env;

// ── A pretend Claude ─────────────────────────────────────────────────────
const claude = { asked: [] as { model: string; system: string; user: string }[], reply: '' as string | (() => string | Promise<string>), stop: 'end_turn', status: 200 };
const realFetch = globalThis.fetch;
vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
  if (!String(input instanceof Request ? input.url : input).startsWith('https://api.anthropic.com/')) return realFetch(input, init);
  const body = JSON.parse(String(init?.body));
  claude.asked.push({ model: body.model, system: typeof body.system === 'string' ? body.system : body.system[0].text, user: body.messages[0].content });
  if (claude.status !== 200) return Response.json({ type: 'error', error: { type: 'overloaded_error', message: 'pretend trouble' } }, { status: claude.status, headers: { 'x-should-retry': 'false' } });
  const text = typeof claude.reply === 'string' ? claude.reply : await claude.reply();
  return Response.json({ id: 'msg_1', type: 'message', role: 'assistant', model: body.model, content: [{ type: 'text', text }], stop_reason: claude.stop, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } });
});
vi.spyOn(console, 'error').mockImplementation(() => {});

const LETTER = `===LETTER===
Hi Nick,
I shipped **FitPulse**, a Bluetooth fitness app.
https://fit.example
{{PRICE}} fixed, {{TIMELINE}}. Covers pairing and sync.
===END===
===ANSWERS===
[1] Yes, two of them.

Both are live.
[2] I can start on Monday.
===END===
===META===
HOOK: 1 PROOF
HOURS: 400-600
TIP1: Mention pairing.
ASK1: Bluetooth pairing | yes
ASK2: Weekly updates | No
===END===`;
const AUDIT: JobAudit = { verdict: 'Apply.', verdictReason: 'Good match.', competitionPressure: 'Extreme', profileFit: 'Strong', concerns: [], strengths: [], hookSuggestion: 'Hook 1 — I shipped FitPulse.' };
const profileAnswer = (): ProfileAudit => ({
  overallScore: 1, status: 'Weak', headline: 'h', topWins: [], topFixes: [], rateInsight: 'r',
  sections: Object.keys(WEIGHTS.freelancer).map((id) => ({ id, label: id, score: 8, verdict: 'Good', short: 's', now: null, finding: 'f', fix: null }))
});

const job = { title: 'React Native developer', description: 'We need a Bluetooth fitness app.', skills: 'React Native', budget: '', jobStats: { proposalRangeLabel: '5-10', proposalCount: 10, interviewingCount: 0, paymentVerified: true } };
const who = { type: 'freelancer', profile: { name: 'Ann Lee', title: 'App developer', hourlyRate: '$45.00/hr', jss: '98%', tier: 'Top Rated', country: 'Pakistan', skillsArr: ['React Native', 'Java'], portfolios: [{ title: 'FitPulse', urls: ['https://fit.example'], desc: 'Fitness', skills: [] }] } };

let count = 0;
async function person(credits = 0) {
  const b = await member(`writer${++count}@example.com`);
  const { user } = (await b.me()).data, balance = async () => (await b.go('/api/credits')).data.balance as number;
  await balance(); // opens the account with 2 free credits
  if (credits) await addBought(env, user.id, `test${count}`, credits);
  return { b, balance, letter: (id: string, more = {}) => b.go('/api/ai/letter', { id, job, who, ...more }) };
}
beforeEach(() => Object.assign(claude, { asked: [], reply: LETTER, stop: 'end_turn', status: 200 }));

describe('cover letters', () => {
  it('writes the letter and answers every question for one credit', async () => {
    const { letter } = await person();
    const { status, data } = await letter('letter-0001', { questions: ['1. Have you used Bluetooth?', '2. When can you start?'] });
    expect(status).toBe(200);
    expect(data.answers).toEqual(['Yes, two of them.\n\nBoth are live.', 'I can start on Monday.']);
    expect(data.letter).toContain('\nhttps://fit.example\n');
    expect(data.letter).toContain('$18,000-$27,000 fixed, 2-4 months.');
    expect(data.letter).toMatch(/^Hi Nick,\n\nI shipped .+\nhttps:\/\/fit\.example\n\n\$18/s); // room between paragraphs, links under their project
    expect(data.letter).not.toContain('{{');
    expect(data.balance).toBe(1);
    expect(claude.asked.at(-1)!.user).toContain('[1] Have you used Bluetooth?');
    expect(claude.asked.at(-1)!.system).toContain('ONLY TRUE CLAIMS');
  });

  it('may quote a review and name a past job, but only real ones', async () => {
    const { letter } = await person();
    const profile = { ...who.profile, quotes: [{ text: 'She jumped in quickly and kept us updated every single week.', job: 'iOS app' }], past: [{ title: 'Lead developer', at: 'Nexa Labs', when: 'Jun 2024 - Present', about: 'Bluetooth apps.' }] };
    claude.reply = LETTER.replace('{{PRICE}}', 'A past client wrote: "kept us updated every single week." I work the same way. Another said "the best developer we ever hired".\n{{PRICE}}');
    const { data } = await letter('letter-quote', { who: { type: 'freelancer', profile } });
    const { user, system } = claude.asked.at(-1)!;
    expect(user).toContain('- "She jumped in quickly and kept us updated every single week." (job: iOS app)');
    expect(user).toContain('- Lead developer, Nexa Labs (Jun 2024 - Present): Bluetooth apps.');
    expect(system).toContain('copied exactly from WHAT PAST CLIENTS SAID');
    expect(data.letter).toContain('A past client wrote: "kept us updated every single week." I work the same way.');
    expect(data.letter).not.toContain('best developer');
  });

  it('says nothing about reviews when there are none to use', async () => {
    const { letter } = await person();
    await letter('letter-noquote');
    expect(claude.asked.at(-1)!.user).not.toContain('OPTIONAL PROOF');
  });

  it('takes out sentences with made-up quotes, and leaves the rest alone', () => {
    const said = ['Great work, would 100% recommend again. He really cares about the project.', 'The hard part is pairing.'];
    const same = (s: string) => expect(trueQuotes(s, said)).toBe(s);
    same('One client wrote: "Great work, would 100% recommend again."');
    same('One client wrote "he really cares about the project", and it shows.');
    same('You wrote “the hard part is pairing”. I agree.');
    same('One said "Great work... cares about the project."');
    same('Is it the "sync" screen or the "pair now" button?');
    expect(trueQuotes('Hi Nick,\n\nI build apps. A client wrote: "He is the best developer alive." Let us talk.', said)).toBe('Hi Nick,\n\nI build apps. Let us talk.');
    expect(trueQuotes('A client said "he finished two weeks early" and paid a bonus. I start Monday.', said)).toBe('I start Monday.');
    expect(trueQuotes('Hi,\n\n"Great work, would 100% recommend him to everyone."\n\nAnn', said)).toBe('Hi,\n\nAnn');
  });

  it('charges a double click once', async () => {
    const { letter, balance } = await person();
    const both = await Promise.all([letter('letter-same'), letter('letter-same')]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await balance()).toBe(1);
  });

  it('gives the credit back whatever goes wrong', async () => {
    const { letter, balance } = await person();
    claude.status = 529;
    expect((await letter('fail-busy')).data).toMatchObject({ code: 'AI_BUSY', balance: 2 });
    Object.assign(claude, { status: 200, stop: 'max_tokens' });
    expect((await letter('fail-cut-off')).data).toMatchObject({ code: 'AI_FAILED', balance: 2 });
    Object.assign(claude, { stop: 'refusal' });
    expect((await letter('fail-refused')).status).toBe(503);
    Object.assign(claude, { stop: 'end_turn', reply: 'Sorry, no.' });
    expect((await letter('fail-no-letter')).status).toBe(503);
    expect(await balance()).toBe(2);
  });

  it('gives the credit back when the page is closed before it is ready', async () => {
    const { b, balance } = await person();
    const leaving = new AbortController();
    claude.reply = async () => { leaving.abort(); return LETTER; };
    const cookie = [...b.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
    const waits: Promise<unknown>[] = [];
    await app.fetch(new Request(`${SITE}/api/ai/letter`, { method: 'POST', signal: leaving.signal, headers: { cookie, origin: SITE, 'content-type': 'application/json' }, body: JSON.stringify({ id: 'letter-left', job, who }) }) as never,
      env, { waitUntil: (p: Promise<unknown>) => waits.push(p), passThroughOnException() {} } as never);
    await Promise.all(waits);
    expect(await balance()).toBe(2);
  });

  it('answers the extension early, so Chrome keeps waiting', async () => {
    const { b, balance } = await person();
    const early = (id: string) => b.go('/api/ai/letter', { id, job, who }, { 'x-reply': 'early' });
    expect(await early('letter-early')).toMatchObject({ status: 200, data: { balance: 1, answers: [] } });
    claude.status = 529;
    expect(await early('letter-early-2')).toMatchObject({ status: 200, data: { code: 'AI_BUSY', balance: 1 } });
    expect(await balance()).toBe(1);
  });

  it('says clearly when the credits have run out, without asking the AI', async () => {
    const { letter } = await person();
    await letter('letter-one-'); await letter('letter-two-');
    claude.asked = [];
    expect(await letter('letter-three')).toMatchObject({ status: 402, data: { code: 'NO_CREDITS', balance: 0, cost: 1 } });
    expect(claude.asked).toHaveLength(0);
  });

  it('follows every choice the sender made', async () => {
    const { letter } = await person(10);
    const { data } = await letter('choices-all', { settings: { words: 90, open: 'numbers', price: 'none', ask: false, call: false, badge: false, weekly: true, note: 'I can visit your office.', must: ['FitPulse'], only: true } });
    const { user, system } = claude.asked.at(-1)!;
    expect(system).toContain('80-100 words');
    expect(user).toContain('use HOOK 6 (NUMBERS)');
    expect(user).toContain('Portfolio (no heading, no dash) → Name.');
    expect(user).toContain('Do not mention a price');
    expect(user).toContain('update every week');
    expect(user).toContain('I can visit your office.');
    expect(user).toContain('show FitPulse and no other project');
    expect(user).toContain('(none: just end with the sign-off)');
    expect(data.asks).toEqual([{ text: 'Bluetooth pairing', covered: true }, { text: 'Weekly updates', covered: false }]);
    await letter('choices-none');
    expect(claude.asked.at(-1)!.user).toContain('Scope → Question → CTA → Badge → Name.');
    await letter('choices-cost', { settings: { price: 'other', priceText: '$2,400 fixed', earned: true, words: 9999, open: 'nonsense' }, who: { ...who, profile: { ...who.profile, earnings: '$120K+' } } });
    expect(claude.asked.at(-1)!.user).toContain('Say exactly "$2,400 fixed"');
    expect(claude.asked.at(-1)!.user).toContain('$120K+ earned');
    expect(claude.asked.at(-1)!.user).toContain('Choose the hook');
    expect(claude.asked.at(-1)!.system).toContain('190-210 words');
  });

  it('uses the tone, the field and the agency voice that were chosen', async () => {
    const { letter } = await person(10);
    await letter('tone-direct', { settings: { tone: 'direct', length: 'short' }, categories: ['Copywriting'] });
    expect(claude.asked.at(-1)!.user).toMatch(/Direct: results first/);
    expect(claude.asked.at(-1)!.user).toMatch(/content type, tone, and audience/);
    expect(claude.asked.at(-1)!.system).toContain('80-110 words');
    await letter('tone-none--');
    expect(claude.asked.at(-1)!.user).not.toMatch(/Tech stack in body/); // not everyone is a developer
    await letter('agency-one-', { who: { type: 'agency', profile: { name: 'Pixel Co', minRate: 30, maxRate: 50 } } });
    expect(claude.asked.at(-1)!.system).toContain('on behalf of an AGENCY');
    expect(claude.asked.at(-1)!.user).toContain('$30-$50/hr');
  });
});

describe('changing a letter', () => {
  const change = (b: Browser, id: string, letterId?: string) => b.go('/api/ai/letter/change', { id, letterId, job, who, letter: 'Hi Nick, old letter', request: 'Shorter', asks: ['Weekly updates'] });

  it('is free the first time, then costs one credit', async () => {
    const { b, letter, balance } = await person(10);
    await letter('letter-free');
    expect((await change(b, 'change-0001', 'letter-free')).data).toMatchObject({ free: true, balance: 11 });
    expect((await change(b, 'change-0001', 'letter-free')).status).toBe(409);
    expect((await change(b, 'change-0002', 'letter-free')).data).toMatchObject({ free: false, balance: 10 });
    expect(claude.asked.at(-1)!.user).toContain('USER REQUEST: Shorter');
    expect(claude.asked.at(-1)!.user).toContain('ASK1: Weekly updates | yes or no');
    expect(await balance()).toBe(10);
  });

  it('two clicks at once cannot both be free', async () => {
    const { b, letter, balance } = await person(10);
    await letter('letter-race');
    const both = await Promise.all([change(b, 'change-000a', 'letter-race'), change(b, 'change-000b', 'letter-race')]);
    expect(both.map((r) => r.data.free).sort()).toEqual([false, true]);
    expect(await balance()).toBe(10);
  });

  it('keeps the free one if it failed, and gives none for letters they never paid for', async () => {
    const { b, letter, balance } = await person(10);
    await letter('letter-keep');
    claude.status = 500;
    await change(b, 'change-fail', 'letter-keep');
    claude.status = 200;
    expect((await change(b, 'change-good', 'letter-keep')).data.free).toBe(true);
    expect((await change(b, 'change-made', 'letter-made-up')).data.free).toBe(false);
    const other = await person(10);
    expect((await change(other.b, 'change-steal', 'letter-keep')).data.free).toBe(false);
    expect(await balance()).toBe(10);
  });
});

describe('jobs for you', () => {
  const page = [{ ...job, title: 'React Native app' }, { ...job, title: 'Logo design', jobStats: { jobType: 'fixed', budgetNum: 40, paymentVerified: false } }, { ...job, title: 'Bluetooth sensor app' }];
  const PICKS = JSON.stringify({ jobs: [{ n: 2, fit: 'weak', concern: 'minor', why: 'This is design work, and you build apps.' }, { n: 1, fit: 'strong', concern: 'none', why: 'You shipped FitPulse, which is the same kind of app.' }] });

  it('answers every job on the page for one credit', async () => {
    const { b } = await person();
    claude.reply = PICKS;
    const { data } = await b.go('/api/ai/feed', { id: 'feed-check-1', jobs: page, who });
    expect(data.balance).toBe(1);
    expect(data.picks.map((p: { verdict: string }) => p.verdict)).toEqual(['apply', 'skip', 'maybe']); // in the page's order; one the AI forgot is never lost
    expect(claude.asked).toHaveLength(1);
    expect(claude.asked[0]!.user).toContain('[3] Bluetooth sensor app');
    expect((await b.go('/api/ai/feed', { id: 'feed-check-1', jobs: page, who })).status).toBe(409); // the same click again
    expect((await b.go('/api/credits')).data).toMatchObject({ used: { feed: 1 } });
  });

  it('gives the credit back when the AI fails, and never charges for a page it cannot read', async () => {
    const { b } = await person();
    claude.status = 500;
    expect((await b.go('/api/ai/feed', { id: 'feed-fail-1', jobs: page, who })).data).toMatchObject({ code: 'AI_BUSY', balance: 2 });
    claude.status = 200;
    expect((await b.go('/api/ai/feed', { id: 'feed-none-1', jobs: [], who })).data.code).toBe('NO_JOB');
    expect((await b.go('/api/ai/feed', { id: 'feed-blank-1', jobs: [{}, page[0]], who })).data.code).toBe('NO_JOB');
    expect((await b.go('/api/ai/feed', { id: 'feed-noone-1', jobs: page, who: {} })).data.code).toBe('NO_PROFILE');
    claude.reply = PICKS;
    expect((await b.go('/api/ai/feed', { id: 'feed-after-1', jobs: page, who })).data.balance).toBe(1);
  });

  it('reads at most 30 jobs, and keeps the facts of the page', () => {
    const jobs = page.map((x) => readJob(x)!), unpaid = readJob({ ...job, jobStats: { jobType: 'fixed', budgetNum: 900, paymentVerified: false } })!;
    expect(settle({ jobs: [{ n: 1, fit: 'strong', concern: 'none', why: 'Right up your street.' }] }, [unpaid])[0]).toEqual({ verdict: 'maybe', fit: 'strong', concern: 'minor', why: 'Right up your street. Their payment is not verified yet.' });
    expect(settle('nonsense', jobs)).toHaveLength(3);
    const say = (fit: string, concern: string) => settle({ jobs: [{ n: 1, fit, concern, why: 'x' }] }, [jobs[0]!])[0]!.verdict;
    expect([say('strong', 'none'), say('good', 'none'), say('good', 'minor'), say('strong', 'serious'), say('partial', 'none'), say('good', 'serious'), say('weak', 'none')]).toEqual(['apply', 'apply', 'maybe', 'maybe', 'maybe', 'skip', 'skip']);
    const prompt = feedPrompt(jobs, readApplicant(who, ['Mobile Development'])!);
    expect(prompt).toContain('Categories: Mobile Development');
    expect(prompt).toContain('fixed price $40');
    // what they charge is a range, because it depends on the task; nonsense is ignored
    const range = (rateRange: unknown) => readApplicant({ ...who, profile: { ...(who as { profile: object }).profile, rateRange } }, [])!;
    expect(feedPrompt(jobs, range({ from: 15, to: 40 }))).toContain('Rate: $15 to $40/hr, depending on the task');
    expect(range({ from: 15, to: 40 }).rate).toBe(27.5);
    expect(range({ from: 40, to: 15 }).rateText).toBe(readApplicant(who, [])!.rateText);
  });
});

describe('job audits', () => {
  it('costs one credit and trusts the page over the AI', async () => {
    const { b } = await person();
    claude.reply = JSON.stringify(AUDIT);
    const { data } = await b.go('/api/ai/job-audit', { id: 'job-audit-1', job, who });
    expect(data).toMatchObject({ balance: 1, audit: { verdict: 'Apply.', competitionPressure: 'Moderate', hookSuggestion: 'I shipped FitPulse.' } });
  });

  it('is free, and needs no AI, when the job is already filled', async () => {
    const { b } = await person();
    const { data } = await b.go('/api/ai/job-audit', { id: 'job-audit-2', job: { ...job, jobStats: { hiredCount: 1 } }, who });
    expect(data).toMatchObject({ balance: 2, audit: { verdict: 'Skip this.' } });
    expect(claude.asked).toHaveLength(0);
    expect(alreadyFilled(readJob({ ...job, jobStats: { hiredCount: 1, numberOfPositions: 3 } })!)).toBeNull();
  });

  it('reads the competition from what Upwork shows, and never guesses', () => {
    const level = (jobStats: object) => competition(facts(readJob({ ...job, jobStats })!));
    expect(level({ proposalRangeLabel: 'Less than 5', interviewingCount: 0 })).toBe('Low');
    expect(level({ proposalRangeLabel: '10-20', proposalCount: 20, interviewingCount: 0 })).toBe('Moderate');
    expect(level({ proposalRangeLabel: '20-50', proposalCount: 50, interviewingCount: 0 })).toBe('High');
    expect(level({ proposalRangeLabel: '50+', proposalCount: 50 })).toBe('Extreme');
    expect(level({ proposalRangeLabel: '5-10', interviewingCount: 12 })).toBe('Extreme');
    expect(level({ proposalRangeLabel: 'Less than 5', interviewingCount: 0, engagementDuration: 'More than 6 months' })).toBe('Low');
    expect(level({ proposalRangeLabel: 'Less than 5', interviewingCount: 3, engagementDuration: 'More than 6 months' })).toBe('Moderate');
    expect(level({ proposalRangeLabel: 'Less than 5', interviewingCount: 21, engagementDuration: 'More than 6 months' })).toBe('Extreme');
    expect(level({})).toBe('Unknown');
  });

  it('corrects what the AI gets wrong about the client', () => {
    const check = (jobStats: object, audit: Partial<JobAudit>, budget = '') => { const j = readJob({ ...job, budget, jobStats: { proposalRangeLabel: '5-10', ...jobStats } })!; return correct({ ...AUDIT, ...audit }, j, facts(j)); };
    expect(check({ jobType: 'fixed', paymentVerified: false }, {}, '$500')).toMatchObject({ verdict: 'Apply carefully.', concerns: [{ title: 'Payment not verified' }] });
    const fresh = check({ paymentVerified: true, phoneVerified: true }, { concerns: [{ title: 'No hiring history', detail: 'x' }, { title: 'Rate gap', detail: 'y' }] });
    expect(fresh.concerns.map((c) => c.title)).toEqual(['Rate gap']);
    expect(fresh.strengths[0]!.title).toBe('Verified, organized client');
    expect(check({ clientTotalSpent: '$52K', clientTotalHires: 20 }, { concerns: [{ title: 'Phone not verified', detail: 'x' }] }).concerns).toEqual([]);
    expect(check({ clientSpentNum: 1000, clientTotalHires: 20 }, { strengths: [{ title: 'Client pays well', detail: 'x' }] }).strengths).toEqual([]);
    expect(check({ proposalRangeLabel: '50+' }, {}).verdict).toBe('Apply carefully.');
  });
});

describe('profile audits', () => {
  it('costs ten credits and works out the total itself', async () => {
    const { b } = await person(20);
    claude.reply = JSON.stringify(profileAnswer());
    const { data } = await b.go('/api/ai/profile-audit', { id: 'profile-1', who });
    expect(data).toMatchObject({ balance: 12, audit: { overallScore: 8, status: 'Strong' } });
    expect(claude.asked.at(-1)!.user).toContain('AVERAGE RATING: Unknown');
  });

  it('aims the fixes, and only quotes lines that are really on the profile', async () => {
    const { b } = await person(20), answer = profileAnswer();
    answer.sections[0]!.now = '“App  Developer.”'; answer.sections[1]!.now = 'I never wrote this.';
    claude.reply = JSON.stringify(answer);
    const { data } = await b.go('/api/ai/profile-audit', { id: 'profile-aim', who, aim: { field: 'Bluetooth devices', rate: 70 } });
    expect(claude.asked.at(-1)!.user).toMatch(/Bluetooth devices[\s\S]*\$70/);
    expect(data.audit.sections.slice(0, 2).map((s: { now: string | null }) => s.now)).toEqual(['“App  Developer.”', null]);
    expect((await b.go('/api/credits')).data.used).toEqual({ letter: 0, job: 0, feed: 0, profile: 10 });
  });

  it('refuses a profile it could not read, before charging', async () => {
    const { b, balance } = await person(20);
    expect((await b.go('/api/ai/profile-audit', { id: 'profile-2', who: { type: 'freelancer', profile: { name: 'Ann' } } })).data.code).toBe('EMPTY_PROFILE');
    expect(await balance()).toBe(22);
  });

  it('gives the credits back when sections are missing', async () => {
    const { b, balance } = await person(20);
    const half = profileAnswer();
    claude.reply = JSON.stringify({ ...half, sections: half.sections.slice(0, 5) });
    expect((await b.go('/api/ai/profile-audit', { id: 'profile-3', who })).status).toBe(503);
    expect(await balance()).toBe(22);
  });

  it('counts every section once, and the weights add up', () => {
    for (const weights of Object.values(WEIGHTS)) expect(Object.values(weights).reduce((a, b) => a + b, 0)).toBeCloseTo(1);
    const twice = profileAnswer();
    twice.sections.push({ ...twice.sections[0]!, score: 0 });
    expect(score(twice, WEIGHTS.freelancer).sections).toHaveLength(9);
  });
});

describe('misuse', () => {
  it('needs a sign-in, our own site, a real job and a real profile', async () => {
    expect((await new Browser().go('/api/ai/letter', { id: 'letter-x-1', job, who })).status).toBe(401);
    const { b, letter, balance } = await person();
    for (const more of [{ job: {} }, { who: {} }, { id: 'x' }, { id: null }, { job: 'text', who: [] }]) expect((await letter('letter-bad-', more)).status).toBe(400);
    b.origin = 'https://evil.example';
    expect((await letter('letter-evil')).status).toBe(403);
    b.origin = 'chrome-extension://ofkoamemnfkojlpbdbpdfpampppgodde';
    expect((await letter('letter-ours')).status).toBe(200);
    expect(await balance()).toBe(1);
  });

  it('slows down someone sending far too many', async () => {
    const { letter } = await person(100);
    const all = await Promise.all(Array.from({ length: 25 }, (_, i) => letter(`letter-many-${i}`)));
    expect(all.filter((r) => r.status === 429).length).toBeGreaterThan(5);
  });
});

describe('tidying what the AI wrote', () => {
  it('leaves links alone and removes long dashes', () => {
    expect(polish('**FitPulse**, same stack.\nhttps://fit.example/a-b', '', 0)).toBe('𝗙𝗶𝘁𝗣𝘂𝗹𝘀𝗲, same stack.\nhttps://fit.example/a-b');
    expect(polish('Backend — all live. See — https://a.example', '', 0)).toBe('Backend. All live. See. https://a.example');
    expect(polish('More in my portfolio if useful.\nhttps://a.example\nAnn', '', 0)).toBe('More in my portfolio if useful.\nhttps://a.example\nAnn');
    expect(bold('**https://a.example**')).toBe('https://a.example');
  });

  it('never leaves a hole or a $0 where the price should be', () => {
    expect(quote('8-12', 20)).toEqual({ price: '$160-$240', time: '1-2 days' });
    expect(quote('40', 20)).toEqual({ price: '$800', time: '1 week' });
    expect(quote('1,200-1,500 hours', 50)).toEqual({ price: '$60,000-$75,000', time: '6-9 months' });
    expect(polish('$6,000 fixed, tests included. Timeline: [X weeks].\nCall me.', '', 45)).toBe('$6,000 fixed, tests included.\nCall me.');
    expect(polish('Hello.\n{{PRICE}} fixed, {{TIMELINE}}.\nCall me.', '', 45)).toBe('Hello.\nCall me.');
  });

  it('puts every answer in its own box', () => {
    expect(readAnswers('[2] Two\nstill two\n[1] One\n[9] Extra', 3)).toEqual(['One', 'Two\nstill two', '']);
    expect(trimHook(`Hook 3 — ${'word '.repeat(60)}`).length).toBeLessThanOrEqual(160);
    expect(trimHook('Not applicable — this is not your specialty.')).toBe('');
    expect(trimHook('Hook [1] — I shipped FitPulse.')).toBe('I shipped FitPulse.');
    expect(trimHook(`I have not built a Shopify store, so I will say that first. ${'It would be new to me. '.repeat(3)}My React and Node.js work covers dashboards and apps for vans.`)).toMatch(/new to me\.$/);
    expect(trimHook(`${'I built a live dashboard for vans '.repeat(3)}and an app, but I have not shipped a Shopify store yet, so I would rather flag that now than later on.`)).toMatch(/ yet\.$/);
  });

  it('knows Java from JavaScript', () => {
    expect(mentions('A JavaScript and Node.js job', 'Java')).toBe(false);
    expect(mentions('Java, Kotlin', 'Java')).toBe(true);
    expect(mentions('We use Node.js.', 'Node.js')).toBe(true);
    expect(mentions('C++ developer', 'C++')).toBe(true);
    expect(mentions('C++ developer', 'C')).toBe(false);
  });

  it('puts a real product link before a design file', () => {
    const read = readApplicant({ profile: { name: 'A', portfolio: [{ title: 'P', urls: ['https://figma.com/x', 'https://live.example'] }, { title: 'Q', url: 'javascript:alert(1)' }] } }, []);
    expect(read!.projects.map((p) => p.url)).toEqual(['https://live.example', '']);
  });
});
