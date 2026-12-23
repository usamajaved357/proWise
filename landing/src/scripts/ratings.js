import { API_URL } from '../config.js';
import { REVIEWS_URL } from '../data/site.js';

// Ratings: the Chrome Web Store rating once it has ratings, otherwise the
// average of the site's own verified reviews (both real, never hard-coded).
var siteReviews = null, store = null;
function plural(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }
function initials(name) { return String(name || '?').trim().split(/\s+/).map(function (w) { return w[0]; }).join('').slice(0, 2).toUpperCase(); }
function activeRating() {
  if (store && store.count > 0) return { score: store.rating, count: store.count, href: store.reviewsUrl || REVIEWS_URL, ext: true };
  var list = (siteReviews || []).filter(function (r) { return Number(r.rating) > 0; });
  if (!list.length) return null;
  var avg = list.reduce(function (s, r) { return s + Number(r.rating); }, 0) / list.length;
  return { score: Math.round(avg * 10) / 10, count: list.length, href: '#reviews', ext: false };
}
function setText(id, t) { var el = document.getElementById(id); if (el) el.textContent = t; }
function setLink(el, r) {
  el.setAttribute('href', r.href);
  if (r.ext) { el.target = '_blank'; el.rel = 'noopener'; } else { el.removeAttribute('target'); el.removeAttribute('rel'); }
}
function renderRatings() {
  var r = activeRating();
  if (!r) return;
  // line above the header
  var line = document.getElementById('tb-rate');
  if (line) { setText('tb-avg', r.score.toFixed(1)); setText('tb-src', r.ext ? 'rated on Chrome Web Store' : 'rated by verified customers'); setLink(line, r); }
  // reviews summary
  var sum = document.getElementById('rv-summary');
  if (sum) {
    setText('rv-sum-label', r.score >= 4.5 ? 'Excellent' : r.score >= 4 ? 'Great' : r.score >= 3 ? 'Good' : 'Rated');
    setText('rv-sum-score', r.score.toFixed(1));
    setText('rv-sum-link', r.ext ? plural(store.count, 'rating') + ' on Chrome Web Store ›' : plural(r.count, 'verified review'));
    setLink(sum, r.ext ? r : { href: '#reviews-track' });
    var fill = document.querySelector('#rv-sum-stars > span'); if (fill) fill.style.width = (r.score / 5 * 100) + '%';
    var av = document.getElementById('rv-avatars');
    av.innerHTML = '';
    (r.ext ? [] : (siteReviews || [])).slice(0, 4).forEach(function (rv) { var s = document.createElement('span'); s.textContent = initials(rv.name); av.appendChild(s); });
    av.hidden = !av.children.length;
    sum.hidden = false;
  }
}
window.addEventListener('snag:reviews', function (e) { siteReviews = e.detail || []; renderRatings(); });
fetch(API_URL + '/chrome-store/rating').then(function (r) { return r.ok ? r.json() : null; })
  .then(function (d) { if (d) { store = d; renderRatings(); } }).catch(function () {});
