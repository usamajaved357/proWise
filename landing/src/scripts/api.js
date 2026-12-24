// Talking to our server (/api), and small helpers the account pages share.
export async function api(path, body) {
  let response;
  try {
    response = await fetch(`/api${path}`, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  } catch {
    throw new Error("We can't reach the server. Check your connection and try again.");
  }
  const data = await response.json().catch(() => null);
  if (response.ok && data !== undefined) return data;
  const error = new Error(MESSAGES[data?.code] || (response.status === 429 ? 'Too many tries. Wait a minute, then try again.' : 'Something went wrong. Please try again.'));
  error.code = data?.code;
  error.status = response.status;
  throw error;
}

const MESSAGES = {
  INVALID_EMAIL_OR_PASSWORD: "That email and password don't match.",
  INVALID_PASSWORD: "That isn't your current password.",
  INVALID_EMAIL: 'Enter a valid email address.',
  EMAIL_NOT_VERIFIED: "Confirm your email first. We've just sent you a new link.",
  PASSWORD_TOO_SHORT: 'Use at least 8 characters.',
  PASSWORD_TOO_LONG: 'Use 128 characters or fewer.',
  INVALID_TOKEN: 'This link has expired or was already used. Ask for a new one.',
  SESSION_NOT_FRESH: 'For your safety, sign out, sign in again, then retry.',
  PAYMENTS_OFF: "Payments aren't set up yet.",
  PLAN_NOT_STOPPED: "We couldn't stop your plan, so your account wasn't deleted. Please try again in a minute.",
  SESSION_EXPIRED: 'For your safety, sign out, sign in again, then retry.'
};

/** Show a message in a form (or any .au-msg): kind is "bad" or "ok". */
export function say(box, text, kind = 'bad') {
  box.textContent = text;
  box.dataset.kind = kind;
  box.hidden = !text;
}

/** Run `work` when the form is sent: one at a time, with errors shown in the form. */
export function onSubmit(name, work) {
  const form = document.querySelector(`[data-form="${name}"]`);
  if (!form) return;
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (form.ariaBusy === 'true') return;
    const box = form.querySelector('.au-msg');
    form.ariaBusy = 'true';
    say(box, '');
    try {
      await work(Object.fromEntries(new FormData(form)), form, box);
    } catch (error) {
      say(box, error.message);
    } finally {
      form.ariaBusy = 'false';
    }
  });
}

document.querySelectorAll('[data-show]').forEach((button) => button.addEventListener('click', () => {
  const input = document.getElementById(button.dataset.show), show = input.type === 'password';
  input.type = show ? 'text' : 'password';
  button.textContent = show ? 'Hide' : 'Show';
  button.setAttribute('aria-pressed', String(show));
}));
