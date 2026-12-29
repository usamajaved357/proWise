// What a profile audit can know for sure. Dates, contracts, limits and badges are worked out here,
// never by the AI, and every point says where it comes from: the profile itself, Upwork, or research.
// Upwork doesn't publish how it ranks profiles, so nothing here may claim to know its formula.
import { list, mentions, number, object, text, texts, type Applicant } from './input';

export type Mood = 'ok' | 'warn' | 'bad' | 'info';
/** One checked point. `by` is missing when it was simply read or counted on the profile. */
export interface Proof { mood: Mood; text: string; by?: 'Upwork' | 'Research'; url?: string }
export interface Contract { title: string; from: string; to: string; open: boolean; paid: number | null; rate: number | null; stars: number | null; words: number; skills: string[] }
export type Stage = 'new' | 'early' | 'established';

const HELP = 'https://support.upwork.com/hc/en-us/articles/', SITE = 'https://www.upwork.com/';
/** Upwork's own pages behind each rule, last checked on 29 December 2026. */
export const SOURCES = {
  title: `${SITE}resources/freelancer-headlines`, opening: `${HELP}360016252373`, complete: `${HELP}34924882793107`, badges: `${HELP}360049702614`, topRated: `${HELP}211068468`, plus: `${HELP}360050417233`,
  jss: `${HELP}38437458199059`, uma: `${SITE}blog/uma-recruiter-how-we-built-an-agentic-solution-to-talent-matching-and-hiring`, match: `${SITE}resources/why-are-my-proposals-not-being-viewed`, search: `${SITE}resources/how-upwork-search-feature-helps-clients-freelancers-quickly-connect`,
  badge: `${HELP}40368040805907`, hidden: `${HELP}115003975967`, contact: `${HELP}360051749534`, rising: `${HELP}211063228`, certificates: 'https://www.ifo.de/DocDL/cesifo1_wp7810.pdf', agency: `${HELP}46529030789267`
} as const;

const DAY = 86_400_000;
const day = (value: unknown) => /^\d{4}-\d\d-\d\d/.exec(text(value, 40))?.[0] ?? '';
const since = (from: string, to: string) => Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / DAY));
export const nice = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const usd = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;
const some = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
const and = (items: string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);
/** "iOS" is covered by "iOS Development", and the other way round. */
const covers = (a: string, b: string) => mentions(a, b) || mentions(b, a);

function contractsOf(who: Applicant): Contract[] {
  const read = who.agency
    ? list(object(who.raw.workHistory).items, 40).map(object).map((c) => ({ title: text(c.title, 200), from: day(c.startedOn), to: day(c.endedOn), open: !day(c.endedOn), paid: number(c.totalCost), rate: number(c.hourlyRate), stars: number(c.rating) || null, words: text(c.review, 2000).length, skills: [] as string[] }))
    : list(who.raw.contracts, 40).map(object).map((c) => ({ title: text(c.title, 200), from: day(c.from), to: day(c.to), open: c.open === true, paid: number(c.paid), rate: number(c.rate), stars: number(c.stars) || null, words: number(c.words) ?? 0, skills: texts(c.skills, 12, 60) }));
  return read.filter((c) => c.title || c.from);
}

const MONTHS = 'JanFebMarAprMayJunJulAugSepOctNovDec';
/** The jobs in the employment history, as months since year 0. */
function careerOf(summary: string, today: string) {
  const at = (m: string, y: string) => Number(y) * 12 + MONTHS.indexOf(m) / 3, now = Number(today.slice(0, 4)) * 12 + Number(today.slice(5, 7)) - 1;
  return [...summary.matchAll(/^(.{2,120}?) \| (.{1,120}?) \(([A-Z][a-z]{2}) (\d{4}) - (?:([A-Z][a-z]{2}) (\d{4})|Present)\)/gm)].map((m) => ({ what: m[1]!.trim(), where: m[2]!.trim(), from: at(m[3]!, m[4]!), to: m[5] ? at(m[5], m[6]!) : now }));
}

export type Measured = ReturnType<typeof measure>;
export function measure(who: Applicant, today = new Date().toISOString().slice(0, 10)) {
  const r = who.raw, contracts = contractsOf(who), done = contracts.filter((c) => !c.open), open = contracts.filter((c) => c.open), work = object(r.workHistory);
  const finished = number(who.agency ? work.closedTotal : r.completedJobs) || done.length, jobs = Math.max(number(who.agency ? r.totalJobs : r.jobs) ?? 0, finished + open.length);
  const joined = day(who.agency ? r.memberSinceDateTime : r.memberSince), first = contracts.map((c) => c.from).filter(Boolean).sort()[0] ?? '', last = done.map((c) => c.to).filter(Boolean).sort().at(-1) ?? '';
  // Someone who works on an open contract isn't quiet, so the last paid work counts too.
  const latest = [last, day(r.lastWorked)].filter(Boolean).sort().at(-1) ?? '', running = Math.max(open.length, number(who.agency ? work.activeTotal : r.openContracts) ?? 0);
  // With a contract still running and no date of the last paid work, nobody can say how long it has been quiet.
  const quiet = latest && (day(r.lastWorked) || !running) ? since(latest, today) : null;
  const limit = `${Number(today.slice(0, 4)) - 2}${today.slice(4)}`, recent = done.filter((c) => c.to >= limit).length, whole = done.length >= finished;

  // What clients hired them for, in Upwork's own words, against what the profile says first.
  const tagged = contracts.filter((c) => c.skills.length), counts = new Map<string, number>();
  for (const c of tagged) for (const s of new Set(c.skills)) counts.set(s, (counts.get(s) ?? 0) + 1);
  const hired = [...counts].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n), often = hired.filter((h) => h.n >= Math.max(2, tagged.length * 0.4)).slice(0, 3);
  const says = `${who.headline}`, shown = (name: string, where: string) => mentions(where, name);
  const named = who.skills.filter((s) => shown(s, says)).slice(0, 8), paid = contracts.reduce((t, c) => t + (c.paid ?? 0), 0);
  // Jobs that match what the title names, by number and by money: many small jobs can point one way and the income another.
  const kept = contracts.filter((c) => named.some((s) => shown(s, c.title) || c.skills.some((x) => covers(x, s)))), backed = { names: named.filter((s) => kept.some((c) => shown(s, c.title) || c.skills.some((x) => covers(x, s)))), jobs: kept.length, paid: kept.reduce((t, c) => t + (c.paid ?? 0), 0) };
  const unnamed = tagged.length >= 3 && often.length > 0 && !often.some((h) => shown(h.name, says)), carries = paid > 0 && backed.paid / paid >= 0.3;
  const mismatch = unnamed ? (carries ? 'partly' : 'fully') : '';
  const unproven = tagged.length >= 3 ? named.filter((s) => !contracts.some((c) => shown(s, c.title) || c.skills.some((x) => covers(x, s)))) : [];
  const unlisted = hired.filter((h) => h.n >= 3 && !who.skills.some((s) => covers(s, h.name))).slice(0, 4);

  const biggest = [...open].sort((a, b) => (b.paid ?? 0) - (a.paid ?? 0))[0];
  const waiting = biggest && !biggest.stars && biggest.from && since(biggest.from, today) > 60 && (biggest.paid ?? 0) >= paid * 0.25 && (biggest.paid ?? 0) >= 100 ? { ...biggest, share: Math.round((100 * (biggest.paid ?? 0)) / paid) } : null;
  const rates = contracts.map((c) => c.rate ?? 0).filter((n) => n > 0);

  const career = careerOf(text(r.employmentSummary, 8000), today), years = career.length ? Math.floor((Number(today.slice(0, 4)) * 12 + Number(today.slice(5, 7)) - 1 - Math.min(...career.map((c) => c.from))) / 12) : null;
  const overlaps = career.flatMap((a, i) => career.slice(i + 1).map((b) => ({ a: a.where, b: b.where, months: Math.min(a.to, b.to) - Math.max(a.from, b.from) }))).filter((o) => o.months >= 3);
  const claim = Math.max(0, ...[...`${says}\n${who.about}`.matchAll(/\b(\d{1,2})\+?\s*(?:years?|yrs?)\b(?! ago)/gi)].map((m) => Number(m[1])).filter((n) => n < 50));
  const total = Math.max(number(r.portfolioTotal) ?? 0, number(r.portfolioCount) ?? 0, who.projects.length), read = who.projects.length;
  const contact = /[\w.+-]+@[\w-]+\.[a-z]{2,}|(?:whats?app|telegram|skype|wechat)\s*(?:me|:|at|on|\+?\d)|\+\d[\d\s()-]{8,}/i.exec(who.about)?.[0] ?? '';
  const badge = /plus|vetted/i.test(who.tier) ? 'plus' : /top rated/i.test(who.tier) ? 'top' : /rising/i.test(who.tier) ? 'rising' : '';
  const jss = number(who.jss), stage: Stage = !jobs && !finished && jss === null && !badge ? 'new' : finished < 5 && !/top|plus/.test(badge) ? 'early' : 'established', stars = number(r.avgRating), reviews = number(r.reviewCount) ?? done.filter((c) => c.stars).length;
  return { today, agency: who.agency, contracts, done, open, finished, jobs, joined, first, last, latest, quiet, stage, recent, whole, tagged: tagged.length, hired, often, mismatch, backed, named, unproven, unlisted, paid, waiting, rates, career, years, overlaps, claim, total, read, contact, badge, jss, stars, reviews,
    certificates: number(r.certificationCount) ?? 0, verified: r.idVerified === true, video: r.hasVideoIntro === true, linked: r.githubLinked === true || r.stackOverflowLinked === true, openForWork: text(r.openForWork, 20), summary: text(r.aiSummary, 900) };
}

// ── The points under each section ────────────────────────────────────────
const point = (mood: Mood, words: string, by?: Proof['by'], url?: string): Proof => ({ mood, text: words, ...(by ? { by, url } : {}) });
const times = (h: { name: string; n: number }) => `${h.name} (${h.n})`;

export function proofs(who: Applicant, m: Measured): Record<string, Proof[]> {
  const out: Record<string, Proof[]> = {}, add = (id: string, ...points: (Proof | false | null | undefined | '' | 0)[]) => { (out[id] ??= []).push(...points.filter((p): p is Proof => !!p)); };
  const months = m.joined ? Math.floor(since(m.joined, m.today) / 30.44) : null, here = months === null ? '' : months < 24 ? some(months, 'month') : `${Math.floor(months / 12)} years`;
  const long = m.quiet !== null && m.quiet > 90, activity = m.latest && (m.quiet === null ? `Your last finished job we can see ended on ${nice(m.latest)}, and you have work running.` : `Your last paid work we can see was on ${nice(m.latest)}, ${some(m.quiet, 'day')} ago.`);
  const wait = m.waiting && point('warn', `${usd(m.waiting.paid ?? 0)}, ${m.waiting.share}% of what your contracts show, is in "${m.waiting.title}". It has been open since ${nice(m.waiting.from)} and has no public review yet.`);

  if (m.agency) {
    const r = who.raw, services = list(r.services).length, clients = list(r.featuredClients).length, members = list(r.members).length + list(r.managers).length;
    add('summary', who.headline ? point('ok', `Your tagline has ${who.headline.length} characters.`) : point('bad', 'You have no tagline. An agency needs one to be found in search.', 'Upwork', SOURCES.agency));
    add('description', who.about ? point(who.about.length < 300 ? 'warn' : 'ok', `Your description has ${who.about.length.toLocaleString('en-US')} characters.`) : point('bad', 'You have no description.'), m.contact && point('bad', `It shows contact details ("${m.contact}"). Upwork doesn't allow those on a profile.`, 'Upwork', SOURCES.contact));
    add('skills', point(who.skills.length < 5 ? 'warn' : 'ok', `You list ${who.skills.length} of the 15 skills an agency can have.`, 'Upwork', SOURCES.agency));
    add('services', point(services ? 'ok' : 'bad', services ? `You list ${services} of 10 services.` : 'You list no services. An agency needs at least one to be found.', 'Upwork', SOURCES.agency));
    add('portfolio', point(m.total >= 5 ? 'ok' : 'warn', `You have ${some(m.total, 'project')}${who.projects.some((p) => !p.url) ? `, ${who.projects.filter((p) => !p.url).length} without a link` : ''}.`));
    add('featuredClients', point(clients ? 'ok' : 'info', clients ? `You show ${some(clients, 'client')}.` : 'You show no clients.'));
    add('workHistory', point(m.finished ? 'ok' : 'info', m.finished ? `${some(m.finished, 'finished contract')}${here ? ` in ${here} on Upwork` : ''}.` : `No finished contracts yet${here ? ` after ${here} on Upwork` : ''}.`), activity && point(long ? 'warn' : 'ok', activity), wait);
    add('credibility', m.jss !== null ? point(m.jss >= 90 ? 'ok' : 'bad', `Your Job Success Score is ${m.jss}%. Agency badges start at 90%.`, 'Upwork', SOURCES.topRated) : point('info', 'No Job Success Score yet. It needs results from at least two clients.', 'Upwork', SOURCES.jss),
      m.badge ? point('ok', `You hold ${who.tier}.`) : point('info', 'Top Rated for agencies needs a score of 90% and $10,000 earned in 12 months.', 'Upwork', SOURCES.topRated));
    add('team', point(members && (number(r.numberOfEmployees) ?? 0) <= members * 2 ? 'ok' : 'warn', members ? `Clients see ${some(members, 'person', 'people')} in your team${text(r.numberOfEmployees) ? `, and you state a size of ${text(r.numberOfEmployees)}` : ''}.` : 'No team members are visible.'));
    add('positioning', who.rateText ? point('ok', `Your rate is ${who.rateText}.`) : point('warn', 'No rate is set. An agency needs one to be found.', 'Upwork', SOURCES.agency), m.rates.length > 1 && point('info', `Your hourly contracts were at ${usd(Math.min(...m.rates))} to ${usd(Math.max(...m.rates))} an hour.`));
    return out;
  }

  const n = who.headline.length;
  add('title', !n ? point('bad', 'You have no title.') : point(n > 70 ? 'bad' : 'ok', `Your title has ${n} of 70 characters.${n > 70 ? ' Upwork cuts the rest.' : ''}`, 'Upwork', SOURCES.title),
    m.mismatch && point(m.mismatch === 'fully' ? 'bad' : 'warn', `Clients hired you for ${and(m.often.map(times))} across ${some(m.tagged, 'job')}. Your title names none of these.`),
    m.backed.jobs > 0 && m.paid > 0 && point('ok', `It does name ${and(m.backed.names)}, which show in ${some(m.backed.jobs, 'job')} worth ${usd(m.backed.paid)}, ${Math.round((100 * m.backed.paid) / m.paid)}% of what your contracts show.`),
    m.tagged >= 3 && !m.mismatch && m.often.length > 0 && point('ok', `Your title names what clients hire you for: ${and(m.often.filter((h) => mentions(who.headline, h.name)).map(times))}.`),
    m.unproven.length && point('warn', `Your title also names ${and(m.unproven)}, but no Upwork job of yours shows ${m.unproven.length === 1 ? 'it' : 'them'} yet.`));
  add('bio', !who.about ? point('bad', 'You have no overview.') : point(who.about.length < 300 ? 'warn' : 'ok', `Your overview has ${who.about.length.toLocaleString('en-US')} characters. Search shows only about the first 250.`, 'Upwork', SOURCES.opening),
    m.contact && point('bad', `It shows contact details ("${m.contact}"). Upwork doesn't allow those on a profile.`, 'Upwork', SOURCES.contact),
    m.claim && m.years !== null && m.claim > m.years + 1 && point('bad', `You state ${m.claim} years, but the oldest job you list started ${m.years ? `${some(m.years, 'year')} ago` : 'less than a year ago'}.`));
  add('skills', point(who.skills.length < 10 ? 'warn' : 'ok', `You list ${some(who.skills.length, 'skill')}. Upwork uses skills to match you with jobs.`, 'Upwork', SOURCES.match), m.unlisted.length && point('warn', `Your jobs also show ${and(m.unlisted.map(times))}, which your list leaves out.`));
  const loose = who.projects.filter((p) => !p.url).length;
  add('portfolio', point(m.total >= 5 ? 'ok' : m.total ? 'warn' : 'bad', m.total ? `You have ${some(m.total, 'project')}.` : 'You have no projects.'), m.total > 0 && point('info', "Portfolio depth is one of the things Upwork's Uma Recruiter looks at.", 'Upwork', SOURCES.uma),
    m.read < m.total && point('info', `This audit read ${m.read} of them, because Upwork shows a few at a time. Open the other portfolio pages and press Sync on each to have them read too.`), loose > 0 && point('warn', `${some(loose, 'project')} ${loose === 1 ? 'has' : 'have'} no link.`));
  add('history', m.stage === 'new' ? point('info', `No finished jobs yet${here ? ` after ${here} on Upwork` : ''}. This isn't counted against you.`) : !m.finished ? point('info', "We couldn't read your finished jobs. Press Sync on your Upwork profile, then audit again.") : point('ok', `${some(m.finished, 'finished job')}${m.first ? ` since ${nice(m.first)}` : ''}${m.joined ? `. You joined Upwork on ${nice(m.joined)}` : ''}.`),
    m.whole && m.finished > 0 && m.last && point(m.recent < 2 ? 'warn' : 'ok', `${some(m.recent, 'job')} ended in the last 24 months, the longest period the Job Success Score looks at.`, 'Upwork', SOURCES.jss), activity && point(long ? 'warn' : 'ok', activity), wait,
    m.tagged > 0 && point('info', "Upwork's Uma Recruiter picks the past jobs most like the client's, not your whole history.", 'Upwork', SOURCES.uma), m.summary && point('info', `Upwork's own AI sums up your jobs like this: "${m.summary.slice(0, 150).replace(/\s+\S*$/, '')}…"`));
  add('credibility', m.jss !== null ? point(m.jss >= 90 ? 'ok' : 'bad', `Your Job Success Score is ${m.jss}%. Badges start at 90%, and Upwork uses it when it matches you.`, 'Upwork', SOURCES.match) : point('info', 'No Job Success Score yet. It needs results from at least two clients, so this isn\'t counted against you.', 'Upwork', SOURCES.jss),
    m.reviews > 0 && m.stars !== null && point(m.stars >= 4.8 ? 'ok' : 'warn', `${some(m.reviews, 'review')}, ${m.stars.toFixed(1)} stars on average.`), point(m.verified ? 'ok' : 'warn', m.verified ? 'Your ID is verified.' : "We didn't see an ID check on your profile."),
    m.badge ? point('ok', `You hold ${who.tier}.`) : m.stage !== 'new' && point('info', 'Top Rated needs a score of 90%, $1,000 earned in 12 months, a complete profile and a first job more than 90 days ago.', 'Upwork', SOURCES.topRated),
    m.badge === 'top' && point('info', 'Top Rated Plus needs more than $10,000 in 12 months and one large contract, $15,000 in web, mobile and software.', 'Upwork', SOURCES.plus), m.stage !== 'established' && !m.badge && point('info', 'Rising Talent is possible before you have a score.', 'Upwork', SOURCES.rising));
  add('certificates', point('ok', m.certificates ? `You list ${some(m.certificates, 'certificate')}.` : 'You list no certificates.'), point('info', 'In a study of 46,791 freelancers, a certificate helped most after a few jobs, little before the first, and hardly at all with a long record.', 'Research', SOURCES.certificates));
  const absent = [!text(r(who, 'education')) && 'education', !m.certificates && 'a certificate', !m.linked && 'a linked account', !m.video && 'an intro video'].filter(Boolean) as string[];
  add('completeness', m.badge ? point('ok', `${who.tier} needs a 100% complete profile, so yours is complete.`, 'Upwork', SOURCES.badges) : point(complete(who, m) >= 100 ? 'ok' : 'warn', complete(who, m) >= 100 ? 'Your profile looks 100% complete.' : `Your profile looks about ${complete(who, m)}% complete. Upwork says a complete one ranks higher, and badges need 100%.`, 'Upwork', SOURCES.complete),
    absent.length > 0 && point('info', `Not seen: ${and(absent)}. ${m.badge || complete(who, m) >= 100 ? 'Optional.' : 'Each one adds to the total.'}`),
    /paus|off|inact/i.test(m.openForWork) && point('info', `"Open for work" is ${m.openForWork.toLowerCase()}. It's a paid ad. Upwork says it doesn't change your place in search, but clients can filter by it.`, 'Upwork', SOURCES.badge),
    m.badge && long && point('warn', `Your badge needs activity in the last 90 days, and your last paid work we can see was ${m.quiet} days ago. Stay active, for example with a proposal.`, 'Upwork', SOURCES.topRated),
    m.stage === 'new' && months !== null && months >= 3 && point('warn', 'Upwork can hide new profiles that send no proposal in their first 90 days.', 'Upwork', SOURCES.hidden), m.quiet !== null && m.quiet > 540 && point('bad', 'Upwork hides profiles that earn nothing for two years.', 'Upwork', SOURCES.hidden));
  add('positioning', who.rate > 0 ? point('ok', `Your rate is ${who.rateText}.`) : point('warn', 'We saw no rate on your profile.'), m.rates.length > 0 && point(who.rate > Math.max(...m.rates) * 1.2 || who.rate < Math.min(...m.rates) ? 'warn' : 'ok', `Your ${some(m.rates.length, 'hourly job')} paid ${Math.min(...m.rates) === Math.max(...m.rates) ? usd(m.rates[0]!) : `${usd(Math.min(...m.rates))} to ${usd(Math.max(...m.rates))}`} an hour. Clients can see that.`),
    m.mismatch === 'fully' && point('bad', `You present one kind of work and are hired for another: ${and(m.often.map((h) => h.name))}.`),
    m.mismatch === 'partly' && point('warn', `Most of your jobs are ${and(m.often.map((h) => h.name))}, but ${Math.round((100 * m.backed.paid) / m.paid)}% of your income comes from ${and(m.backed.names)}. Your profile should show both.`), point('info', "Search results also depend on each client's price range and hiring history, so nobody has one fixed rank.", 'Upwork', SOURCES.search));
  return out;
}
const r = (who: Applicant, key: string) => who.raw[key];

/** Upwork's own sum: four things every profile needs make half, and the rest can come from many places. */
export function complete(who: Applicant, m: Measured): number {
  const jobs = Math.max(number(r(who, 'employmentCount')) ?? 0, m.career.length), schools = text(r(who, 'education'), 1500).split(' | ').filter(Boolean).length;
  const must = who.about && jobs && who.skills.length ? 50 : [who.about, jobs, who.skills.length].filter(Boolean).length * 12 + 12;
  return Math.min(100, must + Math.min(20, m.total * 5) + Math.min(20, Math.max(0, jobs - 1) * 10) + Math.min(20, schools * 10) + Math.min(10, m.certificates * 5) + (m.video ? 10 : 0) + (m.linked ? 10 : 0) + (who.skills.length > 1 ? 10 : 0) + (text(r(who, 'otherExperience')) ? 5 : 0));
}

// ── The scores that need no opinion ──────────────────────────────────────
const within = (n: number) => Math.round(Math.min(10, Math.max(0, n)) * 2) / 2;
/** Scores worked out from the facts, and the most the others can get. `null` means: too early to say, so it isn't counted. */
export function verdicts(who: Applicant, m: Measured): { scores: Record<string, number | null | undefined>; caps: Record<string, number> } {
  const quiet = m.quiet ?? 0, late = m.quiet === null ? 0 : quiet > 365 ? -2.5 : quiet > 180 ? -1 : quiet <= 60 ? 1 : 0;
  const record = m.finished >= 26 ? 9 : m.finished >= 11 ? 8 : m.finished >= 6 ? 7 : m.finished >= 3 ? 5.5 : 4;
  const history = m.stage === 'new' ? null : !m.finished ? undefined : within(record + late - (m.waiting ? 0.5 : 0) - (m.stars !== null && m.stars < 4.5 ? 2 : 0));
  const trust = m.jss === null && !m.badge && m.reviews < 2 ? null : within((m.jss === null ? 5 : m.jss >= 90 ? 6 : m.jss >= 80 ? 4 : 2) + (m.badge === 'plus' ? 2 : m.badge === 'top' ? 1.5 : m.badge ? 1 : 0) + (m.verified || m.agency ? 1 : 0) + (m.reviews >= 5 && (m.stars ?? 0) >= 4.8 ? 1 : m.reviews ? 0.5 : 0));
  if (m.agency) return { scores: { workHistory: history, credibility: trust }, caps: { portfolio: m.total ? 10 : 2, services: list(who.raw.services).length ? 10 : 1, ...(m.contact ? { description: 4 } : {}) } };
  const caps: Record<string, number> = { skills: who.skills.length < 5 ? 3 : who.skills.length < 10 ? 6 : 10, portfolio: [2, 3.5, 5, 6.5, 6.5][m.total] ?? 10 };
  if (who.headline.length > 70) caps.title = 4; else if (m.mismatch) caps.title = m.mismatch === 'fully' ? 6 : 7;
  if (m.contact) caps.bio = 4; else if (m.claim && m.years !== null && m.claim > m.years + 1) caps.bio = 5;
  if (m.mismatch) caps.positioning = m.mismatch === 'fully' ? 5.5 : 7;
  return { scores: { history, credibility: trust, certificates: [6, 7.5][m.certificates] ?? 9, completeness: within((m.badge ? 100 : complete(who, m)) / 10 - (m.video ? 0 : 0.5) - (quiet > 365 ? 1.5 : 0)) }, caps };
}

/** The facts as the AI gets them. It may use them, and may not argue with them. */
export function factSheet(who: Applicant, m: Measured): string {
  const { scores, caps } = verdicts(who, m), points = proofs(who, m), stage = { new: 'NEW: no finished jobs yet. Judge only what they can control. Missing reviews, score or badges are normal, never a fault.', early: 'EARLY: a few finished jobs. One more good review matters most.', established: 'ESTABLISHED: judge the record they have, above all the recent part.' }[m.stage];
  return `FACTS WORKED OUT BY CODE. They are true: use them, never contradict them, never count or compute them again.
STAGE: ${stage}
${Object.entries(points).map(([id, list]) => `[${id}]${scores[id] === null ? ' TOO EARLY TO SCORE' : scores[id] !== undefined ? ` SCORE FIXED AT ${scores[id]}` : caps[id] !== undefined && caps[id]! < 10 ? ` SCORE AT MOST ${caps[id]}` : ''}\n${list.map((p) => `- ${p.text}${p.by ? ` (source: ${p.by})` : ''}`).join('\n')}`).join('\n')}
${m.contracts.length ? `CONTRACTS ON UPWORK (newest first):\n${m.contracts.map((c) => `- "${c.title}" ${c.from}${c.open ? ' to now, OPEN' : ` to ${c.to}`}${c.paid !== null ? `, ${usd(c.paid)}` : ''}${c.rate ? ` at ${usd(c.rate)}/hr` : ''}${c.stars ? `, ${c.stars} stars` : ', no review'}${c.skills.length ? ` | ${c.skills.join(', ')}` : ''}`).join('\n')}` : ''}
${m.overlaps.length ? `JOBS THAT OVERLAP IN THE EMPLOYMENT HISTORY: ${m.overlaps.map((o) => `${o.a} and ${o.b}, ${o.months} months`).join('; ')}` : ''}`.trim();
}
