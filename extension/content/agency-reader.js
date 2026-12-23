// ── Snag AI Agency Reader v3 ───────────────────────────────────────────────
// Mirrors extension/content/profile-reader.js's toolbar/panel/render/PDF
// pattern for agency profiles. renderAudit, the quote-highlighting logic,
// and the PDF export are copied verbatim (not imported) rather than
// extracted into a shared module yet — a refactor of the already-verified
// freelancer file right before this feature's testing would conflate two
// risky changes in one pass. Extracting into
// extension/content/modules/audit-ui.js is a deliberate, flagged fast-follow
// once this is proven working, not skipped by accident.
(function () {
  if (!location.href.includes('/agencies/')) return;

  const local = {
    get: keys => new Promise(r => chrome.storage.local.get(keys, r)),
    set: data => new Promise((res, rej) => chrome.storage.local.set(data, () =>
      chrome.runtime.lastError ? rej(new Error(chrome.runtime.lastError.message)) : res()
    )),
  };

  async function readAgencyData() {
    return await chrome.runtime.sendMessage({ type: 'GET_AGENCY_DATA' });
  }

  // ── Suggestion-quote detection — identical to profile-reader.js's version ──
  function parseSuggestionSegments(text) {
    if (!text) return [{ text: '', hl: false }];
    const re = /(^|[\s(])["“]([^"”]{4,}?)["”](?=[\s.,!?;:)]|$)/g;
    const segments = [];
    let last = 0, m;
    while ((m = re.exec(text)) !== null) {
      const lead = m[1] || '';
      const start = m.index + lead.length;
      if (start > last) segments.push({ text: text.slice(last, start), hl: false });
      segments.push({ text: `“${m[2]}”`, hl: true });
      last = m.index + m[0].length;
    }
    if (last < text.length) segments.push({ text: text.slice(last), hl: false });
    return segments.length ? segments : [{ text, hl: false }];
  }

  function renderSuggestionHTML(text) {
    return parseSuggestionSegments(text)
      .map(seg => seg.hl ? `<span class="sn-quote-hl">${seg.text}</span>` : seg.text)
      .join('');
  }

  // ── PDF-only: word-wrap text into lines while tracking which words fall inside
  // a highlighted suggestion quote — identical to profile-reader.js's version.
  function layoutRichWords(doc, text, fontSize, font, maxWidth) {
    doc.setFont(font, 'normal'); doc.setFontSize(fontSize);
    const spaceW = doc.getTextWidth(' ');
    const lines = [[]];
    let lineW = 0;
    parseSuggestionSegments(text).forEach(seg => {
      seg.text.split(' ').forEach(word => {
        if (word === '') return;
        const ww = doc.getTextWidth(word);
        if (lineW > 0 && lineW + spaceW + ww > maxWidth) {
          lines.push([]);
          lineW = 0;
        } else if (lineW > 0) {
          lineW += spaceW;
        }
        lines[lines.length - 1].push({ text: word, hl: seg.hl });
        lineW += ww;
      });
    });
    return lines;
  }

  function drawRichLines(doc, lines, x, startY, lineHeightMm, normalColor, hlColor, fontSize, font) {
    doc.setFont(font, 'normal'); doc.setFontSize(fontSize);
    const spaceW = doc.getTextWidth(' ');
    let y = startY;
    lines.forEach(line => {
      let cx = x;
      line.forEach(w => {
        doc.setTextColor(...(w.hl ? hlColor : normalColor));
        doc.text(w.text, cx, y);
        cx += doc.getTextWidth(w.text) + spaceW;
      });
      y += lineHeightMm;
    });
  }

  // ── Code-verified diff for progress-tracking — mirrors profile-reader.js's
  // computeProfileChanges, adapted to agency fields.
  function computeAgencyChanges(prev, cur) {
    if (!prev) return null;
    const lines = [];

    lines.push((prev.summary || '') === (cur.summary || '')
      ? 'SUMMARY: unchanged'
      : `SUMMARY: changed — "${prev.summary || ''}" → "${cur.summary || ''}"`);

    const prevDescLen = (prev.description || '').length, curDescLen = (cur.description || '').length;
    lines.push((prev.description || '') === (cur.description || '')
      ? 'DESCRIPTION: unchanged'
      : `DESCRIPTION: changed (${prevDescLen} → ${curDescLen} chars)`);

    const oldSet = new Set((prev.skills || []).map(s => s.toLowerCase().trim()));
    const newSet = new Set((cur.skills || []).map(s => s.toLowerCase().trim()));
    const added = (cur.skills || []).filter(s => !oldSet.has(s.toLowerCase().trim()));
    const removed = (prev.skills || []).filter(s => !newSet.has(s.toLowerCase().trim()));
    lines.push(`SKILLS ADDED: ${added.length ? added.join(', ') : 'none'}`);
    lines.push(`SKILLS REMOVED: ${removed.length ? removed.join(', ') : 'none'}`);

    const prevRate = `${prev.minRate ?? '?'}-${prev.maxRate ?? '?'}`;
    const curRate = `${cur.minRate ?? '?'}-${cur.maxRate ?? '?'}`;
    lines.push(prevRate === curRate
      ? `RATE RANGE: unchanged ($${curRate}/hr)`
      : `RATE RANGE: changed — $${prevRate}/hr → $${curRate}/hr`);

    const prevPort = (prev.portfolio || []).length, curPort = (cur.portfolio || []).length;
    lines.push(prevPort === curPort
      ? `PORTFOLIO ITEMS: unchanged (${curPort})`
      : `PORTFOLIO ITEMS: ${prevPort} → ${curPort}`);

    const prevServ = (prev.services || []).length, curServ = (cur.services || []).length;
    lines.push(prevServ === curServ
      ? `SERVICES: unchanged (${curServ})`
      : `SERVICES: ${prevServ} → ${curServ}`);

    const prevClients = (prev.featuredClients || []).length, curClients = (cur.featuredClients || []).length;
    lines.push(prevClients === curClients
      ? `FEATURED CLIENTS: unchanged (${curClients})`
      : `FEATURED CLIENTS: ${prevClients} → ${curClients}`);

    const prevClosed = ((prev.workHistory || {}).closedTotal) || 0;
    const curClosed = ((cur.workHistory || {}).closedTotal) || 0;
    lines.push(prevClosed === curClosed
      ? `WORK HISTORY (closed): unchanged (${curClosed})`
      : `WORK HISTORY (closed): ${prevClosed} → ${curClosed}`);

    const prevTeam = (prev.managers || []).length + (prev.members || []).length;
    const curTeam = (cur.managers || []).length + (cur.members || []).length;
    lines.push(prevTeam === curTeam
      ? `TEAM SIZE (shown): unchanged (${curTeam})`
      : `TEAM SIZE (shown): ${prevTeam} → ${curTeam}`);

    return lines.join('\n');
  }

  const AUDIT_ICON_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>';
  const SYNC_ICON_SVG  = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M23 4v6h-6"/><path d="M1 20v-6h6"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>';

  function injectToolbarStyles() {
    if (document.getElementById('snagai-agency-toolbar-styles')) return;
    const style = document.createElement('style');
    style.id = 'snagai-agency-toolbar-styles';
    style.textContent = `
      @font-face{font-family:'Inter';src:url('${chrome.runtime.getURL('fonts/Inter-var.woff2')}') format('woff2');font-weight:400 700;font-style:normal;font-display:swap}
      @keyframes snagai-a-pulse{0%,100%{opacity:1}50%{opacity:.4}}
      @keyframes snagai-a-spin{to{transform:rotate(360deg)}}
      #snagai-agency-toolbar,#snagai-agency-add{--surface:#FFFFFF;--surface-muted:#F2F1EC;--border:#E6E4DE;--ink:#14161A;--ink-2:#6B6F76;--accent:#FF5A1F;--success:#1F9D63;--shadow:0 1px 2px rgba(20,22,26,.06),0 4px 16px rgba(20,22,26,.06);--font:'Inter',ui-sans-serif,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;position:fixed;bottom:28px;right:28px;z-index:2147483646;display:flex;align-items:stretch;background:var(--surface);border:1px solid var(--border);border-radius:999px;box-shadow:0 1px 2px rgba(20,22,26,.06),0 6px 20px rgba(20,22,26,.1);font-family:var(--font);line-height:1.5;letter-spacing:normal;text-transform:none;box-sizing:border-box;-webkit-font-smoothing:antialiased;transition:transform .2s,box-shadow .2s}
      #snagai-agency-toolbar *,#snagai-agency-add *{box-sizing:border-box}
      #snagai-agency-toolbar:hover,#snagai-agency-add:hover{transform:translateY(-2px);box-shadow:0 2px 4px rgba(20,22,26,.06),0 10px 28px rgba(20,22,26,.12)}
      #snagai-agency-toolbar button:focus-visible,#snagai-agency-add button:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
      .snagai-a-btn{display:flex;align-items:center;justify-content:center;background:none;border:none;padding:9px;cursor:pointer;position:relative;transition:background .15s}
      .snagai-a-btn:hover:not(:disabled){background:var(--surface-muted)}
      .snagai-a-btn:disabled{opacity:.6;cursor:default}
      .snagai-a-btn:first-child{border-radius:999px 0 0 999px}
      .snagai-a-btn:last-child{border-radius:0 999px 999px 0}
      .snagai-a-icon{width:26px;height:26px;background:var(--ink);border-radius:8px;display:flex;align-items:center;justify-content:center;flex-shrink:0;transition:background .2s}
      .snagai-a-div{width:1px;margin:8px 0;background:var(--border);flex-shrink:0}
      .snagai-a-dot{position:absolute;top:5px;right:5px;width:8px;height:8px;background:var(--success);border-radius:50%;border:2px solid var(--surface);animation:snagai-a-pulse 2s ease-in-out infinite}
      .snagai-a-spin-icon{display:inline-block;animation:snagai-a-spin .7s linear infinite}
      .snagai-a-tip{position:absolute;bottom:calc(100% + 9px);right:0;transform:translateY(4px);background:var(--surface);color:var(--ink);font-size:12px;font-weight:500;line-height:1.4;padding:6px 10px;border-radius:8px;white-space:nowrap;opacity:0;pointer-events:none;transition:opacity .15s,transform .15s;box-shadow:var(--shadow);border:1px solid var(--border)}
      .snagai-a-btn:hover .snagai-a-tip{opacity:1;transform:translateY(0)}
      #snagai-agency-add-btn{display:flex;align-items:center;gap:8px;background:none;border:none;color:var(--ink);font-size:13px;font-weight:600;padding:11px 18px;cursor:pointer;border-radius:999px;font-family:inherit}
      #snagai-agency-add-btn:hover:not(:disabled){background:var(--surface-muted)}
      #snagai-agency-add-btn:disabled{opacity:.6;cursor:default}
    `;
    document.head.appendChild(style);
  }

  // ── Toolbar — same visual pattern as profile-reader.js's shared capsule ────
  function injectToolbar(onAudit, onSync, showAudit = true) {
    if (document.getElementById('snagai-agency-toolbar')) return;
    injectToolbarStyles();

    const wrap = document.createElement('div');
    wrap.id = 'snagai-agency-toolbar';
    wrap.className = 'sn-theme';

    const auditBtn = document.createElement('button');
    auditBtn.id = 'snagai-agency-audit-btn';
    auditBtn.className = 'snagai-a-btn';
    auditBtn.innerHTML = `
      <div class="snagai-a-icon">${AUDIT_ICON_SVG}</div>
      <span class="snagai-a-tip">Get an AI audit of this agency profile</span>
    `;
    auditBtn.addEventListener('click', () => onAudit(auditBtn));

    const divider = document.createElement('div');
    divider.className = 'snagai-a-div';

    const syncBtn = document.createElement('button');
    syncBtn.id = 'snagai-agency-sync-btn';
    syncBtn.className = 'snagai-a-btn';
    syncBtn.innerHTML = `
      <div class="snagai-a-icon">${SYNC_ICON_SVG}</div>
      <span class="snagai-a-dot"></span>
      <span class="snagai-a-tip">Sync this agency to Snag AI</span>
    `;
    syncBtn.addEventListener('click', async () => {
      syncBtn.disabled = true;
      const icon = syncBtn.querySelector('.snagai-a-icon');
      icon.innerHTML = `<span class="snagai-a-spin-icon" style="font-size:13px;color:#fff">↻</span>`;
      try {
        await onSync();
        icon.innerHTML = SYNC_ICON_SVG;
        icon.style.background = '#1F9D63';
      } catch(e) {
        icon.innerHTML = `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="3"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;
        icon.style.background = '#D93A2B';
      }
      syncBtn.disabled = false;
    });

    // Audit is gated by "Profile audit" (not on Basic) — Sync never is, so
    // it always stays. Hide the button + divider entirely rather than a
    // paywall, per product decision.
    if (showAudit) {
      wrap.appendChild(auditBtn);
      wrap.appendChild(divider);
    }
    wrap.appendChild(syncBtn);
    document.body.appendChild(wrap);
  }

  // ── Panel styles — same visual language as profile-reader.js's panel ──────
  function injectAuditStyles() {
    if (document.getElementById('snagai-agency-audit-styles')) return;
    const s = document.createElement('style');
    s.id = 'snagai-agency-audit-styles';
    s.textContent = `
      @font-face{font-family:'Inter';src:url('${chrome.runtime.getURL('fonts/Inter-var.woff2')}') format('woff2');font-weight:400 700;font-style:normal;font-display:swap}
      @keyframes sn-a-slide-in{from{opacity:0;transform:translateX(16px)}to{opacity:1;transform:translateX(0)}}
      @keyframes snagai-a-spin2{to{transform:rotate(360deg)}}

      #snagai-agency-audit-panel{all:initial;--bg:#FAFAF7;--surface:#FFFFFF;--surface-muted:#F2F1EC;--border:#E6E4DE;--ink:#14161A;--ink-2:#6B6F76;--accent:#FF5A1F;--accent-soft:#FFE9DF;--accent-text:#8A2A0B;--success:#1F9D63;--danger:#D93A2B;--warn:#B7791F;--success-soft:#E3F4EC;--warn-soft:#FDF3DC;--danger-soft:#FBE7E4;--sn-success-ink:#146B43;--sn-warn-ink:#8A5A14;--sn-danger-ink:#A8281C;--font:'Inter',ui-sans-serif,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;position:fixed!important;top:0!important;right:0!important;width:360px!important;height:100vh!important;background:var(--surface)!important;border-left:1px solid var(--border)!important;box-shadow:-4px 0 24px rgba(20,22,26,.06)!important;z-index:2147483647!important;display:flex!important;flex-direction:column!important;animation:sn-a-slide-in .22s ease!important;overflow:hidden!important;font-family:var(--font)!important;font-size:14px!important;line-height:1.5!important;color:var(--ink)!important;-webkit-font-smoothing:antialiased!important;box-sizing:border-box!important}
      #snagai-agency-audit-panel *{box-sizing:border-box;font-family:inherit;letter-spacing:normal;text-transform:none}
      #snagai-agency-audit-panel button:focus-visible{outline:2px solid var(--accent);outline-offset:2px}

      #snagai-agency-audit-panel .sn-hd{display:flex;align-items:center;gap:10px;padding:14px 14px 13px 16px;border-bottom:1px solid var(--border);flex-shrink:0}
      #snagai-agency-audit-panel .sn-hd-ico{width:28px;height:28px;background:transparent;display:flex;align-items:center;justify-content:center;flex-shrink:0}
      #snagai-agency-audit-panel .sn-hd-ico img{width:28px!important;height:28px!important;border-radius:24%!important;object-fit:contain!important;display:block!important;box-sizing:border-box!important}
      #snagai-agency-audit-panel .sn-hd-lbl{font-size:14px;font-weight:600;letter-spacing:-.01em;color:var(--ink);flex:1}
      #snagai-agency-audit-panel .sn-hd-export{display:flex;align-items:center;gap:6px;background:var(--surface);border:1px solid var(--border);color:var(--ink);border-radius:10px;padding:5px 10px;font-size:12px;font-weight:600;line-height:1.4;cursor:pointer;white-space:nowrap;flex-shrink:0;transition:background .15s}
      #snagai-agency-audit-panel .sn-hd-export:hover:not(:disabled){background:var(--surface-muted)}
      #snagai-agency-audit-panel .sn-hd-export:disabled{opacity:.45;cursor:default}
      #snagai-agency-audit-panel .sn-hd-export svg{flex-shrink:0}
      #snagai-agency-audit-panel .sn-hd-close{width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:transparent;border:none;color:var(--ink-2);font-size:12px;cursor:pointer;line-height:1;padding:0;transition:background .15s,color .15s}
      #snagai-agency-audit-panel .sn-hd-close:hover{background:var(--surface-muted);color:var(--ink)}

      #snagai-agency-audit-panel .sn-bd{flex:1;overflow-y:auto;padding-bottom:32px}
      #snagai-agency-audit-panel .sn-bd::-webkit-scrollbar{width:6px}
      #snagai-agency-audit-panel .sn-bd::-webkit-scrollbar-thumb{background:var(--border);border-radius:3px}

      /* Hero — big score with a tangerine progress ring */
      #snagai-agency-audit-panel .sn-ehero{padding:20px 16px 18px;border-bottom:1px solid var(--border)}
      #snagai-agency-audit-panel .sn-escore-row{display:flex;align-items:center;gap:14px;margin-bottom:14px}
      #snagai-agency-audit-panel .sn-escore-ring{position:relative;width:84px;height:84px;flex-shrink:0}
      #snagai-agency-audit-panel .sn-escore-ring svg{display:block;transform:rotate(-90deg)}
      #snagai-agency-audit-panel .sn-escore-num{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font-size:24px;font-weight:700;letter-spacing:-.02em;line-height:1;color:var(--ink);font-variant-numeric:tabular-nums}
      #snagai-agency-audit-panel .sn-escore-of{font-size:11px;font-weight:500;color:var(--ink-2);letter-spacing:0}
      #snagai-agency-audit-panel .sn-escore-meta{display:flex;flex-direction:column;align-items:flex-start;gap:6px;min-width:0}
      #snagai-agency-audit-panel .sn-estatus{display:inline-flex;align-items:center;gap:6px;padding:3px 10px 3px 8px;border-radius:999px;font-size:12px;font-weight:600;line-height:1.4}
      #snagai-agency-audit-panel .sn-estatus::before{content:'';width:6px;height:6px;border-radius:50%;background:var(--sn-sdot,currentColor);flex-shrink:0}
      #snagai-agency-audit-panel .sn-eheadline{font-size:15px;font-weight:600;line-height:1.5;letter-spacing:-.005em;color:var(--ink)}

      /* Section results — bordered rows */
      #snagai-agency-audit-panel .sn-ebody{padding:16px}
      #snagai-agency-audit-panel .sn-esec{border:1px solid var(--border);border-radius:10px;padding:11px 12px;margin-bottom:8px;background:var(--surface)}
      #snagai-agency-audit-panel .sn-esec-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px}
      #snagai-agency-audit-panel .sn-esec-title{font-size:13px;font-weight:600;color:var(--ink)}
      #snagai-agency-audit-panel .sn-esec-score{flex-shrink:0;font-size:11.5px;font-weight:600;padding:1px 8px;border-radius:999px;font-variant-numeric:tabular-nums}
      #snagai-agency-audit-panel .sn-esec-body{font-size:13px;color:var(--ink-2);line-height:1.55}
      #snagai-agency-audit-panel .sn-quote-hl{color:var(--ink);font-weight:500}

      #snagai-agency-audit-panel .sn-equote{padding:11px 12px;border:1px solid var(--border);border-left:3px solid var(--success);border-radius:10px;background:var(--surface);margin:16px 0}
      #snagai-agency-audit-panel .sn-equote-txt{font-size:13px;color:var(--ink);line-height:1.55}

      #snagai-agency-audit-panel .sn-efix{border:1px solid var(--border);border-radius:10px;padding:12px;margin-top:16px;background:var(--bg)}
      #snagai-agency-audit-panel .sn-efix-title{font-size:14px;font-weight:600;color:var(--ink);margin-bottom:6px}
      #snagai-agency-audit-panel .sn-efix-primary{font-size:13px;color:var(--ink);line-height:1.6;margin-bottom:6px}
      #snagai-agency-audit-panel .sn-efix-secondary{font-size:12.5px;color:var(--ink-2);line-height:1.55;margin-top:6px;padding-top:6px;border-top:1px solid var(--border)}

      #snagai-agency-audit-panel .sn-erate{font-size:12.5px;color:var(--ink-2);line-height:1.6;margin-top:16px;padding-top:14px;border-top:1px solid var(--border)}

      #snagai-agency-audit-panel .sn-load{display:flex;flex-direction:column;align-items:center;justify-content:center;height:300px;gap:10px}
      #snagai-agency-audit-panel .sn-spin{width:28px;height:28px;border:2.5px solid var(--surface-muted);border-top-color:var(--accent);border-radius:50%;animation:snagai-a-spin2 .7s linear infinite}
      #snagai-agency-audit-panel .sn-load-t{font-size:14px;font-weight:600;color:var(--ink)}
      #snagai-agency-audit-panel .sn-load-s{font-size:13px;color:var(--ink-2);text-align:center;max-width:220px;line-height:1.55}
    `;
    document.head.appendChild(s);
  }

  function openAuditPanel() {
    let panel = document.getElementById('snagai-agency-audit-panel');
    if (!panel) {
      panel = document.createElement('div');
      panel.id = 'snagai-agency-audit-panel';
      panel.className = 'sn-theme';
      panel.innerHTML = `
        <div class="sn-hd">
          <div class="sn-hd-ico">
            <img src="${chrome.runtime.getURL('icons/icon128.png')}" width="28" height="28" alt="">
          </div>
          <span class="sn-hd-lbl">Agency Audit</span>
          <button class="sn-hd-export" id="snagai-agency-audit-export" disabled title="Export as PDF">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/></svg>
            <span>PDF</span>
          </button>
          <button class="sn-hd-close" id="snagai-agency-audit-close" title="Close"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>
        </div>
        <div class="sn-bd" id="snagai-agency-audit-body">
          <div class="sn-load">
            <div class="sn-spin"></div>
            <div class="sn-load-t">Auditing your agency…</div>
            <div class="sn-load-s">Scoring 10 sections against top agency benchmarks</div>
          </div>
        </div>
      `;
      document.body.appendChild(panel);
      document.getElementById('snagai-agency-audit-close').addEventListener('click', () => panel.remove());
      document.getElementById('snagai-agency-audit-export').addEventListener('click', exportAuditPDF);
    }
    return panel;
  }

  // ── Audit PDF export state — holds the most recently rendered audit ──────
  let latestAuditResult = null;
  let latestAgencyName  = null;

  // ── Export the audit as a downloadable PDF — same native-jsPDF approach as
  // profile-reader.js's exportAuditPDF, adapted labels/section count only.
  async function exportAuditPDF() {
    const btn = document.getElementById('snagai-agency-audit-export');
    if (!btn || btn.disabled || !latestAuditResult) return;
    if (!window.jspdf) {
      console.log('[SnagAI] PDF export unavailable — jsPDF not loaded');
      return;
    }

    const originalBtnHtml = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `<span>Exporting…</span>`;

    try {
      const audit = latestAuditResult;
      const agencyName = latestAgencyName || 'Your agency';
      const dateStr = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

      const { jsPDF } = window.jspdf;
      const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });

      const hx = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
      const INK = hx('#17171f'), MUTED = hx('#63636f'), FAINT = hx('#9b9ba6'), LINE = hx('#e4e4ea');
      const INDIGO = hx('#4f46e5'), INDIGO_BG = hx('#eef0fd'), INDIGO_DK = hx('#3730a3');
      const GREEN = hx('#15803d'), GREEN_BG = hx('#f0fdf4');
      const AMBER = hx('#b45309'), AMBER_BG = hx('#fffbeb');
      const RED = hx('#b91c1c'), RED_BG = hx('#fef2f2');
      const BLUE = hx('#1d4ed8'), BLUE_BG = hx('#eff6ff');
      const PURPLE = hx('#6d28d9'), ORANGE = hx('#c2410c');
      const STATUS_COLOR = { Elite: PURPLE, Strong: GREEN, Good: BLUE, Average: AMBER, Weak: ORANGE, Critical: RED };
      const BUCKET = n => n >= 8 ? { fg: GREEN, bg: GREEN_BG } : n >= 6 ? { fg: BLUE, bg: BLUE_BG } : n >= 4 ? { fg: AMBER, bg: AMBER_BG } : { fg: RED, bg: RED_BG };
      const IMPACT = { High: { fg: RED, bg: RED_BG }, Medium: { fg: AMBER, bg: AMBER_BG }, Low: { fg: BLUE, bg: BLUE_BG } };

      const pageW = doc.internal.pageSize.getWidth();
      const pageH = doc.internal.pageSize.getHeight();
      const marginX = 18, marginTop = 18, marginBottom = 16;
      const contentW = pageW - marginX * 2;
      let y = marginTop;

      const lineH = (size, factor = 1.32) => size * factor * 0.3528;
      const wrapped = (text, size, font = 'helvetica', style = 'normal', width = contentW) => {
        doc.setFont(font, style); doc.setFontSize(size);
        return doc.splitTextToSize(String(text || ''), width);
      };

      function drawHeader(full) {
        if (full) {
          doc.setFillColor(...INDIGO);
          doc.roundedRect(marginX, y, 9, 9, 2, 2, 'F');
          doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(255, 255, 255);
          doc.text('S', marginX + 4.5, y + 6.3, { align: 'center' });

          doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(...INK);
          doc.text('Snag AI — Agency Audit Report', marginX + 13, y + 5.6);

          doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(...MUTED);
          doc.text(`${agencyName}  ·  ${dateStr}`, marginX + 13, y + 10.6);

          y += 16;
        } else {
          doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.setTextColor(...INDIGO);
          doc.text('SNAG AI — AGENCY AUDIT REPORT', marginX, y);
          doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(...FAINT);
          doc.text(`${agencyName}`, pageW - marginX, y, { align: 'right' });
          y += 5;
        }
        doc.setDrawColor(...LINE); doc.setLineWidth(0.3);
        doc.line(marginX, y, pageW - marginX, y);
        y += full ? 9 : 8;
      }

      function ensureSpace(needed) {
        if (y + needed > pageH - marginBottom) {
          doc.addPage();
          y = marginTop;
          drawHeader(false);
        }
      }

      drawHeader(true);

      const score = parseFloat(audit.overallScore) || 0;
      const status = audit.status || 'Good';
      const stColor = STATUS_COLOR[status] || BLUE;
      const r = 11, cx = marginX + r, cy = y + r;

      doc.setDrawColor(...stColor); doc.setLineWidth(1.1);
      doc.circle(cx, cy, r, 'S');
      doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(...stColor);
      doc.text(score.toFixed(1), cx, cy + 1.6, { align: 'center' });

      doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(...FAINT);
      doc.text(`${status.toUpperCase()} AGENCY`, cx + r + 7, cy - 0.5);

      y += r * 2 + 7;

      if (audit.headline) {
        const lines = wrapped(`“${audit.headline}”`, 15, 'times', 'italic');
        doc.setTextColor(...INK);
        doc.text(lines, marginX, y);
        y += lines.length * lineH(15) + 8;
      }

      doc.setDrawColor(...LINE); doc.setLineWidth(0.3);
      doc.line(marginX, y, pageW - marginX, y);
      y += 10;

      (audit.sections || []).forEach(sec => {
        ensureSpace(16);
        doc.setFont('helvetica', 'bold'); doc.setFontSize(11.5); doc.setTextColor(...INK);
        doc.text(sec.label || '', marginX, y);

        const b = BUCKET(sec.score);
        const badgeLabel = `${sec.score}/10`;
        doc.setFont('helvetica', 'bold'); doc.setFontSize(9);
        const bw = doc.getTextWidth(badgeLabel) + 6;
        doc.setFillColor(...b.bg);
        doc.roundedRect(pageW - marginX - bw, y - 4.2, bw, 5.6, 1.4, 1.4, 'F');
        doc.setTextColor(...b.fg);
        doc.text(badgeLabel, pageW - marginX - bw / 2, y - 0.5, { align: 'center' });
        y += 7;

        if (sec.finding) {
          const lines = wrapped(sec.finding, 9.5);
          const h = lines.length * lineH(9.5);
          ensureSpace(h + 4);
          doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(...MUTED);
          doc.text(lines, marginX, y);
          y += h + 4;
        }

        if (sec.fix) {
          const innerW = contentW - 14;
          const richLines = layoutRichWords(doc, sec.fix, 9.5, 'helvetica', innerW);
          const boxH = richLines.length * lineH(9.5) + 11;
          ensureSpace(boxH + 6);
          doc.setFillColor(...INDIGO_BG);
          doc.roundedRect(marginX, y, contentW, boxH, 2, 2, 'F');
          doc.setFillColor(...INDIGO);
          doc.rect(marginX, y, 1.3, boxH, 'F');
          doc.setFont('helvetica', 'bold'); doc.setFontSize(7.3); doc.setTextColor(...INDIGO_DK);
          doc.text('SUGGESTED FIX', marginX + 6, y + 5.5);
          drawRichLines(doc, richLines, marginX + 6, y + 10.3, lineH(9.5), INK, INDIGO, 9.5, 'helvetica');
          y += boxH + 9;
        } else {
          y += 5;
        }
      });

      const wins = audit.topWins || [];
      if (wins.length) {
        const quoteText = `“${wins.join('. ')}.”`;
        const qLines = wrapped(quoteText, 10, 'times', 'italic', contentW - 14);
        const boxH = qLines.length * lineH(10) + 10;
        ensureSpace(boxH + 8);
        doc.setFillColor(...GREEN_BG);
        doc.roundedRect(marginX, y, contentW, boxH, 2, 2, 'F');
        doc.setFillColor(...GREEN);
        doc.rect(marginX, y, 1.3, boxH, 'F');
        doc.setFont('times', 'italic'); doc.setFontSize(10); doc.setTextColor(...INK);
        doc.text(qLines, marginX + 7, y + 7);
        y += boxH + 10;
      }

      const fixes = audit.topFixes || [];
      if (fixes.length) {
        ensureSpace(12);
        doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor(...INK);
        doc.text('What to fix first', marginX, y);
        y += 9;

        fixes.forEach(f => {
          const imp = IMPACT[f.impact] || IMPACT.Medium;
          const lines = wrapped(f.action, 9.8, 'helvetica', 'normal', contentW - 14);
          const textH = lines.length * lineH(9.8);
          ensureSpace(textH + 13);

          doc.setFillColor(...imp.fg);
          doc.circle(marginX + 3, y + 2.4, 3, 'F');
          doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.setTextColor(255, 255, 255);
          doc.text(String(f.priority), marginX + 3, y + 3.5, { align: 'center' });

          doc.setFont('helvetica', 'normal'); doc.setFontSize(9.8); doc.setTextColor(...INK);
          doc.text(lines, marginX + 9, y + 1.6);

          const impLabel = `${(f.impact || '').toUpperCase()} IMPACT`;
          doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5);
          const iw = doc.getTextWidth(impLabel) + 5;
          const impY = y + 1.6 + textH + 2;
          doc.setFillColor(...imp.bg);
          doc.roundedRect(marginX + 9, impY - 3.6, iw, 4.8, 1.2, 1.2, 'F');
          doc.setTextColor(...imp.fg);
          doc.text(impLabel, marginX + 9 + iw / 2, impY - 0.3, { align: 'center' });

          y += textH + 13;
        });
      }

      if (audit.rateInsight) {
        const lines = wrapped(audit.rateInsight, 9, 'times', 'italic');
        const h = lines.length * lineH(9);
        ensureSpace(h + 10);
        doc.setDrawColor(...LINE); doc.setLineWidth(0.3);
        doc.line(marginX, y, pageW - marginX, y);
        y += 7;
        doc.setFont('times', 'italic'); doc.setFontSize(9); doc.setTextColor(...MUTED);
        doc.text(lines, marginX, y);
        y += h;
      }

      const total = doc.internal.getNumberOfPages();
      for (let p = 1; p <= total; p++) {
        doc.setPage(p);
        doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(...FAINT);
        doc.text('Generated by Snag AI', marginX, pageH - 9);
        doc.text(`Page ${p} of ${total}`, pageW - marginX, pageH - 9, { align: 'right' });
      }

      const safeName = String(agencyName).trim().replace(/[^a-z0-9]+/gi, '-').replace(/(^-+|-+$)/g, '') || 'agency';
      doc.save(`SnagAI-Agency-Audit-${safeName}-${new Date().toISOString().slice(0, 10)}.pdf`);

      btn.innerHTML = `<span>Saved ✓</span>`;
    } catch (e) {
      console.log('[SnagAI] Agency PDF export failed:', e.message);
      btn.innerHTML = `<span>Export failed</span>`;
    } finally {
      setTimeout(() => { btn.disabled = false; btn.innerHTML = originalBtnHtml; }, 1800);
    }
  }

  // ── Render — identical shape/logic to profile-reader.js's renderAudit ─────
  function renderAudit(audit) {
    const body = document.getElementById('snagai-agency-audit-body');
    if (!body) return;

    const score  = parseFloat(audit.overallScore) || 0;
    const status = audit.status || 'Good';

    // Status badge colours (Signal palette) — same as profile-reader.js
    const SC = {
      Elite:    { c:'#146B43', bg:'#E3F4EC', dot:'#1F9D63' },
      Strong:   { c:'#146B43', bg:'#E3F4EC', dot:'#1F9D63' },
      Good:     { c:'#14161A', bg:'#F2F1EC', dot:'#6B6F76' },
      Average:  { c:'#8A5A14', bg:'#FDF3DC', dot:'#B7791F' },
      Weak:     { c:'#8A5A14', bg:'#FDF3DC', dot:'#B7791F' },
      Critical: { c:'#A8281C', bg:'#FBE7E4', dot:'#D93A2B' },
    };
    const st = SC[status] || SC.Good;
    const IC = { High:'#A8281C', Medium:'#8A5A14', Low:'#6B6F76' };

    const secBadge = n => {
      const v = parseFloat(n);
      if (!isFinite(v)) return '';
      const b = v >= 8 ? { c:'#146B43', bg:'#E3F4EC' } : v >= 6 ? { c:'#14161A', bg:'#F2F1EC' } : v >= 4 ? { c:'#8A5A14', bg:'#FDF3DC' } : { c:'#A8281C', bg:'#FBE7E4' };
      return `<span class="sn-esec-score" style="color:${b.c};background:${b.bg}">${n}/10</span>`;
    };

    const secsHtml = (audit.sections || []).map(sec => {
      const txt = sec.fix
        ? `${renderSuggestionHTML(sec.finding || '')} — ${renderSuggestionHTML(sec.fix)}`
        : renderSuggestionHTML(sec.finding || '');
      return `<div class="sn-esec"><div class="sn-esec-head"><div class="sn-esec-title">${sec.label}</div>${secBadge(sec.score)}</div><div class="sn-esec-body">${txt}</div></div>`;
    }).join('');

    const RING_R = 36, RING_C = 2 * Math.PI * RING_R;
    const ringPct = Math.max(0, Math.min(1, score / 10));
    const ringHtml = `<svg width="84" height="84" viewBox="0 0 84 84" aria-hidden="true">
        <circle cx="42" cy="42" r="${RING_R}" fill="none" stroke="#F2F1EC" stroke-width="6"/>
        <circle cx="42" cy="42" r="${RING_R}" fill="none" stroke="#FF5A1F" stroke-width="6" stroke-linecap="round" stroke-dasharray="${(RING_C * ringPct).toFixed(2)} ${RING_C.toFixed(2)}"/>
      </svg>`;

    const wins = audit.topWins || [];
    const quoteHtml = wins.length
      ? `<div class="sn-equote"><div class="sn-equote-txt">"${renderSuggestionHTML(wins.join('. '))}."</div></div>`
      : '';

    const fixes = audit.topFixes || [];
    const primary = fixes[0];
    const fixHtml = primary ? `
      <div class="sn-efix">
      <div class="sn-efix-title">What to fix first</div>
      <div class="sn-efix-primary">${renderSuggestionHTML(primary.action)} — <span style="color:${IC[primary.impact] || '#6B6F76'};font-weight:600">${primary.impact} impact, fix this first.</span></div>
      ${fixes.slice(1).map(f => `<div class="sn-efix-secondary">${renderSuggestionHTML(f.action)} — <span style="color:${IC[f.impact] || '#6B6F76'};font-weight:600">${(f.impact||'').toLowerCase()} impact</span></div>`).join('')}
      </div>
    ` : '';

    body.innerHTML = `
      <div class="sn-ehero">
        <div class="sn-escore-row">
          <div class="sn-escore-ring">${ringHtml}<span class="sn-escore-num"><span>${score.toFixed(1)}</span><span class="sn-escore-of">/10</span></span></div>
          <div class="sn-escore-meta">
            <span class="sn-estatus" style="color:${st.c};background:${st.bg};--sn-sdot:${st.dot}">${status} agency</span>
          </div>
        </div>
        ${audit.headline ? `<div class="sn-eheadline">"${audit.headline}"</div>` : ''}
      </div>
      <div class="sn-ebody">
        ${secsHtml}
        ${quoteHtml}
        ${fixHtml}
        ${audit.rateInsight ? `<div class="sn-erate">${renderSuggestionHTML(audit.rateInsight)}</div>` : ''}
      </div>
    `;

    latestAuditResult = audit;
    const exportBtn = document.getElementById('snagai-agency-audit-export');
    if (exportBtn) exportBtn.disabled = false;
  }

  // ── Init ────────────────────────────────────────────────────────────────
  async function init() {
    const slug = location.href.split('/agencies/')[1]?.split('/')[0]?.split('?')[0] || '';
    if (!slug) return;

    // Same gate as profile-reader.js's freelancer flow: the toolbar only
    // ever appears for a URL registered via the options page's Agency
    // Profiles panel (extension/options/modules/agency-urls.js). No in-page
    // "add" prompt — registration happens in the extension UI only.
    const { registeredAgencies = [] } = await local.get(['registeredAgencies']);
    const isRegistered = registeredAgencies.some(a => a?.slug === slug);
    if (!isRegistered) return;

    const lastAuditKey = 'lastAgencyAudit_' + slug;
    const lastAuditProfileKey = lastAuditKey + '_profile';

    async function runAudit(btn) {
      btn.disabled = true;
      const icon = btn.querySelector('.snagai-a-icon');
      icon.innerHTML = `<span class="snagai-a-spin-icon" style="font-size:13px;color:#fff">↻</span>`;
      injectAuditStyles();
      openAuditPanel();
      try {
        const agencyData = await readAgencyData();
        if (!agencyData) throw new Error('Could not read agency data — try refreshing the page.');
        latestAgencyName = agencyData.name || null;

        const profileSnapshotForDiff = { ...agencyData };
        const { [lastAuditKey]: previousAudit, [lastAuditProfileKey]: previousProfileSnapshot } =
          await local.get([lastAuditKey, lastAuditProfileKey]);
        if (previousAudit) agencyData.previousAudit = previousAudit;
        if (previousProfileSnapshot) agencyData.profileChanges = computeAgencyChanges(previousProfileSnapshot, agencyData);

        console.log('[SnagAI] Agency audit request data:', agencyData);
        const audit = await chrome.runtime.sendMessage({ type: 'AUDIT_AGENCY', agency: agencyData });
        if (audit?.error) throw new Error(audit.error);

        renderAudit(audit);
        await local.set({ [lastAuditKey]: audit, [lastAuditProfileKey]: profileSnapshotForDiff });
        icon.innerHTML = AUDIT_ICON_SVG;
        icon.style.background = '#1F9D63';
        btn.disabled = false;
        btn.onclick = () => {
          const p = document.getElementById('snagai-agency-audit-panel');
          if (!p) { openAuditPanel(); renderAudit(audit); }
        };
      } catch(e) {
        const body = document.getElementById('snagai-agency-audit-body');
        if (body) body.innerHTML = `<div style="padding:40px 24px;text-align:center;color:#A8281C;font-size:13px">Audit failed: ${e.message}</div>`;
        icon.innerHTML = `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="3"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;
        icon.style.background = '#D93A2B';
        btn.disabled = false;
      }
    }

    async function runSync() {
      const agencyData = await readAgencyData();
      if (!agencyData) throw new Error('Could not read agency data');
      await local.set({ ['agencyFull_' + slug]: agencyData });
      console.log('[SnagAI] Agency synced:', agencyData.name);
    }

    // Fail-open on a network error — don't hide the button for an entitled
    // user just because GET_STATUS timed out; the server still enforces the
    // real gate when the button is clicked.
    let showAuditBtn = true;
    try {
      const status = await chrome.runtime.sendMessage({ type: 'GET_STATUS' });
      if (status && status.auditLimit === 0) showAuditBtn = false;
    } catch(e) {}

    injectToolbar(runAudit, runSync, showAuditBtn);
  }

  init();
})();
