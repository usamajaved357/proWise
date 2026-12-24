// The small window behind the toolbar button: the job in this tab, credits, and the way to everything else.
(async () => {
  const { esc, icon, a, ring } = Snag.kit, K = Snag.kit, D = await Snag.load();
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true }), id = /upwork\.com\/(?:jobs|nx\/proposals|ab\/proposals)\/.*?(~\w{6,})/.exec(tab?.url ?? '')?.[1];

  function hero() {
    const p = Snag.profile(), job = D.work[id]?.job;
    if (!p) return `<div class="hero" style="border-top:1px solid var(--ln2)">${ring(D.user ? 40 : 8, 96, '<img src="../icons/logo.svg" width="38" height="38" alt="">', '')}<strong>${D.user ? 'Save your profile next' : 'Two minutes to set up'}</strong><p>Then every job is checked for you.</p><button type="button" class="btn p" style="width:100%;margin-top:14px" ${D.user ? a('dash', 'profile') : a('site', 'sign-up.html')}>${D.user ? 'Save my profile' : 'Create an account'}</button></div>`;
    if (!job) return `<div class="hero" style="border-top:1px solid var(--ln2)"><strong style="margin-top:4px">Open a job on Upwork</strong><p>Then press the small Snag button in the corner.</p><button type="button" class="btn p" style="width:100%;margin-top:14px" ${a('find')}>${icon('search')}Find jobs</button></div>`;
    const kept = D.work[id].audit?.for === p.id ? D.work[id].audit : null, n = Snag.score(Snag.parts(Snag.values(job, p), kept?.profileFit), D.prefs.imp, kept?.verdict);
    return `<div class="hero" style="border-top:1px solid var(--ln2)">${ring(n, 104, n, '%')}<strong>${Snag.call(n).match}</strong><p class="cut">${esc(job.title)}</p></div>`;
  }
  const view = () => `<div class="sn ${Snag.dark() ? 'dark' : ''} pop"><div class="ph"><img src="../icons/logo.svg" alt=""><div class="grow"><b>Snag AI</b><span class="d">${esc(Snag.profile()?.raw.name ?? D.user?.email ?? 'For Upwork')}</span></div><button type="button" class="xb" aria-label="Settings" ${a('dash', 'settings')}>${icon('gear')}</button></div>${hero()}
    <div class="sec row sb">${D.user ? `<div><b style="font-size:26px;letter-spacing:-.04em;line-height:1.1">${(D.credits ?? 0).toLocaleString('en-US')}</b> <span class="mut">credits left</span></div><button type="button" class="btn g s" ${a('dash', 'credits')}>Buy more</button>` : `<span class="mut">You are not signed in.</span><button type="button" class="btn g s" ${a('site', 'sign-in.html')}>Sign in</button>`}</div>
    <div class="sec f">${K.seg('look', [['light', 'Light'], ['dark', 'Dark'], ['auto', 'Auto']], D.prefs.look, 'Look')}<div class="row sb" style="margin-top:12px"><button type="button" class="tl" ${a('dash', 'profile')}>Open dashboard</button><button type="button" class="tl" ${a('dash', 'alerts')}>My filters</button></div></div></div>`;
  const away = (go) => (v) => { go(v); window.close(); };
  const draw = K.mount(document.getElementById('app'), view, { ...K.choices, dash: away((v) => Snag.open('dashboard', v)), site: away((v) => Snag.open('site', v)), find: away(() => chrome.tabs.create({ url: 'https://www.upwork.com/nx/find-work/' })) });
  Snag.watch(draw);
  await Snag.whoAmI();
  await Snag.save('user', 'credits');
  draw();
})();
