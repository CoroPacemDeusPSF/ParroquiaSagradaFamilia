/* ────────────────────────────────────────────────────────────────────────────
 * Coro Pacem Deus — Parroquia Sagrada Familia
 * ────────────────────────────────────────────────────────────────────────────
 *
 *   @file       js/modules/06-chords-toggle-transpose.js
 *   @brief      Bloque de acordes: toggle, transposición ±, fullscreen, imprimir, zoom
 *   @author     Renzo Núñez Berdejo
 *   @project    Cancionero Dominical
 *   @version    v3.6.26
 *
 * ────────────────────────────────────────────────────────────────────────────
 */

/* ============================================================================
   06-chords-toggle-transpose.js
   ============================================================================
   Sistema de acordes — toggle, transposición, zoom, impresión

   MUY EXTENSO. parseChord, transposeChord, applyTranspose, injectTransposeBar, printChords. Define window.toggleChords y window.injectTransposeBar.

   ORDEN DE CARGA: posición 6 de 24 (orden DOM original).
   El orden importa: este script puede depender de globals definidos por
   scripts anteriores y/o ser dependencia de scripts posteriores.
   ============================================================================ */

// ── CHORDS TOGGLE + TRANSPOSE ─────────────────────
(function() {
  // ── Chromatic scale (Latin notation) ──
  var NOTES = ['DO','DO#','RE','RE#','MI','FA','FA#','SOL','SOL#','LA','LA#','SI'];
  // Flats → sharps mapping for lookup
  var FLAT_MAP = {'REb':'DO#','MIb':'RE#','FAb':'MI','SOLb':'FA#','LAb':'SOL#','SIb':'LA#','DOb':'SI'};

  // Parse a chord string into { root, rootIndex, suffix, bass, bassIndex }
  function parseChord(txt) {
    var t = txt.trim();
    if (!t) return null;

    // Split on slash for bass note (but not at position 0)
    var mainPart = t, bassPart = '';
    var slashIdx = t.indexOf('/');
    if (slashIdx > 0) {
      mainPart = t.substring(0, slashIdx);
      bassPart = t.substring(slashIdx + 1);
    }

    var rootInfo = extractNote(mainPart);
    if (!rootInfo) return null;

    var bassInfo = bassPart ? extractNote(bassPart) : null;

    return {
      root: rootInfo.note,
      rootIndex: rootInfo.index,
      rootCase: rootInfo.originalCase,
      rootSystem: rootInfo.system || 'latin',
      suffix: mainPart.substring(rootInfo.length),
      bass: bassInfo ? bassInfo.note : '',
      bassIndex: bassInfo ? bassInfo.index : -1,
      bassCase: bassInfo ? bassInfo.originalCase : '',
      bassSystem: bassInfo ? (bassInfo.system || 'latin') : 'latin',
      bassSuffix: bassInfo ? bassPart.substring(bassInfo.length) : '',
      hasSlash: slashIdx > 0
    };
  }

  // Extract root note from beginning of string
  function extractNote(s) {
    var upper = s.toUpperCase();
    // Latin notation: compare in UPPERCASE (flats: SIb→SIB, MIb→MIB, etc.)
    // Order: longer/more specific first
    var latinUpper = ['SOL#','SOLB','SOL','DO#','DOB','RE#','REB','MI#','MIB','FA#','FAB','LA#','LAB','SI#','SIB','SI','LA','MI','FA','DO','RE'];
    var FLAT_MAP_U  = {'REB':'DO#','MIB':'RE#','FAB':'MI','SOLB':'FA#','LAB':'SOL#','SIB':'LA#','DOB':'SI'};
    for (var i = 0; i < latinUpper.length; i++) {
      var pat = latinUpper[i];
      if (upper.indexOf(pat) === 0) {
        var note = FLAT_MAP_U[pat] || pat;
        if (note === 'MI#') note = 'FA';
        if (note === 'SI#') note = 'DO';
        var idx = NOTES.indexOf(note);
        if (idx < 0) continue;
        return { note: note, index: idx, length: pat.length, originalCase: s.substring(0, pat.length), system: 'latin' };
      }
    }
    // English notation: C, D, E, F, G, A, B (with # or b)
    var ENG_MAP = {'C':'DO','C#':'DO#','Cb':'SI','D':'RE','D#':'RE#','Db':'DO#','E':'MI','E#':'FA','Eb':'RE#','F':'FA','F#':'FA#','Fb':'MI','G':'SOL','G#':'SOL#','Gb':'FA#','A':'LA','A#':'LA#','Ab':'SOL#','B':'SI','B#':'DO','Bb':'LA#'};
    var eng = ['G#','Gb','Ab','Bb','C#','Cb','D#','Db','E#','Eb','F#','Fb','A','B','C','D','E','F','G'];
    for (var i = 0; i < eng.length; i++) {
      if (upper.indexOf(eng[i]) === 0) {
        var mapped = ENG_MAP[eng[i]];
        if (!mapped) continue;
        var idx = NOTES.indexOf(mapped);
        if (idx < 0) continue;
        return { note: mapped, index: idx, length: eng[i].length, originalCase: s.substring(0, eng[i].length), system: 'english' };
      }
    }
    return null;
  }

  // Reverse map: Latin note → English
  var LATIN_TO_ENG = {'DO':'C','DO#':'C#','RE':'D','RE#':'D#','MI':'E','FA':'F','FA#':'F#','SOL':'G','SOL#':'G#','LA':'A','LA#':'A#','SI':'B'};

  // Transpose a note index by semitones
  function transposeIndex(idx, semitones) {
    return ((idx + semitones) % 12 + 12) % 12;
  }

  // Reconstruct chord with case and notation system matching
  var BEMOLES = ['DO','REb','RE','MIb','MI','FA','SOLb','SOL','LAb','LA','SIb','SI'];
  function formatNote(noteIndex, originalCase, system, bemol) {
    var note = (bemol && system !== 'english' ? BEMOLES : NOTES)[noteIndex];
    // English notation
    if (system === 'english') {
      var eng = LATIN_TO_ENG[note] || note;
      if (originalCase && originalCase === originalCase.toLowerCase()) return eng.toLowerCase();
      return eng;
    }
    // Latin notation: detectar caso por las LETRAS, ignorando accidentales (# y b)
    // "Re"  → letras="Re"  → mixto       → title case  (e.g. Rem, Sol)
    // "SOL" → letras="SOL" → todo mayúsc → ALL CAPS    (e.g. SOL, LA)
    // "SIb" → letras="SI"  → todo mayúsc → ALL CAPS    (la b es accidental, no casing)
    // "la"  → letras="la"  → todo minúsc → minúsculas  (raro, por si acaso)
    if (!originalCase) return note;
    var letters = originalCase.replace(/[#b♭♯°]/g, '');
    if (!letters) return note;
    if (letters === letters.toLowerCase()) {
      // todo minúsculas → minúsculas
      return note.toLowerCase();
    }
    if (letters === letters.toUpperCase()) {
      // todo mayúsculas (incluyendo SIb, MIb → letras=SI,MI → mayúsculas) → ALL CAPS
      return note;
    }
    // Mixto (primera mayúscula, resto minúscula) → title case
    return note.charAt(0) + note.substring(1).toLowerCase();
  }

  function transposeChord(txt, semitones, bemol) {
    // «(RE7)», «(DO»: el paréntesis no es parte de la nota (hasta la v3.6.19
    // estos acordes se quedaban sin transportar).
    var paren = /^\(+/.exec(txt);
    if (paren) return paren[0] + transposeChord(txt.substring(paren[0].length), semitones, bemol);
    var parsed = parseChord(txt);
    if (!parsed) return txt;

    var newRoot = transposeIndex(parsed.rootIndex, semitones);
    var result = formatNote(newRoot, parsed.rootCase, parsed.rootSystem, bemol) + parsed.suffix;

    if (parsed.hasSlash) {
      var newBass = transposeIndex(parsed.bassIndex, semitones);
      result += '/' + formatNote(newBass, parsed.bassCase, parsed.bassSystem, bemol) + parsed.bassSuffix;
    }

    return result;
  }

  // Rótulos que dicen EL TONO DE LA HOJA: «⚠ TONALIDAD: SOL, modula a LA»,
  // «⚠ CAPO +1 · Tono: MIb». Se transportan con los acordes; lo que sigue a la
  // raya o al paréntesis es comentario y no se toca. Cualquier otra nota con ⚠
  // es fija; en particular la etiqueta de voz, «⚠ Tonalidad masculina: MI», que
  // dice en qué tono lo canta esa voz sea cual sea el tono de la hoja (v3.6.24).
  var ROTULO = /^(\s*⚠.*?(?:TONALIDAD|Tono)\s*:\s*)([^—(]*)(.*)$/i;
  function transposeLabel(txt, semitones, bemol) {
    var m = ROTULO.exec(txt);
    if (!m) return txt;
    return m[1] + m[2].replace(NOTA_SUELTA, function(_, antes, nota) {
      return antes + transposeChord(nota, semitones, bemol);
    }) + m[3];
  }
  var NOTA_SUELTA = /(^|[^\wáéíóúñÁÉÍÓÚÑ])((?:SOL|DO|RE|MI|FA|LA|SI)[#b]?m?|(?:Sol|Do|Re|Mi|Fa|La|Si)[#b]?m)(?![\wáéíóúñÁÉÍÓÚÑ#])/g;

  /* La tónica de una hoja: la que dice su rótulo o, si no lo lleva, el último
     acorde. Devuelve «LA», «Fa#m»… o ''. */
  function tonica(rotulos, acordes) {
    for (var i = 0; i < rotulos.length; i++) {
      var m = ROTULO.exec(rotulos[i]);
      if (m) { NOTA_SUELTA.lastIndex = 0; var n = NOTA_SUELTA.exec(m[2]); if (n) return n[2]; }
    }
    var u = acordes.length ? /^\(*((?:SOL|DO|RE|MI|FA|LA|SI)[#b]?(?:m(?!aj))?)/i.exec(acordes[acordes.length - 1]) : null;
    return u ? u[1] : '';
  }
  /* ¿Ese tono, ya transportado, se escribe con bemoles? FA, SIb, MIb, LAb y REb;
     Rem, Solm, Dom, Fam, Sibm y Mibm. El mismo criterio que el generador. */
  function conBemoles(tono, semitones) {
    var p = tono && semitones ? parseChord(tono) : null;
    if (!p) return false;
    return (/^m/.test(p.suffix) ? [2, 7, 0, 5, 10, 3] : [5, 10, 3, 8, 1]).indexOf(transposeIndex(p.rootIndex, semitones)) >= 0;
  }

  /* ── EL TONO DE CADA CANTO (v3.6.20) ────────────────────────────────────
     Vive en el bloque (block._tono), no en la barra: así lo comparten la vista
     normal, la pantalla completa y el editor, y dura hasta Reset o hasta
     recargar la página. Quien reemplace el contenido del <pre> llama después a
     PDTono.aplica(id), que lo deja en el tono vigente. */
  function pintaEtiqueta(block) {
    var n = block._tono || 0, label = block.querySelector('.transpose-label');
    if (label) label.textContent = n === 0 ? 'Original' : (n > 0 ? '+' + n : '' + n);
    block.querySelectorAll('.chord-voz').forEach(function(el) {
      var d = haciaVoz(block, el);
      el.setAttribute('aria-pressed', d !== null && d === n ? 'true' : 'false');
    });
  }

  /* ── Tocar la etiqueta de voz lleva el canto a ese tono (v3.6.25) ──
     Por el camino más corto (de LA a MI son −5, no +7). Tocarla otra vez, ya en
     ese tono, vuelve al original. null si no se reconoce alguno de los dos. */
  function haciaVoz(block, el) {
    NOTA_SUELTA.lastIndex = 0;
    var m = NOTA_SUELTA.exec(el.textContent.split(':').slice(1).join(':'));
    var voz = m && parseChord(m[2]), hoja = parseChord(tonicaDelBloque(block));
    if (!voz || !hoja) return null;
    var d = transposeIndex(voz.rootIndex, -hoja.rootIndex);
    return d > 6 ? d - 12 : d;
  }
  function tocaVoz(el) {
    var block = el.closest('.chords-block');
    var d = block ? haciaVoz(block, el) : null;
    if (d !== null) applyTranspose(block.id.replace('chords-block-', ''), (block._tono || 0) === d ? 0 : d);
  }
  document.addEventListener('click', function(e) {
    var el = e.target.closest && e.target.closest('.chords-block .chord-voz');
    if (el) tocaVoz(el);
  });
  document.addEventListener('keydown', function(e) {
    if ((e.key !== 'Enter' && e.key !== ' ') || !e.target.classList || !e.target.classList.contains('chord-voz')) return;
    e.preventDefault();
    e.target.click();
  });

  /* Cada acorde sobre su sílaba (v3.6.21). «LA» pasa a «SOL#» y ocupa dos letras
     más: el espacio que sigue las absorbe, para que los demás acordes de la fila
     no se corran. Se guarda en el propio acorde cuánto espacio tenía detrás
     (data-hueco), porque la pantalla completa trabaja con una copia del HTML.
     Entre dos acordes queda siempre al menos un espacio; lo que no quepa se
     recupera en el siguiente hueco de la fila. */
  function enSuSilaba(block) {
    var corrido = 0, previo = null;
    block.querySelectorAll('.chord').forEach(function(el) {
      // ¿Sigue la misma fila? Entre un acorde y el siguiente no puede haber un salto de línea.
      var misma = false;
      if (previo && previo.parentNode === el.parentNode) {
        misma = true;
        for (var n = previo.nextSibling; n && n !== el; n = n.nextSibling) if (n.textContent.indexOf('\n') >= 0) { misma = false; break; }
      }
      if (!misma) corrido = 0;
      previo = el;
      var sig = el.nextSibling, texto = sig && sig.nodeType === 3 ? sig.data : '';
      var hay = /^ */.exec(texto)[0].length;
      if (el.dataset.hueco === undefined) el.dataset.hueco = hay;
      var hueco = +el.dataset.hueco;
      corrido += el.textContent.length - (el.dataset.original || el.textContent).length;
      var queda = hueco === 0 ? 0 : Math.max(1, hueco - corrido);
      corrido -= hueco - queda;
      if (sig && sig.nodeType === 3 && queda !== hay) sig.data = new Array(queda + 1).join(' ') + texto.substring(hay);
    });
  }

  function muestra(block, semitones) {
    var bemol = conBemoles(tonicaDelBloque(block), semitones);
    // Store original on first call
    block.querySelectorAll('.chord').forEach(function(el) {
      if (!el.dataset.original) el.dataset.original = el.textContent;
      el.textContent = semitones === 0 ? el.dataset.original : transposeChord(el.dataset.original, semitones, bemol);
    });
    enSuSilaba(block);
    block.querySelectorAll('b').forEach(function(el) {
      if (el.children.length || !(el.dataset.original || ROTULO.test(el.textContent))) return;
      if (!el.dataset.original) el.dataset.original = el.textContent;
      el.textContent = semitones === 0 ? el.dataset.original : transposeLabel(el.dataset.original, semitones, bemol);
    });
  }

  function tonicaDelBloque(block) {
    var pre = block.querySelector('pre') || block;
    var orig = function(el) { return el.dataset.original || el.textContent; };
    return tonica(Array.prototype.map.call(pre.querySelectorAll('b'), orig), Array.prototype.map.call(pre.querySelectorAll('.chord'), orig));
  }

  /* Cuántos semitonos hay de una hoja a otra versión suya: el corrimiento con el
     que más acordes coinciden. Mirar solo la tónica engaña cuando una de las dos
     no la rotula o termina en otro acorde. */
  function distancia(a, b) {
    function cuenta(x) {
      var c = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
      (x.querySelector('pre') || x).querySelectorAll('.chord').forEach(function(e) {
        var p = parseChord((e.dataset.original || e.textContent).replace(/^\(+/, ''));
        if (p) c[p.rootIndex] += 1;
      });
      return c;
    }
    var A = cuenta(a), B = cuenta(b), mejor = 0, puntos = -1;
    for (var d = 0; d < 12; d++) {
      var s = 0;
      for (var i = 0; i < 12; i++) s += Math.min(A[i], B[(i + d) % 12]);
      if (s > puntos) { puntos = s; mejor = d; }
    }
    return mejor;
  }

  // Un semitono más o menos, dando la vuelta en ±11.
  function siguiente(n, paso) { n += paso; return n > 11 ? -11 : n < -11 ? 11 : n; }

  function applyTranspose(blockId, semitones) {
    var block = document.getElementById('chords-block-' + blockId);
    if (!block) return;
    block._tono = semitones;
    muestra(block, semitones);
    pintaEtiqueta(block);
  }

  window.PDTono = {
    de: function(id) { var b = document.getElementById('chords-block-' + id); return b && b._tono || 0; },
    // Deja el contenido en el tono vigente (tras reemplazar el <pre>).
    aplica: function(id) { var b = document.getElementById('chords-block-' + id); if (b) { if (b._tono) muestra(b, b._tono); pintaEtiqueta(b); } },
    // Muestra el tono original sin olvidar el vigente (para leer la hoja).
    original: function(id) { var b = document.getElementById('chords-block-' + id); if (b && b._tono) muestra(b, 0); },
    pon: applyTranspose,
    // La hoja se acaba de guardar en el tono que se veía: ese es ahora el original.
    // (El contenido del <pre> lo reemplaza quien llama.)
    fija: function(id) { var b = document.getElementById('chords-block-' + id); if (b) { b._tono = 0; pintaEtiqueta(b); } },
    siguiente: siguiente,
    acorde: transposeChord,
    // En qué tono suena la hoja: «MI», «Fa#m»… Con n, en cuál sonaría.
    nombre: function(id, n) {
      var b = document.getElementById('chords-block-' + id), t = b ? tonicaDelBloque(b) : '';
      if (n === undefined) n = b && b._tono || 0;
      return t && n ? transposeChord(t, n, conBemoles(t, n)) : t;
    },
    // Una hoja suelta (texto HTML) transportada: la usa el PDF. `n` son semitonos
    // respecto de la ficha `id`: si la hoja suelta está en otro tono (la ficha lleva
    // una corrección en línea), se suma la diferencia. Sale sin atributos de más,
    // que el analizador del PDF (26d) no reconoce.
    html: function(html, n, id) {
      var b = document.createElement('div'), pre = document.createElement('pre');
      pre.innerHTML = html; b.appendChild(pre);
      var f = document.getElementById('chords-block-' + id);
      if (f) n = transposeIndex(n + distancia(b, f), 0);
      if (n) muestra(b, n > 6 ? n - 12 : n);
      pre.querySelectorAll('[data-original], [data-hueco]').forEach(function(e) { e.removeAttribute('data-original'); e.removeAttribute('data-hueco'); });
      return pre.innerHTML;
    },
    rotulo: transposeLabel,
    tonica: tonica,
    conBemoles: conBemoles,
    distancia: distancia
  };

  // Inject transpose bar into a block
  window.injectTransposeBar = function injectTransposeBar(blockId) {
    var block = document.getElementById('chords-block-' + blockId);
    if (!block || block.querySelector('.transpose-bar')) return;

    /* En fullscreen: el zoom y la densidad de columnas los maneja
       el módulo 12-chord-fullscreen-fit.js (auto-fit + pinch-to-zoom).
       Aquí solo construimos la transpose-bar. */

    var bar = document.createElement('div');
    bar.className = 'transpose-bar';
    bar.innerHTML =
      '<button class="fullscreen-close" title="Cerrar">✕</button>' +
      '<button class="transpose-btn" data-dir="-1">−</button>' +
      '<span class="transpose-label" id="transpose-val-' + blockId + '">Original</span>' +
      '<button class="transpose-btn" data-dir="1">+</button>' +
      '<button class="transpose-reset">Reset</button>' +
      '<button class="fullscreen-btn" data-block="' + blockId + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>Expandir</button>' +
      '<button class="print-chords-btn" data-block="' + blockId + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>Imprimir</button>';
    block.insertBefore(bar, block.firstChild);

    pintaEtiqueta(block);

    bar.addEventListener('click', function(e) {
      var btn = e.target.closest('.transpose-btn');
      var reset = e.target.closest('.transpose-reset');
      var print = e.target.closest('.print-chords-btn');
      var expand = e.target.closest('.fullscreen-btn:not(.mc-toggle-btn)');
      var close = e.target.closest('.fullscreen-close');

      if (btn) {
        applyTranspose(blockId, siguiente(block._tono || 0, parseInt(btn.dataset.dir)));
      } else if (reset) {
        applyTranspose(blockId, 0);
      } else if (print) {
        printChords(blockId);
      } else if (expand) {
        if (block.classList.contains('fullscreen')) {
          // ── Restaurar ──
          window.exitChordFit && window.exitChordFit(block);
          block.classList.remove('fullscreen');
          expand.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>Expandir';
          if (document.fullscreenElement || document.webkitFullscreenElement) {
            if (document.exitFullscreen) document.exitFullscreen();
            else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
          }
        } else {
          // ── Expandir ──
          block.classList.add('fullscreen');
          // No bloquear body.overflow — eso bloquea el pinch-zoom en Android.
          // overscroll-behavior:contain en el bloque evita scroll del fondo.
          block.scrollTop = 0;
          expand.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="10" y1="14" x2="3" y2="21"/><line x1="21" y1="3" x2="14" y2="10"/></svg>Restaurar';
          var el = block;
          if (el.requestFullscreen) el.requestFullscreen();
          else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
          // Esperar al menos 60ms para que el CSS fullscreen aplique (crítico en PC),
        // luego reintentar si las dimensiones no están listas (necesario en móvil)
        setTimeout(function() {
          (function tryEnter(attempts) {
            var w = block.clientWidth, h = block.clientHeight;
            if ((w < 100 || h < 100) && attempts < 5) {
              setTimeout(function() { tryEnter(attempts + 1); }, 80);
            } else {
              window.enterChordFit && window.enterChordFit(block);
            }
          })(0);
        }, 60);
        }
      } else if (close) {
        // El botón ✕ sigue funcionando igual (por si acaso)
        var fsBtn = bar.querySelector('.fullscreen-btn');
        if (fsBtn) fsBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>Expandir';
        window.exitChordFit && window.exitChordFit(block);
        block.classList.remove('fullscreen');
        document.body.style.overflow = '';
        if (document.fullscreenElement || document.webkitFullscreenElement) {
          if (document.exitFullscreen) document.exitFullscreen();
          else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
        }
      }
    });
  }

  // ── Print chords ──
  function printChords(blockId) {
    var block = document.getElementById('chords-block-' + blockId);
    if (!block) return;
    var pre = block.querySelector('pre');
    if (!pre) return;

    // Get the song title from the closest song-card
    var card = block.closest('.song-card');
    var titleEl = card ? card.querySelector('.song-title') : null;
    var title = titleEl ? titleEl.textContent.replace(/[𝄞▾▴]/g, '').trim() : 'Acordes';

    // Get current chord content (already transposed if applicable)
    var content = pre.innerHTML;

    // Analyze line lengths to decide columns
    var lines = pre.textContent.split('\n');
    var maxLen = 0;
    lines.forEach(function(l) { if (l.length > maxLen) maxLen = l.length; });
    var useColumns = maxLen < 50;

    var win = window.open('', '_blank');
    win.document.write('<!DOCTYPE html><html><head><meta charset="UTF-8">' +
      '<title>' + title + ' — Acordes</title>' +
      '<style>' +
      '* { margin: 0; padding: 0; box-sizing: border-box; }' +
      'body { font-family: "Courier New", monospace; font-size: 11px; line-height: 1.6; padding: 1.5cm; color: #000; }' +
      'h1 { font-family: Georgia, serif; font-size: 16px; text-align: center; margin-bottom: 0.3cm; font-weight: normal; }' +
      '.subtitle { font-family: Georgia, serif; font-size: 10px; text-align: center; color: #666; margin-bottom: 0.6cm; }' +
      'hr { border: none; border-top: 1px solid #ccc; margin-bottom: 0.5cm; }' +
      '.chord-content { white-space: pre; overflow: visible; ' +
      (useColumns ? 'column-count: 2; column-gap: 1.5cm; column-rule: 1px solid #ddd;' : '') +
      ' }' +
      '.chord-content b { font-weight: bold; }' +
      '.chord { color: #000; font-weight: bold; }' +
      'pre { white-space: pre; margin: 0; font-family: inherit; font-size: inherit; line-height: inherit; }' +
      '@media print {' +
      '  body { padding: 1cm; }' +
      '  .chord-content { orphans: 2; widows: 2; }' +
      '}' +
      '<\/style><\/head><body>' +
      '<h1>' + title + '<\/h1>' +
      '<div class="subtitle">Coro Pacem Deus — Parroquia de la Sagrada Familia<\/div>' +
      '<hr>' +
      '<div class="chord-content">' + content + '<\/div>' +
      '<\/body><\/html>');
    win.document.close();
    setTimeout(function() { win.print(); }, 400);
  }

  // Clean up if user exits fullscreen via Escape or browser gesture
  document.addEventListener('fullscreenchange', handleFSChange);
  document.addEventListener('webkitfullscreenchange', handleFSChange);
  function handleFSChange() {
    if (!document.fullscreenElement && !document.webkitFullscreenElement) {
      var fs = document.querySelector('.chords-block.fullscreen:not(.mm-acordes)');   // la del Modo Misa la cierra el 46
      if (fs) {
        // Resetear botón Expandir/Restaurar
        var fsBtn = fs.querySelector('.fullscreen-btn');
        if (fsBtn) fsBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>Expandir';
        window.exitChordFit && window.exitChordFit(fs);
        fs.classList.remove('fullscreen');
      }
    }
  }

  // ── Toggle function (public) ──
  window.toggleChords = function(id, forceOpen) {
    var block = document.getElementById('chords-block-' + id);
    var btn   = document.getElementById('chords-toggle-' + id);
    if (!block) return;
    var opening = (forceOpen === true) ? true : !block.classList.contains('open');
    block.classList.toggle('open', opening);
    if (btn) {
      btn.textContent = opening ? 'Ocultar acordes ▴' : 'Ver acordes ▾';
      /* v3.6.7r17: la clase .open en el toggle es lo que deja ver las
         referencias de YouTube que están a su costado (span.chords-refs,
         renderizado por el módulo 00). CSS: .chords-toggle.open + .chords-refs
         Se marca sobre el botón —y no sobre el bloque— porque el selector
         hermano adyacente solo puede mirar hacia adelante en el DOM. */
      btn.classList.toggle('open', opening);
    }
    if (opening) {
      window.injectTransposeBar(id);
      window.decorateChordBlock(block);
      pintaEtiqueta(block);
    }
  };
})();
