-- Allow the store owner/admin to notify a member in the same store.
-- Permit a user to append their own owner-request audit event without a store_id.
begin;

drop policy if exists notifications_insert_store_admin on public.notifications;
create policy notifications_insert_store_admin on public.notifications
for insert to authenticated
with check (
  public.is_platform_admin()
  or exists (
    select 1 from public.store_members target
    where target.user_id=notifications.user_id and target.active is true
      and public.has_store_role(target.store_id,array['owner','admin'])
  )
  or exists (
    select 1 from public.stores s
    where s.editor_id=notifications.user_id
      and public.has_store_role(s.id_uuid,array['owner','admin'])
  )
);

drop policy if exists audit_log_insert_authorized on public.audit_log;
create policy audit_log_insert_authorized on public.audit_log
for insert to authenticated
with check (
  user_id=(select auth.uid())
  and (
    public.is_platform_admin()
    or (store_id is not null and public.has_store_role(store_id,array['owner','admin']))
    or (store_id is null and entity='owner_requests')
  )
);

grant insert on public.notifications to authenticated;

commit;
