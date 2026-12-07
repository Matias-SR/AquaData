-- AquaData · Evaluación Final Transversal (EFT) — migración sobre la de la EA3.
-- Se ejecuta UNA vez en Supabase → SQL Editor o con "npm run migrar" (también la usan la base local y las pruebas).
-- Es idempotente: se puede volver a ejecutar sin romper nada.
--
-- Qué agrega:
--   1. Ofertas: cierre (por falta de cupos o decisión administrativa) y fecha límite de postulación.
--   2. Solicitudes: plazo comprometido (para detectar casos atrasados) y carpeta privada propia.
--   3. Carpeta privada: tabla "archivos" con el CV, el informe psicolaboral y las notas o transcripción.
--   4. Reservas de entrevista en Google Calendar con enlace de Meet.
--   5. Bitácora de observaciones por solicitud.
--   6. Registro de notificaciones enviadas con Resend (resultado y errores).
--   7. Cuentas internas con el dominio corporativo @aquachile.cl.

-- 1. Ofertas -----------------------------------------------------------------------------------

alter table public.ofertas add column if not exists fecha_cierre date;
alter table public.ofertas add column if not exists cerrada boolean not null default false;
alter table public.ofertas add column if not exists motivo_cierre text;
alter table public.ofertas add column if not exists cerrada_en timestamptz;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'ofertas_motivo_cierre_valido') then
    alter table public.ofertas add constraint ofertas_motivo_cierre_valido
      check (motivo_cierre is null or motivo_cierre in ('Falta de cupos', 'Decisión administrativa', 'Vacantes cubiertas'));
  end if;
end;
$$;

-- 2. Solicitudes -------------------------------------------------------------------------------

alter table public.solicitudes add column if not exists fecha_limite date;
alter table public.solicitudes add column if not exists carpeta text;
-- Notas que el evaluador toma durante la entrevista (texto editable; su versión PDF queda en la carpeta).
alter table public.solicitudes add column if not exists notas_entrevista text;
alter table public.solicitudes add column if not exists notas_actualizadas timestamptz;
update public.solicitudes set fecha_limite = (created_at::date + 10) where fecha_limite is null;

-- 3. Carpeta privada: documentos del proceso ----------------------------------------------------

create table if not exists public.archivos (
  id uuid primary key default gen_random_uuid(),
  solicitud_id uuid references public.solicitudes(id) on delete cascade,
  postulacion_id uuid references public.postulaciones(id) on delete cascade,
  tipo text not null check (tipo in ('CV', 'Informe psicolaboral', 'Notas de entrevista', 'Transcripción')),
  carpeta text not null,
  ruta text not null unique,
  nombre text not null,
  tipo_mime text not null,
  tamano integer not null check (tamano > 0),
  subido_por uuid references public.perfiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_archivos_solicitud on public.archivos (solicitud_id);

-- Los CV que ya existen quedan registrados como el primer documento de su carpeta.
insert into public.archivos (postulacion_id, tipo, carpeta, ruta, nombre, tipo_mime, tamano, created_at)
select p.id, 'CV', p.cv_carpeta, p.cv_ruta, p.cv_nombre_original, p.cv_tipo, p.cv_tamano, p.created_at
from public.postulaciones p
where not exists (select 1 from public.archivos a where a.ruta = p.cv_ruta);

-- 4. Reservas de entrevista (Google Calendar + Meet) ------------------------------------------

create table if not exists public.reservas (
  id uuid primary key default gen_random_uuid(),
  solicitud_id uuid not null references public.solicitudes(id) on delete cascade,
  fecha date not null,
  hora time not null,
  duracion_min integer not null default 45 check (duracion_min between 15 and 180),
  estado text not null default 'Agendada' check (estado in ('Agendada', 'Reprogramada', 'Realizada', 'Cancelada')),
  google_event_id text,
  calendar_id text,
  meet_url text,
  evento_url text,
  sincronizada boolean not null default false,
  invitados jsonb not null default '[]'::jsonb,
  reprogramaciones integer not null default 0,
  creada_por uuid references public.perfiles(id),
  actualizada_por uuid references public.perfiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Una sola reserva vigente por solicitud.
create unique index if not exists idx_reservas_vigente on public.reservas (solicitud_id) where estado <> 'Cancelada';

-- 5. Bitácora -------------------------------------------------------------------------------------

create table if not exists public.bitacora (
  id uuid primary key default gen_random_uuid(),
  solicitud_id uuid not null references public.solicitudes(id) on delete cascade,
  autor_id uuid references public.perfiles(id),
  tipo text not null default 'Observación'
    check (tipo in ('Observación', 'Agenda', 'Cambio de estado', 'Notificación', 'Documento')),
  texto text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_bitacora_solicitud on public.bitacora (solicitud_id, created_at);

-- 6. Registro de notificaciones (Resend) ---------------------------------------------------------

create table if not exists public.notificaciones (
  id uuid primary key default gen_random_uuid(),
  evento text not null,
  destinatario text not null,
  enviado_a text,
  asunto text not null,
  estado text not null check (estado in ('Enviado', 'Error', 'Omitido')),
  proveedor_id text,
  error text,
  solicitud_id uuid references public.solicitudes(id) on delete set null,
  postulacion_id uuid references public.postulaciones(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_notificaciones_fecha on public.notificaciones (created_at desc);

-- 7. Dominio corporativo: las cuentas de demo pasan de @aquadata.cl a @aquachile.cl --------------

update public.perfiles p
set correo = replace(lower(p.correo), '@aquadata.cl', '@aquachile.cl')
where lower(p.correo) like '%@aquadata.cl'
  and not exists (
    select 1 from public.perfiles otro
    where lower(otro.correo) = replace(lower(p.correo), '@aquadata.cl', '@aquachile.cl')
  );

-- Las tablas nuevas no se exponen por la API pública de Supabase: solo el backend las usa.
alter table public.archivos enable row level security;
alter table public.reservas enable row level security;
alter table public.bitacora enable row level security;
alter table public.notificaciones enable row level security;
