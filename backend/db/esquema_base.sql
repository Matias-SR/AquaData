-- Esquema base de AquaData (espejo de las tablas que ya existen en Supabase).
-- Solo se ejecuta en la base local de desarrollo y en las pruebas (PGlite).
-- En Supabase estas tablas ya existen: allí se ejecuta únicamente migracion_ea3.sql.

create table if not exists perfiles (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  correo text not null unique,
  rol text not null check (rol in ('analista', 'evaluador', 'jefatura')),
  activo boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists postulantes (
  id uuid primary key default gen_random_uuid(),
  rut text not null,
  nombre_completo text not null,
  correo text not null,
  telefono text,
  cargo text,
  familia_cargo text,
  origen text,
  ubicacion text,
  referido boolean not null default false,
  cv_nombre_archivo text,
  drive_folder_id text,
  drive_folder_url text,
  formulario_pdf_drive_id text,
  formulario_pdf_url text,
  cv_drive_file_id text,
  cv_drive_url text,
  fecha_postulacion timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists solicitudes (
  id uuid primary key default gen_random_uuid(),
  postulante_id uuid not null references postulantes(id) on delete cascade,
  cargo text not null,
  familia_cargo text,
  analista_id uuid references perfiles(id),
  evaluador_id uuid references perfiles(id),
  estado text not null default 'Evaluación recibida',
  observaciones text,
  fecha_entrevista date,
  hora_entrevista time,
  informe_recibido boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists evaluaciones (
  id uuid primary key default gen_random_uuid(),
  solicitud_id uuid not null unique references solicitudes(id) on delete cascade,
  evaluador_id uuid references perfiles(id),
  fecha_evaluacion date,
  resultado text,
  conclusion text,
  observaciones text,
  competencias jsonb not null default '[]'::jsonb,
  informe_url text,
  informe_enviado boolean not null default false,
  fecha_envio date,
  created_at timestamptz not null default now()
);

create table if not exists historial_estados (
  id uuid primary key default gen_random_uuid(),
  solicitud_id uuid not null references solicitudes(id) on delete cascade,
  estado_anterior text,
  estado_nuevo text,
  usuario_id uuid,
  fecha_cambio timestamptz not null default now()
);

create index if not exists idx_postulantes_rut on postulantes (rut);
create index if not exists idx_solicitudes_evaluador on solicitudes (evaluador_id);
