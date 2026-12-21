begin;

create or replace function public.import_catalog_products_guarded(
  _store_id uuid,
  _products jsonb
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if auth.uid() is null or _store_id is null or not (
    exists (
      select 1
      from public.store_members as membership
      where membership.store_id = _store_id
        and membership.user_id = auth.uid()
        and membership.active is true
        and membership.store_role in ('admin', 'editor')
    )
    or exists (
      select 1
      from public.stores as store
      where store.id_uuid = _store_id
        and store.editor_id = auth.uid()
    )
  ) then
    raise exception using
      errcode = '42501',
      message = 'No tienes permiso para importar en esta tienda';
  end if;

  if not public.store_has_feature(_store_id, 'bulk_product_import') then
    raise exception using
      errcode = '42501',
      message = 'La importación masiva requiere un plan Growth o superior';
  end if;

  return public.import_catalog_products(_store_id, _products);
end;
$function$;

-- Keep the legacy RPC permission during the rolling deployment. Revoke it
-- only after the API has been deployed to call this guarded wrapper.

revoke all on function public.import_catalog_products_guarded(uuid, jsonb)
  from public, anon;
grant execute on function public.import_catalog_products_guarded(uuid, jsonb)
  to authenticated;

commit;
