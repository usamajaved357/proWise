// Live reviews on the homepage, and the two review dialogs.
// ratings.js hears 'snag:reviews' and works out the average.
import { API_URL } from '../config.js';

function starIconHTML(filled) {
  const path = 'M12 2.5L14.9 8.6L21.6 9.5L16.8 14.1L18 20.8L12 17.6L6 20.8L7.2 14.1L2.4 9.5L9.1 8.6L12 2.5Z';
  return `<svg width="15" height="15" viewBox="0 0 24 24" fill="${filled ? '#F5A524' : '#E1E4EC'}" aria-hidden="true"><path d="${path}"></path></svg>`;
}

const escapeReviewHTML = s => String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');

function reviewByHTML(r) {
  const rating   = Math.max(0, Math.min(5, Math.round(Number(r.rating) || 0)));
  const initials = String(r.name || '?').trim().split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase() || '?';
  return `<span class="ava" aria-hidden="true">${escapeReviewHTML(initials)}</span>
      <span class="rev-who"><b>${escapeReviewHTML(r.name) || 'Verified Customer'}<span class="rev-ok" title="Verified customer"><svg aria-hidden="true"><use href="#i-verified"></use></svg><span class="sr-only">Verified customer</span></span></b>
        <span class="stars" role="img" aria-label="${rating} out of 5 stars">${[1,2,3,4,5].map(i => starIconHTML(i <= rating)).join('')}</span>
        <span class="job">${escapeReviewHTML(r.title) || 'Snag AI Customer'}</span></span>`;
}

function reviewCardHTML(r, i) {
  return `
    <li><figure class="rev">
      <blockquote class="rev-top">
        <svg class="rev-q" viewBox="0 0 32 24" aria-hidden="true"><path d="M0 0h13v13.5C13 19.6 9.600 23 3.500 24L2 20.500c3-.9 4.600-2.700 4.800-5.500H0zM18 0h13v13.500C31 19.600 27.600 23 21.500 24L20 20.500c3-.9 4.600-2.700 4.800-5.500H18z" fill="currentColor"></path></svg>
        <p>${escapeReviewHTML(r.text)}</p>
      </blockquote>
      <figcaption class="rev-by">${reviewByHTML(r)}</figcaption>
      <button type="button" class="rev-more" data-review="${i}" hidden>Read full review</button>
    </figure></li>`;
}

// "Read full review" shows only on cards whose text is cut off
let liveReviews = [];
function syncReviewCards() {
  document.querySelectorAll('#reviews-track .rev').forEach(card => {
    const p = card.querySelector('.rev-top p');
    card.querySelector('.rev-more').hidden = p.scrollHeight <= p.clientHeight + 1;
  });
  syncReviewArrows();
}

function syncReviewArrows() {
  const track = document.getElementById('reviews-track');
  if (!track) return;
  document.getElementById('reviews-prev').hidden = track.scrollLeft <= 4;
  document.getElementById('reviews-next').hidden = track.scrollLeft >= track.scrollWidth - track.clientWidth - 4;
}

function openFullReview(i) {
  const r = liveReviews[i];
  if (!r) return;
  document.getElementById('review-read-body').innerHTML = `<div class="rev-by">${reviewByHTML(r)}</div><p>${escapeReviewHTML(r.text)}</p>`;
  document.getElementById('review-read').showModal();
}

function openReviewDialog() {
  document.getElementById('review-dialog').showModal();
}

function showNoReviews() {
  document.getElementById('reviews-rail').hidden = true;
  document.getElementById('reviews-sub').textContent = 'Real reviews will show up here as soon as verified customers start sharing their experience. Yours could be the first.';
}

function injectAggregateRatingSchema(reviews) {
  // Built from the real reviews just rendered on the page — never a static/guessed
  // number — so this only ever reflects what a visitor can actually see and count.
  if (!reviews.length) return;
  const avg = reviews.reduce((sum, r) => sum + (Number(r.rating) || 0), 0) / reviews.length;
  const schema = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    "name": "Snag AI",
    "applicationCategory": "BrowserApplication",
    "operatingSystem": "Chrome",
    "aggregateRating": {
      "@type": "AggregateRating",
      "ratingValue": avg.toFixed(1),
      "reviewCount": reviews.length
    }
  };
  let tag = document.getElementById('aggregate-rating-schema');
  if (!tag) {
    tag = document.createElement('script');
    tag.type = 'application/ld+json';
    tag.id = 'aggregate-rating-schema';
    document.head.appendChild(tag);
  }
  tag.textContent = JSON.stringify(schema);
}

async function loadLiveReviews() {
  const track = document.getElementById('reviews-track');
  if (!track) return;

  try {
    const res     = await fetch(`${API_URL}/reviews/public`);
    const data    = await res.json();
    const reviews = data.reviews || [];
    if (!reviews.length) { showNoReviews(); return; }

    liveReviews = reviews;
    track.innerHTML = reviews.map(reviewCardHTML).join('');
    track.querySelectorAll('[data-review]').forEach((btn) => btn.addEventListener('click', () => openFullReview(Number(btn.dataset.review))));
    document.getElementById('reviews-rail').hidden = false;
    syncReviewCards();
    injectAggregateRatingSchema(reviews);
    window.dispatchEvent(new CustomEvent('snag:reviews', { detail: reviews }));
  } catch(e) {
    // Network hiccup: show the empty state rather than a broken rail
    showNoReviews();
  }
}

function scrollReviews(direction) {
  const track = document.getElementById('reviews-track');
  if (!track) return;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  track.scrollBy({ left: direction * track.clientWidth, behavior: calm ? 'auto' : 'smooth' });
}

loadLiveReviews();
const track = document.getElementById('reviews-track');
if (track) track.addEventListener('scroll', syncReviewArrows, { passive: true });
window.addEventListener('resize', syncReviewCards);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(syncReviewCards);
// click outside a review dialog closes it
document.querySelectorAll('.rv-dialog').forEach(d => d.addEventListener('click', e => { if (e.target === d) d.close(); }));

document.querySelector('[data-review-open]').addEventListener('click', openReviewDialog);
document.querySelectorAll('[data-reviews-scroll]').forEach((btn) => btn.addEventListener('click', () => scrollReviews(Number(btn.dataset.reviewsScroll))));
document.querySelectorAll('[data-dialog-close]').forEach((el) => el.addEventListener('click', () => el.closest('dialog').close()));
