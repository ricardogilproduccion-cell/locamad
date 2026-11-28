-- =====================================================================================
-- LocaMAD · esquema de Supabase (ejecutar entero en el SQL Editor del panel de Supabase)
--
-- ATENCIÓN: empieza con `drop table ... cascade`, así que BORRA la tabla public.locations y todas sus filas
-- si ya existe. Úsalo para dejar el esquema limpio; si la tabla ya tiene datos que quieres conservar, haz
-- antes una copia (Table Editor > Export).
-- =====================================================================================

-- 0) Limpieza --------------------------------------------------------------------------
drop table if exists public.locations cascade;
drop function if exists public.locations_touch_updated_at() cascade;

-- 1) Tabla del catálogo --------------------------------------------------------------
create table public.locations (
  -- Texto y no uuid a propósito: conserva los ids de la base de datos principal y los de las
  -- localizaciones creadas sin conexión ("local-xxxx"), que no son uuid.
  id                  text primary key default gen_random_uuid()::text,
  title               text        not null,
  category            text,                                   -- tipo de espacio
  district            text,                                   -- distrito / barrio
  address             text,
  municipality        text,
  lat                 numeric     not null check (lat between -90  and 90),
  lng                 numeric     not null check (lng between -180 and 180),
  status              text        not null default 'PROPUESTA'
                      check (status in ('PROPUESTA','PENDIENTE','APROBADA','DESCARTADA','CONTRATADA')),
  project_id          text,                                   -- id del proyecto (texto libre, sin FK)
  power_kw            numeric     check (power_kw is null or power_kw >= 0),
  clearance_m         numeric     check (clearance_m is null or clearance_m >= 0),
  has_basecamp        boolean     not null default false,
  has_water           boolean     not null default false,
  verification_status text        not null default 'estimado'
                      check (verification_status in ('estimado','visitado','verificado')),
  zbedep              boolean     not null default false,     -- ZBEDEP Distrito Centro
  photos              text[]      not null default '{}',      -- URLs públicas del bucket locamad-photos
  checklist           jsonb       not null default '[]'::jsonb, -- ids de las casillas marcadas del scouting técnico
  notes               text,
  -- Datos de la ficha y de la gestión local sin columna propia (tarifas, planta del set, fechas de rodaje...).
  extra               jsonb       not null default '{}'::jsonb,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create index locations_status_idx   on public.locations (status);
create index locations_project_idx  on public.locations (project_id);
create index locations_district_idx on public.locations (district);

-- updated_at automático
create function public.locations_touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger locations_touch_updated_at
  before update on public.locations
  for each row execute function public.locations_touch_updated_at();

-- 2) Seguridad (RLS) -----------------------------------------------------------------
-- Sin acceso con la clave anónima: lee y escribe solo el servidor de Next.js con la clave de servicio
-- (SUPABASE_SERVICE_ROLE_KEY), tras comprobar la sesión.
alter table public.locations enable row level security;
revoke all on public.locations from anon, authenticated;

-- 3) Tiempo real ---------------------------------------------------------------------
-- Al borrar la tabla ya salió de la publicación; se vuelve a añadir.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'locations'
  ) then
    alter publication supabase_realtime add table public.locations;
  end if;
end $$;

-- 4) Storage: bucket público de fotos --------------------------------------------------
-- Máximo 8 MB por archivo y solo JPG, PNG o WebP.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('locamad-photos', 'locamad-photos', true, 8388608, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Las fotos se ven por su URL pública; la clave anónima no puede listar el bucket. El navegador sube con una URL
-- firmada que crea el servidor (/api/supabase/subida) tras comprobar el rol del usuario.
drop policy if exists "locamad_photos_lectura_publica" on storage.objects;

-- 5) OPCIONAL · PostGIS: columna geográfica para consultas por cercanía ----------------------
-- Ejecuta este bloque aparte (quitando los comentarios) si quieres búsquedas espaciales.
-- create extension if not exists postgis with schema extensions;
-- alter table public.locations
--   add column geom extensions.geography(Point, 4326)
--   generated always as (extensions.st_setsrid(extensions.st_makepoint(lng::float8, lat::float8), 4326)::extensions.geography) stored;
-- create index locations_geom_idx on public.locations using gist (geom);

-- 6) Proyectos e invitaciones de equipo (seguro de re-ejecutar: no borra nada) -----------------
-- Guarda la lista de invitados de cada proyecto en invited_members (JSONB):
--   [{ "email": "...", "rol": "Dirección de Arte", "estado": "pendiente", "fechaInvitacion": "..." }]
-- RLS activado SIN políticas: contiene correos, así que la clave anónima no puede leerla ni escribirla.
-- Solo el servidor de Next.js (/api/supabase/proyectos, clave de servicio) la usa, tras comprobar el rol.
create table if not exists public.projects (
  id               text primary key,
  name             text not null,
  invited_members  jsonb not null default '[]'::jsonb,
  updated_at       timestamptz not null default now()
);
alter table public.projects add column if not exists invited_members jsonb not null default '[]'::jsonb;
alter table public.projects enable row level security;
