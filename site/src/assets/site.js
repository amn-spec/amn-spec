// Small enhancements shared by every page: mobile nav, gallery filters and
// the table of contents highlight on long documents. Pages work without it.
(function () {
  var toggle = document.querySelector('.nav-toggle');
  var nav = document.getElementById('site-nav');
  if (toggle && nav) {
    toggle.addEventListener('click', function () {
      var open = nav.classList.toggle('open');
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }

  // Example gallery filters.
  var chips = document.querySelectorAll('.filters .chip');
  if (chips.length) {
    chips.forEach(function (chip) {
      chip.addEventListener('click', function () {
        var want = chip.getAttribute('data-filter');
        chips.forEach(function (c) { c.setAttribute('aria-pressed', c === chip ? 'true' : 'false'); });
        document.querySelectorAll('[data-tags]').forEach(function (card) {
          var tags = card.getAttribute('data-tags').split(' ');
          card.hidden = want !== 'all' && tags.indexOf(want) < 0;
        });
      });
    });
  }

  // Highlight the current section in a document's table of contents.
  var toc = document.querySelector('.doc-toc');
  if (toc && 'IntersectionObserver' in window) {
    var links = {};
    toc.querySelectorAll('a[href^="#"]').forEach(function (a) { links[a.getAttribute('href').slice(1)] = a; });
    var current = null;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        var a = links[e.target.id];
        if (!a) return;
        if (current) current.classList.remove('on');
        a.classList.add('on');
        current = a;
      });
    }, { rootMargin: '-80px 0px -70% 0px' });
    Object.keys(links).forEach(function (id) { var h = document.getElementById(id); if (h) io.observe(h); });
  }

  // Copy buttons on code blocks: <button data-copy="#id">.
  document.querySelectorAll('[data-copy]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var el = document.querySelector(btn.getAttribute('data-copy'));
      if (!el || !navigator.clipboard) return;
      navigator.clipboard.writeText(el.textContent).then(function () {
        var t = btn.textContent; btn.textContent = 'Copied'; setTimeout(function () { btn.textContent = t; }, 1400);
      });
    });
  });
})();

// Fill this site's own address into embed snippets.
document.querySelectorAll('[data-origin]').forEach(function (el) {
  el.textContent = el.textContent.split('__ORIGIN__').join(location.origin);
});
