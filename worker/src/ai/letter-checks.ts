// A last look at every letter, done by code: it costs nothing and never misses. What fails is sent back
// to the AI once. What is still wrong after that is shown to the person as a warning.

/** Words clients read as AI writing: how they are written in the instructions, and how to find them. */
export const BANNED: [string, RegExp][] = [
  ['proven track record', /\bproven track record\b/i], ['track record of success', /\btrack record of success\b/i], ['seamless', /\bseamless(ly)?\b/i], ['robust', /\brobust\b/i], ['leverage', /\bleverag(e|es|ed|ing)\b/i],
  ['scalable solution', /\bscalable solutions?\b/i], ['highly scalable', /\bhighly scalable\b/i], ['production-ready', /\bproduction[- ]ready\b/i], ['world-class', /\bworld[- ]class\b/i], ['state-of-the-art', /\bstate[- ]of[- ]the[- ]art\b/i], ['cutting-edge', /\bcutting[- ]edge\b/i],
  ['dedicated and passionate', /\bdedicated and passionate\b/i], ['passionate developer', /\bpassionate (developer|team|designer|freelancer|agency)\b/i], ['walk you through my exact approach', /\bwalk you through (my|our) exact approach\b/i],
  ['look forward to hearing from you', /\blook(ing)? forward to hearing from you\b/i], ["don't hesitate to reach out", /\bdon['’]t hesitate to\b/i], ["in today's fast-paced digital landscape", /\bin today['’]s fast[- ]paced\b/i], ["I'd be happy to discuss", /\b(I|we)['’]d be happy to discuss\b/i], ['feel free to', /\bfeel free to\b/i],
  ['I hope this message finds you well', /\bhope this (message|email|letter) finds you\b/i], ['with X years of experience in', /\bwith \d+\+? years['’]? (of )?experience\b/i], ['as a highly skilled', /\bas a highly skilled\b/i], ['I am writing to express my interest', /\bwriting to express\b/i],
  ['crystal clear', /\bcrystal[- ]clear\b/i], ['from day one', /\bfrom day one\b/i], ['slips by weeks', /\bslips? by weeks\b/i]
];

export const SHORTEST = 600, LONGEST = 900;
const LINE = 100; // about how many characters fit on one line in Upwork's box
const NUMBERED = /^\s*\d+[.)]\s+\S/;
export const hasNumberedAnswers = (letter: string) => letter.split('\n').some((line) => NUMBERED.test(line));

/** One thing that is wrong: a name for it, what the AI should do about it, and what the person should know. */
export interface Problem { kind: string; fix: string; tell: string }
export interface Checked { letter: string; answers: string[]; /** The job and the profile: capitals that stand there are names, not gaps. */ sources: string[]; /** What the sender asked the letter to say, in their own words. */ mine: string; /** False for a change: somebody who asks for a shorter letter gets one. */ length: boolean }

export function problems({ letter, answers, sources, mine, length }: Checked): Problem[] {
  const found: Problem[] = [], add = (kind: string, fix: string, tell: string) => found.push({ kind, fix, tell });
  const known = sources.join('\n'), bare = letter.replace(/https?:\/\/\S+/g, ''), own = bare.replace(/["“][^"”]*["”]/g, ''), said = [own, ...answers].join('\n');

  if (length && !hasNumberedAnswers(letter) && (letter.length < SHORTEST || letter.length > LONGEST)) {
    add('length', `It has ${letter.length} characters. Bring it between ${SHORTEST} and ${LONGEST}: ${letter.length > LONGEST ? 'cut whole sentences, the weakest first' : 'say more about how you would start'}.`,
      `It has ${letter.length} characters. Between ${SHORTEST} and ${LONGEST} usually works best.`);
  }
  for (const [name, pattern] of BANNED) {
    const m = pattern.exec(said);
    if (m && !mine.toLowerCase().includes(m[0].toLowerCase())) add(`banned:${name}`, `It says "${m[0]}". Say it in plain words.`, `It says "${m[0]}", which clients often read as AI writing.`);
  }
  if (/[()]/.test(bare)) add('brackets', 'It has brackets. Rewrite that part without them.', 'It has brackets in it.');
  if (/\bquick call\b/i.test(said)) add('call', 'It says "quick call". Take that out and end the way the message says.', 'It still asks for a "quick call".');
  if (/\*\*/.test(letter)) add('bold', 'It has ** in it. Write plain text only.', 'It had bold marks, which were taken out.');
  if (letter.split(/\n\s*\n/).some((block) => (NUMBERED.test(block) ? block.split('\n').some((line) => line.length > LINE * 3) : block.split('\n').reduce((lines, line) => lines + Math.ceil(line.length / LINE), 0) > 3))) {
    add('paragraph', 'A paragraph is longer than 3 lines. Keep every paragraph under 250 characters.', 'One paragraph is longer than 3 lines.');
  }
  // YOUR START DATE and the like. Words in capitals that stand in the job or the profile are fine.
  const holes = [...new Set([...said.matchAll(/\b(?:YOUR|ADD|INSERT)(?:[ _][A-Z]{2,})+\b|\b[A-Z]{4,}(?:[ _][A-Z]{4,})+\b/g)].map((m) => m[0]).filter((words) => !known.includes(words)))].join(' and ');
  if (holes) add('placeholder', `Still in it: ${holes}. Rewrite so the fact isn't needed. Keep it only when the client directly asked for that fact.`, `Fill in ${holes} before you send it.`);
  if (/^\W*(?:I|We)(?:['’]ve| have)? (?:built|shipped|delivered|developed|created|made)\b|^\W*(?:I(?:['’]m| am)|We(?:['’]re| are)|My name is) /i.test(own.replace(/^\s*(?:hi|hello|hey|dear)\b[^\n]*\n+/i, ''))) {
    add('opening', "It opens with the sender. The first sentence has to name the client's problem or risk.", 'It opens with you instead of with their problem.');
  }
  if ([...answers, ...letter.split('\n').filter((line) => NUMBERED.test(line)).map((line) => line.replace(/^\s*\d+[.)]\s+/, ''))].some((answer) => /^yes\s*,/i.test(answer.trim()))) {
    add('yes', 'An answer starts with "Yes,". Start with the fact itself.', 'An answer starts with "Yes,".');
  }
  return found;
}
