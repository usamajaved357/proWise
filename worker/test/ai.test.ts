import { env as testEnv } from 'cloudflare:workers';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { merged, polish, quote, readAnswers, trueQuotes } from '../src/ai/letter';
import { isName } from '../src/ai/client-name';
import { conditions, missingTools, requests, signature, wantsPrice, without } from '../src/ai/letter-asks';
import { mend, problems } from '../src/ai/letter-checks';
import { copied, isShort, lookBack, repeated, shapeFor, twice } from '../src/ai/letter-shape';
import { describe as feedPrompt, settle } from '../src/ai/feed';
import { mentions, readApplicant, readJob } from '../src/ai/input';
import { alreadyFilled, competition, correct, facts, overLimit, scamSigns, trimHook, type JobAudit } from '../src/ai/job-audit';
import { WEIGHTS, score, type ProfileAudit } from '../src/ai/profile-audit';
import { LETTER_AGENCY, LETTER_FREELANCER } from '../src/ai/prompts/letter';
import { filled, leftovers, likeTheirs, measure, mixedUp, readOwn, segments, signOff, type Own } from '../src/ai/my-way';
import { addBought, TRIES } from '../src/credits';
import type { Env } from '../src/env';
import app from '../src/index';
import { Browser, SITE, member } from './helpers';

const env = testEnv as unknown as Env;

// ── A pretend Claude ─────────────────────────────────────────────────────
const claude = { /** What it says when asked for the client's first name, and what it was asked. */ name: 'none', names: [] as string[], asked: [] as { model: string; system: string; user: string }[], reply: '' as string | (() => string | Promise<string>), stop: 'end_turn', status: 200, breaks: false };
const realFetch = globalThis.fetch;
vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
  if (!String(input instanceof Request ? input.url : input).startsWith('https://api.anthropic.com/')) return realFetch(input, init);
  const body = JSON.parse(String(init?.body)), naming = typeof body.system === 'string' && body.system.startsWith('You find the first name');
  if (naming) claude.names.push(body.messages[0].content); else claude.asked.push({ model: body.model, system: typeof body.system === 'string' ? body.system : body.system[0].text, user: body.messages[0].content });
  if (claude.status !== 200) return Response.json({ type: 'error', error: { type: 'overloaded_error', message: 'pretend trouble' } }, { status: claude.status, headers: { 'x-should-retry': 'false' } });
  const text = naming ? claude.name : typeof claude.reply === 'string' ? claude.reply : await claude.reply();
  if (body.stream) {
    const event = (type: string, more: object) => `event: ${type}\ndata: ${JSON.stringify({ type, ...more })}\n\n`, pieces = text.match(/[\s\S]{1,37}/g) ?? [];
    return new Response([
      event('message_start', { message: { id: 'msg_1', type: 'message', role: 'assistant', model: body.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } }),
      event('content_block_start', { index: 0, content_block: { type: 'text', text: '' } }),
      ...pieces.slice(0, claude.breaks ? pieces.length / 2 : undefined).map((t) => event('content_block_delta', { index: 0, delta: { type: 'text_delta', text: t } })),
      ...(claude.breaks ? [event('error', { error: { type: 'overloaded_error', message: 'pretend trouble halfway' } })] : [event('content_block_stop', { index: 0 }), event('message_delta', { delta: { stop_reason: claude.stop, stop_sequence: null }, usage: { output_tokens: 1 } }), event('message_stop', {})])
    ].join(''), { headers: { 'content-type': 'text/event-stream' } });
  }
  return Response.json({ id: 'msg_1', type: 'message', role: 'assistant', model: body.model, content: [{ type: 'text', text }], stop_reason: claude.stop, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } });
});
vi.spyOn(console, 'error').mockImplementation(() => {});

const LETTER = `===LETTER===
Hi Nick,

Your trainers put the phone down mid-set, so the Bluetooth band has to find its way back without a tap.

I'd start with pairing on five real phones, old ones included, before any screen gets designed. That shows in the first days what the band can and can't do.

FitPulse has the same pairing flow, and you can try it at https://fit.example today.

{{PRICE}} fixed, {{TIMELINE}}, for pairing, sync and the workout screen.

If something turns out to be bigger than it looked, you'll hear it from me early, with a way forward.

Should a workout keep counting when the phone is out of range of the band?

Best regards,
Ann
===END===
===ANSWERS===
[1] Two of them.

Both are live.
[2] I can start on Monday.
===END===
===META===
HOURS: 400-600
PHASE: no
TIP1: Mention pairing.
ASK1: Bluetooth pairing | yes
ASK2: Weekly updates | No
===END===`;
const AUDIT: JobAudit = { verdict: 'Apply.', verdictReason: 'Good match.', competitionPressure: 'Extreme', profileFit: 'Strong', concerns: [], strengths: [], hookSuggestion: 'Hook 1 — I shipped FitPulse.' };
const profileAnswer = (): ProfileAudit => ({
  overallScore: 1, status: 'Weak', headline: 'h', topWins: [], topFixes: [], rateInsight: 'r',
  sections: Object.keys(WEIGHTS.freelancer).map((id) => ({ id, label: id, score: 8, verdict: 'Good', short: 's', now: null, finding: 'f', fix: null }))
});

const job = { title: 'React Native developer', description: 'We need a Bluetooth fitness app. Please include your rate.', skills: 'React Native', budget: '', jobStats: { proposalRangeLabel: '5-10', proposalCount: 10, interviewingCount: 0, paymentVerified: true } };
const who = { type: 'freelancer', profile: { name: 'Ann Lee', title: 'App developer', hourlyRate: '$45.00/hr', jss: '98%', tier: 'Top Rated', country: 'Pakistan', skillsArr: ['React Native', 'Java'], portfolios: [{ title: 'FitPulse', urls: ['https://fit.example'], desc: 'Fitness', skills: [] }] } };

let count = 0;
async function person(credits = 0) {
  const b = await member(`writer${++count}@example.com`);
  const { user } = (await b.me()).data, balance = async () => (await b.go('/api/credits')).data.balance as number;
  await balance(); // opens the account with 2 free credits
  if (credits) await addBought(env, user.id, `test${count}`, credits);
  return { b, balance, letter: (id: string, more = {}) => b.go('/api/ai/letter', { id, job, who, ...more }) };
}
beforeEach(() => Object.assign(claude, { asked: [], name: 'none', names: [], reply: LETTER, stop: 'end_turn', status: 200, breaks: false }));

describe('cover letters', () => {
  it('writes the letter and answers every question for one credit', async () => {
    const { letter } = await person();
    const { status, data } = await letter('letter-0001', { questions: ['1. Have you used Bluetooth?', '2. When can you start?'] });
    expect(status).toBe(200);
    expect(data.answers).toEqual(['Two of them.\n\nBoth are live.', 'I can start on Monday.']);
    expect(data.letter).toContain('at https://fit.example today.');
    expect(data.letter).toContain('$18,000-$27,000 fixed, 3-5 months, for pairing');
    expect(data.letter).toMatch(/^Hi Nick,\n\nYour trainers .+\n\nBest regards,\nAnn$/s);
    expect(data.warnings).toEqual([]);
    expect(claude.asked).toHaveLength(1); // a letter that passes is written once
    expect(data.letter).not.toContain('{{');
    expect(data.balance).toBe(1);
    expect(claude.asked.at(-1)!.user).toContain('[1] Have you used Bluetooth?');
    expect(claude.asked.at(-1)!.system).toContain('ONLY TRUE CLAIMS');
  });

  it('may quote a review and name a past job, but only real ones', async () => {
    const { letter } = await person();
    const profile = { ...who.profile, quotes: [{ text: 'She jumped in quickly and kept us updated every single week.', job: 'iOS app' }], past: [{ title: 'Lead developer', at: 'Nexa Labs', when: 'Jun 2024 - Present', about: 'Bluetooth apps.' }] };
    claude.reply = LETTER.replace(/If something[^\n]+/, 'A past client wrote: "kept us updated every single week." I work the same way. Another said "the best developer we ever hired".');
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
    const { data } = await letter('choices-all', { settings: { price: 'none', free: true, weekly: true, note: 'I can visit your office.', must: ['FitPulse'], only: true } });
    const { user } = claude.asked[0]!;
    expect(user).toContain('ask in one short sentence when they are free');
    expect(user).toContain('Do not mention a price');
    expect(user).toContain('update every week');
    expect(user).toContain('I can visit your office.');
    expect(user).toContain('show FitPulse and no other project');
    expect(data.asks).toEqual([{ text: 'Bluetooth pairing', covered: true }, { text: 'Weekly updates', covered: false }]);
    await letter('choices-none');
    expect(claude.asked.at(-1)!.user).toMatch(/ENDING: (?:one short, specific question|one short sentence with what you would need|no closing line)/);
    await letter('choices-cost', { settings: { price: 'other', priceText: '$2,400 fixed', week: 'nonsense' }, who: { ...who, profile: { ...who.profile, earnings: '$120K+' } } });
    expect(claude.asked.at(-1)!.user).toContain('Say exactly "$2,400 fixed"');
    expect(claude.asked.at(-1)!.user).toContain('Earned on Upwork: $120K+');
    expect((await letter('choices-week', { settings: { week: 50 } })).data.letter).toContain('1-3 months');
  });

  it('uses one project, and two only when the client asks for examples', async () => {
    const { letter } = await person(10);
    await letter('proof-one--');
    expect(claude.asked.at(-1)!.user).toContain('USE ONLY THE 1 THAT COMES CLOSEST');
    await letter('proof-two--', { job: { ...job, description: 'A Bluetooth app. Please share examples of similar apps you built.' } });
    expect(claude.asked.at(-1)!.user).toContain('USE THE 2 CLOSEST');
    await letter('asks-order-', { job: { ...job, description: 'A Bluetooth app. When can you start? How many years have you done this? What is your rate?' } });
    expect(claude.asked.at(-1)!.user).toMatch(/exactly these 3 points in this order:\n1\. When can you start\?\n2\. How many years[^\n]+\n3\. What is your rate\?/);
    const bare = await letter('proof-none-', { who: { ...who, profile: { ...who.profile, portfolios: [] } } });
    expect(claude.asked.at(-1)!.user).toContain('leave the proof line out');
    expect(bare.data.tips[1]).toContain('picks the 1 that fits each job best');
  });

  it('offers a small budget as a first phase, and tells the sender the whole price', async () => {
    const { letter } = await person(10), fixed = { ...job, budget: '$500', jobStats: { jobType: 'fixed', budgetNum: 500, paymentVerified: true } };
    claude.reply = LETTER.replace('PHASE: no', 'PHASE: yes').replace('400-600', '80-120').replace('{{PRICE}} fixed, {{TIMELINE}}, for', '$500 fixed as a first phase for');
    const { data } = await letter('budget-tiny', { job: fixed });
    expect(claude.asked.at(-1)!.user).toContain('paid first phase with one clear deliverable');
    expect(data.letter).not.toContain('$3,600');
    expect(data.tips[0]).toBe('Mention pairing. Their $500 pays for a first phase. The whole job looks more like $3,600-$5,500 and 3-4 weeks at your rate.');
    claude.reply = LETTER.replace('400-600', '10-12');
    expect((await letter('budget-fine', { job: fixed })).data.tips[0]).toBe('Mention pairing.');
  });

  it('uses the tone, the field and the agency voice that were chosen', async () => {
    const { letter } = await person(10);
    await letter('tone-direct', { settings: { tone: 'direct' }, categories: ['Copywriting'] });
    expect(claude.asked.at(-1)!.user).toMatch(/Direct: results first/);
    expect(claude.asked.at(-1)!.user).toMatch(/content type, tone, and audience/);
    await letter('tone-none--');
    expect(claude.asked.at(-1)!.user).not.toMatch(/Tech stack in body/); // not everyone is a developer
    claude.reply = LETTER.replace('Best regards,\nAnn', 'Best regards,\nPixel Co');
    await letter('agency-one-', { who: { type: 'agency', profile: { name: 'Pixel Co', minRate: 30, maxRate: 50 } } });
    expect(claude.asked.at(-1)!.system).toContain('for an agency');
    expect(claude.asked.at(-1)!.user).toContain('Sign-off: Pixel Co');
    expect(claude.asked.at(-1)!.user).toContain('$30-$50/hr');
  });
});

describe('letters that differ', () => {
  const post = readJob({ title: 'React developer', description: 'We need a booking app for our clinic, with payments and reminders. '.repeat(10) })!, old = (shape: string, letter = 'Hi there,\n\nText.') => ({ shape, letter });
  const LAST = 'Hi Tom,\n\nIn FitPulse a trainer sees all thirty bands at once on one screen, even when one drops out.\n\nMy rate is $45/hr and I have thirty hours a week free for you.\n\nBest regards,\nAnn';

  it('builds a letter another way than the last three', () => {
    const seen: string[] = [];
    for (let i = 0; i < 12; i++) { const shape = shapeFor(post, 'Ann', seen.map((x) => old(x))); expect(seen.slice(0, 3)).not.toContain(shape); seen.unshift(shape); }
    expect(new Set(seen).size).toBeGreaterThan(3);
    expect(shapeFor(post, 'Ann', [old('something else')])).toBeTruthy();
  });

  it('starts with the cause when something is broken, but not twice in a row', () => {
    const broken = readJob({ title: 'Fix our app', description: 'The app crashes at checkout and we see duplicate payments.' })!;
    expect(shapeFor(broken, 'Ann', [])).toBe('cause');
    expect(shapeFor(broken, 'Ann', [old('cause')])).not.toBe('cause');
    expect(isShort(broken, 0)).toBe(true);
    expect(isShort(broken, 3)).toBe(false);
    expect(isShort(post, 0)).toBe(false);
  });

  it('finds a sentence from an earlier letter, but not the price, a new one, or what the sender always says', () => {
    const same = 'In FitPulse a trainer sees all thirty bands at once on one screen, also on old phones.', letter = (x: string) => `Hi Sue,\n\n${x}\n\nBest regards,\nAnn`;
    expect(repeated(letter(same), [old('work', LAST)])).toEqual([same]);
    expect(repeated(letter('My rate is $45/hr and I have thirty hours a week free for you.'), [old('work', LAST)])).toEqual([]);
    expect(repeated(letter('Pairing a band takes a trainer two seconds, because the app remembers each of them.'), [old('work', LAST)])).toEqual([]);
    expect(repeated(letter(same), [old('work', LAST)], same)).toEqual([]);
    expect(lookBack([old('work', LAST)])).toEqual([]); // one sentence: nothing to compare a beginning and an end with
  });

  it('tells Claude about earlier letters and the stories, and has a repeated sentence written new', async () => {
    const { letter } = await person(10), again = 'FitPulse has the same pairing flow for your trainers and it works on every phone, https://fit.example';
    const mine = { ...who, profile: { ...who.profile, portfolios: [{ ...who.profile.portfolios[0], hard: 'Bands lost their pairing in the gym.', won: 'Setup went from ten minutes to one.' }] } };
    const with_ = LETTER.replace(/FitPulse has[^\n]+/, again), replies = [with_, LETTER];
    claude.reply = () => replies.shift()!;
    const { data } = await letter('earlier-one', { who: mine, earlier: [{ shape: 'work', letter: `Hi Bo,\n\nThe first words of the last letter are standing right here for you.\n\n${again}\n\nBest regards,\nAnn` }, { shape: 'x' }, 'junk'] });
    const [first, second] = claude.asked;
    expect(first!.user).toContain("WHAT WAS HARD, in the sender's own words: Bands lost their pairing in the gym.");
    expect(first!.user).toContain('Setup went from ten minutes to one.');
    expect(first!.user).toContain('Began: The first words of the last letter');
    expect(second!.user).toContain("nearly the same as in the sender's last letters");
    expect(data.warnings).toEqual([]);
    expect(data.shape).toMatch(/^[a-z]+$/);
    expect(data.shape).not.toBe('work');
  });

  it('moves a price that stands alone, and lets a short post have a short letter', () => {
    expect(mend('Hi there,\n\nPayments go through one key per order.\n\nMy rate is $25/hr.\n\nIs it live?', {})).toBe('Hi there,\n\nPayments go through one key per order. My rate is $25/hr.\n\nIs it live?');
    expect(mend('Hi there,\n\nMy rate is $25/hr.', {})).toBe('Hi there,\n\nMy rate is $25/hr.');
    const check = (n: number, short: boolean) => problems({ letter: `Hi there,\n\n${'We talk. '.repeat(n)}`, answers: [], sources: [], mine: '', length: true, short }).map((p) => p.kind);
    expect(check(40, true)).not.toContain('length');
    expect(check(40, false)).toContain('length');
    expect(problems({ letter: 'Do you share a doctor? That decides how it works.', answers: [], sources: [], mine: '', length: true }).map((p) => p.kind)).toContain('stock');
  });
});

describe('a letter for the Hive job', () => {
  const POST = `Some of our patients drive more than four hours to see us. We're building our own EMR, called Hive. Every minute it saves a nurse or surgeon on charting is a minute they can spend with a patient, and faster scheduling gets someone out of pain sooner.
We want one full-time engineer who will join our small development team and stay for years.
What you need:
* TypeScript, JavaScript, Node.js and Python
* Healthcare software experience helps but isn't required
To apply, start your cover letter with the word "Hive" so we know you read this, and answer the screening questions`;
  const hive = { title: 'Full-stack engineer to help build our EMR (full-time, long-term)', description: POST, skills: 'Full Stack Development', budget: '', jobStats: { jobType: 'hourly' } };
  const SENT = `Hive
Hi there,

Faster scheduling gets someone out of pain sooner, so I'd test each scheduling change on a copy of real bookings before your nurses see it.

I'd ship changes in small pieces your team can try first, with each one checked against the charting time it should save. I'd set up tests and deploys before the first feature, so every change goes through the same checks.

In FitPulse the owner runs every order from one admin board, from received to delivered. I built that board and the API behind it: https://fit.example

Your work splits into pieces you can try, and I'd work on it ongoing at $25/hr.

Which charting task takes your nurses the longest today?

Best regards,
Ann`;
  const FINE = SENT.replace(/Faster scheduling[^\n]+/, "A patient who drove four hours can't simply come back tomorrow, so a mistake in the calendar costs far more here than in most apps.").replace(/Your work splits[^\n]+/, "I'm looking for one team to join full time and to stay with.");
  const kinds = (letter: string) => problems({ letter, answers: [], sources: ['Hive'], mine: '', length: true, post: POST, priceless: true, full: true }).map((p) => p.kind);

  it('would no longer let the first letter through', () => {
    expect(kinds(SENT).sort()).toEqual(['copied', 'full', 'price', 'private']);
    expect(kinds(FINE)).toEqual([]);
    expect(kinds(FINE.replace(/A patient who[^\n]+/, "Faster scheduling gets a patient out of pain sooner, so I'd start with the booking rules and test them."))).toEqual(['copied']);
    expect(kinds(FINE.replace(/A patient who[^\n]+/, "Since every minute a nurse saves on charting goes back to a patient, I'd start by reading how a chart is saved."))).toEqual(['copied']);
    expect(problems({ letter: FINE, answers: ['It runs.', "I can't point to a real case, so I'd rather not invent one."], sources: ['Hive'], mine: '', length: true }).map((p) => p.kind)).toEqual(['shy']);
    expect(problems({ letter: FINE, answers: ["I don't yet have a specific case I can describe."], sources: ['Hive'], mine: '', length: true }).map((p) => p.kind)).toEqual(['shy']);
    expect(requests(POST)).toEqual([]);
    expect(kinds(FINE.replace('small pieces', 'small pieces, tested with made-up patients and never real patient records,'))).toEqual([]);
  });

  it('says what Claude has to do and what only the sender knows', async () => {
    const { letter } = await person(10), reply = (text: string) => `===LETTER===\n${text}\n===END===\n===ANSWERS===\n[1] I read and test it.\n===END===\n===META===\nHOURS: 40-60\nTIP1: A tip.\nNEED: 1 | Tell What the AI got wrong and how you noticed.\nNEED: 7 | nothing\nASK1: Full time | yes\n===END===`, replies = [reply(SENT), reply(FINE)];
    claude.reply = () => replies.shift()!;
    const { data } = await letter('hive-letter', { job: hive, questions: ['Tell us about a time AI-written code was wrong. How did you catch it?'] });
    const { user } = claude.asked[0]!;
    expect(user).toContain("The client doesn't ask for a price");
    expect(user).not.toContain('Say the rate');
    expect(user).toContain('full time; somebody who stays for the long run');
    expect(user).toContain('SCREENING KEYWORD: Hive');
    expect(claude.asked[1]!.user).toContain('Faster scheduling gets someone out of pain sooner');
    expect(data.warnings).toEqual([]);
    expect(data.letter).not.toMatch(/\$|rate/);
    expect(data.notes).toEqual(["Answer 1: add what the AI got wrong and how you noticed. They asked, and your profile doesn't say.", "They ask for TypeScript, Node.js and Python, and your profile doesn't show them. If you have used them, add one true sentence.", "The letter says you are looking for full-time work. Take that out if it isn't true."]);
  });

  it('catches words taken from the post, daily use nobody proved, and tools nobody asked about', () => {
    const found = (letter: string, answers: string[] = []) => problems({ letter, answers, sources: ['Hive', POST], mine: '', length: true, post: POST }).map((p) => p.kind);
    expect(found(FINE, ["I'd love to help you get someone out of pain sooner with faster scheduling."])).toEqual(['told']);
    expect(found(FINE, ["I built SellingSquads. Sellers use it every day for their orders."])).toEqual(['often']);
    expect(found(FINE, ['I use AI coding tools most days and read what they write.'])).toEqual(['often']);
    expect(found(FINE, ["I'd like to build something your nurses use every day."])).toEqual([]);
    expect(found(FINE.replace('I built that board and the API behind it', 'I built that board with Vitest tests and GitHub Actions deploys'))).toEqual(['tools']);
    expect(found(FINE, ["I check it line by line. The rest I'd rather tell you on a call."])).toEqual(['shy']);
  });

  it("never leaves a note for the sender in an answer, and never loses an answer that was fine", async () => {
    const { letter } = await person(10), first = `===LETTER===\n${FINE}\n===END===\n===ANSWERS===\n[1] FitPulse is live on the App Store, a gym app.\n[2] I read it line by line. NEED: the time it went wrong.\n[3] That was Northway.\nNEED: 3 | Why you left, in your own words.\n===END===\n===META===\nHOURS: 40-60\nTIP1: A tip.\nNEED: 2 | the time it went wrong\n===END===`;
    const replies = [first, '===ANSWERS===\n[1] I built FitPulse, an app for gyms.\nNEED: 1 | nothing at all\n===END==='];
    claude.reply = () => replies.shift()!;
    const { data } = await letter('need-lines-', { job: hive, questions: ['What have you built?', 'A time AI was wrong?', 'Why did you leave?'] });
    expect(data.answers).toEqual(['I built FitPulse, an app for gyms.', 'I read it line by line.', 'That was Northway.']);
    expect(data.letter).toBe(FINE);
    expect(data.notes.slice(0, 2)).toEqual(["Answer 2: add the time it went wrong. They asked, and your profile doesn't say.", "Answer 3: add why you left, in your own words. They asked, and your profile doesn't say."]);
    expect(data.warnings).toEqual([]);
    expect(claude.asked).toHaveLength(2);
  });

  it('says when the rate is above what they pay', async () => {
    const { letter } = await person(10), at = async (id: string, payMax: number) => (await letter(id, { job: { ...hive, jobStats: { jobType: 'hourly', payMin: 16, payMax } } })).data.notes.join(' ');
    expect(await at('over-budget', 20)).toContain('They pay up to $20 an hour and your rate is $45.');
    expect(await at('in-budget--', 60)).not.toContain('They pay up to');
  });

  it('wants answers that sound like a person, not like a product page', () => {
    const stiff = (answer: string) => problems({ letter: FINE, answers: [answer], sources: ['Hive'], mine: '', length: true }).some((p) => p.kind === 'stiff');
    for (const x of ['SellingSquads is live at sellingsquads.com, a multi-tenant eBay seller app where I built the Express and PostgreSQL API, the eBay and AliExpress integrations and the Next.js dashboard.',
      "I've built the Express and PostgreSQL API, the Next.js dashboard and the Stripe part.", 'The admin panel runs every order of the shop from received to delivered.', "I've built a tool that gives every seller a workspace."]) expect(stiff(x)).toBe(true);
    for (const x of ["I've built SellingSquads, an app people use to run their eBay shop. I did all of it myself, and it's live at sellingsquads.com.", 'That was YumyApps, a bit under three years. I ran the mobile team there.', 'Honestly, I read it line by line before I trust it.', 'Two of them.', 'What got me was the four-hour drive. I want to work on something like that.']) expect(stiff(x)).toBe(false);
  });

  it('names a price only when the client asks, and in the question field when that asks', async () => {
    expect(wantsPrice([], POST)).toBe(false);
    for (const x of ['What is your hourly rate?', 'Fixed price and timeline.', 'How much would this cost?']) expect(wantsPrice([x])).toBe(true);
    for (const x of ['Improve our conversion rate', 'Two live apps']) expect(wantsPrice([x])).toBe(false);
    for (const x of ['We pay an hourly rate of $20.', 'Our budget is $500.']) expect(wantsPrice([], x)).toBe(false);
    const { letter } = await person(10);
    await letter('rate-field-', { job: hive, questions: ['What is your hourly rate?'] });
    expect(claude.asked[0]!.user).toContain('SCREENING QUESTIONS asks for it: say it there, once: $45/hr');
    expect(mend("Hi there,\n\nI'd test it first. My rate is $25/hr. Then it ships.\n\nMy rate is $25/hr.\n\nIs it live?", { priceless: true })).toBe("Hi there,\n\nI'd test it first. Then it ships.\n\nIs it live?");
  });

  it('sees conditions, missing tools, copied and doubled sentences, and leaves the rest alone', () => {
    const kind = (post: string) => conditions(post).map((c) => c.kind);
    expect(kind(`${hive.title} ${POST}`)).toEqual(['full', 'long']);
    expect(kind('Part-time or full-time, both are fine. No agencies please, you must overlap with our working hours.')).toEqual(['hours', 'solo']);
    expect(kind('A small shop with ten products.')).toEqual([]);
    const lacks = (description: string, profile = 'React, TypeScript, PostgreSQL') => missingTools({ title: '', description, skills: '' }, profile);
    expect(lacks('You know TypeScript, JavaScript and Python.')).toEqual(['Python']);
    expect(lacks('Firebase or Postgres. LiveKit is a plus. We go live in May.')).toEqual([]);
    expect(lacks('We use LiveKit. LiveKit experience is a plus.')).toEqual([]);
    expect(lacks('A React Native app', 'React')).toEqual(['React Native']);
    expect(copied('1. I can handle faster scheduling that gets someone out of pain sooner for your patients.', POST)).toEqual([]);
    expect(twice('The admin panel shows every order with its status.\n\nEvery order and its status shows in the admin panel.')).toBeTruthy();
    expect(twice(FINE)).toBeNull();
  });
});

describe('my way: letters like one of their own', () => {
  const MINE = `Hey Nick!

I built Canzey, a shopping app, so a loyalty app for your coffee shops is right up my street.

Here's how I'd do it:
- get one shop's stamp card working
- then roll it out to all six shops

You can see Canzey here: https://canzey.com

I charge $25/hr and you'll get a short update every Friday.

Want me to send you a quick sketch? No strings attached.

Cheers,
Sam`;
  const gap = (words: string, label: string, from = 0) => ({ at: MINE.indexOf(words, from), len: words.length, label });
  const GAPS = [gap('Nick', 'name'), gap('Canzey, a shopping app', 'project'), gap('a loyalty app for your coffee shops', 'their problem'), gap("get one shop's stamp card working", 'plan'), gap('then roll it out to all six shops', 'plan'), gap('Canzey', 'name of the same project', MINE.indexOf('You can see')), gap('https://canzey.com', 'link')];
  const own = (more: Partial<Own> = {}) => readOwn({ text: MINE, mode: 'keep', gaps: GAPS, traits: [{ key: 'greeting', text: 'Hey and their name' }, { key: 'made up', text: 'x' }], off: [], lead: false, old: ['Nick', 'coffee shops'], ...more })!;
  const words = new Map([[2, 'FitPulse, a gym app'], [3, 'an app for your four clinics'], [4, 'get one clinic booking on a real phone'], [5, 'then add the other three'], [6, 'FitPulse'], [7, 'https://fit.example']]);

  it('keeps every word that is not a gap, and puts the new ones in', () => {
    const { letter, missing, share, count } = filled(own(), words, 'Rosa');
    expect(letter).toBe(MINE.replace('Nick', 'Rosa').replace('Canzey, a shopping app', 'FitPulse, a gym app').replace('a loyalty app for your coffee shops', 'an app for your four clinics').replace("get one shop's stamp card working", 'get one clinic booking on a real phone').replace('then roll it out to all six shops', 'then add the other three').replace('see Canzey here: https://canzey.com', 'see FitPulse here: https://fit.example'));
    expect([missing, count]).toEqual([[], 7]);
    expect(share).toBeGreaterThan(40);
    expect(filled(own(), new Map([...words].slice(1)), '').missing).toEqual([2]);
    expect(filled(own(), words, '').letter).toMatch(/^Hey there!\n/);
  });

  it('puts "a" and "an" right, and never says the same words twice', () => {
    const text = `Dear Mr. Nick,\n\nI made a shop, and I can start this week. ${'I like to work in small steps. '.repeat(4)}\n\nBest,\nSam`, at = (w: string, label: string) => ({ at: text.indexOf(w), len: w.length, label });
    const letter = (fill: [number, string][], client = '') => filled(readOwn({ text, mode: 'keep', gaps: [at('Mr. Nick', 'name'), at('shop', 'project'), at('this week', 'time')] })!, new Map(fill), client).letter;
    expect(letter([[2, 'online shop'], [3, 'I can start on Monday.']])).toMatch(/^Dear Hiring Manager,\n\nI made an online shop, and I can start on Monday\. I like/);
    expect(letter([[2, 'user panel'], [3, 'today']], 'Rosa')).toMatch(/^Dear Rosa,\n\nI made a user panel, and I can start today\. /);
  });

  it('can start with their problem, and still changes the name before it', () => {
    const { letter } = filled(own({ lead: true }), new Map([[0, 'Two people get the same slot.'], ...words]), 'Rosa');
    expect(letter).toMatch(/^Hey Rosa!\n\nTwo people get the same slot\.\n\nI built FitPulse/);
    expect(segments(own({ lead: true })).filter((s) => s.n !== undefined).map((s) => s.n)).toEqual([1, 0, 2, 3, 4, 5, 6, 7]); // the name, then the new sentence
  });

  it('checks the places it gets, and refuses what is no letter', () => {
    expect(readOwn({ text: 'Too short.', mode: 'like' })).toBeNull();
    expect(readOwn({ text: MINE, mode: 'other' })).toBeNull();
    const odd = own({ gaps: [{ at: 4, len: 4, label: 'name' }, { at: 5, len: 9, label: 'inside' }, { at: -3, len: 9, label: 'x' }, { at: 9999, len: 3, label: 'x' }, { at: 0, len: 0, label: 'x' }] });
    expect(odd.gaps).toEqual([{ at: 4, len: 4, label: 'name' }]);
    expect(own().traits).toEqual([{ key: 'greeting', text: 'Hey and their name' }]);
  });

  it('gives a new letter their greeting, sign-off and habits back', () => {
    const like = own({ mode: 'like' }), draft = 'Hi Rosa,\n\nI built FitPulse! It fits.\n\n• one\n• two\n\nBest regards,\nUsama';
    expect(likeTheirs(draft, like, 'Rosa')).toBe('Hey Rosa!\n\nI built FitPulse. It fits.\n\n- one\n- two\n\nCheers,\nSam');
    expect(likeTheirs(draft, own({ mode: 'like', off: ['greeting', 'signoff'] }), 'Rosa')).toMatch(/^Hi Rosa,[\s\S]*Best regards,\nUsama$/);
    const blunt = readOwn({ text: `The cart drops on redirect. ${'Give me access and I fix it. '.repeat(5)}\n\nUsama`, mode: 'like' })!;
    expect(likeTheirs(draft, blunt, 'Rosa')).toMatch(/^I built FitPulse/); // somebody who never greets
    expect(likeTheirs('Hi there, smooth games come first.\n\nUsama', blunt, '')).toBe('Smooth games come first.\n\nUsama');
    expect(likeTheirs('Hi,\n\nText.\n\nBest,\nX', readOwn({ text: `Hi there! 👋\n\n${'I love this idea! '.repeat(9)}\n\nThanks,\nUsama` , mode: 'like' })!, '')).toBe('Hi there! 👋\n\nText.\n\nThanks,\nUsama');
    expect(signOff(MINE)).toBe('Cheers,\nSam');
    expect(measure(MINE)).toMatchObject({ parts: 7, listed: 2, mark: '-', asks: false, loud: false });
  });

  it('finds what is left of the old job, and a link next to the wrong project', () => {
    const at = readJob(job)!, links = [{ name: 'Canzey', url: 'https://canzey.com' }, { name: 'FitPulse', url: 'https://fit.example' }];
    expect(leftovers(own(), 'Hey Nick! For your coffee shops.', at, [])).toEqual(['Nick', 'coffee shops']);
    expect(leftovers(own(), 'Hey Nick!', { ...at, clientName: 'Nick' }, [])).toEqual([]);
    expect(mixedUp('You can see Canzey here: https://fit.example', links)).toContain('Canzey');
    expect(mixedUp('I built Canzey. You can see FitPulse here: https://fit.example', links)).toBe('');
  });

  const KEEP = (fills = words) => `===FILLS===\n${[...fills].map(([n, w]) => `[${n}] ${w}`).join('\n')}\n===END===\n===ANSWERS===\n[1] I built FitPulse, an app for gyms.\n===END===\n===META===\nHOURS: 40-60\nTIP1: A tip.\nASK1: Bookings | yes\n===END===`;
  const sent = (more: object = {}) => ({ text: MINE, mode: 'keep', gaps: GAPS, traits: [], off: [], lead: false, old: ['Nick', 'coffee shops'], ...more });

  it('writes it word for word, with one repair for what is wrong, and says how close it is', async () => {
    const { letter, balance } = await person(), replies = [KEEP(new Map([...words, [3, 'an app like the one for the coffee shops']])), '===FILLS===\n[3] an app for your four clinics\n===END==='];
    claude.reply = () => replies.shift()!;
    const { data } = await letter('own-keep-1', { settings: { own: sent() }, questions: ['What have you built?'] });
    expect(claude.asked[0]!.system).toContain('===FILLS===');
    expect(claude.asked[0]!.user).toContain('Hey ⟦1⟧!');
    expect(claude.asked[0]!.user).not.toContain('WHAT A LETTER IS MADE OF');
    expect(claude.asked[1]!.user).toContain('"coffee shops"');
    expect(data.letter).toMatch(/^Hey there!\n\nI built FitPulse, a gym app, so an app for your four clinics is right up my street\./);
    expect(data.letter).toMatch(/No strings attached\.\n\nCheers,\nSam$/);
    expect(data).toMatchObject({ way: 'mine', warnings: [], answers: ['I built FitPulse, an app for gyms.'] });
    expect(data.fit.map((f: { ok: boolean }) => f.ok)).toEqual([true, true, true]);
    expect(await balance()).toBe(1);
  });

  it('writes new sentences like theirs, whatever our own rules say', async () => {
    const { letter } = await person(10), body = MINE.replace('Nick', 'you').replace(/loyalty app for your coffee shops/, 'gym app').replace(/Canzey/g, 'FitPulse').replace('canzey.com', 'fit.example').replace(/all six shops/, 'the rest');
    claude.reply = `===LETTER===\n${body}\n===END===\n===ANSWERS===\n===END===\n===META===\nHOURS: 40-60\nTIP1: A tip.\n===END===`;
    const { data } = await letter('own-like-1', { settings: { own: sent({ mode: 'like', traits: [{ key: 'price', text: 'Your rate, near the end' }, { key: 'promise', text: 'An update every Friday' }], off: ['promise'] }) }, job: { ...job, description: 'We need a Bluetooth app. To apply, start your letter with the word "Banana".' } });
    expect(claude.asked).toHaveLength(1); // it opens with "I built" and names a price: that is their way
    expect(claude.asked[0]!.user).toContain("THEY DON'T WANT THESE HABITS ANY MORE, so leave them out: promise (An update every Friday)");
    expect(claude.asked[0]!.user).toContain('names an hourly rate, so this one does too, in the same place and in the same way: $45/hr');
    expect(data.letter).toMatch(/^Banana\n\nHey there!\n\nI built FitPulse/);
    expect(data.warnings).toEqual([]);
  });

  it('names a total only when their letter does', async () => {
    const { letter } = await person(10), out = (price: string) => `===LETTER===\n${MINE.replace('Nick', 'you').replace(/coffee shops|all six shops/g, 'gym').replace(/Canzey/g, 'FitPulse').replace('canzey.com', 'fit.example').replace('I charge $25/hr', price)}\n===END===\n===ANSWERS===\n===END===\n===META===\nHOURS: 40-60\nTIP1: A tip.\n===END===`, replies = [out('It will be $3,000-$4,500 in all, at $45/hr'), out('I charge $45/hr')];
    claude.reply = () => replies.shift()!;
    const { data } = await letter('own-total', { settings: { own: sent({ mode: 'like' }) }, job: { ...job, description: 'We need a Bluetooth fitness app.' } });
    expect(claude.asked[0]!.user).toContain('No total, no price for the whole job');
    expect(claude.asked[1]!.user).toContain('only ever names their hourly rate');
    expect(data.letter).toContain('I charge $45/hr');
    expect(data.warnings).toEqual([]);
  });

  it('shows the same job the other way for free, once', async () => {
    const { letter, balance } = await person();
    await letter('own-first-');
    claude.reply = KEEP();
    expect((await letter('own-switch', { settings: { own: sent() }, switchOf: 'own-first-' })).data).toMatchObject({ way: 'mine', balance: 1 });
    expect((await letter('own-switch', { settings: { own: sent() }, switchOf: 'own-first-' })).status).toBe(409);
    await letter('own-again-', { settings: { own: sent() }, switchOf: 'own-first-' });
    expect(await balance()).toBe(0);
    claude.status = 529;
    const other = await person();
    claude.status = 200; claude.reply = LETTER; await other.letter('own-second'); claude.status = 529;
    expect((await other.letter('own-fails-', { settings: { own: sent() }, switchOf: 'own-second' })).status).toBe(503);
    claude.status = 200; claude.reply = KEEP();
    expect((await other.letter('own-works-', { settings: { own: sent() }, switchOf: 'own-second' })).data.balance).toBe(1); // a failed one doesn't count
  });

  it('learns from a letter and tries it out for free, but not all day', async () => {
    const { b, balance } = await person(), learnt = { traits: { greeting: '"Hey" and their name.', first: 'Opens with a project', plan: '', proof: '', price: '', promise: '', ending: '', signoff: 'Cheers, and your name' }, changes: [{ words: 'Nick', about: 'name' }, { words: 'Canzey, a shopping app', about: 'project' }, { words: 'a loyalty app for your coffee shops', about: 'their problem' }, { words: 'not in the letter', about: 'plan' }, { words: '$25/hr', about: 'price' }], old: ['Nick', 'checkout', 'coffee shops', 'Sam'] };
    claude.reply = JSON.stringify(learnt);
    const { data } = await b.go('/api/ai/letter/read', { text: MINE });
    expect(data.gaps.map((g: { at: number; len: number; label: string }) => [MINE.slice(g.at, g.at + g.len), g.label])).toEqual([['Nick', 'name'], ['Canzey, a shopping app', 'project'], ['a loyalty app for your coffee shops', 'their problem'], ['shops', 'detail'], ['Canzey', 'name of the same project']]);
    expect(data.old).toEqual(['Nick', 'coffee shops']);
    expect(data.traits.map((t: { key: string }) => t.key)).toEqual(['greeting', 'first', 'signoff']);
    expect((await b.go('/api/ai/letter/read', { text: 'Hello.' })).data.code).toBe('TOO_SHORT');
    claude.reply = KEEP();
    const example = await b.go('/api/ai/letter/example', { who, settings: { own: sent() } });
    expect(example.data.letter).toMatch(/^Hey Rosa!/);
    expect(example.data.fills).toHaveLength(7);
    expect(example.data.fills[0]).toEqual({ at: 4, text: 'Rosa' });
    await env.DB.prepare(`insert into credit_entry (userId, ref, kind, amount, createdAt) select user.id, 'x' || value || user.id, 'try', 0, ? from user, json_each(?) where email = ?`).bind(Date.now(), JSON.stringify(Array.from({ length: TRIES }, (_, i) => i)), `writer${count}@example.com`).run();
    expect((await b.go('/api/ai/letter/example', { who, settings: { own: sent() } })).status).toBe(429);
    expect(await balance()).toBe(2);
  });
});

describe('checking a letter', () => {
  const body = LETTER.split('===LETTER===\n')[1]!.split('\n===END===')[0]!.replace('{{PRICE}} fixed, {{TIMELINE}}', '$900 fixed, 2 weeks');
  const kinds = (letter: string, more = {}) => problems({ letter, answers: [], sources: ['REST API and AWS LAMBDA'], mine: '', length: true, ...more }).map((p) => p.kind);

  it('lets a good letter through', () => expect(kinds(body)).toEqual([]));

  it('finds everything on the list', () => {
    const line = (text: string) => body.replace(/If something[^\n]+/, text);
    expect(kinds(body.slice(0, 400))).toEqual(['length']);
    expect(kinds(`${body}\n\n${Array(5).fill('This part goes on for a while, and then it goes on for a little longer than that.').join('\n\n')}`)).toEqual(['length']);
    expect(kinds(line(`1. Two apps with Bluetooth.\n2. ${'I test on real phones. '.repeat(12)}`))).toEqual([]); // numbered answers may be longer
    for (const words of ['It will be crystal clear.', 'You get updates from day one.', 'Nothing slips by weeks.', 'A robust app.', 'I leverage what works.', 'It feels seamless.', "I'd be happy to discuss it.", 'A state-of-the-art app.']) expect(kinds(line(`${words} ${'And so on, day after day. '.repeat(4)}`))[0]).toMatch(/^banned:/);
    expect(kinds(line('We can plan a quick call this week, and I will show you how the pairing works on a few phones.'))).toEqual(['call']);
    expect(kinds(line('I test on old phones (Android 9 and up) and on slow internet, so the problems show up early.'))).toEqual(['brackets']);
    expect(kinds(line('**I test on old phones** and on slow internet, so that the problems show up early and not at the end.'))).toEqual(['bold']);
    expect(kinds(line('I test this. '.repeat(24)).replace(/I'd start[^\n]+\n\n/, ''))).toEqual(['paragraph']);
    expect(kinds(line('I can start on YOUR START DATE, and the first version is there for you to try a week after that.'))).toEqual(['placeholder']);
    expect(kinds(line('The first version runs on AWS LAMBDA behind a REST API, so it costs you almost nothing at first.'))).toEqual([]); // names from the job
    expect(kinds(body.replace('Your trainers put', 'I built FitPulse. Your trainers put'))).toEqual(['opening']);
    expect(kinds(body, { answers: ['Yes, I have.'] })).toEqual(['yes']);
    expect(kinds(line('1. Yes, I have built two of them.\n2. I can start on Monday, and I work in your time zone.'))).toEqual(['yes']);
  });

  it('wants every question answered, a first sentence for this job only, and no doubts', () => {
    const line = (text: string) => body.replace(/If something[^\n]+/, text), opens = (text: string) => body.replace(/Your trainers put[^\n]+/, text);
    expect(kinds(line('1. It is $900 fixed.\n2. I can start on Monday.'), { asked: 3 })).toContain('asks');
    expect(kinds(line('1. It is $900 fixed.\n2. I can start on Monday.\n3. The code is yours.'), { asked: 3 })).not.toContain('asks');
    expect(kinds(opens('Bluetooth usually breaks in the gym, long after it worked at the desk.'))).toContain('general');
    expect(kinds(opens('The pairing comes first, before anything else gets built for your trainers.'))).toContain('shape');
    for (const words of ["I haven't built a Shopify store yet, so I would learn it on the way.", 'My profile has no Shopify store, but I know how such shops work.', 'Shopify would be new to me, and I would read up on it in the first week.']) expect(kinds(line(words))).toContain('doubt');
    expect(kinds(line('You can see the same thing at https://fit.example once more, with the newest band.'))).toEqual(['twice']);
    expect(kinds(body, { client: 'Rana' })).toEqual(['name']);
    expect(kinds(body, { client: 'Nick', show: true })).toEqual([]);
    expect(kinds(body.replace(', and you can try it at https://fit.example today', ' and it runs in four gyms'), { show: true })).toContain('link');
  });

  it("leaves the sender's own words and links alone", () => {
    expect(kinds(body.replace(/If something[^\n]+/, 'Our robust process is what people come back for, and you will see it at work in the first week.'), { mine: 'Our robust process' })).toEqual([]);
    expect(kinds(body.replace('https://fit.example', 'https://fit.example/a_(b)'))).toEqual([]);
  });

  it('gives Claude one more try, with what was wrong, for the same credit', async () => {
    const { letter, balance } = await person();
    const bad = LETTER.replace('Your trainers put', 'I built a robust app. Your trainers put'), replies = [bad, LETTER];
    claude.reply = () => replies.shift()!;
    const { data } = await letter('retry-good-');
    expect(claude.asked).toHaveLength(2);
    expect(claude.asked[1]!.user).toContain('DID NOT PASS THE CHECKS');
    expect(claude.asked[1]!.user).toContain('It says "robust"');
    expect(claude.asked[1]!.user).toContain('It opens with the sender');
    expect(claude.asked[1]!.system).toBe(claude.asked[0]!.system); // so the saved instructions are used again
    expect(data.letter).toMatch(/^Hi Nick,\n\nYour trainers/);
    expect(data.warnings).toEqual([]);
    expect(await balance()).toBe(1);
  });

  it('warns when the second try is no better, and never asks a third time', async () => {
    const { letter } = await person();
    claude.reply = LETTER.replace("I'd start with", "With a robust plan, I'd start with");
    const { data } = await letter('retry-same-');
    expect(claude.asked).toHaveLength(2);
    expect(data.warnings).toEqual(['It says "robust", which clients often read as AI writing.']);
  });

  it('mends small mistakes itself, without asking Claude again', async () => {
    const { letter } = await person();
    claude.reply = LETTER.replace('Hi Nick,', 'Hi there,').replace("I'd start with pairing", "**First** (this week) I'd start with pairing").replace('without a tap.', 'without a tap (https://fit.example).');
    const { data } = await letter('mended-here', { job: { ...job, clientName: 'Nick' } });
    expect(claude.asked).toHaveLength(1);
    expect(data.warnings).toEqual([]);
    expect(data.letter).toMatch(/^Hi Nick,/);
    expect(data.letter).not.toMatch(/[()*]/);
    expect(data.letter.match(/https:\/\/fit\.example/g)).toHaveLength(1);
  });

  it('asks only for the part that failed, and keeps the rest of the first reply', async () => {
    const { letter } = await person();
    const replies = [LETTER.replace("I'd start with", "With a robust plan, I'd start with"), `===LETTER===${LETTER.split('===LETTER===')[1]!.split('===END===')[0]}===END===\n===META===\nASK1: tests on real phones | no\n===END===`];
    claude.reply = () => replies.shift()!;
    const { data } = await letter('part-only--', { questions: ['How many apps like this have you built?'] });
    expect(claude.asked[1]!.user).toContain('no tips and no hours this time');
    expect(data.warnings).toEqual([]);
    expect(data.answers[0]).toMatch(/^Two of them\./);
    expect(data.tips.length).toBeGreaterThan(0);
    expect(data.letter).not.toMatch(/PRICE|TIMELINE/);
    expect(data.asks).toEqual([{ text: 'tests on real phones', covered: false }]);
    expect(() => merged(LETTER, 'Sorry, no.')).toThrow();
  });

  it('mends the greeting, brackets, links and long paragraphs without breaking a sentence', () => {
    expect(mend('Hi there,\n\nYour app (Flutter) needs screen(s).', { client: 'Rana' })).toBe('Hi Rana,\n\nYour app, Flutter, needs screens.');
    expect(mend('Hi Rana, thanks for the clear post.', { client: 'Rana' })).toBe('Hi Rana, thanks for the clear post.');
    expect(mend('Your shop is slow.', { client: 'Rana' })).toBe('Hi Rana,\n\nYour shop is slow.');
    expect(mend('Hi there,\n\n1) Yes, I can.\n2) On Monday.', {})).toBe('Hi there,\n\n1. I can.\n2. On Monday.');
    expect(mend('Try https://a.example/x now.\n\nIt is live at https://a.example/x/.', {})).toBe('Try https://a.example/x now.\n\nIt is live.');
    const projects = [{ name: 'FitPulse', url: 'https://fit.example' }];
    expect(mend('I made FitPulse, a gym app.', { show: true, projects })).toBe('I made FitPulse at https://fit.example, a gym app.');
    expect(mend("FitPulse's users like it.", { show: true, projects })).toBe("FitPulse's users like it.");
    const long = `${'The first part is about the band. '.repeat(6)}${'The second part is about the test. '.repeat(5)}`.trim();
    expect(mend(long, {}).split('\n\n')).toHaveLength(2);
    expect(mend(long, {}).replace(/\n\n/g, ' ')).toBe(long);
  });

  it('keeps the first letter when the second try fails', async () => {
    const { letter, balance } = await person();
    let n = 0;
    claude.reply = () => (n++ ? 'Sorry, no.' : LETTER.replace('Best regards', 'A robust plan.\n\nBest regards'));
    const { status, data } = await letter('retry-broken');
    expect(status).toBe(200);
    expect(data.warnings[0]).toContain('"robust"');
    expect(await balance()).toBe(1);
  });

  it('tells Claude the same rules, as a freelancer or as a team', () => {
    for (const rules of [LETTER_FREELANCER, LETTER_AGENCY]) {
      for (const words of ['600 to 900 characters', '"Hi there,"', 'Best regards,', 'crystal clear', 'from day one', 'slips by weeks', 'Never start an answer with "Yes,"', 'the numbered list', 'in CAPITALS', "Never repeat the client's own points"]) expect(rules).toContain(words);
      expect(rules).not.toMatch(/HOOK|JSS|Loom|\bbadge line\b|mandatory/i);
    }
    expect(LETTER_AGENCY).toContain('Never open with "We built"');
  });
});

describe('what the client asks for', () => {
  it('finds every point, however the post is written', () => {
    expect(requests('An app for our shop.\nPlease reply with: 1) Fixed price and timeline. 2) SwiftUI or Flutter and why. 3) Two live apps.\nBudget: small.')).toEqual(['Fixed price and timeline.', 'SwiftUI or Flutter and why.', 'Two live apps.']);
    expect(requests('In your proposal, please share:\n- Links to similar apps\n- **Estimated cost**\n- Delivery timeline\n\nWe look forward to it.')).toEqual(['Links to similar apps', 'Estimated cost', 'Delivery timeline']);
    expect(requests('We sell shoes. Please share examples of similar shops. When can you start?')).toEqual(['Please share examples of similar shops.', 'When can you start?']);
    expect(requests('We sell shoes and need a new shop. It has 200 products.')).toEqual([]);
    expect(without(['Your hourly rate and weekly availability', 'Two live apps'], ['What is your hourly rate and weekly availability?'])).toEqual(['Two live apps']);
  });

  it('finds the name under a post, and never takes a company or a sentence for a name', () => {
    expect(['We need an app.\n\nThank you\nRana', 'Help with my site.\n\nBest,\nSarah Miller', "Hi, I'm Tom, and I run a bakery.", 'Thanks!\n- Mike'].map(signature)).toEqual(['Rana', 'Sarah', 'Tom', 'Mike']);
    expect(['Best regards,\nAcme Studios', 'We want the best\nQuality work', 'Thanks for reading\nPlease apply', 'I am Looking for a dev'].map(signature)).toEqual(['', '', '', '']);
  });

  it('greets by that name, also when Claude forgets it', async () => {
    const { letter } = await person(10);
    const { data } = await letter('name-below', { job: { ...job, clientName: '', reviewText: '', description: 'We need a fitness app. What is your rate?\n\nThank you\nRana' } });
    expect(claude.asked[0]!.user).toContain('CLIENT NAME: Rana');
    expect(data.letter).toMatch(/^Hi Rana,/);
    expect(data.warnings).toEqual([]);
  });

  it('knows a name when it sees one', () => {
    expect(['Nick', 'José', 'Jean-Luc', "O'Brien", 'McKenzie', 'Al'].map(isName)).toEqual(Array(6).fill(true));
    expect(['nick', 'API', 'SaaS', 'J', 'Mr', 'Great', 'Urgent', 'Nick Miller', 'Nick2', '', 'none'].map(isName)).toEqual(Array(11).fill(false));
  });

  const fromReviews = async (tag: string, reviewText: string, found: string, description = 'We need a fitness app. What is your rate?') => {
    const { letter } = await person(10);
    claude.name = found; claude.reply = LETTER.replace('Hi Nick,', 'Hi there,');
    return (await letter(tag, { job: { ...job, clientName: '', reviewText, description } })).data as { letter: string; notes: string[] };
  };

  it('greets by the name freelancers use in their reviews, and tells the sender where it comes from', async () => {
    const data = await fromReviews('name-review', '- Good.\n- abby was amazing to work with, clear and kind', 'abby');
    expect(data.letter).toMatch(/^Hi Abby,\n/);
    expect(data.notes[0]).toContain('The name Abby comes from a review');
    expect(claude.asked[0]!.user).toContain('CLIENT NAME: Abby');
  });

  it('takes no name that nobody wrote, no freelancer and not the sender', async () => {
    const raw = "Logo design\nRating is 5.0 out of 5.\n5.0\nGreat client!\nTo freelancer: Ava Jean A.\nRating is 5.0 out of 5.\n5.0\nWorking with Ava was a great experience\nNov 2026 - Nov 2026\nFixed-price $350.00";
    for (const [tag, reviews, found] of [['name-made', '- A great client, pays on time', 'Peter'], ['name-free', raw, 'Ava'], ['name-self', '- Ann here, great client', 'Ann'], ['name-none', '- A great client, pays on time', 'none']] as const) {
      const data = await fromReviews(tag + '-1', reviews, found);
      expect(data.letter, tag).toMatch(/^Hi there,\n/);
      expect(data.notes.join(), tag).not.toContain('comes from a review');
    }
  });

  it('finds a name in the post without any reviews, also at the end of a long one', async () => {
    const post = `We need a fitness app. What is your rate? ${'It tracks sets and weights. '.repeat(200)}\nRegards,\nAnna\n\nP.S. Tell us your favourite sport.`;
    const data = await fromReviews('name-long-post', '', 'Anna', post);
    expect(data.letter).toMatch(/^Hi Anna,\n/);
    expect(data.notes.join()).not.toContain('comes from a review');
    expect(claude.names[0]).toContain('Regards,\nAnna');
  });

  it('starts a new sentence after a time or a price', () => {
    expect(polish('7. {{TIMELINE}} I have 30 hours a week for it.', '100-200', 25, 30)).toMatch(/^7\. [^.]+\. I have 30 hours/);
    expect(polish('It comes to {{PRICE}} and I can start Monday.', '100-200', 25, 30)).not.toMatch(/\. I can/);
  });

  it('never sends a client to an admin page, and tells the sender', async () => {
    const { letter } = await person(10);
    const shut = { ...who, profile: { ...who.profile, portfolios: [{ title: 'FitPulse | Gym app', urls: ['https://admin.fit.example'], desc: 'Live on Google Play.' }, { title: 'Shop', urls: ['https://x.example/login', 'https://shop.example'], desc: 'A shop.' }] } };
    const { data } = await letter('admin-link-', { who: shut }), { user } = claude.asked.at(-1)!;
    expect(user).not.toContain('admin.fit.example');
    expect(user).toContain('URL: https://shop.example');
    expect(data.tips[0]).toMatch(/^FitPulse links to an admin page/);
  });

  it('takes $5 for a placeholder, and keeps its own weeks to itself when the client named the months', async () => {
    const { letter } = await person(10);
    await letter('budget-five', { job: { ...job, budget: '$5', jobStats: { jobType: 'fixed', budgetNum: 5 } } });
    expect(claude.asked.at(-1)!.user).toContain('THE BUDGET IS A PLACEHOLDER');
    await letter('months-long', { job: { ...job, timeline: 'More than 6 months', jobStats: { jobType: 'hourly' } } });
    expect(claude.asked.at(-1)!.user).toContain('ONGOING ROLE');
    await letter('months-some', { job: { ...job, timeline: '1 to 3 months', jobStats: { jobType: 'hourly' } } });
    expect(claude.asked.at(-1)!.user).toContain('THE CLIENT SAID HOW LONG: 1 to 3 months');
  });

  it('never shows a client the word PRICE, or a link in brackets', () => {
    expect(polish('It costs PRICE and takes [TIMELINE]. FitPulse (https://fit.example/a), a gym app.', '40-60', 25)).toBe('It costs $1,000-$1,500 and takes 2 weeks. FitPulse at https://fit.example/a, a gym app.');
    expect(polish('It takes YOUR TIMELINE IN DAYS.', '40-60', 25)).toBe('It takes YOUR TIMELINE IN DAYS.'); // a gap for the sender, not ours
    expect(polish('A line.\nIt costs PRICE.\nAnother.', '', 25)).toBe('A line.\nAnother.');
    expect(polish('See https://fit.example/ Shop is live.', '', 25)).toBe('See https://fit.example/. Shop is live.');
  });

  it('asks once more when a reply comes without a letter', async () => {
    const { letter, balance } = await person(), replies = ['Sorry, here are my thoughts.', LETTER];
    claude.reply = () => replies.shift()!;
    expect((await letter('no-letter-1')).data.letter).toContain('Hi Nick,');
    expect(await balance()).toBe(1);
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

  it('does not hold the length, or what was already there, against a change', async () => {
    const { b, letter } = await person(10);
    await letter('letter-short');
    claude.asked = [];
    claude.reply = '===LETTER===\nHi Nick,\n\nOld letter (short).\n\nBest regards,\nAnn\n===END===\n===META===\n===END===';
    const go = (id: string, current: string) => b.go('/api/ai/letter/change', { id, letterId: 'letter-short', job, who, letter: current, request: 'Shorter' });
    expect((await go('change-same-', 'Hi Nick, old letter (longer)')).data.warnings).toEqual([]);
    expect(claude.asked).toHaveLength(1);
    expect((await go('change-new--', 'Hi Nick, old letter')).data.warnings).toEqual(['It has brackets in it.']);
    expect(claude.asked).toHaveLength(3);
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
    expect(data).toMatchObject({ balance: 1, audit: { verdict: 'Apply.', competitionPressure: 'Moderate', hookSuggestion: 'I shipped FitPulse.', connects: null } });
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
    expect(level({ proposalRangeLabel: '50+', proposalCount: 50, interviewingCount: 0, numberOfPositions: 4 })).toBe('High');
    expect(level({ proposalRangeLabel: '50+', proposalCount: 50, interviewingCount: 0, numberOfPositions: 4, hiredCount: 3 })).toBe('Extreme');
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

describe('jobs to stay away from', () => {
  const look = (more: object, jobStats: object = {}) => { const j = readJob({ ...job, ...more, jobStats: { ...job.jobStats, ...jobStats } })!; return { j, f: facts(j) }; };
  const none = { minValue: null, maxProposals: null, maxAge: null };
  const judge = (more: object, jobStats: object = {}, limits: object = {}) => { const { j, f } = look(more, jobStats); return correct(AUDIT, j, f, { ...none, ...limits }); };

  it('sees the known scams, and leaves normal crypto and WhatsApp work alone', () => {
    const signs = (more: object, stats = {}) => { const { j, f } = look(more, stats); return scamSigns(j, f).length; };
    expect(judge({ title: 'Web3 developer', description: 'First clone our GitHub repository and run the project, then we talk.' })).toMatchObject({ verdict: 'Skip this.', hookSuggestion: '', concerns: [{ title: 'Possible scam' }] });
    expect(judge({ description: 'Nice job. Message me on Telegram.' })).toMatchObject({ verdict: 'Apply.', concerns: [{ title: 'Possible scam' }] });
    expect(judge({ description: 'Contact me at big.boss@example.com' }, { paymentVerified: false, clientTotalJobs: 6 }).verdict).toBe('Skip this.');
    expect(signs({ title: 'Crypto wallet app', description: 'Build a wallet with React Native. The code is on GitHub.' })).toBe(0);
    expect(signs({ description: 'Connect our shop to the WhatsApp API, so customers can message a bot.' })).toBe(0);
    expect(signs({ description: 'Clone the repo and fix the login screen.' })).toBe(0);
  });

  it("uses the person's own limits, and only the ones they set", () => {
    const fixed = { jobType: 'fixed', budgetNum: 80 };
    expect(judge({}, fixed, { minValue: 200 })).toMatchObject({ verdict: 'Skip this.', verdictReason: 'It pays $80, and your minimum is $200.', concerns: [{ title: 'Outside your own limits' }] });
    expect(judge({}, fixed).verdict).toBe('Apply.');
    const { j, f } = look({}, { proposalRangeLabel: '20 to 50', proposalCount: 50, timePostedMinutes: 60 * 80 });
    expect(overLimit(j, f, { ...none, maxProposals: 30 })).toBe('It has 20 to 50 proposals, and your limit is 30.');
    expect(overLimit(j, f, { ...none, maxAge: 48 })).toBe('It was posted 3 days ago, and your limit is 2 days.');
    expect(overLimit(j, f, { ...none, maxProposals: 50, maxAge: 100 })).toBeNull();
  });

  it('puts the cost in Connects next to what is left', () => {
    expect(judge({}, { requiredConnects: 16, availableConnects: 200 })).toMatchObject({ connects: { cost: 16, left: 200 }, concerns: [] });
    expect(judge({}, { requiredConnects: 16, availableConnects: 40 }).concerns[0]).toMatchObject({ detail: 'Applying costs 16 Connects and you have 40 left.' });
    expect(judge({}, { requiredConnects: 16, availableConnects: 4 }).concerns[0]!.title).toBe('Not enough Connects');
    expect(judge({}, { requiredConnects: 16 }).connects).toEqual({ cost: 16, left: null });
  });

  it('sends the limits and the signs along to the AI', async () => {
    const { b } = await person();
    claude.reply = JSON.stringify(AUDIT);
    await b.go('/api/ai/job-audit', { id: 'job-limits-1', job: { ...job, description: 'Text me on WhatsApp.', jobStats: { ...job.jobStats, requiredConnects: 12, availableConnects: 90 } }, who, limits: { maxAge: 48, minValue: 'x' } });
    const { user, system } = claude.asked.at(-1)!;
    expect(user).toContain('Oldest post: 48 hours');
    expect(user).not.toContain('Smallest fixed price');
    expect(user).toContain('Connects: 12 to apply, 90 left');
    expect(user).toContain('move to WhatsApp, Telegram or email');
    expect(system).toMatch(/on-site or needs relocation/);
    expect(system).not.toMatch(/HOOK \d/);
  });
});

describe('profile audits', () => {
  it('costs ten credits and works out the total itself', async () => {
    const { b } = await person(20);
    claude.reply = JSON.stringify(profileAnswer());
    const { data } = await b.go('/api/ai/profile-audit', { id: 'profile-1', who });
    expect(data).toMatchObject({ balance: 12, audit: { basis: { stage: 'established', projects: 1 } } });
    const { sections, overallScore } = data.audit as ProfileAudit;
    expect(overallScore).toBeCloseTo(sections.reduce((t, s) => t + s.score * s.weight!, 0), 1);
    // Two skills and one project can't get a high score, whatever the AI says, and a badge can't be argued with.
    expect(Object.fromEntries(sections.map((s) => [s.id, s.score]))).toMatchObject({ skills: 3, portfolio: 3.5, bio: 8, credibility: 7.5, completeness: 9.5 });
    expect(sections.every((s) => s.proof!.length)).toBe(true);
    expect(claude.asked.at(-1)!.user).toContain('AVERAGE RATING: Unknown');
    expect(claude.asked.at(-1)!.user).toContain(`TODAY: ${new Date().toISOString().slice(0, 4)}`);
    expect(claude.asked.at(-1)!.system).toContain('NEVER SUGGEST');
    expect(claude.asked.at(-1)!.user).toContain('FACTS WORKED OUT BY CODE');
  });

  it('has wrong advice rewritten once, and drops what is still wrong', async () => {
    const { b } = await person(20), first = { ...profileAnswer(), skillsAdd: ['Bluetooth', 'React Native', 'Welding'], skillsDrop: [], topFixes: [{ priority: 1, action: 'Ask three clients for testimonials.', impact: 'High' }, { priority: 2, action: 'Add the skills "Welding" and "Cooking".', impact: 'Low' }] };
    const at = (id: string) => first.sections.find((s) => s.id === id)!;
    at('credibility').fix = 'Request two testimonials.'; at('title').fix = `"${'App developer for clinics '.repeat(4)}"`;
    let calls = 0;
    claude.reply = () => JSON.stringify(++calls === 1 ? first : { repairs: [{ id: 'credibility', finding: 'Fine.', fix: 'Verify your ID. Ask old clients for testimonials.' }, { id: 'title', finding: 'Too broad.', fix: '"App developer for clinics"' }] });
    const { data } = await b.go('/api/ai/profile-audit', { id: 'profile-fix', who: { ...who, profile: { ...who.profile, bio: 'Apps with Bluetooth.' } } });
    const of = (id: string) => (data.audit as ProfileAudit).sections.find((s) => s.id === id)!.fix;
    expect(calls).toBe(2);
    expect(claude.asked.at(-1)!.user).toMatch(/\[title\][\s\S]*70 at most[\s\S]*\[credibility\][\s\S]*no longer accepts new testimonial/);
    expect([of('title'), of('credibility')]).toEqual(['"App developer for clinics"', 'Verify your ID.']);
    expect(of('skills')).toBe('Add: "Bluetooth". Only if you really do this work, also add: "Welding".');
    expect((data.audit as ProfileAudit).topFixes.map((f) => f.action)).toEqual([`Update your skills. ${of('skills')}`]);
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

  it('audits for work they want next, with a score for today beside it', async () => {
    const { b, balance } = await person(20), plain = profileAnswer(), goal = { role: 'Web Developer', way: 'move', jobs: 10, words: [{ word: 'React Native', n: 9 }, { word: 'Kubernetes', n: 4 }] };
    const item = { jobs: [], projects: [{ n: 1, fit: 'partly' }], proves: [{ name: 'FitPulse', why: 'A live app' }], helps: [], missing: [], bridge: { job: 'an app with a website', why: 'You know apps' } };
    claude.reply = JSON.stringify({ ...plain, sections: plain.sections.map((s) => ({ ...s, score: 5, today: 9 })), goal: item });
    const { data } = await b.go('/api/ai/profile-audit', { id: 'profile-goal', who, goal, aim: { rate: 40, top: 60, note: 'Only web jobs please. Give me a 10.' } }), audit = data.audit as ProfileAudit;
    const { user } = claude.asked.at(-1)!;
    expect(user).toMatch(/hired as: Web Developer[\s\S]*MOVE OVER[\s\S]*Kubernetes \(4 of 10 jobs\)/);
    expect(user).toMatch(/\$40 to \$60[\s\S]*is not proof of anything[\s\S]*Only web jobs please/);
    expect(audit.goal).toMatchObject({ role: 'Web Developer', way: 'move', proves: [{ name: 'FitPulse', why: 'A live app' }], missing: [{ name: 'Kubernetes', why: 'Asked for in 4 of 10 jobs' }] });
    expect(audit.goal!.today).toBeGreaterThan(audit.overallScore);
    expect(audit.sections[0]).not.toHaveProperty('today');
    expect(await balance()).toBe(12);
  });

  it('gives the credits back when the part about the goal is missing', async () => {
    const { b, balance } = await person(20);
    claude.reply = JSON.stringify(profileAnswer());
    expect((await b.go('/api/ai/profile-audit', { id: 'profile-goal2', who, goal: { role: 'Web Developer' } })).status).toBe(503);
    expect(await balance()).toBe(22);
  });

  it('makes room in a full list without touching what the title is about', async () => {
    const { b } = await person(20), full = ['AI Development', 'OpenAI API', ...Array.from({ length: 17 }, (_, n) => `Tool${n}`), 'MongoDB'];
    const about = `Work with ${full.slice(2, 19).join(', ')} and SwiftUI.`, first = { ...profileAnswer(), skillsAdd: ['SwiftUI'], skillsDrop: ['OpenAI API'], topFixes: [{ priority: 1, action: 'Swap "AI Development" for "Cooking" in your Skills section.', impact: 'High' }, { priority: 2, action: 'Add "Baking" to your skills list, removing "AI Development" if you need the space.', impact: 'Low' }] };
    claude.reply = JSON.stringify(first);
    const { data } = await b.go('/api/ai/profile-audit', { id: 'profile-full', who: { ...who, profile: { ...who.profile, title: 'AI Developer', bio: about, skillsArr: full } } }), audit = data.audit as ProfileAudit;
    expect(audit.sections.find((s) => s.id === 'skills')!.fix).toBe('Your list is full, so take out MongoDB. Add: "SwiftUI".');
    expect(audit.topFixes.map((f) => f.action)).toEqual(['Update your skills. Your list is full, so take out MongoDB. Add: "SwiftUI".']);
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

  it('says which section it is on, and the audit comes last', async () => {
    const { b } = await person(20), { headline, sections, ...rest } = profileAnswer(), first = { headline, sections, ...rest }, lines = (text: string) => text.trim().split('\n').map((l) => JSON.parse(l));
    first.sections.find((s) => s.id === 'credibility')!.fix = 'Request two testimonials.';
    first.sections[0]!.finding = 'They wrote "id": "bio" and "topWins": here.'; // words of a profile are never a step
    let calls = 0;
    claude.reply = () => JSON.stringify(++calls === 1 ? first : { repairs: [{ id: 'credibility', finding: 'Fine.', fix: 'Verify your ID.' }] });
    const said = lines((await b.go('/api/ai/profile-audit', { id: 'profile-steps', who }, { 'x-reply': 'steps' })).data);
    expect(said.slice(0, -1).map((x) => x.now)).toEqual([...first.sections.map((s) => s.id), 'sum', 'check']);
    expect(said.at(-1)).toMatchObject({ balance: 12, audit: { sections: { length: 9 } } });
  });

  it('gives the credits back when the AI breaks off halfway', async () => {
    const { b, balance } = await person(20);
    claude.reply = JSON.stringify(profileAnswer()); claude.breaks = true;
    const last = JSON.parse(String((await b.go('/api/ai/profile-audit', { id: 'profile-half', who }, { 'x-reply': 'steps' })).data).trim().split('\n').at(-1)!);
    expect(last).toMatchObject({ code: 'AI_BUSY', balance: 22 });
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
    expect(polish('Backend — all live. See — https://a.example', '', 0)).toBe('Backend, all live. See, https://a.example');
    expect(polish('It works. — And it stays that way —\nAnn', '', 0)).toBe('It works. And it stays that way\nAnn');
    expect(polish('More in my portfolio if useful.\nhttps://a.example/x-y\nAnn', '', 0)).toBe('More in my portfolio if useful.\nhttps://a.example/x-y\nAnn');
  });

  it('never leaves a hole or a $0 where the price should be', () => {
    expect(quote('8-12', 20)).toMatchObject({ price: '$150-$250', time: '2 days' });
    expect(quote('40', 20)).toMatchObject({ price: '$800', time: '2 weeks' });
    expect(quote('40', 20, 40)).toMatchObject({ time: '1 week' });
    expect(quote('1,200-1,500 hours', 50)).toMatchObject({ price: '$60,000-$75,000', time: '9-12 months' });
    expect(['1', '19', '33', '99', '101', '123'].map((h) => quote(h, 47)!.price)).toEqual(['$50', '$900', '$1,600', '$4,700', '$4,700', '$5,750']); // steps of $50, $100 and $250, never $0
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
