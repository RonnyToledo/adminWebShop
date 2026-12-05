-- Platform administrators must be able to inspect all stores, including expired and inactive ones.
-- The plan management API reads through the security-invoker plan_status view.
drop policy if exists stores_platform_read on public.stores;
create policy stores_platform_read on public.stores
for select to authenticated
using (public.is_platform_admin());
