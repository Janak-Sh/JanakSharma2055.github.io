/* Shared behaviour: theme toggle (persisted), nav shadow, scroll reveals, year.
   An inline snippet in each page's <head> sets the initial theme to avoid a flash. */
(function () {
  var root = document.documentElement;

  function systemTheme() {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  function currentTheme() {
    return root.getAttribute('data-theme') || systemTheme();
  }

  var SUN = '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4"/>';
  var MOON = '<path d="M20 14.5A8 8 0 0 1 9.5 4 8.2 8.2 0 1 0 20 14.5Z"/>';

  function paintIcons() {
    var t = currentTheme();
    document.querySelectorAll('.toggle svg').forEach(function (svg) {
      svg.innerHTML = t === 'dark' ? SUN : MOON;
    });
  }
  function setTheme(t) {
    root.setAttribute('data-theme', t);
    try { localStorage.setItem('theme', t); } catch (e) {}
    paintIcons();
    window.dispatchEvent(new CustomEvent('themechange', { detail: { theme: t } }));
  }

  paintIcons();
  document.querySelectorAll('.toggle').forEach(function (btn) {
    btn.addEventListener('click', function () {
      setTheme(currentTheme() === 'dark' ? 'light' : 'dark');
    });
  });

  /* nav / backbar shadow on scroll */
  var bars = document.querySelectorAll('header.nav, .backbar');
  function onScroll() {
    var s = window.scrollY > 8;
    bars.forEach(function (b) { b.classList.toggle('scrolled', s); });
  }
  if (bars.length) { onScroll(); window.addEventListener('scroll', onScroll, { passive: true }); }

  /* reveal on scroll */
  var reveals = document.querySelectorAll('.reveal');
  if (reveals.length && 'IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
      });
    }, { threshold: 0.12 });
    reveals.forEach(function (el) { io.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add('in'); });
  }

  /* current year in footers */
  var y = String(new Date().getFullYear());
  document.querySelectorAll('.year').forEach(function (e) { e.textContent = y; });

  /* scroll-spy: highlight the sidebar link for the section in view (same-page anchors only) */
  var spyLinks = [].slice.call(document.querySelectorAll('.snav a[href^="#"]'));
  if (spyLinks.length) {
    var sections = spyLinks
      .map(function (a) { return document.getElementById(a.getAttribute('href').slice(1)); })
      .filter(Boolean);
    var spyTick = false;
    function updateSpy() {
      spyTick = false;
      var pos = window.scrollY + 130;
      var current = sections[0];
      sections.forEach(function (s) { if (s.offsetTop <= pos) current = s; });
      // near the bottom, select the last section
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) {
        current = sections[sections.length - 1];
      }
      spyLinks.forEach(function (a) {
        a.classList.toggle('active', current && a.getAttribute('href') === '#' + current.id);
      });
    }
    function onSpyScroll() { if (!spyTick) { spyTick = true; requestAnimationFrame(updateSpy); } }
    updateSpy();
    window.addEventListener('scroll', onSpyScroll, { passive: true });
    window.addEventListener('resize', onSpyScroll, { passive: true });
  }

  /* expose for other page scripts */
  window.Site = { currentTheme: currentTheme };
})();
