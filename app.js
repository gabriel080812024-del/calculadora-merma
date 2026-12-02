'use strict';
/* Margen de Pescado — todo se guarda en el propio teléfono (localStorage). */

const CLAVE = 'margen-pescado-v1';
const $ = id => document.getElementById(id);

let datos = cargar();

function cargar() {
  try {
    const d = JSON.parse(localStorage.getItem(CLAVE));
    if (d && Array.isArray(d.especies)) return Object.assign({objetivo: 30, unidad: 'lb', moneda: 'CUP'}, d);
  } catch (e) {}
  return {especies: [], objetivo: 30, unidad: 'lb', moneda: 'CUP', ultima: ''};
}
function guardar() { localStorage.setItem(CLAVE, JSON.stringify(datos)); }

/* Acepta "300", "300,50", "1.200,50", "1,200.50" */
function num(txt) {
  let s = String(txt || '').trim().replace(/\s/g, '');
  if (!s) return NaN;
  if (s.includes(',') && s.includes('.')) {
    s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  } else s = s.replace(',', '.');
  return /^-?\d*\.?\d+$/.test(s) ? parseFloat(s) : NaN;
}
const fmtN = (n, dec = 2) => n.toLocaleString('es-ES', {minimumFractionDigits: 0, maximumFractionDigits: dec, useGrouping: 'always'});
const dinero = n => fmtN(n) + ' ' + datos.moneda;
const pct = n => fmtN(n, 1) + '%';
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

/* ---------- Unidades en las etiquetas ---------- */
function pintarUnidades() {
  const u = datos.unidad;
  document.querySelectorAll('.u-txt').forEach(el => {
    el.textContent = el.textContent.includes('limpia') ? `por ${u} limpia` : `por ${u}`;
  });
  document.querySelectorAll('.u-nom').forEach(el => el.textContent = u);
}

/* ---------- Selector de especie ---------- */
function pintarSelector() {
  const sel = $('especie');
  const orden = [...datos.especies].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  sel.innerHTML = '<option value="">Sin especie (escribo la merma)</option>' +
    orden.map(e => `<option value="${e.id}">${esc(e.nombre)}${isNaN(e.merma) ? '' : ' — merma ' + fmtN(e.merma, 1) + '%'}</option>`).join('');
  sel.value = datos.especies.some(e => e.id === datos.ultima) ? datos.ultima : '';
}
function esc(s) { return String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c])); }

function aplicarEspecie() {
  const e = datos.especies.find(x => x.id === $('especie').value);
  datos.ultima = e ? e.id : ''; guardar();
  if (e) {
    $('merma').value = isNaN(e.merma) ? '' : fmtN(e.merma, 2).replace(/\./g, '');
    $('venta').value = isNaN(e.venta) ? '' : fmtN(e.venta, 2).replace(/\./g, '');
  }
  calcular();
}

/* ---------- Cálculo ---------- */
function calcular() {
  const compra = num($('compra').value);
  const merma = num($('merma').value) || 0;
  const venta = num($('venta').value);
  const gastos = num($('gastos').value) || 0;
  const cant = num($('cantidad').value);
  const obj = datos.objetivo / 100;
  const res = $('resultado');
  const u = datos.unidad;
  $('g-obj').textContent = fmtN(datos.objetivo, 1);

  const poner = (id, v) => $(id).textContent = v;
  ['r-costo', 'r-gan', 'r-recargo', 'g-venta', 'g-compra'].forEach(id => poner(id, '—'));
  $('r-lote').hidden = true;
  res.className = 'resultado vacio';
  poner('r-margen', '—');

  if (merma < 0 || merma >= 100) { poner('r-estado', 'La merma tiene que estar entre 0 y 99%'); return; }
  const rinde = 1 - merma / 100;               // lb limpias por cada lb comprada

  // Precio máximo de compra: solo necesita el precio de venta
  if (!isNaN(venta) && venta > 0) {
    const max = venta * (1 - obj) * rinde - gastos;
    poner('g-compra', max > 0 ? dinero(max) + ' / ' + u : 'no da');
  }

  if (isNaN(compra) || compra <= 0) {
    poner('r-estado', isNaN(venta) ? 'Escribe el precio de compra y de venta' : 'Escribe el precio de compra');
    return;
  }

  const costo = (compra + gastos) / rinde;     // costo por lb limpia
  poner('r-costo', dinero(costo));
  poner('g-venta', dinero(costo / (1 - obj)) + ' / ' + u);

  if (isNaN(venta) || venta <= 0) { poner('r-estado', 'Escribe el precio de venta para ver el margen'); return; }

  const gan = venta - costo;
  const margen = gan / venta * 100;
  poner('r-margen', pct(margen));
  poner('r-gan', dinero(gan));
  poner('r-recargo', pct(gan / costo * 100));

  if (margen < 0) { res.className = 'resultado mal'; poner('r-estado', 'Con estos precios pierdes dinero'); }
  else if (margen < datos.objetivo) { res.className = 'resultado justo'; poner('r-estado', `Por debajo de tu ${fmtN(datos.objetivo, 1)}%`); }
  else { res.className = 'resultado bien'; poner('r-estado', `Buen margen: llega a tu ${fmtN(datos.objetivo, 1)}%`); }

  if (!isNaN(cant) && cant > 0) {
    const limpio = cant * rinde, paga = cant * (compra + gastos), cobra = limpio * venta;
    poner('r-limpio', fmtN(limpio) + ' ' + u);
    poner('r-invierte', dinero(paga));
    poner('r-cobra', dinero(cobra));
    poner('r-gantotal', dinero(cobra - paga));
    $('r-lote').hidden = false;
  }
}

/* ---------- Lista de especies ---------- */
function pintarLista() {
  const orden = [...datos.especies].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  $('lista').innerHTML = orden.map(e => `
    <button class="esp" data-id="${e.id}">
      <span class="n">${esc(e.nombre)}</span>
      <span class="d">${isNaN(e.merma) ? 'sin merma' : 'merma ' + fmtN(e.merma, 1) + '%'}<br>${isNaN(e.venta) ? '' : 'venta ' + dinero(e.venta)}</span>
      <svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>
    </button>`).join('');
}

let editando = null;
function abrirEditor(id) {
  editando = datos.especies.find(e => e.id === id) || null;
  $('ed-titulo').textContent = editando ? 'Editar especie' : 'Nueva especie';
  $('ed-nombre').value = editando ? editando.nombre : '';
  $('ed-merma').value = editando && !isNaN(editando.merma) ? fmtN(editando.merma, 2).replace(/\./g, '') : '';
  $('ed-venta').value = editando && !isNaN(editando.venta) ? fmtN(editando.venta, 2).replace(/\./g, '') : '';
  $('ed-entero').value = $('ed-limpio').value = '';
  $('ed-calc').textContent = 'Pesa el pescado antes y después de limpiarlo.';
  $('ed-borrar').hidden = !editando;
  $('editor').showModal();
}
function mermaPesando() {
  const ent = num($('ed-entero').value), lim = num($('ed-limpio').value);
  if (ent > 0 && lim >= 0 && lim <= ent) {
    const m = (1 - lim / ent) * 100;
    $('ed-merma').value = fmtN(m, 1).replace(/\./g, '');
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
  Object.assign(e, {nombre, merma: isNaN(merma) ? NaN : merma, venta: isNaN(venta) ? NaN : venta});
  if (!editando) datos.especies.push(e);
  guardar(); $('editor').close();
  pintarLista(); pintarSelector();
  if (datos.ultima === e.id) aplicarEspecie();
}
function borrarEspecie() {
  if (!editando || !confirm(`¿Borrar ${editando.nombre}?`)) return;
  datos.especies = datos.especies.filter(e => e !== editando);
  guardar(); $('editor').close(); pintarLista(); pintarSelector(); calcular();
}

/* JSON no guarda NaN: se convierte en null; lo devolvemos a NaN al leer */
datos.especies.forEach(e => { if (e.merma == null) e.merma = NaN; if (e.venta == null) e.venta = NaN; });

/* ---------- Pestañas ---------- */
document.querySelectorAll('.pestanas button').forEach(b => b.addEventListener('click', () => {
  document.querySelectorAll('.pestanas button').forEach(x => x.classList.toggle('activa', x === b));
  document.querySelectorAll('.vista').forEach(v => v.classList.toggle('activa', v.id === 'v-' + b.dataset.v));
  if (b.dataset.v === 'calcular') { pintarSelector(); calcular(); }
  window.scrollTo(0, 0);
}));

/* ---------- Eventos ---------- */
$('especie').addEventListener('change', aplicarEspecie);
['compra', 'merma', 'venta', 'gastos', 'cantidad'].forEach(id => $(id).addEventListener('input', calcular));
$('nueva').addEventListener('click', () => abrirEditor(null));
$('lista').addEventListener('click', ev => { const b = ev.target.closest('.esp'); if (b) abrirEditor(b.dataset.id); });
$('f-editor').addEventListener('submit', guardarEspecie);
$('ed-cancelar').addEventListener('click', () => $('editor').close());
$('ed-borrar').addEventListener('click', borrarEspecie);
$('ed-entero').addEventListener('input', mermaPesando);
$('ed-limpio').addEventListener('input', mermaPesando);

$('aj-objetivo').value = fmtN(datos.objetivo, 1);
$('aj-unidad').value = datos.unidad;
$('aj-moneda').value = datos.moneda;
$('aj-objetivo').addEventListener('input', () => {
  const v = num($('aj-objetivo').value);
  if (v >= 0 && v < 100) { datos.objetivo = v; guardar(); }
});
$('aj-unidad').addEventListener('change', () => { datos.unidad = $('aj-unidad').value; guardar(); pintarUnidades(); pintarLista(); });
$('aj-moneda').addEventListener('change', () => { datos.moneda = $('aj-moneda').value; guardar(); pintarLista(); });

/* ---------- Inicio ---------- */
pintarUnidades(); pintarSelector(); pintarLista();
if ($('especie').value) aplicarEspecie(); else calcular();

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
