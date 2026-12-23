// ── Snag AI — Proposal Submission Page ─────────────────────────────────────
// Injects a Zendesk-style chat bot on /nx/proposals/*/apply/
// Reads cached job data, generates CL, injects via Vue input events
(function () {
  'use strict';

  if (!location.href.includes('/nx/proposals/')) return;
  if (document.getElementById('sn-pp-btn')) return;

  // ── Email readiness — red badge + toast on both buttons when the account
  // isn't set up yet, instead of silently failing or a buried error string ──
  let toastTimer = null;
  function showEmailToast(msg) {
    let toast = document.getElementById('sn-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'sn-toast';
      toast.className = 'sn-toast sn-theme';
      document.body.appendChild(toast);
    }
    toast.textContent = msg;
    requestAnimationFrame(() => toast.classList.add('sn-toast-show'));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('sn-toast-show'), 3200);
  }

  async function refreshEmailBadges() {
    const { userEmail, emailVerified } = await chrome.storage.sync.get(['userEmail', 'emailVerified']);
    const ready = !!(userEmail && userEmail.includes('@') && emailVerified);
    document.getElementById('sn-pp-btn')?.classList.toggle('sn-needs-email', !ready);
    document.getElementById('sn-cl-icon')?.classList.toggle('sn-needs-email', !ready);
    return { ready, userEmail };
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'sync' && (changes.userEmail || changes.emailVerified)) refreshEmailBadges();
  });

  // ── Helpers ────────────────────────────────────────────────────────────────

  // Extract job ID from URL: /nx/proposals/job/~XXXX/apply/
  function getJobId() {
    const m = location.href.match(/\/job\/(~[^/?#]+)/);
    return m ? m[1] : null;
  }

  // Inject text into a Vue-controlled textarea
  function vueInject(el, text) {
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
    setter.call(el, text);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  // Get cached job data stored by the job page
  async function getCachedJob() {
    const jobId = getJobId();
    console.log('[SnagAI] Proposal page jobId:', jobId);
    if (!jobId) return null;
    return new Promise(resolve => {
      chrome.storage.local.get([`sn_job_${jobId}`], r => {
        const data = r[`sn_job_${jobId}`] || null;
        console.log('[SnagAI] Cached job data:', data ? 'found' : 'not found');
        resolve(data);
      });
    });
  }

  // Find the CL textarea
  function getCLField() {
    return document.querySelector('.cover-letter-area textarea');
  }

  // Find all client question textareas
  function getQuestionFields() {
    return [...document.querySelectorAll('.questions-area textarea')];
  }

  // Read question labels + fields together
  // All Q&A textareas live inside ONE .questions-area container — iterate textareas directly
  function getQuestions() {
    return getQuestionFields().map((field, i) => {
      // Walk up to find the question block that wraps this specific textarea
      const block = field.closest('[class*="question-block"], [class*="QuestionBlock"]')
                 || field.parentElement?.parentElement
                 || field.parentElement;

      const rawLabel = (
        block?.querySelector('label')?.innerText ||
        block?.querySelector('h4, h3, h2')?.innerText ||
        block?.querySelector('p')?.innerText ||
        `Question ${i + 1}`
      ).trim().replace(/\s+/g, ' ');

      const label = rawLabel.replace(/^\d+[\.\)]\s*/, '').trim();
      return { label, field, existing: field.value || '' };
    });
  }

  // Wait for the cover letter field to appear (SPA lazy render)
  function waitForCLField(cb, timeout = 15000) {
    const start = Date.now();
    const check = () => {
      const el = getCLField();
      if (el) { cb(el); return; }
      if (Date.now() - start > timeout) return;
      setTimeout(check, 400);
    };
    check();
  }

  // ── Logo ───────────────────────────────────────────────────────────────────
  // Real extension icon (icons/icon128.png) — same source used elsewhere
  // (job-match-toast.js) instead of a hand-drawn SVG standing in for it.
  const LOGO_URL = chrome.runtime.getURL('icons/icon128.png');
  const LOGO_SVG = `<img class="sn-pp-icon" src="${LOGO_URL}" width="42" height="42" alt="">`;

  const LOGO_SM = `<img src="${LOGO_URL}" width="28" height="28" alt="">`;

  // ── Inject icon inside the cover letter textarea wrapper ──────────────────
  function injectTextareaIcon(clField, jobData) {
    if (document.getElementById('sn-cl-icon')) return;

    // Use the immediate wrapper (.air3-textarea) — same level as Grammarly icon
    const container = clField.parentElement;
    if (!container) return;

    // Must be positioned so our absolute child renders inside the field boundary
    if (getComputedStyle(container).position === 'static') container.style.position = 'relative';
    // Allow our icon to show above the textarea content
    container.style.overflow = 'visible';

    const icon = document.createElement('button');
    icon.id = 'sn-cl-icon';
    icon.className = 'sn-theme';
    icon.setAttribute('data-tip', 'Write cover letter with Snag AI');
    icon.innerHTML = `
      <img class="sn-cl-svg" src="${LOGO_URL}" width="26" height="26" alt="">
      <span class="sn-email-badge">!</span>
    `;

    container.appendChild(icon);

    // One-time use — once the cover letter has content, the icon disappears
    // and the floating button unlocks (see syncFieldGate). Reappears if the
    // field is cleared, so regenerating from scratch is still possible.
    const syncIconState = () => syncFieldGate(clField);
    clField.addEventListener('input', syncIconState);
    // Check initial state
    syncIconState();

    icon.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      generate(jobData, 'inline');
    });
    return; // skip duplicate appendChild below
  }

  // Exposed so generate() can call them regardless of which flow triggers it
  let _openBox  = () => {};
  let _closeBox = () => {};

  // The floating button and the in-field icon are mutually exclusive, driven
  // by one source of truth (syncFieldGate, below): empty field → in-field
  // icon shown, floating button locked. Field has content (generated by us
  // OR typed/edited by hand) → floating button unlocked, in-field icon
  // hidden. Not tied to a generation event finishing — that left a dead end
  // where the field had content (so the icon hid) but generate() had never
  // actually run, so the floating button never unlocked either.
  function syncFieldGate(clField) {
    const filled = clField.value.trim().length > 0;
    document.getElementById('sn-pp-btn')?.classList.toggle('sn-pp-locked', !filled);
    document.getElementById('sn-cl-icon')?.classList.toggle('sn-cl-filled', filled);
  }

  // ── UI Build ───────────────────────────────────────────────────────────────
  function buildUI(jobData) {
    const hasJob   = !!(jobData?.title || jobData?.description);
    const qFields  = getQuestionFields();
    const hasQs    = qFields.length > 0;
    const statusTxt = hasJob
      ? `Job loaded · ${qFields.length} question${qFields.length !== 1 ? 's' : ''} detected`
      : 'Open the job page first for best results';

    // Floating button
    const btn = document.createElement('button');
    btn.id = 'sn-pp-btn';
    btn.className = 'sn-theme';
    btn.title = 'Snag AI — Write cover letter';
    btn.innerHTML = LOGO_SVG + '<span class="sn-email-badge">!</span>';
    const clFieldNow = getCLField();
    if (!clFieldNow || !clFieldNow.value.trim()) btn.classList.add('sn-pp-locked');

    // Chat box
    const box = document.createElement('div');
    box.id = 'sn-pp-box';
    box.className = 'sn-theme';
    box.innerHTML = `
      <div class="sn-pp-head">
        <div class="sn-pp-head-logo">${LOGO_SM}</div>
        <div class="sn-pp-head-text">
          <div class="sn-pp-head-name">Snag AI</div>
          <div class="sn-pp-head-sub">Cover letter writer</div>
        </div>
        <button class="sn-pp-head-close" id="sn-pp-close" title="Close"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>
      </div>
      <div class="sn-pp-status-bar">
        <div class="sn-pp-status-dot ${hasJob ? '' : 'warn'}" id="sn-pp-dot"></div>
        <span id="sn-pp-status">${statusTxt}</span>
      </div>
      <div class="sn-pp-chips">
        <button class="sn-pp-chip" data-ins="Make it shorter and punchier">Shorter</button>
        <button class="sn-pp-chip" data-ins="Make it more confident and direct">More confident</button>
        <button class="sn-pp-chip" data-ins="Add my hourly rate naturally">Add my rate</button>
        <button class="sn-pp-chip" data-ins="Rewrite the opening line with a stronger hook">Better hook</button>
        ${hasQs ? `<button class="sn-pp-chip" data-ins="Also answer all client questions">Fill questions</button>` : ''}
      </div>
      <div class="sn-pp-compose">
        <div class="sn-pp-compose-wrap">
          <textarea class="sn-pp-input" id="sn-pp-input" placeholder="Shorter, add GitHub, more confident…" rows="1"></textarea>
          <button class="sn-pp-send" id="sn-pp-write" title="Generate cover letter">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
              <path d="M12 19V5" stroke="white" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
              <path d="M5 12l7-7 7 7" stroke="white" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(btn);
    document.body.appendChild(box);

    // ── Event listeners ──────────────────────────────────────────────────────

    _openBox = function() {
      if (box.classList.contains('sn-pp-open') || box.classList.contains('sn-pp-opening')) return;
      btn.classList.add('sn-pp-hidden');
      box.classList.remove('sn-pp-closing');
      box.classList.add('sn-pp-opening');
      // After animation completes, settle into steady open state
      setTimeout(() => {
        box.classList.remove('sn-pp-opening');
        box.classList.add('sn-pp-open');
        document.getElementById('sn-pp-input')?.focus();
      }, 300);
    };

    _closeBox = function() {
      if (!box.classList.contains('sn-pp-open') && !box.classList.contains('sn-pp-opening')) return;
      box.classList.remove('sn-pp-open', 'sn-pp-opening');
      box.classList.add('sn-pp-closing');
      setTimeout(() => {
        box.classList.remove('sn-pp-closing');
        btn.classList.remove('sn-pp-hidden');
      }, 180);
    };

    const openBox  = _openBox;
    const closeBox = _closeBox;

    // Toggle chat box
    btn.addEventListener('click', () => {
      if (btn.classList.contains('sn-pp-loading')) return;
      box.classList.contains('sn-pp-open') ? closeBox() : openBox();
    });

    document.getElementById('sn-pp-close').addEventListener('click', closeBox);

    // Chips fill the input
    box.querySelectorAll('.sn-pp-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        const inp = document.getElementById('sn-pp-input');
        inp.value = chip.dataset.ins;
        inp.focus();
        syncSendBtn(inp);
        autoResize(inp);
      });
    });

    // Auto-resize textarea and sync send button disabled state
    const sendBtn = document.getElementById('sn-pp-write');

    function autoResize(el) {
      el.style.height = 'auto';
      el.style.height = Math.min(el.scrollHeight, 100) + 'px';
    }

    function syncSendBtn(el) {
      sendBtn.disabled = !el.value.trim();
    }

    const inp = document.getElementById('sn-pp-input');
    sendBtn.disabled = true; // disabled by default — empty field

    inp.addEventListener('input', () => {
      autoResize(inp);
      syncSendBtn(inp);
    });

    // Send on Enter (Shift+Enter = newline)
    inp.addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        if (!sendBtn.disabled) generate(jobData, 'chatbot');
      }
    });

    // Write button — chatbot flow
    sendBtn.addEventListener('click', () => generate(jobData, 'chatbot'));
  }

  // ── Generation ─────────────────────────────────────────────────────────────
  // source: 'inline' = textarea icon flow, 'chatbot' = floating button flow
  async function generate(jobData, source = 'chatbot') {
    const { ready, userEmail } = await refreshEmailBadges();
    if (!ready) {
      showEmailToast(userEmail
        ? 'Verify your email in Settings to use Snag AI.'
        : 'Add your email in Settings to use Snag AI.');
      return;
    }

    const btn      = document.getElementById('sn-pp-btn');
    const box      = document.getElementById('sn-pp-box');
    const writeBtn = document.getElementById('sn-pp-write');
    const statusEl = document.getElementById('sn-pp-status');
    const dotEl    = document.getElementById('sn-pp-dot');
    const inp      = document.getElementById('sn-pp-input');
    const clIcon   = document.getElementById('sn-cl-icon');
    const isInline = source === 'inline';

    const instruction  = inp?.value?.trim() || '';
    const clField      = getCLField();
    const existingCL   = clField?.value || '';
    const questions    = getQuestions();
    const qFields      = questions.map(q => q.field);

    // Show progress only on the relevant element for each flow
    if (isInline) {
      if (clIcon) clIcon.classList.add('sn-cl-spinning');
    } else {
      _closeBox();
      setTimeout(() => btn.classList.add('sn-pp-loading'), 220);
    }
    if (writeBtn) writeBtn.disabled = true;

    // Update status
    if (statusEl) statusEl.textContent = 'Generating…';
    if (dotEl) { dotEl.className = 'sn-pp-status-dot'; }

    try {
      // Re-fetch job data fresh in case it was updated
      const freshJob = await getCachedJob();

      // Which profile (freelancer or agency) this uses is resolved entirely
      // in the background via resolvePrimaryEntity() — whichever profile is
      // marked primary on the Profiles page. No mode toggle needed here.

      // Phase 1 — generate cover letter (no questions, fast)
      const result = await chrome.runtime.sendMessage({
        type:      'GENERATE_COVER_LETTER',
        jobData:   freshJob || jobData,
        instruction,
        existingCL,
        questions: [], // questions handled separately after CL injection
      });

      if (result?.error) throw new Error(result.error);

      // Inject cover letter immediately
      const generatedCL = result?.coverLetter || '';
      if (generatedCL && clField) vueInject(clField, generatedCL);

      // Helper to mark generation as done (called after all phases complete)
      // Button lock/unlock is NOT handled here — vueInject() already fired a
      // real 'input' event when the text landed, which syncFieldGate picked
      // up. This only owns the transient spinner→success-flash animation.
      function markDone() {
        if (isInline) {
          if (clIcon) {
            clIcon.classList.remove('sn-cl-spinning');
            clIcon.classList.add('sn-cl-done');
            setTimeout(() => clIcon.classList.remove('sn-cl-done'), 2500);
          }
        } else {
          btn.classList.remove('sn-pp-loading');
          btn.classList.add('sn-pp-done');
          setTimeout(() => btn.classList.remove('sn-pp-done'), 2000);
        }
        if (statusEl) statusEl.textContent = result?.wasRevision
          ? (result?.freeRevision ? 'Revision updated · free' : 'Revision updated · 1 credit used')
          : 'Cover letter ready ✓';
        if (dotEl) dotEl.className = 'sn-pp-status-dot';
      }

      // Phase 2 — answer questions after DOM settles; keep spinner until complete
      setTimeout(async () => {
        const freshQs = getQuestions();

        if (!freshQs.length) {
          // No questions — done immediately
          markDone();
          return;
        }

        console.log('[SnagAI] Phase 2 — answering', freshQs.length, 'questions');

        try {
          const ansResult = await chrome.runtime.sendMessage({
            type:        'GENERATE_COVER_LETTER',
            jobData:     freshJob || jobData,
            instruction: '',
            existingCL:  generatedCL,
            questions:   freshQs.map(q => ({ label: q.label, existing: '' })),
          });

          if (ansResult?.answers?.length) {
            const freshFields = getQuestions().map(q => q.field);
            ansResult.answers.forEach((ans, i) => {
              if (freshFields[i] && ans) vueInject(freshFields[i], ans);
            });
            console.log('[SnagAI] Injected', ansResult.answers.length, 'answers');
          }
        } catch(e) {
          console.error('[SnagAI] Phase 2 error:', e.message);
        }

        // Done after Phase 2 regardless of outcome
        markDone();
      }, 800);

    } catch (err) {
      if (isInline) {
        if (clIcon) clIcon.classList.remove('sn-cl-spinning');
      } else {
        btn.classList.remove('sn-pp-loading');
      }
      if (statusEl) statusEl.textContent = 'Error: ' + (err.message || 'Try again');
      if (dotEl) dotEl.className = 'sn-pp-status-dot err';

      if (!isInline) _openBox();
    }

    if (writeBtn) writeBtn.disabled = false;
  }

  // ── Init ───────────────────────────────────────────────────────────────────
  waitForCLField(async (clField) => {
    const jobData = await getCachedJob();
    buildUI(jobData);
    injectTextareaIcon(clField, jobData);
    refreshEmailBadges();
  });

  // Handle SPA navigation within proposals
  let lastUrl = location.href;
  new MutationObserver(() => {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      if (location.href.includes('/nx/proposals/') && !document.getElementById('sn-pp-btn')) {
        waitForCLField(async () => {
          const jobData = await getCachedJob();
          buildUI(jobData);
          refreshEmailBadges();
        });
      }
    }
  }).observe(document.body, { childList: true, subtree: true });

})();
