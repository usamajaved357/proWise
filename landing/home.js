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
      letter.classList.remove('swap'); void letter.offsetWidth; letter.classList.add('swap');
    });
  });
})();

// ── Section animations: one controller, one clock ──────────────────────
// Every animated block starts when it is properly on screen, always from the beginning,
// and is reset once it has left the screen, so it plays again on the next visit or refresh.
// The clock is --T (length of the motion) and --beat (repeat) in home.css.
// .wait = start position, .play = moving. Without JavaScript, or with animations turned
// off, neither class is set and the finished picture shows.
(function () {
  'use strict';
  if (!('IntersectionObserver' in window)) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var css = getComputedStyle(document.body);
  function ms(name) { var v = css.getPropertyValue(name).trim(); return parseFloat(v) * (/ms$/.test(v) ? 1 : 1000); }
  var T = ms('--T'), BEAT = ms('--beat');
  var each = function (list, fn) { Array.prototype.forEach.call(list, fn); };

  // Blocks that change on every beat: set(n) shows state n, 0 being the start.
  var scenes = {
    'vis-letter': function (el) { // each button in turn rewrites the letter; the first one has no button
      var letters = el.querySelectorAll('.lt-text p'), words = el.querySelectorAll('.lt-words b'), pills = el.querySelectorAll('.lt-pills span');
      return { every: BEAT, set: function (n) {
        n %= letters.length;
        each(letters, function (p, i) { p.classList.toggle('on', i === n); });
        each(words, function (b, i) { b.classList.toggle('on', i === n); });
        each(pills, function (b, i) { b.classList.toggle('on', i === n - 1); });
      } };
    },
    'vis-alerts': function (el) { // a job that passes, then one that fails
      return { every: BEAT, set: function (n) { el.classList.toggle('fail', n % 2 === 1); } };
    },
    'steps': function (el) { // four steps in one T, then a rest with all of them done
      var steps = el.children, quarter = T / steps.length, round = Math.round(BEAT / quarter);
      el.classList.add('walk');
      return { every: quarter, set: function (n, idle) {
        var at = idle ? -1 : n % round;
        each(steps, function (s, i) { s.classList.toggle('hit', i <= at); s.classList.toggle('doing', i === at); });
      } };
    }
  };

  function Block(el) {
    var counts = el.querySelectorAll('[data-count]'), scene = null, timer = null, frame = null, on = false;
    Object.keys(scenes).forEach(function (k) { if (el.classList.contains(k)) scene = scenes[k](el); });
    function number(p) {
      each(counts, function (b) {
        var goal = b.getAttribute('data-count'), text = (parseFloat(goal) * p).toFixed((goal.split('.')[1] || '').length);
        if (b.textContent !== text) b.textContent = text;
      });
    }
    this.reset = function () {
      on = false; clearInterval(timer); cancelAnimationFrame(frame);
      el.classList.remove('play'); el.classList.add('wait');
      if (scene) scene.set(0, true);
      number(0);
    };
    this.start = function () {
      if (on) return;
      on = true;
      el.classList.remove('wait'); el.classList.add('play');
      if (scene) { var n = 0; scene.set(0); timer = setInterval(function () { scene.set(++n); }, scene.every); }
      if (counts.length) {
        var t0 = null;
        frame = requestAnimationFrame(function step(t) {
          if (t0 === null) t0 = t;
          var p = Math.min(1, (t - t0) / (T * 0.9));
          number(1 - Math.pow(1 - p, 4));
          if (p < 1) frame = requestAnimationFrame(step);
        });
      }
    };
    this.reset();
  }

  var blocks = new Map();
  each(document.querySelectorAll('.app-page, .wy, .vis-letter, .verdicts, .vis-profile, .vis-alerts, .nums, .pairs, .who-grid, .steps, .plans, .faq-chat, .cl-card, .wordmark'), function (el) { blocks.set(el, new Block(el)); });
  if (!blocks.size) return;

  function watch() {
    // start: the block has reached the middle part of the screen ...
    var enter = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) blocks.get(e.target).start(); });
    }, { rootMargin: '-12% 0px -32% 0px' });
    // ... or is completely visible (the last ones on the page). Reset once it is gone.
    var leave = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) blocks.get(e.target).reset();
        else if (e.intersectionRatio > 0.97) blocks.get(e.target).start();
      });
    }, { threshold: [0, 0.98] });
    blocks.forEach(function (b, el) { enter.observe(el); leave.observe(el); });
  }
  // On a refresh, wait until the font is in and the tab is really showing, so the start is never missed.
  var begun = false;
  function begin() {
    if (begun || document.hidden) return;
    begun = true;
    requestAnimationFrame(function () { requestAnimationFrame(watch); });
  }
  document.addEventListener('visibilitychange', begin);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(begin);
  setTimeout(begin, 700);
})();

// ── Header line: fills from dot to dot as the page is read. Each dot sits under a
// link, so the fill reaches it when that section reaches the middle of the screen. ──
(function () {
  'use strict';
  var header = document.querySelector('.header'), line = header && header.querySelector('.hd-line');
  if (!line) return;
  var nav = header.querySelector('.navlinks'), stops = [], queued = false;
  var map = [['features', '#features-btn'], ['how', 'a[href="#how"]'], ['pricing', 'a[href="#pricing"]'], ['reviews', 'a[href="#reviews"]'], ['faq', 'a[href="#faq"]']];
  var pairs = map.map(function (m) { return [document.getElementById(m[0]), nav.querySelector(m[1])]; }).filter(function (p) { return p[0] && p[1]; });
  if (!pairs.length) header.classList.add('no-stops');
  function measure() {
    var wide = document.documentElement.clientWidth, y = window.scrollY, view = window.innerHeight;
    var end = Math.max(1, document.documentElement.scrollHeight - view);
    stops = [[0, 0, null]];
    if (nav.offsetWidth) pairs.forEach(function (p) {
      var r = p[1].getBoundingClientRect(), at = p[0].getBoundingClientRect().top + y - view * 0.4;
      stops.push([Math.min(end - 1, Math.max(1, at)), (r.left + r.width / 2) / wide, p[1]]);
    });
    stops.push([end, 1, null]);
    paint();
  }
  function paint() {
    queued = false;
    var y = window.scrollY, i = 1;
    while (i < stops.length - 1 && y >= stops[i][0]) i++;
    var a = stops[i - 1], b = stops[i], t = Math.min(1, Math.max(0, (y - a[0]) / Math.max(1, b[0] - a[0])));
    var closing = document.querySelector('.closer'), over = closing && closing.getBoundingClientRect().top < window.innerHeight * 0.4;
    line.style.setProperty('--p', (a[1] + (b[1] - a[1]) * t).toFixed(4));
    stops.forEach(function (s, n) {
      if (!s[2]) return;
      s[2].classList.toggle('past', n < i);
      s[2].classList.toggle('cur', n === i - 1 && !over);
    });
  }
  window.addEventListener('scroll', function () { if (!queued) { queued = true; requestAnimationFrame(paint); } }, { passive: true });
  window.addEventListener('resize', measure);
  window.addEventListener('load', measure);
  if ('ResizeObserver' in window) new ResizeObserver(measure).observe(document.body); // reviews and images change the height
  measure();
})();
