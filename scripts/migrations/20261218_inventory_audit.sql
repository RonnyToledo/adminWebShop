begin;

create schema if not exists private;

-- Auditoría física de inventario. No sustituye el stock ni el descuento por
-- compras: registra movimientos y aplica únicamente la diferencia conciliada.

create table if not exists public.inventory_audits (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id_uuid) on delete cascade,
  status text not null default 'in_progress'
    check (status in ('in_progress', 'completed', 'cancelled')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  notes text
);

create index if not exists inventory_audits_store_created_idx
  on public.inventory_audits (store_id, created_at desc);

create unique index if not exists inventory_audits_one_open_per_store_idx
  on public.inventory_audits (store_id)
  where status = 'in_progress';

create table if not exists public.inventory_audit_items (
  id uuid primary key default gen_random_uuid(),
  audit_id uuid not null references public.inventory_audits(id) on delete cascade,
  store_id uuid not null references public.stores(id_uuid) on delete cascade,
  product_id text not null,
  variant_id text not null,
  product_title text not null,
  variant_label text not null default 'Variante principal',
  initial_stock numeric not null default 0,
  counted_stock integer,
  counted_at timestamptz,
  expected_stock_at_count numeric,
  difference_at_count numeric,
  applied_delta numeric,
  variant_missing boolean not null default false,
  created_at timestamptz not null default now(),
  unique (audit_id, variant_id)
);

create index if not exists inventory_audit_items_audit_idx
  on public.inventory_audit_items (audit_id, product_title);

create table if not exists public.inventory_stock_movements (
  id bigint generated always as identity primary key,
  store_id uuid not null references public.stores(id_uuid) on delete cascade,
  product_id text not null,
  variant_id text not null,
  previous_stock numeric not null,
  new_stock numeric not null,
  delta numeric not null,
  source text not null default 'stock_update',
  actor_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default clock_timestamp()
);

create index if not exists inventory_stock_movements_variant_time_idx
  on public.inventory_stock_movements (store_id, variant_id, created_at);

create table if not exists public.inventory_adjustments (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id_uuid) on delete cascade,
  audit_id uuid not null references public.inventory_audits(id) on delete cascade,
  audit_item_id uuid not null references public.inventory_audit_items(id) on delete cascade,
  product_id text not null,
  variant_id text not null,
  previous_stock numeric not null,
  new_stock numeric not null,
  delta numeric not null,
  reason text not null default 'Conciliación de auditoría física',
  actor_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists inventory_adjustments_store_created_idx
  on public.inventory_adjustments (store_id, created_at desc);

-- Propiedad y permisos por tienda. No se usa el rol global del usuario.
create or replace function public.inventory_can_manage_store(p_store_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.stores as store
    where store.id_uuid = p_store_id
      and store.editor_id = (select auth.uid())
  )
  or exists (
    select 1
    from public.store_members as member
    where member.store_id = p_store_id
      and member.user_id = (select auth.uid())
      and member.active is true
      and member.store_role in ('owner', 'admin', 'editor')
  );
$function$;

create or replace function private.inventory_store_has_feature(p_store_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select coalesce((
    select feature.enabled
    from public.stores as store
    left join lateral (
      select subscription.plan_id
      from public.store_subscriptions as subscription
      where subscription.store_id = store.id_uuid
        and subscription.status in ('active', 'trial')
        and subscription.starts_at <= now()
        and (subscription.expires_at is null or subscription.expires_at > now())
      order by subscription.created_at desc
      limit 1
    ) as active_subscription on true
    join public.plan_features as feature
      on feature.plan_id = coalesce(
        active_subscription.plan_id,
        case
          when exists (
            select 1
            from public.store_subscriptions as history
            where history.store_id = store.id_uuid
          ) then null
          else store.plan_id
        end
      )
     and feature.feature_key = 'inventory'
    where store.id_uuid = p_store_id
      and store.stock_enabled is true
      and (
        active_subscription.plan_id is not null
        or not exists (
          select 1
          from public.store_subscriptions as history
          where history.store_id = store.id_uuid
        )
      )
      and (
        active_subscription.plan_id is not null
        or store.plan_expires_at is null
        or store.plan_expires_at > now()
      )
    limit 1
  ), false);
$function$;

create or replace function public.inventory_store_has_feature(p_store_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select private.inventory_store_has_feature(p_store_id);
$function$;

-- Captura toda modificación real de stock en la tabla canónica, incluidas
-- ventas, cancelaciones, edición de producto y ajustes administrativos.
create or replace function private.capture_inventory_stock_movement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_store_id uuid;
begin
  if new.stock is not distinct from old.stock then
    return new;
  end if;

  select product.store_id
    into v_store_id
  from public.products as product
  where product.product_id::text = new.product_id::text
  limit 1;

  if v_store_id is not null then
    insert into public.inventory_stock_movements (
      store_id,
      product_id,
      variant_id,
      previous_stock,
      new_stock,
      delta,
      source,
      actor_id
    )
    values (
      v_store_id,
      new.product_id::text,
      new.id::text,
      coalesce(old.stock, 0),
      coalesce(new.stock, 0),
      coalesce(new.stock, 0) - coalesce(old.stock, 0),
      coalesce(
        nullif(current_setting('app.inventory_movement_source', true), ''),
        'stock_update'
      ),
      (select auth.uid())
    );
  end if;

  return new;
end;
$function$;

drop trigger if exists capture_inventory_stock_movement
  on public.product_variants;
create trigger capture_inventory_stock_movement
after update of stock on public.product_variants
for each row
execute function private.capture_inventory_stock_movement();

create or replace function public.create_inventory_audit(p_store_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_audit_id uuid;
  v_count integer;
begin
  if (select auth.uid()) is null
    or not public.inventory_can_manage_store(p_store_id)
  then
    raise exception 'No tienes permiso para auditar esta tienda'
      using errcode = '42501';
  end if;

  if not private.inventory_store_has_feature(p_store_id) then
    raise exception 'La tienda no tiene inventario habilitado en su plan'
      using errcode = '42501';
  end if;

  insert into public.inventory_audits (store_id, created_by)
  values (p_store_id, (select auth.uid()))
  returning id into v_audit_id;

  -- Bloquear las variantes durante la fotografía inicial. El reloj de inicio
  -- se fija después del snapshot; cualquier venta posterior queda registrada.
  perform variant.id
  from public.product_variants as variant
  join public.products as product
    on product.product_id::text = variant.product_id::text
  where product.store_id = p_store_id
  order by variant.id
  for update of variant;

  insert into public.inventory_audit_items (
    audit_id,
    store_id,
    product_id,
    variant_id,
    product_title,
    variant_label,
    initial_stock
  )
  select
    v_audit_id,
    p_store_id,
    product.product_id::text,
    variant.id::text,
    coalesce(nullif(product.title, ''), 'Producto'),
    coalesce(nullif(variant.label, ''), 'Variante principal'),
    coalesce(variant.stock, 0)
  from public.product_variants as variant
  join public.products as product
    on product.product_id::text = variant.product_id::text
  where product.store_id = p_store_id;

  get diagnostics v_count = row_count;
  if v_count = 0 then
    delete from public.inventory_audits where id = v_audit_id;
    raise exception 'No hay variantes con inventario para auditar'
      using errcode = '22023';
  end if;

  update public.inventory_audits
  set started_at = clock_timestamp()
  where id = v_audit_id;

  return v_audit_id;
end;
$function$;

create or replace function public.set_inventory_audit_count(
  p_audit_id uuid,
  p_item_id uuid,
  p_counted_stock integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_store_id uuid;
  v_status text;
begin
  if p_counted_stock is null or p_counted_stock < 0 then
    raise exception 'El conteo debe ser un entero igual o mayor que cero'
      using errcode = '22023';
  end if;

  select audit.store_id, audit.status
    into v_store_id, v_status
  from public.inventory_audits as audit
  where audit.id = p_audit_id
  for update;

  if v_store_id is null
    or not public.inventory_can_manage_store(v_store_id)
  then
    raise exception 'No tienes permiso para modificar esta auditoría'
      using errcode = '42501';
  end if;

  if not private.inventory_store_has_feature(v_store_id) then
    raise exception 'La función de inventario no está habilitada'
      using errcode = '42501';
  end if;

  if v_status <> 'in_progress' then
    raise exception 'La auditoría ya no admite cambios'
      using errcode = '22023';
  end if;

  update public.inventory_audit_items
  set counted_stock = p_counted_stock,
      counted_at = clock_timestamp()
  where id = p_item_id
    and audit_id = p_audit_id
    and store_id = v_store_id;

  if not found then
    raise exception 'El artículo no pertenece a esta auditoría'
      using errcode = '22023';
  end if;
end;
$function$;

create or replace function public.complete_inventory_audit(p_audit_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_audit public.inventory_audits%rowtype;
  v_item public.inventory_audit_items%rowtype;
  v_current_stock numeric;
  v_expected_at_count numeric;
  v_delta_at_count numeric;
  v_applied_delta numeric;
  v_new_stock numeric;
  v_adjusted integer := 0;
  v_unchanged integer := 0;
  v_removed integer := 0;
begin
  select *
    into v_audit
  from public.inventory_audits
  where id = p_audit_id
  for update;

  if v_audit.id is null
    or not public.inventory_can_manage_store(v_audit.store_id)
  then
    raise exception 'No tienes permiso para cerrar esta auditoría'
      using errcode = '42501';
  end if;

  if not private.inventory_store_has_feature(v_audit.store_id) then
    raise exception 'La función de inventario no está habilitada'
      using errcode = '42501';
  end if;

  if v_audit.status <> 'in_progress' then
    raise exception 'La auditoría ya fue cerrada'
      using errcode = '22023';
  end if;

  if exists (
    select 1
    from public.inventory_audit_items as item
    where item.audit_id = p_audit_id
      and item.counted_stock is null
  ) then
    raise exception 'Completa el conteo de todos los artículos antes de conciliar'
      using errcode = '22023';
  end if;

  perform set_config('app.inventory_movement_source', 'inventory_audit', true);

  for v_item in
    select *
    from public.inventory_audit_items
    where audit_id = p_audit_id
    order by variant_id
    for update
  loop
    select variant.stock
      into v_current_stock
    from public.product_variants as variant
    where variant.id::text = v_item.variant_id
      and variant.product_id::text = v_item.product_id
    for update;

    if not found then
      -- La variante pudo eliminarse mientras se contaba. Se conserva el
      -- rastro histórico y se cierra sin intentar ajustar una fila inexistente.
      update public.inventory_audit_items
      set variant_missing = true,
          expected_stock_at_count = null,
          difference_at_count = null,
          applied_delta = 0
      where id = v_item.id;
      v_removed := v_removed + 1;
      continue;
    end if;

    select
      v_item.initial_stock + coalesce(sum(movement.delta), 0)
      into v_expected_at_count
    from public.inventory_stock_movements as movement
    where movement.store_id = v_audit.store_id
      and movement.variant_id = v_item.variant_id
      and movement.created_at > v_audit.started_at
      and movement.created_at <= v_item.counted_at;

    v_delta_at_count := v_item.counted_stock - coalesce(v_expected_at_count, v_item.initial_stock);
    v_new_stock := greatest(0, coalesce(v_current_stock, 0) + v_delta_at_count);
    v_applied_delta := v_new_stock - coalesce(v_current_stock, 0);

    if v_applied_delta <> 0 then
      update public.product_variants
      set stock = v_new_stock,
          updated_at = now()
      where id::text = v_item.variant_id
        and product_id::text = v_item.product_id;

      insert into public.inventory_adjustments (
        store_id,
        audit_id,
        audit_item_id,
        product_id,
        variant_id,
        previous_stock,
        new_stock,
        delta,
        actor_id
      )
      values (
        v_audit.store_id,
        p_audit_id,
        v_item.id,
        v_item.product_id,
        v_item.variant_id,
        coalesce(v_current_stock, 0),
        v_new_stock,
        v_applied_delta,
        (select auth.uid())
      );

      v_adjusted := v_adjusted + 1;
    else
      v_unchanged := v_unchanged + 1;
    end if;

    update public.inventory_audit_items
    set expected_stock_at_count = coalesce(v_expected_at_count, v_item.initial_stock),
        difference_at_count = v_delta_at_count,
        applied_delta = v_applied_delta
    where id = v_item.id;
  end loop;

  update public.inventory_audits
  set status = 'completed',
      completed_at = now()
  where id = p_audit_id;

  return jsonb_build_object(
    'audit_id', p_audit_id,
    'adjusted_variants', v_adjusted,
    'unchanged_variants', v_unchanged,
    'removed_variants', v_removed,
    'status', 'completed'
  );
end;
$function$;

alter table public.inventory_audits enable row level security;
alter table public.inventory_audit_items enable row level security;
alter table public.inventory_stock_movements enable row level security;
alter table public.inventory_adjustments enable row level security;

drop policy if exists inventory_audits_read_store on public.inventory_audits;
create policy inventory_audits_read_store
  on public.inventory_audits
  for select
  to authenticated
  using (public.inventory_can_manage_store(store_id));

drop policy if exists inventory_audit_items_read_store on public.inventory_audit_items;
create policy inventory_audit_items_read_store
  on public.inventory_audit_items
  for select
  to authenticated
  using (public.inventory_can_manage_store(store_id));

drop policy if exists inventory_stock_movements_read_store on public.inventory_stock_movements;
create policy inventory_stock_movements_read_store
  on public.inventory_stock_movements
  for select
  to authenticated
  using (public.inventory_can_manage_store(store_id));

drop policy if exists inventory_adjustments_read_store on public.inventory_adjustments;
create policy inventory_adjustments_read_store
  on public.inventory_adjustments
  for select
  to authenticated
  using (public.inventory_can_manage_store(store_id));

revoke all on table public.inventory_audits,
  public.inventory_audit_items,
  public.inventory_stock_movements,
  public.inventory_adjustments
from anon, authenticated;

grant select on table public.inventory_audits,
  public.inventory_audit_items,
  public.inventory_stock_movements,
  public.inventory_adjustments
to authenticated;

revoke all on function private.inventory_store_has_feature(uuid)
  from public, anon, authenticated;
revoke all on function private.capture_inventory_stock_movement()
  from public, anon, authenticated;
revoke all on function public.inventory_can_manage_store(uuid)
  from public, anon;
revoke all on function public.inventory_store_has_feature(uuid)
  from public, anon;
revoke all on function public.create_inventory_audit(uuid)
  from public, anon;
revoke all on function public.set_inventory_audit_count(uuid, uuid, integer)
  from public, anon;
revoke all on function public.complete_inventory_audit(uuid)
  from public, anon;

grant execute on function public.inventory_can_manage_store(uuid) to authenticated;
grant execute on function public.inventory_store_has_feature(uuid) to authenticated;
grant execute on function public.create_inventory_audit(uuid) to authenticated;
grant execute on function public.set_inventory_audit_count(uuid, uuid, integer) to authenticated;
grant execute on function public.complete_inventory_audit(uuid) to authenticated;

commit;
