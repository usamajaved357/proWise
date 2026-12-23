// The support chat: topics, search, answers, and sending a message to the team.
// Its words are in data/support-answers.js.
import { API_URL } from '../config.js';
import { REVIEWS_URL } from '../data/site.js';
import { SUPPORT_TREE } from '../data/support-answers.js';
import { SP_ICON, SUPPORT_ICONS } from './support-icons.js';

// ── State ─────────────────────────────────────────────────────────────
let supportPanelOpen      = false;
let supportInputMode      = null; // null | 'email' | 'message'
let supportCollectedEmail = '';
let supportLastCategory   = null;
let supportViewedQuestions = new Set();
let supportTranscript      = [];
let supportPendingAttachments = []; // [{ name, size, type, dataBase64, dataUrl }]
const SUPPORT_POPULAR = [['billing', 0], ['account', 1], ['proposals', 0]];
// Home tiles, with short names that fit one line. "Report a bug" and
// "Message our team" are the two buttons at the bottom of the home screen.
const SUPPORT_HOME_TOPICS = [['billing', 'Billing'], ['account', 'Account & sync'], ['proposals', 'Cover letters'], ['audits', 'Audits']];
const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;
const MAX_ATTACHMENT_COUNT = 4;
const MAX_ATTACHMENT_TOTAL_BYTES = 15 * 1024 * 1024;

function escapeSupportHTML(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

function formatBytes(n) {
  if (n < 1024) return n + ' B';
  if (n < 1024 * 1024) return Math.round(n / 1024) + ' KB';
  return (n / (1024 * 1024)).toFixed(1) + ' MB';
}

// ── Open / close ──────────────────────────────────────────────────────
function toggleSupportWidget(forceOpen) {
  supportPanelOpen = typeof forceOpen === 'boolean' ? forceOpen : !supportPanelOpen;
  const panel = document.getElementById('support-panel');
  const fab   = document.getElementById('support-fab');
  panel.classList.toggle('is-open', supportPanelOpen);
  panel.setAttribute('aria-hidden', supportPanelOpen ? 'false' : 'true');
  fab.classList.toggle('is-open', supportPanelOpen);
  fab.setAttribute('aria-expanded', supportPanelOpen ? 'true' : 'false');
  fab.setAttribute('aria-label', supportPanelOpen ? 'Close support chat' : 'Open support chat');
  document.body.classList.toggle('sp-locked', supportPanelOpen);
  if (supportPanelOpen) {
    renderSupportTopicsList();
    showSupportHome();
    setTimeout(() => { const f = document.getElementById('support-search-field'); if (f && window.innerWidth > 560) f.focus(); }, 180);
  } else {
    fab.focus({ preventScroll: true });
  }
}
function closeSupportWidget() { toggleSupportWidget(false); }

document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && supportPanelOpen) closeSupportWidget(); });

// ── Composer helpers ──────────────────────────────────────────────────
function hideInlineInput() {
  const row = document.getElementById('support-inline-input-row');
  row.style.display = 'none';
  row.innerHTML = '';
  hideInlineError();
  clearPendingAttachments();
  supportInputMode = null;
}

function clearPendingAttachments() {
  supportPendingAttachments = [];
  renderAttachmentPreview();
}

function removePendingAttachment(index) {
  supportPendingAttachments.splice(index, 1);
  renderAttachmentPreview();
  scrollThreadToBottom();
}

function renderAttachmentPreview() {
  const preview = document.getElementById('support-attachment-preview');
  if (!supportPendingAttachments.length) { preview.style.display = 'none'; preview.innerHTML = ''; return; }
  preview.style.display = 'flex';
  preview.innerHTML = supportPendingAttachments.map((a, i) => `
    <div class="sp-file">
      <img src="${a.dataUrl}" alt="">
      <div class="sp-file-meta"><b>${escapeSupportHTML(a.name)}</b><span>${formatBytes(a.size)}</span></div>
      <button type="button" data-remove-index="${i}" aria-label="Remove ${escapeSupportHTML(a.name)}">${SP_ICON.remove}</button>
    </div>`).join('');
  preview.querySelectorAll('[data-remove-index]').forEach(btn => {
    btn.onclick = () => removePendingAttachment(Number(btn.dataset.removeIndex));
  });
}

function handleAttachmentFiles(fileList) {
  const files = Array.from(fileList || []);
  if (!files.length) return;
  // FileReader is async, so pushes to supportPendingAttachments land later —
  // track the count/size synchronously here rather than reading the array
  // mid-loop, otherwise every file in one batch sees the same stale length.
  let queuedCount = supportPendingAttachments.length;
  let runningTotal = supportPendingAttachments.reduce((sum, a) => sum + a.size, 0);
  for (const file of files) {
    if (queuedCount >= MAX_ATTACHMENT_COUNT) {
      showInlineError(`You can attach up to ${MAX_ATTACHMENT_COUNT} images.`);
      break;
    }
    if (!file.type.startsWith('image/')) { showInlineError('Attachments must be an image (PNG, JPG, WEBP or GIF).'); continue; }
    if (file.size > MAX_ATTACHMENT_BYTES) { showInlineError('Each image must be under 5MB.'); continue; }
    if (runningTotal + file.size > MAX_ATTACHMENT_TOTAL_BYTES) { showInlineError('That’s too much combined — attachments must total under 15MB.'); continue; }
    runningTotal += file.size;
    queuedCount += 1;
    const reader = new FileReader();
    reader.onload = () => {
      supportPendingAttachments.push({
        name: file.name,
        size: file.size,
        type: file.type,
        dataBase64: reader.result.split(',')[1],
        dataUrl: reader.result
      });
      renderAttachmentPreview();
      scrollThreadToBottom();
    };
    reader.readAsDataURL(file);
  }
}

function hideInlineError() {
  const err = document.getElementById('support-inline-error');
  err.style.display = 'none';
  err.textContent = '';
  const box = document.querySelector('#support-inline-input-row .sp-composer');
  if (box) box.classList.remove('has-error');
}

function showInlineError(text) {
  const err = document.getElementById('support-inline-error');
  err.textContent = text;
  err.style.display = 'block';
  const box = document.querySelector('#support-inline-input-row .sp-composer');
  if (box) box.classList.add('has-error');
  const field = document.getElementById('support-inline-field');
  if (field) field.focus();
  scrollThreadToBottom();
}

function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
}

// ── Views ─────────────────────────────────────────────────────────────
function showSupportHome() {
  document.getElementById('support-panel').classList.remove('in-chat');
  document.getElementById('support-home-greeting').style.display = 'block';
  document.getElementById('support-home-body').style.display = 'block';
  const thread = document.getElementById('support-thread');
  thread.style.display = 'none';
  thread.innerHTML = '';
  hideInlineInput();
  document.getElementById('support-search-field').value = '';
  supportTranscript = [];
}

function showSupportChat() {
  document.getElementById('support-panel').classList.add('in-chat');
  document.getElementById('support-home-greeting').style.display = 'none';
  document.getElementById('support-home-body').style.display = 'none';
  const thread = document.getElementById('support-thread');
  thread.style.display = 'flex';
  thread.innerHTML = '';
  hideInlineInput();
}

function supportGoHome() { showSupportHome(); }

function logSupportStep(text) {
  supportTranscript.push(text);
}

function renderSupportTopicsList() {
  const list = document.getElementById('support-topics-list');
  if (list.dataset.rendered) return;
  list.dataset.rendered = '1';
  list.innerHTML = SUPPORT_HOME_TOPICS.map(([id, label]) => `
    <button type="button" class="sp-topic" data-topic="${id}">
      <span class="sp-topic-ic">${SUPPORT_ICONS[id]}</span>
      <span class="sp-topic-label">${label.replace('&', '&amp;')}</span>
    </button>`).join('');
  list.querySelectorAll('button').forEach(btn => { btn.onclick = () => selectSupportTopic(btn.dataset.topic); });

  const pop = document.getElementById('support-popular-list');
  if (pop) {
    pop.innerHTML = SUPPORT_POPULAR.map(([t, i]) => `
      <button type="button" class="sp-q" data-topic="${t}" data-q="${i}"><span>${SUPPORT_TREE[t].qas[i].q}</span>${SP_ICON.chevron}</button>`).join('');
    pop.querySelectorAll('button').forEach(btn => { btn.onclick = () => openSupportQuestion(btn.dataset.topic, Number(btn.dataset.q)); });
  }
}

function scrollThreadToBottom() {
  const thread = document.getElementById('support-thread');
  thread.scrollTop = thread.scrollHeight;
  requestAnimationFrame(() => { thread.scrollTop = thread.scrollHeight; });
  setTimeout(() => { thread.scrollTop = thread.scrollHeight; }, 80);
}

// ── Messages ──────────────────────────────────────────────────────────
function botRow(contentEl) {
  const row = document.createElement('div');
  row.className = 'sp-row bot';
  const ava = document.createElement('img');
  ava.className = 'sp-ava'; ava.src = '/assets/logo.svg'; ava.alt = '';
  row.appendChild(ava);
  row.appendChild(contentEl);
  return row;
}

function showTypingIndicator() {
  const thread = document.getElementById('support-thread');
  const dots = document.createElement('div');
  dots.className = 'sp-typing';
  dots.setAttribute('aria-label', 'Snag AI is typing');
  dots.innerHTML = '<span></span><span></span><span></span>';
  const row = botRow(dots);
  thread.appendChild(row);
  scrollThreadToBottom();
  return row;
}

function addUserMessage(text) {
  const thread = document.getElementById('support-thread');
  const row = document.createElement('div');
  row.className = 'sp-row user';
  const bubble = document.createElement('div');
  bubble.className = 'msg-user2';
  bubble.textContent = text;
  row.appendChild(bubble);
  thread.appendChild(row);
  scrollThreadToBottom();
}

function addUserAttachmentThumbnails(attachments) {
  if (!attachments || !attachments.length) return;
  const thread = document.getElementById('support-thread');
  const row = document.createElement('div');
  row.className = 'sp-row user sp-thumbs';
  attachments.forEach(a => {
    const img = document.createElement('img');
    img.src = a.dataUrl;
    img.alt = a.name;
    img.title = `${a.name} (${formatBytes(a.size)})`;
    row.appendChild(img);
  });
  thread.appendChild(row);
  scrollThreadToBottom();
}

function addBotMessage(text, then) {
  const thread = document.getElementById('support-thread');
  const typingRow = showTypingIndicator();
  setTimeout(() => {
    typingRow.remove();
    const bubble = document.createElement('div');
    bubble.className = 'msg-bot2';
    bubble.innerHTML = text;
    thread.appendChild(botRow(bubble));
    scrollThreadToBottom();
    if (then) then();
  }, 550);
}

function lockChoices(wrap, picked) {
  wrap.querySelectorAll('button').forEach(b => { b.disabled = true; if (b !== picked) b.classList.add('is-dim'); });
  if (picked) picked.classList.add('is-picked');
}

function addOptionsList(options) {
  const thread = document.getElementById('support-thread');
  const wrap = document.createElement('div');
  wrap.className = 'sp-options';
  options.forEach(opt => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'sp-q' + (opt.variant ? ' ' + opt.variant : '');
    btn.innerHTML = `${opt.icon ? `<span class="sp-q-ic">${opt.icon}</span>` : ''}<span>${opt.label}</span>${SP_ICON.chevron}`;
    btn.onclick = () => { lockChoices(wrap, btn); opt.onClick(); };
    wrap.appendChild(btn);
  });
  thread.appendChild(wrap);
  scrollThreadToBottom();
}

function addPills(options, variant) {
  const thread = document.getElementById('support-thread');
  const wrap = document.createElement('div');
  wrap.className = 'sp-pills' + (variant === 'connect' ? ' connect' : '');
  options.forEach(opt => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'sp-pill' + (opt.primary || variant === 'connect' ? ' primary' : '');
    btn.innerHTML = (opt.icon ? `<span class="sp-pill-ic">${opt.icon}</span>` : '') + `<span>${opt.label}</span>`;
    btn.onclick = () => { if (!opt.keep) lockChoices(wrap, btn); opt.onClick(); };
    wrap.appendChild(btn);
  });
  thread.appendChild(wrap);
  scrollThreadToBottom();
}

function addInlineInput(mode) {
  supportInputMode = mode;
  const row = document.getElementById('support-inline-input-row');
  const isEmail = mode === 'email';
  row.innerHTML = `
    ${isEmail ? '<div class="sp-composer-hint">Where should we reply?</div>' : '<div class="sp-composer-hint">Describe the issue. You can attach screenshots.</div>'}
    <div class="sp-composer">
      ${isEmail ? '' : `<button id="support-attach-btn" type="button" class="sp-icon-btn" aria-label="Attach an image">${SP_ICON.attach}</button>
      <input id="support-attach-file" type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden>`}
      ${isEmail
        ? '<input id="support-inline-field" type="email" inputmode="email" autocomplete="email" placeholder="you@example.com" aria-label="Your email">'
        : '<textarea id="support-inline-field" rows="1" placeholder="What\'s going on?" aria-label="Your message"></textarea>'}
      <button id="support-inline-send" type="button" class="sp-send" aria-label="Send">${SP_ICON.send}</button>
    </div>`;
  row.style.display = 'block';
  hideInlineError();
  scrollThreadToBottom();
  const field = row.querySelector('#support-inline-field');
  const send  = row.querySelector('#support-inline-send');
  const syncSend = () => send.classList.toggle('is-ready', field.value.trim().length > 0 || supportPendingAttachments.length > 0);
  field.focus();
  send.onclick = () => handleInlineInputSubmit();
  if (!isEmail) {
    const attachBtn  = document.getElementById('support-attach-btn');
    const attachFile = document.getElementById('support-attach-file');
    attachBtn.onclick = () => attachFile.click();
    attachFile.onchange = () => { handleAttachmentFiles(attachFile.files); attachFile.value = ''; setTimeout(syncSend, 120); };
  }
  field.addEventListener('input', () => {
    hideInlineError();
    syncSend();
    if (!isEmail) {
      field.style.height = 'auto';
      field.style.height = Math.min(field.scrollHeight, 120) + 'px';
      scrollThreadToBottom();
    }
  });
  field.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleInlineInputSubmit(); }
  });
}

function handleInlineInputSubmit() {
  const row   = document.getElementById('support-inline-input-row');
  const field = document.getElementById('support-inline-field');
  const value = field.value.trim();

  if (supportInputMode === 'email') {
    if (!value) return;
    if (!isValidEmail(value)) {
      showInlineError("That doesn't look like a valid email — please enter a correct email address.");
      return;
    }
    supportCollectedEmail = value;
    row.style.display = 'none';
    row.innerHTML = '';
    addUserMessage(value);
    addBotMessage("Thanks! Now tell me what's going on.", () => addInlineInput('message'));
    return;
  }

  if (supportInputMode === 'message') {
    const attachments = supportPendingAttachments.slice();
    if (!attachments.length && value.length < 5) {
      if (value.length) showInlineError('Add a little more detail so we can help.');
      return;
    }
    const finalMessage = value || (attachments.length > 1 ? 'See attached images.' : 'See attached image.');
    row.style.display = 'none';
    row.innerHTML = '';
    hideInlineError();
    addUserAttachmentThumbnails(attachments);
    if (value) addUserMessage(value);
    clearPendingAttachments();
    submitSupportRequest(supportCollectedEmail, finalMessage, attachments);
  }
}

const searchField = document.getElementById('support-search-field');
if (searchField) searchField.addEventListener('keydown', (e) => { if (e.key === 'Enter') submitSupportSearch(); });

// ── Search: match the question against every FAQ answer ──────────────
function findSupportMatches(query) {
  const words = query.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(w => w.length > 2);
  if (!words.length) return [];
  const hits = [];
  Object.keys(SUPPORT_TREE).forEach(t => {
    SUPPORT_TREE[t].qas.forEach((item, i) => {
      const q = item.q.toLowerCase(), a = item.a.toLowerCase();
      let score = 0;
      words.forEach(w => { if (q.includes(w)) score += 3; else if (a.includes(w)) score += 1; });
      if (score) hits.push({ t, i, score });
    });
  });
  return hits.sort((x, y) => y.score - x.score).slice(0, 3);
}

function submitSupportSearch() {
  const query = document.getElementById('support-search-field').value.trim();
  if (!query) return;
  document.getElementById('support-search-field').value = '';
  showSupportChat();
  logSupportStep(`Searched: "${query}"`);
  addUserMessage(query);
  const hits = findSupportMatches(query);
  const browse = { label: 'Browse all topics', icon: SP_ICON.grid, variant: 'muted', onClick: () => {
    addBotMessage('Pick a topic:', () => addOptionsList(Object.keys(SUPPORT_TREE).map(id => ({ label: SUPPORT_TREE[id].label, onClick: () => selectSupportTopic(id) }))));
  } };
  if (hits.length) {
    addBotMessage('Here’s what I found:', () => {
      addOptionsList(hits.map(h => ({ label: SUPPORT_TREE[h.t].qas[h.i].q, onClick: () => { supportLastCategory = h.t; supportViewedQuestions = new Set(); selectSupportQuestion(h.t, h.i); } })).concat([browse]));
    });
  } else {
    addBotMessage("I couldn't find an exact answer. Pick a topic, or message our team:", () => {
      addOptionsList(Object.keys(SUPPORT_TREE).map(id => ({ label: SUPPORT_TREE[id].label, onClick: () => selectSupportTopic(id) })));
    });
  }
}

function openSupportQuestion(topicId, qIndex) {
  supportLastCategory = topicId;
  supportViewedQuestions = new Set();
  showSupportChat();
  selectSupportQuestion(topicId, qIndex);
}

function showTalkToAgentPill() {
  logSupportStep('Ran out of matching FAQ answers, offered to talk to a human.');
  addBotMessage("That's everything I've got on this topic. Want to talk to a real person?", () => {
    addPills([{ label: 'Talk to our team', icon: SP_ICON.agent, onClick: () => addInlineInput('email') }], 'connect');
  });
}

function selectSupportTopic(id) {
  const topic = SUPPORT_TREE[id];
  supportLastCategory = id;
  supportViewedQuestions = new Set();
  showSupportChat();
  logSupportStep(`Selected topic: "${topic.label}"`);
  addUserMessage(topic.label);
  if (!topic.qas.length) {
    addBotMessage("Got it. Tell us more and we'll route it to a human.", () => addInlineInput('email'));
    return;
  }
  addBotMessage('Common questions on this topic:', () => {
    addOptionsList(topic.qas.map((item, i) => ({ label: item.q, onClick: () => selectSupportQuestion(id, i) }))
      .concat([{ label: 'Something else? Talk to our team', icon: SP_ICON.agent, variant: 'muted', onClick: () => { logSupportStep('Chose to contact the team from the topic list.'); addUserMessage('Talk to our team'); addBotMessage("Sure. What's the best email to reach you?", () => addInlineInput('email')); } }]));
  });
}

function selectSupportQuestion(topicId, qIndex) {
  const topic = SUPPORT_TREE[topicId];
  const item  = topic.qas[qIndex];
  supportViewedQuestions.add(qIndex);
  logSupportStep(`Clicked FAQ: "${item.q}"`);
  addUserMessage(item.q);
  addBotMessage(item.a, () => {
    addBotMessage('Did that answer your question?', () => {
      addPills([
        { label: 'Yes, thanks', icon: SP_ICON.thumb, onClick: () => onSupportFeedbackYes() },
        { label: 'No, I need more help', icon: SP_ICON.help, onClick: () => onSupportFeedbackNo(topicId) }
      ]);
    });
  });
}

function onSupportFeedbackYes() {
  logSupportStep('Marked the FAQ answer as helpful (resolved without agent).');
  addUserMessage('Yes, thanks');
  addBotMessage('Glad that helped! Anything else?', () => {
    addPills([
      { label: 'Rate us on Chrome Web Store', icon: SP_ICON.star, primary: true, keep: true, onClick: () => { logSupportStep('Opened the Chrome Web Store reviews page.'); window.open(REVIEWS_URL, '_blank', 'noopener'); } },
      { label: 'Back to topics', icon: SP_ICON.grid, onClick: () => showSupportHome() }
    ]);
  });
}

function onSupportFeedbackNo(topicId) {
  logSupportStep('Said the FAQ answer did not help.');
  addUserMessage('No, I need more help');
  const topic     = SUPPORT_TREE[topicId];
  const remaining = topic.qas.map((_, i) => i).filter(i => !supportViewedQuestions.has(i));
  if (!remaining.length) {
    showTalkToAgentPill();
    return;
  }
  addBotMessage('No worries, here are a few other things that might help:', () => {
    addOptionsList(remaining.map(i => ({ label: topic.qas[i].q, onClick: () => selectSupportQuestion(topicId, i) }))
      .concat([{ label: 'Talk to our team', icon: SP_ICON.agent, variant: 'muted', onClick: () => { logSupportStep('Chose to contact the team after an unhelpful answer.'); addUserMessage('Talk to our team'); addBotMessage("Sure. What's the best email to reach you?", () => addInlineInput('email')); } }]));
  });
}

async function submitSupportRequest(email, message, attachments) {
  const category = supportLastCategory ? SUPPORT_TREE[supportLastCategory].label : 'General';
  addBotMessage('Sending this to our team…');
  try {
    const body = { email, category, message, transcript: supportTranscript };
    if (attachments && attachments.length) {
      body.attachments = attachments.map(a => ({ filename: a.name, contentType: a.type, dataBase64: a.dataBase64 }));
    }
    const res  = await fetch(`${API_URL}/support/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Something went wrong.');
    addBotMessage(`Thanks! Your message is with our team. We'll reply to <b>${escapeSupportHTML(email)}</b> soon.`, () => {
      addPills([{ label: 'Back to topics', icon: SP_ICON.grid, onClick: () => showSupportHome() }]);
    });
  } catch(e) {
    addBotMessage(escapeSupportHTML(e.message), () => addPills([{ label: 'Try again', icon: SP_ICON.retry, onClick: () => addInlineInput('message') }], 'connect'));
  }
}

// ── Buttons on the page ───────────────────────────────────────────────
function onClick(selector, handler) {
  document.querySelectorAll(selector).forEach((el) => el.addEventListener('click', () => handler(el)));
}
onClick('[data-support-open]', () => toggleSupportWidget(true));
onClick('[data-support-toggle]', () => toggleSupportWidget());
onClick('[data-support-close]', closeSupportWidget);
onClick('[data-support-home]', supportGoHome);
onClick('[data-support-search]', submitSupportSearch);
onClick('[data-support-topic]', (el) => selectSupportTopic(el.dataset.supportTopic));
