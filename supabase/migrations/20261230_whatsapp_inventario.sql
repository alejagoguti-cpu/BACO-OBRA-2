-- BACO Obra · Pedidos de inventario + bandeja de WhatsApp.
-- NO se ha ejecutado. Revísalo y aplícalo desde el editor SQL de Supabase (o `supabase db push`).
-- Todo lo que entra por WhatsApp se guarda en las MISMAS tablas que la app (novedades, pedidos_inventario),
-- y wa_mensajes deja el rastro de cada mensaje: quién lo mandó, qué dijo, cómo se clasificó y qué registro creó.

create sequence if not exists public.pedidos_seq;

-- ---------------------------------------------------------------- pedidos de inventario
create table if not exists public.pedidos_inventario (
  id            uuid primary key default gen_random_uuid(),
  codigo        text not null unique default ('P-' || lpad(nextval('public.pedidos_seq')::text, 4, '0')),
  hotel         text not null default 'la-fontana',
  edificio      text not null default 'torre-suites',
  piso          text not null default 'PISO 2',
  habitacion    text,
  item          text not null,
  cantidad      numeric,
  unidad        text not null default 'und',
  estado        text not null default 'solicitado' check (estado in ('solicitado','aprobado','en_camino','entregado','cancelado')),
  prioridad     text not null default 'media' check (prioridad in ('alta','media','baja')),
  solicitante   text not null default '',
  notas         text not null default '',
  canal         text not null default 'app' check (canal in ('app','whatsapp','qr')),
  wa_mensaje_id uuid,
  created_by    uuid references auth.users(id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists pedidos_estado_idx on public.pedidos_inventario (estado, created_at desc);

-- ---------------------------------------------------------------- números de WhatsApp autorizados
-- Solo los números de esta tabla pueden registrar cosas. Se guardan solo dígitos con indicativo (p. ej. 573001234567).
create table if not exists public.wa_numeros (
  telefono   text primary key check (telefono ~ '^[0-9]{8,15}$'),
  user_id    uuid references auth.users(id),
  nombre     text not null,
  activo     boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- rastro de mensajes
create table if not exists public.wa_mensajes (
  id               uuid primary key default gen_random_uuid(),
  wa_id            text unique,                       -- id del mensaje en Meta: evita registrar dos veces el mismo mensaje
  telefono         text not null,
  nombre           text not null default '',
  tipo             text not null default 'text',      -- text | image | audio | otro
  texto            text not null default '',
  media_path       text,
  clase            text not null default 'otro' check (clase in ('novedad','pedido','otro')),
  estado           text not null default 'procesado' check (estado in ('procesado','revision','error')),
  resultado_tabla  text,                              -- novedades | pedidos_inventario
  resultado_id     uuid,
  resultado_codigo text,                              -- N-0012 / P-0003
  error            text,
  created_at       timestamptz not null default now()
);
create index if not exists wa_mensajes_fecha_idx on public.wa_mensajes (created_at desc);

-- ---------------------------------------------------------------- updated_at
create or replace function public.tocar_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
drop trigger if exists pedidos_updated on public.pedidos_inventario;
create trigger pedidos_updated before update on public.pedidos_inventario for each row execute function public.tocar_updated_at();

-- ---------------------------------------------------------------- seguridad (RLS)
alter table public.pedidos_inventario enable row level security;
alter table public.wa_numeros         enable row level security;
alter table public.wa_mensajes        enable row level security;

-- Lectura: cualquier persona con sesión (igual que novedades). La función de WhatsApp usa la service key y se salta RLS.
drop policy if exists pedidos_leer on public.pedidos_inventario;
create policy pedidos_leer on public.pedidos_inventario for select to authenticated using (true);
drop policy if exists pedidos_crear on public.pedidos_inventario;
create policy pedidos_crear on public.pedidos_inventario for insert to authenticated with check (created_by = auth.uid());
-- TODO(roles): hoy cualquier persona con sesión puede cambiar el estado. Cuando definas qué rol aprueba, restringe aquí
-- (p. ej. exists(select 1 from public.profiles p where p.id = auth.uid() and p.rol in ('admin','gestion'))).
drop policy if exists pedidos_actualizar on public.pedidos_inventario;
create policy pedidos_actualizar on public.pedidos_inventario for update to authenticated using (true) with check (true);

drop policy if exists wa_mensajes_leer on public.wa_mensajes;
create policy wa_mensajes_leer on public.wa_mensajes for select to authenticated using (true);

-- La lista de números solo la ve quien la administra; escribir: solo desde el panel de Supabase / service key.
drop policy if exists wa_numeros_leer on public.wa_numeros;
create policy wa_numeros_leer on public.wa_numeros for select to authenticated using (user_id = auth.uid());

-- ---------------------------------------------------------------- tiempo real (la app se actualiza sola)
do $$ begin
  begin alter publication supabase_realtime add table public.pedidos_inventario; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.wa_mensajes;        exception when duplicate_object then null; end;
end $$;

-- Ejemplo para autorizar un número (reemplaza los valores y ejecútalo a mano):
-- insert into public.wa_numeros (telefono, user_id, nombre) values ('573001234567', '<uuid de profiles.id>', 'Residente de obra');
