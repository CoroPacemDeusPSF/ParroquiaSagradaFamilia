/* ────────────────────────────────────────────────────────────────────────────
 * Coro Pacem Deus — Parroquia Sagrada Familia
 * ────────────────────────────────────────────────────────────────────────────
 *
 *   @file       js/modules/41-navidad-adornos.js
 *   @brief      Adornos y partículas del tema de Navidad (esqueleto)
 *   @project    Cancionero Dominical
 *   @version    v3.6.12
 *
 * ────────────────────────────────────────────────────────────────────────────
 */

/* ============================================================================
   41-navidad-adornos.js — Adornos de Navidad
   ============================================================================
   Lo descarga el módulo 40 la primera vez que el tema se activa; fuera de
   temporada no se descarga nunca. No lleva <script> en dominical.html.

   API
     montar(estado)   se llama al activarse el tema Y cada vez que cambia el
                      estado con el tema activo (por ejemplo, la etapa). Debe
                      poder llamarse dos veces seguidas sin duplicar nada.
                      estado = PDNavidad.estado(): { activo, etapa, … }
     desmontar()      deja el DOM como estaba. También repetible.

   CONTRATO PARA QUIEN DISEÑE LOS ADORNOS
     1. Todo nodo que se añada lleva una clase nv-*, aria-hidden="true" y
        pointer-events:none (este último, en navidad.css). Crearlos con
        nodo(): pone la clase y el aria-hidden, y los apunta para que
        desmontar() los quite.
     2. Ninguna capa fija con z-index 2 o más: taparía los acordes en pantalla
        completa, que viven dentro de la ficha (z-index 2).
     3. Nada dentro de .song-body, .chords-block ni <pre>. El editor de
        acordes guarda pre.innerHTML en Firebase: un adorno ahí acabaría en
        la base de datos.
     4. El índice (#index-list-ol) y su contador los reescribe el módulo 15:
        ahí, solo CSS.
     5. Ocupados: #pd-back-bar::after (franja de Edición), .ceremony-cover
        ::before y ::after (la obra y su velo). La barra superior no puede
        crecer de alto; un adorno cuelga de ella en absoluto.
     6. Si se modifica algo que ya existía (un atributo, una clase), hay que
        devolverlo en desmontar(). Preferible no hacerlo: CSS bajo
        html[data-tiempo="navidad"].
     7. Cero emojis; dibujos en SVG. Movimiento solo con opacity y transform,
        apagado con html[data-movimiento="no"] y con prefers-reduced-motion.
     8. Un solo lienzo: las partículas van como preset del módulo 09 (esquema
        en su cabecera), nunca en un <canvas> nuevo a pantalla completa.
   ============================================================================ */

(function () {
  'use strict';

  var nodos = [];
  var montado = false;

  /* Crea un adorno y lo cuelga de `padre` (antes de `antes`, si se da). */
  // eslint-disable-next-line no-unused-vars
  function nodo(etiqueta, clase, padre, antes) {
    var n = document.createElement(etiqueta);
    n.className = clase;
    n.setAttribute('aria-hidden', 'true');
    padre.insertBefore(n, antes || null);
    nodos.push(n);
    return n;
  }

  /* PROVISIONAL: polvo dorado y marfil que desciende muy despacio. Sirve para
     probar la tubería de punta a punta; el definitivo sale del diseño. */
  var POLVO = {
    cantidad: { movil: 24, tablet: 36, escritorio: 60 },
    colores: [
      { peso: 0.6, de: [214, 168, 82],  a: [241, 208, 138] },  // dorado
      { peso: 0.4, de: [240, 230, 205], a: [252, 246, 230] }   // marfil
    ],
    tam: [0.6, 1.8],
    orbes: { proporcion: 0.04, tam: [8, 16], alfa: [0.03, 0.08] },
    velocidad: [5, 13],
    deriva: { lineal: [-2, 2], onda: 4, paso: 0.012 },
    alfa: [0.2, 0.5],
    titileo: { min: 0.45, max: 1, ciclo: 6 },
    forma: 'punto'
  };

  window.PDNavidadAdornos = {
    montar: function (estado) {   // eslint-disable-line no-unused-vars
      if (montado) return;        // aquí, si hace falta, ajustar a estado.etapa
      montado = true;
      /* Sin adornos todavía: aquí van las llamadas a nodo(). */
    },
    desmontar: function () {
      for (var i = 0; i < nodos.length; i++) {
        if (nodos[i].parentNode) nodos[i].parentNode.removeChild(nodos[i]);
      }
      nodos = [];
      montado = false;
    }
  };

  /* Al final a propósito: si el preset fallara, los adornos ya existen. */
  if (window.PDParticulas) window.PDParticulas.registrar('navidad', POLVO);
})();
