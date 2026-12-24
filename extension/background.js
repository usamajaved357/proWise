// The background part: the only place that talks to our server, and the only one
// allowed to read Upwork's own page data.
importScripts('shared/config.js', 'upwork/page-data.js');

const ALLOWED = /^\/(me|credits|credits\/buy|ai\/(letter|letter\/change|job-audit|feed|profile-audit))$/;
const OFFLINE = { code: 'OFFLINE', error: "We can't reach Snag AI. Check your connection and try again." };

/** The person's own sign-in on snagai.pro goes with it. Always answers; problems have a `code`. */
async function api(path, body) {
  if (!ALLOWED.test(path)) return { code: 'UNKNOWN', error: 'Unknown request.' };
  // Chrome puts this script to sleep after 30 quiet seconds. A profile audit can take longer.
  const awake = setInterval(() => chrome.runtime.getPlatformInfo(() => {}), 20_000);
  try {
    const response = await fetch(`${Snag.SITE}/api${path}`, {
      credentials: 'include',
      signal: AbortSignal.timeout(150_000),
      ...(body && { method: 'POST', headers: { 'content-type': 'application/json', 'x-reply': 'early' }, body: JSON.stringify(body) })
    });
    const data = await response.json().catch(() => null);
    if (response.status === 401) await chrome.storage.local.remove(['user', 'credits']);
    if (typeof data?.balance === 'number') await chrome.storage.local.set({ credits: data.balance });
    if (path === '/me' && data?.user) await chrome.storage.local.set({ user: { name: data.user.name, email: data.user.email } });
    if (response.ok && data) return data;
    return { code: data?.code ?? 'FAILED', error: data?.error ?? 'Something went wrong. Please try again.', balance: data?.balance };
  } catch {
    return OFFLINE;
  } finally {
    clearInterval(awake);
  }
}

const PAGES = { dashboard: (view) => chrome.runtime.getURL(`dashboard/dashboard.html#${view ?? 'profile'}`), site: (path) => `${Snag.SITE}/${path}` };

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== chrome.runtime.id) return;
  if (message.type === 'api') {
    api(message.path, message.body).then(reply);
    return true;
  }
  if (message.type === 'open') {
    chrome.tabs.create({ url: PAGES[message.page](message.view) });
    return;
  }
  if (message.type === 'page' && sender.tab && Object.hasOwn(Snag.pageData, message.what)) {
    chrome.scripting.executeScript({ target: { tabId: sender.tab.id }, world: 'MAIN', func: Snag.pageData[message.what] })
      .then((results) => reply(results?.[0]?.result ?? null), () => reply(null));
    return true;
  }
});

chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === 'install') chrome.tabs.create({ url: PAGES.dashboard('profile') });
});
