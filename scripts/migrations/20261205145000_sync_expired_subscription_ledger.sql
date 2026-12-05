-- Keep the subscription ledger status aligned with store expiration processing.
create or replace function public.deactivate_expired_sites()
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  update public.stores
  set active=false
  where plan_expires_at is not null
    and plan_expires_at<now()
    and active=true;

  update public.store_subscriptions
  set status='expired',updated_at=now()
  where expires_at is not null
    and expires_at<now()
    and status in ('active','trial');
end;
$$;
