// COPIA de src/app/clasificar.ts (la función de Supabase no puede importar fuera de su carpeta). Si cambias reglas, cambia ambos archivos.
/* Clasificador de mensajes de obra (español): decide si un texto es una NOVEDAD, un PEDIDO de inventario u OTRO, y extrae los datos.
   Es el mismo criterio de reglas que usa la función de Supabase `whatsapp` como respaldo cuando no hay IA disponible
   (supabase/functions/whatsapp/index.ts mantiene una copia; si cambias reglas aquí, cámbialas allá). Sin red, sin dependencias. */

export type ClaseMsg = 'novedad' | 'pedido' | 'otro';
export interface Clasif {
  clase: ClaseMsg; titulo: string; descripcion: string;
  tipo: 'nueva' | 'retraso' | 'imprevisto' | 'avance' | 'incidencia';
  prioridad: 'alta' | 'media' | 'baja'; especialidad: string; habitacion: string | null;
  item: string; cantidad: number | null; unidad: string;
}

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const UNIDADES = 'bultos?|sacos?|m2|m²|ml|metros?|mts?|und|unidades?|uds?|cajas?|rollos?|galones?|gl|kg|kilos?|litros?|lts?|laminas?|tubos?|piezas?|pzas?|paquetes?|cuñetes?|cunetes?|tarros?|pares?|juegos?';
const MARCA_PEDIDO = /\b(pedido|pedir|pido|necesito|necesitamos|necesitan|nos faltan?|me faltan?|faltan?|falta|se acabo|se acabaron|solicito|solicitamos|solicitud|requerimos|requiero|enviar(?:me|nos)?|mandar(?:me|nos)?|traer(?:me|nos)?|comprar|inventario|reponer|reposicion|despacho)\b/;
const MARCA_NOVEDAD = /\b(retras\w*|demora\w*|no llego|no ha llegado|no han llegado|imprevisto|inesperad\w*|choca\w*|interfer\w*|conflicto|dano\w*|fuga\w*|humedad|filtracion|falla\w*|defecto\w*|mal instalad\w*|roto|rota|quebrad\w*|termina\w*|finaliza\w*|quedo listo|listo|avance|avanzamos|incidente|accidente|riesgo|peligro|grieta\w*|sin energia|sin agua|problema)\b/;

const ESPECIALIDADES: [string, RegExp][] = [ // orden = desempate
  ['rci', /\b(rociador\w*|incendio\w*|extintor\w*|gabinete)\b/], ['est', /\b(viga\w*|losa\w*|columna\w*|refuerzo|estructura\w*|concreto|acero)\b/],
  ['ele', /\b(electric\w*|cable\w*|toma\w*|interruptor\w*|luminaria\w*|breaker|tablero|conduit|bombillo\w*|salida\w*)\b/],
  ['arq', /\b(muro\w*|pintura|drywall|piso\w*|enchape\w*|cielo\w*|puerta\w*|ventana\w*|ceramic\w*|porcelanato|estuco|pañete|panete|mamposteria|vinilo|madera)\b/],
  ['hid', /\b(tuberia\w*|sanitari\w*|agua|desague\w*|bano\w*|grifo\w*|llave\w*|sifon|ducha|fuga\w*|inodoro\w*|lavamanos|pvc)\b/],
];

export function extraerHabitacion(t: string): string | null {
  const n = norm(t);
  const a = n.match(/\bhab(?:itacion)?\.?\s*(?:no\.?|numero|#)?\s*(\d{3})\b/); if (a) return a[1];
  const b = n.match(/\b(2[1-2]\d)\b/); return b ? b[1] : null;
}

export function extraerCantidad(t: string): { cantidad: number | null; unidad: string; item: string } {
  const re = new RegExp(`(\\d+(?:[.,]\\d+)?)\\s*(${UNIDADES})?\\s*(?:de\\s+)?([a-záéíóúñ][a-záéíóúñ0-9 \\-/"']{2,42})`, 'i');
  const limpio = t.replace(/\bhab(?:itaci[oó]n)?\.?\s*(?:no\.?|n[uú]mero|#)?\s*\d{3}\b/gi, ' ').replace(/\s+/g, ' ');
  const m = limpio.match(re);
  if (!m) return { cantidad: null, unidad: 'und', item: '' };
  const corta = m[3].replace(/\b(para|en|a la|al|de la|hoy|manana|mañana|urgente|por favor|pls|gracias|lo antes posible|ya)\b.*$/i, '').trim();
  const u = (m[2] ?? 'und').toLowerCase().replace(/^unidades?$|^uds?$/, 'und').replace(/ones$/, 'on').replace(/s$/, '');
  return { cantidad: parseFloat(m[1].replace(',', '.')), unidad: u === 'm²' ? 'm2' : u || 'und', item: corta };
}

export function clasificar(texto: string): Clasif {
  const t = texto.trim(), n = norm(t);
  const hab = extraerHabitacion(t);
  const esp = ESPECIALIDADES.map(([k, r]) => [k, (n.match(new RegExp(r.source, 'g')) ?? []).length] as [string, number]).reduce((a, b) => (b[1] > a[1] ? b : a), ['arq', 0] as [string, number])[0];
  const urgente = /\b(urgente|ya mismo|inmediat\w*|grave|peligro\w*|fuga\w*|riesgo|accidente|ahora)\b/.test(n);
  const { cantidad, unidad, item } = extraerCantidad(t);
  const pedido = MARCA_PEDIDO.test(n) && (cantidad !== null || /\b(material|herramienta|insumo|pintura|cemento|tuberia|cable)\b/.test(n));
  const novedad = MARCA_NOVEDAD.test(n);
  const base = { prioridad: (urgente ? 'alta' : 'media') as Clasif['prioridad'], especialidad: esp, habitacion: hab };
  const frase = t.split(/[.!?\n]/)[0].trim().slice(0, 90);
  const titulo = frase.charAt(0).toUpperCase() + frase.slice(1);
  if (pedido && !(novedad && cantidad === null)) {
    const sinVerbo = t.replace(/(?<![\wáéíóúñ])(necesito|necesitamos|necesitan|pido|pedimos|solicito|solicitamos|requiero|requerimos|me faltan?|nos faltan?|faltan?|falta|se acab(?:ó|o|aron)|pedido|pedir|enviar(?:me|nos)?|mandar(?:me|nos)?|traer(?:me|nos)?|comprar|reponer|por favor|urgente)(?![\wáéíóúñ])/gi, ' ').replace(/\s+/g, ' ').replace(/^\s*(el|la|los|las|un|una|unos|unas|de)\s+/i, '').trim();
    const nombre = item || sinVerbo.slice(0, 60) || 'Material';
    return { clase: 'pedido', titulo: `${cantidad ?? ''} ${unidad !== 'und' ? unidad + ' de ' : ''}${nombre}`.trim(), descripcion: t, tipo: 'nueva', item: nombre, cantidad, unidad, ...base };
  }
  if (novedad || t.length > 25) {
    const tipo: Clasif['tipo'] = /\b(retras\w*|demora\w*|no llego|no ha llegado|no han llegado)\b/.test(n) ? 'retraso' : /\b(imprevisto|inesperad\w*)\b/.test(n) ? 'imprevisto'
      : /\b(termina\w*|finaliza\w*|quedo listo|listo|avance|avanzamos)\b/.test(n) ? 'avance' : /\b(choca\w*|interfer\w*|conflicto|dano\w*|fuga\w*|humedad|filtracion|falla\w*|defecto\w*|roto|rota|quebrad\w*|grieta\w*|incidente|accidente)\b/.test(n) ? 'incidencia' : 'nueva';
    return { clase: 'novedad', titulo, descripcion: t, tipo, item: '', cantidad: null, unidad: 'und', ...base };
  }
  return { clase: 'otro', titulo, descripcion: t, tipo: 'nueva', item: '', cantidad: null, unidad: 'und', ...base };
}

export const EJEMPLOS_WA = [
  'Hab 216: el enchape del baño no ha llegado, vamos retrasados',
  'Necesito 20 bultos de cemento para la hab 218, urgente',
  'Se acabaron 5 rollos de cinta de enmascarar',
  'Tubería sanitaria choca con la viga en la 218',
  'Terminamos el drywall de la 222',
];
