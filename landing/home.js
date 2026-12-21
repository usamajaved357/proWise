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
