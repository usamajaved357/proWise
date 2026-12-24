// Cover letters: a new one (with answers to the client's screening questions), and changes to one.
import type { Env } from '../env';
import { AiFailed, askForText } from './claude';
import { mentions, type Applicant, type JobPost } from './input';
import { LETTER_AGENCY } from './prompts/letter-agency';
import { LETTER_FREELANCER } from './prompts/letter-freelancer';

/** What the sender chose in the extension. Anything left out keeps the usual way of writing. */
export interface LetterStyle {
  length: string; tone: string;
  /** About how many words. Wins over `length`. */
  words: number | null;
  /** One of OPENINGS, or empty to let the AI pick the best one for the job. */
  open: string;
  price: 'rate' | 'other' | 'none'; priceText: string;
  ask: boolean; call: boolean; badge: boolean; weekly: boolean; earned: boolean;
  /** Something the letter must say, in the sender's own words. */
  note: string;
  /** Names of portfolio projects that have to be in the letter; with `only`, no others may be used as proof. */
  must: string[]; only: boolean;
}
/** Something the client asked for, and whether the letter covers it. */
export interface Ask { text: string; covered: boolean }
export interface Letter { letter: string; answers: string[]; tips: string[]; hook: string; clientName: string; asks: Ask[] }

const RULE = '━'.repeat(40);
const section = (title: string, ...lines: (string | false | undefined)[]) => [RULE, title, RULE, ...lines.filter(Boolean)].join('\n');
const WORDS: Record<string, string> = { short: '80-110', long: '150-180' };
const OPENINGS: Record<string, string> = { proof: '1 (PROOF)', experience: '2 (RELATABILITY)', promise: '3 (GUARANTEE)', extra: '4 (EXTRA VALUE)', call: '5 (CALL)', numbers: '6 (NUMBERS)', client: '7 (CLIENT FIRST)' };
const wordsFor = (style: LetterStyle) => (style.words ? `${style.words - 10}-${style.words + 10}` : WORDS[style.length] ?? '120-155');
/** Short letters only work with fewer parts, so the parts follow the length. */
function lengthRule({ words, length }: LetterStyle): string {
  if (!words) return `Keep the total letter within ${WORDS[length] ?? '120-155'} words. Max 2 short body sentences.`;
  const parts = words <= 90 ? 'Use ONE project, in one short sentence. One sentence for the problem and approach together.'
    : words <= 125 ? 'Use ONE project unless the second is just as relevant. Max 1 short body sentence.'
    : words <= 155 ? 'Max 2 short body sentences.' : 'You have room for one more concrete sentence about your first week.';
  return `LENGTH, chosen by the sender: ${words} words for the whole letter, greeting, price line and badge included. ${words + 10} is a hard limit. ${parts} Count the words before you answer, and cut whole sentences until it fits.`;
}
const TONES: Record<string, string> = {
  professional: 'Professional: confident and polished.',
  friendly: 'Friendly: warm and approachable, like writing to someone you already like.',
  direct: 'Direct: results first, short sentences, no small talk.',
  enthusiastic: 'Enthusiastic: energetic and bold, clearly excited about this job. Still no exclamation marks in a row.'
};

// ── What kind of work it is ──────────────────────────────────────────────
const FIELDS: [RegExp, string][] = [
  [/development|devops|software|database|\bai\b|machine learning|data (analysis|extraction|mining)|qa testing|scripts|blockchain|security|network|scrum/i,
    'Tech stack in body: reference the REQUIRED SKILLS from THIS specific job, not the profile stack. If the job needs Laravel + PHP, say that. Never write Node.js when the job asks for PHP/Laravel.'],
  [/design|illustration|video|animation|photo|audio|3d|architecture|\barts?\b/i,
    'Reference design-specific deliverables: file formats, tools (Figma, Illustrator, etc.), and the specific design type the client asked for. Match their visual language.'],
  [/writing|copywriting|editing|translation|language/i,
    'Reference the specific content type, tone, and audience from the job brief. Mention relevant niches or industries if shown in portfolio.'],
  [/marketing|brand strategy|lead generation|telemarketing/i,
    'Reference specific marketing channels, platforms, or metrics the client mentioned. Show familiarity with their industry and growth goals.'],
  [/assistance|data entry|project management|customer service|community|market research/i,
    'Reference the specific tools, workflows, or tasks from the brief. Emphasise reliability, organisation, and communication style.']
];
const fieldAdvice = (who: Applicant) => FIELDS.find(([field]) => who.categories.some((c) => field.test(c)))?.[1]
  ?? "In the body, reference the specific deliverables and requirements from THIS job, not general background.";

// ── Things to notice in the job ──────────────────────────────────────────
const ASKS: [string, RegExp][] = [
  ['AVAILABILITY', /can you start (today|immediately|right away|asap|this week)|when can you start|are you available/i],
  ['TIMELINE', /what.{0,20}(timeline|estimate|time frame|delivery|turnaround)|how (long|much time|many (hours|days|weeks))/i],
  ['PRICE', /what.{0,20}(cost|rate|price|budget|charge)|how much.{0,30}(cost|charge|rate)|(your estimated price|estimated cost|your price)/i],
  ['EXPERIENCE', /have you (done|built|worked on|shipped).{0,40}before|do you have experience with/i],
  ['EXAMPLES', /send.{0,20}examples/i]
];
/** "Start your proposal with the word banana": a check that a person read the job. */
const KEYWORD = /(?:include|use|say|type|write|add|put|mention|start|begin)\b[^.\n]{0,40}?(?:\b(?:word|phrase|code)\s+["'“‘]?|["“])([a-z][a-z0-9-]{2,19})\b/i;
const ONGOING = /more than 6 months|ongoing|long.?term|full.?time|part.?time|permanent|recurring|retainer/i;
const DESIGN = /\bfigma\s+(design|file|prototype)\b|\bui.?ux\s+design\b|\bweb\s+design\b|\bgraphic\s+design\b|\bwireframe\b|\bhigh.?fidelity\b|\bux\s+research\b|\bdesign\s+system\b/i;
const everything = (job: JobPost) => `${job.title} ${job.description} ${job.skills}`;

/** How to write the line with the price and the time. The numbers are worked out here, never by the AI. */
function scopeRule(job: JobPost, who: Applicant, style: LetterStyle): string {
  if (style.price === 'none') return 'SCOPE LINE: none. The sender chose to leave the price out. Do not mention a price, a rate, a budget or a timeline. DO NOT use {{PRICE}} or {{TIMELINE}}.';
  if (style.price === 'other' && style.priceText) return `SCOPE LINE: the sender set the price. Say exactly "${style.priceText}" and what it covers. DO NOT calculate another price. DO NOT use {{PRICE}} or {{TIMELINE}}.`;
  if (job.fixed) {
    return `SCOPE LINE — FIXED PRICE JOB:
${job.budgetAmount
    ? `Client's stated fixed budget: $${job.budgetAmount}. Write scope as: "$${job.budgetAmount} fixed. Covers [what is included]."`
    : 'Budget not specified. Write scope as: "Fixed price, happy to quote after a quick call to confirm scope."'}
DO NOT calculate hourly rate × hours. DO NOT use {{PRICE}} or {{TIMELINE}} placeholders.
DO NOT quote an ongoing hourly rate for a fixed price job.`;
  }
  if (!who.rate) return 'No rate set in the profile. Invite them to discuss pricing on the call. Do not invent a number.';
  if (ONGOING.test(`${everything(job)} ${job.budget}`)) {
    return `SCOPE LINE — ONGOING ROLE:
This is a long-term ongoing position, not a fixed project.
Write scope as: "${who.rateText}, ${who.agency ? 'available with dedicated team capacity as needed' : 'available daily / X days per week as needed'}."
DO NOT write "estimated X weeks" or "X-Y months": there is no fixed endpoint.
DO NOT use {{PRICE}} or {{TIMELINE}} placeholders.`;
  }
  return `SCOPE LINE — MANDATORY PLACEHOLDER RULE:
Rate: ${who.rateText}
Write the scope line as: "${job.hourly ? `${who.rateText}, estimated {{TIMELINE}} based on scope.` : '{{PRICE}} fixed, {{TIMELINE}}. Covers [what is included].'}"
In META, write your scope hour estimate:
  HOURS: [range like "400-600" or "1200-1500"]
The server works out the price and the timeline from HOURS and fills in the placeholders.
- NEVER write a calculated total price in the letter — only {{PRICE}}
- NEVER write a timeline in the letter — only {{TIMELINE}}
- NEVER state the price in the hook AND the scope line — scope line only`;
}

function projectsFor(job: JobPost, who: Applicant) {
  const design = DESIGN.test(everything(job));
  return who.projects.slice(0, 10).map((p) => (!design && /figma\.com/i.test(p.url) ? { ...p, url: '' } : p));
}

function badge(who: Applicant, style: LetterStyle): string {
  return [who.jss && `**${who.jss}% JSS**`, who.tier && `**${who.tier}**`, style.earned && who.earnings && `${who.earnings} earned`, who.location].filter(Boolean).join(' · ');
}

/** The person sends this under their own name, so nothing in it may be made up. Goes last, so it wins. */
const HONEST = `
${RULE}
ONLY TRUE CLAIMS — THIS BEATS EVERY RULE ABOVE
${RULE}
A real client will hold the sender to every word, in the letter and in the answers.
- Past work, skills, daily tools, numbers and results: only what the profile and portfolio above say. If it isn't written there, it didn't happen.
- Never add a problem, a cause or a technique to a past project that its description doesn't mention. Say what you WOULD do for this job instead: "I'd use...", never "I used...".
- If the job needs something the profile doesn't show, don't claim it. Connect the closest real work, and put the gap in TIP1 so the sender can decide.
- A client's words: copied exactly from WHAT PAST CLIENTS SAID, or none at all. Never write a quote yourself, and never change one.
- Never leave a blank for the sender to fill in, like "[X weeks]". If you don't know something, leave it out and say so in TIP1.
- Never promise the full scope when the budget or the deadline clearly can't cover it. Say what fits.`;

const system = (who: Applicant, style: LetterStyle) =>
  (who.agency ? LETTER_AGENCY : LETTER_FREELANCER).replace('WORD_LIMIT_PLACEHOLDER', wordsFor(style)) + HONEST;

function describe(job: JobPost, who: Applicant, style: LetterStyle): string {
  const asked = ASKS.flatMap(([type, pattern]) => { const m = pattern.exec(job.description); return m ? [`- [${type}] "${m[0]}"`] : []; });
  const keyword = KEYWORD.exec(job.description)?.[1];
  const matching = who.skills.filter((s) => mentions(everything(job), s));
  const projects = projectsFor(job, who);
  return [
    section('JOB TO WRITE FOR',
      `JOB TITLE: ${job.title}`,
      `JOB DESCRIPTION:\n${job.description.slice(0, 4000)}`,
      `REQUIRED SKILLS: ${job.skills || 'not listed'}`,
      `BUDGET/RATE: ${job.budget || 'not specified'}`,
      `PRICING TYPE: ${job.hourly ? 'HOURLY' : job.fixed ? 'FIXED' : 'UNKNOWN'}`,
      `CLIENT LOCATION: ${job.location || 'unknown'}`,
      `CLIENT NAME: ${job.clientName || 'not found — use "Hi,"'}`,
      `CLIENT REVIEWS (key signals):\n${job.reviews.slice(0, 300) || 'no reviews'}`,
      asked.length > 0 && `QUESTIONS CLIENT ASKED INSIDE THE JOB DESCRIPTION (answer them in the letter):\n${asked.join('\n')}`,
      keyword ? `SCREENING KEYWORD: ${keyword} — include this exact word ONCE. If the client wants the proposal to start with it, put it alone on the first line, then the greeting on the next line as usual` : 'SCREENING KEYWORD: none'),
    section(who.agency ? 'AGENCY PROFILE' : 'FREELANCER PROFILE',
      `Name: ${who.name}`,
      `Sign-off: ${who.signOff}`,
      `Specialties: ${who.categories.join(', ') || 'not set'}`,
      `${who.agency ? 'Summary/tagline' : 'Title/Role'}: ${who.headline || 'not set'}`,
      `${who.agency ? 'Description' : 'Bio'}: ${who.about || 'not set'}`,
      `JSS: ${who.jss ? `${who.jss}%` : 'not set'}`,
      `Tier: ${who.tier || 'not set'}`,
      `Location: ${who.location || 'not set'}`,
      `Rate: ${who.rateText || 'not set'}`,
      who.availability && `Availability: ${who.availability}`,
      who.agency && (who.team ? `Visible team roster: ${who.team}` : 'Team roster not detailed on profile'),
      `Skills matching this job: ${(matching.length ? matching.slice(0, 6) : who.skills.slice(0, 4)).join(', ')}`),
    section('PORTFOLIO — CHOOSE THE 2 MOST RELEVANT',
      'For each project you choose, explain HOW it is the same situation as this job. Show the match — do not just list it.',
      projects.map((p, i) => [`${i + 1}. ${p.name || 'Project'}`, p.url ? `   URL: ${p.url}` : '   URL: none — skip this project in letter',
        p.description && `   Desc: ${p.description.slice(0, 300)}`, p.skills && `   Skills: ${p.skills}`, p.role && `   Role: ${p.role}`].filter(Boolean).join('\n')).join('\n\n') || 'none provided',
      `BADGE LINE (end of letter):\n${(style.badge && badge(who, style)) || '(none: just end with the sign-off)'}`),
    who.quotes.length > 0 && section('WHAT PAST CLIENTS SAID — OPTIONAL PROOF',
      'Quote at most ONE, and only when it answers a worry this client has, like a developer who went quiet, poor quality or missed dates. Copy 4 to 15 words in a row exactly, stopping where the thought is complete, inside "double quotes", and introduce them plainly: A past client wrote: "...". It takes the place of a body sentence, so the letter gets no longer. If none fits, quote nothing.',
      who.quotes.map((q) => `- "${q.text}"${q.job ? ` (job: ${q.job})` : ''}`).join('\n')),
    who.past.length > 0 && section('PAST JOBS — OPTIONAL PROOF',
      'Mention at most ONE, and only when that work is close to this job and no project shows it better. Use the company name as written, and say only what is written here.',
      who.past.map((p) => `- ${p.title}, ${p.company}${p.when ? ` (${p.when})` : ''}${p.about ? `: ${p.about.replace(/\s+/g, ' ')}` : ''}`).join('\n'))
  ].filter(Boolean).join('\n\n');
}

/** The client's own wishes, checked against the finished letter. */
const askLines = (asks: string[]) => `In META add ${asks.length ? 'these lines, with the same words' : 'up to 4 lines for what this client most wants to see in a proposal, 2 to 4 plain words each'}, and judge strictly whether your letter covers each one:
${(asks.length ? asks : ['[what they want]', '[what they want]']).map((ask, i) => `ASK${i + 1}: ${ask} | yes or no`).join('\n')}`;

function forNew(job: JobPost, who: Applicant, style: LetterStyle, questions: string[]): string {
  const live = projectsFor(job, who).some((p) => p.url), developer = fieldAdvice(who) === FIELDS[0]![1];
  const opening = OPENINGS[style.open], parts = ['Hook', 'Problem-Solution', 'Approach', 'Body (1-2 sentences max)', 'Portfolio (no heading, no dash)', style.price !== 'none' && 'Scope', style.ask && 'Question', style.call && 'CTA', style.badge && 'Badge', 'Name'];
  return [
    describe(job, who, style),
    questions.length > 0 && section('SCREENING QUESTIONS', 'Answer each one in ===ANSWERS===, numbered to match. 2-3 sentences each.', questions.map((q, i) => `[${i + 1}] ${q}`).join('\n')),
    section('INSTRUCTIONS',
      !live && (developer || who.agency
        ? '0. PORTFOLIO WARNING: No portfolio URLs available. Skip the portfolio section entirely — write nothing. Use Hook 7, 4, or 5 instead of Hook 1 or 6 which require live proof.'
        : '0. PORTFOLIO NOTE: No portfolio URLs available — do NOT create a portfolio section with links. You MAY mention past client types or project names naturally in the body if the portfolio data shows real clients. Do NOT use Hook 1 (PROOF) or Hook 6 (NUMBERS) — use Hook 7, 4 or 5 instead.'),
      opening
        ? `1. The sender chose the opening: use HOOK ${opening}, aimed at this client's main fear, desire or pain.`
        : "1. Read the job carefully. Identify the client's primary fear, desire, or pain. Choose the hook that speaks directly to it.",
      `2. ${parts.filter(Boolean).join(' → ')}. The sender chose these parts: leave out any part not listed here, even where the rules above call it mandatory.`,
      '3. Portfolio: bold name, explain HOW it matches their specific need, URL alone on the next line.',
      style.ask ? '4. Ask ONE short specific question about their job near the end.' : '4. Do not ask a question.',
      '5. No emojis anywhere.',
      `6. ${fieldAdvice(who)}`,
      `7. ${scopeRule(job, who, style)}`,
      `8. Tone. ${TONES[style.tone] ?? TONES.professional}`,
      `9. ${lengthRule(style)}`,
      who.agency && '10. Stay in "we"/"our team" voice throughout — never "I"/"my".',
      style.must.length > 0 && (style.only
        ? `The sender picked the proof: show ${style.must.join(' and ')} and no other project, whatever the rules above say. The rest of the portfolio is only there so you know what they have really done.`
        : `Always include ${style.must.join(' and ')}.`),
      style.weekly && '11. Promise a short written update every week, in one sentence.',
      style.note && `12. The sender wants the letter to say this. Work it in naturally: "${style.note}"`,
      'TIP1 is for the sender, in plain words and at most 35 words: the one gap or risk in this letter they should know before sending it.',
      askLines([]),
      'Write the letter now.')
  ].filter(Boolean).join('\n\n');
}

const forChange = (job: JobPost, who: Applicant, style: LetterStyle, letter: string, request: string, asks: string[]) => [
  describe(job, who, style),
  section('REFINEMENT MODE',
    `CURRENT LETTER:\n${letter}`,
    `USER REQUEST: ${request}`,
    'REFINEMENT RULES:',
    '- Make ONLY the specific change requested.',
    '- If they name a portfolio project, find it above and swap it in.',
    '- Keep hook, badge, sign-off, prices, structure identical unless asked to change.',
    '- If "shorter" — cut body, not hook or badge.',
    '- Leave ===ANSWERS=== empty.',
    '- Return the COMPLETE modified letter in ===LETTER===.',
    asks.length > 0 && askLines(asks))
].join('\n\n');

// ── Reading the reply ────────────────────────────────────────────────────
function part(reply: string, tag: string): string {
  const start = reply.indexOf(`===${tag}===`);
  if (start < 0) return '';
  const from = start + tag.length + 6, end = reply.indexOf('===END===', from);
  return reply.slice(from, end < 0 ? undefined : end).trim();
}

/** "[1] ..." blocks, so an answer may have several paragraphs and still go in the right box. */
export function readAnswers(block: string, count: number): string[] {
  const answers = Array<string>(count).fill('');
  for (const m of block.matchAll(/^\[(\d+)\][ \t]*([\s\S]*?)(?=^\[\d+\]|$(?![\s\S]))/gm)) if (Number(m[1]) <= count) answers[Number(m[1]) - 1] = m[2]!.trim();
  return answers;
}

const SANS = { A: 0x1d5d4, a: 0x1d5ee, 0: 0x1d7ec } as const;
/** Upwork has no bold, so **word** becomes bold letters from Unicode. Links are left alone. */
export const bold = (s: string) => s.replace(/\*\*([^*\n]+)\*\*/g, (_, words: string) => /https?:\/\//i.test(words) ? words : words.replace(/[A-Za-z0-9]/g, (c) => {
  const base = c >= 'a' ? 'a' : c >= 'A' ? 'A' : '0';
  return String.fromCodePoint(SANS[base] + c.charCodeAt(0) - base.charCodeAt(0));
}));

const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`;
const range = (low: number, high: number, unit: string) => (low === high ? plural(low, unit) : `${low}-${plural(high, unit)}`);
/** The price and time for an estimate in hours, rounded the way a person would. */
export function quote(hours: string, rate: number): { price: string; time: string } | null {
  const m = /(\d[\d,]*)(?:\s*(?:-|–|to)\s*(\d[\d,]*))?/.exec(hours);
  if (!m || !rate) return null;
  const from = Number(m[1]!.replace(/,/g, '')), low = Math.max(1, from), high = Math.max(low, Number((m[2] ?? m[1]!).replace(/,/g, '')));
  const money = (h: number) => { const n = h * rate, step = n >= 5000 ? 500 : n >= 1000 ? 100 : 10; return Math.max(step, Math.round(n / step) * step); };
  const dollars = (n: number) => `$${n.toLocaleString('en-US')}`;
  const weeks = [low, high].map((h) => Math.ceil(h / 40)) as [number, number];
  return {
    price: money(low) === money(high) ? dollars(money(low)) : `${dollars(money(low))}-${dollars(money(high))}`,
    time: high <= 30 ? range(Math.ceil(low / 8), Math.ceil(high / 8), 'day')
      : weeks[1] <= 10 ? range(weeks[0], weeks[1], 'week')
      : range(Math.max(1, Math.floor(weeks[0] / 4.3)), Math.ceil(weeks[1] / 4.3), 'month')
  };
}

/** Fill in the numbers and remove what gives AI writing away, without touching links. */
export function polish(raw: string, hours: string, rate: number): string {
  const numbers = quote(hours, rate);
  let letter = raw
    .replace(/\{\{PRICE\}\}/g, () => numbers?.price ?? '')
    .replace(/\{\{TIMELINE\}\}/g, () => numbers?.time ?? '');
  if (raw.includes('{{') && !numbers) {
    // No usable estimate: better no scope line than one with holes in it.
    const holes = raw.split('\n').map((line) => line.includes('{{'));
    letter = letter.split('\n').filter((_, i) => !holes[i]).join('\n');
  }
  const plain = letter
    // A sentence with a blank in it, like "Timeline: [X weeks].", never reaches the client.
    .replace(/[^.!?\n]*\[(?:x|your|their|client|name|number|date|insert)\b[^\]\n]*\][^.!?\n]*[.!?]?/gi, '')
    .replace(/^[ \t]*—[ \t]*/gm, '')
    .replace(/[ \t]*—[ \t]*(https?:|\S)?/g, (_, next = '') => (next ? `. ${next.length > 1 ? next : next.toUpperCase()}` : ''));
  return bold(plain).replace(/\n{3,}/g, '\n\n').trim();
}

const plainWords = (s: string) => ` ${s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
/**
 * A quote has to be something somebody really wrote. `sources` are the client's reviews and the
 * texts the letter may repeat; a sentence quoting anything else is taken out.
 */
export function trueQuotes(letter: string, sources: string[]): string {
  const known = sources.map(plainWords);
  const real = (quoted: string) => quoted.split(/\.{3}|…/).map(plainWords).filter((s) => s.trim()).every((s) => known.some((k) => k.includes(s)));
  return letter.split('\n').map((line) => {
    let out = line;
    for (const m of line.matchAll(/["“]([^"”]+)["”]/g)) {
      if (m[1]!.trim().split(/\s+/).length < 4 || real(m[1]!)) continue;
      const at = out.indexOf(m[0]);
      if (at < 0) continue;
      const before = out.slice(0, at), after = out.slice(at + m[0].length), start = Math.max(...[...before.matchAll(/[.!?]["”]?\s+/g)].map((s) => s.index + s[0].length), 0);
      const end = /[.!?]\s*$/.test(m[1]!) && !/^\s*[,;:a-z]/.test(after) ? 0 : /^[^.!?]*[.!?]?/.exec(after)![0].length;
      out = `${before.slice(0, start)}${after.slice(end)}`.replace(/ {2,}/g, ' ').trim();
    }
    return out;
  }).join('\n').replace(/\n{3,}/g, '\n\n');
}
/** Everything a letter may quote: reviews, the job post, and what the sender wrote. */
const quotable = (job: JobPost, who: Applicant, style: LetterStyle, ...more: string[]) =>
  [...who.quotes.map((q) => q.text), job.title, job.description, who.headline, who.about, ...who.projects.flatMap((p) => [p.name, p.description]), style.note, style.priceText, ...more];

function readAsks(meta: string): Ask[] {
  return [...meta.matchAll(/^ASK\d+:[ \t]*(.+?)[ \t]*\|[ \t]*(yes|no)\b/gim)].slice(0, 4).map((m) => ({ text: m[1]!.replace(/[[\]*"]/g, '').slice(0, 60), covered: m[2]!.toLowerCase() === 'yes' }));
}

/** A blank line between paragraphs. A link stays under its project, and the name under the badges. */
function spaced(letter: string): string {
  if ((letter.match(/\n\n/g) ?? []).length > 2) return letter;
  const lines = letter.split('\n').map((l) => l.trim()).filter(Boolean);
  return lines.map((line, i) => (i === 0 ? line : `${/^https?:/.test(line) || (i === lines.length - 1 && lines[i - 1]!.includes(' · ')) ? '\n' : '\n\n'}${line}`)).join('');
}

function read(reply: string, who: Applicant, count: number, sources: string[]): Letter {
  const raw = trueQuotes(part(reply, 'LETTER'), sources), meta = part(reply, 'META');
  if (!raw) throw new AiFailed('AI_FAILED', 'no letter in the reply');
  const field = (name: string) => new RegExp(`^${name}:[ \\t]*(.+)$`, 'im').exec(meta)?.[1]?.trim() ?? '';
  const hours = field('HOURS');
  return {
    letter: spaced(polish(raw, hours, who.rate)),
    answers: readAnswers(part(reply, 'ANSWERS'), count).map((a) => polish(trueQuotes(a, sources), hours, who.rate)),
    tips: ['TIP1', 'TIP2', 'TIP3'].map(field).filter(Boolean),
    hook: field('HOOK'), clientName: field('CLIENT'), asks: readAsks(meta)
  };
}

// ── The client's first name ──────────────────────────────────────────────
const NOT_NAMES = new Set(('this that the and for our but all has with your they have from will been when more also just than into over what which their would there could other these those some such even were well then only time like each need want work same know here where most down made both very said high real name call back good days team none great nice dear hello sure glad hope best much many next last first client owner').split(' '));
export const isName = (name: string) => /^\p{Lu}\p{Ll}{1,20}$/u.test(name) && !NOT_NAMES.has(name.toLowerCase());

async function clientName(env: Env, job: JobPost, signal?: AbortSignal): Promise<string> {
  if (isName(job.clientName)) return job.clientName;
  if (job.reviews.length < 20) return '';
  const answer = await askForText({
    env, job: 'name', signal, maxTokens: 2000,
    system: 'You extract first names only. Reply with a single word (the first name) or the word "none". Never explain. Never use punctuation.',
    user: `Find the CLIENT's first name from these Upwork reviews.

Freelancers write reviews about the client. Look for patterns like:
- "John is an exceptional client to work with"
- "Working with Sarah was amazing"
- "Thanks to Michael for the clear requirements"

Text to search:
CLIENT HISTORY/REVIEWS:
${job.reviews.slice(0, 800)}

JOB DESCRIPTION:
${job.description.slice(0, 300)}

Rules:
- Return ONLY the client's first name (one word, a real proper noun name like John, Sarah, Mike)
- Do NOT return freelancer names (names after "To freelancer:" are freelancers, not the client)
- Do NOT return pronouns, articles, or common words
- If no real client first name found, reply: none`
  }).catch(() => ''); // a letter without the name is still a good letter
  return isName(answer.trim()) ? answer.trim() : '';
}

// ── The two things people can do ─────────────────────────────────────────
export async function writeLetter(env: Env, job: JobPost, who: Applicant, style: LetterStyle, questions: string[], signal?: AbortSignal): Promise<Letter> {
  const named = { ...job, clientName: await clientName(env, job, signal) };
  const reply = await askForText({ env, job: 'letter', signal, maxTokens: 12_000, system: system(who, style), user: forNew(named, who, style, questions) });
  const letter = read(reply, who, questions.length, quotable(named, who, style, ...questions));
  if (!who.projects.some((p) => p.url)) {
    letter.tips[1] = 'Add live links to your portfolio items. Snag AI picks the 2 that fit each job best and explains how they match, which makes every letter stronger.';
  }
  return letter;
}

export async function changeLetter(env: Env, job: JobPost, who: Applicant, style: LetterStyle, current: string, request: string, asks: string[], signal?: AbortSignal): Promise<Pick<Letter, 'letter' | 'asks'>> {
  // The letter already greets the client, so their name doesn't have to be found again.
  const greeted = /^(?:hi|hello|hey|dear)\s+(\p{L}+)/imu.exec(current)?.[1] ?? '';
  const named = { ...job, clientName: isName(greeted) ? greeted : job.clientName };
  const reply = await askForText({ env, job: 'letter', signal, maxTokens: 12_000, system: system(who, style), user: forChange(named, who, style, current, request, asks) });
  const { letter, asks: judged } = read(reply, who, 0, quotable(named, who, style, current, request));
  return { letter, asks: judged };
}
