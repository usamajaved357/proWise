// Job audits: is this job worth applying to? Claude judges; the rules below keep the facts straight.
import type { Env } from '../env';
import { askForJson } from './claude';
import { list, number, object, text, type Applicant, type JobPost } from './input';
import { JOB_AGENCY } from './prompts/job-agency';
import { JOB_FREELANCER } from './prompts/job-freelancer';

export interface Point { title: string; detail: string }
export interface JobAudit {
  verdict: 'Apply.' | 'Apply carefully.' | 'Skip this.'; verdictReason: string;
  competitionPressure: 'Low' | 'Moderate' | 'High' | 'Extreme' | 'Unknown';
  profileFit: 'Poor' | 'Moderate' | 'Good' | 'Strong' | 'Excellent';
  concerns: Point[]; strengths: Point[]; hookSuggestion: string;
  /** What applying costs and what the person has left, when Upwork shows it. */
  connects?: { cost: number; left: number | null } | null;
}
/** The person's own limits, from their filters. Null for each one they don't use. */
export interface Limits { minValue: number | null; maxProposals: number | null; maxAge: number | null }
const NO_LIMITS: Limits = { minValue: null, maxProposals: null, maxAge: null };

const points = {
  type: 'array',
  items: { type: 'object', properties: { title: { type: 'string', description: '4-6 words' }, detail: { type: 'string', description: 'max 2 sentences, 15-25 words' } }, required: ['title', 'detail'], additionalProperties: false }
};
const SCHEMA = {
  type: 'object',
  properties: {
    verdict: { type: 'string', enum: ['Apply.', 'Apply carefully.', 'Skip this.'] },
    verdictReason: { type: 'string', description: 'one sentence: the single most decisive factor' },
    competitionPressure: { type: 'string', enum: ['Low', 'Moderate', 'High', 'Extreme'] },
    profileFit: { type: 'string', enum: ['Poor', 'Moderate', 'Good', 'Strong', 'Excellent'] },
    concerns: points, strengths: points,
    hookSuggestion: { type: 'string', description: 'The complete opening line: their problem or risk in plain words, under 160 characters, ready to paste. Empty for a job to skip.' }
  },
  required: ['verdict', 'verdictReason', 'competitionPressure', 'profileFit', 'concerns', 'strengths', 'hookSuggestion'],
  additionalProperties: false
};

// ── What Upwork shows about the job and the client ───────────────────────
export function facts(job: JobPost) {
  const s = job.stats, rate = object(s.clientAvgRate);
  const spent = number(s.clientSpentNum) ?? number(s.clientTotalSpent) ?? 0, hires = number(s.clientTotalHires) ?? 0;
  const label = text(s.proposalRangeLabel, 30), count = number(s.proposalCount);
  return {
    spent, hires, perHire: hires ? Math.round(spent / hires) : null,
    /** Where the range on the page starts ("20 to 50" is 20), or null when it couldn't be read. */
    proposals: /less than/i.test(label) ? 0 : number(label) ?? count,
    proposalsShown: label || (count === null ? 'unknown' : count < 5 ? 'Less than 5' : count < 10 ? '5 to 10' : count < 20 ? '10 to 20' : count < 50 ? '20 to 50' : '50+'),
    interviewing: number(s.interviewingCount), hired: number(s.hiredCount) ?? 0, positions: Math.max(1, number(s.numberOfPositions) ?? 1),
    averageRate: number(s.clientAvgRate) ?? number(rate.amount) ?? number(rate.value) ?? number(rate.price),
    payment: s.paymentVerified === true, phone: s.phoneVerified === true || s.clientPhoneVerified === true,
    jobsPosted: number(s.clientTotalJobs) ?? 0,
    long: s.isContractToHire === true || /3\+\s*month|3 to 6 months|more than (3|6) months|long.?term|ongoing/i.test(`${text(s.engagementDuration)} ${job.timeline} ${job.description}`)
  };
}
type Facts = ReturnType<typeof facts>;

const LEVELS = ['Low', 'Moderate', 'High', 'Extreme'] as const;
/** Competition comes from the numbers on the page. Several places to fill make the same crowd easier to beat. "Unknown" when Upwork didn't show any, never a guess. */
export function competition(f: Facts): JobAudit['competitionPressure'] {
  const ease = Math.sqrt(Math.max(1, f.positions - f.hired)), step = (n: number, limits: number[]) => limits.filter((limit) => n / ease >= limit).length;
  const signals = [
    f.proposals === null ? null : step(f.proposals, [5, 20, 50]),
    f.interviewing === null ? null : step(f.interviewing, f.long ? [1, 10, 21] : [1, 5, 10])
  ].filter((n) => n !== null);
  // "Nobody is being interviewed yet" says little without the number of proposals.
  if (f.proposals === null && !f.interviewing) return 'Unknown';
  return LEVELS[Math.max(...signals)]!;
}

/**
 * Signs of a scam that code can see. One strong sign, or two weaker ones, is enough to skip a job.
 * Only a request to leave Upwork counts, never a job that is about WhatsApp or crypto.
 */
export function scamSigns(job: JobPost, f: Facts): { text: string; strong: boolean }[] {
  const post = `${job.title}\n${job.description}`, unpaid = job.stats.paymentVerified === false;
  return [
    /\b(crypto|web3|blockchain|nft|defi|solidity|smart contracts?|token|wallet)\b/i.test(`${post} ${job.skills}`) && /\b(clone|pull|run|download|install|check ?out|set ?up)\b[^.\n]{0,60}\b(repo|repository|repositories|github|gitlab|bitbucket|codebase|demo project)\b/i.test(post)
      && { text: 'A crypto job that asks you to download or run their code, a known way to steal wallets and passwords.', strong: true },
    /\b(message|contact|reach|text|chat with|talk to|add|write|dm|ping|email)\s+(me|us)\b[^.\n]{0,40}\b(whats ?app|telegram|wechat|signal|discord|e-?mail)\b|\b(e-?mail|whats ?app|telegram) (me|us)\b|\b(t|wa)\.me\/\w+|\b[\w.+-]+@[\w-]+\.[a-z]{2,}\b/i.test(post)
      && { text: 'They want to move to WhatsApp, Telegram or email before there is a contract.', strong: false },
    unpaid && f.hires === 0 && f.spent === 0 && f.jobsPosted >= 3 && (!job.fixed || (job.budgetAmount ?? 0) >= 1000)
      && { text: `A new account with ${f.jobsPosted} jobs posted, nobody hired and no verified payment.`, strong: false }
  ].filter((sign) => sign !== false);
}

/** What the person's own limits say about this job, or null when it is inside all of them. */
export function overLimit(job: JobPost, f: Facts, limits: Limits): string | null {
  const s = job.stats, minutes = number(s.timePostedMinutes), most = number(s.proposalCount) ?? f.proposals, days = (hours: number) => (hours < 48 ? `${Math.round(hours)} hours` : `${Math.round(hours / 24)} days`);
  if (limits.minValue && job.fixed && job.budgetAmount && job.budgetAmount < limits.minValue) return `It pays $${job.budgetAmount.toLocaleString('en-US')}, and your minimum is $${limits.minValue.toLocaleString('en-US')}.`;
  if (limits.maxProposals && most !== null && most > limits.maxProposals) return `It has ${f.proposalsShown} proposals, and your limit is ${limits.maxProposals}.`;
  if (limits.maxAge && minutes !== null && minutes / 60 > limits.maxAge) return `It was posted ${days(minutes / 60)} ago, and your limit is ${days(limits.maxAge)}.`;
  return null;
}

export function connects(job: JobPost): JobAudit['connects'] {
  const cost = number(job.stats.requiredConnects);
  return cost ? { cost, left: number(job.stats.availableConnects) } : null;
}

const filled = (f: Facts) => f.hired >= f.positions;

function describe(job: JobPost, who: Applicant, f: Facts, limits: Limits): string {
  const s = job.stats, money = (n: number | null) => (n === null ? 'unknown' : `$${Math.round(n * 100) / 100}/hr`);
  const invites = number(s.invitesSent) ?? 0, unanswered = number(s.unansweredInvites) ?? 0, minutes = number(s.timePostedMinutes);
  const region = s.hasLocationFilter ? `YES — ${JSON.stringify(s.reqCountries ?? s.reqRegions ?? '').slice(0, 300)}` : 'none';
  const signs = scamSigns(job, f), cost = connects(job), own = [limits.minValue && `Smallest fixed price: $${limits.minValue}`, limits.maxProposals && `Most proposals: ${limits.maxProposals}`, limits.maxAge && `Oldest post: ${limits.maxAge} hours`].filter(Boolean);
  const known = (value: unknown, otherwise = 'unknown') => text(value) || otherwise;
  return [
    '━━ JOB ━━',
    `Title: ${job.title || 'not provided'}`,
    `Type: ${job.fixed ? 'FIXED PRICE' : 'Hourly'}`,
    `Project scope type: ${s.isContractToHire ? 'Ongoing / contract-to-hire' : f.long ? 'Long project' : 'One-time project'}`,
    `Budget/Rate: ${job.budget || 'not stated'}`,
    `Timeline: ${job.timeline || 'not stated'}`,
    `Required skills: ${job.skills || 'not listed'}`,
    `\nFull description:\n${job.description.slice(0, 4000) || 'not provided'}`,
    '\n━━ COMPETITION ━━',
    `Posted: ${known(s.timePosted)}${minutes === null ? '' : ` (${minutes} min ago)`}`,
    `Proposals received: ${f.proposalsShown} (Upwork displayed range)`,
    `Already interviewing: ${f.interviewing ?? 'unknown'}`,
    `Invites sent: ${invites}, unanswered: ${unanswered}`,
    `Already hired on this job: ${f.hired} of ${f.positions} position(s)`,
    `Client last looked at the job: ${known(s.clientViewed)}`,
    `Competition level, worked out from these numbers and the positions left: ${competition(f)} (use this level)`,
    '\n━━ CLIENT ━━',
    `New or established: ${f.jobsPosted <= 2 ? `NEW (joined ${known(s.clientMemberSince, 'recently')}, ${f.jobsPosted} job(s) posted)` : `Established (${f.jobsPosted} jobs posted)`}`,
    `Hire rate: ${number(s.clientHireRate) === null ? 'unknown' : `${number(s.clientHireRate)}%`}`,
    `Total hires: ${f.hires}`,
    `Total spent: ${known(s.clientTotalSpent, `$${f.spent}`)}`,
    `Avg spend per hire: ${f.perHire === null ? 'unknown' : `$${f.perHire}`}`,
    `Client avg hourly paid: ${money(f.averageRate)}`,
    `Client rating: ${number(s.clientRating) === null ? 'no reviews yet' : `${number(s.clientRating)}/5.0`}`,
    `Payment verified: ${f.payment ? 'YES' : 'NO'}`,
    `Phone verified: ${f.phone ? 'YES' : 'NO — do not call unverified if you are unsure, just omit'}`,
    `Client location: ${job.location || 'unknown'}`,
    `Region required: ${region}`,
    `POSSIBLE SCAM SIGNS (found by code): ${signs.map((x) => `${x.strong ? 'STRONG: ' : ''}${x.text}`).join(' | ') || 'none'}`,
    ...(cost ? [`Connects: ${cost.cost} to apply${cost.left === null ? '' : `, ${cost.left} left`}`] : []),
    "\n━━ THE SENDER'S OWN LIMITS ━━",
    own.join('\n') || 'none set',
    '\n━━ BUDGET ANALYSIS ━━',
    `${who.agency ? 'Agency rate range' : 'Freelancer rate'}: ${who.rateText || 'not set'}`,
    job.fixed && job.budgetAmount && who.rate
      ? `Fixed price math: $${job.budgetAmount} / $${who.rate}/hr${who.agency ? ' (agency midpoint)' : ''} = ${Math.floor(job.budgetAmount / who.rate)} hrs max. Estimate if scope needs more.`
      : 'Hourly: compare the stated rate range and what the client usually pays with the rate above.',
    `\n━━ ${who.agency ? 'AGENCY' : 'FREELANCER'} ━━`,
    `Name: ${who.name}`,
    `Location: ${who.location || 'unknown'}`,
    `JSS: ${who.jss ? `${who.jss}%` : 'unknown'}`,
    `${who.agency ? 'Badge tier' : 'Tier'}: ${who.tier || 'none shown'}`,
    `${who.agency ? 'Summary/tagline' : 'Title'}: ${who.headline || 'unknown'}`,
    `Earnings: ${who.earnings || 'unknown'}`,
    ...(who.agency ? [`Description: ${who.about.slice(0, 400) || 'unknown'}`, `Number of employees (claimed): ${known(who.raw.numberOfEmployees)}`, `Visible team roster: ${who.team || 'none shown'}`] : []),
    `Skills: ${who.skills.join(', ') || 'unknown'}`,
    '\n━━ PORTFOLIO (all projects) ━━',
    who.projects.map((p, i) => `${i + 1}. ${p.name || 'Untitled'}: ${p.description.slice(0, 160)}${p.skills ? ` [${p.skills}]` : ''}`).join('\n') || 'No portfolio data'
  ].join('\n');
}

const about = (p: Point) => `${p.title} ${p.detail}`.toLowerCase();
const UNPROVEN = ['hire history', 'prior hires', 'new account', 'feedback signal', 'zero hires', 'no track record', 'new client risk', 'no hiring history', 'first-time buyer', 'no completed contracts', 'zero spend', 'spend history', 'unproven client', 'no reviews', 'no prior'];

/** What the page says always wins over what the AI wrote. */
export function correct(raw: JobAudit, job: JobPost, f: Facts, limits: Limits = NO_LIMITS): JobAudit {
  const audit = { ...raw, concerns: [...raw.concerns], strengths: [...raw.strengths], connects: connects(job) };

  // An unverified client on a fixed price is never a clear yes.
  if (job.fixed && !f.payment && audit.verdict === 'Apply.') {
    audit.verdict = 'Apply carefully.';
    if (!audit.concerns.some((c) => /payment|verif/.test(about(c)))) {
      audit.concerns.unshift({ title: 'Payment not verified', detail: "This client hasn't verified a payment method on a fixed-price job, so the risk of not being paid is higher." });
    }
  }
  // Verified payment and phone: being new is not a reason to worry.
  if (f.payment && f.phone) {
    const kept = audit.concerns.filter((c) => !UNPROVEN.some((words) => about(c).includes(words)));
    if (kept.length < audit.concerns.length && !audit.strengths.some((s) => /verif/.test(about(s)))) {
      audit.strengths.push({ title: 'Verified, organized client', detail: 'Payment and phone verified. Low financial risk and serious intent.' });
    }
    audit.concerns = kept;
  }
  // A client with a long record doesn't need a verified phone.
  if (f.spent > 10_000 && f.hires > 5) audit.concerns = audit.concerns.filter((c) => !/phone.*(verif|missing)|(verif|missing).*phone/.test(about(c)));
  // Paying under $200 a hire is not "pays well".
  if (f.perHire !== null && f.perHire < 200) audit.strengths = audit.strengths.filter((s) => !(/pay|spend|invest|budget/.test(about(s)) && /fair|well|good|reliable|quality/.test(about(s))));

  // Connects: say it when there are not enough, or when this one job takes a big part of them.
  const { cost = 0, left = null } = audit.connects ?? {};
  if (left !== null && cost >= left / 4 && !audit.concerns.some((c) => /connects/.test(about(c)))) {
    audit.concerns.splice(2, 0, { title: cost > left ? 'Not enough Connects' : 'Takes many of your Connects', detail: `Applying costs ${cost} Connects and you have ${left} left.` });
  }
  // A scam or the person's own limit ends it, whatever the AI thought.
  const signs = scamSigns(job, f), limit = overLimit(job, f, limits);
  for (const sign of [...signs].reverse()) {
    if (!audit.concerns.some((c) => /scam|telegram|whatsapp|repo|wallet|unverified/.test(about(c)))) audit.concerns.unshift({ title: 'Possible scam', detail: sign.text });
  }
  if (signs.some((x) => x.strong) || signs.length > 1) Object.assign(audit, { verdict: 'Skip this.', verdictReason: signs.find((x) => x.strong)?.text ?? signs[0]!.text });
  else if (limit) {
    Object.assign(audit, { verdict: 'Skip this.', verdictReason: limit });
    audit.concerns = [{ title: 'Outside your own limits', detail: limit }, ...audit.concerns.filter((c) => !/your (own )?limit|your minimum/.test(about(c)))];
  }

  audit.competitionPressure = competition(f);
  if (audit.competitionPressure === 'Extreme' && audit.verdict === 'Apply.') audit.verdict = 'Apply carefully.';
  audit.concerns = audit.concerns.slice(0, 3);
  audit.strengths = audit.strengths.slice(0, 3);
  audit.hookSuggestion = audit.verdict === 'Skip this.' ? '' : trimHook(audit.hookSuggestion);
  return audit;
}

/** Clients see about 160 characters before opening a proposal. */
export function trimHook(raw: string): string {
  const hook = raw.replace(/^Hook\s*\[?\d+\]?\s*(?:\([^)]*\)\s*)?[—–:-]\s*/i, '').replace(/\s*—\s*/g, ', ').trim();
  if (/^(not applicable|n\/a)\b/i.test(hook)) return ''; // a note to us, not a line to send
  if (hook.length <= 160) return hook;
  const start = hook.slice(0, 160), stop = start.search(/[.!?](?=\s)(?!.*[.!?]\s)/s); // the dot in "Node.js" is not the end of a sentence
  if (stop > 80) return start.slice(0, stop + 1);
  // No full sentence fits: end at the last pause instead of in the middle of a thought.
  const pause = Math.max(start.lastIndexOf(', '), start.lastIndexOf('; '));
  return pause > 80 ? `${start.slice(0, pause)}.` : start.slice(0, start.lastIndexOf(' ')).replace(/[,;:]$/, '');
}

/** Needs no AI, and no credits: somebody was already hired. */
export function alreadyFilled(job: JobPost): JobAudit | null {
  const f = facts(job);
  if (!filled(f)) return null;
  return {
    verdict: 'Skip this.', verdictReason: 'This job is already filled.', competitionPressure: competition(f), profileFit: 'Moderate',
    concerns: [{ title: 'Job is already filled', detail: 'The client has already hired for this job, so a proposal would waste your connects.' }], strengths: [], hookSuggestion: ''
  };
}

export async function auditJob(env: Env, job: JobPost, who: Applicant, limits: Limits, signal?: AbortSignal): Promise<JobAudit> {
  const f = facts(job);
  const answer = await askForJson<JobAudit>({ env, job: 'job', signal, maxTokens: 12_000, system: who.agency ? JOB_AGENCY : JOB_FREELANCER, user: describe(job, who, f, limits) }, SCHEMA);
  return correct({ ...answer, concerns: list(answer.concerns) as Point[], strengths: list(answer.strengths) as Point[] }, job, f, limits);
}
