(function () {
  // Mobile menu
  var toggle = document.querySelector('.menu-toggle');
  var nav = document.getElementById('main-nav');
  if (toggle && nav) {
    toggle.addEventListener('click', function () {
      var open = nav.classList.toggle('open');
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }

  // Copy link
  document.querySelectorAll('.copy-link').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var url = btn.getAttribute('data-url');
      var label = btn.textContent;
      var done = function () {
        btn.textContent = btn.closest('.share').getAttribute('data-copied');
        setTimeout(function () { btn.textContent = label; }, 1800);
      };
      if (navigator.clipboard) navigator.clipboard.writeText(url).then(done, done);
      else done();
    });
  });

  // Ticker speed relative to content length
  var move = document.querySelector('.ticker-move');
  if (move) {
    var secs = Math.max(30, Math.round(move.scrollWidth / 2 / 60));
    move.style.animationDuration = secs + 's';
  }
})();

(function () {
  var bar = document.querySelector('.sticky-bar');
  if (!bar) return;
  var onScroll = function () { bar.classList.toggle('scrolled', window.scrollY > 120); };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
})();
