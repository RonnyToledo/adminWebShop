begin;

insert into public.plan_feature_catalog (
  feature_key, label, description, group_key, group_label,
  group_order, sort_order, show_level, is_public
)
values (
  'inventory_audit',
  'Auditoría física de inventario',
  'Permite realizar conteos físicos y conciliar existencias con los movimientos posteriores.',
  'delivery',
  'Entrega e inventario',
  4,
  6,
  false,
  true
)
on conflict (feature_key) do update
set label = excluded.label,
    description = excluded.description,
    group_key = excluded.group_key,
    group_label = excluded.group_label,
    group_order = excluded.group_order,
    sort_order = excluded.sort_order,
    show_level = excluded.show_level,
    is_public = excluded.is_public,
    updated_at = now();

insert into public.plan_features (plan_id, feature_key, enabled, level, description)
select plans.plan_id, 'inventory_audit', plans.plan_id = 'business', null,
       'Auditoría física de inventario disponible únicamente en Business.'
from (select distinct plan_id from public.plan_features) as plans
on conflict (plan_id, feature_key) do update
set enabled = excluded.enabled,
    level = excluded.level,
    description = excluded.description;

create or replace function private.inventory_store_has_feature(p_store_id uuid)
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
  select coalesce(
    public.store_has_feature(p_store_id, 'inventory_audit')
    and exists (
      select 1
      from public.stores as store
      where store.id_uuid = p_store_id
        and store.stock_enabled is true
    ),
    false
  );
$function$;

drop policy if exists inventory_audits_read_store on public.inventory_audits;
create policy inventory_audits_read_store
on public.inventory_audits
for select
to authenticated
using (
  public.inventory_can_manage_store(store_id)
  and private.inventory_store_has_feature(store_id)
);

drop policy if exists inventory_audit_items_read_store on public.inventory_audit_items;
create policy inventory_audit_items_read_store
on public.inventory_audit_items
for select
to authenticated
using (
  public.inventory_can_manage_store(store_id)
  and private.inventory_store_has_feature(store_id)
);

drop policy if exists inventory_stock_movements_read_store on public.inventory_stock_movements;
create policy inventory_stock_movements_read_store
on public.inventory_stock_movements
for select
to authenticated
using (
  public.inventory_can_manage_store(store_id)
  and private.inventory_store_has_feature(store_id)
);

drop policy if exists inventory_adjustments_read_store on public.inventory_adjustments;
create policy inventory_adjustments_read_store
on public.inventory_adjustments
for select
to authenticated
using (
  public.inventory_can_manage_store(store_id)
  and private.inventory_store_has_feature(store_id)
);

commit;
