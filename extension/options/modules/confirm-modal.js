// ── Custom confirm dialog — replaces the native window.confirm() popup ───────
let resolveActive = null;

function ensureModal() {
  if (document.getElementById('cf-modal-backdrop')) return;

  const wrap = document.createElement('div');
  wrap.innerHTML = `
    <div id="cf-modal-backdrop" style="display:none;position:fixed;inset:0;background:rgba(20,22,26,.32);z-index:999999;align-items:center;justify-content:center;padding:24px">
      <div style="width:100%;max-width:360px;background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-card);box-shadow:var(--shadow);padding:22px">
        <div id="cf-modal-title" style="font-size:17px;font-weight:700;letter-spacing:-.01em;color:var(--ink);margin-bottom:10px"></div>
        <div id="cf-modal-message" style="font-size:14px;font-weight:400;color:var(--ink-2);line-height:1.6;margin-bottom:22px"></div>
        <div style="display:flex;gap:10px;justify-content:flex-end">
          <button id="cf-modal-cancel" style="padding:9px 16px;border-radius:var(--radius);border:1px solid var(--border);background:var(--surface);color:var(--ink);font-size:13px;font-weight:600;cursor:pointer;font-family:inherit">Cancel</button>
          <button id="cf-modal-confirm" style="padding:9px 18px;border-radius:var(--radius);border:none;background:var(--accent);color:var(--ink);font-size:13px;font-weight:600;cursor:pointer;font-family:inherit">Confirm</button>
        </div>
      </div>
    </div>`;
  document.body.appendChild(wrap.firstElementChild);

  document.getElementById('cf-modal-cancel').addEventListener('click', () => settle(false));
  document.getElementById('cf-modal-confirm').addEventListener('click', () => settle(true));
  document.getElementById('cf-modal-backdrop').addEventListener('click', e => {
    if (e.target.id === 'cf-modal-backdrop') settle(false);
  });
}

function settle(result) {
  const backdrop = document.getElementById('cf-modal-backdrop');
  if (backdrop) backdrop.style.display = 'none';
  if (resolveActive) { resolveActive(result); resolveActive = null; }
}

// Returns a Promise<boolean> — same shape as window.confirm(), so call sites
// just add `await`. `message` supports \n for line breaks.
export function showConfirm({ title = 'Are you sure?', message = '', confirmLabel = 'Confirm', cancelLabel = 'Cancel' } = {}) {
  ensureModal();
  document.getElementById('cf-modal-title').textContent = title;
  document.getElementById('cf-modal-message').innerHTML = message.split('\n').map(line => line || '<br>').join('<br>');
  document.getElementById('cf-modal-confirm').textContent = confirmLabel;
  document.getElementById('cf-modal-cancel').textContent = cancelLabel;
  document.getElementById('cf-modal-backdrop').style.display = 'flex';

  return new Promise(resolve => { resolveActive = resolve; });
}
