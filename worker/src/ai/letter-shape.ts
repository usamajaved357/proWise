// What keeps letters from sounding alike: the way each one is built, and a look back at the last ones.
import type { JobPost } from './input';

/** An earlier letter by the same person: how it was built, and what it said. */
export interface Earlier { shape: string; letter: string }

interface Shape { open: string; /** The rest of the letter, when the client has no list of points. */ then: string; end: 'question' | 'next' | 'none' }
const SHAPES: Record<string, Shape> = {
  work: {
    open: "the closest project, when it really does the main thing this client needs. The project is the subject, never the sender: say what it does for its users that this client's users need too. Without the link in that sentence. When no project does the main thing, open with a decision instead: what you would pick for one named part of this job, and because of which detail in the post.",
    then: 'the link and the one detail of that project that helps most here, then what you would do in this job, concretely: the likely cause and the fix when something is broken, the part you would build and how when it is new. There is no other proof line.',
    end: 'question'
  },
  cause: {
    open: 'the most likely cause of the problem they describe, said as your reading of it, not as a certainty.',
    then: 'how you would confirm that cause and what the fix looks like, in two or three sentences. Then the closest project in one sentence.',
    end: 'none'
  },
  decision: {
    open: 'a decision: what you would pick or do for one named part of this job, and because of which detail in the post.',
    then: 'how you would do it, in two or three concrete sentences: which part, which tool or check, and why that is safer or faster for them. Then the closest project.',
    end: 'question'
  },
  detail: {
    open: 'one thing the client wrote that others will skip over, and what it means for the work.',
    then: 'the closest project in one or two sentences, and only after it what you would do in this job, concretely: which part, which tool or check, and why.',
    end: 'question'
  },
  question: {
    open: 'a question whose answer changes how you would build this.',
    then: 'what you would build in the one case and what in the other, so they see you know both. Then the closest project in one sentence.',
    end: 'none'
  },
  result: {
    open: 'what gets different for their users or their team when one named part of this job works well: a consequence the client did not write, in your own words.',
    then: 'what they could try themselves first, what comes after it, and the closest project where it supports one of these.',
    end: 'next'
  }
};
const ENDINGS = {
  question: 'one short, specific question about their project that only somebody who read the post could ask. Never "What is your budget?" or "When do you need this?".',
  next: 'one short sentence with what you would need from them to begin, like an access, a file or a decision this job really needs. No question.',
  none: 'no closing line at all. The last sentence about the work, the price or the project is the end, then the sign-off. No question.'
};

/** The post is about something that doesn't work, not about something new. */
const BROKEN = /\b(?:bugs?|broken|crash(?:es|ing|ed)?|not working|does ?n['’]t work|fail(?:s|ing|ed|ures?)?|duplicates?|errors?|too slow|rejected|vulnerabilit\w+|stuck)\b/gi;
/** A post of a few lines doesn't need a long letter. */
export const isShort = (job: JobPost, asked: number) => asked < 2 && job.description.replace(/\s+/g, ' ').trim().length < 480;

/** The way this letter is built. It fits the post, and it isn't the one used in the last letters. */
export function shapeFor(job: JobPost, who: string, earlier: Earlier[]): string {
  const names = Object.keys(SHAPES).filter((n) => n !== 'cause'), broken = new Set((job.description.match(BROKEN) ?? []).map((w) => w.toLowerCase())).size;
  if (broken > 1 && earlier[0]?.shape !== 'cause') return 'cause';
  const last = earlier.slice(0, 3).map((x) => x.shape), fresh = names.filter((n) => !last.includes(n));
  return fresh[[...`${who}${job.title}${job.description.slice(0, 200)}`].reduce((n, c) => (n * 31 + c.codePointAt(0)!) % 9973, 7) % fresh.length]!;
}

/** Where an hourly rate goes, a little different for each shape, so it never becomes the same line in every letter. */
const RATES: Record<string, string> = {
  work: 'in the sentence about when you have time', cause: 'in the sentence about how the search and the fix are billed', decision: 'in the sentence about how the work is split into pieces they can try',
  detail: 'as a half sentence at the end of the plan', question: 'in the sentence about what is the same in both cases', result: 'in the sentence about when they can try the first part'
};
export const rateHow = (shape: string) => `${RATES[shape] ?? RATES.decision}, worded for this job. Never as a paragraph of its own, never as "At [rate], I'd start with", and never name hours a week the profile doesn't show`;

/** The same shape in words for the AI. `free` ends with asking when the client is free, which the sender chose. */
export function shapeLines(name: string, { asked, short, free }: { asked: number; short: boolean; free: boolean }): string[] {
  const s = SHAPES[name] ?? SHAPES.decision!, list = asked > 1;
  return [
    `- HOW THIS LETTER IS BUILT, IN THIS ORDER:`,
    `  1. The greeting.`,
    `  2. The first sentence: ${s.open} Only use features, tools, people, numbers and problems the post really mentions, never ones you'd expect in such a job. Don't write that something "comes first" or has to be done "before anything else".`,
    `  3. ${list ? 'The numbered list with their points. At most one sentence between the first sentence and the list.' : s.then}`,
    `  4. ENDING: ${free ? 'ask in one short sentence when they are free in the coming days, so a call can be planned. No question about the project.' : ENDINGS[s.end]}`,
    '  5. The sign-off.',
    '- However it is built, nothing the client made important may be missing: each separate piece of work and each condition they set, like a paid test or a tool they need, gets at least half a sentence, in running text. Never write their own points back as a list.',
    ...(short ? ['- THE POST IS SHORT, SO THE LETTER IS SHORT: 350 to 600 characters in all, 2 or 3 small paragraphs. Leave out whatever is not needed.'] : [])
  ];
}

// ── Looking back ─────────────────────────────────────────────────────────
const flat = (s: string) => s.normalize('NFKC').toLowerCase().replace(/https?:\/\/\S+/g, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** The sentences somebody wrote: no greeting, no sign-off, no price, nothing too short to compare. */
const sentences = (letter: string) => letter.normalize('NFKC').replace(/^\s*(?:hi|hello|hey|dear)\b[^\n]*\n/i, '').replace(/\n[^\n]*regards,[\s\S]*$/i, '')
  .replace(/https?:\/\/\S+?(?=[.,;:!?]*(?:\s|$))/g, '').split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter((s) => !/[$€£]\s?\d|\bper hour\b/i.test(s) && flat(s).split(' ').length >= 7);
const threes = (s: string) => { const w = flat(s).split(' '); return new Set(w.slice(2).map((_, i) => w.slice(i, i + 3).join(' '))); };

/** Sentences that are nearly the same as one in an earlier letter. `mine` is what the sender wants said every time. */
export function repeated(letter: string, earlier: Earlier[], mine = ''): string[] {
  const before = earlier.flatMap((x) => sentences(x.letter)).map(threes), own = flat(mine);
  return sentences(letter).filter((s) => {
    const now = threes(s);
    if (own && (own.includes(flat(s)) || flat(s).includes(own))) return false;
    return before.some((b) => [...now].filter((t) => b.has(t)).length >= Math.min(now.size, b.size) * 0.5);
  });
}

const words = (s: string) => flat(s).split(' ');
const PLAIN = new Set('about after also always another because been before being both call could does done each even every first from give goes good have here into just keep know like made make more most much need never next only other over part same should some something still such take than that their them then there these they thing this those through under until using very want week well were what when where which while will with work works would your you\'d i\'d'.split(' '));
const roots = (s: string) => new Set(words(s).filter((w) => w.length > 3 && !PLAIN.has(w)).map((w) => w.replace(/(?:ings?|ed|es|s)$/, '')));
const unlisted = (letter: string) => letter.replace(/^\s*\d+[.)]\s.*$/gm, '');
/** Sentences taken over from the job post: seven of its words in a row, or nearly all the telling words of one of its thoughts. A numbered answer may name the client's own point, and so may a sentence that agrees to a condition. */
const AGREES = /\b(?:happy|fine|glad|up for|looking for|available|full[- ]time|(?:I|we)['’]d like to|paid test)\b/i;
export function copied(letter: string, post: string, mine = ''): string[] {
  const all = ` ${flat(post)} `, own = flat(mine), of = threes(post), parts = (x: string) => x.split(/[,;:.!?\n]+|\s(?:and|so|because)\s/).map(roots).filter((r) => r.size >= 4), theirs = parts(post);
  return sentences(unlisted(letter)).filter((s) => !AGREES.test(s) && !(own && flat(s).includes(own))).filter((s) => {
    const w = words(s), t = [...threes(s)];
    return w.slice(6).some((_, i) => all.includes(` ${w.slice(i, i + 7).join(' ')} `)) || (t.length > 4 && t.filter((x) => of.has(x)).length >= t.length * 0.6)
      || parts(s).some((r) => theirs.some((p) => { const n = [...r].filter((x) => p.has(x)).length; return n >= Math.max(4, r.size * 0.8) || n >= Math.max(5, r.size * 0.7); }));
  });
}

/** Two sentences that share most of their telling words. */
export function twice(letter: string): [string, string] | null {
  const all = sentences(unlisted(letter)).filter((s) => !/\?$/.test(s)).map((s) => ({ s, r: roots(s) }));
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const both = [...all[i]!.r].filter((x) => all[j]!.r.has(x)).length;
    if (both >= 4 && both >= Math.min(all[i]!.r.size, all[j]!.r.size) * 0.5) return [all[i]!.s, all[j]!.s];
  }
  return null;
}

/** How the last letters began and ended, so this one doesn't. */
export const lookBack = (earlier: Earlier[]) => earlier.slice(0, 4).map((x) => sentences(x.letter)).filter((s) => s.length > 1).map((s) => `- Began: ${s[0]!.slice(0, 200)}\n  Ended: ${s.at(-1)!.slice(0, 200)}`);
