// Snag AI website motion (Signal theme). Presentation only: no data or checkout logic lives here.
(function () {
  'use strict';
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var io = 'IntersectionObserver' in window;

  // ── Sticky nav shadow ────────────────────────────────────────────────
  var nav = document.getElementById('sn-nav');
  function onScroll() { if (nav) nav.classList.toggle('is-scrolled', window.scrollY > 4); }
  window.addEventListener('scroll', onScroll, { passive: true }); onScroll();

  // ── Headline: words blur in one by one ───────────────────────────────
  var h1 = document.querySelector('.hero h1');
  if (h1 && !reduce) {
    var i = 0;
    Array.prototype.slice.call(h1.childNodes).forEach(function (node) {
      if (node.nodeType !== 3) return;
      var frag = document.createDocumentFragment();
      node.textContent.split(/(\s+)/).forEach(function (part) {
        if (!part) return;
        if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
        var w = document.createElement('span');
        w.className = 'w'; w.style.setProperty('--i', i++); w.textContent = part;
        frag.appendChild(w);
      });
      node.parentNode.replaceChild(frag, node);
    });
    h1.setAttribute('aria-label', h1.textContent.replace(/\s+/g, ' ').trim());
  }

  // ── Scroll reveal ────────────────────────────────────────────────────
  var revealEls = document.querySelectorAll('[data-reveal]');
  function onReveal(el, fn) {
    if (!io || reduce) { fn(); return; }
    var o = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) { o.disconnect(); fn(); } });
    }, { threshold: 0.25 });
    o.observe(el);
  }
  if (io && !reduce) {
    var ro = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('is-in'); ro.unobserve(e.target); }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    revealEls.forEach(function (el) { ro.observe(el); });
  } else {
    revealEls.forEach(function (el) { el.classList.add('is-in'); });
  }

  // ── Hero: match count-up + the proposal types itself out ─────────────
  var heroWindow = document.querySelector('.hero .window');
  var count = document.querySelector('[data-count]');
  var proposal = document.getElementById('hero-proposal');

  function countUp(el) {
    var target = +el.getAttribute('data-count'), small = el.querySelector('small');
    var start = null, dur = 1100;
    function step(t) {
      if (!start) start = t;
      var p = Math.min(1, (t - start) / dur), v = Math.round(target * (1 - Math.pow(1 - p, 3)));
      el.firstChild.nodeValue = v;
      if (p < 1) requestAnimationFrame(step);
    }
    if (small) el.firstChild.nodeValue = '0';
    requestAnimationFrame(step);
  }

  function typeOut(root) {
    var nodes = [], walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    while (walker.nextNode()) {
      var n = walker.currentNode, txt = n.nodeValue.replace(/\s+/g, ' ');
      nodes.push({ node: n, text: txt }); n.nodeValue = '';
    }
    root.setAttribute('aria-busy', 'true');
    var caret = document.createElement('span'); caret.className = 'caret'; caret.setAttribute('aria-hidden', 'true');
    var ni = 0, ci = 0;
    function tick() {
      var budget = 5; // characters per frame
      while (budget-- > 0 && ni < nodes.length) {
        var cur = nodes[ni];
        if (ci < cur.text.length) { ci++; cur.node.nodeValue = cur.text.slice(0, ci); }
        if (ci >= cur.text.length) { ni++; ci = 0; }
      }
      var anchor = nodes[Math.min(ni, nodes.length - 1)].node;
      if (anchor.parentNode) anchor.parentNode.insertBefore(caret, anchor.nextSibling);
      if (ni < nodes.length) requestAnimationFrame(tick);
      else { root.removeAttribute('aria-busy'); setTimeout(function () { caret.remove(); }, 2400); }
    }
    requestAnimationFrame(tick);
  }

  if (heroWindow && !reduce) {
    onReveal(heroWindow, function () {
      setTimeout(function () {
        if (count) countUp(count);
        if (proposal) typeOut(proposal);
      }, 650);
    });
  }

  // ── Keyboard-style command chips press in sequence ───────────────────
  var keyRow = document.querySelector('.keys');
  if (keyRow && !reduce) {
    var keys = keyRow.querySelectorAll('.key'), k = 0, keyTimer = null;
    onReveal(keyRow, function () {
      keyTimer = setInterval(function () {
        keys.forEach(function (el) { el.classList.remove('is-down'); });
        keys[k % keys.length].classList.add('is-down');
        k++;
      }, 1100);
    });
  }

  // ── How it works: progress line + checklist ticks ────────────────────
  var steps = document.getElementById('steps');
  if (steps) {
    var bar = steps.querySelector('.progress'), stepEls = steps.querySelectorAll('.step');
    var updateSteps = function () {
      var r = steps.getBoundingClientRect(), mid = window.innerHeight * 0.6;
      var h = Math.max(0, Math.min(r.height - 36, mid - r.top - 18));
      if (bar) bar.style.height = h + 'px';
      stepEls.forEach(function (s) {
        s.classList.toggle('is-on', s.getBoundingClientRect().top + 18 < mid);
      });
    };
    if (reduce) { stepEls.forEach(function (s) { s.classList.add('is-on'); }); if (bar) bar.style.height = 'calc(100% - 36px)'; }
    else { window.addEventListener('scroll', updateSteps, { passive: true }); window.addEventListener('resize', updateSteps); updateSteps(); }
  }
  var checklist = document.querySelector('.checklist');
  if (checklist) {
    var rows = checklist.querySelectorAll('[data-check]');
    onReveal(checklist, function () {
      rows.forEach(function (row, idx) { setTimeout(function () { row.classList.add('is-done'); }, reduce ? 0 : 400 + idx * 450); });
    });
  }

  // ── FAQ: keep aria-expanded in step with the existing .open toggle ───
  document.querySelectorAll('.faq-item').forEach(function (item) {
    var btn = item.querySelector('.faq-q');
    if (!btn) return;
    btn.setAttribute('aria-expanded', 'false');
    item.addEventListener('click', function () {
      setTimeout(function () {
        document.querySelectorAll('.faq-item .faq-q').forEach(function (b) {
          b.setAttribute('aria-expanded', b.closest('.faq-item').classList.contains('open') ? 'true' : 'false');
        });
      }, 0);
    });
  });
})();
