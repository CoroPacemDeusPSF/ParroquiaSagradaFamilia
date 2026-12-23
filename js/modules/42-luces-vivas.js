/* ────────────────────────────────────────────────────────────────────────────
 * Coro Pacem Deus — Parroquia Sagrada Familia
 * ────────────────────────────────────────────────────────────────────────────
 *
 *   @file       js/modules/42-luces-vivas.js
 *   @brief      Luces vivas del tema de Navidad: las estrellas de la imagen
 *               titilan, las casas encienden y apagan sus ventanas y la
 *               estrella de la portada late
 *   @project    Cancionero Dominical
 *   @version    v3.6.13
 *
 * ────────────────────────────────────────────────────────────────────────────
 */

/* ============================================================================
   42-luces-vivas.js — Luces vivas
   ============================================================================
   Lo descarga el módulo 41, y solo si puede haber movimiento. No lleva
   <script> en dominical.html. Sin este módulo todo se ve igual, pero quieto y
   encendido.

   QUÉ MUEVE
     1. LA IMAGEN DE LA PORTADA. Las estrellas y las ventanas de una fotografía
        no tienen interruptor. Lo que hay son parches de la misma imagen con
        esa luz apagada (scripts/luces-obra.py): puesto encima, la apaga; a
        media transparencia, la atenúa. Se pintan en un lienzo (.nv-luces) que
        va justo sobre la imagen y DEBAJO del velo y del texto. Datos en
        img/liturgico/luces.json. Si la imagen de la semana no tiene luces
        declaradas, no se descarga nada más ni se crea el lienzo.
     2. LAS CASAS DIBUJADAS por el módulo 41 (.nv-v): clase nv-off y una
        transición de opacity en el CSS.
     3. LA ESTRELLA: clase nv-viva en la zona que se ve. El pulso es CSS.

   CÓMO SE COMPORTA UNA CASA
     Nada de parpadeo al azar. Cada zona tiene su ritmo y en cada suceso cambia
     UNA ventana: se mantiene encendida la mayor parte del pueblo (dos de cada
     tres, más o menos), ninguna cambia dos veces en 6 s, y a veces, al
     apagarse una, se enciende poco después la de al lado: alguien pasó de una
     habitación a otra.

   CUÁNDO SE DETIENE
     Los mismos motivos que las partículas (módulo 09, PDParticulas.estado()):
     pestaña oculta, acordes en pantalla completa y editor abierto congelan;
     «Movimiento de fondo» apagado o el ajuste del sistema lo devuelven todo a
     encendido y quieto. Además, cada zona trabaja solo mientras se ve.

   CUÁNTO CUESTA
     Lo caro es el número de dibujos por segundo. Por eso titila una parte de
     las estrellas (70 en celular, 150 en pantalla ancha) y el resto queda como
     en la imagen, y el lienzo va a 15 o 20 fotogramas: con ciclos de 3 a 7 s
     no se nota. Si aun así el equipo no da 30 fotogramas, pasa solo a modo
     ligero: 36 estrellas a 12. Medido el 22-dic-2026 con la CPU frenada 6x.

   API   window.PDLucesVivas
     montar()      repetible; busca las zonas que creó el módulo 41
     desmontar()   deja el DOM como estaba
     estado()      para pruebas
   ============================================================================ */

(function () {
  'use strict';

  var html = document.documentElement;
  var guion = document.currentScript ? document.currentScript.src : '';
  var DIR = guion ? guion.replace(/js\/modules\/[^\/]*$/, 'img/liturgico/') : '../img/liturgico/';
  var VER = (/\?v=[^&#]*/.exec(guion) || [''])[0];

  var FPS = { celular: 15, ancho: 20, ligero: 12 };
  var TITILAN = { celular: 70, ancho: 150, ligero: 36 };
  var LENTO = 34;          // ms por fotograma de media a partir de los que va justo
  var DPR_MAX = 2;
  var DESCANSO = 6000;     // ms mínimos entre dos cambios de la misma ventana
  var REVISION = 1000;     // ms entre comprobaciones de los motivos de pausa

  var montado = false;
  var zonas = [];
  var obra = null;
  var limpiezas = [];

  function ahora() { return window.performance && performance.now ? performance.now() : Date.now(); }
  function azar(a, b) { return a + Math.random() * (b - a); }

  /* ── Pausas ────────────────────────────────────────────────────────────── */

  var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

  function motivos() {
    if (window.PDParticulas) return window.PDParticulas.estado().motivos;
    var m = [];
    if (html.getAttribute('data-movimiento') === 'no') m.push('movimiento');
    if (mq && mq.matches) m.push('sistema');
    if (document.hidden) m.push('oculta');
    return m;
  }

  var corre = false;       // hay movimiento ahora mismo
  var revision = 0;

  /* Único sitio que decide qué corre. */
  function evaluar() {
    if (!montado) return;
    var m = motivos(), i;
    var quieto = m.indexOf('movimiento') !== -1 || m.indexOf('sistema') !== -1;
    corre = !m.length;
    for (i = 0; i < zonas.length; i++) {
      var z = zonas[i], viva = corre && z.visible;
      if (quieto) z.reposo();
      z.raiz.classList.toggle('nv-viva', viva);
      if (viva) z.arrancar(); else z.parar();
    }
    if (obra) obra.evaluar(quieto);
    /* Pantalla completa y editor no avisan: se mira cada segundo, y solo
       mientras se vea alguna zona. */
    var alguna = zonas.some(function (z) { return z.visible; });
    clearTimeout(revision);
    revision = (alguna && !quieto && !document.hidden) ? setTimeout(evaluar, REVISION) : 0;
  }

  /* ── Una zona con casas ────────────────────────────────────────────────── */

  /* ventanas: [{ x, y, on, cambio, poner(on) }], con x, y en px dentro de la
     zona. ritmo: [min, max] en ms entre sucesos. */
  function Zona(raiz, ritmo) {
    var z = {
      raiz: raiz, visible: false, ventanas: [], ritmo: ritmo,
      medir: function () {}
    };
    var reloj = 0, paso = 0, animada = false;

    function cambiar(v, on) {
      v.on = on;
      v.cambio = ahora();
      v.poner(on);
    }

    function elegir(lista) { return lista[Math.floor(Math.random() * lista.length)]; }

    /* Al apagarse una, a veces se enciende la vecina. */
    function pasarAlLado(v) {
      var cerca = null, d = 90 * 90;
      z.ventanas.forEach(function (o) {
        if (o === v || o.on || !o.seVe || ahora() - o.cambio <= DESCANSO) return;
        var q = (o.x - v.x) * (o.x - v.x) + (o.y - v.y) * (o.y - v.y);
        if (q < d) { d = q; cerca = o; }
      });
      if (!cerca) return;
      clearTimeout(paso);
      paso = setTimeout(function () { if (!cerca.on) cambiar(cerca, true); }, azar(500, 1300));
    }

    function suceso() {
      reloj = setTimeout(suceso, azar(z.ritmo[0], z.ritmo[1]));
      var t = ahora();
      var ven = z.ventanas.filter(function (v) { return v.seVe; });
      if (!ven.length) return;
      var encendidas = ven.filter(function (v) { return v.on; });
      var apagar = encendidas.length / ven.length > azar(0.52, 0.8);
      var libres = ven.filter(function (v) { return v.on === apagar && t - v.cambio > DESCANSO; });
      if (!libres.length) return;
      var v = elegir(libres);
      cambiar(v, !apagar);
      if (apagar && Math.random() < 0.35) pasarAlLado(v);
    }

    z.arrancar = function () {
      if (animada) return;
      animada = true;
      z.sembrar();
      z.medir();
      reloj = setTimeout(suceso, azar(300, z.ritmo[1]));
    };
    z.parar = function () {
      animada = false;
      clearTimeout(reloj);
      clearTimeout(paso);
    };
    /* Todo encendido, como lo dibuja la página. */
    z.reposo = function () {
      z.ventanas.forEach(function (v) { if (!v.on) cambiar(v, true); v.cambio = -1e9; });
      z.sembrada = false;
    };
    /* La primera vez que se ve, una parte del pueblo ya duerme. */
    z.sembrar = function () {
      if (z.sembrada || !z.ventanas.length) return;
      z.sembrada = true;
      z.ventanas.forEach(function (v) { if (Math.random() < 0.3) { v.on = false; v.poner(false); } });
    };
    return z;
  }

  /* Las casas que dibuja el módulo 41. */
  function zonaDibujada(raiz, ritmo) {
    var z = Zona(raiz, ritmo);
    var nodos = raiz.querySelectorAll('.nv-v');
    Array.prototype.forEach.call(nodos, function (n) {
      z.ventanas.push({
        n: n, x: 0, y: 0, on: true, cambio: -1e9, seVe: true,
        poner: function (on) { n.classList.toggle('nv-off', !on); }
      });
    });
    /* El dibujo se recorta a los lados (slice): en un celular solo se ve el
       tercio central. Sin esto, casi todos los sucesos caerían fuera. */
    z.medir = function () {
      var b = raiz.getBoundingClientRect(), ancho = html.clientWidth;
      z.ventanas.forEach(function (v) {
        var r = v.n.getBoundingClientRect();
        v.x = r.left - b.left;
        v.y = r.top - b.top;
        v.seVe = r.right > 0 && r.left < ancho && v.y > 0 && v.y < b.height * 0.86;
      });
    };
    return z;
  }

  /* ── La imagen de la portada ───────────────────────────────────────────── */

  /* Dibujos que se repiten: el halo de una estrella y su destello en cruz. */
  function sello(lado, pinta) {
    var c = document.createElement('canvas');
    c.width = c.height = lado;
    var x = c.getContext('2d');
    x.translate(lado / 2, lado / 2);
    pinta(x, lado / 2);
    return c;
  }

  function halo(x, r) {
    var g = x.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.16, 'rgba(226,236,255,.8)');
    g.addColorStop(0.42, 'rgba(170,198,255,.2)');
    g.addColorStop(1, 'rgba(150,185,255,0)');
    x.fillStyle = g;
    x.fillRect(-r, -r, 2 * r, 2 * r);
  }

  function cruz(x, r) {
    [0, 1].forEach(function (i) {
      x.save();
      x.rotate(i * Math.PI / 2);
      var g = x.createLinearGradient(-r, 0, r, 0);
      g.addColorStop(0, 'rgba(190,212,255,0)');
      g.addColorStop(0.5, 'rgba(255,255,255,1)');
      g.addColorStop(1, 'rgba(190,212,255,0)');
      x.fillStyle = g;
      x.beginPath();
      x.moveTo(-r, 0);
      x.quadraticCurveTo(0, -r * 0.055, r, 0);
      x.quadraticCurveTo(0, r * 0.055, -r, 0);
      x.fill();
      x.restore();
    });
  }

  function Obra(capa, portada) {
    var o = {};
    var datos = null;          // luces.json completo
    var actual = '';           // 'FECHA-variante' que se está viendo
    var D = null, hoja = null; // luces y parches de esa imagen
    var lienzo = null, ctx = null;
    var estrellas = [], llamas = [];
    var z = Zona(portada, [700, 2100]);
    var raf = 0, ultimo = 0, reloj = 0, entrada = 0, quieto = false;
    var escala = 1, dx = 0, dy = 0, dpr = 1;
    var sHalo = null, sCruz = null, fallo = false;
    var modo = 'ancho', cupo = 0, ligero = false, media = 16, muestras = 0, previo = 0;

    o.zona = z;

    /* Qué imagen se ve de verdad: se lee de donde la pone el módulo 36, no se
       vuelve a calcular la fecha. */
    function visible() {
      if (!portada.classList.contains('lit-bg-ready')) return '';
      var u = getComputedStyle(portada).getPropertyValue('--lit-bg-image');
      var m = /\/(\d{4}-\d\d-\d\d)-(desktop|mobile)\.webp/.exec(u);
      return m ? m[1] + '-' + m[2] : '';
    }

    function cargar() {
      if (fallo) return;
      if (!datos) {
        if (datos === null) {
          datos = false;       // pedido
          fetch(DIR + 'luces.json' + VER).then(function (r) {
            if (!r.ok) throw new Error('HTTP ' + r.status);
            return r.json();
          }).then(function (j) { datos = j; if (montado) cargar(); })
            .catch(function (e) { fallo = true; console.warn('[Luces] Sin luces.json:', e.message); });
        }
        return;
      }
      var cual = visible();
      if (cual === actual) return;
      actual = cual;
      quitar();
      var k = cual.slice(0, 10), v = cual.slice(11);
      if (!cual || !datos[k] || !datos[k][v]) return;
      var img = new Image();
      img.onload = function () {
        if (!montado || actual !== cual || hoja) return;
        D = datos[k][v];
        hoja = img;
        poner();
      };
      img.src = DIR + 'luces/' + cual + '.webp' + VER;
    }

    function quitar() {
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      z.parar();
      z.ventanas = [];
      z.sembrada = false;
      estrellas = [];
      llamas = [];
      D = hoja = null;
      if (lienzo && lienzo.parentNode) lienzo.parentNode.removeChild(lienzo);
      lienzo = ctx = null;
    }

    function poner() {
      lienzo = document.createElement('canvas');
      lienzo.className = 'nv-luces';
      lienzo.setAttribute('aria-hidden', 'true');
      capa.insertBefore(lienzo, capa.firstChild);
      ctx = lienzo.getContext('2d');
      if (!sHalo) { sHalo = sello(64, halo); sCruz = sello(128, cruz); }

      D.estrellas.forEach(function (e) {
        var f = e[6];
        estrellas.push({
          e: e, f: f, x: e[0] + e[7], y: e[1] + e[8],
          /* La grande no se apaga: respira. */
          prof: f > 0.98 ? 0.42 : azar(0.5, 0.96),
          w1: 2 * Math.PI / (f > 0.98 ? 5.2 : azar(2.8, 6.8)), w2: 2 * Math.PI / azar(1.3, 2.6),
          a: azar(0, 6.28), b: azar(0, 6.28),
          /* Quién titila si no pueden todas: las grandes primero, y entre las
             demás, a suertes. */
          turno: f > 0.6 ? f + 1 : Math.random()
        });
      });
      estrellas.sort(function (a, b) { return b.turno - a.turno; });
      D.llamas.forEach(function (e) { llamas.push({ e: e, a: azar(0, 6.28) }); });
      D.ventanas.forEach(function (e) {
        var v = {
          e: e, x: e[0] + e[2] / 2, y: e[1] + e[3] / 2, on: true, cambio: -1e9, seVe: true,
          nivel: 1, meta: 1, w: azar(0.5, 1.1), a: azar(0, 6.28),
          poner: function (on) { v.meta = on ? 1 : 0; }
        };
        z.ventanas.push(v);
      });
      entrada = 0;
      z.sembrar();
      medir();
      evaluar();
    }

    /* La cuenta de background-size: cover, leyendo del propio CSS dónde está
       anclada la imagen (cambia entre escritorio y celular). */
    function medir() {
      if (!D) return;
      var W = capa.clientWidth, H = capa.clientHeight;
      if (!W || !H) return;
      var mw = D.medida[0], mh = D.medida[1];
      var pos = getComputedStyle(portada, '::before').backgroundPosition.split(' ');
      escala = Math.max(W / mw, H / mh);
      var ox = (W - mw * escala) * (parseFloat(pos[0]) || 0) / 100;
      var oy = (H - mh * escala) * (parseFloat(pos[1]) || 0) / 100;
      /* El lienzo cubre solo la zona de las luces, con aire para los halos, y
         solo lo que cae dentro de la portada. */
      var aire = 26 * escala, c = D.caja;
      var x0 = Math.max(0, Math.floor(ox + c[0] * escala - aire)), y0 = Math.max(0, Math.floor(oy + c[1] * escala - aire));
      var x1 = Math.min(W, Math.ceil(ox + (c[0] + c[2]) * escala + aire)), y1 = Math.min(H, Math.ceil(oy + (c[1] + c[3]) * escala + aire));
      var w = Math.max(0, x1 - x0), h = Math.max(0, y1 - y0);
      dpr = Math.min(window.devicePixelRatio || 1, DPR_MAX);
      lienzo.style.cssText = 'left:' + x0 + 'px;top:' + y0 + 'px;width:' + w + 'px;height:' + h + 'px';
      lienzo.width = Math.round(w * dpr);
      lienzo.height = Math.round(h * dpr);
      dx = ox - x0;
      dy = oy - y0;
      z.ventanas.concat(estrellas).forEach(function (v) {
        var px = v.x * escala + ox, py = v.y * escala + oy;
        v.seVe = px > -8 && px < W + 8 && py > -8 && py < H + 8;
      });
      modo = ligero ? 'ligero' : (W <= 600 ? 'celular' : 'ancho');
      pintar();              // cambiar la medida borra el lienzo
    }
    z.medir = function () {};

    function parche(e, alfa) {
      if (alfa < 0.01) return;
      ctx.globalAlpha = alfa > 1 ? 1 : alfa;
      ctx.drawImage(hoja, e[4], e[5], e[2], e[3], e[0], e[1], e[2], e[3]);
    }

    function pintar() {
      if (!ctx || !lienzo.width) return;
      var i, k = escala * dpr;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, lienzo.width, lienzo.height);
      if (quieto) return;
      ctx.setTransform(k, 0, 0, k, dx * dpr, dy * dpr);

      for (i = 0; i < llamas.length; i++) {
        /* Un fuego tiembla deprisa pero poco: tres ondas sin compás común. */
        var a = llamas[i].a, t = reloj;
        parche(llamas[i].e, entrada * (0.4 + 0.24 * Math.sin(t * 5.1 + a) + 0.18 * Math.sin(t * 8.7 + 2 * a) + 0.18 * Math.sin(t * 1.9)));
      }

      for (i = 0; i < z.ventanas.length; i++) {
        var v = z.ventanas[i];
        if (!v.seVe) continue;
        /* Al encenderse, la mecha duda un instante; encendida, respira apenas. */
        var n = v.nivel;
        if (v.meta && n < 1) n *= 0.78 + 0.22 * Math.sin(n * 20);
        n -= 0.1 * v.nivel * (0.5 + 0.5 * Math.sin(reloj * v.w * 2 + v.a));
        parche(v.e, entrada * (1 - n));
      }

      /* Si toca que titilen menos, se van retirando de una en una: todas a la
         vez perderían su destello de golpe. */
      cupo = cupo > TITILAN[modo] ? cupo - 1 : TITILAN[modo];
      for (i = 0, k = cupo; i < estrellas.length && k > 0; i++) {
        var s = estrellas[i];
        if (!s.seVe) continue;
        k--;
        var u = 0.5 + 0.5 * (0.64 * Math.sin(reloj * s.w1 + s.a) + 0.36 * Math.sin(reloj * s.w2 + s.b));
        parche(s.e, entrada * s.prof * (1 - u));
        if (u < 0.62) continue;
        /* En lo alto de su ciclo suelta luz: halo, y cruz en las mayores. */
        var g = (u - 0.62) / 0.38;
        g = g * g * entrada;
        var r = 3.2 + 9 * s.f * s.f;
        ctx.globalAlpha = Math.min(1, g * (0.4 + 0.6 * s.f));
        ctx.drawImage(sHalo, s.x - r, s.y - r, 2 * r, 2 * r);
        if (s.f > 0.68) {
          r = (s.f > 0.98 ? 26 : 12.5 * s.f) * (0.7 + 0.3 * g);
          ctx.globalAlpha = g * (s.f > 0.98 ? 0.8 : 0.6);
          ctx.drawImage(sCruz, s.x - r, s.y - r, 2 * r, 2 * r);
        }
      }
      ctx.globalAlpha = 1;
    }

    function cuadro(t) {
      raf = requestAnimationFrame(cuadro);
      /* Media móvil de lo que tarda la página en dar un fotograma. Las pausas
         largas (volver a la pestaña) no cuentan. */
      if (previo && t - previo < 250) {
        media += (t - previo - media) * 0.03;
        if (!ligero && ++muestras > 90 && media > LENTO) { ligero = true; modo = 'ligero'; }
      }
      previo = t;
      if (ultimo && t - ultimo < 1000 / FPS[modo] - 2) return;
      var dt = ultimo ? Math.min(100, t - ultimo) / 1000 : 0;
      ultimo = t;
      reloj += dt;
      if (entrada < 1) entrada = Math.min(1, entrada + dt / 1.6);
      z.ventanas.forEach(function (v) {
        if (v.nivel < v.meta) v.nivel = Math.min(1, v.nivel + dt / 0.7);
        else if (v.nivel > v.meta) v.nivel = Math.max(0, v.nivel - dt / 0.35);
      });
      pintar();
    }

    o.evaluar = function (q) {
      quieto = q;
      if (!D) return;
      var debe = corre && z.visible;
      if (debe && !raf) { ultimo = previo = 0; z.sembrar(); raf = requestAnimationFrame(cuadro); }
      if (!debe && raf) { cancelAnimationFrame(raf); raf = 0; }
      if (q) {
        z.ventanas.forEach(function (v) { v.nivel = v.meta = 1; });
        entrada = 0;
        pintar();
      }
    };

    var espera = 0;
    function remedir() { cancelAnimationFrame(espera); espera = requestAnimationFrame(medir); }
    if (window.ResizeObserver) {
      var ro = new ResizeObserver(remedir);
      ro.observe(capa);
      limpiezas.push(function () { ro.disconnect(); });
    } else {
      window.addEventListener('resize', remedir);
      limpiezas.push(function () { window.removeEventListener('resize', remedir); });
    }
    /* El módulo 36 cambia la imagen al girar el aparato y al llegar tarde. */
    if (window.MutationObserver) {
      var mo = new MutationObserver(cargar);
      mo.observe(portada, { attributes: true, attributeFilter: ['style', 'class', 'data-lit-variant'] });
      limpiezas.push(function () { mo.disconnect(); });
    }
    limpiezas.push(function () { cancelAnimationFrame(espera); quitar(); });

    o.cargar = cargar;
    o.estado = function () {
      return { imagen: actual, modo: modo, media: Math.round(media), lienzo: lienzo ? [lienzo.width, lienzo.height] : null, bucle: !!raf,
               estrellas: estrellas.length, ventanas: z.ventanas.length, llamas: llamas.length,
               encendidas: z.ventanas.filter(function (v) { return v.on; }).length };
    };
    return o;
  }

  /* ── Montaje ───────────────────────────────────────────────────────────── */

  function vigilar(z) {
    if (!window.IntersectionObserver) { z.visible = true; return; }
    var io = new IntersectionObserver(function (e) {
      z.visible = e[e.length - 1].isIntersecting;
      evaluar();
    });
    io.observe(z.raiz);
    limpiezas.push(function () { io.disconnect(); });
  }

  function montar() {
    if (montado) return;
    montado = true;
    var capa = document.querySelector('.nv-portada');
    var portada = capa && capa.parentNode;
    var horizonte = document.querySelector('.nv-horizonte');
    var sec = document.getElementById('sec-navidad');
    var pie = document.querySelector('.nv-pie');

    if (capa) {
      obra = Obra(capa, portada);
      zonas.push(obra.zona);
    }
    if (horizonte) zonas.push(zonaDibujada(horizonte, [350, 1050]));
    if (sec && sec.querySelector('.nv-belen')) zonas.push(zonaDibujada(sec, [260, 850]));
    if (pie) zonas.push(zonaDibujada(pie, [350, 1050]));
    zonas.forEach(function (z) {
      if (!obra || z !== obra.zona) z.sembrar();
      vigilar(z);
    });

    if (window.MutationObserver) {
      var mo = new MutationObserver(evaluar);
      mo.observe(html, { attributes: true, attributeFilter: ['data-movimiento'] });
      limpiezas.push(function () { mo.disconnect(); });
    }
    /* Al girar el aparato cambian las casas que se ven. */
    var tMedir = 0;
    function remedirCasas() {
      clearTimeout(tMedir);
      tMedir = setTimeout(function () { zonas.forEach(function (z) { if (z.visible) z.medir(); }); }, 250);
    }
    window.addEventListener('resize', remedirCasas);
    limpiezas.push(function () { clearTimeout(tMedir); window.removeEventListener('resize', remedirCasas); });
    document.addEventListener('visibilitychange', evaluar);
    limpiezas.push(function () { document.removeEventListener('visibilitychange', evaluar); });
    if (mq && mq.addEventListener) {
      mq.addEventListener('change', evaluar);
      limpiezas.push(function () { mq.removeEventListener('change', evaluar); });
    }
    if (obra) obra.cargar();
    evaluar();
  }

  function desmontar() {
    if (!montado) return;
    montado = false;
    corre = false;
    clearTimeout(revision);
    zonas.forEach(function (z) { z.parar(); z.reposo(); z.raiz.classList.remove('nv-viva'); });
    limpiezas.forEach(function (f) { f(); });
    limpiezas = [];
    zonas = [];
    obra = null;
  }

  window.PDLucesVivas = {
    montar: montar,
    desmontar: desmontar,
    estado: function () {
      return {
        montado: montado, corre: corre, motivos: motivos(),
        zonas: zonas.map(function (z) {
          return { raiz: z.raiz.className || z.raiz.id, visible: z.visible, ventanas: z.ventanas.length,
                   seVen: z.ventanas.filter(function (v) { return v.seVe; }).length,
                   encendidas: z.ventanas.filter(function (v) { return v.on; }).length };
        }),
        obra: obra ? obra.estado() : null
      };
    }
  };
})();
