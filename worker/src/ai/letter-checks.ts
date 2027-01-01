// A last look at every letter, done by code: it costs nothing and never misses. What fails is sent back
// to the AI once. What is still wrong after that is shown to the person as a warning.

import { copied, repeated, twice, type Earlier } from './letter-shape';

/** Words clients read as AI writing: how they are written in the instructions, and how to find them. */
export const BANNED: [string, RegExp][] = [
  ['proven track record', /\bproven track record\b/i], ['track record of success', /\btrack record of success\b/i], ['seamless', /\bseamless(ly)?\b/i], ['robust', /\brobust\b/i], ['leverage', /\bleverag(e|es|ed|ing)\b/i],
  ['scalable solution', /\bscalable solutions?\b/i], ['highly scalable', /\bhighly scalable\b/i], ['production-ready', /\bproduction[- ]ready\b/i], ['world-class', /\bworld[- ]class\b/i], ['state-of-the-art', /\bstate[- ]of[- ]the[- ]art\b/i], ['cutting-edge', /\bcutting[- ]edge\b/i],
  ['dedicated and passionate', /\bdedicated and passionate\b/i], ['passionate developer', /\bpassionate (developer|team|designer|freelancer|agency)\b/i], ['walk you through my exact approach', /\bwalk you through (my|our) exact approach\b/i],
  ['look forward to hearing from you', /\blook(ing)? forward to hearing from you\b/i], ["don't hesitate to reach out", /\bdon['’]t hesitate to\b/i], ["in today's fast-paced digital landscape", /\bin today['’]s fast[- ]paced\b/i], ["I'd be happy to discuss", /\b(I|we)['’]d be happy to discuss\b/i], ['feel free to', /\bfeel free to\b/i],
  ['I hope this message finds you well', /\bhope this (message|email|letter) finds you\b/i], ['with X years of experience in', /\bwith \d+\+? years['’]? (of )?experience\b/i], ['as a highly skilled', /\bas a highly skilled\b/i], ['I am writing to express my interest', /\bwriting to express\b/i],
  ['crystal clear', /\bcrystal[- ]clear\b/i], ['from day one', /\bfrom day one\b/i], ['slips by weeks', /\bslips? by weeks\b/i]
];

export const SHORTEST = 600, LONGEST = 900, LONGEST_ANSWERS = 1700, SHORT_POST = [300, 800] as const;
const LINE = 100; // about how many characters fit on one line in Upwork's box
const NUMBERED = /^\s*\d+[.)]\s+\S/;
const linesOf = (block: string) => block.split('\n').reduce((lines, line) => lines + Math.ceil(line.length / LINE), 0);
export const hasNumberedAnswers = (letter: string) => letter.split('\n').some((line) => NUMBERED.test(line));

// ── Small mistakes, mended by code ───────────────────────────────────────
/** "Yes, I do" becomes "I do": the fact itself. */
export const noYes = (text: string) => text.replace(/^(\s*(?:\d+[.)]\s+)?)yes\s*,\s*(\S)/i, (_, start: string, first: string) => start + first.toUpperCase());

/** The client asked for no price, so a sentence that says nothing but the price goes. */
const noPrice = (letter: string) => letter.replace(/(^|\n|[.!?] )(?:My|Our) (?:hourly )?rate is \$[\d.,]+(?:\/hr| an hour| per hour)?\.(?= |\n|$)/g, '$1').replace(/ {2,}/g, ' ').replace(/[ \t]+\n/g, '\n').replace(/\n[ \t]+/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

/** A price that stands alone is the mark of a form letter, so it moves up to the paragraph before it. */
function priceMoved(letter: string): string {
  const out: string[] = [];
  for (const block of letter.split(/\n\s*\n/)) {
    const before = out.at(-1), alone = /^(?:My|Our) rate is \$?[^!?\n]{1,90}\.$/.test(block.trim());
    if (alone && out.length > 1 && !before!.includes('\n') && !NUMBERED.test(before!) && !/\?$/.test(before!) && linesOf(`${before} ${block}`) <= 3) out[out.length - 1] = `${before} ${block.trim()}`;
    else out.push(block);
  }
  return out.join('\n\n');
}

/** Two paragraphs instead of one that is too long, cut between the two sentences nearest to the middle. */
function halved(block: string): string {
  if (block.includes('\n') || linesOf(block) <= 3) return block;
  const ends = [...block.matchAll(/[a-z)\d]{2}[.!?]\s+(?=\p{Lu})/gu)].map((m) => m.index + m[0].length).filter((at) => at > 60 && block.length - at > 60);
  if (!ends.length) return block;
  const cut = ends.reduce((best, at) => (Math.abs(at - block.length / 2) < Math.abs(best - block.length / 2) ? at : best));
  return [block.slice(0, cut), block.slice(cut)].map((half) => halved(half.trim())).join('\n\n');
}

/** What code can put right in an instant, so the AI doesn't have to be asked again. `projects` are the ones with a link. */
export function mend(letter: string, { client = '', show = false, projects = [], priceless = false }: { client?: string; show?: boolean; /** Nobody asked for a price. */ priceless?: boolean; projects?: { name: string; url: string }[] }): string {
  let out = letter.split('\n').map((line) => noYes(line.replace(/^(\s*\d+)\)(?=\s)/, '$1.'))).join('\n');
  // Brackets become commas: "an app (Flutter) for" is "an app, Flutter, for".
  out = out.replace(/\(s\)/g, 's').replace(/[ \t]*\(([^()\n]{1,80})\)([ \t]*)(?=(.?))/g, (all, inside: string, gap: string, next: string) => (/https?:/.test(inside) ? all : `, ${inside.trim()}${/[\p{L}\p{N}]/u.test(next) ? ', ' : gap}`));
  // The same link a second time goes, when what is left is still a sentence.
  const seen = new Set<string>();
  out = out.replace(/(^|[ \t]+at[ \t]+|:[ \t]*|,[ \t]*|[ \t]+)(https?:\/\/[^\s,)]+?)(?=[.,;:!?]*(?:\s|$))/gm, (all, before: string, url: string) => {
    const same = url.replace(/\/+$/, '');
    if (!seen.has(same)) { seen.add(same); return all; }
    return /at[ \t]+$|^[:,]/.test(before) ? '' : all;
  });
  if (show && !seen.size) {
    // The client wants to see work: the link goes right after the first project that is named.
    const found = projects.map((p) => ({ ...p, at: out.indexOf(p.name) })).filter((p) => p.name.length > 2 && p.at >= 0 && /^(?:[\s,.;:]|$)/.test(out.slice(p.at + p.name.length))).sort((a, b) => a.at - b.at)[0];
    if (found) out = `${out.slice(0, found.at + found.name.length)} at ${found.url}${out.slice(found.at + found.name.length)}`;
  }
  out = (priceless ? noPrice(out) : priceMoved(out)).split(/\n\s*\n/).map((block) => (NUMBERED.test(block) ? block : halved(block))).join('\n\n');
  if (client) {
    const greeting = /^\W*(?:hi|hello|hey|dear)\b(?:[ \t]+[\p{L}'’-]+){0,3}[ \t]*[,!.]?(?=\s|$)/iu.exec(out)?.[0];
    if (!greeting) out = `Hi ${client},\n\n${out}`;
    else if (!new RegExp(`\\b${client}\\b`, 'i').test(greeting)) out = `Hi ${client},${out.slice(greeting.length)}`;
  }
  return out;
}

/** Names of small tools in a text that the client never mentioned. They mean nothing to most clients. */
export const unasked = (text: string, post: string) => [...new Set(text.match(/\b(?:Vitest|Jest|Zod|Hono|GitHub Actions|Cloudflare(?: Workers)?|D1|BLoC|Fastlane|CI\/CD|Express)\b/g) ?? [])].filter((x) => !post.toLowerCase().includes(x.toLowerCase()));
const TOOL = /\b(?:Express|Node\.?js|Next\.js|React Native|React|Vue|Angular|Flutter|SwiftUI|Swift|Kotlin|TypeScript|JavaScript|Python|PHP|Laravel|PostgreSQL|Postgres|MySQL|MongoDB|Redis|Firebase|Supabase|Stripe|Docker|AWS|Hono|Cloudflare(?: Workers)?|D1|Zod|Vitest|GitHub Actions|GraphQL|REST|API|Tailwind|StoreKit(?: 2)?)\b/g;
/** Why an answer sounds like a product page instead of a person, or nothing. */
function stiffness(answer: string): string {
  const text = answer.replace(/https?:\/\/\S+/g, '').trim(), first = /^[\s\S]*?[.!?](?=\s|$)/.exec(text)?.[0] ?? text;
  if (/^\p{Lu}[\p{L}\p{N}'’ ]{1,40}?\s(?:is|are) (?:live|a|an|on|also)\b/u.test(first) && !/^(?:It|This|That|There|Here|What|I|We|My|Our|Honestly|One)\b/.test(first)) return 'starts like a product page';
  if (/\b(?:multi-tenant|end-to-end|workspace|leverag\w+|enables? (?:users|people))\b/i.test(text)) return `uses a word nobody says out loud, "${/\b(?:multi-tenant|end-to-end|workspace|leverag\w+|enables? (?:users|people))\b/i.exec(text)![0]}"`;
  if (new Set(text.match(TOOL) ?? []).size > 3) return 'is a list of tools';
  return text.length > 40 && !/\b(?:I|we|me|my|our|us)\b/i.test(first) && !/^(?:That|It|This|About|Around|From|Since)\b/.test(first) ? 'has nobody talking in its first sentence' : '';
}

/** One thing that is wrong: a name for it, what the AI should do about it, and what the person should know. */
export interface Problem { kind: string; fix: string; tell: string }
export interface Checked { letter: string; answers: string[]; /** The job and the profile: capitals that stand there are names, not gaps. */ sources: string[]; /** What the sender asked the letter to say, in their own words. */ mine: string; /** False for a change: somebody who asks for a shorter letter gets one. */ length: boolean; /** How many things the client asked for in the post. */ asked?: number; /** The client's first name, when it is known. */ client?: string; /** The client wants to see work, and there is work with a link to show. */ show?: boolean; /** The post is a few lines, so the letter is short too. */ short?: boolean; /** The sender's last letters for other jobs. */ earlier?: Earlier[]; /** The job post, to see what was copied from it. */ post?: string; /** Nobody asked for a price. */ priceless?: boolean; /** The job is full time and says so. */ full?: boolean }

export function problems({ letter, answers, sources, mine, length, asked = 0, client = '', show = false, short = false, earlier = [], post = '', priceless = false, full = false }: Checked): Problem[] {
  const found: Problem[] = [], add = (kind: string, fix: string, tell: string) => found.push({ kind, fix, tell });
  const known = sources.join('\n'), bare = letter.replace(/https?:\/\/\S+/g, ''), own = bare.replace(/["“][^"”]*["”]/g, ''), said = [own, ...answers].join('\n');

  const least = short ? SHORT_POST[0] : SHORTEST, most = short ? SHORT_POST[1] : asked > 1 ? LONGEST_ANSWERS : asked ? LONGEST + 200 : LONGEST, numbered = letter.split('\n').filter((line) => NUMBERED.test(line)).length;
  if (asked > 1 && numbered < asked) {
    add('asks', `The client asks for ${asked} things and the letter answers ${numbered} of them as a numbered list. Answer all ${asked}, in their order, one short line each. Cut the approach and the proof to make room.`, `The client asked for ${asked} things, and not all of them are answered.`);
  }
  if (length && (letter.length < least * 0.95 || letter.length > most * 1.06) && (asked > 1 || !numbered)) {
    add('length', `It has ${letter.length} characters. Bring it between ${least} and ${most}: ${letter.length > most ? 'cut whole sentences, the weakest first' : 'say more about how you would start'}.`,
      `It has ${letter.length} characters. Between ${least} and ${most} usually works best.`);
  }
  for (const [name, pattern] of BANNED) {
    const m = pattern.exec(said);
    if (m && !mine.toLowerCase().includes(m[0].toLowerCase())) add(`banned:${name}`, `It says "${m[0]}". Say it in plain words.`, `It says "${m[0]}", which clients often read as AI writing.`);
  }
  if (/[()]/.test(bare)) add('brackets', 'It has brackets. Rewrite that part without them. {{PRICE}} and {{TIMELINE}} are no brackets: keep those exactly.', 'It has brackets in it.');
  if (/\bquick call\b/i.test(said)) add('call', 'It says "quick call". Take that out and end the way the message says.', 'It still asks for a "quick call".');
  if (/\*\*/.test(letter)) add('bold', 'It has ** in it. Write plain text only.', 'It had bold marks, which were taken out.');
  if (letter.split(/\n\s*\n/).some((block) => (NUMBERED.test(block) ? block.split('\n').some((line) => line.length > LINE * 4) : linesOf(block) > 3))) {
    add('paragraph', 'A paragraph is longer than 3 lines. Keep every paragraph under 250 characters.', 'One paragraph is longer than 3 lines.');
  }
  // YOUR START DATE and the like. Words in capitals that stand in the job or the profile are fine.
  const holes = [...new Set([...said.matchAll(/\b(?:YOUR|ADD|INSERT)(?:[ _][A-Z]{2,})+\b|\b[A-Z]{4,}(?:[ _][A-Z]{4,})+\b/g)].map((m) => m[0]).filter((words) => !known.includes(words)))].join(' and ');
  if (/\{\{|\b(?:PRICE|TIMELINE)\b/.test(said)) add('hole', 'A price or a time is missing. Write {{PRICE}} and {{TIMELINE}} exactly like that, and HOURS in META.', 'A price or a time is missing in it. Fill it in before you send it.');
  if (holes) add('placeholder', `Still in it: ${holes}. Rewrite so the fact isn't needed. Keep it only when the client directly asked for that fact.`, `Fill in ${holes} before you send it.`);
  if (/^\W*(?:I|We)(?:['’]ve| have)? (?:built|shipped|delivered|developed|created|made)\b|^\W*(?:I(?:['’]m| am)|We(?:['’]re| are)|My name is) /i.test(own.replace(/^\s*(?:hi|hello|hey|dear)\b[^\n]*\n+/i, ''))) {
    add('opening', "It opens with the sender. The first sentence has to name the client's problem or risk.", 'It opens with you instead of with their problem.');
  }
  const body = own.replace(/^\s*(?:hi|hello|hey|dear)\b[^\n]*\n+/i, '').trim(), first = /^[^\n]*?(?:[.!?](?=\s)|\n|$)/.exec(body)?.[0] ?? '';
  if (length && /\b(?:usually|often|typically|tends? to|most (?:of the )?(?:\w+ ){1,3}(?:fail|break|get|go))\b/i.test(first)) {
    add('general', `The first sentence is a general saying: "${first.trim()}". It would fit a hundred jobs. Write one that only fits this post, with a detail the client wrote.`, 'The first sentence is general. A detail from their post would be stronger.');
  }
  if (length && /\b(?:comes?|goes) (?:first|before)\b|\bbefore (?:any(?:thing|one)?|the first|a single)\b|\bis the first (?:thing|job)\b/i.test(first)) {
    add('shape', `The first sentence says what comes first, which most letters do: "${first.trim()}". Open in the shape the message asks for.`, 'The first sentence could be sharper.');
  }
  const stock = length ? /[^.!?\n]*\b(?:that|this|which|it|(?:that|this) (?:one )?(?:answer|choice|detail|decision))\s+(?:decides|shapes|determines|changes how)\b[^.!?\n]*/i.exec(own)?.[0].trim() : '';
  if (stock) add('stock', `"${stock}" is a phrase many letters use. Say the actual consequence in its place: what you would build or do differently.`, 'One sentence sounds like many other letters.');
  const again = length ? repeated(letter, earlier, mine) : [];
  if (again.length) add('same', `These sentences are nearly the same as in the sender's last letters: ${again.map((x) => `"${x}"`).join(' ')} Write each one new for this job: another true detail of the project, another angle, other words.`, `${again.length === 1 ? 'One sentence is' : `${again.length} sentences are`} close to your last letters: "${again[0]!.slice(0, 80)}${again[0]!.length > 80 ? '...' : ''}"`);
  const theirs = length ? copied(letter, post, mine) : [];
  if (theirs.length) add('copied', `This is copied from the job post: ${theirs.map((x) => `"${x}"`).join(' ')} They wrote it, so it tells them nothing. Say what follows from it, in your own words.`, 'One sentence repeats their own post.');
  const echo = length ? twice(letter) : null;
  if (echo) add('echo', `Two sentences say the same thing: "${echo[0]}" and "${echo[1]}" Keep the better one, and use the room for something they asked for that is not in the letter yet.`, 'It says one thing twice.');
  const money = priceless && length ? /[^.!?\n]*(?:\$\s?\d|\bmy rate\b|\bour rate\b|\bper hour\b)[^.!?\n]*/i.exec(own)?.[0].trim() : '';
  if (money && !mine.includes(money)) add('price', `The client didn't ask for a price: "${money}". Take the money out of that sentence and keep the rest of it.`, 'It names a price, and the client did not ask for one.');
  if (full && length && !/\bfull[- ]time\b/i.test(own)) add('full', 'They want somebody full time, and the letter does not say it. Say in one natural sentence that this is what the sender is looking for.', 'They want somebody full time, and the letter does not say it.');
  const real = /[^.!?\n]*\b(?:(?:copy|copies|sample|export|dump) of (?:your |the |some )?(?:real|live|actual|production)|real (?:patients?|medical|health|payment|customer|client) (?:data|records?|details?|files?|bookings?|charts?))\b[^.!?\n]*/i.exec(said)?.[0].trim();
  if (real && !/\b(?:never|not|no|without|instead of|don['’]t)\b[^,;]{0,40}\b(?:real|live|actual|production)\b/i.test(real)) add('private', `"${real}" sounds like working with real people's data. Say test data or made-up records.`, "It sounds like testing with real people's data.");
  const doubt = /\bmy profile\b|\bour profile\b|\b(?:I|we) (?:haven['’]t|have not|don['’]t have|do not have|lack|can['’]t claim)\b|\bwon['’]t (?:describe|claim|pretend)\b|\b(?:would be|is|are|be) new to (?:me|us)\b|\b(?:it|which|that) has no (?:public )?link\b|\bno link (?:yet|to share)\b/i.exec(own);
  if (doubt) add('doubt', `It says "${doubt[0]}". Don't apologise or guess what the sender never did. When the client asked for exactly this, say in half a sentence that the portfolio has no such project to link, then what comes closest. When they didn't ask, leave it out and put it in TIP1.`, `It says "${doubt[0]}", which sounds unsure.`);
  const shy = answers.findIndex((x) => /\bnot sure yet\b|\bsee below\b|\brather (?:not invent|tell you|talk about|share)\b|\b(?:tell|share|walk)\b[^.]{0,30}\bon a call\b|\b(?:can['’]t|cannot|can not) (?:point to|name|share|recall)\b|\b(?:my|our) profile\b|\b(?:I|we) (?:don['’]t|do not)(?: yet| currently)? have (?:a|an|any) (?:\w+ ){0,3}(?:story|example|case)\b/i.test(x));
  if (shy >= 0) add('shy', `Answer ${shy + 1} tells the client what is missing. Take that part out: say only what is true and known, and leave the rest to the NEED line.`, `Answer ${shy + 1} says that something is missing. Change it before you send it.`);
  // An answer has to sound like somebody talking. The first words and a pile of tool names give a product page away.
  const stiff = length ? answers.map((x, i) => ({ i, why: stiffness(x) })).filter((x) => x.why) : [];
  if (stiff.length) add('stiff', `${stiff.map(({ i, why }) => `Answer ${i + 1} ${why}.`).join(' ')} Say it the way a person would out loud, starting with "I" or "We", with what it does for the people who use it and no list of tools.`, `${stiff.length === 1 ? `Answer ${stiff[0]!.i + 1} sounds` : 'Some answers sound'} a bit stiff. Say it the way you would out loud.`);
  const told = length ? answers.map((x) => copied(x, post, mine)[0] ?? '') : [], from = told.findIndex(Boolean);
  if (from >= 0) add('told', `Answer ${from + 1} says the client's own words back: "${told[from]}" Say what it means to the sender, in other words.`, `Answer ${from + 1} repeats their own post.`);
  // How often people use something is a claim a client can ask about.
  const often = [letter, ...answers].join('\n').split(/(?<=[.!?])\s+|\n+/).find((x) => /\b(?:us(?:e|es|ed|ing)|rel(?:y|ies)|open)\b[^.]{0,40}\b(?:every (?:single )?day|daily|(?:on )?most days|all day)\b/i.test(x) && !/\byour?\b|\b(?:would|want|like) to\b|['’]d\b/i.test(x));
  if (often && length && !/\b(?:every (?:single )?day|daily|most days|all day)\b/i.test(sources.filter((x) => x !== post).join('\n'))) add('often', `"${often}" says how often something is used, and the message doesn't. Take "every day" or "most days" out.`, 'It says how often something is used. Check that this is true.');
  const inside = length && post ? unasked(own, post) : [];
  if (inside.length > 1) add('tools', `It names ${inside.join(' and ')}, which the client never mentioned. Say what they do for the client instead, like "checked by tests before every release".`, `It names ${inside.join(' and ')}, which the client did not mention.`);
  const links = letter.match(/https?:\/\/[^\s,)]+/g) ?? [];
  if (new Set(links.map((u) => u.replace(/[./]+$/, ''))).size < links.length) add('twice', 'The same link is in it twice. Show each project once, in the place where it helps most.', 'The same link is in it twice.');
  if (show && length && !links.length) add('link', 'The client asks to see work, and no project in the letter has its link. Put the link of the closest project right after its name.', 'The client asked for examples, and the letter has no link.');
  if (client && length && !new RegExp(`^\\W*(?:hi|hello|hey|dear)\\s+${client}\\b`, 'im').test(letter)) add('name', `Greet the client by name: "Hi ${client},".`, `The client's name is ${client}, and the letter doesn't use it.`);
  if ([...answers, ...letter.split('\n').filter((line) => NUMBERED.test(line)).map((line) => line.replace(/^\s*\d+[.)]\s+/, ''))].some((answer) => /^yes\s*,/i.test(answer.trim()))) {
    add('yes', 'An answer starts with "Yes,". Start with the fact itself.', 'An answer starts with "Yes,".');
  }
  return found;
}
