begin;

-- Las políticas ALL son la barrera de escritura real; se sustituyen en vez
-- de añadir políticas permisivas que PostgreSQL combinaría mediante OR.

drop policy if exists blogs_store_write on public.blogs;
create policy blogs_store_write
on public.blogs
for all
to authenticated
using (
  public.has_store_role(ui_store, array['owner','admin','editor'])
  and public.store_has_feature(ui_store, 'blog')
)
with check (
  public.has_store_role(ui_store, array['owner','admin','editor'])
  and public.store_has_feature(ui_store, 'blog')
);

drop policy if exists "Store editors manage events" on public.events;
create policy "Store editors manage events"
on public.events
for all
to authenticated
using (
  public.has_store_role(store_id, array['owner','admin','editor'])
  and public.store_has_feature(store_id, 'events')
)
with check (
  public.has_store_role(store_id, array['owner','admin','editor'])
  and public.store_has_feature(store_id, 'events')
);

drop policy if exists discounts_store_write on public.discount_codes;
create policy discounts_store_write
on public.discount_codes
for all
to authenticated
using (
  public.has_store_role(store_id, array['owner','admin'])
  and public.store_has_feature(store_id, 'discount_codes')
)
with check (
  public.has_store_role(store_id, array['owner','admin'])
  and public.store_has_feature(store_id, 'discount_codes')
);

commit;
