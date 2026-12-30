// The panel on Upwork: Match, Audit, Letter, and the small card that saves a profile.
{
  const { esc, icon, ic, badge, a, seg, sw, set, ring, meter, mark } = Snag.kit, K = Snag.kit, D = Snag.data;
  // Drawn here, not loaded: it also shows in a tab that lost its connection to Snag.
  const MARK = K.LOGO;
  const logo = (s = 32) => `<svg class="lg" viewBox="0 0 64 64" style="width:${s}px;height:${s}px" aria-hidden="true">${MARK}</svg>`;
  /** What the panel is showing right now. Starts again on every page. */
  const fresh = () => ({ kind: null, job: null, values: null, step: 'match', closed: true, busy: null, at: 0, part: 'budget', all: false, picks: [], note: '', own: {}, problem: null, saving: null, unknown: false, ask: null, reading: false, feed: null });
  const S = Snag.panel = fresh();
  let draw = () => {}, wrap, run = 0;
  const toast = (text) => K.toast(wrap, text), wait = (ms) => new Promise((done) => setTimeout(done, ms));

  const work = () => (D.work[S.job?.id] ??= {}), letters = () => work().letters, now = () => letters()?.vers[letters().v];
  const audit = () => (work().audit?.for === Snag.profile()?.id ? work().audit : null);
  const text = () => `${S.job.title} ${S.job.description}`;
  const parts = () => Snag.parts(S.values, audit()?.profileFit), score = () => Snag.scoreOf(S.values, D.prefs, audit()), values = () => ({ ...S.values, score: score() });
  const words = (s) => s.normalize('NFKC').split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
  const dark = () => (Snag.dark() ? 'dark' : '');
  const applyUrl = (id) => `https://www.upwork.com/nx/proposals/job/${id}/apply/`;

  /** How this one letter is written: the usual choices from the Letters page, with what was changed for this job. */
  const style = () => ({ ...D.prefs.letter, ...S.own });
  /** One filter against this job. Changing a filter happens in Alerts. */
  const held = (f, v) => {
    const [k, n, dir, , , , lim, val] = f, seen = v[k] !== null && v[k] !== undefined, ok = Snag.passes(f, v, D.prefs), mine = k === 'wage' && Snag.range();
    return `<li class="is-${!seen ? 'none' : ok ? 'ok' : 'bad'}">${seen ? ic(ok ? 'ok' : 'bad') : '<i class="nil"></i>'}<span>${mine ? 'Pay' : n}</span><small>${mine ? `you: ${Snag.span(mine)}` : `${dir} ${lim(D.prefs.lim[k])}`}</small><b>${seen ? esc(val(v[k], v)) : k === 'hire' && v.fresh ? 'New client' : k === 'fixed' && v.hourly ? 'Hourly job' : 'Not shown'}</b></li>`;
  };

  // ── Screens ────────────────────────────────────────────────────────────
  function match() {
    const v = values(), n = v.score, c = Snag.call(n), { m, ok } = Snag.judge(v, text(), D.prefs), w = Snag.wanted(text(), D.prefs), total = Snag.filterCount(D.prefs);
    const known = Snag.FILTERS.filter((f) => Snag.filterOn(f, D.prefs) && (!['wage', 'fixed'].includes(f[0]) || v[f[0]] !== null)), broken = (f) => !Snag.passes(f, v, D.prefs);
    const rows = [...known.filter(broken), ...known.filter((f) => !broken(f))]; // what fails comes first
    return `<div class="pb"><div class="hero">${ring(n, 112, n, '%')}<strong>${c.match}</strong><p>${c.worth}</p></div>
      ${low()}<div class="sec"><ul class="why"><li>${ic(!m.length ? 'ok' : ok ? 'warn' : 'bad')}<div><b>${!m.length ? 'Clears all your filters' : ok ? `Passes, with ${m.length} near miss${m.length > 1 ? 'es' : ''}` : `${m.length} mismatch${m.length > 1 ? 'es' : ''}`}</b>${m.length ? m.slice(0, 3).map((x) => esc(Snag.plain(x))).join('<br>') + (m.length > 3 ? `<br>and ${m.length - 3} more` : '') : `All ${total} of them, on ${D.prefs.preset}`}</div></li>
      ${w.length ? `<li>${ic('ok')}<div><b>Says ${w.slice(0, 3).map((x) => `"${esc(x)}"`).join(', ')}</b>Words you want to hear about</div></li>` : ''}</ul></div>
      <div class="sec f"><div class="row sb"><span class="lbl">Against your filters</span><button type="button" class="tl" ${a('dash', 'alerts')}>Change filters</button></div><ul class="hld">${rows.slice(0, S.all ? rows.length : 6).map((f) => held(f, v)).join('')}</ul>${rows.length > 6 ? `<button type="button" class="tl" style="margin-top:8px" ${a('all')}>${S.all ? 'Show fewer' : `Show ${rows.length - 6} more`}</button>` : ''}</div></div>
      <div class="pf"><button type="button" class="btn p" ${a('step', 'audit')}>${icon('search')}${audit() ? 'See the audit' : 'Audit this job'}</button><button type="button" class="btn g" ${a('step', 'letter')}>Letter</button></div>`;
  }

  function auditStep() {
    const au = audit();
    if (!au) return `<div class="pb"><div class="empty"><div class="h3">Is this job worth it?</div><p>The AI reads the post, the client and your profile, then gives you one plain answer.</p><button type="button" class="btn p" ${a('audit')}>${icon('search')}Audit this job · 1 credit</button></div></div>`;
    const n = score(), c = Snag.call(n), p = parts(), v = S.values;
    const mine = Snag.range(), rate = v.hourly && mine && v.top ? (() => { const max = Math.max(mine[1], v.top) * 1.2, at = (x) => Math.min(100, (x / max) * 100); return `<div class="fl plain ${v.top < mine[0] ? 'bad' : ''}" style="padding-top:0"><div class="fl-top"><span>Your range <small>${Snag.span(mine)}</small></span><b>${v.low && v.low !== v.top ? `$${v.low}-` : ''}$${Math.round(v.top)}/hr</b></div><div class="tr"><i class="z" style="left:${at(mine[0])}%;right:${100 - at(mine[1])}%"></i><i class="pin" style="left:${at(v.top)}%"></i></div></div>`; })() : '';
    return `<div class="pb"><div class="sec">${badge(c.k, c.do)}<div class="big" style="margin-top:16px"><b>${n}%</b><span>match</span></div><div style="margin:12px 0 16px">${meter(n, c.k)}</div><div class="h3">${c.fit}</div><p style="margin-top:4px;color:var(--ink2)">${esc(au.verdictReason)}</p>${au.connects ? `<p class="mut" style="margin-top:6px;font-size:13px">${au.connects.cost} Connects to apply${au.connects.left === null ? '' : `, ${au.connects.left} left`}</p>` : ''}</div>
      <div class="sec f"><div class="row sb"><span class="lbl">What makes the score</span><button type="button" class="tl" ${a('dash', 'alerts')}>What matters to you</button></div>
      ${Snag.PARTS.map(([k, name]) => { const [x, word, why] = p[k], open = S.part === k, l = Snag.level(x); return `<div class="part is-${l}"><button type="button" ${a('part-open', k)} aria-expanded="${open}"><span>${name}</span>${meter(x, l)}<b>${esc(word)}</b>${ic(l)}</button>${open ? `<div class="det"><p>${esc(why)}</p>${k === 'budget' ? rate : ''}</div>` : ''}</div>`; }).join('')}</div>
      ${au.hookSuggestion && c.k !== 'bad' ? `<div class="sec"><div class="row sb"><span class="lbl">Open with this line</span><button type="button" class="tl" ${a('copy', au.hookSuggestion)}>${icon('copy')}Copy</button></div><div class="quote">${esc(au.hookSuggestion)}</div></div>` : ''}
      ${au.strengths.length + au.concerns.length ? `<div class="sec"><ul class="why">${[['ok', au.strengths], ['warn', au.concerns]].map(([k, l]) => l.map((x) => `<li>${ic(k)}<div><b>${esc(x.title)}</b>${esc(x.detail)}</div></li>`).join('')).join('')}</ul></div>` : ''}</div>
      <div class="pf"><button type="button" class="btn ${c.k === 'bad' ? 'g grow' : 'p'}" ${a('step', 'letter')}>${icon('pen')}${c.k === 'bad' ? 'Write one anyway' : 'Write the letter'}</button><button type="button" class="btn g" ${a('audit')} title="Uses 1 credit">Again</button></div>`;
  }

  function plan() {
    const l = style(), p = Snag.profile(), usable = p.pieces.filter((x) => x.use !== 'Never'), first = [...usable].sort((x, y) => !!y.url - !!x.url);
    return `<div class="pb">${low()}<div class="sec"><div class="lbl">Proof to use <span class="soft">· ${S.picks.length ? `${S.picks.length} of 2 picked` : 'the closest one, picked for you'}</span></div>${first.length ? `<div class="apps ${first.length > 6 ? 'many' : ''}">${first.map((x) => `<button type="button" class="app" title="${esc(x.name)}" ${a('pick', x.name)} aria-pressed="${S.picks.includes(x.name)}" ${x.url ? '' : 'disabled'}>${K.tile(x, p.pieces.indexOf(x))}<b>${esc(Snag.shortName(x.name))}</b><span>${x.url ? esc(x.skills[0] ?? 'Project') : 'Needs a link'}</span><i class="t">${mark('ok')}</i></button>`).join('')}</div>` : `<p class="mut" style="font-size:13.5px">Your profile has no projects yet. Letters are stronger with one.</p>`}</div>
      <div class="sec"><div class="row sb"><span class="lbl">For this letter only</span><button type="button" class="tl" ${a('dash', 'letters')}>My usual choices</button></div><div class="only"><span>Tone</span>${seg('tone', K.TONES, l.tone, 'Tone')}<span>Price</span><div>${seg('price', [['rate', 'My rate'], ['other', 'My words'], ['none', 'Leave out']], l.price, 'Price')}${l.price === 'other' ? `<input class="inp" data-i="price" value="${esc(l.priceText)}" maxlength="120" placeholder="For example $2,400 fixed" aria-label="Your price">` : ''}</div><span>Ending</span>${K.ending(l)}</div></div>
      <div class="sec f">${set('Promise weekly updates', 'Only if you will send them', sw('part', l.weekly, 'Promise weekly updates', 'weekly'))}<input class="inp" style="margin-top:8px" data-i="note" value="${esc(S.note)}" maxlength="300" placeholder="Anything it must say?" aria-label="Anything it must say"></div></div>
      <div class="pf"><button type="button" class="btn p" ${a('write')}>${icon('pen')}Write it · 1 credit</button>${letters() && S.kind === 'apply' ? `<button type="button" class="btn g" ${a('back')}>Back</button>` : ''}</div>`;
  }

  const CHANGES = [['short', 'Shorter', 'lines'], ['bold', 'More confident', 'bolt'], ['warm', 'Warmer', 'heart'], ['hook', 'Better hook', 'spark'], ['rate', '', 'dollar'], ['swap', 'Swap project', 'redo']];
  const priced = (s) => /\$\d/.test(s.normalize('NFKC'));
  function letterStep() {
    const v = now(), l = letters(), plainText = v.letter.normalize('NFKC'), asks = v.asks ?? [];
    return `<div class="pb"><div class="sec"><div class="row sb">${badge('ok', v.own ? 'Your own text' : 'Ready to check')}<div class="vers" role="group" aria-label="Versions">${l.vers.map((x, i) => `<button type="button" ${a('version', i)} aria-pressed="${l.v === i}">${x.own ? 'Yours' : `v${i + 1 - (l.vers[0].own ? 1 : 0)}`}</button>`).join('')}</div></div>
      <p class="mut" style="margin-top:12px;font-size:13.5px"><b style="color:var(--ink)">${plainText.trim().length} characters</b>${v.answers?.length ? ` and ${v.answers.length} answer${v.answers.length > 1 ? 's' : ''}` : ''}, in the form. Read it, then press submit yourself.</p></div>
      ${v.warn?.length ? `<div class="sec"><div class="note">${mark('warn')}<div><b>Look at this first</b>${v.warn.map((x) => `<br>${esc(x)}`).join('')}</div></div></div>` : ''}
      ${v.tip ? `<div class="sec"><div class="note">${mark('warn')}<div><b>Before you send</b><br>${esc(v.tip)}</div></div></div>` : ''}
      <div class="sec"><div class="lbl">What the client sees first</div><div class="quote" style="font-size:14px;font-weight:500">${esc(plainText.replace(/\s+/g, ' ').slice(0, 160))}<span class="mut">...</span></div></div>
      ${asks.length ? `<div class="sec"><div class="row sb"><span class="lbl">Covers what they asked for</span><b style="font-size:13px">${asks.filter((x) => x.covered).length} of ${asks.length}</b></div><ul class="why">${asks.map((x) => `<li>${ic(x.covered ? 'ok' : 'warn')}<span class="grow">${esc(x.text[0].toUpperCase() + x.text.slice(1))}</span>${x.covered ? '' : `<button type="button" class="tl" ${a('cover', x.text)}>${icon('plus')}Add</button>`}</li>`).join('')}</ul></div>` : ''}
      <div class="sec f"><div class="row sb"><span class="lbl">Refine it in place</span><span class="tl" style="pointer-events:none">${v.own || l.changes ? '1 credit each' : 'First one is free'}</span></div><div class="pills">${CHANGES.map(([k, n, i]) => `<button type="button" class="pill ${S.busy === k ? 'on' : ''}" ${a('refine', k)} ${S.busy ? 'disabled' : ''}>${icon(i)}${S.busy === k ? 'Changing...' : n || (priced(v.letter) ? 'Drop the price' : 'Add my rate')}</button>`).join('')}</div>
      <button type="button" class="tl" style="margin-top:14px" ${a('plan')}>${icon('pen')}Start a new letter</button></div></div>
      <div class="pf" style="display:block">${K.ask('ask', S.busy === 'ask' ? 'Changing...' : 'Ask for any change', 'Send')}</div>`;
  }

  const WORK = { audit: ['Checking this job', 'About 5 seconds', ['Reading the job', 'Checking the client', 'Comparing with your profile']], letter: ['Writing your letter', '10 to 30 seconds', ['Reading the job', 'Picking your best proof', 'Writing in your tone', 'Checking every claim']], feed: ['Reading these jobs', 'Up to 20 seconds', ['Comparing each job with your profile', 'Checking pay and warning signs', 'Choosing the best ones']], profile: ['Saving your profile', 'A few seconds', ['Reading your profile', 'Collecting your projects']] };
  const working = () => { const [name, time, steps] = WORK[S.busy], title = S.busy === 'profile' && S.saved ? 'Syncing your profile' : name; return `<div class="pb"><div class="hero">${ring(((S.at + 1) / steps.length) * 92, S.kind === 'job' ? 112 : 84, logo(S.kind === 'job' ? 44 : 34), '')}<strong>${title}</strong><p>${time}</p></div><div class="sec"><ul class="rail">${steps.map((x, i) => `<li class="${i < S.at ? 'd' : i === S.at ? 'c' : ''}">${x}</li>`).join('')}</ul></div></div>`; };

  function problem() {
    const { code, error } = S.problem;
    if (code === 'SIGN_IN') return `<div class="pb"><div class="empty"><div class="h3">Sign in to go on.</div><p>New accounts get 2 free credits. Come back to this page when you are done.</p><button type="button" class="btn p" ${a('site', 'sign-in.html')}>Sign in</button> <button type="button" class="btn g" ${a('site', 'sign-up.html')}>Create an account</button></div></div>`;
    if (code === 'NO_CREDITS') return `<div class="pb"><div class="hero">${ring(0, 104, D.credits ?? 0, '')}<strong>${D.credits ? 'Not enough credits' : 'You are out of credits'}</strong><p>Buy once. They never expire.</p></div></div><div class="pf"><button type="button" class="btn p" ${a('dash', 'credits')}>Get credits</button><button type="button" class="btn g" ${a('clear')}>Back</button></div>`;
    if (code === 'HIRED') return `<div class="pb"><div class="empty"><div class="h3">Someone was already hired.</div><p>Snag AI did not use a credit. You can still write a letter if you want to.</p><button type="button" class="btn g" ${a('clear')}>Back</button> <button type="button" class="btn p" ${a('write', 'anyway')}>Write it anyway</button></div></div>`;
    const busy = code === 'AI_BUSY' || code === 'AI_FAILED';
    return `<div class="pb"><div class="empty"><div class="h3">${busy ? (code === 'AI_BUSY' ? 'The AI is busy.' : 'That did not work.') : code === 'SLOW_DOWN' ? 'One moment.' : 'Something is in the way.'}</div><p>${busy ? 'Nothing was charged. Your choices are saved.' : esc(error)}</p><button type="button" class="btn g" ${a('clear')}>Back</button>${S.problem.again ? ` <button type="button" class="btn p" ${a('again')}>${icon('redo')}Try again</button>` : ''}</div></div>`;
  }

  /** The form was opened without looking at the job first, so there is nothing true to write about yet. */
  const noJob = () => `<div class="pb"><div class="empty"><div class="h3">Open the job page first.</div><p>Snag AI writes from the job post, and hasn't read this one yet. Open it once, then come back here.</p><button type="button" class="btn p" ${a('job-page')}>Open the job</button></div></div>`;

  /** Shown once, before anything is read. Plain words, so nobody is surprised later. */
  const notice = () => `<div class="pb"><div class="nt"><div class="h3">Before Snag reads a page</div><ul>
      <li><span class="tile">${icon('bolt')}</span><div><b>It works when you press it</b>It never searches, refreshes or applies alone.</div></li>
      <li><span class="tile">${icon('pen')}</span><div><b>You stay in charge</b>You read every letter and send it yourself.</div></li>
      <li><span class="tile care">${icon('shield')}</span><div><b>Upwork is strict about extensions</b>Its rules cover any tool that reads its pages, and it has restricted some accounts. Using Snag is your choice.</div></li></ul></div></div>
      <div class="pf nt-f"><button type="button" class="tl" ${a('rules')}>Read the rules${icon('out')}</button><span class="grow"></span><button type="button" class="quiet" ${a('close')}>Not now</button><button type="button" class="btn p" ${a('agree')}>I understand</button></div>`;

  const CALLS = { apply: ['ok', 'Apply'], maybe: ['warn', 'Maybe'], skip: ['bad', 'Skip'] };
  const picks = () => { const p = Snag.profile(), ids = new Set(S.feed.jobs.map((j) => j.id)); return D.found.filter((x) => ids.has(x.id) && x.for === p?.id).map((x) => Snag.pick(x, D.prefs, p)).sort(Snag.bestFirst); };
  /** One checked job: its score, what it is, and the one thing that decides. */
  const seenJob = (x) => {
    const mood = CALLS[x.call][0], tags = x.said === 'skip' ? [] : x.m;
    return `<li class="is-${mood}"><button type="button" title="Open on Upwork" ${a('see', x.job.url)}>${K.mini(x.values.score / 10, x.values.score)}<span class="grow"><b class="cut">${esc(x.job.title)}</b>${tags.length ? `<span class="fj-t">${tags.slice(0, 3).map((y) => `<i>${esc(Snag.plain(y))}</i>`).join('')}</span>` : `<span class="fj-y">${esc(x.ai.why)}</span>`}</span></button></li>`;
  };
  /** The jobs on the page that is open: how many are new, and the answers. */
  function feedStep() {
    const { jobs, fresh } = S.feed, seen = picks(), n = Math.min(fresh.length, 30), of = (k) => seen.filter((x) => x.call === k), good = of('apply').length, maybe = of('maybe').length, some = good + maybe;
    if (!jobs.length) return `<div class="pb"><div class="empty"><div class="h3">No jobs on this page yet.</div><p>Wait until your feed or your search shows some jobs, then try again.</p><button type="button" class="btn p" ${a('look')}>${icon('redo')}Look again</button></div></div>`;
    // The ones worth a look, or else the three that came closest.
    const show = some ? seen.slice(0, Math.min(some, 5)) : seen.slice(0, 3), title = n ? `${n} new job${n > 1 ? 's' : ''} on this page` : good ? `${good} worth applying to` : maybe ? `${maybe} worth a look` : 'Nothing to apply to here';
    const about = n ? `${fresh.length > 30 ? 'The first 30 of them. ' : ''}Find out which to apply to, and why.` : some ? `You checked all ${jobs.length} on this page.` : 'You save your Connects. Try the next page or a search.';
    const act = !D.user ? `<button type="button" class="btn p" ${a('site', 'sign-in.html')}>Sign in to check</button>` : D.credits === 0 ? `<button type="button" class="btn p" ${a('dash', 'credits')}>Get credits to check</button>` : `<button type="button" class="btn p" ${a('feed')}>${icon('spark')}Check ${n === 1 ? 'it' : `all ${n}`} · 1 credit</button>`;
    return `<div class="pb">${low()}<div class="fh"><span class="fh-n is-${n ? 'new' : good ? 'ok' : maybe ? 'warn' : 'none'}">${n || good || maybe || icon('check', 2.6)}</span><div class="grow"><div class="h3">${title}</div><p>${about}</p></div></div>
      ${seen.length ? `<div class="fb"><div class="fb-h"><span class="lbl">${n ? 'Checked before' : some ? 'Best first' : 'Came closest'}</span><span class="fb-c">${Object.entries(CALLS).map(([k, [mood, word]]) => `<span class="is-${mood}"><i></i>${word} <b>${of(k).length}</b></span>`).join('')}</span></div><ul class="fj">${show.map(seenJob).join('')}</ul></div>` : ''}</div>
      <div class="pf">${n ? `${act}${seen.length ? `<button type="button" class="btn g" ${a('dash', 'jobs')}>See all</button>` : ''}` : `<button type="button" class="btn p" ${a('dash', 'jobs')}>See them in Jobs for you</button>`}</div>`;
  }
  /** This tab was open while Snag was updated, so it can't reach the rest of Snag any more. */
  const cutOff = () => `<div class="pb"><div class="empty"><span class="tile">${icon('sync')}</span><div class="h3">Snag was just updated</div><p>Reload this page to go on. You are still signed in, and nothing is lost.</p><button type="button" class="btn p" ${a('reload')}>Reload the page</button></div></div>`;

  /** The first time: three steps on one line. */
  function start() {
    const at = D.user ? 1 : 0;
    return `<div class="pb"><div class="hero">${ring(at ? 40 : 8, 84, logo(34), '')}<strong>Two minutes to set up</strong><p>Then every job is checked for you.</p></div><div class="sec"><ul class="rail">${['Sign in or create an account', 'Save your Upwork profile', 'Open any job'].map((x, i) => `<li class="${i < at ? 'd' : i === at ? 'c' : ''}">${x}</li>`).join('')}</ul></div></div>
      <div class="pf">${at ? `<button type="button" class="btn p" ${a('dash', 'profile')}>Save my profile</button>` : `<button type="button" class="btn p" ${a('site', 'sign-up.html')}>Create an account</button><button type="button" class="btn g" ${a('site', 'sign-in.html')}>Sign in</button>`}</div>`;
  }
  const low = () => (D.user && D.credits !== null && D.credits > 0 && D.credits <= D.prefs.low ? `<div class="sec"><div class="row sb"><span style="font-size:13.5px"><b>${D.credits} credit${D.credits === 1 ? '' : 's'} left</b></span><button type="button" class="tl" ${a('dash', 'credits')}>Get more</button></div></div>` : '');

  function panel() {
    const names = [['match', 'Match'], ['audit', 'Audit'], ['letter', 'Letter']], cur = S.step === 'plan' ? 2 : names.findIndex((n) => n[0] === S.step), p = Snag.profile(), feed = S.kind === 'feed', off = Snag.cutOff(), plainView = feed || S.ask || off, small = plainView || !p || S.unknown;
    const long = S.busy && WORK[S.busy], body = off ? cutOff() : S.ask ? notice() : !p ? start() : S.unknown ? noJob() : S.problem ? problem() : long ? working() : feed ? feedStep() : { match, audit: auditStep, plan, letter: letterStep }[S.step]();
    return `<div class="sn ${dark()} panel ${small ? 'small' : ''} ${D.prefs.side === 'Left' ? 'left' : ''}" data-k="panel" role="complementary" aria-label="Snag AI"><div class="ph">${logo()}<div class="grow"><b>Snag AI</b><span class="d">${off ? 'A new version is ready' : S.ask ? 'Not part of Upwork' : feed ? 'Jobs on this page' : esc(S.job?.title ?? 'This job')}</span></div>${S.ask || off ? '' : K.credits('dash', 'credits')}<button type="button" class="xb" aria-label="Close" ${a('close')}>${icon('x')}</button></div>
      ${p && !S.unknown && !plainView ? `<div class="steps"><i style="width:calc(18px + (100% - 36px) * ${[1 / 6, 0.5, 5 / 6][cur].toFixed(4)})"></i>${names.map((n, i) => `<button type="button" ${a('step', n[0])} class="${i < cur ? 'past' : i === cur ? 'cur' : ''}">${n[1]}</button>`).join('')}</div>` : ''}
      <div data-k="${off ? 'off' : S.ask ? 'ask' : p ? (S.problem ? 'problem' : long ? S.busy : feed ? 'feed' : S.step) : 'start'}" style="display:contents">${body}</div></div>`;
  }

  /** Our logo as a round coin, like the one in the credits badge. */
  const orb = `<svg class="orb" viewBox="0 0 64 64" aria-hidden="true">${MARK}</svg>`;
  /** The small button in the corner: the credits badge, with our logo as its coin. */
  const fab = (text, busy) => `<button type="button" class="sn ${dark()} fab ${D.prefs.side === 'Left' ? 'left' : ''} ${busy ? 'go' : ''}" ${a('open')}>${orb}<span>${text}</span></button>`;
  const button = () => (S.reading ? fab('Reading...', true) : S.kind === 'feed' ? fab('Check jobs') : S.kind === 'job' && !S.job ? fab('Check job') : S.job && !S.unknown && Snag.profile() ? fab(`<b>${score()}%</b> match`) : fab('Snag AI'));

  function profileCard() {
    const s = S.saving, side = D.prefs.side === 'Left' ? 'left:24px' : 'right:24px', p = s?.profile, missing = p?.pieces.filter((x) => !x.url) ?? [];
    if (S.closed) return S.saved ? fab('Sync my profile') : fab('Save my profile');
    const body = S.busy ? working() : s?.failed ? `<div class="sec"><div class="h3" style="font-size:19px">We couldn't read this page.</div><p class="mut" style="margin:4px 0 16px">Wait until your whole profile is showing, then try again. What you saved before is still there.</p><button type="button" class="btn p" style="width:100%" ${a('saveProfile')}>${icon('redo')}Try again</button></div>`
      : p ? `<div class="sec"><div class="h3" style="font-size:19px;margin-bottom:8px">${s.again ? 'Profile synced.' : 'Profile saved.'}</div><ul class="why"><li>${ic('ok')}${esc([p.raw.title || p.raw.summary ? 'Title' : '', Snag.rateOf(p.raw) ? 'rate' : '', `${(p.raw.skillsArr ?? p.raw.skills ?? []).length} skills`].filter(Boolean).join(', '))}</li><li>${ic(p.pieces.length ? 'ok' : 'warn')}${p.total > p.pieces.length ? `${p.pieces.length} of your ${p.total}` : p.pieces.length} portfolio project${p.pieces.length === 1 && !(p.total > 1) ? '' : 's'}</li>${p.total > p.pieces.length ? `<li>${ic('warn')}<div>To add the rest, open the next page of your portfolio on Upwork, then press Add more.</div></li>` : ''}${missing.length ? `<li>${ic('warn')}${missing.length} without a link</li>` : ''}</ul>${p.total > p.pieces.length ? `<button type="button" class="btn p" style="width:100%;margin-top:12px" ${a('saveProfile')}>${icon('plus')}Add more</button>` : ''}<div class="row" style="margin-top:${p.total > p.pieces.length ? 8 : 12}px"><button type="button" class="btn ${p.total > p.pieces.length ? 'g' : 'p'} grow" ${a('dash', 'profile')}>${missing.length ? `${icon('link')}Add the links` : 'Open dashboard'}</button><button type="button" class="btn g grow" ${a('dash', 'audits')}>${icon('gauge')}Audit it</button></div></div>`
      : `<div class="sec"><div class="h3" style="font-size:19px">${S.saved ? 'Sync your profile?' : 'Is this your profile?'}</div><p class="mut" style="margin:4px 0 16px">${S.saved ? 'Do this after you change something on Upwork. Your links and choices stay.' : 'Snag AI reads this page once, and only when you press the button. It writes every letter from it.'}</p><button type="button" class="btn p" style="width:100%" ${a('saveProfile')}>${S.saved ? `${icon('sync')}Sync now` : `${icon('down')}Save my profile`}</button></div>`;
    return `<div class="sn ${dark()} fc" style="position:absolute;bottom:24px;${side}" data-k="card"><div class="ph" style="border-bottom:1px solid var(--ln2)">${logo()}<b class="grow">Snag AI</b><button type="button" class="xb" aria-label="Close" ${a('close')}>${icon('x')}</button></div>${body}</div>`;
  }

  const view = () => (S.kind === 'profile' && !S.ask && !(Snag.cutOff() && !S.closed) ? profileCard() : S.kind ? (S.closed ? button() : panel()) : '');

  // ── What the buttons do ────────────────────────────────────────────────
  /** Shows the steps moving while the server works. `then` gets the answer, unless the page changed meanwhile. */
  async function long(kind, ms, task) {
    const me = ++run;
    Object.assign(S, { busy: kind, at: 0, problem: null });
    draw();
    const timer = setInterval(() => { if (S.at < WORK[kind][2].length - 1) { S.at++; draw(); } }, ms);
    const answer = await task().catch((error) => { console.error('[Snag AI]', error); return { code: 'FAILED', error: 'Something went wrong. Please try again.' }; });
    clearInterval(timer);
    if (me !== run) return null;
    S.busy = null;
    return answer;
  }
  /** True when the answer is usable; otherwise shows what is wrong. */
  function good(answer, again) {
    if (!answer) return false;
    if (typeof answer.balance === 'number') D.credits = answer.balance;
    if (!answer.code) return true;
    if (answer.code !== 'REPEAT') S.problem = { ...answer, again };
    return false;
  }

  /** Their own limits from Alerts, for the ones that are switched on. */
  const limits = () => { const { lim, off } = D.prefs, on = (k, any) => (off[k] || any(lim[k]) ? null : lim[k]); return { minValue: on('fixed', (v) => !v), maxProposals: on('prop', (v) => v >= 60), maxAge: on('age', (v) => v > 168) }; };

  async function doAudit() {
    const p = Snag.profile(), job = S.job;
    const answer = await long('audit', 1500, () => Snag.api('/ai/job-audit', { id: crypto.randomUUID(), job: Snag.jobForServer(job), who: Snag.who(p), categories: p.fields, limits: limits() }));
    if (!good(answer, 'audit')) return;
    D.work[job.id] = { ...D.work[job.id], audit: { ...answer.audit, for: p.id } };
    await Snag.save('work');
  }

  const settings = (p) => {
    const l = style(), always = p.pieces.filter((x) => x.use === 'Always' && x.url).map((x) => x.name);
    return { tone: l.tone.toLowerCase(), price: l.price, priceText: l.priceText, week: l.week, free: l.free, weekly: l.weekly, note: [S.note, l.always].map((x) => x.trim().replace(/\.$/, '')).filter(Boolean).join('. '), must: (S.picks.length ? S.picks : always).slice(0, 2), only: S.picks.length > 0 };
  };
  const tipOf = (r) => r.tips?.[0] ?? '';

  async function write(anyway) {
    const p = Snag.profile(), job = S.job;
    if (D.prefs.on.skip && !anyway && S.values.open === false) { S.problem = { code: 'HIRED' }; return; }
    if (S.kind === 'job') { // the form is on another page: it is written there, with these choices
      D.work[job.id] = { ...D.work[job.id], plan: { picks: S.picks, note: S.note, own: S.own, go: Date.now() } };
      await Snag.save('work');
      window.open(applyUrl(job.id), '_blank');
      return;
    }
    if (!Snag.form.there()) return toast('The letter box is not on this page yet.');
    const typed = Snag.form.letter().trim(), before = letters()?.vers[0]?.own ? [letters().vers[0]] : typed && !letters() ? [{ own: true, letter: typed, answers: [], asks: [] }] : [], id = crypto.randomUUID();
    const answer = await long('letter', 4500, () => Snag.api('/ai/letter', { id, job: Snag.jobForServer(job), who: Snag.who(p, { picks: S.picks, facts: true }), settings: settings(p), categories: p.fields, questions: Snag.form.questions() }));
    if (!good(answer, 'write')) return;
    const vers = [...before, { letter: answer.letter, answers: answer.answers.filter(Boolean).length ? answer.answers : [], asks: answer.asks, tip: tipOf(answer), warn: answer.warnings }];
    D.work[job.id] = { ...D.work[job.id], letters: { id, vers, v: vers.length - 1, changes: 0, at: Date.now() } };
    Snag.form.fill(answer.letter, answer.answers);
    S.step = 'letter';
    await Snag.save('work');
  }

  const REQUEST = {
    short: (v) => `Make it clearly shorter: about ${Math.max(50, words(v.letter) - 30)} words in total. Keep the opening, the strongest project with its link, and the sign-off.`,
    bold: () => 'Make it more confident and direct. No hedging and no filler.', warm: () => 'Make it warmer and more personal, without getting longer.',
    hook: () => 'Write a different, stronger first sentence about their problem or risk. Keep everything else.', swap: () => 'Replace one of the projects with a different one from the portfolio list that also fits. Keep everything else.',
    rate: (v) => (priced(v.letter) ? 'Take the price, the rate and the timeline out. Keep everything else.' : 'Add the hourly rate naturally in one short sentence. Keep everything else.')
  };
  async function change(kind, request) {
    if (S.busy) return;
    const p = Snag.profile(), job = S.job, l = letters(), v = now(), current = Snag.form.letter().trim() || v.letter;
    if (current !== v.letter) l.vers[l.v] = { ...v, letter: current }; // their own edits come along
    const me = ++run;
    S.busy = kind;
    draw();
    const answer = await Snag.api('/ai/letter/change', { id: crypto.randomUUID(), letterId: v.own ? undefined : l.id, letter: current, request, asks: (v.asks ?? []).map((x) => x.text), job: Snag.jobForServer(job), who: Snag.who(p, { facts: true }), settings: settings(p), categories: p.fields });
    if (me !== run) return;
    S.busy = null;
    if (!good(answer)) return;
    l.vers = [...l.vers.slice(0, l.v + 1), { letter: answer.letter, answers: v.answers, asks: answer.asks.length ? answer.asks : v.asks, warn: answer.warnings }].slice(-8);
    l.v = l.vers.length - 1;
    l.changes++;
    Snag.form.fill(answer.letter);
    await Snag.save('work');
    toast(answer.free ? 'Changed, for free. Your answers stayed the same.' : 'Changed. Your answers stayed the same.');
  }

  async function saveProfile() {
    const page = Snag.profileId(location.href), answer = await long('profile', 1800, async () => {
      if (page.type === 'freelancer') return Snag.readProfile();
      const raw = await chrome.runtime.sendMessage({ type: 'page', what: 'agency' });
      return raw && { raw: { ...raw, skillsArr: raw.skills, tier: raw.topRatedPlusStatus === 'ELIGIBLE' ? 'Top Rated Plus' : raw.topRatedStatus === 'ELIGIBLE' ? 'Top Rated' : '' }, projects: raw.portfolio.map((x) => ({ ...x, urls: [] })), photo: raw.photo };
    });
    const r = answer?.raw;
    // A half-loaded page must never replace a good profile with blanks.
    if (!r?.name || !(r.title || r.bio || r.summary || r.description || r.skillsArr?.length)) { S.saving = { failed: true }; return; }
    S.saving = { profile: await Snag.saveProfile({ ...page, ...answer }), again: S.saved };
    S.saved = true;
  }

  /** Nothing is read before the person has seen the notice once. */
  const gate = (then) => { if (D.prefs.agreed) return then(); Object.assign(S, { ask: then, closed: false }); };
  async function openJob() {
    const me = ++run;
    S.reading = true; draw();
    const job = await Snag.readJob();
    if (me !== run) return;
    S.reading = false;
    if (!job?.id || job.jobStats.jobUnavailable) { S.closed = true; return toast(job ? 'This job is no longer available.' : "We couldn't read this job. Reload the page and try again."); }
    Object.assign(S, { job, values: Snag.values(job, Snag.profile()), closed: false });
    await Snag.rememberJob(job, S.values);
  }
  function openFeed() {
    const p = Snag.profile(), known = new Set(D.found.filter((x) => x.for === p?.id).map((x) => x.id)), jobs = Snag.readFeed();
    Object.assign(S, { feed: { jobs, fresh: jobs.filter((j) => !known.has(j.id)) }, problem: null, closed: false });
  }
  async function checkFeed() {
    const p = Snag.profile(), jobs = S.feed.fresh.slice(0, 30);
    const answer = await long('feed', 5000, () => Snag.api('/ai/feed', { id: crypto.randomUUID(), jobs: jobs.map(Snag.jobForServer), who: Snag.who(p), categories: p.fields }));
    if (!good(answer, 'feed')) return;
    await Snag.rememberFeed(jobs, answer.picks, p);
    S.feed.fresh = S.feed.fresh.slice(30);
  }

  const actions = {
    tone: (v) => { S.own.tone = v; }, price: (v) => { S.own.price = v; }, ending: (v) => { S.own.free = v === 'free'; }, part: (v) => { S.own[v] = !style()[v]; },
    reload: () => location.reload(), open: () => (Snag.cutOff() ? void (S.closed = false) : gate(() => (S.kind === 'feed' ? openFeed() : S.kind === 'job' && !S.job ? openJob() : (S.closed = false)))), close: () => { Object.assign(S, { closed: true, ask: null }); },
    agree: async () => { const go = S.ask; D.prefs.agreed = Date.now(); await Snag.save('prefs'); Object.assign(S, { ask: null, closed: S.kind !== 'profile' }); await go?.(); }, rules: () => { window.open('https://support.upwork.com/hc/en-us/articles/43342677368467-Use-bots-and-other-automation-properly', '_blank'); },
    look: openFeed, feed: checkFeed, see: (url) => { window.open(url, '_blank'); }, all: () => { S.all = !S.all; }, 'part-open': (k) => { S.part = S.part === k ? '' : k; },
    'job-page': () => { window.open(`https://www.upwork.com/jobs/${S.job.id}`, '_blank'); }, dash: (v) => Snag.open('dashboard', v), site: (v) => { Snag.open('site', v); }, clear: () => { S.problem = null; }, again: () => { const { again } = S.problem; S.problem = null; return again === 'audit' ? doAudit() : again === 'feed' ? checkFeed() : write(true); },
    step: async (k) => {
      if (S.busy) { run++; S.busy = null; }
      S.problem = null;
      S.step = k === 'letter' ? (S.kind === 'apply' && letters() ? 'letter' : 'plan') : k;
      if (k === 'audit' && !audit()) await doAudit();
    },
    audit: doAudit, write: (v) => write(v === 'anyway'), plan: () => { S.step = 'plan'; }, back: () => { S.step = 'letter'; },
    pick: (name) => { S.picks = S.picks.includes(name) ? S.picks.filter((x) => x !== name) : [...S.picks.slice(-1), name]; },
    version: async (i) => { const l = letters(), current = Snag.form.letter().trim(); if (current && current !== now().letter) l.vers[l.v] = { ...now(), letter: current }; l.v = +i; Snag.form.fill(now().letter, now().answers); await Snag.save('work'); },
    refine: (k) => change(k, REQUEST[k](now())), cover: (x) => change('ask', `Also cover this, in one short sentence: "${x}". If the profile doesn't show it, say honestly how the sender would handle it.`),
    ask: async (_, __, el) => { const box = el.closest('.ask').querySelector('input'), wish = box.value.trim(); if (!wish) return box.focus(); await change('ask', wish); if (!S.problem) box.value = ''; },
    copy: (t) => navigator.clipboard.writeText(t).then(() => toast('Copied.'), () => toast('Select the text and copy it.')),
    saveProfile: () => gate(saveProfile)
  };
  const typed = (key, value) => { if (key === 'note') S.note = value; else if (key === 'price') S.own.priceText = value; };

  // ── Opening pages ──────────────────────────────────────────────────────
  // Opening a page only shows the small button. Reading starts with a press.
  Snag.showJob = () => { run++; Object.assign(S, { kind: 'job', closed: true }); draw(); };
  Snag.showFeed = () => {
    const me = ++run;
    Object.assign(S, { kind: 'feed', closed: true });
    draw();
    if (D.pending?.type !== 'feed' || Date.now() - D.pending.go > 60_000 || !Snag.profile()) return;
    // Came from the Sync button in the dashboard, so show what is new as soon as the jobs are there. The check itself still waits for a press.
    Promise.resolve(gate(async () => {
      S.reading = true; draw();
      for (let i = 0; i < 30 && me === run && !Snag.readFeed().length; i++) await new Promise((ok) => setTimeout(ok, 400));
      if (me !== run) return; // Upwork moved on to another address, and that one starts again
      S.reading = false; D.pending = null; openFeed();
      await Snag.save('pending');
    })).then(draw);
  };
  Snag.showForm = async () => {
    const me = ++run, id = Snag.jobId(), saved = D.work[id]?.job, there = await Snag.form.ready();
    if (me !== run || !there) return;
    const job = saved ?? { id, at: Date.now(), title: 'This job', description: '', skills: [], jobStats: {} }, { picks = [], note = '', own = {}, go = 0 } = D.work[id]?.plan ?? {};
    Object.assign(S, { kind: 'apply', job, values: Snag.values(job, Snag.profile()), step: 'plan', closed: !go, picks, note, own: { ...own }, unknown: !saved });
    if (letters() && Snag.form.letter().trim()) S.step = 'letter';
    draw();
    if (go && Date.now() - go < 180_000 && !Snag.form.letter().trim()) {
      D.work[id].plan.go = 0;
      await Snag.save('work');
      await write(true);
      draw();
    }
  };
  Snag.showProfile = () => {
    const page = Snag.profileId(location.href), saved = D.profiles.some((p) => p.id === page.id), asked = D.pending?.id === page.id || (page.type === 'agency' && D.pending?.type === 'agency'); // Upwork sends agency links on to another address
    const own = !!document.querySelector('[data-test="pib-edit-button"], [class*="edit-profile"], [aria-label*="Edit profile" i], a[href*="/profile/edit"], [aria-label^="Edit title" i]');
    if (!saved && !asked && !own) return; // somebody else's profile
    Object.assign(S, { kind: 'profile', saved, closed: saved && !asked });
    draw();
    // Came from the Sync button in the dashboard, so read it straight away.
    if (saved && asked && Date.now() - (D.pending.go ?? 0) < 45_000) Promise.resolve(gate(saveProfile)).then(draw);
  };
  /** A press in the toolbar popup. False when there is nothing to open here (yet). */
  Snag.openPanel = async () => { if (!S.kind) return false; await actions.open(); draw(); return true; };
  Snag.clearPanel = () => { run++; for (const k of Object.keys(S)) delete S[k]; Object.assign(S, fresh()); draw(); };

  Snag.startPanel = async () => {
    const host = document.createElement('div');
    host.id = 'snag-ai';
    host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483000;pointer-events:none';
    // Closed in the store version, so the page around it can't press our buttons.
    const shadow = host.attachShadow({ mode: Snag.SITE.startsWith('https') ? 'closed' : 'open' }), sheet = new CSSStyleSheet();
    const [css, font] = await Promise.all([fetch(chrome.runtime.getURL('shared/ui.css')).then((r) => r.text()), fetch(chrome.runtime.getURL('fonts/Inter-var.woff2')).then((r) => r.arrayBuffer())]);
    sheet.replaceSync(css);
    shadow.adoptedStyleSheets = [sheet];
    document.fonts.add(new FontFace('Inter', font, { weight: '400 700' }));
    wrap = document.createElement('div');
    const root = document.createElement('div');
    root.className = 'sn layer';
    wrap.append(root);
    shadow.append(wrap);
    document.documentElement.append(host);
    // Typing here must not trigger Upwork's keyboard shortcuts.
    for (const type of ['keydown', 'keyup', 'keypress']) wrap.addEventListener(type, (e) => e.stopPropagation());
    draw = K.mount(root, view, actions, typed);
    Snag.watch(() => { if (S.unknown && D.work[S.job.id]?.job) return Snag.showForm(); if (S.job) S.values = Snag.values(S.job, Snag.profile()); if (D.user && S.problem?.code === 'SIGN_IN') S.problem = null; draw(); });
  };
}
