// Cover letters: a new one (with answers to the client's screening questions), and changes to one.
import type { Env } from '../env';
import { AiFailed, askForText } from './claude';
import { mentions, type Applicant, type JobPost } from './input';
import { LETTER_AGENCY } from './prompts/letter-agency';
import { LETTER_FREELANCER } from './prompts/letter-freelancer';

export interface LetterStyle { length: string; tone: string }
export interface Letter { letter: string; answers: string[]; tips: string[]; hook: string; clientName: string }

const RULE = '━'.repeat(40);
const section = (title: string, ...lines: (string | false | undefined)[]) => [RULE, title, RULE, ...lines.filter(Boolean)].join('\n');
const WORDS: Record<string, string> = { short: '80-110', long: '150-180' };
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
  [/design|illustration|video|animation|photo|audio|3d|architecture|art\b/i,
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
function scopeRule(job: JobPost, who: Applicant): string {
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

function badge(who: Applicant): string {
  return [who.jss && `**${who.jss}% JSS**`, who.tier && `**${who.tier}**`, who.location].filter(Boolean).join(' · ');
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
- Never promise the full scope when the budget or the deadline clearly can't cover it. Say what fits.`;

const system = (who: Applicant, style: LetterStyle) =>
  (who.agency ? LETTER_AGENCY : LETTER_FREELANCER).replace('WORD_LIMIT_PLACEHOLDER', WORDS[style.length] ?? '120-155') + HONEST;

function describe(job: JobPost, who: Applicant): string {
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
      `BADGE LINE (end of letter):\n${badge(who) || '(no badge data — just end with the sign-off)'}`)
  ].join('\n\n');
}

function forNew(job: JobPost, who: Applicant, style: LetterStyle, questions: string[]): string {
  const live = projectsFor(job, who).some((p) => p.url), developer = fieldAdvice(who) === FIELDS[0]![1];
  return [
    describe(job, who),
    questions.length > 0 && section('SCREENING QUESTIONS', 'Answer each one in ===ANSWERS===, numbered to match. 2-3 sentences each.', questions.map((q, i) => `[${i + 1}] ${q}`).join('\n')),
    section('INSTRUCTIONS',
      !live && (developer || who.agency
        ? '0. PORTFOLIO WARNING: No portfolio URLs available. Skip the portfolio section entirely — write nothing. Use Hook 7, 4, or 5 instead of Hook 1 or 6 which require live proof.'
        : '0. PORTFOLIO NOTE: No portfolio URLs available — do NOT create a portfolio section with links. You MAY mention past client types or project names naturally in the body if the portfolio data shows real clients. Do NOT use Hook 1 (PROOF) or Hook 6 (NUMBERS) — use Hook 7, 4 or 5 instead.'),
      "1. Read the job carefully. Identify the client's primary fear, desire, or pain. Choose the hook that speaks directly to it.",
      '2. Hook → Problem-Solution → Approach → Body (1-2 sentences max) → Portfolio (no heading, no dash) → Scope → Question → CTA → Badge → Name.',
      '3. Portfolio: bold name, explain HOW it matches their specific need, URL alone on the next line.',
      '4. After scope, ask ONE short specific question about their job before the CTA.',
      '5. No emojis anywhere.',
      `6. ${fieldAdvice(who)}`,
      `7. ${scopeRule(job, who)}`,
      `8. Tone. ${TONES[style.tone] ?? TONES.professional}`,
      `9. Keep the total letter within ${WORDS[style.length] ?? '120-155'} words. Max 2 short body sentences.`,
      who.agency && '10. Stay in "we"/"our team" voice throughout — never "I"/"my".',
      'Write the letter now.')
  ].filter(Boolean).join('\n\n');
}

const forChange = (job: JobPost, who: Applicant, letter: string, request: string) => [
  describe(job, who),
  section('REFINEMENT MODE',
    `CURRENT LETTER:\n${letter}`,
    `USER REQUEST: ${request}`,
    'REFINEMENT RULES:',
    '- Make ONLY the specific change requested.',
    '- If they name a portfolio project, find it above and swap it in.',
    '- Keep hook, badge, sign-off, prices, structure identical unless asked to change.',
    '- If "shorter" — cut body, not hook or badge.',
    '- Leave ===ANSWERS=== empty.',
    '- Return the COMPLETE modified letter in ===LETTER===.')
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
    .replace(/^[ \t]*—[ \t]*/gm, '')
    .replace(/[ \t]*—[ \t]*(https?:|\S)?/g, (_, next = '') => (next ? `. ${next.length > 1 ? next : next.toUpperCase()}` : ''));
  return bold(plain).replace(/\n{3,}/g, '\n\n').trim();
}

function read(reply: string, who: Applicant, count: number): Letter {
  const raw = part(reply, 'LETTER'), meta = part(reply, 'META');
  if (!raw) throw new AiFailed('AI_FAILED', 'no letter in the reply');
  const field = (name: string) => new RegExp(`^${name}:[ \\t]*(.+)$`, 'im').exec(meta)?.[1]?.trim() ?? '';
  const hours = field('HOURS');
  return {
    letter: polish(raw, hours, who.rate),
    answers: readAnswers(part(reply, 'ANSWERS'), count).map((a) => polish(a, hours, who.rate)),
    tips: ['TIP1', 'TIP2', 'TIP3'].map(field).filter(Boolean),
    hook: field('HOOK'), clientName: field('CLIENT')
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
  const letter = read(reply, who, questions.length);
  if (!who.projects.some((p) => p.url)) {
    letter.tips[1] = 'Add live links to your portfolio items. Snag AI picks the 2 that fit each job best and explains how they match, which makes every letter stronger.';
  }
  return letter;
}

export async function changeLetter(env: Env, job: JobPost, who: Applicant, style: LetterStyle, current: string, request: string, signal?: AbortSignal): Promise<string> {
  // The letter already greets the client, so their name doesn't have to be found again.
  const greeted = /^(?:hi|hello|hey|dear)\s+(\p{L}+)/imu.exec(current)?.[1] ?? '';
  const named = { ...job, clientName: isName(greeted) ? greeted : job.clientName };
  const reply = await askForText({ env, job: 'letter', signal, maxTokens: 12_000, system: system(who, style), user: forChange(named, who, current, request) });
  return read(reply, who, 0).letter;
}
