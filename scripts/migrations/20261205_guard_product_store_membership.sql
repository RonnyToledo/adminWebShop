begin;

create or replace function public.enforce_product_store_membership()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if (select auth.role()) = 'service_role' then
    return new;
  end if;

  if (select auth.uid()) is null
    or new.store_id is null
    or not (
      exists (
        select 1
        from public.store_members as membership
        where membership.store_id = new.store_id
          and membership.user_id = (select auth.uid())
          and membership.active is true
          and membership.store_role in ('owner', 'admin', 'editor')
      )
      or exists (
        select 1
        from public.stores as store
        where store.id_uuid = new.store_id
          and store.editor_id = (select auth.uid())
      )
    )
  then
    raise exception using
      errcode = '42501',
      message = 'No tienes permiso para crear productos en esta tienda';
  end if;

  return new;
end;
$function$;

revoke all on function public.enforce_product_store_membership()
  from public, anon, authenticated;

drop trigger if exists enforce_product_store_membership
  on public.products;
create trigger enforce_product_store_membership
before insert or update of store_id on public.products
for each row
execute function public.enforce_product_store_membership();

commit;
