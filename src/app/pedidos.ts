/* Pedidos de inventario + rastro de mensajes de WhatsApp (Supabase `pedidos_inventario` y `wa_mensajes`, en tiempo real).
   Sin sesión real (?demo en desarrollo) todo vive en memoria/localStorage para poder probar las pantallas.
   Los mensajes que llegan por WhatsApp los inserta la función `whatsapp` (supabase/functions/whatsapp); aquí solo se leen. */
import { sb, perfil } from './auth';
import { clasificar } from './clasificar';
import { crearNovedad } from './novedades';
import { agregarNovedad, nuevoId, enLinea, listaNovedades, S } from './store';

export type EstadoPedido = 'solicitado' | 'aprobado' | 'en_camino' | 'entregado' | 'cancelado';
export type Canal = 'app' | 'whatsapp' | 'qr';
export interface Pedido { id: string; codigo: string; habitacion: string | null; item: string; cantidad: number | null; unidad: string; estado: EstadoPedido; prioridad: 'alta' | 'media' | 'baja'; solicitante: string; notas: string; canal: Canal; created_at: string; updated_at: string }
export interface MsgWA { id: string; telefono: string; nombre: string; tipo: string; texto: string; clase: 'novedad' | 'pedido' | 'otro'; estado: 'procesado' | 'revision' | 'error'; resultado_codigo: string | null; error: string | null; created_at: string }
export type NuevoPedido = Pick<Pedido, 'item' | 'cantidad' | 'unidad' | 'habitacion' | 'prioridad' | 'notas'>;

export const ESTADO_PEDIDO: Record<EstadoPedido, string> = { solicitado: 'Solicitado', aprobado: 'Aprobado', en_camino: 'En camino', entregado: 'Entregado', cancelado: 'Cancelado' };
export const SIGUIENTE: Partial<Record<EstadoPedido, EstadoPedido>> = { solicitado: 'aprobado', aprobado: 'en_camino', en_camino: 'entregado' };
export const abierto = (p: Pedido) => p.estado !== 'entregado' && p.estado !== 'cancelado';
/** WhatsApp real conectado (lo marca el despliegue con VITE_WA_CONECTADO=1); si no, la Bandeja muestra el simulador. */
export const WA_CONECTADO = (import.meta.env.VITE_WA_CONECTADO as string) === '1';

let lp: Pedido[] = [], lm: MsgWA[] = [], cargado = false, canal: ReturnType<NonNullable<typeof sb>['channel']> | null = null;
const subs = new Set<() => void>();
const avisar = () => subs.forEach((f) => f());
export const pedidos = () => lp;
export const mensajesWA = () => lm;
export const pedidosCargados = () => cargado;
export function alCambiarPedidos(cb: () => void): () => void { subs.add(cb); return () => subs.delete(cb); }

const KEY = 'baco-obra-pedidos-v1';
const guardarLocal = () => { try { localStorage.setItem(KEY, JSON.stringify({ lp, lm })); } catch { /* */ } };
const ago = (h: number) => new Date(Date.now() - h * 36e5).toISOString();
function semilla(): void {
  try { const r = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (r?.lp) { lp = r.lp; lm = r.lm ?? []; return; } } catch { /* */ }
  const P = (n: number, item: string, cantidad: number | null, unidad: string, hab: string | null, estado: EstadoPedido, prioridad: Pedido['prioridad'], quien: string, canal: Canal, h: number): Pedido =>
    ({ id: 'dp' + n, codigo: 'P-000' + n, habitacion: hab, item, cantidad, unidad, estado, prioridad, solicitante: quien, notas: '', canal, created_at: ago(h), updated_at: ago(h) });
  lp = [P(3, 'Cemento gris', 20, 'bulto', '218', 'solicitado', 'alta', 'Residente de obra', 'whatsapp', 1), P(2, 'Cinta de enmascarar', 5, 'rollo', null, 'aprobado', 'media', 'Cuadrilla civil', 'whatsapp', 9), P(1, 'Pintura blanca mate', 3, 'galon', '216', 'entregado', 'media', 'Gerencia Estelar', 'app', 30)];
  lm = [{ id: 'dm1', telefono: '573001112233', nombre: 'Residente de obra', tipo: 'text', texto: 'Necesito 20 bultos de cemento para la hab 218, urgente', clase: 'pedido', estado: 'procesado', resultado_codigo: 'P-0003', error: null, created_at: ago(1) },
    { id: 'dm2', telefono: '573001112233', nombre: 'Residente de obra', tipo: 'text', texto: 'Hab 216: el enchape del baño no ha llegado, vamos retrasados', clase: 'novedad', estado: 'procesado', resultado_codigo: 'N-0001', error: null, created_at: ago(2) },
    { id: 'dm3', telefono: '573009998877', nombre: '', tipo: 'text', texto: 'Hola, ¿quién me ayuda?', clase: 'otro', estado: 'revision', resultado_codigo: null, error: 'Número no autorizado', created_at: ago(4) }];
}

export async function iniciarPedidos(): Promise<void> {
  if (!sb || !perfil || perfil.id === 'dev') { if (!cargado) { semilla(); cargado = true; avisar(); } return; }
  if (canal) return;
  const [a, b] = await Promise.all([sb.from('pedidos_inventario').select('*').order('created_at', { ascending: false }), sb.from('wa_mensajes').select('id,telefono,nombre,tipo,texto,clase,estado,resultado_codigo,error,created_at').order('created_at', { ascending: false }).limit(200)]);
  if (!a.error) lp = (a.data ?? []) as Pedido[]; if (!b.error) lm = (b.data ?? []) as MsgWA[];
  cargado = true; avisar();
  canal = sb.channel('pedidos-db')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'pedidos_inventario' }, (p) => {
      const n = p.new as Pedido; if (p.eventType === 'INSERT') { if (!lp.some((x) => x.id === n.id)) lp = [n, ...lp]; } else if (p.eventType === 'UPDATE') lp = lp.map((x) => (x.id === n.id ? n : x)); else lp = lp.filter((x) => x.id !== (p.old as Pedido).id);
      avisar(); })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'wa_mensajes' }, (p) => { const m = p.new as MsgWA; if (!lm.some((x) => x.id === m.id)) { lm = [m, ...lm]; avisar(); } })
    .subscribe();
}

export async function crearPedido(d: NuevoPedido, canalOrigen: Canal = 'app'): Promise<{ pedido?: Pedido; error?: string }> {
  if (!d.item.trim()) return { error: 'Escribe qué material necesitas.' };
  const solicitante = S.nombreUser || perfil?.nombre || 'Gerencia Estelar';
  if (sb && perfil && perfil.id !== 'dev') {
    const { data, error } = await sb.from('pedidos_inventario').insert({ ...d, item: d.item.trim(), solicitante, canal: canalOrigen, created_by: perfil.id }).select().single();
    if (error) return { error: error.message };
    const p = data as Pedido; if (!lp.some((x) => x.id === p.id)) { lp = [p, ...lp]; avisar(); } return { pedido: p };
  }
  const n = Math.max(0, ...lp.map((x) => parseInt(x.codigo.slice(2)) || 0)) + 1;
  const p: Pedido = { id: 'loc' + Date.now(), codigo: 'P-' + String(n).padStart(4, '0'), ...d, item: d.item.trim(), estado: 'solicitado', solicitante, canal: canalOrigen, created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
  lp = [p, ...lp]; guardarLocal(); avisar(); return { pedido: p };
}

export async function cambiarEstadoPedido(id: string, estado: EstadoPedido): Promise<string | null> {
  if (sb && perfil && perfil.id !== 'dev') {
    const { data, error } = await sb.from('pedidos_inventario').update({ estado }).eq('id', id).select().single();
    if (error) return /row-level/i.test(error.message) ? 'Tu rol no permite cambiar este pedido.' : error.message;
    lp = lp.map((x) => (x.id === id ? (data as Pedido) : x)); avisar(); return null;
  }
  lp = lp.map((x) => (x.id === id ? { ...x, estado, updated_at: new Date().toISOString() } : x)); guardarLocal(); avisar(); return null;
}

/** Simula lo que hará la función de WhatsApp: clasifica el texto y registra la novedad o el pedido (para probar sin número conectado). */
export async function simularWhatsApp(texto: string, nombre: string): Promise<{ clase: string; codigo: string; resumen: string } | { error: string }> {
  const t = texto.trim(); if (t.length < 3) return { error: 'Escribe el mensaje como lo mandarías por WhatsApp.' };
  const c = clasificar(t);
  const msg = (clase: MsgWA['clase'], codigo: string | null, estado: MsgWA['estado'] = 'procesado'): MsgWA => ({ id: 'sim' + Date.now(), telefono: 'simulador', nombre, tipo: 'text', texto: t, clase, estado, resultado_codigo: codigo, error: null, created_at: new Date().toISOString() });
  if (c.clase === 'pedido') {
    const r = await crearPedido({ item: c.item || c.titulo, cantidad: c.cantidad, unidad: c.unidad, habitacion: c.habitacion, prioridad: c.prioridad, notas: t }, 'whatsapp');
    if (!r.pedido) return { error: r.error ?? 'No se pudo registrar' };
    lm = [msg('pedido', r.pedido.codigo), ...lm]; guardarLocal(); avisar();
    return { clase: 'pedido', codigo: r.pedido.codigo, resumen: `Pedido ${r.pedido.codigo}: ${c.cantidad ?? ''} ${c.unidad !== 'und' ? c.unidad + ' de ' : ''}${c.item || c.titulo}${c.habitacion ? ' · Hab. ' + c.habitacion : ''}` };
  }
  if (c.clase === 'novedad') {
    let codigo = '';
    if (enLinea()) {
      const r = await crearNovedad({ titulo: c.titulo.slice(0, 160), descripcion: t, tipo: c.tipo, especialidad: c.especialidad, prioridad: c.prioridad, estado: 'pendiente', responsable: null, fecha_prevista: null, habitacion: c.habitacion, element_id: null, pos: null });
      if (!r.nov) return { error: r.error ?? 'No se pudo registrar' }; codigo = r.nov.codigo;
    } else {
      codigo = nuevoId();
      await agregarNovedad({ id: codigo, ts: Date.now(), loc: c.habitacion ? 'HAB-' + c.habitacion : 'COR', esp: c.especialidad, tipo: c.tipo === 'retraso' ? 'Retraso' : c.tipo === 'avance' ? 'Avance' : 'Interferencia', prio: c.prioridad === 'alta' ? 'Alta' : c.prioridad === 'baja' ? 'Baja' : 'Media', txt: c.titulo, quien: nombre, estado: 'Abierta' });
    }
    lm = [msg('novedad', codigo), ...lm]; guardarLocal(); avisar();
    return { clase: 'novedad', codigo, resumen: `Novedad ${codigo}: ${c.titulo}${c.habitacion ? ' · Hab. ' + c.habitacion : ''} · prioridad ${c.prioridad}` };
  }
  lm = [msg('otro', null, 'revision'), ...lm]; guardarLocal(); avisar();
  return { clase: 'otro', codigo: '', resumen: 'No parece una novedad ni un pedido: quedó en revisión.' };
}

/* ---------------- bandeja unificada: todo lo que entra, por cualquier canal ---------------- */
export interface Entrada { ts: number; kind: 'novedad' | 'pedido' | 'mensaje'; canal: Canal | 'whatsapp-revision'; titulo: string; sub: string; codigo: string; href: string; estado: string }
export function bandeja(): Entrada[] {
  const porCodigo = new Set(lm.filter((m) => m.estado === 'procesado' && m.resultado_codigo).map((m) => m.resultado_codigo!));
  const nov: Entrada[] = listaNovedades().map((n) => ({ ts: n.ts, kind: 'novedad', canal: porCodigo.has(n.id) ? 'whatsapp' : 'app', titulo: n.txt, sub: `${n.loc} · ${n.quien}`, codigo: n.id, href: '#novedades', estado: n.estado }));
  const ped: Entrada[] = lp.map((p) => ({ ts: new Date(p.created_at).getTime(), kind: 'pedido', canal: p.canal, titulo: `${p.cantidad ?? ''} ${p.unidad !== 'und' ? p.unidad + ' de ' : ''}${p.item}`.trim(), sub: `${p.habitacion ? 'Hab. ' + p.habitacion + ' · ' : ''}${p.solicitante}`, codigo: p.codigo, href: '#inventario', estado: ESTADO_PEDIDO[p.estado] }));
  const rev: Entrada[] = lm.filter((m) => m.estado !== 'procesado').map((m) => ({ ts: new Date(m.created_at).getTime(), kind: 'mensaje', canal: 'whatsapp-revision', titulo: m.texto || '(sin texto)', sub: `${m.nombre || m.telefono} · ${m.error ?? 'sin clasificar'}`, codigo: '', href: '#bandeja', estado: 'Revisión' }));
  return [...nov, ...ped, ...rev].sort((a, b) => b.ts - a.ts);
}
