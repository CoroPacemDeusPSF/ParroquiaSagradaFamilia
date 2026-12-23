/* ────────────────────────────────────────────────────────────────────────────
 * Coro Pacem Deus — Parroquia Sagrada Familia
 * ────────────────────────────────────────────────────────────────────────────
 *
 *   @file       js/modules/09-particles-fireflies.js
 *   @brief      Motor de partículas del fondo (canvas) y preset de siempre:
 *               las luciérnagas doradas
 *   @author     Renzo Núñez Berdejo
 *   @project    Cancionero Dominical
 *   @version    v3.6.13
 *
 * ────────────────────────────────────────────────────────────────────────────
 */

/* ============================================================================
   09-particles-fireflies.js — Partículas de fondo
   ============================================================================
   Un solo lienzo (#pd-dominical-canvas: fijo, z-index 0, opacity .6, sin
   toques; estilos en pages/dominical.css) y varios PRESETS. Fuera de temporada
   se ve el preset 'base', que son las luciérnagas de siempre. Un tema de
   temporada registra el suyo y lo pide por su nombre: SUSTITUYE a las
   luciérnagas, nunca se suma otro lienzo.

   ── API: window.PDParticulas ──────────────────────────────────────────────
     registrar(nombre, preset)  da de alta (o reemplaza) un preset
     tema(nombre | null)        cambia de preset; null vuelve a 'base'. Si el
                                nombre aún no está registrado se ve 'base'
                                hasta que se registre, y entonces entra solo
     pausar(motivo)             detiene el bucle; el último fotograma queda
     reanudar(motivo)           quita ESE motivo; arranca si no queda ninguno
     estado()                   { tema, preset, bucle, quieto, motivos,
                                  particulas, fotogramas, ancho, alto, dpr }

   ── ESQUEMA DE UN PRESET (todo es opcional; lo que falte sale de 'base') ──
     Unidades: px de CSS, segundos. `tam` es siempre RADIO, no diámetro.
     Los pares [min, max] se sortean por partícula; un número suelto vale por
     los dos. Lo que esté mal escrito se corrige o se sustituye (colores,
     formas y cantidades, con aviso en la consola): un preset con errores
     nunca deja la página sin fondo ni sin adornos.

     {
       cantidad:  { movil: 45, tablet: 45, escritorio: 45 },
                    // hasta 480 px, hasta 1024 px y más de 1024 px de ancho.
                    // Si falta un ancho, toma el del vecino declarado. Un
                    // número suelto vale para los tres. Tope absoluto: 160.
                    // Son puntos quietos lo barato; las que se mueven y las
                    // grandes, mejor no pasar de 60.
       columna:   { ancho: 740, borde: 110, alfa: 0.32, estrecha: 0.6 },
                    // atenúa lo que cae en la columna de lectura, centrada:
                    // `alfa` dentro de `ancho` px, y transición en `borde` px a
                    // cada lado. Si la ventana no da para márgenes, `estrecha`
                    // en toda ella. Sin `columna`, nada se atenúa.
       colores:   [ { peso: 0.5, de: [200,170,40], a: [240,220,80] }, … ],
                    // [r,g,b] o '#rrggbb'. peso relativo; `a` es opcional: si
                    // está, el color sale de un punto al azar entre `de` y
                    // `a`, canal por canal.
       tam:       [0.8, 3.3],
       orbes:     { proporcion: 0.1, tam: [10, 25], alfa: [0.03, 0.11] },
                    // halos grandes y tenues; proporcion 0 = sin orbes.
       velocidad: [-15, -3],
                    // vertical, px/s CON SIGNO: negativo sube, positivo baja.
       deriva:    { lineal: [-4.5, 4.5], onda: 12, paso: 0.004 },
                    // lineal: empuje lateral constante, px/s. onda: vaivén
                    // máximo, px/s. paso: radianes de vaivén por px vertical
                    // recorrido (0.004 = una onda cada ~1570 px).
                    // Con velocidad casi 0 (menos de 1 px/s) no hay recorrido:
                    // el vaivén va por tiempo, una ida y vuelta cada 12 s.
                    // ESTRELLAS QUIETAS: velocidad: 0. Sin `deriva` declarada
                    // no se mueven nada; solo titilan.
       alfa:     [0.15, 0.55],
                    // se multiplica por el opacity .6 que ya tiene el lienzo.
       titileo:   { min: 0.2, max: 1, ciclo: 7.85 },
                    // el alfa oscila entre alfa*min y alfa*max cada `ciclo`
                    // segundos. null = sin titileo. Nunca por debajo de 1 s.
                    // `ciclo` puede ser un par [min, max]: cada partícula
                    // sortea el suyo. Con `irregular: true` la onda deja de ser
                    // pareja: hay destellos largos y cortos, como los de una
                    // estrella de verdad.
       forma:     'punto'
                    // 'punto'     disco (por defecto)
                    // 'destello'  estrella de cuatro puntas
                    // function (ctx, tam, color) { … }
                    //             dibuja UNA vez, centrada en (0,0), con radio
                    //             `tam`; `color` es 'rgb(r,g,b)'. No pasarse
                    //             de 1.25 * tam: lo que sobresalga se corta.
                    // o una mezcla:
                    //   [ { forma: 'punto' },
                    //     { forma: 'destello', tam: [4, 6], velocidad: 0,
                    //       alfa: [0.3, 0.5],
                    //       cantidad: { movil: 3, escritorio: 5 } } ]
                    // Cada elemento puede llevar los suyos de: tam, velocidad,
                    // deriva, alfa, titileo y colores; lo que no diga, lo toma
                    // del preset. Reparto: con `cantidad` salen exactamente
                    // esas, DENTRO de la cantidad total del preset; el resto
                    // se sortea por `peso` entre los que no la llevan. Los
                    // orbes salen de ese resto y usan los valores del preset.
     }

   ── TÉCNICA ───────────────────────────────────────────────────────────────
     - Cada combinación de color, tamaño (6 escalones) y forma se dibuja una
       sola vez en un lienzo aparte y luego se copia con drawImage. Ni
       degradados ni sombras por fotograma.
     - Avanza por TIEMPO transcurrido, no por fotograma: hasta v3.6.11 una
       pantalla de 120 Hz movía las luciérnagas al doble de velocidad. Los
       valores de 'base' son los de entonces a 60 Hz. Salto máximo, 100 ms.
     - 30 fotogramas por segundo. Resolución limitada a 1.5x.
     - Resize: en pantallas táctiles el lienzo mide desde el principio el alto
       MAYOR de la ventana (100lvh, con la barra del navegador escondida), así
       que la barra puede aparecer y desaparecer sin redimensionar nada ni
       dejar una franja vacía abajo. Si el navegador no conoce lvh, el lienzo
       crece la primera vez que hace falta y ya no encoge. Los demás cambios
       se aplican con retardo y conservan las partículas.

   ── CUÁNDO SE DETIENE ─────────────────────────────────────────────────────
     'oculta'            la pestaña no se ve
     'pantalla-completa' acordes en pantalla completa
     'editor'            editor de acordes o de letras abierto
     'movimiento'        <html data-movimiento="no">: lo apagó el visitante
     'sistema'           el sistema pide reducir el movimiento
     y cualquier motivo que se pase a pausar().
     Con los dos últimos de la lista se pinta UN fotograma quieto y el bucle
     se detiene del todo. Pantalla completa y editor se comprueban una vez por
     segundo, sin observadores de subárbol.

   ORDEN DE CARGA: antes que el 21 y que el 40. Por eso al arrancar solo mira
   data-tiempo de <html> (lo pone el script del <head>); el módulo 40 llama
   después a tema().
   ============================================================================ */

(function () {
  'use strict';

  var canvas = document.getElementById('pd-dominical-canvas');
  if (!canvas || !canvas.getContext) return;
  var ctx = canvas.getContext('2d');
  var html = document.documentElement;

  var FPS = 30;
  var SALTO_MAX = 100;     // ms
  var DPR_MAX = 1.5;
  var TOPE = 160;          // partículas
  var ESCALONES = 6;       // tamaños distintos por rango
  var VARIANTES = 4;       // colores sorteados por entrada con `de` y `a`
  var REVISION = 1000;     // ms entre comprobaciones del DOM
  var FUNDIDO = 0.8;       // s de entrada al cambiar de tema
  var RADIO_MIN = 0.2, RADIO_MAX = 200;   // px
  var VAIVEN_QUIETA = 2 * Math.PI / 12;   // rad/s, para velocidad casi 0

  /* ── Presets ───────────────────────────────────────────────────────────── */

  /* Luciérnagas de siempre. Conversión desde los valores por fotograma de
     v3.2.46 a 60 Hz: subida 0.05–0.25 px → 3–15 px/s; deriva ±0.075 px →
     ±4.5 px/s; vaivén 0.2 px → 12 px/s; pulso 0.0008 rad/ms → 7.85 s. */
  var BASE = {
    cantidad: { movil: 45, tablet: 45, escritorio: 45 },
    colores: [
      { peso: 0.5, de: [200, 170, 40],  a: [240, 220, 80] },   // dorado cálido
      { peso: 0.3, de: [120, 180, 80],  a: [160, 220, 110] },  // verde suave
      { peso: 0.2, de: [200, 220, 180], a: [230, 240, 210] }   // blanco verdoso
    ],
    tam: [0.8, 3.3],
    orbes: { proporcion: 0.1, tam: [10, 25], alfa: [0.03, 0.11] },
    velocidad: [-15, -3],
    deriva: { lineal: [-4.5, 4.5], onda: 12, paso: 0.004 },
    alfa: [0.15, 0.55],
    titileo: { min: 0.2, max: 1, ciclo: 7.85 },
    forma: 'punto'
  };

  var presets = {};
  var deseado = null;      // nombre pedido con tema(), exista o no
  var activo = null;       // nombre del preset que se está viendo
  var P = null;            // ese preset, ya normalizado

  function azar(r) { return r[0] + Math.random() * (r[1] - r[0]); }

  function esNumero(v) { return typeof v === 'number' && isFinite(v); }
  function numero(v, defecto) { return esNumero(v) ? v : defecto; }
  function esLista(v) { return Object.prototype.toString.call(v) === '[object Array]'; }

  function par(v, defecto) {
    if (esNumero(v)) return [v, v];
    return (v && v.length === 2 && esNumero(v[0]) && esNumero(v[1])) ? [v[0], v[1]] : defecto;
  }

  /* Un radio negativo o cero haría fallar a arc() y a drawImage(). */
  function radio(v, defecto) {
    return par(v, defecto).map(function (r) { return Math.min(RADIO_MAX, Math.max(RADIO_MIN, r)); });
  }

  /* [r,g,b] o '#rgb' / '#rrggbb'. Devuelve null si no es un color. */
  function color(v) {
    if (esLista(v)) return (v.length >= 3 && esNumero(v[0]) && esNumero(v[1]) && esNumero(v[2])) ? v : null;
    var m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(v);
    if (!m) return null;
    var h = m[1].length === 3 ? m[1].replace(/./g, '$&$&') : m[1];
    return [0, 2, 4].map(function (i) { return parseInt(h.substr(i, 2), 16); });
  }

  function porPeso(lista) {
    var total = 0, i;
    for (i = 0; i < lista.length; i++) total += lista[i].peso;
    var x = Math.random() * total;
    for (i = 0; i < lista.length; i++) { x -= lista[i].peso; if (x < 0) return lista[i]; }
    return lista[lista.length - 1];
  }

  function peso(v) { return (esNumero(v) && v >= 0) ? v : 1; }

  function aviso(nombre, texto) { console.error('[Partículas] Preset "' + nombre + '": ' + texto); }

  /* Cantidad por ancho, sin huecos: el ancho que falte toma el del vecino.
     null si no hay ningún número utilizable. */
  function porAncho(c) {
    if (esNumero(c)) return { movil: c, tablet: c, escritorio: c };
    c = c || {};
    function primero() {
      for (var i = 0; i < arguments.length; i++) if (esNumero(c[arguments[i]])) return c[arguments[i]];
      return null;
    }
    var r = {
      movil: primero('movil', 'tablet', 'escritorio'),
      tablet: primero('tablet', 'movil', 'escritorio'),
      escritorio: primero('escritorio', 'tablet', 'movil')
    };
    return r.movil === null ? null : r;
  }

  /* Deja los colores ya sorteados. null si ninguno sirve. */
  function paleta(cols, nombre) {
    var r = [];
    (esLista(cols) ? cols : [cols]).forEach(function (c) {
      var de = c && color(c.de), a = c && color(c.a);
      if (!de) { aviso(nombre, 'color descartado, `de` no es [r,g,b] ni "#rrggbb": ' + JSON.stringify(c)); return; }
      if (c.a && !a) aviso(nombre, 'se ignora un `a` que no es un color: ' + JSON.stringify(c.a));
      var tonos = [];
      for (var j = 0; j < (a ? VARIANTES : 1); j++) {
        tonos.push('rgb(' + [0, 1, 2].map(function (k) {
          return Math.round(a ? azar([de[k], a[k]]) : de[k]);
        }).join(',') + ')');
      }
      r.push({ peso: peso(c.peso), tonos: tonos });
    });
    return r.length ? r : null;
  }

  /* Lo que un elemento de `forma` puede cambiar. `p` es lo escrito y `m` de
     dónde sale lo que falta: el preset, o 'base' ya normalizado. */
  function aspecto(p, m, nombre) {
    var r = {}, d = p.deriva, t = p.titileo;
    r.colores = (p.colores && paleta(p.colores, nombre)) || m.colores;
    r.tam = p.tam === undefined ? m.tam : radio(p.tam, m.tam);
    r.alfa = par(p.alfa, m.alfa);
    r.velocidad = par(p.velocidad, m.velocidad);
    /* Quien pide velocidad 0 y no habla de la deriva quiere algo quieto. */
    if (d === undefined && p.velocidad !== undefined && !r.velocidad[0] && !r.velocidad[1]) d = null;
    r.deriva = d === undefined ? m.deriva : {
      lineal: par(d && d.lineal, [0, 0]),
      onda: numero(d && d.onda, 0),
      paso: numero(d && d.paso, 0.004)
    };
    if (t === undefined) r.titileo = m.titileo;
    else if (!t) r.titileo = null;
    else {
      var min = numero(t.min, 0.2), max = numero(t.max, 1);
      r.titileo = { medio: (min + max) / 2, vaiven: (max - min) / 2,
                    ciclo: par(t.ciclo, [7.85, 7.85]).map(function (c) { return Math.max(1, c); }),
                    irregular: !!t.irregular };
    }
    return r;
  }

  /* Completa lo que falte con los valores de 'base', para que un preset pueda
     declarar solo lo que cambia. Nada de lo que devuelve puede hacer fallar al
     dibujo: lo inservible se avisa y se sustituye. */
  function normalizar(p, nombre) {
    p = p || {};
    var n = aspecto(p, presets.base || {}, nombre);
    n.cantidad = porAncho(p.cantidad);
    if (!n.cantidad) {
      if (p.cantidad) aviso(nombre, '`cantidad` sin ningún número; va la de "base"');
      n.cantidad = BASE.cantidad;
    }

    /* Los orbes son un grupo más: el aspecto del preset, con su tamaño y alfa. */
    var o = p.orbes === undefined ? BASE.orbes : (p.orbes || {});
    n.proporcion = numero(o.proporcion, 0);
    n.orbe = aspecto({ tam: radio(o.tam, BASE.orbes.tam), alfa: par(o.alfa, BASE.orbes.alfa) }, n, nombre);
    n.orbe.id = 'o';
    n.orbe.forma = 'orbe';

    n.fijas = [];          // grupos con cantidad propia
    n.sueltas = [];        // grupos que se sortean por peso
    (esLista(p.forma) ? p.forma : [{ forma: p.forma }]).forEach(function (x, i) {
      if (!x) { aviso(nombre, 'elemento vacío en `forma`; se ignora'); return; }
      if (typeof x !== 'object') x = { forma: x };
      var g = aspecto(x, n, nombre);
      g.id = i;
      g.peso = peso(x.peso);
      g.forma = x.forma || 'punto';
      if (typeof g.forma !== 'function' && g.forma !== 'punto' && g.forma !== 'destello') {
        aviso(nombre, 'forma desconocida, va "punto": ' + JSON.stringify(x.forma));
        g.forma = 'punto';
      }
      g.cantidad = porAncho(x.cantidad);
      (g.cantidad ? n.fijas : n.sueltas).push(g);
    });
    if (!n.fijas.length && !n.sueltas.length) {
      var s = aspecto({}, n, nombre);
      s.id = 0; s.peso = 1; s.forma = 'punto'; s.cantidad = null;
      n.sueltas.push(s);
    }
    var k = p.columna;
    n.columna = k ? { medio: Math.max(0, numero(k.ancho, 740)) / 2, borde: Math.max(1, numero(k.borde, 100)),
                      alfa: numero(k.alfa, 0.35), estrecha: numero(k.estrecha, 1) } : null;
    n.sprites = {};
    return n;
  }

  /* ── Sprites ───────────────────────────────────────────────────────────── */

  var dpr = 1;

  function pintarOrbe(c, tam, color) {
    var g = c.createRadialGradient(0, 0, 0, 0, 0, tam);
    var hueco = color.replace('rgb(', 'rgba(').replace(')', ',');
    g.addColorStop(0, hueco + '1)');
    g.addColorStop(0.4, hueco + '0.3)');
    g.addColorStop(1, hueco + '0)');
    c.fillStyle = g;
    c.beginPath(); c.arc(0, 0, tam, 0, Math.PI * 2); c.fill();
  }

  function pintarPunto(c, tam, color) {
    c.fillStyle = color;
    c.beginPath(); c.arc(0, 0, tam, 0, Math.PI * 2); c.fill();
  }

  function pintarDestello(c, tam, color) {
    var q = tam * 0.1;     // cintura de la estrella
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(0, -tam);
    c.quadraticCurveTo(q, -q, tam, 0);
    c.quadraticCurveTo(q, q, 0, tam);
    c.quadraticCurveTo(-q, q, -tam, 0);
    c.quadraticCurveTo(-q, -q, 0, -tam);
    c.fill();
    c.globalAlpha = 0.6;
    pintarOrbe(c, tam * 0.5, color);
  }

  /* Devuelve { img, medio }: el dibujo y la mitad de su lado en px de CSS. */
  function sprite(clave, forma, tam, color) {
    var s = P.sprites[clave];
    if (s) return s;
    var medio = Math.ceil((tam * 1.25 + 1) * dpr) / dpr;
    var img = document.createElement('canvas');
    img.width = img.height = Math.round(medio * 2 * dpr);
    var c = img.getContext('2d');
    c.scale(dpr, dpr);
    c.translate(medio, medio);
    if (forma === 'orbe') pintarOrbe(c, tam, color);
    else if (forma === 'destello') pintarDestello(c, tam, color);
    else if (typeof forma === 'function') {
      try { forma(c, tam, color); }
      catch (e) { console.error('[Partículas] La forma del preset "' + activo + '" falló:', e); }
    } else pintarPunto(c, tam, color);
    s = P.sprites[clave] = { img: img, medio: medio };
    return s;
  }

  /* ── Partículas ────────────────────────────────────────────────────────── */

  var ancho = 0, alto = 0;
  var lista = [];
  var reloj = 0;           // s acumulados, para el titileo
  var entrada = 1;         // 0..1, fundido al cambiar de tema

  /* Sin grupo, lo sortea entre los orbes y las formas sin cantidad fija. */
  function crear(g) {
    if (!g) g = Math.random() < P.proporcion ? P.orbe : porPeso(P.sueltas);
    var iCol = g.colores.indexOf(porPeso(g.colores));
    var tonos = g.colores[iCol].tonos;
    var iTono = Math.floor(Math.random() * tonos.length);
    var nivel = Math.floor(Math.random() * ESCALONES);
    var tam = g.tam[0] + (g.tam[1] - g.tam[0]) * (nivel + 0.5) / ESCALONES;
    var s = sprite(g.id + '.' + iCol + '.' + iTono + '.' + nivel, g.forma, tam, tonos[iTono]);
    return {
      g: g,
      x: Math.random() * ancho,
      y: Math.random() * alto,
      vy: azar(g.velocidad),
      vx: azar(g.deriva.lineal),
      fase: Math.random() * Math.PI * 2,
      omega: g.titileo ? 2 * Math.PI / azar(g.titileo.ciclo) : 0,
      alfa: azar(g.alfa),
      margen: Math.max(20, s.medio),
      s: s
    };
  }

  function cuantas(c) {
    var n = ancho <= 480 ? c.movil : (ancho <= 1024 ? c.tablet : c.escritorio);
    return Math.max(0, Math.min(TOPE, Math.round(n)));
  }

  /* Ajusta la lista a la cantidad que toca sin tirar las que ya se ven. Primero
     las de cantidad fija; el resto del presupuesto, para las sueltas. */
  function poblar() {
    var libres = cuantas(P.cantidad), nueva = [];
    function tomar(n, valen, g) {
      for (var i = 0; i < lista.length && n > 0; i++) {
        if (valen(lista[i])) { nueva.push(lista[i]); n--; }
      }
      while (n-- > 0) nueva.push(crear(g));
    }
    P.fijas.forEach(function (g) {
      var n = Math.min(libres, cuantas(g.cantidad));
      libres -= n;
      tomar(n, function (p) { return p.g === g; }, g);
    });
    if (P.sueltas.length) tomar(libres, function (p) { return !p.g.cantidad; }, null);
    lista = nueva;
  }

  function avanzar(dt) {
    for (var i = 0; i < lista.length; i++) {
      var p = lista[i], d = p.g.deriva;
      p.y += p.vy * dt;
      p.x += (p.vx + Math.sin((Math.abs(p.vy) < 1 ? reloj * VAIVEN_QUIETA : p.y * d.paso) + p.fase) * d.onda) * dt;
      if (p.vy < 0 ? p.y < -p.margen : p.y > alto + p.margen) {
        p = lista[i] = crear(p.g.cantidad ? p.g : null);
        /* Entra desde fuera del todo: a medio dibujo, las grandes aparecerían
           de golpe. */
        var fuera = Math.max(10, p.s.medio);
        p.y = p.vy < 0 ? alto + fuera : -fuera;
      }
      /* Quien se va por un lado vuelve por el otro: si no, en una sesión larga
         el fondo se iría quedando vacío. */
      if (p.x < -p.margen) p.x = ancho + p.margen;
      else if (p.x > ancho + p.margen) p.x = -p.margen;
    }
  }

  var fotogramas = 0;
  var quieto = false;      // sin movimiento: se pinta un solo fotograma

  function enColumna(x) {
    var k = P.columna, d = Math.abs(x - ancho / 2) - k.medio;
    if (ancho / 2 < k.medio + k.borde) return k.estrecha;
    return d <= 0 ? k.alfa : (d >= k.borde ? 1 : k.alfa + (1 - k.alfa) * d / k.borde);
  }

  function pintar() {
    fotogramas++;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, ancho, alto);
    for (var i = 0; i < lista.length; i++) {
      var p = lista[i], m = p.s.medio, t = p.g.titileo;
      var a = p.alfa * entrada;
      if (t) {
        var o = reloj * p.omega + p.fase;
        /* Quieto, las irregulares van en su punto alto: en la fase que tocara,
           algunas se quedarían apagadas para siempre. */
        a *= t.medio + t.vaiven * (!t.irregular ? Math.sin(o)
          : quieto ? 1 : 0.62 * Math.sin(o) + 0.38 * Math.sin(o * 2.3 + p.fase * 3));
      }
      if (P.columna) a *= enColumna(p.x);
      if (a <= 0.002) continue;
      ctx.globalAlpha = a > 1 ? 1 : a;
      ctx.drawImage(p.s.img, p.x - m, p.y - m, m * 2, m * 2);
    }
    ctx.globalAlpha = 1;
  }

  /* ── Pausas ────────────────────────────────────────────────────────────── */

  var externos = {};       // motivos puestos con pausar()
  var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

  function motivos() {
    var m = [];
    if (html.getAttribute('data-movimiento') === 'no') m.push('movimiento');
    if (mq && mq.matches) m.push('sistema');
    if (document.hidden) m.push('oculta');
    if (document.fullscreenElement || document.querySelector('.chords-block.fullscreen')) m.push('pantalla-completa');
    if (document.querySelector('#chord-editor-overlay.open, #lyrics-editor-overlay.open')) m.push('editor');
    for (var k in externos) if (externos[k]) m.push(k);
    return m;
  }

  /* ── Bucle ─────────────────────────────────────────────────────────────── */

  var raf = 0, guardia = 0;
  var ultimo = 0, revisado = 0;

  function paso(t) {
    raf = requestAnimationFrame(paso);
    /* Los 2 ms de margen evitan caer a 20 fps en pantallas de 60 Hz cuando un
       fotograma llega un pelo antes de los 33.3 ms. */
    if (ultimo && t - ultimo < 1000 / FPS - 2) return;
    var dt = ultimo ? Math.min(SALTO_MAX, t - ultimo) / 1000 : 0;
    ultimo = t;
    if (t - revisado >= REVISION) {
      revisado = t;
      if (motivos().length) { evaluar(); return; }
    }
    reloj += dt;
    if (entrada < 1) entrada = Math.min(1, entrada + dt / FUNDIDO);
    avanzar(dt);
    pintar();
  }

  function detener() {
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    if (guardia) { clearTimeout(guardia); guardia = 0; }
  }

  /* Único sitio que decide si el bucle corre. */
  function evaluar() {
    var m = motivos();
    quieto = m.indexOf('movimiento') !== -1 || m.indexOf('sistema') !== -1;
    if (!m.length) {
      if (guardia) { clearTimeout(guardia); guardia = 0; }
      if (!raf) { ultimo = 0; revisado = 0; raf = requestAnimationFrame(paso); }
      return;
    }
    detener();
    if (quieto) {
      entrada = 1;
      pintar();
      return;
    }
    if (!fotogramas) pintar();
    /* Pantalla completa y editor no avisan al cerrarse: se mira cada segundo.
       Con la pestaña oculta no hace falta, que visibilitychange sí avisa. */
    if (!document.hidden && (m.indexOf('pantalla-completa') !== -1 || m.indexOf('editor') !== -1)) {
      guardia = setTimeout(function () { guardia = 0; evaluar(); }, REVISION);
    }
  }

  document.addEventListener('visibilitychange', evaluar);
  if (mq) {
    if (mq.addEventListener) mq.addEventListener('change', evaluar);
    else if (mq.addListener) mq.addListener(evaluar);
  }
  if (window.MutationObserver) {
    new MutationObserver(evaluar).observe(html, { attributes: true, attributeFilter: ['data-movimiento'] });
  }

  /* ── Tamaño del lienzo ─────────────────────────────────────────────────── */

  function tactil() {
    return !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  }

  var LVH = !!(window.CSS && CSS.supports && CSS.supports('height', '100lvh'));

  /* Alto que debe tener el lienzo. En táctil, el mayor que puede alcanzar la
     ventana: con el 100 % del CSS, la barra del navegador estiraría el dibujo
     cada vez que aparece o se esconde, y con el alto de la carga quedaría una
     franja vacía al esconderse. */
  function altoLienzo() {
    var h = window.innerHeight;
    if (!tactil()) return h;
    if (LVH) {
      if (canvas.style.height !== '100lvh') canvas.style.height = '100lvh';
      return Math.round(canvas.getBoundingClientRect().height) || h;
    }
    return window.innerWidth === ancho ? Math.max(h, alto) : h;
  }

  function medir() {
    var w = window.innerWidth, h = altoLienzo(), dedo = tactil();
    var nuevoDpr = Math.min(window.devicePixelRatio || 1, DPR_MAX);
    var fx = ancho ? w / ancho : 1;
    /* Si en táctil solo crece el alto, nadie debe saltar de sitio. */
    var fy = alto && !(dedo && w === ancho) ? h / alto : 1;
    ancho = w; alto = h;
    canvas.width = Math.round(w * nuevoDpr);
    canvas.height = Math.round(h * nuevoDpr);
    if (!dedo) canvas.style.height = '';
    else if (!LVH) canvas.style.height = h + 'px';
    if (nuevoDpr !== dpr) {
      dpr = nuevoDpr;
      if (P) { P.sprites = {}; lista = []; }
    }
    for (var i = 0; i < lista.length; i++) { lista[i].x *= fx; lista[i].y *= fy; }
  }

  var tResize = 0;
  window.addEventListener('resize', function () {
    if (window.innerWidth === ancho && tactil() && altoLienzo() === alto) return;
    clearTimeout(tResize);
    tResize = setTimeout(function () {
      medir();
      poblar();
      pintar();            // cambiar el tamaño borra el lienzo
    }, 200);
  });

  /* ── API ───────────────────────────────────────────────────────────────── */

  function poner(nombre, conFundido) {
    try {
      activo = nombre;
      P = presets[nombre];
      P.sprites = {};      // el dpr pudo cambiar desde la última vez
      lista = [];
      poblar();
      entrada = conFundido ? 0 : 1;
      if (conFundido && !raf) { entrada = 1; pintar(); }
    } catch (e) {
      /* Un preset roto no puede llevarse por delante a quien llamó. */
      console.error('[Partículas] El preset "' + nombre + '" falló; vuelve "base":', e);
      lista = [];
      if (nombre !== 'base') { delete presets[nombre]; poner('base', conFundido); }
    }
  }

  function tema(nombre) {
    deseado = nombre || null;
    var usar = (deseado && presets[deseado]) ? deseado : 'base';
    if (usar !== activo) poner(usar, true);
  }

  function registrar(nombre, preset) {
    if (!nombre) return;
    try { presets[nombre] = normalizar(preset, nombre); }
    catch (e) { console.error('[Partículas] El preset "' + nombre + '" no se pudo registrar:', e); return; }
    if (nombre === deseado || nombre === activo) poner(nombre, true);
  }

  window.PDParticulas = {
    registrar: registrar,
    tema: tema,
    pausar: function (motivo) { externos[motivo || 'externo'] = true; evaluar(); },
    reanudar: function (motivo) { delete externos[motivo || 'externo']; evaluar(); },
    estado: function () {
      var m = motivos();
      return {
        tema: deseado, preset: activo, bucle: !!raf,
        quieto: m.indexOf('movimiento') !== -1 || m.indexOf('sistema') !== -1,
        motivos: m, particulas: lista.length, fotogramas: fotogramas,
        ancho: ancho, alto: alto, dpr: dpr
      };
    }
  };

  /* ── Arranque ──────────────────────────────────────────────────────────── */

  presets.base = normalizar(BASE, 'base');
  medir();
  deseado = html.getAttribute('data-tiempo') || null;
  poner('base', false);
  evaluar();
})();
