// Legal pages: highlight the entry in view in "On this page".
function startToc() {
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
}
startToc();
