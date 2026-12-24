// Everything the parts of the extension share lives on `Snag`. Loaded first everywhere.
globalThis.Snag = {
  // Installed from the Chrome Web Store: the live site. Loaded from this folder: the site on this computer.
  SITE: 'update_url' in chrome.runtime.getManifest() ? 'https://snagai.pro' : 'http://localhost:5500',
  /** What each feature costs. The server decides; this is only for the labels. */
  COSTS: { letter: 1, job: 1, profile: 10 },
  PACKS: [
    { id: 'credits_200', credits: 200, price: 9, for: 'For applying now and then' },
    { id: 'credits_500', credits: 500, price: 19, for: 'For applying every week' },
    { id: 'credits_1200', credits: 1200, price: 35, for: 'For applying every day', popular: true },
    { id: 'credits_2500', credits: 2500, price: 55, for: 'For agencies and teams' }
  ]
};
