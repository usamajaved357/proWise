// What the extension remembers, kept only in this browser:
//   prefs     every choice in Settings, Alerts and Letters
//   profiles  the saved Upwork profiles; `active` is the one in use
//   jobs      the last jobs opened on their own page, for Jobs for you and to compare with the filters in Alerts
//   found     the jobs from the feed, each with the AI's answer, for Jobs for you: the newest 200, up to 30 days
//   work      per job: its audit and its letters
//   audits    per profile: every audit, the newest first, each for the profile as it is or for a goal; `use` is what they said about words of a goal
//   covers    per profile: small copies of the project pictures, by project name
//   styles    their own letters, for "My way": the text, how it is used, and what Snag learned from it
//   user, credits   the signed-in person, as the server last said
{
  const DEFAULTS = {
    prefs: {
      preset: 'Balanced', lim: { ...Snag.PRESETS.Balanced }, own: null, off: { past: true }, not: { type: [], level: [], span: [] }, away: [], range: {}, slack: 0, bad: ['unlimited revisions'], want: [], imp: {}, agreed: 0,
      letter: { tone: 'Friendly', price: 'rate', priceText: '', week: 30, free: false, weekly: false, always: '', way: 'snag', style: '' },
      goal: {}, low: 10, look: 'light', on: { skip: true, auto: true }, side: 'Right'
    },
    profiles: [], active: null, jobs: [], found: [], work: {}, audits: {}, covers: {}, styles: [], user: null, credits: null, pending: null
  };
  const isObject = (v) => v && typeof v === 'object' && !Array.isArray(v);
  /** Settings added in a later version get their usual value. */
  const fill = (saved, usual) => (isObject(usual) && isObject(saved) ? { ...usual, ...Object.fromEntries(Object.entries(saved).map(([k, v]) => [k, k in usual ? fill(v, usual[k]) : v])) } : saved ?? usual);

  const D = Snag.data = structuredClone(DEFAULTS);
  /** Every setting the way a new person gets it. */
  Snag.firstPrefs = () => structuredClone(DEFAULTS.prefs);
  /** Sub-categories spelled the way Upwork spells them. */
  const named = (list) => list.map((x) => Object.values(Snag.CATEGORIES).flat().find((c) => c.toLowerCase() === x.toLowerCase()) ?? x).slice(0, Snag.MOST_CATEGORIES);
  Snag.load = async () => {
    const saved = await chrome.storage.local.get(Object.keys(DEFAULTS));
    for (const k of Object.keys(DEFAULTS)) D[k] = fill(saved[k], structuredClone(DEFAULTS[k]));
    if (Snag.PRESETS[D.prefs.preset]) D.prefs.lim = { ...Snag.PRESETS[D.prefs.preset] }; // a preset can get new filters
    for (const k of ['ping', 'stay']) delete D.prefs[k]; // until 2.2 jobs were checked by themselves
    for (const k of ['panel', 'check', 'sound']) delete D.prefs.on[k];
    for (const p of D.profiles) p.fields = named(p.fields ?? []);
    delete D.prefs.aim; // until 2.3 an audit had one aim; now each profile has its goals
    for (const [id, a] of Object.entries(D.audits)) if (a.audit) D.audits[id] = { list: [{ id: `a${a.at}`, goal: null, ...a, history: undefined }], scores: (a.history ?? []).slice(0, -1), use: {} }; // and only the last audit was kept
    return D;
  };
  /** The same text for the same content: Chrome gives saved objects back with their keys in another order. */
  const plain = (v) => JSON.stringify(v, (_, x) => (isObject(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
  const mine = new Map(); // what this page saved itself in the last two seconds, and until when that counts
  const isMine = (note) => { const until = mine.get(note); mine.delete(note); return until > Date.now(); };
  Snag.save = (...keys) => {
    for (const [note, until] of mine) if (until < Date.now()) mine.delete(note);
    for (const k of keys) mine.set(k + plain(D[k]), Date.now() + 2000);
    return Snag.cutOff() ? Promise.resolve() : chrome.storage.local.set(Object.fromEntries(keys.map((k) => [k, D[k]])));
  };
  /** Calls back when another tab, the dashboard or the background part changed something. */
  Snag.watch = (changed) => chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    let news = false;
    for (const [k, { newValue }] of Object.entries(changes)) {
      if (!(k in DEFAULTS)) continue;
      news = true;
      // Our own save coming back can be older than what is on the screen by now, so it changes nothing.
      if (!isMine(k + plain(newValue))) D[k] = fill(newValue, structuredClone(DEFAULTS[k]));
    }
    if (news) changed();
  });

  Snag.profile = () => D.profiles.find((p) => p.id === D.active) ?? D.profiles[0] ?? null;
  Snag.dark = () => D.prefs.look === 'dark' || (D.prefs.look === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);

  /** Remember a job opened on its own page: the newest 12, without the whole post. */
  Snag.rememberJob = async (job, values) => {
    const { t, m } = Snag.jobLabel(job);
    D.jobs = [{ id: job.id, t, m, at: job.at, values, text: `${job.title} ${job.description}`.slice(0, 4000) }, ...D.jobs.filter((j) => j.id !== job.id)].slice(0, 12);
    D.work[job.id] = { ...D.work[job.id], job: { ...job, description: job.description.slice(0, 8000) } };
    const old = Object.entries(D.work).sort((a, b) => (b[1].job?.at ?? 0) - (a[1].job?.at ?? 0)).slice(30);
    for (const [id] of old) delete D.work[id];
    await Snag.save('jobs', 'work');
  };
  /** Keep what the AI said about the jobs on a page. Jobs seen before keep the day they were found. */
  Snag.rememberFeed = async (jobs, picks, profile) => {
    const now = Date.now(), fresh = jobs.map((job, i) => ({ id: job.id, at: now, for: profile.id, job, ai: picks[i] })), ids = new Set(fresh.map((x) => x.id));
    D.found = [...fresh, ...D.found.filter((x) => !(ids.has(x.id) && x.for === profile.id))].filter((x) => now - x.at < 30 * 86_400_000).slice(0, 200);
    await Snag.save('found');
  };
  Snag.jobLabel = (job) => {
    const s = job.jobStats ?? {}, pay = s.payMax ? `$${s.payMin ?? ''}${s.payMin && s.payMin !== s.payMax ? `-$${s.payMax}` : s.payMin ? '' : s.payMax}/hr` : s.budgetNum ? `Fixed $${s.budgetNum.toLocaleString('en-US')}` : s.jobType === 'hourly' ? 'Hourly' : s.jobType === 'fixed' ? 'Fixed price' : '';
    return { t: job.title, pay, m: [pay, (job.skills ?? []).slice(0, 2).join(', ')].filter(Boolean).join(' · ') };
  };

  /** Our server, through the background part. Always answers; `code` is set when something is wrong. `onStep` hears what the AI is on, while it works. */
  Snag.api = async (path, body, onStep) => {
    const hear = (m, from) => { if (from.id === chrome.runtime.id && m.type === 'step' && m.id === body.id) onStep(m.now); };
    try {
      if (onStep) chrome.runtime.onMessage.addListener(hear);
      return (await chrome.runtime.sendMessage({ type: 'api', path, body })) ?? { code: 'FAILED', error: 'No answer. Please try again.' };
    } catch {
      return { code: 'RELOAD', error: 'Snag AI was updated. Reload this page to go on.' };
    } finally {
      if (onStep && chrome.runtime?.id) chrome.runtime.onMessage.removeListener(hear);
    }
  };
  Snag.open = async (page, view) => { try { await chrome.runtime.sendMessage({ type: 'open', page, view }); } catch { /* cut off: the page says so */ } };
  /** Asks the server who is signed in. Only the server can say "nobody": no answer changes nothing. */
  Snag.whoAmI = async () => {
    const { user, code } = await Snag.api('/me');
    if (user) { D.user = { name: user.name, email: user.email }; D.credits = (await Snag.api('/credits')).balance ?? D.credits; }
    else if (code === 'SIGN_IN') D.user = null;
    return D.user;
  };
  /** True in a tab that was open while Snag was updated: Chrome has cut it off, and only a reload helps. */
  Snag.cutOff = () => !chrome.runtime?.id;

  // ── What the server gets ───────────────────────────────────────────────
  /** "Canzey | Prize-draw shopping app" is called Canzey where there is little room. */
  Snag.shortName = (name) => name.split(/\s+\|\s+/)[0] || name;
  Snag.linked = (p) => p.pieces.filter((x) => x.url && x.use !== 'Never');
  // Reviews and past jobs a letter may use. Each is on until the person switches it off;
  // a review under 4.5 stars never helps, so it is never used.
  Snag.reviewKey = (x) => `r:${x.text.slice(0, 80)}`;
  Snag.jobKey = (x) => `j:${x.title}|${x.at}`;
  Snag.inLetters = (p, key) => !(p.hide ?? []).includes(key);
  Snag.goodReview = (x) => x.stars >= 4.5;
  /** The profile for a letter or an audit. For letters, facts that are switched off never leave this browser. */
  Snag.who = (p, { picks = [], facts = false, all = false } = {}) => {
    const { show, categories, ...raw } = p.raw, range = !facts && !all && Snag.range(p); // for judging jobs; letters and profile audits use the rate on the profile
    if (!all) for (const n of ['contracts', 'openContracts', 'memberSince', 'lastWorked', 'hireAgain', 'portfolioTotal', 'openForWork', 'profileBoost']) delete raw[n]; // only the profile audit needs these
    if (range) raw.rateRange = { from: range[0], to: range[1] };
    const first = (x) => (picks.includes(x.name) ? 2 : x.use === 'Always' ? 1 : 0);
    const chosen = all ? p.pieces : p.pieces.filter((x) => x.use !== 'Never').sort((a, b) => first(b) - first(a) || !!b.url - !!a.url);
    if (facts) {
      raw.quotes = (show?.reviews ?? []).filter((x) => Snag.goodReview(x) && Snag.inLetters(p, Snag.reviewKey(x))).map(({ text, job = '' }) => ({ text, job }));
      raw.past = (show?.work ?? []).filter((x) => Snag.inLetters(p, Snag.jobKey(x)));
      for (const n of ['reviewsText', 'testimonials', 'employmentSummary', 'otherExperience']) delete raw[n]; // only audits read these
      const hide = { rate: ['hourlyRate', 'rate', 'minRate', 'maxRate'], jss: ['jss', 'jobSuccessScore'], tier: ['tier', 'topRatedStatus', 'topRatedPlusStatus'], earned: ['earnings', 'totalEarnings'], country: ['country', 'locations'] };
      for (const [k, names] of Object.entries(hide)) if (!p.facts[k]) for (const n of names) delete raw[n];
    }
    const story = (x) => (facts && (x.hard || x.won) ? { hard: x.hard, won: x.won } : {}); // the person's own words, only for letters
    if (p.type === 'agency') raw.portfolio = chosen.map((x) => ({ title: x.name, url: x.url, description: x.about, ...story(x) }));
    else raw.portfolios = chosen.map((x) => ({ title: x.name, urls: x.url ? [x.url] : [], desc: x.about, skills: x.skills, role: x.role, ...story(x) }));
    return { type: p.type, profile: raw };
  };
  /** Their own letter that new ones follow, or nothing when letters are written Snag's way. */
  Snag.style = () => (D.prefs.letter.way === 'mine' ? D.styles.find((x) => x.id === D.prefs.letter.style) ?? D.styles[0] ?? null : null);
  /** The same for the server: a part they chose to keep is no gap. */
  Snag.styleForServer = (x) => x && { text: x.text, mode: x.mode, gaps: x.gaps.filter((g) => !g.keep).map(({ at, len, label }) => ({ at, len, label })), traits: x.traits, off: x.off, lead: x.lead, old: x.old };
  /** The last letters for other jobs, so a new one doesn't sound like them. */
  Snag.lastLetters = (id) => Object.entries(D.work).filter(([k, w]) => k !== id && w.letters?.vers?.length).sort((x, y) => y[1].letters.at - x[1].letters.at).map(([, { letters: l }]) => l.vers[l.v] ?? l.vers.at(-1)).filter((v) => !v.own && v.way !== 'mine').slice(0, 5).map((v) => ({ shape: v.shape ?? '', letter: v.letter.slice(0, 2500) }));
  Snag.jobForServer = ({ title, description, skills, budget, location, clientName, reviewText, jobStats }) => ({ title, description, skills, budget, location, clientName, reviewText, jobStats, timeline: jobStats?.engagementDuration ?? '' });

  /** Save what was read from Upwork, keeping the person's own links and choices. */
  Snag.saveProfile = async ({ id, type, url, raw, projects, total = null, photo }) => {
    const old = D.profiles.find((p) => p.id === id), key = (s) => s.trim().toLowerCase();
    const fresh = projects.map(({ title, name = title, url: link, urls = [], desc, description = desc, skills = [], role = '' }) => {
      const before = old?.pieces.find((x) => key(x.name) === key(name));
      // A client wants to see it working: a live link first, then the code, then a design file.
      const rank = (u) => (/figma\.com/i.test(u) ? 2 : /github\.com/i.test(u) ? 1 : 0), found = [link, ...urls].filter(Boolean).sort((a, b) => rank(a) - rank(b))[0] ?? '';
      return { name: name.trim(), about: (description ?? '').trim(), skills, role, url: before?.mine ? before.url : found || before?.url || '', mine: before?.mine ?? false, use: before?.use ?? 'Auto', hard: before?.hard ?? '', won: before?.won ?? '' };
    });
    // Upwork shows a few projects at a time. The ones from its other pages stay, in the order they had.
    const all = !total || projects.length >= total, before = (old?.pieces ?? []).filter((x) => x.added || !all || fresh.some((f) => key(f.name) === key(x.name)));
    const kept = before.map((x) => fresh.find((f) => key(f.name) === key(x.name)) ?? x), pieces = [...kept, ...fresh.filter((f) => !kept.includes(f))];
    const profile = { id, type, url, savedAt: Date.now(), total, photo: photo || old?.photo || '', raw, pieces, facts: old?.facts ?? { rate: true, jss: true, tier: true, earned: false, country: false }, fields: raw.categories?.length && !old?.picked ? named(raw.categories) : old?.fields ?? [], picked: old?.picked ?? false, hide: old?.hide ?? [], skip: old?.skip ?? [] };
    D.profiles = [...D.profiles.filter((p) => p.id !== id), profile];
    D.active ??= id;
    if (D.pending?.id === id || (type === 'agency' && D.pending?.type === type)) D.pending = null;
    await Snag.save('profiles', 'active', 'pending');
    const had = D.covers[id] ?? {}, now = Object.fromEntries(projects.map((x) => [(x.title ?? x.name).trim(), x.cover]));
    D.covers = { ...D.covers, [id]: Object.fromEntries(profile.pieces.map((x) => [x.name, now[x.name] || had[x.name]]).filter((x) => x[1])) };
    await Snag.save('covers').catch(() => {}); // a full browser store must not lose the profile itself
    return profile;
  };
  /** What an Upwork page is to Snag: the job feed or a search, the proposal form, a job, a profile, or nothing. */
  Snag.isFeed = (path) => /^\/nx\/(s\/)?find-work(\/|$)|^\/nx\/search\/jobs(\/|$)|^\/ab\/find-work(\/|$)/.test(path);
  Snag.pageKind = (path) => (Snag.isFeed(path) ? 'feed' : /\/proposals\/job\/~\w+\/apply/.test(path) ? 'form' : /^\/jobs\/[^/]*~\w+/.test(path) ? 'job' : /^\/(freelancers|agencies|ag|fl)\/[^/]+\/?$/.test(path) ? 'profile' : null);
  /** upwork.com/freelancers/~012 or /agencies/123: the same page always gives the same id. */
  Snag.profileId = (url) => {
    const m = /upwork\.com\/(freelancers|agencies|ag|fl)\/([^/?#]+)/i.exec(url);
    return m ? { type: /^a/i.test(m[1]) ? 'agency' : 'freelancer', id: `${/^a/i.test(m[1]) ? 'a' : 'f'}:${m[2].toLowerCase()}`, url: `https://www.upwork.com/${m[1].toLowerCase()}/${m[2]}` } : null;
  };
}
