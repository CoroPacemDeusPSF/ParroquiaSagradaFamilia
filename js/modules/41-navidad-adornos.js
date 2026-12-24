/* ────────────────────────────────────────────────────────────────────────────
 * Coro Pacem Deus — Parroquia Sagrada Familia
 * ────────────────────────────────────────────────────────────────────────────
 *
 *   @file       js/modules/41-navidad-adornos.js
 *   @brief      Adornos y partículas del tema de Navidad: «Noche de Belén»
 *   @project    Cancionero Dominical
 *   @version    v3.6.15
 *
 * ────────────────────────────────────────────────────────────────────────────
 */

/* ============================================================================
   41-navidad-adornos.js — Noche de Belén
   ============================================================================
   Lo descarga el módulo 40 la primera vez que el tema se activa; fuera de
   temporada no se descarga nunca. No lleva <script> en dominical.html.

   LA IDEA
     Una sola luz. La estrella se detiene dos veces: al llegar, sobre la casa
     de la parroquia (el icono de la portada); al final, sobre el pesebre, que
     tiene la misma forma. Entre las dos, baja por el índice con quien lee y
     se queda en «Navidad». Belén se ve como se ve Lima de noche: cerros con
     casas y ventanas encendidas.

   API
     montar(estado)   se llama al activarse el tema Y cada vez que cambia el
                      estado con el tema activo. Repetible sin duplicar nada.
     desmontar()      deja el DOM como estaba. También repetible.

   PIEZAS (los nodos van con aria-hidden, salvo el saludo, que es texto real)
     .nv-portada      velo de lectura, resplandor y cerros, hija de la portada
     .nv-astro        la estrella sobre la iglesia, en el flujo de la portada
     .nv-saludo       saludo del día y acceso directo a los cantos de Navidad
     .nv-guia         riel del índice; la estrella va con position: sticky, así
                      que la mueve el propio desplazamiento, sin JavaScript
     .nv-belen        el panorama, DENTRO de #sec-navidad: el ancla del índice
                      y la del acceso directo caen sobre él
     .nv-lema         subtítulo bajo el rótulo de la sección (texto real)
     .nv-pie          los cerros otra vez, cerrando la página
     .nv-brillo       la luz que late en la estrella: detrás (aura) y delante
                      (rayos). Dos veces: en la portada y sobre el pesebre
     .nv-v            una ventana con vida propia: la enciende y la apaga el
                      módulo 42. Sin él, o sin movimiento, está encendida

   REGLAS QUE HAY QUE MANTENER
     - Todo nodo se crea con nodo(), que lo apunta para desmontar().
     - Nada dentro de .song-body, .chords-block ni <pre> (el editor guarda
       pre.innerHTML en Firebase), ni en #index-list-ol ni en el contador (los
       reescribe el módulo 15).
     - Ninguna capa fija con z-index 2 o más.
     - Los dibujos se calculan aquí, con una serie seudoaleatoria de semilla
       fija: ocupan poco y salen idénticos en cada visita.
   ============================================================================ */

(function () {
  'use strict';

  var html = document.documentElement;
  var nodos = [];
  var limpiezas = [];
  var montado = false;

  /* Crea un adorno y lo cuelga de `padre` (antes de `antes`, si se da). */
  function nodo(etiqueta, clase, padre, antes) {
    var n = document.createElement(etiqueta);
    n.className = clase;
    n.setAttribute('aria-hidden', 'true');
    padre.insertBefore(n, antes || null);
    nodos.push(n);
    return n;
  }

  /* ── La estrella de hojalata ───────────────────────────────────────────────
     Ocho puntas dobladas por el eje (una cara a la luz y otra en sombra), un
     aro que las une y el metal calado: lo que brilla son los agujeros. Por eso
     son dos grupos: .nv-e-metal, siempre visible, y .nv-e-luz, que se enciende
     solo con opacity. */

  function f1(n) { return Math.round(n * 10) / 10; }

  function punta(angulo, largo, ancho, id) {
    var b = 12.4, bl = 5.1, c = largo * 0.36;
    function cara(s, tono) {
      return '<path d="M0 0L' + b + ' ' + s * bl + 'Q' + f1(c) + ' ' + s * ancho + ' ' + largo + ' 0Z" fill="url(#' + id + tono + ')"/>';
    }
    return '<g transform="rotate(' + angulo + ')">' + cara(-1, 'a') + cara(1, 'b') + '<\/g>';
  }

  /* Almendra calada entre dos radios. */
  function ojo(r1, r2, a) {
    var m = (r1 + r2) / 2;
    return 'M' + r1 + ' 0Q' + m + ' ' + -a + ' ' + r2 + ' 0Q' + m + ' ' + a + ' ' + r1 + ' 0Z';
  }

  function punto(x, y, r) {
    return 'M' + f1(x - r) + ' ' + f1(y) + 'a' + r + ' ' + r + ' 0 1 0 ' + 2 * r + ' 0a' + r + ' ' + r + ' 0 1 0 ' + -2 * r + ' 0Z';
  }

  function estrella(id) {
    var metal = '', luz = '', i, a, r;
    var largos = [44, 34, 90, 34, 44, 34, 47, 34];   // E, SE, S (el largo), SO…
    metal += '<circle r="21.5" fill="none" stroke="url(#' + id + 'a)" stroke-width="1.5"/>' +
             '<circle r="18.6" fill="none" stroke="#7A5420" stroke-width=".5"/>';
    for (i = 1; i < 8; i += 2) metal += punta(i * 45, largos[i], 2.5, id);
    for (i = 0; i < 8; i += 2) metal += punta(i * 45, largos[i], 3, id);
    metal += '<circle r="10.6" fill="url(#' + id + 'b)"/><circle r="9.9" fill="url(#' + id + 'a)"/>' +
             '<circle r="7.6" fill="none" stroke="#7A5420" stroke-width=".4"/>';

    for (i = 0; i < 8; i++) {
      var largo = largos[i], d = '';
      if (i % 2) d = ojo(12.5, 19, 1.4) + punto(22, 0, 0.75) + punto(25, 0, 0.55);
      else {
        d = ojo(12.8, 22.5, 1.9) + punto(26, 0, 0.95) + punto(29.6, 0, 0.75) + punto(33, 0, 0.55);
        if (largo >= 90) d = ojo(12.8, 24, 1.9) + punto(28, 0, 1) + ojo(31.5, 42, 1.35) + punto(46, 0, 0.8) + punto(50.5, 0, 0.7) + punto(55, 0, 0.6) + punto(59.5, 0, 0.5);
      }
      luz += '<path transform="rotate(' + i * 45 + ')" d="' + d + ojo(2.7, 7, 1.25) + '"/>';
    }
    var orla = punto(0, 0, 1.5);
    for (a = 0; a < 16; a++) {
      r = (a + 0.5) * Math.PI / 8;
      orla += punto(8.75 * Math.cos(r), 8.75 * Math.sin(r), 0.42);
    }
    luz += '<path d="' + orla + '"/>';

    return '<svg class="nv-estrella" viewBox="-50 -50 100 148" focusable="false">' +
      '<defs>' +
        '<radialGradient id="' + id + 'a" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="60">' +
          '<stop offset="0" stop-color="#FBE9BC"/><stop offset=".45" stop-color="#E6BC6C"/><stop offset="1" stop-color="#C8943C"/><\/radialGradient>' +
        '<radialGradient id="' + id + 'b" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="60">' +
          '<stop offset="0" stop-color="#B98534"/><stop offset=".5" stop-color="#94672A"/><stop offset="1" stop-color="#A87A30"/><\/radialGradient>' +
      '<\/defs>' +
      '<g class="nv-e-metal">' + metal + '<\/g>' +
      '<g class="nv-e-luz" fill="#FFFBEA">' + luz + '<\/g><\/svg>';
  }

  /* ── Los cerros de Belén ───────────────────────────────────────────────── */

  /* Serie seudoaleatoria con semilla (Park-Miller). */
  function serie(s) {
    return function () {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }

  /* Altura de una cresta dada por puntos [x, y], con interpolación suave.
     `talla` achica los cerros hacia el suelo: enteros en la sección Navidad,
     apenas un perfil al pie de la portada, para no tapar la obra. */
  var talla = 1;
  function cresta(p) {
    return function (x) {
      return 420 - (420 - altura(x)) * talla;
    };
    function altura(x) {
      for (var i = 1; i < p.length; i++) {
        if (x <= p[i][0]) {
          var t = (x - p[i - 1][0]) / (p[i][0] - p[i - 1][0]);
          t = t * t * (3 - 2 * t) * 0.6 + t * 0.4;
          return p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t;
        }
      }
      return p[p.length - 1][1];
    }
  }

  function ladera(f, azar, rugoso) {
    var d = 'M0 420';
    for (var x = 0; x <= 1600; x += 20) d += 'L' + x + ' ' + f1(f(x) + (azar() - 0.5) * rugoso);
    return d + 'L1600 420Z';
  }

  var LEJOS = cresta([[0, 150], [150, 96], [330, 170], [520, 206], [660, 262], [800, 282], [930, 254], [1090, 178], [1260, 128], [1420, 176], [1600, 110]]);
  var CERCA = cresta([[0, 214], [110, 236], [300, 176], [470, 232], [600, 292], [710, 338], [800, 346], [890, 338], [1000, 288], [1150, 218], [1310, 168], [1480, 226], [1600, 206]]);

  /* Parte de las ventanas tiene vida propia (.nv-v, módulo 42). Van sueltas
     sobre un vano oscuro: al apagarse queda la ventana, no la pared lisa. Cada
     una lleva su resplandor sobre la pared: sin él, encender o apagar 2 px no
     se notaba. Las elige otra serie, para que el paisaje no cambie. */
  var suerte = serie(1212);
  var TONOS = ['#F1C878', '#FFE9B8'];
  function viva(id, d, tono, x, y, r) {
    return '<g class="nv-v"><circle cx="' + f1(x) + '" cy="' + f1(y) + '" r="' + r + '" fill="url(#' + id + 'w)"/>' +
      '<path d="' + d + '" fill="' + tono + '"/><\/g>';
  }

  /* Casas en hileras que bajan por la ladera, como en los cerros de Lima: cada
     hilera tapa el pie de la de arriba. */
  function casas(azar, conPesebre, id) {
    /* En los perfiles de la portada y del pie, ventanas algo mayores y casi
       todas vivas: ahí las casas son pocas y se ven de lejos. */
    var ancho = conPesebre ? 2.5 : 3.1, alto = conPesebre ? 3.2 : 4, parte = conPesebre ? 0.42 : 0.74, brillo = conPesebre ? 7 : 10;
    var muros = ['', '', ''], techos = '', ventanas = ['', ''], vanos = '', vivas = '';
    for (var fila = 0; fila < 15; fila++) {
      var x = -10 + azar() * 14;
      while (x < 1600) {
        var an = 12 + azar() * 13, al = 9 + azar() * 9;
        if (azar() < 0.2) al += 7;
        var y = CERCA(x + an / 2) + 12 + fila * 15 + azar() * 4;
        var centro = Math.abs(x + an / 2 - 800);
        /* Ralea hacia la cumbre, y deja libre la explanada del pesebre. */
        var hay = azar() < (fila === 0 ? 0.22 : fila === 1 ? 0.5 : 0.84);
        if (hay && y < (conPesebre ? 392 : 410) && !(conPesebre && centro < 118 && y > 318)) {
          var tono = Math.floor(azar() * 3);
          muros[tono] += 'M' + f1(x) + ' ' + f1(y) + 'v' + f1(-al) + 'h' + f1(an) + 'V' + f1(y + 20) + 'h' + f1(-an) + 'Z';
          techos += 'M' + f1(x - 0.6) + ' ' + f1(y - al) + 'h' + f1(an + 1.2);
          var n = azar() < 0.46 ? 1 : (azar() < 0.24 ? 2 : 0);
          for (var i = 0; i < n; i++) {
            var vx = x + 2.5 + azar() * (an - 8) + i * 4.4, vy = y - al + 3.4 + azar() * 2;
            var tinte = azar() < 0.6 ? 0 : 1, d = 'M' + f1(vx) + ' ' + f1(vy) + 'h' + ancho + 'v' + alto + 'h' + -ancho + 'Z';
            if (suerte() < parte) { vanos += d; vivas += viva(id, d, TONOS[tinte], vx + ancho / 2, vy + alto / 2, brillo); }
            else ventanas[tinte] += d;
          }
        }
        x += an + (azar() < 0.16 ? 5 + azar() * 12 : 0.6);
      }
    }
    return '<path d="' + muros[0] + '" fill="#182650"/><path d="' + muros[1] + '" fill="#1D2E5E"/><path d="' + muros[2] + '" fill="#13204A"/>' +
      '<path d="' + techos + '" stroke="#3A5190" stroke-width=".8" opacity=".7"/>' +
      '<path d="' + vanos + '" fill="#0B1433"/>' +
      '<g class="nv-ventanas"><path d="' + ventanas[0] + '" fill="' + TONOS[0] + '"/><path d="' + ventanas[1] + '" fill="' + TONOS[1] + '"/>' + vivas + '<\/g>';
  }

  /* Puntos de luz de los cerros del fondo. */
  function lejanas(azar, id) {
    var d = '', vivas = '';
    for (var i = 0; i < 210; i++) {
      var x = azar() * 1600, base = LEJOS(x), y = base + 14 + Math.pow(azar(), 0.7) * 90;
      if (y < CERCA(x) - 3) {
        var p = punto(x, y, azar() < 0.25 ? 1.1 : 0.75);
        if (suerte() < 0.3) vivas += viva(id, p, '#E9BE74', x, y, 4);
        else d += p;
      }
    }
    return '<g opacity=".75"><g class="nv-ventanas"><path d="' + d + '" fill="#E9BE74"/>' + vivas + '<\/g><\/g>';
  }

  /* El pesebre repite la silueta del icono de la parroquia: casa a dos aguas
     con puerta en arco. Dentro, José, María y el pesebre; el Niño llega el 25. */
  function pesebre(id) {
    return '<g transform="translate(800 366)">' +
      '<ellipse class="nv-suelo" cx="0" cy="2" rx="150" ry="17" fill="url(#' + id + 'h)"/>' +
      '<path d="M-52 0V-64L0 -112L52 -64V0Z" fill="#0B1430"/>' +
      '<path d="M-37 0V-37A37 37 0 0 1 37 -37V0Z" fill="#1A1A2E"/>' +
      '<path class="nv-lumbre" d="M-37 0V-37A37 37 0 0 1 37 -37V0Z" fill="url(#' + id + 'l)"/>' +
      '<path d="M-60 -58L0 -113.5L60 -58" fill="none" stroke="#D4A04A" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path d="M-52 -62V0M52 -62V0M-37 0V-37A37 37 0 0 1 37 -37V0" fill="none" stroke="#D4A04A" stroke-width="1.3" stroke-linecap="round" opacity=".85"/>' +
      /* María, de rodillas, con manto */
      '<path d="M-33 0C-34 -11 -32 -21 -27.5 -28C-28.5 -34.5 -24 -39 -19.5 -38C-15.4 -37 -13.8 -33.4 -14.8 -30C-15 -28.4 -16 -27.4 -16.6 -26.4C-12.6 -23.4 -10.4 -19.6 -8.6 -16.2L-12.4 -14.4C-11.4 -9 -10.6 -4 -10.4 0Z" fill="#101A3A"/>' +
      /* José, de pie, inclinado y con su bastón */
      '<path d="M33 0C34 -16 33 -31 28 -39.5C29.6 -45.6 26 -50.4 21.6 -50C17 -49.6 15.2 -45 16.6 -41C14.4 -36.6 12.8 -31 11.4 -26.6L15.6 -25C14.6 -16 13.4 -7 13 0Z" fill="#101A3A"/>' +
      '<path d="M9.4 0L12.6 -47" stroke="#101A3A" stroke-width="1.5" stroke-linecap="round"/>' +
      /* El pesebre con paja */
      '<path d="M-9 -10.4H8L5.4 -4H-6.6ZM-6 -4.4L-8.6 0M4.8 -4.4L7.4 0" fill="#101A3A" stroke="#101A3A" stroke-width="1.5" stroke-linecap="round"/>' +
      '<path d="M-9.4 -10.6L-6 -12.4L-3 -11L0 -12.6L3.4 -11L6.4 -12.4L8.6 -10.6" fill="none" stroke="#D4A04A" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<g class="nv-nino"><circle cx="-.4" cy="-13" r="17" fill="url(#' + id + 'n)"/>' +
        '<path d="M-6.4 -12.4C-5.6 -15 -1 -15.6 2.2 -14.6C5 -15.8 6.6 -14 6 -12.2C3 -11 -3.4 -11 -6.4 -12.4Z" fill="#FFF8E2"/><\/g>' +
    '<\/g>';
  }

  /* Los tres Reyes, que llegan por la derecha en la Epifanía. */
  function reyes() {
    function rey(x, e, don) {
      return '<g transform="translate(' + x + ' 367) scale(' + e + ')">' +
        '<path d="M11 0C12.4 -13 10.6 -25 6.6 -32C8.4 -36.6 6 -40.6 2.4 -40.6C-1.4 -40.6 -3.2 -37 -2 -33.4C-4.4 -29.6 -6 -26.6 -10.6 -25.4L-10 -21.8C-7.4 -21.8 -5.6 -22.4 -4.2 -23.2C-6 -15 -7.4 -7 -8 0Z" fill="#0C1534" stroke="#D4A04A" stroke-width=".9" stroke-linejoin="round"/>' +
        '<path d="M-1.6 -40.2L-2.2 -45.6L.6 -43L2.5 -46.6L4.4 -43L7.2 -45.6L6.4 -40.2Z" fill="#E6BC6C"/>' +
        '<path d="' + don + '" fill="#F1D08A"/><\/g>';
    }
    return '<g class="nv-reyes">' +
      rey(882, 1, 'M-14.6 -29.6h5.4v5h-5.4Z') +
      rey(915, 1.06, 'M-12.2 -31L-9.4 -26.4H-15Z') +
      rey(949, 0.98, 'M-12 -31.4a2.9 2.9 0 1 0 .1 0Z') + '<\/g>';
  }

  /* corte: alto visible desde abajo; en 420 empieza el cielo libre. La cumbre
     más alta queda a 324 * escala del suelo: si pasa de `corte`, se ve cortada
     en línea recta. */
  function belen(id, conPesebre, corte, escala) {
    var azar = serie(20261224);
    suerte = serie(1212);
    talla = escala;
    return '<svg class="nv-cerros" viewBox="0 ' + (420 - corte) + ' 1600 ' + corte + '" preserveAspectRatio="xMidYMax slice" focusable="false">' +
      '<defs>' +
        '<linearGradient id="' + id + 'f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#22366E"/><stop offset="1" stop-color="#16244E"/><\/linearGradient>' +
        '<linearGradient id="' + id + 'c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#16244D"/><stop offset="1" stop-color="#0C1530"/><\/linearGradient>' +
        '<radialGradient id="' + id + 'w"><stop offset="0" stop-color="#FFD98C" stop-opacity=".62"/><stop offset=".45" stop-color="#F1C070" stop-opacity=".2"/><stop offset="1" stop-color="#F1C070" stop-opacity="0"/><\/radialGradient>' +
        (conPesebre ?
        '<radialGradient id="' + id + 'l" cx=".5" cy=".82" r=".8"><stop offset="0" stop-color="#FFF0C4"/><stop offset=".5" stop-color="#F2BC63"/><stop offset="1" stop-color="#A56A28"/><\/radialGradient>' +
        '<radialGradient id="' + id + 'h"><stop offset="0" stop-color="#F1C878" stop-opacity=".55"/><stop offset="1" stop-color="#F1C878" stop-opacity="0"/><\/radialGradient>' +
        '<radialGradient id="' + id + 'n"><stop offset="0" stop-color="#FFFDF2"/><stop offset=".3" stop-color="#FFF3CC" stop-opacity=".75"/><stop offset="1" stop-color="#FFF3CC" stop-opacity="0"/><\/radialGradient>' +
        '<radialGradient id="' + id + 'r"><stop offset="0" stop-color="#FFE9B4" stop-opacity=".62"/><stop offset=".14" stop-color="#E8C07E" stop-opacity=".3"/><stop offset=".4" stop-color="#5F7FD0" stop-opacity=".2"/><stop offset="1" stop-color="#3B57A8" stop-opacity="0"/><\/radialGradient>' +
        '<linearGradient id="' + id + 'z" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF0C4" stop-opacity=".5"/><stop offset=".5" stop-color="#FFD98C" stop-opacity=".17"/><stop offset="1" stop-color="#FFD98C" stop-opacity=".02"/><\/linearGradient>' +
        '<filter id="' + id + 'd" x="-.2" width="1.4"><feGaussianBlur stdDeviation="10"/><\/filter>' : '') +
      '<\/defs>' +
      (conPesebre ? '<ellipse class="nv-halo" cx="800" cy="96" rx="310" ry="205" fill="url(#' + id + 'r)"/>' : '') +
      '<path class="nv-lejos" d="' + ladera(LEJOS, azar, 9) + '" fill="url(#' + id + 'f)"/>' + lejanas(azar, id) +
      '<path d="' + ladera(CERCA, azar, 6) + '" fill="url(#' + id + 'c)"/>' + casas(azar, conPesebre, id) +
      (conPesebre ?
        '<path class="nv-haz" d="M797 110L738 372H862L803 110Z" fill="url(#' + id + 'z)" filter="url(#' + id + 'd)"/>' + pesebre(id) + reyes() +
        '<svg class="nv-lucero" x="746" y="22" width="108" height="222" viewBox="-50 -50 100 148" preserveAspectRatio="xMidYMin meet" overflow="visible">' +
          estrella(id + 'e').replace(/^<svg[^>]*>/, '') : '') +
      '<\/svg>';
  }

  /* ── Saludo del día ────────────────────────────────────────────────────── */

  var FALTAN = ['', 'Mañana es Nochebuena', 'Faltan dos días para la Nochebuena', 'Faltan tres días para la Nochebuena',
                'Faltan cuatro días para la Nochebuena', 'Faltan cinco días para la Nochebuena'];

  function saludo(estado) {
    var hoy = estado.forzado && estado.forzado.length === 10 ? estado.forzado
      : (window.PDLima ? window.PDLima.todayKey() : '');
    if (estado.etapa === 'espera') {
      var faltan = hoy.slice(5, 7) === '12' ? 24 - parseInt(hoy.slice(8), 10) : -1;
      return [faltan === 0 ? 'Esta noche nace el Señor' : (FALTAN[faltan] || 'El Señor está cerca'),
              '«El pueblo que caminaba en tinieblas vio una luz grande»', 'Isaías 9,1'];
    }
    if (estado.etapa === 'epifania') return ['Los Magos vieron Su estrella y se pusieron en camino', 'Epifanía del Señor', 'Mateo 2,1-12'];
    if (estado.etapa === 'bautismo') return ['Que la luz de esta Navidad se quede con nosotros', 'Con el Bautismo del Señor termina el tiempo de Navidad', ''];
    return ['Nos ha nacido el Salvador', '«Gloria a Dios en el cielo, y en la tierra paz»', 'Lucas 2,14'];
  }

  function texto(n, t) { n.textContent = t; return n; }

  /* Texto real: sin aria-hidden. */
  function visible(etiqueta, clase, padre, t) {
    var n = nodo(etiqueta, clase, padre);
    n.removeAttribute('aria-hidden');
    return t === undefined ? n : texto(n, t);
  }

  var elSaludo = null;

  function pintarSaludo(estado) {
    if (!elSaludo) return;
    var s = saludo(estado);
    texto(elSaludo.titulo, s[0]);
    texto(elSaludo.cita, s[1]);
    texto(elSaludo.fuente, s[2]);
  }

  /* ── Montaje ───────────────────────────────────────────────────────────── */

  function quieto() {
    return html.getAttribute('data-movimiento') === 'no' ||
      !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function portada() {
    var p = document.querySelector('.ceremony.dominical .ceremony-cover');
    if (!p) return;
    var capa = nodo('div', 'nv-portada', p, p.firstChild);
    capa.innerHTML = '<div class="nv-velo"><\/div><div class="nv-resplandor"><\/div>' +
      '<div class="nv-horizonte">' + belen('nvp', false, 130, 0.38) + '<\/div>';
    var astro = nodo('div', 'nv-astro', p, capa.nextSibling);
    astro.innerHTML = '<i class="nv-brillo nv-aura"><\/i>' + estrella('nva') + '<i class="nv-brillo nv-rayos"><\/i>';

    /* La entrada, una vez por sesión: solo suma luz, porque este módulo llega
       con la portada ya pintada y oscurecerla sería un apagón. La clase va en <html> para que la quite
       desmontar() y para que el CSS decida qué se mueve. */
    var vista = false;
    try { vista = sessionStorage.getItem('pdNavidadVista') === '1'; sessionStorage.setItem('pdNavidadVista', '1'); } catch (e) { /* sin almacén: se repite */ }
    if (vista || quieto() || window.pageYOffset > 300) return;
    html.classList.add('nv-entrando');
    var t = setTimeout(function () { html.classList.remove('nv-entrando'); }, 2600);
    limpiezas.push(function () { clearTimeout(t); html.classList.remove('nv-entrando'); });
  }

  function indice() {
    var ind = document.getElementById('dominical-index');
    var contador = document.getElementById('index-song-counter');
    if (!ind || !contador) return;

    var caja = nodo('div', 'nv-saludo', ind, contador);
    caja.removeAttribute('aria-hidden');
    elSaludo = {
      titulo: visible('p', 'nv-saludo-titulo', caja, ''),
      cita: null, fuente: null
    };
    var linea = visible('p', 'nv-saludo-cita', caja);
    elSaludo.cita = visible('span', 'nv-saludo-texto', linea);
    elSaludo.fuente = visible('span', 'nv-saludo-fuente', linea);

    var sec = document.getElementById('sec-navidad');
    if (sec) {
      var cantos = document.querySelectorAll('#sec-navidad ~ .song-card').length;
      var a = visible('a', 'nv-enlace', caja);
      a.href = '#sec-navidad';
      a.innerHTML = '<i class="nv-ico" aria-hidden="true"><\/i><span>' + '<span class="nv-enlace-mas">Ir a los ' + (cantos ? cantos + ' ' : '') + '<\/span>cantos de Navidad' + '<\/span>';
    }

    /* El riel recorre todo el índice, también la sección Navidad. Sin
       movimiento, la estrella se queda en el rótulo «Navidad» (--nv-destino).
       El módulo 15 puede rehacer la lista; se vuelve a medir cuando cambia. */
    var guia = nodo('div', 'nv-guia', ind);
    guia.innerHTML = '<i class="nv-guia-estrella"><\/i>';
    function medir() {
      var li = document.querySelector('li.index-moment-header[data-section="sec-navidad"]');
      if (!li) { guia.style.display = 'none'; return; }
      var base = ind.getBoundingClientRect().top, ol = document.getElementById('index-list-ol');
      var r = li.getBoundingClientRect(), o = ol.getBoundingClientRect();
      guia.style.display = '';
      guia.style.top = Math.round(o.top - base) + 'px';
      guia.style.height = Math.round(o.height) + 'px';
      guia.style.setProperty('--nv-destino', Math.round(r.top + r.height / 2 - o.top) + 'px');
    }
    medir();
    if (window.ResizeObserver) {
      var ro = new ResizeObserver(medir);
      ro.observe(ind);
      limpiezas.push(function () { ro.disconnect(); });
    } else {
      window.addEventListener('resize', medir);
      limpiezas.push(function () { window.removeEventListener('resize', medir); });
    }
  }

  function seccion() {
    var sec = document.getElementById('sec-navidad');
    if (!sec) return;
    var escena = nodo('div', 'nv-belen', sec, sec.firstChild);
    escena.innerHTML = belen('nvb', true, 505, 1);
    /* Su luz va fuera de la escena: dentro, la máscara de .nv-belen tendría que
       recomponerse entera en cada fotograma. */
    nodo('div', 'nv-lucero-luz', sec, escena.nextSibling).innerHTML = '<i class="nv-brillo nv-aura"><\/i><i class="nv-brillo nv-rayos"><\/i>';
    visible('p', 'nv-lema', sec, 'Villancicos y cantos para la Misa');

    /* Belén se enciende al llegar, una vez. Sin observador, o con el
       movimiento apagado, está encendido desde el principio. */
    if (quieto() || !window.IntersectionObserver) return;
    sec.classList.add('nv-apagado');
    var io = new IntersectionObserver(function (e) {
      if (!e[0].isIntersecting) return;
      sec.classList.add('nv-encendiendo');
      sec.classList.remove('nv-apagado');
      io.disconnect();
    }, { threshold: 0.35 });
    io.observe(escena);
    limpiezas.push(function () {
      io.disconnect();
      sec.classList.remove('nv-apagado');
      sec.classList.remove('nv-encendiendo');
    });
  }

  function pie() {
    var p = document.querySelector('.ceremony.dominical .ceremony-footer');
    if (p) nodo('div', 'nv-pie', p).innerHTML = belen('nvf', false, 190, 0.56);
  }

  /* ── Luces vivas (módulo 42) ───────────────────────────────────────────────
     Encienden y apagan ventanas, hacen titilar las estrellas de la imagen y
     dan el pulso a la estrella. Se descargan solo si puede haber movimiento; si
     el visitante lo activa más tarde, entonces. */
  var guion = document.currentScript ? document.currentScript.src : '../js/modules/41-navidad-adornos.js?v=3.6.13';
  var pedidas = false;

  function luces() {
    if (!montado) return;
    if (window.PDLucesVivas) { window.PDLucesVivas.montar(); return; }
    if (pedidas || quieto()) return;
    pedidas = true;
    var s = document.createElement('script');
    s.src = guion.replace('41-navidad-adornos.js', '42-luces-vivas.js');
    s.async = true;
    s.onload = luces;
    s.onerror = function () { pedidas = false; s.parentNode.removeChild(s); };
    document.head.appendChild(s);
  }

  function vigilarMovimiento() {
    /* El ajuste del sistema no toca data-movimiento: se escucha aparte. */
    var mq = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
    if (mq && mq.addEventListener) {
      mq.addEventListener('change', luces);
      limpiezas.push(function () { mq.removeEventListener('change', luces); });
    }
    if (!window.MutationObserver) return;
    var mo = new MutationObserver(luces);
    mo.observe(html, { attributes: true, attributeFilter: ['data-movimiento'] });
    limpiezas.push(function () { mo.disconnect(); });
  }

  window.PDNavidadAdornos = {
    montar: function (estado) {
      estado = estado || { etapa: 'natividad', forzado: null };
      if (!montado) {
        montado = true;
        var piezas = [portada, indice, seccion, pie, vigilarMovimiento, luces];
        for (var i = 0; i < piezas.length; i++) {
          /* Una pieza que falle no se lleva por delante a las demás. */
          try { piezas[i](); } catch (e) { console.error('[Navidad] Adorno ' + i + ':', e); }
        }
      }
      pintarSaludo(estado);
    },
    desmontar: function () {
      var i;
      if (window.PDLucesVivas) window.PDLucesVivas.desmontar();
      for (i = 0; i < limpiezas.length; i++) limpiezas[i]();
      for (i = nodos.length - 1; i >= 0; i--) {
        if (nodos[i].parentNode) nodos[i].parentNode.removeChild(nodos[i]);
      }
      nodos = [];
      limpiezas = [];
      elSaludo = null;
      montado = false;
    }
  };

  /* El mismo dibujo, para el PDF del SetList (módulo 43). */
  window.PDNavidadAdornos.belen = belen;

  /* ── Partículas: el cielo de la página ─────────────────────────────────────
     El cielo que acompaña todo el cancionero. La mayoría de sus estrellas
     titilan, pero sin prisa (4 a 9 s, sin compás) y en pequeño: es fondo de
     lectura. En la columna del texto bajan a un tercio. Los destellos de cuatro
     puntas son pocos. Unas motas siguen bajando a 2-4 px por segundo. */
  var CIELO = {
    cantidad: { movil: 58, tablet: 90, escritorio: 150 },
    columna: { ancho: 740, borde: 110, alfa: 0.32, estrecha: 0.6 },
    colores: [
      { peso: 0.5, de: '#C9D3E6', a: '#F7EFDC' },   // plata a marfil
      { peso: 0.35, de: '#F1D08A', a: '#FBE9BC' },  // oro claro
      { peso: 0.15, de: '#8FA6D6' }                 // azul de estrella fría
    ],
    tam: [0.5, 1.2],
    orbes: { proporcion: 0 },
    velocidad: 0,
    alfa: [0.35, 0.85],
    titileo: { min: 0.65, max: 1, ciclo: [7, 12] },
    forma: [
      { forma: 'punto', peso: 0.22 },
      { forma: 'punto', peso: 0.64, tam: [0.8, 1.85], alfa: [0.65, 1], titileo: { min: 0.05, max: 1, ciclo: [4, 9], irregular: true } },
      { forma: 'punto', peso: 0.14, tam: [0.5, 1], velocidad: [2, 4], deriva: { lineal: [-1, 1], onda: 1.5, paso: 0.02 } },
      { forma: 'destello', tam: [3, 5.5], alfa: [0.5, 0.85], titileo: { min: 0, max: 1, ciclo: [5, 10], irregular: true }, cantidad: { movil: 3, tablet: 7, escritorio: 14 } }
    ]
  };

  /* Al final a propósito: si el preset fallara, los adornos ya existen. */
  if (window.PDParticulas) window.PDParticulas.registrar('navidad', CIELO);
})();
