/* ────────────────────────────────────────────────────────────────────────────
 * Coro Pacem Deus — Parroquia Sagrada Familia
 * ────────────────────────────────────────────────────────────────────────────
 *
 *   @file       js/modules/45-pantalla-activa.js
 *   @brief      Que la pantalla no se apague mientras se canta o se toca
 *   @author     Renzo Núñez Berdejo
 *   @project    Cancionero Dominical
 *   @version    v3.6.26
 *
 * ────────────────────────────────────────────────────────────────────────────
 */

/* ============================================================================
   45-pantalla-activa.js
   ============================================================================
   Usa Screen Wake Lock. Hay motivos para tenerla encendida, y mientras quede
   uno el candado sigue puesto:

     misa    Modo Misa abierto (lo pide el módulo 46)
     hoja    acordes en pantalla completa
     modo    Modo Coro o Modo Bodas

   Cada motivo caduca si nadie toca el equipo: 2 horas en los dos primeros
   (una Misa larga cabe entera) y 30 minutos en el tercero, para que un celular
   olvidado en Modo Coro no se quede sin batería.

   El navegador suelta el candado al ocultar la página: al volver se pide otra
   vez. Con poca batería o sin soporte se niega, y no pasa nada: la pantalla se
   apaga como siempre. La vista Pública y el Modo Novios no lo usan.
   ============================================================================ */

(function () {
  'use strict';

  var MIN = 60000, CADUCA = { misa: 120 * MIN, hoja: 120 * MIN, modo: 30 * MIN };
  var pedidos = {}, candado = null, pidiendo = false, ultimo = Date.now(), tMira = 0;
  var hay = 'wakeLock' in navigator;

  function motivos() {
    var c = document.body.classList, m = {};
    if (!c.contains('novios-mode')) {
      if (c.contains('rehearsal-mode') || c.contains('wedding-mode')) m.modo = true;
      if (document.querySelector('.chords-block.fullscreen')) m.hoja = true;
    }
    for (var k in pedidos) if (pedidos[k]) m[k] = true;
    return Object.keys(m);
  }

  function evalua() {
    if (!hay) return;
    var quieto = Date.now() - ultimo;
    var hace = document.visibilityState === 'visible' && motivos().some(function (m) { return quieto < (CADUCA[m] || CADUCA.modo); });
    if (!hace) {
      if (candado) { candado.release().catch(function () {}); candado = null; }
      return;
    }
    if (candado || pidiendo) return;
    pidiendo = true;
    navigator.wakeLock.request('screen').then(function (c) {
      pidiendo = false; candado = c;
      c.addEventListener('release', function () { if (candado === c) candado = null; });
      evalua();                       /* pudo cambiar todo mientras respondía */
    }, function () { pidiendo = false; });
  }

  /* Lo que ocurre tras un toque (abrir los acordes, cambiar de modo) tarda un
     momento en reflejarse en la página: se mira después. */
  function mira() { ultimo = Date.now(); clearTimeout(tMira); tMira = setTimeout(evalua, 500); }
  ['pointerup', 'keydown'].forEach(function (e) { document.addEventListener(e, mira, { passive: true, capture: true }); });
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') ultimo = Date.now(); evalua(); });
  document.addEventListener('fullscreenchange', mira);
  setInterval(evalua, MIN);
  evalua();

  window.PDPantalla = {
    pide: function (m) { pedidos[m] = true; ultimo = Date.now(); evalua(); },
    suelta: function (m) { delete pedidos[m]; evalua(); },
    estado: function () { return { soporte: hay, activa: !!candado, motivos: motivos() }; }
  };
})();
