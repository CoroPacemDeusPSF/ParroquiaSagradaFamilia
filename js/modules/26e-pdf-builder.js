/* ────────────────────────────────────────────────────────────────────────────
 * Coro Pacem Deus — Parroquia Sagrada Familia
 * ────────────────────────────────────────────────────────────────────────────
 *
 *   @file       js/modules/26e-pdf-builder.js
 *   @brief      Constructor de PDF vectorial con identidad visual Pacem Deus
 *   @author     Renzo Núñez Berdejo
 *   @project    Cancionero Dominical
 *   @version    v3.6.15
 *
 * ────────────────────────────────────────────────────────────────────────────
 */

/* ============================================================================
   26e-pdf-builder.js
   ============================================================================
   Genera PDFs vectoriales con jsPDF y la identidad visual del Coro Pacem Deus.
   Reemplaza el flujo basado en window.print() (que requería 3 pasos en móvil)
   por una generación cliente que se abre directamente en el visor PDF nativo,
   permitiendo compartir por WhatsApp en pocos taps.

   IDENTIDAD VISUAL:
     • Paleta oficial (tokens.css): dorado #C8943C, verde profundo #0E1A0C,
       verde litúrgico #6B9E4A, marfil #F5F0DC, texto cálido #3D3530.
     • Pinyon Script para "Coro Pacem Deus" (idéntico a la portada del web).
     • Cinzel para títulos, etiquetas de sección y números de canto.
     • Coros en cajas cream con barra dorada lateral (réplica de .chorus web).
     • Tags litúrgicos verdes (réplica de .ctx-tag-momento).

   PAGINACIÓN INTELIGENTE (orphan/widow control):
     • Header de canto siempre va junto con su primer bloque de contenido.
     • Pares "chord-line + lyric-line" nunca se separan entre páginas.
     • Etiqueta de sección no queda sola al final de página: si después
       de ella no caben mínimo 2 líneas, salta a la siguiente página.
     • Bloques (chorus/strophe) intentan no partirse; si no caben enteros
       y caben en su totalidad en la siguiente página, saltan; si son más
       grandes que una página entera, se parten dejando mínimo 2 líneas
       en cada página.

   ENCUADRE (v3.6.15), medido sobre los 190 cantos con y sin acordes:
     • Encaje: si achicando la letra hasta un 12 % el canto ocupa una página
       menos, se achica lo justo. Menos vueltas de hoja mientras se toca, y
       sin páginas finales con dos versos. Lo decide encaje(), que ensaya el
       canto sin dibujarlo con las mismas funciones que después lo dibujan.
     • Un verso más ancho que la hoja achica la letra de ese canto: antes se
       cortaba por la derecha.
     • El ornamento final nunca estrena página.
     • La cabecera nunca se queda sola: si la primera sección no cabe entera
       debajo, se parte en vez de saltar.
     • Al partir una sección quedan al menos 2 versos a cada lado.
     • Las alturas salen de una sola función (altoItem): antes la estimación
       y el dibujo no coincidían en los versos con acordes.
     • Títulos largos: se ajustan al ancho. Páginas 2 y siguientes de un canto:
       llevan su título en la cabecera.
     • Los rótulos con letras espaciadas quedan centrados de verdad.
     • Índice de la portada: con más de 13 cantos se aprieta, no pisa el pie.

   TEMAS (v3.6.15): buildPdf acepta opts.tema, un objeto con sus colores y las
   funciones que dibujan portada, páginas y cabeceras. Lo prepara el módulo del
   tema (43-pdf-navidad.js). Sin tema, el PDF es exactamente el de siempre.

   ORDEN DE CARGA: 26e (después del parser y las fuentes).
   ============================================================================ */

(function (global) {
  'use strict';

  /* ============================================================
     CONFIGURACIÓN — paleta y métricas oficiales (tokens.css)
     ============================================================ */
  const CFG = {
    /* Página A4 portrait en mm */
    pageWidth:    210,
    pageHeight:   297,
    marginX:      18,
    marginTop:    22,
    marginBottom: 22,

    /* Paleta oficial extraída de css/tokens.css (RGB) */
    color: {
      bgDeep:       [14, 26, 12],     /* #0E1A0C  fondo verde profundo    */
      bgDeepMid:    [26, 40, 24],     /* #1A2818  variante elevada        */
      bgPage:       [248, 244, 230],  /* #F8F4E6  fondo beige suave       */
      bgCardSoft:   [255, 255, 255],  /* #FFFFFF  cajas .chorus (blancas
                                                    sobre el beige)        */
      accent:       [200, 148, 60],   /* #C8943C  dorado principal        */
      accentBright: [212, 160, 74],   /* #D4A04A  dorado claro            */
      accentDeep:   [176, 128, 48],   /* #B08030  dorado oscuro           */
      liturgical:   [107, 158, 74],   /* #6B9E4A  verde litúrgico         */
      textStrong:   [42, 38, 32],     /* #2A2620  títulos sobre claro     */
      textBase:     [61, 53, 48],     /* #3D3530  cuerpo                  */
      textSoft:     [90, 80, 64],     /* #5A5040  notas                   */
      textMuted:    [122, 110, 96],   /* #7A6E60  metadatos               */
      textOnDark:   [245, 240, 220],  /* #F5F0DC  texto sobre oscuro      */
      divider:      [200, 180, 150],  /* separadores sutiles              */
      chord:        [200, 148, 60],   /* acordes (= accent; un tema lo cambia) */
      section:      [176, 128, 48],   /* rótulos de sección (= accentDeep) */
      white:        [255, 255, 255]
    },

    /* Tipografía — tamaños en pt */
    font: {
      titleSize:    18,
      momentSize:   8,
      sectionSize:  10.5,
      lyricSize:    11.2,
      chordSize:    9.5,
      noteSize:     8.5,
      coverTitle:   34,
      coverSub:     11.5,
      coverDate:    10,
      eyebrow:      8.5,
      pinyon:       38   /* "Coro Pacem Deus" en cursiva — grande         */
    },

    /* Espaciados en mm */
    space: {
      blockBottom:    4,
      chorusPadding:  6,
      lineHeight:     5.6,
      chordLineH:     4.6,
      sectionMarginT: 4,
      sectionMarginB: 3
    }
  };

  /* Caracteres no soportados por WinAnsi → reemplazo seguro.
     jsPDF soporta UTF-8 con fuentes embebidas (Cinzel, Pinyon), pero las
     fuentes estándar (Helvetica, Times, Courier) usan WinAnsi y no tienen
     glifos para ✦, ⚠, ♫, ═. Sustituimos antes de pintar. */
  const CHAR_REPLACEMENTS = {
    '✦': '\u2022',
    '⚠': '!',
    '♫': '',
    '♪': '',
    '→': '>',
    '\uD834\uDD3D': '-',            /* silencio de negra */
    '═': '-',
    '─': '-',
    '✓': '·',
    '☩': '+'
  };

  /* ============================================================
     UTILIDADES
     ============================================================ */

  function getJsPDFConstructor() {
    if (window.jspdf && window.jspdf.jsPDF) return window.jspdf.jsPDF;
    if (window.jsPDF) return window.jsPDF;
    throw new Error('jsPDF no está cargado');
  }

  function sanitizeText(text) {
    if (!text) return '';
    let out = String(text);
    Object.keys(CHAR_REPLACEMENTS).forEach(function (ch) {
      out = out.split(ch).join(CHAR_REPLACEMENTS[ch]);
    });
    return out;
  }

  function safeText(doc, text, x, y, opts) {
    return doc.text(sanitizeText(text), x, y, opts || {});
  }

  /* Tema del PDF que se está generando (null = el de siempre). buildPdf es
     síncrono: lo pone al empezar y lo quita al terminar, pase lo que pase. */
  let tema = null;

  /* Centrar un rótulo con letras espaciadas. jsPDF cuenta mal el espaciado (en
     las fuentes estándar no lo cuenta; en Cinzel, con otra unidad) y el texto
     quedaba hasta 7 mm corrido a la derecha: el ancho se calcula aquí. */
  function centrado(doc, text, cx, y, espacio) {
    const limpio = sanitizeText(text);
    doc.setCharSpace(0);
    const ancho = doc.getTextWidth(limpio) + (limpio.length - 1) * espacio;
    doc.setCharSpace(espacio);
    doc.text(limpio, cx - ancho / 2, y);
    doc.setCharSpace(0);
  }

  /* Lo que un tema necesita de aquí para dibujar. */
  const UTIL = {
    centrado: centrado,
    CFG: CFG,
    limpia: sanitizeText,
    pon: safeText,
    fondo: function (doc) { pintaPapel(doc); },
    relleno: function (doc, c) { setFill(doc, c); },
    texto: function (doc, c) { setText(doc, c); },
    trazo: function (doc, c) { setDraw(doc, c); }
  };

  function setFill(doc, rgb) { doc.setFillColor(rgb[0], rgb[1], rgb[2]); }
  function setText(doc, rgb) { doc.setTextColor(rgb[0], rgb[1], rgb[2]); }
  function setDraw(doc, rgb) { doc.setDrawColor(rgb[0], rgb[1], rgb[2]); }

  /**
   * Pinta el fondo beige suave sobre toda la página actual.
   * Llamado al inicio de cada página (incluyendo después de addPage()).
   * El cancionero web no tiene fondo blanco puro: usa una paleta cálida.
   * Replicar este matiz en el PDF da continuidad visual.
   */
  function paintPageBackground(doc) {
    pintaPapel(doc);
    if (tema) tema.pagina(doc, UTIL);
  }

  function pintaPapel(doc) {
    setFill(doc, CFG.color.bgPage);
    doc.rect(0, 0, CFG.pageWidth, CFG.pageHeight, 'F');
  }

  /* Registra Cinzel + Pinyon en el doc con fallback silencioso a Times. */
  function registerFonts(doc) {
    const result = { hasCinzel: false, hasPinyon: false };

    if (window.CINZEL_FONTS) {
      try {
        doc.addFileToVFS('Cinzel-Regular.ttf', window.CINZEL_FONTS.regular);
        doc.addFont('Cinzel-Regular.ttf', 'Cinzel', 'normal');
        doc.addFileToVFS('Cinzel-Bold.ttf', window.CINZEL_FONTS.bold);
        doc.addFont('Cinzel-Bold.ttf', 'Cinzel', 'bold');
        result.hasCinzel = true;
      } catch (e) {
        console.warn('[PDF] No se pudo registrar Cinzel:', e.message);
      }
    }

    if (window.PINYON_FONT) {
      try {
        doc.addFileToVFS('PinyonScript-Regular.ttf', window.PINYON_FONT.regular);
        doc.addFont('PinyonScript-Regular.ttf', 'PinyonScript', 'normal');
        result.hasPinyon = true;
      } catch (e) {
        console.warn('[PDF] No se pudo registrar Pinyon Script:', e.message);
      }
    }

    return result;
  }

  /* ============================================================
     PUNTO DE ENTRADA PÚBLICO
     ============================================================ */

  /**
   * Genera el blob PDF a partir de un array de cantos del SetList.
   *
   * @param {Array} songs - cantos en orden, con campos:
   *                        cpd, title, moment, body_html, chords_html
   * @param {Object} opts - { withChords: bool, dateLabel: string, tema: Object }
   * @returns {Blob} - blob PDF listo para abrir en el visor del navegador
   */
  function buildPdf(songs, opts) {
    opts = opts || {};
    const deSiempre = CFG.color;
    tema = opts.tema || null;
    if (tema) CFG.color = Object.assign({}, deSiempre, tema.color);
    try {
      return construye(songs, opts);
    } finally {
      CFG.color = deSiempre;
      tema = null;
    }
  }

  function construye(songs, opts) {
    const withChords = !!opts.withChords;
    const dateLabel  = opts.dateLabel || formatNextSunday();

    const JsPDF = getJsPDFConstructor();
    const doc = new JsPDF({
      unit:        'mm',
      format:      'a4',
      orientation: 'portrait',
      compress:    true
    });

    /* v3.6.6: Metadata del PDF. Si el caller pasa opts.metadata (un
       objeto serializable a JSON), lo embebemos en el campo subject del
       PDF como JSON con un prefijo identificador "PD-SETLIST-V1:" para
       que el importador (módulo 33) pueda detectar y parsear este PDF
       como un SetList exportado por nuestro propio sistema.

       Por qué subject y no XMP completo:
         - jsPDF v2.5+ soporta setProperties.subject sin issues.
         - XMP requiere construir un packet XML válido (>2KB), riesgo
           de incompatibilidad con visores PDF restrictivos.
         - El subject permite hasta varios KB de texto y se preserva
           bien en operaciones del PDF (descargar, reabrir, compartir
           por WhatsApp). Ideal para nuestro caso de uso.

       Por qué prefijo "PD-SETLIST-V1:":
         - Permite detectar inmediatamente si un PDF que el usuario
           sube fue generado por nosotros (vs cualquier otro PDF).
         - El "V1" deja espacio para evolucionar el schema sin
           romper compatibilidad con PDFs viejos.
    */
    var pdfTitle    = opts.title    || 'Cancionero — Coro Pacem Deus';
    var pdfAuthor   = opts.author   || 'Coro Pacem Deus';
    var pdfKeywords = opts.keywords || 'cancionero, coro, parroquia';
    var pdfSubject  = opts.subject  || ('Cantos para ' + dateLabel);

    if (opts.metadata && typeof opts.metadata === 'object') {
      try {
        var jsonStr = JSON.stringify(opts.metadata);
        pdfSubject = 'PD-SETLIST-V1:' + jsonStr;
      } catch (e) {
        console.warn('[PDFBuilder] No se pudo serializar metadata:', e.message);
      }
    }

    doc.setProperties({
      title:    pdfTitle,
      subject:  pdfSubject,
      author:   pdfAuthor,
      keywords: pdfKeywords,
      creator:  'Pacem Deus Opus v3.6.6'
    });

    const fontStatus = registerFonts(doc);

    /* Helpers para configurar tipografías con fallback silencioso */
    doc.setHeaderFont = function (style) {
      if (fontStatus.hasCinzel) doc.setFont('Cinzel', style || 'normal');
      else                       doc.setFont('times', style === 'bold' ? 'bold' : 'normal');
    };
    doc.setScriptFont = function () {
      if (fontStatus.hasPinyon) doc.setFont('PinyonScript', 'normal');
      else                       doc.setFont('times', 'italic');
    };

    /* Portada */
    drawCover(doc, songs, dateLabel, withChords, opts.coverImage);

    /* Cantos.
       v3.6.6r6: Pares contiguos de cantos instrumentales se renderizan
       en la MISMA página (compactos arriba/abajo) para evitar gastar
       hojas enteras en piezas que no tienen letra. Solo aplica a pares
       contiguos en el SetList — si hay 3 instrumentales seguidos, los
       primeros 2 comparten página y el 3ro va solo. */
    const duenos = [];               /* de qué canto es cada página */
    var i = 0;
    while (i < songs.length) {
      const desde = doc.internal.getNumberOfPages() + 1;
      var current = songs[i];
      var next = songs[i + 1];
      var pairsInstrumental = current._isInstrumental === true &&
                              next && next._isInstrumental === true;

      doc.addPage();
      if (pairsInstrumental) {
        // Renderizar 2 instrumentales en la misma página, divididos
        // visualmente por la mitad vertical de la hoja.
        drawInstrumentalPair(doc, current, next, i + 1, songs.length);
        i += 2;
      } else {
        drawSong(doc, current, i + 1, songs.length, withChords);
        for (let p = desde; p <= doc.internal.getNumberOfPages(); p++) duenos[p] = current;
        i += 1;
      }
    }

    /* Pintar cabecera/pie en TODAS las páginas (excepto la portada).
       Lo hacemos al final cuando ya conocemos el total de páginas. */
    const totalPages = doc.internal.getNumberOfPages();
    for (let p = 2; p <= totalPages; p++) {
      doc.setPage(p);
      const sigue = duenos[p] && duenos[p] === duenos[p - 1] ? duenos[p].title : '';
      drawPageChrome(doc, p - 1, totalPages - 1, sigue);
    }

    return doc.output('blob');
  }

  /* ============================================================
     PORTADA — emula site-header del index.html
     ============================================================ */

  function drawCover(doc, songs, dateLabel, withChords, coverImage) {
    if (tema) {
      tema.portada(doc, UTIL, { cantos: songs, fecha: dateLabel, conAcordes: withChords });
      return;
    }
    const cx = CFG.pageWidth / 2;

    /* Fondo beige suave de toda la página */
    paintPageBackground(doc);

    /* Banda superior verde profundo (≈ site-header).
       Se pinta SIEMPRE, también cuando hay ilustración: es el color de
       respaldo si el JPEG no llegara a componerse en algún visor, y evita
       un rectángulo blanco en ese caso. */
    setFill(doc, CFG.color.bgDeep);
    doc.rect(0, 0, CFG.pageWidth, 100, 'F');

    /* v3.6.7r30: ilustración del domingo detrás de la banda.
       Llega ya compuesta con su velo desde el módulo 38 —imagen y velo en un
       solo JPEG— porque jsPDF no sabe aplicar degradados con alfa sobre una
       imagen. Va antes de los filetes y del texto para que ambos queden
       encima. */
    if (coverImage && coverImage.dataUrl) {
      try {
        doc.addImage(coverImage.dataUrl, 'JPEG', 0, 0, CFG.pageWidth, 100,
                     'portadaLit', 'FAST');
      } catch (e) {
        /* Un visor que rechace el JPEG no debe impedir generar el PDF:
           queda la banda verde lisa de siempre. */
      }
    }

    /* Filetes dorados arriba/abajo de la banda */
    setDraw(doc, CFG.color.accent);
    doc.setLineWidth(0.5);
    doc.line(CFG.marginX, 14, CFG.pageWidth - CFG.marginX, 14);
    doc.line(CFG.marginX, 92, CFG.pageWidth - CFG.marginX, 92);

    /* Cruz decorativa */
    doc.setHeaderFont('normal');
    doc.setFontSize(18);
    setText(doc, CFG.color.accent);
    safeText(doc, '+', cx, 26, { align: 'center' });

    /* Eyebrow: "Parroquia de la Sagrada Familia" */
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(CFG.font.eyebrow);
    setText(doc, CFG.color.accentBright);
    centrado(doc, 'PARROQUIA DE LA SAGRADA FAMILIA', cx, 38, 0.5);

    /* "Coro Pacem Deus" en Pinyon Script — la firma visual del coro */
    doc.setScriptFont();
    doc.setFontSize(CFG.font.pinyon);
    setText(doc, CFG.color.accent);
    safeText(doc, 'Coro Pacem Deus', cx, 65, { align: 'center' });

    /* Tagline en italic dorado */
    doc.setFont('times', 'italic');
    doc.setFontSize(9.5);
    setText(doc, CFG.color.accentBright);
    safeText(doc, '« Cantamos al Amor de los Amores »', cx, 78, { align: 'center' });

    /* ───── ZONA INFERIOR (fondo claro) ───── */

    /* Título principal: CANCIONERO */
    doc.setHeaderFont('bold');
    doc.setFontSize(CFG.font.coverTitle);
    setText(doc, CFG.color.textStrong);
    centrado(doc, 'CANCIONERO', cx, 128, 2);

    /* Subtítulo: edición */
    doc.setFont('times', 'italic');
    doc.setFontSize(CFG.font.coverSub);
    setText(doc, CFG.color.textMuted);
    const subtitulo = withChords ? 'Edición con acordes' : 'Edición para la asamblea';
    safeText(doc, subtitulo, cx, 138, { align: 'center' });

    /* Filete decorativo con punto central */
    drawDecorativeRule(doc, cx, 146);

    /* Fecha del próximo domingo */
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(CFG.font.coverDate);
    setText(doc, CFG.color.textBase);
    safeText(doc, dateLabel, cx, 156, { align: 'center' });

    /* Etiqueta ÍNDICE */
    doc.setHeaderFont('bold');
    doc.setFontSize(11);
    setText(doc, CFG.color.accentDeep);
    centrado(doc, 'ÍNDICE', cx, 174, 2);

    /* Filas del índice */
    let y = 186;
    const paso = songs.length > 1 ? Math.min(7, (CFG.pageHeight - 27 - y) / (songs.length - 1)) : 7;
    const k = Math.min(1, paso / 5.2);
    songs.forEach(function (song, idx) {
      const num = String(idx + 1).padStart(2, '0');

      doc.setHeaderFont('bold');
      doc.setFontSize(11 * k);
      setText(doc, CFG.color.accent);
      safeText(doc, num, cx - 70, y, { align: 'left' });

      doc.setFont('times', 'normal');
      doc.setFontSize(11 * k);
      setText(doc, CFG.color.textBase);
      safeText(doc, song.title, cx - 60, y, { align: 'left' });

      doc.setFont('times', 'italic');
      doc.setFontSize(9 * k);
      setText(doc, CFG.color.textMuted);
      /* v3.6.6: si el caller pasó un _slotLabel (ej: "Entrada de la Novia"
         para SetList Bodas), lo preferimos sobre el moment del cancionero
         (ej: "Bodas"). Esto permite que el mismo builder genere PDFs para
         SetList Dominical (con momento litúrgico) y SetList Bodas (con
         slot de boda) sin lógica condicional. */
      var indexLabel = song._slotLabel || song.moment;
      safeText(doc, indexLabel, cx + 70, y, { align: 'right' });

      y += paso;
    });

    /* Pie de portada — coherente con el footer del resto de páginas */
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    setText(doc, CFG.color.accent);
    safeText(doc, '\u2022   \u2022   \u2022', cx, CFG.pageHeight - 22, { align: 'center' });

    doc.setFont('times', 'italic');
    doc.setFontSize(9);
    setText(doc, CFG.color.textMuted);
    safeText(doc, 'Cantamos al Amor de los Amores',
             cx, CFG.pageHeight - 14, { align: 'center' });
  }

  function drawDecorativeRule(doc, cx, y) {
    setDraw(doc, CFG.color.accent);
    doc.setLineWidth(0.3);
    doc.line(cx - 30, y, cx - 4, y);
    doc.line(cx + 4, y, cx + 30, y);
    setFill(doc, CFG.color.accent);
    doc.circle(cx, y, 0.7, 'F');
  }

  /* ============================================================
     CABECERA Y PIE DE PÁGINAS INTERIORES
     ============================================================ */

  function drawPageChrome(doc, pageNum, total, sigue) {
    if (tema) { tema.marco(doc, UTIL, pageNum, total, sigue); return; }

    /* Cabecera */
    setDraw(doc, CFG.color.divider);
    doc.setLineWidth(0.2);
    doc.line(CFG.marginX, 11, CFG.pageWidth - CFG.marginX, 11);

    doc.setHeaderFont('normal');
    doc.setFontSize(7);
    setText(doc, CFG.color.textMuted);
    doc.setCharSpace(0.8);
    safeText(doc, 'CORO PACEM DEUS', CFG.marginX, 9);
    doc.setCharSpace(0);

    doc.setFont('times', 'normal');
    doc.setFontSize(8);
    setText(doc, CFG.color.textMuted);
    const pageStr = String(pageNum).padStart(2, '0') + ' / ' + String(total).padStart(2, '0');
    safeText(doc, pageStr, CFG.pageWidth - CFG.marginX, 9, { align: 'right' });

    if (sigue) {
      doc.setFont('times', 'italic');
      doc.setFontSize(8.5);
      setText(doc, CFG.color.textSoft);
      safeText(doc, sigue, CFG.pageWidth / 2, 9, { align: 'center' });
    }

    /* Pie */
    const cx = CFG.pageWidth / 2;
    const y = CFG.pageHeight - 12;

    setDraw(doc, CFG.color.divider);
    doc.setLineWidth(0.2);
    doc.line(CFG.marginX, y - 4, CFG.pageWidth - CFG.marginX, y - 4);

    doc.setFont('times', 'italic');
    doc.setFontSize(7.5);
    setText(doc, CFG.color.textMuted);
    safeText(doc, 'Cantamos al Amor de los Amores', cx, y, { align: 'center' });
  }

  /* ============================================================
     ENCABEZADO DE CANTO — badge dorado + título Cinzel + tag verde
     ============================================================ */

  function drawSongHeader(doc, song, number, y) {
    if (tema) return tema.cabeceraCanto(doc, UTIL, song, number, y);

    const cx = CFG.pageWidth / 2;

    /* Badge circular dorado con número */
    const badgeR = 5.5;
    const badgeY = y + 8;
    const numStr = String(number).padStart(2, '0');

    setFill(doc, CFG.color.accent);
    doc.circle(cx, badgeY, badgeR, 'F');

    setDraw(doc, CFG.color.accentDeep);
    doc.setLineWidth(0.3);
    doc.circle(cx, badgeY, badgeR, 'S');

    doc.setHeaderFont('bold');
    doc.setFontSize(10);
    setText(doc, CFG.color.white);
    safeText(doc, numStr, cx, badgeY + 1.4, { align: 'center' });

    /* Título en Cinzel UPPERCASE */
    doc.setHeaderFont('bold');
    tituloQueCabe(doc, song.title.toUpperCase(), CFG.font.titleSize, 0.6);
    setText(doc, CFG.color.textStrong);
    centrado(doc, song.title.toUpperCase(), cx, y + 23, 0.6);

    /* Tag verde litúrgico con momento (o con slot label si fue
       provisto por el caller — ver _slotLabel arriba). */
    drawLiturgicalTag(doc, cx, y + 30, song._slotLabel || song.moment);

    return y + 40;
  }

  /* Deja puesto el mayor tamaño, hasta `max`, con el que el título cabe. */
  function tituloQueCabe(doc, texto, max, espacio) {
    const limpio = sanitizeText(texto), ancho = CFG.pageWidth - CFG.marginX * 2;
    let tam = max;
    for (; tam > 9; tam -= 0.5) {
      doc.setFontSize(tam);
      if (doc.getTextWidth(limpio) + (limpio.length - 1) * espacio <= ancho) break;
    }
    doc.setFontSize(tam);
  }

  function drawLiturgicalTag(doc, cx, y, label) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    const text = label.toUpperCase();
    const charSpacing = 0.4; /* en mm (unidad del documento) */

    /* getTextWidth ignora char-spacing — sumamos a mano:
       (n-1) gaps adicionales de tamaño charSpacing entre cada par de chars. */
    doc.setCharSpace(0);
    const baseWidth = doc.getTextWidth(sanitizeText(text));
    const extraSpace = Math.max(0, text.length - 1) * charSpacing;
    const textWidth = baseWidth + extraSpace;

    const padX = 5;
    const padY = 1.6;
    const tagW = textWidth + padX * 2;
    const tagH = 4.8;

    setFill(doc, CFG.color.liturgical);
    doc.roundedRect(cx - tagW / 2, y - tagH + padY, tagW, tagH, 1.4, 1.4, 'F');

    setText(doc, CFG.color.white);
    centrado(doc, text, cx, y, charSpacing);
  }

  /* ============================================================
     RENDER DE CANTO COMPLETO
     ============================================================ */

  function drawSong(doc, song, number, total, withChords) {
    paintPageBackground(doc);
    let y = CFG.marginTop;
    y = drawSongHeader(doc, song, number, y);
    y += 6;

    conEscala(encaje(doc, song, withChords, y), function () {
      cuerpo(doc, song, withChords, y);
    });
  }

  function cuerpo(doc, song, withChords, y) {
    return withChords ? drawSongWithChords(doc, song, y) : drawSongLyrics(doc, song, y);
  }

  /* ============================================================
     ENCAJE — cuánto achicar la letra de un canto (1 = nada)
     ============================================================ */

  const ESCALA_MIN = 0.88;          /* 9,9 pt en letras y 8,4 en acordes */
  const ESCALA_MIN_ANCHO = 0.75;    /* solo para un verso que no cabe a lo ancho */
  let saltos = 0;                   /* páginas añadidas; lo cuenta pageBreak */

  /* Letra e interlínea a escala mientras dura fn. Sin cambios si e = 1. */
  function conEscala(e, fn) {
    const f = CFG.font, s = CFG.space;
    if (e !== 1) {
      CFG.font = Object.assign({}, f, { lyricSize: f.lyricSize * e, chordSize: f.chordSize * e, sectionSize: f.sectionSize * Math.max(e, 0.94) });
      CFG.space = Object.assign({}, s, { lineHeight: s.lineHeight * e, chordLineH: s.chordLineH * e, blockBottom: s.blockBottom * e, sectionMarginT: s.sectionMarginT * e, sectionMarginB: s.sectionMarginB * e });
    }
    try { return fn(); }
    finally { CFG.font = f; CFG.space = s; }
  }

  /* Un doc que no dibuja: para ensayar con las mismas funciones. */
  const EN_SECO = new Proxy({}, {
    get: function (_, k) { return k === 'getTextWidth' ? function () { return 0; } : function () { return EN_SECO; }; }
  });

  function paginasDe(song, withChords, y, e) {
    const t = tema, antes = saltos;
    tema = null; saltos = 0;
    try { conEscala(e, function () { cuerpo(EN_SECO, song, withChords, y); }); return saltos; }
    finally { tema = t; saltos = antes; }
  }

  function anchoMayor(doc, song, withChords) {
    let m = 0;
    const acordes = withChords ? elementosDe(song) : null;
    if (acordes) {
      doc.setFontSize(CFG.font.chordSize);
      acordes.forEach(function (el) {
        let antes = 0;
        if (el.type === 'intro-line') {
          const r = sanitizeText(rotuloMayusculas(el.label));
          doc.setHeaderFont('bold');
          antes = doc.getTextWidth(r) + r.length * 0.5 + 3;
        } else if (el.type !== 'chord-line' && el.type !== 'lyric-line') return;
        doc.setFont('courier', 'normal');
        m = Math.max(m, antes + doc.getTextWidth(sanitizeText(el.text || el.chords)));
      });
    } else {
      doc.setFontSize(CFG.font.lyricSize);
      window.PDFParser.parseBodyHtml(song.body_html).forEach(function (b) {
        if (b.type === 'note' || b.type === 'ornament') return;   /* no escalan */
        const coro = b.type === window.PDFParser.BLOCK_TYPES.CHORUS;
        doc.setFont('times', coro ? 'bolditalic' : 'normal');
        b.lines.forEach(function (l) { m = Math.max(m, doc.getTextWidth(sanitizeText(l)) + (coro ? 11 : 2)); });
      });
    }
    return m;
  }

  function encaje(doc, song, withChords, y) {
    const util = CFG.pageWidth - CFG.marginX * 2;
    const ancho = Math.max(ESCALA_MIN_ANCHO, Math.min(1, util / (anchoMayor(doc, song, withChords) || 1)));
    const base = paginasDe(song, withChords, y, ancho);
    if (base === 0) return ancho;
    for (let e = Math.min(ancho, 0.99); e >= ESCALA_MIN - 0.001; e -= 0.01) {
      if (paginasDe(song, withChords, y, e) < base) return e;
    }
    return ancho;
  }

  /* ============================================================
     RENDER COMPACTO PARA PARES INSTRUMENTALES
     ============================================================
     v3.6.6r6: Cuando hay 2 cantos instrumentales contiguos (típicamente
     "Ingreso del Novio" + "Entrada de la Novia"), comparten página
     dividida horizontalmente en mitades. Cada mitad tiene:
       - Badge numérico circular (igual al normal)
       - Título en Cinzel UPPERCASE
       - Tag verde con el slot label
       - Aviso visual "Pieza instrumental"
     Sin estrofas/coros (los instrumentales no tienen letra).

     La división vertical incluye una línea ornamental al medio para
     separar visualmente las dos piezas y evitar que se confundan
     como si fueran una sola.
     ============================================================ */
  function drawInstrumentalPair(doc, songA, songB, numberA, total) {
    paintPageBackground(doc);

    /* Cada canto ocupa la mitad vertical de la zona útil de la página.
       midPoint = línea horizontal divisoria. */
    var topZoneStart    = CFG.marginTop;
    var midPoint        = (CFG.pageHeight - CFG.marginBottom + CFG.marginTop) / 2;
    var bottomZoneStart = midPoint + 8; // pequeño gap visual tras el separador

    /* ── Mitad superior: songA ─────────────────────────────────── */
    drawCompactInstrumentalSong(doc, songA, numberA, topZoneStart);

    /* ── Separador ornamental al medio ─────────────────────────── */
    drawOrnamentalDivider(doc, midPoint);

    /* ── Mitad inferior: songB ─────────────────────────────────── */
    drawCompactInstrumentalSong(doc, songB, numberA + 1, bottomZoneStart);
  }

  /**
   * Render compacto de un canto instrumental en la posición Y dada.
   * Usa la misma estética que drawSongHeader pero más vertical-eficiente:
   * el badge, título y tag se concentran en menos espacio vertical, y
   * después se agrega un aviso "Pieza instrumental" en lugar de letra.
   */
  function drawCompactInstrumentalSong(doc, song, number, y) {
    if (tema) { tema.instrumental(doc, UTIL, song, number, y); return; }

    var cx = CFG.pageWidth / 2;
    var numStr = String(number).padStart(2, '0');

    /* Badge dorado más pequeño que el normal (4mm en lugar de 5.5mm) */
    var badgeR = 4.5;
    var badgeY = y + 6;

    setFill(doc, CFG.color.accent);
    doc.circle(cx, badgeY, badgeR, 'F');

    setDraw(doc, CFG.color.accentDeep);
    doc.setLineWidth(0.3);
    doc.circle(cx, badgeY, badgeR, 'S');

    doc.setHeaderFont('bold');
    doc.setFontSize(9);
    setText(doc, CFG.color.white);
    safeText(doc, numStr, cx, badgeY + 1.2, { align: 'center' });

    /* Título Cinzel UPPERCASE — más pequeño que en página completa */
    doc.setHeaderFont('bold');
    tituloQueCabe(doc, song.title.toUpperCase(), CFG.font.titleSize - 2, 0.5);
    setText(doc, CFG.color.textStrong);
    centrado(doc, song.title.toUpperCase(), cx, y + 18, 0.5);

    /* Tag verde con slot label */
    drawLiturgicalTag(doc, cx, y + 25, song._slotLabel || song.moment);

    /* Aviso "Pieza instrumental" — replicado del CSS web */
    doc.setFont('times', 'italic');
    doc.setFontSize(11);
    setText(doc, CFG.color.textMuted);
    safeText(doc, 'Pieza instrumental', cx, y + 43, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    setText(doc, CFG.color.textMuted);
    safeText(doc, 'Sin letra — solo acompañamiento musical',
             cx, y + 51, { align: 'center' });
  }

  /**
   * Separador ornamental horizontal al medio de la página, para dividir
   * los 2 instrumentales que comparten hoja. Estética coherente con el
   * filete dorado de la portada (drawDecorativeRule).
   */
  function drawOrnamentalDivider(doc, y) {
    if (tema) { tema.divisor(doc, UTIL, y); return; }

    var cx = CFG.pageWidth / 2;

    /* Filetes laterales dorados con punto central decorativo */
    setDraw(doc, CFG.color.accent);
    doc.setLineWidth(0.3);
    doc.line(CFG.marginX + 10, y, cx - 5, y);
    doc.line(cx + 5, y, CFG.pageWidth - CFG.marginX - 10, y);

    /* Punto central */
    setFill(doc, CFG.color.accent);
    doc.circle(cx, y, 0.8, 'F');
  }

  /* Espacio disponible vertical en la página actual */
  function availableSpace(y) {
    return CFG.pageHeight - CFG.marginBottom - 6 - y;
  }

  /* Hacer page-break y devolver la nueva Y. Pinta fondo de la nueva página. */
  function pageBreak(doc) {
    saltos++;
    doc.addPage();
    paintPageBackground(doc);
    return CFG.marginTop;
  }

  /* ============================================================
     MODO LETRAS — paginación inteligente por bloques
     ============================================================ */

  function drawSongLyrics(doc, song, y) {
    const blocks = window.PDFParser.parseBodyHtml(song.body_html);

    /* Estimar altura por tipo */
    function estimateBlockHeight(block) {
      if (block.type === 'ornament') return 11;
      if (block.type === 'note')     return 8;
      if (block.type === 'lp-section') return CFG.space.lineHeight + 1.5;
      const lineH = CFG.space.lineHeight;
      const padding = (block.type === 'chorus') ? 6 : 0;
      return block.lines.length * lineH + padding + CFG.space.blockBottom;
    }

    const MIN_LINES_BEFORE_BREAK = 2; /* mínimo de líneas si partimos un bloque */

    const hojas = saltos;
    const hojaEntera = CFG.pageHeight - CFG.marginTop - CFG.marginBottom - 6;
    let vacia = true;                /* bajo la cabecera, solo notas o rótulos */
    blocks.forEach(function (block, n) {
      const blockH = estimateBlockHeight(block);
      const sig = blocks[n + 1];

      /* Un rótulo («Estrofa 1», «Coro») va siempre con lo que sigue: entero si
         cabe en una hoja; si no, con sus dos primeros versos. */
      if (block.type === 'lp-section' && sig && !(vacia && saltos === hojas)) {
        let junto = blockH + estimateBlockHeight(sig);
        if (junto > hojaEntera) junto = blockH + CFG.space.lineHeight * MIN_LINES_BEFORE_BREAK + 4;
        if (junto > availableSpace(y)) y = pageBreak(doc);
      }
      const avail = availableSpace(y);

      /* El ornamento final nunca estrena página: si no cabe, sobra. */
      if (block.type === 'ornament' && n === blocks.length - 1) {
        if (avail >= 6) y = drawLyricBlock(doc, block, y);
        return;
      }

      /* Bloques cortos (ornament, note) o que caben enteros: dibujar normal */
      if (blockH <= avail) {
        y = drawLyricBlock(doc, block, y);
        /* La caja del coro sube 4 mm: aire para que no pise la nota. */
        if (block.type === 'note' && sig && sig.type === 'chorus') y += 3;
        if (block.type !== 'note' && block.type !== 'lp-section') vacia = false;
        return;
      }

      /* Bloque NO cabe entero. Decisión:
         - Si cabe entero en una página nueva → saltar página. */
      /* ... salvo que la cabecera del canto se quedara sola. */
      const cabeceraSola = vacia && saltos === hojas;
      vacia = false;
      if (!cabeceraSola && blockH <= hojaEntera) {
        y = pageBreak(doc);
        y = drawLyricBlock(doc, block, y);
        return;
      }

      /* Bloque más grande que una página entera (caso muy raro): partir por
         líneas, manteniendo MIN_LINES_BEFORE_BREAK juntas. */
      y = drawLyricBlockWithSplit(doc, block, y, MIN_LINES_BEFORE_BREAK);
    });
    return y;
  }

  /**
   * Dibuja un bloque entero (sin partir). Asume que cabe en la página actual.
   */
  function drawLyricBlock(doc, block, y) {
    const PDFParser = window.PDFParser;

    if (block.type === PDFParser.BLOCK_TYPES.ORNAMENT && tema) {
      tema.ornamento(doc, UTIL, y);
      return y + 11;
    }

    if (block.type === PDFParser.BLOCK_TYPES.ORNAMENT) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(11);
      setText(doc, CFG.color.accent);
      safeText(doc, '\u2022    \u2022    \u2022',
               CFG.pageWidth / 2, y + 5, { align: 'center' });
      return y + 11;
    }

    if (block.type === PDFParser.BLOCK_TYPES.NOTE) {
      doc.setFont('times', 'italic');
      doc.setFontSize(CFG.font.noteSize);
      setText(doc, CFG.color.textSoft);
      safeText(doc, block.lines[0] || '',
               CFG.pageWidth / 2, y + 3, { align: 'center' });
      return y + 8;
    }

    if (block.type === PDFParser.BLOCK_TYPES.LP_SECTION) {
      doc.setHeaderFont('bold');
      doc.setFontSize(9);
      setText(doc, CFG.color.section);
      doc.setCharSpace(0.6);
      safeText(doc, block.lines.join(' '), CFG.marginX + 2, y);
      doc.setCharSpace(0);
      return y + CFG.space.lineHeight + 1.5;
    }

    const isChorus = (block.type === PDFParser.BLOCK_TYPES.CHORUS);

    if (isChorus) {
      /* Caja del coro: fondo cream + barra dorada lateral */
      const padTop = 2;
      const padBot = 2;
      const padLeft = 8;
      const blockH = block.lines.length * CFG.space.lineHeight + padTop + padBot;

      /* La caja empieza 4 mm sobre la línea base: así deja el mismo aire
         arriba que abajo. Antes el verso siguiente quedaba pegado a ella. */
      const caja = y - 4;
      setFill(doc, CFG.color.bgCardSoft);
      doc.rect(CFG.marginX, caja, CFG.pageWidth - CFG.marginX * 2, blockH, 'F');

      setFill(doc, CFG.color.accent);
      doc.rect(CFG.marginX, caja, 1.4, blockH, 'F');

      doc.setFont('times', 'bolditalic');
      doc.setFontSize(CFG.font.lyricSize);
      setText(doc, CFG.color.textStrong);

      let lineY = caja + padTop + CFG.space.lineHeight * 0.72;
      block.lines.forEach(function (line) {
        safeText(doc, line, CFG.marginX + padLeft, lineY);
        lineY += CFG.space.lineHeight;
      });

      return y + blockH + 3;
    }

    /* Estrofa */
    doc.setFont('times', 'normal');
    doc.setFontSize(CFG.font.lyricSize);
    setText(doc, CFG.color.textBase);

    block.lines.forEach(function (line) {
      safeText(doc, line, CFG.marginX + 2, y);
      y += CFG.space.lineHeight;
    });

    return y + CFG.space.blockBottom;
  }

  /**
   * Dibuja un bloque enorme partiéndolo entre páginas, con orphan/widow
   * control: nunca deja menos de minLines en cada parte.
   */
  function drawLyricBlockWithSplit(doc, block, y, minLines) {
    const PDFParser = window.PDFParser;
    const isChorus = (block.type === PDFParser.BLOCK_TYPES.CHORUS);

    let i = 0;
    const total = block.lines.length;

    while (i < total) {
      const linesAvail = Math.floor(availableSpace(y) / CFG.space.lineHeight);
      let linesToDraw = Math.min(linesAvail, total - i);

      /* Asegurar que las líneas restantes después de esta página sean ≥ minLines.
         Si no, reducir las que dibujamos ahora para empujar más a la siguiente. */
      if (total - i - linesToDraw > 0 && total - i - linesToDraw < minLines) {
        linesToDraw = Math.max(0, total - i - minLines);
      }

      if (linesToDraw < minLines && i === 0) {
        /* Ni siquiera podemos dibujar minLines en la primera parte: salta página */
        y = pageBreak(doc);
        continue;
      }

      if (linesToDraw === 0) {
        y = pageBreak(doc);
        continue;
      }

      const partialBlock = {
        type: block.type,
        lines: block.lines.slice(i, i + linesToDraw)
      };
      y = drawLyricBlock(doc, partialBlock, y);
      i += linesToDraw;

      if (i < total) {
        y = pageBreak(doc);
      }
    }

    return y;
  }

  /* ============================================================
     MODO CON ACORDES — paginación por SECCIONES
     ============================================================ */

  /* Elementos del canto con acordes, o null si no hay nada que dibujar (sin
     acordes, o solo el título). */
  function elementosDe(song) {
    const els = window.PDFParser.parseChordsHtml(song.chords_html);
    return els.some(function (el) { return el.type !== 'blank'; }) ? els : null;
  }

  function drawSongWithChords(doc, song, y) {
    const elements = elementosDe(song);
    if (!elements) {
      doc.setFont('times', 'italic');
      doc.setFontSize(CFG.font.lyricSize);
      setText(doc, CFG.color.textSoft);
      safeText(doc, '(Sin acordes registrados para este canto.)',
               CFG.marginX, y);
      y += 6;
      return drawSongLyrics(doc, song, y);
    }

    /* Agrupar elementos en SECCIONES atómicas:
       cada sección es {label, items[]}. label puede ser null (preludio
       antes del primer marcador, ej. nota de tonalidad). */
    const sections = groupChordElementsBySection(elements);

    /* Constantes de paginación:
       - sectionLabelHeight: altura aproximada del label de sección
       - itemHeight: altura típica de chord-line + lyric-line
       - MIN_PAIRS_PER_BREAK: mínimo de pares chord+lyric a mantener juntos */
    const MIN_PAIRS_AFTER_LABEL = 2; /* tras "ESTROFA 1" deben caber ≥ 2 pares */
    const MIN_PAIRS_PER_BREAK   = 2; /* nunca dejar 1 par solo en una página  */

    const hojas = saltos;
    let vacia = true;                /* aún no hay nada bajo la cabecera */
    sections.forEach(function (section, n) {
      /* Un rótulo sin contenido propio («INTERLUDIO Y MODULACIÓN») acompaña a
         la sección que sigue: no se queda solo al final de la página. */
      if (section.label && sinContenido(section) && !(vacia && saltos === hojas)) {
        let k = n, junto = 0;
        while (k < sections.length && sinContenido(sections[k])) junto += altoSeccion(sections[k++]);
        const sigue = sections[k];
        if (sigue) {
          const entera = junto + altoSeccion(sigue);
          if (entera > availableSpace(y) &&
              (entera <= CFG.pageHeight - CFG.marginTop - CFG.marginBottom - 6 ||
               junto + minimoSeccion(sigue, MIN_PAIRS_AFTER_LABEL) > availableSpace(y))) y = pageBreak(doc);
        }
      }
      const cabeceraSola = vacia && saltos === hojas;
      y = drawChordSection(doc, section, y,
                           MIN_PAIRS_AFTER_LABEL, MIN_PAIRS_PER_BREAK, cabeceraSola);
      if (section.items.some(function (el) { return el.type === 'chord-line' || el.type === 'lyric-line'; })) vacia = false;
    });
    return y;
  }

  function sinContenido(section) {
    return section.items.every(function (el) { return el.type === 'blank'; });
  }

  function altoRotulo(section) {
    return section.label ? (CFG.space.sectionMarginT + CFG.space.sectionMarginB + 4) : 0;
  }

  /* Cuántos elementos hay sin contar los renglones en blanco del final, que
     separan de lo que sigue pero no necesitan sitio. */
  function utiles(items) {
    let n = items.length;
    while (n && items[n - 1].type === 'blank') n--;
    return n;
  }

  function altoSeccion(section) {
    return altoRotulo(section) + estimateChordItemsHeight(section.items.slice(0, utiles(section.items)));
  }

  /* Rótulo y sus `pares` primeros versos con acordes. */
  function minimoSeccion(section, pares) {
    const it = section.items, fin = utiles(it);
    let k = 0, versos = 0;
    while (k < fin && versos < pares) {
      const g = couplingGroupSize(it, k);
      if (it[k].type === 'chord-line' || it[k].type === 'lyric-line') versos++;
      k += g;
    }
    return altoRotulo(section) + estimateChordItemsHeight(it.slice(0, k));
  }

  /* Mayúsculas para un rótulo, sin tocar los acordes que nombre: «ESTROFA 2
     (REb)» y no «(REB)»; en la notación de la casa «Lam» y «LAM» no son igual. */
  function rotuloMayusculas(t) {
    return t.split(/([\s()\/,:;.>-]+)/).map(function (p) {
      return /^(DO|RE|MI|FA|SOL|LA|SI)b\d*$/.test(p) || /^(Do|Re|Mi|Fa|Sol|La|Si)[#b]?m\d*$/.test(p) ? p : p.toUpperCase();
    }).join('');
  }

  /**
   * Agrupa los elementos parseados de chords_html en secciones atómicas.
   * Una sección comienza con un elemento 'section' (etiqueta CORO/ESTROFA)
   * y contiene todos los elementos hasta la siguiente etiqueta.
   * Los elementos previos a la primera 'section' van en una sección con label=null.
   */
  function groupChordElementsBySection(elements) {
    const sections = [];
    let current = { label: null, items: [] };

    elements.forEach(function (el) {
      if (el.type === 'section') {
        /* Si la sección actual tiene contenido o un label, cerrarla */
        if (current.label || current.items.length > 0) {
          sections.push(current);
        }
        current = { label: el.text, items: [] };
      } else {
        current.items.push(el);
      }
    });

    if (current.label || current.items.length > 0) {
      sections.push(current);
    }

    return sections;
  }

  /**
   * Dibuja una sección completa con paginación inteligente.
   *
   * Algoritmo:
   *  1) Si la sección entera cabe en la página actual → dibujar.
   *  2) Si no cabe pero cabe en una página nueva → page-break + dibujar.
   *  3) Si la sección es más grande que una página → partir, manteniendo
   *     siempre MIN_PAIRS_PER_BREAK pares chord+lyric juntos a cada lado.
   */
  function drawChordSection(doc, section, y, minPairsAfterLabel, minPairsPerBreak, cabeceraSola) {
    if (cabeceraSola === undefined) cabeceraSola = false;
    /* Calcular altura total de la sección */
    const totalH = altoSeccion(section);

    /* Determinar si cabe en la página actual */
    if (totalH <= availableSpace(y)) {
      /* Cabe entera → dibujar normal */
      if (section.label) y = drawSectionLabel(doc, section.label, y);
      y = drawChordItems(doc, section.items, y);
      return y;
    }

    /* No cabe entera. Verificar si la podemos meter completa en página nueva. */
    const fullPageAvail = CFG.pageHeight - CFG.marginTop - CFG.marginBottom - 6;
    if (totalH <= fullPageAvail && !cabeceraSola) {
      /* Cabe en página nueva → saltar */
      y = pageBreak(doc);
      if (section.label) y = drawSectionLabel(doc, section.label, y);
      y = drawChordItems(doc, section.items, y);
      return y;
    }

    /* La sección es más grande que una página entera. Hay que partirla.
       Estrategia: si hay label, dibujarlo + asegurar que mínimo
       minPairsAfterLabel pares chord+lyric quepan tras él. Después
       avanzar partiendo por bloques de pares chord+lyric. */

    /* Asegurar espacio para label + minPairsAfterLabel pares.
       Cada "par" típico = 2 líneas (chord + lyric) = ~ 9-10mm. */
    const minSpaceForLabelAndMinPairs = minimoSeccion(section, minPairsAfterLabel);

    if (section.label && availableSpace(y) < minSpaceForLabelAndMinPairs) {
      y = pageBreak(doc);
    }

    if (section.label) {
      y = drawSectionLabel(doc, section.label, y);
    }

    y = drawChordItemsWithSplit(doc, section.items, y, minPairsPerBreak);
    return y;
  }

  /* Estimar altura de un array de items chord/lyric/note/intro/blank */
  function estimateChordItemsHeight(items) {
    return items.reduce(function (h, el) { return h + altoItem(el); }, 0);
  }

  /* Lo que avanza drawChordItem con cada elemento. Única definición. */
  function altoItem(el) {
    if (el.type === 'blank')      return 2;
    if (el.type === 'note')       return 6;
    if (el.type === 'intro-line') return CFG.space.chordLineH + 1;
    if (el.type === 'chord-line') return CFG.space.chordLineH;
    if (el.type === 'lyric-line') return CFG.space.chordLineH + 0.5;
    return 2;
  }

  /* Dibuja la etiqueta de sección (CORO, ESTROFA 1, etc.) */
  function drawSectionLabel(doc, label, y) {
    doc.setHeaderFont('bold');
    doc.setFontSize(CFG.font.sectionSize);
    setText(doc, CFG.color.section);
    doc.setCharSpace(1.3);
    const labelUp = rotuloMayusculas(label);
    safeText(doc, labelUp, CFG.marginX, y + CFG.space.sectionMarginT);
    doc.setCharSpace(0);

    /* Filete dorado debajo */
    setDraw(doc, CFG.color.accent);
    doc.setLineWidth(0.4);
    doc.setCharSpace(0);
    const limpio = sanitizeText(labelUp);
    const tw = doc.getTextWidth(limpio) + (limpio.length - 1) * 1.3 + 1;
    doc.line(CFG.marginX,
             y + CFG.space.sectionMarginT + 2,
             CFG.marginX + tw,
             y + CFG.space.sectionMarginT + 2);

    return y + CFG.space.sectionMarginT + CFG.space.sectionMarginB + 4;
  }

  /* Dibuja items chord/lyric/note/blank dentro de la página actual.
     Asume que todo cabe — si no, usa drawChordItemsWithSplit. */
  function drawChordItems(doc, items, y) {
    items.forEach(function (el) {
      y = drawChordItem(doc, el, y);
    });
    return y;
  }

  /**
   * Dibuja items partiendo entre páginas con orphan/widow control.
   *
   * Conceptualmente agrupamos los items en "pares" (chord-line + lyric-line)
   * y dibujamos respetando minPairsPerBreak: si nos queda solo 1 par para
   * la página siguiente, mejor empujamos la última pareja a la siguiente
   * para evitar viudas.
   */
  function drawChordItemsWithSplit(doc, items, y, minPairsPerBreak) {
    /* Identificar índices de "pares" — un par es chord-line+lyric-line
       o lyric-line solo o chord-line solo, agrupado por proximidad.
       Para simplificar, tratamos cada chord-line y cada lyric-line como
       una unidad atómica. La regla simple: nunca cortar entre una
       chord-line y la lyric-line inmediatamente siguiente, ni viceversa. */

    /* Dónde empieza el último tramo que debe viajar junto: minPairsPerBreak
       pares. Si no cabe entero, se salta antes de él y no a su mitad. */
    const cortes = [];
    for (let k = 0; k < items.length; k += couplingGroupSize(items, k)) if (items[k].type !== 'blank') cortes.push(k);
    const cola = cortes.length > minPairsPerBreak ? cortes[cortes.length - minPairsPerBreak] : -1;
    const fin = utiles(items);

    let i = 0;
    while (i < fin) {
      if (i === cola && estimateChordItemsHeight(items.slice(i, fin)) > availableSpace(y)) y = pageBreak(doc);
      /* Una página nueva no empieza con un renglón en blanco. */
      if (items[i].type === 'blank' && y === CFG.marginTop) { i++; continue; }

      /* Espacio que ocupa el item actual + posiblemente el siguiente
         (si están "atados" — chord seguido de lyric o viceversa) */
      const groupSize = couplingGroupSize(items, i);
      const groupHeight = computeGroupHeight(items, i, groupSize);

      if (groupHeight > availableSpace(y)) {
        /* No cabe el grupo atado → page-break */
        y = pageBreak(doc);
        continue;
      }

      /* Dibuja el grupo atado */
      for (let k = 0; k < groupSize; k++) {
        y = drawChordItem(doc, items[i + k], y);
      }
      i += groupSize;
    }

    return y + estimateChordItemsHeight(items.slice(fin));
  }

  /**
   * Devuelve el tamaño del "grupo atado" empezando en idx.
   * Reglas:
   *   - chord-line seguida de lyric-line → grupo de 2
   *   - lyric-line seguida de chord-line → grupo de 2 (acordes que continúan)
   *   - blank → grupo de 1
   *   - note → grupo de 1
   *   - cualquier otra cosa → grupo de 1
   */
  function couplingGroupSize(items, idx) {
    if (idx >= items.length) return 0;
    const cur = items[idx];
    const next = items[idx + 1];
    if (!next) return 1;

    if (cur.type === 'chord-line' && next.type === 'lyric-line') return 2;
    if (cur.type === 'lyric-line' && next.type === 'chord-line') return 2;

    return 1;
  }

  function computeGroupHeight(items, idx, size) {
    return estimateChordItemsHeight(items.slice(idx, idx + size));
  }

  /* Dibuja UN solo item (sin paginación — debe haber sido validado antes) */
  function drawChordItem(doc, el, y) {
    if (el.type === 'blank') {
      return y + 2;
    }

    if (el.type === 'note') {
      doc.setFont('times', 'italic');
      doc.setFontSize(CFG.font.noteSize);
      setText(doc, CFG.color.textSoft);
      safeText(doc, el.text, CFG.marginX, y + 1.5);
      return y + 6;
    }

    if (el.type === 'intro-line') {
      /* Label (e.g. "INTRO:") en Cinzel UPPERCASE dorado oscuro
         seguido de los acordes en courier bold dorado, en la misma línea. */
      doc.setHeaderFont('bold');
      doc.setFontSize(CFG.font.chordSize);
      setText(doc, CFG.color.accentDeep);
      doc.setCharSpace(0.5);
      const labelText = rotuloMayusculas(el.label);
      safeText(doc, labelText, CFG.marginX, y);
      /* Calcular ancho del label (jsPDF ignora char-spacing en getTextWidth) */
      const baseW = doc.getTextWidth(sanitizeText(labelText));
      const extraW = Math.max(0, labelText.length - 1) * 0.5;
      const labelWidth = baseW + extraW;
      doc.setCharSpace(0);

      /* Acordes después del label */
      doc.setFont('courier', 'bold');
      setText(doc, CFG.color.chord);
      safeText(doc, el.chords, CFG.marginX + labelWidth + 3, y);

      return y + CFG.space.chordLineH + 1;
    }

    if (el.type === 'chord-line') {
      doc.setFont('courier', 'bold');
      doc.setFontSize(CFG.font.chordSize);
      setText(doc, CFG.color.chord);
      safeText(doc, el.text, CFG.marginX, y);
      return y + CFG.space.chordLineH;
    }

    if (el.type === 'lyric-line') {
      doc.setFont('courier', 'normal');
      doc.setFontSize(CFG.font.chordSize);
      setText(doc, CFG.color.textBase);
      safeText(doc, el.text, CFG.marginX, y);
      return y + CFG.space.chordLineH + 0.5;
    }

    return y + 2;
  }

  /* ============================================================
     UTILIDADES DE FECHA
     ============================================================ */

  /* v3.6.7r31: el domingo lo define el módulo 21 (window.PDSunday), que es
     el dueño del calendario litúrgico. Aquí sólo se consume.

     Antes esta función tenía su propia cuenta —con `|| 7`, que en domingo
     saltaba al SIGUIENTE— mientras la tarjeta y el fondo de la web devolvían
     HOY. El resultado era que un domingo el sitio mostraba una ilustración y
     el PDF anunciaba otra fecha con otra ilustración. La causa no era la
     fórmula sino tener tres copias, así que ahora hay una sola.

     El respaldo replica la definición porque este módulo debe seguir dando un
     PDF aunque el 21 no haya cargado; es el único sitio donde se repite y por
     eso queda marcado. */
  function nextSunday() {
    if (window.PDSunday && typeof window.PDSunday.date === 'function') {
      return window.PDSunday.date();
    }
    /* respaldo — misma definición que window.PDSunday */
    const d = new Date();
    const dy = d.getDay(); /* 0 = domingo */
    d.setDate(d.getDate() + (dy === 0 ? 0 : 7 - dy));
    return d;
  }

  /** El mismo domingo que formatNextSunday, como clave 'AAAA-MM-DD'. */
  function nextSundayKey() {
    const d = nextSunday();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + mm + '-' + dd;
  }

  function formatNextSunday() {
    const sunday = nextSunday();

    const meses = [
      'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
      'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'
    ];
    return 'Domingo, ' + sunday.getDate() + ' de ' + meses[sunday.getMonth()] +
           ' de ' + sunday.getFullYear();
  }

  /**
   * v3.6.6: Formatea una fecha YYYY-MM-DD a formato español elegante para
   * usar en el PDF de bodas. Ejemplo:
   *   '2026-06-13' → 'Sábado, 13 de junio de 2026'
   *
   * Calculamos el día de la semana en hora local — la entrada es solo
   * fecha, sin hora, así que el riesgo de drift por timezone es nulo
   * mientras parseemos como local (no UTC).
   */
  function formatBodaDate(yyyyMmDd) {
    if (!yyyyMmDd || !/^\d{4}-\d{2}-\d{2}$/.test(yyyyMmDd)) {
      return yyyyMmDd || '';
    }
    var parts = yyyyMmDd.split('-');
    var d = new Date(parseInt(parts[0], 10),
                     parseInt(parts[1], 10) - 1,
                     parseInt(parts[2], 10));
    var dias = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
    var meses = [
      'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
      'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'
    ];
    return dias[d.getDay()] + ', ' + d.getDate() + ' de ' + meses[d.getMonth()] +
           ' de ' + d.getFullYear();
  }

  /* ── Exportar API pública ─────────────────────────────────────────────── */
  global.PDFBuilder = {
    buildPdf:         buildPdf,
    formatNextSunday: formatNextSunday,
    nextSundayKey:    nextSundayKey,
    formatBodaDate:   formatBodaDate
  };

})(window);
