// Snag AI homepage motion (Signal light + Raycast-style). Presentation only:
// checkout, reviews and support logic stay in the inline scripts in index.html.
(function () {
  'use strict';
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var hasIO = 'IntersectionObserver' in window;

  function onceVisible(el, fn, threshold) {
    if (!el) return;
    if (!hasIO || reduce) { fn(); return; }
    var o = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) { o.disconnect(); fn(); } });
    }, { threshold: threshold || 0.25 });
    o.observe(el);
  }

  // ── Nav: shadow once the page scrolls ────────────────────────────────
  var nav = document.getElementById('sn-nav');
  function onScroll() { if (nav) nav.classList.toggle('is-scrolled', window.scrollY > 8); }
  window.addEventListener('scroll', onScroll, { passive: true }); onScroll();

  // ── Headline: split into words that blur in one by one ───────────────
  var h1 = document.querySelector('.hero h1');
  if (h1 && !reduce) {
    var label = h1.textContent.replace(/\s+/g, ' ').trim();
    var words = label.split(' ');
    h1.textContent = '';
    words.forEach(function (w, i) {
      var s = document.createElement('span');
      s.className = 'w'; s.style.setProperty('--i', i); s.textContent = w;
      s.setAttribute('aria-hidden', 'true');
      h1.appendChild(s);
      if (i < words.length - 1) h1.appendChild(document.createTextNode(' '));
    });
    h1.setAttribute('aria-label', label);
  }

  // ── Scroll reveal ────────────────────────────────────────────────────
  var revealEls = document.querySelectorAll('[data-reveal]');
  if (hasIO && !reduce) {
    var ro = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('is-in'); ro.unobserve(e.target); }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    revealEls.forEach(function (el) { ro.observe(el); });
  } else {
    revealEls.forEach(function (el) { el.classList.add('is-in'); });
  }

  // ── Product stage: dock keys switch scenes, with autoplay ────────────
  var dock = document.getElementById('stage-dock');
  var keys = dock ? Array.prototype.slice.call(dock.querySelectorAll('.key')) : [];
  var urlEl = document.getElementById('stage-url');
  var capEl = document.getElementById('stage-cap');
  var DWELL = 7000;
  var current = 0, timer = null, userTook = false, stageVisible = false;

  var letterEl = document.getElementById('stage-letter');
  var letterText = letterEl ? letterEl.textContent : '';
  var chips = Array.prototype.slice.call(document.querySelectorAll('#stage-chips .chip'));
  var typingRaf = null, chipTimer = null;

  function countUp(el) {
    var target = +el.getAttribute('data-count'), start = null, dur = 1100;
    el.textContent = '0';
    function step(t) {
      if (!start) start = t;
      var p = Math.min(1, (t - start) / dur);
      el.textContent = Math.round(target * (1 - Math.pow(1 - p, 3)));
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function typeLetter() {
    if (!letterEl || reduce) return;
    cancelAnimationFrame(typingRaf);
    var i = 0, caret = document.createElement('span');
    caret.className = 'caret'; caret.setAttribute('aria-hidden', 'true');
    letterEl.textContent = '';
    var txt = document.createTextNode('');
    letterEl.appendChild(txt); letterEl.appendChild(caret);
    function tick() {
      i = Math.min(letterText.length, i + 4);
      txt.nodeValue = letterText.slice(0, i);
      if (i < letterText.length) typingRaf = requestAnimationFrame(tick);
      else { setTimeout(function () { caret.remove(); }, 1800); pressChips(); }
    }
    typingRaf = requestAnimationFrame(tick);
  }

  function pressChips() {
    clearInterval(chipTimer);
    if (!chips.length || reduce) return;
    var k = 0;
    chipTimer = setInterval(function () {
      chips.forEach(function (c) { c.classList.remove('is-down'); });
      if (k < chips.length) { chips[k].classList.add('is-down'); k++; }
      else clearInterval(chipTimer);
    }, 520);
  }

  function enterScene(name) {
    if (name === 'letter') {
      var c = document.querySelector('#scene-letter [data-count]');
      if (c && !reduce) countUp(c);
      typeLetter();
    } else {
      cancelAnimationFrame(typingRaf); clearInterval(chipTimer);
      chips.forEach(function (c) { c.classList.remove('is-down'); });
      if (letterEl) letterEl.textContent = letterText;
    }
  }

  function select(i, focus) {
    if (!keys.length) return;
    current = (i + keys.length) % keys.length;
    keys.forEach(function (k, idx) {
      var on = idx === current;
      k.setAttribute('aria-selected', on ? 'true' : 'false');
      k.tabIndex = on ? 0 : -1;
      var panel = document.getElementById(k.getAttribute('aria-controls'));
      if (panel) panel.classList.toggle('is-on', on);
      // restart the progress bar animation on the active key
      var bar = k.querySelector('.prog i');
      if (bar && on) { bar.style.animation = 'none'; void bar.offsetWidth; bar.style.animation = ''; }
    });
    var key = keys[current];
    var scene = document.getElementById(key.getAttribute('aria-controls'));
    if (urlEl && scene) urlEl.textContent = scene.getAttribute('data-url');
    if (capEl) {
      capEl.innerHTML = '';
      var b = document.createElement('b'); b.textContent = key.getAttribute('data-b');
      capEl.appendChild(b); capEl.appendChild(document.createTextNode(' ' + key.getAttribute('data-t')));
    }
    if (focus) key.focus();
    enterScene(key.getAttribute('data-scene'));
    schedule();
  }

  function schedule() {
    clearTimeout(timer);
    var playing = !userTook && !reduce && stageVisible && !document.hidden;
    if (dock) dock.classList.toggle('is-playing', playing);
    if (playing) timer = setTimeout(function () { select(current + 1); }, DWELL);
  }

  function stopAutoplay() { userTook = true; schedule(); }

  if (dock) {
    dock.style.setProperty('--dwell', DWELL / 1000 + 's');
    keys.forEach(function (k, idx) {
      k.addEventListener('click', function () { stopAutoplay(); select(idx); });
    });
    dock.addEventListener('keydown', function (e) {
      var map = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
      if (e.key in map) { e.preventDefault(); stopAutoplay(); select(current + map[e.key], true); }
      else if (e.key === 'Home') { e.preventDefault(); stopAutoplay(); select(0, true); }
      else if (e.key === 'End') { e.preventDefault(); stopAutoplay(); select(keys.length - 1, true); }
    });
    var stage = document.querySelector('.stage');
    if (stage) {
      stage.addEventListener('mouseenter', function () { clearTimeout(timer); if (dock) dock.classList.remove('is-playing'); });
      stage.addEventListener('mouseleave', schedule);
    }
    if (hasIO) {
      new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          var was = stageVisible; stageVisible = e.isIntersecting;
          if (stageVisible && !was) select(current); else if (!stageVisible) schedule();
        });
      }, { threshold: 0.35 }).observe(document.getElementById('features'));
    } else { stageVisible = true; select(0); }
    document.addEventListener('visibilitychange', schedule);
  }

  // ── Filter keyboard: keys rise in, then a highlight walks across ─────
  var kb = document.getElementById('filter-keys');
  if (kb) {
    var fkeys = Array.prototype.slice.call(kb.querySelectorAll('.fkey'));
    onceVisible(kb, function () {
      kb.classList.add('is-in');
      if (reduce || fkeys.length < 2) return;
      var order = [0, 3, 4, 7, 8, 9, 1, 2, 5, 6, 10, 11], n = 0;
      setTimeout(function () {
        setInterval(function () {
          if (document.hidden) return;
          var k = fkeys[order[n % order.length]];
          fkeys.forEach(function (f) { f.classList.remove('hot'); });
          k.classList.add('hot', 'press');
          setTimeout(function () { k.classList.remove('press'); }, 180);
          n++;
        }, 1400);
      }, 1200);
    }, 0.3);
  }

  // ── Capability cards: glow follows the cursor ────────────────────────
  document.querySelectorAll('.capc').forEach(function (card) {
    card.addEventListener('pointermove', function (e) {
      var r = card.getBoundingClientRect();
      card.style.setProperty('--mx', (e.clientX - r.left) + 'px');
      card.style.setProperty('--my', (e.clientY - r.top) + 'px');
    });
  });

  // ── How it works: steps light up as you scroll past them ─────────────
  var steps = document.getElementById('steps');
  if (steps) {
    var stepEls = Array.prototype.slice.call(steps.querySelectorAll('.step'));
    var rail = steps.querySelector('.rail');
    var updateSteps = function () {
      var mid = window.innerHeight * 0.62, lit = 0;
      stepEls.forEach(function (s, i) {
        var on = s.getBoundingClientRect().top + 40 < mid - i * 60;
        s.classList.toggle('is-on', on);
        if (on) lit = i + 1;
      });
      if (rail) rail.style.width = lit <= 1 ? '0' : 'calc((100% - 88px) * ' + ((lit - 1) / (stepEls.length - 1)) + ')';
    };
    if (reduce) { stepEls.forEach(function (s) { s.classList.add('is-on'); }); if (rail) rail.style.width = '100%'; }
    else { window.addEventListener('scroll', updateSteps, { passive: true }); window.addEventListener('resize', updateSteps); updateSteps(); }
  }

  // ── FAQ: keep aria-expanded in step with the existing .open toggle ───
  var faqBtns = document.querySelectorAll('.faq-item .faq-q');
  faqBtns.forEach(function (b) { b.setAttribute('aria-expanded', 'false'); });
  document.querySelectorAll('.faq-item').forEach(function (item) {
    item.addEventListener('click', function () {
      setTimeout(function () {
        faqBtns.forEach(function (b) {
          b.setAttribute('aria-expanded', b.closest('.faq-item').classList.contains('open') ? 'true' : 'false');
        });
      }, 0);
    });
  });
})();
