/* ────────────────────────────────────────────────────────────────────────────
 * Coro Pacem Deus — Parroquia Sagrada Familia
 * ────────────────────────────────────────────────────────────────────────────
 *
 *   @file       js/modules/40-navidad.js
 *   @brief      Tema de Navidad: decide cuándo está activo, en qué etapa, y
 *               avisa a las partículas y a los adornos. Conecta el grupo
 *               «Ambiente» del menú de modos
 *   @project    Cancionero Dominical
 *   @version    v3.6.13
 *
 * ────────────────────────────────────────────────────────────────────────────
 */

/* ============================================================================
   40-navidad.js — Tema de Navidad
   ============================================================================
   QUIÉN HACE QUÉ
     script del <head>     decide por fecha ANTES del primer pintado, con una
                           lista corta de rangos: así no hay parpadeo.
     este módulo           confirma o corrige con el calendario de verdad
                           (LITURGICAL_DATA, módulo 21) y reacciona a lo que
                           cambie después. Tiene la última palabra.
     41-navidad-adornos    los adornos y el preset de partículas. Se descarga
                           solo si el tema llega a activarse. Él descarga a su
                           vez el 42 (luces vivas) si puede haber movimiento.
     css/components/navidad.css   el aspecto, todo bajo html[data-tiempo].

   ATRIBUTOS EN <html>
     data-tiempo="navidad"    tema activo: es temporada, el visitante no lo
                              apagó, y no es Modo Novios ni Modo Bodas.
     data-navidad-etapa       espera      hasta el 24-dic
                              natividad   desde el 25-dic
                              epifania    desde el día de la Epifanía, si el
                                          calendario la trae (en 2027 no)
                              bautismo    el día del Bautismo del Señor
     data-movimiento="no"     el visitante apagó el movimiento de fondo. Vale
                              todo el año.

   TEMPORADA
     Función pura esTemporada(hoy, domingo, data). Activo si hay alguna
     entrada con t:'Navidad' entre hoy y la más lejana de estas dos fechas: el
     domingo próximo u hoy + 4 días. Empieza el lunes anterior a la Navidad y
     termina el domingo del Bautismo inclusive. Los 4 días cubren el año en
     que el 25 cae lunes (2028). Si el calendario no tiene el domingo devuelve
     null, «sin dato», y manda la lista de rangos.
     Al ampliar el calendario: node scripts/comprobar-navidad.js

   PARÁMETRO ?navidad= (no se guarda)
     1            fuerza el tema, aunque no sea temporada o esté apagado
     0            lo apaga
     AAAA-MM-DD   simula esa fecha, solo para el tema
     Si con 1 o 0 el visitante toca el interruptor, desde ahí manda él.

   PREFERENCIAS (localStorage; ausente = encendido)
     pdNavidad = 'off'       pdMovimiento = 'off'

   EVENTO
     document 'pd:navidad', con detail = PDNavidad.estado(), cada vez que el
     estado cambia.

   ORDEN DE CARGA: justo después del 36; necesita el 21 (PDLima, PDSunday,
   LITURGICAL_DATA) y el 09 (PDParticulas).
   ============================================================================ */

(function () {
  'use strict';

  /* Copia de la lista del <head> de dominical.html e index.html. Solo decide
     cuando el calendario no llega. scripts/comprobar-navidad.js comprueba que
     las tres coinciden entre sí y con el calendario. */
  var RANGOS = [['2026-12-21', '2027-01-10'], ['2027-12-20', '2028-01-09'], ['2028-12-21', '2029-01-07']];

  /* ── Funciones puras ───────────────────────────────────────────────────── */

  /* Aritmética sobre una clave AAAA-MM-DD, en UTC y a mediodía: no depende de
     la zona del equipo. No es «hoy»: el hoy sale siempre de PDLima. */
  function sumaDias(key, n) {
    var d = new Date(key + 'T12:00:00Z');
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }

  function domingoDe(key) {
    return sumaDias(key, (7 - new Date(key + 'T12:00:00Z').getUTCDay()) % 7);
  }

  function tiene(data, k) { return Object.prototype.hasOwnProperty.call(data, k); }

  function esTemporada(hoyKey, domingoKey, data) {
    if (!data || !tiene(data, domingoKey)) return null;
    var h = sumaDias(hoyKey, 4);
    if (domingoKey > h) h = domingoKey;
    for (var k in data) {
      if (tiene(data, k) && k >= hoyKey && k <= h && data[k].t === 'Navidad') return true;
    }
    return false;
  }

  function etapa(hoyKey, data) {
    var mes = hoyKey.slice(5, 7);
    if (mes === '12') return hoyKey.slice(5) <= '12-24' ? 'espera' : 'natividad';
    if (mes !== '01' || !data) return 'natividad';
    /* Enero: la Epifanía y el Bautismo se buscan por su nombre, porque su
       fecha cambia cada año y la primera puede faltar. */
    var epi = null, bau = null, ene = hoyKey.slice(0, 8);
    for (var k in data) {
      if (!tiene(data, k) || k.slice(0, 8) !== ene) continue;
      if (/^Epifan/.test(data[k].n)) epi = k;
      else if (/^Bautismo del Se/.test(data[k].n)) bau = k;
    }
    if (bau && hoyKey === bau) return 'bautismo';
    if (epi && hoyKey >= epi && (!bau || hoyKey < bau)) return 'epifania';
    return 'natividad';
  }

  function enRangos(key) {
    for (var i = 0; i < RANGOS.length; i++) {
      if (key >= RANGOS[i][0] && key <= RANGOS[i][1]) return true;
    }
    return false;
  }

  window.PDNavidad = {
    esTemporada: esTemporada,
    etapa: etapa,
    estado: function () { return null; },
    preferir: function () {},
    RANGOS: RANGOS
  };

  /* Sin página (scripts/comprobar-navidad.js) solo interesan las puras. */
  if (!document.body) return;

  /* ── Lo que no cambia durante la visita ────────────────────────────────── */

  var html = document.documentElement;
  var body = document.body;
  var guion = document.currentScript ? document.currentScript.src : '../js/modules/40-navidad.js?v=3.6.13';
  var URL_ADORNOS = guion.replace('40-navidad.js', '41-navidad-adornos.js');

  var delHead = html.getAttribute('data-tiempo') === 'navidad';
  var forzado = null;
  var mUrl = /[?&]navidad=(1|0|\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01]))(?:&|$)/.exec(location.search);
  if (mUrl) forzado = mUrl[1];
  /* Un 31 de febrero pasa la expresión pero no es una fecha. */
  if (forzado && forzado.length === 10 && isNaN(new Date(forzado + 'T12:00:00Z'))) forzado = null;
  var urlNovios = /[?&]modo=novios(&|$)/.test(location.search);

  /* ── Preferencias ──────────────────────────────────────────────────────── */

  var memoria = {};        // respaldo si localStorage no deja escribir

  function apagada(clave) {
    if (tiene(memoria, clave)) return memoria[clave];
    try { return localStorage.getItem(clave) === 'off'; } catch (e) { return false; }
  }

  function guardar(clave, encendida) {
    try {
      if (encendida) localStorage.removeItem(clave);
      else localStorage.setItem(clave, 'off');
      delete memoria[clave];
    } catch (e) { memoria[clave] = !encendida; }
  }

  /* ── Estado ────────────────────────────────────────────────────────────── */

  var tocada = false;      // el visitante usó el interruptor en esta página
  var asentado = document.readyState === 'complete';
  var actual = null;

  /* El módulo 29 añade wedding-mode en DOMContentLoaded, después de este. Hasta
     entonces vale lo guardado en pdMode; si no, la Navidad asomaría un momento
     en Bodas. Pasado ese punto manda solo la clase: si el 29 degrada a
     Pública por falta de sesión, el tema entra. */
  function esBodas() {
    if (body.classList.contains('wedding-mode')) return true;
    if (asentado) return false;
    try { return (localStorage.getItem('pdMode') || '').indexOf('bodas') === 0; } catch (e) { return false; }
  }

  function calcular() {
    var data = window.LITURGICAL_DATA;
    var fecha = (forzado && forzado.length === 10) ? forzado : null;
    var hoy = fecha || (window.PDLima ? window.PDLima.todayKey() : null);
    var domingo = fecha ? domingoDe(fecha) : (window.PDSunday ? window.PDSunday.key() : null);

    var temporada = (hoy && domingo) ? esTemporada(hoy, domingo, data) : null;
    /* Sin dato: la lista de rangos, que es lo que ya decidió el <head>. */
    var enFecha = temporada === null ? (hoy ? enRangos(hoy) : delHead) : temporada;
    var pref = !apagada('pdNavidad');

    var r = {
      activo: false,
      temporada: temporada,
      etapa: hoy ? etapa(hoy, data) : (html.getAttribute('data-navidad-etapa') || 'natividad'),
      preferencia: pref,
      forzado: forzado,
      motivo: ''
    };

    if (urlNovios || body.classList.contains('novios-mode')) r.motivo = 'Modo Novios';
    else if (esBodas()) r.motivo = 'Modo Bodas';
    else if (forzado === '0' && !tocada) r.motivo = 'apagado por la URL';
    else if (forzado === '1' && !tocada) { r.activo = true; r.motivo = 'forzado por la URL'; }
    else if (!enFecha && forzado !== '1') r.motivo = 'fuera de temporada';
    else if (!pref) r.motivo = 'apagado por el visitante';
    else {
      r.activo = true;
      r.motivo = forzado === '1' ? 'forzado por la URL'
        : (temporada === null ? 'lista de rangos (sin calendario)' : 'temporada');
    }
    /* En Bodas el tema está excluido: un interruptor que no hace nada confunde. */
    r._mostrar = (enFecha || forzado === '1') && r.motivo !== 'Modo Bodas';
    /* El día entra en el estado interno aunque la etapa no cambie: los adornos
       muestran textos que dependen de él («Faltan dos días para la
       Nochebuena»). Sin esto, quien vuelve el 24 a la pestaña que abrió el 22
       seguiría leyendo la cuenta del 22: evaluar() no vería ningún cambio y no
       volvería a llamar a montar(). No se publica en estado(). */
    r._hoy = hoy;
    return r;
  }

  function publico(r) {
    return { activo: r.activo, temporada: r.temporada, etapa: r.etapa,
             preferencia: r.preferencia, forzado: r.forzado, motivo: r.motivo };
  }

  /* ── Adornos (módulo 41, bajo demanda) ─────────────────────────────────── */

  var pedido = false;

  function adornos() {
    var A = window.PDNavidadAdornos;
    try {
      if (!actual.activo) { if (A) A.desmontar(); return; }
      if (A) { A.montar(publico(actual)); return; }
    } catch (e) { console.error('[Navidad] Fallo en los adornos:', e); return; }
    if (pedido) return;
    pedido = true;
    var s = document.createElement('script');
    s.src = URL_ADORNOS;
    s.async = true;
    s.onload = adornos;    // vuelve a mirar el estado: pudo cambiar mientras
    s.onerror = function () { pedido = false; s.parentNode.removeChild(s); };
    document.head.appendChild(s);
  }

  /* ── Aplicar ───────────────────────────────────────────────────────────── */

  function poner(attr, valor) {
    if (valor === null) { if (html.hasAttribute(attr)) html.removeAttribute(attr); }
    else if (html.getAttribute(attr) !== valor) html.setAttribute(attr, valor);
  }

  function evaluar() {
    var nuevo = calcular();
    var igual = actual && JSON.stringify(actual) === JSON.stringify(nuevo);
    actual = nuevo;
    pintarMenu();
    if (igual) return;

    poner('data-tiempo', nuevo.activo ? 'navidad' : null);
    poner('data-navidad-etapa', nuevo.activo ? nuevo.etapa : null);
    /* Las partículas no pueden impedir que lleguen los adornos y el evento. */
    try { if (window.PDParticulas) window.PDParticulas.tema(nuevo.activo ? 'navidad' : null); }
    catch (e) { console.error('[Navidad] Fallo en las partículas:', e); }
    adornos();

    var ev;
    try { ev = new CustomEvent('pd:navidad', { detail: publico(nuevo) }); }
    catch (e) { ev = document.createEvent('CustomEvent'); ev.initCustomEvent('pd:navidad', false, false, publico(nuevo)); }
    document.dispatchEvent(ev);
  }

  function preferir(encendido) {
    tocada = true;
    guardar('pdNavidad', !!encendido);
    evaluar();
  }

  /* ── Grupo «Ambiente» del menú de modos ────────────────────────────────────
     Escuchas propias de 'change': el menú del módulo 34 corta la propagación
     de los clics y un data-action no llegaría al despachador del 25. */

  var filaNav = document.getElementById('pd-amb-fila-navidad');
  var inNav = document.getElementById('pd-amb-navidad');
  var inMov = document.getElementById('pd-amb-movimiento');
  var notaMov = document.getElementById('pd-amb-nota');
  var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

  function pintarMenu() {
    if (filaNav) filaNav.hidden = !actual._mostrar;
    if (inNav) {
      /* Con ?navidad=1 o 0 sin tocar, lo que se ve es lo que pide la URL. */
      inNav.checked = (!tocada && forzado === '1') ? true
        : (!tocada && forzado === '0') ? false : actual.preferencia;
    }
  }

  /* data-movimiento es la única señal: el motor de partículas la vigila, y el
     CSS de los adornos la usa como selector. */
  function movimiento() {
    var no = apagada('pdMovimiento');
    var sistema = !!(mq && mq.matches);
    poner('data-movimiento', no ? 'no' : null);
    if (inMov) {
      inMov.checked = !no && !sistema;
      inMov.disabled = sistema;
      /* La descripción se quita, no basta con ocultar la nota: los lectores de
         pantalla leen también lo oculto si aria-describedby lo señala. */
      if (sistema) inMov.setAttribute('aria-describedby', 'pd-amb-nota');
      else inMov.removeAttribute('aria-describedby');
    }
    if (notaMov) notaMov.hidden = !sistema;
  }

  if (inNav) inNav.addEventListener('change', function () { preferir(inNav.checked); });
  if (inMov) inMov.addEventListener('change', function () { guardar('pdMovimiento', inMov.checked); movimiento(); });

  /* ── Reacciones ────────────────────────────────────────────────────────── */

  if (window.MutationObserver) {
    new MutationObserver(evaluar).observe(body, { attributes: true, attributeFilter: ['class'] });
  }
  /* Pestaña que se quedó abierta: al volver puede ser otro día, o puede haber
     cambiado una preferencia sin que llegara el evento storage. */
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) return;
    movimiento();
    evaluar();
  });
  /* Otra pestaña cambió una preferencia (key null = se vació el almacén). */
  window.addEventListener('storage', function (e) {
    if (e.key === null || e.key === 'pdNavidad') evaluar();
    if (e.key === null || e.key === 'pdMovimiento') movimiento();
  });
  if (mq) {
    if (mq.addEventListener) mq.addEventListener('change', movimiento);
    else if (mq.addListener) mq.addListener(movimiento);
  }
  if (!asentado) {
    document.addEventListener('DOMContentLoaded', function () {
      setTimeout(function () { asentado = true; evaluar(); }, 0);
    });
  }

  window.PDNavidad.estado = function () { return publico(calcular()); };
  window.PDNavidad.preferir = preferir;

  movimiento();
  evaluar();
})();
