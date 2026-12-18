// ── Snag AI Job Analysis Sidebar ───────────────────────────────────────────
// Manages the right-side analysis panel UI
// Loaded before content.js via manifest

window.SnagAI = window.SnagAI || {};

// ── Inject sidebar DOM (once per page) ─────────────────────────────────────
window.SnagAI.injectSidebar = function() {
  if (document.getElementById('sn-sidebar')) return;

  const sb = document.createElement('div');
  sb.id = 'sn-sidebar';
  sb.className = 'sn-theme';
  sb.innerHTML = `
    <div class="sn-sb-head">
      <div class="sn-sb-logo">
        <img src="${chrome.runtime.getURL('icons/icon128.png')}" width="30" height="30" alt="">
      </div>
      <div class="sn-sb-head-text">
        <div class="sn-sb-title">Snag AI</div>
        <div class="sn-sb-sub">Job analysis</div>
      </div>
      <button class="sn-sb-close" id="sn-sb-close" title="Close"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>
    </div>
    <div class="sn-sb-body" id="sn-sb-body">
      <div class="sn-sb-placeholder">Click "Analyse job" to get AI-powered scoring for this job.</div>
    </div>
  `;

  document.body.appendChild(sb);

  document.getElementById('sn-sb-close')?.addEventListener('click', SnagAI.closeSidebar);

  // Close on outside click
  document.addEventListener('click', (e) => {
    const sidebar = document.getElementById('sn-sidebar');
    const trigger = document.getElementById('sn-trigger');
    if (!sidebar?.classList.contains('sn-sb-open')) return;
    if (!sidebar.contains(e.target) && !trigger?.contains(e.target)) {
      SnagAI.closeSidebar();
    }
  }, true);
};

// ── Open / Close ────────────────────────────────────────────────────────────
window.SnagAI.openSidebar = function() {
  document.getElementById('sn-sidebar')?.classList.add('sn-sb-open');
};

window.SnagAI.closeSidebar = function() {
  document.getElementById('sn-sidebar')?.classList.remove('sn-sb-open');
};

// ── Show loading state in sidebar body ─────────────────────────────────────
window.SnagAI.showSidebarLoading = function() {
  const body = document.getElementById('sn-sb-body');
  if (!body) return;
  body.innerHTML = `
    <div class="sn-sb-loading-state">
      <div class="sn-sb-spinner"></div>
      <div class="sn-sb-loading-text">Analysing with AI…</div>
      <div class="sn-sb-loading-sub">Reading job, profile and competition signals</div>
    </div>
  `;
};

// ── Show error state ────────────────────────────────────────────────────────
window.SnagAI.showSidebarError = function(msg) {
  const body = document.getElementById('sn-sb-body');
  if (!body) return;
  body.innerHTML = `
    <div class="sn-sb-error-state">
      <div class="sn-sb-error-icon">⚠</div>
      <div class="sn-sb-error-msg">${msg || 'Analysis failed. Try again.'}</div>
    </div>
  `;
};

// ── Render Claude analysis (free-reasoning format) ─────────────────────────
window.SnagAI.renderAnalysis = function(analysis) {
  const body = document.getElementById('sn-sb-body');
  if (!body || !analysis) return;

  const esc = s => SnagAI.esc ? SnagAI.esc(String(s || '')) : String(s || '');

  // Verdict styling — small status badge (dot = status colour, text = darker
  // shade of it for ≥4.5:1 contrast on the soft fill). Primary button is
  // tangerine with ink text; "Apply anyway" on a skip is the white secondary.
  const vMap = {
    'Apply.':           { col: '#146B43', bg: '#E3F4EC', dot: '#1F9D63', btnStyle: 'background:#FF5A1F;color:#14161A;border-color:transparent', btnLabel: 'Apply Now' },
    'Apply carefully.': { col: '#8A5A14', bg: '#FDF3DC', dot: '#B7791F', btnStyle: 'background:#FF5A1F;color:#14161A;border-color:transparent', btnLabel: 'Apply Now' },
    'Skip this.':       { col: '#A8281C', bg: '#FBE7E4', dot: '#D93A2B', btnStyle: 'background:#FFFFFF;color:#14161A;border-color:#E6E4DE',    btnLabel: 'Apply anyway' },
  };
  const vm = vMap[analysis.verdict] || vMap['Apply carefully.'];

  // Competition pressure bar
  // Meters: tangerine fill on a muted track; the word under it stays ink.
  const cpMap = { 'Low': { pct: 18, col: '#FF5A1F' }, 'Moderate': { pct: 45, col: '#FF5A1F' }, 'High': { pct: 72, col: '#FF5A1F' }, 'Extreme': { pct: 92, col: '#FF5A1F' } };
  const cp = cpMap[analysis.competitionPressure] || cpMap['Moderate'];

  // Profile fit bar
  const pfMap = { 'Poor': { pct: 15, col: '#FF5A1F' }, 'Moderate': { pct: 40, col: '#FF5A1F' }, 'Good': { pct: 62, col: '#FF5A1F' }, 'Strong': { pct: 80, col: '#FF5A1F' }, 'Excellent': { pct: 95, col: '#FF5A1F' } };
  const pf = pfMap[analysis.profileFit] || pfMap['Moderate'];

  const concerns  = analysis.concerns  || [];
  const strengths = analysis.strengths || [];

  const jobId    = SnagAI.state.cachedJobId;
  const applyUrl = jobId && jobId !== 'current'
    ? `https://www.upwork.com/nx/proposals/job/${jobId}/apply/` : '#';

  function insight(item, positive) {
    const dot = positive ? '#1F9D63' : '#D93A2B';
    return `<div class="sn-sb-insight">
      <div class="sn-sb-fdot" style="background:${dot}"></div>
      <div class="sn-sb-fbody">
        <div class="sn-sb-fname">${esc(item.title)}</div>
        ${item.detail ? `<div class="sn-sb-fnote">${esc(item.detail)}</div>` : ''}
      </div>
    </div>`;
  }

  body.innerHTML = `
    <!-- Verdict hero -->
    <div class="sn-sb-verdict-hero">
      <div class="sn-sb-verdict-word" style="background:${vm.bg};color:${vm.col};--sn-vdot:${vm.dot}">${esc(analysis.verdict)}</div>
      ${analysis.verdictReason ? `<div class="sn-sb-verdict-reason">${esc(analysis.verdictReason)}</div>` : ''}
    </div>

    <!-- Competition + Profile fit bars — label → bar → word -->
    <div class="sn-sb-score-row">
      <div class="sn-sb-score-cell">
        <div class="sn-sb-slbl">Competition</div>
        <div class="sn-sb-sbar" style="margin-bottom:6px"><div class="sn-sb-sfill" style="width:${cp.pct}%;background:${cp.col}"></div></div>
        <div class="sn-sb-sword">${esc(analysis.competitionPressure)}</div>
      </div>
      <div class="sn-sb-sdivider"></div>
      <div class="sn-sb-score-cell">
        <div class="sn-sb-slbl">You vs the job</div>
        <div class="sn-sb-sbar" style="margin-bottom:6px"><div class="sn-sb-sfill" style="width:${pf.pct}%;background:${pf.col}"></div></div>
        <div class="sn-sb-sword">${esc(analysis.profileFit)}</div>
      </div>
    </div>

    <!-- Concerns -->
    ${concerns.length ? `
      <div class="sn-sb-section">Why you won't win</div>
      ${concerns.map(c => insight(c, false)).join('')}
    ` : ''}

    <!-- Strengths -->
    ${strengths.length ? `
      <div class="sn-sb-section sn-sb-section-green">What's genuinely good</div>
      ${strengths.map(s => insight(s, true)).join('')}
    ` : ''}

    <!-- Hook -->
    ${analysis.hookSuggestion && !analysis.hookSuggestion.toLowerCase().includes('not applicable') ? `
      <div class="sn-sb-hook">
        <span class="sn-sb-hook-label">Open your first 160 chars with</span>
        ${esc(analysis.hookSuggestion.replace(/^Hook\s*\d+\s*[—\-]\s*/i, ''))}
      </div>
    ` : analysis.hookSuggestion ? `
      <div class="sn-sb-hook" style="color:#6B6F76">
        <span class="sn-sb-hook-label">Note</span>
        ${esc(analysis.hookSuggestion)}
      </div>
    ` : ''}

    <div class="sn-sb-apply-row">
      <a class="sn-sb-apply-btn" href="${applyUrl}" target="_blank" style="${vm.btnStyle}">${vm.btnLabel}</a>
    </div>
  `;
};
