/* ────────────────────────────────────────────────────────────────────────────
 * Coro Pacem Deus — Parroquia Sagrada Familia
 * ────────────────────────────────────────────────────────────────────────────
 *
 *   @file       js/modules/47-memoria-coro.js
 *   @brief      Memoria del coro: cuándo y cuántas veces se cantó cada canto
 *   @author     Renzo Núñez Berdejo
 *   @project    Cancionero Dominical
 *   @version    v3.6.26r6
 *
 * ────────────────────────────────────────────────────────────────────────────
 */

/* ============================================================================
   47-memoria-coro.js
   ============================================================================
   Sale de los SetList dominicales ya guardados (/setlist, de lectura pública).
   No escribe nada ni guarda copia en el equipo: se lee al entrar en Modo Coro y
   vive en memoria.

   QUIÉN LA VE (Renzo, 28-dic-2026: «Memoria solo para los admins»)
     Solo con sesión de administrador confirmada (AuthGate.isAdmin). Entonces
     <html> lleva data-admin="si", y de eso depende el CSS. El SDK de Google no se
     descarga para averiguarlo salvo en un equipo donde ya entró un administrador
     (localStorage.pdMemoria). Oculta la vista; /setlist sigue siendo público.

   DÓNDE SE VE (en Modo Coro, que incluye Edición)
     - En la ficha de cada canto: «Cantado hace 3 semanas · 8 veces desde abril».
     - Al agregar un canto al SetList, lo mismo dentro del diálogo.
     - «Memoria del coro», en el panel del SetList: más cantados, para rescatar
       y los que nunca estuvieron en un SetList, con filtro por momento.

   QUÉ CUENTA: las fechas hasta hoy, una vez por fecha aunque el canto ocupe dos
   casillas. Dice lo que estaba en el SetList, no lo que de verdad se cantó, y
   nada anterior al primero guardado. Los SetList de bodas no entran.
   ============================================================================ */

(function () {
  'use strict';

  var URL_SL = 'https://coropacemdeusdominical-default-rtdb.firebaseio.com/setlist.json';
  var MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  var RESCATE = 56;                       // días sin cantarse para «rescatar»
  var FUERA = ['Bodas', 'Instrumentales', 'Navidad', 'Misa de Honras'];   // no se echan de menos un domingo cualquiera
  var datos = null, leyendo = null, leido = 0, caja = null, vista = 'mas', momento = '', volver = null;

  function hoy() { return window.PDLima ? window.PDLima.todayKey() : new Date().toISOString().slice(0, 10); }
  function dias(k) { return Math.round((Date.parse(hoy() + 'T12:00:00Z') - Date.parse(k + 'T12:00:00Z')) / 86400000); }
  function fecha(k) { var p = k.split('-'); return +p[2] + ' de ' + MES[p[1] - 1] + (p[0] === hoy().slice(0, 4) ? '' : ' de ' + p[0]); }
  function veces(n) { return n === 1 ? '1 vez' : n + ' veces'; }
  function hace(k) {
    var d = dias(k), s = Math.round(d / 7), m = Math.round(d / 30.4);
    if (d === 0) return 'hoy';
    if (d === 1) return 'ayer';
    if (d < 14) return 'hace ' + d + ' días';
    if (d < 60) return 'hace ' + s + ' semanas';
    if (d < 365) return 'hace ' + m + ' meses';
    return 'hace más de un año';
  }
  function h(etq, clase, texto, atributos) {
    var e = document.createElement(etq);
    if (clase) e.className = clase;
    if (texto) e.textContent = texto;
    for (var k in atributos) e.setAttribute(k, atributos[k]);
    return e;
  }

  /* { desde, listas, de: { cpd: [fechas, de la más reciente a la más antigua] } } */
  function cuenta(crudo) {
    var r = { desde: '', listas: 0, de: {} }, h0 = hoy();
    Object.keys(crudo || {}).filter(function (k) { return /^\d{4}-\d\d-\d\d$/.test(k) && k <= h0; }).sort().reverse().forEach(function (k) {
      var vistos = {}, dia = crudo[k] || {};
      Object.keys(dia).forEach(function (s) { if (dia[s] && dia[s].cpd) vistos[dia[s].cpd] = true; });
      var l = Object.keys(vistos); if (!l.length) return;
      r.listas += 1; r.desde = k;
      l.forEach(function (c) { (r.de[c] = r.de[c] || []).push(k); });
    });
    return r;
  }

  function lee() {
    if (datos && Date.now() - leido < 600000) return Promise.resolve(datos);
    if (leyendo) return leyendo;
    leyendo = fetch(URL_SL).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (j) { datos = cuenta(j); leido = Date.now(); leyendo = null; pintaFichas(); return datos; },
      function (e) { leyendo = null; console.warn('[Memoria] No se pudo leer:', e.message); throw e; });
    return leyendo;
  }

  function frase(cpd) {
    var f = datos.de[cpd];
    if (!f) return 'Aún no ha estado en un SetList';
    return 'Cantado ' + hace(f[0]) + ' · ' + veces(f.length) + ' desde ' + fecha(datos.desde).replace(/^\d+ de /, '');
  }
  function detalle(cpd) { var f = datos.de[cpd]; return f ? 'Fechas: ' + f.slice(0, 12).map(fecha).join(', ') + (f.length > 12 ? '…' : '') : ''; }

  /* ── En cada ficha (la muestra el CSS solo en Modo Coro) ─────────────── */
  function pintaFichas() {
    document.querySelectorAll('.song-card[data-chord-id]').forEach(function (c) {
      var cpd = c.dataset.chordId, e = c.querySelector('.song-memoria'), hay = datos.de[cpd];
      if (!hay) { if (e) e.remove(); return; }
      if (!e) { e = h('div', 'song-memoria'); c.querySelector('.song-header-text').appendChild(e); }
      e.textContent = frase(cpd); e.title = detalle(cpd);
    });
  }

  /* ── Al agregar al SetList ───────────────────────────────────────────── */
  document.addEventListener('pd:agregar', function (ev) {
    var tras = ev.detail.tras, cpd = ev.detail.cpd, e = tras.parentNode.querySelector('.sl-dialog-memoria');
    if (!e) { e = h('div', 'sl-dialog-memoria'); tras.parentNode.insertBefore(e, tras.nextSibling); }
    e.textContent = ''; e.dataset.cpd = cpd;
    lee().then(function () { if (e.dataset.cpd === cpd) { e.textContent = frase(cpd); e.title = detalle(cpd); } }, function () {});
  });

  /* ── Memoria del coro ────────────────────────────────────────────────── */

  var VISTAS = [['mas', 'Más cantados'], ['rescate', 'Para rescatar'], ['nunca', 'Sin estrenar']];

  function abre() {
    if (!admin) return;
    if (caja) return;
    volver = document.activeElement;
    caja = h('div', 'mem', '', { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'mem-titulo' });
    var c = h('div', 'mem-caja'), cab = h('div', 'mem-cab'), tabs = h('div', 'mem-tabs', '', { role: 'group', 'aria-label': 'Qué ver' }), x = h('button', 'mem-cierra', '', { type: 'button', 'aria-label': 'Cerrar', 'data-mem': 'cierra' });
    x.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/><\/svg>';
    cab.appendChild(h('h2', '', 'Memoria del coro', { id: 'mem-titulo' })); cab.appendChild(h('p', 'mem-sub', 'Leyendo los SetList…')); cab.appendChild(x);
    VISTAS.forEach(function (v) { tabs.appendChild(h('button', '', v[1], { type: 'button', 'data-mem': v[0] })); });
    var s = h('select', 'mem-momento', '', { 'aria-label': 'Momento de la Misa' }); s.appendChild(h('option', '', 'Todos los momentos', { value: '' }));
    var ya = {};
    (window.PACEM_SONGS_DATA || []).forEach(function (y) { if (!ya[y.moment]) { ya[y.moment] = 1; s.appendChild(h('option', '', y.moment.replace(/✦/g, '').trim(), { value: y.moment })); } });
    s.value = momento;
    s.addEventListener('change', function () { momento = s.value; pinta(); });
    c.appendChild(cab); c.appendChild(tabs); c.appendChild(s); c.appendChild(h('p', 'mem-nota')); c.appendChild(h('div', 'mem-filas'));
    caja.appendChild(c); caja.addEventListener('click', alPulsar); caja.addEventListener('keydown', atrapa);
    document.body.appendChild(caja); x.focus();
    lee().then(pinta, function () { if (caja) caja.querySelector('.mem-sub').textContent = 'No se pudo leer. Revisa tu conexión y vuelve a abrirla.'; });
  }
  function cierra() { if (!caja) return; caja.remove(); caja = null; if (volver && volver.isConnected) volver.focus(); }
  function atrapa(e) {
    if (e.key === 'Escape') { e.stopPropagation(); cierra(); return; }
    if (e.key !== 'Tab') return;
    var l = caja.querySelectorAll('button, select'), a = document.activeElement;
    if (e.shiftKey ? a === l[0] : a === l[l.length - 1]) { e.preventDefault(); l[e.shiftKey ? l.length - 1 : 0].focus(); }
  }

  function filas() {
    var S = (window.PACEM_SONGS_DATA || []).filter(function (s) { return !momento || s.moment === momento; }), de = datos.de;
    function n(s) { return de[s.cpd] ? de[s.cpd].length : 0; }
    function propio(s) { return momento || FUERA.indexOf(s.moment) < 0; }
    if (vista === 'mas') return S.filter(n).sort(function (a, b) { return n(b) - n(a) || (de[b.cpd][0] > de[a.cpd][0] ? 1 : -1); });
    if (vista === 'rescate') return S.filter(function (s) { return propio(s) && n(s) && dias(de[s.cpd][0]) >= RESCATE; }).sort(function (a, b) { return de[a.cpd][0] < de[b.cpd][0] ? -1 : de[a.cpd][0] > de[b.cpd][0] ? 1 : n(b) - n(a); });
    return S.filter(function (s) { return propio(s) && !n(s); });
  }

  function pinta() {
    if (!caja || !datos) return;
    var l = filas(), cont = caja.querySelector('.mem-filas'), edita = document.body.classList.contains('dev-mode');
    caja.querySelector('.mem-sub').textContent = datos.listas ? 'Según ' + datos.listas + ' SetList, desde el ' + fecha(datos.desde) : 'Aún no hay SetList guardados';
    caja.querySelectorAll('.mem-tabs button').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.mem === vista ? 'true' : 'false'); });
    caja.querySelector('.mem-nota').textContent = {
      mas: l.length + (l.length === 1 ? ' canto' : ' cantos') + ', del más cantado al menos.',
      rescate: l.length ? l.length + ' que no se cantan hace dos meses o más. Primero, los más olvidados.' : 'Ninguno lleva dos meses sin cantarse.',
      nunca: l.length ? l.length + ' que nunca han estado en un SetList.' + (momento ? '' : ' Sin contar Navidad, Bodas, Honras ni instrumentales.') : 'Todos han estado ya en algún SetList.'
    }[vista];
    cont.textContent = ''; cont.scrollTop = 0;
    l.forEach(function (s) {
      var f = datos.de[s.cpd], fila = h('div', 'mem-fila'), b = h('button', 'mem-ir', '', { type: 'button', 'data-mem': 'ir', 'data-cpd': s.cpd });
      b.appendChild(h('span', 'mem-canto', s.title)); b.appendChild(h('span', 'mem-de', s.moment.replace(/✦/g, '').trim()));
      if (f) { b.appendChild(h('span', 'mem-veces', veces(f.length))); b.appendChild(h('span', 'mem-hace', hace(f[0]))); b.title = detalle(s.cpd); }
      fila.appendChild(b);
      if (edita) fila.appendChild(h('button', 'mem-mas', '+', { type: 'button', 'data-mem': 'agrega', 'data-cpd': s.cpd, 'aria-label': 'Agregar «' + s.title + '» al SetList' }));
      cont.appendChild(fila);
    });
  }

  function alPulsar(e) {
    if (e.target === caja) { cierra(); return; }
    var b = e.target.closest('[data-mem]'); if (!b) return;
    var a = b.dataset.mem;
    if (a === 'cierra') cierra();
    else if (a === 'ir') { cierra(); window.SL.goTo(b.dataset.cpd); }
    else if (a === 'agrega') { cierra(); window.SL.addSong(b.dataset.cpd); }
    else { vista = a; pinta(); }
  }

  document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('[data-action="memoria-abre"]')) abre(); });

  /* ── Solo administradores ────────────────────────────────────────────── */
  var admin = false, preguntado = false;
  function marca(v) { try { if (v) localStorage.setItem('pdMemoria', '1'); else localStorage.removeItem('pdMemoria'); } catch (e) { /* modo privado */ } }
  function marcado() { try { return localStorage.getItem('pdMemoria') === '1'; } catch (e) { return false; } }
  function pon(v) {
    admin = v;
    if (v) document.documentElement.dataset.admin = 'si'; else { delete document.documentElement.dataset.admin; if (caja) cierra(); }
    if (v) mira();
  }
  if (window.AuthGate && window.AuthGate.onAuthChange) {
    window.AuthGate.onAuthChange(function (u) {
      if (!u) { if (admin) marca(false); pon(false); return; }
      window.AuthGate.isAdmin().then(function (ok) { marca(ok); pon(ok); }, function () { pon(false); });
    });
  }

  /* Se lee al entrar en Modo Coro, no antes. */
  function mira() {
    if (!document.body.classList.contains('rehearsal-mode')) return;
    if (!admin) {
      if (!preguntado && marcado() && window.AuthGate && window.AuthGate.isAdmin) { preguntado = true; window.AuthGate.isAdmin().then(function (ok) { marca(ok); pon(ok); }, function () {}); }
      return;
    }
    if (!datos) lee().catch(function () {});
  }
  new MutationObserver(mira).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  mira();

  window.MemoriaCoro = { abre: abre, cuenta: cuenta, hace: hace, datos: function () { return datos; } };
})();
