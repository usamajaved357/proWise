// Remembers on this browser that someone signed in, only so the header can say
// "Account" instead of "Sign in". It gives no access: the server decides that.
const KEY = 'snagai-signed-in';
export function signedIn(yes) {
  try {
    if (yes === undefined) return localStorage.getItem(KEY) === '1';
    if (yes) localStorage.setItem(KEY, '1');
    else localStorage.removeItem(KEY);
  } catch {}
  if (yes) relabel();
  return Boolean(yes);
}
function relabel() {
  document.querySelectorAll('[data-account-link]').forEach((a) => { a.textContent = 'Account'; });
}
if (signedIn()) relabel();
