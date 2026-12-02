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
  let s = String(txt == null ? '' : txt).trim().replace(/\s/g, '');
  if (!s) return NaN;
  if (s.includes(',') && s.includes('.')) {
    s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  } else s = s.replace(',', '.');
  return /^-?\d*\.?\d+$/.test(s) ? parseFloat(s) : NaN;
}
const fmtN = (n, dec = 2) => n.toLocaleString('es-ES', {minimumFractionDigits: 0, maximumFractionDigits: dec, useGrouping: 'always'});
const dinero = n => fmtN(n) + ' ' + datos.moneda;
const pct = n => fmtN(n, 1) + '%';
const paraInput = n => isNaN(n) ? '' : String(+n.toFixed(2)).replace('.', ',');
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

const PASOS = [0.05, 0.1, 0.2, 0.25, 0.5, 1, 2, 2.5, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000];
const pasoBonito = x => PASOS.find(p => p >= x) || 1000;
const bajar = (x, p) => +(Math.floor(x / p + 1e-9) * p).toFixed(2);   // los precios de compra se redondean hacia abajo
const subir = (x, p) => +(Math.ceil(x / p - 1e-9) * p).toFixed(2);

/* ---------- Cálculo ---------- */
/* Devuelve todo lo que la pantalla necesita, o null si faltan datos */
function modelo() {
  const merma = num($('merma').value) || 0;
  const venta = num($('venta').value);
  if (!(venta > 0) || merma < 0 || merma >= 100) return null;
  const r = 1 - merma / 100, g = +datos.gastos || 0;
  const precioCon = m => venta * (1 - m / 100) * r - g;          // precio de compra que deja un margen m
  const margenCon = p => (venta - (p + g) / r) / venta * 100;
  const cero = precioCon(0);
  const paso = pasoBonito(cero / 60);
  return {
    merma, venta, r, g, paso, precioCon, margenCon, cero,
    ofrece: bajar(precioCon(datos.apertura), paso),
    ideal: bajar(precioCon(datos.ideal), paso),
    tope: bajar(precioCon(datos.minimo), paso),
  };
}
function estado(m) {
  if (m >= datos.ideal) return 'bien';
  if (m >= datos.minimo) return 'justo';
  return 'mal';
}

/* ---------- Pantalla Negociar ---------- */
function pintar() {
  const M = modelo();
  const P = num($('compra').value);
  const cant = num($('cantidad').value);
  const u = datos.unidad;
  const ver = $('veredicto'), pal = $('v-palabra'), txt = $('v-texto');
  const poner = (id, v) => $(id).textContent = v;
  $('v-negociar').querySelector('.cifras').classList.toggle('sin-lote', !(cant > 0));

  ['c-margen', 'c-gan', 'c-lote', 'k-ofrece', 'k-ideal', 'k-tope', 'k-cero'].forEach(id => poner(id, '—'));
  ['k-ofrece-m', 'k-ideal-m', 'k-tope-m'].forEach(id => poner(id, ''));

  if (!M) {
    ver.className = 'veredicto vacio';
    if (!datos.especies.length && !$('venta').value) { pal.textContent = 'Agrega tu primer pescado'; txt.textContent = 'Toca “+ Nuevo” arriba.'; }
    else if (num($('merma').value) >= 100) { pal.textContent = 'Revisa la merma'; txt.textContent = 'Tiene que estar entre 0 y 99%.'; }
    else { pal.textContent = '¿A cuánto lo vendes?'; txt.textContent = 'Pon tu precio de venta por ' + u + ' limpia.'; }
    pintarDeslizador(null); pintarEscalera(null, P, cant);
    return;
  }

  const etq = (id, p, m) => { poner(id, p > 0 ? fmtN(p) : 'no da'); poner(id + '-m', p > 0 ? 'margen ' + fmtN(m, 0) + '%' : ''); };
  etq('k-ofrece', M.ofrece, M.margenCon(M.ofrece));
  etq('k-ideal', M.ideal, M.margenCon(M.ideal));
  etq('k-tope', M.tope, M.margenCon(M.tope));
  poner('k-cero', M.cero > 0 ? dinero(bajar(M.cero, 0.01)) : '0');

  pintarDeslizador(M, P);
  pintarEscalera(M, P, cant);

  if (!(P > 0)) {
    ver.className = 'veredicto vacio';
    pal.textContent = '¿Cuánto te piden?';
    txt.textContent = M.tope > 0 ? `Abre ofreciendo ${dinero(M.ofrece)}. No pases de ${dinero(M.tope)}.` : 'Con ese precio de venta no hay margen.';
    return;
  }

  const costo = (P + M.g) / M.r;
  const gan = M.venta - costo;
  const m = gan / M.venta * 100;
  const est = estado(m);
  poner('c-margen', pct(m));
  poner('c-gan', fmtN(gan));
  if (cant > 0) poner('c-lote', dinero(cant * M.r * M.venta - cant * (P + M.g)));

  ver.className = 'veredicto ' + est;
  if (m < 0) {
    pal.textContent = 'PIERDES DINERO';
    txt.textContent = `Pierdes ${dinero(-gan)} por ${u}. Tu tope es ${dinero(M.tope)}.`;
  } else if (est === 'mal') {
    pal.textContent = 'NO TE CONVIENE';
    txt.textContent = `Tu tope es ${dinero(M.tope)}. Pide que baje ${dinero(+(P - M.tope).toFixed(2))}.`;
  } else if (est === 'justo') {
    pal.textContent = 'NEGOCIA';
    txt.textContent = `Pide que baje a ${dinero(M.ideal)}. Si no baja, todavía te sirve.`;
  } else {
    pal.textContent = 'COMPRA';
    txt.textContent = P > M.ofrece ? `Buen precio. Si puedes, pide ${dinero(M.ofrece)}.` : 'Muy buen precio. Ciérralo.';
  }
}

function pintarDeslizador(M, P) {
  const d = $('desliz');
  if (!M || !(M.cero > 0)) { d.disabled = true; poner2('', ''); d.style.removeProperty('--pista'); return; }
  d.disabled = false;
  const min = Math.max(0, bajar(M.precioCon(Math.min(95, datos.apertura + 15)), M.paso));
  const max = subir(M.cero * 1.1, M.paso);
  d.min = min; d.max = max; d.step = M.paso;
  d.value = P > 0 ? Math.min(max, Math.max(min, P)) : M.ofrece;
  poner2(fmtN(min), fmtN(max));
  const a = x => ((x - min) / (max - min) * 100).toFixed(1) + '%';
  const vI = a(M.ideal), vT = a(M.tope);
  d.style.setProperty('--pista', `linear-gradient(90deg, #22c55e 0, #22c55e ${vI}, #f59e0b ${vI}, #f59e0b ${vT}, #ef4444 ${vT}, #ef4444 100%)`);
}
function poner2(a, b) { $('d-min').textContent = a; $('d-max').textContent = b; }

function pintarEscalera(M, P, cant) {
  const box = $('escalera');
  if (!M || !(M.cero > 0)) { box.innerHTML = '<div class="esc-vacia">Elige un pescado con su precio de venta.</div>'; return; }
  const ini = M.ofrece > 0 ? M.ofrece : 0;
  const fin = subir(M.cero, M.paso);
  const salto = pasoBonito((fin - ini) / 7);
  const precios = new Set();
  for (let p = bajar(ini, salto); p <= fin + 1e-9; p = +(p + salto).toFixed(2)) if (p > 0) precios.add(p);
  if (P > 0) precios.add(+P.toFixed(2));
  const lista = [...precios].sort((a, b) => a - b);
  const conLote = cant > 0;
  box.innerHTML = `<div class="esc-fila esc-cab"><span>Precio</span><span>Margen</span><span>Ganas/${datos.unidad}</span><span>${conLote ? 'Total' : 'Costo real'}</span></div>` +
    lista.map(p => {
      const m = M.margenCon(p), costo = (p + M.g) / M.r, gan = M.venta - costo;
      const ult = conLote ? fmtN(cant * M.r * M.venta - cant * (p + M.g), 0) : fmtN(costo, 0);
      return `<button class="esc-fila${P > 0 && Math.abs(p - P) < 0.005 ? ' actual' : ''}" data-p="${p}">
        <span><i class="pt ${estado(m)}"></i>${fmtN(p)}</span><span>${fmtN(m, 1)}%</span><span>${fmtN(gan, 0)}</span><span>${ult}</span></button>`;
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
function elegirEspecie(id) {
  const e = datos.especies.find(x => x.id === id);
  datos.ultima = e ? e.id : ''; guardar();
  $('merma').value = e ? paraInput(e.merma) : '';
  $('venta').value = e ? paraInput(e.venta) : '';
  $('compra').value = '';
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
  if (ent > 0 && lim >= 0 && lim <= ent) {
    const m = (1 - lim / ent) * 100;
    $('ed-merma').value = paraInput(+m.toFixed(1));
    $('ed-calc').textContent = `De ${fmtN(ent)} quedaron ${fmtN(lim)} limpias: merma ${fmtN(m, 1)}%.`;
  } else if (ent > 0 && lim > ent) {
    $('ed-calc').textContent = 'El peso limpio no puede ser mayor que el entero.';
  }
}
function guardarEspecie(ev) {
  ev.preventDefault();
  const nombre = $('ed-nombre').value.trim();
  if (!nombre) { $('ed-nombre').focus(); return; }
  const merma = num($('ed-merma').value), venta = num($('ed-venta').value);
  if (!isNaN(merma) && (merma < 0 || merma >= 100)) { alert('La merma tiene que estar entre 0 y 99%.'); return; }
  const e = editando || {id: uid()};
  Object.assign(e, {nombre, merma, venta});
  if (!editando) datos.especies.push(e);
  guardar(); $('editor').close();
  pintarLista();
  if (!editando || datos.ultima === e.id) elegirEspecie(e.id); else pintarChips();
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
  datos.ofertas.unshift({t: Date.now(), esp: e ? e.nombre : 'Sin especie', p: P, m: M.margenCon(P)});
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
    return `<div class="of"><span class="h">${cuando}</span><span>${esc(o.esp)}</span><span>${fmtN(o.p)}</span><span class="m ${estado(o.m)}">${fmtN(o.m, 1)}%</span></div>`;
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
  const base = P > 0 ? P : M.ofrece;
  ponerPrecio(Math.max(0, +(base + (+b.dataset.d) * M.paso).toFixed(2)));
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
  $(id).addEventListener('input', () => { const v = num($(id).value); if (v >= 0 && v < 100) { datos[campo] = v; guardar(); } });
}
ajusteMargen('aj-minimo', 'minimo');
ajusteMargen('aj-ideal', 'ideal');
ajusteMargen('aj-apertura', 'apertura');
$('aj-gastos').value = datos.gastos ? paraInput(datos.gastos) : '';
$('aj-gastos').addEventListener('input', () => { const v = num($('aj-gastos').value); datos.gastos = v >= 0 ? v : 0; guardar(); });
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
pintarUnidades(); pintarLista(); pintarOfertas();
elegirEspecie(datos.especies.some(e => e.id === datos.ultima) ? datos.ultima : '');

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
