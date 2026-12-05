-- Allow the store owner/admin to notify a member in the same store.
-- Permit a user to append their own owner-request audit event without a store_id.
begin;

create or replace function public.can_notify_user(p_target_user_id uuid)
returns boolean
language sql stable security definer
set search_path=pg_catalog,public,pg_temp
as $$
 select public.is_platform_admin()
 or exists(select 1 from public.store_members target
   where target.user_id=p_target_user_id and target.active is true
     and public.has_store_role(target.store_id,array['owner','admin']))
 or exists(select 1 from public.team_invites ti
   join public."user" u on lower(u.email)=lower(ti.email)
   where u.id=p_target_user_id and ti.status='pending'
     and public.has_store_role(ti.store_id,array['owner','admin']));
$$;
revoke all on function public.can_notify_user(uuid) from public,anon;
grant execute on function public.can_notify_user(uuid) to authenticated,service_role;

drop policy if exists notifications_insert_store_admin on public.notifications;
create policy notifications_insert_store_admin on public.notifications
for insert to authenticated
with check (public.can_notify_user(user_id));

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
