/* ────────────────────────────────────────────────────────────────────────────
 * Coro Pacem Deus — Parroquia Sagrada Familia
 * ────────────────────────────────────────────────────────────────────────────
 *
 *   @file       scripts/comprobar-navidad.js
 *   @brief      Comprueba las fechas del tema de Navidad contra el calendario
 *   @project    Cancionero Dominical
 *   @version    v3.6.12
 *
 *   USO      node scripts/comprobar-navidad.js
 *   CUÁNDO   cada vez que se amplíe o corrija el calendario (módulo 21), y
 *            antes de desplegar si se tocan los rangos.
 *
 *   Los rangos del tema están escritos a mano en tres sitios, porque el
 *   <head> corre antes que cualquier módulo:
 *     - el <head> de cancioneros/dominical.html
 *     - el <head> de index.html
 *     - RANGOS en js/modules/40-navidad.js
 *   La regla de verdad es PDNavidad.esTemporada(), con LITURGICAL_DATA. Este
 *   guion recorre los días uno a uno, hasta pasado el final del calendario y
 *   de los rangos, imprime los tramos y las etapas, y termina con código 1 si algún rango no coincide con la regla en los días
 *   en que hay calendario. Donde no lo hay solo avisa: ahí manda la lista.
 *
 * ────────────────────────────────────────────────────────────────────────────
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const RAIZ = path.join(__dirname, '..');
const DESDE = '2026-12-01';

const leer = (r) => fs.readFileSync(path.join(RAIZ, r), 'utf8');

/* Página simulada: lo justo para que los dos módulos publiquen sus datos. */
const ventana = { console };
ventana.window = ventana;
ventana.document = { readyState: 'loading', body: null, currentScript: null, addEventListener() {} };
vm.createContext(ventana);
for (const m of ['21-liturgical-card.js', '40-navidad.js']) {
  vm.runInContext(leer('js/modules/' + m), ventana, { filename: m });
}
const DATA = ventana.LITURGICAL_DATA;
const NAV = ventana.PDNavidad;

const suma = (k, n) => {
  const d = new Date(k + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const domingoDe = (k) => suma(k, (7 - new Date(k + 'T12:00:00Z').getUTCDay()) % 7);
const DIA = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const fmt = (k) => DIA[new Date(k + 'T12:00:00Z').getUTCDay()] + ' ' + k;

const fallos = [];

/* ── Listas escritas a mano ─────────────────────────────────────────────── */
function rangosDe(archivo) {
  const m = leer(archivo).match(/var R=(\[\[[^;]+\]\]);/);
  if (!m) { fallos.push(archivo + ': no se encontró la lista de rangos del <head>'); return []; }
  return JSON.parse(m[1].replace(/'/g, '"'));
}
const LISTAS = {
  'cancioneros/dominical.html': rangosDe('cancioneros/dominical.html'),
  'index.html': rangosDe('index.html'),
  'js/modules/40-navidad.js': Array.from(NAV.RANGOS, (r) => Array.from(r))
};
const dentro = (lista, k) => lista.some((r) => k >= r[0] && k <= r[1]);

/* ── Recorrido día a día ────────────────────────────────────────────────────
   El final sale de los datos, no de una fecha fija: así, cuando el calendario
   se amplía, una Navidad nueva sin su rango escrito da error. */
const fines = [].concat(...Object.values(LISTAS)).map((r) => r[1]);
const ULTIMA = Object.keys(DATA).sort().pop();
const HASTA = suma([ULTIMA].concat(fines).sort().pop(), 15);
const dias = [];
for (let k = DESDE; k <= HASTA; k = suma(k, 1)) {
  dias.push({ k, t: NAV.esTemporada(k, domingoDe(k), DATA), e: NAV.etapa(k, DATA) });
}

function tramos(lista, clave) {
  const r = [];
  for (const d of lista) {
    const u = r[r.length - 1];
    if (u && u.v === clave(d) && suma(u.b, 1) === d.k) { u.b = d.k; u.n++; }
    else r.push({ v: clave(d), a: d.k, b: d.k, n: 1 });
  }
  return r;
}
const TXT = { true: 'ACTIVO', false: 'inactivo', null: 'sin calendario (manda la lista)' };

console.log('Revisado del ' + DESDE + ' al ' + HASTA + ' (el calendario llega al ' + ULTIMA + ').');
console.log('\nTramos según la regla:\n');
for (const t of tramos(dias, (d) => d.t)) {
  console.log('  ' + fmt(t.a) + '  a  ' + fmt(t.b) + '  ' + String(t.n).padStart(4) + ' días  ' + TXT[t.v]);
}

console.log('\nEtapas de los días activos (en los días sin calendario, según la lista):\n');
const lista40 = LISTAS['js/modules/40-navidad.js'];
for (const t of tramos(dias.filter((d) => d.t === null ? dentro(lista40, d.k) : d.t), (d) => d.e)) {
  console.log('  ' + fmt(t.a) + '  a  ' + fmt(t.b) + '  ' + String(t.n).padStart(4) + ' días  ' + t.v);
}

/* ── Contraste ──────────────────────────────────────────────────────────── */
console.log('\nListas escritas a mano:\n');
for (const nombre in LISTAS) {
  const mal = dias.filter((d) => d.t !== null && dentro(LISTAS[nombre], d.k) !== d.t);
  console.log('  ' + (mal.length ? 'MAL ' : 'bien') + '  ' + nombre + '  ' + JSON.stringify(LISTAS[nombre]));
  if (mal.length) {
    fallos.push(nombre + ': no coincide con el calendario en ' +
      tramos(mal, (d) => d.t).map((t) => t.a + ' a ' + t.b + ' (la regla dice ' + TXT[t.v] + ')').join('; '));
  }
}
if (new Set(Object.values(LISTAS).map((l) => JSON.stringify(l))).size > 1) {
  fallos.push('las tres listas no son iguales entre sí');
}

if (fallos.length) {
  console.log('\nFALLOS:\n  - ' + fallos.join('\n  - '));
  process.exit(1);
}
const sin = dias.filter((d) => d.t === null);
console.log('\nTodo coincide.' + (sin.length
  ? ' Sin calendario desde el ' + sin[0].k + ': al ampliarlo, volver a correr este guion.' : ''));
