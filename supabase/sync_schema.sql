-- =====================================================================================
-- LocaMAD · Esquema de sincronización con Supabase (IDEMPOTENTE: seguro de ejecutar varias veces)
-- Pégalo entero en Supabase > SQL Editor > New query > Run.
--
-- NO borra nada: usa `create ... if not exists`, `add column if not exists` y retira políticas y permisos antiguos (y la vista projects_public).
-- Es el ÚNICO esquema oficial del proyecto: sirve igual para una base nueva que para actualizar una existente, y conserva tus filas.
--
-- Nombres que usa la app (no los cambies o dejará de sincronizar):
--   tabla  public.locations       localizaciones (la que ya tenías)        · enlazada con el proyecto por project_id
--   tabla  public.projects        proyectos (+ invitaciones)
--   Ninguna tabla se puede leer con la clave anónima: todo pasa por el servidor.
--   tabla  public.hojas_jornada   hojas de jornada (franjas, orden de paradas y notas)
--   tabla  public.intentos_acceso freno de inicios de sesión fallidos
--   bucket locamad-photos         fotos de las localizaciones
--
-- Cuentas propias (registro con confirmación de correo): NO requieren cambios en este esquema ni en RLS.
--   · El alta y la contraseña viven en Supabase Auth (auth.users); estas tablas no se tocan.
--   · El aislamiento va en el id de cada fila: lo creado por una cuenta propia termina en '-esp-<uuid de usuario sin guiones>'.
--     Lo existente (sin marca) pertenece al espacio del equipo principal. El servidor solo escribe en el espacio de la sesión.
--   · Una invitación da acceso de CONSULTA a un proyecto concreto y sus localizaciones: el correo figura en
--     projects.invited_members (jsonb, ver más abajo). Nunca da escritura ni datos internos.
--   · Las tablas siguen con RLS activado y sin políticas: nada se lee con la clave anónima, todo pasa por el servidor.
--
-- Territorio (Comunidad de Madrid, Castilla y León, Castilla-La Mancha, Canarias y País Vasco): NO requiere cambios en este esquema ni en RLS.
--   · La comunidad autónoma y la provincia o isla de cada localización se DERIVAN en la aplicación a partir de sus coordenadas
--     (latitud/longitud) y de su municipio: no hay columnas nuevas, así que nada que migrar y ninguna política que tocar.
--   · El directorio de Film Commissions y la Ventanilla de Permisos son datos de la aplicación, no de la base de datos.
-- =====================================================================================

-- 1) Localizaciones ------------------------------------------------------------------
create table if not exists public.locations (
  id                  text primary key default gen_random_uuid()::text,
  title               text        not null,
  category            text,
  district            text,
  address             text,
  municipality        text,
  lat                 numeric     not null check (lat between -90  and 90),
  lng                 numeric     not null check (lng between -180 and 180),
  status              text        not null default 'PROPUESTA'
                      check (status in ('PROPUESTA','PENDIENTE','APROBADA','DESCARTADA','CONTRATADA')),
  project_id          text,
  power_kw            numeric     check (power_kw is null or power_kw >= 0),
  clearance_m         numeric     check (clearance_m is null or clearance_m >= 0),
  has_basecamp        boolean     not null default false,
  has_water           boolean     not null default false,
  verification_status text        not null default 'estimado'
                      check (verification_status in ('estimado','visitado','verificado')),
  zbedep              boolean     not null default false,
  photos              text[]      not null default '{}',
  checklist           jsonb       not null default '[]'::jsonb,
  notes               text,
  extra               jsonb       not null default '{}'::jsonb,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

-- Si la tabla venía de una versión anterior, se añaden las columnas que falten.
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

create index if not exists locations_status_idx   on public.locations (status);
create index if not exists locations_project_idx  on public.locations (project_id);
create index if not exists locations_district_idx on public.locations (district);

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

-- Sin acceso con la clave anónima: lee y escribe solo el servidor de Next.js con la clave de servicio.
alter table public.locations enable row level security;
drop policy if exists "locations_lectura_publica" on public.locations;
revoke all on public.locations from anon, authenticated;

-- 2) Proyectos -----------------------------------------------------------------------
-- Contiene las invitaciones (correos): RLS activado SIN políticas, así que la clave anónima no puede leerla ni
-- escribirla. El enlace ?vista=cliente lee por el servidor (lib/presentacion-servidor.ts).
create table if not exists public.projects (
  id               text primary key,
  name             text not null,
  client           text,                                  -- productora / cliente
  status           text,                                  -- ACTIVO · PREPARACION · RODAJE · POSTPRODUCCION · CERRADO
  notes            text,
  epoca            text,                                  -- época o ambientación
  kind             text,                                  -- tipo de proyecto
  location_ids     text[] not null default '{}',          -- ids de las localizaciones vinculadas (public.locations.id)
  invited_members  jsonb  not null default '[]'::jsonb,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
alter table public.projects add column if not exists name            text;
alter table public.projects add column if not exists client          text;
alter table public.projects add column if not exists status          text;
alter table public.projects add column if not exists notes           text;
alter table public.projects add column if not exists epoca           text;
alter table public.projects add column if not exists kind            text;
alter table public.projects add column if not exists location_ids    text[] not null default '{}';
alter table public.projects add column if not exists invited_members jsonb  not null default '[]'::jsonb;
alter table public.projects add column if not exists created_at      timestamptz not null default now();
alter table public.projects add column if not exists updated_at      timestamptz not null default now();

create or replace function public.projects_touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
drop trigger if exists projects_touch_updated_at on public.projects;
create trigger projects_touch_updated_at
  before update on public.projects
  for each row execute function public.projects_touch_updated_at();

alter table public.projects enable row level security;

revoke all on public.projects from anon, authenticated;
-- El enlace ?vista=cliente lee por el servidor: la antigua vista pública se elimina.
drop view if exists public.projects_public;

-- 3) Hojas de jornada ----------------------------------------------------------------
-- Una por proyecto: fecha, minutos de visita y paradas { id_localizacion: { franja, orden, nota } }.
-- Mejora 9: el documento de jornadas guardado en 'paradas' (jsonb) admite, sin cambios de esquema, datos operativos
-- solo para el equipo interno: por parada convocatoria (HH:MM), cargaDescarga, baseProd y acceso (estacionamiento de
-- vehículos técnicos), y por jornada baseId (base de producción). El servidor los elimina para invitados y vista=cliente.
create table if not exists public.hojas_jornada (
  project_id  text primary key,
  fecha       text,
  visita_min  integer not null default 45,
  paradas     jsonb   not null default '{}'::jsonb,
  updated_at  timestamptz not null default now()
);
-- Si ya existía una hojas_jornada con otro diseño (id uuid, proyecto_id uuid), se le añade la clave de texto que usa la app.
-- El índice único es necesario para guardar sin duplicados (upsert por project_id).
alter table public.hojas_jornada add column if not exists project_id text;
create unique index if not exists hojas_jornada_project_id_uidx on public.hojas_jornada (project_id);
alter table public.hojas_jornada add column if not exists fecha      text;
alter table public.hojas_jornada add column if not exists visita_min integer not null default 45;
alter table public.hojas_jornada add column if not exists paradas    jsonb   not null default '{}'::jsonb;
alter table public.hojas_jornada add column if not exists updated_at timestamptz not null default now();

create or replace function public.hojas_jornada_touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
drop trigger if exists hojas_jornada_touch_updated_at on public.hojas_jornada;
create trigger hojas_jornada_touch_updated_at
  before update on public.hojas_jornada
  for each row execute function public.hojas_jornada_touch_updated_at();

-- RLS activo, sin políticas: solo el servidor (clave de servicio) la lee y escribe.
alter table public.hojas_jornada enable row level security;
revoke all on public.hojas_jornada from anon, authenticated;

-- 4) Storage: bucket público de fotos -------------------------------------------------
-- Máximo 8 MB por archivo y solo JPG, PNG o WebP.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('locamad-photos', 'locamad-photos', true, 8388608, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Las fotos se ven por su URL pública, pero la clave anónima no puede listar el bucket.
-- La subida se hace con URL firmada que crea el servidor (/api/supabase/subida).
drop policy if exists "locamad_photos_lectura_publica" on storage.objects;

-- Nota (Mejora 5: scouting de campo, galería pro y Tech Scout) ---------------------------------
-- NO requiere cambios de esquema. Los datos nuevos viajan dentro de la columna jsonb existente
-- public.locations.extra -> 'gestion', que ya acepta cualquier clave:
--   etiquetasFoto      { <clave de foto>: ['exterior', 'interior', 'acceso', 'dia', 'noche', 'contraplano'] }
--   notasDepartamento  { direccion, fotografia, arte, produccion }   (internas)
--   techScout          { checks: { camiones, corriente, ruido, permiso }, permisoTipo } (interno)
--   subsetDe           id de la localización de la que se duplicó como sub-set (interno)
-- El orden de photos (text[]) sigue siendo el orden de la galería: la primera es la portada.
-- La privacidad se aplica en el servidor (lib/privacidad.ts y lib/presentacion-cliente.ts, listas blancas):
-- invitados, ?vista=cliente y el Dossier de cliente no reciben las claves internas.
-- RLS no se toca: las tres tablas siguen con RLS activada y sin políticas para anon/authenticated.

-- Nota (Mejora 6: permisos de rodaje, control económico y pack de producción) ------------------
-- NO requiere cambios de esquema (por eso no hay ningún `add column if not exists`: una columna nueva sin uso solo
-- añadiría riesgo al sincronizar contra la base real). Los datos nuevos viajan dentro de la columna jsonb existente
-- public.locations.extra -> 'gestion', que ya acepta cualquier clave, así que este script sigue siendo idempotente:
--   tramite  { organismo: ayuntamiento|comunidad|patrimonio|privado|otros,
--              estado: sin_iniciar|presentado|tasa_pagada|concedido, expediente, fechaLimite (YYYY-MM-DD) }   (interno)
--   costes   { tasas, fianza, extra, extraConcepto }   (interno; la tarifa base sigue en gestion.tarifaRodaje)
-- permisoEstado y permisoFecha se mantienen coherentes con el trámite para los consumidores existentes.
-- El Pack ZIP se genera en el navegador a partir de la lista blanca de cliente (Dossier) y de los datos que el usuario ya
-- puede ver (CSV); no se guarda nada nuevo en el servidor.
-- La privacidad se aplica en el servidor (lib/privacidad.ts y lib/presentacion-cliente.ts, listas blancas): invitados,
-- ?vista=cliente y el Dossier de cliente no reciben trámite, expediente, tarifas, tasas, fianzas ni presupuestos, y
-- lib/economia.ts impide que una copia recortada borre las claves económicas guardadas.
-- RLS no se toca: las tres tablas siguen con RLS activada y sin políticas para anon/authenticated.

-- Nota (Mejora 7: comparador, caché de campo e historial de ficha) -------------------------------
-- NO requiere cambios de esquema (ningún `add column`: el script sigue siendo idempotente y sin cambios destructivos).
--   historial  public.locations.extra -> 'gestion' -> 'historial': lista de como mucho 40 entradas
--              { t (ISO), tipo: estado|permiso|presupuesto|jornada|galeria, texto, autor, campo, antes, despues }   (interno)
-- Es INTERNO: lib/privacidad.ts y lib/presentacion-cliente.ts solo dejan pasar claves de una lista blanca y esta no está en
-- ella, así que invitados, ?vista=cliente y el Dossier de cliente no la reciben. Del expediente del permiso solo se anota que
-- cambió, nunca su número.
-- La caché de campo (fotos del proyecto activo) vive solo en el navegador (Cache API + una clave de localStorage con las URLs
-- públicas de las fotos y la fecha): no se guarda nada nuevo en el servidor ni ninguna clave o sesión.
-- RLS no se toca: las tres tablas siguen con RLS activada y sin políticas para anon/authenticated.

-- 5) Intentos de inicio de sesión fallidos (freno contra fuerza bruta, ver lib/limite-acceso.ts) ------
-- Las claves son huellas HMAC del correo y de la IP: no se guarda ninguno de los dos en claro.
-- Sin esta tabla la app sigue frenando los intentos, pero solo en la memoria de cada instancia del servidor.
create table if not exists public.intentos_acceso (
  clave           text primary key,
  fallos          integer     not null default 0,
  bloqueado_hasta timestamptz,
  ultimo          timestamptz not null default now()
);
alter table public.intentos_acceso enable row level security;
revoke all on public.intentos_acceso from anon, authenticated;

-- 6) Refresca la caché de esquema de PostgREST para que la API vea lo nuevo ----------------
notify pgrst, 'reload schema';
