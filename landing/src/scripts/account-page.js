// The account page.
import { showCredits } from './account-billing.js';
import { api, onSubmit, say } from './api.js';
import { signedIn } from './signed-in.js';

const $ = (id) => document.getElementById(id);
const notice = $('ap-notice');
const query = new URLSearchParams(location.search);
let user;

function show() {
  $('ap-name').textContent = user.name;
  $('ap-email').textContent = user.email;
  $('ap-initials').textContent = user.name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  $('name').value = user.name;
  $('email').value = user.email;
}

/** "Chrome on Mac" from the browser's own description. */
function browserName(agent = '') {
  const app = /Edg\//.test(agent) ? 'Edge' : /OPR\//.test(agent) ? 'Opera' : /Firefox\//.test(agent) ? 'Firefox' : /Chrome\//.test(agent) ? 'Chrome' : /Safari\//.test(agent) ? 'Safari' : 'A browser';
  const on = /iPhone|iPad/.test(agent) ? 'iPhone or iPad' : /Android/.test(agent) ? 'Android' : /Mac OS/.test(agent) ? 'Mac' : /Windows/.test(agent) ? 'Windows' : /Linux/.test(agent) ? 'Linux' : '';
  return on ? `${app} on ${on}` : app;
}

async function showSessions() {
  const [sessions, current] = await Promise.all([api('/auth/list-sessions'), api('/auth/get-session')]);
  const mine = current.session.token;
  sessions.sort((a, b) => (b.token === mine) - (a.token === mine) || new Date(b.updatedAt) - new Date(a.updatedAt));
  $('ap-sessions').replaceChildren(...sessions.map((s) => {
    const li = document.createElement('li'), about = document.createElement('span'), b = document.createElement('b'), small = document.createElement('small');
    b.textContent = browserName(s.userAgent ?? '');
    small.textContent = s.token === mine ? 'This browser' : `Signed in ${new Date(s.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'long' })}`;
    about.append(b, small);
    li.append(about);
    if (s.token !== mine) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn btn-ghost btn-sm';
      button.textContent = 'Sign out';
      button.setAttribute('aria-label', `Sign out ${b.textContent}`);
      button.addEventListener('click', () => attempt(async () => { await api('/auth/revoke-session', { token: s.token }); await showSessions(); }));
      li.append(button);
    }
    return li;
  }));
  $('sign-out-others').hidden = sessions.length < 2;
}

async function attempt(work) {
  try { await work(); } catch (error) { say(notice, error.message); }
}

onSubmit('name', async ({ name }, form, box) => {
  await api('/auth/update-user', { name: name.trim() });
  user.name = name.trim();
  show();
  say(box, 'Saved.', 'ok');
});

onSubmit('email', async ({ email }, form, box) => {
  if (email.trim().toLowerCase() === user.email) return say(box, 'That is already your email.');
  await api('/auth/change-email', { newEmail: email.trim(), callbackURL: '/account.html' });
  say(box, `We've sent a link to ${user.email}. Open it, then open the one we send to ${email.trim()}.`, 'ok');
  $('email').value = user.email;
});

onSubmit('password', async ({ current, next }, form, box) => {
  await api('/auth/change-password', { currentPassword: current, newPassword: next, revokeOtherSessions: true });
  form.reset();
  say(box, 'Password changed.', 'ok');
  await showSessions();
});

onSubmit('set-password', async (_, form, box) => {
  await api('/auth/request-password-reset', { email: user.email, redirectTo: '/reset-password.html' });
  say(box, `We've sent a link to ${user.email}.`, 'ok');
});

onSubmit('delete', async ({ confirm }) => {
  await api('/auth/delete-user', confirm ? { password: confirm } : {});
  signedIn(false);
  location.replace('/sign-in.html?done=deleted');
});
const deleting = document.querySelector('[data-form="delete"]');
$('delete-start').addEventListener('click', () => { deleting.hidden = false; $('delete-start').hidden = true; deleting.querySelector('input, button').focus(); });
$('delete-cancel').addEventListener('click', () => { deleting.reset(); deleting.hidden = true; $('delete-start').hidden = false; $('delete-start').focus(); });

$('sign-out').addEventListener('click', () => attempt(async () => { await api('/auth/sign-out', {}); signedIn(false); location.assign('/sign-in.html'); }));
$('sign-out-others').addEventListener('click', () => attempt(async () => { await api('/auth/revoke-other-sessions', {}); await showSessions(); say(notice, 'Signed out everywhere else.', 'ok'); }));

(async () => {
  try {
    ({ user } = await api('/me'));
  } catch (error) {
    if (error.status === 401) {
      signedIn(false);
      const next = new URLSearchParams();
      if (query.has('error')) next.set('error', 'link');
      if (query.has('buy')) next.set('buy', query.get('buy'));
      return location.replace(`/sign-in.html${next.size ? `?${next}` : ''}`);
    }
    $('ap-email').textContent = '';
    return say(notice, error.message);
  }
  show();
  signedIn(true);
  $('ap-body').hidden = false;
  $('account').ariaBusy = 'false';
  if (query.has('error')) say(notice, 'That link has expired or was already used.');
  if (location.search) history.replaceState(null, '', location.pathname);
  attempt(() => showCredits(query));
  await attempt(async () => {
    const ways = await api('/auth/list-accounts');
    const hasPassword = ways.some((w) => w.providerId === 'credential');
    document.querySelector('[data-form="password"]').hidden = !hasPassword;
    document.querySelector('[data-form="set-password"]').hidden = hasPassword;
    if (!hasPassword) document.querySelector('[data-needs-password]').remove();
    await showSessions();
  });
})();
