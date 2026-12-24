// Sign in, sign up, forgot and reset password.
import { PACKS } from '../data/credits.js';
import { api, onSubmit, say } from './api.js';

const query = new URLSearchParams(location.search);
// Someone who came from a "Buy credits" button: keep the pack with them until they can pay.
const chosen = PACKS.find((pack) => pack.id === query.get('buy'));
const HOME = chosen ? `/account.html?buy=${chosen.id}` : '/account.html';
if (chosen) {
  document.querySelectorAll('.au-form a[href="/sign-in.html"], .au-form a[href="/sign-up.html"]').forEach((a) => { a.href += `?buy=${chosen.id}`; });
  const note = document.querySelector('[data-chosen]');
  if (note) {
    note.querySelector('b').textContent = `${chosen.credits.toLocaleString('en')} credits, $${chosen.price}`;
    note.hidden = false;
  }
}

/** Replace the form with a "check your inbox" note. */
function done(heading, text) {
  const card = document.querySelector('.au-form');
  card.innerHTML = '<div class="au-done"><svg aria-hidden="true"><use href="#i-s-ok"></use></svg><h1 tabindex="-1"></h1><p></p><a class="btn btn-ghost" href="/sign-in.html">Go to sign in</a></div>';
  card.querySelector('h1').textContent = heading;
  card.querySelector('p').textContent = text;
  card.querySelector('h1').focus();
}

onSubmit('sign-in', async ({ email, password }) => {
  await api('/auth/sign-in/email', { email, password, callbackURL: HOME });
  location.assign(HOME);
});

onSubmit('sign-up', async ({ name, email, password }) => {
  await api('/auth/sign-up/email', { name: name.trim(), email, password, callbackURL: HOME });
  done('Check your inbox', `We've sent a link to ${email}. Open it to finish. It works for 1 hour.`);
});

onSubmit('forgot', async ({ email }) => {
  await api('/auth/request-password-reset', { email, redirectTo: '/reset-password.html' });
  done('Check your inbox', `If ${email} has an account, a link is on its way. It works for 1 hour.`);
});

onSubmit('reset', async ({ password }) => {
  await api('/auth/reset-password', { newPassword: password, token: query.get('token') });
  location.assign('/sign-in.html?done=password');
});

// What brought the visitor here
const box = document.querySelector('.au-msg');
const form = document.querySelector('[data-form]')?.dataset.form;
if (form === 'reset' && query.has('new')) { // finishing an account that was never confirmed
  document.querySelector('.au-form h1').textContent = 'Choose your password';
  document.querySelector('.au-form .au-sub').textContent = 'One step left. Then your account is ready.';
}
if (form === 'reset' && !query.get('token')) {
  say(box, 'This link has expired or was already used. Ask for a new one.');
  document.querySelector('[data-form="reset"]').querySelectorAll('.au-field, .btn').forEach((el) => el.remove());
  box.insertAdjacentHTML('afterend', '<a class="btn btn-primary" href="/forgot-password.html">Send a new link</a>');
} else if (query.get('done') === 'password') say(box, 'Your new password is saved. Sign in with it.', 'ok');
else if (query.get('done') === 'deleted') say(box, 'Your account has been deleted.', 'ok');
else if (query.get('error') === 'link') say(box, "That link has expired. Sign in and we'll send you a new one.");
else if (query.get('error')) say(box, "Google sign-in didn't work. Please try again.");

// Continue with Google, once it is set up
const google = document.querySelector('[data-google]');
if (google) {
  api('/options').then((options) => { google.hidden = !options.google; }).catch(() => {});
  google.querySelector('button').addEventListener('click', async () => {
    try {
      const { url } = await api('/auth/sign-in/social', { provider: 'google', callbackURL: HOME, errorCallbackURL: '/sign-in.html' });
      location.assign(url);
    } catch (error) {
      say(box, error.message);
    }
  });
}
