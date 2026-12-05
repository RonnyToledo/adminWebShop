-- Canonical plan activation and compatibility layer for the normalized stores schema.
begin;

create or replace function public.sync_store_subscription()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_status text;
  v_price numeric(10,2);
  v_currency text;
  v_period text;
begin
  if tg_op='UPDATE'
     and new.plan_id is not distinct from old.plan_id
     and new.billing_period is not distinct from old.billing_period
     and new.plan_expires_at is not distinct from old.plan_expires_at then
    return new;
  end if;

  v_period := case when new.plan_id='trial' then 'trial' else new.billing_period end;
  v_status := case
    when new.plan_expires_at is not null and new.plan_expires_at<now() then 'expired'
    when new.plan_id='trial' then 'trial' else 'active' end;

  select amount,currency_code into v_price,v_currency
  from public.plan_prices
  where plan_id=new.plan_id and billing_period=v_period and is_active
  order by created_at desc limit 1;

  update public.store_subscriptions
  set status='superseded',updated_at=now()
  where store_id=new.id_uuid and status in ('trial','active');

  insert into public.store_subscriptions
   (store_id,plan_id,billing_period,status,starts_at,expires_at,price_amount,currency_code,metadata)
  values
   (new.id_uuid,new.plan_id,v_period,v_status,now(),new.plan_expires_at,v_price,
    coalesce(v_currency,new.billing_currency,'USD'),jsonb_build_object('source','stores_trigger'));
  return new;
end;
$$;

drop trigger if exists trg_sync_store_subscription on public.stores;
create trigger trg_sync_store_subscription
after insert or update of plan_id,billing_period,plan_expires_at on public.stores
for each row execute function public.sync_store_subscription();

create or replace function public.activate_store_subscription(
 p_store_uuid uuid,p_plan_id text,p_billing_period text,p_admin_id uuid,p_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
 cfg public.plan_config%rowtype;
 v_price public.plan_prices%rowtype;
 v_expiry timestamptz;
 v_old_plan text;
begin
 if p_billing_period not in ('monthly','yearly') then
   raise exception 'Periodicidad inválida: %',p_billing_period;
 end if;
 if auth.uid() is not null and auth.uid() is distinct from p_admin_id
    and coalesce(auth.role(),'')<>'service_role' then
   raise exception 'El administrador indicado no coincide con el usuario autenticado';
 end if;
 if not exists(select 1 from public."user" where id=p_admin_id and role='admin') then
   raise exception 'El usuario indicado no tiene permisos de administrador';
 end if;
 if p_plan_id not in ('starter','growth','pro','business') then
   raise exception 'Plan comercial inválido: %',p_plan_id;
 end if;
 select * into cfg from public.plan_config where id=p_plan_id;
 if not found then raise exception 'No existe configuración para el plan %',p_plan_id; end if;
 select * into v_price from public.plan_prices
 where plan_id=p_plan_id and billing_period=p_billing_period
   and currency_code='USD' and is_active;
 if not found then raise exception 'No existe precio activo para %/%',p_plan_id,p_billing_period; end if;

 select plan_id into v_old_plan from public.stores where id_uuid=p_store_uuid for update;
 if not found then raise exception 'Tienda no encontrada: %',p_store_uuid; end if;

 v_expiry:=now()+make_interval(days=>v_price.duration_days);
 update public.stores
 set plan_id=p_plan_id,billing_period=p_billing_period,billing_currency='USD',
     plan_expires_at=v_expiry,marketing=cfg.marketing,stock_enabled=cfg.stocks,
     delivery_enabled=cfg.domicilio,cart_enabled=cfg.carrito,active=true,updated_at=now()
 where id_uuid=p_store_uuid;

 insert into public.audit_log(store_id,user_id,action,entity,entity_id,payload,created_at)
 values(p_store_uuid,p_admin_id,'plan_activated','store_plan',p_store_uuid::text,
  jsonb_build_object('previous_plan',v_old_plan,'new_plan',p_plan_id,
   'billing_period',p_billing_period,'price',v_price.amount,'currency',v_price.currency_code,
   'expires_at',v_expiry,'notes',p_notes),now());

 return jsonb_build_object('ok',true,'plan',p_plan_id,'billing_period',p_billing_period,
  'expires_at',v_expiry,'price',v_price.amount,'currency',v_price.currency_code,
  'features',jsonb_build_object('marketing',cfg.marketing,'stocks',cfg.stocks,
   'domicilio',cfg.domicilio,'carrito',cfg.carrito,'soporte_prioritario',cfg.soporte_prioritario,
   'analitycs',cfg.analitycs,'theme',cfg.theme,'sales_agent',cfg.sales_agent,
   'rouai_sales_level',cfg.rouai_sales_level,'rouai_guide_level',cfg.rouai_guide_level,
   'max_productos',cfg.max_productos));
end;
$$;

create or replace function public.activar_plan(
 p_sitio_uuid uuid,p_plan text,p_admin_id uuid,p_notas text default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare v_plan text; v_period text;
begin
 case p_plan
  when 'anual' then v_plan:='pro';v_period:='yearly';
  when 'basico' then v_plan:='starter';v_period:='monthly';
  else v_plan:=p_plan;v_period:='monthly';
 end case;
 return public.activate_store_subscription(p_sitio_uuid,v_plan,v_period,p_admin_id,p_notas);
end;
$$;

create or replace view public.plan_status with (security_invoker=true) as
select s.id_uuid as "UUID",s.slug as sitioweb,s.name,s.editor_id as "Editor",
 s.plan_id as plan,s.plan_expires_at as plan_vence,s.active,pc.nombre as plan_nombre,
 pc.precio_mensual,pc.max_productos,
 case when s.plan_expires_at is not null then extract(day from (s.plan_expires_at-now()))::integer
      else null::integer end as dias_restantes,
 case when s.plan_expires_at is null or s.plan_expires_at>now() then 'activo'::text
      else 'vencido'::text end as estado,
 (select count(*) from public.products p where p.store_id=s.id_uuid) as productos_actuales,
 s.billing_period,s.billing_currency
from public.stores s left join public.plan_config pc on pc.id=s.plan_id;
alter view public.plan_status set (security_invoker=true);

-- Patch existing RPC bodies rather than replacing their unrelated catalog/store logic.
do $$
declare v_def text;
begin
 v_def:=pg_get_functiondef('public.get_store_shell(text)'::regprocedure);
 if position('billing_period' in v_def)=0 then
  v_def:=replace(v_def,'''plan'',s.plan_id,',
    '''plan'',s.plan_id,''billing_period'',s.billing_period,''billing_currency'',s.billing_currency,');
  execute v_def;
 end if;

 v_def:=pg_get_functiondef('public.refresh_store_verification(uuid,boolean)'::regprocedure);
 v_def:=replace(v_def,
  'COALESCE(s.plan_id=''pro'' AND (s.plan_expires_at IS NULL OR s.plan_expires_at>=now()),false)',
  'COALESCE(s.plan_id IN (''pro'',''business'') AND (s.plan_expires_at IS NULL OR s.plan_expires_at>=now()),false)');
 execute v_def;

 v_def:=pg_get_functiondef('public.get_catalogs_page(integer)'::regprocedure);
 v_def:=replace(v_def,'WHERE s.active=true',
  'WHERE s.active=true AND (s.plan_expires_at IS NULL OR s.plan_expires_at>now())');
 v_def:=replace(v_def,
  'CASE WHEN cl.plan=''pro'' THEN ''⭐ Pro'' WHEN cl.plan=''basico'' THEN ''✓ Básico'' ELSE ''Trial'' END plan_badge',
  'CASE cl.plan WHEN ''business'' THEN ''Business'' WHEN ''pro'' THEN ''Pro'' WHEN ''growth'' THEN ''Growth'' WHEN ''starter'' THEN ''Starter'' ELSE ''Trial'' END plan_badge');
 v_def:=replace(v_def,'(cl.plan IN (''pro'',''basico'')) verified','(cl.plan IN (''pro'',''business'')) verified');
 execute v_def;

 v_def:=pg_get_functiondef('public.get_home_content(integer,integer,integer,integer)'::regprocedure);
 v_def:=replace(v_def,'FROM public.plan_config p','FROM public.public_subscription_plans p');
 v_def:=replace(v_def,'WHERE s.active=true',
  'WHERE s.active=true AND (s.plan_expires_at IS NULL OR s.plan_expires_at>now())');
 execute v_def;
end;
$$;

revoke all on function public.sync_store_subscription() from public,anon,authenticated;
revoke all on function public.activate_store_subscription(uuid,text,text,uuid,text) from public,anon;
grant execute on function public.activate_store_subscription(uuid,text,text,uuid,text) to authenticated,service_role;
revoke all on function public.activar_plan(uuid,text,uuid,text) from public,anon;
grant execute on function public.activar_plan(uuid,text,uuid,text) to authenticated,service_role;

commit;
