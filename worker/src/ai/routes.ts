// The AI features, and what they cost. Every one works the same way: check the request,
// take the credits, ask Claude, and give the credits back if anything goes wrong.
//
// `id` is made by the extension for each click. Sending the same click twice never charges twice.
// Nothing people send or receive here is stored; only that a credit was used.
import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { COSTS } from '../../../landing/src/data/credits.js';
import type { App } from '../app';
import { balance, freeChange, giveBack, spend, undoFreeChange, type Use } from '../credits';
import { fromUs, signedIn } from '../guards';
import { AiFailed } from './claude';
import { list, object, readApplicant, readJob, text, texts } from './input';
import { alreadyFilled, auditJob } from './job-audit';
import { changeLetter, writeLetter } from './letter';
import { auditProfile } from './profile-audit';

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
async function charged(c: Context<App>, use: Use, id: unknown, work: (signal: AbortSignal) => Promise<object>) {
  if (!isId(id)) return bad(c, 'BAD_ID', 'Something is missing. Reload the page and try again.');
  const user = c.get('user'), taken = await spend(c.env, user, use, id);
  if (taken === 'repeat') return c.json({ code: 'REPEAT', error: 'This was already sent.' }, 409);
  if (taken === 'empty') return c.json({ code: 'NO_CREDITS', error: "You don't have enough credits for this.", balance: await left(c), cost: COSTS[use] }, 402);
  return answer(c, work, () => giveBack(c.env, user.id, id));
}

function answer(c: Context<App>, work: (signal: AbortSignal) => Promise<object>, undo: () => Promise<void>) {
  const { signal } = c.req.raw;
  const task = (async () => {
    try {
      const result = await work(signal);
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
  return task;
}

export const ai = new Hono<App>();
ai.use(signedIn, fromUs, bodyLimit({ maxSize: 400_000, onError: (c) => c.json({ code: 'TOO_BIG', error: 'That profile is too big to read.' }, 413) }), async (c, next) => {
  const { success } = await c.env.AI_LIMIT.limit({ key: c.get('user').id });
  if (!success) return c.json({ code: 'SLOW_DOWN', error: 'That was a lot at once. Wait a minute, then try again.' }, 429);
  await next();
});

const read = async (c: Context<App>): Promise<Body> => object(await c.req.json().catch(() => null));
const style = (body: Body) => { const s = object(body.settings); return { length: text(s.length, 20), tone: text(s.tone, 20) }; };
const NO_JOB = "We couldn't read this job. Reload the page and try again.";
const NO_PROFILE = 'Sync your Upwork profile first.';

/** A new cover letter, with answers to the client's screening questions. One charge for all of it. */
ai.post('/letter', async (c) => {
  const body = await read(c), job = readJob(body.job), who = readApplicant(body.who, body.categories);
  if (!job) return bad(c, 'NO_JOB', NO_JOB);
  if (!who) return bad(c, 'NO_PROFILE', NO_PROFILE);
  const questions = texts(body.questions, 10, 1000).map((q) => q.replace(/^\d+[.)]\s*/, ''));
  return charged(c, 'letter', body.id, (signal) => writeLetter(c.env, job, who, style(body), questions, signal));
});

/** Change a letter. The first change to each letter is free. Answers to questions are never touched. */
ai.post('/letter/change', async (c) => {
  const body = await read(c), job = readJob(body.job), who = readApplicant(body.who, body.categories);
  if (!job) return bad(c, 'NO_JOB', NO_JOB);
  if (!who) return bad(c, 'NO_PROFILE', NO_PROFILE);
  const letter = text(body.letter, 10_000), request = text(body.request, 1000);
  if (!letter || !request) return bad(c, 'NO_REQUEST', 'Say what you want to change.');
  if (!isId(body.id)) return bad(c, 'BAD_ID', 'Something is missing. Reload the page and try again.');
  const change = (signal: AbortSignal) => changeLetter(c.env, job, who, style(body), letter, request, signal);
  const user = c.get('user'), { letterId, id } = body;
  if (isId(letterId)) {
    const free = await freeChange(c.env, user.id, letterId, id);
    if (free === 'repeat') return c.json({ code: 'REPEAT', error: 'This was already sent.' }, 409);
    if (free === 'ok') return answer(c, async (signal) => ({ letter: await change(signal), free: true }), () => undoFreeChange(c.env, user.id, letterId));
  }
  return charged(c, 'letter', id, async (signal) => ({ letter: await change(signal), free: false }));
});

ai.post('/job-audit', async (c) => {
  const body = await read(c), job = readJob(body.job), who = readApplicant(body.who, body.categories);
  if (!job) return bad(c, 'NO_JOB', NO_JOB);
  if (!who) return bad(c, 'NO_PROFILE', NO_PROFILE);
  const filled = alreadyFilled(job); // nothing to judge, nothing to pay
  if (filled) return c.json({ audit: filled, balance: await left(c) });
  return charged(c, 'job', body.id, async (signal) => ({ audit: await auditJob(c.env, job, who, signal) }));
});

ai.post('/profile-audit', async (c) => {
  const body = await read(c), who = readApplicant(body.who, body.categories);
  if (!who) return bad(c, 'NO_PROFILE', NO_PROFILE);
  // A blank sync would waste the credits on an audit of nothing.
  if (!who.headline && !who.about && !who.skills.length && !list(who.raw.portfolioTitles).length) return bad(c, 'EMPTY_PROFILE', "We couldn't read this profile. Open it on Upwork, sync it, then try again.");
  return charged(c, 'profile', body.id, async (signal) => ({ audit: await auditProfile(c.env, who, signal) }));
});
