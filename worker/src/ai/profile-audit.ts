// Profile audits: every section of a freelancer or agency profile, scored and with a fix to paste.
import type { Env } from '../env';
import { AiFailed, askForJson } from './claude';
import { list, number, object, text, texts, type Applicant } from './input';
import { PROFILE_AGENCY } from './prompts/profile-agency';
import { PROFILE_FREELANCER } from './prompts/profile-freelancer';

export interface Section { id: string; label: string; score: number; verdict: string; short: string; now: string | null; finding: string; fix: string | null }
/** What the person is aiming for, so the fixes point the right way. */
export interface Aim { field: string; rate: number | null }
export interface ProfileAudit {
  overallScore: number; status: string; headline: string; sections: Section[];
  topWins: string[]; topFixes: { priority: number; action: string; impact: string }[]; rateInsight: string;
}

/** How much each section counts. The same numbers are in the prompts; each list adds up to 1. */
export const WEIGHTS = {
  freelancer: { title: 0.08, bio: 0.15, skills: 0.08, portfolio: 0.15, history: 0.15, credibility: 0.08, certificates: 0.08, completeness: 0.08, positioning: 0.15 },
  agency: { summary: 0.1, description: 0.12, skills: 0.08, services: 0.08, portfolio: 0.15, featuredClients: 0.07, workHistory: 0.12, credibility: 0.1, team: 0.1, positioning: 0.08 }
} as const;

const STATUS: [number, string][] = [[9, 'Elite'], [7.5, 'Strong'], [6, 'Good'], [4.5, 'Average'], [3, 'Weak'], [0, 'Critical']];

const schemaFor = (ids: string[]) => ({
  type: 'object',
  properties: {
    overallScore: { type: 'number' },
    status: { type: 'string', enum: STATUS.map(([, name]) => name) },
    headline: { type: 'string' },
    sections: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', enum: ids }, label: { type: 'string' }, score: { type: 'number' },
          verdict: { type: 'string', enum: ['Strong', 'Good', 'Weak', 'Critical'] },
          short: { type: 'string', description: 'The finding in 2 to 5 plain words, like "No niche yet" or "2 without links"' },
          now: { type: ['string', 'null'], description: 'The weakest line of this section, copied exactly from the profile, up to 120 characters. null when the section is empty or there is nothing to replace.' },
          finding: { type: 'string' },
          fix: {
            type: ['string', 'null'],
            description: 'The literal, ready-to-copy replacement text itself: the full rewritten tagline/description/skill list/rate range/etc., at least 40 characters, not merely a sentence promising one. Never end on a colon or "like:" with the actual suggestion missing. null only if nothing needs to change.'
          }
        },
        required: ['id', 'label', 'score', 'verdict', 'short', 'now', 'finding', 'fix'], additionalProperties: false
      }
    },
    topWins: { type: 'array', items: { type: 'string' } },
    topFixes: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          priority: { type: 'number' },
          action: { type: 'string', description: 'The concrete replacement itself, verb-first, at least 40 characters: exact text/number/name, never a truncated lead-in with the suggestion missing.' },
          impact: { type: 'string', enum: ['High', 'Medium', 'Low'] }
        },
        required: ['priority', 'action', 'impact'], additionalProperties: false
      }
    },
    rateInsight: { type: 'string' }
  },
  required: ['overallScore', 'status', 'headline', 'sections', 'topWins', 'topFixes', 'rateInsight'], additionalProperties: false
});

// ── What the profile says ────────────────────────────────────────────────
const LONG = 12_000;
const orElse = (value: unknown, otherwise: string, max = 500) => text(value, max) || otherwise;
/** Dates on a profile only mean something next to today's. */
const today = () => new Date().toISOString().slice(0, 10);
const yes = (value: unknown) => (value ? 'Yes' : 'No');

/** What changed since last time, so a repeat audit gives credit for it. */
function history(raw: Record<string, unknown>): string {
  const before = object(raw.previousAudit), sections = list(before.sections, 12).map(object), changes = text(raw.profileChanges, 4000);
  return [
    changes && `CHANGES SINCE LAST AUDIT (code-verified — this is ground truth for what actually changed; do not re-derive it yourself):\n${changes}\n`,
    sections.length
      ? `PREVIOUS AUDIT (score was ${number(before.overallScore) ?? '?'}/10) — this is a re-audit of a profile you scored before. Compare every item below against the CURRENT profile data above and check whether each suggestion was actually implemented:\n${sections
        .map((s) => `- ${text(s.label, 60)} (scored ${number(s.score) ?? '?'}/10): finding was "${text(s.finding, 600)}" — fix suggested was "${text(s.fix, 800)}"`).join('\n')}`
      : 'PREVIOUS AUDIT: None — this is the first audit of this profile.'
  ].filter(Boolean).join('\n');
}

function describeFreelancer(who: Applicant): string {
  const p = who.raw, count = (value: unknown, items: unknown) => number(value) ?? list(items, 500).length;
  return `Audit this Upwork freelancer profile:

TODAY: ${today()}
NAME: ${who.name}
TITLE: ${who.headline || 'Not set'}
HOURLY RATE: ${who.rateText || 'Unknown'}
COUNTRY: ${who.location || 'Unknown'}
JSS: ${who.jss ? `${who.jss}%` : 'None'}
BADGE: ${who.tier || 'None'}
TOTAL EARNINGS: ${who.earnings || 'Unknown'}
TOTAL JOBS: ${orElse(p.jobs, '0')}
TOTAL HOURS: ${orElse(p.hours, '0')}
COMPLETED JOBS: ${orElse(p.completedJobs, orElse(p.jobs, '0'))}
AVERAGE RATING: ${orElse(p.avgRating, 'Unknown — do not assume one')}
REVIEW COUNT: ${orElse(p.reviewCount, '0')}

BIO/OVERVIEW:
${orElse(p.bio, 'Not provided', LONG)}

SKILLS the freelancer has actually added to their profile (${who.skills.length} total) — this is the ONLY skills list you may critique or suggest changes to:
${who.skills.join(', ') || 'None listed'}

UMA AI-INFERRED "SKILLS USED" TAGS (context only — do NOT critique, do NOT suggest removing/replacing, do NOT imply the freelancer added these): Upwork auto-generates these tags from completed job history and displays them under the Work History summary. They are not part of the freelancer's editable Skills section and cannot be changed by the freelancer. Use them only to understand what kind of work the freelancer has completed, never as a finding or fix target:
${texts(p.umaSkillTags).join(', ') || 'None shown'}

PORTFOLIO ITEMS: ${count(p.portfolioCount, p.portfolioTitles)}
PORTFOLIO DETAILS: ${texts(p.portfolioTitles, 60, 1500).join('; ') || 'None'}

PROJECT CATALOG ITEMS: ${count(p.projectCatalogCount, p.catalogTitles)}
PROJECT CATALOG: ${texts(p.catalogTitles, 40, 300).join('; ') || 'None'}

WORK HISTORY REVIEWS (sample):
${orElse(p.reviewsText, 'None available', LONG)}

TESTIMONIALS: ${orElse(p.testimonialCount, '0')}
${text(p.testimonials, 6000)}

CERTIFICATIONS: ${orElse(p.certificationCount, '0')}
${orElse(p.certifications, 'None', 4000)}

EMPLOYMENT HISTORY: ${orElse(p.employmentCount, '0')} positions
${text(p.employmentSummary, 6000)}

OTHER EXPERIENCE:
${orElse(p.otherExperience, 'None listed', 4000)}

EDUCATION: ${orElse(p.education, 'Not listed', 1500)}
LANGUAGES: ${orElse(p.languages, 'Not listed')}
RESPONSE TIME: ${orElse(p.responseTime, 'Unknown')}
AVAILABILITY: ${orElse(p.availability, 'Unknown')}
VIDEO INTRO: ${yes(p.hasVideoIntro)}
ID VERIFICATION: ${p.idVerified ? 'Verified' : 'Not verified'}
GITHUB LINKED: ${yes(p.githubLinked)}
STACKOVERFLOW LINKED: ${yes(p.stackOverflowLinked)}

AI-GENERATED SUMMARY (Upwork):
${orElse(p.aiSummary, 'None', 3000)}

${history(p)}

Score all 9 sections honestly. Be specific about findings and fixes.`;
}

function describeAgency(who: Applicant): string {
  const a = who.raw, work = object(a.workHistory);
  const items = (value: unknown, line: (item: Record<string, unknown>) => string, none = 'None listed') => list(value, 60).map((v) => `- ${line(object(v))}`).join('\n') || none;
  const person = (m: Record<string, unknown>) => `${text(m.name, 100)} (JSS: ${orElse(m.jss, 'N/A')}, Top Rated: ${orElse(m.topRatedStatus, 'none')}, Top Rated Plus: ${orElse(m.topRatedPlusStatus, 'none')})`;
  const total = (value: unknown) => `(${list(value, 500).length} total)`;
  const earnings = number(a.totalEarnings);
  return `Audit this Upwork agency profile:

TODAY: ${today()}
NAME: ${who.name}
SUMMARY/TAGLINE: ${who.headline || 'Not set'}
JOB SUCCESS SCORE: ${who.jss || 'None'}
TOP RATED STATUS: ${orElse(a.topRatedStatus, 'None')}
TOP RATED PLUS STATUS: ${orElse(a.topRatedPlusStatus, 'None')}
VETTED: ${yes(a.vetted)}
RATE RANGE: ${who.rateText || 'Unknown'}
MINIMUM PROJECT SIZE: ${orElse(a.minimumProjectSize, 'Unknown')}
TOTAL JOBS: ${orElse(a.totalJobs, '0')}
TOTAL EARNINGS: ${earnings === null ? 'Unknown' : `$${earnings}`}
TOTAL HOURS: ${orElse(a.totalHours, 'Unknown')}
MEMBER SINCE: ${orElse(a.memberSinceDateTime, 'Unknown')}
NUMBER OF EMPLOYEES (claimed): ${orElse(a.numberOfEmployees, 'Unknown')}
YEAR FOUNDED: ${orElse(a.agencyYearFounded, 'Unknown')}
CLIENT FOCUS: ${texts(a.clientFocus).join(', ') || 'Not set'}
LANGUAGES: ${texts(a.languages).join(', ') || 'Not set'}
LOCATIONS: ${list(a.locations, 20).map(object).map((l) => [l.city, l.state, l.country].map((v) => text(v, 80)).filter(Boolean).join(', ')).join(' | ') || 'Not set'}

DESCRIPTION:
${orElse(a.description, 'Not provided', LONG)}

SKILLS (${who.skills.length} total) — this is the ONLY skills list you may critique or suggest changes to:
${who.skills.join(', ') || 'None listed'}

SERVICES ${total(a.services)}:
${items(a.services, (s) => `${text(s.occupation, 200)}: ${text(s.description, 1500)}`)}

FEATURED CLIENTS ${total(a.featuredClients)}:
${items(a.featuredClients, (c) => `${text(c.name, 200)}: ${text(c.description, 1500)}`)}

PORTFOLIO ${total(a.portfolio)}:
${who.projects.map((p) => `- ${p.name}${p.url ? ` [${p.url}]` : ' [no project URL]'}\n  ${p.description}`).join('\n') || 'None listed'}

WORK HISTORY — ${number(work.closedTotal) ?? 0} closed contracts, ${number(work.activeTotal) ?? 0} active (sample below, not the full history):
${items(work.items, (i) => `"${text(i.title, 200)}" (${text(i.status, 40)}, ${text(i.jobType, 40)}${number(i.rating) ? `, ${number(i.rating)}★` : ''})${text(i.review) ? `: "${text(i.review, 1000)}"` : ''}`, 'None available')}

AWARDS ${total(a.awards)}:
${items(a.awards, (w) => `${text(w.name, 200)}: ${text(w.description, 500)}`)}

AGENCY OWNER: ${text(object(a.owner).name) ? person(object(a.owner)) : 'Unknown'}

BUSINESS MANAGERS ${total(a.managers)}:
${items(a.managers, person)}

AGENCY MEMBERS ${total(a.members)}:
${items(a.members, person)}

${history(a)}

Score all 10 sections honestly. Be specific about findings and fixes.`;
}

// ── The score ────────────────────────────────────────────────────────────
/** The total is worked out here from the sections, because the AI's own arithmetic drifts. */
export function score(audit: ProfileAudit, weights: Record<string, number>): ProfileAudit {
  const seen = new Set<string>();
  const sections = audit.sections.filter((s) => s.id in weights && !seen.has(s.id) && seen.add(s.id)).map((s) => ({ ...s, score: Math.min(10, Math.max(0, s.score)) }));
  if (sections.length < Object.keys(weights).length) throw new AiFailed('AI_FAILED', `only ${sections.length} sections came back`);
  const overallScore = Math.round(sections.reduce((sum, s) => sum + s.score * weights[s.id]!, 0) * 10) / 10;
  return { ...audit, sections, overallScore, status: STATUS.find(([from]) => overallScore >= from)![1], topWins: audit.topWins.slice(0, 3), topFixes: audit.topFixes.slice(0, 5) };
}

const flat = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();

export async function auditProfile(env: Env, who: Applicant, aim: Aim, signal?: AbortSignal): Promise<ProfileAudit> {
  const weights = who.agency ? WEIGHTS.agency : WEIGHTS.freelancer;
  const profile = who.agency ? describeAgency(who) : describeFreelancer(who);
  const goal = [aim.field && `Work they want more of: ${aim.field}`, aim.rate && `Hourly rate they want to reach: $${aim.rate}`].filter(Boolean).join('\n');
  const answer = await askForJson<ProfileAudit>({
    env, job: 'profile', signal, cache: true, maxTokens: 16_000,
    system: who.agency ? PROFILE_AGENCY : PROFILE_FREELANCER, user: goal ? `${profile}\n\nWHAT THEY ARE AIMING FOR — point every fix this way, but never claim work the profile does not show. Say so if the rate is not realistic yet:\n${goal}` : profile
  }, schemaFor(Object.keys(weights)));
  const result = score(answer, weights), shown = flat(profile);
  // A quote is only shown as theirs when it really is on the profile.
  return { ...result, sections: result.sections.map((s) => ({ ...s, now: s.now && shown.includes(flat(s.now).replace(/^["“]|["”.…]+$/g, '')) ? s.now : null })) };
}
