// Runs on every Upwork page and does nothing until one of these opens:
// the job feed or a search, a job, the proposal form, or a profile. A job shows its facts by itself, when
// Settings allows it. Everywhere else only the small Snag button appears, and a page is read when the person
// presses it. Upwork changes pages without reloading.
{
  const kind = (path) => ({ feed: 'showFeed', form: 'showForm', job: 'showJob', profile: 'showProfile' })[Snag.pageKind(path)];
  let started, at = '';

  async function look() {
    if (location.pathname === at) return;
    at = location.pathname;
    const show = kind(at);
    if (!show) return started && Snag.clearPanel();
    started ??= Snag.load().then(Snag.startPanel).then(() => { Snag.whoAmI().then(() => Snag.save('user', 'credits')); });
    await started;
    Snag.clearPanel();
    Snag[show]();
  }
  setInterval(look, 600);
  // Back from signing in or paying in another tab.
  document.addEventListener('visibilitychange', () => { if (!document.hidden && started && kind(location.pathname)) Snag.whoAmI().then(() => Snag.save('user', 'credits')); });
  // The button in the toolbar popup does the same as the small button on this page.
  chrome.runtime.onMessage.addListener((message, from, reply) => {
    if (from.id !== chrome.runtime.id || message.type !== 'show') return;
    look().then(() => started && Snag.openPanel(message.step)).then((open) => reply(!!open), () => reply(false));
    return true;
  });
}
