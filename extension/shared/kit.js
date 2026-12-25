// The parts every screen is built from. Each returns HTML; `data-a` says what a click does.
{
  const K = Snag.kit = {};
  const P = { down1: 'M6 9l6 6 6-6', scale: 'M12 4v16M8 20h8M5 7h14M5 7l-2.800 6.500a2.900 2.900 0 0 0 5.600 0zM19 7l-2.800 6.500a2.900 2.900 0 0 0 5.600 0z', out: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5', bell: 'M6 9.500a6 6 0 0 1 12 0c0 5 2 6.500 2 6.500H4s2-1.500 2-6.500M10 19.500a2.200 2.200 0 0 0 4 0', coin: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7.800l1.200 3 3 1.200-3 1.200-1.200 3-1.200-3-3-1.200 3-1.200z', x: 'M6 6l12 12M18 6L6 18', check: 'M5 12.500l4.500 4.500L19 7', up: 'M12 19V5M6 11l6-6 6 6', lines: 'M4 7h16M4 12h10M4 17h6', bolt: 'M13 2 4 14h7l-1 8 9-12h-7z', dollar: 'M12 3v18M16.500 7.500C16 6 14.300 5.500 12 5.500c-2.500 0-4.300 1.200-4.300 3.200 0 4.300 8.800 2.300 8.800 6.600 0 2-2 3.200-4.500 3.200-2.600 0-4.300-.8-4.800-2.500', spark: 'M12 3l2.200 5.800L20 11l-5.800 2.200L12 19l-2.200-5.800L4 11l5.800-2.200z', heart: 'M12 20S4 15 4 9.300A4.300 4.300 0 0 1 12 7a4.300 4.300 0 0 1 8 2.300C20 15 12 20 12 20z', copy: 'M9 9h11v11H9zM5 15H4V4h11v1', down: 'M12 4v11M7 10.500l5 5 5-5M4 20h16', undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3', redo: 'M20 11a8 8 0 1 0-2.300 6M20 5v6h-6', link: 'M10 13.500a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.700-5.700l-1.200 1.200M14 10.500a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.700 5.700l1.200-1.200', plus: 'M12 5v14M5 12h14', target: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8', gauge: 'M4 17a9 9 0 1 1 16 0M12 14l4-5', person: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8M5 20c.700-4 3.500-5.500 7-5.500s6.300 1.500 7 5.500', phone: 'M6 3h3l1.500 4.500L8.500 9a12 12 0 0 0 6.500 6.500l1.500-2L21 15v3a3 3 0 0 1-3 3C10 21 3 14 3 6a3 3 0 0 1 3-3z', pen: 'M4 20l1-4L16 5l3 3L8 19z', search: 'M10.500 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13M15.500 15.500L20 20', gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4', arrow: 'M5 12h14M13 6l6 6-6 6', shield: 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z', sync: 'M20 10.500A8.200 8.200 0 0 0 5.300 7.200L3.500 9M3.500 4.500V9H8M4 13.500a8.200 8.200 0 0 0 14.700 3.300L20.500 15M20.500 19.500V15H16', ban: 'M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17M6 6l12 12', pin: 'M8.500 4h7l-1.200 6.200L18 14H6l3.700-3.800zM12 14v6.500', star: 'M12 3.800l2.500 5.100 5.600.8-4 4 .9 5.500-5-2.600-5 2.600.9-5.500-4-4 5.600-.8z', bars: 'M5 20v-7M12 20V5M19 20V9', mail: 'M4 6h16v12.500H4zM4.500 7l7.500 6 7.500-6', clock: 'M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17M12 7.500V12l3 2', globe: 'M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17M3.500 12h17M12 3.500c2.500 2.300 3.600 5.200 3.600 8.500s-1.100 6.200-3.600 8.500c-2.500-2.300-3.600-5.200-3.600-8.500s1.100-6.200 3.600-8.500', tools: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM16.500 13v7M13 16.500h7', work: 'M4 8h16v11H4zM9 8V5h6v3M4 13h16', chat: 'M4 5h16v11H10l-4 3.500V16H4z', left: 'M14.500 6l-6 6 6 6', right: 'M9.500 6l6 6-6 6', note: 'M12 5.500v8M12 18.500v.01', place: 'M12 21s7-6.200 7-11.500a7 7 0 0 0-14 0C5 14.800 12 21 12 21zM12 7.200a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5' };
  const ST = { ok: '<circle cx="8" cy="8" r="8" fill="currentColor"/><path d="M4.700 8.300l2.200 2.200 4.400-4.800"', warn: '<path d="M6.440 1.400a1.800 1.800 0 0 1 3.120 0l6.060 10.700a1.800 1.800 0 0 1-1.560 2.700H1.940a1.800 1.800 0 0 1-1.560-2.700z" fill="currentColor"/><path d="M8 5.400v3.700M8 11.800v.01"', bad: '<circle cx="8" cy="8" r="8" fill="currentColor"/><path d="M5.400 5.400l5.200 5.200M10.600 5.400l-5.200 5.200"' };

  /** The shapes of our logo, to put in an svg of 64 by 64. */
  K.LOGO = '<path d="M36.480 14.950A18.720 18.720 0 1 0 49.050 27.520A9.570 9.570 0 0 1 43.400 28.130A10.300 10.300 0 1 1 35.870 20.600A9.570 9.570 0 0 1 36.480 14.950Z"/><circle cx="45.260" cy="18.740" r="6.340"/>';

  const esc = K.esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  K.icon = (n, w = 2) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${P[n]}"/></svg>`;
  const mark = K.mark = (k) => `<svg viewBox="0 0 16 16" aria-hidden="true">${ST[k]} fill="none" stroke="var(--tick)" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  K.ic = (k) => `<i class="ic is-${k}">${mark(k)}</i>`;
  // How a freelancer's standing looks on their profile: the tick, the job success ring and the badge.
  K.verified = () => '<svg class="vf" viewBox="0 0 24 24" role="img" aria-label="Verified"><path fill="#195DE6" d="M12 1.800l2.700 2 3.300-.2 1 3.200 2.700 2-1.100 3.200 1.100 3.200-2.700 2-1 3.200-3.300-.2-2.700 2-2.700-2-3.300.2-1-3.200-2.700-2L3.400 12 2.300 8.800l2.700-2 1-3.200 3.300.2z" stroke="#195DE6" stroke-width="1.600" stroke-linejoin="round"/><path d="M8.300 12.200l2.600 2.600 4.900-5.200" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  K.success = (n) => `<span class="jss"><svg viewBox="0 0 40 40" fill="none" aria-hidden="true"><circle cx="20" cy="20" r="18.500" stroke="var(--track)" stroke-width="2.200"/><circle cx="20" cy="20" r="18.500" stroke="var(--upw)" stroke-width="2.200" stroke-linecap="round" pathLength="100" stroke-dasharray="${n} 100" transform="rotate(-90 20 20)"/><path fill="var(--upw)" d="M11.700 14.800l4.200 3.300L20 12.400l4.100 5.700 4.200-3.300-1.700 8.900H13.400zM13.600 25.300h12.800v1.900H13.600z"/></svg>${n}% Job Success</span>`;
  K.tier = (name) => `<span class="tier"><svg viewBox="0 0 28 28" aria-hidden="true"><path fill="${/plus/i.test(name) ? '#C02A86' : /vetted/i.test(name) ? '#1F2430' : '#1F57C3'}" d="M12.100 1.900a3.800 3.800 0 0 1 3.800 0l7.100 4.100a3.800 3.800 0 0 1 1.900 3.300v9.400a3.800 3.800 0 0 1-1.900 3.300l-7.100 4.100a3.800 3.800 0 0 1-3.800 0L5 22a3.800 3.800 0 0 1-1.900-3.300V9.300A3.800 3.800 0 0 1 5 6z"/><path d="M14 8.300l1.700 3.500 3.900.5-2.800 2.700.7 3.800-3.500-1.800-3.500 1.800.7-3.800-2.800-2.700 3.900-.5z" fill="none" stroke="#fff" stroke-width="1.700" stroke-linejoin="round"/></svg>${esc(name)}</span>`;
  K.badge = (k, t) => `<span class="badge ${k}">${mark(k)}${esc(t)}</span>`;
  const a = K.a = (act, arg) => `data-a="${act}"${arg === undefined ? '' : ` data-v="${esc(arg)}"`}`;
  /** items are words, or [value, word] when what is saved differs from what is shown */
  K.seg = (act, items, cur, label) => `<div class="seg" role="group" aria-label="${esc(label)}">${items.map((i) => [i].flat()).map(([v, t = v]) => `<button type="button" ${a(act, v)} aria-pressed="${v === cur}">${esc(t)}</button>`).join('')}</div>`;
  K.sw = (act, on, label, arg) => `<button type="button" class="sw" role="switch" aria-checked="${!!on}" aria-label="${esc(label)}" ${a(act, arg)}></button>`;
  K.set = (t, d, c) => `<div class="set"><div class="grow"><b>${esc(t)}</b>${d ? `<small>${esc(d)}</small>` : ''}</div>${c}</div>`;
  K.ring = (v, size, big, small, sub = '') => `<div class="ring" style="--s:${size}px"><svg viewBox="0 0 120 120" fill="none" aria-hidden="true"><defs><linearGradient id="rg" x1="14" y1="100" x2="100" y2="14" gradientUnits="userSpaceOnUse"><stop stop-color="#4E48E8"/><stop offset=".55" stop-color="#5B5BF7"/><stop offset="1" stop-color="#918DFF"/></linearGradient></defs><circle cx="60" cy="60" r="53" stroke="var(--ringT)" stroke-width="11"/><circle class="v" cx="60" cy="60" r="53" stroke="url(#rg)" stroke-width="11" stroke-linecap="round" pathLength="100" stroke-dasharray="${v} 100" ${v > 0 ? '' : 'style="opacity:0"'}/></svg><div><b>${big}${small ? `<small>${small}</small>` : ''}</b>${sub ? `<em>${esc(sub)}</em>` : ''}</div></div>`;
  K.mini = (n, text = n) => `<span class="mini"><svg viewBox="0 0 44 44" fill="none" aria-hidden="true"><circle cx="22" cy="22" r="19.500" stroke="var(--track)" stroke-width="4"/><circle class="v" cx="22" cy="22" r="19.500" stroke="currentColor" stroke-width="4" stroke-linecap="round" pathLength="100" stroke-dasharray="${n * 10} 100" ${n > 0 ? '' : 'style="opacity:0"'}/></svg><b>${text}</b></span>`;
  K.meter = (pct, k = '') => `<div class="meter ${k && `is-${k}`}"><i style="width:${pct}%"></i></div>`;
  /** A track with what is accepted, a handle to drag, and a marker for the job's own value. */
  K.track = (key, name, min, max, step, val, o = {}) => {
    const p = (v) => Math.max(0, Math.min(100, ((v - min) / (max - min)) * 100));
    return `<div class="tr"><i class="z" style="left:${o.dir === 'min' ? p(val) : 0}%;right:${o.dir === 'min' ? 0 : 100 - p(val)}%"></i>${o.pin === undefined || o.pin === null ? '' : `<i class="pin" style="left:${p(o.pin)}%"></i>`}<i class="h" style="left:${p(val)}%"></i><input type="range" data-r="${key}" min="${min}" max="${max}" step="${step}" value="${val}" aria-label="${esc(name)}"></div>`;
  };
  /** The same with two handles: from the lowest to the highest. */
  K.span = (key, name, min, max, step, [from, to], pin) => {
    const p = (v) => Math.max(0, Math.min(100, ((v - min) / (max - min)) * 100)), one = (i, v, word) => `<input type="range" data-r="${key}.${i}" min="${min}" max="${max}" step="${step}" value="${v}" aria-label="${esc(`${name}, ${word}`)}" aria-valuetext="$${v} an hour">`;
    return `<div class="tr two"><i class="z" style="left:${p(from)}%;right:${100 - p(to)}%"></i>${pin === undefined || pin === null ? '' : `<i class="pin" style="left:${p(pin)}%"></i>`}<i class="h" style="left:${p(from)}%"></i><i class="h" style="left:${p(to)}%"></i>${one(0, from, 'lowest')}${one(1, to, 'highest')}</div>`;
  };
  K.ask = (key, hint, label) => `<div class="ask"><input data-i="${key}" placeholder="${esc(hint)}" aria-label="${esc(hint)}"><button type="button" aria-label="${esc(label)}" ${a(key)}>${K.icon('up', 2.4)}</button></div>`;

  // ── Things several screens show ────────────────────────────────────────
  /** The balance, as one button that leads to more. `act` and `arg` say how this screen gets there. */
  K.credits = (act, arg) => {
    const { user, credits, prefs } = Snag.data, n = credits ?? 0;
    if (!user) return `<button type="button" class="cr out" ${a('site', 'sign-in.html')}>Sign in</button>`;
    return `<button type="button" class="cr ${n <= prefs.low ? 'low' : ''}" title="Get more credits" ${a(act, arg)}><svg class="coin" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11"/><path d="M12 5.800l1.700 4.500 4.500 1.700-4.500 1.700L12 18.200l-1.700-4.500L5.800 12l4.500-1.700z"/></svg><span><b>${n.toLocaleString('en-US')}</b> credit${n === 1 ? '' : 's'}</span><i>${K.icon('plus', 2.6)}</i></button>`;
  };
  K.presets = () => K.seg('preset', ['Conservative', 'Balanced', 'Aggressive', 'Custom'], Snag.data.prefs.preset, 'Filter preset');
  /** One filter as a slider. `v` are the values of the job it is tried on, if any. */
  K.filter = (f, v, { toggle = false } = {}) => {
    const [k, n, dir, min, max, step, lim, val] = f, { prefs } = Snag.data, seen = v && v[k] !== null && v[k] !== undefined, off = prefs.off[k], limit = prefs.lim[k], mine = k === 'wage' && Snag.range();
    if (mine) return `<div class="fl ${off ? 'off' : seen ? (Snag.passes(f, v, prefs) ? '' : 'bad') : 'none'}"><div class="fl-top">${toggle ? K.sw('off', !off, 'My hourly rate', k) : ''}<span>My rate <small>${Snag.span(mine)}/hr</small></span><b>${v ? (seen ? `Pays ${val(v[k], v)}` : v.fixed ? 'Fixed price' : 'Not shown') : ''}</b></div>${K.span('range', 'My hourly rate', min, max, step, mine, seen ? v[k] : null)}</div>`;
    return `<div class="fl ${off ? 'off' : seen ? (Snag.passes(f, v, prefs) ? '' : 'bad') : 'none'}"><div class="fl-top">${toggle ? K.sw('off', !off, n, k) : ''}<span>${n} <small>${lim(limit) === 'any' ? 'any' : `${dir} ${lim(limit)}`}</small></span><b>${v ? (seen ? esc(val(v[k], v)) : k === 'hire' && v.fresh ? 'New client' : k === 'fixed' && v.hourly ? 'Hourly job' : k === 'wage' && !v.hourly && v.fixed ? 'Fixed price' : 'Not shown') : ''}</b></div>${K.track(`lim.${k}`, `${n} limit`, min, max, step, limit, { dir, pin: seen ? v[k] : null })}</div>`;
  };
  K.length = (words) => `<div class="fl plain"><div class="fl-top"><span>Length <small>${words < 100 ? 'quick' : words < 150 ? 'best for most jobs' : 'for bigger jobs'}</small></span><b>about ${words} words</b></div>${K.track('letter.words', 'Length in words', 70, 180, 10, words)}</div>`;
  K.OPENINGS = [['proof', 'Proof', 'spark', 'Starts with something you built.'], ['client', 'Their problem', 'target', 'Says what they need, better than they did.'], ['numbers', 'Numbers', 'gauge', 'Leads with your stats.'], ['experience', 'Experience', 'person', 'Shows you have done this before.'], ['extra', 'Extra value', 'plus', 'Offers one useful thing more.'], ['call', 'Quick call', 'phone', 'Asks to talk first.']];
  K.TONES = ['Professional', 'Friendly', 'Direct', 'Enthusiastic'];
  K.openings = (cur, columns = 2) => `<div class="pills" style="grid-template-columns:repeat(${columns},1fr)">${K.OPENINGS.map(([k, n, i]) => `<button type="button" class="pill" ${a('opening', k)} aria-pressed="${cur === k}">${K.icon(i)}${n}</button>`).join('')}</div><p class="mut hint">${K.OPENINGS.find((o) => o[0] === cur)?.[3] ?? 'Nothing picked: Snag AI chooses the best one for each job.'}</p>`;
  K.price = (l) => `${K.seg('price', [['rate', 'My rate'], ['other', 'Other'], ['none', 'Leave out']], l.price, 'Price')}${l.price === 'other' ? `<input class="inp" style="margin-top:8px" data-i="letter.priceText" value="${esc(l.priceText)}" maxlength="120" placeholder="For example $2,400 fixed" aria-label="Your price">` : ''}`;

  // Portfolio projects have no logo, so each gets a picture that fits what it is.
  const ART = [[/health|medic|clinic|fitness|heart|wellness|doctor/i, 'M12 36h9l5-13 8 25 6-18 3 6h9'], [/bluetooth|\biot\b|hardware|sensor|\bble\b/i, 'M22 23l20 18-10 9V14l10 9-20 18'], [/\bmaps?\b|route|deliver|fleet|logist|driver|travel|\bgps\b|dispatch|truck/i, 'M18 45c0-9 13-7 14-15s0-9 9-10M18 41a4 4 0 1 0 0 8 4 4 0 0 0 0-8M46 15a5 5 0 1 0 0 10 5 5 0 0 0 0-10'], [/shop|e-?commerce|\bcart\b|retail|marketplace|online store/i, 'M14 18h5l5 22h20l5-15H21M27 48v.01M41 48v.01'], [/chart|analytic|dashboard|data|report|crm|finance|trading/i, 'M15 47V33M27 47V20M39 47V28M50 47V15'], [/chat|messag|social|community|bot|assistant|\bai\b|gpt/i, 'M15 18h34v22H31l-9 8v-8h-7z'], [/design|brand|logo|ui|ux|figma|illustrat/i, 'M16 48l4-14 20-20 10 10-20 20zM36 18l10 10'], [/app|mobile|ios|android|flutter|react native/i, 'M22 12h20v40H22zM30 45h4'], [/./, 'M12 18h40v30H12zM12 26h40M18 22v.01M23 22v.01']];
  const LOOK = [['#8E8BFF', '#4744E0', '#fff', '#fff'], ['#F1F0FF', '#D3D1FF', '#4A44DC', '#5B5BF7'], ['#2C287A', '#17154A', '#fff', '#9D9AFF']];
  let serial = 0;
  const art = (x, i) => ({ path: ART.find(([r]) => r.test(`${x.name} ${x.about} ${(x.skills ?? []).join(' ')}`))[1], look: LOOK[i % 3], id: `t${serial++ % 1e6}` });
  K.tile = (x, i) => { const { path, look, id } = art(x, i); return `<svg class="a" viewBox="0 0 64 64" fill="none" aria-hidden="true"><defs><linearGradient id="${id}" x1="6" y1="0" x2="58" y2="64" gradientUnits="userSpaceOnUse"><stop stop-color="${look[0]}"/><stop offset="1" stop-color="${look[1]}"/></linearGradient></defs><rect width="64" height="64" rx="14" fill="url(#${id})"/><path d="${path}" stroke="${look[2]}" stroke-width="3.600" stroke-linecap="round" stroke-linejoin="round"/></svg>`; };

  // ── Drawing ────────────────────────────────────────────────────────────
  /** Changes only what differs, so bars and markers glide and typing is never lost. */
  function morph(o, n) {
    if (o.nodeType !== n.nodeType || o.nodeName !== n.nodeName || (o.nodeType === 1 && o.getAttribute('data-k') !== n.getAttribute('data-k'))) return o.replaceWith(n);
    if (o.nodeType !== 1) { if (o.nodeValue !== n.nodeValue) o.nodeValue = n.nodeValue; return; }
    for (const { name } of [...o.attributes]) if (!n.hasAttribute(name)) o.removeAttribute(name);
    for (const { name, value } of n.attributes) if (o.getAttribute(name) !== value) o.setAttribute(name, value);
    if (o.nodeName === 'INPUT' || o.nodeName === 'TEXTAREA') { const busy = o.getRootNode().activeElement === o && o.type !== 'range'; if (!busy && n.hasAttribute('value')) o.value = n.getAttribute('value'); return; }
    const was = [...o.childNodes], now = [...n.childNodes];
    now.forEach((x, i) => (was[i] ? morph(was[i], x) : o.append(x)));
    was.slice(now.length).forEach((x) => x.remove());
  }

  /**
   * Shows a screen inside `root` and keeps it alive. `view()` gives the HTML, `actions` what
   * clicks do ("go", or "imp:skills" which calls imp(value, "skills")), `typed` what fields change.
   */
  K.mount = (root, view, actions, typed = () => {}) => {
    const draw = () => { const next = document.createElement(root.nodeName); next.innerHTML = view(); const was = [...root.childNodes], now = [...next.childNodes]; now.forEach((x, i) => (was[i] ? morph(was[i], x) : root.append(x))); was.slice(now.length).forEach((x) => x.remove()); };
    const act = async (name, value, element) => { const [, k, more] = /^([^:]+):?([\s\S]*)$/.exec(name); await actions[k]?.(value, more, element); draw(); };
    root.addEventListener('click', (e) => { const b = e.target.closest?.('[data-a]'); if (b && !b.disabled) act(b.dataset.a, b.dataset.v, b); });
    root.addEventListener('input', (e) => { const key = e.target.dataset.r ?? e.target.dataset.i; if (key) { typed(key, e.target.type === 'range' ? +e.target.value : e.target.value); draw(); } });
    root.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.dataset.i && actions[e.target.dataset.i]) { e.preventDefault(); act(e.target.dataset.i, undefined, e.target); } });
    draw();
    return draw;
  };

  let hide;
  K.toast = (root, text) => {
    let t = root.querySelector('.toast');
    if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); root.append(t); }
    t.textContent = text; t.classList.add('on'); clearTimeout(hide); hide = setTimeout(() => t.classList.remove('on'), 2600);
  };

  // ── Choices that several screens can change ────────────────────────────
  const keep = (() => { let t; return () => { clearTimeout(t); t = setTimeout(() => Snag.save('prefs'), 250); }; })();
  K.keepPrefs = keep;
  const prefs = () => Snag.data.prefs;
  K.choices = {
    preset: (v) => { prefs().preset = v; prefs().lim = { ...(Snag.PRESETS[v] ?? prefs().own ?? prefs().lim) }; keep(); }, // Custom brings the person's own limits back
    off: (v) => { prefs().off[v] = !prefs().off[v]; keep(); },
    imp: (v, part) => { prefs().imp[part] = v; keep(); }, imp0: () => { prefs().imp = {}; keep(); },
    opening: (v) => { prefs().letter.open = prefs().letter.open === v ? '' : v; keep(); },
    tone: (v) => { prefs().letter.tone = v; keep(); }, price: (v) => { prefs().letter.price = v; keep(); },
    part: (v) => { prefs().letter[v] = !prefs().letter[v]; keep(); },
    look: (v) => { prefs().look = v; keep(); }
  };
  /** Sliders and fields named "lim.prop", "letter.words", "aim.rate" or "low" belong to the settings. */
  K.typed = (key, value) => {
    const [group, name] = key.split('.');
    if (group === 'range') { // two handles that never cross
      const id = Snag.profile()?.id, r = Snag.range(); if (!r) return true;
      prefs().range = { ...prefs().range, [id]: +name ? [r[0], Math.max(r[0] + 5, value)] : [Math.min(value, r[1] - 5), r[1]] };
      keep();
      return true;
    }
    if (!(group in prefs()) || Array.isArray(prefs()[group])) return false; // a list only grows when Enter is pressed
    if (name) prefs()[group][name] = value; else prefs()[group] = value;
    if (group === 'lim') Object.assign(prefs(), { preset: 'Custom', own: { ...prefs().lim } });
    keep();
    return true;
  };
}
