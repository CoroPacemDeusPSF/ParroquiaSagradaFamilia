/* ────────────────────────────────────────────────────────────────────────────
 * Coro Pacem Deus — Parroquia Sagrada Familia
 * ────────────────────────────────────────────────────────────────────────────
 *
 *   @file       js/acceso.js
 *   @brief      Rótulo de la pestaña del candado: «Acceder» o «Sistema»
 *   @project    Cancionero Dominical
 *   @version    v3.6.13r8
 *
 * ────────────────────────────────────────────────────────────────────────────
 *
 * La pestaña es un enlace a sistema.html, que es una pantalla propia (Renzo,
 * 23-dic-2026: «debe abrir una pantalla completamente nueva donde se vea solo
 * lo del sistema»). Antes el panel iba en un iframe dentro de la portada y el
 * inicio de sesión estaba repetido aquí; ahora todo eso vive en sistema.html
 * y la portada ya no carga el SDK de Google para nadie.
 *
 * La marca pdAccesoSistema (localStorage) la pone y la quita sistema.html: solo
 * dice si en este equipo entró Renzo, para rotular la pestaña. No da acceso a
 * nada: lo que protege los datos son las reglas de /monitor.
 */

(function () {
  'use strict';

  var MARCA = 'pdAccesoSistema';

  // Enlaces guardados de cuando era una sección de la portada.
  if (location.hash === '#sistema' && document.getElementById('inicio')) location.replace('sistema.html');

  function rotular() {
    var dentro = false;
    try { dentro = localStorage.getItem(MARCA) === '1'; } catch (e) { /* privado */ }
    Array.prototype.forEach.call(document.querySelectorAll('[data-acceso-texto]'), function (t) {
      t.textContent = dentro ? 'Sistema' : 'Acceder';
    });
  }

  rotular();
  window.addEventListener('pd:acceso', rotular);    // sistema.html, al entrar o salir
  window.addEventListener('storage', rotular);      // otra pestaña del mismo equipo
  window.addEventListener('pageshow', rotular);     // al volver con «atrás»
})();
