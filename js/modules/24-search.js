/* ────────────────────────────────────────────────────────────────────────────
 * Coro Pacem Deus — Parroquia Sagrada Familia
 * ────────────────────────────────────────────────────────────────────────────
 *
 *   @file       js/modules/24-search.js
 *   @brief      Modal de búsqueda con índice invertido del cancionero
 *   @author     Renzo Núñez Berdejo
 *   @project    Cancionero Dominical
 *   @version    v3.6.26r2
 *
 * ────────────────────────────────────────────────────────────────────────────
 */

/* ============================================================================
   24-search.js
   ============================================================================
   Búsqueda — modal con autocompletado de cantos

   window.PDSearch — abre modal con input, busca en los títulos y, desde
   v3.6.26r2, también en la letra («mucha gente recuerda un verso, no el nombre»).

   ORDEN DE CARGA: posición 24 de 24 (orden DOM original).
   El orden importa: este script puede depender de globals definidos por
   scripts anteriores y/o ser dependencia de scripts posteriores.
   ============================================================================ */

/* ═══════════════════════════════════════
   SONG SEARCH — Coro Pacem Deus
   Available in all modes.
═══════════════════════════════════════ */
(function() {
  'use strict';
  var overlay = document.getElementById('pd-search-overlay');
  var input   = document.getElementById('pd-search-input');
  var results = document.getElementById('pd-search-results');
  var isOpen  = false;

  /* ── Build song index (once) ──
     Estrategia de extracción del título en 3 niveles, de más robusto a menos:
       1. card.dataset.title (v3.2.46+): atributo data-title en la card.
       2. .song-title-text span (v3.2.46-v3.2.46).
       3. Text nodes directos (legacy).
     Mismo patrón que 15-build-index.js — sin él el buscador queda vacío
     cuando el renderer cambia la estructura interna del título. */
  var songs = [];
  document.querySelectorAll('.song-card').forEach(function(card) {
    var title = '';
    if (card.dataset && card.dataset.title) {
      title = card.dataset.title;
    } else {
      var titleEl = card.querySelector('.song-title');
      if (titleEl) {
        var titleTextEl = titleEl.querySelector('.song-title-text');
        if (titleTextEl) {
          title = titleTextEl.textContent;
        } else {
          titleEl.childNodes.forEach(function(n) {
            if (n.nodeType === 3) title += n.textContent;
          });
        }
      }
    }
    title = title.trim();
    if (!title) return;

    var momentEl = card.querySelector('.song-moment-label');
    var moment = momentEl ? momentEl.textContent.trim() : '';
    var cpd = card.dataset.chordId || '';

    /* Find anchor before card */
    var anchor = card.previousElementSibling;
    while (anchor && !anchor.id) anchor = anchor.previousElementSibling;
    var anchorId = anchor ? anchor.id : '';

    songs.push({ title: title, moment: moment, cpd: cpd, anchorId: anchorId, card: card });
  });

  /* ── Lo que se compara (v3.6.26r2) ──
     Sin tildes, mayúsculas ni signos: «nada te turbe nada te espante» encuentra
     «Nada te turbe, nada te espante». `en[i]` es el lugar del texto original de
     cada letra comparada, para poder mostrar el verso tal como está escrito. */
  function llano(s) {
    var t = '', en = [], c;
    s = s.normalize('NFC');
    for (var i = 0; i < s.length; i++) {
      c = s.charAt(i).normalize('NFD').charAt(0).toLowerCase();
      if (/[a-z0-9]/.test(c)) { t += c; en.push(i); }
      else if (t && t.charAt(t.length - 1) !== ' ') { t += ' '; en.push(i); }
    }
    return { s: s, t: t, en: en };
  }

  /* La letra se lee de la ficha al abrir el buscador, no al cargar: así lleva
     las correcciones hechas en línea. Un verso por renglón, unidos con « / ». */
  function letraDe(card) {
    var c = card.querySelector('.song-body'); if (!c) return '';
    c = c.cloneNode(true);
    c.querySelectorAll('button, .chords-refs, .chords-block, .chords-toggle, .song-ornament, .lp-section, [data-action]').forEach(function(e) { e.remove(); });
    c.querySelectorAll('br').forEach(function(e) { e.replaceWith('\n'); });
    c.querySelectorAll('p, div').forEach(function(e) { e.append('\n'); });
    return c.textContent.split('\n').map(function(l) { return l.trim(); }).filter(Boolean).join(' / ');
  }
  function preparaLetras() {
    songs.forEach(function(s) {
      if (!s.t) s.t = llano(s.title);
      var l = letraDe(s.card);
      if (l !== s.crudo) { s.crudo = l; s.l = llano(l); }
    });
  }

  function escapa(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  /* El verso encontrado, con lo buscado resaltado y algo de lo que lo rodea. */
  function verso(l, p, largo) {
    var a = l.en[p], b = l.en[p + largo - 1] + 1, s = l.s;
    var ini = s.lastIndexOf(' / ', a), fin = s.indexOf(' / ', b);
    ini = ini < 0 ? 0 : ini + 3; if (fin < 0) fin = s.length;
    if (a - ini > 40) ini = s.indexOf(' ', a - 40) + 1;
    var corto = fin - b > 60; if (corto) fin = s.indexOf(' ', b + 50);
    return escapa(s.slice(ini, a)) + '<mark>' + escapa(s.slice(a, b)) + '<\/mark>' + escapa(s.slice(b, fin)) + (corto ? '…' : '');
  }

  /* ── Render results ──
     Primero los que lo llevan en el título; después, los que lo dicen en la
     letra (desde tres letras, y al comienzo de una palabra). */
  function render(query) {
    var q = llano(query).t.trim(), porTitulo = [], porLetra = [];
    songs.forEach(function(s) {
      if (!q || s.t.t.indexOf(q) !== -1) { porTitulo.push(s); return; }
      if (q.length < 3 || !s.l) return;
      var p = (' ' + s.l.t).indexOf(' ' + q);
      if (p !== -1) porLetra.push({ s: s, v: verso(s.l, p, q.length) });
    });

    function fila(s, v) {
      return '<button type="button" class="pd-res" data-n="' + songs.indexOf(s) + '">' +
        '<span class="pd-res-momento">' + escapa(s.moment) + '<\/span>' +
        '<span class="pd-res-txt"><span class="pd-res-titulo">' + escapa(s.title) + '<\/span>' +
        (v ? '<span class="pd-res-verso">' + v + '<\/span>' : '') + '<\/span><\/button>';
    }
    var html = porTitulo.map(function(s) { return fila(s); }).join('');
    if (porLetra.length) {
      html += '<div class="pd-res-grupo">En la letra<\/div>' + porLetra.map(function(x) { return fila(x.s, x.v); }).join('');
    }
    if (!html) html = '<div class="pd-res-nada">Sin resultados para «' + escapa(query) + '»<\/div>';
    results.innerHTML = html;
    results.scrollTop = 0;
  }
  results.addEventListener('click', function(e) {
    var b = e.target.closest('.pd-res'); if (!b) return;
    var s = songs[+b.dataset.n]; goTo(s.anchorId, s.cpd);
  });

  /* ── Open / Close ── */
  function open() {
    isOpen = true;
    overlay.style.display = 'flex';
    input.value = '';
    preparaLetras();
    render('');
    setTimeout(function() { input.focus(); }, 50);
  }

  function close() {
    isOpen = false;
    overlay.style.display = 'none';
    input.value = '';
  }

  function toggle() { isOpen ? close() : open(); }

  /* ── Go to song ── */
  function goTo(anchorId, cpd) {
    close();
    var target = anchorId ? document.getElementById(anchorId) : null;
    var card = cpd ? document.querySelector('[data-chord-id="' + cpd + '"]') : null;
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (card) {
      card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    /* Flash */
    if (card) {
      card.style.transition = 'box-shadow 0.3s';
      card.style.boxShadow = '0 0 0 3px #C8943C, 0 4px 20px rgba(200,148,60,0.4)';
      setTimeout(function() { card.style.boxShadow = ''; }, 1500);
    }
  }

  /* ── Input handler ── */
  input.addEventListener('input', function() { render(input.value); });

  /* ── Keyboard ── */
  document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape' && isOpen) close();
  });

  /* ── Public API ── */
  window.PDSearch = { open: open, close: close, toggle: toggle, goTo: goTo };
})();
