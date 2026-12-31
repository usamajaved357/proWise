// The AI features, and what they cost. Every one works the same way: check the request,
// take the credits, ask Claude, and give the credits back if anything goes wrong.
//
// `id` is made by the extension for each click. Sending the same click twice never charges twice.
// Nothing people send or receive here is stored; only that a credit was used.
import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { COSTS } from '../../../landing/src/data/credits.js';
import type { App } from '../app';
import { balance, freeChange, freeTry, giveBack, spend, undoFreeChange, type Use } from '../credits';
import { fromUs, signedIn } from '../guards';
import { AiFailed } from './claude';
import { checkFeed, MOST } from './feed';
import { list, number, object, readApplicant, readJob, text, texts } from './input';
import { alreadyFilled, auditJob } from './job-audit';
import { changeLetter, writeLetter, type LetterStyle } from './letter';
import { learn, readOwn, SHORTEST_OWN } from './my-way';
import { auditProfile, type Tell } from './profile-audit';
import { readGoal } from './profile-goal';

type Body = Record<string, unknown>;
const isId = (value: unknown): value is string => typeof value === 'string' && /^[\w-]{8,64}$/.test(value);
const MESSAGES = {
  AI_OFF: "The AI isn't set up yet.",
  AI_BUSY: 'The AI is busy right now. You were not charged. Please try again in a minute.',
  AI_FAILED: "That didn't work. You were not charged. Please try again."
};

const bad = (c: Context<App>, code: string, error: string) => c.json({ code, error }, 400);
const left = (c: Context<App>) => balance(c.env, c.get('user'));

/** Take the credits, do the work, and give them back if it fails or the person has gone. */
type Work = (signal: AbortSignal, tell?: Tell) => Promise<object>;
async function charged(c: Context<App>, use: Use, id: unknown, work: Work) {
  if (!isId(id)) return bad(c, 'BAD_ID', 'Something is missing. Reload the page and try again.');
  const user = c.get('user'), taken = await spend(c.env, user, use, id);
  if (taken === 'repeat') return c.json({ code: 'REPEAT', error: 'This was already sent.' }, 409);
  if (taken === 'empty') return c.json({ code: 'NO_CREDITS', error: "You don't have enough credits for this.", balance: await left(c), cost: COSTS[use] }, 402);
  return answer(c, work, () => giveBack(c.env, user.id, id));
}

function answer(c: Context<App>, work: Work, undo: () => Promise<void>) {
  const { signal } = c.req.raw, wants = c.req.header('x-reply'), open = wants === 'early' || wants === 'steps';
  const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>(), writer = writable.getWriter(), bytes = new TextEncoder();
  const send = (part: string) => writer.write(bytes.encode(part)).catch(() => {}); // the person may have gone
  const task = (async () => {
    try {
      const result = await work(signal, wants === 'steps' ? (now) => void send(`${JSON.stringify({ now })}\n`) : undefined);
      if (signal.aborted) throw new AiFailed('AI_FAILED', 'the person left before it was ready');
      return c.json({ ...result, balance: await left(c) });
    } catch (error) {
      await undo();
      const code = error instanceof AiFailed ? error.code : 'AI_FAILED';
      console.error('[ai]', code, error instanceof Error ? error.message : error);
      return c.json({ code, error: MESSAGES[code], balance: await left(c) }, 503);
    }
  })();
  // Finish even if the page is closed, so the credits always go back.
  c.executionCtx.waitUntil(task);
  if (!open) return task;
  // Chrome gives up on an extension's request after 30 seconds without a reply. So the reply
  // starts now with a space, which JSON allows, and the answer follows. Errors are read from `code`.
  // With "steps", lines like {"now":"title"} come before the answer, which is always the last line.
  c.executionCtx.waitUntil((async () => {
    await send(' ');
    await send(await (await task).text());
    await writer.close();
  })().catch(() => {}));
  return c.body(readable, 200, { 'Content-Type': 'application/json' });
}

export const ai = new Hono<App>();
ai.use(signedIn, fromUs, bodyLimit({ maxSize: 400_000, onError: (c) => c.json({ code: 'TOO_BIG', error: 'That profile is too big to read.' }, 413) }), async (c, next) => {
  const { success } = await c.env.AI_LIMIT.limit({ key: c.get('user').id });
  if (!success) return c.json({ code: 'SLOW_DOWN', error: 'That was a lot at once. Wait a minute, then try again.' }, 429);
  await next();
});

const read = async (c: Context<App>): Promise<Body> => object(await c.req.json().catch(() => null));
function style(body: Body): LetterStyle {
  const s = object(body.settings), price = text(s.price, 10), priceText = text(s.priceText, 120);
  return {
    tone: text(s.tone, 20), note: text(s.note, 450), must: texts(s.must, 2, 200), only: s.only === true, priceText,
    price: price === 'none' || (price === 'other' && priceText) ? price : 'rate',
    week: Math.min(80, Math.max(5, Math.round(number(s.week) ?? 30))),
    free: s.free === true, weekly: s.weekly === true, own: readOwn(s.own),
    earlier: list(body.earlier, 6).map(object).map((x) => ({ shape: text(x.shape, 20), letter: text(x.letter, 2500) })).filter((x) => x.letter)
  };
}
const NO_JOB = "We couldn't read this job. Reload the page and try again.";
const NO_PROFILE = 'Sync your Upwork profile first.';

/** A new cover letter, with answers to the client's screening questions. One charge for all of it. */
ai.post('/letter', async (c) => {
  const body = await read(c), job = readJob(body.job), who = readApplicant(body.who, body.categories);
  if (!job) return bad(c, 'NO_JOB', NO_JOB);
  if (!who) return bad(c, 'NO_PROFILE', NO_PROFILE);
  const questions = texts(body.questions, 10, 1000).map((q) => q.replace(/^\d+[.)]\s*/, '')), write = (signal: AbortSignal) => writeLetter(c.env, job, who, style(body), questions, signal);
  // The same job written the other way, my way or Snag's, is free once for each letter.
  const user = c.get('user'), { switchOf, id } = body;
  if (isId(switchOf) && isId(id)) {
    const free = await freeChange(c.env, user.id, switchOf, id, 'switch');
    if (free === 'repeat') return c.json({ code: 'REPEAT', error: 'This was already sent.' }, 409);
    if (free === 'ok') return answer(c, write, () => undoFreeChange(c.env, user.id, switchOf, 'switch'));
  }
  return charged(c, 'letter', id, write);
});

const TOO_MANY = 'You tried this 15 times today. Come back tomorrow, or write a real letter.';
/** Read somebody's own letter: how they write, and what changes for every job. Free. */
ai.post('/letter/read', async (c) => {
  const body = await read(c), own = text(body.text, 5000);
  if (own.length < SHORTEST_OWN) return bad(c, 'TOO_SHORT', 'That is too short to learn from. Paste a whole letter.');
  if (!(await freeTry(c.env, c.get('user').id))) return c.json({ code: 'SLOW_DOWN', error: TOO_MANY }, 429);
  return answer(c, (signal) => learn(c.env, own, signal), async () => {});
});

/** The job every example letter is for. */
export const PRACTICE = { title: 'Fix double bookings in our dog grooming app', description: 'We run four grooming salons and take bookings in our own app. When two people book the last slot at the same moment, both get a confirmation, and one of them has to be sent home. We need somebody to find out why and fix it for good. After that we would like reminders by text message the day before.', skills: 'Web Development, Mobile App Development, API Development', clientName: 'Rosa', budget: '', jobStats: { jobType: 'hourly' } };
/** The same writer as for a real job, on a made-up one, so people see their style before using a credit. Free. */
ai.post('/letter/example', async (c) => {
  const body = await read(c), who = readApplicant(body.who, body.categories), job = readJob(PRACTICE)!, chosen = style(body);
  if (!who) return bad(c, 'NO_PROFILE', NO_PROFILE);
  if (!chosen.own) return bad(c, 'TOO_SHORT', 'That is too short to learn from. Paste a whole letter.');
  if (!(await freeTry(c.env, c.get('user').id))) return c.json({ code: 'SLOW_DOWN', error: TOO_MANY }, 429);
  return answer(c, (signal) => writeLetter(c.env, job, who, { ...chosen, must: [] }, [], signal), async () => {});
});

/** Change a letter. The first change to each letter is free. Answers to questions are never touched. */
ai.post('/letter/change', async (c) => {
  const body = await read(c), job = readJob(body.job), who = readApplicant(body.who, body.categories);
  if (!job) return bad(c, 'NO_JOB', NO_JOB);
  if (!who) return bad(c, 'NO_PROFILE', NO_PROFILE);
  const letter = text(body.letter, 10_000), request = text(body.request, 1000);
  if (!letter || !request) return bad(c, 'NO_REQUEST', 'Say what you want to change.');
  if (!isId(body.id)) return bad(c, 'BAD_ID', 'Something is missing. Reload the page and try again.');
  const asks = texts(body.asks, 8, 60);
  const change = (signal: AbortSignal) => changeLetter(c.env, job, who, style(body), letter, request, asks, signal);
  const user = c.get('user'), { letterId, id } = body;
  if (isId(letterId)) {
    const free = await freeChange(c.env, user.id, letterId, id);
    if (free === 'repeat') return c.json({ code: 'REPEAT', error: 'This was already sent.' }, 409);
    if (free === 'ok') return answer(c, async (signal) => ({ ...(await change(signal)), free: true }), () => undoFreeChange(c.env, user.id, letterId));
  }
  return charged(c, 'letter', id, async (signal) => ({ ...(await change(signal)), free: false }));
});

ai.post('/job-audit', async (c) => {
  const body = await read(c), job = readJob(body.job), who = readApplicant(body.who, body.categories);
  if (!job) return bad(c, 'NO_JOB', NO_JOB);
  if (!who) return bad(c, 'NO_PROFILE', NO_PROFILE);
  const own = object(body.limits), limits = { minValue: number(own.minValue), maxProposals: number(own.maxProposals), maxAge: number(own.maxAge) };
  const filled = alreadyFilled(job); // nothing to judge, nothing to pay
  if (filled) return c.json({ audit: filled, balance: await left(c) });
  return charged(c, 'job', body.id, async (signal) => ({ audit: await auditJob(c.env, job, who, limits, signal) }));
});

/** Every new job on one page of the person's feed: apply, maybe or skip. One charge for all of them. */
ai.post('/feed', async (c) => {
  const body = await read(c), who = readApplicant(body.who, body.categories);
  const jobs = list(body.jobs, MOST).map(readJob).filter((job) => job !== null);
  if (!who) return bad(c, 'NO_PROFILE', NO_PROFILE);
  if (!jobs.length || jobs.length !== list(body.jobs, MOST).length) return bad(c, 'NO_JOB', "We couldn't read the jobs on this page. Reload it and try again.");
  return charged(c, 'feed', body.id, async (signal) => ({ picks: await checkFeed(c.env, jobs, who, signal) }));
});

ai.post('/profile-audit', async (c) => {
  const body = await read(c), who = readApplicant(body.who, body.categories), aim = object(body.aim), goal = readGoal(body.goal);
  if (!who) return bad(c, 'NO_PROFILE', NO_PROFILE);
  // A blank sync would waste the credits on an audit of nothing.
  if (!who.headline && !who.about && !who.skills.length && !list(who.raw.portfolioTitles).length) return bad(c, 'EMPTY_PROFILE', "We couldn't read this profile. Open it on Upwork, sync it, then try again.");
  return charged(c, 'profile', body.id, async (signal, tell) => ({ audit: await auditProfile(c.env, who, { field: text(aim.field, 80), rate: number(aim.rate), top: number(aim.top), note: text(aim.note, 400) }, signal, undefined, goal, tell) }));
});
