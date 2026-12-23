// write-review.html?token=...&email=...: the form behind the link in the review email.
import { API_URL } from '../config.js';
import { REVIEWS_URL } from '../data/site.js';

const params = new URLSearchParams(window.location.search);
const token  = params.get('token') || '';
const email  = params.get('email') || '';
const card   = document.getElementById('review-card');
let selectedRating = 0;

function renderError(message) {
  card.innerHTML = `
    <div class="rv-ic bad"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 6L18 18M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"></path></svg></div>
    <h1>Can't open this link</h1>
    <p>${message}</p>
    <a href="/" class="btn btn-primary">Back to home</a>
  `;
}

function renderSuccess(message) {
  card.innerHTML = `
    <div class="rv-ic ok"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 12.5L9.5 18L20 6" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"></path></svg></div>
    <h1>Thank you!</h1>
    <p>${message}</p>
    <div class="rv-store">
      <b>One more favour?</b>
      <span>A quick rating on the Chrome Web Store helps other freelancers find Snag AI.</span>
      <a href="${REVIEWS_URL}" target="_blank" rel="noopener" class="btn btn-primary btn-block"><svg viewBox="0 0 24 24" aria-hidden="true" width="16" height="16"><path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z" fill="currentColor"></path></svg>Rate us on Chrome Web Store</a>
    </div>
    <a href="/" class="btn btn-ghost btn-block">Back to home</a>
  `;
}

function starSvg(filled) {
  return `<svg width="32" height="32" viewBox="0 0 24 24" fill="${filled ? '#F5A524' : 'none'}" stroke="${filled ? '#F5A524' : '#C2C7D2'}" stroke-width="1.4" aria-hidden="true"><path d="M12 2.5L14.9 8.6L21.6 9.5L16.8 14.1L18 20.8L12 17.6L6 20.8L7.2 14.1L2.4 9.5L9.1 8.6L12 2.5Z"></path></svg>`;
}

function renderStars() {
  const row = document.getElementById('star-row');
  row.innerHTML = '';
  for (let i = 1; i <= 5; i++) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'star-btn';
    btn.setAttribute('aria-label', i + (i === 1 ? ' star' : ' stars'));
    btn.innerHTML = starSvg(i <= selectedRating);
    btn.onclick = () => { selectedRating = i; renderStars(); };
    row.appendChild(btn);
  }
}

function renderForm() {
  card.innerHTML = `
    <div class="kicker">Verified customer</div>
    <h1>Write your review</h1>
    <p>Verified purchase &middot; ${email}</p>
    <div id="star-row" class="rv-stars" role="group" aria-label="Rating"></div>
    <div class="rv-row">
      <input id="review-name" class="input" type="text" placeholder="Your name (e.g. Marcus T.)" aria-label="Your name">
      <input id="review-title" class="input" type="text" placeholder="Role (e.g. Backend Engineer)" aria-label="Your role">
    </div>
    <textarea id="review-text" class="input" placeholder="What's your experience with Snag AI been like?" aria-label="Your review"></textarea>
    <div id="form-error" class="rv-err"></div>
    <button id="submit-btn" class="btn btn-primary btn-block">Submit review</button>
  `;
  renderStars();
  document.getElementById('submit-btn').onclick = submitReview;
}

async function submitReview() {
  const text  = document.getElementById('review-text').value.trim();
  const name  = document.getElementById('review-name').value.trim();
  const title = document.getElementById('review-title').value.trim();
  const errEl = document.getElementById('form-error');
  errEl.style.display = 'none';

  if (selectedRating < 1) { errEl.textContent = 'Pick a star rating.'; errEl.style.display = 'block'; return; }
  if (!name) { errEl.textContent = 'Enter your name.'; errEl.style.display = 'block'; return; }
  if (!title) { errEl.textContent = 'Enter your role or title.'; errEl.style.display = 'block'; return; }
  if (text.length < 10) { errEl.textContent = 'Write a few words about your experience.'; errEl.style.display = 'block'; return; }

  const btn = document.getElementById('submit-btn');
  btn.disabled = true;
  btn.textContent = 'Submitting…';

  try {
    const res  = await fetch(`${API_URL}/reviews/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, token, rating: selectedRating, text, name, title })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Something went wrong.');
    renderSuccess(data.message || 'Your review is in for approval.');
  } catch(e) {
    errEl.textContent = e.message;
    errEl.style.display = 'block';
    btn.disabled = false;
    btn.textContent = 'Submit review';
  }
}

(async function init() {
  if (!token || !email) {
    renderError('This link is missing information. Request a new one from the homepage.');
    return;
  }
  try {
    const res  = await fetch(`${API_URL}/reviews/invite/check?token=${encodeURIComponent(token)}&email=${encodeURIComponent(email)}`);
    const data = await res.json();
    if (data.ok) renderForm();
    else renderError(data.error || 'This link is invalid or has expired.');
  } catch(e) {
    renderError('Could not reach the server. Try again in a moment.');
  }
})();
