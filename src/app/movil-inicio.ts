/* Inicio móvil: mezcla equilibrada de las TRES referencias, con su estética y sus funcionalidades.
   · Submittals Tracker  → pestañas con subrayado coral, tarjeta de proyecto, dona de estados, tarjetas con ícono pastel, barras naranjas,
                           «última actividad» con filtro de estado, acciones rápidas, formulario en 2 pasos, notificaciones.
   · Construction App    → hero del edificio, tarjetas con % y flecha, selector de fecha (semana), «progreso planeado», fases con anillo.
   · Livingo             → cabecera con avatar, buscador con resultados y botón de filtro, chips que filtran, etiqueta de vidrio, píldora negra.
   Todos los números salen de los datos reales de la obra (cronograma, avance validado y novedades). */
import { OBRA, DIA, fechaCorta, progAct, realAct, type Act } from './obra';
import { S, listaNovedades, agregarNovedad, nuevoId } from './store';
import { ESPECIALIDADES, TIPOS, UBICACIONES, type Novedad } from './data';
import { esc, ic, toast } from './ui';
import { pedidos, abierto as pedidoAbierto, mensajesWA } from './pedidos';
import { formPedido, hace } from './bandeja';

export const esMovil = (): boolean => matchMedia('(max-width:720px)').matches;

/* ---------------- estado de la pantalla ---------------- */
const st = { esp: '', dia: 0, est: 'todas' as 'todas' | 'abiertas' | 'cerradas' };

const pct = (v: number) => Math.round(v * 100) + '%';
const ESP: [string, string][] = [['arq', 'Arquitectura'], ['hid', 'Hidrosanitaria'], ['ele', 'Eléctrica'], ['coo', 'Pruebas y entrega']];
const CORTO: Record<string, string> = { arq: 'Arq.', hid: 'Hidro', ele: 'Eléct.', coo: 'Pruebas' };
const COLS = ['#F0584B', '#F5A12B', '#4C7CF0', '#14A56B'];
const T = (s: string) => new Date(s).getTime();
const fin = (acts: { fin: string }[]) => (acts.length ? fechaCorta(Math.max(...acts.map((a) => T(a.fin)))) : '—');
const iniciales = (t: string) => t.split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase() || 'BA';
const min = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const esTipo = (n: Novedad, t: string) => n.tipo.toLowerCase() === t;
/** Ponderado por días programados, igual que el avance de la obra, pero sobre cualquier subconjunto de actividades. */
function agg(acts: Act[]): { prog: number; real: number; n: number; hechas: number } {
  let w = 0, p = 0, r = 0, h = 0;
  for (const a of acts) { const k = Math.max(1, a.dias); w += k; p += progAct(a) * k; r += realAct(a) * k; if (realAct(a) >= 1) h++; }
  return { prog: w ? p / w : 0, real: w ? r / w : 0, n: acts.length, hechas: h };
}
const lunes = (t: number) => { const d = new Date(t); const w = (d.getDay() + 6) % 7; return new Date(d.getFullYear(), d.getMonth(), d.getDate() - w).getTime(); };
const diaTxt = (t: number) => new Date(t).toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' });

function anillo(p: number): string {
  const L = 2 * Math.PI * 18;
  return `<span class="mi-ring"><svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="18" fill="none" stroke="#FBE3C6" stroke-width="4"/><circle cx="22" cy="22" r="18" fill="none" stroke="#F29A1F" stroke-width="4" stroke-linecap="round" stroke-dasharray="${(Math.max(0.02, p) * L).toFixed(1)} ${L.toFixed(1)}" transform="rotate(-90 22 22)"/></svg><b>${Math.round(p * 100)}%</b></span>`;
}
function dona(partes: { v: number; c: string }[], centro: string, sub: string): string {
  const R = 62, L = 2 * Math.PI * R, tot = partes.reduce((s, x) => s + x.v, 0) || 1; let acc = 0;
  const arcos = partes.filter((x) => x.v > 0).map((x) => { const len = (x.v / tot) * L, gap = Math.min(6, len * 0.12); const s = `<circle cx="90" cy="90" r="${R}" fill="none" stroke="${x.c}" stroke-width="26" stroke-dasharray="${Math.max(0, len - gap).toFixed(1)} ${(L - len + gap).toFixed(1)}" stroke-dashoffset="${(-acc).toFixed(1)}" transform="rotate(-90 90 90)"/>`; acc += len; return s; }).join('');
  return `<div class="mi-dona"><svg viewBox="0 0 180 180" role="img" aria-label="Estado de las actividades">${arcos}</svg><div class="mi-dona-c"><b>${centro}</b><small>${sub}</small></div></div>`;
}

/* ---------------- vista ---------------- */
export function vInicioMovil(): string {
  if (!OBRA) return '<div class="mi"><p class="mi-cargando">Cargando cronograma…</p></div>';
  const todas = OBRA.actividades, acts = st.esp ? todas.filter((a) => a.esp === st.esp) : todas;
  const ob = agg(acts), nomEsp = ESP.find(([i]) => i === st.esp)?.[1] ?? 'Torre Suites · Piso 2';
  const hechas = ob.hechas;
  const vencidas = acts.filter((a) => realAct(a) < 1 && progAct(a) >= 1).length;
  const enCurso = acts.filter((a) => realAct(a) < 1 && progAct(a) > 0 && progAct(a) < 1).length;
  const porIniciar = acts.filter((a) => realAct(a) < 1 && progAct(a) === 0).length;
  const resto = enCurso + porIniciar;
  const nov = listaNovedades(), ab = nov.filter((n) => n.estado !== 'Cerrada');
  const retr = ab.filter((n) => esTipo(n, 'retraso')).length, imp = ab.filter((n) => esTipo(n, 'imprevisto') || esTipo(n, 'interferencia')).length;
  const nombre = S.nombreUser || 'Gerencia Estelar';
  const hoy0 = new Date().toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' });
  const alto = (n: number) => Math.round(36 + Math.sqrt(n / Math.max(1, acts.length)) * 130);
  const espDatos = ESP.map(([id, nom]) => { const l = todas.filter((x) => x.esp === id), a = agg(l); return { id, nom, real: a.real, prog: a.prog, n: a.n, fin: fin(l) }; });
  const tile = (icn: string, n: number, t: string, c: string, href: string) => `<a class="mi-tile" href="${href}"><span class="mi-tile-i ${c}">${ic(icn, 1.8)}</span><span><b>${n}</b><small>${t}</small></span></a>`;
  const ts = (t: number) => fechaCorta(t);
  const equipo = [...new Set(nov.map((n) => n.quien).filter(Boolean))].slice(0, 4);
  const dIni = T(OBRA.inicio), dFin = T(OBRA.entrega);
  let recientes = [...nov].sort((a, b) => b.ts - a.ts);
  if (st.est === 'abiertas') recientes = recientes.filter((n) => n.estado !== 'Cerrada'); else if (st.est === 'cerradas') recientes = recientes.filter((n) => n.estado === 'Cerrada');
  recientes = recientes.slice(0, 3);
  // semana (selector de fecha): se ancla al día de hoy, o al último día de obra si el cronograma ya terminó
  const ancla = Math.min(Math.max(Date.now(), dIni), dFin), sem = lunes(ancla);
  if (!st.dia) st.dia = ancla;
  const dias = Array.from({ length: 7 }, (_, i) => sem + i * DIA);
  const delDia = (t: number) => acts.filter((a) => T(a.ini) <= t + DIA - 1 && T(a.fin) >= t);
  const progDia = delDia(st.dia);
  const faseList = [...new Set(acts.map((a) => a.fase))].sort((a, b) => parseInt(a) - parseInt(b));

  const pAb = pedidos().filter(pedidoAbierto), msgs = mensajesWA().slice(0, 3);
  const entrada = `<div class="mi-in-k"><a href="#inventario"><b>${pAb.length}</b><small>Pedidos abiertos</small></a><a href="#bandeja"><b>${mensajesWA().filter((x) => x.estado !== 'procesado').length}</b><small>Por revisar</small></a><a href="#novedades"><b>${ab.length}</b><small>Novedades abiertas</small></a></div>`
    + (msgs.map((x) => `<a class="mi-act sm" href="#bandeja"><span class="mi-act-i ${x.clase === 'pedido' ? 'or' : x.clase === 'novedad' ? 'bl' : 'rd'}">${ic(x.clase === 'pedido' ? 'proveedores' : 'send', 1.8)}</span><span class="mi-act-t"><b>${esc(x.texto)}</b><small>${esc(x.nombre || x.telefono)} · ${x.resultado_codigo ? esc(x.resultado_codigo) : 'revisar'} · ${hace(new Date(x.created_at).getTime())}</small></span></a>`).join('') || '<p class="mi-note">Aún no ha llegado nada por WhatsApp.</p>');
  return `<div class="mi">
  <header class="mi-top">
    <span class="mi-av" aria-hidden="true">${esc(iniciales(nombre))}</span>
    <div class="mi-hi"><small>Hola 👋 · ${esc(hoy0.charAt(0).toUpperCase() + hoy0.slice(1))}</small><b>${esc(nombre)}</b></div>
    <button class="mi-circ" data-mi="notif" aria-label="Notificaciones">${ic('bell', 1.8)}${ab.length ? `<i>${ab.length}</i>` : ''}</button>
  </header>

  <form class="mi-search" role="search" data-mi="buscar-f" autocomplete="off">${ic('search', 1.8)}<input id="miq" type="search" placeholder="Buscar actividad, habitación o novedad…" aria-label="Buscar" enterkeyhint="search"><button type="button" data-mi="limpiar" class="mi-x" aria-label="Limpiar búsqueda" hidden>${ic('plus', 2)}</button><a class="mi-fil" href="#resumen" aria-label="Filtros avanzados">${ic('layers', 1.8)}</a></form>
  <section id="mi-res" class="mi-res" hidden aria-live="polite"></section>

  <nav class="mi-tabs" aria-label="Secciones del proyecto"><a class="on" href="#panel">Resumen</a><a href="#plan">Plan</a><a href="#novedades">Novedades</a><a href="#entregables">Entregas</a><a href="#avance">Avance</a></nav>

  <section class="mi-proj" aria-label="Proyecto">
    <div class="mi-proj-h"><span class="mi-proj-logo">${ic('build', 1.8)}</span><span class="mi-proj-t"><b>Torre Suites · Piso 2</b><small>Hotel Estelar La Fontana · Bogotá</small></span><em>En obra</em></div>
    <div class="mi-fechas">
      <div><span class="mi-fi or">${ic('plan', 1.8)}</span><span><small>Inicio</small><b>${ts(dIni)}</b></span></div>
      <div><span class="mi-fi rd">${ic('bell', 1.8)}</span><span><small>Entrega</small><b>${ts(dFin)}</b></span></div>
      <div class="mi-team"><small>Equipo</small><span>${equipo.map((q, i) => `<u style="background:${COLS[i % COLS.length]}" title="${esc(q)}">${esc(iniciales(q))}</u>`).join('')}</span></div>
    </div>
  </section>

  <div class="mi-acc" role="group" aria-label="Acciones rápidas">
    <button data-mi="nueva" class="pri">${ic('plus', 2)}<span>Reportar novedad</span></button>
    <button data-mi="pedido">${ic('proveedores', 1.8)}<span>Pedir material</span></button>
    <a href="#bandeja">${ic('send', 1.8)}<span>Bandeja</span></a>
  </div>

  <h1 class="mi-t">Así va <b>${st.esp ? esc(nomEsp.toLowerCase()) : 'la remodelación'}</b></h1>
  <div class="mi-chips" role="group" aria-label="Filtrar por especialidad">
    <button data-mi="esp" data-v="" class="${st.esp ? '' : 'on'}">Todas</button>${ESP.map(([id, n]) => `<button data-mi="esp" data-v="${id}" class="${st.esp === id ? 'on' : ''}">${n}</button>`).join('')}
  </div>

  <section class="mi-hero" aria-label="${esc(nomEsp)}">
    <img src="img/suite.webp" alt="Suite tipo · render de la remodelación">
    <span class="mi-star">${ic('avance', 1.8)} ${pct(ob.real)} avance</span>
    <div class="mi-glass"><span class="mi-glass-i">${ic('build', 1.8)}</span><span><b>${esc(nomEsp)}</b><small>${ob.n} actividades · programado ${pct(ob.prog)}</small></span></div>
  </section>

  <div class="mi-cards">
    ${espDatos.map((e) => `<button class="mi-card ${st.esp === e.id ? 'sel' : ''}" data-act="abrirBim" data-v="${e.id}"><small>${e.nom}</small><b>${pct(e.real)}</b><span class="mi-card-f">${e.n} act. · fin ${e.fin}</span><i class="mi-go">${ic('arrow', 2)}</i></button>`).join('')}
  </div>

  <div class="mi-sec"><h2>Calendario de obra</h2><a href="#avance">Ver semana</a></div>
  <section class="mi-cal" aria-label="Calendario semanal">
    <div class="mi-week" role="tablist">${dias.map((d) => { const n = delDia(d).length; const on = new Date(d).toDateString() === new Date(st.dia).toDateString(); return `<button role="tab" data-mi="dia" data-v="${d}" aria-selected="${on}" class="${on ? 'on' : ''}"><small>${new Date(d).toLocaleDateString('es-CO', { weekday: 'short' }).replace('.', '')}</small><b>${new Date(d).getDate()}</b><i class="${n ? 'hay' : ''}"></i></button>`; }).join('')}</div>
    <p class="mi-cal-t"><b>${esc(diaTxt(st.dia).replace(/^./, (c) => c.toUpperCase()))}</b><span>${progDia.length} programada${progDia.length === 1 ? '' : 's'}</span></p>
    ${progDia.slice(0, 4).map((a) => `<button class="mi-act sm" data-act="abrirBim" data-v="${a.esp}"><span class="mi-act-i ${realAct(a) >= 1 ? 'gr' : progAct(a) >= 1 ? 'rd' : 'bl'}">${ic('layers', 1.8)}</span><span class="mi-act-t"><b>${esc(a.fase.replace(/^\d+\.?\s*/, ''))}</b><small>Hab. ${esc(a.hab)} · ${esc(a.quien || 'Sin responsable')}</small></span>${anillo(realAct(a))}</button>`).join('') || '<p class="mi-note">Sin actividades programadas este día.</p>'}
    ${progDia.length > 4 ? `<a class="mi-mas" href="#plan">Ver ${progDia.length - 4} más en Planeación</a>` : ''}
  </section>

  <div class="mi-sec"><h2>Entra por WhatsApp</h2><a href="#bandeja">Abrir bandeja</a></div>
  <section class="mi-box mi-in">${entrada}</section>

  <div class="mi-sec"><h2>Progreso planeado</h2><a href="#avance">Ver semana</a></div>
  <section class="mi-plan" aria-label="Actividades por estado">
    <div class="mi-col a" style="--h:${alto(hechas)}px"><i></i><b>${hechas}</b><small>Completadas</small><span>${pct(ob.real)}</span></div>
    <div class="mi-col b" style="--h:${alto(vencidas)}px"><i></i><b>${vencidas}</b><small>Retrasadas</small><span>${pct(ob.prog)} prog.</span></div>
    <div class="mi-col c" style="--h:${alto(resto)}px"><i></i><b>${resto}</b><small>Por hacer</small><span>${ts(dFin)}</span></div>
  </section>

  <div class="mi-sec"><h2>Estado de actividades</h2><a href="#resumen">Detalle</a></div>
  <section class="mi-box">
    <div class="mi-box-h"><span class="mi-logo">${ic('plan', 1.8)}</span><span><b>${st.esp ? esc(nomEsp) : 'Cronograma de obra'}</b><small>${ts(dIni)} → ${ts(dFin)}</small></span></div>
    <div class="mi-dona-row">
      ${dona([{ v: hechas, c: '#1FCB84' }, { v: vencidas, c: '#F0516D' }, { v: enCurso, c: '#4C7CF0' }, { v: porIniciar, c: '#5B6068' }], String(acts.length), 'actividades')}
      <ul class="mi-leyenda"><li><i style="background:#1FCB84"></i>Completadas <b>${hechas}</b></li><li><i style="background:#F0516D"></i>Retrasadas <b>${vencidas}</b></li><li><i style="background:#4C7CF0"></i>En curso <b>${enCurso}</b></li><li><i style="background:#5B6068"></i>Por iniciar <b>${porIniciar}</b></li></ul>
    </div>
    <div class="mi-tiles">
      ${tile('pin', ab.length, 'Novedades abiertas', 'bl', '#novedades')}${tile('bell', retr, 'Retrasos', 'or', '#novedades')}
      ${tile('bolt', imp, 'Interferencias', 'rd', '#novedades')}${tile('avance', hechas, 'Terminadas', 'gr', '#avance')}
    </div>
  </section>

  <div class="mi-sec"><h2>Avance por especialidad</h2><a href="#avance">Ver todo</a></div>
  <section class="mi-box">
    <p class="mi-note">Real validado sobre lo programado a la fecha.</p>
    <div class="mi-bars">${espDatos.map((e) => `<button class="mi-bar ${st.esp === e.id ? 'sel' : ''}" data-mi="esp" data-v="${e.id}"><span class="mi-trk"><i style="height:${Math.max(7, Math.round(e.real * 100))}%"><em>${pct(e.real)}</em></i></span><small>${CORTO[e.id]}</small><u>prog. ${pct(e.prog)}</u></button>`).join('')}</div>
  </section>

  <div class="mi-sec"><h2>Última actividad</h2><a href="#novedades">Ver novedades</a></div>
  <div class="mi-seg" role="tablist" aria-label="Estado de las novedades">${(['todas', 'abiertas', 'cerradas'] as const).map((k) => `<button role="tab" data-mi="est" data-v="${k}" aria-selected="${st.est === k}" class="${st.est === k ? 'on' : ''}">${k[0].toUpperCase() + k.slice(1)}</button>`).join('')}</div>
  <section class="mi-acts">
    ${recientes.map((n) => `<a class="mi-act" href="#novedades"><span class="mi-act-i ${esTipo(n, 'retraso') ? 'or' : n.estado === 'Cerrada' ? 'gr' : esTipo(n, 'interferencia') ? 'rd' : 'bl'}">${ic('pin', 1.8)}</span><span class="mi-act-t"><b>${esc(n.txt)}</b><small>${esc(n.loc)} · ${esc(n.estado)} · ${ts(n.ts)}</small></span><i>${ic('arrow', 2)}</i></a>`).join('') || '<p class="mi-note">No hay novedades con este estado.</p>'}
  </section>

  <div class="mi-sec"><h2>Fases de la obra</h2><a href="#plan">Planeación</a></div>
  <section class="mi-list">
    ${faseList.map((f) => { const l = acts.filter((x) => x.fase === f), a = agg(l); return `<div class="mi-row"><span class="mi-plus">${ic('layers', 1.8)}</span><span class="mi-row-t"><b>${esc(f.replace(/^\d+\.?\s*/, ''))}</b><small>${esc(fechaCorta(Math.min(...l.map((x) => T(x.ini)))))} – ${fin(l)} · ${a.n} act.</small></span>${anillo(a.real)}</div>`; }).join('') || '<p class="mi-note">Sin fases para esta especialidad.</p>'}
  </section>
  </div>`;
}

/* ---------------- hojas inferiores (notificaciones y formulario en 2 pasos) ---------------- */
export function hoja(html: string, id = 'mihoja'): HTMLElement {
  document.getElementById(id)?.remove();
  const ov = document.createElement('div'); ov.id = id; ov.className = 'mas-ov';
  ov.innerHTML = `<div class="mas-sheet" role="dialog" aria-modal="true" aria-label="Formulario"><span class="mas-grip"></span>${html}</div>`;
  const previo = document.activeElement as HTMLElement | null; ov.addEventListener('hoja:cerrada', () => previo?.focus?.());
  ov.addEventListener('click', (e) => { if (e.target === ov) ov.remove(); });
  document.body.appendChild(ov); (ov.querySelector('input,textarea,select,button') as HTMLElement | null)?.focus?.({ preventScroll: true }); return ov;
}
function notificaciones(): void {
  const ab = listaNovedades().filter((n) => n.estado !== 'Cerrada').sort((a, b) => b.ts - a.ts);
  const o = hoja(`<h2>Notificaciones</h2><p class="mi-note" style="margin:0 4px 12px">${ab.length} novedad${ab.length === 1 ? '' : 'es'} sin cerrar</p>
    <div class="mi-acts">${ab.slice(0, 8).map((n) => `<a class="mi-act" href="#novedades"><span class="mi-act-i ${esTipo(n, 'retraso') ? 'or' : esTipo(n, 'interferencia') ? 'rd' : 'bl'}">${ic('pin', 1.8)}</span><span class="mi-act-t"><b>${esc(n.txt)}</b><small>${esc(n.loc)} · ${esc(n.estado)} · ${fechaCorta(n.ts)}</small></span></a>`).join('') || '<p class="mi-note">Todo al día. No hay novedades abiertas.</p>'}</div>`);
  o.querySelectorAll('a.mi-act').forEach((a) => a.addEventListener('click', () => o.remove()));
}
function formNovedad(): void {
  const f = { tipo: 'Interferencia', txt: '', loc: UBICACIONES[0][0], esp: 'arq', prio: 'Media' as Novedad['prio'] };
  let paso = 1;
  const o = hoja('', 'mihoja');
  const pintar = () => {
    const chip = (k: string, v: string, t: string, on: boolean) => `<button type="button" data-f="${k}" data-v="${esc(v)}" class="${on ? 'on' : ''}">${esc(t)}</button>`;
    o.querySelector('.mas-sheet')!.innerHTML = `<span class="mas-grip"></span><h2>Reportar novedad</h2>
      <ol class="mi-pasos"><li class="${paso >= 1 ? 'on' : ''}"><i>1</i>Asunto</li><li class="${paso >= 2 ? 'on' : ''}"><i>2</i>Detalles</li></ol>
      ${paso === 1 ? `<label class="mi-lb">Tipo</label><div class="mi-opts">${TIPOS.map((t) => chip('tipo', t, t, f.tipo === t)).join('')}</div>
        <label class="mi-lb" for="mi-txt">¿Qué pasó?</label><textarea id="mi-txt" rows="4" placeholder="Describe la novedad: qué, dónde y qué se necesita…">${esc(f.txt)}</textarea>`
      : `<label class="mi-lb" for="mi-loc">Ubicación</label><select id="mi-loc">${UBICACIONES.map(([k, t]) => `<option value="${esc(k)}" ${f.loc === k ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>
        <label class="mi-lb">Especialidad</label><div class="mi-opts">${ESPECIALIDADES.map((e) => chip('esp', e.id, e.corto, f.esp === e.id)).join('')}</div>
        <label class="mi-lb">Prioridad</label><div class="mi-opts">${(['Alta', 'Media', 'Baja'] as const).map((p) => chip('prio', p, p, f.prio === p)).join('')}</div>`}
      <div class="mi-fbtn">${paso === 2 ? '<button type="button" data-f="atras" class="sec">Atrás</button>' : '<button type="button" data-f="cancelar" class="sec">Cancelar</button>'}<button type="button" data-f="${paso === 1 ? 'sig' : 'enviar'}" class="pri">${paso === 1 ? 'Continuar' : 'Enviar novedad'}</button></div>`;
  };
  pintar();
  o.addEventListener('click', async (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-f]'); if (!b) return;
    const k = b.dataset.f!, v = b.dataset.v ?? '';
    const t = o.querySelector<HTMLTextAreaElement>('#mi-txt'); if (t) f.txt = t.value;
    const l = o.querySelector<HTMLSelectElement>('#mi-loc'); if (l) f.loc = l.value;
    if (k === 'tipo' || k === 'esp' || k === 'prio') { (f as Record<string, string>)[k] = v; pintar(); return; }
    if (k === 'cancelar') { o.remove(); return; }
    if (k === 'atras') { paso = 1; pintar(); return; }
    if (k === 'sig') { if (f.txt.trim().length < 5) { toast('Describe la novedad (mínimo 5 letras)'); return; } paso = 2; pintar(); return; }
    if (k === 'enviar') {
      try { await agregarNovedad({ id: nuevoId(), ts: Date.now(), loc: f.loc, esp: f.esp, tipo: f.tipo, prio: f.prio, txt: f.txt.trim(), quien: S.nombreUser || 'Gerencia Estelar', estado: 'Abierta' }); o.remove(); toast('Novedad reportada'); repintar(); }
      catch (err) { toast('No se pudo enviar: ' + (err as Error).message); }
    }
  });
}

/* ---------------- búsqueda ---------------- */
function buscar(q: string): void {
  const box = document.getElementById('mi-res'); if (!box || !OBRA) return;
  const k = min(q.trim()); const x = document.querySelector<HTMLElement>('.mi-x'); if (x) x.hidden = !k;
  if (k.length < 2) { box.hidden = true; box.innerHTML = ''; return; }
  const acts = OBRA.actividades.filter((a) => min(`${a.desc} ${a.fase} ${a.hab} ${a.quien} ${a.tipo}`).includes(k)).slice(0, 5);
  const novs = listaNovedades().filter((n) => min(`${n.txt} ${n.loc} ${n.tipo} ${n.quien}`).includes(k)).slice(0, 4);
  box.hidden = false;
  box.innerHTML = `<p class="mi-res-t">${acts.length + novs.length} resultado${acts.length + novs.length === 1 ? '' : 's'}</p>`
    + novs.map((n) => `<a class="mi-act sm" href="#novedades"><span class="mi-act-i bl">${ic('pin', 1.8)}</span><span class="mi-act-t"><b>${esc(n.txt)}</b><small>Novedad · ${esc(n.loc)} · ${esc(n.estado)}</small></span></a>`).join('')
    + acts.map((a) => `<button class="mi-act sm" data-act="abrirBim" data-v="${a.esp}"><span class="mi-act-i or">${ic('layers', 1.8)}</span><span class="mi-act-t"><b>${esc(a.fase.replace(/^\d+\.?\s*/, ''))}</b><small>Hab. ${esc(a.hab)} · ${esc(a.quien || '—')}</small></span></button>`).join('')
    || '<p class="mi-note">Sin coincidencias.</p>';
}

/* ---------------- eventos (un solo oyente para toda la pantalla) ---------------- */
function repintar(): void {
  const el = document.querySelector('.mi'), page = document.getElementById('page'); if (!el || !page) return;
  const y = page.scrollTop; el.outerHTML = vInicioMovil(); page.scrollTop = y;
}
document.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('.mi [data-mi]'); if (!b) return;
  const k = b.dataset.mi, v = b.dataset.v ?? '';
  if (k === 'esp') { st.esp = st.esp === v ? '' : v; repintar(); }
  else if (k === 'dia') { st.dia = +v; repintar(); }
  else if (k === 'est') { st.est = v as typeof st.est; repintar(); }
  else if (k === 'nueva') formNovedad();
  else if (k === 'notif') notificaciones();
  else if (k === 'pedido') formPedido();
  else if (k === 'limpiar') { const i = document.getElementById('miq') as HTMLInputElement | null; if (i) { i.value = ''; i.focus(); } buscar(''); }
});
document.addEventListener('input', (e) => { const t = e.target as HTMLElement; if (t.id === 'miq') buscar((t as HTMLInputElement).value); });
document.addEventListener('submit', (e) => { if ((e.target as HTMLElement).matches('.mi-search')) e.preventDefault(); });

/* Esc cierra cualquier hoja inferior abierta y devuelve el foco a donde estaba */
document.addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; const o = document.getElementById('mihoja') ?? document.getElementById('masov'); if (o) { o.dispatchEvent(new Event('hoja:cerrada')); o.remove(); } });
