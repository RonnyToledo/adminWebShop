-- The public user table contains email, role and premium entitlement fields.
-- Only self, same-store owners/admins and platform admins can read full user records.
-- Anonymous clients use a narrow public profile view for comment attribution.
begin;

create or replace view public.public_user_profiles
with (security_barrier=true)
as select id,name,image from public."user";
grant select on public.public_user_profiles to anon,authenticated;

revoke all on public."user" from anon;
grant select,insert,update,delete on public."user" to authenticated;

drop policy if exists "Enable read access for all users" on public."user";
drop policy if exists "Only admins can insert users" on public."user";
drop policy if exists "Only admins can update users" on public."user";
drop policy if exists "Only admins can delete users" on public."user";
drop policy if exists user_read_self on public."user";
drop policy if exists user_read_team_members on public."user";
drop policy if exists user_read_platform_admin on public."user";
drop policy if exists user_insert_platform_admin on public."user";
drop policy if exists user_update_platform_admin on public."user";
drop policy if exists user_delete_platform_admin on public."user";

create policy user_read_self on public."user" for select to authenticated
using (id=(select auth.uid()));
create policy user_read_team_members on public."user" for select to authenticated
using (exists(select 1 from public.store_members sm where sm.user_id="user".id
 and sm.active is true and public.has_store_role(sm.store_id,array['owner','admin'])));
create policy user_read_platform_admin on public."user" for select to authenticated
using (public.is_platform_admin());
create policy user_insert_platform_admin on public."user" for insert to authenticated
with check (public.is_platform_admin());
create policy user_update_platform_admin on public."user" for update to authenticated
using (public.is_platform_admin()) with check (public.is_platform_admin());
create policy user_delete_platform_admin on public."user" for delete to authenticated
using (public.is_platform_admin());

do $$
declare v_def text;
begin
 v_def:=pg_get_functiondef('public.get_store_shell(text)'::regprocedure);
 v_def:=replace(v_def,'LEFT JOIN public."user" u ON u.id=x.user_id',
   'LEFT JOIN public.public_user_profiles u ON u.id=x.user_id');
 execute v_def;
end;
$$;
commit;
