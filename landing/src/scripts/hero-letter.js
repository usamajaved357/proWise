// Hero: the four buttons on the monitor rewrite the example letter.
// Pressing the active one again brings the first version back.
var letter = document.getElementById('hero-letter');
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
