'use strict';
/* Margen de Pescado — modo negociación. Todo se guarda en el propio teléfono (localStorage). */

const CLAVE = 'margen-pescado-v1';
const $ = id => document.getElementById(id);

/* ---------- Datos ---------- */
let datos = cargar();
function cargar() {
  let d = null;
  try { d = JSON.parse(localStorage.getItem(CLAVE)); } catch (e) {}
  d = Object.assign({especies: [], minimo: 20, ideal: 30, apertura: 40, unidad: 'lb', moneda: 'CUP', gastos: 0, ultima: '', ofertas: []}, d || {});
  if (d.objetivo != null) { d.ideal = d.objetivo; delete d.objetivo; }   // versión 1
  d.especies.forEach(e => { if (e.merma == null) e.merma = NaN; if (e.venta == null) e.venta = NaN; });
  return d;
}
function guardar() { localStorage.setItem(CLAVE, JSON.stringify(datos)); }

/* ---------- Números ---------- */
function num(txt) {   // acepta "300", "300,50", "1.200,50", "1,200.50"
  let s = String(txt == null ? '' : txt).trim().replace(/\s/g, '').replace(/^(cup|usd|\$)|(%|\$|cup|usd|\/?lb|\/?kg)$/gi, '');
  if (!s) return NaN;
  if (s.includes(',') && s.includes('.')) {
    s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');   // "1.200" = mil doscientos
  else s = s.replace(',', '.');
  return /^-?\d*\.?\d+$/.test(s) ? parseFloat(s) : NaN;
}
const fmtN = (n, dec = 2) => n.toLocaleString('es-ES', {minimumFractionDigits: 0, maximumFractionDigits: dec, useGrouping: 'always'});
const dinero = n => fmtN(n) + ' ' + datos.moneda;
const pct = n => fmtN(n, 1) + '%';
const paraInput = n => isNaN(n) ? '' : String(+n.toFixed(2)).replace('.', ',');
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

const fmtD = n => fmtN(n, Math.abs(n) >= 100 ? 0 : 2);   // dinero corto: sin centavos en cantidades grandes
const PASOS = [0.05, 0.1, 0.2, 0.25, 0.5, 1, 2, 2.5, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000];
const pasoBonito = x => PASOS.find(p => p >= x) || 10000;
const bajar = (x, p) => +(Math.floor(x / p + 1e-9) * p).toFixed(2);   // los precios de compra se redondean hacia abajo
const subir = (x, p) => +(Math.ceil(x / p - 1e-9) * p).toFixed(2);

/* ---------- Cálculo ---------- */
/* Devuelve todo lo que la pantalla necesita, o null si faltan datos */
/* Los tres márgenes de Ajustes, siempre en orden: mínimo ≤ ideal ≤ para abrir */
function umbrales() {
  const [minimo, ideal, apertura] = [+datos.minimo || 0, +datos.ideal || 0, +datos.apertura || 0].sort((a, b) => a - b);
  return {minimo, ideal, apertura};
}
function modelo() {
  const merma = num($('merma').value);
  const venta = num($('venta').value);
  if (!(venta > 0) || isNaN(merma) || merma < 0 || merma >= 100) return null;
  const U = umbrales();
  const r = 1 - merma / 100, g = +datos.gastos || 0;
  // Margen sobre lo invertido: (venta − costo) ÷ costo, con costo = (compra + gastos) ÷ (1 − merma)
  const precioCon = m => venta * r / (1 + m / 100) - g;          // precio de compra que deja un margen m sobre la inversión
  const margenCon = p => (p + g) > 0 ? (venta * r / (p + g) - 1) * 100 : Infinity;
  const cero = precioCon(0);
  const paso = pasoBonito(Math.abs(cero) / 60);
  const M = {
    merma, venta, r, g, paso, precioCon, margenCon, cero, U,
    ofrece: bajar(precioCon(U.apertura), paso),
    ideal: bajar(precioCon(U.ideal), paso),
    tope: bajar(precioCon(U.minimo), paso),
  };
  M.abrir = [M.ofrece, M.ideal, M.tope].find(p => p > 0) || 0;   // nunca sugerir un precio negativo
  return M;
}
/* El color de un precio se decide con los mismos precios que se ven en pantalla, para que nunca se contradigan */
function estadoPrecio(M, P) {
  if (M.margenCon(P) < 0) return 'mal';
  if (M.ideal > 0 && P <= M.ideal) return 'bien';
  if (M.tope > 0 && P <= M.tope) return 'justo';
  return 'mal';
}
function estado(m) {   // solo para ofertas antiguas guardadas sin color
  const U = umbrales();
  return m >= U.ideal ? 'bien' : m >= U.minimo ? 'justo' : 'mal';
}

/* ---------- Pantalla Negociar ---------- */
function pintar() {
  const M = modelo();
  const P = num($('compra').value);
  const cant = $('cantidad').value.trim() === '' ? 1 : num($('cantidad').value);   // vacío = 1 lb
  const u = datos.unidad;
  const ver = $('veredicto'), pal = $('v-palabra'), txt = $('v-texto');
  const poner = (id, v) => $(id).textContent = v;
  $('v-negociar').querySelector('.cifras').classList.toggle('sin-lote', !(cant > 0));

  const mt = $('merma').value.trim();
  $('aviso-merma').hidden = !(mt && num(mt) === 0);
  ['c-margen', 'c-gan', 'c-lote', 'k-ofrece', 'k-ideal', 'k-tope', 'k-cero'].forEach(id => poner(id, '—'));
  ['k-ofrece-m', 'k-ideal-m', 'k-tope-m', 'c-recargo'].forEach(id => poner(id, ''));

  if (!M) {
    ver.className = 'veredicto vacio';
    const mermaTxt = $('merma').value.trim(), merma = num(mermaTxt), venta = num($('venta').value);
    if (!datos.especies.length && !$('venta').value) { pal.textContent = 'Agrega tu primer pescado'; txt.textContent = 'Toca “+ Nuevo” arriba.'; }
    else if (!(venta > 0)) { pal.textContent = '¿A cuánto lo vendes?'; txt.textContent = 'Pon tu precio de venta por ' + u + ' limpia.'; }
    else if (!mermaTxt) { pal.textContent = '¿Cuánta merma tiene?'; txt.textContent = 'Pon la merma de este pescado. Si no tiene, pon 0.'; }
    else { pal.textContent = 'Revisa la merma'; txt.textContent = isNaN(merma) ? 'No entiendo ese número.' : 'Tiene que estar entre 0 y 99%.'; }
    pintarDeslizador(null); pintarEscalera(null, P, cant);
    return;
  }

  const etq = (id, p) => { poner(id, p > 0 ? fmtN(p) : 'no da'); poner(id + '-m', p > 0 ? 'margen ' + fmtN(M.margenCon(p), 0) + '%' : ''); };
  etq('k-ofrece', M.ofrece);
  etq('k-ideal', M.ideal);
  etq('k-tope', M.tope);
  poner('k-cero', M.cero > 0 ? dinero(bajar(M.cero, 0.01)) : '0');
  $('nota-claves').hidden = !(M.cero > 0);

  pintarDeslizador(M, P);
  pintarEscalera(M, P, cant);

  const sinMargen = !(M.tope > 0);   // ni pagando muy poco llegas a tu margen mínimo
  if (!(P > 0)) {
    ver.className = 'veredicto vacio';
    pal.textContent = '¿Cuánto te piden?';
    txt.textContent = !(M.cero > 0) ? textoSinGanancia(M) : sinMargen
      ? `Con tu precio de venta no llegas a tu margen mínimo (${fmtN(M.U.minimo, 1)}%). Sube el precio de venta.`
      : `Abre ofreciendo ${dinero(M.abrir)}. No pases de ${dinero(M.tope)}.`;
    return;
  }

  const costo = (P + M.g) / M.r;
  const gan = M.venta - costo;
  const m = gan / costo * 100;
  const est = estadoPrecio(M, P);
  poner('c-margen', pct(m));
  poner('c-recargo', m >= 0 ? 'ganas ' + fmtN(m, 1) + ' de cada 100' : 'pierdes ' + fmtN(-m, 1) + ' de cada 100');
  poner('c-gan', fmtD(gan));
  if (cant > 0) poner('c-lote', dinero(Math.round(cant * M.r * M.venta - cant * (P + M.g))));

  ver.className = 'veredicto ' + est;
  if (m < 0) {
    pal.textContent = 'PIERDES DINERO';
    txt.textContent = `Pierdes ${dinero(+(-gan).toFixed(2))} por cada ${u} que vendes.` + (sinMargen ? ' Sube tu precio de venta.' : ` Tu tope es ${dinero(M.tope)}.`);
  } else if (est === 'mal') {
    pal.textContent = 'NO TE CONVIENE';
    txt.textContent = sinMargen
      ? `Con tu precio de venta no llegas a tu mínimo de ${fmtN(M.U.minimo, 1)}%.`
      : `Tu tope es ${dinero(M.tope)}. Pide que baje ${dinero(+(P - M.tope).toFixed(2))}.`;
  } else if (est === 'justo') {
    pal.textContent = 'NEGOCIA';
    txt.textContent = (M.ideal > 0 ? `Pide que baje a ${dinero(M.ideal)}.` : 'Pide que baje lo más que puedas.') + ' Si no baja, todavía te sirve.';
  } else {
    pal.textContent = 'COMPRA';
    txt.textContent = M.ofrece > 0 && P > M.ofrece ? `Buen precio. Si puedes, pide ${dinero(M.ofrece)}.` : 'Muy buen precio. Ciérralo.';
  }
}

function textoSinGanancia(M) {
  return 'Con esta merma' + (M.g > 0 ? ' y tus gastos (' + dinero(M.g) + ' por ' + datos.unidad + ')' : '') + ' pierdes a cualquier precio. Sube el precio de venta' + (M.g > 0 ? ' o baja los gastos en Ajustes.' : '.');
}
function pintarDeslizador(M, P) {
  const d = $('desliz');
  if (!M || !(M.cero > 0)) { d.disabled = true; poner2('', ''); d.style.removeProperty('--pista'); return; }
  d.disabled = false;
  const min = Math.max(0, bajar(M.precioCon(M.U.apertura + 20), M.paso));
  const max = subir(M.cero * 1.1, M.paso);
  d.min = min; d.max = max; d.step = M.paso;
  d.value = P > 0 ? Math.min(max, Math.max(min, P)) : M.abrir;
  poner2(fmtN(min), fmtN(max));
  const a = x => (Math.min(100, Math.max(0, (x - min) / (max - min) * 100))).toFixed(1) + '%';
  const vI = a(M.ideal), vT = a(Math.min(M.tope, M.cero));
  d.style.setProperty('--pista', `linear-gradient(90deg, #22c55e 0, #22c55e ${vI}, #f59e0b ${vI}, #f59e0b ${vT}, #ef4444 ${vT}, #ef4444 100%)`);
}
function poner2(a, b) { $('d-min').textContent = a; $('d-max').textContent = b; }

function pintarEscalera(M, P, cant) {
  const box = $('escalera');
  if (!M) { box.innerHTML = '<div class="esc-vacia">Elige un pescado con su precio de venta.</div>'; return; }
  if (!(M.cero > 0)) { box.innerHTML = '<div class="esc-vacia">' + textoSinGanancia(M) + '</div>'; return; }
  const ini = M.abrir;
  const fin = subir(M.cero, M.paso);
  const salto = pasoBonito(Math.max(fin - ini, M.paso) / 7);
  const precios = new Set();
  for (let p = bajar(ini, salto); p <= fin + 1e-9; p = +(p + salto).toFixed(2)) if (p > 0) precios.add(p);
  if (P > 0) precios.add(+P.toFixed(2));
  const lista = [...precios].sort((a, b) => a - b);
  const conLote = cant > 0;
  box.innerHTML = `<div class="esc-fila esc-cab"><span>Te piden</span><span>Margen</span><span>Ganas por ${datos.unidad} limpia</span><span>${conLote ? 'Ganas en total' : 'Costo por ' + datos.unidad + ' limpia'}</span></div>` +
    lista.map(p => {
      const m = M.margenCon(p), costo = (p + M.g) / M.r, gan = M.venta - costo;
      const ult = conLote ? fmtN(Math.round(cant * M.r * M.venta - cant * (p + M.g)), 0) : fmtD(costo);
      return `<button class="esc-fila${P > 0 && Math.abs(p - P) < 0.005 ? ' actual' : ''}" data-p="${p}">
        <span><i class="pt ${estadoPrecio(M, p)}"></i>${fmtN(p)}</span><span>${fmtN(m, 1)}%</span><span>${fmtD(gan)}</span><span>${ult}</span></button>`;
    }).join('');
}

function ponerPrecio(p) {
  $('compra').value = paraInput(p);
  pintar();
}

/* ---------- Especies ---------- */
const ordenadas = () => [...datos.especies].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
function pintarChips() {
  $('chips').innerHTML = ordenadas().map(e => `<button class="chip${e.id === datos.ultima ? ' activa' : ''}" data-id="${e.id}">${esc(e.nombre)}</button>`).join('') +
    '<button class="chip nueva" data-id="">+ Nuevo</button>';
}
function elegirEspecie(id, mantenerPrecio) {
  const e = datos.especies.find(x => x.id === id);
  datos.ultima = e ? e.id : ''; guardar();
  $('merma').value = e ? paraInput(e.merma) : '';
  $('venta').value = e ? paraInput(e.venta) : '';
  if (!mantenerPrecio) { $('compra').value = ''; $('cantidad').value = '1'; }   // siempre parte de 1 lb
  pintarChips(); pintar();
}
/* Si cambia la merma o el precio de venta en la negociación, se guarda en la especie */
function recordarEnEspecie() {
  const e = datos.especies.find(x => x.id === datos.ultima);
  if (!e) return;
  const m = num($('merma').value), v = num($('venta').value);
  if (!isNaN(m) && m >= 0 && m < 100) e.merma = m;
  if (!isNaN(v) && v > 0) e.venta = v;
  guardar(); pintarLista();
}

function pintarLista() {
  $('lista').innerHTML = ordenadas().map(e => `
    <button class="esp" data-id="${e.id}">
      <span class="n">${esc(e.nombre)}</span>
      <span class="d">${isNaN(e.merma) ? 'sin merma' : 'merma ' + fmtN(e.merma, 1) + '%'}<br>${isNaN(e.venta) ? '' : 'vendo a ' + dinero(e.venta)}</span>
      <svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>
    </button>`).join('');
}

let editando = null;
function abrirEditor(id) {
  editando = datos.especies.find(e => e.id === id) || null;
  $('ed-titulo').textContent = editando ? 'Editar especie' : 'Nueva especie';
  $('ed-nombre').value = editando ? editando.nombre : '';
  $('ed-merma').value = editando ? paraInput(editando.merma) : '';
  $('ed-venta').value = editando ? paraInput(editando.venta) : '';
  $('ed-entero').value = $('ed-limpio').value = '';
  $('ed-calc').textContent = 'Pesa el pescado antes y después de limpiarlo.';
  $('ed-borrar').hidden = !editando;
  $('editor').showModal();
}
function mermaPesando() {
  const ent = num($('ed-entero').value), lim = num($('ed-limpio').value);
  if (ent > 0 && lim > 0 && lim <= ent) {
    const m = (1 - lim / ent) * 100;
    $('ed-merma').value = paraInput(+m.toFixed(1));
    $('ed-calc').textContent = `De ${fmtN(ent)} quedaron ${fmtN(lim)} limpias: merma ${fmtN(m, 1)}%.`;
  } else if (ent > 0 && lim > ent) {
    $('ed-calc').textContent = 'El peso limpio no puede ser mayor que el entero.';
  } else {
    $('ed-calc').textContent = 'Pesa el pescado antes y después de limpiarlo.';
  }
}
function guardarEspecie(ev) {
  ev.preventDefault();
  const nombre = $('ed-nombre').value.trim();
  if (!nombre) { $('ed-nombre').focus(); return; }
  const merma = num($('ed-merma').value), venta = num($('ed-venta').value);
  if (!isNaN(merma) && (merma < 0 || merma >= 100)) { alert('La merma tiene que estar entre 0 y 99%.'); return; }
  if ($('ed-merma').value.trim() && isNaN(merma)) { alert('No entiendo la merma. Escribe solo el número, por ejemplo 40.'); return; }
  if ($('ed-venta').value.trim() && !(venta > 0)) { alert('El precio de venta tiene que ser un número mayor que 0.'); return; }
  const e = editando || {id: uid()};
  Object.assign(e, {nombre, merma, venta});
  if (!editando) datos.especies.push(e);
  guardar(); $('editor').close();
  pintarLista();
  if (!editando) elegirEspecie(e.id);
  else if (datos.ultima === e.id) elegirEspecie(e.id, true);   // editar el pescado actual no borra lo que te piden
  else pintarChips();
}
function borrarEspecie() {
  if (!editando || !confirm(`¿Borrar ${editando.nombre}?`)) return;
  datos.especies = datos.especies.filter(e => e !== editando);
  if (datos.ultima === editando.id) datos.ultima = '';
  guardar(); $('editor').close(); pintarLista(); elegirEspecie(datos.ultima);
}

/* ---------- Ofertas anotadas ---------- */
function anotar() {
  const M = modelo(), P = num($('compra').value);
  const b = $('anotar');
  if (!M || !(P > 0)) { b.textContent = 'Primero escribe lo que te piden'; setTimeout(() => b.textContent = 'Anotar esta oferta', 1600); return; }
  const e = datos.especies.find(x => x.id === datos.ultima);
  datos.ofertas.unshift({t: Date.now(), esp: e ? e.nombre : 'Sin especie', p: P, m: M.margenCon(P), b: 'inv', e: estadoPrecio(M, P)});
  datos.ofertas = datos.ofertas.slice(0, 60);
  guardar(); pintarOfertas();
  b.textContent = 'Anotada'; b.classList.add('hecho');
  setTimeout(() => { b.textContent = 'Anotar esta oferta'; b.classList.remove('hecho'); }, 1200);
}
function pintarOfertas() {
  $('ofertas-box').hidden = !datos.ofertas.length;
  const hoy = new Date().toDateString();
  $('ofertas').innerHTML = datos.ofertas.map(o => {
    const f = new Date(o.t);
    const h = f.toLocaleTimeString('es-ES', {hour: '2-digit', minute: '2-digit'});
    const cuando = f.toDateString() === hoy ? h : f.toLocaleDateString('es-ES', {day: 'numeric', month: 'short'}) + ' ' + h;
    const m = o.b ? o.m : o.m / (100 - o.m) * 100;   // las antiguas guardaban el margen sobre la venta
    return `<div class="of"><span class="h">${cuando}</span><span>${esc(o.esp)}</span><span>${fmtN(o.p)}</span><span class="m ${o.e || estado(m)}">${fmtN(m, 1)}%</span></div>`;
  }).join('');
}

/* ---------- Eventos ---------- */
document.querySelectorAll('.pestanas button').forEach(b => b.addEventListener('click', () => {
  document.querySelectorAll('.pestanas button').forEach(x => x.classList.toggle('activa', x === b));
  document.querySelectorAll('.vista').forEach(v => v.classList.toggle('activa', v.id === 'v-' + b.dataset.v));
  if (b.dataset.v === 'negociar') pintar();
  window.scrollTo(0, 0);
}));

$('chips').addEventListener('click', ev => {
  const c = ev.target.closest('.chip'); if (!c) return;
  if (c.classList.contains('nueva')) abrirEditor(null); else elegirEspecie(c.dataset.id);
});
['compra', 'merma', 'venta', 'cantidad'].forEach(id => $(id).addEventListener('input', pintar));
['merma', 'venta'].forEach(id => $(id).addEventListener('change', recordarEnEspecie));
document.querySelectorAll('.paso').forEach(b => b.addEventListener('click', () => {
  const M = modelo(); if (!M) return;
  const P = num($('compra').value);
  if (!(P > 0)) { const ini = M.abrir > 0 ? M.abrir : bajar(M.cero, M.paso); if (ini > 0) ponerPrecio(ini); return; }   // primer toque: empieza en tu precio para abrir
  const nuevo = +(P + (+b.dataset.d) * M.paso).toFixed(2);
  if (nuevo > 0) ponerPrecio(nuevo);
}));
$('desliz').addEventListener('input', () => ponerPrecio(+$('desliz').value));
document.querySelectorAll('.clave').forEach(b => b.addEventListener('click', () => {
  const M = modelo(); if (M && M[b.dataset.k] > 0) { ponerPrecio(M[b.dataset.k]); $('veredicto').scrollIntoView({block: 'center', behavior: 'smooth'}); }
}));
$('escalera').addEventListener('click', ev => {
  const f = ev.target.closest('.esc-fila[data-p]'); if (f) ponerPrecio(+f.dataset.p);
});
$('anotar').addEventListener('click', anotar);
$('borrar-ofertas').addEventListener('click', () => {
  if (confirm('¿Borrar todas las ofertas anotadas?')) { datos.ofertas = []; guardar(); pintarOfertas(); }
});

$('nueva').addEventListener('click', () => abrirEditor(null));
$('lista').addEventListener('click', ev => { const b = ev.target.closest('.esp'); if (b) abrirEditor(b.dataset.id); });
$('f-editor').addEventListener('submit', guardarEspecie);
$('ed-cancelar').addEventListener('click', () => $('editor').close());
$('ed-borrar').addEventListener('click', borrarEspecie);
$('ed-entero').addEventListener('input', mermaPesando);
$('ed-limpio').addEventListener('input', mermaPesando);

/* Ajustes */
function ajusteMargen(id, campo) {
  $(id).value = paraInput(datos[campo]);
  $(id).addEventListener('input', () => { const v = num($(id).value); if (v >= 0 && v <= 1000) { datos[campo] = v; guardar(); } avisoMargenes(); });
}
function avisoMargenes() {
  const ok = datos.minimo < datos.ideal && datos.ideal < datos.apertura;
  $('aj-aviso').hidden = ok;
}
ajusteMargen('aj-minimo', 'minimo');
ajusteMargen('aj-ideal', 'ideal');
ajusteMargen('aj-apertura', 'apertura');
$('aj-gastos').value = datos.gastos ? paraInput(datos.gastos) : '';
$('aj-gastos').addEventListener('input', () => { const v = num($('aj-gastos').value); datos.gastos = v >= 0 ? v : 0; guardar(); });
$('aj-gastos').addEventListener('change', () => { $('aj-gastos').value = datos.gastos ? paraInput(datos.gastos) : ''; });
['aj-minimo', 'aj-ideal', 'aj-apertura'].forEach(id => $(id).addEventListener('change', () => { $(id).value = paraInput(datos[id === 'aj-minimo' ? 'minimo' : id === 'aj-ideal' ? 'ideal' : 'apertura']); }));
$('aj-unidad').value = datos.unidad;
$('aj-moneda').value = datos.moneda;
$('aj-unidad').addEventListener('change', () => { datos.unidad = $('aj-unidad').value; guardar(); pintarUnidades(); });
$('aj-moneda').addEventListener('change', () => { datos.moneda = $('aj-moneda').value; guardar(); pintarLista(); });

function pintarUnidades() {
  const u = datos.unidad;
  document.querySelectorAll('.u-txt').forEach(el => el.textContent = 'por ' + u);
  document.querySelectorAll('.u-por').forEach(el => el.textContent = '/' + u);
  document.querySelectorAll('.u-nom').forEach(el => el.textContent = u);
}

/* ---------- Inicio ---------- */
pintarUnidades(); pintarLista(); pintarOfertas(); avisoMargenes();
elegirEspecie(datos.especies.some(e => e.id === datos.ultima) ? datos.ultima : '');

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  // Cuando llega una versión nueva, se recarga sola una vez (antes había que abrir la app dos veces)
  if (navigator.serviceWorker.controller) {
    let recargada = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (!recargada) { recargada = true; location.reload(); } });
  }
  navigator.serviceWorker.register('sw.js').then(r => r.update()).catch(() => {});
}

/* Sin zoom: bloquea el pellizco (el doble toque lo quita touch-action en el CSS) */
['gesturestart', 'gesturechange', 'gestureend'].forEach(t => document.addEventListener(t, e => e.preventDefault(), {passive: false}));
document.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault(); }, {passive: false});
