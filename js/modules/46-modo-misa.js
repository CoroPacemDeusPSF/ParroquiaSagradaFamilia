/* ────────────────────────────────────────────────────────────────────────────
 * Coro Pacem Deus — Parroquia Sagrada Familia
 * ────────────────────────────────────────────────────────────────────────────
 *
 *   @file       js/modules/46-modo-misa.js
 *   @brief      Modo Misa: el SetList de corrido, solo letras o solo acordes
 *   @author     Renzo Núñez Berdejo
 *   @project    Cancionero Dominical
 *   @version    v3.6.26r6
 *
 * ────────────────────────────────────────────────────────────────────────────
 */

/* ============================================================================
   46-modo-misa.js
   ============================================================================
   Renzo, 27-dic-2026: «El modo misa tendría que llevarte directamente a los
   cantos y preguntarte si eres músico o cantante, para que te mande solo a las
   letras o solo a los acordes elegidos de la semana, pero también debe poderse
   salir muy rápido de ese modo en caso se requiera un canto adicional.»

   CÓMO ES
     - Se abre desde el SetList, desde el menú de modos o con ?vista=misa
       (?vista=misa&soy=cantante | musico se salta la pregunta).
     - Pregunta el papel y va al primer canto. Abajo, el anterior, la lista y el
       siguiente; arriba, «Salir», siempre a la vista y sin confirmación.
     - «Otro canto» busca en todo el cancionero y lo abre ahí mismo, sin salir.
     - Al salir queda un botón «Volver a la Misa» que regresa al mismo canto.
     - La pantalla no se apaga (módulo 45) y los acordes no suenan (el 44 se
       calla dentro de .mm): nadie quiere un arpegio en la Consagración.

   DE DÓNDE SALE CADA COSA
     - Los cantos, de window.SL (módulo 23), que los relee al abrir.
     - Letra y acordes, de la ficha de cada canto en la página: así llevan ya
       las correcciones hechas en línea.
     - Los acordes se reparten con el módulo 12 (el de pantalla completa) y se
       transportan con el 06, sobre un bloque propio (id chords-block-misa).
     - El tono de la semana es el campo `tono` de la casilla del SetList
       (semitonos). Lo fija un administrador con Edición encendida, desde aquí.

   Lo recordado es del equipo, no de Firebase: papel y tamaño de cada canto
   (localStorage.pdMisa) y por dónde iba (sessionStorage.pdMisa).

   EL TAMAÑO ES DE CADA CANTO (Renzo, 27-dic-2026: «el zoom debe ser
   independiente por cada canción»). pref.zoom[cpd] = { a: acordes, l: letra },
   en rem; sin entrada, el tamaño normal. Queda guardado en el equipo: lo que se
   ajusta en el ensayo sirve en la Misa y la próxima vez que se cante.
   ============================================================================ */

(function () {
  'use strict';

  var ID = 'misa', VIGENCIA = 4 * 3600000;
  var mm = null, pastilla = null;             // la vista y el botón de volver
  var cantos = [], i = 0, extra = null;       // extra: canto fuera del SetList
  var rol = '', tonos = {}, LETRA = 1.35;
  var pref = lee(localStorage) || {};         // { rol, zoom }
  var pantallaMia = false;

  function lee(a) { try { return JSON.parse(a.getItem('pdMisa') || 'null'); } catch (e) { return null; } }
  function escribe(a, v) { try { if (v) a.setItem('pdMisa', JSON.stringify(v)); else a.removeItem('pdMisa'); } catch (e) { /* modo privado */ } }

  function h(etq, clase, texto, atributos) {
    var e = document.createElement(etq);
    if (clase) e.className = clase;
    if (texto) e.textContent = texto;
    for (var k in atributos) e.setAttribute(k, atributos[k]);
    return e;
  }
  var TRAZOS = {
    salir: '<path d="M6 6l12 12M18 6L6 18"/>',
    busca: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
    atras: '<path d="M15 5l-7 7 7 7"/>',
    sigue: '<path d="M9 5l7 7-7 7"/>',
    lista: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>',
    canta: '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 11a7 7 0 0 1-14 0M12 18v4M8 22h8"/>',
    toca: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>'
  };
  function icono(n) {
    var s = h('span', 'mm-ico');
    s.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + TRAZOS[n] + '<\/svg>';
    return s;
  }
  function boton(clase, accion, texto, ico, nombre) {
    var b = h('button', clase, '', { type: 'button', 'data-misa': accion });
    if (nombre) b.setAttribute('aria-label', nombre);
    if (ico) b.appendChild(icono(ico));
    if (texto) b.appendChild(h('span', '', texto));
    return b;
  }
  function q(s) { return mm.querySelector(s); }

  function ficha(cpd) { return document.querySelector('.song-card[data-chord-id="' + cpd + '"]'); }
  function did(c) { var b = c && c.querySelector('.chords-block'); return b ? b.id.replace('chords-block-', '') : ''; }

  /* ── Abrir y salir ───────────────────────────────────────────────────── */

  function disponible() {
    var c = document.body.classList;
    return !!window.SL && !c.contains('novios-mode') && !c.contains('wedding-mode');
  }

  function abre(op) {
    op = op || {};
    if (mm || !disponible()) return;
    window.SL.close();
    quitaPastilla();
    mm = h('div', 'mm', '', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Modo Misa' });
    var barra = h('div', 'mm-barra'), titulo = h('div', 'mm-titulo', '', { 'aria-live': 'polite' }), pie = h('div', 'mm-pie');
    titulo.appendChild(h('span', 'mm-momento')); titulo.appendChild(h('strong', 'mm-canto'));
    barra.appendChild(boton('mm-salir', 'salir', 'Salir', 'salir', 'Salir del Modo Misa'));
    barra.appendChild(titulo);
    barra.appendChild(boton('mm-otro', 'otro', 'Otro canto', 'busca', 'Buscar otro canto'));
    pie.appendChild(boton('mm-paso mm-atras', 'atras', ' ', 'atras'));
    pie.appendChild(boton('mm-cuenta', 'lista', ' ', 'lista', 'Ver la lista de cantos'));
    pie.appendChild(boton('mm-paso mm-sigue', 'sigue', ' ', 'sigue'));
    mm.appendChild(barra); mm.appendChild(h('div', 'mm-ajustes')); mm.appendChild(h('div', 'mm-hoja')); mm.appendChild(pie);
    document.body.appendChild(mm);
    document.documentElement.classList.add('mm-abierto');
    mm.addEventListener('click', alPulsar);
    /* El deslizamiento es de esta vista: no debe abrir el panel del SetList. */
    mm.addEventListener('touchstart', dedoBaja, { passive: true });
    mm.addEventListener('touchend', dedoSube, { passive: true });
    document.addEventListener('keydown', alTeclear, true);
    try { history.pushState({ pdMisa: 1 }, ''); } catch (e) { /* sin historial */ }
    if (window.PDPantalla) window.PDPantalla.pide('misa');
    if (window.PDParticulas) window.PDParticulas.pausar('misa');     // el fondo no se ve: que no gaste
    var ido = guardado();
    if (ido && ido.tonos) tonos = ido.tonos;

    extra = null; rol = ''; cargando = true;
    toma();
    /* Un enlace directo abre antes de que lleguen los cantos. */
    var vuelve = op.slot || '';
    if (op.rol && cantos.length) entra(op.rol, vuelve); else pregunta();
    window.SL.recarga().then(function (ok) {
      if (!mm) return;
      var antes = JSON.stringify(cantos), estaba = cantos[i] && cantos[i].id;
      cargando = false; toma(!ok);
      if (!rol) {
        if (op.rol && cantos.length) entra(op.rol, vuelve); else if (JSON.stringify(cantos) !== antes || !cantos.length) pregunta();
        return;
      }
      if (JSON.stringify(cantos) === antes) return;
      if (!cantos.length && !extra) { pregunta(); return; }
      ubica(estaba || vuelve);
      if (!extra) muestra(); else pintaPie();
    });
  }

  var sinRed = false, cargando = false;
  function toma(falla) { cantos = window.SL.lista(); sinRed = !!falla; }
  function ubica(slot) {
    i = Math.max(0, cantos.map(function (c) { return c.id; }).indexOf(slot));
  }

  /* `tras`: qué hacer ya fuera. `porAtras`: se salió con el botón Atrás. */
  function sale(porAtras) {
    if (!mm) return;
    limpiaHoja();
    if (rol && cantos.length) {
      anota(false);
      ponPastilla();
    }
    document.removeEventListener('keydown', alTeclear, true);
    mm.remove(); mm = null;
    document.documentElement.classList.remove('mm-abierto');
    if (window.PDPantalla) window.PDPantalla.suelta('misa');
    if (window.PDParticulas) window.PDParticulas.reanudar('misa');
    if (pantallaMia && document.fullscreenElement) document.exitFullscreen().catch(function () {});
    pantallaMia = false;
    if (!porAtras && history.state && history.state.pdMisa) history.back();
  }
  window.addEventListener('popstate', function () { if (mm) sale(true); });

  /* Por dónde va, en cada paso: si el celular recarga la página en plena Misa
     (lo hacen al cambiar de app), arranca() vuelve al mismo canto. */
  function anota(abierto) {
    escribe(sessionStorage, { dia: hoy(), hora: Date.now(), slot: cantos[i] && cantos[i].id, rol: rol, tonos: tonos, abierto: abierto });
  }
  function guardado() {
    var p = lee(sessionStorage);
    return p && p.dia === hoy() && Date.now() - p.hora < VIGENCIA ? p : null;
  }

  function hoy() { return window.PDLima ? window.PDLima.todayKey() : ''; }

  /* ── «Volver a la Misa» ──────────────────────────────────────────────── */

  function ponPastilla() {
    quitaPastilla();
    if (!guardado() || !disponible()) return;
    pastilla = h('div', 'mm-volver', '', { role: 'group', 'aria-label': 'Modo Misa' });
    var v = boton('mm-volver-ir', 'volver', 'Volver a la Misa', 'atras'), x = boton('mm-volver-no', 'olvida', '', 'salir', 'Quitar este botón');
    v.addEventListener('click', function () { var d = lee(sessionStorage) || {}; abre({ rol: d.rol, slot: d.slot }); });
    x.addEventListener('click', function () { escribe(sessionStorage, null); quitaPastilla(); });
    pastilla.appendChild(v); pastilla.appendChild(x);
    document.body.appendChild(pastilla);
  }
  function quitaPastilla() { if (pastilla) { pastilla.remove(); pastilla = null; } }

  /* ── La pregunta ─────────────────────────────────────────────────────── */

  function nombreDelDia() {
    var D = window.LITURGICAL_DATA, k = window.PDSunday && window.PDSunday.key();
    return D && D[k] ? D[k].n : 'Cantos del domingo';
  }

  function pregunta() {
    rol = '';
    mm.dataset.vista = 'pregunta';
    limpiaHoja();
    var hoja = q('.mm-hoja'), caja = h('div', 'mm-pregunta');
    q('.mm-momento').textContent = 'Modo Misa'; q('.mm-canto').textContent = nombreDelDia();
    if (!cantos.length && cargando) {
      caja.appendChild(h('p', '', 'Buscando los cantos de este domingo…'));
    } else if (!cantos.length) {
      caja.appendChild(h('h2', '', 'Todavía no hay cantos para este domingo'));
      caja.appendChild(h('p', '', sinRed ? 'No se pudo leer el SetList. Revisa tu conexión.' : 'Aparecerán aquí en cuanto el coordinador arme el SetList.'));
    } else {
      caja.appendChild(h('h2', '', '¿Cómo participas hoy?'));
      [['cantante', 'Cantante', 'Solo las letras', 'canta'], ['musico', 'Músico', 'La letra con sus acordes, en el tono de la semana', 'toca']].forEach(function (r) {
        var b = boton('mm-rol' + (pref.rol === r[0] ? ' es-ultimo' : ''), 'rol', '', r[3]), t = h('span', 'mm-rol-txt');
        b.dataset.rol = r[0];
        t.appendChild(h('strong', '', r[1])); t.appendChild(h('span', '', r[2])); b.appendChild(t);
        caja.appendChild(b);
      });
      caja.appendChild(h('p', 'mm-nota', cantos.length + (cantos.length === 1 ? ' canto' : ' cantos') + '. La pantalla no se apagará.'));
    }
    hoja.appendChild(caja);
    var primero = caja.querySelector('.es-ultimo') || caja.querySelector('button');
    if (primero) primero.focus({ preventScroll: true });
  }

  function entra(r, slot) {
    rol = r === 'musico' ? 'musico' : 'cantante';
    pref.rol = rol; escribe(localStorage, pref);
    ubica(slot || '');
    /* En celular y tableta, sin la barra del navegador. En PC no: ahí Escape
       tiene que salir del modo a la primera. En iPhone no existe. */
    var tactil = window.matchMedia && window.matchMedia('(pointer: coarse)').matches, raiz = document.documentElement;
    if (tactil && raiz.requestFullscreen && !document.fullscreenElement) {
      raiz.requestFullscreen({ navigationUI: 'hide' }).then(function () { pantallaMia = true; }, function () {});
    }
    if (cantos.length) muestra(); else pregunta();
  }

  /* ── El canto ────────────────────────────────────────────────────────── */

  function actual() { return extra || cantos[i]; }

  function limpiaHoja() {
    var b = document.getElementById('chords-block-' + ID);
    if (b && window.exitChordFit) window.exitChordFit(b);
    q('.mm-hoja').textContent = ''; q('.mm-ajustes').textContent = '';
    cierraLista();
  }

  function muestra() {
    var c = actual(), f = ficha(c.cpd);
    limpiaHoja();
    anota(true);
    visto = f ? contenido(f) : '';
    mm.dataset.vista = rol;
    q('.mm-momento').textContent = c.momento; q('.mm-canto').textContent = c.title;
    pintaPie();
    if (!f) { q('.mm-hoja').appendChild(h('p', 'mm-aviso', 'Este canto ya no está en el cancionero.')); return; }
    if (rol === 'musico' && f.querySelector('.chords-block pre')) acordes(f, c); else letra(f, rol === 'musico');
  }

  /* Las correcciones en línea llegan después de la página: si cambian el canto
     que se está viendo, se pinta otra vez. */
  var visto = '';
  function contenido(f) { return rol === 'musico' && f.querySelector('.chords-block pre') ? f.querySelector('.chords-block pre').innerHTML : f.querySelector('.song-body').textContent; }
  document.addEventListener('pd:correcciones', function () {
    var c = mm && rol && actual(), f = c && ficha(c.cpd);
    if (f && !q('.mm-lista') && contenido(f) !== visto) muestra();
  });

  function letra(f, faltan) {
    var caja = h('div', 'mm-letra'), cuerpo = f.querySelector('.song-body').cloneNode(true);
    cuerpo.removeAttribute('id');
    cuerpo.querySelectorAll('button, .chords-refs, .chords-block, [data-action]').forEach(function (e) { e.remove(); });
    if (faltan) caja.appendChild(h('p', 'mm-aviso', 'Este canto aún no tiene acordes. Va la letra.'));
    while (cuerpo.firstChild) caja.appendChild(cuerpo.firstChild);
    if (!extra && cantos[i + 1]) {
      var s = boton('mm-luego', 'sigue', '', 'sigue');
      s.insertBefore(h('span', '', 'Sigue: ' + cantos[i + 1].title), s.firstChild);
      caja.appendChild(s);
    }
    var hoja = q('.mm-hoja');
    hoja.appendChild(caja); hoja.scrollTop = 0;
    var aj = q('.mm-ajustes');
    aj.appendChild(boton('mm-aj', 'menor', 'A−', '', 'Letra más pequeña'));
    aj.appendChild(boton('mm-aj', 'mayor', 'A+', '', 'Letra más grande'));
    ponLetra(0);
  }
  function ponLetra(paso) {
    var cpd = actual().cpd, n = Math.min(3, Math.max(1, Math.round(((zoomDe(cpd).l || LETRA) + paso) * 100) / 100));
    if (paso) guardaZoom(cpd, 'l', n === LETRA ? 0 : n);
    mm.style.setProperty('--mm-letra', n + 'rem');
  }

  /* El tamaño de cada canto. 0 = el normal: se borra la entrada. */
  var porEscribir = 0;
  function zoomDe(cpd) { return (pref.zoom && pref.zoom[cpd]) || {}; }
  function guardaZoom(cpd, que, n) {
    var z = pref.zoom || (pref.zoom = {}), c = z[cpd] || (z[cpd] = {});
    if (n) c[que] = Math.round(n * 1000) / 1000; else delete c[que];
    if (!c.a && !c.l) delete z[cpd];
    clearTimeout(porEscribir);                 // el pellizco avisa en cada movimiento
    porEscribir = setTimeout(escribeZoom, 200);
  }
  function escribeZoom() { if (porEscribir) { clearTimeout(porEscribir); porEscribir = 0; escribe(localStorage, pref); } }
  window.addEventListener('pagehide', escribeZoom);

  function acordes(f, c) {
    var id = did(f), T = window.PDTono, orig = f.querySelector('.chords-block');
    /* La hoja en su tono original, aunque en la ficha esté transportada. */
    T.original(id);
    var html = orig.querySelector('pre').innerHTML;
    T.aplica(id);
    var b = h('div', 'chords-block open fullscreen mm-acordes', '', { id: 'chords-block-' + ID }), pre = h('pre');
    pre.innerHTML = html; b.appendChild(pre);
    q('.mm-hoja').appendChild(b);
    window.decorateChordBlock(b);
    /* El tono: el que se cambió en esta Misa; si no, el de la semana; si no, el
       que la persona ya tenía puesto en la ficha. */
    var k = c.id + ':' + c.cpd, n = tonos[k] !== undefined ? tonos[k] : c.tono !== undefined ? c.tono : T.de(id);
    b._cfInicial = zoomDe(c.cpd).a || 0; b._cfMedir = true;
    b._cfAlZoom = function (fs) { guardaZoom(c.cpd, 'a', fs); };
    T.pon(ID, n);
    window.enterChordFit(b);

    var aj = q('.mm-ajustes');
    aj.appendChild(boton('mm-aj', 'baja', '−', '', 'Bajar medio tono'));
    aj.appendChild(h('span', 'mm-tono', '', { 'aria-live': 'polite' }));
    aj.appendChild(boton('mm-aj', 'sube', '+', '', 'Subir medio tono'));
    aj.appendChild(boton('mm-fija', 'fija', 'Guardar para la Misa'));
    pintaTono();
  }

  function cambiaTono(paso) {
    var T = window.PDTono;
    T.pon(ID, T.siguiente(T.de(ID), paso));
    alCambiarTono();
  }
  function alCambiarTono() {
    var c = actual(), b = document.getElementById('chords-block-' + ID);
    tonos[c.id + ':' + c.cpd] = window.PDTono.de(ID);
    anota(true);
    if (window.ChordFit) window.ChordFit.recoloca(b);
    pintaTono();
  }
  function pintaTono() {
    var e = q('.mm-tono'), T = window.PDTono; if (!e) return;
    var n = T.de(ID), c = actual(), semana = !extra && c.tono !== undefined ? c.tono : 0, t = T.nombre(ID);
    e.textContent = (t ? t + ' ' : '') + (n ? (t ? '(' : '') + (n > 0 ? '+' : '−') + Math.abs(n) + (t ? ')' : '') : t ? '' : 'Original');
    e.classList.toggle('es-semana', !extra && c.tono !== undefined && n === c.tono);
    e.title = e.classList.contains('es-semana') ? 'Tono elegido para esta Misa' : '';
    q('.mm-fija').hidden = !!extra || n === semana || !document.body.classList.contains('dev-mode');
  }
  function fijaTono(b) {
    var c = actual(), n = window.PDTono.de(ID);
    b.disabled = true;
    window.SL.ponTono(c.id, n).then(function () {
      b.disabled = false; c.tono = n || undefined; pintaTono();
    }, function () {
      b.disabled = false; alert('No se pudo guardar el tono. Verifica que la sesión esté iniciada y que Edición esté activa.');
    });
  }

  /* ── Pasar de canto ──────────────────────────────────────────────────── */

  function pintaPie() {
    var a = q('.mm-atras'), s = q('.mm-sigue'), n = q('.mm-cuenta');
    function pon(b, c, que) {
      b.disabled = !c;
      b.querySelector('span:not(.mm-ico)').textContent = c ? c.title : '';
      b.setAttribute('aria-label', c ? que + ': ' + c.title : que);
    }
    pon(a, extra ? cantos[i] : cantos[i - 1], extra ? 'Volver a' : 'Anterior');
    pon(s, extra ? null : cantos[i + 1], 'Siguiente');
    n.querySelector('span:not(.mm-ico)').textContent = extra ? 'Lista' : (i + 1) + ' de ' + cantos.length;
  }
  function pasa(paso) {
    if (extra) { if (paso < 0) { extra = null; muestra(); } return; }
    if (!cantos[i + paso]) return;
    i += paso; muestra();
  }
  /* Pedal, teclado: primero la página, y al terminar el canto, el siguiente. */
  function avanza(paso) {
    var b = document.getElementById('chords-block-' + ID), hoja = q('.mm-hoja');
    if (b) { if (window.ChordFit && window.ChordFit.pagina(b, paso)) return; pasa(paso); return; }
    var alto = hoja.clientHeight, queda = paso > 0 ? hoja.scrollHeight - alto - hoja.scrollTop : hoja.scrollTop;
    if (queda > 4) hoja.scrollBy({ top: paso * alto * .85, behavior: 'smooth' }); else pasa(paso);
  }

  function alTeclear(e) {
    if (!mm || e.ctrlKey || e.metaKey || e.altKey) return;
    var en = e.target, escribe = en && /^(INPUT|TEXTAREA|SELECT)$/.test(en.tagName), lista = q('.mm-lista');
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (lista) cierraLista(); else sale(); return; }
    if (e.key === 'Tab') { atrapa(e); return; }
    if (escribe || lista || !rol) return;
    var paso = { ArrowRight: 1, ArrowDown: 1, PageDown: 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1 }[e.key] || 0;
    if (!paso && (e.key === ' ' || e.key === 'Enter') && !(en && en.closest && en.closest('button, [role="button"]'))) paso = 1;
    if (!paso) return;
    e.preventDefault(); e.stopPropagation(); avanza(paso);
  }
  function atrapa(e) {
    var l = Array.prototype.filter.call(mm.querySelectorAll('button, input, [tabindex="0"]'), function (x) { return !x.disabled && x.offsetParent !== null; });
    if (!l.length) return;
    var a = l.indexOf(document.activeElement);
    if (a < 0 || (e.shiftKey ? a === 0 : a === l.length - 1)) { e.preventDefault(); l[e.shiftKey ? l.length - 1 : 0].focus(); }
  }

  var baja = null;
  function dedoBaja(e) { baja = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null; }
  function dedoSube(e) {
    e.stopPropagation();
    if (!baja || !rol || q('.mm-lista') || document.getElementById('chords-block-' + ID)) return;
    var x = e.changedTouches[0].clientX - baja[0], y = e.changedTouches[0].clientY - baja[1];
    if (Math.abs(x) > 70 && Math.abs(x) > 2 * Math.abs(y)) pasa(x < 0 ? 1 : -1);
  }

  /* ── La lista y «Otro canto» ─────────────────────────────────────────── */

  function cierraLista() { var l = mm && q('.mm-lista'); if (l) l.remove(); }

  function abreLista(buscando) {
    if (q('.mm-lista')) { cierraLista(); return; }
    var l = h('div', 'mm-lista' + (buscando ? ' mm-buscando' : ''), '', { role: 'dialog', 'aria-label': buscando ? 'Buscar otro canto' : 'Cantos de la Misa' }), caja = h('div', 'mm-lista-caja');
    var cab = h('div', 'mm-lista-cab'), campo = h('input', 'mm-busca', '', { type: 'search', placeholder: 'Buscar en todo el cancionero', 'aria-label': 'Buscar en todo el cancionero', autocomplete: 'off' }), filas = h('div', 'mm-filas');
    cab.appendChild(campo); cab.appendChild(boton('mm-cierra', 'cierra-lista', '', 'salir', 'Cerrar la lista'));
    caja.appendChild(cab); caja.appendChild(filas);
    if (rol) {
      var otro = rol === 'musico' ? 'cantante' : 'musico', b = boton('mm-cambia', 'rol', rol === 'musico' ? 'Ver solo las letras' : 'Ver los acordes', rol === 'musico' ? 'canta' : 'toca');
      b.dataset.rol = otro; caja.appendChild(b);
    }
    l.appendChild(caja); mm.appendChild(l);
    campo.addEventListener('input', function () { pintaFilas(filas, campo.value, buscando); });
    pintaFilas(filas, '', buscando);
    if (buscando) campo.focus(); else (filas.querySelector('[aria-current]') || campo).focus({ preventScroll: true });
  }

  function llano(s) { return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }

  function pintaFilas(filas, texto, buscando) {
    var t = llano(texto.trim());
    filas.textContent = '';
    function fila(c, accion, dato, esta) {
      var b = h('button', 'mm-fila', '', { type: 'button', 'data-misa': accion, 'data-dato': dato });
      if (esta) b.setAttribute('aria-current', 'true');
      b.appendChild(h('span', 'mm-fila-momento', c.momento)); b.appendChild(h('span', 'mm-fila-canto', c.title));
      filas.appendChild(b);
    }
    if (!t && buscando) { filas.appendChild(h('p', 'mm-nota', 'Escribe el título o un verso.')); return; }
    if (!t) { cantos.forEach(function (c, n) { fila(c, 'va', n, !extra && n === i); }); return; }
    var hay = (window.PACEM_SONGS_DATA || []).map(function (s) {
      var a = llano(s.title).indexOf(t);
      if (a < 0) a = llano((s.body_html || '').replace(/<[^>]+>/g, ' ')).indexOf(t) < 0 ? -1 : 1000;
      return { s: s, p: a };
    }).filter(function (x) { return x.p >= 0; }).sort(function (a, b) { return a.p - b.p; }).slice(0, 30);
    hay.forEach(function (x) { fila({ momento: x.s.submoment ? 'Navidad · ' + x.s.submoment : x.s.moment.replace(/✦/g, '').trim(), title: x.s.title }, 'extra', x.s.cpd); });
    if (!hay.length) filas.appendChild(h('p', 'mm-nota', 'Ningún canto coincide.'));
  }

  /* ── Botones ─────────────────────────────────────────────────────────── */

  function alPulsar(e) {
    if (e.target.classList.contains('mm-lista')) { cierraLista(); return; }
    /* La etiqueta de voz de la hoja también cambia el tono (módulo 06). */
    if (e.target.closest('.chord-voz')) { setTimeout(function () { if (mm && document.getElementById('chords-block-' + ID)) alCambiarTono(); }, 0); return; }
    var b = e.target.closest('[data-misa]'); if (!b) return;
    switch (b.dataset.misa) {
      case 'salir': sale(); break;
      case 'rol': { var s = cantos[i] && cantos[i].id; cierraLista(); if (rol) { var x = extra; entra(b.dataset.rol, s); if (x) { extra = x; muestra(); } } else entra(b.dataset.rol); break; }
      case 'atras': pasa(-1); break;
      case 'sigue': pasa(1); break;
      case 'lista': abreLista(false); break;
      case 'otro': cierraLista(); abreLista(true); break;
      case 'cierra-lista': cierraLista(); break;
      case 'va': i = +b.dataset.dato; extra = null; muestra(); break;
      case 'extra': {
        var c = (window.PACEM_SONGS_DATA || []).filter(function (y) { return y.cpd === b.dataset.dato; })[0];
        extra = { id: 'extra', cpd: c.cpd, title: c.title, momento: 'Canto adicional' }; muestra(); break;
      }
      case 'menor': ponLetra(-.15); break;
      case 'mayor': ponLetra(.15); break;
      case 'baja': cambiaTono(-1); break;
      case 'sube': cambiaTono(1); break;
      case 'fija': fijaTono(b); break;
      default: break;
    }
  }

  /* ── Arranque ────────────────────────────────────────────────────────── */

  window.ModoMisa = { abre: abre, sale: function () { sale(); }, abierto: function () { return !!mm; } };

  document.addEventListener('click', function (e) {
    if (e.target.closest && e.target.closest('[data-action="misa-abre"]')) abre();
  });

  function arranca() {
    var p; try { p = new URLSearchParams(location.search); } catch (e) { p = null; }
    if (p && p.get('vista') === 'misa') {
      var r = p.get('soy');
      p.delete('vista'); p.delete('soy');
      try { history.replaceState(null, '', location.pathname + (String(p) ? '?' + p : '') + location.hash); } catch (e) { /* nada */ }
      abre({ rol: r === 'musico' || r === 'cantante' ? r : '' });
      return;
    }
    var g = guardado();
    if (g && g.abierto && g.rol) abre({ rol: g.rol, slot: g.slot }); else ponPastilla();
  }
  if (document.readyState === 'complete') arranca(); else window.addEventListener('load', arranca);
})();
