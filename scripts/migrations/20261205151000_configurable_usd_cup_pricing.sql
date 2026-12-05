-- Global, configurable USD-to-CUP conversion for public plan prices.
-- The rate intentionally starts NULL: never hard-code or infer a national exchange rate.
begin;

create table if not exists public.platform_pricing_settings (
 id text primary key check (id='default'),
 usd_to_cup_rate numeric(12,4) check (usd_to_cup_rate is null or usd_to_cup_rate>0),
 updated_by uuid references public."user"(id) on delete set null,
 updated_at timestamptz not null default now()
);
insert into public.platform_pricing_settings(id,usd_to_cup_rate)
values('default',null) on conflict(id) do nothing;

alter table public.platform_pricing_settings enable row level security;
revoke all on public.platform_pricing_settings from anon,authenticated;
grant all on public.platform_pricing_settings to service_role;

create or replace view public.public_pricing_settings
with (security_barrier=true)
as select usd_to_cup_rate from public.platform_pricing_settings where id='default';
grant select on public.public_pricing_settings to anon,authenticated;

create or replace view public.public_subscription_plans
with (security_invoker=true)
as
select
 p.id,p.name nombre,p.description descripcion,
 coalesce((select l.limit_value::integer from public.plan_limits l where l.plan_id=p.id and l.limit_key='products'),10) max_productos,
 case when p.plan_type='trial' then 7 else 30 end duracion_dias,
 coalesce((select pr.amount from public.plan_prices pr where pr.plan_id=p.id and pr.billing_period='monthly' and pr.currency_code='USD' and pr.is_active),0) precio_mensual,
 (select pr.amount from public.plan_prices pr where pr.plan_id=p.id and pr.billing_period='yearly' and pr.currency_code='USD' and pr.is_active) precio_anual,
 'USD'::text currency_code,
 coalesce((select f.enabled from public.plan_features f where f.plan_id=p.id and f.feature_key='promotions'),false) marketing,
 coalesce((select f.enabled from public.plan_features f where f.plan_id=p.id and f.feature_key='inventory'),false) stocks,
 coalesce((select f.enabled from public.plan_features f where f.plan_id=p.id and f.feature_key='delivery'),false) domicilio,
 coalesce((select f.enabled from public.plan_features f where f.plan_id=p.id and f.feature_key='cart'),true) carrito,
 coalesce((select f.enabled from public.plan_features f where f.plan_id=p.id and f.feature_key='priority_support'),false) soporte_prioritario,
 coalesce((select f.enabled from public.plan_features f where f.plan_id=p.id and f.feature_key='analytics_basic'),false) analitycs,
 coalesce((select f.enabled from public.plan_features f where f.plan_id=p.id and f.feature_key='theme_advanced'),false) theme,
 coalesce((select f.enabled from public.plan_features f where f.plan_id=p.id and f.feature_key='rouai_sales'),false) sales_agent,
 (select f.level from public.plan_features f where f.plan_id=p.id and f.feature_key='rouai_sales') rouai_sales_level,
 (select f.level from public.plan_features f where f.plan_id=p.id and f.feature_key='rouai_guide') rouai_guide_level,
 p.plan_type,p.sort_order,
 coalesce((select f.enabled from public.plan_features f where f.plan_id=p.id and f.feature_key='analytics_advanced'),false) analytics_advanced,
 coalesce((select f.enabled from public.plan_features f where f.plan_id=p.id and f.feature_key='theme_basic'),false) theme_basic,
 coalesce((select f.enabled from public.plan_features f where f.plan_id=p.id and f.feature_key='theme_advanced'),false) theme_advanced,
 coalesce((select f.enabled from public.plan_features f where f.plan_id=p.id and f.feature_key='rouai_guide'),false) rouai_guide,
 (select r.usd_to_cup_rate from public.public_pricing_settings r limit 1) usd_to_cup_rate,
 case when (select r.usd_to_cup_rate from public.public_pricing_settings r limit 1) is not null
  then round(coalesce((select pr.amount from public.plan_prices pr where pr.plan_id=p.id and pr.billing_period='monthly' and pr.currency_code='USD' and pr.is_active),0)
   * (select r.usd_to_cup_rate from public.public_pricing_settings r limit 1),0)
  else null end precio_mensual_cup,
 case when (select r.usd_to_cup_rate from public.public_pricing_settings r limit 1) is not null
  then round((select pr.amount from public.plan_prices pr where pr.plan_id=p.id and pr.billing_period='yearly' and pr.currency_code='USD' and pr.is_active)
   * (select r.usd_to_cup_rate from public.public_pricing_settings r limit 1),0)
  else null end precio_anual_cup
from public.subscription_plans p
where p.is_active and not p.is_legacy;

alter view public.public_subscription_plans set (security_invoker=true);
commit;
