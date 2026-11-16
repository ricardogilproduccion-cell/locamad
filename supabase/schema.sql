-- =====================================================================================
-- LocaMAD · esquema de Supabase (ejecutar en el SQL Editor del panel de Supabase)
-- Es idempotente: se puede volver a ejecutar sin perder datos.
-- =====================================================================================

-- 1) Tabla del catálogo --------------------------------------------------------------
create table if not exists public.locations (
  -- Texto y no uuid a propósito: conserva los ids de la base de datos principal (cuid) y los
  -- de las localizaciones creadas sin conexión ("local-xxxx"). Si no se informa, se genera un uuid.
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

create index if not exists locations_status_idx   on public.locations (status);
create index if not exists locations_project_idx  on public.locations (project_id);
create index if not exists locations_district_idx on public.locations (district);

-- updated_at automático
create or replace function public.locations_touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists locations_touch_updated_at on public.locations;
create trigger locations_touch_updated_at
  before update on public.locations
  for each row execute function public.locations_touch_updated_at();

-- 2) Seguridad (RLS) -----------------------------------------------------------------
-- Lectura abierta con la clave anónima (el catálogo ya es de consulta pública en la app).
-- NO hay políticas de insert/update/delete: la clave anónima no puede escribir. Las escrituras las hace
-- el servidor de Next.js (/api/supabase/localizaciones) con la clave de servicio, tras comprobar el rol
-- del usuario con NextAuth.
alter table public.locations enable row level security;

drop policy if exists "locations_lectura_publica" on public.locations;
create policy "locations_lectura_publica" on public.locations
  for select to anon, authenticated using (true);

-- 3) Tiempo real ---------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'locations'
  ) then
    alter publication supabase_realtime add table public.locations;
  end if;
end $$;

-- 4) Storage: bucket público de fotos ---------------------------------------------------
-- Público para lectura (las URLs se guardan en locations.photos). Las subidas no tienen política para la
-- clave anónima: el navegador sube con una URL firmada que crea el servidor (/api/supabase/subida).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('locamad-photos', 'locamad-photos', true, 8388608, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- 5) OPCIONAL · PostGIS: columna geográfica para consultas por cercanía ----------------------
-- Ejecuta este bloque aparte si quieres búsquedas espaciales (p. ej. "localizaciones a menos de 2 km").
-- create extension if not exists postgis with schema extensions;
-- alter table public.locations
--   add column if not exists geom extensions.geography(Point, 4326)
--   generated always as (extensions.st_setsrid(extensions.st_makepoint(lng::float8, lat::float8), 4326)::extensions.geography) stored;
-- create index if not exists locations_geom_idx on public.locations using gist (geom);
--
-- Ejemplo: localizaciones a menos de 2 km de la Puerta del Sol
-- select id, title from public.locations
-- where extensions.st_dwithin(geom, extensions.st_setsrid(extensions.st_makepoint(-3.7038, 40.4168), 4326)::extensions.geography, 2000);
