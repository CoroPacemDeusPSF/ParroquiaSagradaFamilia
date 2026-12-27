/* ────────────────────────────────────────────────────────────────────────────
 * Coro Pacem Deus — Parroquia Sagrada Familia
 * ────────────────────────────────────────────────────────────────────────────
 *
 *   @file       js/modules/44-acordes-vivos.js
 *   @brief      Dibujo de cada acorde al pasar el mouse y su sonido al pulsarlo
 *   @project    Cancionero Dominical
 *   @version    v3.6.26
 *
 * ────────────────────────────────────────────────────────────────────────────
 */

/* ============================================================================
   44-acordes-vivos.js
   ============================================================================
   Tres piezas independientes, en este orden:

     1. ANALIZA   «Fa#m7b5/DO» → raíz, notas con su nombre, bajo y lectura en
                  palabras. Es una gramática, no una lista: entiende cualquier
                  combinación (sus, add, 6/9, 9, 11, 13, alteradas, ø, °, aug…),
                  en notación latina o inglesa.
     2. POSICIONES Busca en el diapasón las posiciones que un guitarrista puede
                  poner (4 dedos, 4 trastes, cejilla), con el bajo que pide el
                  acorde, y las ordena de más a menos cómoda. PREFERIDAS solo
                  fija las pocas en que la costumbre no es la más cómoda.
     3. SONIDO    Una guitarra clásica de verdad (v3.6.21): 65 notas grabadas
                  cuerda por cuerda, en audio/guitarra/. Se descargan solo las
                  del acorde que se mira (unos 150 KB). Si no llegan a tiempo o
                  no hay red, suena una cuerda sintetizada (Karplus-Strong). Si
                  el canto lleva capo, suena con el capo.

   Y encima, LA FICHA: una sola para toda la página, que se coloca junto al
   acorde. Mouse: aparece al pasar y suena al pulsar. Dedo: un toque hace las
   dos cosas. Arpegio (v3.6.22): clic derecho, una vuelta; mantener presionado,
   con mouse o dedo, sigue hasta soltar.

   NO modifica los <span class="chord">: ni atributos ni clases. El editor
   (módulo 10), el PDF (26d), la impresión y el transporte (06) leen ese HTML.
   Lo que se analiza es el texto visible, así que el dibujo sigue al transporte.

   EN EL EDITOR DE ACORDES (v3.6.20) funciona igual. Allí el texto está en un
   <textarea> transparente y los acordes de color, detrás (.hl-chord): se busca
   cuál queda bajo el puntero. Al escribir o desplazar, la ficha se cierra.

   API: window.PDAcordes = { analiza, posiciones, digitacion, tocar, callar }
   ============================================================================ */

(function () {
  'use strict';

  /* ══ 1. ANALIZA ══════════════════════════════════════════════════════════ */

  var LETRAS = ['DO', 'RE', 'MI', 'FA', 'SOL', 'LA', 'SI'];
  var ALTURA = [0, 2, 4, 5, 7, 9, 11];
  var INGLES = { C: 0, D: 1, E: 2, F: 3, G: 4, A: 5, B: 6 };
  var DICHO  = ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si'];
  var mod = function (n) { return ((n % 12) + 12) % 12; };

  /* Nota al inicio de un texto: { letra, alt, pc, largo }. La latina primero:
     «Do», «Re», «La»… no pueden leerse como D, R o L. */
  function nota(t) {
    var m = /^(SOL|DO|RE|MI|FA|LA|SI)/i.exec(t), letra, largo;
    if (m) { letra = LETRAS.indexOf(m[1].toUpperCase()); largo = m[1].length; }
    else if ((m = /^[A-G]/.exec(t))) { letra = INGLES[m[0]]; largo = 1; }
    else return null;
    var a = /^(##|bb|#|b)/.exec(t.slice(largo)), alt = 0;
    if (a) { alt = a[0].charAt(0) === '#' ? a[0].length : -a[0].length; largo += a[0].length; }
    return { letra: letra, alt: alt, pc: mod(ALTURA[letra] + alt), largo: largo };
  }

  function nombreNota(letra, alt) { return LETRAS[letra] + (alt > 0 ? '##'.slice(0, alt) : 'bb'.slice(0, -alt)); }

  /* Grado (1-13) y semitonos sobre la raíz → nota escrita con su letra propia
     (la 5.ª rebajada de FA# es DO, no SI#). Con más de una alteración se usa
     el nombre sencillo. */
  function escribe(raiz, grado, semi) {
    var letra = (raiz.letra + grado - 1) % 7, pc = mod(raiz.pc + semi), alt = mod(pc - ALTURA[letra] + 6) - 6;
    if (Math.abs(alt) < 2) return nombreNota(letra, alt);
    var i = ALTURA.indexOf(pc);
    return i >= 0 ? LETRAS[i] : nombreNota(ALTURA.indexOf(mod(pc - (raiz.alt < 0 ? -1 : 1))), raiz.alt < 0 ? -1 : 1);
  }

  /* La cualidad: lo que queda tras la raíz. Devuelve los grados del acorde, o
     null si queda algo que no se entiende. */
  function cualidad(t, menor) {
    var G = { 1: 0, 3: menor ? 3 : 4, 5: 7 }, x = { menor: menor, sept: '', ext: 0, sus: '', anade: [], altera: [], quita: [] }, m;
    function toma(re) { m = re.exec(t); if (m) t = t.slice(m[0].length); return !!m; }
    function extiende(n, mayor) {
      if (n >= 7) G[7] = mayor ? 11 : 10;
      if (n >= 9) G[9] = 14;
      if (n === 11) G[11] = 17;
      if (n === 13) G[13] = 21;
      x.sept = mayor ? 'mayor' : (x.sept || 'menor'); x.ext = Math.max(x.ext, n);
    }
    while (t) {
      if (toma(/^(?:ø7?|halfdim7?)/)) { G[3] = 3; G[5] = 6; G[7] = 10; x.semidim = true; }
      else if (toma(/^(?:dim|°|º|o(?=7|$))(maj7|M7|7)?/)) { G[3] = 3; G[5] = 6; x.dim = true; if (m[1] === '7') { G[7] = 9; x.dim7 = true; } else if (m[1]) extiende(7, true); }
      else if (toma(/^(?:aug|\+(?=$|[^\d]|7|9|11|13))/)) { G[5] = 8; x.aum = true; }
      /* La casa escribe la séptima mayor «7+» (o «maj7»); «7+9» es 7+ con 9.ª. */
      else if (toma(/^(?:7\+|7M|7maj)(9|11|13)?/)) extiende(m[1] ? +m[1] : 7, true);
      else if (toma(/^(?:maj|Maj|MAJ|Δ|M(?=7|9|11|13))(7|9|11|13)?/)) extiende(m[1] ? +m[1] : 7, true);
      else if (toma(/^M/)) { /* «DOM»: mayor, sin más */ }
      else if (toma(/^7?alt/)) { extiende(7); G[5] = 8; G[9] = 15; x.alt = true; }
      else if (toma(/^(?:6\/9|69|6add9)/)) { G[6] = 9; G[9] = 14; x.seisnueve = true; }
      else if (toma(/^sus(?:24|2sus4|4sus2|2\/4)/)) { delete G[3]; G[2] = 2; G[4] = 5; x.sus = '24'; }
      else if (toma(/^sus([24])?/)) { delete G[3]; if (m[1] === '2') G[2] = 2; else G[4] = 5; x.sus = m[1] || '4'; }
      else if (toma(/^(?:add|\/)([b#]?)(13|11|9|6|4|2)/)) anade(m[1], +m[2]);
      else if (toma(/^(?:no|omit|sin)([35])/)) { delete G[m[1]]; x.quita.push(m[1]); }
      else if (toma(/^([b#])(13|11|9|6|5)/)) altera(m[1], +m[2]);
      else if (toma(/^(13|11|9|5)([+\-])/)) altera(m[2] === '+' ? '#' : 'b', +m[1]);
      else if (toma(/^7(?=9|11|13)/)) extiende(7);
      else if (toma(/^(13|11|9|7)/)) extiende(+m[1], x.sept === 'mayor');
      else if (toma(/^6/)) { G[6] = 9; x.sexta = true; }
      else if (toma(/^5/)) { delete G[3]; x.quinta = true; }
      else if (toma(/^4/)) { delete G[3]; G[4] = 5; x.sus = '4'; }
      else if (toma(/^2/)) { delete G[3]; G[2] = 2; x.sus = '2'; }
      else return null;
    }
    function mueve(s) { return s === '#' ? 1 : s === 'b' ? -1 : 0; }
    function anade(s, n) { var g = n === 2 ? 9 : n === 4 ? 11 : n === 13 ? 13 : n; G[g] = { 6: 9, 9: 14, 11: 17, 13: 21 }[g] + mueve(s); x.anade.push(s + n); }
    function altera(s, n) {
      if (n === 5) { if (s === '#' && G[5] === 6 || s === 'b' && G[5] === 8) G['5b'] = s === '#' ? 8 : 6; else G[5] = 7 + mueve(s); }
      else if (n === 9 && x.altera.some(function (y) { return /9/.test(y); })) G['9b'] = 14 + mueve(s);
      else G[n === 6 ? 13 : n] = { 6: 21, 9: 14, 11: 17, 13: 21 }[n] + mueve(s);
      x.altera.push(s + n);
    }
    x.G = G; return x;
  }

  var ORDINAL = { 2: 'segunda', 4: 'cuarta', 5: 'quinta', 6: 'sexta', 9: 'novena', 11: 'oncena', 13: 'trecena' };
  function lee(raiz, x, bajo) {
    var s = DICHO[raiz.letra] + (raiz.alt > 0 ? ' sostenido' : raiz.alt < 0 ? ' bemol' : ''), c = [];
    if (x.semidim) s += ' semidisminuido';
    else if (x.dim) s += x.dim7 ? ' disminuido séptima' : ' disminuido';
    else if (x.menor) s += ' menor';
    else if (x.aum) s += ' aumentado';
    else if (!x.sept && !x.sus && !x.quinta && !x.sexta && !x.seisnueve) s += ' mayor';
    if (x.quinta) s += ', solo raíz y quinta';
    if (x.sexta) s += ' sexta';
    if (x.seisnueve) s += ' sexta y novena';
    if (x.alt) s += ' séptima alterada';
    else if (x.sept && !x.dim7 && !x.semidim) s += x.sept === 'mayor' ? ' séptima mayor' + (x.ext > 7 ? ' y ' + ORDINAL[x.ext] : '') : ' ' + (x.ext > 7 ? ORDINAL[x.ext] : 'séptima');
    if (x.sus) s += x.sus === '24' ? ' suspendido en segunda y cuarta' : ' suspendido en ' + ORDINAL[x.sus];
    x.altera.forEach(function (a) { c.push(ORDINAL[a.slice(1)] + (a.charAt(0) === 'b' ? ' bemol' : ' aumentada')); });
    x.anade.forEach(function (a) { c.push(ORDINAL[a.replace(/\D/g, '')] + (a.charAt(0) === 'b' ? ' bemol' : a.charAt(0) === '#' ? ' aumentada' : '') + ' añadida'); });
    if (c.length) s += ' con ' + c.join(' y ');
    if (x.quita.length) s += ' sin ' + (x.quita[0] === '3' ? 'tercera' : 'quinta');
    if (bajo) s += ', bajo en ' + DICHO[bajo.letra] + (bajo.alt > 0 ? ' sostenido' : bajo.alt < 0 ? ' bemol' : '');
    return s;
  }

  function analizaUno(txt) {
    var t = String(txt).replace(/[\s()[\]]/g, '').replace(/♯/g, '#').replace(/♭/g, 'b').replace(/−/g, '-');
    var raiz = nota(t); if (!raiz) return null;
    var resto = t.slice(raiz.largo), bajo = null, k = resto.lastIndexOf('/');
    if (k >= 0) { var b = nota(resto.slice(k + 1)); if (b && b.largo === resto.length - k - 1) { bajo = b; resto = resto.slice(0, k); } }
    var menor = false, mm = /^(?:min|m(?!aj)|-(?!\d))/i.exec(resto);
    if (mm && mm[0] !== 'M') { menor = true; resto = resto.slice(mm[0].length);
      /* «Fam#», «Sibm» escrito al revés: la alteración tras la m es de la raíz. */
      var tr = /^([#b])(?!\d)/.exec(resto); if (tr && !raiz.alt) { raiz.alt = tr[1] === '#' ? 1 : -1; raiz.pc = mod(raiz.pc + raiz.alt); resto = resto.slice(1); } }
    var x = cualidad(resto, menor); if (!x) return null;
    if (bajo && bajo.pc === raiz.pc) bajo = null;

    /* Qué notas no pueden faltar. En acordes de cinco o más notas sobran la 5.ª
       justa y las tensiones intermedias, que es como se tocan. */
    var g = Object.keys(x.G), notas = g.map(function (k2) {
      var n = parseInt(k2, 10), s = x.G[k2], peso = 30;
      if (n === 5 && s === 7) peso = g.length >= 4 ? 3 : 16;
      if (n === 9 && !x.altera.length && x.ext > 9) peso = 6;
      if (n === 3 && x.ext === 11 && !menor) peso = 4;
      if (n === 11 && x.ext === 13) peso = 0;
      if (n === 1 && g.length >= 5) peso = 14;
      return { grado: n, semi: s, pc: mod(raiz.pc + s), nombre: escribe(raiz, n, s), peso: peso };
    }).sort(function (a, c) { return a.semi - c.semi; });
    return {
      texto: String(txt).trim(), raiz: raiz.pc, bajo: bajo ? bajo.pc : raiz.pc, conBajo: !!bajo, notas: notas,
      nombreBajo: bajo ? nombreNota(bajo.letra, bajo.alt) : '', lectura: lee(raiz, x, bajo)
    };
  }

  /* Un span puede llevar varios acordes unidos por guion («Lam-MI7»). */
  function analiza(txt) {
    var t = String(txt || '').trim(); if (!t || t.length > 40) return [];
    var uno = analizaUno(t); if (uno) return [uno];
    var p = t.split(/-(?=[A-Za-z])|\s+/).filter(Boolean).map(analizaUno);
    return p.length > 1 && p.length <= 4 && p.every(Boolean) ? p : [];
  }

  /* ══ 2. POSICIONES ═══════════════════════════════════════════════════════ */

  var CUERDAS = [40, 45, 50, 55, 59, 64];   /* MI LA RE SOL SI MI */
  /* Las formas que la mano ya conoce, con la cejilla (o la cejuela) en 0: MI, LA,
     RE y las móviles de 9.ª, semidisminuido y disminuido. Pesan a su favor. */
  var FORMAS = {};
  ('022100 022000 020100 020000 021100 022200 020200 ' +
   'x02220 x02210 x02020 x02010 x02120 x02230 x02030 x02200 x02222 x02212 ' +
   'xx0232 xx0231 xx0212 xx0211 xx0222 xx0233 xx0230 ' +
   'x10111 1x110x x0101x x0121x xx0101 x1202x 0x110x').split(' ').forEach(function (s) { FORMAS[s] = 1; });
  /* DO, SOL y SI7: solo abiertas, no se corren con cejilla. */
  var ABIERTAS = {};
  'x32010 x32310 x32000 x32030 320003 320001 320002 320000 330013 x21202 x20003'.split(' ').forEach(function (s) { ABIERTAS[s] = 1; });
  function forma(f, base) {
    if (ABIERTAS[f.map(function (v) { return v < 0 ? 'x' : v; }).join('')]) return 5;
    for (var k = base; k >= Math.max(0, base - 2); k--) {
      var s = ''; for (var i = 0; i < 6; i++) s += f[i] < 0 ? 'x' : (f[i] - k >= 0 && f[i] - k < 10 ? f[i] - k : '?');
      if (FORMAS[s]) return s === 'x10111' ? 7 : k ? 4.6 : 2;
    }
    return 0;
  }
  /* Costumbres que no salen de la comodidad: clave «raíz:semitonos» (+ «/bajo»). */
  var PREFERIDAS = {
    '5:0.4.7.11': 'x x 3 2 1 0',      /* FAmaj7  */
    '0:0.2.4.7': 'x 3 2 0 3 0',       /* DOadd9  */
    '9:0.2.3.7.10': 'x 0 2 4 1 0'     /* Lam9    */
  };

  /* Dedo de cada cuerda y cejilla. null si hacen falta más de cuatro dedos. */
  function digitacion(f) {
    var pis = [], i; for (i = 0; i < 6; i++) if (f[i] > 0) pis.push(i);
    var d = [0, 0, 0, 0, 0, 0]; if (!pis.length) return { dedos: d, cejilla: null, usados: 0 };
    var base = Math.min.apply(null, pis.map(function (s) { return f[s]; }));
    var enBase = pis.filter(function (s) { return f[s] === base; }), otros = pis.filter(function (s) { return f[s] !== base; });
    var a = enBase[0], z = enBase[enBase.length - 1], cabe = enBase.length > 1;
    for (i = a; i <= z; i++) if (f[i] === 0) cabe = false;
    var par = enBase.length === 2 && a === 4 && z === 5 && otros.length > 0;
    var cejilla = cabe && (pis.length >= 4 || par) ? { traste: base, desde: a, hasta: z } : null;
    if (!cejilla && pis.length > 4 || cejilla && otros.length > 3) return null;
    var n = 0, cola = cejilla ? otros : pis;
    if (cejilla) { enBase.forEach(function (s) { d[s] = 1; }); n = 1; }
    cola.sort(function (p, q) { return f[p] - f[q] || p - q; }).forEach(function (s, k) {
      n = Math.max(n + 1, Math.min(1 + f[s] - base, 4 - (cola.length - 1 - k))); d[s] = n;
    });
    return { dedos: d, cejilla: cejilla, usados: cejilla ? 1 + otros.length : pis.length };
  }

  function costo(ac, f) {
    var c = 0, son = [], i, pis = [], k, vistos = {}, dig = digitacion(f); if (!dig) return null;
    for (i = 0; i < 6; i++) { if (f[i] >= 0) son.push(i); if (f[i] > 0) pis.push(f[i]); }
    var base = pis.length ? Math.min.apply(null, pis) : 0, ancho = pis.length ? Math.max.apply(null, pis) - base : 0;
    son.forEach(function (s) { k = mod(CUERDAS[s] + f[s]); vistos[k] = (vistos[k] || 0) + 1; });
    ac.notas.forEach(function (n) { if (!vistos[n.pc]) c += n.peso; if (n.grado === 3 && vistos[n.pc] > 1) c += (vistos[n.pc] - 1) * .7; });
    c += Math.max(0, base - 1) * 1.05 + dig.usados * .8 + (dig.cejilla ? 2.4 : 0) + [0, .8, 1.8, 4][ancho] - forma(f, base);
    c += [0, .4, 1.4, 7, 20, 30][son[0]];
    c += (5 - son[son.length - 1]) * 5;
    for (i = son[0]; i <= son[son.length - 1]; i++) if (f[i] < 0) c += 4.5;
    if (base + ancho > 3) for (i = 0; i < 6; i++) if (f[i] === 0) c += base > 3 ? 3 : 1.3;
    if (son.length < 4) c += (4 - son.length) * 8;
    c -= son.length * .6;
    for (i = 1; i < son.length; i++) {
      k = CUERDAS[son[i]] + f[son[i]] - CUERDAS[son[i - 1]] - f[son[i - 1]];
      if (k === 0) c += 1.2;
      if (k < 0) c += 2.5;
      if (i === 1 && k < 5 && CUERDAS[son[0]] + f[son[0]] < 48) c += 1.2;   /* dos graves muy juntas: suena turbio */
    }
    return { costo: c, base: base, dig: dig };
  }

  var hechas = {};
  function clave(ac) {
    return ac.raiz + ':' + ac.notas.map(function (n) { return mod(n.semi); }).sort(function (a, b) { return a - b; }).join('.') + (ac.conBajo ? '/' + ac.bajo : '');
  }
  function posiciones(ac) {
    var id = clave(ac); if (hechas[id]) return hechas[id];
    var esta = {}, todas = [], ya = {}, f = [-1, -1, -1, -1, -1, -1];
    ac.notas.forEach(function (n) { esta[n.pc] = 1; });
    function prueba(base, ancho) {
      (function baja(s, sonado, mudas) {
        if (s === 6) {
          if (!sonado) return; var t = f.join(','); if (ya[t]) return; ya[t] = 1;
          var c = costo(ac, f); if (c) todas.push({ trastes: f.slice(), costo: c.costo, base: c.base, dedos: c.dig.dedos, cejilla: c.dig.cejilla }); return;
        }
        var o = [], v, k;
        if (s < 3 || sonado) o.push(-1);
        for (k = -1; k <= ancho; k++) { v = k < 0 ? 0 : base + k; if (k >= 0 && v === 0) continue; var pc = mod(CUERDAS[s] + v); if (sonado ? esta[pc] : pc === ac.bajo) o.push(v); }
        o.forEach(function (w) { if (w < 0 && sonado && mudas > 1) return; f[s] = w; baja(s + 1, sonado || w >= 0, mudas + (w < 0 && sonado ? 1 : 0)); });
        f[s] = -1;
      })(0, false, 0);
    }
    for (var b = 1; b <= 12; b++) prueba(b, 3);
    todas.sort(function (p, q) { return p.costo - q.costo; });
    var sel = [], pref = PREFERIDAS[id];
    if (pref) { var pf = pref.split(' ').map(function (v) { return v === 'x' ? -1 : +v; }), pc0 = costo(ac, pf); if (pc0) sel.push({ trastes: pf, costo: pc0.costo, base: pc0.base, dedos: pc0.dig.dedos, cejilla: pc0.dig.cejilla }); }
    todas.some(function (p) {
      if (sel.length && p.costo > Math.max(sel[0].costo, todas[0].costo) + 17) return true;
      if (sel.every(function (q) { return Math.abs(q.base - p.base) >= 2; })) sel.push(p);
      return sel.length >= 5;
    });
    var resto = sel.slice(1).sort(function (p, q) { return p.base - q.base; });
    return (hechas[id] = sel.slice(0, 1).concat(resto));
  }

  /* ══ 3. SONIDO ═══════════════════════════════════════════════════════════ */

  /* ── La guitarra grabada ──
     Raimundo 118, Universidad de Iowa (audio/guitarra/LEEME.md). Un archivo por
     cuerda y traste; los trastes que faltan salen del más cercano DE LA MISMA
     CUERDA, a un semitono como mucho en lo que se usa, para no cambiar el timbre. */
  var CASA = (function () { var s = typeof document !== 'undefined' && document.currentScript; return s && s.src ? s.src.replace(/js\/modules\/[^/]*$/, 'audio/guitarra/') : ''; })();
  var TRASTES = [0, 1, 2, 3, 4, 5, 7, 9, 11, 14, 17], notas = {}, lector = null;
  function muestraDe(c, t) {
    var m = TRASTES[0], i; for (i = 1; i < TRASTES.length; i++) if (Math.abs(TRASTES[i] - t) < Math.abs(m - t) && !(c === 3 && TRASTES[i] === 17)) m = TRASTES[i];
    return { id: c + '-' + m, ritmo: Math.pow(2, (t - m) / 12) };
  }
  function descifra(ab) {
    var K = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    lector = lector || new K(1, 1, 44100);
    return new Promise(function (si, no) { var p = lector.decodeAudioData(ab, si, no); if (p && p.catch) p.catch(no); });
  }
  function trae(id) {
    var n = notas[id]; if (n) return n.promesa;
    n = notas[id] = { audio: null, desde: 0 };
    return (n.promesa = fetch(CASA + id + '.mp3?v=1').then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); }).then(descifra).then(function (b) {
      /* El MP3 añade un silencio al principio: se empieza justo en el golpe. */
      var d = b.getChannelData(0), i = 0; while (i < d.length && Math.abs(d[i]) < .012) i++;
      n.desde = Math.max(0, i / b.sampleRate - .002); n.audio = b;
    }).catch(function () { delete notas[id]; }));   /* se vuelve a intentar la próxima vez */
  }
  function pedidas(trastes, capo) {
    var r = []; trastes.forEach(function (f, c) { if (f >= 0) { var m = muestraDe(c, f + (capo || 0)); m.c = c; m.midi = CUERDAS[c] + f + (capo || 0); r.push(m); } }); return r;
  }
  function carga(trastes, capo) { return CASA ? Promise.all(pedidas(trastes, capo).map(function (m) { return trae(m.id); })) : Promise.resolve(); }

  /* ── El respaldo ──
     Una cuerda de nailon: un soplo de ruido que da vueltas por un retardo del
     largo de la onda y en cada vuelta pierde brillo (Karplus-Strong). A 32 kHz,
     fijo, para poder prepararla antes de que exista el AudioContext. */
  var FM = 32000, DURA = 3.4, guardadas = {}, orden = [];
  function sintetiza(midi) {
    var hz = 440 * Math.pow(2, (midi - 69) / 12), n = Math.round(FM * DURA), y = new Float32Array(n), i;
    var s = Math.max(.1, .44 - (midi - 40) * .0095), largo = FM / hz - s, M = Math.floor(largo - .3), fr = largo - M, C = (1 - fr) / (1 + fr);
    var t60 = Math.max(2.6, 6.4 - (midi - 40) * .08), w = 2 * Math.PI * hz / FM;
    /* Lo que el filtro ya le quita a la nota en cada vuelta se descuenta de g: si no, las agudas mueren enseguida. */
    var g = Math.min(.99985, Math.pow(10, -3 / (hz * t60)) / Math.sqrt((1 - s) * (1 - s) + s * s + 2 * s * (1 - s) * Math.cos(w)));
    /* El ataque: ruido suavizado por la yema y con el hueco del punto de pulsación. */
    var e = new Float32Array(M + 1), a = 0, b = 0, sem = midi * 7919 + 17, k = Math.min(.72, .3 + hz / 1400), p = Math.max(1, Math.round(M * .17));
    for (i = 0; i <= M; i++) { sem = (sem * 16807) % 2147483647; a += k * (sem / 1073741823.5 - 1 - a); b += k * (a - b); e[i] = b; }
    for (i = 0; i <= M; i++) y[i] = e[i] - .82 * e[(i - p + M + 1) % (M + 1)];
    var x1 = 0, y1 = 0, v, x;
    for (i = M + 1; i < n; i++) { x = g * ((1 - s) * y[i - M] + s * y[i - M - 1]); v = C * x + x1 - C * y1; x1 = x; y1 = v; y[i] = v; }
    var m = 0, mx = 1e-6, rms = 0, fin = Math.round(FM * .5), en = Math.round(FM * .0015);
    for (i = 0; i < n; i++) { m += (y[i] - m) * .004; y[i] -= m; }
    for (i = 0; i < n; i++) { if (i < en) y[i] *= i / en; if (i > n - fin) y[i] *= (n - i) / fin; v = Math.abs(y[i]); if (v > mx) mx = v; }
    /* Mismo volumen al oído en todas: por energía del primer cuarto de segundo, sin pasar del tope. */
    for (i = 0; i < FM / 4; i++) rms += y[i] * y[i];
    v = Math.min(1 / mx, .25 / Math.sqrt(rms / (FM / 4)));
    for (i = 0; i < n; i++) y[i] *= v;
    return y;
  }
  function cuerda(midi) {
    if (guardadas[midi]) return guardadas[midi];
    orden.push(midi); if (orden.length > 28) delete guardadas[orden.shift()];
    return (guardadas[midi] = sintetiza(midi));
  }

  var ac = null, entrada = null, real = null, sonando = [], turno = 0;
  function filtros(desde, lista) {
    return lista.reduce(function (cola, f) {
      var b = ac.createBiquadFilter(); b.type = f[0]; b.frequency.value = f[1]; b.Q.value = f[2]; b.gain.value = f[3]; cola.connect(b); return b;
    }, desde);
  }
  /* La sala: una iglesia pequeña. Primeros rebotes sueltos y una cola suave que
     se va apagando de los agudos a los graves, distinta en cada oído. */
  function sala() {
    var sr = ac.sampleRate, n = Math.round(sr * 1.9), ir = ac.createBuffer(2, n, sr), sem = 11;
    var azar = function () { sem = (sem * 16807) % 2147483647; return sem / 1073741823.5 - 1; };
    for (var c = 0; c < 2; c++) {
      var d = ir.getChannelData(c), y = 0, i, p = Math.round(sr * .022);
      for (i = p; i < n; i++) { var s = (i - p) / sr, k = .16 + .5 * Math.exp(-s * 3.2); y += k * (azar() - y); d[i] = y * Math.exp(-s * 3.9) * Math.min(1, s / .03) * .5; }
      (c ? [13, 24, 37, 51] : [11, 19, 31, 46]).forEach(function (ms, j) { d[Math.round(sr * ms / 1000)] += (j % 2 ? -.34 : .42) * Math.pow(.78, j); });
    }
    return ir;
  }
  function audio() {
    if (ac) return ac;
    var K = window.AudioContext || window.webkitAudioContext; if (!K) return null;
    ac = new K();
    var mezcla = ac.createGain(), lim = ac.createDynamicsCompressor(), eco = ac.createConvolver(), mojado = ac.createGain();
    /* Grabada en una cámara sin eco: se le quita el retumbe y se le abre un poco el brillo. */
    real = ac.createGain(); real.gain.value = .62;
    filtros(real, [['highpass', 70, .7, 0], ['peaking', 230, .9, -1.5], ['highshelf', 3200, .7, 2.5]]).connect(mezcla);
    entrada = ac.createGain(); entrada.gain.value = .85;
    filtros(entrada, [['peaking', 104, 1.1, 4], ['peaking', 212, 1.3, 3], ['peaking', 2600, .9, -3], ['lowpass', 5600, .5, 0]]).connect(mezcla);
    lim.threshold.value = -9; lim.ratio.value = 3; lim.knee.value = 12; lim.attack.value = .006; lim.release.value = .25;
    eco.buffer = sala(); mojado.gain.value = .34;
    mezcla.connect(lim); mezcla.connect(eco); eco.connect(mojado); mojado.connect(lim); lim.connect(ac.destination);
    return ac;
  }
  function callar() {
    turno++; clearInterval(reloj); if (!ac) return; var t = ac.currentTime;
    sonando.forEach(function (v) { try { v.g.gain.cancelScheduledValues(t); v.g.gain.setTargetAtTime(0, t, .05); v.s.stop(t + .4); } catch (e) { /* ya terminó */ } });
    sonando = [];
  }
  function alturas(trastes, capo) { return pedidas(trastes, capo).map(function (m) { return m.midi; }); }

  /* Una cuerda. Si esa misma cuerda ya sonaba, se corta al volver a pulsarla. */
  function pulsa(m, cuando, fuerza, deVerdad) {
    var s = ac.createBufferSource(), g = ac.createGain(), n = notas[m.id], b;
    if (deVerdad) { s.buffer = n.audio; s.playbackRate.value = m.ritmo; g.gain.value = (m.midi < 50 ? .92 : .8) * fuerza * (.94 + Math.random() * .12); }
    else { var d = cuerda(m.midi); b = ac.createBuffer(1, d.length, FM); b.getChannelData(0).set(d); s.buffer = b; g.gain.value = (m.midi < 52 ? .62 : .5) * fuerza; }
    s.connect(g); var fin = deVerdad ? real : entrada;
    if (ac.createStereoPanner) { var p = ac.createStereoPanner(); p.pan.value = (m.c - 2.5) * .08; g.connect(p); p.connect(fin); } else g.connect(fin);
    sonando = sonando.filter(function (v) {
      if (v.c !== m.c) return true;
      try { v.g.gain.setTargetAtTime(0, cuando, .012); v.s.stop(cuando + .12); } catch (e) { /* ya terminó */ }
      return false;
    });
    s.start(cuando, deVerdad ? n.desde : 0); sonando.push({ s: s, g: g, c: m.c });
  }

  /* Rasgueo hacia abajo con el pulgar: del bajo al agudo, cada cuerda un poco
     después, con la desigualdad de una mano. `tras`: segundos de espera.
     `alSonar` avisa cuando empieza, para que las cuerdas del dibujo vayan a la vez. */
  var PASO = .031;
  function tocar(trastes, capo, tras, alSonar) {
    if (!audio()) return false;
    if (ac.state === 'suspended' || ac.state === 'interrupted') ac.resume();   /* dentro del toque: iOS lo exige */
    if (!tras) callar();
    var mio = turno, P = pedidas(trastes, capo), listas = function () { return P.every(function (m) { return notas[m.id] && notas[m.id].audio; }); };
    function suelta() {
      if (mio !== turno) return;
      var deVerdad = listas(), t = ac.currentTime + .012 + (tras || 0);
      P.forEach(function (m, k) { pulsa(m, t + k * PASO + (k ? Math.random() * .005 : 0), 1 - k * .02, deVerdad); });
      if (alSonar) alSonar();
    }
    if (listas()) suelta();
    else Promise.race([carga(trastes, capo), new Promise(function (f) { setTimeout(f, 900); })]).then(suelta);
    return true;
  }

  /* Arpegio de balada: el pulgar en el bajo y los dedos en las tres agudas, ida y
     vuelta (p i m a m i). Una vuelta termina con bajo y aguda juntas; en bucle
     sigue hasta parar(), y lo que suena se apaga solo. Las notas se programan de
     a poco (120 ms por delante) para poder soltar en cualquier momento.
     `alPulsar(cuerda)` avisa de cada una, para el dibujo. */
  var PULSO = .2, reloj = 0;
  function dibujaArpegio(P) {
    var ag = P.slice(1).slice(-3), n = ag.length; if (!n) return [[P[0]]];
    var ida = ag.map(function (m) { return [m]; }), vuelta = ida.slice(1, -1).reverse().concat(n > 1 ? [ida[0]] : []);
    return [[P[0]]].concat(ida, vuelta);
  }
  function arpegiar(trastes, capo, bucle, alPulsar) {
    if (!audio()) return false;
    if (ac.state !== 'running') ac.resume();
    callar(); parar();
    var mio = turno, P = pedidas(trastes, capo);
    var listo = function () { return P.every(function (m) { return notas[m.id] && notas[m.id].audio; }); };
    function empieza() {
      if (mio !== turno) return;
      var deVerdad = listo(), V = dibujaArpegio(P), k = 0, t = ac.currentTime + .02, fin = V.length;
      function sigue() {
        if (mio !== turno) return parar();
        while (t < ac.currentTime + .12) {
          var i = k % V.length, cierre = !bucle && k === fin;
          (cierre ? [P[0]].concat(P.length > 1 ? [P[P.length - 1]] : []) : V[i]).forEach(function (m) {
            pulsa(m, t + Math.random() * .006, i === 0 ? 1 : .8 + .06 * (i % 3), deVerdad);
            if (alPulsar) setTimeout(function () { if (mio === turno) alPulsar(m.c); }, Math.max(0, (t - ac.currentTime) * 1000));
          });
          if (cierre) return parar();
          t += PULSO * (1 + (Math.random() - .5) * .03); k++;
        }
      }
      reloj = setInterval(sigue, 40); sigue();
    }
    if (listo()) empieza();
    else Promise.race([carga(trastes, capo), new Promise(function (f) { setTimeout(f, 900); })]).then(function () { if (!bucle || manteniendo) empieza(); });
    return true;
  }
  function parar() { clearInterval(reloj); reloj = 0; }
  var manteniendo = false;

  window.PDAcordes = { analiza: analiza, posiciones: posiciones, digitacion: digitacion, tocar: tocar, arpegiar: arpegiar, parar: parar, callar: callar, carga: carga, _sintetiza: sintetiza };
  if (typeof document === 'undefined' || !document.addEventListener) return;

  /* ══ LA FICHA ════════════════════════════════════════════════════════════ */

  var ficha = null, actual = null, paneles = [], capo = 0, elegida = {}, tAbre = 0, tCierra = 0;
  var ACORDE = '.chords-block .chord';

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* El diagrama: cuerda grave a la izquierda, cejuela arriba, cuatro trastes. */
  function dibuja(a, p) {
    var X = 25, D = 22, Y = 25, A = 25.5, f = p.trastes, alto = Math.max.apply(null, f), ini = alto <= 4 ? 1 : p.base, s = '', i, x, y;
    var nom = {}; a.notas.forEach(function (n) { nom[n.pc] = n.nombre; }); if (a.conBajo && !nom[a.bajo]) nom[a.bajo] = a.nombreBajo;
    for (i = 0; i <= 4; i++) s += '<path class="ac-traste' + (i === 0 && ini === 1 ? ' ac-cejuela' : '') + '" d="M' + (X - .6) + ' ' + (Y + i * A) + 'h' + (5 * D + 1.2) + '"/>';
    if (ini > 1) s += '<text class="ac-num" x="' + (X - 16) + '" y="' + (Y + A / 2 + 3.6) + '">' + ini + '.º</text>';
    for (i = 0; i < 6; i++) s += '<path class="ac-cuerda" style="--ac-i:' + i + '" stroke-width="' + (1.9 - i * .2).toFixed(1) + '" d="M' + (X + i * D) + ' ' + Y + 'v' + 4 * A + '"/>';
    if (p.cejilla) { y = Y + (p.cejilla.traste - ini + .5) * A; s += '<rect class="ac-ceja" x="' + (X + p.cejilla.desde * D - 8.6) + '" y="' + (y - 8.6) + '" width="' + ((p.cejilla.hasta - p.cejilla.desde) * D + 17.2) + '" height="17.2" rx="8.6"/>'; }
    for (i = 0; i < 6; i++) {
      x = X + i * D; var pc = mod(CUERDAS[i] + f[i]), r = f[i] >= 0 && pc === a.raiz ? ' ac-raiz' : '';
      if (f[i] < 0) { s += '<path class="ac-muda" d="M' + (x - 3.4) + ' 10.6l6.8 6.8m0-6.8l-6.8 6.8"/>'; continue; }
      if (f[i] === 0) s += '<circle class="ac-aire' + r + '" cx="' + x + '" cy="14" r="4"/>';
      else {
        y = Y + (f[i] - ini + .5) * A;
        var enCeja = p.cejilla && f[i] === p.cejilla.traste && i >= p.cejilla.desde && i <= p.cejilla.hasta;
        if (!enCeja || r) s += '<circle class="ac-dedo' + r + '" cx="' + x + '" cy="' + y + '" r="8.6"/>';
        if (!enCeja || r || i === p.cejilla.desde) s += '<text class="ac-cifra' + r + '" x="' + x + '" y="' + (y + 3.9) + '">' + p.dedos[i] + '</text>';
      }
      s += '<text class="ac-nota' + r + '" x="' + x + '" y="' + (Y + 4 * A + 15) + '">' + esc(nom[pc] || '') + '</text>';
    }
    return '<svg class="ac-diapason" viewBox="0 0 160 147" aria-hidden="true">' + s + '</svg>';
  }

  var FLECHA = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M7.8 1.8 3.6 6l4.2 4.2"/></svg>';
  var ALTAVOZ = '<svg viewBox="0 0 20 20" aria-hidden="true"><path class="ac-lleno" d="M3 7.6h3.1L10.4 4v12l-4.3-3.6H3z"/><path d="M13 7.3a3.9 3.9 0 0 1 0 5.4M15.4 5a7.1 7.1 0 0 1 0 10"/></svg>';

  var ARPEGIO = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3.2 13.6 7.7 10l4.5-3.6 4.6 3.6"/><g class="ac-lleno"><circle cx="3.2" cy="13.8" r="2"/><circle cx="7.7" cy="10" r="1.7"/><circle cx="12.2" cy="6.2" r="1.7"/><circle cx="16.8" cy="10" r="1.7"/></g></svg>';

  function pintaPanel(k) {
    var q = paneles[k], p = q.pos[q.i], el = ficha.querySelectorAll('.ac-panel')[k];
    el.querySelector('.ac-dibujo').innerHTML = dibuja(q.a, p);
    var c = el.querySelector('.ac-cuenta'); if (c) c.textContent = (q.i + 1) + ' de ' + q.pos.length;
  }

  function monta(txt) {
    ficha.querySelector('.ac-cuerpo').innerHTML = paneles.map(function (q, k) {
      return '<section class="ac-panel" data-k="' + k + '"><header class="ac-cabeza"><strong class="ac-nombre">' + esc(paneles.length > 1 ? q.a.texto : txt) + '</strong><span class="ac-lectura">' + esc(q.a.lectura) + '</span></header>' +
        '<div class="ac-dibujo"></div><footer class="ac-pie">' +
        (q.pos.length > 1 ? '<span class="ac-pasos"><button type="button" class="ac-paso" data-paso="-1" aria-label="Posición anterior">' + FLECHA + '</button><span class="ac-cuenta" aria-live="polite"></span><button type="button" class="ac-paso ac-sig" data-paso="1" aria-label="Otra posición">' + FLECHA + '</button></span>' : '<span></span>') +
        '<span class="ac-sonar"><button type="button" class="ac-arpa" title="Arpegio (clic derecho o mantener presionado el acorde)" aria-label="Arpegio de ' + esc(q.a.lectura) + '">' + ARPEGIO + '</button>' +
        '<button type="button" class="ac-oir" title="Rasgueo" aria-label="Escuchar ' + esc(q.a.lectura) + '">' + ALTAVOZ + '</button></span></footer></section>';
    }).join('') + (capo ? '<p class="ac-capo">Suena con capo en el traste ' + capo + '</p>' : '');
    paneles.forEach(function (q, k) { pintaPanel(k); });
  }

  /* El capo que anuncia la hoja del canto («* Capo +3 *», «⚠ CAPO 2.º traste»). */
  function capoDe(el) {
    var ed = enEditor(el), t = ed ? editor().value.split('\n').filter(function (l) { return /^\s*[*⚠]/.test(l); })
      : Array.prototype.map.call(el.closest('.chords-block').querySelectorAll('b'), function (b) { return b.textContent; }), m;
    for (var i = 0; i < t.length && i < 12; i++) if ((m = /(?:capo|cejilla)\D{0,4}(\d{1,2})/i.exec(t[i]))) return Math.min(11, +m[1]);
    return 0;
  }

  function abre(el) {
    clearTimeout(tAbre); clearTimeout(tCierra); tCierra = 0;
    if (actual === el && ficha && !ficha.hidden && ficha.dataset.txt === el.textContent) return true;
    var as = analiza(el.textContent); if (!as.length) return false;
    var L = as.map(function (a) { var pos = posiciones(a), id = clave(a); return { a: a, id: id, pos: pos, i: Math.min(elegida[id] || 0, pos.length - 1) }; });
    if (!L.every(function (q) { return q.pos.length; })) return false;
    if (!ficha) {
      ficha = document.createElement('div'); ficha.className = 'ac-ficha'; ficha.setAttribute('role', 'group');
      ficha.innerHTML = '<div class="ac-cuerpo"></div><i class="ac-pico"></i>'; ficha.addEventListener('click', alPulsarFicha);
    }
    /* En pantalla completa solo se ve lo que cuelga del elemento ampliado. */
    var casa = el.closest('.chords-block.fullscreen, #chord-editor-overlay') || document.body;
    if (ficha.parentNode !== casa) casa.appendChild(ficha);
    suelta(); actual = el; paneles = L; capo = capoDe(el);
    if (enEditor(el)) el.classList.add('ac-mira');
    ficha.dataset.txt = el.textContent; ficha.setAttribute('aria-label', 'Acorde ' + el.textContent.trim());
    monta(el.textContent.trim()); ficha.hidden = false; coloca(); prepara();
    return true;
  }

  /* Encima del acorde si cabe; si no, debajo. Nunca fuera de la pantalla. */
  function coloca() {
    var r = actual.getClientRects()[0] || actual.getBoundingClientRect(), W = document.documentElement.clientWidth, H = window.innerHeight;
    ficha.classList.remove('ac-entra'); var w = ficha.offsetWidth, h = ficha.offsetHeight, cx = r.left + r.width / 2, sep = 11;
    var arriba = r.top - h - sep >= 6 || r.top > H - r.bottom;
    var x = Math.max(8, Math.min(W - w - 8, cx - w / 2)), y = arriba ? r.top - h - sep : r.bottom + sep;
    y = Math.max(6, Math.min(H - h - 6, y));
    ficha.style.left = Math.round(x) + 'px'; ficha.style.top = Math.round(y) + 'px';
    ficha.style.setProperty('--ac-pico', Math.max(16, Math.min(w - 16, cx - x)).toFixed(1) + 'px');
    ficha.classList.toggle('ac-abajo', !arriba); void ficha.offsetWidth; ficha.classList.add('ac-entra');
  }

  function cierra() { clearTimeout(tAbre); clearTimeout(tCierra); tCierra = 0; espera = null; if (ficha) ficha.hidden = true; suelta(); actual = null; }
  function suelta() { if (actual) actual.classList.remove('ac-mira'); }

  /* Trae las notas mientras se mira el dibujo: al pulsar, suena ya. */
  function prepara() { paneles.forEach(function (q) { carga(q.pos[q.i].trastes, capo); }); }

  /* Quien ya oyó un acorde va a oír más: con calma, los demás de la hoja. */
  function adelanta(el) {
    var caja = el.closest('.chords-block, #editor-highlight'); if (!caja || caja._acPedido) return; caja._acPedido = true;
    var con = navigator.connection; if (con && (con.saveData || /2g/.test(con.effectiveType || ''))) return;
    var vistos = {}, cola = [], cap = capo;
    caja.querySelectorAll('.chord, .hl-chord').forEach(function (x) { var s = x.textContent; if (!vistos[s]) { vistos[s] = 1; cola.push(s); } });
    (function otro() { var s = cola.shift(); if (!s) return; Promise.all(analiza(s).map(function (a) { var p = posiciones(a); return p.length ? carga(p[0].trastes, cap) : 0; })).then(function () { setTimeout(otro, 60); }); })();
  }

  function suena(k) {
    var lista = k === undefined ? paneles : [paneles[k]], els = ficha.querySelectorAll('.ac-panel');
    lista.forEach(function (q, n) {
      var el = els[k === undefined ? n : k], f = q.pos[q.i].trastes;
      tocar(f, capo, n * 1.1, function () {
        var orden2 = 0; el.classList.remove('ac-suena'); void el.offsetWidth;
        el.querySelectorAll('.ac-cuerda').forEach(function (c, i) { c.classList.toggle('ac-pulsada', f[i] >= 0); c.style.setProperty('--ac-tras', (n * 1.1 + (f[i] >= 0 ? orden2++ : 0) * PASO).toFixed(3) + 's'); });
        el.classList.add('ac-suena');
      });
    });
    if (actual) adelanta(actual);
  }

  function vibra(el, i) {
    var c = el.querySelectorAll('.ac-cuerda')[i]; if (!c) return;
    c.style.setProperty('--ac-tras', '0s'); c.classList.remove('ac-pulsada'); void c.getBoundingClientRect(); c.classList.add('ac-pulsada');
  }
  function arpegia(k, bucle) {
    k = k || 0; var q = paneles[k], el = ficha.querySelectorAll('.ac-panel')[k]; if (!q) return;
    el.querySelectorAll('.ac-cuerda').forEach(function (c) { c.classList.remove('ac-pulsada'); }); el.classList.add('ac-suena');
    arpegiar(q.pos[q.i].trastes, capo, bucle, function (i) { vibra(el, i); });
    if (actual) adelanta(actual);
  }

  /* ── Mantener presionado ──
     A los 340 ms empieza el arpegio y sigue hasta soltar; ese soltar no cuenta
     como clic. Moverse más de 10 px (desplazar la página) lo cancela. */
  var tMant = 0, donde = null, comer = false;
  function sobre(e) {   /* un acorde de la hoja o del editor, o el dibujo de la ficha */
    var c = acordeDe(e); if (c) return { acorde: c };
    var s = ficha && !ficha.hidden && e.target.closest && e.target.closest('.ac-dibujo, .ac-arpa');
    return s && ficha.contains(s) ? { panel: +s.closest('.ac-panel').dataset.k } : null;
  }
  function lanza(que, bucle) {
    if (que.acorde) { if (!abre(que.acorde)) return false; arpegia(0, bucle); } else arpegia(que.panel, bucle);
    return true;
  }
  document.addEventListener('pointerdown', function (e) {
    comer = false; clearTimeout(tMant); if (e.button || !e.isPrimary) return;
    var que = sobre(e); if (!que) return;
    donde = [e.clientX, e.clientY]; document.documentElement.classList.add('ac-tocando');
    tMant = setTimeout(function () { tMant = 0; manteniendo = true; comer = true; if (!lanza(que, true)) manteniendo = comer = false; }, 340);
  });
  function levanta(e) {
    clearTimeout(tMant); tMant = 0; document.documentElement.classList.remove('ac-tocando');
    if (!manteniendo) return; manteniendo = false; parar();
    /* iPhone no deja sonar hasta que se levanta el dedo por primera vez: si no
       llegó a oírse, se toca una vuelta ahora. */
    if (e.type === 'pointerup' && ac && ac.state !== 'running' && actual) { ac.resume(); arpegia(0, false); }
  }
  document.addEventListener('pointerup', levanta); document.addEventListener('pointercancel', levanta);
  document.addEventListener('pointermove', function (e) { if (tMant && Math.abs(e.clientX - donde[0]) + Math.abs(e.clientY - donde[1]) > 10) { clearTimeout(tMant); tMant = 0; } });
  /* Clic derecho: una vuelta, al instante. Con Mayús sale el menú del navegador. */
  document.addEventListener('contextmenu', function (e) {
    if (e.shiftKey) return; var que = sobre(e); if (!que) return;
    e.preventDefault(); if (manteniendo || tMant || e.pointerType === 'touch') return;
    lanza(que, false);
  });
  document.addEventListener('click', function (e) { if (comer) { comer = false; e.stopPropagation(); e.preventDefault(); } }, true);

  function alPulsarFicha(e) {
    var b = e.target.closest('button'), s = e.target.closest('.ac-panel'); if (!s) return;
    var k = +s.dataset.k, q = paneles[k];
    if (b && b.dataset.paso) { q.i = (q.i + +b.dataset.paso + q.pos.length) % q.pos.length; elegida[q.id] = q.i; pintaPanel(k); prepara(); }
    if (b && b.classList.contains('ac-arpa')) return arpegia(k, false);
    if (b || e.target.closest('.ac-dibujo')) suena(k);
  }

  function editor() { return document.getElementById('chord-editor-textarea'); }
  function enEditor(el) { return el.classList.contains('hl-chord'); }
  /* El acorde bajo el puntero. En el editor el evento es del <textarea>, que está
     encima: el acorde de color se busca detrás, en ese mismo punto. */
  function acordeDe(e) {
    var t = e.target; if (!t || !t.closest || t.closest('.mm')) return null;   /* en Modo Misa, ni ficha ni sonido */
    if (t.id !== 'chord-editor-textarea') return t.closest(ACORDE);
    var p = document.elementsFromPoint(e.clientX, e.clientY);
    for (var i = 0; i < p.length; i++) if (p[i].classList.contains('hl-chord')) return p[i];
    return null;
  }

  function mira(e) {
    if (e.pointerType === 'touch' || manteniendo) return;
    var c = acordeDe(e);
    if (c) { clearTimeout(tCierra); tCierra = 0; if (c !== actual && c !== espera) { clearTimeout(tAbre); espera = c; tAbre = setTimeout(function () { espera = null; abre(c); }, actual ? 70 : 140); } return; }
    clearTimeout(tAbre); espera = null;
    if (!actual || ficha.contains(e.target)) { clearTimeout(tCierra); tCierra = 0; return; }
    if (!tCierra) tCierra = setTimeout(cierra, 260);
  }
  var espera = null, cuadro = 0;
  document.addEventListener('pointerover', mira);
  /* Dentro del <textarea> no hay elementos que avisen: se mira el recorrido. */
  document.addEventListener('pointermove', function (e) {
    if (!e.target || e.target.id !== 'chord-editor-textarea' || e.buttons || cuadro) return;
    cuadro = requestAnimationFrame(function () { cuadro = 0; mira(e); });
  });
  document.documentElement.addEventListener('pointerleave', function () { clearTimeout(tAbre); if (actual) { clearTimeout(tCierra); tCierra = setTimeout(cierra, 260); } });
  document.addEventListener('pointerdown', function (e) { if (actual && !ficha.contains(e.target) && !acordeDe(e)) cierra(); });
  document.addEventListener('input', function () { if (actual && enEditor(actual)) cierra(); });
  document.addEventListener('click', function (e) {
    var c = acordeDe(e); if (!c) return;
    if (enEditor(c)) { if (editor().selectionStart === editor().selectionEnd && abre(c)) suena(); return; }
    var s = window.getSelection && window.getSelection(); if (s && !s.isCollapsed && s.containsNode && s.containsNode(c, true)) return;   /* está copiando texto */
    if (abre(c)) suena();
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && actual) cierra(); });
  window.addEventListener('scroll', function (e) { if (actual && !(ficha.contains(e.target))) cierra(); }, true);
  window.addEventListener('resize', cierra);
  document.addEventListener('fullscreenchange', cierra);
})();
