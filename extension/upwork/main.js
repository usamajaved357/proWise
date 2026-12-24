// Runs on every Upwork page and does nothing until one of these opens:
// the job feed or a search, a job, the proposal form, or a profile. Then only the small Snag
// button appears: a page is read when the person presses it. Upwork changes pages without reloading.
{
  const kind = (path) => (Snag.isFeed(path) ? 'showFeed' : /\/proposals\/job\/~\w+\/apply/.test(path) ? 'showForm' : /^\/jobs\/[^/]*~\w+/.test(path) ? 'showJob' : /^\/(freelancers|agencies|ag|fl)\/[^/]+\/?$/.test(path) ? 'showProfile' : null);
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
}
