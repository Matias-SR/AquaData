-- AquaData · Evaluación 3 — migración para el backend monolítico.
-- Se ejecuta UNA vez en Supabase → SQL Editor (también la usa la base local y las pruebas).
-- Es idempotente: se puede volver a ejecutar sin romper nada.
--
-- Qué hace:
--   1. La autenticación pasa al backend (JWT propio): perfiles guarda el hash bcrypt de la clave
--      y deja de depender de auth.users de Supabase.
--   2. Crea ofertas laborales, postulaciones (con la carpeta privada del CV) y análisis de IA.
--   3. Vincula una solicitud de evaluación con la postulación que la originó.
--   4. Activa RLS sin políticas en las tablas nuevas: nadie las lee directo con la clave pública,
--      solo el backend (que se conecta con el usuario dueño de la base).

-- 1. Autenticación propia del backend --------------------------------------------------------

alter table public.perfiles add column if not exists password_hash text;
alter table public.perfiles alter column id set default gen_random_uuid();

-- Quita las llaves foráneas hacia auth.users (Supabase Auth). Las cuentas existentes conservan su id.
do $$
declare
  r record;
begin
  for r in
    select n.nspname as esquema, t.relname as tabla, c.conname as restriccion
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    join pg_class ft on ft.oid = c.confrelid
    join pg_namespace fn on fn.oid = ft.relnamespace
    where c.contype = 'f' and n.nspname = 'public' and fn.nspname = 'auth'
  loop
    execute format('alter table %I.%I drop constraint %I', r.esquema, r.tabla, r.restriccion);
  end loop;
end;
$$;

-- 2. Ofertas laborales ----------------------------------------------------------------------

create table if not exists public.ofertas (
  id uuid primary key default gen_random_uuid(),
  cargo text not null,
  familia_cargo text not null,
  ubicacion text not null,
  modalidad text not null check (modalidad in ('Presencial', 'Híbrida', 'Remota')),
  fecha_publicacion date,
  cupos integer not null check (cupos > 0),
  descripcion text not null,
  funciones text not null,
  requisitos text not null,
  beneficios text not null,
  sueldo_min integer check (sueldo_min >= 0),
  sueldo_max integer check (sueldo_max >= 0),
  publicada boolean not null default false,
  creada_por uuid references public.perfiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ofertas_rango_sueldo check (sueldo_min is null or sueldo_max is null or sueldo_max >= sueldo_min)
);

create index if not exists idx_ofertas_publicada on public.ofertas (publicada, familia_cargo);

-- 3. Postulaciones desde el portal público -------------------------------------------------

create table if not exists public.postulaciones (
  id uuid primary key default gen_random_uuid(),
  oferta_id uuid not null references public.ofertas(id) on delete restrict,
  postulante_id uuid not null references public.postulantes(id) on delete cascade,
  estado text not null default 'Recibida'
    check (estado in ('Recibida', 'En revisión', 'Derivada a evaluación', 'No continúa')),
  mensaje text,
  cv_carpeta text not null,
  cv_ruta text not null,
  cv_nombre_original text not null,
  cv_tipo text not null,
  cv_tamano integer not null check (cv_tamano > 0),
  created_at timestamptz not null default now(),
  constraint postulaciones_unica unique (oferta_id, postulante_id)
);

create index if not exists idx_postulaciones_oferta on public.postulaciones (oferta_id);

-- 4. Apoyo de IA (orientativo, siempre con revisión humana) -------------------------------------

create table if not exists public.analisis_ia (
  id uuid primary key default gen_random_uuid(),
  postulacion_id uuid not null references public.postulaciones(id) on delete cascade,
  modelo text not null,
  resumen text not null,
  fortalezas jsonb not null default '[]'::jsonb,
  brechas jsonb not null default '[]'::jsonb,
  preguntas jsonb not null default '[]'::jsonb,
  criterios jsonb not null default '[]'::jsonb,
  puntaje integer check (puntaje between 0 and 100),
  advertencias text,
  solicitado_por uuid references public.perfiles(id),
  revisado boolean not null default false,
  revisado_por uuid references public.perfiles(id),
  revisado_at timestamptz,
  comentario_revision text,
  created_at timestamptz not null default now()
);

create index if not exists idx_analisis_postulacion on public.analisis_ia (postulacion_id);

-- 5. Solicitud de evaluación vinculada a la postulación -----------------------------------------

alter table public.solicitudes
  add column if not exists postulacion_id uuid references public.postulaciones(id) on delete set null;

-- 6. Historial de etapas: el backend informa quién hizo el cambio con set_config('app.usuario_id').

create or replace function public.registrar_historial_estado()
returns trigger
language plpgsql
as $$
begin
  if old.estado is distinct from new.estado then
    insert into public.historial_estados (solicitud_id, estado_anterior, estado_nuevo, usuario_id, fecha_cambio)
    values (new.id, old.estado, new.estado, nullif(current_setting('app.usuario_id', true), '')::uuid, now());
  end if;
  return new;
end;
$$;

drop trigger if exists trg_historial_estado_solicitud on public.solicitudes;
create trigger trg_historial_estado_solicitud
after update of estado on public.solicitudes
for each row
execute function public.registrar_historial_estado();

-- 7. Las tablas nuevas no se exponen por la API pública de Supabase -----------------------------

alter table public.ofertas enable row level security;
alter table public.postulaciones enable row level security;
alter table public.analisis_ia enable row level security;
