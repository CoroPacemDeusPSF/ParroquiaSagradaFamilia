/* ────────────────────────────────────────────────────────────────────────────
 * Coro Pacem Deus — Parroquia Sagrada Familia
 * ────────────────────────────────────────────────────────────────────────────
 *
 *   @file       js/modules/27-setlist-pdf.js
 *   @brief      Orquestación: genera PDF vectorial del SetList y lo abre en el visor
 *   @author     Renzo Núñez Berdejo
 *   @project    Cancionero Dominical
 *   @version    v3.6.26
 *
 * ────────────────────────────────────────────────────────────────────────────
 */

/* ============================================================================
   27-setlist-pdf.js
   ============================================================================
   Reemplazo del módulo basado en window.print() — genera un PDF vectorial real
   con jsPDF + Cinzel + Pinyon Script y lo abre en el visor PDF nativo del
   navegador, permitiendo compartirlo por WhatsApp en pocos taps.

   FLUJO COMPLETO:
     1. Usuario tap "Imprimir PDF" en SetList toolbar
     2. Diálogo: fecha de la ceremonia, destino y "Sin Acordes / Con Acordes"
     3. Usuario selecciona modo
     4. Recolectamos cantos del SetList (CPDs) en orden litúrgico
     5. Buscamos cada canto en window.PACEM_SONGS_DATA (poblado por módulo 00)
     6. Llamamos a window.PDFBuilder.buildPdf(songs, opts) → Blob
     7. URL.createObjectURL + window.open → visor PDF nativo
     8. Desde el visor, share del SO → WhatsApp en 1 tap

   ARQUITECTURA:
     Este módulo es solo ORQUESTACIÓN. Toda la lógica de parseo y construcción
     PDF está delegada a los módulos 26d (parser) y 26e (builder), que son
     reutilizables y testeables.

   ORDEN DE CARGA: 27 (último — depende de 23 SetList, 26b/c fuentes,
                       26d parser, 26e builder).
   ============================================================================ */

(function () {
  'use strict';

  /* ── Referencias DOM ──────────────────────────────────────────────────── */
  var dialogOverlay = document.getElementById('sl-print-dialog-overlay');
  if (!dialogOverlay) {
    console.warn('[SetListPDF] Diálogo no encontrado, módulo deshabilitado');
    return;
  }

  /* v3.6.7r18 — Destino del PDF elegido en el diálogo: 'share' | 'download'.
     Vive en memoria y se conserva durante la sesión (no en localStorage: el
     proyecto lo tiene prohibido para estado que pueda quedar fantasma). */
  var destination = 'share';

  function setDestination(dest) {
    destination = (dest === 'download') ? 'download' : 'share';
    var btns = document.querySelectorAll('.sl-print-dest-btn');
    Array.prototype.forEach.call(btns, function (b) {
      var active = (b.dataset.dest === destination);
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  /* v3.6.15 — TEMA DE TEMPORADA. Si el cancionero lleva puesto el tema de
     Navidad, el PDF también. Manda lo mismo que en pantalla: la temporada y el
     interruptor «Ambiente navideño» (PDNavidad.estado, módulo 40). El módulo 43
     se descarga aquí, solo en temporada, y se empieza a preparar al abrir el
     diálogo para que el PDF no tarde más. Si algo falla, sale el PDF de siempre. */
  var pedidos = {};

  function trae(url, listo) {
    if (listo()) return Promise.resolve();
    if (!pedidos[url]) {
      pedidos[url] = new Promise(function (ok, mal) {
        /* Puede que la página ya lo esté bajando (el 40 pide el 41): se espera
           a ese, porque ejecutarlo dos veces duplicaría los adornos. */
        var s = document.querySelector('script[src*="' + url.split('/').pop().split('?')[0] + '"]');
        var mio = !s, reloj;
        if (mio) { s = document.createElement('script'); s.src = url; }
        function fin(bien) {
          clearTimeout(reloj);
          delete pedidos[url];
          if (bien) { ok(); return; }
          if (mio && s.parentNode) s.parentNode.removeChild(s);
          mal(new Error('no se pudo descargar ' + url));
        }
        /* Con red mala la descarga puede quedarse colgada sin dar error. */
        reloj = setTimeout(function () { fin(listo()); }, 6000);
        s.addEventListener('load', function () { fin(listo()); });
        s.addEventListener('error', function () { fin(false); });
        if (mio) document.head.appendChild(s);
      });
    }
    return pedidos[url];
  }

  function carga43() {
    return trae('../js/modules/43-pdf-navidad.js?v=3.6.16', function () { return !!window.PDFNavidad; });
  }

  /* Los cerros y el pesebre los dibuja el 41, que la página solo baja con el
     tema puesto. Para exportar antes de la temporada hay que traerlo. Sin él,
     el PDF sale igual pero sin cerros. */
  function carga41() {
    var s = document.querySelector('script[src*="40-navidad.js"]');
    if (!s) return Promise.resolve();
    return trae(s.src.replace('40-navidad.js', '41-navidad-adornos.js'), function () { return !!window.PDNavidadAdornos; })
      .catch(function (e) { console.warn('[SetListPDF]', e.message); });
  }

  /* ── Fecha de la ceremonia (v3.6.16) ───────────────────────────────────────
     El SetList se guarda por domingo, pero no toda Misa es en domingo
     (Nochebuena, Todos los Santos…). El diálogo pide la fecha, y de ella salen
     la portada, el nombre del archivo, la obra y el tema de temporada.
     En una semana corriente viene puesto el domingo; si hay una celebración
     entre semana no se adivina: hay que elegir. Vive en memoria, no se guarda.
     `elegida`: la puso la persona, no el módulo. */
  var fecha = '', elegida = false;
  var inFecha = document.getElementById('sl-print-fecha');
  var chips = document.getElementById('sl-print-fechas');
  var nota = document.getElementById('sl-print-fecha-nota');

  /* Aritmética de claves AAAA-MM-DD en UTC a mediodía: sin zona del equipo. */
  function suma(k, n) {
    var d = new Date(k + 'T12:00:00Z');
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }
  function diaSemana(k) { return new Date(k + 'T12:00:00Z').getUTCDay(); }
  function domingoDe(k) { return suma(k, (7 - diaSemana(k)) % 7); }
  function valida(k) {
    return /^20\d\d-\d\d-\d\d$/.test(k) && !isNaN(new Date(k + 'T12:00:00Z')) && suma(k, 0) === k;
  }

  /* La celebración a la que pertenece una fecha: la primera del calendario
     desde ese día hasta su domingo (la misma regla que el fondo de la web). */
  function celebracionDe(k) {
    var dom = domingoDe(k);
    return window.PdLitBg ? window.PdLitBg.keyFor(k, dom, window.LITURGICAL_DATA) : dom;
  }

  /* Fechas que se ofrecen: el domingo y las celebraciones entre semana que
     vienen antes (o en los dos días siguientes), con su víspera. */
  function sugeridas() {
    var data = window.LITURGICAL_DATA || {};
    var dom = window.PDFBuilder ? window.PDFBuilder.nextSundayKey() : '';
    var hoy = window.PDLima ? window.PDLima.todayKey() : dom;
    if (!dom) return [];
    var hasta = suma(hoy, 2) > dom ? suma(hoy, 2) : dom, v = {};
    v[dom] = (data[dom] && data[dom].n) || 'Domingo';
    Object.keys(data).forEach(function (k) {
      if (k < hoy || k > hasta || diaSemana(k) === 0) return;
      v[k] = data[k].n;
      var antes = suma(k, -1);
      var noche = antes.slice(5) === '12-24';
      if (antes < hoy) return;
      /* Solo las solemnidades tienen Misa de víspera (no Ceniza ni el Triduo). */
      if (data[k].e !== 'Solemnidad') return;
      if (!v[antes]) v[antes] = noche ? 'Nochebuena' : 'Víspera';
      else if (noche) v[antes] += ' y Nochebuena';      /* 24 de diciembre en domingo */
    });
    return Object.keys(v).sort().map(function (k) { return { k: k, n: v[k] }; });
  }

  var DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  var MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic'];

  function pintaFecha(escribiendo) {
    if (!inFecha) return;
    /* Mientras se teclea el año la fecha pasa por valores no válidos (0002…):
       el campo no se toca, o se borraría lo que la persona escribe. */
    if (!escribiendo && inFecha.value !== fecha) inFecha.value = fecha;
    Array.prototype.forEach.call(chips.children, function (b) {
      var si = b.dataset.fecha === fecha;
      b.classList.toggle('is-active', si);
      b.setAttribute('aria-pressed', si ? 'true' : 'false');
    });
    nota.textContent = fecha ? window.PDFBuilder.formatBodaDate(fecha) : 'Elige la fecha para poder exportar';
    nota.classList.toggle('falta', !fecha);
    Array.prototype.forEach.call(dialogOverlay.querySelectorAll('.sl-print-option'), function (b) { b.disabled = !fecha; });
  }

  function ponFecha(k, escribiendo) {
    fecha = valida(k) ? k : '';
    if (fecha) preparaTema(fecha);
    pintaFecha(escribiendo);
  }

  function pideFecha() {
    var lista = sugeridas(), hoy = window.PDLima ? window.PDLima.todayKey() : '';
    /* Una fecha elegida antes vale mientras no haya pasado; la que se puso
       sola se vuelve a decidir. */
    if (!elegida || fecha < hoy) { fecha = ''; elegida = false; }
    if (!inFecha) { fecha = fecha || window.PDFBuilder.nextSundayKey(); return; }
    chips.textContent = '';
    lista.forEach(function (s) {
      var b = document.createElement('button'), d = document.createElement('b'), n = document.createElement('span');
      b.type = 'button';
      b.className = 'sl-print-fecha-btn';
      b.dataset.action = 'sl-print-fecha';
      b.dataset.fecha = s.k;
      d.textContent = DIAS[diaSemana(s.k)] + ' ' + parseInt(s.k.slice(8), 10) + ' ' + MESES[parseInt(s.k.slice(5, 7), 10) - 1];
      n.textContent = s.n;
      b.appendChild(d); b.appendChild(n);
      chips.appendChild(b);
    });
    ponFecha(fecha || (lista.length === 1 ? lista[0].k : ''));
  }

  if (inFecha) inFecha.addEventListener('input', function () { elegida = true; ponFecha(inFecha.value, true); });

  /* ¿Lleva tema el PDF de esa fecha? Manda la fecha de la ceremonia, no el día
     en que se exporta: el PDF de Nochebuena hecho el 18 ya va de Navidad, y el
     del 17 de enero hecho el 9 no. */
  function llevaTema(k) {
    var N = window.PDNavidad, e = N && N.estado();
    if (!e || !window.PDFBuilder || document.body.classList.contains('novios-mode')) return false;
    if (e.forzado === '1' || e.forzado === '0') return e.activo;
    if (!e.preferencia) return false;
    var t = N.esTemporada(k, domingoDe(k), window.LITURGICAL_DATA);
    if (t !== null) return t;
    return N.RANGOS.some(function (r) { return k >= r[0] && k <= r[1]; });
  }

  function temaVigente(k) {
    if (!llevaTema(k)) return Promise.resolve(null);
    var cel = celebracionDe(k);
    return Promise.all([carga43(), carga41()]).then(function () {
      /* Una Misa de víspera es ya la del día siguiente: en Nochebuena, el Niño
         está en el pesebre. */
      return window.PDFNavidad.preparar(suma(k, 1) === cel ? cel : k, cel, domingoDe(k));
    }).catch(function (err) {
      console.warn('[SetListPDF] Sin tema de Navidad en el PDF:', err.message);
      temaListo = null;              /* la próxima vez se vuelve a intentar */
      return null;
    });
  }

  /* Se prepara al elegir la fecha; vale mientras no cambien ella ni el
     interruptor. */
  var temaListo = null, temaClave = '';

  function preparaTema(k) {
    var c = k + (llevaTema(k) ? ' navidad' : '');
    if (temaListo && c === temaClave) return temaListo;
    temaClave = c;
    temaListo = temaVigente(k);
    return temaListo;
  }

  function openDialog()  {
    setDestination(destination);
    temaListo = null;                /* si antes faltó una imagen, otro intento */
    pideFecha();
    dialogOverlay.classList.add('open');
  }
  function closeDialog() { dialogOverlay.classList.remove('open'); }

  /* Cerrar al hacer click fuera del diálogo (sobre el overlay). */
  dialogOverlay.addEventListener('click', function (ev) {
    if (ev.target === dialogOverlay) closeDialog();
  });

  /* ── Orden litúrgico canónico — lo usamos para ordenar el SetList ────── */
  var MOMENT_ORDER = [
    'Entrada', 'Piedad', 'Gloria', 'Salmo',
    'Aclamación del Evangelio', 'Aleluya', 'Evangelio',
    'Ofertorio', 'Santo', 'Cordero de Dios', 'Cordero',
    'Comunión', 'Acción de Gracias', 'Adoración/Reflexión',
    'Salida', 'Exposición del Santísimo', 'Animación',
    '✦ Momentos Especiales ✦', 'Especial'
  ];

  function momentRank(m) {
    var i = MOMENT_ORDER.indexOf(m);
    return i === -1 ? 999 : i;
  }

  /* ── Recolectar cantos del SetList ────────────────────────────────────── */
  /**
   * Lee los slots del SetList (módulo 23) y devuelve los cantos en orden
   * litúrgico, enriquecidos con body_html / chords_html desde
   * window.PACEM_SONGS_DATA (poblado por el módulo 00 renderer).
   *
   * @returns {Array<{cpd, title, moment, body_html, chords_html}>}
   */
  function collectSetlistSongs() {
    var slots = document.querySelectorAll('#sl-slots .sl-slot');
    var collected = [];

    slots.forEach(function (slot) {
      if (slot.classList.contains('sl-slot-empty')) return;
      if (!slot.dataset.cpd) return;
      collected.push({
        cpd:    slot.dataset.cpd,
        title:  slot.dataset.title || '',
        moment: slot.dataset.moment || 'Especial',
        tono:   parseInt(slot.dataset.tono, 10) || 0
      });
    });

    /* Ordenar por momento litúrgico (estable) */
    collected.sort(function (a, b) {
      return momentRank(a.moment) - momentRank(b.moment);
    });

    /* Enriquecer con body_html y chords_html desde el JSON global */
    var songsData = window.PACEM_SONGS_DATA;
    if (!songsData || !Array.isArray(songsData)) {
      console.error('[SetListPDF] window.PACEM_SONGS_DATA no disponible');
      return [];
    }
    var byCpd = {};
    songsData.forEach(function (s) { byCpd[s.cpd] = s; });

    var enriched = collected.map(function (item) {
      var data = byCpd[item.cpd];
      if (!data) {
        console.warn('[SetListPDF] No hay datos para ' + item.cpd);
        return null;
      }
      return {
        cpd:         item.cpd,
        title:       data.title || item.title,
        /* v3.6.7r3 fix: el momento del slot del SetList DEBE prevalecer sobre
           data.moment (clasificación permanente del canto en songs.json).
           Si la usuaria pone "Madre del Silencio" (clasificada como Salida)
           en el slot de Entrada, el PDF debe mostrarla como Entrada. */
        moment:      item.moment || data.moment,
        body_html:   data.body_html || '',
        /* v3.6.26: en el tono elegido para esta Misa, como en el Modo Misa. */
        chords_html: item.tono && data.chords_html && window.PDTono
          ? window.PDTono.html(data.chords_html, item.tono, data.did) : (data.chords_html || '')
      };
    }).filter(function (x) { return x !== null; });

    return enriched;
  }

  /* ── Carga diferida de jsPDF (self-hosted) ────────────────────────────── */
  /**
   * jsPDF pesa ~411 KB. Lo cargamos solo cuando el usuario realmente solicita
   * un PDF (tap en una de las opciones del diálogo), no en la carga inicial
   * del cancionero.
   *
   * Self-hosted en `js/lib/jspdf.umd.min.js` para garantizar disponibilidad
   * incluso con CDNs bloqueados en redes móviles restrictivas. Una vez
   * cargado en una sesión, queda en memoria — invocaciones subsiguientes
   * resuelven inmediatamente sin nueva descarga.
   *
   * @returns {Promise<void>}
   */
  function ensureJsPDFLoaded() {
    if (window.jspdf && window.jspdf.jsPDF) {
      return Promise.resolve();
    }

    return new Promise(function (resolve, reject) {
      var script = document.createElement('script');
      /* Path relativo al HTML del cancionero (cancioneros/dominical.html).
         Como el HTML está en /cancioneros/ y la lib en /js/lib/, salimos
         un nivel con `../`. Cache-bust por versión para invalidación
         coordinada con el resto del proyecto. */
      script.src = '../js/lib/jspdf.umd.min.js?v=3.2.44';
      script.async = true;
      script.onload  = function () { resolve(); };
      script.onerror = function () {
        reject(new Error('No se pudo cargar el motor PDF. Verifica tu conexión y recarga la página.'));
      };
      document.head.appendChild(script);
    });
  }

  /* ── UI feedback durante la generación ────────────────────────────────── */

  var loadingOverlay = null;

  function showLoading(message) {
    if (!loadingOverlay) {
      loadingOverlay = document.createElement('div');
      loadingOverlay.className = 'pdf-loading-overlay';
      loadingOverlay.innerHTML =
        '<div class="pdf-loading-card">' +
          '<div class="pdf-loading-spinner"></div>' +
          '<div class="pdf-loading-msg">' + message + '</div>' +
        '</div>';
      document.body.appendChild(loadingOverlay);
    } else {
      loadingOverlay.querySelector('.pdf-loading-msg').textContent = message;
      loadingOverlay.style.display = 'flex';
    }
  }

  function hideLoading() {
    if (loadingOverlay) loadingOverlay.style.display = 'none';
  }

  function showError(message) {
    hideLoading();
    var errEl = document.createElement('div');
    errEl.className = 'pdf-error-overlay';
    errEl.innerHTML =
      '<div class="pdf-error-card">' +
        '<div class="pdf-error-title">No se pudo generar el PDF</div>' +
        '<div class="pdf-error-msg">' + message + '</div>' +
        '<button class="pdf-error-close">Cerrar</button>' +
      '</div>';
    errEl.addEventListener('click', function (ev) {
      if (ev.target === errEl || ev.target.classList.contains('pdf-error-close')) {
        document.body.removeChild(errEl);
      }
    });
    document.body.appendChild(errEl);
  }

  /* ── Apertura del PDF: share directo en móvil, visor en desktop ──────── */
  /**
   * Estrategia:
   *
   *   • MÓVIL (iOS Safari 15+, Chrome Android): usamos la Web Share API
   *     (navigator.share) con un File del PDF. Esto invoca el share sheet
   *     NATIVO del sistema operativo, donde WhatsApp aparece como una
   *     opción más junto a Telegram, Mail, etc. → 1 tap a WhatsApp para
   *     enviar. Al guardar desde el share sheet, el archivo conserva el
   *     nombre descriptivo que le dimos al File.
   *
   *   • DESKTOP / navegador sin Web Share: caemos al window.open() que
   *     muestra el PDF en una pestaña nueva. Esto es lo natural en
   *     desktop donde no hay "compartir a app" — el usuario descarga
   *     o imprime físicamente.
   *
   * Web Share API requiere un user activation (gesto reciente del usuario).
   * Como esta función se invoca en cadena directa desde el click del
   * usuario en el diálogo, el gesto está activo. La generación de jsPDF
   * tarda 1-2s lo que está dentro del timeout estándar (5s).
   */
  /**
   * v3.6.7r18 — DESCARGA DIRECTA.
   *
   * Antes el PDF salía siempre por shareOrOpenPdf, que en cuanto el navegador
   * soportaba Web Share abría el share sheet del sistema sin alternativa: para
   * quedarte con el archivo había que pasar sí o sí por una app. Ahora el
   * diálogo deja elegir destino y esta es la rama "Descargar".
   *
   * Se fuerza con <a download>. Si el navegador no soporta el atributo
   * (Safari iOS antiguo), se cae al visor, que al menos permite guardar desde
   * ahí. La URL del blob se revoca con holgura: revocarla antes de que el
   * navegador materialice la descarga la aborta en algunos motores.
   */
  function downloadPdf(blob, filename) {
    var a = document.createElement('a');

    if (typeof a.download === 'undefined') {
      return openInViewer(blob, filename);
    }

    var blobUrl = URL.createObjectURL(blob);
    a.href = blobUrl;
    a.download = filename;
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();

    setTimeout(function () {
      if (a.parentNode) a.parentNode.removeChild(a);
      try { URL.revokeObjectURL(blobUrl); } catch (e) { /* ignore */ }
    }, 10000);
  }

  function shareOrOpenPdf(blob, filename) {
    /* Crear File con nombre y mime explícitos — esto es lo que hace que
       al guardar mantenga el nombre, en vez del UUID del blob URL. */
    var file;
    try {
      file = new File([blob], filename, { type: 'application/pdf' });
    } catch (e) {
      /* Algunos navegadores antiguos no soportan el constructor File.
         Caemos directo a window.open. */
      return openInViewer(blob, filename);
    }

    var shareData = { files: [file] };

    /* Verificar soporte para Web Share API con archivos. canShare devuelve
       false en desktop y en móviles muy antiguos. */
    if (navigator.canShare && navigator.canShare(shareData) && navigator.share) {
      navigator.share(shareData).then(function () {
        /* Compartido OK — nada más que hacer. */
      }).catch(function (err) {
        /* AbortError = usuario canceló el share sheet. Silencioso. */
        if (err && err.name === 'AbortError') return;
        /* Otros errores (NotAllowedError por gesto perdido, etc.):
           fallback al visor para que al menos pueda ver el PDF. */
        console.warn('[PDF] navigator.share falló, fallback a visor:', err);
        openInViewer(blob, filename);
      });
      return;
    }

    /* Sin Web Share API → comportamiento desktop: abrir en visor */
    openInViewer(blob, filename);
  }

  /**
   * Abre el blob PDF en el visor del navegador. Estrategia de respaldo
   * para desktop y para casos donde Web Share falla.
   */
  function openInViewer(blob, filename) {
    var blobUrl = URL.createObjectURL(blob);

    var popup = window.open(blobUrl, '_blank');

    if (popup) {
      setTimeout(function () {
        try { URL.revokeObjectURL(blobUrl); } catch (e) { /* ignore */ }
      }, 60000);
      return;
    }

    /* window.open bloqueado → mostrar link visible */
    showFallbackLink(blobUrl, filename);
  }

  function showFallbackLink(blobUrl, filename) {
    var overlay = document.createElement('div');
    overlay.className = 'pdf-fallback-overlay';
    overlay.innerHTML =
      '<div class="pdf-fallback-card">' +
        '<div class="pdf-fallback-title">PDF generado</div>' +
        '<div class="pdf-fallback-msg">' +
          'Toca el botón para abrirlo en el visor PDF y compartirlo:' +
        '</div>' +
        '<a class="pdf-fallback-link" href="' + blobUrl + '" target="_blank" ' +
        'rel="noopener" download="' + filename + '">' +
          'Abrir PDF' +
        '</a>' +
        '<button class="pdf-fallback-close">Cerrar</button>' +
      '</div>';

    overlay.addEventListener('click', function (ev) {
      if (ev.target === overlay || ev.target.classList.contains('pdf-fallback-close')) {
        document.body.removeChild(overlay);
        try { URL.revokeObjectURL(blobUrl); } catch (e) { /* ignore */ }
      }
    });

    document.body.appendChild(overlay);
  }

  /* ── Construir nombre de archivo descriptivo ─────────────────────────── */
  /**
   * Genera un nombre de archivo informativo basado en la fecha del próximo
   * domingo. Evitamos caracteres especiales, tildes y diéresis para
   * compatibilidad con todos los sistemas operativos y apps de mensajería.
   *
   * Ejemplo: "Cancionero Pacem Deus - Domingo 3 mayo 2026.pdf"
   *          "Cancionero Pacem Deus - Domingo 3 mayo 2026 (con acordes).pdf"
   */
  function buildFileName(withChords, fecha) {
    /* v3.6.16: la fecha de la ceremonia elegida en el diálogo. Mediodía local:
       un cambio de horario del dispositivo no corre el día. */
    var p = fecha.split('-');
    var dia = new Date(+p[0], +p[1] - 1, +p[2], 12);
    var dias = ['Domingo', 'Lunes', 'Martes', 'Miercoles', 'Jueves', 'Viernes', 'Sabado'];

    /* Meses sin tildes para máxima compatibilidad de filename */
    var meses = [
      'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
      'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'
    ];

    var dateLabel = dias[dia.getDay()] + ' ' + dia.getDate() + ' ' +
                    meses[dia.getMonth()] + ' ' + dia.getFullYear();

    var base = 'Cancionero Pacem Deus - ' + dateLabel;
    var suffix = withChords ? ' (con acordes)' : '';

    return base + suffix + '.pdf';
  }

  /* ── Generador principal ──────────────────────────────────────────────── */
  /**
   * Orquesta: recolecta cantos → genera PDF → lo comparte/abre.
   *
   * @param {boolean} withChords
   */
  function generatePdf(withChords) {
    if (!fecha) { pintaFecha(); return; }
    /* Copias: mientras se genera, el diálogo puede volver a abrirse. */
    var dia = fecha, destino = destination;
    closeDialog();
    showLoading('Generando PDF...');

    /* Pequeño delay para dar tiempo al spinner a pintarse antes del trabajo
       síncrono de jsPDF. Importante: este delay NO rompe la "user activation"
       de Web Share API porque seguimos dentro de la cadena del click. */
    setTimeout(function () {
      runGeneration(withChords, dia, destino).catch(function (err) {
        console.error('[SetListPDF]', err);
        showError(err.message || 'Error desconocido.');
      });
    }, 50);
  }

  function runGeneration(withChords, fecha, destino) {
    return ensureJsPDFLoaded().then(function () {
      var songs = collectSetlistSongs();
      if (songs.length === 0) {
        throw new Error('El SetList esta vacio. Agrega cantos antes de imprimir.');
      }

      if (!window.PDFBuilder || typeof window.PDFBuilder.buildPdf !== 'function') {
        throw new Error('Generador PDF no disponible. Recarga la pagina.');
      }

      /* v3.6.7r30: la ilustración del domingo va detrás de la banda verde de
         la portada, la misma que se ve en la web. Componerla es asíncrono
         (hay que cargar el .webp y leer sus píxeles para calcular el velo),
         así que se resuelve ANTES de construir el PDF, que es síncrono.

         Si la semana no tiene ilustración, build devuelve null y la portada
         sale como siempre. Por eso no hace falta rama de error aquí. */
      var cel = celebracionDe(fecha), dom = domingoDe(fecha);
      function portada() {
        if (!window.PDFCoverImage) return Promise.resolve(null);
        /* Si la celebración entre semana no tiene obra, la de su domingo. */
        return window.PDFCoverImage.build(cel).then(function (c) {
          return c || cel === dom ? c : window.PDFCoverImage.build(dom);
        });
      }

      function construye(coverImage, tema) {
        return window.PDFBuilder.buildPdf(songs, {
          withChords: withChords,
          dateLabel:  window.PDFBuilder.formatBodaDate(fecha),
          coverImage: coverImage,
          tema:       tema
        });
      }

      /* Con tema, la portada la trae el tema. Si el tema fallara al dibujar,
         se rehace sin él: un adorno nunca deja al coro sin su PDF. */
      return preparaTema(fecha).then(function (tema) {
        if (tema) {
          try { return construye(null, tema); }
          catch (e) { console.error('[SetListPDF] Falló el tema; PDF sin adornos:', e); }
        }
        return portada().then(function (coverImage) { return construye(coverImage, null); });
      }).then(function (blob) {

        hideLoading();

        var filename = buildFileName(withChords, fecha);

        /* v3.6.7r18: el destino lo elige el usuario en el diálogo. */
        if (destino === 'download') downloadPdf(blob, filename);
        else                            shareOrOpenPdf(blob, filename);
      });
    });
  }

  /* ── Conexión a los botones (delegación global) ──────────────────────── */
  document.addEventListener('click', function (ev) {
    var target = ev.target.closest('[data-action]');
    if (!target) return;

    var action = target.dataset.action;

    if (action === 'sl-print') {
      ev.preventDefault();
      openDialog();
    } else if (action === 'sl-print-fecha') {
      ev.preventDefault();
      elegida = true;
      ponFecha(target.dataset.fecha);
    } else if (action === 'sl-print-dest') {
      ev.preventDefault();
      setDestination(target.dataset.dest);
    } else if (action === 'sl-print-no-chords') {
      ev.preventDefault();
      generatePdf(false);
    } else if (action === 'sl-print-with-chords') {
      ev.preventDefault();
      generatePdf(true);
    } else if (action === 'sl-print-cancel') {
      ev.preventDefault();
      closeDialog();
    }
  });

  console.log('[SetListPDF] Módulo PDF vectorial v3.2.46 inicializado');

})();
