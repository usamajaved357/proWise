// The panel on Upwork: Match, Audit, Letter, and the small card that saves a profile.
{
  const { esc, icon, ic, a, meter, mark, say } = Snag.kit, K = Snag.kit, D = Snag.data;
  // Drawn here, not loaded: it also shows in a tab that lost its connection to Snag.
  const MARK = K.LOGO;
  const logo = (s) => `<svg class="lg" viewBox="0 0 64 64" ${s ? `style="width:${s}px;height:${s}px;border-radius:6px"` : ''} aria-hidden="true">${MARK}</svg>`;
  const dial = (i, fill) => K.dial(icon(i, 1.9), fill), head = (title, more = '') => `<div class="sh"><h2>${title}</h2>${more}</div>`;
  /** What the panel is showing right now. Starts again on every page. */
  const fresh = () => ({ kind: null, job: null, values: null, step: 'match', closed: true, busy: null, at: 0, part: 'budget', problem: null, saving: null, unknown: false, ask: null, reading: false, feed: null });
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

  /** One line of facts: an icon in the colour of how good it is, what it is, more about it, and the value itself. */
  const fact = (i, mood, name, about, value) => `<li class="jf is-${mood}"><i>${icon(i, 1.9)}</i><div><b>${name}</b>${about ? `<span>${about}</span>` : ''}</div><em>${String(value).replace('\u2605', '<s>\u2605</s>')}</em></li>`;
  // Which filters belong to which line. The rest (countries, words, kinds of job) are said above the lines.
  const LINES = { skills: ['skill'], pay: ['wage', 'fixed'], client: ['hire', 'rate', 'spent', 'pay', 'past'], crowd: ['prop', 'int', 'inv', 'open'], time: ['age'], cost: ['con'] };

  // ── Screens ────────────────────────────────────────────────────────────
  /** The job at a glance: what makes the match, with what is outside the person's filters in red. */
  function match() {
    const v = values(), n = v.score, c = Snag.call(n), p = parts(), { m, ok } = Snag.judge(v, text(), D.prefs), w = Snag.wanted(text(), D.prefs), total = Snag.filterCount(D.prefs), things = `${m.length} thing${m.length > 1 ? 's' : ''}`;
    const named = Object.fromEntries([...Snag.FILTERS, ...Snag.CHECKS].map((f) => [f[1], f[0]])), line = (x) => Object.keys(LINES).find((k) => LINES[k].includes(named[x[0]])), rest = m.filter((x) => !line(x) && named[x[0]] !== 'score');
    // The value itself is at the end of the line already, so only the limit is said for it.
    const shown = (x) => ['wage', 'fixed', 'rate', 'prop', 'age', 'con'].includes(named[x[0]]), wrong = (x) => { const want = x[2].replace(/^min (.+)/, '$1 or more').replace(/^max (.+)/, 'up to $1'), at = shown(x); return esc(!want ? Snag.plain(x) : at ? `You want ${want}` : `${Snag.plain(x)}, you want ${want}`); };
    /** What a line says: what is wrong with it first, or else what is good to know. */
    const row = (k, i, name, part, about, value) => {
      const off = m.filter((x) => line(x) === k), mood = off.length ? 'bad' : part === null || /^(Unknown|Not shown)$/.test(part[1]) ? 'none' : Snag.level(part[0]) === 'bad' && k !== 'cost' ? 'warn' : Snag.level(part[0]); // red is only for the person's own filters, and for too few Connects
      return fact(i, off.length && !off.some(shown) ? 'bad calm' : mood, name, off.length ? off.map(wrong).join('. ') : esc(about), esc(value));
    };
    const list = (a) => `${a.slice(0, 2).join(', ')}${a.length > 2 ? ` +${a.length - 2}` : ''}`, mine = Snag.range(), fits = [...v.got, ...v.near], cost = S.job.jobStats?.requiredConnects ?? null, left = S.job.jobStats?.availableConnects ?? null;
    const client = [v.spent === null ? '' : `${Snag.money(v.spent)} spent`, v.hire === null ? '' : `${v.hire}% hire rate`, v.pay ? 'verified' : ''].filter(Boolean).join(', '), crowd = [v.int === null ? '' : v.int ? `${v.int} in interviews` : 'Nobody in interviews yet', v.left > 1 ? `${v.left} places to fill` : ''].filter(Boolean).join(', ');
    return `<div class="pb">${say(K.scored(n), c.match, c.worth)}
      <div class="sec"><div class="sh">${ic(!m.length ? 'ok' : ok ? 'warn' : 'bad')}<h2>${!m.length ? `Clears all ${total} filters` : ok ? `Passes, ${things} just outside` : `${things} outside your filters`}</h2><button type="button" class="tl" ${a('dash', 'alerts')}>Change</button></div>
      ${rest.length + w.length ? `<div class="tg2">${rest.map((x) => `<i>${esc(Snag.plain(x))}</i>`).join('')}${w.slice(0, 3).map((x) => `<i class="y">Says "${esc(x)}"</i>`).join('')}</div>` : ''}<ul>
        ${row('skills', 'spark', 'Skills', v.wanted.length ? p.skills : null, v.other.length ? `Different skill set: ${list(v.other)}` : fits.length ? list(fits) : v.wanted.length ? `They ask for ${list(v.wanted)}` : 'The post lists none', v.wanted.length ? `${fits.length} of ${v.wanted.length}` : 'Not listed')}
        ${row('pay', 'dollar', 'Pay', p.budget, v.hourly && mine ? `You charge ${Snag.span(mine)}` : v.fixed ? p.budget[2].replace(/^\S+ is about/, 'About') : '', v.hourly ? (v.top ? `${v.low && v.low !== v.top ? `$${v.low}-` : ''}$${Math.round(v.top)}/hr` : 'Not shown') : v.fixed ? `$${v.fixed.toLocaleString('en-US')}` : 'Not shown')}
        ${row('client', 'shield', 'Client', p.client, client || 'Nothing to go on yet', v.rate === null ? 'No rating' : `${v.rate.toFixed(1)} \u2605`)}
        ${row('crowd', 'person', 'Proposals', v.prop === null ? null : p.comp, crowd, v.label ?? (v.prop === null ? 'Not shown' : v.prop))}
        ${row('time', 'clock', 'Posted', p.time, v.seen === null ? { Early: v.prop > 20 ? 'Filling up fast' : 'You are early', Today: 'Still fresh', Late: 'Getting old', Old: 'Been up for a while' }[p.time[1]] ?? '' : `Client looked ${v.seen < 1 ? 'under an hour' : Snag.hours(v.seen)} ago`, v.age === null ? 'Not shown' : `${Snag.hours(v.age)} ago`)}
        ${cost === null ? '' : row('cost', 'bolt', 'Connects', left === null ? null : [left < cost ? 0 : 90, ''], left === null ? 'To apply' : left < cost ? `Not enough, you have ${left}` : `You have ${left}`, cost)}</ul></div></div>
      <div class="pf">${writeButton()}${audit() ? go(a('step', 'audit'), 'See audit', '', 'g') : `<button type="button" class="btn g" title="Optional: the AI reads the post, the client and your profile" ${a('audit')}>Audit · 1 credit</button>`}</div>`;
  }
  /** The one main button of a job: it writes, with the person's usual choices. */
  const writeButton = () => (letters() && S.kind === 'apply' ? go(a('step', 'letter'), 'Open your letter', 'pen') : go(a('write'), 'Write cover letter · 1 credit', 'pen'));

  function auditStep() {
    const au = audit();
    if (!au) return match();
    const n = score(), c = Snag.call(n), p = parts(), v = S.values, odds = Snag.chance(v);
    const mine = Snag.range(), rate = v.hourly && mine && v.top ? (() => { const max = Math.max(mine[1], v.top) * 1.2, at = (x) => Math.min(100, (x / max) * 100); return `<div class="fl plain ${v.top < mine[0] ? 'bad' : ''}"><div class="fl-top"><span>Your range <small>${Snag.span(mine)}</small></span><b>${v.low && v.low !== v.top ? `$${v.low}-` : ''}$${Math.round(v.top)}/hr</b></div><div class="tr"><i class="z" style="left:${at(mine[0])}%;right:${100 - at(mine[1])}%"></i><i class="pin" style="left:${at(v.top)}%"></i></div></div>`; })() : '';
    return `<div class="pb">${say(K.scored(n), c.fit.replace(/\.$/, ''), `${esc(au.verdictReason)}${au.connects ? `<span class="po-x ${au.connects.left !== null && au.connects.left < au.connects.cost ? 'no' : ''}">${au.connects.cost} Connects${au.connects.left === null ? ' to apply' : `, you have ${au.connects.left}`}</span>` : ''}`)}${odds ? `<div class="odds is-${odds.k}">${ic(odds.k)}<div><b>${odds.title}</b><p>${esc(odds.why)}</p></div></div>` : ''}
      <div class="sec">${head('What makes the score', `<button type="button" class="tl" ${a('dash', 'alerts')}>Change</button>`)}
      ${Snag.PARTS.map(([k, name]) => { const [x, word, why] = p[k], open = S.part === k, l = Snag.level(x); return `<div class="part is-${l}"><button type="button" ${a('part-open', k)} aria-expanded="${open}"><span>${name}</span>${meter(x, l)}<b>${esc(word)}</b>${icon('down1', 2.6)}</button>${open ? `<div class="det"><p>${esc(why)}</p>${k === 'budget' ? rate : ''}</div>` : ''}</div>`; }).join('')}</div>
      ${au.strengths.length + au.concerns.length ? `<div class="sec"><ul class="why">${[['ok', au.strengths], ['warn', au.concerns]].map(([k, l]) => l.map((x) => `<li>${ic(k)}<div><b>${esc(x.title)}</b>${esc(x.detail)}</div></li>`).join('')).join('')}</ul></div>` : ''}
      ${au.hookSuggestion && c.k !== 'bad' ? `<div class="sec">${head('A strong first line', `<button type="button" class="tl" ${a('copy', au.hookSuggestion)}>${icon('copy')}Copy</button>`)}<div class="quote">${esc(au.hookSuggestion)}</div></div>` : ''}
      <div class="sec f"><button type="button" class="tl" ${a('audit')}>${icon('redo')}Audit again · 1 credit</button></div></div>
      <div class="pf">${writeButton()}${go(a('step', 'match'), 'Back', '', 'g')}</div>`;
  }

  /** The same when letters follow one of their own. */
  function ownPlan(x) {
    const keep = x.mode === 'keep', open = x.gaps.filter((g) => !g.keep).length;
    return `<div class="pb">${say(dial('pen'), 'Ready when you are', keep ? 'Snag keeps your words and fills in what is new for this client.' : 'Snag reads the post and writes it the way you write.')}
      <div class="sec"><div class="sh"><h2>Your letter</h2><button type="button" class="tl" ${a('dash', 'letters')}>Change</button></div><ul>
        ${fact('mail', 'pri', 'My way', keep ? 'Your own words stay as they are' : 'New sentences in your voice', esc(x.name))}
        ${fact(keep ? 'copy' : 'spark', 'pri', keep ? 'Changes for this job' : 'Like yours', keep ? 'The parts you marked' : 'Greeting, order, length and ending', keep ? `${open} part${open === 1 ? '' : 's'}` : `About ${Math.round(x.text.length / 10) * 10} characters`)}</ul></div></div>
      <div class="pf">${go(a('write'), 'Write it my way · 1 credit', 'pen')}${letters() && S.kind === 'apply' ? go(a('back'), 'Back', '', 'g') : ''}</div>`;
  }
  /** Before the letter: how it will be written. Nothing to choose here, the choices live on the Letters page. */
  function plan() {
    const x = Snag.style();
    if (x) return ownPlan(x);
    const l = D.prefs.letter, p = Snag.profile(), usable = Snag.linked(p), always = usable.filter((x) => x.use === 'Always'), rate = Snag.rateOf(p.raw), names = always.slice(0, 2).map((x) => Snag.shortName(x.name)).join(' and ');
    return `<div class="pb">${say(dial('pen'), 'Ready when you are', 'Snag reads the post and writes it for this client.')}
      <div class="sec"><div class="sh"><h2>Your letter</h2><button type="button" class="tl" ${a('dash', 'letters')}>Change</button></div><ul>
        ${fact('work', 'pri', 'Proof', usable.length ? (names ? `Always shows ${esc(names)}` : `The closest of your ${usable.length} project${usable.length > 1 ? 's' : ''}`) : 'Add a project with a link to make it stronger', usable.length ? 'Picked for you' : 'None yet')}
        ${fact('chat', 'pri', 'Tone', l.free ? "Ends by asking when they're free" : 'Ends with a question', esc(l.tone))}
        ${fact('dollar', 'pri', 'Price', l.price === 'rate' ? 'Only if they ask for it' : l.price === 'other' ? 'In your own words' : 'The letter says nothing about it', esc(l.price === 'rate' ? (rate ? `$${rate}/hr` : 'Not set') : l.price === 'other' ? l.priceText || 'Not set' : 'Left out'))}
        ${l.weekly || l.always.trim() ? fact('plus', 'pri', 'Also says', esc([l.weekly ? 'Weekly updates' : '', l.always.trim()].filter(Boolean).join('. ')), '') : ''}</ul></div></div>
      <div class="pf">${go(a('write'), 'Write cover letter · 1 credit', 'pen')}${letters() && S.kind === 'apply' ? go(a('back'), 'Back', '', 'g') : ''}</div>`;
  }

  /** A version by its style, with a number when there are more of the same: "My way", "My way 2". */
  const WAYS = { mine: 'My way', snag: "Snag's way" };
  const wayOf = (v) => (v.way === 'mine' ? 'mine' : 'snag');
  const versName = (l, i) => {
    const v = l.vers[i], real = l.vers.filter((x) => !x.own), both = new Set(real.map(wayOf)).size > 1;
    if (v.own) return 'Yours';
    if (!both) return `v${real.indexOf(v) + 1}`;
    const n = real.filter((x) => wayOf(x) === wayOf(v)).indexOf(v);
    return `${WAYS[wayOf(v)]}${n ? ` ${n + 1}` : ''}`;
  };
  /** The other way to write this letter, when there is one: free once for each letter. */
  const other = (l) => { const has = new Set(l.vers.filter((x) => !x.own).map(wayOf)); return !D.styles.length || has.size > 1 || !has.size ? null : has.has('mine') ? 'snag' : 'mine'; };

  const CHANGES = [['short', 'Shorter', 'lines'], ['bold', 'More confident', 'bolt'], ['warm', 'Warmer', 'heart'], ['hook', 'Better hook', 'spark'], ['rate', '', 'dollar'], ['swap', 'Swap project', 'redo']];
  const priced = (s) => /\$\d/.test(s.normalize('NFKC'));
  function letterStep() {
    const v = now(), l = letters(), plainText = v.letter.normalize('NFKC'), asks = v.asks ?? [];
    const notes = [...(v.warn?.length ? [['Look at this first', v.warn]] : []), ...(v.notes?.length || v.tip ? [['Before you send', [...(v.notes ?? []), v.tip].filter(Boolean)]] : [])], count = v.answers?.length ?? 0;
    return `<div class="pb">${say(dial('check', 100), v.own ? 'Your own text is back' : 'Your letter is in the form', `${plainText.trim().length} characters${count ? ` and ${count} answer${count > 1 ? 's' : ''}` : ''}. Read it, then submit it yourself.`)}
      ${notes.length ? `<div class="sec">${notes.map(([title, all]) => `<div class="note">${mark('warn')}<div><b>${title}</b>${all.map((x) => `<span style="display:block;margin-top:5px">${esc(x)}</span>`).join('')}</div></div>`).join('')}</div>` : ''}
      <div class="sec">${head('What the client sees first')}<div class="quote">${esc(plainText.replace(/\s+/g, ' ').slice(0, 160))}<span class="mut">...</span></div></div>
      ${v.fit?.length ? `<div class="sec">${head('Like your letter')}<ul class="fit">${v.fit.map((x) => `<li>${ic(x.ok ? 'ok' : 'warn')}<b>${esc(x.name)}</b><span class="cut" title="${esc(x.text)}">${esc(x.text)}</span></li>`).join('')}</ul></div>` : ''}
      ${asks.length ? `<div class="sec">${head('What they asked for', `<em>${asks.filter((x) => x.covered).length} of ${asks.length} covered</em>`)}<ul class="why">${asks.map((x) => `<li>${ic(x.covered ? 'ok' : 'warn')}<span class="grow">${esc(x.text[0].toUpperCase() + x.text.slice(1))}</span>${x.covered ? '' : `<button type="button" class="tl" ${a('cover', x.text)}>${icon('plus')}Add</button>`}</li>`).join('')}</ul></div>` : ''}
      ${other(l) ? `<div class="sec"><button type="button" class="sww" ${S.busy ? 'disabled' : a('other')}>${other(l) === 'mine' ? `<i class="wy-i">${icon('pen')}</i>` : logo(28)}<span class="grow"><b>${other(l) === 'mine' ? 'See it my way too' : "See it Snag's way too"}</b><small>Keep both and pick the one you like</small></span><em>${l.switched ? '1 credit' : 'Free'}</em></button></div>` : ''}
      <div class="sec">${head('Change it', `<em>${v.own || l.changes ? '1 credit each' : 'First one is free'}</em>`)}<div class="pills">${CHANGES.map((x) => (v.way === 'mine' && x[0] === 'hook' ? ['like', 'More like me', 'pen'] : x)).map(([k, n, i]) => `<button type="button" class="pill ${S.busy === k ? 'on' : ''}" ${a('refine', k)} ${S.busy ? 'disabled' : ''}>${icon(i)}${S.busy === k ? 'Changing...' : n || (priced(v.letter) ? 'Drop the price' : 'Add my rate')}</button>`).join('')}</div></div>
      <div class="sec f"><div class="sh" style="margin:0">${l.vers.length > 1 ? `<div class="vers grow" role="group" aria-label="Versions">${l.vers.map((x, i) => `<button type="button" ${a('version', i)} aria-pressed="${l.v === i}">${versName(l, i)}</button>`).join('')}</div>` : ''}<button type="button" class="tl" ${a('plan')}>${icon('pen')}Start a new letter</button></div></div></div>
      <div class="pf">${K.ask('ask', S.busy === 'ask' ? 'Changing...' : 'Ask for any change', 'Send')}</div>`;
  }

  const WORK = { audit: ['Checking this job', 'About 5 seconds', ['Reading the job', 'Checking the client', 'Comparing with your profile']], letter: ['Writing your letter', 'About 20 seconds', ['Reading the job', 'Picking your best proof', 'Writing in your tone', 'Checking every claim']], feed: ['Reading these jobs', 'Up to 20 seconds', ['Comparing each job with your profile', 'Checking pay and warning signs', 'Choosing the best ones']], profile: ['Saving your profile', 'A few seconds', ['Reading your profile', 'Collecting your projects']] };
  const working = () => { const [name, time, steps] = WORK[S.busy]; return `<div class="pb">${say(K.dial(logo(20), ((S.at + 1) / steps.length) * 92), S.busy === 'profile' && S.saved ? 'Syncing your profile' : name, S.busy === 'letter' && Snag.form.questions().length ? 'With the answers, about 40 seconds' : time)}<div class="sec"><ul class="rail">${steps.map((x, i) => `<li class="${i < S.at ? 'd' : i === S.at ? 'c' : ''}">${x}</li>`).join('')}</ul></div></div>`; };
  /** One message with its buttons: everything that is not a step of its own. */
  const message = (d, title, says, buttons) => `<div class="pb">${say(d, title, says)}</div>${buttons ? `<div class="pf">${buttons}</div>` : ''}`;
  const go = (act, word, i, cls = 'p') => `<button type="button" class="btn ${cls}" ${act}>${i ? icon(i) : ''}${word}</button>`, back = () => go(a('clear'), 'Back', '', 'g');

  function problem() {
    const { code, error, again } = S.problem, retry = again ? go(a('again'), 'Try again', 'redo') : '';
    if (code === 'SIGN_IN') return message(dial('person'), 'Sign in to go on', 'New accounts get 2 free credits. Come back here when you are done.', go(a('site', 'sign-in.html'), 'Sign in') + go(a('site', 'sign-up.html'), 'Create an account', '', 'g'));
    if (code === 'NO_CREDITS') return message(dial('coin'), D.credits ? 'Not enough credits' : 'You are out of credits', 'Buy once. They never expire.', go(a('dash', 'credits'), 'Get credits') + back());
    if (code === 'HIRED') return message(dial('person', 100), 'Someone was already hired', 'No credit was used. You can still write a letter if you want to.', go(a('write', 'anyway'), 'Write it anyway', 'pen') + back());
    if (code === 'AI_BUSY' || code === 'AI_FAILED') return message(dial('redo'), code === 'AI_BUSY' ? 'The AI is busy' : 'That did not work', 'Nothing was charged. Your choices are saved.', retry + back());
    return message(dial(code === 'OFFLINE' ? 'ban' : 'redo'), code === 'SLOW_DOWN' ? 'One moment' : code === 'OFFLINE' ? 'No connection' : 'Something is in the way', esc(error), retry + back());
  }

  /** The form was opened without looking at the job first, so there is nothing true to write about yet. */
  const noJob = () => message(dial('search'), 'Open the job page first', 'Snag writes from the job post and has not read this one yet. Open it once, then come back.', go(a('job-page'), 'Open the job', 'out'));

  /** Shown once, before anything is read. Plain words, so nobody is surprised later. */
  const notice = () => `<div class="pb"><div class="nt"><h2>Before Snag reads a page</h2><ul>
      <li><span class="tile">${icon('bolt')}</span><div><b>It helps with the job you open</b>It reads that job, and other pages only when you press. It never searches, refreshes or applies alone.</div></li>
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
    if (!jobs.length) return message(dial('search'), 'No jobs on this page yet', 'Wait until your feed or your search shows some jobs.', go(a('look'), 'Look again', 'redo'));
    // The ones worth a look, or else the three that came closest.
    const show = some ? seen.slice(0, Math.min(some, 5)) : seen.slice(0, 3), title = n ? `${n} new job${n > 1 ? 's' : ''} on this page` : good ? `${good} worth applying to` : maybe ? `${maybe} worth a look` : 'Nothing to apply to here';
    const about = n ? `${fresh.length > 30 ? 'The first 30 of them. ' : ''}Find out which to apply to, and why.` : some ? `You checked all ${jobs.length} on this page.` : 'You save your Connects. Try the next page or a search.';
    const act = !D.user ? `<button type="button" class="btn p" ${a('site', 'sign-in.html')}>Sign in to check</button>` : D.credits === 0 ? `<button type="button" class="btn p" ${a('dash', 'credits')}>Get credits to check</button>` : `<button type="button" class="btn p" ${a('feed')}>${icon('spark')}Check ${n === 1 ? 'it' : `all ${n}`} · 1 credit</button>`;
    const lead = n || good || maybe, d = !n && some ? `<span class="po-m is-${good ? 'ok' : 'warn'}">${K.mini(10, lead)}</span>` : lead ? K.dial(`<em>${lead}</em>`, 100) : dial('check', 100);
    return `<div class="pb">${say(d, title, about)}
      ${seen.length ? `<div class="sec">${head(n ? 'Checked before' : some ? 'Best first' : 'Came closest', `<span class="fb-c">${Object.entries(CALLS).map(([k, [mood, word]]) => `<span class="is-${mood}"><i></i>${word} <b>${of(k).length}</b></span>`).join('')}</span>`)}<ul class="fj">${show.map(seenJob).join('')}</ul></div>` : ''}</div>
      <div class="pf">${n ? `${act}${seen.length ? go(a('dash', 'jobs'), 'See all', '', 'g') : ''}` : go(a('dash', 'jobs'), 'See them in Jobs for you')}</div>`;
  }
  /** This tab was open while Snag was updated, so it can't reach the rest of Snag any more. */
  const cutOff = () => message(dial('sync'), 'Reload this page', 'Snag was updated after you opened it. You are still signed in, and nothing is lost.', go(a('reload'), 'Reload page', 'sync'));

  /** The first time: three steps on one line. */
  function start() {
    const at = D.user ? 1 : 0;
    return `<div class="pb">${say(K.dial(logo(20), at ? 40 : 8), at ? 'One more step' : 'Two minutes to set up', 'Then every job shows your match.')}<div class="sec"><ul class="rail">${['Create your account', 'Save your Upwork profile', 'Open a job and see your match'].map((x, i) => `<li class="${i < at ? 'd' : i === at ? 'c' : ''}">${x}</li>`).join('')}</ul></div></div>
      <div class="pf">${at ? go(a('dash', 'profile'), 'Save my profile', 'person') : go(a('site', 'sign-up.html'), 'Create an account')}</div>`;
  }

  function panel() {
    const names = [['match', 'Match'], ['letter', 'Cover letter']], cur = ['plan', 'letter'].includes(S.step) || S.busy === 'letter' ? 1 : 0, // the audit is an extra of the match
      p = Snag.profile(), feed = S.kind === 'feed', off = Snag.cutOff(), plainView = feed || S.ask || off;
    const long = S.busy && WORK[S.busy], body = off ? cutOff() : S.ask ? notice() : !p ? start() : S.unknown ? noJob() : S.problem ? problem() : long ? working() : feed ? feedStep() : { match, audit: auditStep, plan, letter: letterStep }[S.step]();
    return `<div class="sn ${dark()} panel ${D.prefs.side === 'Left' ? 'left' : ''}" data-k="panel" role="complementary" aria-label="Snag AI"><div class="ph">${logo()}<div class="grow"><b>Snag AI</b><span class="d">${off ? 'A new version is ready' : S.ask ? 'Not part of Upwork' : feed ? 'Jobs on this page' : esc(S.job?.title ?? 'This job')}</span></div>${S.ask || off ? '' : K.credits('dash', 'credits')}<button type="button" class="xb" aria-label="Close" ${a('close')}>${icon('x')}</button></div>
      ${p && !S.unknown && !plainView ? `<div class="steps"><i style="width:calc(12px + (100% - 24px) * ${[0.25, 0.75][cur]})"></i>${names.map((n, i) => `<button type="button" ${a('step', n[0])} class="${i < cur ? 'past' : i === cur ? 'cur' : ''}">${n[1]}</button>`).join('')}</div>` : ''}
      <div data-k="${off ? 'off' : S.ask ? 'ask' : p ? (S.problem ? 'problem' : long ? S.busy : feed ? 'feed' : S.step) : 'start'}" style="display:contents">${body}</div></div>`;
  }

  /** Our logo as a round coin, like the one in the credits badge. */
  const orb = `<svg class="orb" viewBox="0 0 64 64" aria-hidden="true">${MARK}</svg>`;
  /** The small button in the corner: our logo, inside the score once a job is read, and what a press is for. */
  const fab = (text, busy, n) => `<button type="button" class="sn ${dark()} fab ${D.prefs.side === 'Left' ? 'left' : ''} ${busy ? 'go' : ''} ${n === undefined ? '' : `scored is-${Snag.level(n)}`}" ${n === undefined ? '' : `title="${n}% match. Open Snag to write the cover letter"`} ${a('open')}><i>${orb}${n === undefined ? '' : `<svg class="fab-r" viewBox="0 0 30 30" fill="none" aria-hidden="true"><circle cx="15" cy="15" r="13.500"/><circle cx="15" cy="15" r="13.500" pathLength="100" stroke-dasharray="${n} 100"/></svg>`}</i>${n === undefined ? '' : `<b>${n}%</b>`}<span>${text}</span></button>`;
  const button = () => { const job = S.job && !S.unknown && Snag.profile(), word = letters() && S.kind === 'apply' ? 'Open letter' : 'Write letter'; return S.reading ? fab('Reading...', true) : S.kind === 'feed' ? fab('Check jobs') : job ? fab(word, false, score()) : ['job', 'apply'].includes(S.kind) && Snag.profile() ? fab('Write letter') : fab('Snag AI'); };

  function profileCard() {
    const s = S.saving, p = s?.profile, missing = p?.pieces.filter((x) => !x.url) ?? [], more = p?.total > p?.pieces.length;
    if (S.closed) return S.saved ? fab('Sync my profile') : fab('Save my profile');
    const points = () => { const r = p.raw, n = p.pieces.length; return `<div class="sec"><ul class="why">${[['ok', [r.title || r.summary ? 'Title' : '', Snag.rateOf(r) ? 'rate' : '', `${(r.skillsArr ?? r.skills ?? []).length} skills`].filter(Boolean).join(', ')], [n ? 'ok' : 'warn', more ? `${n} of your ${p.total} projects` : `${n} project${n === 1 ? '' : 's'}`], more && ['warn', 'For the rest, open the next page of your portfolio on Upwork, then press Add more.'], missing.length && ['warn', `${missing.length} without a link`]].filter(Boolean).map(([k, x]) => `<li>${ic(k)}<span>${esc(x)}</span></li>`).join('')}</ul></div>`; };
    const body = S.busy ? working()
      : s?.failed ? message(dial('redo'), "We couldn't read this page", 'Wait until your whole profile shows, then try again. What you saved before is still there.', go(a('saveProfile'), 'Try again', 'redo'))
      : p ? `<div class="pb">${say(dial('check', 100), s.again ? 'Profile synced' : 'Profile saved', 'Every letter and match uses it from now on.')}${points()}</div><div class="pf">${more ? go(a('saveProfile'), 'Add more', 'plus') : missing.length ? go(a('dash', 'profile'), 'Add the links', 'link') : go(a('dash', 'profile'), 'Open dashboard')}${go(a('dash', 'audits'), 'Audit it', 'gauge', 'g')}</div>`
      : S.saved ? message(dial('sync', 100), 'Sync your profile?', 'Do this after you change something on Upwork. Your links and choices stay.', go(a('saveProfile'), 'Sync now', 'sync'))
      : message(dial('person'), 'Is this your profile?', 'Snag reads this page once, and only when you press. It writes every letter from it.', go(a('saveProfile'), 'Save my profile', 'down'));
    return `<div class="sn ${dark()} panel fc ${D.prefs.side === 'Left' ? 'left' : ''}" data-k="card" role="complementary" aria-label="Snag AI"><div class="ph">${logo()}<div class="grow"><b>Snag AI</b><span class="d">Your Upwork profile</span></div><button type="button" class="xb" aria-label="Close" ${a('close')}>${icon('x')}</button></div>${body}</div>`;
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
    S.step = 'audit';
    const answer = await long('audit', 1500, () => Snag.api('/ai/job-audit', { id: crypto.randomUUID(), job: Snag.jobForServer(job), who: Snag.who(p), categories: p.fields, limits: limits() }));
    if (!good(answer, 'audit')) return;
    D.work[job.id] = { ...D.work[job.id], audit: { ...answer.audit, for: p.id } };
    await Snag.save('work');
  }

  const settings = (p, way = Snag.style() ? 'mine' : 'snag') => {
    const l = D.prefs.letter, always = p.pieces.filter((x) => x.use === 'Always' && x.url).map((x) => x.name);
    return { tone: l.tone.toLowerCase(), price: l.price, priceText: l.priceText, week: l.week, free: l.free, weekly: l.weekly, note: l.always.trim().replace(/\.$/, ''), must: always.slice(0, 2), only: false, own: way === 'mine' ? Snag.styleForServer(Snag.style() ?? D.styles.find((x) => x.id === l.style) ?? D.styles[0]) : undefined };
  };
  const tipOf = (r) => r.tips?.[0] ?? '';

  const version = (answer) => ({ way: answer.way, fit: answer.fit, shape: answer.shape, letter: answer.letter, answers: answer.answers.filter(Boolean).length ? answer.answers : [], asks: answer.asks, tip: tipOf(answer), notes: answer.notes ?? [], warn: answer.warnings });
  const ask = (id, way, more) => { const p = Snag.profile(), job = S.job; return Snag.api('/ai/letter', { id, job: Snag.jobForServer(job), who: Snag.who(p, { facts: true }), settings: settings(p, way), categories: p.fields, questions: Snag.form.questions(), earlier: way === 'mine' ? [] : Snag.lastLetters(job.id), ...more }); };
  /** The same letter the other way, next to the one that is there. */
  async function writeOther() {
    const l = letters(), way = l && other(l), current = Snag.form.letter().trim();
    if (!way || !Snag.form.there()) return;
    if (current && current !== now().letter) l.vers[l.v] = { ...now(), letter: current };
    const answer = await long('letter', 4500, () => ask(crypto.randomUUID(), way, { switchOf: l.id }));
    if (!good(answer, 'other')) return;
    l.vers = [...l.vers, version(answer)].slice(-8);
    l.v = l.vers.length - 1;
    l.switched = true;
    Snag.form.fill(answer.letter, answer.answers);
    S.step = 'letter';
    await Snag.save('work');
  }

  async function write(anyway) {
    const p = Snag.profile(), job = S.job;
    if (D.prefs.on.skip && !anyway && S.values.open === false) { S.problem = { code: 'HIRED' }; return; }
    if (S.kind === 'job') { // the form is on another page: it is written there
      D.work[job.id] = { ...D.work[job.id], plan: { go: Date.now() } };
      await Snag.save('work');
      window.open(applyUrl(job.id), '_blank');
      return;
    }
    if (!Snag.form.there()) return toast('The letter box is not on this page yet.');
    const typed = Snag.form.letter().trim(), before = letters()?.vers[0]?.own ? [letters().vers[0]] : typed && !letters() ? [{ own: true, letter: typed, answers: [], asks: [] }] : [], id = crypto.randomUUID();
    const answer = await long('letter', 4500, () => ask(id, Snag.style() ? 'mine' : 'snag'));
    if (!good(answer, 'write')) return;
    const vers = [...before, version(answer)];
    D.work[job.id] = { ...D.work[job.id], letters: { id, vers, v: vers.length - 1, changes: 0, at: Date.now() } };
    Snag.form.fill(answer.letter, answer.answers);
    S.step = 'letter';
    await Snag.save('work');
  }

  const REQUEST = {
    short: (v) => `Make it clearly shorter: about ${Math.max(50, words(v.letter) - 30)} words in total. Keep the opening, the strongest project with its link, and the sign-off.`,
    bold: () => 'Make it more confident and direct. No hedging and no filler.', warm: () => 'Make it warmer and more personal, without getting longer.',
    like: () => 'Make it sound more like the letter of their own: their kind of sentences, their small phrases, their order. Keep every fact.',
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
    const answer = await Snag.api('/ai/letter/change', { id: crypto.randomUUID(), letterId: v.own ? undefined : l.id, letter: current, request, asks: (v.asks ?? []).map((x) => x.text), job: Snag.jobForServer(job), who: Snag.who(p, { facts: true }), settings: settings(p, wayOf(v)), categories: p.fields });
    if (me !== run) return;
    S.busy = null;
    if (!good(answer)) return;
    l.vers = [...l.vers.slice(0, l.v + 1), { way: v.way, shape: v.shape, letter: answer.letter, answers: v.answers, asks: answer.asks.length ? answer.asks : v.asks, warn: answer.warnings }].slice(-8);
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
  async function openJob(alone) {
    const me = ++run;
    S.reading = true; draw();
    const job = await Snag.readJob();
    if (me !== run) return;
    S.reading = false;
    if (!job?.id || job.jobStats.jobUnavailable) { S.closed = true; return alone ? undefined : toast(job ? 'This job is no longer available.' : "We couldn't read this job. Reload the page and try again."); }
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
    reload: () => location.reload(), open: () => (Snag.cutOff() ? void (S.closed = false) : gate(() => (S.kind === 'feed' ? openFeed() : S.kind === 'job' && !S.job ? openJob() : (S.closed = false)))), close: () => { Object.assign(S, { closed: true, ask: null }); },
    agree: async () => { const go = S.ask; D.prefs.agreed = Date.now(); await Snag.save('prefs'); Object.assign(S, { ask: null, closed: S.kind !== 'profile' }); await go?.(); }, rules: () => { window.open('https://support.upwork.com/hc/en-us/articles/43342677368467-Use-bots-and-other-automation-properly', '_blank'); },
    look: openFeed, feed: checkFeed, see: (url) => { window.open(url, '_blank'); }, 'part-open': (k) => { S.part = S.part === k ? '' : k; },
    'job-page': () => { window.open(`https://www.upwork.com/jobs/${S.job.id}`, '_blank'); }, dash: (v) => Snag.open('dashboard', v), site: (v) => { Snag.open('site', v); }, clear: () => { S.problem = null; }, again: () => { const { again } = S.problem; S.problem = null; return again === 'audit' ? doAudit() : again === 'feed' ? checkFeed() : again === 'other' ? writeOther() : write(true); },
    step: (k) => {
      if (S.busy) { run++; S.busy = null; }
      S.problem = null;
      S.step = k === 'letter' ? (S.kind === 'apply' && letters() ? 'letter' : 'plan') : k;
    },
    audit: doAudit, other: writeOther, write: (v) => write(v === 'anyway'), plan: () => { S.step = 'plan'; }, back: () => { S.step = 'letter'; },
    version: async (i) => { const l = letters(), current = Snag.form.letter().trim(); if (current && current !== now().letter) l.vers[l.v] = { ...now(), letter: current }; l.v = +i; Snag.form.fill(now().letter, now().answers); await Snag.save('work'); },
    refine: (k) => change(k, REQUEST[k](now())), cover: (x) => change('ask', `Also cover this, in one short sentence: "${x}". If the profile doesn't show it, say honestly how the sender would handle it.`),
    ask: async (_, __, el) => { const box = el.closest('.ask').querySelector('input'), wish = box.value.trim(); if (!wish) return box.focus(); await change('ask', wish); if (!S.problem) box.value = ''; },
    copy: (t) => navigator.clipboard.writeText(t).then(() => toast('Copied.'), () => toast('Select the text and copy it.')),
    saveProfile: () => gate(saveProfile)
  };


  // ── Opening pages ──────────────────────────────────────────────────────
  /**
   * A job on its own page shows its facts by itself, once that tab is really looked at. Only what is on the page is read,
   * and nothing is sent. Every other page only shows the small button: there, reading starts with a press.
   */
  Snag.showJob = () => {
    const me = ++run;
    Object.assign(S, { kind: 'job', closed: true });
    draw();
    if (!D.prefs.on.auto || !D.prefs.agreed || !Snag.profile() || Snag.cutOff()) return;
    const show = () => { if (!document.hidden) document.removeEventListener('visibilitychange', show); if (!document.hidden && me === run && !S.job) openJob(true).then(draw); };
    document.addEventListener('visibilitychange', show);
    show();
  };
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
    const job = saved ?? { id, at: Date.now(), title: 'This job', description: '', skills: [], jobStats: {} }, { go = 0 } = D.work[id]?.plan ?? {};
    Object.assign(S, { kind: 'apply', job, values: Snag.values(job, Snag.profile()), step: 'plan', closed: !go, unknown: !saved });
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
  Snag.openPanel = async (step) => { if (!S.kind) return false; await actions.open(); if (step && S.job && !S.ask && !S.unknown) actions.step(step); draw(); return true; };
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
    draw = K.mount(root, view, actions);
    Snag.watch(() => { if (S.unknown && D.work[S.job.id]?.job) return Snag.showForm(); if (S.job) S.values = Snag.values(S.job, Snag.profile()); if (D.user && S.problem?.code === 'SIGN_IN') S.problem = null; draw(); });
  };
}
