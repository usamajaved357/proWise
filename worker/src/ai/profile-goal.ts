// A profile audit for work someone wants next, instead of the work they already do. The AI says which
// jobs and projects show that work; the scores that follow from it are worked out here, the same way for everyone.
import { list, number, object, text, texts, type Applicant } from './input';
import { verdicts, type Measured, type Proof } from './profile-facts';

export interface Goal {
  role: string; way: 'add' | 'move';
  /** What clients of this work ask for, and in how many of the `jobs` the person checked. `n` is null when it wasn't counted. */
  words: { word: string; n: number | null }[]; jobs: number;
  /** Words they told us they use, although their profile doesn't show them yet. */
  uses: string[];
}
/** What the AI adds to an audit for a goal. Jobs and projects are numbered as in the message. */
export interface GoalDraft {
  jobs: { n: number; fit: 'full' | 'partly' }[]; projects: { n: number; fit: 'full' | 'partly' }[];
  proves: Item[]; helps: Item[]; missing: Item[]; bridge: { job: string; why: string };
}
export interface Item { name: string; why: string }
export interface GoalResult {
  role: string; way: Goal['way'];
  /** The same profile, judged on the work already done. */
  today: number;
  proves: Item[]; helps: Item[]; missing: Item[]; bridge: { job: string; why: string };
  /** The score of the work history now, and after one and two reviewed jobs of this kind. Null for someone without jobs. */
  record: { now: number; one: number; two: number } | null;
}

export function readGoal(value: unknown): Goal | null {
  const raw = object(value), role = text(raw.role, 60).replace(/\s+/g, ' ');
  if (!role) return null;
  const jobs = Math.min(200, Math.max(0, Math.round(number(raw.jobs) ?? 0)));
  const words = list(raw.words, 16).map(object).map((w) => { const n = number(w.n); return { word: text(w.word, 40), n: n === null ? null : Math.min(jobs, Math.max(0, Math.round(n))) }; }).filter((w) => w.word);
  return { role, way: raw.way === 'move' ? 'move' : 'add', words, jobs, uses: texts(raw.uses, 16, 40) };
}

/** One spelling for the same thing: "RESTful APIs" is "REST API", and "React" is not "React Native". The extension does the same. */
const SAME: [RegExp, string][] = [[/react[\s-]native/g, 'reactnative'], [/(?<=[a-z])\.?js\b/g, ''], [/\brestful\b/g, 'rest'], [/\bpostgresql\b/g, 'postgres'], [/\badmin panel/g, 'admin dashboard'], [/\bfront[\s-]end/g, 'frontend'], [/\bback[\s-]end/g, 'backend'], [/\bfull[\s-]stack/g, 'fullstack'], [/\be-commerce/g, 'ecommerce']];
const plain = (s: string) => ` ${SAME.reduce((t, [from, to]) => t.replace(from, to), s.toLowerCase()).replace(/[^a-z0-9+#.]+/g, ' ').replace(/\.(?=\s|$)/g, ' ').replace(/(?<=[a-z]{3})(?<!s)s(?= |$)/g, '').replace(/\s+/g, ' ').trim()} `;
export const names = (where: string, word: string) => { const w = plain(word); return w.trim().length > 0 && plain(where).includes(w); };

const some = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
const brief = (s: string) => (s.length > 60 ? `${s.slice(0, 60).replace(/\s+\S*$/, '')}…` : s);
const and = (items: string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);
/** The same section has another name on an agency's profile. */
const ids = (agency: boolean) => (agency ? { title: 'summary', bio: 'description', history: 'workHistory' } : { title: 'title', bio: 'bio', history: 'history' });

/** Everything on the profile that can show a word. */
export function shownOn(who: Applicant, m: Measured): string {
  const r = who.raw;
  return [who.headline, who.about, who.skills.join(', '), ...who.projects.map((p) => `${p.name} ${p.description} ${p.skills} ${p.role}`), ...m.contracts.map((c) => `${c.title} ${c.skills.join(', ')}`),
    text(r.reviewsText, 12_000), text(r.employmentSummary, 8000), text(r.certifications, 4000), text(r.otherExperience, 4000), ...list(r.services, 20).map((s) => `${text(object(s).occupation)} ${text(object(s).description, 1500)}`)].join('\n');
}

// ── What the AI is asked ─────────────────────────────────────────────────
const item = { type: 'object', properties: { name: { type: 'string', description: 'Up to 5 words' }, why: { type: 'string', description: 'Up to 10 words' } }, required: ['name', 'why'], additionalProperties: false };
const match = { type: 'array', items: { type: 'object', properties: { n: { type: 'number' }, fit: { type: 'string', enum: ['full', 'partly'] } }, required: ['n', 'fit'], additionalProperties: false } };
export const goalSchema = {
  type: 'object',
  properties: {
    jobs: { ...match, description: 'The numbered Upwork jobs that show the new work. "full": a client of the new work would see their own job in it. "partly": a real part of it is the new work, or its review praises a skill of the new work. Leave the others out.' },
    projects: { ...match, description: 'The numbered projects that show the new work, judged the same way.' },
    proves: { type: 'array', items: item, description: 'Up to 3 things on the profile that already prove the new work, the strongest first. name: the project, job or review exactly as the profile names it.' },
    helps: { type: 'array', items: item, description: 'Up to 3 things that would help once a client can see them, or that count for any work: an open contract, a badge. Name them as the profile does.' },
    missing: { type: 'array', items: item, description: 'Up to 2 kinds of proof that are not there yet, like "A reviewed web job". No single skills or tools.' },
    bridge: { type: 'object', properties: { job: { type: 'string', description: 'The kind of job to win next, 3 to 9 words, like "an app that also needs a backend"' }, why: { type: 'string', description: 'Up to 14 words' } }, required: ['job', 'why'], additionalProperties: false }
  },
  required: ['jobs', 'projects', 'proves', 'helps', 'missing', 'bridge'], additionalProperties: false
};

export function goalText(goal: Goal, who: Applicant, m: Measured): string {
  const all = shownOn(who, m), bare = goal.words.filter((w) => !names(all, w.word)), told = bare.filter((w) => goal.uses.some((u) => plain(u) === plain(w.word)));
  const line = (w: Goal['words'][number]) => `${w.word}${w.n === null || !goal.jobs ? '' : ` (${w.n} of ${goal.jobs} jobs)`}`;
  return `THIS AUDIT IS FOR A GOAL. They want to be hired as: ${goal.role}
${goal.way === 'move' ? 'They want to MOVE OVER completely: title, opening and first projects speak only of the new work. Past work stays as proof of reliability, and is never hidden or called worthless.' : 'They want to ADD this to the work they do now: lead with the new work, and keep the proven work visible as the second half.'}

How this changes the audit:
- Judge every section as a client who is hiring for "${goal.role}": does it make that client believe this person can do that job?
- score is for the goal. Also give today: the score the same section deserves for the work they have already done, as if there were no goal. SCORE FIXED AT and SCORE AT MOST are about today only. For the goal, code sets the work history score itself from the jobs you list.
- A strong profile for other work is not a strong profile for this goal. Be honest about the distance, and kind about the way there.
- Every fix carries work they have really done into the new direction. Never claim a job, a client or a tool the profile doesn't show.
- history: the fix is how to get the first proof: which open or past contract can show the new work, and what kind of job their reviews already help with.
- skillsDrop: only skills that belong to other work, never a tool of the new work.
- headline: what the profile says about this goal, at most 14 words.
- goal.bridge: the kind of job where their present reviews are an advantage and the new work is part of it.

WORDS CLIENTS OF THIS WORK USE: ${goal.words.map(line).join(', ') || 'not known'}
SHOWN NOWHERE ON THE PROFILE, so never put them in a text to paste: ${bare.filter((w) => !told.includes(w)).map((w) => w.word).join(', ') || 'none'}${told.length ? `\nNOT ON THE PROFILE, BUT THEY SAY THEY USE THEM (they can be added as a skill, and need a project that shows them): ${told.map((w) => w.word).join(', ')}` : ''}

NUMBERED UPWORK JOBS:
${m.contracts.map((c, i) => `${i + 1}. "${c.title}"${c.open ? ' (open)' : ''}${c.skills.length ? ` | ${c.skills.join(', ')}` : ''}`).join('\n') || 'None'}

NUMBERED PROJECTS:
${who.projects.map((p, i) => `${i + 1}. ${p.name}${p.skills ? ` | ${p.skills}` : ''}`).join('\n') || 'None'}`;
}

// ── What follows from it ─────────────────────────────────────────────────
/** What a work history is worth for a goal, by how many finished jobs show that work. */
const worth = (n: number) => (n >= 8 ? 9 : n >= 5 ? 8.5 : n >= 3 ? 7.5 : n >= 2 ? 6.5 : n >= 1 ? 5 : n > 0 ? 4 : 3);
const sum = (l: { fit: string }[]) => l.reduce((t, x) => t + (x.fit === 'full' ? 1 : 0.5), 0);

export function judgeGoal(goal: Goal, draft: GoalDraft, who: Applicant, m: Measured) {
  const id = ids(m.agency), base = verdicts(who, { ...m, mismatch: '', unproven: [] }), all = shownOn(who, m), title = who.headline;
  const pick = <T>(from: { n: number; fit: 'full' | 'partly' }[], items: T[]) => [...new Map(from.filter((x) => Number.isInteger(x.n) && items[x.n - 1]).map((x) => [x.n, { fit: x.fit, item: items[x.n - 1]! }])).values()];
  const jobs = pick(draft.jobs, m.contracts), done = jobs.filter((j) => !j.item.open), open = jobs.filter((j) => j.item.open), projects = pick(draft.projects, who.projects);

  const now = base.scores[id.history], top = (n: number) => (typeof now === 'number' ? Math.min(10, now + 1, n) : n), units = sum(done);
  const record = now === null || now === undefined ? null : { now: top(units ? worth(units) : open.length ? 3.5 : 3), one: Math.max(top(worth(units + 1)), top(worth(units))), two: worth(units + 2) };
  const caps = { ...base.caps }, cap = (key: string, n: number) => { caps[key] = Math.min(caps[key] ?? 10, n); };

  const role = plain(goal.role).split(' ').filter((w) => w.length > 1 && !/^(?:developer|designer|engineer|expert|specialist|consultant|manager|writer|assistant|and|for|the|app|web)$/.test(w));
  const often = goal.words.filter((w) => w.n === null || !goal.jobs || w.n / goal.jobs >= 0.25), inTitle = goal.words.filter((w) => names(title, w.word)), says = role.some((w) => names(title, w)) || names(title, goal.role);
  if (title && !says && !inTitle.length) cap(id.title, 5);
  const seen = sum(projects), few = seen === 0 ? 3 : seen < 1 ? 4 : seen < 2 ? 5.5 : seen < 3 ? 7 : 10;
  cap('portfolio', m.read < m.total ? Math.max(few, 5) : few);
  const listed = often.filter((w) => names(who.skills.join(', '), w.word));
  if (often.length >= 4 && listed.length / often.length < 0.4) cap('skills', 6);
  if (!units && m.stage !== 'new') cap('positioning', 6);

  // The points under each section: what the profile shows, set against what these clients ask for.
  const point = (mood: Proof['mood'], words: string): Proof => ({ mood, text: words }), points: Record<string, Proof[]> = {}, add = (key: string, ...p: (Proof | false | 0 | '')[]) => { (points[key] ??= []).push(...p.filter((x): x is Proof => !!x)); };
  const asked = [...goal.words].filter((w) => w.n).sort((a, b) => b.n! - a.n!), count = (w: Goal['words'][number]) => `${w.word} (${w.n})`;
  if (goal.jobs && asked.length) add(id.title, point('info', `Of the ${goal.jobs} jobs like this you checked, ${asked[0]!.n} ask for ${asked[0]!.word}${asked[1] ? ` and ${asked[1].n} for ${asked[1].word}` : ''}.`));
  if (title) add(id.title, inTitle.length ? point('ok', `Your ${m.agency ? 'tagline' : 'title'} names ${and(inTitle.slice(0, 4).map((w) => w.word))}.`) : goal.words.length > 0 && point('warn', `Your ${m.agency ? 'tagline' : 'title'} names none of the words these clients use.`));
  const first = who.about.slice(0, 250), early = goal.words.filter((w) => names(first, w.word));
  if (who.about && goal.words.length) add(id.bio, point(early.length ? 'ok' : 'warn', early.length ? `The first 250 characters name ${and(early.slice(0, 4).map((w) => w.word))}.` : 'The first 250 characters name none of the words these clients use.'));
  const built = goal.words.filter((w) => names(all, w.word) && !names(who.skills.join(', '), w.word)), bare = goal.words.filter((w) => !names(all, w.word) && !goal.uses.some((u) => plain(u) === plain(w.word)));
  add('skills', built.length > 0 && point('warn', `${and(built.slice(0, 4).map((w) => w.word))} ${built.length === 1 ? 'shows' : 'show'} elsewhere on your profile, but not in your skills.`), bare.length > 0 && point('bad', `Nothing on your profile shows ${and(bare.slice(0, 4).map((w) => (w.n ? count(w) : w.word)))}. Only add what you really use.`));
  const of = (l: { fit: string; item: { name?: string; title?: string } }[]) => and(l.slice(0, 4).map((x) => brief((x.item.name ?? x.item.title ?? '').split(/\s+\|\s+/)[0]!)));
  if (m.read) add('portfolio', point(projects.length > 1 ? 'ok' : 'warn', projects.length ? `The AI sees this work in ${projects.length} of the ${some(m.read, 'project')} it read: ${of(projects)}.` : `The AI sees this work in none of the ${some(m.read, 'project')} it read.`));
  if (m.done.length) add(id.history, point(done.length > 1 ? 'ok' : done.length ? 'warn' : 'bad', done.length ? `The AI sees this work in ${done.length} of the ${some(m.done.length, 'finished job')} it read: ${of(done)}.` : `The AI sees this work in none of the ${some(m.done.length, 'finished job')} it read.`));
  if (open.length) add(id.history, point('ok', `You are doing it right now: ${of(open)}.`));

  return { caps, scores: { ...base.scores, [id.history]: record ? record.now : base.scores[id.history] }, record, points, bare };
}

/** Facts about old and new work side by side only confuse an audit that is about the new one. */
export const forGoal = (m: Measured): Measured => ({ ...m, mismatch: '', unproven: [], unlisted: [], often: [], backed: { names: [], jobs: 0, paid: 0 } });

/** What the AI lists as proof has to be on the profile. Words without any proof are counted here, not guessed. */
export function lists(goal: Goal, draft: GoalDraft, who: Applicant, m: Measured, source: string, fine: (s: string) => boolean): Pick<GoalResult, 'proves' | 'helps' | 'missing' | 'bridge'> {
  const flat = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase(), where = flat(`${source}\n${shownOn(who, m)}`);
  const clean = (l: Item[]) => l.map((x) => ({ name: x.name.trim().slice(0, 60), why: x.why.trim().replace(/[.\s]+$/, '').slice(0, 110) })).filter((x) => x.name && fine(`${x.name}. ${x.why}`));
  const core = (s: string) => flat(s).replace(/^(?:your|the|a|an|open|finished) /, '').replace(/["“”]/g, ''), real = (x: Item) => core(x.name).split(/[^a-z0-9$%.,+#]+/).filter((w) => w.length > 3 || /\d/.test(w)).some((w) => where.includes(w.replace(/[.,]+$/, '')));
  const all = shownOn(who, m), bare = goal.words.filter((w) => w.n && w.n >= 2 && !names(all, w.word) && !goal.uses.some((u) => plain(u) === plain(w.word))).slice(0, 2);
  const words = bare.length ? [{ name: bare.map((w) => w.word).join(' or '), why: `Asked for in ${bare.map((w) => w.n).join(' and ')} of ${goal.jobs} jobs` }] : [];
  return { proves: clean(draft.proves).filter(real).slice(0, 3), helps: clean(draft.helps).filter(real).slice(0, 3), missing: [...clean(draft.missing).slice(0, 2), ...words],
    bridge: fine(`${draft.bridge.job}. ${draft.bridge.why}`) ? { job: draft.bridge.job.trim().replace(/[.\s]+$/, '').slice(0, 90), why: draft.bridge.why.trim().slice(0, 140) } : { job: '', why: '' } };
}
