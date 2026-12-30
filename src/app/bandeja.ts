/* Páginas «Inventario» (pedidos de material) y «Bandeja» (todo lo que entra por WhatsApp, QR o la app, en un solo lugar). */
import { S } from './store';
import { esc, ic, toast } from './ui';
import { EJEMPLOS_WA } from './clasificar';
import { ESTADO_PEDIDO, SIGUIENTE, WA_CONECTADO, abierto, bandeja, cambiarEstadoPedido, crearPedido, mensajesWA, pedidos, simularWhatsApp, type EstadoPedido, type Pedido } from './pedidos';
import { hoja } from './movil-inicio';

const st = { inv: 'abiertos' as 'abiertos' | EstadoPedido | 'todos', bd: 'todo' as 'todo' | 'novedad' | 'pedido' | 'mensaje', resultado: '' };
const repintar = () => document.dispatchEvent(new Event('baco:repintar'));
export const hace = (ts: number): string => { const m = Math.max(0, Math.round((Date.now() - ts) / 60000)); return m < 1 ? 'ahora' : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} d`; };
const canalTxt = (c: string) => (c === 'whatsapp' ? 'WhatsApp' : c === 'whatsapp-revision' ? 'WhatsApp · revisar' : c === 'qr' ? 'QR' : 'App');
const canalIc = (c: string) => (c.startsWith('whatsapp') ? 'wa' : c === 'qr' ? 'qr' : 'user');
const cant = (p: Pedido) => `${p.cantidad ?? ''} ${p.unidad !== 'und' ? p.unidad + (p.cantidad && p.cantidad > 1 && !p.unidad.endsWith('s') ? 's' : '') + ' de ' : ''}`.trim();

const cabeza = (eyebrow: string, titulo: string, sub: string, accion = '') => `<header class="rs-head"><div><p class="eyebrow">${eyebrow}</p><h1>${titulo}</h1><p class="sub">${sub}</p></div>${accion}</header>`;

/* ---------------- Inventario ---------------- */
export function vInventario(): string {
  const todos = pedidos();
  const n = (e: EstadoPedido) => todos.filter((p) => p.estado === e).length;
  const lista = todos.filter((p) => (st.inv === 'todos' ? true : st.inv === 'abiertos' ? abierto(p) : p.estado === st.inv));
  const kp = (e: EstadoPedido, c: string) => `<button class="bd-k ${c} ${st.inv === e ? 'on' : ''}" data-pd="filtro-inv" data-v="${e}"><b>${n(e)}</b><small>${ESTADO_PEDIDO[e]}</small></button>`;
  const fila = (p: Pedido) => {
    const sig = SIGUIENTE[p.estado];
    return `<article class="bd-item"><div class="bd-item-h"><span class="bd-cod">${esc(p.codigo)}</span><span class="bd-can ${p.canal}">${ic(canalIc(p.canal), 1.8)}${canalTxt(p.canal)}</span><span class="bd-pri ${p.prioridad}">${p.prioridad}</span><em>${hace(new Date(p.created_at).getTime())}</em></div>
      <h3>${esc(cant(p))} ${esc(p.item)}</h3>
      <p class="bd-sub">${p.habitacion ? 'Hab. ' + esc(p.habitacion) + ' · ' : ''}${esc(p.solicitante || '—')}${p.notas && p.notas !== p.item ? ' · “' + esc(p.notas.slice(0, 80)) + '”' : ''}</p>
      <div class="bd-item-f"><span class="bd-est ${p.estado}">${ESTADO_PEDIDO[p.estado]}</span>
        ${sig ? `<button class="bd-btn pri" data-pd="avanzar" data-id="${esc(p.id)}" data-v="${sig}">${sig === 'aprobado' ? 'Aprobar' : sig === 'en_camino' ? 'Marcar en camino' : 'Marcar entregado'}</button>` : ''}
        ${abierto(p) ? `<button class="bd-btn" data-pd="avanzar" data-id="${esc(p.id)}" data-v="cancelado">Cancelar</button>` : ''}</div></article>`;
  };
  return `${cabeza('GESTIÓN DE OBRA · PISO 2', 'Inventario <b>y pedidos.</b>', 'Lo que se pide a la obra, quién lo pidió y en qué va. Los pedidos escritos por WhatsApp entran solos aquí.', `<button class="btn teal" data-pd="nuevo">${ic('plus', 2)} Nuevo pedido</button>`)}
  <div class="bd-ks">${kp('solicitado', 'k1')}${kp('aprobado', 'k2')}${kp('en_camino', 'k3')}${kp('entregado', 'k4')}</div>
  <div class="bd-seg" role="tablist">${([['abiertos', 'Abiertos'], ['todos', 'Todos']] as const).map(([k, t]) => `<button role="tab" data-pd="filtro-inv" data-v="${k}" aria-selected="${st.inv === k}" class="${st.inv === k ? 'on' : ''}">${t}</button>`).join('')}<button role="tab" data-pd="filtro-inv" data-v="cancelado" aria-selected="${st.inv === 'cancelado'}" class="${st.inv === 'cancelado' ? 'on' : ''}">Cancelados</button></div>
  <section class="bd-lista">${lista.map(fila).join('') || '<p class="bd-vacio">No hay pedidos en esta vista.</p>'}</section>`;
}

/* ---------------- Bandeja ---------------- */
export function vBandeja(): string {
  const todo = bandeja();
  const lista = todo.filter((e) => st.bd === 'todo' || e.kind === st.bd);
  const rev = todo.filter((e) => e.kind === 'mensaje').length, hoyN = todo.filter((e) => new Date(e.ts).toDateString() === new Date().toDateString()).length;
  const msgWA = mensajesWA().length;
  const seg = ([['todo', 'Todo'], ['novedad', 'Novedades'], ['pedido', 'Pedidos'], ['mensaje', `Revisión${rev ? ' · ' + rev : ''}`]] as const);
  return `${cabeza('CENTRO DE ENTRADA · PISO 2', 'Bandeja <b>centralizada.</b>', 'Novedades, pedidos y mensajes de WhatsApp en un solo lugar, con quién, cuándo y por qué canal llegaron.')}
  <section class="bd-wa ${WA_CONECTADO ? 'on' : ''}">
    <div class="bd-wa-h"><span class="bd-wa-i">${ic('wa', 1.8)}</span><span><b>${WA_CONECTADO ? 'WhatsApp conectado' : 'WhatsApp en modo simulación'}</b><small>${WA_CONECTADO ? msgWA + ' mensajes recibidos' : 'El número real se conecta con la función de Supabase (ver supabase/functions/whatsapp/LEEME.md). Mientras tanto, prueba aquí el mismo flujo.'}</small></span></div>
    <label class="bd-lb" for="bdTxt">Escribe como lo harías por WhatsApp</label>
    <textarea id="bdTxt" rows="3" placeholder="Ej.: Hab 216: el enchape del baño no ha llegado, vamos retrasados"></textarea>
    <div class="bd-ej">${EJEMPLOS_WA.map((t, i) => `<button type="button" data-pd="ejemplo" data-i="${i}">${esc(t.length > 34 ? t.slice(0, 33) + '…' : t)}</button>`).join('')}</div>
    <button class="btn teal bd-send" data-pd="enviar-wa">${ic('send', 2)} Enviar mensaje de prueba</button>
    ${st.resultado ? `<p class="bd-res">${st.resultado}</p>` : ''}
  </section>
  <div class="bd-ks bd-ks3"><div class="bd-k k1"><b>${hoyN}</b><small>Entradas hoy</small></div><div class="bd-k k2"><b>${pedidos().filter(abierto).length}</b><small>Pedidos abiertos</small></div><div class="bd-k k4"><b>${rev}</b><small>Por revisar</small></div></div>
  <div class="bd-seg" role="tablist">${seg.map(([k, t]) => `<button role="tab" data-pd="filtro-bd" data-v="${k}" aria-selected="${st.bd === k}" class="${st.bd === k ? 'on' : ''}">${t}</button>`).join('')}</div>
  <section class="bd-lista">${lista.slice(0, 60).map((e) => `<a class="bd-ent ${e.kind}" href="${e.href}"><span class="bd-ent-i">${ic(e.kind === 'pedido' ? 'proveedores' : e.kind === 'novedad' ? 'novedades' : 'help', 1.8)}</span>
      <span class="bd-ent-t"><b>${esc(e.titulo)}</b><small>${esc(e.sub)}</small><span class="bd-tags"><span class="bd-can ${e.canal}">${ic(canalIc(e.canal), 1.8)}${canalTxt(e.canal)}</span>${e.codigo ? `<span class="bd-cod">${esc(e.codigo)}</span>` : ''}<span class="bd-est">${esc(e.estado)}</span></span></span><em>${hace(e.ts)}</em></a>`).join('') || '<p class="bd-vacio">Todavía no hay entradas.</p>'}</section>`;
}

/* ---------------- formulario de pedido (hoja inferior) ---------------- */
export function formPedido(): void {
  const f = { prioridad: 'media' as Pedido['prioridad'], unidad: 'und' };
  const o = hoja(`<h2>Nuevo pedido</h2>
    <label class="mi-lb" for="pd-item">¿Qué material necesitas?</label><input id="pd-item" class="bd-in" placeholder="Ej.: cemento gris, cinta de enmascarar…" autocomplete="off">
    <div class="bd-dos"><div><label class="mi-lb" for="pd-cant">Cantidad</label><input id="pd-cant" class="bd-in" inputmode="decimal" placeholder="20"></div>
      <div><label class="mi-lb" for="pd-uni">Unidad</label><select id="pd-uni" class="bd-in">${['und', 'bulto', 'rollo', 'galon', 'caja', 'm2', 'ml', 'kg', 'litro', 'lamina', 'tubo'].map((u) => `<option>${u}</option>`).join('')}</select></div></div>
    <label class="mi-lb" for="pd-hab">Habitación (opcional)</label><input id="pd-hab" class="bd-in" inputmode="numeric" maxlength="3" placeholder="216">
    <label class="mi-lb">Prioridad</label><div class="mi-opts" id="pd-pri">${(['alta', 'media', 'baja'] as const).map((p) => `<button type="button" data-p="${p}" class="${p === 'media' ? 'on' : ''}">${p[0].toUpperCase() + p.slice(1)}</button>`).join('')}</div>
    <div class="mi-fbtn"><button type="button" data-f="x" class="sec">Cancelar</button><button type="button" data-f="ok" class="pri">Enviar pedido</button></div>`, 'mihoja');
  o.addEventListener('click', async (e) => {
    const t = e.target as HTMLElement, p = t.closest<HTMLElement>('[data-p]'), b = t.closest<HTMLElement>('[data-f]');
    if (p) { f.prioridad = p.dataset.p as Pedido['prioridad']; o.querySelectorAll('#pd-pri button').forEach((x) => x.classList.toggle('on', x === p)); return; }
    if (b?.dataset.f === 'x') { o.remove(); return; }
    if (b?.dataset.f === 'ok') {
      const v = (id: string) => (o.querySelector<HTMLInputElement>('#' + id)?.value ?? '').trim();
      const c = parseFloat(v('pd-cant').replace(',', '.'));
      const r = await crearPedido({ item: v('pd-item'), cantidad: Number.isFinite(c) ? c : null, unidad: v('pd-uni') || 'und', habitacion: /^\d{3}$/.test(v('pd-hab')) ? v('pd-hab') : null, prioridad: f.prioridad, notas: '' });
      if (r.error) { toast(r.error); return; }
      o.remove(); toast(`Pedido ${r.pedido!.codigo} registrado`); repintar();
    }
  });
}

/* ---------------- eventos de las dos páginas ---------------- */
document.addEventListener('click', async (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-pd]'); if (!b) return;
  const k = b.dataset.pd, v = b.dataset.v ?? '';
  if (k === 'filtro-inv') { st.inv = v as typeof st.inv; repintar(); }
  else if (k === 'filtro-bd') { st.bd = v as typeof st.bd; repintar(); }
  else if (k === 'nuevo') formPedido();
  else if (k === 'avanzar') { const err = await cambiarEstadoPedido(b.dataset.id!, v as EstadoPedido); toast(err ?? `Pedido ${ESTADO_PEDIDO[v as EstadoPedido].toLowerCase()}`); }
  else if (k === 'ejemplo') { const t = document.getElementById('bdTxt') as HTMLTextAreaElement | null; if (t) { t.value = EJEMPLOS_WA[+(b.dataset.i ?? 0)]; t.focus(); } }
  else if (k === 'enviar-wa') {
    const t = document.getElementById('bdTxt') as HTMLTextAreaElement | null; if (!t) return;
    const r = await simularWhatsApp(t.value, S.nombreUser || 'Gerencia Estelar');
    st.resultado = 'error' in r ? '⚠️ ' + esc(r.error) : (r.clase === 'pedido' ? '📦 ' : r.clase === 'novedad' ? '✅ ' : '❔ ') + esc(r.resumen);
    repintar();
  }
});
