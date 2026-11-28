-- LocaMAD · actualización de esquema de Supabase (segura de ejecutar varias veces: no borra nada).
-- Úsala si la app avisa de "Faltan columnas en Supabase" o si creaste las tablas con una versión anterior.
-- Pégala en Supabase > SQL Editor > Run.

-- 1) locations: columnas que usa la sincronización ---------------------------------------------
-- Los departamentos, interruptores de campo, tarifas, planta del set, fechas, etc. viajan dentro de `extra`
-- (JSONB), así que no necesitan columna propia.
alter table public.locations add column if not exists title               text;
alter table public.locations add column if not exists category            text;
alter table public.locations add column if not exists district            text;
alter table public.locations add column if not exists address             text;
alter table public.locations add column if not exists municipality        text;
alter table public.locations add column if not exists status              text        not null default 'PROPUESTA';
alter table public.locations add column if not exists project_id          text;
alter table public.locations add column if not exists power_kw            numeric;
alter table public.locations add column if not exists clearance_m         numeric;
alter table public.locations add column if not exists has_basecamp        boolean     not null default false;
alter table public.locations add column if not exists has_water           boolean     not null default false;
alter table public.locations add column if not exists verification_status text        not null default 'estimado';
alter table public.locations add column if not exists zbedep              boolean     not null default false;
alter table public.locations add column if not exists photos              text[]      not null default '{}';
alter table public.locations add column if not exists checklist           jsonb       not null default '[]'::jsonb;
alter table public.locations add column if not exists notes               text;
alter table public.locations add column if not exists extra               jsonb       not null default '{}'::jsonb;
alter table public.locations add column if not exists created_at          timestamptz not null default now();
alter table public.locations add column if not exists updated_at          timestamptz not null default now();

-- 2) projects: invitaciones de equipo ----------------------------------------------------------
-- Sin políticas de RLS a propósito: contiene correos; solo la usa el servidor con la clave de servicio.
create table if not exists public.projects (
  id               text primary key,
  name             text not null,
  invited_members  jsonb not null default '[]'::jsonb,
  updated_at       timestamptz not null default now()
);
alter table public.projects add column if not exists name            text;
alter table public.projects add column if not exists invited_members jsonb not null default '[]'::jsonb;
alter table public.projects add column if not exists updated_at      timestamptz not null default now();
alter table public.projects enable row level security;

-- 3) Refresca la caché de esquema de PostgREST para que la API vea las columnas nuevas -----------
notify pgrst, 'reload schema';
