// Cover letters: a new one (with answers to the client's screening questions), and changes to one.
import type { Env } from '../env';
import { AiFailed, askForText } from './claude';
import { mentions, number, type Applicant, type JobPost } from './input';
import { conditions, missingTools, requests, signature, wantsBadge, wantsFixedPrice, wantsPrice, wantsTime, wantsTotal, wantsWork, without } from './letter-asks';
import { mend, noYes, problems, unasked, type Problem } from './letter-checks';
import { isShort, lookBack, rateHow, shapeFor, shapeLines, type Earlier } from './letter-shape';
import { fitOf, filled, fullLinks, keepWords, leftovers, likeMe, likeTheirs, mixedUp, unlike, type Fit, type Own } from './my-way';
import { LETTER_AGENCY, LETTER_FREELANCER, OWN_KEEP, OWN_LIKE } from './prompts/letter';

/** What the sender chose in the extension. Anything left out keeps the usual way of writing. */
export interface LetterStyle {
  tone: string;
  price: 'rate' | 'other' | 'none'; priceText: string;
  /** Hours a week the sender works, for the timeline. */
  week: number;
  /** End by asking when the client is free, instead of with a question about the project. */
  free: boolean;
  weekly: boolean;
  /** Something the letter must say, in the sender's own words. */
  note: string;
  /** Names of portfolio projects that have to be in the letter; with `only`, no others may be used as proof. */
  must: string[]; only: boolean;
  /** Their last letters for other jobs, newest first. */
  earlier: Earlier[];
  /** Their own letter, when this one follows it instead of our rules. */
  own?: Own | null;
}
/** Something the client asked for, and whether the letter covers it. */
export interface Ask { text: string; covered: boolean }
export interface Letter { /** Written after the sender's own letter: how close it came, and for "keep" the words in each gap. */ way?: 'mine'; fit?: Fit[]; fills?: { at: number; text: string }[]; /** How the letter is built, so the next one can be built differently. */ shape?: string; letter: string; answers: string[]; tips: string[]; clientName: string; asks: Ask[]; /** What only the sender can check or add before sending it. */ notes?: string[]; /** What is still not right after a second try, for the sender to look at. */ warnings: string[] }


const RULE = '━'.repeat(40);
const section = (title: string, ...lines: (string | false | undefined)[]) => [RULE, title, RULE, ...lines.filter(Boolean)].join('\n');
const TONES: Record<string, string> = {
  professional: 'Professional: confident and polished.',
  friendly: 'Friendly: warm and approachable, like writing to someone you already like.',
  direct: 'Direct: results first, short sentences, no small talk.',
  enthusiastic: 'Enthusiastic: energetic and bold, clearly excited about this job. Still no exclamation marks in a row.'
};

// ── What kind of work it is ──────────────────────────────────────────────
const FIELDS: [RegExp, string][] = [
  [/development|devops|software|database|\bai\b|machine learning|data (analysis|extraction|mining)|qa testing|scripts|blockchain|security|network|scrum/i,
    'Name one of the tools THIS job asks for only where it says something about the work, never as a list. A skill they ask for is not a system they have: "Node.js" among the requirements does not mean there is "your Node.js API".'],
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
/** "Start your proposal with the word banana": a check that a person read the job. */
const KEYWORD = /(?:include|use|say|type|write|add|put|mention|start|begin)\b[^.\n]{0,40}?(?:\b(?:word|phrase|code)\s+["'“‘]?|["“])([a-z][a-z0-9-]{2,19})\b/i;
const asksOf = (job: JobPost) => job.asked ?? requests(job.description);
const examples = (job: JobPost) => wantsWork(asksOf(job), `${job.title}\n${job.description}`);
const ONGOING = /more than 6 months|ongoing|long.?term|full.?time|part.?time|permanent|recurring|retainer/i;
const DESIGN = /\bfigma\s+(design|file|prototype)\b|\bui.?ux\s+design\b|\bweb\s+design\b|\bgraphic\s+design\b|\bwireframe\b|\bhigh.?fidelity\b|\bux\s+research\b|\bdesign\s+system\b/i;
const everything = (job: JobPost) => `${job.title} ${job.description} ${job.skills}`;

/** Whether the letter itself has to name a price. When one of Upwork's own question fields asks, it belongs there. */
const priceAsked = (job: JobPost, questions: string[]) => wantsPrice(asksOf(job), wantsPrice(questions) ? '' : job.description);

/** How to write the line with the price and the time. The numbers are worked out here, never by the AI. */
function scopeRule(job: JobPost, who: Applicant, style: LetterStyle, shape: string, questions: string[]): string {
  if (style.price === 'none') return 'SCOPE LINE: none. The sender chose to leave the price out. Do not mention a price, a rate, a budget or a timeline. DO NOT use {{PRICE}} or {{TIMELINE}}.';
  if (style.price === 'other' && style.priceText) return `SCOPE LINE: the sender set the price. Say exactly "${style.priceText}" and what it covers. DO NOT calculate another price. DO NOT use {{PRICE}} or {{TIMELINE}}.`;
  if (!priceAsked(job, questions)) {
    const there = wantsPrice(questions);
    return `SCOPE LINE: none. The client doesn't ask for a price${there ? ' in the post' : ''}, so the letter says nothing about money: no rate, no price, no budget. Upwork shows them the rate anyway.${there ? ` One of the SCREENING QUESTIONS asks for it: say it there, once: ${who.rateText || 'the profile has no rate, so say so in TIP1'}.` : ''} DO NOT use {{PRICE}}.${wantsTime(asksOf(job))
      ? '\nThey do ask how long it takes: write {{TIMELINE}} there, or say whether the time they named is enough.' : ' DO NOT use {{TIMELINE}}.'}
In META, still write HOURS: your honest estimate, like "40-60".`;
  }
  const asked = asksOf(job), long = ONGOING.test(`${everything(job)} ${job.budget} ${job.timeline}`);
  if (job.fixed && job.budgetAmount && job.budgetAmount < Math.max(20, who.rate * 2)) { // under two hours of work
    return `SCOPE LINE — THE BUDGET IS A PLACEHOLDER: the post says $${job.budgetAmount}, which pays for less than two hours of work${who.rate ? ` at ${who.rateText}` : ''}. Clients often fill in a small number when they don't know the price yet.
- Say in one friendly sentence that you take the $${job.budgetAmount} as a placeholder and name a price once the scope is clear.
- Never offer any work for $${job.budgetAmount}, not even a first phase. PHASE stays no. DO NOT use {{PRICE}} or {{TIMELINE}}.`;
  }
  if (job.fixed) {
    return `SCOPE LINE — FIXED PRICE JOB:
${job.budgetAmount
    ? `The client's budget is $${job.budgetAmount}. First estimate the hours for the whole job honestly${who.rate ? `, at ${who.rateText}` : ''}.
- When the budget is in reach of that work, write: "$${job.budgetAmount} fixed for [what is included, named concretely]."
- When it is far below, less than about half: offer $${job.budgetAmount} as a paid first phase with one clear deliverable, and say the rest can follow after it. Set PHASE to yes. Leave the price of the whole job out of the letter: the sender gets it separately.
- Never say or suggest that the budget covers everything.`
    : 'No budget is given. Say in one sentence what you need to know to name a fixed price. Do not name a number.'}
DO NOT write a price worked out from hours. DO NOT use {{PRICE}} or {{TIMELINE}}.${wantsTime(asked) ? '\nThey ask how long it takes: say it for exactly what this letter offers, in days or weeks. When they named a target themselves, say whether that work fits in it. Never leave a gap in capitals for it.' : ''}`;
  }
  if (!who.rate) return 'SCOPE LINE: none. There is no rate in the profile, so leave the price out and say so in TIP1. Do not invent a number.';
  if (long && !wantsFixedPrice(asked)) {
    return `SCOPE LINE — ONGOING ROLE:
This is a long-term ongoing position, not a fixed project.
Say the rate, ${who.rateText}, ${rateHow(shape)}.${who.availability ? ` The sender is available like this: ${who.availability}.` : ''} Add availability only when the profile shows it.
DO NOT write "estimated X weeks" or "X-Y months": there is no fixed endpoint.
DO NOT use {{PRICE}} or {{TIMELINE}} placeholders.`;
  }
  // They pay by the hour and said themselves how long it takes: a number of weeks of our own only contradicts them.
  if (job.hourly && /month/i.test(job.timeline) && !wantsFixedPrice(asked) && !wantsTime(asked) && !wantsTotal(asked)) {
    return `SCOPE LINE — HOURLY, AND THE CLIENT SAID HOW LONG: ${job.timeline}.
Say the rate, ${who.rateText}, ${rateHow(shape)}. Leave out any number of weeks or a total. DO NOT use {{PRICE}} or {{TIMELINE}}.`;
  }
  const byHour = job.hourly && !wantsFixedPrice(asked);
  return `SCOPE LINE — MANDATORY PLACEHOLDER RULE:
Rate: ${who.rateText}
Write one plain sentence, like: "${byHour ? `${who.agency ? 'Our' : 'My'} rate is ${who.rateText}, and ${who.agency ? "we'd" : "I'd"} expect this to take {{TIMELINE}}.` : '{{PRICE}} fixed for [what is included, named concretely], in {{TIMELINE}}.'}"
In META, write your scope hour estimate:
  HOURS: [range like "40-60" or "400-600"]
The server works out the price and the timeline from HOURS and fills in the placeholders.
- NEVER write a calculated total price in the letter — only {{PRICE}}
- NEVER write a timeline in the letter — only {{TIMELINE}}
- State the price once, never in the opening. With numbered answers, only in the answer about the price${byHour ? '\n- Leave a total out, unless the client asks what it will cost altogether' : ''}${job.timeline ? `\n- The client expects ${job.timeline}. Keep HOURS in line with that, unless the work clearly needs something else` : ''}`;
}

function projectsFor(job: JobPost, who: Applicant) {
  const design = DESIGN.test(everything(job));
  return who.projects.slice(0, 10).map((p) => (!design && /figma\.com/i.test(p.url) ? { ...p, url: '' } : p));
}

const system = (who: Applicant) => (who.agency ? LETTER_AGENCY : LETTER_FREELANCER);

function describe(job: JobPost, who: Applicant): string {
  const asked = asksOf(job);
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
      `CLIENT NAME: ${job.clientName || 'not found, so greet with "Hi there,"'}`,
      `CLIENT REVIEWS (key signals):\n${job.reviews.slice(0, 300) || 'no reviews'}`,
      job.timeline && `HOW LONG, SAYS THE CLIENT: ${job.timeline}`,
      asked.length > 0 && `WHAT THE CLIENT ASKS FOR IN THE PROPOSAL. This decides whether they read on, so all of it has to be in the letter${asked.length > 1 ? `, as a numbered list with exactly these ${asked.length} points in this order` : ', every part of the sentence, in normal sentences'}:\n${asked.map((x, i) => `${asked.length > 1 ? `${i + 1}. ` : '- '}${x}`).join('\n')}`,
      wantsBadge(job.description) && `THE CLIENT MADE A BADGE OR SCORE A CONDITION: say in a few words that ${who.agency ? 'the agency' : 'the sender'} has it, but only what is true here: ${[who.tier, who.jss && `${who.jss}% Job Success`].filter(Boolean).join(', ') || 'nothing shown'}.`,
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
      who.earnings && `Earned on Upwork: ${who.earnings}`,
      `Rate: ${who.rateText || 'not set'}`,
      who.availability && `Availability: ${who.availability}`,
      who.agency && (who.team ? `Visible team roster: ${who.team}` : 'Team roster not detailed on profile'),
      `Skills matching this job: ${(matching.length ? matching.slice(0, 6) : who.skills.slice(0, 4)).join(', ')}`),
    section(examples(job) ? 'PORTFOLIO — THE CLIENT ASKED FOR EXAMPLES, SO USE THE 2 CLOSEST' : 'PORTFOLIO — USE ONLY THE 1 THAT COMES CLOSEST',
      'Closest means: does the thing this client needs, like live updates, payments or bookings. The same tools come second. Say what it has in common with this job, with a specific detail taken from the text here.',
      projects.map((p, i) => [`${i + 1}. ${p.name || 'Project'}`, p.url ? `   URL: ${p.url}` : '   URL: none. Only use it when it is clearly closer than every project with a link, and then by name, without a link',
        p.description && `   Desc: ${p.description.slice(0, 900)}`, p.hard && `   WHAT WAS HARD, in the sender's own words: ${p.hard}`, p.won && `   WHAT CHANGED FOR THE CLIENT, in the sender's own words: ${p.won}`, p.skills && `   Skills: ${p.skills}`, p.role && `   Role: ${p.role}`].filter(Boolean).join('\n')).join('\n\n') || 'none provided'),
    who.quotes.length > 0 && section('WHAT PAST CLIENTS SAID — OPTIONAL PROOF',
      'Quote at most ONE, and only when it answers a worry this client has, like a developer who went quiet, poor quality or missed dates. Copy 4 to 15 words in a row exactly, stopping where the thought is complete, inside "double quotes", and introduce them plainly: A past client wrote: "...". It takes the place of another sentence, so the letter gets no longer. If none fits, quote nothing.',
      who.quotes.map((q) => `- "${q.text}"${q.job ? ` (job: ${q.job})` : ''}`).join('\n')),
    who.past.length > 0 && section('PAST JOBS — OPTIONAL PROOF',
      'Mention at most ONE, and only when that work is close to this job and no project shows it better. Use the company name as written, and say only what is written here.',
      who.past.map((p) => `- ${p.title}, ${p.company}${p.when ? ` (${p.when})` : ''}${p.about ? `: ${p.about.replace(/\s+/g, ' ')}` : ''}`).join('\n'))
  ].filter(Boolean).join('\n\n');
}

/** The client's own wishes, checked against the finished letter. */
const askLines = (asks: string[], points = 0) => `In META add ${asks.length ? 'these lines, with the same words' : points > 1 ? `one line for each of the ${points} points the client asks for in the proposal, in 2 to 5 plain words each` : 'up to 4 lines for what this client most wants to see in a proposal, 2 to 4 plain words each'}, and judge strictly whether your letter covers each one:
${(asks.length ? asks : ['[what they want]', '[what they want]']).map((ask, i) => `ASK${i + 1}: ${ask} | yes or no`).join('\n')}`;

const screening = (questions: string[]) => questions.length > 0 && section('SCREENING QUESTIONS', `Answer each one in ===ANSWERS===, numbered to match. 2-3 sentences each, the way somebody talks. Many have two parts, like "which one, and why": answer both.
When a part asks for something personal the message doesn't show, like a time something went wrong, a reason for leaving or an opinion, never write around it as if it were answered. Write the part that is true and known, and add a line in META for the rest:
NEED: [number of the question] | [what the sender has to add, spoken to them, in 6 to 16 plain words, like "why you left that team"]
The client reads the answer, so it never says that something is missing. Dates next to each other are no reason: never say why somebody left or came unless the message says it. Why they want this job is no missing fact: answer that from the post and the sender's work.`, questions.map((q, i) => `[${i + 1}] ${q}`).join('\n'));

function forNew(job: JobPost, who: Applicant, style: LetterStyle, questions: string[], shape: string): string {
  const asked = asksOf(job).length, back = lookBack(style.earlier), terms = conditions(everything(job), who.agency), small = unasked(JSON.stringify([who.projects, who.about, who.past]), `${everything(job)} ${questions.join(' ')}`);
  return [
    describe(job, who),
    screening(questions),
    section('THIS LETTER',
      !projectsFor(job, who).some((p) => p.url) && '- No project has a link, so leave the proof line out.',
      ...shapeLines(shape, { asked, short: isShort(job, asked), free: style.free }),
      `- ${fieldAdvice(who)}`,
      `- TONE. ${TONES[style.tone] ?? TONES.professional}`,
      style.must.length > 0 && (style.only
        ? `- The sender picked the proof: show ${style.must.join(' and ')} and no other project, whatever the rules above say. The rest of the portfolio is only there so you know what they have really done.`
        : `- Always include ${style.must.join(' and ')}.`),
      style.weekly && '- Promise a short written update every week, in one sentence.',
      style.note && `- The sender wrote this line themselves and it is true. It has to be in the letter, in these words or very close: "${style.note}"`,
      back.length > 0 && `- THE SENDER'S LAST LETTERS, for other jobs, began and ended like this. Take no facts from them. Begin and end this one in another way, with other words:\n${back.join('\n')}`,
      terms.length > 0 && `- WHAT THE CLIENT MADE A CONDITION: ${terms.map((x) => x.say).join('; ')}. Say in one natural sentence that this is what the sender offers or is looking for. It is about the future, so it needs no proof. Never add a reason or a past that the message doesn't show.`,
      small.length > 0 && `- Don't name ${small.join(', ')}, in the letter or in the answers: this client never mentioned them. Say what they do instead, like "tests run before every release".`,
      '- EVERY SENTENCE ADDS SOMETHING NEW. The same idea never comes twice, not in other words either, and the answers to screening questions show another project than the letter when another one fits.',
      '- TIP1 has at most 35 words. It says something else than the NEED lines, and never names our labels or a skill the profile lacks: the sender hears about those separately.',
      `\n${scopeRule(job, who, style, shape, questions)}`,
      `\n${askLines([], asked)}`,
      '\nWrite the letter now.')
  ].filter(Boolean).join('\n\n');
}

/** The second try: the same job, the letter that failed, and what was wrong with it. Only what has to change is written again, which is much faster. */
const again = (reply: string, found: Problem[]) => section('YOUR LAST TRY DID NOT PASS THE CHECKS',
  `This is what you wrote:\n${reply}`,
  `\nFix exactly this:\n${found.map((p) => `- ${p.fix}`).join('\n')}`,
  '\nCopy every sentence that has nothing to do with these points word for word.',
  'Send back only what has to change. For the letter: ===LETTER=== with the complete letter, then ===META=== with only the ASK lines, judged again. For answers: ===ANSWERS=== with those answers, each complete and with its number. No NEED lines, no tips and no hours this time.');

/** The mended parts put back into the first reply, so its hours, tips and answers stay. */
export function merged(first: string, second: string): string {
  const letter = part(second, 'LETTER'), fixed = blocks(part(second, 'ANSWERS')), asks = letter ? part(second, 'META').match(/^ASK\d+:.*$/gim) : null;
  // Notes for the sender that slipped into an answer move to where they belong.
  const meta = [part(first, 'META'), ...[...numbered(part(first, 'ANSWERS')).matchAll(NEED)].map((m) => `NEED: ${m[1]} | ${m[2]}`)].join('\n').trim();
  if (!letter && !fixed.size) throw new AiFailed('AI_FAILED', 'nothing mended in the reply');
  const block = (tag: string, text: string) => `===${tag}===\n${text}\n===END===`;
  // Often only one answer comes back: the others stay as they were.
  const answers = [...new Map([...blocks(part(first, 'ANSWERS')), ...fixed])].filter(([, text]) => text).sort((a, b) => a[0] - b[0]).map(([n, text]) => `[${n}] ${text}`).join('\n');
  return [block('LETTER', letter || part(first, 'LETTER')), block('ANSWERS', answers),
    block('META', asks ? [meta.replace(/^ASK\d+:.*\n?/gim, '').trim(), ...asks].join('\n') : meta)].join('\n');
}

const forChange = (job: JobPost, who: Applicant, letter: string, request: string, asks: string[]) => [
  describe(job, who),
  section('REFINEMENT MODE',
    `CURRENT LETTER:\n${letter}`,
    `USER REQUEST: ${request}`,
    'REFINEMENT RULES:',
    '- Make ONLY the specific change requested.',
    '- If they name a portfolio project, find it above and swap it in.',
    '- Keep the opening, the sign-off, the prices and the order identical unless asked to change.',
    '- The length the sender asks for wins over 600 to 900 characters.',
    '- If "shorter": cut from the middle, not the opening.',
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

/** What only the sender can add: "NEED: 2 | why you left". It is for them, so it never stays in an answer. */
/** The same without its number, inside the answer it belongs to. */
const numbered = (answers: string) => answers.replace(/^\[(\d+)\][\s\S]*?(?=^\[\d+\]|$(?![\s\S]))/gm, (all, n: string) => all.replace(/\bNEED\b(?!:?[ \t]*\[?\d+\]?[ \t]*\|):?[ \t]*([^\n]{4,200})/g, `NEED: ${n} | $1`));
const NEED = /(?:^|[ \t]*)\bNEED:?[ \t]*\[?(\d+)\]?[ \t]*\|[ \t]*([^\n]{4,200})/gm;
/** "[1] ..." blocks by number, so an answer may have several paragraphs and still go in the right box. */
const blocks = (block: string) => new Map([...block.matchAll(/^\[(\d+)\][ \t]*([\s\S]*?)(?=^\[\d+\]|$(?![\s\S]))/gm)].map((m) => [Number(m[1]), m[2]!.replace(NEED, '').replace(/[ \t]*\bNEED\b:?[^\n]*/g, '').replace(/^[ \t]*(?:META|TIP\d?|ASK\d*):.*$/gm, '').trim()] as [number, string]));
export function readAnswers(block: string, count: number): string[] {
  const found = blocks(block);
  return Array.from({ length: count }, (_, i) => found.get(i + 1) ?? '');
}

const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`;
const range = (low: number, high: number, unit: string) => (low === high ? plural(low, unit) : `${low}-${plural(high, unit)}`);
/** The price and time for an estimate in hours, rounded the way a person would. `week` is how many hours a week they work. */
export function quote(hours: string, rate: number, week = 30): { price: string; time: string; low: number } | null {
  const m = /(\d[\d,]*)(?:\s*(?:-|–|to)\s*(\d[\d,]*))?/.exec(hours);
  if (!m || !rate) return null;
  const from = Number(m[1]!.replace(/,/g, '')), low = Math.max(1, from), high = Math.max(low, Number((m[2] ?? m[1]!).replace(/,/g, '')));
  const money = (h: number) => { const n = h * rate, step = n < 1000 ? 50 : n <= 5000 ? 100 : 250; return Math.max(step, Math.round(n / step) * step); };
  const dollars = (n: number) => `$${n.toLocaleString('en-US')}`;
  const weeks = [low, high].map((h) => Math.ceil(h / week)) as [number, number], day = week / 5;
  return {
    low: money(low),
    price: money(low) === money(high) ? dollars(money(low)) : `${dollars(money(low))}-${dollars(money(high))}`,
    time: high < week ? range(Math.ceil(low / day), Math.ceil(high / day), 'day')
      : weeks[1] <= 10 ? range(weeks[0], weeks[1], 'week')
      : range(Math.max(1, Math.floor(weeks[0] / 4.3)), Math.ceil(weeks[1] / 4.3), 'month')
  };
}

/** Fill in the numbers and remove what gives AI writing away, without touching links. */
export function polish(written: string, hours: string, rate: number, week?: number): string {
  const raw = written
    .replace(/(?<![A-Z][ _])[{[]*\b(PRICE|TIMELINE)\b[}\]]*(?![ _][A-Z]{2})/g, '{{$1}}') // the AI sometimes drops the brackets around our two placeholders
    .replace(/\s*\((https?:\/\/[^\s)]+)\)/g, ' at $1') // a link in brackets reads better without them
    .replace(/(https?:\/\/\S*[^\s.,;:!?]) (?=\p{Lu}\p{Ll})/gu, '$1. '); // a new sentence right after a link
  const numbers = quote(hours, rate, week);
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
    .replace(/[ \t]*—[ \t]*$/gm, '')
    .replace(/([.,;:!?])?[ \t]*—[ \t]*/g, (_, stop = '') => `${stop || ','} `);
  return plain.replace(/\n{3,}/g, '\n\n').trim();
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
  return [...meta.matchAll(/^ASK\d+:[ \t]*(.+?)[ \t]*\|[ \t]*(yes|no)\b/gim)].slice(0, 8).map((m) => ({ text: m[1]!.replace(/[[\]*"]/g, '').slice(0, 60), covered: m[2]!.toLowerCase() === 'yes' }));
}

/** A blank line between paragraphs. A numbered list stays together, and the name under "Best regards,". */
function spaced(text: string): string {
  const letter = text.replace(/^(\s*\d+[.)] .*)\n\s*\n(?=\s*\d+[.)] )/gm, '$1\n');
  if ((letter.match(/\n\n/g) ?? []).length > 2) return letter;
  const lines = letter.split('\n').map((l) => l.trim()).filter(Boolean);
  return lines.map((line, i) => (i === 0 ? line : `${/^https?:/.test(line) || /regards,$/i.test(lines[i - 1]!) || (/^\d+[.)] /.test(line) && /^\d+[.)] /.test(lines[i - 1]!)) ? '\n' : '\n\n'}${line}`)).join('');
}

/** "Tell the real time it went wrong." fits behind "Answer 2: add" as "the real time it went wrong". */
const needed = (x: string) => x.trim().replace(/^(?:please\s+)?(?:add|tell(?: them)?|write|say|share|give|describe|explain)\s+(?:me\s+|us\s+)?/i, '').replace(/[.\s]+$/, '').replace(/^(?!I\b)\p{Lu}(?=\p{Ll}|\s)/u, (c) => c.toLowerCase());
type Draft = Omit<Letter, 'warnings'>;
function read(reply: string, job: JobPost, who: Applicant, count: number, sources: string[], week: number): Draft {
  const raw = trueQuotes(part(reply, 'LETTER'), sources), meta = part(reply, 'META');
  if (!raw) throw new AiFailed('AI_FAILED', 'no letter in the reply');
  const field = (name: string) => new RegExp(`^${name}:[ \\t]*(.+)$`, 'im').exec(meta)?.[1]?.trim() ?? '';
  const hours = field('HOURS'), whole = job.fixed && job.budgetAmount ? quote(hours, who.rate, week) : null;
  // Their budget is far too small for the whole job: the sender should know what it really takes.
  const placeholder = job.budgetAmount !== null && job.budgetAmount < Math.max(20, who.rate * 2);
  const estimate = whole && placeholder ? `Their $${job.budgetAmount} looks like a placeholder. The job looks more like ${whole.price} and ${whole.time} at your rate.` : whole && (/^yes\b/i.test(field('PHASE')) || whole.low >= job.budgetAmount! * 2)
    ? `Their $${job.budgetAmount!.toLocaleString('en-US')} pays for a first phase. The whole job looks more like ${whole.price} and ${whole.time} at your rate.` : '';
  return {
    letter: spaced(polish(raw, hours, who.rate, week)).replace(/\*\*/g, ''),
    answers: readAnswers(part(reply, 'ANSWERS'), count).map((a) => polish(trueQuotes(a, sources), hours, who.rate, week)),
    tips: [[/\b(?:NEED|META|TIP\d?|ANSWERS)\b/.test(field('TIP1')) ? '' : field('TIP1'), estimate].filter(Boolean).join(' '), field('TIP2'), field('TIP3')].filter(Boolean),
    notes: [...new Map([...`${meta}\n${numbered(part(reply, 'ANSWERS'))}`.matchAll(NEED)].map((m) => [Number(m[1]), m[2]!] as [number, string])).entries()].filter(([n]) => n >= 1 && n <= count).sort((x, y) => x[0] - y[0]).map(([n, what]) => `Answer ${n}: add ${needed(what)}. They asked, and your profile doesn't say.`),
    clientName: isName(field('CLIENT')) ? field('CLIENT') : '', asks: readAsks(meta)
  };
}
/** Letters are plain text: Upwork shows ** as it is. */
const plainText = <T extends Draft>(draft: T): T => ({ ...draft, letter: draft.letter.replace(/\*\*/g, ''), answers: draft.answers.map((a) => a.replace(/\*\*/g, '')) });

/**
 * Ask for a letter and check it. When a check fails, Claude mends just that part once;
 * the better of the two is kept, and what is left goes along as a warning.
 */
async function checked(ask: (more?: string) => Promise<string>, open: (reply: string) => Draft, check: (draft: Draft) => Problem[], signal?: AbortSignal): Promise<Letter> {
  let reply = await ask(), draft: Draft;
  try { draft = open(reply); } catch (error) {
    if (signal?.aborted) throw error;
    draft = open(reply = await ask()); // now and then a reply comes without the letter: once more, before giving up
  }
  let found = check(draft);
  if (found.length) {
    try {
      const second = open(merged(reply, await ask(again(reply, found)))), left = check(second);
      if (left.length <= found.length) [draft, found] = [second, left];
    } catch (error) {
      if (signal?.aborted) throw error; // otherwise the first letter is still a letter
    }
  }
  return { ...plainText(draft), warnings: found.map((p) => p.tell) };
}

// ── The client's first name ──────────────────────────────────────────────
const NOT_NAMES = new Set(('this that the and for our but all has with your they have from will been when more also just than into over what which their would there could other these those some such even were well then only time like each need want work same know here where most down made both very said high real name call back good days team none great nice dear hello sure glad hope best much many next last first client owner looking seeking hiring based currently please regards team founder startup company available ready open also').split(' '));
export const isName = (name: string) => /^\p{Lu}\p{Ll}{1,20}$/u.test(name) && !NOT_NAMES.has(name.toLowerCase());

async function clientName(env: Env, job: JobPost, signal?: AbortSignal): Promise<string> {
  if (isName(job.clientName)) return job.clientName;
  const signed = signature(job.description);
  if (isName(signed)) return signed;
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

/** What only the sender can check or add before sending it. */
function notesFor(letter: Letter, job: JobPost, who: Applicant, full: boolean): string[] {
  const spoken = (all: string[]) => (all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${all.at(-1)}` : all[0]);
  const gone = missingTools(job, JSON.stringify({ ...who.raw, name: '' })), sure = full && /\bfull[- ]time\b/i.test(letter.letter);
  const top = number(job.stats.payMax), over = job.hourly && !who.agency && !!top && who.rate > top;
  return [
    ...(letter.notes ?? []).filter((_, i) => i < 4),
    ...(gone.length ? [`They ask for ${spoken(gone)}, and your profile doesn't show ${gone.length > 1 ? 'them' : 'it'}. If you have used ${gone.length > 1 ? 'them' : 'it'}, add one true sentence.`] : []),
    ...(over ? [`They pay up to $${top} an hour and your rate is $${who.rate}. Pick the rate you want to bid in the form.`] : []),
    ...(sure ? [`The letter says ${who.agency ? 'your team is' : 'you are'} looking for full-time work. Take that out if it isn't true.`] : [])
  ];
}

// ── The two things people can do ─────────────────────────────────────────
const ADD_LINKS = 'Add live links to your portfolio items. Snag AI picks the 1 that fits each job best and says what it has in common, which makes every letter stronger.';

export async function writeLetter(env: Env, job: JobPost, who: Applicant, style: LetterStyle, questions: string[], signal?: AbortSignal): Promise<Letter> {
  const named = { ...job, clientName: await clientName(env, job, signal), asked: without(requests(job.description), questions) };
  if (style.own) return writeOwn(env, named, who, style, style.own, questions, signal);
  const shape = shapeFor(job, who.name, style.earlier), short = isShort(named, named.asked.length), user = forNew(named, who, style, questions, shape), sources = quotable(named, who, style, ...questions);
  const linked = projectsFor(named, who).filter((p) => p.url).map((p) => ({ name: p.name.split(/\s+\|\s+/)[0]!, url: p.url })), show = examples(job) && linked.length > 0;
  const priceless = style.price === 'rate' && !priceAsked(named, questions), full = conditions(everything(named), who.agency).some((x) => x.kind === 'full');
  const letter = await checked(
    (more) => askForText({ env, job: more ? 'repair' : 'letter', signal, cache: true, maxTokens: 12_000, system: system(who), user: more ? `${user}\n\n${more}` : user }),
    (reply) => {
      const draft = read(reply, named, who, questions.length, sources, style.week);
      return { ...draft, answers: draft.answers.map(noYes), letter: mend(draft.letter, { client: named.clientName, show, projects: linked, priceless }) };
    },
    (draft) => problems({ ...draft, sources: [...sources, who.signOff], mine: `${style.note} ${style.priceText}`, length: true, short, earlier: style.earlier, post: named.description, priceless, full, asked: named.asked.length, client: named.clientName, show }), signal);
  letter.shape = shape;
  letter.notes = notesFor(letter, named, who, full);
  if (!who.projects.some((p) => p.url)) letter.tips[1] = ADD_LINKS;
  const closed = who.projects.find((p) => p.inside && letter.letter.includes(p.name.split(/\s+\|\s+/)[0]!));
  if (closed) letter.tips[0] = `${closed.name.split(/\s+\|\s+/)[0]} links to an admin page on your profile, so the letter has no link for it. Add its store or website link. ${letter.tips[0] ?? ''}`.trim();
  return letter;
}

const HOURLY = /[$€£]\s?\d[\d.,]*\s*(?:\/|an?\s|per\s)\s*(?:hr|h|hour)\b/gi, onlyRate = (text: string) => text.search(HOURLY) >= 0 && !/[$€£]\s?\d/.test(text.replace(HOURLY, ''));
/** Money and time in somebody's own letter: they decided where it stands, so only the numbers are ours. */
function moneyLike(own: Own, job: JobPost, who: Applicant, style: LetterStyle, questions: string[]): string {
  const names = /[$€£]\s?\d|\b(?:rate|per hour|\/ ?hr|budget|price)\b/i.test(own.text) && !own.off.includes('price');
  if (!names) return scopeRule(job, who, { ...style, price: 'rate' }, 'decision', questions);
  // Somebody who only names an hourly rate never adds what the whole job costs, unless the client asks.
  if (onlyRate(own.text) && !wantsTotal(asksOf(job)) && !wantsFixedPrice(asksOf(job))) {
    return `MONEY AND TIME: the sender's letter names an hourly rate, so this one does too, in the same place and in the same way: ${who.rateText || 'left out, because the profile has none'}. No total, no price for the whole job, no number of weeks. DO NOT use {{PRICE}} or {{TIMELINE}}.`;
  }
  return `MONEY AND TIME: the sender's letter names a price, so this one does too, in the same place and in the same way.
- An hourly rate is always ${who.rateText || 'left out: the profile has none'}.${job.fixed && job.budgetAmount ? `\n- The client offers $${job.budgetAmount} for the whole job. Never promise more than that pays for.` : ''}
- A price for the whole job is only written as {{PRICE}}, the time for the whole job only as {{TIMELINE}}. For a first small step use no number, like "this week". The server works both out from HOURS in META, like "40-60". Never calculate them yourself.`;
}

/** What may be checked in a letter that follows somebody's own style: truth and safety, never taste. */
const TRUTH = new Set(['hole', 'placeholder', 'private', 'shy', 'stiff', 'told', 'often', 'doubt']);

/** A letter the way the sender writes: new sentences like theirs, or their own words with new ones in the gaps. */
async function writeOwn(env: Env, job: JobPost, who: Applicant, style: LetterStyle, own: Own, questions: string[], signal?: AbortSignal): Promise<Letter> {
  const asked = job.asked?.length ?? 0, side = who.agency ? 'agency' : 'freelancer', keep = own.mode === 'keep', rules = (keep ? OWN_KEEP : OWN_LIKE)[side], terms = conditions(everything(job), who.agency);
  const word = KEYWORD.exec(job.description), first = word && /\b(?:start|begin|first (?:line|word)|top)\b/i.test(word[0]) ? word[1]! : '', sources = [...quotable(job, who, style, ...questions), own.text];
  const known = [who.name, who.headline, who.about, ...who.skills, ...who.projects.flatMap((p) => [p.name, p.description]), ...who.past.flatMap((p) => [p.title, p.company])];
  const user = [
    describe(job, who), screening(questions), keep ? keepWords(own) : likeMe(own, asked),
    section('THIS LETTER',
      `- The client's name is ${job.clientName || 'not known. Where the sender writes a name, write "there"'}.`,
      style.must.length > 0 && !keep && `- Always include ${style.must.join(' and ')}.`,
      terms.length > 0 && !keep && `- WHAT THE CLIENT MADE A CONDITION: ${terms.map((x) => x.say).join('; ')}. Say in half a sentence that the sender offers this, where it fits best.`,
      !keep && asked > 0 && '- What the client asks for in the proposal has to be in it. Answer it where the sender explains their plan, in their way of talking.',
      `- ${moneyLike(own, job, who, style, questions)}`,
      '- TIP1 has at most 35 words, and never names our labels.', `\n${askLines([], asked)}`, `\nWrite the ${keep ? 'words for the gaps' : 'new letter'} now.`)
  ].filter(Boolean).join('\n\n');
  const ask = (more?: string) => askForText({ env, job: more ? 'repair' : 'letter', signal, cache: true, maxTokens: 12_000, system: rules, user: more ? `${user}\n\n${more}` : user });
  const top = (letter: string) => (first && !new RegExp(`^\\W*${first}\\b`, 'i').test(letter) ? `${first[0]!.toUpperCase()}${first.slice(1)}\n\n${letter}` : letter);
  const links = projectsFor(job, who).filter((p) => p.url).map((p) => ({ name: p.name.split(/\s+\|\s+/)[0]!, url: p.url }));
  const wrong = (letter: string): Problem[] => { const x = mixedUp(letter, links); return x ? [{ kind: 'mixed', fix: `${x}. The name and the link have to be the same project.`, tell: `${x}. Put that right before you send it.` }] : []; };
  const total = (letter: string): Problem[] => (onlyRate(own.text) && !own.off.includes('price') && !wantsTotal(asksOf(job)) && !wantsFixedPrice(asksOf(job)) && /[$€£]\s?\d/.test(letter.replace(HOURLY, '')) ? [{ kind: 'total', fix: 'It names a price for the whole job. The sender only ever names their hourly rate: take the total out.', tell: 'It names a total price, and your own letter only has your rate.' }] : []);
  const check = (draft: Draft) => [...wrong(draft.letter), ...total(draft.letter), ...problems({ ...draft, sources: [...sources, who.signOff], mine: own.text, length: true, post: job.description, client: job.clientName }).filter((p) => TRUTH.has(p.kind)), ...unlike(own, draft.letter, leftovers(own, draft.letter, job, known), asked)];
  let letter: Letter, made: ReturnType<typeof filled> | undefined;
  if (keep) {
    const wordsIn = (reply: string) => new Map([...part(reply, 'FILLS').matchAll(/^\[(\d+)\][ \t]*(.*)$/gm)].map((m) => [Number(m[1]), m[2]!] as [number, string]));
    const open = (reply: string, fills: Map<number, string>) => {
      // Everything but the letter is read as always. The letter itself is put together here, so their words can't change.
      const draft = read(`===LETTER===\n-\n===END===\n${reply}`, job, who, questions.length, sources, style.week), hours = /^HOURS:[ \t]*(.+)$/im.exec(part(reply, 'META'))?.[1] ?? '';
      const done = filled(own, new Map([...fills].map(([n, words]) => [n, polish(words, hours, who.rate, style.week).replace(/\*\*/g, '')])), job.clientName);
      return { done, draft: { ...draft, answers: draft.answers.map(noYes), letter: top(fullLinks(done.letter, links)) } };
    };
    const look = (x: ReturnType<typeof open>) => [...check(x.draft), ...(x.done.missing.length ? [{ kind: 'gap', fix: `Gap ${x.done.missing.join(' and ')} is empty. Write words that are true and fit there.`, tell: 'One part of your letter stayed empty. Fill it in before you send it.' }] : []),
      ...(links.length && own.gaps.some((g) => g.label === 'link') && !/https?:/.test(x.done.letter) ? [{ kind: 'nolink', fix: 'The gap for the link has no link in it. Take a project with a URL for every gap about the project, and put its URL there.', tell: 'Your letter has a place for a link, and this one has none.' }] : [])];
    let reply = await ask(), fills = wordsIn(reply);
    if (own.gaps.length && !fills.size) fills = wordsIn(reply = await ask());
    if (own.gaps.some((g) => g.label !== 'name') && !fills.size) throw new AiFailed('AI_FAILED', 'no words for the gaps');
    let now = open(reply, fills), found = look(now);
    if (found.length) {
      try {
        const more = await ask(section('YOUR LAST TRY DID NOT PASS THE CHECKS', `This is what you wrote:\n${reply}`, `\nFix exactly this:\n${found.map((p) => `- ${p.fix}`).join('\n')}`, '\nThe words around the gaps are the sender\'s own and can\'t change. Send back only ===FILLS=== with the gaps that change, each with its number, and ===ANSWERS=== only for an answer that changes.'));
        const answers = part(more, 'ANSWERS'), again = open(answers ? merged(`===LETTER===\n-\n===END===\n${reply}`, `===ANSWERS===\n${answers}\n===END===`) : reply, new Map([...fills, ...wordsIn(more)])), left = look(again);
        if (left.length <= found.length) [now, found] = [again, left];
      } catch (error) {
        if (signal?.aborted) throw error;
      }
    }
    made = now.done;
    letter = { ...now.draft, warnings: found.map((p) => p.tell), fills: made.fills };
  } else {
    letter = await checked(ask, (reply) => {
      const draft = read(reply, job, who, questions.length, sources, style.week), bare = first ? draft.letter.replace(new RegExp(`^\\W*${first}\\W*\\n+`, 'i'), '') : draft.letter;
      return { ...draft, answers: draft.answers.map(noYes), letter: top(fullLinks(likeTheirs(bare, own, job.clientName), links)) };
    }, check, signal);
  }
  letter.way = 'mine';
  letter.fit = fitOf(own, first ? letter.letter.replace(/^[^\n]*\n+/, '') : letter.letter, leftovers(own, letter.letter, job, known), made);
  letter.notes = notesFor(letter, job, who, terms.some((x) => x.kind === 'full'));
  return letter;
}

export async function changeLetter(env: Env, job: JobPost, who: Applicant, style: LetterStyle, current: string, request: string, asks: string[], signal?: AbortSignal): Promise<Pick<Letter, 'letter' | 'asks' | 'warnings'>> {
  // The letter already greets the client, so their name doesn't have to be found again.
  const greeted = /^(?:hi|hello|hey|dear)\s+(\p{L}+)/imu.exec(current)?.[1] ?? '';
  const own = style.own ? `${section("THE LETTER FOLLOWS THE SENDER'S OWN STYLE", `Keep their greeting, order, tone, length and sign-off. Our usual rules about openings, length and proof don't count for it. This is a letter they wrote for an earlier job, to hear how they sound. Take no facts about that job from it:\n${style.own.text}`)}\n\n` : '';
  const named = { ...job, clientName: isName(greeted) ? greeted : job.clientName }, user = own + forChange(named, who, current, request, asks), sources = quotable(named, who, style, current, request);
  const look = (letter: string) => problems({ letter, answers: [], sources: [...sources, who.signOff], mine: `${style.note} ${style.priceText} ${request}`, length: false });
  const before = new Set(look(current).map((p) => p.kind)); // what was there already is their own choice
  const { letter, asks: judged, warnings } = await checked(
    (more) => askForText({ env, job: more ? 'repair' : 'letter', signal, cache: true, maxTokens: 12_000, system: style.own ? OWN_LIKE[who.agency ? 'agency' : 'freelancer'] : system(who), user: more ? `${user}\n\n${more}` : user }),
    (reply) => read(reply, named, who, 0, sources, style.week),
    (draft) => [...look(draft.letter).filter((p) => !before.has(p.kind)), ...(style.own ? unlike({ ...style.own, mode: 'keep' }, '', leftovers(style.own, draft.letter, named, [current, who.about, ...who.projects.flatMap((p) => [p.name, p.description])]), 0) : [])], signal);
  return { letter, asks: judged, warnings };
}
