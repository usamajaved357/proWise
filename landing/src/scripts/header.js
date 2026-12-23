// The header: shadow, menus, and the line that fills as the page is read.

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

// ── The line. Each dot sits under a link, so the fill reaches it when that
// section reaches the middle of the screen. ──
function startLine() {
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
}
startLine();
