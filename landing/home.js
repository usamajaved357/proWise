// Snag AI homepage interactions (v5 design). Presentation only: checkout,
// reviews and support chat logic stay in the inline scripts in index.html.
(function () {
  'use strict';

  // ── Header: shadow once the page scrolls ─────────────────────────────
  var header = document.querySelector('.header');
  function onScroll() { if (header) header.classList.toggle('is-scrolled', window.scrollY > 8); }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // ── Disclosure helper (Features menu, mobile menu) ───────────────────
  function disclosure(btn, panel) {
    if (!btn || !panel) return null;
    function set(open) {
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      panel.hidden = !open;
    }
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      set(btn.getAttribute('aria-expanded') !== 'true');
    });
    panel.addEventListener('click', function (e) {
      if (e.target.closest('a, button')) set(false); // a link or action closes it
    });
    document.addEventListener('click', function (e) {
      if (!panel.hidden && !panel.contains(e.target) && !btn.contains(e.target)) set(false);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !panel.hidden) { set(false); btn.focus(); }
    });
    return set;
  }
  disclosure(document.getElementById('features-btn'), document.getElementById('features-menu'));
  var setMobile = disclosure(document.getElementById('menu-btn'), document.getElementById('mnav'));
  window.addEventListener('resize', function () { if (setMobile && window.innerWidth > 1100) setMobile(false); });

  // ── FAQ: one answer open at a time ───────────────────────────────────
  var items = Array.prototype.slice.call(document.querySelectorAll('.faq .qa'));
  function setItem(item, open) {
    item.classList.toggle('open', open);
    var b = item.querySelector('button');
    if (b) b.setAttribute('aria-expanded', open ? 'true' : 'false');
    var use = item.querySelector('.pm use');
    if (use) use.setAttribute('href', open ? '#i-minus' : '#i-plus');
  }
  items.forEach(function (item) {
    var b = item.querySelector('button');
    if (!b) return;
    b.addEventListener('click', function () {
      var willOpen = !item.classList.contains('open');
      items.forEach(function (other) { setItem(other, false); });
      if (willOpen) setItem(item, true);
    });
  });
})();

// ── Legal pages: highlight the table-of-contents entry in view ─────────
(function () {
  'use strict';
  var links = Array.prototype.slice.call(document.querySelectorAll('.toc a[href^="#"]'));
  if (!links.length) return;
  var sections = links.map(function (a) { return document.getElementById(a.getAttribute('href').slice(1)); });
  function setActive(id) {
    links.forEach(function (a) { a.classList.toggle('on', a.getAttribute('href') === '#' + id); });
  }
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) setActive(e.target.id); });
    }, { rootMargin: '-110px 0px -70% 0px', threshold: 0 });
    sections.forEach(function (s) { if (s) io.observe(s); });
  }
  window.addEventListener('scroll', function () {
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) {
      var last = sections[sections.length - 1]; if (last) setActive(last.id);
    }
  }, { passive: true });
  if (sections[0]) setActive(sections[0].id);
})();

// ── Homepage polish: live rating, current section in the header, hero motion ──
(function () {
  'use strict';
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Ratings: the Chrome Web Store rating once it has ratings, otherwise the
  // average of the site's own verified reviews (both real, never hard-coded).
  var siteReviews = null, store = null;
  var REVIEWS_URL = 'https://chromewebstore.google.com/detail/snag-ai-upwork-proposal-w/ofkoamemnfkojlpbdbpdfpampppgodde/reviews';
  function plural(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }
  function initials(name) { return String(name || '?').trim().split(/\s+/).map(function (w) { return w[0]; }).join('').slice(0, 2).toUpperCase(); }
  function activeRating() {
    if (store && store.count > 0) return { score: store.rating, short: 'on Chrome Web Store', long: 'on Chrome Web Store · ' + plural(store.count, 'rating'), href: store.reviewsUrl || REVIEWS_URL, ext: true };
    var list = (siteReviews || []).filter(function (r) { return Number(r.rating) > 0; });
    if (!list.length) return null;
    var avg = list.reduce(function (s, r) { return s + Number(r.rating); }, 0) / list.length;
    return { score: Math.round(avg * 10) / 10, short: 'from ' + plural(list.length, 'verified review'), long: plural(list.length, 'verified review'), href: '#reviews', ext: false };
  }
  function setText(id, t) { var el = document.getElementById(id); if (el) el.textContent = t; }
  function renderRatings() {
    var r = activeRating();
    // top strip
    var tbScore = document.getElementById('tb-score'), tbDefault = document.getElementById('tb-default');
    if (tbScore && r) {
      setText('tb-avg', r.score.toFixed(1)); setText('tb-src', r.ext ? r.long : r.short);
      var cta = document.querySelector('#rating-bar .tb-cta'); if (cta && cta.firstChild) cta.firstChild.nodeValue = r.ext ? 'Add your rating' : 'Rate us on the Chrome Web Store';
      tbScore.hidden = false; if (tbDefault) tbDefault.hidden = true;
    }
    // hero chip
    var chip = document.getElementById('hero-rating');
    if (chip && r) {
      setText('hero-rating-avg', r.score.toFixed(1)); setText('hero-rating-count', r.ext ? r.long : r.short);
      chip.setAttribute('href', r.href);
      if (r.ext) { chip.target = '_blank'; chip.rel = 'noopener'; } else { chip.removeAttribute('target'); }
      chip.hidden = false;
    }
    // reviews summary
    var sum = document.getElementById('rv-summary');
    if (sum && r) {
      var label = r.score >= 4.5 ? 'Excellent' : r.score >= 4 ? 'Great' : r.score >= 3 ? 'Good' : '';
      setText('rv-sum-label', label); setText('rv-sum-score', r.score.toFixed(1));
      var link = document.getElementById('rv-sum-link');
      link.textContent = r.ext ? plural(store.count, 'rating') + ' on Chrome Web Store ›' : plural((siteReviews || []).length, 'verified review') + ' · Rate us on Chrome Web Store ›';
      link.href = r.ext ? r.href : REVIEWS_URL; link.target = '_blank'; link.rel = 'noopener';
      var av = document.getElementById('rv-avatars');
      av.innerHTML = '';
      (r.ext ? [] : (siteReviews || [])).slice(0, 4).forEach(function (rv) { var s = document.createElement('span'); s.textContent = initials(rv.name); av.appendChild(s); });
      av.hidden = !av.children.length;
      sum.hidden = false;
    }
  }
  window.addEventListener('snag:reviews', function (e) { siteReviews = e.detail || []; renderRatings(); });
  if (typeof SNAG_API_URL !== 'undefined' && document.getElementById('rating-bar')) {
    fetch(SNAG_API_URL + '/chrome-store/rating').then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { if (d) { store = d; renderRatings(); } }).catch(function () {});
  }

  // Header: mark the section currently on screen
  var navMap = [
    ['features', '#features-btn'], ['f-audit', '#features-btn'], ['f-profile', '#features-btn'], ['f-alerts', '#features-btn'],
    ['how', '.navlinks a[href="#how"]'], ['pricing', '.navlinks a[href="#pricing"]'],
    ['reviews', '.navlinks a[href="#reviews"]'], ['faq', '.navlinks a[href="#faq"]']
  ];
  var navEls = navMap.map(function (m) { return [document.getElementById(m[0]), document.querySelector(m[1])]; })
    .filter(function (p) { return p[0] && p[1]; });
  if (navEls.length) {
    var allLinks = navEls.map(function (p) { return p[1]; });
    function markCurrent() {
      var line = window.innerHeight * 0.4, cur = null;
      navEls.forEach(function (p) { if (p[0].getBoundingClientRect().top <= line) cur = p[1]; });
      var last = navEls[navEls.length - 1][0].getBoundingClientRect();
      if (last.bottom < line) cur = null;              // past the FAQ (closing banner, footer)
      allLinks.forEach(function (l) { l.classList.toggle('cur', l === cur); });
    }
    window.addEventListener('scroll', markCurrent, { passive: true });
    window.addEventListener('resize', markCurrent);
    markCurrent();
  }

  // Hero: the match score counts up and the cover letter types itself out, once
  var letter = document.getElementById('hero-letter');
  var count = document.querySelector('.hero [data-count]');
  if (reduce || !letter) return;
  var full = letter.textContent;
  var h = letter.offsetHeight;
  letter.style.minHeight = h + 'px';           // keep the panel from jumping while typing
  letter.setAttribute('aria-label', full);
  letter.textContent = '';
  var txt = document.createTextNode(''); var caret = document.createElement('span');
  caret.className = 'caret'; caret.setAttribute('aria-hidden', 'true');
  letter.appendChild(txt); letter.appendChild(caret);
  if (count) count.textContent = '0';
  var start = null, target = count ? +count.getAttribute('data-count') : 0;
  setTimeout(function () {
    var i = 0;
    function step(t) {
      if (!start) start = t;
      var p = Math.min(1, (t - start) / 1200);
      if (count) count.textContent = Math.round(target * (1 - Math.pow(1 - p, 3)));
      i = Math.min(full.length, i + 2);
      txt.nodeValue = full.slice(0, i);
      if (i < full.length || p < 1) requestAnimationFrame(step);
      else setTimeout(function () { caret.remove(); }, 1600);
    }
    requestAnimationFrame(step);
  }, 500);
})();
