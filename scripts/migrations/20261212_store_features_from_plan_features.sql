-- Align store-level feature checks with normalized public.plan_features.
-- Keep store preference flags separate from plan entitlements.
-- This migration is intentionally not applied by the agent.

create or replace function public.guard_store_security_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  has_reserved_trial boolean := false;
begin
  if public.is_platform_admin() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new."Editor" is distinct from (select auth.uid()) then
      raise exception 'A store must be created for the authenticated owner';
    end if;

    if new.plan = 'trial' then
      select exists (
        select 1
        from public.store_trial_claims as claim
        where claim.owner_user_id = new."Editor"
          and claim.store_id is null
      )
      into has_reserved_trial;
    end if;

    if (
      new.plan_vence is not null and not has_reserved_trial
    )
      or new.verified is true
      or (
        new.plan is not null
        and not exists (
          select 1
          from public.plan_config as config
          where config.id = new.plan
            and coalesce(config.precio_mensual, 0) <= 0
        )
      )
    then
      raise exception 'Only a platform administrator or an eligible trial request may grant a plan';
    end if;
  else
    if new.plan is distinct from old.plan
      or new.plan_vence is distinct from old.plan_vence
    then
      raise exception 'Only a platform administrator may change a store plan';
    end if;

    if new.verified is distinct from old.verified
      or new.verification_score is distinct from old.verification_score
      or new.verified_at is distinct from old.verified_at
      or new.verification_notice_key is distinct from old.verification_notice_key
      or new.verification_notified_at is distinct from old.verification_notified_at
    then
      raise exception 'Only a platform administrator may change store verification';
    end if;

    if new."Editor" is distinct from old."Editor"
      and old."Editor" is distinct from (select auth.uid())
    then
      raise exception 'Only the current store owner may transfer ownership';
    end if;
  end if;

  if tg_op = 'INSERT'
    or new.marketing is distinct from old.marketing
    or new.stocks is distinct from old.stocks
    or new.domicilio is distinct from old.domicilio
    or new.carrito is distinct from old.carrito
  then
    if new.plan is not null then
      if (
          new.marketing is true
          and not exists (
            select 1
            from public.plan_features as feature
            where feature.plan_id = new.plan
              and feature.feature_key = 'promotions'
              and feature.enabled is true
          )
        )
        or (
          new.stocks is true
          and not exists (
            select 1
            from public.plan_features as feature
            where feature.plan_id = new.plan
              and feature.feature_key = 'inventory'
              and feature.enabled is true
          )
        )
        or (
          new.domicilio is true
          and not exists (
            select 1
            from public.plan_features as feature
            where feature.plan_id = new.plan
              and feature.feature_key = 'delivery'
              and feature.enabled is true
          )
        )
        or (
          new.carrito is true
          and not exists (
            select 1
            from public.plan_features as feature
            where feature.plan_id = new.plan
              and feature.feature_key = 'cart'
              and feature.enabled is true
          )
        )
      then
        raise exception 'Store features must be included in the assigned plan';
      end if;
    elsif coalesce(new.marketing, false)
      or coalesce(new.stocks, false)
      or coalesce(new.domicilio, false)
      or coalesce(new.carrito, false)
    then
      raise exception 'Store features require a configured plan';
    end if;
  end if;

  return new;
end;
$function$;
