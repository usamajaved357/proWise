'use strict';

// GET /chrome-store/rating — the extension's public rating on the Chrome Web Store.
// The store has no public ratings API, so this reads the listing page's own
// rating block (server-rendered HTML) and caches the result in memory, so the
// landing page never hits Google directly and Google sees at most one request
// every few hours.

const express = require('express');
const router  = express.Router();

const EXTENSION_ID = process.env.CHROME_EXTENSION_ID || 'ofkoamemnfkojlpbdbpdfpampppgodde';
const LISTING_URL  = `https://chromewebstore.google.com/detail/snag-ai-upwork-proposal-w/${EXTENSION_ID}`;
const REVIEWS_URL  = `${LISTING_URL}/reviews`;
const CACHE_MS       = 6 * 60 * 60 * 1000; // refresh every 6 hours
const RETRY_AFTER_MS = 30 * 60 * 1000;     // after a failed fetch, wait 30 min before trying again

let cache = null;        // last good result
let lastAttempt = 0;
let inFlight = null;

function parseCount(raw) {
  if (!raw) return 0;
  const m = String(raw).trim().replace(/,/g, '').match(/^([\d.]+)\s*([KkMm])?/);
  if (!m) return 0;
  const n = parseFloat(m[1]);
  const mult = m[2] ? (/[Kk]/.test(m[2]) ? 1e3 : 1e6) : 1;
  return Math.round(n * mult);
}

// Exported for tests: pulls the listing's own rating, rating count and user count.
function parseListing(html) {
  // The listing's own rating is the first star image labelled exactly "<n> out of 5 stars".
  // ("You might also like" cards use "Average rating <n> out of 5 stars." instead.)
  const ratingMatch = html.match(/aria-label="([\d.]+) out of 5 stars"/);
  if (!ratingMatch) throw new Error('Rating block not found on listing page');
  const rating = parseFloat(ratingMatch[1]);

  // The count sits in the next text span: "No ratings", "1 rating", "12 ratings", "1.2K ratings".
  const after = html.slice(ratingMatch.index, ratingMatch.index + 6000);
  const countMatch = after.match(/>\s*(No ratings|[\d.,]+[KkMm]?\s+ratings?)\s*</);
  const count = !countMatch || /^No/i.test(countMatch[1]) ? 0 : parseCount(countMatch[1]);

  const usersMatch = html.match(/>\s*([\d.,]+[KkMm]?\+?)\s*<\/span>\s*<span[^>]*>\s*users?\s*</);
  const users = usersMatch ? parseCount(usersMatch[1]) : null;

  return { rating: count > 0 ? Math.round(rating * 10) / 10 : 0, count, users };
}

async function refresh() {
  lastAttempt = Date.now();
  const res = await fetch(LISTING_URL, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36',
      'Accept-Language': 'en-US,en;q=0.9'
    },
    signal: AbortSignal.timeout(10000)
  });
  if (!res.ok) throw new Error(`Chrome Web Store responded ${res.status}`);
  const parsed = parseListing(await res.text());
  cache = { ...parsed, fetchedAt: new Date().toISOString() };
  return cache;
}

async function getRating() {
  const fresh = cache && Date.now() - new Date(cache.fetchedAt).getTime() < CACHE_MS;
  if (fresh) return cache;
  if (Date.now() - lastAttempt < RETRY_AFTER_MS) return cache; // recently failed: serve what we have
  if (!inFlight) inFlight = refresh().catch(e => { console.warn('[chrome-store] rating refresh failed:', e.message); return cache; }).finally(() => { inFlight = null; });
  return inFlight;
}

router.get('/rating', async (req, res) => {
  const data = await getRating();
  res.setHeader('Cache-Control', 'public, max-age=900');
  res.json({
    rating: data ? data.rating : null,
    count: data ? data.count : null,
    users: data ? data.users : null,
    fetchedAt: data ? data.fetchedAt : null,
    listingUrl: LISTING_URL,
    reviewsUrl: REVIEWS_URL
  });
});

module.exports = router;
module.exports.parseListing = parseListing;
