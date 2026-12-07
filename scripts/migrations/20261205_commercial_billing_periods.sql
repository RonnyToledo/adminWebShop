begin;

alter table public.owner_requests
  add column if not exists requested_plan text,
  add column if not exists requested_billing_period text;

alter table public.plan_prices enable row level security;
alter table public.store_subscriptions enable row level security;
alter table public.platform_pricing_settings enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'plan_prices'
      and policyname = 'plan_prices_public_read_active_usd'
  ) then
    execute $policy$
      create policy plan_prices_public_read_active_usd
      on public.plan_prices
      for select
      to anon, authenticated
      using (is_active and currency_code = 'USD')
    $policy$;
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'store_subscriptions'
      and policyname = 'store_subscriptions_read_member_or_admin'
  ) then
    execute $policy$
      create policy store_subscriptions_read_member_or_admin
      on public.store_subscriptions
      for select
      to authenticated
      using (
        exists (
          select 1
          from public.store_members as member
          where member.store_id = store_subscriptions.store_id
            and member.user_id = auth.uid()
            and member.active = true
        )
        or exists (
          select 1
          from public."user" as profile
          where profile.id = auth.uid()
            and profile.role = 'admin'
        )
      )
    $policy$;
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'platform_pricing_settings'
      and policyname = 'platform_pricing_settings_admin_read'
  ) then
    execute $policy$
      create policy platform_pricing_settings_admin_read
      on public.platform_pricing_settings
      for select
      to authenticated
      using (
        exists (
          select 1
          from public."user" as profile
          where profile.id = auth.uid()
            and profile.role = 'admin'
        )
      )
    $policy$;
  end if;
end;
$$;

create or replace view public.public_platform_pricing_settings as
select usd_to_cup_rate
from public.platform_pricing_settings
where id = 'default'
  and usd_to_cup_rate is not null;

grant select on public.public_platform_pricing_settings to anon, authenticated;

update public.plan_config
set max_productos = 600
where id = 'pro';

do $$
begin
  update public.plan_limits
  set limit_value = 600
  where plan_id = 'pro'
    and limit_key = 'products';

  if not found then
    insert into public.plan_limits (plan_id, limit_key, limit_value)
    values ('pro', 'products', 600);
  end if;
end;
$$;

update public.plan_limits
set limit_value = case plan_id
  when 'trial' then 10
  when 'starter' then 50
  when 'growth' then 150
  when 'pro' then 600
  when 'business' then 1500
end
where (plan_id, limit_key) in (
  ('trial', 'products'),
  ('starter', 'products'),
  ('growth', 'products'),
  ('pro', 'products'),
  ('business', 'products')
);

insert into public.plan_limits (plan_id, limit_key, limit_value)
select desired.plan_id, 'products', desired.limit_value
from (
  values
    ('trial', 10),
    ('starter', 50),
    ('growth', 150),
    ('pro', 600),
    ('business', 1500)
) as desired(plan_id, limit_value)
where not exists (
  select 1
  from public.plan_limits as existing
  where existing.plan_id = desired.plan_id
    and existing.limit_key = 'products'
);

update public.plan_features
set enabled = case feature_key
  when 'qr_profile' then true
  when 'cart' then true
  when 'promotions' then plan_id in ('growth', 'pro', 'business')
  when 'delivery' then plan_id in ('growth', 'pro', 'business')
  when 'inventory' then plan_id in ('pro', 'business')
  when 'stock_alerts' then plan_id in ('pro', 'business')
  when 'analytics_basic' then plan_id <> 'trial'
  when 'analytics_advanced' then plan_id in ('pro', 'business')
  when 'theme_basic' then plan_id <> 'trial'
  when 'theme_advanced' then plan_id in ('pro', 'business')
  when 'priority_support' then plan_id in ('pro', 'business')
  when 'rouai_sales' then plan_id <> 'trial'
  when 'rouai_guide' then plan_id <> 'trial'
  else enabled
end
where plan_id in ('trial', 'starter', 'growth', 'pro', 'business')
  and feature_key in (
    'qr_profile',
    'cart',
    'promotions',
    'delivery',
    'inventory',
    'stock_alerts',
    'analytics_basic',
    'analytics_advanced',
    'theme_basic',
    'theme_advanced',
    'priority_support',
    'rouai_sales',
    'rouai_guide'
  );

create or replace function public.admin_update_plan_catalog(
  p_plan_id text,
  p_name text,
  p_monthly_amount numeric,
  p_yearly_amount numeric,
  p_max_products integer,
  p_marketing boolean,
  p_stocks boolean,
  p_delivery boolean,
  p_cart boolean,
  p_priority_support boolean,
  p_description text,
  p_analytics_advanced boolean,
  p_theme_advanced boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  admin_id uuid := auth.uid();
  before_config jsonb;
  before_prices jsonb;
  updated_config public.plan_config%rowtype;
  monthly_rows integer := 0;
  yearly_rows integer := 0;
  limit_rows integer := 0;
  feature_rows integer := 0;
  yearly_discount numeric(5, 2) := 0;
begin
  if admin_id is null or not exists (
    select 1 from public."user" where id = admin_id and role = 'admin'
  ) then
    raise exception 'No autorizado para administrar planes'
      using errcode = '42501';
  end if;

  if p_plan_id not in ('trial', 'starter', 'growth', 'pro', 'business')
    or nullif(btrim(p_name), '') is null
    or p_max_products < 0
    or p_monthly_amount < 0
    or p_yearly_amount < 0
    or p_marketing is null
    or p_stocks is null
    or p_delivery is null
    or p_cart is null
    or p_priority_support is null
    or p_analytics_advanced is null
    or p_theme_advanced is null
  then
    raise exception 'Los datos del plan no son válidos'
      using errcode = '22023';
  end if;

  if p_plan_id = 'trial' then
    if p_monthly_amount <> 0 or p_yearly_amount <> 0 or p_max_products <> 10 then
      raise exception 'La prueba debe conservar 7 días, USD 0 y 10 productos'
        using errcode = '22023';
    end if;
  elsif p_monthly_amount <= 0 or p_yearly_amount <= 0 then
    raise exception 'Los planes comerciales requieren precios mensuales y anuales'
      using errcode = '22023';
  end if;

  select to_jsonb(config)
  into before_config
  from public.plan_config as config
  where config.id = p_plan_id
  for update;

  if before_config is null then
    raise exception 'No existe la configuración del plan %', p_plan_id
      using errcode = '22023';
  end if;

  if p_plan_id <> 'trial' then
    select jsonb_agg(jsonb_build_object(
      'billing_period', price.billing_period,
      'amount', price.amount,
      'discount_percent', price.discount_percent
    ))
    into before_prices
    from public.plan_prices as price
    where price.plan_id = p_plan_id
      and price.currency_code = 'USD'
      and price.billing_period in ('monthly', 'yearly')
      and price.is_active;

    update public.plan_prices
    set amount = p_monthly_amount,
        discount_percent = 0
    where plan_id = p_plan_id
      and billing_period = 'monthly'
      and currency_code = 'USD'
      and is_active;
    get diagnostics monthly_rows = row_count;

    update public.plan_prices
    set amount = p_yearly_amount,
        discount_percent = round(
          greatest(
            0::numeric,
            (1 - p_yearly_amount / nullif(p_monthly_amount * 12, 0)) * 100
          ),
          2
        )
    where plan_id = p_plan_id
      and billing_period = 'yearly'
      and currency_code = 'USD'
      and is_active;
    get diagnostics yearly_rows = row_count;

    if monthly_rows <> 1 or yearly_rows <> 1 then
      raise exception 'Faltan precios USD activos para el plan %', p_plan_id
        using errcode = '22023';
    end if;

    yearly_discount := round(
      greatest(
        0::numeric,
        (1 - p_yearly_amount / nullif(p_monthly_amount * 12, 0)) * 100
      ),
      2
    );

    update public.subscription_plans
    set name = btrim(p_name),
        description = coalesce(p_description, ''),
        updated_at = now()
    where id = p_plan_id;
    if not found then
      raise exception 'No existe el plan comercial %', p_plan_id
        using errcode = '22023';
    end if;

    update public.plan_limits
    set limit_value = p_max_products
    where plan_id = p_plan_id
      and limit_key = 'products';
    get diagnostics limit_rows = row_count;
    if limit_rows = 0 then
      insert into public.plan_limits (plan_id, limit_key, limit_value)
      values (p_plan_id, 'products', p_max_products);
    end if;
  else
    update public.subscription_plans
    set name = btrim(p_name),
        description = coalesce(p_description, ''),
        updated_at = now()
    where id = p_plan_id;
  end if;

  update public.plan_config
  set nombre = btrim(p_name),
      precio_mensual = p_monthly_amount,
      duracion_dias = case when p_plan_id = 'trial' then 7 else 30 end,
      max_productos = p_max_products,
      marketing = p_marketing,
      stocks = p_stocks,
      domicilio = p_delivery,
      carrito = p_cart,
      soporte_prioritario = p_priority_support,
      descripcion = nullif(btrim(coalesce(p_description, '')), ''),
      analitycs = p_analytics_advanced,
      theme = p_theme_advanced
  where id = p_plan_id
  returning * into updated_config;

  if not found then
    raise exception 'No se pudo actualizar la configuración del plan %', p_plan_id
      using errcode = 'P0001';
  end if;

  update public.plan_features
  set enabled = case feature_key
    when 'qr_profile' then true
    when 'cart' then p_cart
    when 'promotions' then p_plan_id <> 'trial' and p_marketing
    when 'delivery' then p_plan_id <> 'trial' and p_delivery
    when 'inventory' then p_plan_id <> 'trial' and p_stocks
    when 'stock_alerts' then p_plan_id <> 'trial' and p_stocks
    when 'analytics_basic' then p_plan_id <> 'trial'
    when 'analytics_advanced' then p_plan_id <> 'trial' and p_analytics_advanced
    when 'theme_basic' then p_plan_id <> 'trial'
    when 'theme_advanced' then p_plan_id <> 'trial' and p_theme_advanced
    when 'priority_support' then p_plan_id <> 'trial' and p_priority_support
    when 'rouai_sales' then p_plan_id <> 'trial'
    when 'rouai_guide' then p_plan_id <> 'trial'
    else enabled
  end
  where plan_id = p_plan_id
    and feature_key in (
      'qr_profile',
      'cart',
      'promotions',
      'delivery',
      'inventory',
      'stock_alerts',
      'analytics_basic',
      'analytics_advanced',
      'theme_basic',
      'theme_advanced',
      'priority_support',
      'rouai_sales',
      'rouai_guide'
    );
  get diagnostics feature_rows = row_count;

  insert into public.audit_log (
    user_id,
    action,
    entity,
    entity_id,
    payload
  )
  values (
    admin_id,
    'PLAN_UPDATED',
    'subscription_plans',
    p_plan_id,
    jsonb_build_object(
      'before', before_config,
      'after', to_jsonb(updated_config),
      'prices_before', coalesce(before_prices, '[]'::jsonb),
      'prices_after', case
        when p_plan_id = 'trial' then jsonb_build_array(
          jsonb_build_object('billing_period', 'trial', 'amount', 0)
        )
        else jsonb_build_array(
          jsonb_build_object('billing_period', 'monthly', 'amount', p_monthly_amount),
          jsonb_build_object(
            'billing_period', 'yearly',
            'amount', p_yearly_amount,
            'discount_percent', yearly_discount
          )
        )
      end,
      'features_updated', feature_rows
    )
  );

  return jsonb_build_object(
    'plan', to_jsonb(updated_config),
    'monthly_amount', p_monthly_amount,
    'yearly_amount', p_yearly_amount,
    'yearly_discount_percent', yearly_discount
  );
end;
$$;

create or replace function public.admin_activate_store_subscription(
  p_store_id uuid,
  p_plan_id text,
  p_billing_period text,
  p_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  admin_id uuid := auth.uid();
  plan_kind text;
  plan_price public.plan_prices%rowtype;
  new_subscription public.store_subscriptions%rowtype;
  old_store_plan text;
  expires_at timestamptz;
  new_status text;
  legacy_id text;
begin
  if admin_id is null or not exists (
    select 1 from public."user" where id = admin_id and role = 'admin'
  ) then
    raise exception 'No autorizado para activar suscripciones'
      using errcode = '42501';
  end if;

  select plan_type
  into plan_kind
  from public.subscription_plans
  where id = p_plan_id
    and is_active;

  if not found then
    raise exception 'El plan no existe o está inactivo'
      using errcode = '22023';
  end if;

  if (p_plan_id = 'trial' and p_billing_period <> 'trial')
    or (p_plan_id <> 'trial' and (
      plan_kind <> 'commercial'
      or p_billing_period not in ('monthly', 'yearly')
    ))
  then
    raise exception 'La periodicidad no corresponde al plan seleccionado'
      using errcode = '22023';
  end if;

  select *
  into plan_price
  from public.plan_prices
  where plan_id = p_plan_id
    and billing_period = p_billing_period
    and currency_code = 'USD'
    and is_active
  limit 1;

  if not found then
    raise exception 'No hay un precio USD activo para el plan y período seleccionados'
      using errcode = '22023';
  end if;

  select plan_id
  into old_store_plan
  from public.stores
  where id_uuid = p_store_id
  for update;

  if not found then
    raise exception 'Tienda no encontrada'
      using errcode = 'P0002';
  end if;

  expires_at := now() + make_interval(days => plan_price.duration_days);
  new_status := case when p_billing_period = 'trial' then 'trial' else 'active' end;
  legacy_id := case
    when p_plan_id = 'trial' then 'trial'
    when p_plan_id = 'starter' then 'basico'
    when p_plan_id = 'pro' and p_billing_period = 'yearly' then 'anual'
    when p_plan_id = 'pro' then 'pro'
    else null
  end;

  update public.store_subscriptions
  set status = 'superseded',
      updated_at = now()
  where store_id = p_store_id
    and status in ('active', 'trial');

  insert into public.store_subscriptions (
    store_id,
    plan_id,
    billing_period,
    status,
    starts_at,
    expires_at,
    price_amount,
    currency_code,
    legacy_plan_id,
    metadata
  )
  values (
    p_store_id,
    p_plan_id,
    p_billing_period,
    new_status,
    now(),
    expires_at,
    plan_price.amount,
    'USD',
    legacy_id,
    jsonb_build_object(
      'admin_id', admin_id,
      'notes', nullif(btrim(coalesce(p_notes, '')), '')
    )
  )
  returning * into new_subscription;

  update public.stores
  set plan_id = p_plan_id,
      plan_expires_at = expires_at
  where id_uuid = p_store_id;

  insert into public.audit_log (
    user_id,
    store_id,
    action,
    entity,
    entity_id,
    payload
  )
  values (
    admin_id,
    p_store_id,
    'STORE_PLAN_CHANGED',
    'store_subscriptions',
    new_subscription.id::text,
    jsonb_build_object(
      'before', jsonb_build_object('plan', old_store_plan),
      'after', jsonb_build_object(
        'plan', p_plan_id,
        'billing_period', p_billing_period,
        'price_amount', plan_price.amount,
        'currency_code', 'USD',
        'expires_at', expires_at
      )
    )
  );

  return jsonb_build_object(
    'subscription_id', new_subscription.id,
    'store_id', p_store_id,
    'plan_id', p_plan_id,
    'billing_period', p_billing_period,
    'status', new_status,
    'expires_at', expires_at,
    'price_amount', plan_price.amount,
    'currency_code', 'USD'
  );
end;
$$;

create or replace function public.admin_set_store_subscription_expiration(
  p_store_id uuid,
  p_expires_at timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  admin_id uuid := auth.uid();
  before_expiration timestamptz;
  subscription_id uuid;
begin
  if admin_id is null or not exists (
    select 1 from public."user" where id = admin_id and role = 'admin'
  ) then
    raise exception 'No autorizado para cambiar vencimientos'
      using errcode = '42501';
  end if;

  select plan_expires_at
  into before_expiration
  from public.stores
  where id_uuid = p_store_id
  for update;

  if not found then
    raise exception 'Tienda no encontrada'
      using errcode = 'P0002';
  end if;

  update public.stores
  set plan_expires_at = p_expires_at
  where id_uuid = p_store_id;

  select id
  into subscription_id
  from public.store_subscriptions
  where store_id = p_store_id
    and status in ('active', 'trial', 'expired')
  order by created_at desc
  limit 1;

  if subscription_id is not null then
    update public.store_subscriptions
    set expires_at = p_expires_at,
        status = case
          when p_expires_at is not null and p_expires_at <= now() then 'expired'
          when billing_period = 'trial' then 'trial'
          else 'active'
        end,
        updated_at = now()
    where id = subscription_id;
  end if;

  insert into public.audit_log (
    user_id,
    store_id,
    action,
    entity,
    entity_id,
    payload
  )
  values (
    admin_id,
    p_store_id,
    'STORE_PLAN_EXPIRATION_CHANGED',
    'stores',
    p_store_id::text,
    jsonb_build_object(
      'before', jsonb_build_object('plan_expires_at', before_expiration),
      'after', jsonb_build_object('plan_expires_at', p_expires_at)
    )
  );

  return jsonb_build_object(
    'store_id', p_store_id,
    'plan_expires_at', p_expires_at,
    'subscription_id', subscription_id
  );
end;
$$;

create or replace function public.admin_update_usd_to_cup_rate(
  p_usd_to_cup_rate numeric
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  admin_id uuid := auth.uid();
  previous_rate numeric;
begin
  if admin_id is null or not exists (
    select 1 from public."user" where id = admin_id and role = 'admin'
  ) then
    raise exception 'No autorizado para cambiar la tasa de conversión'
      using errcode = '42501';
  end if;

  if p_usd_to_cup_rate is not null and p_usd_to_cup_rate <= 0 then
    raise exception 'La tasa USD/CUP debe ser mayor que cero o quedar vacía'
      using errcode = '22023';
  end if;

  select usd_to_cup_rate
  into previous_rate
  from public.platform_pricing_settings
  where id = 'default'
  for update;

  if not found then
    insert into public.platform_pricing_settings (
      id,
      usd_to_cup_rate,
      updated_by,
      updated_at
    )
    values ('default', p_usd_to_cup_rate, admin_id, now());
  else
    update public.platform_pricing_settings
    set usd_to_cup_rate = p_usd_to_cup_rate,
        updated_by = admin_id,
        updated_at = now()
    where id = 'default';
  end if;

  insert into public.audit_log (
    user_id,
    action,
    entity,
    entity_id,
    payload
  )
  values (
    admin_id,
    'PLATFORM_PRICING_UPDATED',
    'platform_pricing_settings',
    'default',
    jsonb_build_object(
      'before', jsonb_build_object('usd_to_cup_rate', previous_rate),
      'after', jsonb_build_object('usd_to_cup_rate', p_usd_to_cup_rate)
    )
  );

  return jsonb_build_object('usd_to_cup_rate', p_usd_to_cup_rate);
end;
$$;

revoke all on function public.admin_update_plan_catalog(
  text, text, numeric, numeric, integer, boolean, boolean, boolean, boolean,
  boolean, text, boolean, boolean
) from public, anon;
revoke all on function public.admin_activate_store_subscription(
  uuid, text, text, text
) from public, anon;
revoke all on function public.admin_set_store_subscription_expiration(
  uuid, timestamptz
) from public, anon;
revoke all on function public.admin_update_usd_to_cup_rate(numeric)
  from public, anon;

grant execute on function public.admin_update_plan_catalog(
  text, text, numeric, numeric, integer, boolean, boolean, boolean, boolean,
  boolean, text, boolean, boolean
) to authenticated;
grant execute on function public.admin_activate_store_subscription(
  uuid, text, text, text
) to authenticated;
grant execute on function public.admin_set_store_subscription_expiration(
  uuid, timestamptz
) to authenticated;
grant execute on function public.admin_update_usd_to_cup_rate(numeric)
  to authenticated;

commit;
