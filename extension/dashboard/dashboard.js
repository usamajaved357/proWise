// The dashboard: Profile, Jobs for you, Alerts, Letters, Profile audit, Credits and Settings.
(async () => {
  const { esc, icon, ic, badge, a, seg, sw, set, ring, mini, meter, mark } = Snag.kit, K = Snag.kit, D = await Snag.load();
  const NAV = [['profile', 'Profile', 'person'], ['jobs', 'Jobs for you', 'spark'], ['alerts', 'Alerts', 'bell'], ['letters', 'Letters', 'pen'], ['audits', 'Profile audit', 'gauge'], ['credits', 'Credits', 'coin'], ['settings', 'Settings', 'gear']];
  const S = { view: '', window: '', menu: '', seen: {}, read: null, allWrote: false, job: null, allJobs: false, call: 'all', when: '30', sort: 'best', shown: 10, skips: false, why: null, section: null, after: false, redo: 0, editing: null, adding: false, more: false, rev: 0, group: '', find: '', busy: false, history: [], used: null, problem: '' };
  const root = document.getElementById('app'), toast = (t) => K.toast(document.body, t);
  const ago = (t) => { const d = Math.floor((Date.now() - t) / 86_400_000); return d < 1 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`; };
  const since = (t) => { const m = Math.floor((Date.now() - t) / 60_000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 60 * new Date().getHours() + new Date().getMinutes() ? `${Math.floor(m / 60)} hour${m < 120 ? '' : 's'} ago` : ago(t) === 'today' ? 'yesterday' : ago(t); };
  const day = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
  const profile = () => Snag.profile(), P = () => D.prefs;

  const frame = (inside) => `<div class="sn ${Snag.dark() ? 'dark' : ''} dash"><div class="top" ${S.window ? 'inert' : ''}><div class="wrap"><div class="brand"><img class="lg" src="../icons/logo.svg" alt="">Snag AI</div><nav class="tabs" aria-label="Pages">${NAV.map((n) => `<button type="button" ${a('go', n[0])} class="${S.view === n[0] ? 'cur' : ''}" ${S.view === n[0] ? 'aria-current="page"' : ''}><span>${icon(n[2])}${n[1]}</span></button>`).join('')}</nav>${D.user ? K.credits('go', 'credits') : `<button type="button" class="btn p s" ${a('site', 'sign-in.html')}>Sign in</button>`}</div></div>
    <div class="view" tabindex="-1" ${S.window ? 'inert' : ''}><main class="wrap pg" data-k="${S.view}">${inside}</main>${S.view === 'audits' ? paper() : ''}</div>${S.window ? picker() : ''}</div>`;
  const page = (t, g, d, body, act = '') => frame(`<div class="pg-h"><div><h1>${t} <span class="grad">${g}</span></h1><p>${d}</p></div>${act}</div>${body}`);
  const empty = (t, d, b) => `<div class="card empty"><div class="h3">${t}</div><p>${d}</p>${b}</div>`;
  /** A small button that shows the choice made, and opens the others under it: [value, name, what is said behind it]. */
  const menu = (key, i, label, items, cur) => {
    const open = S.menu === key, name = items.find((x) => x[0] === cur)[1];
    return `<div class="mn"><button type="button" class="mn-b" aria-haspopup="menu" aria-expanded="${open}" aria-label="${label}: ${name}" ${a('menu', key)}>${icon(i)}<span>${name}</span>${icon('down1', 2.4)}</button>${open ? `<div class="mn-l" role="menu" aria-label="${label}">${items.map(([v, t, more = '']) => `<button type="button" role="menuitemradio" aria-checked="${v === cur}" ${a(key, v)}><span>${t}</span><em>${more}</em>${v === cur ? icon('check', 2.8) : '<i></i>'}</button>`).join('')}</div>` : ''}</div>`;
  };
  const needProfile = () => empty('Save your Upwork profile first.', 'Everything here is built on it. It takes about a minute.', `<button type="button" class="btn p" ${a('go', 'profile')}>Go to Profile</button>`);
  // Pictures get a short address once, so drawing the page again doesn't load them again.
  const shown = new Map();
  const picture = (data) => {
    if (!data) return '';
    if (!shown.has(data)) { const [head, body] = data.split(','); shown.set(data, URL.createObjectURL(new Blob([Uint8Array.from(atob(body), (c) => c.charCodeAt(0))], { type: /:(.*?);/.exec(head)[1] }))); }
    return shown.get(data);
  };
  const V = {};
  /** The first line of a small card. */
  const top = (i, name, more) => `<div class="bx-h"><i>${icon(i)}</i><h2>${name}</h2>${more}</div>`;

  // ── Choosing from a long list: a window over the page, so nothing under it moves ──
  /** What each window shows. `item` is the action that adds or takes one, `from` the button it was opened with. */
  const WINDOWS = {
    fields: () => {
      const p = profile(), own = p.raw.categories ?? [], most = Snag.MOST_CATEGORIES, n = p.fields.length;
      return {
        title: 'Your categories', groups: Snag.CATEGORIES, chosen: p.fields, item: 'field', most, usual: 'Web, Mobile & Software Dev', from: '.field .tl', hint: 'Search, for example design',
        note: p.picked && own.length ? `Your own choice. <button type="button" class="tl" ${a('fieldsBack')}>Use the ${own.length} from Upwork</button>` : own.length ? 'Read from your Upwork profile. Changes here stay in Snag AI.' : 'The same list as on Upwork. Letters use them to pick the right words.',
        count: n ? `${n} of ${most} chosen` : `Choose up to ${most}`, none: 'No category has that name. Try a wider word, like web or writing.'
      };
    },
    lands: () => {
      const { away } = P(), n = away.length;
      return {
        title: 'Skip clients from', groups: Snag.REGIONS, chosen: away, item: 'land', whole: true, usual: 'Africa', from: '.lands .tl', hint: 'Search, for example India or UK',
        note: 'A job fails your filters when its client is in a country you tick.', count: n ? `${n} countr${n === 1 ? 'y' : 'ies'} skipped` : 'No country skipped', none: 'No country has that name.'
      };
    }
  };
  const openWindow = (name) => {
    const w = WINDOWS[S.window || name]();
    S.window = S.window ? '' : name; S.find = '';
    if (S.window) S.group = Object.keys(w.groups).find((g) => w.groups[g].includes(w.chosen[0])) ?? w.usual;
    setTimeout(() => { root.querySelector('.ct-l [aria-pressed=true]')?.scrollIntoView({ block: 'nearest' }); root.querySelector(S.window ? '.ct-s input' : w.from)?.focus({ preventScroll: true }); }, 30);
  };
  const picker = () => {
    const w = WINDOWS[S.window](), close = a(S.window), all = Object.entries(w.groups), q = S.find.trim().toLowerCase(), full = w.chosen.length >= (w.most ?? Infinity), hits = (x) => x.toLowerCase().includes(q) || (w.whole && Snag.land(x).includes(Snag.land(q)));
    const found = q ? all.map(([g, items]) => [g, g.toLowerCase().includes(q) ? items : items.filter(hits)]).filter((x) => x[1].length) : all.filter(([g]) => g === S.group);
    const line = (x) => { const on = w.chosen.includes(x); return `<button type="button" class="ct-o" role="checkbox" aria-checked="${on}" ${a(w.item, x)} ${full && !on ? 'disabled' : ''}><i>${icon('check', 3)}</i>${esc(x)}</button>`; };
    const every = (g) => { const on = w.groups[g].every((x) => w.chosen.includes(x)); return `<button type="button" class="tl" ${a('region', g)}>${on ? 'Clear all' : `Tick all ${w.groups[g].length}`}</button>`; };
    return `<div class="ct"><button type="button" class="ct-x" tabindex="-1" aria-hidden="true" ${close}></button><section class="ct-b" role="dialog" aria-modal="true" aria-labelledby="ct-t">
      <div class="ct-h"><div class="grow"><h2 id="ct-t">${w.title}</h2><p>${w.note}</p></div><button type="button" class="xb" aria-label="Close" ${close}>${icon('x')}</button></div>
      <label class="ct-s">${icon('search')}<input data-i="find" value="${esc(S.find)}" placeholder="${w.hint}" aria-label="Search" autocomplete="off"></label>
      <div class="ct-m"><div class="ct-l" role="group" aria-label="Groups">${all.map(([g, items]) => { const n = items.filter((x) => w.chosen.includes(x)).length; return `<button type="button" ${a('group', g)} aria-pressed="${!q && g === S.group}"><span>${esc(g)}</span>${n ? `<em>${n}</em>` : ''}</button>`; }).join('')}</div>
        <div class="ct-r ${w.whole ? 'two' : ''}" data-k="${esc(q ? 'find' : S.group)}">${found.map(([g, items]) => `<h3>${esc(g)}${w.whole && !q ? every(g) : ''}</h3>${items.map(line).join('')}`).join('') || `<p>${w.none}</p>`}</div></div>
      <div class="ct-f"><div class="grow"><b>${w.count}</b>${full ? '<span>Remove one to add another.</span>' : ''}<div class="chips">${w.chosen.map((x) => `<span class="chip">${esc(x)}<button type="button" aria-label="Remove ${esc(x)}" ${a(w.item, x)}>${icon('x', 2.6)}</button></span>`).join('')}</div></div><button type="button" class="btn p s" ${close}>Done</button></div></section></div>`;
  };

  // ── Profile ────────────────────────────────────────────────────────────
  const urlForm = (label) => `<div class="row" style="gap:8px;max-width:620px;margin:0 auto"><input class="inp" data-i="openUrl" placeholder="https://www.upwork.com/freelancers/~..." aria-label="Your Upwork profile link"><button type="button" class="btn p" ${a('openUrl')}>${label}</button></div>`;
  /** The profile audit in one line: its price before, its score and next step after. */
  const auditLine = (p) => {
    const kept = saved(), left = D.credits ?? 0, line = (mark, title, text, button) => `<div class="ck-a">${mark}<div class="grow"><b>${title}</b><span>${text}</span></div>${button}</div>`, tile = `<i class="ck-i">${icon('gauge')}</i>`;
    const get = !D.user ? `<button type="button" class="btn g s" ${a('site', 'sign-in.html')}>Sign in</button>` : left < 10 ? `<button type="button" class="btn g s" ${a('go', 'credits')}>Get credits</button>` : `<button type="button" class="btn p s" ${a('audit')}>Audit · 10 credits</button>`;
    if (S.busy) return line(`<i class="ck-i spin">${icon('sync')}</i>`, 'Auditing your profile', 'About 45 seconds. You can keep working here.', '');
    if (S.problem) return line(tile, 'The audit did not run', S.problem, get);
    if (!kept) return line(tile, 'See your profile the way a client does', D.user && left < 10 ? `An audit needs 10 credits. You have ${left}.` : `${p.type === 'agency' ? 10 : 9} sections scored, each with a fix to paste.`, get);
    const { audit, done } = kept, open = audit.sections.filter((x) => !done[x.id]), next = nextUp(p, kept), fixed = audit.sections.length - open.length, score = Snag.auditScore(kept, p.type);
    return line(`<span class="is-${level(score)}">${mini(score)}</span>`, `Profile score ${score} of 10`, next ? `${fixed ? `${fixed} of ${audit.sections.length} fixed. ` : ''}Next: ${esc(next.label)}, ${esc(next.short.charAt(0).toLowerCase() + next.short.slice(1))}` : 'Everything is fixed. Audit again to see your real score.', `<button type="button" class="btn g s" ${a('fixes', next?.id ?? '')}>See all fixes</button>`);
  };
  /** Small things that hold letters back, each with one click to solve it. */
  const attention = (p) => {
    const short = (x) => esc(Snag.shortName(x.name)), inside = (u) => { try { const { hostname, pathname } = new URL(u); return /^admin\./i.test(hostname) || /^\/(wp-)?(admin|login)\b/i.test(pathname) ? 'an admin page' : /^(staging|stage|dev|test)\.|^localhost$/i.test(hostname) ? 'a test page' : ''; } catch { return ''; } };
    return [
      ...p.pieces.filter((x) => !x.url && x.use !== 'Never').map((x) => [`url:${x.name}`, `${short(x)} has no link`, 'Add it', a('fix', x.name)]),
      ...p.pieces.filter((x) => x.url && x.use !== 'Never' && inside(x.url)).map((x) => [`in:${x.url}`, `${short(x)} opens ${inside(x.url)}`, 'Change it', a('fix', x.name)]),
      ...p.pieces.filter((x) => x.url && x.use === 'Never').map((x) => [`off:${x.name}`, `${short(x)} is never used`, 'Use it', a(`use:${esc(x.name)}`, 'Auto')]),
      !p.pieces.length && ['none', 'No projects to show as proof', 'Add one', a('adding')],
      !p.fields.length && ['field', 'No categories set', 'Choose', a('fields')],
      Date.now() - p.savedAt > 14 * 86_400_000 && [`old:${p.savedAt}`, `Last synced ${ago(p.savedAt)}`, 'Sync', a('sync')]
    ].filter((x) => x && !(p.skip ?? []).includes(x[0]));
  };
  const todoLine = (p) => {
    const all = attention(p);
    return `<div class="ck-t"><b>${all.length ? `Needs attention <span>${all.length}</span>` : 'Needs attention'}</b>${all.length ? `<ul>${all.slice(0, 4).map(([key, text, label, action]) => `<li data-k="${esc(key)}">${mark('warn')}<span class="cut">${text}</span><button type="button" class="go" ${action}>${label}</button><button type="button" class="no" aria-label="Hide this" title="Hide this" ${a('skip', key)}>${icon('x', 2.4)}</button></li>`).join('')}</ul>` : `<p>${ic('ok')}Nothing to fix. Your letters have what they need.</p>`}</div>`;
  };
  V.profile = () => {
    const p = profile();
    if (!p) return page('Start with', 'your profile.', 'Letters, audits and alerts all come from it.', `<div class="card empty" style="padding:44px 26px"><div class="h3" style="font-size:23px">Paste the link to your Upwork profile.</div><p>It opens in a new tab. Press <b>Save my profile</b> there, and come back here. Freelancer and agency profiles both work.</p>${urlForm('Open it')}<ul class="rail" style="display:inline-block;margin-top:26px;text-align:left">${['Paste your link', 'Press Save my profile on Upwork', 'Open any job'].map((x, i) => `<li class="${i < (D.pending ? 1 : 0) ? 'd' : i === (D.pending ? 1 : 0) ? 'c' : ''}">${x}</li>`).join('')}</ul></div>`);
    const r = p.raw, jss = String(r.jss ?? r.jobSuccessScore ?? '').replace('%', ''), rate = p.type === 'agency' ? (r.minRate ? `$${r.minRate}${r.maxRate && r.maxRate !== r.minRate ? `-$${r.maxRate}` : ''}/hr` : '') : r.rate, earned = r.earnings || (r.totalEarnings ? `$${Number(r.totalEarnings).toLocaleString('en-US')}` : ''), place = r.country || [r.locations?.[0]?.city, r.locations?.[0]?.country].filter(Boolean).join(', '), jobs = r.jobs || r.totalJobs;
    const facts = [['rate', 'Rate', rate], ['jss', 'Job success', jss && `${jss}%`], ['tier', 'Badge', r.tier], ['earned', `Earned${jobs && jobs !== '0' ? ` in ${jobs} jobs` : ''}`, earned], ['country', 'Location', place]];
    const initials = (t) => esc((t || '?').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase());
    const FACT = { rate: 'dollar', jss: 'gauge', tier: 'star', earned: 'bars', country: 'place' }, shared = facts.filter(([k, , value]) => p.facts[k] && value).length;
    const strip = facts.map(([k, name, value]) => { const on = !!(p.facts[k] && value); return `<button type="button" class="card fact ${on ? 'on' : ''}" role="switch" aria-checked="${on}" aria-label="Letters may mention: ${esc(name)}, ${esc(value || 'not on your profile')}" ${value ? a('fact', k) : 'disabled'}><i class="fact-i">${icon(FACT[k])}</i><span class="grow"><b class="cut" title="${esc(value || '')}">${esc(value || 'Not shown')}</b><small>${name}</small></span><i class="sw" aria-hidden="true"></i></button>`; }).join('');
    const USE = [['Never', 'ban', 'Never use it in letters'], ['Auto', 'spark', 'Use it when it fits the job'], ['Always', 'pin', 'Use it in every letter']];
    const use = (x) => `<div class="use" role="group" aria-label="Use ${esc(x.name)} in letters">${USE.map(([v, i, t]) => `<button type="button" class="u-${v.toLowerCase()}" title="${t}" aria-label="${v}" ${a(`use:${esc(x.name)}`, v)} aria-pressed="${x.use === v}">${icon(i)}<span>${v}</span></button>`).join('')}</div>`;
    const face = (q, size) => (q.photo ? `<img src="${esc(q.photo)}" alt="" referrerpolicy="no-referrer">` : `<span class="ava" style="${size}">${initials(q.raw.name)}</span>`);
    const syncing = D.pending?.id === p.id && Date.now() - (D.pending.go ?? 0) < 45_000;
    const card = (x) => {
      const edit = S.editing === x.name, src = picture(D.covers[p.id]?.[x.name]), short = Snag.shortName(x.name);
      return `<article class="card pj ${x.use === 'Never' ? 'no' : x.use === 'Always' ? 'yes' : ''}" data-k="${esc(x.name)}"><div class="pj-i">${src ? `<img src="${src}" alt="">` : `<span>${initials(short)}</span>`}</div><div class="pj-b"><div class="row" style="gap:6px"><b class="grow cut" title="${esc(x.name)}">${esc(short)}</b><button type="button" class="pj-e" aria-label="${edit ? 'Cancel' : `Change the link of ${esc(short)}`}" title="${edit ? 'Cancel' : 'Change the link'}" ${a('edit', x.name)}>${icon(edit ? 'x' : 'pen')}</button></div>
        ${edit ? `<div class="row pj-l"><input class="inp" data-i="link" data-name="${esc(x.name)}" value="${esc(x.url)}" placeholder="Paste the link" aria-label="Link for ${esc(short)}"><button type="button" class="btn p s" ${a('link', x.name)}>Save</button></div>`
          : `${x.url ? `<a class="cut" href="${esc(x.url)}" target="_blank" rel="noreferrer">${esc(x.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))}</a>` : `<button type="button" class="pj-w" ${a('edit', x.name)}>${icon('plus')}Add a link to use it</button>`}${use(x)}`}</div></article>`;
    };
    const skills = r.skillsArr ?? r.skills ?? [], work = r.show?.work ?? [], reviews = r.show?.reviews ?? [];
    const about = [['place', place], ['clock', (r.availability || r.extra || '').replace(/^Available /, '')], ['globe', r.languages && (Array.isArray(r.languages) ? r.languages : r.languages.split(', ')).map((x) => x.split(':')[0]).join(', ')]].filter((x) => x[1]);
    /** "Jun 2024 - Present" is "2024 - now" where there is little room. */
    const years = (t) => { const [from, to] = t.replace(/[A-Z][a-z]{2} (?=\d{4})/g, '').replace('Present', 'now').split(' - '); return from === to || !to ? from : `${from} - ${to}`; };
    /** Whether letters may use this review or job. */
    const say = (key, name, words) => { const on = Snag.inLetters(p, key); return `<button type="button" class="say ${words ? 'w' : ''}" ${a('say', key)} aria-pressed="${on}" aria-label="Use in letters: ${name}" title="${on ? 'Letters may use this. Click to keep it out.' : 'Kept out of letters. Click to allow it.'}">${icon(on ? 'mail' : 'ban')}${words ? `<span>${on ? 'In letters' : 'Not in letters'}</span>` : ''}</button>`; };
    const n = reviews.length, rev = reviews[((S.rev % n) + n) % n];
    let room = 410, fit = 0; // how many categories the row holds without cutting a name short
    for (const f of p.fields) { room -= f.length * 6.9 + 25; if (room < 0 && fit) break; fit++; }
    const facets = [
      `<section class="card bx">${top('tools', 'Skills', `<span>${skills.length}</span>`)}<div class="tags">${skills.map((x) => `<span>${esc(x)}</span>`).join('') || '<p>None on your profile.</p>'}</div>
        <div class="field"><div class="fd-h"><b>Categories</b>${p.fields.length ? `<span>${p.fields.length}${p.raw.categories?.length && !p.picked ? ' from Upwork' : ''}</span>` : ''}<button type="button" class="tl" aria-haspopup="dialog" ${a('fields')}>${p.fields.length ? 'Change' : 'Choose'}</button></div>${p.fields.length ? `<div class="tags" title="${esc(p.fields.join(', '))}">${p.fields.slice(0, fit).map((f) => `<span class="hi">${esc(f)}</span>`).join('')}${p.fields.length > fit ? `<button type="button" aria-label="All ${p.fields.length} categories" ${a('fields')}>+${p.fields.length - fit}</button>` : ''}</div>` : '<p>Letters use them to pick the right words.</p>'}</div></section>`,
      work.length && `<section class="card bx">${top('work', 'Experience', `<span>${work.filter((x) => Snag.inLetters(p, Snag.jobKey(x))).length} of ${work.length} in letters</span>`)}<ol class="path">${work.slice(0, 6).map((x) => `<li class="${/Present$/.test(x.when) ? 'here' : ''}"><div class="grow"><b class="cut" title="${esc(x.title)}">${esc(x.title)}</b><span class="cut">${esc(x.at.trim())}</span></div><time title="${esc(x.when)}">${esc(years(x.when))}</time>${say(Snag.jobKey(x), esc(x.title))}</li>`).join('')}</ol></section>`,
      n && `<section class="card bx rv">${top('chat', 'Reviews', `<span class="stars" aria-label="${esc(r.avgRating ?? '')} out of 5"><i>★</i>${esc(r.avgRating ?? rev.stars.toFixed(1))}<small>${esc(r.reviewCount ?? n)} review${(r.reviewCount ?? n) === 1 ? '' : 's'}</small></span>`)}<blockquote data-k="r${S.rev}"><p>${esc(rev.text.replace(/^["“]|["”]$/g, ''))}</p>${rev.job ? `<cite class="cut">${esc(rev.job)}</cite>` : ''}</blockquote><div class="rv-n">${Snag.goodReview(rev) ? say(Snag.reviewKey(rev), 'this review', true) : '<span class="mut">Under 4.5 stars, so never used</span>'}<div class="dots" aria-hidden="true">${n > 1 ? reviews.map((x) => `<i class="${x === rev ? 'on' : ''}"></i>`).join('') : ''}</div>${n > 1 ? `<button type="button" class="ar" aria-label="Review before" ${a('rev', -1)}>${icon('left')}</button><button type="button" class="ar" aria-label="Next review" ${a('rev', 1)}>${icon('right')}</button>` : ''}</div></section>`,
      !work.length && !n && (r.description || r.bio) && `<section class="card bx">${top('person', 'Overview', '')}<p class="ov">${esc(r.description || r.bio)}</p></section>`
    ].filter(Boolean);
    return frame(`<header class="me">${face(p, '')}<div class="grow"><h1>${esc(r.name)}${r.idVerified ? K.verified() : ''}</h1><p class="cut" title="${esc(r.title || r.summary || '')}">${esc(r.title || r.summary || '')}</p>
        <div class="me-f">${jss ? K.success(+jss) : ''}${r.tier ? K.tier(r.tier) : ''}${about.map(([i, x]) => `<span class="me-i">${icon(i)}${esc(x)}</span>`).join('')}</div></div>
      <div class="me-a">${D.profiles.length > 1 ? `<div class="who" role="group" aria-label="Profile">${D.profiles.map((x) => `<button type="button" title="${esc(x.raw.name)}" ${a('active', x.id)} aria-pressed="${x.id === p.id}">${face(x, '')}<span>${esc(x.raw.name)}</span></button>`).join('')}</div>` : ''}<button type="button" class="btn g s" ${a('more')} aria-expanded="${S.more}">${icon(S.more ? 'x' : 'plus')}${S.more ? 'Close' : 'Add profile'}</button><button type="button" class="btn s sync ${syncing ? 'go' : ''}" title="Read your Upwork profile again. Your links and choices stay." ${a('sync')}>${icon('sync')}<span>${syncing ? 'Syncing' : 'Sync'}<small>${syncing ? 'on Upwork' : since(p.savedAt)}</small></span></button></div></header>
      ${S.more ? `<div class="card more"><div class="grow"><b>Add your agency or another profile</b><span>Paste its Upwork link. It opens in a new tab, where you press Save my profile.</span></div><input class="inp" data-i="openUrl" placeholder="https://www.upwork.com/agencies/..." aria-label="Link to another Upwork profile"><button type="button" class="btn p s" ${a('openUrl')}>Open</button>${D.profiles.length > 1 ? `<button type="button" class="tl" style="color:var(--badT)" ${a('remove')}>Remove ${esc(r.name)}</button>` : ''}</div>` : ''}
      <section class="card check" aria-label="Profile check">${auditLine(p)}${todoLine(p)}</section>
      <div class="bar first"><h2>Letters may mention <span>${shared} of ${facts.length}</span></h2><p>Click one to share it or keep it private.</p></div>
      <section class="facts" aria-label="What letters may mention">${strip}</section>
      <div class="also n${facets.length}">${facets.join('')}</div>
      <div class="bar"><h2>Projects <span>${p.pieces.length}</span></h2><ul class="key">${USE.map(([v, i, t]) => `<li class="u-${v.toLowerCase()}">${icon(i)}<b>${v}</b> ${{ Never: 'keeps it out', Auto: 'when it fits the job', Always: 'in every letter' }[v]}</li>`).join('')}</ul><button type="button" class="btn g s" ${a('adding')}>${icon(S.adding ? 'x' : 'plus')}${S.adding ? 'Cancel' : 'Add project'}</button></div>
      ${S.adding ? `<div class="card adds"><input class="inp" data-i="newName" placeholder="Name" maxlength="120" aria-label="Project name"><input class="inp" data-i="newUrl" placeholder="Link" aria-label="Project link"><input class="inp" data-i="newAbout" placeholder="What it is and what it achieved, in one or two sentences" maxlength="600" aria-label="About the project"><button type="button" class="btn p s" ${a('add')}>Add</button></div>` : ''}
      ${p.pieces.length ? `<div class="pjs">${p.pieces.map(card).join('')}</div>` : empty('No projects yet.', 'Add one with a link. Letters are much stronger when they can show proof.', '')}
      <footer class="end"><p>Snag AI is told never to claim work that is not on your profile. Read every letter before you send it.</p></footer>`);
  };

  // ── Alerts ─────────────────────────────────────────────────────────────
  /** The jobs opened last, judged with today's filters and the profile in use. */
  const opened = () => D.jobs.map((x) => {
    const job = D.work[x.id]?.job, p = profile(), audit = D.work[x.id]?.audit?.for === p?.id ? D.work[x.id].audit : null, v = job ? Snag.values(job, p) : x.values;
    const values = { ...v, score: Snag.scoreOf(v, P(), audit) };
    return { ...x, m2: typeof x.m === 'string' ? x.m : '', audit, values, ...Snag.judge(values, x.text, P()) };
  });
  /** The job the filters in Alerts are compared with: the one chosen in Jobs for you, or else the one opened last, or the best from the feed. */
  const compared = () => {
    const p = profile(), own = opened(), fed = p ? D.found.filter((x) => x.for === p.id && !x.gone).map((x) => Snag.pick(x, P(), p)).sort(Snag.bestFirst) : [];
    const id = [S.job, own[0]?.id, fed[0]?.id].find((k) => k && (own.some((x) => x.id === k) || fed.some((x) => x.id === k)));
    if (!id) return null;
    // Its own page shows more than the feed, but the answer stays the one in Jobs for you.
    const o = own.find((x) => x.id === id), f = fed.find((x) => x.id === id), { m } = o ?? f;
    const says = f ? [GROUPS[f.call][0], GROUPS[f.call][1]] : !m.length ? ['ok', 'Fits'] : o.ok ? ['warn', 'Near miss'] : ['bad', `${m.length} mismatch${m.length > 1 ? 'es' : ''}`];
    return { id, t: f?.job.title ?? o.t, audit: o?.audit, m, says, fed: !!f, values: { ...(o?.values ?? Snag.values(f.job, p)), score: (f ?? o).values.score } };
  };
  // ── Jobs for you ───────────────────────────────────────────────────────
  const GROUPS = { apply: ['ok', 'Apply', 'Your kind of work, and inside your filters'], maybe: ['warn', 'Maybe', 'Worth a look: one thing is unclear or just outside your filters'], skip: ['bad', 'Skip', 'Other work, or outside your filters'], lost: ['warn', 'Stopped by your filters', 'These could be worth a look'] };
  const NAMES = { 'Client is in': 'Countries you skip', 'The post says': 'Words you skip', 'Payment verified': 'Payment not verified', 'Has hired before': 'Clients who never hired', 'Hourly pay': 'Low hourly pay', 'Fixed price': 'A low fixed price' };
  /** Everything Snag could check on a job from the feed: [name, what the job has, what the person wants, whether that is fine]. What is wrong comes first. */
  const checked = (x) => {
    const v = x.values, prefs = P(), rows = [], mine = Snag.range();
    for (const f of Snag.FILTERS) {
      const [k, name, dir, , , , says, reads] = f, lim = says(prefs.lim[k]);
      if ((x.ai && ['score', 'skill'].includes(k)) || prefs.off[k] || v[k] === null || v[k] === undefined || (k === 'wage' && !mine)) continue;
      rows.push(k === 'wage' ? [name, `${v.low && v.low !== v.top ? `$${v.low}-` : ''}$${v.top}/hr`, `you charge ${Snag.span(mine)}`, Snag.passes(f, v, prefs)] : [name, k === 'age' ? `${reads(v[k], v)} when checked` : reads(v[k], v), lim === 'any' ? 'any is fine' : `you want ${dir === 'max' ? 'up to' : 'at least'} ${lim}`, Snag.passes(f, v, prefs)]);
    }
    for (const [k, name] of Snag.CHECKS) if (!prefs.off[k] && typeof v[k] === 'boolean' && (k === 'pay' || !v[k])) rows.push([name, v[k] ? 'Yes' : 'No', v[k] ? '' : k === 'tier' || k === 'place' ? x.m.find((y) => y[0] === name)?.[1] ?? '' : 'you want yes', v[k]]);
    for (const [k, name, all] of Snag.CHOICES) if (v[k]) { const o = all.find((c) => c[0] === v[k]), no = prefs.not[k]?.includes(v[k]); rows.push([name, o?.[2] ?? o?.[1] ?? '', no ? 'you switched this off' : '', !no]); }
    if (v.from) { const no = x.m.some((y) => y[0] === 'Client is in'); rows.push(['Client country', v.from, no ? 'on your skip list' : '', !no]); }
    for (const y of x.m) if (y[0] === 'The post says') rows.push(['The post says', y[1], 'on your skip list', false]);
    return rows.sort((x, y) => x[3] - y[3]);
  };
  /** The answer in one sentence, with both sides: what the AI thinks and what the filters say. */
  const because = (x) => {
    const n = x.m.length, off = n === 1 ? 'one thing is outside your filters' : `${n} things are outside your filters`, plus = x.strengths, good = plus.length > 1 ? `${plus.slice(0, -1).join(', ')} and ${plus.at(-1)}` : plus[0];
    if (!x.ai) return !n ? 'Nothing is outside your filters.' : x.ok ? `${off[0].toUpperCase()}${off.slice(1)}, which you allow.` : `${off[0].toUpperCase()}${off.slice(1)}.`;
    if (!x.ok) return `${x.said === 'apply' ? 'It is a good match' : 'It could be worth a look'}, but ${off}.`;
    const near = n ? ` ${off[0].toUpperCase()}${off.slice(1)}, which you allow.` : '';
    if (x.said === 'skip') return `The AI thinks it is not a good fit${n ? `, and ${off}` : '. Your filters had nothing against it'}.`;
    if (x.raised) return `The AI has one small doubt, but a lot speaks for it: ${good}.${near}`;
    if (x.lowered) return `The work fits you, but the chances look low. Check the numbers below first.${near}`;
    if (x.said === 'apply') return `The work fits you.${good ? ` What speaks for it: ${good}.` : ''}${near}`;
    return `The AI sees something to check first.${near || ' Your filters are fine with it.'}`;
  };
  /** The AI's sentence in two halves, what fits and what to check: "React fits, but Azure is not on your profile." Null when it isn't such a sentence. */
  const halves = (why) => {
    const [, plus, check] = /^(.+?)(?:[,;]? (?:but|though|although|however,?) |\. (?=Their payment))(.+)$/i.exec(why) ?? [], neat = (s) => (s[0].toUpperCase() + s.slice(1)).replace(/[.\s]+$/, '');
    return plus && /\b(fits?|match(es)?|suits?|aligns?|overlaps?|covers?|strong|good|relevant|close)\b/i.test(plus) && !/\b(not|no|lacks?|outside|missing|weak|little|only)\b|n't\b/i.test(plus) ? [neat(plus), neat(check)] : null;
  };
  /** The small round mark in front of a reason. */
  const pt = (mood) => `<i class="pt is-${mood}">${icon({ ok: 'check', warn: 'note', bad: 'x' }[mood], 3.4)}</i>`;
  const newest = (x, y) => y.at - x.at || (x.values.age ?? 1e9) - (y.values.age ?? 1e9), SORTS = { best: Snag.bestFirst, new: newest, few: (x, y) => (x.values.prop ?? 1e9) - (y.values.prop ?? 1e9) || Snag.bestFirst(x, y) };
  V.jobs = () => {
    const p = profile(), head = ['Jobs for you,', 'best first.', 'Sync your feed, or open a search on Upwork and press Check jobs. Snag tells you where to apply, and why.'];
    if (!p) return page(...head, needProfile());
    const go = `<button type="button" class="btn p s" style="min-width:128px" title="Opens your Upwork feed and shows what is new" ${a('feedOpen')}>${icon('sync')}Sync feed</button>`, mine = D.found.filter((x) => x.for === p.id && !x.gone);
    // Jobs opened one by one that no feed check has answered: only the filters judge them.
    const own = opened().filter((x) => D.work[x.id]?.job && !D.found.some((y) => y.id === x.id && y.for === p.id) && (!mine.length || Date.now() - x.at < S.when * 86_400_000)).map((x) => ({ ...x, job: D.work[x.id].job, strengths: [], call: !x.m.length ? 'apply' : x.ok ? 'maybe' : 'skip' }));
    const start = () => page(...head, `<div class="card go3"><div class="go3-t"><div class="grow"><div class="h3">Let Snag read your feed with you</div><p>1 credit covers up to 30 jobs. Free when nothing is new.</p></div>${go}</div><ol>${[['Sync your feed', 'Upwork opens, with Snag beside it.'], ['Check the new jobs', 'You see the price before you press.'], ['See where to apply', 'Every answer is kept here for 30 days.']].map((x, i) => `<li class="${i ? '' : 'c'}"><b>${x[0]}</b><span>${x[1]}</span></li>`).join('')}</ol></div>${others() && `<div class="jobs" style="margin-top:12px">${others()}</div>`}`);
    const all = mine.map((x) => Snag.pick(x, P(), p)).filter((x) => Date.now() - x.at < S.when * 86_400_000).sort(SORTS[S.sort]), of = (k) => all.filter((x) => (k === 'lost' ? x.call === 'skip' && x.said !== 'skip' : x.call === k));
    const last = Math.max(...mine.map((x) => x.at)), none = !of('apply').length && !of('maybe').length;
    const item = (x) => {
      const w = D.work[x.id], v = x.values, done = [x.ai && w?.job && 'Opened', w?.audit?.for === p.id && 'Audited', w?.letters && 'Letter written'].filter(Boolean).slice(-2), { pay } = Snag.jobLabel(x.job);
      const mood = GROUPS[x.call][0], odd = new Set(x.m.map((y) => y[0])), fact = (text, ...names) => (text ? (names.some((n) => odd.has(n)) ? `<u>${esc(text)}</u>` : esc(text)) : ''), open = S.why === x.id;
      const facts = [fact(pay, 'Hourly pay', 'Fixed price', 'Job type'), fact(v.label && `${v.label} proposals`, 'Proposals'), fact(v.age === null ? '' : `${Snag.hours(v.age + (Date.now() - x.at) / 3_600_000)} ago`, 'Job age'), fact(v.from, 'Client is in')].filter(Boolean);
      const url = x.job.url ?? `https://www.upwork.com/jobs/${x.id}`, reason = x.ai?.why ?? x.audit?.verdictReason;
      const lead = !x.ai ? (x.m.length ? '' : 'Fits your filters') : x.said === 'skip' ? 'Not a good fit' : x.call === 'apply' ? (x.raised ? 'Good chance' : 'Good fit') : x.m.length ? '' : x.lowered ? 'Low chances' : 'Something to check';
      const far = v.other.length ? `<i class="far">Different skill set: ${esc(v.other.slice(0, 2).join(', '))}${v.other.length > 2 ? ` +${v.other.length - 2}` : ''}</i>` : '';
      // Two short lines say more than a label: what fits, and what to check. A label stays where the numbers or the filters decided.
      const two = x.ai && x.said !== 'skip' && !x.m.length && !x.lowered && halves(x.ai.why);
      const says = two ? `<span class="jb-2">${pt('ok')}<span class="cut">${esc(two[0])}</span>${far}</span><span class="jb-2">${pt('warn')}<span class="cut">${esc(two[1])}</span></span>`
        : `<span class="jb-c">${lead ? `<b>${pt(mood)}${lead}</b>` : ''}${x.m.map((y) => `<i>${lead ? '' : icon('x', 3)}${esc(Snag.plain(y))}</i>`).join('')}${far}</span><span class="jb-y cut">${reason ? `${icon('spark', 2.2)}${esc(reason)}` : `Opened ${since(x.at)}`}</span>`;
      const more = () => {
        const post = x.job.description?.trim(), got = new Set(v.got), rows = checked(x);
        return `<div class="jb-d"><p class="jb-s">${badge(mood, x.ai ? GROUPS[x.call][1] : { ok: 'Fits', warn: 'Near miss', bad: 'Outside' }[mood])}<span>${because(x)}</span></p><div class="jb-g">
          <div><h3 class="lbl">What Snag checked</h3>${rows.map(([name, has, want, fine]) => `<div class="ckd ${fine ? '' : 'no'}">${ic(fine ? 'ok' : 'bad')}<span>${esc(name)}</span><b>${esc(has)}</b><small>${esc(want)}</small></div>`).join('')}</div>
          <div>${reason ? `<h3 class="lbl">The AI's reason</h3><p class="jb-a">${esc(reason)}</p>` : ''}${post ? `<h3 class="lbl">From the post</h3><p class="jb-p">${esc(post)}</p>` : ''}${v.wanted.length ? `<h3 class="lbl">Skills they ask for</h3><div class="jb-k">${v.wanted.slice(0, 14).map((k) => (got.has(k) ? `<i class="on" title="On your profile">${icon('check', 3)}${esc(k)}</i>` : v.near.includes(k) ? `<i class="kin" title="The same skill set as your profile">${icon('check', 3)}${esc(k)}</i>` : v.other.includes(k) ? `<i class="far" title="From a different skill set">${icon('x', 3)}${esc(k)}</i>` : `<i>${esc(k)}</i>`)).join('')}</div><p class="jb-l">${v.got.length ? '<span class="on">On your profile</span>' : ''}${v.near.length ? '<span class="kin">Same skill set</span>' : ''}${v.other.length ? '<span class="far">Different skill set</span>' : ''}</p>` : ''}</div></div>
          <div class="jb-f"><button type="button" class="btn p s" ${a('openJob', url)}>${icon('out')}Open on Upwork</button><button type="button" class="btn g s" ${a('tryOn', x.id)}>${x.m.length ? 'Change filters' : 'Compare with filters'}</button><span class="grow">${x.ai ? 'Upwork hides some client details in the feed, like the hire rate.' : ''}</span><button type="button" class="tl" ${a(x.ai ? 'gone' : 'unjob', x.id)}>Take off this list</button></div></div>`;
      };
      return `<li data-k="${esc(x.id)}" class="is-${mood} ${open ? 'open' : ''}"><div class="jb-r"><button type="button" class="jb" aria-expanded="${open}" title="${open ? 'Close' : 'See why'}" ${a('why', x.id)}>${K.mini(v.score / 10, v.score)}
        <span class="jb-t"><b class="cut">${esc(x.job.title)}</b><span class="cut">${done.map((t) => `<em>${t}</em>`).join('')}${facts.join(' · ')}</span></span>
        <span class="jb-w">${says}</span>
        <span class="jb-o">${icon('down1', 2.4)}</span></button><button type="button" class="jb-u" aria-label="Open ${esc(x.job.title)} on Upwork" title="Open on Upwork" ${a('openJob', url)}>${icon('out')}</button></div>${open ? more() : ''}</li>`;
    };
    const others = () => (!own.length ? '' : `<section class="card jg is-own" data-k="group-own" aria-label="Other jobs you opened"><h2 class="jg-h"><i></i><b>Other jobs you opened</b><em>${own.length}</em><span class="cut">Opened one by one, so only your filters judge them</span></h2><ul>${own.slice(0, S.allJobs ? own.length : 3).map(item).join('')}</ul>${own.length > 3 ? `<button type="button" class="tl jl-all" ${a('allJobs')}>${S.allJobs ? 'Show fewer' : `Show ${own.length - 3} more`}</button>` : ''}</section>`);
    if (!mine.length) return start();
    /** One answer and its jobs. What to skip stays folded, unless there is nothing better. */
    const group = (k) => {
      const list = of(k), [mood, name, about] = GROUPS[k]; if (!list.length) return '';
      const fold = k === 'skip' && S.call === 'all' && !none, open = !fold || S.skips, most = none && S.call === 'all' && S.shown === 10 ? 5 : S.shown, head = `<i></i><b>${name}</b><em>${list.length}</em><span class="cut">${k === 'skip' && none ? 'The closest ones first' : about}</span>`;
      return `<section class="card jg is-${mood}" data-k="group-${k}" aria-label="${name}">${fold ? `<button type="button" class="jg-h" aria-expanded="${!!open}" ${a('skips')}>${head}${icon('down1', 2.4)}</button>` : `<h2 class="jg-h">${head}</h2>`}${open ? `<ul>${list.slice(0, most).map(item).join('')}</ul>${list.length > most ? `<button type="button" class="tl jl-all" ${a('moreJobs')}>Show ${Math.min(20, list.length - most)} more</button>` : ''}` : ''}</section>`;
    };
    // Which filter turned away the most jobs the AI liked: the one thing worth changing.
    const lost = of('lost'), by = {};
    for (const x of lost) for (const y of x.m) (by[y[0]] ??= [0, y[2]])[0]++;
    const [top, [times, limit] = []] = Object.entries(by).sort((x, y) => y[1][0] - x[1][0])[0] ?? [], jobsOf = (n) => `${n} job${n === 1 ? '' : 's'}`;
    const empty = none && all.length && S.call === 'all', lead = empty ? '<b>Nothing to apply to here, so you save your Connects.</b> ' : '';
    const stopped = `Your filters turned down ${jobsOf(lost.length)} worth a look${lead ? ':' : '.'}`, cause = `${esc(NAMES[top] ?? top)}${limit ? ` (${esc(limit)})` : ''} stopped ${times === lost.length ? (times === 1 ? 'it' : 'all of them') : `${times} of them`}.`;
    const tip = lost.length || empty ? `<div class="tip"><span class="tile">${icon(lost.length ? 'bell' : 'search')}</span><p class="grow">${lead}${!lost.length ? 'Try the next page, or search for the work you want.' : lead ? `${stopped} ${cause}` : `<b>${stopped}</b> ${cause}`}</p>${lost.length ? `<button type="button" class="btn g s" ${a('call', S.call === 'lost' ? 'all' : 'lost')}>${S.call === 'lost' ? 'Back to all' : lost.length === 1 ? 'Show it' : 'Show them'}</button><button type="button" class="tl" ${a('go', 'alerts')}>Change filters</button>` : ''}</div>` : '';
    const shown = S.call === 'all' ? ['apply', 'maybe', 'skip'] : [S.call], lists = shown.map(group).join('');
    /** One number that is also a filter. */
    const stat = (k, name, mood = '') => `<button type="button" class="${mood ? `is-${mood}` : ''}" aria-pressed="${S.call === k}" ${a('call', k)}>${name}<b>${k === 'all' ? all.length : n(k)}</b></button>`, n = (k) => of(k).length;
    return page(...head, `<section class="card sum" aria-label="Which jobs to show"><div class="sum-t"><div class="sum-n" role="group" aria-label="Which answer">${stat('all', 'All')}${stat('apply', 'Apply', 'ok')}${stat('maybe', 'Maybe', 'warn')}${stat('skip', 'Skip', 'bad')}</div>
        <div class="sum-s">${menu('when', 'clock', 'How far back', [['1', 'Last 24 hours'], ['7', 'Last 7 days'], ['30', 'Last 30 days']].map(([d, t]) => [d, t, mine.filter((x) => Date.now() - x.at < d * 86_400_000).length]), S.when)}${menu('sort', 'lines', 'Sort by', [['best', 'Best first'], ['new', 'Newest first'], ['few', 'Fewest proposals']], S.sort)}</div></div>
        <div class="sum-b" aria-hidden="true">${['apply', 'maybe', 'skip'].filter(n).map((k) => `<i class="is-${GROUPS[k][0]}" style="flex-grow:${n(k)}"></i>`).join('')}</div>${tip}</section>
      <div class="jobs">${lists || `<div class="card jg"><p class="jg-0">${S.call === 'apply' ? 'Nothing to apply to yet. Check a new page, or change a filter in Alerts.' : 'No jobs here. Try another answer or a longer time.'}</p></div>`}${S.call === 'all' ? others() : ''}</div>
      <footer class="end"><p>The AI reads the post, Snag adds the proposals, pay, age and client, and your filters in <button type="button" class="tl" ${a('go', 'alerts')}>Alerts</button> decide. The Match limit is not used for jobs from your feed. Last check ${since(last)}. Jobs stay for 30 days, only in this browser.</p></footer>`, go);
  };

  V.alerts = () => {
    const prefs = P(), last = compared(), j = S.cmp ? last : null, v = j?.values, parts = j && Snag.parts(v, j.audit?.profileFit);
    /** One filter on one line: its name, how it is set, the limit, what this job has, and its switch. */
    const row = (mood, name, middle, limit, seen, toggle = '') => `<div class="fr ${mood}"><b>${name}</b><div class="fr-m ${limit === null ? 'wide' : ''}">${middle}</div>${limit === null ? '' : `<span class="fr-l">${limit}</span>`}${j ? `<span class="fr-v" ${seen ? '' : 'title="Upwork does not show this for this job"'}>${seen || '–'}</span>` : ''}${toggle}</div>`;
    /** What they charge, from the lowest to the highest. */
    const mine = Snag.range(), pays = v?.wage ?? null, rate = !mine ? '' : row(prefs.off.wage ? 'off' : pays === null ? '' : pays < mine[0] ? 'bad' : 'ok', 'My hourly rate', K.span('range', 'My hourly rate', 5, 200, 5, mine, pays), `$${mine[0]}–$${mine[1]}${mine[1] >= 200 ? '+' : ''}`, pays !== null ? `$${Math.round(pays)}/hr` : v?.fixed ? 'Fixed price' : '', sw('off', !prefs.off.wage, 'My hourly rate', 'wage'));
    const slider = (...keys) => keys.map((k) => {
      const f = Snag.FILTERS.find((x) => x[0] === k), [, name, dir, min, max, step, says, reads] = f, lim = prefs.lim[k], off = !Snag.filterOn(f, prefs), has = v && v[k] !== null && v[k] !== undefined;
      return row(off ? 'off' : !has || (j.fed && ['score', 'skill'].includes(k)) ? '' : Snag.passes(f, v, prefs) ? 'ok' : 'bad', name, K.track(`lim.${k}`, `${name} limit`, min, max, step, lim, { dir, pin: has ? v[k] : null }), off ? 'Any' : `<small>${dir}</small> ${says(lim)}`, has ? esc(reads(v[k], v)) : k === 'hire' && v?.fresh ? 'New client' : '', sw('off', !off, name, k));
    }).join('');
    const ABOUT = { pay: 'Only clients Upwork can charge', past: 'Skip new clients, who have no history yet', open: 'Skip jobs that are already filled', tier: 'Job success, earnings and talent type', place: 'Skip jobs limited to other countries' };
    const check = (k) => { const [, name, no] = Snag.CHECKS.find((c) => c[0] === k), x = v?.[k]; return row(prefs.off[k] ? 'off' : x === true ? 'ok' : x === false ? 'bad' : '', name, `<p>${ABOUT[k]}</p>`, null, x === true ? 'Yes' : x === false ? no : '', sw('off', !prefs.off[k], name, k)); };
    const choice = ([k, name, all]) => { const no = prefs.not[k], x = v && all.find((o) => o[0] === v[k]); return row(!x ? '' : no.includes(x[0]) ? 'bad' : 'ok', name, `<div class="opts" role="group" aria-label="${name}">${all.map(([id, t, full = t]) => `<button type="button" role="checkbox" title="${full}" ${a(`not:${k}`, id)} aria-checked="${!no.includes(id)}"><i>${icon('check', 3.2)}</i>${esc(t)}</button>`).join('')}</div>`, null, x ? esc(x[1]) : ''); };
    /** The skipped countries that fit on the line, and the way to the rest. */
    const lands = () => {
      let room = innerWidth > 960 && innerWidth < 1090 ? 240 : 320, fit = 0;
      for (const c of prefs.away) { room -= c.length * 6.6 + 34; if (room < 0 && fit) break; fit++; }
      return `<div class="lands">${prefs.away.length ? `${prefs.away.slice(0, fit).map((c) => `<span class="chip r"><span class="cut">${esc(c)}</span><button type="button" aria-label="Stop skipping ${esc(c)}" ${a('land', c)}>${icon('x', 2.6)}</button></span>`).join('')}${prefs.away.length > fit ? `<button type="button" class="rest" aria-label="All ${prefs.away.length} countries" ${a('lands')}>+${prefs.away.length - fit}</button>` : ''}` : '<p>None, every country is fine</p>'}<button type="button" class="tl" aria-haspopup="dialog" ${a('lands')}>${prefs.away.length ? 'Change' : 'Choose'}</button></div>`;
    };
    const heavy = (k) => ({ Low: 0.5, High: 2 }[prefs.imp[k]] ?? 1), share = (k) => Math.round(100 * heavy(k) / Snag.PARTS.reduce((t, [x]) => t + heavy(x), 0));
    const group = (i, name, ...rows) => `<section class="card bx"><div class="bx-h"><i>${icon(i)}</i><h2>${name}</h2>${j ? '<span class="fr-l">You accept</span><span class="fr-v">This job</span>' : ''}</div>${rows.join('')}</section>`;
    /** Words in a box: each one can go, and typing adds the next. */
    const words = (k, hint, label, tone = '', list = '') => `<label class="tok">${prefs[k].map((w) => `<span class="chip ${tone}">${esc(w)}<button type="button" aria-label="Remove ${esc(w)}" ${a(`unword:${k}`, w)}>${icon('x', 2.6)}</button></span>`).join('')}<input data-i="${k}" maxlength="60" placeholder="${hint}" aria-label="${label}" ${list ? `list="${list}"` : ''} autocomplete="off"></label>`;
    return page('Only hear about jobs', 'worth your time.', 'Every job you check is held against this. It is free and stays in your browser.', `      <section class="card tool" aria-label="Filter settings"><h2>Filters<span>${Snag.filterCount(prefs)} on</span></h2>
        <div class="seg" role="group" aria-label="Filter preset">${[['Conservative', 'shield', 'Only the safest jobs'], ['Balanced', 'scale', 'A good middle for most people'], ['Aggressive', 'bolt', 'Almost every job'], ['Custom', 'gear', 'Your own limits. Moving a slider brings you here']].map(([t, i, tip]) => `<button type="button" title="${tip}" ${a('preset', t)} aria-pressed="${prefs.preset === t}">${icon(i)}${t}</button>`).join('')}</div>
        <div class="near" title="A job still passes when only this many sliders miss. Checks, kinds of job, countries and words always count."><span>Near misses</span>${seg('slack', [[0, 'None'], [1, '1'], [2, '2']], prefs.slack, 'Near misses allowed')}</div>
        ${last ? `<div class="try"><span>Try on a job</span><button type="button" class="sw" role="switch" aria-checked="${!!S.cmp}" aria-label="Try the filters on a job" ${a('cmp')}></button></div>` : '<p>Check a job on Upwork to try these on it.</p>'}
        ${j ? `<button type="button" class="tool-j" title="${esc(j.t)}. Click to see it in Jobs for you." ${a('toJob', j.id)}><i></i><small>The arrows show</small><span class="cut">${esc(j.t)}</span><em class="${j.says[0]}">${j.says[1]}</em>${icon('right')}</button>` : ''}</section>
      <div class="quad ${j ? '' : 'calm'}">${group('target', 'Your fit', rate, slider('score', 'skill'), check('tier'), check('place'))}
        ${group('work', 'The job', slider('age', 'fixed'), ...Snag.CHOICES.map(choice))}
        ${group('person', 'The client', slider('hire', 'rate', 'spent'), check('pay'), check('past'))}
        ${group('bars', 'Competition', slider('prop', 'int', 'inv', 'con'), check('open'))}</div>
      <div class="also n2"><section class="card bx">${top('ban', 'Countries and words', '')}<div class="wd"><b>Skip clients from</b>${lands()}</div><div class="wd"><b>Warn me about</b>${words('bad', 'Add words, press Enter', 'Words to avoid', 'r')}</div><div class="wd"><b>Point out</b>${words('want', 'Add words, press Enter', 'Words you want')}</div></section>
        <section class="card bx">${top('gauge', 'What matters most to you', Object.values(prefs.imp).some((x) => x !== 'Normal') ? `<button type="button" class="tl" ${a('imp0')}>Reset</button>` : '<span>Share of the match</span>')}<ul class="imp">${Snag.PARTS.map(([k, name]) => `<li><span>${name}</span>${parts ? `<i title="${esc(parts[k][2])}">${meter(parts[k][0], Snag.level(parts[k][0]))}</i>` : `<i class="part-of" title="${share(k)}% of the match">${meter(share(k) * 2)}<em>${share(k)}%</em></i>`}${seg(`imp:${k}`, ['Low', 'Normal', 'High'], prefs.imp[k] ?? 'Normal', `How much ${name.toLowerCase()} matters`)}</li>`).join('')}</ul></section>
</div>`);
  };

  // ── Letters ────────────────────────────────────────────────────────────
  V.letters = () => {
    const p = profile(), l = P().letter;
    if (!p) return page('Your letters.', 'Your way.', 'Set it once.', needProfile());
    const parts = Snag.sampleLetter(p, l), count = Snag.letterLength(parts.map((x) => x[2])), ready = Snag.linked(p), always = ready.filter((x) => x.use === 'Always').length, rate = p.facts.rate && Snag.rateOf(p.raw);
    const row = (name, middle, end = '') => `<div class="fr lr"><b>${name}</b>${middle}${end}</div>`;
    const price = { rate: rate ? `$${rate}/hr from your profile` : `<button type="button" class="tl" ${a('go', 'profile')}>Switched off in Profile</button>`, other: '', none: 'No price in the letter' }[l.price];
    /** A part of the example. One that just changed lights up for a moment, so it is clear what a choice does. */
    const part = ([k, name, text]) => {
      const was = S.seen[k], now = was?.[0] === text ? was : [text, !!was], [first, ...rest] = text.split('\n'), marked = (t) => esc(t).replace(/\[(.+?)\]/g, '<mark>$1</mark>');
      S.seen[k] = now;
      return `<li data-k="${esc(k + text)}" class="${now[1] ? 'lit' : ''}" ${text ? '' : 'hidden'}><small>${name}</small><p>${marked(first)}${rest.map((t) => `<span>${marked(t)}</span>`).join('')}</p></li>`;
    };
    const thumb = (x) => { const src = picture(D.covers[p.id]?.[x.name]); return `<span class="tn" title="${esc(Snag.shortName(x.name))}">${src ? `<img src="${src}" alt="">` : K.tile(x, p.pieces.indexOf(x))}</span>`; };
    // What was written so far, the newest first.
    const wrote = Object.entries(D.work).filter(([, w]) => w.job && w.letters?.vers.some((v) => !v.own)).map(([id, w]) => ({ id, job: w.job, at: w.letters.at ?? w.job.at, n: w.letters.vers.filter((v) => !v.own).length, text: w.letters.vers[w.letters.v].letter })).sort((x, y) => y.at - x.at);
    const written = (x) => {
      const open = S.read === x.id, lines = x.text.split(/\n+/).map((t) => t.trim()).filter(Boolean), start = lines.find((t, i) => i > 0 || t.split(' ').length > 4) ?? '';
      return `<li data-k="${esc(x.id)}" class="is-pri ${open ? 'open' : ''}"><div class="jb-r"><button type="button" class="jb wr" aria-expanded="${open}" title="${open ? 'Close' : 'Read it'}" ${a('read', x.id)}><i class="wr-i">${icon('mail')}</i><span class="jb-t"><b class="cut">${esc(x.job.title)}</b><span class="cut">${esc(start)}</span></span><span class="wr-n">${Snag.countWords(x.text)} words${x.n > 1 ? ` · ${x.n} versions` : ''}<br>${since(x.at)}</span><span class="jb-o">${icon('down1', 2.4)}</span></button><button type="button" class="jb-u" aria-label="Copy the letter for ${esc(x.job.title)}" title="Copy" ${a('copy', x.text)}>${icon('copy')}</button><button type="button" class="jb-u" aria-label="Open ${esc(x.job.title)} on Upwork" title="Open the job on Upwork" ${a('openJob', x.job.url ?? `https://www.upwork.com/jobs/${x.id}`)}>${icon('out')}</button></div>${open ? `<div class="wr-t">${esc(x.text)}</div>` : ''}</li>`;
    };
    return page('Your letters,', 'your way.', 'Every letter starts from these choices. You can still change them for a single job.', `<div class="lw"><div class="lw-c">
        <section class="card bx">${top('gear', 'How it reads', '')}${row('Tone', seg('tone', K.TONES, l.tone, 'Tone'))}
          ${row('Price', `<div class="lr-p">${seg('price', [['rate', 'My rate'], ['other', 'My own words'], ['none', 'Leave out']], l.price, 'Price')}${l.price === 'other' ? `<input class="inp" data-i="letter.priceText" value="${esc(l.priceText)}" maxlength="120" placeholder="For example $2,400 fixed" aria-label="Your price">` : `<span>${price}</span>`}</div>`)}
          ${row('My week', K.track('letter.week', 'Hours you work in a week', 5, 60, 5, l.week), `<span class="lr-v"><b>${l.week}</b> hours<small>Used for timelines</small></span>`)}</section>
        <section class="card bx">${top('chat', 'How it ends', '')}${row('Last line', K.ending(l))}${row('Weekly updates', '<p>Only if you will really send them</p>', sw('part', l.weekly, 'Weekly updates', 'weekly'))}
          ${row('Your own line', `<input class="inp" data-i="letter.always" value="${esc(l.always)}" maxlength="140" placeholder="For example: I work in your time zone" aria-label="Your own line, for every letter">`)}</section>
        <section class="card pf-l"><div class="ths">${ready.slice(0, 5).map(thumb).join('') || `<span class="tn none">${icon('work')}</span>`}</div><div class="grow"><b>${ready.length ? `${ready.length} project${ready.length === 1 ? '' : 's'} ready as proof` : 'No project to show yet'}</b><span>${!ready.length ? 'Letters are stronger when they show your work.' : always ? `${always} in every letter, the rest when ${ready.length - always === 1 ? 'it fits' : 'they fit'}` : 'Snag picks the ones that fit the job'}</span></div><button type="button" class="btn g s" ${a('go', 'profile')}>${ready.length ? 'Choose' : 'Add one'}</button></section>
        <section class="card bx">${top('shield', 'Every letter keeps to this', '')}<ul class="lc">${['600 to 900 characters', 'Opens with their problem', 'One project as proof', 'No AI phrases', 'Short paragraphs, plain text', 'Missing facts are pointed out'].map((x) => `<li>${icon('check', 3)}${x}</li>`).join('')}</ul></section></div>
      <section class="card lx" aria-label="Example letter"><div class="lx-h"><svg class="orb" viewBox="0 0 64 64" aria-hidden="true">${K.LOGO}</svg><b class="grow">Example letter</b><span><b>${count}</b> characters</span></div><ol>${parts.map(part).join('')}</ol><div class="lx-f"><span><mark>Marked</mark> comes from your profile</span><span>Real letters are written for each job</span></div></section></div>
      ${wrote.length ? `<div class="bar"><h2>Letters you wrote <span>${wrote.length}</span></h2><p>Kept only in this browser. Click one to read it again.</p></div><section class="card jg" aria-label="Letters you wrote"><ul>${wrote.slice(0, S.allWrote ? wrote.length : 4).map(written).join('')}</ul>${wrote.length > 4 ? `<button type="button" class="tl jl-all" ${a('allWrote')}>${S.allWrote ? 'Show fewer' : `Show ${wrote.length - 4} more`}</button>` : ''}</section>` : ''}
      <footer class="end"><p>Snag AI is told never to claim work that is not on your profile. Read every letter before you send it.</p></footer>`);
  };

  // ── Profile audit ──────────────────────────────────────────────────────
  const level = (n) => (n >= 7.5 ? 'ok' : n >= 5.5 ? 'warn' : 'bad'), saved = () => D.audits[profile()?.id];
  const one = (n) => (Math.round(n * 10) / 10).toFixed(1);
  /** The sections in the order to work on them: what only needs a paste first, and within that what counts most. */
  const plan = (p, { audit, done }) => {
    const gain = (s) => Math.max(0, 9 - s.score) * Snag.weightOf(s, p.type), order = (list) => [...list].sort((x, y) => gain(y) - gain(x));
    const open = audit.sections.filter((s) => !done[s.id] && !s.early && level(s.score) !== 'ok'), quick = open.filter((s) => Snag.QUICK.includes(s.id));
    return { gain, quick: order(quick), later: order(open.filter((s) => !quick.includes(s))), good: order(audit.sections.filter((s) => !done[s.id] && !s.early && !open.includes(s))), early: audit.sections.filter((s) => s.early && !done[s.id]), fixed: audit.sections.filter((s) => done[s.id]) };
  };
  const nextUp = (p, kept) => { const { quick, later } = plan(p, kept); return quick[0] ?? later[0]; };
  /** The fix as pieces: what to do, and each text to paste, with what the person made of it. */
  const pieces = (kept, s) => Snag.fixParts(s.fix, s.id).map((x, i) => (x.paste ? { ...x, key: `${s.id}:${i}`, text: kept.edits?.[`${s.id}:${i}`] ?? x.paste } : x));
  V.audits = () => {
    const p = profile(), kept = saved(), aim = P().aim, head = ['Fix the profile', 'clients actually read.'], left = D.credits ?? 0;
    if (!p) return page(...head, 'A score and a ready fix for every section.', needProfile());
    const r = p.raw, agency = p.type === 'agency', now = Snag.rateOf(r), goal = Snag.aimRate(p), old = Date.now() - p.savedAt > 14 * 86_400_000, names = Snag.SECTIONS[agency ? 'agency' : 'freelancer'];
    const initials = esc((r.name || '?').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase()), face = p.photo ? `<img src="${esc(p.photo)}" alt="" referrerpolicy="no-referrer">` : `<span class="ava">${initials}</span>`;
    const run = (look, words) => (!D.user ? `<button type="button" class="btn ${look} s" ${a('site', 'sign-in.html')}>Sign in to audit</button>` : left < 10 ? `<button type="button" class="btn ${look} s" title="An audit uses 10 credits and you have ${left}" ${a('go', 'credits')}>Get credits to audit</button>` : `<button type="button" class="btn ${look} s" ${a('audit')} ${S.busy ? 'disabled' : ''}>${words} · 10 credits</button>`);
    const synced = `<div class="au-s"><span>Synced ${ago(p.savedAt)}</span><button type="button" class="btn g s" title="Opens your profile on Upwork, where you press Sync" ${a('sync')}>${icon('sync')}Sync</button>${kept && !S.busy ? `<button type="button" class="btn g s" ${a('pdf')}>${icon('down')}PDF</button>` : ''}</div>`;
    const note = S.problem ? `<div class="note bad au-n">${mark('bad')}<div>${S.problem}</div></div>` : old ? `<div class="note au-n">${mark('warn')}<div>Your profile was synced ${ago(p.savedAt)}. Sync it first, so the audit sees your latest changes.</div></div>` : '';

    if (S.busy) return page(...head, 'You can leave this page open and do something else.', `<section class="card au-b" aria-live="polite">${ring(70, 104, '<img src="../icons/logo.svg" width="40" height="40" alt="">', '')}<div><h2>Reading ${esc(r.name)}'s profile</h2><p>About 45 seconds. Every section gets a score, the reasons behind it, and a fix you can paste.</p><ul class="au-c">${names.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></div></section>`);

    // What can be seen without the AI: free, at once, and only about what the last sync read.
    const basics = Snag.basics(p), fine = basics.filter((x) => x[1]).length;
    const check = `<section class="card bx au-k">${top('check', 'Free check', `<span>${fine} of ${basics.length} in place</span>`)}<ul>${[...basics].sort((x, y) => x[1] - y[1]).map(([name, ok, says]) => `<li>${mark(ok ? 'ok' : 'warn').replace('<svg', `<svg class="is-${ok ? 'ok' : 'warn'}"`)}<b>${name}</b><span class="cut" title="${esc(says)}">${esc(says)}</span></li>`).join('')}</ul></section>`;

    // The title and the first lines are all that shows in search.
    const secs = kept?.audit.sections ?? [], fixOf = (...ids) => { const s = secs.find((x) => ids.includes(x.id)); return s?.fix ? pieces(kept, s).find((x) => x.paste)?.text : ''; };
    const better = { title: fixOf('title', 'summary'), bio: fixOf('bio', 'description') }, canSwap = !!(better.title || better.bio), swap = canSwap && S.after;
    const title = (swap && better.title) || r.title || r.summary || '', bio = ((swap && better.bio) || r.bio || r.description || '').replace(/\s+/g, ' ').trim(), jss = String(r.jss ?? r.jobSuccessScore ?? '').replace('%', '');
    const seen = [now && `$${now}/hr`, jss && `${esc(jss)}% job success`, r.tier && esc(r.tier), r.country && esc(r.country)].filter(Boolean);
    const first = `<section class="card bx au-v">${top('search', 'What a client sees first', canSwap ? seg('after', [['now', 'Now'], ['fix', 'With the fixes']], S.after ? 'fix' : 'now', 'Which version to show') : '<span>Before they open your profile</span>')}<div class="au-p" data-k="v${+!!swap}"><div class="au-p1">${face}<div class="grow"><b>${esc(r.name)}</b><h3>${title ? `${esc(title.slice(0, agency ? 200 : 70))}${!agency && title.length > 70 ? `<s title="Upwork cuts a title at 70 characters">${esc(title.slice(70))}</s>` : ''}` : 'No title yet'}</h3></div></div>${seen.length ? `<p class="au-f">${seen.map((x) => `<span>${x}</span>`).join('')}</p>` : ''}<p class="au-o">${bio ? `${esc(bio.length > 250 ? bio.slice(0, 250).replace(/[\s.,;:]+$/, '') : bio)}${bio.length > 250 ? '<span>… more</span>' : ''}` : 'No overview yet'}</p></div><small>Search shows only about the first 250 characters of your ${agency ? 'description' : 'overview'}.</small></section>`;

    const picks = p.fields.slice(0, 3), aims = `<div class="fr lr"><b>Work you want</b><input class="inp" data-i="aim.field" maxlength="80" value="${esc(aim.field)}" placeholder="For example mobile apps" aria-label="Work you want more of"></div>${picks.length ? `<div class="au-q">${picks.map((x) => `<button type="button" class="chip" ${a('aimAt', x)} aria-pressed="${aim.field === x}">${esc(x)}</button>`).join('')}</div>` : ''}`;
    const wish = `<div class="fr lr ok"><b>Rate you want</b>${K.track('aim.rate', 'Rate you want', 5, Math.max(150, Math.ceil((now ?? 0) * 2)), 1, goal, { pin: now })}<span class="lr-v"><b>$${goal}/hr</b>${now ? `<small>now $${now}</small>` : ''}</span></div>`;

    if (!kept) return page(...head, 'A score and a ready fix for every section.', `${note}<section class="card au-h"><div class="au-h1"><i class="ck-i">${icon('gauge')}</i><div class="grow"><h2>See your profile the way a client does</h2><p>The AI scores ${names.length} sections, from your ${agency ? 'tagline' : 'title'} to your ${agency ? 'team' : 'rate'}, and writes the text to paste for each one that needs it.</p></div>${run('p', 'Audit my profile')}</div><div class="au-2 au-t"><div>${aims}</div><div>${wish}<p>Both are optional. Every fix points this way.</p></div></div></section>
      <div class="lw au-l au-1">${check}${first}</div>`, synced);

    const { audit, done } = kept, { gain, quick, later, good, early, fixed } = plan(p, kept), x = secs.find((s) => s.id === S.section) ?? quick[0] ?? later[0] ?? secs[0], score = Snag.auditScore(kept, p.type), of = (s) => level(Snag.sectionScore(s, done));
    const changed = Snag.changedSince(p, kept), reach = quick.length ? Snag.auditScore({ audit, done: { ...done, ...Object.fromEntries(quick.map((s) => [s.id, true])) } }, p.type) : 0, times = kept.history ?? [];
    const base = audit.basis, who = base && `${{ new: 'New on Upwork', early: 'First jobs done', established: 'Established' }[base.stage]}${base.finished ? `, ${base.finished} finished job${base.finished === 1 ? '' : 's'}${base.first ? ` since ${base.first.slice(0, 4)}` : ''}` : ''}${base.joined ? `, joined ${base.joined.slice(0, 4)}` : ''}`;
    const word = Snag.standing(score), before = kept.before === null || kept.before === undefined ? '' : `<span class="${audit.overallScore >= kept.before ? 'up' : 'dn'}">${one(kept.before)} last time</span>`;
    const line = times.length > 1 ? (() => { const t = times.slice(-8), all = t.map((h) => h.score), low = Math.min(...all), span = Math.max(1.5, Math.max(...all) - low), at = (h, i) => [4 + (i * 92) / (t.length - 1), 25 - ((h.score - low) / span) * 20]; return `<svg class="au-g" viewBox="0 0 100 30" role="img" aria-label="Scores so far: ${t.map((h) => one(h.score)).join(', ')}"><path d="M${t.map((h, i) => at(h, i).join(' ')).join('L')}"/>${t.map((h, i) => `<circle cx="${at(h, i)[0]}" cy="${at(h, i)[1]}" r="2.6"><title>${one(h.score)} on ${day(h.at)}</title></circle>`).join('')}</svg>`; })() : '';
    const sum = `<section class="card au-h"><div class="au-h1">${ring(score * 10, 92, one(score), '', fixed.length ? 'estimate' : 'of 10')}<div class="grow"><h2>${esc(audit.headline)}</h2><p><span class="badge ${level(score)}">${word}</span>${who ? `<span title="You are measured against this stage, not against everyone">Judged as: <b>${esc(who)}</b></span>` : ''}${before}${reach > score ? `<span title="If each quick win reaches 9 of 10">Quick wins take it to about <b>${one(reach)}</b></span>` : ''}${fixed.length ? '<span>Audit again to see your real score</span>' : ''}</p></div>${line}${run('g', 'Audit again')}</div></section>`;
    const row = (s) => { const g = gain(s); return `<li data-k="r-${s.id}"><button type="button" class="au-r is-${of(s)}" ${a('section', s.id)} aria-pressed="${s === x}">${s.early ? mini(0, '–') : mini(Snag.sectionScore(s, done))}<span class="grow"><b class="cut">${esc(s.label)}</b><span class="cut">${done[s.id] ? 'Fixed by you' : changed.includes(s.id) ? '<em>Changed since the audit</em>' : esc(s.short)}</span></span>${!done[s.id] && g >= 0.05 ? `<i title="What a 9 here adds to your score">+${one(g)}</i>` : ''}</button></li>`; };
    const group = (name, about, list) => (list.length ? `<section data-k="g-${name}"><h3>${name}<em>${list.length}</em><span>${about}</span></h3><ul>${list.map(row).join('')}</ul></section>` : '');
    const all = [...quick, ...later, ...good, ...early, ...fixed], turn = (n) => all[(all.indexOf(x) + n + all.length) % all.length].id, parts = x.fix ? pieces(kept, x) : [];
    const part = (y) => (!y.paste ? `<p class="au-y">${icon('arrow')}<span>${esc(y.say)}</span></p>` : `<div class="au-x" data-k="x-${y.key}-${S.redo}"><textarea data-i="fix:${y.key}" rows="1" aria-label="Text for ${esc(x.label)}, change it as you like">${esc(y.text)}</textarea><div><span class="${x.id === 'title' && y.text.length > 70 ? 'over' : ''}">${y.text.length}${x.id === 'title' ? ' of 70' : ''} characters</span>${y.text !== y.paste ? `<button type="button" class="tl" ${a('unfix', y.key)}>${icon('undo')}Undo my changes</button>` : ''}<button type="button" class="btn g s" ${a('copyFix', y.key)}>${icon('copy')}Copy</button></div></div>`);
    const detail = `<section class="card au-d" aria-label="${esc(x.label)}"><header class="is-${of(x)}">${x.early ? mini(0, '–') : mini(Snag.sectionScore(x, done))}<div class="grow"><h2>${esc(x.label)}</h2><p>${x.early ? "Too early to judge, so it isn't counted" : `${Math.round(Snag.weightOf(x, p.type) * 100)}% of your score`}${!done[x.id] && gain(x) >= 0.05 ? `, up to <b>+${one(gain(x))}</b> here` : ''}</p></div><button type="button" class="xb" aria-label="Previous section" ${a('section', turn(-1))}>${icon('left')}</button><button type="button" class="xb" aria-label="Next section" ${a('section', turn(1))}>${icon('right')}</button></header>
      <div class="au-e" data-k="d-${x.id}">${!done[x.id] && changed.includes(x.id) ? `<p class="au-z">${mark('ok')}<span>You changed this on Upwork after the audit. If it is done, mark it as fixed.</span></p>` : ''}${x.now ? `<h3>${changed.includes(x.id) ? 'When it was audited' : 'On your profile now'}</h3><blockquote>${esc(x.now)}</blockquote>` : ''}<h3>${x.early || level(x.score) === 'ok' ? 'What we found' : 'What holds it back'}</h3><p>${esc(x.finding)}</p>${x.proof?.length ? `<h3>How we know<small>Checked by code, not by the AI</small></h3><ul class="au-j">${x.proof.map((y) => `<li>${y.mood === 'info' ? `<i class="dot"></i>` : ic(y.mood)}<span>${esc(y.text)}${y.by && /^https:\/\//.test(y.url ?? '') ? ` <button type="button" class="tl" title="Opens the source" ${a('openJob', y.url)}>${y.by === 'Upwork' ? 'Upwork says' : esc(y.by)}${icon('out')}</button>` : ''}</span></li>`).join('')}</ul>` : ''}${parts.length ? `<h3>${parts.some((y) => y.paste) ? 'Use this instead' : 'What to do'}${parts.some((y) => y.paste) ? '<small>Change the words if you like, then copy</small>' : ''}</h3>${parts.map(part).join('')}` : ''}</div>
      <footer>${x.fix ? `<button type="button" class="btn ${done[x.id] ? 'g' : 'p'} s" ${a('done', x.id)}>${icon(done[x.id] ? 'undo' : 'check', 2.4)}${done[x.id] ? 'Not done yet' : 'I fixed this'}</button>` : ''}<button type="button" class="btn g s" ${a('openJob', p.url)}>${icon('out')}Open my profile</button></footer></section>`;
    const wins = `<section class="card bx au-w">${top('star', 'What already works', '')}<ul>${audit.topWins.map((w) => `<li>${ic('ok')}<span>${esc(w)}</span></li>`).join('')}${audit.rateInsight ? `<li class="au-i"><i>${icon('dollar')}</i><span><b>Your rate</b>${esc(audit.rateInsight)}</span></li>` : ''}</ul></section>`;
    return page(...head, `${esc(r.name)}, checked ${ago(kept.at)}. ${fixed.length ? `${fixed.length} of ${secs.length} fixed.` : `${quick.length + later.length} of ${secs.length} sections to work on.`}`, `${note}${sum}
      <div class="au-m"><nav class="card au-a" aria-label="Sections">${group('Quick wins', 'Just paste', quick)}${group('Takes longer', 'Worth planning', later)}${group('Already good', '', good)}${group('Too early to judge', 'Not counted', early)}${group('Fixed', '', fixed)}</nav>${detail}</div>
      <div class="lw au-l"><div class="lw-c">${first}<section class="card bx au-t">${top('target', 'Aim the next audit', '<span>Points every fix this way</span>')}${aims}${wish}</section></div><div class="lw-c">${wins}${check}</div></div>
      <footer class="end"><p>${audit.basis ? 'Upwork keeps its exact ranking formula secret. This audit uses what Upwork has confirmed, what your profile shows, and our own advice, and tells you which is which.' : 'This audit is from an older version. Sync your profile and audit again for the stricter one, with the reasons behind every score.'}</p></footer>`, synced);
  };
  /** The same audit on paper. Shown only when printing. */
  function paper() {
    const p = profile(), kept = saved();
    if (!kept) return '';
    const { audit, done } = kept;
    return `<div class="paper"><div class="row sb"><div class="brand"><img class="lg" src="../icons/logo.svg" alt="">Snag AI</div><span>${day(kept.at)}</span></div><h1 style="margin:26px 0 4px;font-size:30px;letter-spacing:-.03em">${esc(p.raw.name)}: ${one(audit.overallScore)} out of 10</h1><p style="margin-bottom:16px;font-size:15px">${esc(audit.headline)}</p>
      ${audit.topWins.length ? `<article><b style="font-size:16px">What already works</b>${audit.topWins.map((w) => `<p style="margin:4px 0">${esc(w)}</p>`).join('')}</article>` : ''}${audit.topFixes?.length ? `<article><b style="font-size:16px">Do these first</b>${audit.topFixes.map((f, i) => `<p style="margin:4px 0">${i + 1}. ${esc(f.action)}</p>`).join('')}</article>` : ''}
      ${audit.sections.map((s) => `<article><div class="row sb"><b style="font-size:16px">${esc(s.label)}${done[s.id] ? ' (fixed)' : ''}</b><b>${s.score} / 10</b></div><p style="margin:6px 0">${esc(s.finding)}</p>${s.fix ? pieces(kept, s).map((x) => (x.paste ? `<div class="now"><span style="white-space:pre-line">${esc(x.text)}</span></div>` : `<p style="margin:8px 0">${esc(x.say)}</p>`)).join('') : ''}</article>`).join('')}${audit.rateInsight ? `<article><b style="font-size:16px">Your rate</b><p style="margin:4px 0">${esc(audit.rateInsight)}</p></article>` : ''}</div>`;
  }

  // ── Credits ────────────────────────────────────────────────────────────
  const KIND = { letter: 'Cover letter', job: 'Job audit', feed: 'Jobs for you', profile: 'Profile audit', back: 'Given back', bought: 'Credits bought', refund: 'Refund', welcome: 'Free credits to start' };
  V.credits = () => {
    const left = D.credits ?? 0, u = { letter: 0, job: 0, feed: 0, profile: 0, ...S.used }, most = Math.max(1, ...Object.values(u));
    return page('Buy once.', 'Use them on anything.', 'They never expire, and there is no subscription.', `<div class="plans">${Snag.PACKS.map((p) => `<div class="card plan ${p.popular ? 'pro' : ''}"><div class="pl-t"><div class="nm">${p.credits.toLocaleString('en-US')} credits${p.popular ? '<em>Popular</em>' : ''}</div><div class="pr">$${p.price}</div></div><div class="pl-b">${meter(p.credits / 25)}<p>${p.for}<br>${((p.price / p.credits) * 100).toFixed(1)}¢ a credit, plus tax where it applies</p><button type="button" class="btn ${p.popular ? 'p' : 'g'}" ${a('buy', p.id)}>Buy</button></div></div>`).join('')}</div>
      ${D.user ? `<div class="g2" style="grid-template-columns:330px minmax(0,1fr);margin-top:30px"><div class="card" style="overflow:hidden"><div class="pad" style="background:linear-gradient(160deg,var(--soft),var(--glow1))"><div class="mut">Credits left</div><div style="margin:8px 0 10px;font-size:58px;font-weight:600;line-height:1;letter-spacing:-.05em;font-variant-numeric:tabular-nums">${left.toLocaleString('en-US')}</div><div class="mut">${left} letter${left === 1 ? '' : 's'} or job audits${left >= 10 ? `, or ${Math.floor(left / 10)} profile audit${left < 20 ? '' : 's'}` : ''}</div></div><div style="padding:6px 22px 14px"><div class="fl plain"><div class="fl-top"><span>Tell me at</span><b>${P().low ? `${P().low} left` : 'never'}</b></div>${K.track('low', 'Tell me when this many credits are left', 0, 100, 5, P().low)}</div></div></div>
      <div class="card"><div class="hd"><div class="h3">Where they went</div><span class="mut" style="font-size:13px">Last 30 days</span></div><div style="padding:8px 20px 16px">${[['pen', 'Cover letters', u.letter], ['spark', 'Jobs for you', u.feed], ['search', 'Job audits', u.job], ['gauge', 'Profile audits', u.profile]].map((x) => `<div class="set" style="border:0"><span class="tile">${icon(x[0])}</span><div class="grow"><div class="row sb" style="margin-bottom:7px"><b>${x[1]}</b><b>${x[2]} credit${x[2] === 1 ? '' : 's'}</b></div>${meter((x[2] / most) * 100)}</div></div>`).join('')}</div>${S.history.length ? `<div style="padding:4px 20px 12px;border-top:1px solid var(--ln2)">${S.history.slice(0, 6).map((h) => set(KIND[h.kind] ?? h.kind, day(h.at), `<b style="${h.amount > 0 ? 'color:var(--okT)' : ''}">${h.amount > 0 ? '+' : ''}${h.amount}</b>`)).join('')}</div>` : ''}<div class="ft">When a letter or an audit fails, its credits are given back.</div></div></div>` : `<div style="margin-top:30px">${empty('Sign in to see your credits.', 'New accounts get 2 free credits to try it out.', `<button type="button" class="btn p" ${a('site', 'sign-in.html')}>Sign in</button> <button type="button" class="btn g" ${a('site', 'sign-up.html')}>Create an account</button>`)}</div>`}`);
  };

  // ── Settings ───────────────────────────────────────────────────────────
  V.settings = () => {
    const { on } = P();
    return page('Make it', 'yours.', 'Changes save by themselves.', `<div class="g2" style="grid-template-columns:minmax(0,1fr) minmax(0,1fr)"><div class="st"><div class="card pad"><div class="lbl" style="margin-bottom:12px">Look</div><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px">${[['light', 'Light', '#E9E7FF', '#fff', '#101828'], ['dark', 'Dark', '#0F111C', '#22253B', '#F3F4FC'], ['auto', 'Same as computer', '#8E8FB4', '#fff', '#101828']].map((t) => `<button type="button" class="th" ${a('look', t[0])} aria-pressed="${P().look === t[0]}"><svg viewBox="0 0 120 72" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="120" height="72" fill="${t[2]}"/><rect x="16" y="12" width="88" height="70" rx="8" fill="${t[3]}"/><circle cx="34" cy="34" r="9" fill="none" stroke="#5B5BF7" stroke-width="4" stroke-dasharray="44 60"/><rect x="50" y="26" width="38" height="6" rx="3" fill="${t[4]}"/><rect x="50" y="37" width="26" height="5" rx="2.500" fill="${t[4]}" opacity=".35"/><rect x="26" y="52" width="68" height="11" rx="4" fill="#5B5BF7"/></svg>${t[1]}</button>`).join('')}</div></div>
      <div class="card"><div class="hd"><div class="h3">Your account</div>${D.user ? `<button type="button" class="btn g s" ${a('site', 'account.html')}>Manage</button>` : `<button type="button" class="btn p s" ${a('site', 'sign-in.html')}>Sign in</button>`}</div><div style="padding:4px 20px 8px">${D.user ? set(D.user.email, 'The same sign-in as snagai.pro', ic('ok')) : set('Not signed in', 'Letters and audits need an account', ic('warn'))}${set('Forget my jobs', 'Jobs for you, the jobs you checked, and their audits and letters', `<button type="button" class="btn g s" ${a('forget')}>Clear</button>`)}${set('Help', 'Questions, answers and support', `<button type="button" class="btn g s" ${a('site', '#faq')}>Open</button>`)}${set('Privacy policy and terms', '', `<span class="row"><button type="button" class="tl" ${a('site', 'privacy.html')}>Privacy</button><button type="button" class="tl" ${a('site', 'terms.html')}>Terms</button></span>`)}</div></div></div>
      <div class="card"><div class="hd"><div class="h3">On Upwork</div></div><div style="padding:4px 20px 14px">${set('Ask before writing for a filled job', 'Saves your credits and connects', sw('on', on.skip, 'Ask before writing for a filled job', 'skip'))}<div class="set" style="display:block"><b>Which side</b><div style="margin-top:9px">${seg('side', ['Left', 'Right'], P().side, 'Which side')}</div></div></div></div></div>`);
  };

  // ── What the buttons do ────────────────────────────────────────────────
  const keep = K.keepPrefs, field = (name) => root.querySelector(`[data-i="${name}"]`), link = (s) => { const t = s.trim(), u = /^https?:\/\//i.test(t) ? t : `https://${t}`; try { return new URL(u).hostname.includes('.') ? u : ''; } catch { return ''; } };
  const word = (k) => () => { const box = field(k), w = box.value.trim(); if (w && !P()[k].some((x) => x.toLowerCase() === w.toLowerCase())) P()[k] = [...P()[k], w]; box.value = ''; keep(); };
  async function account() {
    await Snag.whoAmI();
    if (D.user) { const { history, used } = await Snag.api('/credits'); Object.assign(S, { history: history ?? [], used }); }
    await Snag.save('user', 'credits');
    draw();
  }
  const actions = {
    ...K.choices,
    go: (v) => { location.hash = v; }, site: (v) => Snag.open('site', v), copy: (t) => navigator.clipboard.writeText(t).then(() => toast('Copied.')),
    openUrl: async (_, __, el) => {
      const box = el.dataset.i ? el : el.parentElement.querySelector('input'), at = Snag.profileId(link(box.value));
      if (!at) return toast('Paste the link to your Upwork profile, like upwork.com/freelancers/~...');
      D.pending = at; S.more = false; await Snag.save('pending'); box.value = ''; window.open(at.url, '_blank');
    },
    // Upwork opens and the profile is read there at once: pressing Sync is the yes for it.
    sync: async () => { const p = profile(); D.pending = { id: p.id, type: p.type, url: p.url, go: Date.now() }; await Snag.save('pending'); window.open(p.url, '_blank'); setTimeout(() => draw(), 46_000); },
    more: () => { S.more = !S.more; }, rev: (step) => { S.rev += +step; },
    say: async (key) => { const p = profile(), off = p.hide ?? []; p.hide = off.includes(key) ? off.filter((x) => x !== key) : [...off, key]; await Snag.save('profiles'); },
    skip: async (key) => { const p = profile(); p.skip = [...(p.skip ?? []), key]; await Snag.save('profiles'); },
    fix: (name) => { S.editing = name; setTimeout(() => { const box = root.querySelector('.pj-l input'); box?.closest('.pj').scrollIntoView({ block: 'center', behavior: 'smooth' }); box?.focus({ preventScroll: true }); }, 60); },
    fixes: (id) => { S.section = id || null; location.hash = 'audits'; },
    active: async (id) => { D.active = id; S.editing = null; S.rev = 0; await Snag.save('active'); }, fact: async (k) => { const { facts } = profile(); facts[k] = !facts[k]; await Snag.save('profiles'); },
    use: async (v, name) => { profile().pieces.find((x) => x.name === name).use = v; await Snag.save('profiles'); }, edit: (n) => { S.editing = S.editing === n ? null : n; },
    link: async (n, _, el) => { const name = n ?? el.dataset.name, box = el.closest('.row').querySelector('input'), url = link(box.value); if (!url) return toast('That is not a link yet. It looks like https://...'); Object.assign(profile().pieces.find((x) => x.name === name), { url, mine: true }); S.editing = null; await Snag.save('profiles'); toast('Saved. Letters can use it now.'); },
    adding: () => { S.adding = !S.adding; }, add: async () => {
      const name = field('newName').value.trim(), url = link(field('newUrl').value), about = field('newAbout').value.trim(), p = profile();
      if (!name || !url) return toast('Give it a name and a link.');
      if (p.pieces.some((x) => x.name.toLowerCase() === name.toLowerCase())) return toast('You already have a project with that name.');
      p.pieces = [{ name, url, about, skills: [], role: '', mine: true, added: true, use: 'Auto' }, ...p.pieces]; S.adding = false; await Snag.save('profiles');
    },
    fields: () => openWindow('fields'), lands: () => openWindow('lands'),
    group: (g) => { S.group = g; S.find = root.querySelector('.ct-s input').value = ''; },
    field: async (f) => {
      const p = profile(), has = p.fields.includes(f);
      if (!has && p.fields.length >= Snag.MOST_CATEGORIES) return;
      p.fields = has ? p.fields.filter((x) => x !== f) : [...p.fields, f];
      p.picked = [...p.fields].sort().join('|') !== [...(p.raw.categories ?? [])].sort().join('|'); // a sync leaves someone's own choice alone
      await Snag.save('profiles');
    },
    fieldsBack: async () => { const p = profile(); p.fields = [...p.raw.categories]; p.picked = false; await Snag.save('profiles'); },
    remove: async () => { const p = profile(); if (!confirm(`Remove ${p.raw.name} from Snag AI? Nothing changes on Upwork.`)) return; D.profiles = D.profiles.filter((x) => x.id !== p.id); delete D.audits[p.id]; delete D.covers[p.id]; D.active = D.profiles[0]?.id ?? null; await Snag.save('profiles', 'audits', 'covers', 'active'); },
    cmp: () => { S.cmp = !S.cmp; },
    // Switching on a slider that was at "any" gives it a sensible limit.
    off: (k) => { const f = Snag.FILTERS.find((x) => x[0] === k), on = f ? Snag.filterOn(f, P()) : !P().off[k]; P().off[k] = on; if (!on && f && !Snag.filterOn(f, P())) K.typed(`lim.${k}`, Snag.PRESETS.Balanced[k] < f[4] ? Snag.PRESETS.Balanced[k] : f[4] - f[5]); keep(); },
    tryOn: (id) => { S.cmp = true; S.job = id; location.hash = 'alerts'; }, allJobs: () => { S.allJobs = !S.allJobs; },
    // From Alerts back to the job, wherever it is in the list.
    toJob: (id) => { Object.assign(S, { why: id, call: 'all', when: '30', shown: 200, skips: true, allJobs: true }); location.hash = 'jobs'; setTimeout(() => root.querySelector(`li[data-k="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'center' }), 60); },
    unjob: async (id) => { D.jobs = D.jobs.filter((x) => x.id !== id); await Snag.save('jobs'); }, // its audit and letters stay
     bad: word('bad'), want: word('want'),
    land: (c) => { P().away = P().away.includes(c) ? P().away.filter((x) => x !== c) : [...P().away, c]; keep(); },
    region: (g) => { const all = Snag.REGIONS[g], left = P().away.filter((c) => !all.includes(c)); P().away = all.every((c) => P().away.includes(c)) ? left : [...left, ...all]; keep(); },
    not: (id, k) => { const no = P().not[k], next = no.includes(id) ? no.filter((x) => x !== id) : [...no, id]; if (next.length === Snag.CHOICES.find((c) => c[0] === k)[2].length) return toast('Keep at least one.'); P().not[k] = next; keep(); },
    slack: (n) => { P().slack = +n; keep(); },
    read: (id) => { S.read = S.read === id ? null : id; }, allWrote: () => { S.allWrote = !S.allWrote; },
    menu: (k) => { S.menu = S.menu === k ? '' : k; },
    // The feed opens with Snag already showing what is new. Checking those jobs takes its own press there.
    feedOpen: async () => { D.pending = { type: 'feed', go: Date.now() }; await Snag.save('pending'); window.open('https://www.upwork.com/nx/find-work/', '_blank'); }, openJob: (url) => { window.open(url, '_blank'); }, call: (k) => { S.call = k; S.shown = 10; }, when: (d) => { S.when = d; S.shown = 10; S.menu = ''; }, sort: (k) => { S.sort = k; S.menu = ''; }, moreJobs: () => { S.shown += 20; }, skips: () => { S.skips = !S.skips; }, why: (id) => { S.why = S.why === id ? null : id; },
    gone: async (id) => { for (const x of D.found) if (x.id === id && x.for === profile().id) x.gone = true; await Snag.save('found'); },
    unword: (w, k) => { P()[k] = P()[k].filter((x) => x !== w); keep(); },
    // On a small window the section opens under the list, so go there.
    section: (id) => { S.section = id; if (innerWidth <= 960) setTimeout(() => root.querySelector('.au-d')?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 40); },
    done: async (id) => { const { done } = saved(); done[id] = !done[id]; S.section = done[id] ? null : id; await Snag.save('audits'); if (done[id]) toast('Marked as fixed.'); }, pdf: () => window.print(),
    after: (v) => { S.after = v === 'fix'; }, aimAt: (x) => { P().aim.field = P().aim.field === x ? '' : x; keep(); },
    copyFix: (key) => { const kept = saved(), s = kept.audit.sections.find((x) => x.id === key.split(':')[0]); return actions.copy(pieces(kept, s).find((x) => x.key === key).text); },
    unfix: async (key) => { delete saved().edits[key]; S.redo++; await Snag.save('audits'); },
    audit: async () => {
      S.problem = ''; S.busy = true; draw();
      const r = await Snag.auditProfile(profile());
      S.busy = false; S.section = null;
      if (typeof r.balance === 'number') D.credits = r.balance;
      if (r.code) S.problem = { SIGN_IN: 'Sign in first, then try again.', NO_CREDITS: `A profile audit uses 10 credits and you have ${D.credits ?? 0}. You can get more on the Credits page.`, AI_BUSY: 'The AI is busy. Nothing was charged. Please try again in a minute.', AI_FAILED: 'That did not work. Nothing was charged. Please try again.' }[r.code] ?? esc(r.error);
    },
    buy: async (pack) => { if (!D.user) return Snag.open('site', 'sign-up.html'); const r = await Snag.api('/credits/buy', { pack }); if (r.url) window.open(r.url, '_blank'); else toast(r.error); },
    on: (k) => { P().on[k] = !P().on[k]; keep(); }, side: (v) => { P().side = v; keep(); }, 
    forget: async () => { if (!confirm('Forget every job, with its audit and letters?')) return; D.jobs = []; D.found = []; D.work = {}; await Snag.save('jobs', 'found', 'work'); toast('Forgotten.'); }
  };
  /** Someone's own words for a fix, kept with the audit. */
  const reword = (() => { let t; return (key, text) => { const kept = saved(); kept.edits = { ...kept.edits, [key]: text }; clearTimeout(t); t = setTimeout(() => Snag.save('audits'), 400); }; })();
  const route = () => { const v = location.hash.slice(1); S.view = V[v] ? v : 'profile'; S.window = S.menu = ''; S.seen = {}; document.title = `${NAV.find((n) => n[0] === S.view)[1]} · Snag AI`; };
  route();
  const draw = K.mount(root, () => V[S.view](), actions, (key, value) => { if (key === 'find') S.find = value; else if (key.startsWith('fix:')) reword(key.slice(4), value); else { if (/^(lim|range)\./.test(key)) delete P().off[key.startsWith('range') ? 'wage' : key.slice(4)]; K.typed(key, value); } });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && S.window) { openWindow(); draw(); } });
  // An open menu closes with Escape or a click anywhere else, and the arrow keys walk through it.
  addEventListener('keydown', (e) => {
    if (!S.menu) return;
    if (e.key === 'Escape') { const from = root.querySelector('.mn-b[aria-expanded=true]'); S.menu = ''; draw(); from?.focus(); }
    if (!/^Arrow(Up|Down)$/.test(e.key)) return;
    e.preventDefault();
    const all = [...root.querySelectorAll('.mn-l button')], at = all.indexOf(document.activeElement), step = e.key === 'ArrowDown' ? 1 : -1;
    all[at < 0 ? (step > 0 ? 0 : all.length - 1) : (at + step + all.length) % all.length].focus();
  });
  addEventListener('click', (e) => { if (S.menu && !e.target.closest?.('.mn')) { S.menu = ''; setTimeout(draw); } }, true);
  // A new page starts at the top, and the arrow keys scroll it, unless someone is moving through the tabs by keyboard.
  const begin = () => { const view = root.querySelector('.view'); view.scrollTop = 0; if (!document.activeElement?.matches(':focus-visible')) view.focus({ preventScroll: true }); };
  begin();
  addEventListener('hashchange', () => { route(); draw(); begin(); });
  Snag.watch(draw);
  account();
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !S.busy) account(); });
})();
