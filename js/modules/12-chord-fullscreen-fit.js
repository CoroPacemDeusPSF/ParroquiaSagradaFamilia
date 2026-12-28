/* ────────────────────────────────────────────────────────────────────────────
 * Coro Pacem Deus — Parroquia Sagrada Familia
 * ────────────────────────────────────────────────────────────────────────────
 *
 *   @file       js/modules/12-chord-fullscreen-fit.js
 *   @brief      Paginación horizontal de acordes en fullscreen + pinch zoom
 *   @author     Renzo Núñez Berdejo
 *   @project    Cancionero Dominical
 *   @version    v3.6.26r1
 *
 * ────────────────────────────────────────────────────────────────────────────
 */

/* ============================================================================
   12-chord-fullscreen-fit.js  —  v3.2.46r20
   ============================================================================
   PAGINACIÓN HORIZONTAL — REESCRITURA COMPLETA
   ────────────────────────────────────────────────────────────────────────────
   Reemplaza el approach r10/r12 (cols + scroll vertical continuo) por un
   sistema de páginas discretas con swipe horizontal, estilo libro digital
   o partitura física.

   PROBLEMAS QUE RESUELVE
     r10/r12 funcionaba pero tenía 3 issues sin resolver:
       1. Para ver el final de una columna había que scrollear hacia abajo.
       2. Para ver el inicio de la siguiente columna había que scrollear
          hacia arriba. Inútil para un músico tocando.
       3. La transpose-bar sticky tapaba parte del texto al scrollear.

     Con paginación horizontal:
       • Cada "página" muestra exactamente lo que cabe: N cols × pageH.
       • Para ver más, swipe lateral o tap en la flecha derecha.
       • Sin scroll vertical → la transpose-bar nunca tapa nada.

   MECANISMO
     1. El browser distribuye el contenido en cols dentro del wrapper con
        `column-count: N`, `column-fill: auto`, `height: 100%`.
     2. Cuando el contenido excede la altura disponible en N cols, el
        browser crea cols extras horizontalmente. Esas cols extras son las
        "siguientes páginas".
     3. El pager (contenedor exterior) tiene `overflow-x: auto` y
        `scroll-snap-type: x mandatory`, así el browser snapea cada
        scroll. JS complementa con snap programático en touchend para
        máxima fluidez en tablet.

   UI DE NAVEGACIÓN
     • Flecha derecha pulsante en el borde — desaparece al llegar a la
       última página. Estilo "tutorial móvil": sutil pero presente.
     • Flecha izquierda equivalente cuando no estás en página 1.
     • Contador "1/3" abajo al centro, solo visible si hay más de 1 página.
     • Flechas son tap-able: avanzan/retroceden una página.
     • Si el contenido cabe en 1 sola página: sin indicadores de ningún tipo.

   PINCH-TO-ZOOM
     Sigue funcionando. Cambia `--cf-fs` del wrapper, el browser refluya
     el contenido, las cols se reorganizan y el número total de páginas
     puede cambiar (más zoom → más páginas, menos zoom → menos páginas).
     Tras el reflow, recalculamos el contador y la visibilidad de las
     flechas.

   API PÚBLICA (sin cambios respecto a r10):
     window.enterChordFit(block)
     window.exitChordFit(block)
   ============================================================================ */

(function () {
  'use strict';

  // ────────────────────────────────────────────────────────────
  // CONSTANTES
  // ────────────────────────────────────────────────────────────
  var FS_DEFAULT       = 0.95;   // rem — font-size inicial
  var PINCH_FS_MIN     = 0.4;    // rem — pinch min
  var PINCH_FS_MAX     = 3.0;    // rem — pinch max
  var DOUBLETAP_MS     = 320;    // ventana double-tap

  var SCROLL_UI_DEBOUNCE_MS = 30;   // delay para actualizar UI tras scroll
  var SNAP_AFTER_TOUCH_MS   = 300;  // r16: era 100, muy rápido — interrumpía inertia
  var SNAP_AFTER_SCROLL_MS  = 320;  // r16: era 140, mismo motivo
  var RESIZE_DEBOUNCE_MS    = 120;  // debounce de ResizeObserver

  // ────────────────────────────────────────────────────────────
  // DECISIÓN DE COLUMNAS según ancho del CONTENEDOR
  // ────────────────────────────────────────────────────────────
  // Igual que en r12: medimos el block real, no window.innerWidth.
  // El módulo 06 garantiza con su retry pattern que clientWidth >= 100
  // antes de llamarnos.
  function pickCols(availW) {
    if (availW < 700)  return 1;
    if (availW < 1200) return 2;
    return 3;
  }

  // ────────────────────────────────────────────────────────────
  // PARTIR EL HTML EN SECCIONES
  // ────────────────────────────────────────────────────────────
  // Heredado de r10. Detecta títulos, headers de sección, y anotaciones
  // inline (INTRO:/OUTRO:/etc.) para fusionarlas con su cuerpo siguiente.
  // Esto da unidades semánticas que el browser luego distribuye en cols.
  function splitSections(html) {
    var raw = html
      .split(/\n[ \t]*\n+/)
      .map(function (s) { return s.trim(); })
      .filter(function (s) { return s.length > 0; });

    function isOnlyTitle(s) {
      return /^<b\s+class=["']chord-title["']>[^<]*<\/b>$/.test(s.trim());
    }
    function isOnlyCapo(s) {
      var t = s.trim();
      if (t.charAt(0) !== '⚠') return false;
      return !/<span\s+class=["']chord["']/.test(t);
    }
    function isOnlySectionHeader(s) {
      var stripped = s.replace(/<\/?b[^>]*>/g, '').trim();
      if (/^[═─━]{2,}\s+.+\s+[═─━]{2,}/.test(stripped)) {
        return /^<b[^>]*>[^<]*<\/b>$/.test(s.trim());
      }
      return false;
    }
    function isAnnotationLine(s) {
      var t = s.trim();
      return /^(INTRO|OUTRO|FINAL|PUENTE|INTERLUDIO|TAG|CODA)\s*:/i.test(t);
    }

    var merged = [];
    var i = 0;
    while (i < raw.length) {
      var current = raw[i];
      if (isOnlyTitle(current)) {
        var combo = current;
        i++;

        // r20: rastrear si hubo annotation tipo "INTRO:" para decidir si
        // mergear el siguiente chunk con el título o dejarlo como sección
        // aparte (con su propio margen).
        var hadAnnotation = false;

        while (i < raw.length && isOnlyCapo(raw[i]))         { combo += '\n' + raw[i]; i++; }
        while (i < raw.length && isAnnotationLine(raw[i]))   {
          combo += '\n' + raw[i];
          i++;
          hadAnnotation = true;
        }

        if (i < raw.length && isOnlySectionHeader(raw[i])) {
          // Section header (═══ ESTROFA ═══) debe pegarse a su body
          // siguiente — el header sin body sería raro.
          combo += '\n' + raw[i]; i++;
          if (i < raw.length) { combo += '\n' + raw[i]; i++; }
        } else if (!hadAnnotation) {
          // Caso tradicional: título seguido directo por body, sin
          // annotation ni header. Mergear como una unidad.
          if (i < raw.length) { combo += '\n' + raw[i]; i++; }
        }
        // r20: si HUBO annotation (INTRO:) y NO hay section header, NO
        // mergear más. La primera estrofa queda como sección aparte y
        // recibe el margin-bottom: 1.1em entre intro/estrofa que pidió
        // Renzo. Antes de r20, la INTRO se pegaba a la primera estrofa
        // sin separación visual.

        merged.push(combo);
        continue;
      }
      if (isOnlySectionHeader(current) && i + 1 < raw.length) {
        merged.push(current + '\n' + raw[i + 1]);
        i += 2;
        continue;
      }
      if (isAnnotationLine(current) && merged.length > 0) {
        merged[merged.length - 1] += '\n' + current;
        i++;
        continue;
      }
      merged.push(current);
      i++;
    }
    return merged;
  }

  // ────────────────────────────────────────────────────────────
  // CONSTRUCCIÓN DE NODOS DEL DOM
  // ────────────────────────────────────────────────────────────
  function buildWrapper(html) {
    var wrapper = document.createElement('div');
    wrapper.className = 'chord-fit-wrapper';

    var sections = splitSections(html);
    sections.forEach(function (sectionHtml) {
      var section = document.createElement('div');
      section.className = 'chord-fit-section';

      // r18: <div> en lugar de <pre>.
      // Los browsers tratan <pre> como ATÓMICO en CSS multi-column —
      // no permiten partirlos entre columnas. Cuando una estrofa entera
      // no cabe en lo que queda de col, el browser la mueve completa a
      // la siguiente, dejando un gran hueco. Confirmado por el JSON r17:
      // contenido 1609px, espacio efectivo 2×562=1124px → ~480px de
      // hueco desperdiciado.
      // Un <div> con white-space:pre se ve idéntico (alineación
      // preservada) pero NO es atómico: el browser lo parte
      // naturalmente entre líneas, llenando completamente las cols.
      var pre = document.createElement('div');
      pre.className = 'chord-fit-pre';
      var cleaned = sectionHtml
        .replace(/^[\s\n]+/, '')
        .replace(/[\s\n]+$/, '')
        .replace(/\n[ \t]*\n[\s\n]*/g, '\n');
      pre.innerHTML = cleaned;

      section.appendChild(pre);
      wrapper.appendChild(section);
    });
    return wrapper;
  }

  function buildPager(wrapper) {
    var pager = document.createElement('div');
    pager.className = 'chord-fit-pager';
    pager.appendChild(wrapper);
    return pager;
  }

  // Indicador de página "1/3" — solo visible cuando hay >1 páginas
  function buildPageIndicator() {
    var ind = document.createElement('div');
    ind.className = 'chord-fit-page-indicator';
    ind.setAttribute('aria-live', 'polite');
    ind.setAttribute('aria-atomic', 'true');
    ind.innerHTML =
      '<span class="cf-pi-current">1</span>' +
      '<span class="cf-pi-sep">/</span>' +
      '<span class="cf-pi-total">1</span>';
    return ind;
  }

  // Flechas hint izquierda/derecha — desaparecen cuando no aplican
  function buildHints() {
    var hints = document.createElement('div');
    hints.className = 'chord-fit-hints';
    hints.innerHTML =
      '<button type="button" class="cf-hint cf-hint-left" aria-label="Página anterior">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          '<polyline points="15 18 9 12 15 6"></polyline>' +
        '</svg>' +
      '</button>' +
      '<button type="button" class="cf-hint cf-hint-right" aria-label="Siguiente página">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          '<polyline points="9 18 15 12 9 6"></polyline>' +
        '</svg>' +
      '</button>';
    return hints;
  }

  // ────────────────────────────────────────────────────────────
  // ESTADO DE PÁGINAS (cálculo en vivo)
  // ────────────────────────────────────────────────────────────
  function getPageState(block) {
    var pager = block._cfPager;
    if (!pager || pager.clientWidth === 0) {
      return { pageW: 0, totalPages: 1, currentPage: 1, maxScroll: 0 };
    }
    var pageW    = pager.clientWidth;
    var totalW   = pager.scrollWidth;
    var maxScroll = Math.max(0, totalW - pageW);

    // r19: ceil con tolerancia -0.05 para errores de floating point.
    // Antes era Math.round → bug: con scrollW=1511 y pageW=1018 daba 1
    // (round(1.484)) cuando claramente hay 2 páginas (la 2da parcial).
    var totalPages = Math.max(1, Math.ceil(totalW / pageW - 0.05));

    // r19: currentPage por proximidad a las posiciones REALES de cada
    // página. La última página puede ser parcial (su posición = maxScroll
    // < (totalPages-1)*pageW). Antes usaba round simple → fallaba en
    // landscape donde la última página queda parcial.
    var scrollLeft = pager.scrollLeft;
    var nearestPage = 1;
    var nearestDist = Math.abs(scrollLeft - 0);
    for (var i = 1; i < totalPages; i++) {
      var pos  = (i === totalPages - 1) ? maxScroll : (i * pageW);
      var dist = Math.abs(scrollLeft - pos);
      if (dist < nearestDist) {
        nearestDist = dist;
        nearestPage = i + 1;
      }
    }

    return {
      pageW:       pageW,
      totalPages:  totalPages,
      currentPage: nearestPage,
      maxScroll:   maxScroll
    };
  }

  function updateUI(block) {
    var state = getPageState(block);
    block._cfState = state;

    // Indicador "1/3"
    var ind = block._cfIndicator;
    if (ind) {
      var hidden = state.totalPages <= 1;
      ind.classList.toggle('cf-pi-visible', !hidden);
      if (!hidden) {
        ind.querySelector('.cf-pi-current').textContent = state.currentPage;
        ind.querySelector('.cf-pi-total').textContent   = state.totalPages;
      }
    }

    // Flechas hint
    var hints = block._cfHints;
    if (hints) {
      var leftBtn  = hints.querySelector('.cf-hint-left');
      var rightBtn = hints.querySelector('.cf-hint-right');
      var hasLeft  = state.currentPage > 1;
      var hasRight = state.currentPage < state.totalPages;
      leftBtn.classList.toggle('cf-hint-visible',  hasLeft);
      rightBtn.classList.toggle('cf-hint-visible', hasRight);
    }
  }

  // ────────────────────────────────────────────────────────────
  // NAVEGACIÓN ENTRE PÁGINAS
  // ────────────────────────────────────────────────────────────
  function gotoPage(block, page) {
    var pager = block._cfPager;
    if (!pager) return;
    var state = getPageState(block);
    page = Math.max(1, Math.min(state.totalPages, page));

    // r16: cancelar cualquier snap programático pendiente que pueda
    // interferir con la navegación explícita por flecha.
    if (block._cfSnapTimer) {
      clearTimeout(block._cfSnapTimer);
      block._cfSnapTimer = null;
    }

    // r19: la última página puede ser parcial — su posición es maxScroll,
    // no (totalPages-1)*pageW. Usar maxScroll evita scrollear más allá
    // del límite real del browser.
    var targetPx;
    if (page === state.totalPages && state.totalPages > 1) {
      targetPx = state.maxScroll;
    } else {
      targetPx = (page - 1) * state.pageW;
    }

    pager.scrollTo({ left: targetPx, behavior: 'smooth' });
  }

  // Snap programático: encuentra la posición de página más cercana.
  // r19: usa positions reales (con la última = maxScroll). Antes
  // usaba Math.round simple → fallaba con páginas parciales: si maxScroll
  // < pageW/2, scrollLeft nunca alcanzaba round=1 y el snap regresaba
  // siempre a 0 (síntoma "avanza y retrocede solo").
  function snapToNearest(block) {
    var pager = block._cfPager;
    if (!pager) return;
    var state = getPageState(block);
    if (state.totalPages <= 1) return;

    // Construir array de posiciones reales de cada página:
    //   [0, pageW, 2*pageW, ..., maxScroll]
    var positions = [];
    for (var i = 0; i < state.totalPages - 1; i++) {
      positions.push(i * state.pageW);
    }
    positions.push(state.maxScroll);

    // Encontrar la posición más cercana al scrollLeft actual
    var scrollLeft = pager.scrollLeft;
    var nearest    = positions[0];
    var minDist    = Math.abs(scrollLeft - positions[0]);
    for (var j = 1; j < positions.length; j++) {
      var d = Math.abs(scrollLeft - positions[j]);
      if (d < minDist) { minDist = d; nearest = positions[j]; }
    }

    if (Math.abs(scrollLeft - nearest) > 1) {
      pager.scrollTo({ left: nearest, behavior: 'smooth' });
    }
  }

  // ────────────────────────────────────────────────────────────
  // PINCH-TO-ZOOM (móvil/tablet)
  // ────────────────────────────────────────────────────────────
  function setupPinch(pager, wrapper, baseFs, block) {
    var currentFs = block._cfInicial || baseFs;
    var initialDistance = 0, initialFs = baseFs, pinching = false;

    function distance(t) {
      var dx = t[0].clientX - t[1].clientX;
      var dy = t[0].clientY - t[1].clientY;
      return Math.sqrt(dx * dx + dy * dy);
    }
    function clamp(x, mn, mx) { return Math.min(mx, Math.max(mn, x)); }

    function applyFs(fs) {
      currentFs = fs;
      wrapper.style.setProperty('--cf-fs', fs.toFixed(3) + 'rem');
      if (block._cfAlZoom) block._cfAlZoom(fs === baseFs ? 0 : fs);
      if (block._cfLineas) { pideRecolocar(block); return; }
      // Tras el reflow del browser, recalcular UI (numPages cambia)
      requestAnimationFrame(function () {
        requestAnimationFrame(function () { updateUI(block); });
      });
    }

    function onTouchStart(e) {
      if (e.touches.length === 2) {
        pinching = true;
        initialDistance = distance(e.touches);
        initialFs = currentFs;
        e.preventDefault();
      }
    }
    function onTouchMove(e) {
      if (pinching && e.touches.length === 2) {
        var nd = distance(e.touches);
        if (initialDistance > 0) {
          applyFs(clamp(initialFs * (nd / initialDistance), PINCH_FS_MIN, PINCH_FS_MAX));
        }
        e.preventDefault();
      }
    }
    function onTouchEnd(e) {
      if (e.touches.length < 2) pinching = false;
    }

    var lastTap = 0;
    function onTap(e) {
      // Ignorar taps en hints/buttons/etc.
      if (e.target.closest('button, a, .transpose-bar, .cf-hint')) return;
      if (e.touches && e.touches.length > 0) return;
      var now = Date.now();
      if (now - lastTap < DOUBLETAP_MS) {
        applyFs(baseFs);
        lastTap = 0;
        e.preventDefault();
      } else {
        lastTap = now;
      }
    }

    pager.addEventListener('touchstart', onTouchStart, { passive: false });
    pager.addEventListener('touchmove',  onTouchMove,  { passive: false });
    pager.addEventListener('touchend',   onTouchEnd,   { passive: true  });
    pager.addEventListener('touchend',   onTap,        { passive: false });

    return function cleanup() {
      pager.removeEventListener('touchstart', onTouchStart);
      pager.removeEventListener('touchmove',  onTouchMove);
      pager.removeEventListener('touchend',   onTouchEnd);
      pager.removeEventListener('touchend',   onTap);
    };
  }

  // ────────────────────────────────────────────────────────────
  // WHEEL ZOOM (desktop, con Ctrl/Cmd)
  // ────────────────────────────────────────────────────────────
  function setupWheelZoom(pager, wrapper, baseFs, block) {
    var currentFs = block._cfInicial || baseFs, STEP = 0.05;

    function applyFs(fs) {
      currentFs = Math.min(PINCH_FS_MAX, Math.max(PINCH_FS_MIN, fs));
      wrapper.style.setProperty('--cf-fs', currentFs.toFixed(3) + 'rem');
      if (block._cfAlZoom) block._cfAlZoom(currentFs === baseFs ? 0 : currentFs);
      if (block._cfLineas) { pideRecolocar(block); return; }
      requestAnimationFrame(function () {
        requestAnimationFrame(function () { updateUI(block); });
      });
    }

    function onWheel(e) {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      applyFs(currentFs + (e.deltaY > 0 ? -STEP : STEP));
    }
    function onDblClick(e) {
      if (e.target.closest('button, a, .transpose-bar, .cf-hint')) return;
      e.preventDefault();
      applyFs(baseFs);
    }
    pager.addEventListener('wheel',    onWheel, { passive: false });
    pager.addEventListener('dblclick', onDblClick);
    return function cleanup() {
      pager.removeEventListener('wheel',    onWheel);
      pager.removeEventListener('dblclick', onDblClick);
    };
  }

  // ────────────────────────────────────────────────────────────
  // RESIZE OBSERVER (rotación, fullscreen tardío, etc.)
  // ────────────────────────────────────────────────────────────
  function setupResizeObserver(block, pager, wrapper) {
    if (typeof ResizeObserver === 'undefined') return function () {};

    var debounceTimer = null;

    var ro = new ResizeObserver(function () {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(function () {
        if (block._cfLineas) { pideRecolocar(block); return; }
        var w = block.clientWidth || window.innerWidth;
        var newCols = pickCols(w);
        var current = parseInt(wrapper.style.getPropertyValue('--cf-cols'), 10);
        if (newCols !== current) {
          wrapper.style.setProperty('--cf-cols', newCols);
        }
        // Re-snap en caso que el ancho cambie y el scroll-left quede en
        // un punto intermedio. También recalcula UI.
        requestAnimationFrame(function () {
          requestAnimationFrame(function () {
            snapToNearest(block);
            updateUI(block);
          });
        });
      }, RESIZE_DEBOUNCE_MS);
    });

    ro.observe(block);

    return function cleanup() {
      if (debounceTimer) clearTimeout(debounceTimer);
      try { ro.disconnect(); } catch (e) { /* noop */ }
    };
  }

  // ────────────────────────────────────────────────────────────
  // SCROLL LISTENER — actualizar UI + snap programático
  // ────────────────────────────────────────────────────────────
  function setupScrollListener(pager, block) {
    var uiTimer = null;
    var isTouching = false;

    function onScroll() {
      // Update UI rápido para feedback fluido
      if (uiTimer) clearTimeout(uiTimer);
      uiTimer = setTimeout(function () { updateUI(block); }, SCROLL_UI_DEBOUNCE_MS);

      // Snap solo cuando NO está siendo tocado (deja que el navegador
      // termine la inertia primero). Usamos block._cfSnapTimer para
      // que gotoPage pueda cancelarlo si el usuario tap en flecha.
      if (!isTouching) {
        if (block._cfSnapTimer) clearTimeout(block._cfSnapTimer);
        block._cfSnapTimer = setTimeout(function () {
          snapToNearest(block);
          block._cfSnapTimer = null;
        }, SNAP_AFTER_SCROLL_MS);
      }
    }

    function onTouchStart() {
      isTouching = true;
      if (block._cfSnapTimer) {
        clearTimeout(block._cfSnapTimer);
        block._cfSnapTimer = null;
      }
    }
    function onTouchEnd() {
      isTouching = false;
      if (block._cfSnapTimer) clearTimeout(block._cfSnapTimer);
      // Tras touchend, dejar que la inertia termine antes del snap final
      block._cfSnapTimer = setTimeout(function () {
        snapToNearest(block);
        block._cfSnapTimer = null;
      }, SNAP_AFTER_TOUCH_MS);
    }

    pager.addEventListener('scroll',      onScroll,    { passive: true });
    pager.addEventListener('touchstart',  onTouchStart,{ passive: true });
    pager.addEventListener('touchend',    onTouchEnd,  { passive: true });
    pager.addEventListener('touchcancel', onTouchEnd,  { passive: true });

    return function cleanup() {
      if (uiTimer) clearTimeout(uiTimer);
      if (block._cfSnapTimer) {
        clearTimeout(block._cfSnapTimer);
        block._cfSnapTimer = null;
      }
      pager.removeEventListener('scroll',      onScroll);
      pager.removeEventListener('touchstart',  onTouchStart);
      pager.removeEventListener('touchend',    onTouchEnd);
      pager.removeEventListener('touchcancel', onTouchEnd);
    };
  }

  // ────────────────────────────────────────────────────────────
  // CLICKS EN LAS FLECHAS HINT
  // ────────────────────────────────────────────────────────────
  function setupHintClicks(hints, block) {
    function onClick(e) {
      var btn = e.target.closest('.cf-hint');
      if (!btn) return;
      e.preventDefault();
      e.stopPropagation();
      var dir = btn.classList.contains('cf-hint-right') ? 1 : -1;
      var state = block._cfState || getPageState(block);
      gotoPage(block, state.currentPage + dir);
    }
    hints.addEventListener('click', onClick);
    return function cleanup() {
      hints.removeEventListener('click', onClick);
    };
  }

  // ────────────────────────────────────────────────────────────
  // PC: COLUMNAS A LA MEDIDA DEL TEXTO (v3.6.17)
  // ────────────────────────────────────────────────────────────
  // Antes el número de columnas salía solo del ancho de la pantalla (3 iguales
  // desde 1200 px) y no del tamaño de la letra: al hacer zoom el texto crecía,
  // la columna no, y como los versos no se parten (white-space: pre) se
  // montaban unos sobre otros aunque sobrara pantalla a la derecha.
  // En PC ya no se usan las columnas de CSS. Se mide cada línea y:
  //   1. cada columna toma el ancho de SU verso más largo;
  //   2. en una página entran tantas columnas como quepan de verdad;
  //   3. un verso va siempre con su fila de acordes, y un rótulo con lo suyo;
  //   4. si no cuesta una página más, las estrofas no se parten;
  //   5. un verso más ancho que la pantalla se dobla junto con sus acordes.
  // Se rehace al cambiar el zoom, la ventana o la tonalidad.
  // En celular y tableta todo sigue como estaba.
  function esPC() {
    return !!window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  }

  /* Trozo [a, b) de una línea, con sus etiquetas (los acordes son <span>). */
  function trozo(el, a, b) {
    var w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null), n, p = 0, r = document.createRange(), puesto = false;
    r.selectNodeContents(el);
    while ((n = w.nextNode())) {
      var fin = p + n.data.length;
      if (!puesto && a < fin) { r.setStart(n, a - p); puesto = true; }
      if (b <= fin) { r.setEnd(n, b - p); break; }
      p = fin;
    }
    var d = document.createElement('div');
    if (!puesto) return d;
    /* Si todo el trozo está dentro de una etiqueta (un rótulo, un acorde solo),
       cloneContents() devuelve el texto pelado: se le devuelve su envoltura. */
    var x = r.cloneContents(), n0 = r.commonAncestorContainer;
    if (n0.nodeType === 3) n0 = n0.parentNode;
    for (; n0 && n0 !== el; n0 = n0.parentNode) { var e0 = n0.cloneNode(false); e0.appendChild(x); x = e0; }
    d.appendChild(x);
    return d;
  }

  /* Las líneas del canto: { el, texto, acordes, rotulo, inicio (abre sección), pegada (va con la siguiente) }. */
  function lineasDe(html) {
    var out = [];
    splitSections(html).forEach(function (s, seccion) {
      var caja = document.createElement('div');
      caja.innerHTML = s.replace(/^[\s\n]+/, '').replace(/[\s\n]+$/, '').replace(/\n[ \t]*\n[\s\n]*/g, '\n');
      var p = 0, abre = true;
      caja.textContent.split('\n').forEach(function (t) {
        if (t.trim()) {
          var el = trozo(caja, p, p + t.length), b = el.querySelector('b');
          var ac = !!el.querySelector('.chord');
          out.push({ el: el, texto: t, acordes: ac, inicio: abre, seccion: seccion,
                     rotulo: !ac && !!b && b.textContent.trim() === t.trim() });
          abre = false;
        }
        p += t.length + 1;
      });
    });
    /* Las notas («⚠ …», «(…)») se doblan como los rótulos; un verso, nunca. */
    out.forEach(function (l, i) {
      var s = out[i + 1];
      if (!l.acordes && !(s && s.acordes) && /^\s*[⚠(*]/.test(l.texto)) l.rotulo = true;
    });
    /* En casi todos los cantos los acordes van DEBAJO de su verso; en unos pocos
       (cpd-025, 155, 156), encima. Se decide en cada sección: si empieza en
       acordes, termina en verso y se van alternando, van encima. */
    var dibujo = {};
    out.forEach(function (l) { if (!l.rotulo) dibujo[l.seccion] = (dibujo[l.seccion] || '') + (l.acordes ? 'a' : 'v'); });
    out.forEach(function (l, i) {
      var s = out[i + 1], encima = /^(av)+$/.test(dibujo[l.seccion] || '');
      l.pegada = !!s && (l.rotulo || (!s.inicio && !s.rotulo && l.acordes !== s.acordes && l.acordes === encima));
    });
    return out;
  }

  /* Dónde doblar un verso (y su fila de acordes) para que quepa en `max` letras:
     en un espacio del verso y sin cortar ningún acorde. */
  function corte(v, c, max) {
    var i, libre = function (t, k) { return k >= t.length || t.charAt(k) === ' ' || t.charAt(k - 1) === ' '; };
    for (i = max; i > max * 0.35; i--) if (libre(v, i) && (!c || libre(c, i))) return i;
    for (i = max; i > 1; i--) if (!c || libre(c, i)) return i;
    return max;
  }

  /* Dobla las líneas que no caben ni a pantalla completa. */
  function dobla(L, max) {
    var out = [];
    for (var i = 0; i < L.length; i++) {
      var a = L[i], b = a.pegada && !a.rotulo ? L[i + 1] : null;      /* la pareja verso-acordes, en el orden que venga */
      var largo = Math.max(a.texto.length, b ? b.texto.length : 0);
      if (a.rotulo || largo <= max) { out.push(a); if (b) { out.push(b); i++; } continue; }
      var arriba = a.texto, abajo = b ? b.texto : '', p = 0, primera = true;
      var v = b && a.acordes ? abajo : arriba, c = b && a.acordes ? arriba : abajo;
      while (p < largo) {
        var tope = max - (primera ? 0 : 2), q = largo - p <= tope ? largo : p + corte(v.slice(p), b ? c.slice(p) : '', tope);
        var hay1 = arriba.slice(p, q).trim(), hay2 = b && abajo.slice(p, q).trim();
        if (hay1) out.push({ el: trozo(a.el, p, Math.min(q, arriba.length)), texto: arriba.slice(p, q), acordes: a.acordes, inicio: a.inicio && primera, sangria: !primera, pegada: !!hay2, n: a.n });
        if (hay2) out.push({ el: trozo(b.el, p, Math.min(q, abajo.length)), texto: abajo.slice(p, q), acordes: b.acordes, inicio: a.inicio && primera && !hay1, sangria: !primera, n: b.n });
        p = q; primera = false;
        while (p < largo && (p >= v.length || v.charAt(p) === ' ') && (p >= c.length || c.charAt(p) === ' ')) p++;
      }
      if (b) i++;
    }
    return out;
  }

  /* Reparte n líneas en columnas de alto H y las columnas en páginas de ancho W.
     M[i] = { w, h, aire (separación si no abre columna) }. Devuelve [[ini, fin], ...] por columna. */
  function columnas(L, M, H, enteras) {
    var out = [], n = L.length, s = 0;
    while (s < n) {
      var alto = 0, e = s, bueno = 0, medio = 0, entero = 0;
      while (e < n && alto + (e > s ? M[e].aire : 0) + M[e].h <= H + 0.5) {
        alto += (e > s ? M[e].aire : 0) + M[e].h; e++;
        if (!L[e - 1].pegada) bueno = e;
        else if (L[e - 1].rotulo) medio = e;       /* con zoom muy grande, antes soltar el rótulo que el verso de sus acordes */
        if (e === n || L[e].inicio && !L[e - 1].pegada) entero = e;
      }
      if (e < n) { if (enteras && entero > s) e = entero; else if (bueno > s) e = bueno; else if (medio > s) e = medio; }
      if (e === s) e = s + 1;                       /* una línea más alta que la pantalla */
      out.push([s, e]); s = e;
    }
    return out;
  }

  function paginas(C, M, W, G) {
    var P = [], act = null, usado = 0;
    C.forEach(function (c) {
      var w = 0; for (var i = c[0]; i < c[1]; i++) w = Math.max(w, M[i].w);
      if (act && usado + G + w <= W + 0.5) { act.push({ c: c, w: w }); usado += G + w; }
      else { act = [{ c: c, w: w }]; P.push(act); usado = w; }
      act.usado = usado;
    });
    return P;
  }

  /* El reparto con menos páginas posible, cuando llenar las columnas de arriba
     abajo deja una combinación de anchos que no entra. */
  function apretado(L, M, H, W, G) {
    var n = L.length, B = [{ p: 1, u: -G, d: -1 }];
    for (var e = 1; e <= n; e++) {
      B[e] = null; if (e < n && L[e - 1].pegada) continue;
      var alto = 0, w = 0;
      for (var s = e - 1; s >= 0; s--) {
        alto += M[s].h + (s < e - 1 ? M[s + 1].aire : 0); if (alto > H + 0.5 && s < e - 1) break;
        w = Math.max(w, M[s].w); if (!B[s]) continue;
        var k = B[s].u + G + w <= W + 0.5 ? { p: B[s].p, u: B[s].u + G + w, d: s } : { p: B[s].p + 1, u: w, d: s };
        if (!B[e] || k.p < B[e].p || (k.p === B[e].p && k.u < B[e].u)) B[e] = k;
      }
    }
    if (!B[n]) return null;
    var out = []; for (var i = n; i > 0; i = B[i].d) out.unshift([B[i].d, i]);
    return out;
  }

  var SITIO_FLECHA = 48, SITIO_CONTADOR = 34;   // px

  function recoloca(block) {
    var pager = block._cfPager, wrapper = block._cfWrapper, F = block._cfLineas;
    if (!pager || !F || pager.clientWidth < 100) return;

    /* Lo primero que se está viendo, para no perder el sitio al cambiar el zoom. */
    /* Si la persona no ha cambiado de página desde el último reparto, el sitio es
       el mismo de entonces: tomarlo otra vez en cada paso de zoom lo hacía
       retroceder poco a poco hasta la primera página. */
    var ancla = block._cfAncla || 0;
    if (block._cfPuesto == null || Math.abs(pager.scrollLeft - block._cfPuesto) > 2) {
      var antes = parseFloat(wrapper.style.getPropertyValue('--cf-ancho')) || pager.clientWidth;
      var vista = wrapper.children[Math.min(wrapper.children.length - 1, Math.round(pager.scrollLeft / antes))];
      var linea = vista && vista.querySelector('.cf-linea');
      ancla = block._cfAncla = linea ? +linea.dataset.n : 0;
    }

    /* 1. Todas las líneas en una sola columna, para medirlas. */
    wrapper.style.setProperty('--cf-ancho', pager.clientWidth + 'px');
    var pag = document.createElement('div'), col = document.createElement('div');
    pag.className = 'cf-pagina'; col.className = 'cf-columna'; pag.appendChild(col);
    wrapper.textContent = ''; wrapper.appendChild(pag);
    var regla = document.createElement('div'); regla.className = 'chord-fit-pre cf-linea'; regla.textContent = new Array(101).join('0');
    col.appendChild(regla);
    var letra = regla.getBoundingClientRect().width / 100, em = parseFloat(getComputedStyle(wrapper).fontSize) || 16;
    var cs = getComputedStyle(pag), borde = parseFloat(cs.paddingLeft);
    var W = pager.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    var H = pager.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    col.textContent = '';

    F.forEach(function (l, i) { l.n = i; });
    var L = dobla(F.map(function (l) { return { el: l.el, texto: l.el.textContent, acordes: l.acordes, rotulo: l.rotulo, inicio: l.inicio, pegada: l.pegada, n: l.n }; }), Math.max(8, Math.floor(W / letra)));
    L.forEach(function (l) {
      var d = document.createElement('div');
      d.className = 'chord-fit-pre cf-linea' + (l.sangria ? ' cf-sigue' : '') + (l.rotulo ? ' cf-rotulo' : '');
      d.dataset.n = l.n;
      Array.prototype.forEach.call(l.el.childNodes, function (x) { d.appendChild(x.cloneNode(true)); });
      l.nodo = d; col.appendChild(d);
    });
    /* Un rótulo o una nota larga se dobla al ancho de los versos: no ensancha la columna. */
    var ancho = 26 * letra;
    L.forEach(function (l) { if (!l.rotulo) ancho = Math.max(ancho, l.nodo.getBoundingClientRect().width); });
    wrapper.style.setProperty('--cf-verso', Math.min(ancho, W).toFixed(1) + 'px');
    var M = L.map(function (l) { var r = l.nodo.getBoundingClientRect(); return { w: Math.min(r.width, W), h: r.height, aire: l.inicio ? 1.1 * em : 0 }; });

    /* 2. El reparto: estrofas enteras si no cuestan una página más. */
    var G = Math.max(20, 1.6 * em), margen = 0;
    function reparte(W, H) {
      var P = null;
      [columnas(L, M, H, true), columnas(L, M, H, false), apretado(L, M, H, W, G)].forEach(function (C) {
        if (!C) return; var Q = paginas(C, M, W, G); if (!P || Q.length < P.length) P = Q;
      });
      return P;
    }
    var P = reparte(W, H);
    /* Con varias páginas salen las flechas y el contador: se les deja sitio para
       que no tapen acordes, si eso no cuesta otra página. */
    if (P.length > 1 && M.every(function (m) { return m.w <= W - 2 * SITIO_FLECHA; })) {
      var P2 = reparte(W - 2 * SITIO_FLECHA, H - SITIO_CONTADOR);
      if (P2.length === P.length) { P = P2; margen = SITIO_FLECHA; }
    }
    var util = W - 2 * margen;

    /* 3. A la pantalla. El ancho que sobra separa un poco las columnas. */
    var f = document.createDocumentFragment(), destino = 0;
    P.forEach(function (Q, k) {
      var hojaEl = document.createElement('div'); hojaEl.className = 'cf-pagina';
      var hueco = G + (Q.length > 1 ? Math.min(3 * em, (util - Q.usado) / (Q.length - 1)) : 0);
      if (margen) hojaEl.style.paddingLeft = (borde + margen) + 'px';
      hojaEl.style.setProperty('--cf-hueco', Math.max(G, hueco).toFixed(1) + 'px');
      Q.forEach(function (c) {
        var colEl = document.createElement('div'); colEl.className = 'cf-columna';
        for (var i = c.c[0]; i < c.c[1]; i++) {
          if (i > c.c[0] && M[i].aire) L[i].nodo.style.marginTop = M[i].aire.toFixed(1) + 'px';
          colEl.appendChild(L[i].nodo); if (L[i].n <= ancla) destino = k;
        }
        hojaEl.appendChild(colEl);
      });
      f.appendChild(hojaEl);
    });
    wrapper.textContent = ''; wrapper.appendChild(f);
    wrapper.style.setProperty('--cf-cols', P[0].length);
    pager.scrollTo({ left: destino * pager.clientWidth, behavior: 'instant' });
    block._cfPuesto = pager.scrollLeft;
    updateUI(block);
  }

  /* Un solo reparto por fotograma, aunque la rueda mande muchos avisos. */
  function pideRecolocar(block) {
    if (!block._cfLineas || block._cfPide) return;
    block._cfPide = requestAnimationFrame(function () { block._cfPide = 0; recoloca(block); });
  }

  /* Prepara el modo de PC. Las líneas de origen se quedan dentro del bloque, sin
     mostrarse, para que el módulo 06 también las transporte. */
  function preparaPC(block, wrapper, html) {
    var fuente = document.createElement('div'); fuente.className = 'cf-fuente';
    var L = lineasDe(html); L.forEach(function (l) { fuente.appendChild(l.el); });
    block.appendChild(fuente); block._cfLineas = L; block._cfFuente = fuente;
    wrapper.classList.add('cf-medido');
    function alPulsar(e) { if (e.target.closest('.transpose-btn, .transpose-reset, .chord-voz')) pideRecolocar(block); }
    block.addEventListener('click', alPulsar);
    return function () {
      block.removeEventListener('click', alPulsar);
      if (block._cfPide) cancelAnimationFrame(block._cfPide);
      block._cfPide = 0; block._cfLineas = null; block._cfFuente = null; block._cfAncla = 0; block._cfPuesto = null;
      if (fuente.parentNode) fuente.parentNode.removeChild(fuente);
    };
  }

  // ────────────────────────────────────────────────────────────
  // ENTRAR A FULLSCREEN-FIT
  // ────────────────────────────────────────────────────────────
  window.enterChordFit = function (block) {
    if (!block) return;
    if (block._cfPager) return;

    var pre = block.querySelector('pre:not(.cf-source-hidden)');
    if (!pre) return;

    // Construir la jerarquía de DOM
    // El Modo Misa (46) pide siempre columnas a la medida, también en celular y
    // tableta: en vivo ningún verso puede quedar encimado ni cortado.
    var pc        = esPC() || !!block._cfMedir;
    var wrapper   = pc ? document.createElement('div') : buildWrapper(pre.innerHTML);
    wrapper.className = 'chord-fit-wrapper';
    var pager     = buildPager(wrapper);
    var hints     = buildHints();
    var indicator = buildPageIndicator();

    // Activar layout fullscreen
    block.classList.add('cf-active');
    pre.classList.add('cf-source-hidden');
    block.appendChild(pager);
    block.appendChild(hints);      // hijos directos del block (no del pager)
    block.appendChild(indicator);  // así no scrollean con el contenido

    // Decidir cols según el block REAL (fix r12)
    var availW = block.clientWidth || window.innerWidth;
    var cols   = pickCols(availW);
    wrapper.style.setProperty('--cf-cols', cols);
    var fs0    = block._cfInicial || FS_DEFAULT;   // el Modo Misa recuerda el zoom de cada canto (y lo anota con _cfAlZoom)
    wrapper.style.setProperty('--cf-fs', fs0.toFixed(3) + 'rem');

    // Guardar referencias para que las funciones helper accedan
    block._cfPager     = pager;
    block._cfWrapper   = wrapper;
    block._cfHints     = hints;
    block._cfIndicator = indicator;
    block._cfBaseFs    = FS_DEFAULT;

    // En PC, columnas a la medida del texto (antes de los listeners)
    var cleanupPC = pc ? preparaPC(block, wrapper, pre.innerHTML) : null;
    if (pc) recoloca(block);

    // Enganchar listeners
    var cleanupPinch  = setupPinch(pager, wrapper, FS_DEFAULT, block);
    var cleanupWheel  = setupWheelZoom(pager, wrapper, FS_DEFAULT, block);
    var cleanupResize = setupResizeObserver(block, pager, wrapper);
    var cleanupScroll = setupScrollListener(pager, block);
    var cleanupHints  = setupHintClicks(hints, block);

    block._cfCleanup = function () {
      cleanupPinch();
      cleanupWheel();
      cleanupResize();
      cleanupScroll();
      cleanupHints();
      if (cleanupPC) cleanupPC();
    };

    // Calcular UI inicial: doble rAF para que el browser haya hecho layout
    // de las cols ANTES de medir scrollWidth.
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { updateUI(block); });
    });
  };

  // ────────────────────────────────────────────────────────────
  // SALIR DE FULLSCREEN-FIT
  // ────────────────────────────────────────────────────────────
  window.exitChordFit = function (block) {
    if (!block) return;
    if (block._cfCleanup) {
      block._cfCleanup();
      block._cfCleanup = null;
    }

    // r16: limpiar timer de snap si quedó pendiente
    if (block._cfSnapTimer) {
      clearTimeout(block._cfSnapTimer);
      block._cfSnapTimer = null;
    }

    // Quitar pager, hints, indicator
    [block._cfPager, block._cfHints, block._cfIndicator].forEach(function (el) {
      if (el && el.parentNode) el.parentNode.removeChild(el);
    });

    block._cfPager     = null;
    block._cfWrapper   = null;
    block._cfHints     = null;
    block._cfIndicator = null;
    block._cfBaseFs    = null;
    block._cfState     = null;

    block.classList.remove('cf-active');
    var hiddenPre = block.querySelector('pre.cf-source-hidden');
    if (hiddenPre) hiddenPre.classList.remove('cf-source-hidden');
  };

  // Para el Modo Misa (módulo 46): repartir de nuevo tras cambiar el tono, y
  // pasar página. `pagina` devuelve false si ya no hay más en esa dirección.
  window.ChordFit = {
    recoloca: function (block) { if (block && block._cfLineas) pideRecolocar(block); },
    pagina: function (block, paso) {
      if (!block || !block._cfPager) return false;
      var e = getPageState(block), p = (block._cfVa || e.currentPage) + paso;
      if (p < 1 || p > e.totalPages) return false;
      // Dos pulsaciones seguidas cuentan dos páginas aunque la primera siga deslizándose.
      block._cfVa = p; clearTimeout(block._cfVaT);
      block._cfVaT = setTimeout(function () { block._cfVa = 0; }, 700);
      gotoPage(block, p);
      return true;
    }
  };

})();
