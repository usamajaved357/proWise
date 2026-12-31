// "My way" on the Letters page: a letter of their own, what Snag learned from it, and an example in that style.
// The letters stay in this browser. The server only sees one while it reads it or writes with it.
Snag.ownView = ({ D, S, top, profile, toast, draw }) => {
  const K = Snag.kit, { esc, icon, a, seg, sw } = K, P = () => D.prefs.letter, MOST = 6;
  /** What this part of the page is doing now. */
  const O = S.way = { adding: false, edit: null, name: '', text: '', busy: '', problem: '', side: 'new', sel: null };
  const now = () => D.styles.find((x) => x.id === P().style) ?? D.styles[0] ?? null, save = () => Snag.save('styles');
  const orb = `<svg class="orb" viewBox="0 0 64 64" aria-hidden="true">${K.LOGO}</svg>`, pen = `<i class="wy-i">${icon('pen')}</i>`;
  const row = (name, middle, end = '') => `<div class="fr lr"><b>${name}</b>${middle}${end}</div>`, many = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const chars = (s) => s.replace(/\s+$/, '').length, blocks = (s) => s.trim().split(/\n\s*\n/);

  const ways = () => `<div class="wy" role="group" aria-label="Whose style">${[['snag', orb, "Snag's way", 'Built for each job, short and to the point'], ['mine', pen, 'My way', 'Written like a letter of your own']].map(([k, i, t, d]) => `<button type="button" class="card" ${a('ow.way', k)} aria-pressed="${P().way === k}">${i}<span><b>${t}</b><small>${d}</small></span><em>${icon('check', 3)}</em></button>`).join('')}</div>`;
  const letters = () => `<div class="my-l"><div class="my-c" role="group" aria-label="Your own letters">${D.styles.map((x) => `<button type="button" ${a('ow.pick', x.id)} aria-pressed="${x === now()}">${icon('mail')}<span class="cut">${esc(x.name)}</span></button>`).join('')}${D.styles.length < MOST ? `<button type="button" class="add" ${a('ow.add')}>${icon('plus')}Add a letter</button>` : ''}</div></div>`;

  // ── Adding one ─────────────────────────────────────────────────────────
  const first = () => {
    const busy = O.busy === 'read', left = 120 - O.text.trim().length;
    return `<section class="card ps"><div class="ps-t"><div><div class="h3">${O.edit ? 'Change your letter' : 'Paste a letter you like'}</div><p>${O.edit ? 'Snag reads it again after you save, so check what it learned.' : 'One that won you a job is best. Snag learns how you write, and never puts its old details in a new letter.'}</p><ul class="ps-l">${['A letter that already won you a job', 'A template with blanks, like [client name]', 'A letter you wrote with Snag and changed'].map((x) => `<li>${icon('check', 3)}${x}</li>`).join('')}</ul></div>
      <div class="ps-b"><textarea class="inp" rows="10" data-i="ow-text" maxlength="5000" aria-label="Your letter" ${busy ? 'disabled' : ''} placeholder="Hey Nick!&#10;&#10;I built Canzey, a shopping app that's live on Google Play...">${esc(O.text)}</textarea>
        ${O.problem ? `<p class="ps-e">${K.ic('warn')}${esc(O.problem)}</p>` : ''}
        <div class="ps-f"><input class="inp" data-i="ow-name" value="${esc(O.name)}" maxlength="30" placeholder="Give it a name, like Mobile apps" aria-label="Name" ${busy ? 'disabled' : ''}>${D.styles.length ? `<button type="button" class="btn g s" ${a('ow.stop')}>Cancel</button>` : ''}<button type="button" class="btn p s" ${busy || left > 0 ? 'disabled' : a('ow.read')}>${icon(busy ? 'sync' : 'spark')}${busy ? 'Reading it...' : 'Read my letter'}</button></div>
        <small class="ps-c">${O.text.trim() && left > 0 ? `${left} more characters, so there is enough to learn from` : 'Free. It takes about 15 seconds.'}</small></div></div>
      <ol class="ps-s">${[['Paste it', 'It stays in this browser.'], ['Check what Snag learned', "Switch off anything you don't want."], ['See an example, free', 'Before you use a credit.']].map((x, i) => `<li class="${i === (busy ? 1 : 0) ? 'c' : ''}"><b>${x[0]}</b><span>${x[1]}</span></li>`).join('')}</ol></section>`;
  };

  // ── Using one ──────────────────────────────────────────────────────────
  const mode = (x) => `<div class="md" role="group" aria-label="How to use it">${[['like', 'spark', 'Write like me', 'New sentences for every job, in your voice', 'Best for most'], ['keep', 'copy', 'Keep my words', 'Word for word, only the marked parts change', '']].map(([k, i, t, d, tag]) => `<button type="button" ${a('ow.mode', k)} aria-pressed="${x.mode === k}">${icon(i)}<span><b>${t}${tag ? `<em>${tag}</em>` : ''}</b><small>${d}</small></span></button>`).join('')}</div>`;
  const NAMES = { greeting: 'Greeting', first: 'First line', plan: 'Plan', proof: 'Proof', price: 'Price', promise: 'Promise', ending: 'Ending', signoff: 'Sign-off' };
  const learned = (x) => x.traits.map((t) => row(NAMES[t.key] ?? '', `<p title="${esc(t.text)}">${esc(t.key === 'first' && x.lead ? 'Their problem first, then as you wrote it' : t.text)}</p>`, sw('ow.trait', !x.off.includes(t.key), `Follow this: ${NAMES[t.key]}`, t.key))).join('') + row('Shape', `<p>${many(blocks(x.text).length, 'part')}, about ${Math.round(chars(x.text) / 10) * 10} characters</p>`);
  /** Their letter in pieces: [from, words, gap]. What is selected right now is a piece too. */
  const pieces = (x) => {
    const out = [], sel = O.sel, all = [...x.gaps, ...(sel ? [{ ...sel, label: 'new', fresh: true }] : [])].sort((g, h) => g.at - h.at);
    let at = 0;
    for (const g of all) { if (g.at > at) out.push([at, x.text.slice(at, g.at)]); out.push([g.at, x.text.slice(g.at, g.at + g.len), g]); at = g.at + g.len; }
    if (at < x.text.length) out.push([at, x.text.slice(at)]);
    return out;
  };
  const editor = (x) => `<div class="ed">${pieces(x).map(([at, words, g]) => (!g ? `<span data-at="${at}">${esc(words)}</span>` : g.fresh ? `<mark class="gap-n">${esc(words)}</mark>` : `<span role="button" tabindex="0" aria-pressed="${!g.keep}" class="gap ${g.keep ? 'no' : ''}" ${a('ow.gap', g.at)} title="${g.keep ? 'Stays as you wrote it. Click to change it for every job.' : 'Changes for every job. Click to keep it as it is.'}">${esc(words)}<i>${g.keep ? 'stays' : esc(g.label === 'name of the same project' ? 'project' : g.label)}</i></span>`)).join('')}</div>
    <div class="ed-h">${O.sel ? `<span class="cut">"${esc(x.text.slice(O.sel.at, O.sel.at + O.sel.len))}"</span><button type="button" class="btn p s" ${a('ow.mark')}>Change it for every job</button><button type="button" class="tl" ${a('ow.unsel')}>Cancel</button>` : '<span>Click a marked part to keep it as it is. Select other words to make them change too.</span>'}</div>`;
  /** Clients see about 160 characters first, and many letters spend those on the sender. */
  const about = (x) => /^(?:I|We|My name|I['’]m|With \d+)\b/.test((blocks(x.text).find((b, i) => i > 0 || !/^(?:hi|hello|hey|dear|good)\b/i.test(b)) ?? '').trim());
  const tip = (x) => (x.lead ? `<section class="card tp"><span class="tile">${icon('check')}</span><p class="grow"><b>Added.</b> Letters start with their problem. The rest is still yours.</p><button type="button" class="tl" ${a('ow.lead', '')}>Undo</button></section>`
    : about(x) && !x.tipOff ? `<section class="card tp"><span class="tile">${icon('bell')}</span><p class="grow"><b>One idea.</b> Clients see your first 160 characters before they open a proposal, and yours are about you. Snag can start with their problem and keep the rest.</p><button type="button" class="btn g s" ${a('ow.lead', 1)}>Try it</button><button type="button" class="tl" ${a('ow.tip')}>Keep mine</button></section>` : '');

  // ── The example ────────────────────────────────────────────────────────
  const active = (x) => x.gaps.filter((g) => !g.keep), sign = (x) => JSON.stringify([x.mode, x.lead, x.mode === 'like' ? x.off : active(x).map((g) => g.at)]), made = (x) => x.ex?.[x.mode];
  /** Fresh, or for "keep" at least with words for every gap that is open now. */
  const fits = (x) => { const e = made(x); return !!e && (e.sign === sign(x) || (x.mode === 'keep' && e.lead === x.lead && active(x).every((g) => e.fills?.some((f) => f.at === g.at)))); };
  const put = (x) => {
    const e = made(x), fill = (at) => e.fills.find((f) => f.at === at)?.text, lead = x.lead && fill(-1), hello = /^[^\n]*/.exec(x.text)[0].length;
    let out = '', kept = 0, all = 0, led = !lead;
    const add = (words, fresh) => { const n = words.replace(/\s/g, '').length; all += n; if (!fresh) kept += n; out += fresh ? `<mark>${esc(words)}</mark>` : esc(words); };
    for (const [at, words, g] of pieces(x)) {
      if (!led && !g && at + words.length > hello) { // right after the greeting, in a paragraph of its own
        add(words.slice(0, hello - at)); add('\n\n'); add(lead, true); add(words.slice(hello - at)); led = true;
        continue;
      }
      const next = g && !g.keep && !g.fresh ? fill(at) : undefined;
      add(next ?? words, next !== undefined);
    }
    return { html: out, share: all ? Math.round((kept / all) * 100) : 100 };
  };
  const example = (x) => {
    const e = made(x), old = O.side === 'mine', ready = fits(x), busy = O.busy === 'ex', k = x.mode === 'keep' && ready && !old ? put(x) : null;
    const body = old ? `<div class="lx-w" data-k="old">${esc(x.text)}</div>`
      : busy ? `<div class="lx-0">${K.ring(28, 74, orb, '')}<b>Writing an example</b><p>In your style, for a practice job. About 20 seconds.</p></div>`
      : ready ? `<div class="lx-w lit" data-k="${esc(x.id + x.mode + e.at)}">${k ? k.html : esc(e.letter)}</div>`
      : `<div class="lx-0"><i class="wy-i on">${icon('pen')}</i><b>${e ? 'You changed something' : 'See it in your style'}</b><p>${O.problem ? esc(O.problem) : 'Snag writes a letter for a practice job, so you can check it before you use a credit.'}</p><button type="button" class="btn p s" ${a('ow.example')}>${icon('spark')}${e ? 'Write it again' : 'Write an example'} · Free</button></div>`;
    const foot = old ? `<span>Your own letter</span><span>${chars(x.text)} characters</span>` : !ready ? '<span>Practice only, nothing is sent</span>' : k ? `<span><mark>Marked</mark> is new for this job</span><span><b>${k.share}%</b> your own words</span>` : `<span>New sentences, your voice</span><span>${chars(e.letter)} characters, yours has ${chars(x.text)}</span>`;
    return `<section class="card lx mine" aria-label="Example letter"><div class="lx-h">${pen}<b class="grow">${old ? esc(x.name) : x.mode === 'keep' ? 'Your words, this job' : 'In your style'}</b>${seg('ow.side', [['new', 'Example'], ['mine', 'My letter']], O.side, 'Compare')}</div><div class="lx-j">${icon('work')}<span class="cut">${old ? 'The letter Snag learned from' : 'Practice job: Fix double bookings in our dog grooming app'}</span>${ready && !old && !busy ? `<button type="button" class="tl" ${a('ow.example')}>${icon('redo')}Another one</button>` : ''}</div>${body}<div class="lx-f">${foot}</div></section>`;
  };

  const mine = () => {
    const x = now();
    if (!x || O.adding) return first();
    return `${letters()}<div class="lw"><div class="lw-c"><section class="card bx">${top('gear', 'How to use it', `<button type="button" class="tl" ${a('ow.edit')}>Edit the text</button><button type="button" class="tl no" ${a('ow.gone')}>Delete</button>`)}${mode(x)}</section>
      ${x.mode === 'like' ? `<section class="card bx">${top('spark', 'What Snag learned from it', '<span>Off means Snag leaves it out</span>')}${learned(x)}</section>` : `<section class="card bx">${top('pen', 'Your letter', `<span>${many(active(x).length, 'part')} change per job</span>`)}${editor(x)}</section>`}${tip(x)}</div>${example(x)}</div>`;
  };

  // ── What the buttons do ────────────────────────────────────────────────
  const change = async (go) => { const x = now(); go(x); O.sel = null; await save(); };
  const failed = (r) => { O.problem = r.code === 'SIGN_IN' ? 'Sign in first, then try again.' : r.error ?? "That didn't work. Please try again."; };
  async function read() {
    const text = O.text.trim(), id = O.edit ?? crypto.randomUUID();
    Object.assign(O, { busy: 'read', problem: '' }); draw();
    const r = await Snag.api('/ai/letter/read', { text });
    O.busy = '';
    if (r.code) { failed(r); return draw(); }
    const was = D.styles.find((x) => x.id === id), taken = new Set(D.styles.filter((x) => x.id !== id).map((x) => x.name)), base = O.name.trim() || was?.name || 'My letter';
    let name = base; for (let n = 2; taken.has(name); n++) name = `${base} ${n}`;
    const x = { id, name, text: r.text, mode: was?.mode ?? (/\[[^\]\n]{2,60}\]|\{[^{}\n]{2,60}\}/.test(text) ? 'keep' : 'like'), gaps: r.gaps, traits: r.traits, old: r.old, off: [], lead: false, at: Date.now() };
    D.styles = was ? D.styles.map((y) => (y.id === id ? x : y)) : [...D.styles, x];
    P().style = id; P().way = 'mine';
    Object.assign(O, { adding: false, edit: null, name: '', text: '', side: 'new' });
    await Snag.save('styles', 'prefs');
    draw();
    await write();
  }
  async function write() {
    const x = now(), p = profile(), id = x.id;
    if (O.busy || !p) return;
    Object.assign(O, { busy: 'ex', problem: '', side: 'new' }); draw();
    const at = sign(x), lead = x.lead, r = await Snag.api('/ai/letter/example', { who: Snag.who(p, { facts: true }), categories: p.fields, settings: { week: P().week, own: Snag.styleForServer(x) } });
    O.busy = '';
    if (r.code) { failed(r); return draw(); }
    const y = D.styles.find((s) => s.id === id);
    if (y) { y.ex = { ...y.ex, [x.mode]: { letter: r.letter, fills: r.fills, sign: at, lead, at: Date.now() } }; await save(); }
    draw();
  }
  /** Words selected in the letter, as a place in its text. Never over a part that is marked already. */
  function select() {
    const x = now(), picked = getSelection();
    if (!x || O.adding || x.mode !== 'keep' || picked.isCollapsed || !picked.rangeCount) return;
    const r = picked.getRangeAt(0), from = r.startContainer.parentElement?.closest('.ed [data-at]'), to = r.endContainer.parentElement?.closest('.ed [data-at]');
    if (!from || from !== to || r.startContainer !== r.endContainer) return;
    let at = +from.dataset.at + r.startOffset, words = x.text.slice(at, +from.dataset.at + r.endOffset);
    at += /^\s*/.exec(words)[0].length; words = words.trim().split('\n')[0];
    if (words.length < 2) return;
    O.sel = { at, len: words.length };
    picked.removeAllRanges(); draw();
  }
  document.addEventListener('mouseup', () => setTimeout(select));
  document.addEventListener('keydown', (e) => { if (/^(Enter| )$/.test(e.key) && e.target.matches?.('.gap')) { e.preventDefault(); e.target.click(); } });

  const actions = {
    way: async (k) => { P().way = k; Object.assign(O, { problem: '', sel: null }); await Snag.save('prefs'); }, pick: async (id) => { P().style = id; Object.assign(O, { problem: '', sel: null, side: 'new' }); await Snag.save('prefs'); },
    add: () => { Object.assign(O, { adding: true, edit: null, name: '', text: '', problem: '' }); setTimeout(() => document.querySelector('.ps textarea')?.focus(), 30); }, stop: () => { Object.assign(O, { adding: false, edit: null, name: '', text: '', problem: '' }); },
    edit: () => { const x = now(); Object.assign(O, { adding: true, edit: x.id, name: x.name, text: x.text, problem: '' }); },
    read, example: write, side: (k) => { O.side = k; },
    gone: async () => { const x = now(); if (!confirm(`Delete "${x.name}"? Letters you already wrote with it stay.`)) return; D.styles = D.styles.filter((y) => y !== x); P().style = D.styles[0]?.id ?? ''; if (!D.styles.length) P().way = 'snag'; await Snag.save('styles', 'prefs'); toast('Deleted.'); },
    mode: (k) => change((x) => { x.mode = k; O.problem = ''; O.side = 'new'; }), trait: (k) => change((x) => { x.off = x.off.includes(k) ? x.off.filter((y) => y !== k) : [...x.off, k]; }),
    gap: (at) => change((x) => { const g = x.gaps.find((y) => y.at === +at); g.keep = !g.keep; }), mark: () => { const { sel } = O; return sel && change((x) => { x.gaps = [...x.gaps, { ...sel, label: 'detail' }].sort((g, h) => g.at - h.at); }); }, unsel: () => { O.sel = null; },
    lead: (v) => change((x) => { x.lead = !!v; }), tip: () => change((x) => { x.tipOff = true; })
  };
  const typed = (key, v) => { if (key !== 'ow-text' && key !== 'ow-name') return false; O[key.slice(3)] = v; return true; };
  return { ways, mine, typed, actions: Object.fromEntries(Object.entries(actions).map(([k, f]) => [`ow.${k}`, f])) };
};
