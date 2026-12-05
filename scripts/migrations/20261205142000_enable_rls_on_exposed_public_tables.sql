-- Enable row-level security for all previously unprotected public business tables.
-- Policies are scoped to public catalog reads, authenticated store roles, and private user data.
begin;

create or replace function public.is_platform_admin()
returns boolean language sql stable security definer
set search_path=pg_catalog,public,pg_temp
as $$ select exists(select 1 from public."user" u where u.id=(select auth.uid()) and u.role='admin'); $$;

create or replace function public.has_store_role(p_store_id uuid,p_roles text[])
returns boolean language sql stable security definer
set search_path=pg_catalog,public,pg_temp
as $$
 select exists(select 1 from public.stores s where s.id_uuid=p_store_id and s.editor_id=(select auth.uid()))
 or exists(select 1 from public.store_members sm where sm.store_id=p_store_id
   and sm.user_id=(select auth.uid()) and sm.active is true
   and sm.store_role=any(coalesce(p_roles,'{}'::text[])));
$$;

create or replace function public.is_public_store(p_store_id uuid)
returns boolean language sql stable security definer
set search_path=pg_catalog,public,pg_temp
as $$ select exists(select 1 from public.stores s where s.id_uuid=p_store_id and s.active is true
 and (s.plan_expires_at is null or s.plan_expires_at>now())); $$;

create or replace function public.is_public_product(p_product_id text)
returns boolean language sql stable security definer
set search_path=pg_catalog,public,pg_temp
as $$ select exists(select 1 from public.products p where p.product_id=p_product_id
 and p.visible is true and coalesce(p.for_sale,true)
 and (p.publish_at is null or p.publish_at<=now())
 and public.is_public_store(p.store_id)); $$;

revoke all on function public.is_platform_admin() from public,anon;
revoke all on function public.has_store_role(uuid,text[]) from public,anon;
revoke all on function public.is_public_store(uuid) from public;
revoke all on function public.is_public_product(text) from public;
grant execute on function public.is_platform_admin() to authenticated,service_role;
grant execute on function public.has_store_role(uuid,text[]) to authenticated,service_role;
grant execute on function public.is_public_store(uuid) to anon,authenticated,service_role;
grant execute on function public.is_public_product(text) to anon,authenticated,service_role;

alter table public.store_comments alter column user_id drop default;
alter table public.product_comments alter column user_id drop default;
alter table public.replies alter column user_id drop default;
alter table public.replies_coment alter column user_id drop default;

do $$
declare v_table text; v_policy record;
begin
 foreach v_table in array array[
  'audit_log','blogs','categories','countries','discount_codes','horarios','monedas',
  'notifications','product_combos','product_comments','product_variants','products',
  'quantity_discounts','regions','replies','replies_coment','stock_alerts',
  'store_comments','store_sales_daily','stores'
 ] loop
  for v_policy in select policyname from pg_policies
   where schemaname='public' and tablename=v_table
  loop
   execute format('drop policy %I on public.%I',v_policy.policyname,v_table);
  end loop;
  execute format('alter table public.%I enable row level security',v_table);
 end loop;
end;
$$;

create policy stores_public_read on public.stores for select to anon,authenticated
using (public.is_public_store(id_uuid));
create policy stores_members_read on public.stores for select to authenticated
using (public.has_store_role(id_uuid,array['owner','admin','editor','analyst','support']));
create policy stores_platform_read on public.stores for select to authenticated
using (public.is_platform_admin());
create policy stores_create_own on public.stores for insert to authenticated
with check (editor_id=(select auth.uid()));
create policy stores_update_own on public.stores for update to authenticated
using (public.has_store_role(id_uuid,array['owner','admin','editor']))
with check (public.has_store_role(id_uuid,array['owner','admin','editor']));
create policy stores_platform_delete on public.stores for delete to authenticated
using (public.is_platform_admin());

create policy products_public_read on public.products for select to anon,authenticated
using (public.is_public_product(product_id));
create policy products_members_read on public.products for select to authenticated
using (public.has_store_role(store_id,array['owner','admin','editor','analyst','support']));
create policy products_store_write on public.products for all to authenticated
using (public.has_store_role(store_id,array['owner','admin','editor']))
with check (public.has_store_role(store_id,array['owner','admin','editor']));

create policy categories_public_read on public.categories for select to anon,authenticated
using (public.is_public_store(store_id));
create policy categories_members_read on public.categories for select to authenticated
using (public.has_store_role(store_id,array['owner','admin','editor','analyst','support']));
create policy categories_store_write on public.categories for all to authenticated
using (public.has_store_role(store_id,array['owner','admin','editor']))
with check (public.has_store_role(store_id,array['owner','admin','editor']));

create policy variants_public_read on public.product_variants for select to anon,authenticated
using (public.is_public_product(product_id));
create policy variants_members_read on public.product_variants for select to authenticated
using (exists(select 1 from public.products p where p.product_id=product_variants.product_id
 and public.has_store_role(p.store_id,array['owner','admin','editor','analyst','support'])));
create policy variants_store_write on public.product_variants for all to authenticated
using (exists(select 1 from public.products p where p.product_id=product_variants.product_id
 and public.has_store_role(p.store_id,array['owner','admin','editor'])))
with check (exists(select 1 from public.products p where p.product_id=product_variants.product_id
 and public.has_store_role(p.store_id,array['owner','admin','editor'])));

create policy combos_public_read on public.product_combos for select to anon,authenticated
using (public.is_public_product(product_id) and public.is_public_product(related_id));
create policy combos_members_read on public.product_combos for select to authenticated
using (exists(select 1 from public.products p where p.product_id=product_combos.product_id
 and public.has_store_role(p.store_id,array['owner','admin','editor','analyst','support'])));
create policy combos_store_write on public.product_combos for all to authenticated
using (exists(select 1 from public.products p where p.product_id=product_combos.product_id
 and public.has_store_role(p.store_id,array['owner','admin','editor'])))
with check (exists(select 1 from public.products p where p.product_id=product_combos.product_id
 and public.has_store_role(p.store_id,array['owner','admin','editor'])));

create policy quantity_discounts_public_read on public.quantity_discounts for select to anon,authenticated
using (public.is_public_product(product_id));
create policy quantity_discounts_store_write on public.quantity_discounts for all to authenticated
using (exists(select 1 from public.products p where p.product_id=quantity_discounts.product_id
 and public.has_store_role(p.store_id,array['owner','admin','editor'])))
with check (exists(select 1 from public.products p where p.product_id=quantity_discounts.product_id
 and public.has_store_role(p.store_id,array['owner','admin','editor'])));

create policy blogs_public_read on public.blogs for select to anon,authenticated
using (published is true and (publish_at is null or publish_at<=now()) and public.is_public_store(ui_store));
create policy blogs_members_read on public.blogs for select to authenticated
using (public.has_store_role(ui_store,array['owner','admin','editor','analyst','support']));
create policy blogs_store_write on public.blogs for all to authenticated
using (public.has_store_role(ui_store,array['owner','admin','editor']))
with check (public.has_store_role(ui_store,array['owner','admin','editor']));

create policy hours_public_read on public.horarios for select to anon,authenticated
using (public.is_public_store(sitio_id));
create policy hours_members_read on public.horarios for select to authenticated
using (public.has_store_role(sitio_id,array['owner','admin','editor','analyst','support']));
create policy hours_store_write on public.horarios for all to authenticated
using (public.has_store_role(sitio_id,array['owner','admin','editor']))
with check (public.has_store_role(sitio_id,array['owner','admin','editor']));

create policy currencies_public_read on public.monedas for select to anon,authenticated
using (public.is_public_store(ui_store));
create policy currencies_members_read on public.monedas for select to authenticated
using (public.has_store_role(ui_store,array['owner','admin','editor','analyst','support']));
create policy currencies_store_write on public.monedas for all to authenticated
using (public.has_store_role(ui_store,array['owner','admin','editor']))
with check (public.has_store_role(ui_store,array['owner','admin','editor']));

create policy discounts_public_read on public.discount_codes for select to anon,authenticated
using ((expires_at is null or expires_at>=now()) and public.is_public_store(store_id));
create policy discounts_members_read on public.discount_codes for select to authenticated
using (public.has_store_role(store_id,array['owner','admin','editor']));
create policy discounts_store_write on public.discount_codes for all to authenticated
using (public.has_store_role(store_id,array['owner','admin']))
with check (public.has_store_role(store_id,array['owner','admin']));

create policy store_comments_public_read on public.store_comments for select to anon,authenticated
using (public.is_public_store(store_id));
create policy store_comments_public_insert on public.store_comments for insert to anon,authenticated
with check (public.is_public_store(store_id) and (user_id is null or user_id=(select auth.uid()))
 and rating between 1 and 5);
create policy store_comments_moderate on public.store_comments for all to authenticated
using (public.has_store_role(store_id,array['owner','admin','editor']))
with check (public.has_store_role(store_id,array['owner','admin','editor']));

create policy product_comments_public_read on public.product_comments for select to anon,authenticated
using (public.is_public_product(product_id));
create policy product_comments_public_insert on public.product_comments for insert to anon,authenticated
with check (public.is_public_product(product_id) and (user_id is null or user_id=(select auth.uid()))
 and rating between 1 and 5);
create policy product_comments_moderate on public.product_comments for all to authenticated
using (exists(select 1 from public.products p where p.product_id=product_comments.product_id
 and public.has_store_role(p.store_id,array['owner','admin','editor'])))
with check (exists(select 1 from public.products p where p.product_id=product_comments.product_id
 and public.has_store_role(p.store_id,array['owner','admin','editor'])));

create policy replies_public_read on public.replies for select to anon,authenticated
using (exists(select 1 from public.product_comments c where c.id=replies.id_comment
 and public.is_public_product(c.product_id)));
create policy replies_public_insert on public.replies for insert to anon,authenticated
with check ((user_id is null or user_id=(select auth.uid())) and exists(
 select 1 from public.product_comments c where c.id=replies.id_comment
 and public.is_public_product(c.product_id)));
create policy replies_store_moderate on public.replies for all to authenticated
using (exists(select 1 from public.product_comments c join public.products p on p.product_id=c.product_id
 where c.id=replies.id_comment and public.has_store_role(p.store_id,array['owner','admin','editor'])))
with check (exists(select 1 from public.product_comments c join public.products p on p.product_id=c.product_id
 where c.id=replies.id_comment and public.has_store_role(p.store_id,array['owner','admin','editor'])));

create policy store_replies_public_read on public.replies_coment for select to anon,authenticated
using (exists(select 1 from public.store_comments c where c.id=replies_coment.id_comment
 and public.is_public_store(c.store_id)));
create policy store_replies_public_insert on public.replies_coment for insert to anon,authenticated
with check ((user_id is null or user_id=(select auth.uid())) and exists(
 select 1 from public.store_comments c where c.id=replies_coment.id_comment
 and public.is_public_store(c.store_id)));
create policy store_replies_moderate on public.replies_coment for all to authenticated
using (exists(select 1 from public.store_comments c where c.id=replies_coment.id_comment
 and public.has_store_role(c.store_id,array['owner','admin','editor'])))
with check (exists(select 1 from public.store_comments c where c.id=replies_coment.id_comment
 and public.has_store_role(c.store_id,array['owner','admin','editor'])));

create policy notifications_read_own on public.notifications for select to authenticated
using (user_id=(select auth.uid()) or public.is_platform_admin());
create policy notifications_update_own on public.notifications for update to authenticated
using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));

create policy stock_alerts_read_own_or_store on public.stock_alerts for select to authenticated
using (user_id=(select auth.uid()) or exists(select 1 from public.products p
 where p.product_id=stock_alerts.product_id
 and public.has_store_role(p.store_id,array['owner','admin','editor','analyst','support'])));
create policy stock_alerts_insert_own on public.stock_alerts for insert to authenticated
with check (user_id=(select auth.uid()) and public.is_public_product(product_id));
create policy stock_alerts_delete_own_or_store on public.stock_alerts for delete to authenticated
using (user_id=(select auth.uid()) or exists(select 1 from public.products p
 where p.product_id=stock_alerts.product_id and public.has_store_role(p.store_id,array['owner','admin'])));

create policy audit_log_read_authorized on public.audit_log for select to authenticated
using (public.is_platform_admin() or (store_id is not null and public.has_store_role(store_id,array['owner','admin','analyst'])));
create policy audit_log_insert_authorized on public.audit_log for insert to authenticated
with check (user_id=(select auth.uid()) and
 (public.is_platform_admin() or (store_id is not null and public.has_store_role(store_id,array['owner','admin']))
  or (store_id is null and entity='owner_requests')));

create policy store_sales_read_authorized on public.store_sales_daily for select to authenticated
using (public.has_store_role(store_uuid,array['owner','admin','analyst']));
create policy countries_public_read on public.countries for select to anon,authenticated using (true);
create policy regions_public_read on public.regions for select to anon,authenticated using (active is true);

revoke all on public.audit_log,public.blogs,public.categories,public.countries,public.discount_codes,
 public.horarios,public.monedas,public.notifications,public.product_combos,public.product_comments,
 public.product_variants,public.products,public.quantity_discounts,public.regions,public.replies,
 public.replies_coment,public.stock_alerts,public.store_comments,public.store_sales_daily,public.stores
from anon,authenticated;

grant select on public.stores,public.products,public.categories,public.product_variants,
 public.product_combos,public.quantity_discounts,public.blogs,public.horarios,public.monedas,
 public.discount_codes,public.store_comments,public.product_comments,public.replies,
 public.replies_coment,public.countries,public.regions to anon,authenticated;
grant insert on public.store_comments,public.product_comments,public.replies,public.replies_coment to anon,authenticated;
grant insert,update on public.stores to authenticated;
grant insert,update,delete on public.products,public.categories,public.product_variants,
 public.product_combos,public.quantity_discounts,public.blogs,public.horarios,public.monedas,
 public.discount_codes to authenticated;
grant update,delete on public.store_comments,public.product_comments,public.replies,public.replies_coment to authenticated;
grant select,update,insert on public.notifications to authenticated;
grant select,insert on public.audit_log to authenticated;
grant select,insert,delete on public.stock_alerts to authenticated;
grant select on public.store_sales_daily to anon,authenticated;
grant all on public.audit_log,public.blogs,public.categories,public.countries,public.discount_codes,
 public.horarios,public.monedas,public.notifications,public.product_combos,public.product_comments,
 public.product_variants,public.products,public.quantity_discounts,public.regions,public.replies,
 public.replies_coment,public.stock_alerts,public.store_comments,public.store_sales_daily,public.stores
to service_role;

commit;
