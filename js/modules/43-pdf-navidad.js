/* ────────────────────────────────────────────────────────────────────────────
 * Coro Pacem Deus — Parroquia Sagrada Familia
 * ────────────────────────────────────────────────────────────────────────────
 *
 *   @file       js/modules/43-pdf-navidad.js
 *   @brief      Tema de Navidad «Noche de Belén» para el PDF del SetList
 *   @project    Cancionero Dominical
 *   @version    v3.6.16
 *
 * ────────────────────────────────────────────────────────────────────────────
 */

/* ============================================================================
   43-pdf-navidad.js
   ============================================================================
   El PDF del SetList dominical lleva el mismo ambiente que el cancionero
   mientras el tema de Navidad está activo: portada en azul noche con la
   estrella, los cerros de Belén con el pesebre al pie, cabecera de cada canto
   como la de su ficha (azul, estrella y borde de hojalata) y acordes en ocre.

   QUIÉN HACE QUÉ
     27-setlist-pdf    pregunta a PDNavidad.estado() si el tema está activo y,
                       si lo está, descarga este módulo. No lleva <script>.
     este módulo       preparar(fecha…) dibuja las piezas en lienzos (es
                       asíncrono) y devuelve el tema: colores y funciones.
     26e-pdf-builder   buildPdf(cantos, { tema }) llama a esas funciones en
                       lugar de las suyas. Sin tema, el PDF es el de siempre.

   Las piezas decorativas son imágenes JPEG con alias: se guardan una sola vez
   aunque salgan en todas las páginas. Todo el texto es vectorial y se puede
   buscar y copiar, igual que en el PDF normal.

   PAGINACIÓN: ninguna función cambia la altura que ocupa su pieza en el PDF
   normal (la cabecera de un canto devuelve y + 40). Así un mismo SetList tiene
   las mismas páginas con tema y sin él.

   Los cerros y el pesebre los dibuja el módulo 41 (PDNavidadAdornos.belen): un
   solo dibujo para la web y para el PDF. La etapa (Niño, Reyes) es la del
   ceremonia, no la del día en que se genera.
   ============================================================================ */

(function (global) {
  'use strict';

  var ANCHO = 210, ALTO = 297;         /* A4 en mm */
  var PPMM = 9;                        /* píxeles por mm (unos 230 ppp) */

  var C = {
    noche: '#0A1226', cabA: '#0D1734', cabB: '#152450', cabC: '#20346A',
    luz: '#F1D08A', oro: '#D4A04A', oro2: '#C8943C', base: '#A87A30',
    plata: '#C9D3E6', papel: '#FBF7EC'
  };

  /* Sustituyen a los de CFG.color del 26e mientras se genera este PDF. */
  var COLOR = {
    bgDeep:       [10, 18, 38],
    bgPage:       [251, 247, 236],
    bgCardSoft:   [246, 237, 215],     /* caja del coro: oro muy claro */
    accent:       [200, 148, 60],
    accentBright: [241, 208, 138],
    accentDeep:   [122, 84, 16],
    liturgical:   [31, 49, 96],
    textStrong:   [19, 32, 66],
    textBase:     [44, 42, 46],
    textSoft:     [84, 82, 92],
    textMuted:    [92, 98, 120],
    divider:      [214, 196, 154],
    chord:        [133, 87, 17],       /* 5,4 sobre el papel; el oro daba 2,5 */
    section:      [31, 49, 96]
  };

  /* ── Dibujo en lienzos ─────────────────────────────────────────────────── */

  /* Lienzo medido en mm: se dibuja en mm y sale a PPMM. */
  function lienzo(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.round(w * PPMM);
    c.height = Math.round(h * PPMM);
    var x = c.getContext('2d');
    x.scale(c.width / w, c.height / h);
    return { c: c, x: x };
  }

  function jpeg(l) { return l.c.toDataURL('image/jpeg', 0.9); }

  /* Serie con semilla: el mismo SetList da siempre el mismo PDF. */
  function serie(s) {
    return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  }

  /* La estrella pequeña del tema (--nv-astro de navidad.css). */
  var ASTRO = [0, -11.5, 1, -2.3, 4.4, -4.4, 2.3, -1, 11, 0, 2.3, 1, 4.4, 4.4, 1, 2.3,
               0, 23, -1, 2.3, -4.4, 4.4, -2.3, 1, -11, 0, -2.3, -1, -4.4, -4.4, -1, -2.3];

  function estrella(x, cx, cy, e, color, halo) {
    if (halo) {
      var g = x.createRadialGradient(cx, cy, 0, cx, cy, halo);
      g.addColorStop(0, 'rgba(241,208,138,.5)');
      g.addColorStop(0.35, 'rgba(241,208,138,.16)');
      g.addColorStop(1, 'rgba(241,208,138,0)');
      x.fillStyle = g;
      x.fillRect(cx - halo, cy - halo, halo * 2, halo * 2);
    }
    x.beginPath();
    for (var i = 0; i < ASTRO.length; i += 2) x.lineTo(cx + ASTRO[i] * e, cy + ASTRO[i + 1] * e);
    x.closePath();
    x.fillStyle = color;
    x.fill();
  }

  function noche(x, w, h) {
    /* 105 grados, como la cabecera de la ficha. */
    var a = 105 * Math.PI / 180, dx = Math.sin(a), dy = -Math.cos(a);
    var l = (Math.abs(w * dx) + Math.abs(h * dy)) / 2;
    var g = x.createLinearGradient(w / 2 - dx * l, h / 2 - dy * l, w / 2 + dx * l, h / 2 + dy * l);
    g.addColorStop(0, C.cabA); g.addColorStop(0.5, C.cabB); g.addColorStop(1, C.cabC);
    x.fillStyle = g;
    x.fillRect(0, 0, w, h);
  }

  function cielo(x, w, h, cuantas, semilla) {
    var az = serie(semilla);
    for (var i = 0; i < cuantas; i++) {
      var px = az() * w, py = az() * h, r = 0.1 + az() * 0.16;
      x.globalAlpha = 0.25 + az() * 0.45;
      x.fillStyle = az() < 0.35 ? C.luz : C.plata;
      x.beginPath(); x.arc(px, py, r, 0, Math.PI * 2); x.fill();
    }
    x.globalAlpha = 1;
  }

  /* Borde de hojalata festoneada y calada. y: donde termina. Lo que queda por
     debajo de los arcos es del papel si `papel` es verdadero. */
  function hojalata(x, w, y, paso, haciaAbajo) {
    var r = paso / 2, n = Math.ceil(w / paso), alto = paso * 0.62, i;
    x.fillStyle = C.oro;
    if (haciaAbajo) {
      for (i = 0; i < n; i++) { x.beginPath(); x.ellipse(i * paso + r, y - alto + paso * 0.14, r * 1.02, alto - paso * 0.14, 0, 0, Math.PI); x.fill(); }
      x.fillRect(0, y - alto - paso * 0.12, w, paso * 0.28);
      x.fillStyle = C.base; x.fillRect(0, y - alto - paso * 0.12, w, paso * 0.09);
    } else {
      for (i = 0; i < n; i++) { x.beginPath(); x.ellipse(i * paso + r, y - paso * 0.16, r * 1.02, alto - paso * 0.16, 0, Math.PI, Math.PI * 2); x.fill(); }
      x.fillRect(0, y - paso * 0.18, w, paso * 0.18);
      x.fillStyle = C.base; x.fillRect(0, y - paso * 0.09, w, paso * 0.09);
    }
    x.fillStyle = C.cabB;
    for (i = 0; i < n; i++) {
      var cy = haciaAbajo ? y - alto * 0.52 : y - alto * 0.5;
      x.beginPath(); x.arc(i * paso + r, cy, paso * 0.095, 0, Math.PI * 2); x.fill();
    }
  }

  function cargaSvg(svg, w, h) {
    return new Promise(function (ok, mal) {
      var img = new Image();
      var reloj = setTimeout(function () { mal(new Error('tiempo agotado')); }, 5000);
      img.onload = function () { clearTimeout(reloj); ok(img); };
      img.onerror = function () { clearTimeout(reloj); mal(new Error('SVG no válido')); };
      var t = svg.replace(/^<svg /, '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" ');
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(t);
    });
  }

  /* Perfil bajo de los cerros con el pesebre, para un pie de página. Fuera de
     la noche del cancionero sobran el halo, el haz y el lucero del cielo. */
  function cerros(etapa, conPesebre) {
    var A = global.PDNavidadAdornos;
    if (!A || typeof A.belen !== 'function') return Promise.resolve(null);
    var s = A.belen('pdf' + (conPesebre ? 'p' : 'c'), conPesebre, 190, 0.56);
    s = s.replace(/<ellipse class="nv-halo"[^>]*>/, '')
         .replace(/<path class="nv-haz"[^>]*>/, '')
         .replace(/<svg class="nv-lucero"[\s\S]*?<\/svg>/, '')
         .replace('translate(800 366)', 'translate(800 382)')
         .replace(/(translate\(\d+ )367\)/g, '$1383)');      /* los Reyes, al mismo suelo */
    if (etapa !== 'epifania') s = s.replace(/<g class="nv-reyes">[\s\S]*?<\/g><\/g>/, '');
    if (etapa === 'espera') s = s.replace(/<g class="nv-nino">[\s\S]*?<\/g>/, '');
    return cargaSvg(s, 1890, 224).catch(function () { return null; });
  }

  /* ── Las piezas ────────────────────────────────────────────────────────── */

  var BANDA = 100, TOPE = 14.6, CAB = 34, PIE_PORTADA = 27, PIE = 15;

  /* Encima de la obra ya velada (o de la noche lisa, si no hay obra). */
  function adornaBanda(x, w, h) {
    var f = w / ANCHO;
    x.save();
    x.scale(f, h / BANDA);
    estrella(x, ANCHO / 2, 20.5, 0.62, C.luz, 30);
    hojalata(x, ANCHO, BANDA, 5, false);
    x.restore();
  }

  function bandaSinObra() {
    var l = lienzo(ANCHO, BANDA);
    noche(l.x, ANCHO, BANDA);
    cielo(l.x, ANCHO, BANDA, 130, 25);
    adornaBanda(l.x, ANCHO, BANDA);
    return jpeg(l);
  }

  function tope() {
    var l = lienzo(ANCHO, TOPE);
    l.x.fillStyle = C.papel; l.x.fillRect(0, 0, ANCHO, TOPE);
    noche(l.x, ANCHO, TOPE - 2.4);
    cielo(l.x, ANCHO, TOPE - 3, 46, 7);
    hojalata(l.x, ANCHO, TOPE, 3.5, true);
    return jpeg(l);
  }

  function cabecera(w) {
    var l = lienzo(w, CAB), x = l.x;
    noche(x, w, CAB);
    cielo(x, w, CAB, 60, 12);
    x.globalAlpha = 0.8;
    estrella(x, w - 19, 12.2, 0.62, C.luz, 20);
    x.globalAlpha = 1;
    hojalata(x, w, CAB, 4, false);
    var g = x.createLinearGradient(0, 0, 0, CAB);
    g.addColorStop(0, C.luz); g.addColorStop(1, C.oro2);
    x.fillStyle = g;
    x.fillRect(0, 0, 1.3, CAB);
    return jpeg(l);
  }

  function piePortada(img) {
    var l = lienzo(ANCHO, PIE_PORTADA);
    l.x.fillStyle = C.papel; l.x.fillRect(0, 0, ANCHO, PIE_PORTADA);
    if (img) l.x.drawImage(img, 0, PIE_PORTADA - ANCHO * 190 / 1600, ANCHO, ANCHO * 190 / 1600);
    return jpeg(l);
  }

  /* El mismo perfil, casi borrado: es fondo de lectura. */
  function pieInterior(img) {
    var l = lienzo(ANCHO, PIE), x = l.x, h = ANCHO * 190 / 1600;
    x.fillStyle = C.papel; x.fillRect(0, 0, ANCHO, PIE);
    if (img) {
      x.globalAlpha = 0.2;
      x.drawImage(img, 0, PIE - h * 0.62, ANCHO, h);
      x.globalAlpha = 1;
    }
    return jpeg(l);
  }

  /* ── El tema ───────────────────────────────────────────────────────────── */

  function tema(p) {

    /* Título en una o dos líneas, al mayor tamaño que quepa en `ancho`. */
    function titulo(doc, U, t, ancho, max) {
      var texto = U.limpia(t), tam, l;
      for (tam = max; tam >= 11; tam -= 0.5) {
        doc.setFontSize(tam);
        l = doc.splitTextToSize(texto, ancho);
        if (l.length === 1 || (l.length === 2 && tam <= max - 1)) return { l: l, t: tam };
      }
      return { l: l.slice(0, 3), t: 11 };
    }

    function ficha(doc, U, song, numero, y) {
      var CFG = U.CFG, x0 = CFG.marginX, w = ANCHO - x0 * 2, y0 = y - 2;
      doc.addImage(p.cabecera, 'JPEG', x0, y0, w, CAB, 'nvCabecera', 'FAST');

      doc.setHeaderFont('normal');
      doc.setFontSize(27);
      U.texto(doc, COLOR.accentBright);
      U.pon(doc, String(numero).padStart(2, '0'), x0 + 15.5, y0 + 20, { align: 'center' });

      doc.setHeaderFont('bold');
      var T = titulo(doc, U, song.title, w - 28 - 34, 17), alto = T.t * 0.42;
      var yT = y0 + (T.l.length === 1 ? 20 : 17.4 - (T.l.length - 2) * 2);

      doc.setFont('times', 'italic');
      doc.setFontSize(10.5);
      U.texto(doc, [201, 211, 230]);
      doc.setCharSpace(0.35);
      U.pon(doc, song._slotLabel || song.moment, x0 + 28, yT - alto - 2.2);
      doc.setCharSpace(0);

      doc.setHeaderFont('bold');
      doc.setFontSize(T.t);
      U.texto(doc, [251, 245, 230]);
      T.l.forEach(function (l, i) { U.pon(doc, l, x0 + 28, yT + i * alto); });
    }

    /* Filete con la estrella al centro. */
    function filete(doc, U, cx, y, medio) {
      U.trazo(doc, COLOR.accent);
      doc.setLineWidth(0.25);
      doc.line(cx - medio, y, cx - 4.5, y);
      doc.line(cx + 4.5, y, cx + medio, y);
      astro(doc, U, cx, y, 0.2);
    }

    function astro(doc, U, cx, cy, e) {
      var pasos = [], i;
      for (i = 2; i < ASTRO.length; i += 2) pasos.push([(ASTRO[i] - ASTRO[i - 2]) * e, (ASTRO[i + 1] - ASTRO[i - 1]) * e]);
      U.relleno(doc, COLOR.accent);
      doc.lines(pasos, cx + ASTRO[0] * e, cy + ASTRO[1] * e, [1, 1], 'F', true);
    }

    return {
      nombre: 'navidad',
      color: COLOR,

      portada: function (doc, U, d) {
        var CFG = U.CFG, cx = ANCHO / 2;
        U.fondo(doc);
        U.relleno(doc, COLOR.bgDeep);
        doc.rect(0, 0, ANCHO, BANDA, 'F');
        doc.addImage(p.banda, 'JPEG', 0, 0, ANCHO, BANDA, 'nvBanda', 'FAST');

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(CFG.font.eyebrow);
        U.texto(doc, COLOR.accentBright);
        U.centrado(doc, 'PARROQUIA DE LA SAGRADA FAMILIA', cx, 45, 0.5);

        doc.setScriptFont();
        doc.setFontSize(CFG.font.pinyon + 4);
        U.texto(doc, [251, 233, 188]);
        U.pon(doc, 'Coro Pacem Deus', cx, 68, { align: 'center' });

        doc.setFont('times', 'italic');
        doc.setFontSize(10.5);
        U.texto(doc, [227, 232, 243]);
        U.pon(doc, '« Cantamos al Amor de los Amores »', cx, 81, { align: 'center' });

        doc.setHeaderFont('bold');
        doc.setFontSize(CFG.font.coverTitle);
        U.texto(doc, COLOR.textStrong);
        U.centrado(doc, 'CANCIONERO', cx, 125, 2);

        doc.setFont('times', 'italic');
        doc.setFontSize(CFG.font.coverSub);
        U.texto(doc, COLOR.textMuted);
        U.pon(doc, d.conAcordes ? 'Edición con acordes' : 'Edición para la asamblea', cx, 134, { align: 'center' });

        filete(doc, U, cx, 143, 34);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(CFG.font.coverDate);
        U.texto(doc, COLOR.textBase);
        U.pon(doc, d.fecha, cx, 154, { align: 'center' });

        doc.setHeaderFont('bold');
        doc.setFontSize(11);
        U.texto(doc, COLOR.section);
        U.centrado(doc, 'ÍNDICE', cx, 168, 2);

        /* El índice se aprieta lo justo para no pisar los cerros. */
        var n = d.cantos.length, y0 = 179, hasta = ALTO - PIE_PORTADA - 8;
        var paso = n > 1 ? Math.min(7, (hasta - y0) / (n - 1)) : 7, k = Math.min(1, paso / 5.2);
        d.cantos.forEach(function (s, i) {
          var y = y0 + i * paso;
          doc.setHeaderFont('bold');
          doc.setFontSize(11 * k);
          U.texto(doc, COLOR.chord);
          U.pon(doc, String(i + 1).padStart(2, '0'), cx - 70, y);
          doc.setFont('times', 'normal');
          doc.setFontSize(11 * k);
          U.texto(doc, COLOR.textBase);
          U.pon(doc, s.title, cx - 60, y);
          doc.setFont('times', 'italic');
          doc.setFontSize(9 * k);
          U.texto(doc, COLOR.textMuted);
          U.pon(doc, s._slotLabel || s.moment, cx + 70, y, { align: 'right' });
        });

        doc.addImage(p.piePortada, 'JPEG', 0, ALTO - PIE_PORTADA, ANCHO, PIE_PORTADA, 'nvPiePortada', 'FAST');
      },

      /* Va al empezar cada página, bajo el contenido. */
      pagina: function (doc) {
        doc.addImage(p.tope, 'JPEG', 0, 0, ANCHO, TOPE, 'nvTope', 'FAST');
        doc.addImage(p.pie, 'JPEG', 0, ALTO - PIE, ANCHO, PIE, 'nvPie', 'FAST');
      },

      marco: function (doc, U, num, total, sigue) {
        var x = U.CFG.marginX, cx = ANCHO / 2;
        doc.setHeaderFont('normal');
        doc.setFontSize(7.5);
        U.texto(doc, COLOR.accentBright);
        doc.setCharSpace(0.8);
        U.pon(doc, 'CORO PACEM DEUS', x, 7.6);
        doc.setCharSpace(0);
        doc.setFont('times', 'normal');
        doc.setFontSize(9);
        U.pon(doc, String(num).padStart(2, '0') + ' / ' + String(total).padStart(2, '0'), ANCHO - x, 7.6, { align: 'right' });
        if (sigue) {
          doc.setFont('times', 'italic');
          doc.setFontSize(9.5);
          U.texto(doc, [227, 232, 243]);
          U.pon(doc, sigue, cx, 7.6, { align: 'center' });
        }

        doc.setFont('times', 'italic');
        doc.setFontSize(8);
        U.texto(doc, COLOR.textMuted);
        U.pon(doc, 'Cantamos al Amor de los Amores', cx, ALTO - 16.5, { align: 'center' });
      },

      cabeceraCanto: function (doc, U, song, numero, y) { ficha(doc, U, song, numero, y); return y + 40; },

      instrumental: function (doc, U, song, numero, y) {
        ficha(doc, U, song, numero, y);
        doc.setFont('times', 'italic');
        doc.setFontSize(11);
        U.texto(doc, COLOR.textMuted);
        U.pon(doc, 'Pieza instrumental', ANCHO / 2, y + 43, { align: 'center' });
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        U.pon(doc, 'Sin letra — solo acompañamiento musical', ANCHO / 2, y + 51, { align: 'center' });
      },

      divisor: function (doc, U, y) { filete(doc, U, ANCHO / 2, y, 60); },
      ornamento: function (doc, U, y) { filete(doc, U, ANCHO / 2, y + 3.5, 24); }
    };
  }

  /* ── API ───────────────────────────────────────────────────────────────── */

  /**
   * Prepara el tema para el PDF de una ceremonia. Nunca rechaza por falta de la
   * obra o de los cerros: son estados normales. Claves 'AAAA-MM-DD'.
   * @param   {string} dia      decide la etapa (Niño en el pesebre, Reyes)
   * @param   {string} [clave]  de quién es la obra de la portada (por defecto, dia)
   * @param   {string} [otra]   obra de reserva si esa no tiene
   * @returns {Promise<Object>} tema para PDFBuilder.buildPdf(cantos, { tema })
   */
  function preparar(dia, clave, otra) {
    var etapa = global.PDNavidad ? global.PDNavidad.etapa(dia, global.LITURGICAL_DATA) : 'natividad';
    function compone(k) {
      return global.PDFCoverImage && k
        ? global.PDFCoverImage.build(k, { velo: [21, 36, 84], minimo: 0.5, texto: [241, 208, 138], decora: adornaBanda })
        : Promise.resolve(null);
    }
    clave = clave || dia;
    var obra = compone(clave).then(function (o) { return o || otra === clave ? o : compone(otra); });
    return Promise.all([obra, cerros(etapa, true), cerros(etapa, false)]).then(function (r) {
      return tema({
        banda: r[0] ? r[0].dataUrl : bandaSinObra(),
        piePortada: piePortada(r[1]),
        pie: pieInterior(r[2]),
        tope: tope(),
        cabecera: cabecera(ANCHO - 36)
      });
    });
  }

  global.PDFNavidad = { preparar: preparar };

})(window);
