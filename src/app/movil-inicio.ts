/* Inicio móvil: mezcla equilibrada de las TRES referencias, cada una con su aporte visible:
   · Submittals Tracker  → pestañas con subrayado coral, tarjeta de proyecto (logo coral, estado, fechas, equipo), dona de estados,
                           tarjetas con ícono pastel, barras naranjas con %, filas de "última actividad" con flecha.
   · Construction App    → hero del edificio, tarjetas con % y flecha, columnas "Progreso planeado" con franjas, fases con anillo.
   · Livingo             → cabecera con avatar, buscador con botón de filtro negro, chips, etiqueta de vidrio, azul cielo pálido, píldora negra.
   Todos los números salen de los datos reales de la obra (cronograma, avance validado y novedades). */
import { OBRA, fases, fechaCorta, porEsp, porFase, progAct, realAct, total as totalObra } from './obra';
import { S, listaNovedades } from './store';
import { esc, ic } from './ui';

export const esMovil = (): boolean => matchMedia('(max-width:720px)').matches;

const pct = (v: number) => Math.round(v * 100) + '%';
const ESP: [string, string][] = [['arq', 'Arquitectura'], ['hid', 'Hidrosanitaria'], ['ele', 'Eléctrica'], ['coo', 'Pruebas y entrega']];
const CORTO: Record<string, string> = { arq: 'Arq.', hid: 'Hidro', ele: 'Eléct.', coo: 'Pruebas' };
const fin = (acts: { fin: string }[]) => (acts.length ? fechaCorta(Math.max(...acts.map((a) => new Date(a.fin).getTime()))) : '—');
const iniciales = (t: string) => t.split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase() || 'BA';
const COLS = ['#F0584B', '#F5A12B', '#4C7CF0', '#14A56B'];

function anillo(p: number): string {
  const L = 2 * Math.PI * 18;
  return `<span class="mi-ring"><svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="18" fill="none" stroke="#FBE3C6" stroke-width="4"/><circle cx="22" cy="22" r="18" fill="none" stroke="#F29A1F" stroke-width="4" stroke-linecap="round" stroke-dasharray="${(Math.max(0.02, p) * L).toFixed(1)} ${L.toFixed(1)}" transform="rotate(-90 22 22)"/></svg><b>${Math.round(p * 100)}%</b></span>`;
}

function dona(partes: { v: number; c: string }[], centro: string, sub: string): string {
  const R = 62, L = 2 * Math.PI * R, tot = partes.reduce((s, x) => s + x.v, 0) || 1; let acc = 0;
  const arcos = partes.filter((x) => x.v > 0).map((x) => { const len = (x.v / tot) * L, gap = Math.min(6, len * 0.12); const s = `<circle cx="90" cy="90" r="${R}" fill="none" stroke="${x.c}" stroke-width="26" stroke-dasharray="${Math.max(0, len - gap).toFixed(1)} ${(L - len + gap).toFixed(1)}" stroke-dashoffset="${(-acc).toFixed(1)}" transform="rotate(-90 90 90)"/>`; acc += len; return s; }).join('');
  return `<div class="mi-dona"><svg viewBox="0 0 180 180" role="img" aria-label="Estado de las actividades">${arcos}</svg><div class="mi-dona-c"><b>${centro}</b><small>${sub}</small></div></div>`;
}

export function vInicioMovil(): string {
  if (!OBRA) return '<div class="mi"><p class="mi-cargando">Cargando cronograma…</p></div>';
  const acts = OBRA.actividades, ob = totalObra();
  const hechas = acts.filter((a) => realAct(a) >= 1).length;
  const vencidas = acts.filter((a) => realAct(a) < 1 && progAct(a) >= 1).length;
  const enCurso = acts.filter((a) => realAct(a) < 1 && progAct(a) > 0 && progAct(a) < 1).length;
  const porIniciar = acts.filter((a) => realAct(a) < 1 && progAct(a) === 0).length;
  const resto = enCurso + porIniciar;
  const nov = listaNovedades(), ab = nov.filter((n) => n.estado !== 'Cerrada');
  const retr = ab.filter((n) => n.tipo === 'retraso').length, imp = ab.filter((n) => n.tipo === 'imprevisto').length;
  const nombre = S.nombreUser || 'Gerencia Estelar';
  const hoy0 = new Date().toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' });
  const alto = (n: number) => Math.round(36 + Math.sqrt(n / Math.max(1, acts.length)) * 130);
  const espDatos = ESP.map(([id, nom]) => { const a = porEsp(id), l = acts.filter((x) => x.esp === id); return { id, nom, real: a.real, prog: a.prog, n: a.n, fin: fin(l) }; });
  const tile = (icn: string, n: number, t: string, c: string, href: string) => `<a class="mi-tile" href="${href}"><span class="mi-tile-i ${c}">${ic(icn, 1.8)}</span><span><b>${n}</b><small>${t}</small></span></a>`;
  const ts = (t: number) => fechaCorta(t);
  const equipo = [...new Set(nov.map((n) => n.quien).filter(Boolean))].slice(0, 4);
  const recientes = [...nov].sort((a, b) => b.ts - a.ts).slice(0, 3);
  const dIni = new Date(OBRA.inicio).getTime(), dFin = new Date(OBRA.entrega).getTime();

  return `<div class="mi">
  <header class="mi-top">
    <span class="mi-av" aria-hidden="true">${esc(iniciales(nombre))}</span>
    <div class="mi-hi"><small>Hola 👋 · ${esc(hoy0.charAt(0).toUpperCase() + hoy0.slice(1))}</small><b>${esc(nombre)}</b></div>
    <a class="mi-circ" href="#novedades" aria-label="Novedades abiertas">${ic('bell', 1.8)}${ab.length ? `<i>${ab.length}</i>` : ''}</a>
  </header>

  <a class="mi-search" href="#resumen" aria-label="Buscar y filtrar">${ic('search', 1.8)}<span>Buscar actividad o habitación…</span><i>${ic('layers', 1.8)}</i></a>

  <nav class="mi-tabs" aria-label="Secciones del proyecto"><a class="on" href="#panel">Resumen</a><a href="#plan">Cronograma</a><a href="#novedades">Novedades</a><a href="#entregables">Entregables</a><a href="#avance">Avance</a></nav>

  <section class="mi-proj" aria-label="Proyecto">
    <div class="mi-proj-h"><span class="mi-proj-logo">${ic('build', 1.8)}</span><span class="mi-proj-t"><b>Torre Suites · Piso 2</b><small>Hotel Estelar La Fontana · Bogotá</small></span><em>En obra</em></div>
    <div class="mi-fechas">
      <div><span class="mi-fi or">${ic('plan', 1.8)}</span><span><small>Inicio</small><b>${ts(dIni)}</b></span></div>
      <div><span class="mi-fi rd">${ic('bell', 1.8)}</span><span><small>Entrega</small><b>${ts(dFin)}</b></span></div>
      <div class="mi-team"><small>Equipo</small><span>${equipo.map((q, i) => `<u style="background:${COLS[i % COLS.length]}" title="${esc(q)}">${esc(iniciales(q))}</u>`).join('')}</span></div>
    </div>
  </section>

  <h1 class="mi-t">Así va la <b>remodelación</b></h1>

  <div class="mi-chips" role="group" aria-label="Especialidades">
    <a class="on" href="#bim">Todas</a>${ESP.map(([id, n]) => `<button data-act="abrirBim" data-v="${id}">${n}</button>`).join('')}
  </div>

  <section class="mi-hero" aria-label="Torre Suites">
    <img src="img/suite.webp" alt="Suite tipo · render de la remodelación">
    <span class="mi-star">${ic('avance', 1.8)} ${pct(ob.real)} avance</span>
    <div class="mi-glass"><span class="mi-glass-i">${ic('build', 1.8)}</span><span><b>Suite tipo · Piso 2</b><small>Render de la remodelación</small></span></div>
  </section>

  <div class="mi-cards">
    ${espDatos.map((e) => `<button class="mi-card" data-act="abrirBim" data-v="${e.id}"><small>${e.nom}</small><b>${pct(e.real)}</b><span class="mi-card-f">${e.n} act. · fin ${e.fin}</span><i class="mi-go">${ic('arrow', 2)}</i></button>`).join('')}
  </div>

  <div class="mi-sec"><h2>Progreso planeado</h2><a href="#avance">Ver semana</a></div>
  <section class="mi-plan" aria-label="Actividades por estado">
    <div class="mi-col a" style="--h:${alto(hechas)}px"><i></i><b>${hechas}</b><small>Completadas</small><span>${pct(ob.real)}</span></div>
    <div class="mi-col b" style="--h:${alto(vencidas)}px"><i></i><b>${vencidas}</b><small>Retrasadas</small><span>${pct(ob.prog)} prog.</span></div>
    <div class="mi-col c" style="--h:${alto(resto)}px"><i></i><b>${resto}</b><small>Por hacer</small><span>${ts(dFin)}</span></div>
  </section>

  <div class="mi-sec"><h2>Estado de actividades</h2><a href="#resumen">Detalle</a></div>
  <section class="mi-box">
    <div class="mi-box-h"><span class="mi-logo">${ic('plan', 1.8)}</span><span><b>Cronograma de obra</b><small>${ts(dIni)} → ${ts(dFin)}</small></span></div>
    <div class="mi-dona-row">
      ${dona([{ v: hechas, c: '#1FCB84' }, { v: vencidas, c: '#F0516D' }, { v: enCurso, c: '#4C7CF0' }, { v: porIniciar, c: '#5B6068' }], String(acts.length), 'actividades')}
      <ul class="mi-leyenda"><li><i style="background:#1FCB84"></i>Completadas <b>${hechas}</b></li><li><i style="background:#F0516D"></i>Retrasadas <b>${vencidas}</b></li><li><i style="background:#4C7CF0"></i>En curso <b>${enCurso}</b></li><li><i style="background:#5B6068"></i>Por iniciar <b>${porIniciar}</b></li></ul>
    </div>
    <div class="mi-tiles">
      ${tile('pin', ab.length, 'Novedades abiertas', 'bl', '#novedades')}${tile('bell', retr, 'Retrasos', 'or', '#novedades')}
      ${tile('bolt', imp, 'Imprevistos', 'rd', '#novedades')}${tile('avance', hechas, 'Terminadas', 'gr', '#avance')}
    </div>
  </section>

  <div class="mi-sec"><h2>Avance por especialidad</h2><a href="#avance">Ver todo</a></div>
  <section class="mi-box">
    <p class="mi-note">Real validado sobre lo programado a la fecha.</p>
    <div class="mi-bars">${espDatos.map((e) => `<button class="mi-bar" data-act="abrirBim" data-v="${e.id}"><span class="mi-trk"><i style="height:${Math.max(7, Math.round(e.real * 100))}%"><em>${pct(e.real)}</em></i></span><small>${CORTO[e.id]}</small><u>prog. ${pct(e.prog)}</u></button>`).join('')}</div>
  </section>

  <div class="mi-sec"><h2>Última actividad</h2><a href="#novedades">Ver novedades</a></div>
  <section class="mi-acts">
    ${recientes.map((n) => `<a class="mi-act" href="#novedades"><span class="mi-act-i ${n.tipo === 'imprevisto' ? 'rd' : n.tipo === 'retraso' ? 'or' : n.estado === 'Cerrada' ? 'gr' : 'bl'}">${ic('pin', 1.8)}</span><span class="mi-act-t"><b>${esc(n.txt)}</b><small>${esc(n.loc)} · ${esc(n.estado)} · ${ts(n.ts)}</small></span><i>${ic('arrow', 2)}</i></a>`).join('') || '<p class="mi-note">Sin novedades registradas.</p>'}
  </section>

  <div class="mi-sec"><h2>Fases de la obra</h2><a href="#plan">Planeación</a></div>
  <section class="mi-list">
    ${fases().map((f) => { const a = porFase(f); const l = acts.filter((x) => x.fase === f); return `<div class="mi-row"><span class="mi-plus">${ic('layers', 1.8)}</span><span class="mi-row-t"><b>${esc(f.replace(/^\d+\.?\s*/, ''))}</b><small>${esc(fechaCorta(Math.min(...l.map((x) => new Date(x.ini).getTime()))))} – ${fin(l)} · ${a.n} act.</small></span>${anillo(a.real)}</div>`; }).join('')}
  </section>
  </div>`;
}
