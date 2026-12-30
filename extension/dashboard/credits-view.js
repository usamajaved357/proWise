// The Credits page: what is left and how long it lasts, choosing a pack by how much someone applies,
// and where the credits went. Paying itself happens on our site's Stripe page.
Snag.creditsView = ({ D, S, page, top, draw, toast }) => {
  const { esc, icon, ic, mark, a, seg } = Snag.kit, { PACKS, COSTS } = Snag, WEEKS = 52 / 12;
  /** Chosen here: the pack, someone's own numbers for a week, and which lines of the activity. */
  const V = { pack: '', week: null, show: 'all', paying: null, came: null };
  const num = (n) => n.toLocaleString('en-US'), many = (n, w) => `${num(n)} ${w}${n === 1 ? '' : 's'}`, left = () => D.credits ?? 0, spent = () => Object.values(S.used ?? {}).reduce((t, n) => t + n, 0);

  /** Days in words, never more exact than a guess can be. */
  const span = (days) => (days >= 730 ? 'over 2 years' : days >= 56 ? `about ${Math.round(days / 30.4)} months` : days >= 14 ? `about ${Math.round(days / 7)} weeks` : days >= 1.5 ? `about ${Math.round(days)} days` : 'about a day');
  /** What a usual week looks like: from the last 30 days, or a first guess. */
  const usual = () => { const u = S.used, w = (n) => Math.round((n / 30) * 7); return u && spent() ? { letter: w(u.letter ?? 0), job: w((u.feed ?? 0) + (u.job ?? 0)), audit: Math.round((u.profile ?? 0) / COSTS.profile), real: true } : { letter: 5, job: 3, audit: 1 }; };
  const week = () => V.week ?? usual(), month = () => { const w = week(); return (w.letter * COSTS.letter + w.job * COSTS.feed) * WEEKS + w.audit * COSTS.profile; };
  const lasts = (credits) => (month() ? (credits / month()) * 30.4 : Infinity), says = (credits) => (month() ? span(lasts(credits)) : 'as long as you like'), cent = (p) => (p.price / p.credits) * 100, up = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  /** The smallest pack that lasts two months. Nobody is pointed at a bigger one than they need. */
  const fit = () => PACKS.find((p) => lasts(p.credits) >= 60) ?? PACKS.at(-1), chosen = () => PACKS.find((p) => p.id === V.pack) ?? fit();

  const balance = () => {
    const n = left(), low = D.prefs.low, used = spent(), days = used ? n / (used / 30) : null, tight = n <= low;
    const cell = (i, big, small) => `<li><i>${icon(i)}</i><b>${big}</b><span>${small}</span></li>`;
    return `<section class="card cd-b"><div class="cd-n"><span class="cd-c"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4.200l2.200 5.600 5.600 2.200-5.600 2.200L12 19.800l-2.200-5.600L4.200 12l5.600-2.200z"/></svg></span><div><small>Credits left</small><b>${num(n)}</b></div><span class="badge ${n ? (tight ? 'warn' : 'ok') : 'bad'}">${n ? (tight ? 'Running low' : 'Ready to use') : 'Empty'}</span></div>
      <div class="cd-e"><small>Enough for</small><ul>${cell('pen', num(Math.floor(n / COSTS.letter)), `letter${Math.floor(n / COSTS.letter) === 1 ? '' : 's'}`)}${cell('spark', num(Math.floor(n / COSTS.feed)), `page${Math.floor(n / COSTS.feed) === 1 ? '' : 's'} of jobs`)}${cell('gauge', num(Math.floor(n / COSTS.profile)), `profile audit${Math.floor(n / COSTS.profile) === 1 ? '' : 's'}`)}</ul></div>
      <div class="cd-p"><small>At your pace</small><b>${!used ? 'No use yet' : n ? up(span(days)) : 'Used up'}</b><span>${used ? `You used ${num(used)} in the last 30 days` : 'Nothing used in the last 30 days'}</span></div>
      <div class="cd-r"><small>Warn me at</small><div class="tg-sp" role="group" aria-label="Warn me when this many credits are left"><button type="button" aria-label="Lower" ${a('cd.low', -5)}>–</button><label><b>${low ? `${low} left` : 'Never'}</b></label><button type="button" aria-label="Higher" ${a('cd.low', 5)}>${icon('plus', 2.4)}</button></div></div></section>`;
  };

  const shop = () => {
    const w = week(), best = fit(), p = chosen(), base = cent(PACKS[0]), u = usual(), own = V.week && ['letter', 'job', 'audit'].some((k) => V.week[k] !== u[k]);
    const block = (i, name, about, side, body) => `<section class="tg-r"><header><i>${icon(i)}</i><div class="grow"><h2>${name}</h2><p>${about}</p></div>${side}</header>${body}</section>`;
    const step = (k, name, cost) => `<div class="cd-w"><div><b>${name}</b><small>${cost}</small></div><div class="tg-sp" role="group" aria-label="${name}"><button type="button" aria-label="Fewer" ${a(`cd.week:${k}`, -1)}>–</button><label><b>${w[k]}</b></label><button type="button" aria-label="More" ${a(`cd.week:${k}`, 1)}>${icon('plus', 2.4)}</button></div></div>`;
    const tile = (x) => { const save = Math.round((1 - cent(x) / base) * 100); return `<button type="button" role="radio" aria-checked="${x === p}" data-k="pk-${x.id}" ${a('cd.pack', x.id)}><span class="rw"><i class="tg-o"></i>${x === best ? '<em class="fit">Fits you</em>' : ''}</span><b>${num(x.credits)}</b><small>credits</small><span class="pr"><strong>$${x.price}</strong>${save > 0 ? `<em>Save ${save}%</em>` : ''}</span><span class="gt2"><span>${icon('pen')}Up to ${num(x.credits / COSTS.letter)} letters</span><span>${icon('gauge')}or ${num(x.credits / COSTS.profile)} profile audits</span><span>${icon('coin')}${cent(x).toFixed(1)}¢ a credit</span></span><span class="la">${icon('clock')}${up(says(x.credits))}</span></button>`; };
    const line = (i, name, val) => `<li>${icon(i)}<div class="grow"><span>${name}</span><b>${val}</b></div></li>`;
    const buy = !D.user ? `<button type="button" class="btn p" ${a('site', 'sign-up.html')}>Create a free account</button><p>It comes with 2 free credits.</p>` : `<button type="button" class="btn p" ${a('buy', p.id)} ${S.buying ? 'disabled' : ''}>${S.buying ? 'Opening the payment page…' : `Buy ${num(p.credits)} credits<em>$${p.price}</em>`}</button><p>You pay on Stripe's secure page. Tax is added where it applies.</p>`;
    return `<div class="tg-bd cd-s"><div class="card tg-f">
        ${block('clock', 'How much do you apply?', !V.week && u.real ? 'Counted from your last 30 days. Change it to plan ahead.' : own || !u.real ? 'Set your own numbers, and see how long each pack lasts.' : 'The same as your last 30 days.', own ? `<button type="button" class="tl" ${a('cd.reset')}>${icon('undo')}${u.real ? 'Use my real numbers' : 'Start again'}</button>` : '', `<div class="cd-ws">${step('letter', 'Letters a week', `${COSTS.letter} credit each`)}${step('job', 'Job checks a week', `${COSTS.feed} credit, up to 30 jobs`)}${step('audit', 'Profile audits a month', `${COSTS.profile} credits each`)}</div>`)}
        ${block('coin', 'Choose a pack', `${month() ? `You would use about ${num(Math.round(month()))} credits a month. ` : ''}"Fits you" is the smallest pack that lasts two months.`, '', `<div class="cd-pk" role="radiogroup" aria-label="Choose a pack">${PACKS.map(tile).join('')}</div>`)}</div>
      <aside class="card tg-su"><header><small>Your pack</small><h2>${num(p.credits)} credits</h2></header><ul>${line('dollar', 'You pay', `$${p.price}, once`)}${line('coin', 'A credit costs', `${cent(p).toFixed(1)}¢`)}${line('clock', 'Lasts you', up(says(p.credits)))}${D.user ? line('plus', 'You will have', `${num(left() + p.credits)} credits`) : ''}</ul>
        <div class="gt"><small>With every pack</small>${['No subscription', 'Credits never expire', 'Given back when something fails'].map((t) => `<p>${icon('check', 3)}${t}</p>`).join('')}</div><footer>${buy}</footer></aside></div>`;
  };

  const USES = [['letter', 'pen', 'Cover letters', 'letter'], ['feed', 'spark', 'Jobs for you', 'check'], ['job', 'search', 'Job audits', 'audit'], ['profile', 'gauge', 'Profile audits', 'audit']];
  const KIND = { letter: ['Cover letter', 'pen'], job: ['Job audit', 'search'], feed: ['Jobs for you', 'spark'], profile: ['Profile audit', 'gauge'], back: ['Given back, it failed', 'undo'], bought: ['Credits bought', 'plus'], refund: ['Payment refunded', 'undo'], welcome: ['Free credits to start', 'heart'], practice: ['Practice credits', 'plus'] };
  const where = () => {
    const u = { letter: 0, feed: 0, job: 0, profile: 0, ...S.used }, all = Math.max(1, spent()), fits = (h) => V.show === 'all' || (V.show === 'in') === h.amount > 0, list = S.history.filter(fits), day = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), clock = (t) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    const none = S.offline ? "We can't reach Snag AI right now, so this can't be shown." : V.show === 'in' ? 'No credits added yet.' : 'Nothing here yet. Your first letter will show up.';
    return `<div class="tg-half cd-h"><section class="card bx">${top('bars', 'Where they went', `<span>${num(spent())} in the last 30 days</span>`)}<ul class="cd-u">${USES.map(([k, i, name, one]) => { const times = u[k] / COSTS[k]; return `<li><i>${icon(i)}</i><div class="grow"><b>${name}</b><span>${times ? many(times, one) : 'Not used'}</span></div><div class="ba" aria-hidden="true"><s style="width:${(u[k] / all) * 100}%"></s></div><b class="n">${num(u[k])}</b></li>`; }).join('')}</ul><p class="cd-f">${ic('ok')}When a letter or an audit fails, its credits come back by themselves.</p></section>
      <section class="card bx cd-a">${top('clock', 'Activity', seg('cd.show', [['all', 'All'], ['out', 'Used'], ['in', 'Added']], V.show, 'Which activity'))}<div class="cd-l"><ul data-k="cl-${V.show}">${list.map((h) => { const [name, i] = KIND[h.kind] ?? [esc(h.kind), 'coin']; return `<li class="${h.amount > 0 ? 'in' : ''}" data-k="h-${h.at}-${h.kind}"><i>${icon(i)}</i><b>${name}</b><time>${day(h.at)}, ${clock(h.at)}</time><em>${h.amount > 0 ? '+' : '–'}${num(Math.abs(h.amount))}</em></li>`; }).join('') || `<li class="no">${none}</li>`}</ul></div></section></div>`;
  };

  const view = () => {
    const note = V.came ? `<div class="note ok au-n">${mark('ok')}<div><b>${num(V.came)} credits added.</b> You now have ${num(left())}.</div></div>` : V.paying ? `<div class="note au-n">${icon('clock')}<div class="grow">Finish paying in the other tab. Your credits show up here by themselves.</div><button type="button" class="tl" ${a('cd.check')}>Check now</button></div>` : '';
    return page('Buy once.', 'Use them on anything.', 'They never expire, and there is no subscription.', `${note}${D.user ? balance() : ''}${shop()}${D.user ? where() : ''}`);
  };

  /** Called with every fresh list from the server: did what they were paying for arrive? */
  const fresh = () => { const got = V.paying && S.history.find((h) => h.kind === 'bought' && h.at > V.paying.after); if (got) { V.came = got.amount; V.paying = null; } };
  const actions = {
    'cd.pack': (id) => { V.pack = id; }, 'cd.show': (v) => { V.show = v; }, 'cd.reset': () => { V.week = null; },
    'cd.week': (by, k) => { V.week = { ...week(), [k]: Math.max(0, Math.min(k === 'audit' ? 20 : 200, week()[k] + +by)) }; },
    'cd.low': (by) => { D.prefs.low = Math.max(0, Math.min(100, D.prefs.low + +by)); Snag.kit.keepPrefs(); },
    buy: async (pack) => {
      if (S.buying) return;
      S.buying = true; V.came = null; draw();
      const after = S.history.find((h) => h.kind === 'bought')?.at ?? 0, r = await Snag.api('/credits/buy', { pack });
      S.buying = false;
      if (r.url) { V.paying = { after }; window.open(r.url, '_blank'); } else toast(r.error);
    }
  };
  return { view, actions, fresh };
};
