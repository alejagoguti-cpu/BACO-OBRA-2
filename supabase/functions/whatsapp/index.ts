// Receptor de WhatsApp (Meta WhatsApp Cloud API) → registra NOVEDADES y PEDIDOS DE INVENTARIO en las tablas de la app.
// NO está desplegado. Pasos para activarlo: ver supabase/functions/whatsapp/LEEME.md
//
// Flujo: Meta llama a esta URL con cada mensaje → se verifica la firma → se identifica el número (tabla wa_numeros) →
// se clasifica el texto (Claude si hay ANTHROPIC_API_KEY; si no, reglas) → se inserta en `novedades` o `pedidos_inventario`
// con la foto adjunta (si la hay) → se deja el rastro en `wa_mensajes` → se responde al remitente con el código creado.
import Anthropic from 'npm:@anthropic-ai/sdk';
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';
import { clasificar, type Clasif } from './clasificar.ts';

const env = (k: string) => Deno.env.get(k) ?? '';
const sb = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
const GRAPH = 'https://graph.facebook.com/v21.0';
const ok = () => new Response('ok', { status: 200 }); // Meta reintenta si no recibe 200: siempre se responde 200 tras validar la firma

/* ---------------- seguridad ---------------- */
async function firmaValida(cuerpo: string, cabecera: string | null): Promise<boolean> {
  const secreto = env('WHATSAPP_APP_SECRET');
  if (!secreto || !cabecera?.startsWith('sha256=')) return false;
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(secreto), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(cuerpo)));
  const hex = [...mac].map((b) => b.toString(16).padStart(2, '0')).join('');
  const dado = cabecera.slice(7);
  if (dado.length !== hex.length) return false;
  let d = 0; for (let i = 0; i < hex.length; i++) d |= hex.charCodeAt(i) ^ dado.charCodeAt(i); // comparación en tiempo constante
  return d === 0;
}

/* ---------------- WhatsApp: responder y bajar fotos ---------------- */
async function responder(a: string, texto: string): Promise<void> {
  try {
    await fetch(`${GRAPH}/${env('WHATSAPP_PHONE_NUMBER_ID')}/messages`, { method: 'POST', headers: { Authorization: 'Bearer ' + env('WHATSAPP_TOKEN'), 'Content-Type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', to: a, type: 'text', text: { body: texto } }) });
  } catch (e) { console.error('responder', e); }
}
async function bajarFoto(mediaId: string, waId: string): Promise<{ path: string; nombre: string; tipo: string } | null> {
  try {
    const meta = await (await fetch(`${GRAPH}/${mediaId}`, { headers: { Authorization: 'Bearer ' + env('WHATSAPP_TOKEN') } })).json();
    if (!meta.url) return null;
    const r = await fetch(meta.url, { headers: { Authorization: 'Bearer ' + env('WHATSAPP_TOKEN') } });
    const bytes = new Uint8Array(await r.arrayBuffer());
    if (bytes.length > 8_000_000) return null;
    const tipo = (meta.mime_type as string) || 'image/jpeg';
    const path = `whatsapp/${waId.replace(/[^\w-]/g, '')}.${tipo.includes('png') ? 'png' : 'jpg'}`;
    const { error } = await sb.storage.from('novedades').upload(path, bytes, { contentType: tipo, upsert: true });
    return error ? null : { path, nombre: 'foto de WhatsApp', tipo };
  } catch (e) { console.error('foto', e); return null; }
}

/* ---------------- clasificación: IA con respaldo de reglas ---------------- */
async function entender(texto: string): Promise<Clasif> {
  const reglas = clasificar(texto);
  if (!env('ANTHROPIC_API_KEY')) return reglas;
  try {
    const ia = new Anthropic({ apiKey: env('ANTHROPIC_API_KEY') });
    const r = await ia.messages.create({
      model: 'claude-haiku-5-5', max_tokens: 400, tool_choice: { type: 'tool', name: 'registrar' },
      system: 'Eres el registrador de una obra de remodelación de hotel (Torre Suites, piso 2, habitaciones 214–225). Lees el mensaje de WhatsApp de una persona de obra y decides si es una NOVEDAD (problema, retraso, imprevisto, avance, interferencia), un PEDIDO de inventario (pide o avisa que falta material/herramienta) u OTRO (saludo, pregunta, nada que registrar). No inventes datos: si no dice la habitación, déjala vacía. Responde SOLO con la herramienta.',
      tools: [{ name: 'registrar', description: 'Resultado de la clasificación', input_schema: { type: 'object', properties: {
        clase: { type: 'string', enum: ['novedad', 'pedido', 'otro'] }, titulo: { type: 'string', description: 'Máx. 90 caracteres, claro' },
        tipo: { type: 'string', enum: ['nueva', 'retraso', 'imprevisto', 'avance', 'incidencia'] }, prioridad: { type: 'string', enum: ['alta', 'media', 'baja'] },
        especialidad: { type: 'string', enum: ['arq', 'est', 'hid', 'ele', 'rci'] }, habitacion: { type: 'string', description: 'Solo los 3 dígitos, o vacío' },
        item: { type: 'string' }, cantidad: { type: 'number' }, unidad: { type: 'string' } }, required: ['clase', 'titulo'] } }],
      messages: [{ role: 'user', content: texto }] });
    const u = r.content.find((c) => c.type === 'tool_use');
    if (u && u.type === 'tool_use') {
      const x = u.input as Partial<Clasif> & { habitacion?: string };
      return { ...reglas, ...x, descripcion: texto, habitacion: /^\d{3}$/.test(x.habitacion ?? '') ? x.habitacion! : reglas.habitacion, cantidad: x.cantidad ?? reglas.cantidad, unidad: x.unidad || reglas.unidad, item: x.item || reglas.item } as Clasif;
    }
  } catch (e) { console.error('ia', e); }
  return reglas;
}

/* ---------------- un mensaje entrante ---------------- */
interface Msg { id: string; from: string; type: string; text?: { body: string }; image?: { id: string; caption?: string }; audio?: unknown }
async function procesar(m: Msg, nombrePerfil: string): Promise<void> {
  const { data: ya } = await sb.from('wa_mensajes').select('id').eq('wa_id', m.id).maybeSingle();
  if (ya) return; // Meta reenvía: no duplicar
  const tel = m.from.replace(/\D/g, '');
  const texto = (m.type === 'text' ? m.text?.body : m.type === 'image' ? m.image?.caption : '')?.trim() ?? '';
  const base = { wa_id: m.id, telefono: tel, nombre: nombrePerfil, tipo: ['text', 'image', 'audio'].includes(m.type) ? m.type : 'otro', texto };

  const { data: num } = await sb.from('wa_numeros').select('user_id, nombre, activo').eq('telefono', tel).maybeSingle();
  if (!num || !num.activo || !num.user_id) { // número desconocido: no registra nada, solo deja rastro para revisión
    await sb.from('wa_mensajes').insert({ ...base, clase: 'otro', estado: 'revision', error: 'Número no autorizado' });
    await responder(tel, 'Este número no está autorizado para registrar en BACO Obra. Pide a la administración que lo habilite.');
    return;
  }
  if (m.type === 'audio') { await sb.from('wa_mensajes').insert({ ...base, clase: 'otro', estado: 'revision', error: 'Audio sin transcribir' }); await responder(tel, 'Recibí tu audio, pero por ahora solo registro texto y fotos. Escríbelo en un mensaje corto, por favor.'); return; }
  if (!texto && m.type !== 'image') { await sb.from('wa_mensajes').insert({ ...base, clase: 'otro', estado: 'revision', error: 'Sin texto' }); return; }

  const foto = m.type === 'image' && m.image ? await bajarFoto(m.image.id, m.id) : null;
  const c = await entender(texto || 'Foto enviada por WhatsApp');
  const solicitante = num.nombre as string;
  try {
    if (c.clase === 'pedido' && (c.item || texto)) {
      const { data, error } = await sb.from('pedidos_inventario').insert({ habitacion: c.habitacion, item: c.item || c.titulo, cantidad: c.cantidad, unidad: c.unidad || 'und',
        prioridad: c.prioridad, solicitante, notas: texto, canal: 'whatsapp', created_by: num.user_id }).select('id, codigo').single();
      if (error) throw error;
      await sb.from('wa_mensajes').insert({ ...base, media_path: foto?.path ?? null, clase: 'pedido', estado: 'procesado', resultado_tabla: 'pedidos_inventario', resultado_id: data.id, resultado_codigo: data.codigo });
      await responder(tel, `📦 Pedido ${data.codigo} registrado: ${c.cantidad ?? ''} ${c.unidad !== 'und' ? c.unidad + ' de ' : ''}${c.item || c.titulo}${c.habitacion ? ' · Hab. ' + c.habitacion : ''}. Queda *solicitado* hasta que lo aprueben.`);
    } else if (c.clase === 'novedad') {
      const { data, error } = await sb.from('novedades').insert({ titulo: c.titulo.slice(0, 160), descripcion: texto, tipo: c.tipo, especialidad: c.especialidad, prioridad: c.prioridad, estado: 'pendiente',
        responsable: null, fecha_prevista: null, habitacion: c.habitacion, element_id: null, pos: null, hotel: 'la-fontana', edificio: 'torre-suites', piso: 'PISO 2', adjuntos: foto ? [foto] : [], created_by: num.user_id }).select('id, codigo').single();
      if (error) throw error;
      await sb.from('wa_mensajes').insert({ ...base, media_path: foto?.path ?? null, clase: 'novedad', estado: 'procesado', resultado_tabla: 'novedades', resultado_id: data.id, resultado_codigo: data.codigo });
      await responder(tel, `✅ Novedad ${data.codigo} registrada${c.habitacion ? ' en la hab. ' + c.habitacion : ''}: ${c.titulo}. Prioridad ${c.prioridad}.${foto ? ' Guardé tu foto.' : ''}`);
    } else {
      await sb.from('wa_mensajes').insert({ ...base, media_path: foto?.path ?? null, clase: 'otro', estado: 'revision' });
      await responder(tel, 'No pude saber si es una novedad o un pedido. Escríbelo así: «Hab 216: el enchape no llegó» o «Necesito 20 bultos de cemento».');
    }
  } catch (e) {
    console.error('registro', e);
    await sb.from('wa_mensajes').insert({ ...base, clase: c.clase, estado: 'error', error: String((e as Error).message ?? e).slice(0, 300) });
    await responder(tel, '⚠️ No pude registrar tu mensaje. Quedó guardado para revisión; avisa a la administración si es urgente.');
  }
}

/* ---------------- HTTP ---------------- */
Deno.serve(async (req) => {
  const url = new URL(req.url);
  if (req.method === 'GET') { // verificación del webhook por parte de Meta
    if (url.searchParams.get('hub.mode') === 'subscribe' && url.searchParams.get('hub.verify_token') === env('WHATSAPP_VERIFY_TOKEN') && env('WHATSAPP_VERIFY_TOKEN'))
      return new Response(url.searchParams.get('hub.challenge') ?? '', { status: 200 });
    return new Response('forbidden', { status: 403 });
  }
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 });
  const cuerpo = await req.text();
  if (!(await firmaValida(cuerpo, req.headers.get('x-hub-signature-256')))) return new Response('firma inválida', { status: 401 });
  try {
    const j = JSON.parse(cuerpo);
    for (const e of j.entry ?? []) for (const c of e.changes ?? []) {
      const v = c.value ?? {}; const nombres: Record<string, string> = {};
      for (const k of v.contacts ?? []) nombres[k.wa_id] = k.profile?.name ?? '';
      for (const m of v.messages ?? []) await procesar(m as Msg, nombres[m.from] ?? '');
    }
  } catch (e) { console.error('webhook', e); }
  return ok();
});
