-- Módulo de eventos de tienda (crear + planificar).
--
-- La tabla public.events ya existía como adelanto del módulo, con estas
-- columnas: id, store_id, title, slug, description, cover_image, location,
-- event_url, starts_at, ends_at, status, created_at y updated_at.
-- Esta migración la deja lista para producción de forma idempotente:
--   * crea la tabla si falta (entornos nuevos),
--   * añade las columnas que falten,
--   * crea los índices de lectura por tienda y fecha,
--   * habilita RLS y reemplaza las políticas por las del módulo,
--   * ajusta grants y mantiene updated_at al día.
--
-- No toca la tabla heredada "Events" (pedidos).

begin;

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id_uuid) on delete cascade,
  title text not null check (length(btrim(title)) > 0),
  slug text not null check (length(btrim(slug)) > 0),
  description text,
  cover_image text,
  location text,
  event_url text,
  starts_at timestamptz not null,
  ends_at timestamptz,
  status text not null default 'draft'
    check (status in ('draft', 'published', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Compatibilidad con la tabla ya creada.
alter table public.events add column if not exists description text;
alter table public.events add column if not exists cover_image text;
alter table public.events add column if not exists location text;
alter table public.events add column if not exists event_url text;
alter table public.events add column if not exists ends_at timestamptz;
alter table public.events add column if not exists status text
  not null default 'draft';
alter table public.events add column if not exists created_at timestamptz
  not null default now();
alter table public.events add column if not exists updated_at timestamptz
  not null default now();

create index if not exists events_store_starts_idx
  on public.events (store_id, starts_at);
create index if not exists events_store_status_starts_idx
  on public.events (store_id, status, starts_at);
create index if not exists events_store_slug_idx
  on public.events (store_id, slug);

-- Mantener updated_at sin depender del cliente.
create or replace function public.events_touch_updated_at()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

revoke all on function public.events_touch_updated_at()
  from public, anon, authenticated;

drop trigger if exists events_touch_updated_at on public.events;
create trigger events_touch_updated_at
  before update on public.events
  for each row execute function public.events_touch_updated_at();

-- RLS: se reemplazan todas las políticas existentes de events para que la
-- lectura pública no dependa de funciones solo disponibles para authenticated.
alter table public.events enable row level security;

do $$
declare
  policy_row record;
begin
  for policy_row in
    select policyname
    from pg_policies
    where schemaname = 'public'
      and tablename = 'events'
  loop
    execute format(
      'drop policy %I on public.events',
      policy_row.policyname
    );
  end loop;
end;
$$;

create policy "Public can read published events"
  on public.events for select to anon, authenticated
  using (
    status = 'published'
    and public.is_public_store(store_id)
  );

create policy "Store members read events"
  on public.events for select to authenticated
  using (public.has_store_role(
    store_id,
    array['owner', 'admin', 'editor', 'analyst', 'support']::text[]
  ));

create policy "Store editors manage events"
  on public.events for all to authenticated
  using (public.has_store_role(
    store_id,
    array['owner', 'admin', 'editor']::text[]
  ))
  with check (public.has_store_role(
    store_id,
    array['owner', 'admin', 'editor']::text[]
  ));

revoke all on public.events from anon, authenticated;
grant select on public.events to anon, authenticated;
grant insert, update, delete on public.events to authenticated;

commit;

-- Verificación sugerida (ejecutar por separado, solo lectura):
--
-- select column_name, data_type, is_nullable, column_default
-- from information_schema.columns
-- where table_schema = 'public' and table_name = 'events'
-- order by ordinal_position;
--
-- select indexname, indexdef
-- from pg_indexes
-- where schemaname = 'public' and tablename = 'events'
-- order by indexname;
--
-- select policyname, cmd, roles, qual, with_check
-- from pg_policies
-- where schemaname = 'public' and tablename = 'events'
-- order by policyname;
