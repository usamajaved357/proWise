// The Settings page: only what belongs to no other page. How letters read, which jobs count and what the
// profile shares are set on their own pages, each in one place, so this page only says where.
Snag.settingsView = ({ D, page, toast }) => {
  const K = Snag.kit, { esc, icon, ic, a, sw } = K, P = () => D.prefs, many = (n, w) => `${n.toLocaleString('en-US')} ${w}${n === 1 ? '' : 's'}`;
  const row = (name, about, control, cls = '') => `<div class="sr ${cls}"><div class="sr-n"><b>${name}</b>${about ? `<small>${about}</small>` : ''}</div><div class="sr-c">${control}</div></div>`;
  const card = (i, name, more, body, cls = '') => `<section class="card st-k ${cls}"><header><i>${icon(i)}</i><h2>${name}</h2>${more}</header>${body}</section>`;

  // ── Look ───────────────────────────────────────────────────────────────
  // Two switches, and one small picture of Snag on a job page that follows both of them.
  const DRAW = {
    light: '<circle cx="12" cy="12" r="4"/><path d="M12 3v1.500M12 19.500V21M3 12h1.500M19.500 12H21M5.600 5.600l1.100 1.100M17.300 17.300l1.100 1.100M18.400 5.600l-1.100 1.100M6.700 17.300l-1.100 1.100"/>',
    dark: '<path d="M20 14.200A8.300 8.300 0 0 1 9.800 4a8.300 8.300 0 1 0 10.200 10.200z"/>',
    auto: '<rect x="3.500" y="4.500" width="17" height="11.500" rx="2"/><path d="M9 20h6M12 16v4"/>',
    Left: '<rect x="3.500" y="5" width="17" height="14" rx="2.500"/><path d="M10 5v14"/><path class="f" d="M6 5h4v14H6a2.500 2.500 0 0 1-2.500-2.500v-9A2.500 2.500 0 0 1 6 5z"/>',
    Right: '<rect x="3.500" y="5" width="17" height="14" rx="2.500"/><path d="M14 5v14"/><path class="f" d="M18 5h-4v14h4a2.500 2.500 0 0 0 2.500-2.500v-9A2.500 2.500 0 0 0 18 5z"/>'
  };
  const pick = (act, name, about, list, cur) => `<div class="st-lk"><h2>${name}</h2><p>${about}</p><div class="st-ls" role="group" aria-label="${name}" style="--n:${list.length};--i:${Math.max(0, list.findIndex(([id]) => id === cur))}"><i></i>${list.map(([id, word = id]) => `<button type="button" ${a(act, id)} aria-pressed="${id === cur}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${DRAW[id]}</svg>${word}</button>`).join('')}</div></div>`;
  const look = () => {
    const { look: cur, side } = P(), left = side === 'Left';
    const lines = (...w) => w.map((x) => `<i style="width:${x}%"></i>`).join('');
    return `<section class="card st-l"><div class="st-lc">${pick('look', 'Look', cur === 'auto' ? `Same as your computer, ${Snag.dark() ? 'dark' : 'light'} right now` : 'For these pages and the window on Upwork', [['light', 'Light'], ['dark', 'Dark'], ['auto', 'Auto']], cur)}${pick('side', 'Side on Upwork', `Snag opens on the ${left ? 'left' : 'right'} of the page`, [['Left'], ['Right']], side)}</div>
      <div class="st-v ${left ? 'left' : ''}" aria-hidden="true"><div class="st-vb"><div class="st-vt"><i></i><i></i><i></i><span></span></div><div class="st-vp">${lines(62)}<div>${lines(18, 22, 15)}</div>${lines(100, 94, 98, 56)}</div>
        <div class="st-vw"><header><img src="../icons/logo.svg" alt=""><b>Snag AI</b><s></s></header><div class="st-vm"><svg viewBox="0 0 60 60" fill="none"><circle cx="30" cy="30" r="25" stroke="var(--ringT)" stroke-width="6"/><circle cx="30" cy="30" r="25" stroke="var(--pri)" stroke-width="6" stroke-linecap="round" pathLength="100" stroke-dasharray="86 100" transform="rotate(-90 30 30)"/></svg><b>${icon('check', 3)}</b><span>Strong match</span></div><u>${icon('pen')}Write letter</u></div></div></div></section>`;
  };

  // ── On Upwork, and the account ─────────────────────────────────────────
  const upwork = () => {
    const low = P().low, seen = P().agreed;
    return card('bolt', 'On Upwork', '', `${row('Open on job pages', 'The facts show when you open a job', sw('on', P().on.auto, 'Open by itself on job pages', 'auto'))}
      ${row('Ask before a filled job', 'Before Snag writes for a job that already hired someone', sw('on', P().on.skip, 'Ask before writing for a filled job', 'skip'))}
      ${row('Warn me about credits', 'When this many are left', `<div class="tg-sp" role="group" aria-label="Warn me when this many credits are left"><button type="button" aria-label="Lower" ${a('st.low', -5)}>–</button><label><b>${low ? `${low} left` : 'Never'}</b></label><button type="button" aria-label="Higher" ${a('st.low', 5)}>${icon('plus', 2.4)}</button></div>`)}
      ${row('Reading Upwork pages', seen ? `Allowed on ${new Date(seen).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}` : 'Snag asks you before the first time', seen ? `<button type="button" class="btn g s" ${a('st.ask')}>Ask me again</button>` : `<span class="st-ok">${ic('ok')}Not allowed yet</span>`)}`);
  };
  const account = () => card('person', 'Account', '', `${D.user ? row('Signed in', `<span class="cut" title="${esc(D.user.email)}">${esc(D.user.email)}</span>`, `<button type="button" class="btn g s" title="Name, email, password and sign-ins, on snagai.pro" ${a('site', 'account.html')}>Manage</button>`) : row('Not signed in', 'Letters and audits need an account', `<button type="button" class="btn g s" ${a('site', 'sign-in.html')}>Sign in</button>`)}
      ${row('Help', 'Questions, answers and support', `<button type="button" class="btn g s" ${a('site', '#faq')}>Get help</button>`)}
      ${row('Privacy and terms', 'What we keep, and the rules of use', `<button type="button" class="tl" ${a('site', 'privacy.html')}>Privacy</button><button type="button" class="tl" ${a('site', 'terms.html')}>Terms</button>`)}`);
  /** Where the other choices are: with the page they change. */
  const others = () => `<section class="card st-o" aria-label="Choices on other pages"><h2>Looking for something else?</h2><div>${[['profile', 'person', 'Profile', 'Categories, projects, what letters may mention'], ['alerts', 'bell', 'Alerts', 'Your hourly rate, filters, countries and words'], ['letters', 'pen', 'Letters', 'Tone, price, ending and your own line']].map(([to, i, name, says]) => `<button type="button" ${a('go', to)}><i>${icon(i)}</i><span><b>${name}</b><small>${says}</small></span>${icon('right')}</button>`).join('')}</div></section>`;

  // ── What this browser keeps ────────────────────────────────────────────
  const counts = () => ({ jobs: new Set([...D.found.map((x) => x.id), ...D.jobs.map((x) => x.id)]).size, letters: Object.values(D.work).reduce((t, w) => t + (w.letters?.vers.some((v) => !v.own) ? 1 : 0), 0), audits: Object.values(D.audits).reduce((t, x) => t + (x.list?.length ?? 0), 0) });
  const saved = () => {
    const n = counts(), cell = (i, num, name, about, act, word, off) => `<li><i>${icon(i)}</i><div class="grow"><b>${num === null ? name : many(num, name)}</b><small>${about}</small></div><button type="button" class="btn g s" ${off ? 'disabled' : a(...act)}>${word}</button></li>`;
    return card('layers', 'Saved in this browser', '<span>Nothing here changes on Upwork</span>', `<ul class="st-s">${cell('work', n.jobs, 'job', 'With their answers and scores', ['st.clear', 'jobs'], 'Clear', !n.jobs)}${cell('mail', n.letters, 'letter', 'The ones Snag wrote for you', ['st.clear', 'letters'], 'Clear', !n.letters)}${cell('gauge', n.audits, 'audit', 'Scores, fixes and history', ['st.clear', 'audits'], 'Clear', !n.audits)}${cell('undo', null, 'All settings', 'Back to how they started', ['st.reset'], 'Reset')}</ul>`, 'wide');
  };

  const view = () => page('Make it', 'yours.', 'Changes save by themselves.', `${look()}<div class="st-g">${upwork()}${account()}</div>${others()}${saved()}`);

  const CLEAR = {
    jobs: ['every job, with its answer and score? Your letters stay', () => { D.jobs = []; D.found = []; D.work = Object.fromEntries(Object.entries(D.work).filter(([, w]) => w.letters).map(([id, { audit: _, ...w }]) => [id, w])); }, ['jobs', 'found', 'work']],
    letters: ['every letter Snag wrote for you? What you already sent stays on Upwork', () => { for (const w of Object.values(D.work)) delete w.letters; }, ['work']],
    audits: ['every profile audit, with its history? They cost 10 credits each, and those don\'t come back', () => { D.audits = {}; }, ['audits']]
  };
  const actions = {
    'st.low': (by) => { P().low = Math.max(0, Math.min(100, P().low + +by)); K.keepPrefs(); },
    'st.clear': async (what) => { const [ask, go, keys] = CLEAR[what]; if (!confirm(`Delete ${ask}. This can't be undone.`)) return; go(); await Snag.save(...keys); toast('Deleted.'); },
    // What someone agreed to and the goals of their audits are not settings, so those stay.
    'st.reset': async () => { if (!confirm('Put every setting back to how it started? Your look, letters, filters and warnings change. Your profile, jobs and audits stay.')) return; const { agreed, goal } = P(); D.prefs = { ...Snag.firstPrefs(), agreed, goal }; await Snag.save('prefs'); toast('Settings are back to how they started.'); },
    'st.ask': async () => { P().agreed = 0; await Snag.save('prefs'); toast('Snag will ask you again on Upwork.'); }
  };
  return { view, actions };
};
