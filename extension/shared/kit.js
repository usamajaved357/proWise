// The parts every screen is built from. Each returns HTML; `data-a` says what a click does.
{
  const K = Snag.kit = {};
  const P = { x: 'M6 6l12 12M18 6L6 18', check: 'M5 12.500l4.500 4.500L19 7', up: 'M12 19V5M6 11l6-6 6 6', lines: 'M4 7h16M4 12h10M4 17h6', bolt: 'M13 2 4 14h7l-1 8 9-12h-7z', dollar: 'M12 3v18M16.500 7.500C16 6 14.300 5.500 12 5.500c-2.500 0-4.300 1.200-4.300 3.200 0 4.300 8.800 2.300 8.800 6.600 0 2-2 3.200-4.500 3.200-2.600 0-4.300-.8-4.800-2.500', spark: 'M12 3l2.200 5.800L20 11l-5.800 2.200L12 19l-2.200-5.800L4 11l5.800-2.200z', heart: 'M12 20S4 15 4 9.300A4.300 4.300 0 0 1 12 7a4.300 4.300 0 0 1 8 2.300C20 15 12 20 12 20z', copy: 'M9 9h11v11H9zM5 15H4V4h11v1', down: 'M12 4v11M7 10.500l5 5 5-5M4 20h16', undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3', redo: 'M20 11a8 8 0 1 0-2.300 6M20 5v6h-6', link: 'M10 13.500a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.700-5.700l-1.200 1.200M14 10.500a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.700 5.700l1.200-1.200', plus: 'M12 5v14M5 12h14', target: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8', gauge: 'M4 17a9 9 0 1 1 16 0M12 14l4-5', person: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8M5 20c.700-4 3.500-5.500 7-5.500s6.300 1.500 7 5.500', phone: 'M6 3h3l1.500 4.500L8.500 9a12 12 0 0 0 6.500 6.500l1.500-2L21 15v3a3 3 0 0 1-3 3C10 21 3 14 3 6a3 3 0 0 1 3-3z', pen: 'M4 20l1-4L16 5l3 3L8 19z', search: 'M10.500 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13M15.500 15.500L20 20', gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4', arrow: 'M5 12h14M13 6l6 6-6 6', shield: 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z' };
  const ST = { ok: '<circle cx="8" cy="8" r="8" fill="currentColor"/><path d="M4.700 8.300l2.200 2.200 4.400-4.800"', warn: '<path d="M6.440 1.400a1.800 1.800 0 0 1 3.120 0l6.060 10.700a1.800 1.800 0 0 1-1.560 2.700H1.940a1.800 1.800 0 0 1-1.560-2.700z" fill="currentColor"/><path d="M8 5.400v3.700M8 11.800v.01"', bad: '<circle cx="8" cy="8" r="8" fill="currentColor"/><path d="M5.400 5.400l5.200 5.200M10.600 5.400l-5.200 5.200"' };

  const esc = K.esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  K.icon = (n, w = 2) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${P[n]}"/></svg>`;
  const mark = K.mark = (k) => `<svg viewBox="0 0 16 16" aria-hidden="true">${ST[k]} fill="none" stroke="var(--tick)" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  K.ic = (k) => `<i class="ic is-${k}">${mark(k)}</i>`;
  K.badge = (k, t) => `<span class="badge ${k}">${mark(k)}${esc(t)}</span>`;
  const a = K.a = (act, arg) => `data-a="${act}"${arg === undefined ? '' : ` data-v="${esc(arg)}"`}`;
  /** items are words, or [value, word] when what is saved differs from what is shown */
  K.seg = (act, items, cur, label) => `<div class="seg" role="group" aria-label="${esc(label)}">${items.map((i) => [i].flat()).map(([v, t = v]) => `<button type="button" ${a(act, v)} aria-pressed="${v === cur}">${esc(t)}</button>`).join('')}</div>`;
  K.sw = (act, on, label, arg) => `<button type="button" class="sw" role="switch" aria-checked="${!!on}" aria-label="${esc(label)}" ${a(act, arg)}></button>`;
  K.set = (t, d, c) => `<div class="set"><div class="grow"><b>${esc(t)}</b>${d ? `<small>${esc(d)}</small>` : ''}</div>${c}</div>`;
  K.ring = (v, size, big, small, sub = '') => `<div class="ring" style="--s:${size}px"><svg viewBox="0 0 120 120" fill="none" aria-hidden="true"><defs><linearGradient id="rg" x1="14" y1="100" x2="100" y2="14" gradientUnits="userSpaceOnUse"><stop stop-color="#4E48E8"/><stop offset=".55" stop-color="#5B5BF7"/><stop offset="1" stop-color="#918DFF"/></linearGradient></defs><circle cx="60" cy="60" r="53" stroke="var(--ringT)" stroke-width="11"/><circle class="v" cx="60" cy="60" r="53" stroke="url(#rg)" stroke-width="11" stroke-linecap="round" pathLength="100" stroke-dasharray="${v} 100" ${v > 0 ? '' : 'style="opacity:0"'}/></svg><div><b>${big}${small ? `<small>${small}</small>` : ''}</b>${sub ? `<em>${esc(sub)}</em>` : ''}</div></div>`;
  K.mini = (n) => `<span class="mini"><svg viewBox="0 0 44 44" fill="none" aria-hidden="true"><circle cx="22" cy="22" r="19.500" stroke="var(--track)" stroke-width="4"/><circle class="v" cx="22" cy="22" r="19.500" stroke="currentColor" stroke-width="4" stroke-linecap="round" pathLength="100" stroke-dasharray="${n * 10} 100" ${n > 0 ? '' : 'style="opacity:0"'}/></svg><b>${n}</b></span>`;
  K.meter = (pct, k = '') => `<div class="meter ${k && `is-${k}`}"><i style="width:${pct}%"></i></div>`;
  /** A track with what is accepted, a handle to drag, and a marker for the job's own value. */
  K.track = (key, name, min, max, step, val, o = {}) => {
    const p = (v) => Math.max(0, Math.min(100, ((v - min) / (max - min)) * 100));
    return `<div class="tr"><i class="z" style="left:${o.dir === 'min' ? p(val) : 0}%;right:${o.dir === 'min' ? 0 : 100 - p(val)}%"></i>${o.pin === undefined || o.pin === null ? '' : `<i class="pin" style="left:${p(o.pin)}%"></i>`}<i class="h" style="left:${p(val)}%"></i><input type="range" data-r="${key}" min="${min}" max="${max}" step="${step}" value="${val}" aria-label="${esc(name)}"></div>`;
  };
  K.ask = (key, hint, label) => `<div class="ask"><input data-i="${key}" placeholder="${esc(hint)}" aria-label="${esc(hint)}"><button type="button" aria-label="${esc(label)}" ${a(key)}>${K.icon('up', 2.4)}</button></div>`;

  // ── Things several screens show ────────────────────────────────────────
  K.credits = () => `<span class="cr">${Snag.data.user ? `${(Snag.data.credits ?? 0).toLocaleString('en-US')} credit${Snag.data.credits === 1 ? '' : 's'}` : 'Not signed in'}</span>`;
  K.presets = () => K.seg('preset', ['Conservative', 'Balanced', 'Aggressive', 'Custom'], Snag.data.prefs.preset, 'Filter preset');
  /** One filter as a slider. `v` are the values of the job it is tried on, if any. */
  K.filter = (f, v, { toggle = false } = {}) => {
    const [k, n, dir, min, max, step, lim, val] = f, { prefs } = Snag.data, seen = v && v[k] !== null && v[k] !== undefined, off = prefs.off[k], limit = prefs.lim[k];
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
  K.cover = (x, i) => {
    const { path, look, id } = art(x, i), phone = /app|mobile|ios|android|flutter/i.test(`${x.name} ${x.about}`), line = i % 3 === 1 ? '#5B5BF7' : '#fff';
    const screen = phone ? '<rect x="82" y="22" width="76" height="130" rx="14" fill="#1C1A4A"/><rect x="86" y="26" width="68" height="124" rx="10.500" fill="#fff"/>' : '<rect x="46" y="24" width="148" height="120" rx="9" fill="#fff"/><path d="M46 38h148" stroke="#E6E5FF" stroke-width="2"/><g fill="#C9C6FF"><circle cx="55" cy="31" r="2"/><circle cx="62" cy="31" r="2"/></g>';
    return `<svg viewBox="20 6 200 114" preserveAspectRatio="xMidYMid slice" fill="none" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="240" y2="120" gradientUnits="userSpaceOnUse"><stop stop-color="${look[0]}"/><stop offset="1" stop-color="${look[1]}"/></linearGradient></defs><rect width="240" height="120" fill="url(#${id})"/><g stroke="${line}" stroke-opacity=".16" stroke-width="1.500"><circle cx="120" cy="96" r="66"/><circle cx="120" cy="96" r="92"/><circle cx="120" cy="96" r="118"/></g>${screen}<g transform="translate(${phone ? '90.500 48' : '88 46'}) scale(${phone ? '.92' : '1'})"><path d="${path}" stroke="#5B5BF7" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></g></svg>`;
  };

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
    preset: (v) => { prefs().preset = v; if (Snag.PRESETS[v]) prefs().lim = { ...Snag.PRESETS[v] }; keep(); },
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
    if (!(group in prefs())) return false;
    if (name) prefs()[group][name] = value; else prefs()[group] = value;
    if (group === 'lim') prefs().preset = 'Custom';
    keep();
    return true;
  };
}
