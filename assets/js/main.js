/* NebulaGuard project page — progressive enhancement only. */
(function () {
  'use strict';

  /* ---------- sticky bar shadow ---------- */
  var topbar = document.getElementById('topbar');
  var onScroll = function () {
    if (!topbar) return;
    topbar.classList.toggle('scrolled', window.scrollY > 8);
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---------- active section in nav ---------- */
  var links = Array.prototype.slice.call(document.querySelectorAll('.nav-links a[href^="#"]'));
  var targets = links
    .map(function (a) {
      var id = a.getAttribute('href').slice(1);
      var el = document.getElementById(id);
      return el ? { link: a, el: el } : null;
    })
    .filter(Boolean);

  if ('IntersectionObserver' in window && targets.length) {
    var visible = new Map();
    var io = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (e) { visible.set(e.target, e.isIntersecting ? e.intersectionRatio : 0); });
        var best = null, bestRatio = 0;
        visible.forEach(function (ratio, el) {
          if (ratio > bestRatio) { bestRatio = ratio; best = el; }
        });
        targets.forEach(function (t) { t.link.classList.toggle('active', best === t.el); });
      },
      { rootMargin: '-72px 0px -55% 0px', threshold: [0, 0.15, 0.35, 0.6, 1] }
    );
    targets.forEach(function (t) { io.observe(t.el); });
  }

  /* ---------- image lightbox ---------- */
  var lightbox = document.getElementById('lightbox');
  var lightboxImg = document.getElementById('lightboxImg');
  var lightboxClose = document.getElementById('lightboxClose');
  var lastFocus = null;

  function openLightbox(anchor) {
    if (!lightbox || !lightboxImg) return;
    var img = anchor.querySelector('img');
    if (!img) return;
    lightboxImg.src = img.currentSrc || img.src;
    lightboxImg.alt = img.alt || '';
    lightbox.hidden = false;
    document.body.style.overflow = 'hidden';
    lastFocus = anchor;
    if (lightboxClose) lightboxClose.focus();
  }

  function closeLightbox() {
    if (!lightbox || lightbox.hidden) return;
    lightbox.hidden = true;
    lightboxImg.removeAttribute('src');
    document.body.style.overflow = '';
    if (lastFocus) lastFocus.focus();
  }

  document.querySelectorAll('a.zoomable').forEach(function (a) {
    a.addEventListener('click', function (ev) {
      // Modifier-clicks keep the native "open in new tab" behaviour.
      if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.button !== 0) return;
      ev.preventDefault();
      openLightbox(a);
    });
  });

  if (lightbox) {
    lightbox.addEventListener('click', function (ev) {
      if (ev.target === lightbox || ev.target === lightboxImg) closeLightbox();
    });
  }
  if (lightboxClose) lightboxClose.addEventListener('click', closeLightbox);
  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape') closeLightbox();
  });

  /* ---------- toast ---------- */
  function toast(message) {
    var el = document.createElement('div');
    el.className = 'toast';
    el.textContent = message;
    document.body.appendChild(el);
    requestAnimationFrame(function () { el.classList.add('show'); });
    setTimeout(function () {
      el.classList.remove('show');
      setTimeout(function () { el.remove(); }, 250);
    }, 1800);
  }

  /* ---------- copy BibTeX ---------- */
  var copyBtn = document.getElementById('copyBib');
  var bib = document.getElementById('bibContent');
  if (copyBtn && bib) {
    copyBtn.addEventListener('click', function () {
      var text = bib.innerText;
      var done = function () {
        copyBtn.textContent = 'Copied';
        copyBtn.classList.add('copied');
        toast('BibTeX copied to clipboard');
        setTimeout(function () {
          copyBtn.textContent = 'Copy';
          copyBtn.classList.remove('copied');
        }, 1800);
      };
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(text).then(done, fallback);
      } else {
        fallback();
      }
      function fallback() {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); done(); } catch (e) { toast('Press Ctrl/Cmd+C to copy'); }
        ta.remove();
      }
    });
  }

  /* ---------- resources (arXiv / GitHub / Hugging Face / ModelScope) ---------- */
  var RESOURCE_NAMES = {
    arxiv: 'arXiv paper',
    github: 'GitHub repository',
    huggingface: 'Hugging Face models',
    modelscope: 'ModelScope models',
    paper: 'Paper PDF',
    code: 'Code'
  };
  document.querySelectorAll('[data-placeholder]').forEach(function (el) {
    el.addEventListener('click', function (ev) {
      // Once a real href is filled in, behave like a normal link.
      var href = el.getAttribute('href');
      if (href && href !== '#') return;
      ev.preventDefault();
      var key = el.getAttribute('data-placeholder');
      toast((RESOURCE_NAMES[key] || 'This resource') + ' — coming soon.');
    });
  });
})();
