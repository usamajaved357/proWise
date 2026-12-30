// The small window behind the toolbar button. It shows one thing: what makes sense on the page in front,
// or the best jobs from the last check. Below it is the way to every page of the dashboard.
(async () => {
  const { esc, icon, a, ring } = Snag.kit, K = Snag.kit, D = await Snag.load(), DAY = 86_400_000;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const here = /^https:\/\/www\.upwork\.com\//.test(tab?.url ?? '') ? new URL(tab.url) : null, kind = here && Snag.pageKind(here.pathname), id = /~\w{6,}/.exec(here?.pathname ?? '')?.[0];
  let stuck = ''; // why Snag could not open on the page

  const LOGO = '<img src="../icons/logo.svg" alt="">', main = (act, i, word) => `<button type="button" class="btn p po-go" ${act}>${i ? icon(i) : ''}${word}</button>`;
  const days = (t) => { const n = Math.floor((Date.now() - t) / DAY); return n < 1 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`; };
  /** One thing to do: a dial, what it is about, and one button. */
  const card = (dial, title, says, button, cls = '') => `<section class="po-c ${cls}"><div class="po-t">${dial}<div><strong>${title}</strong><p>${says}</p></div></div>${button}</section>`;
  const dial = (i, fill = 0) => ring(fill, 46, i === 'logo' ? LOGO : icon(i, 1.9), '');

  // ── What to do first ───────────────────────────────────────────────────
  const setup = () => {
    const at = D.user ? 1 : 0;
    return `${card(dial('logo', at ? 40 : 8), at ? 'One more step' : 'Two minutes to set up', at ? 'Then Snag checks every job for you.' : 'Then every job shows your match.', '')}
      <div class="po-s"><ol class="rail">${['Create your account', 'Save your Upwork profile', 'Open a job and see your match'].map((x, i) => `<li class="${i < at ? 'd' : i === at ? 'c' : ''}">${x}</li>`).join('')}</ol>${at ? (kind === 'profile' ? main(a('show', 'profile'), 'down', 'Save this profile') : main(a('dash', 'profile'), 'person', 'Save my profile')) : main(a('site', 'sign-up.html'), '', 'Create an account')}</div>`;
  };

  // ── The page in front ──────────────────────────────────────────────────
  const job = (p) => {
    const w = D.work[id], known = w?.job, form = kind === 'form';
    if (!known) return form ? card(dial('pen'), 'Ready to write?', 'Snag needs to read the job first.', main(a('show'), 'arrow', 'Open Snag')) : card(dial('search'), 'Does this job fit you?', 'See your match. It is free.', main(a('show'), 'bolt', 'Check this job'));
    const kept = w.audit?.for === p.id ? w.audit : null, n = Snag.score(Snag.parts(Snag.values(known, p), kept?.profileFit), D.prefs.imp, kept?.verdict), call = Snag.call(n), { pay } = Snag.jobLabel(known), props = known.jobStats?.proposalsText;
    return card(`<span class="po-m is-${call.k}">${K.mini(n / 10, n)}</span>`, call.match, `<span class="po-j" title="${esc(known.title)}">${esc(known.title)}</span>${[pay, props && `${esc(props)} proposals`].filter(Boolean).join(' · ')}`, main(a('show'), 'pen', w.letters ? 'Open your letter' : form ? 'Write the letter' : 'Open Snag'), 'job');
  };
  const page = (p) => {
    if (stuck) return stuck === 'old' ? card(dial('sync'), 'Reload this page', 'Snag was updated after you opened it.', main(a('reload'), 'sync', 'Reload page')) : card(dial('sync', 30), 'Not ready yet', 'Upwork is still loading this page.', main(a('show'), '', 'Try again'));
    if ((kind === 'job' || kind === 'form') && id) return job(p);
    if (kind === 'feed') return card(dial('spark'), 'Which of these fit you?', 'Snag checks up to 30 jobs for 1 credit.', main(a('show'), 'bolt', 'Check jobs'));
    const own = kind === 'profile' && D.profiles.find((x) => x.id === Snag.profileId(tab.url)?.id);
    return own ? card(dial('person', 100), 'Your profile is saved', `Synced ${days(own.savedAt)}`, main(a('show'), 'sync', 'Sync now')) : home(p);
  };

  // ── Anywhere else: the best jobs from the last checks ──────────────────
  const home = (p) => {
    const jobs = D.found.filter((x) => x.for === p.id && !x.gone && Date.now() - x.at < 3 * DAY).map((x) => Snag.pick(x, D.prefs, p)).sort(Snag.bestFirst), sure = jobs.some((x) => x.call === 'apply'), best = jobs.filter((x) => x.call === (sure ? 'apply' : 'maybe'));
    const find = main(a('find'), 'sync', 'Find new jobs');
    if (!jobs.length) return `<section class="po-c mid">${ring(72, 62, LOGO, '')}<strong>Find your next job</strong><p>Snag reads your feed with you and shows where to apply.</p>${main(a('find'), 'search', 'Find jobs')}</section>`;
    if (!best.length) return card(dial('check', 100), 'Nothing to apply to', `${jobs.length} job${jobs.length === 1 ? '' : 's'} checked. Connects saved.`, find);
    return `<section class="po-l"><h2>${sure ? 'Worth applying to' : 'Worth a look'}<button type="button" class="tl" ${a('dash', 'jobs')}>${best.length > 3 ? `All ${best.length}` : 'See why'}${icon('right', 2.4)}</button></h2><ul>${best.slice(0, 3).map((x) => {
      const { pay } = Snag.jobLabel(x.job), v = x.values;
      return `<li class="is-${sure ? 'ok' : 'warn'}"><button type="button" title="Open on Upwork" ${a('job', x.job.url ?? `https://www.upwork.com/jobs/${x.id}`)}>${K.mini(v.score / 10, v.score)}<span><b class="cut">${esc(x.job.title)}</b><small class="cut">${[esc(pay), v.label && `${esc(v.label)} proposals`, v.age === null ? '' : `${Snag.hours(v.age + (Date.now() - x.at) / 3_600_000)} ago`].filter(Boolean).join(' · ')}</small></span>${icon('out')}</button></li>`;
    }).join('')}</ul>${find}</section>`;
  };

  // ── The rest ───────────────────────────────────────────────────────────
  /** Something that stops Snag from working, said once: then the badge above stays away. */
  const block = (p) => (!navigator.onLine ? ['ban', "You're offline", 'Snag needs the internet to write.', ''] : !D.user && p ? ['person', "You're signed out", 'Sign in to write letters.', `<button type="button" class="btn g s" ${a('site', 'sign-in.html')}>Sign in</button>`] : D.user && D.credits === 0 ? ['coin', 'No credits left', 'Your match stays free.', `<button type="button" class="btn g s" ${a('dash', 'credits')}>Get credits</button>`] : null);
  const view = () => {
    const p = Snag.profile(), no = block(p);
    return `<div class="sn ${Snag.dark() ? 'dark' : ''} pop"><header class="ph"><img src="../icons/logo.svg" alt=""><div class="grow"><b>Snag AI</b><span class="d">${esc(p?.raw.name ?? D.user?.name ?? 'For Upwork')}</span></div>${no ? '' : K.credits('dash', 'credits')}<button type="button" class="xb" aria-label="Settings" title="Settings" ${a('dash', 'settings')}>${icon('gear')}</button></header>
      ${no ? `<div class="po-n"><i>${icon(no[0])}</i><div class="grow"><b>${no[1]}</b><span>${no[2]}</span></div>${no[3]}</div>` : ''}<main data-k="${p ? stuck || kind || 'home' : 'setup'}">${p ? page(p) : setup()}</main>
      <nav class="po-b" aria-label="Dashboard">${[['profile', 'person', 'Profile'], ['jobs', 'spark', 'Jobs'], ['alerts', 'bell', 'Alerts'], ['letters', 'pen', 'Letters'], ['audits', 'gauge', 'Audit']].map(([to, i, name]) => `<button type="button" ${a('dash', to)}>${icon(i)}${name}</button>`).join('')}</nav></div>`;
  };

  const away = (go) => async (v) => { await go(v); window.close(); }, open = (url) => chrome.tabs.create({ url });
  const draw = K.mount(document.getElementById('app'), view, {
    dash: away((v) => Snag.open('dashboard', v)), site: away((v) => Snag.open('site', v)), job: away(open), reload: away(() => chrome.tabs.reload(tab.id)),
    // The feed opens with Snag already showing what is new, like the Sync button on the Jobs page.
    find: away(async () => { D.pending = { type: 'feed', go: Date.now() }; await Snag.save('pending'); return open('https://www.upwork.com/nx/find-work/'); }),
    /** Opens Snag on the page in front, the same as pressing its small button there. */
    show: async (what) => {
      const opened = await chrome.tabs.sendMessage(tab.id, { type: 'show' }).catch(() => null);
      if (opened) return window.close();
      if (opened === false && what === 'profile') { await Snag.open('dashboard', 'profile'); return window.close(); } // someone else's profile
      stuck = opened === false ? 'wait' : 'old';
    }
  });
  Snag.watch(draw);
  for (const e of ['online', 'offline']) addEventListener(e, draw);
  await Snag.whoAmI();
  await Snag.save('user', 'credits');
  draw();
})();
