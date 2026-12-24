// ── Section animations: one controller, one clock ──────────────────────
// Every animated block starts when it is properly on screen, always from the beginning,
// and is reset once it has left the screen, so it plays again on the next visit or refresh.
// The clock is --T (length of the motion) and --beat (repeat) in home.css.
// .wait = start position, .play = moving. Without JavaScript, or with animations turned
// off, neither class is set and the finished picture shows.
function startAnimations() {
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
        if (parseFloat(goal) >= 1000) text = Number(text).toLocaleString('en'); // 1,500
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
}
startAnimations();
