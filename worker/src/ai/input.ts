// What the extension read from Upwork: the job, and the profile applying for it.
// Everything is checked and cut to size here, so the rest can trust it.
type Raw = Record<string, unknown>;

export const text = (value: unknown, max = 500): string =>
  (typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '').trim().slice(0, max);
export const list = (value: unknown, max = 50): unknown[] => (Array.isArray(value) ? value.slice(0, max) : []);
export const object = (value: unknown): Raw => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Raw) : {});
export const texts = (value: unknown, max = 50, length = 100) => list(value, max).map((v) => text(v, length)).filter(Boolean);
/** A number, or null when Upwork didn't show one. Reads "$1,200.50", "12K" and "50+". */
export function number(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const m = /(\d[\d,]*(?:\.\d+)?)\s*([km])?/i.exec(text(value));
  return m ? Number(m[1]!.replace(/,/g, '')) * ({ k: 1e3, m: 1e6 }[m[2]?.toLowerCase() ?? ''] ?? 1) : null;
}

// ── The job ──────────────────────────────────────────────────────────────
export interface JobPost {
  title: string; description: string; skills: string; budget: string; timeline: string; location: string;
  clientName: string; reviews: string; hourly: boolean; fixed: boolean; budgetAmount: number | null;
  stats: Raw;
  /** What the post asks an applicant to say or show, without what the form asks too. */ asked?: string[];
  /** The client's name was found in a review, so the sender should have a look at it. */ fromReview?: boolean;
}

export function readJob(value: unknown): JobPost | null {
  const raw = object(value), stats = object(raw.jobStats);
  const title = text(raw.title, 300), description = text(raw.description, 8000);
  if (!title && !description) return null;
  const budget = text(raw.budget, 200), type = text(stats.jobType), words = `${budget} ${description}`.toLowerCase();
  const hourly = type === 'hourly' || (type !== 'fixed' && /hourly|\/hr|per hour/.test(words));
  const fixed = type === 'fixed' || (!hourly && /fixed.?(price|rate|budget)/.test(words));
  return {
    title, description, budget, hourly, fixed, stats,
    skills: Array.isArray(raw.skills) ? texts(raw.skills).join(', ') : text(raw.skills, 800),
    timeline: text(raw.timeline), location: text(raw.location) || text(stats.clientLocation),
    clientName: text(raw.clientName, 40), reviews: text(raw.reviewText, 3000),
    budgetAmount: number(stats.budgetNum) || number(budget)
  };
}

// ── Who is applying ──────────────────────────────────────────────────────
export interface Project { name: string; url: string; description: string; skills: string; role: string; /** The sender's own words: what was hard about it, and what changed for the client. */ hard?: string; won?: string; /** Its only link opens an admin or sign-in page, which no client should be sent to. */ inside?: boolean }
export interface Applicant {
  agency: boolean; name: string; signOff: string; headline: string; about: string;
  /** Dollars an hour; the middle of the range for an agency. 0 when not set. */
  rate: number; rateText: string;
  jss: string; tier: string; location: string; earnings: string; availability: string;
  skills: string[]; categories: string[]; projects: Project[]; team: string;
  /** What past clients wrote, and past jobs. Only the ones the sender lets letters use. */
  quotes: { text: string; job: string }[]; past: { title: string; company: string; when: string; about: string }[];
  raw: Raw;
}

const link = (value: unknown) => { const url = text(value, 500); return /^https?:\/\/\S+$/i.test(url) ? url : ''; };
/** An admin panel or a sign-in page: nothing a client can look at. */
const isInside = (url: string) => { try { const { hostname, pathname } = new URL(url); return /^admin\./i.test(hostname) || /^\/(?:(?:wp-)?admin|log-?in|sign-?(?:in|up))\b/i.test(pathname); } catch { return true; } };
const best = (urls: unknown[]) => {
  const all = urls.map(link).filter(Boolean), open = all.filter((u) => !isInside(u)).sort((a, b) => Number(/figma\.com/i.test(a)) - Number(/figma\.com/i.test(b)));
  return { url: open[0] ?? '', inside: !open.length && all.length > 0 };
};
const story = (p: Raw) => ({ hard: text(p.hard, 300), won: text(p.won, 300) });
const ELIGIBLE = 'ELIGIBLE';

export function readApplicant(value: unknown, categories: unknown): Applicant | null {
  const who = object(value), raw = object(who.profile), agency = who.type === 'agency';
  const name = text(raw.name, 120);
  if (!name) return null;
  const both = {
    agency, name, raw, categories: texts(categories, 10),
    quotes: list(raw.quotes, 10).map(object).map((q) => ({ text: text(q.text, 400), job: text(q.job, 160) })).filter((q) => q.text.length > 15),
    past: list(raw.past, 8).map(object).map((p) => ({ title: text(p.title, 160), company: text(p.at, 160), when: text(p.when, 60), about: text(p.about, 500) })).filter((p) => p.title && p.company)
  };
  // What they charge depends on the task, so for judging jobs the extension sends a range.
  const span = object(raw.rateRange), from = number(span.from) ?? 0, to = number(span.to) ?? 0;
  const charged = from >= 1 && to > from && to <= 1000 ? { rate: (from + to) / 2, rateText: `$${from} to $${to}/hr, depending on the task` } : null;
  if (agency) {
    const low = number(raw.minRate) ?? 0, high = number(raw.maxRate) ?? 0;
    const place = object(list(raw.locations)[0]), managers = list(raw.managers).length, members = list(raw.members).length;
    return {
      ...both, signOff: name, headline: text(raw.summary, 500), about: text(raw.description, 5000),
      rate: charged?.rate ?? (low && high ? (low + high) / 2 : low || high),
      rateText: charged?.rateText ?? (low && high && low !== high ? `$${low}-$${high}/hr` : low || high ? `$${low || high}/hr` : ''),
      jss: text(raw.jobSuccessScore).replace('%', ''),
      tier: raw.topRatedPlusStatus === ELIGIBLE ? 'Top Rated Plus' : raw.topRatedStatus === ELIGIBLE ? 'Top Rated' : raw.vetted ? 'Vetted' : '',
      location: [text(place.city), text(place.country)].filter(Boolean).join(', '),
      earnings: text(raw.totalEarnings), availability: '', skills: texts(raw.skills),
      team: managers + members ? `${managers + members} member(s) (${managers} manager(s), ${members} contributor(s))` : '',
      projects: list(raw.portfolio, 60).map(object).map((p) => ({ name: text(p.title, 200), ...best([p.url]), description: text(p.description, 1500), skills: '', role: '', ...story(p) })).filter((p) => p.name || p.url)
    };
  }
  const rate = charged?.rate ?? number(raw.hourlyRate) ?? number(raw.rate) ?? 0;
  const skills = texts(raw.skillsArr);
  return {
    ...both, signOff: name.split(/\s+/)[0]!, headline: text(raw.title, 300), about: text(raw.bio, 5000),
    rate, rateText: charged?.rateText ?? (rate ? `$${rate}/hr` : ''),
    jss: text(raw.jss).replace('%', ''), tier: text(raw.tier), location: text(raw.country),
    earnings: text(raw.earnings), availability: text(raw.extra), team: '',
    skills: skills.length ? skills : text(raw.skills, 2000).split(',').map((s) => s.trim()).filter(Boolean),
    projects: list(raw.portfolios ?? raw.portfolio, 60).map(object).map((p) => ({
      name: text(p.title, 200) || text(p.name, 200),
      // A design file only helps on design jobs, so a real product link goes first.
      ...best([...list(p.urls), p.url]),
      description: text(p.desc, 1500), skills: Array.isArray(p.skills) ? texts(p.skills, 8).join(', ') : text(p.skills), role: text(p.role), ...story(p)
    })).filter((p) => p.name || p.url)
  };
}

/** Whole words only, so "Java" doesn't match "JavaScript". */
export function mentions(where: string, skill: string): boolean {
  const word = skill.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?<![a-z0-9+#.])${word}(?![a-z0-9+#]|\\.[a-z0-9])`).test(where.toLowerCase());
}
