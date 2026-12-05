-- Preserve legacy stores with no recorded expiry without inventing a renewal date.
-- A future store.created_at value is not a trustworthy subscription start date.
update public.store_subscriptions
set metadata=metadata || jsonb_build_object(
  'grandfathered_no_expiry',true,
  'expiry_policy','preserve_existing_entitlement'
)
where expires_at is null and legacy_plan_id is not null;

update public.store_subscriptions
set starts_at=now(),
    metadata=metadata || jsonb_build_object(
      'legacy_created_at_future',true,
      'starts_at','migration_snapshot'
    )
where starts_at>now();
