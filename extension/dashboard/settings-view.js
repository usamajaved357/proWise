// The Settings page: only what belongs to no other page. How letters read, which jobs count and what the
// profile shares are set on their own pages, each in one place, so this page only says where.
Snag.settingsView = ({ D, page, toast }) => {
  const K = Snag.kit, { esc, icon, ic, a, sw } = K, P = () => D.prefs, many = (n, w) => `${n.toLocaleString('en-US')} ${w}${n === 1 ? '' : 's'}`;
  const row = (name, about, control, cls = '') => `<div class="sr ${cls}"><div class="sr-n"><b>${name}</b>${about ? `<small>${about}</small>` : ''}</div><div class="sr-c">${control}</div></div>`;
  const card = (i, name, more, body, cls = '') => `<section class="card st-k ${cls}"><header><i>${icon(i)}</i><h2>${name}</h2>${more}</header>${body}</section>`;

  // ── Look ───────────────────────────────────────────────────────────────
  const look = () => {
    const LOOKS = [['light', 'Light', '#E9E7FF', '#fff', '#101828'], ['dark', 'Dark', '#0F111C', '#22253B', '#F3F4FC'], ['auto', 'Like my computer']];
    const half = ([, , back, front, ink], id) => `<g ${id ? `clip-path="url(#${id})"` : ''}><rect width="150" height="78" fill="${back}"/><rect x="20" y="13" width="110" height="70" rx="8" fill="${front}"/><circle cx="40" cy="33" r="8" fill="none" stroke="#5B5BF7" stroke-width="3.500" stroke-dasharray="38 60"/><rect x="56" y="26" width="46" height="6" rx="3" fill="${ink}"/><rect x="56" y="37" width="30" height="5" rx="2.500" fill="${ink}" opacity=".35"/><rect x="30" y="54" width="90" height="11" rx="4" fill="#5B5BF7"/></g>`;
    const pic = (t) => `<svg viewBox="0 0 150 78" preserveAspectRatio="xMidYMin slice" aria-hidden="true">${t[2] ? half(t) : `<defs><clipPath id="st-l"><path d="M0 0H90L60 78H0z"/></clipPath><clipPath id="st-r"><path d="M90 0H150V78H60z"/></clipPath></defs>${half(LOOKS[0], 'st-l')}${half(LOOKS[1], 'st-r')}`}</svg>`;
    const side = (left) => `<svg viewBox="0 0 150 78" preserveAspectRatio="xMidYMin slice" aria-hidden="true"><rect width="150" height="78" fill="var(--seg)"/><rect x="${left ? 62 : 12}" y="13" width="76" height="70" rx="6" fill="var(--card)"/>${[22, 32, 42, 52].map((y, i) => `<rect x="${left ? 71 : 21}" y="${y}" width="${[46, 58, 38, 54][i]}" height="4.500" rx="2" fill="var(--track)"/>`).join('')}<rect x="${left ? 12 : 96}" y="13" width="42" height="52" rx="6" fill="#5B5BF7"/><circle cx="${left ? 33 : 117}" cy="31" r="7" fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="33 60"/><rect x="${left ? 20 : 104}" y="46" width="26" height="4.500" rx="2" fill="#fff" opacity=".7"/></svg>`;
    const pick = (act, id, on, name, art) => `<button type="button" class="th2" role="radio" aria-checked="${on}" ${a(act, id)}>${art}<span><i class="tg-o"></i>${name}</span></button>`;
    return `<section class="card st-l"><div><h2>Look</h2><div role="radiogroup" aria-label="Look" style="--n:3">${LOOKS.map((t) => pick('look', t[0], P().look === t[0], t[1], pic(t))).join('')}</div></div><div><h2>Where Snag opens on Upwork</h2><div role="radiogroup" aria-label="Where Snag opens on Upwork" style="--n:2">${['Left', 'Right'].map((s) => pick('side', s, P().side === s, s, side(s === 'Left'))).join('')}</div></div></section>`;
  };

  // ── On Upwork, and the account ─────────────────────────────────────────
  const upwork = () => {
    const low = P().low, seen = P().agreed;
    return card('bolt', 'On Upwork', '', `${row('Ask before a filled job', 'Before Snag writes for a job that already hired someone', sw('on', P().on.skip, 'Ask before writing for a filled job', 'skip'))}
      ${row('Warn me about credits', 'When this many are left', `<div class="tg-sp" role="group" aria-label="Warn me when this many credits are left"><button type="button" aria-label="Lower" ${a('st.low', -5)}>–</button><label><b>${low ? `${low} left` : 'Never'}</b></label><button type="button" aria-label="Higher" ${a('st.low', 5)}>${icon('plus', 2.4)}</button></div>`)}
      ${row('Reading Upwork pages', seen ? `You allowed it on ${new Date(seen).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}. Only when you press` : 'Snag asks you before the first time', seen ? `<button type="button" class="btn g s" ${a('st.ask')}>Ask me again</button>` : `<span class="st-ok">${ic('ok')}Not allowed yet</span>`)}`);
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
