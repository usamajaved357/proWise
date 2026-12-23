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

  // Hero: the four buttons on the monitor rewrite the example letter.
  // Pressing the active one again brings the first version back.
  var letter = document.getElementById('hero-letter');
  if (!letter) return;
  var LETTERS = {
    first: letter.innerHTML,
    short: "Hi Nick, I build React Native apps that <mark>pair with real hardware</mark>. I can take your proof-of-concept to iOS and Android.",
    bold: "Hi Nick, <mark>pairing phones with hardware is what I do</mark>. I'll take your proof-of-concept, fix the pairing, sharpen the UI and ship it on iOS and Android.",
    rate: "Hi Nick, I've built React Native apps that talk to real hardware. I'd polish the UI, handle device pairing and ship it across iOS and Android. <mark>My rate is $45/hr, inside your range.</mark>",
    hook: "Nick, <mark>the hard part of your app is Bluetooth that never drops.</mark> I've solved that in React Native, live on both stores. I'd start with your proof-of-concept and ship iOS and Android."
  };
  var words = document.getElementById('hero-words');
  function countWords() { return letter.textContent.trim().split(/\s+/).length; }
  if (words) words.textContent = countWords();
  var picks = document.querySelectorAll('.hero [data-letter]');
  picks.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var on = btn.getAttribute('aria-pressed') !== 'true';
      picks.forEach(function (o) { o.setAttribute('aria-pressed', String(on && o === btn)); });
      letter.innerHTML = LETTERS[on ? btn.getAttribute('data-letter') : 'first'];
      if (words) words.textContent = countWords();
    });
  });
})();

// ── Why Snag AI, Who it's for: run the moving lines only while they are on screen ──
(function () {
  'use strict';
  if (!('IntersectionObserver' in window)) return;
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) { e.target.classList.toggle('run', e.isIntersecting); });
  }, { threshold: 0.3 });
  Array.prototype.forEach.call(document.querySelectorAll('.wy, .who-grid'), function (el) { io.observe(el); });
})();

// ── Job audits, profile audits, numbers: scores and bars fill the first time they are seen ──
(function () {
  'use strict';
  if (!('IntersectionObserver' in window)) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  function countUp(b) {
    var goal = b.getAttribute('data-count'), end = parseFloat(goal), digits = (goal.split('.')[1] || '').length, t0 = null;
    function step(t) {
      if (t0 === null) t0 = t;
      var p = Math.min(1, (t - t0) / 1400);
      b.textContent = (end * (1 - Math.pow(1 - p, 4))).toFixed(digits);
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      e.target.classList.remove('wait');
      e.target.classList.add('play');
      Array.prototype.forEach.call(e.target.querySelectorAll('[data-count]'), countUp);
      io.unobserve(e.target);
    });
  }, { threshold: 0.25 });
  Array.prototype.forEach.call(document.querySelectorAll('.vis-letter, .verdicts, .vis-profile, .nums, .pairs, .plans'), function (el) {
    el.classList.add('wait');
    Array.prototype.forEach.call(el.querySelectorAll('[data-count]'), function (b) { b.textContent = b.getAttribute('data-count').replace(/\d/g, '0'); });
    io.observe(el);
  });
})();

// ── Smart alerts: switch between a job that passes and one that fails, on screen only ──
(function () {
  'use strict';
  var el = document.querySelector('.vis-alerts'), timer = null;
  if (!el || !('IntersectionObserver' in window)) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  new IntersectionObserver(function (entries) {
    clearInterval(timer);
    if (entries[entries.length - 1].isIntersecting) timer = setInterval(function () { el.classList.toggle('fail'); }, 3800);
  }, { threshold: 0.3 }).observe(el);
})();

// ── Cover letters: use each button in turn and rewrite the letter, on screen only ──
(function () {
  'use strict';
  var el = document.querySelector('.vis-letter'), timer = null, at = 0;
  if (!el || !('IntersectionObserver' in window)) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var letters = el.querySelectorAll('.lt-text p'), words = el.querySelectorAll('.lt-words b'), pills = el.querySelectorAll('.lt-pills span');
  function show(n) {
    at = n;
    letters.forEach(function (p, i) { p.classList.toggle('on', i === n); });
    words.forEach(function (b, i) { b.classList.toggle('on', i === n); });
    pills.forEach(function (b, i) { b.classList.toggle('on', i === n - 1); }); // the first letter has no button
  }
  el.classList.add('live');
  new IntersectionObserver(function (entries) {
    clearInterval(timer);
    if (entries[entries.length - 1].isIntersecting) timer = setInterval(function () { show((at + 1) % letters.length); }, 4200);
  }, { threshold: 0.3 }).observe(el);
})();

// ── How it works: walk through the four steps, pause on the finished set, start again ──
(function () {
  'use strict';
  var list = document.querySelector('.steps'), timer = null, at = -1;
  if (!list || !('IntersectionObserver' in window)) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var steps = list.children, last = steps.length + 2; // two extra beats with everything done
  function show() {
    for (var i = 0; i < steps.length; i++) {
      steps[i].classList.toggle('hit', i <= at);
      steps[i].classList.toggle('doing', i === at);
    }
  }
  function next() { at = at >= last ? 0 : at + 1; show(); }
  list.classList.add('walk');
  show();
  new IntersectionObserver(function (entries) {
    clearInterval(timer);
    if (entries[entries.length - 1].isIntersecting) { if (at < 0) next(); timer = setInterval(next, 1900); }
  }, { threshold: 0.3 }).observe(list);
})();
