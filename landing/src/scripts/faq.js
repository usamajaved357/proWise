// FAQ: one answer open at a time.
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
