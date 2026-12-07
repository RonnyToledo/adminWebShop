begin;

alter table public.owner_requests
  add column if not exists trial_requested boolean not null default false;

create table if not exists public.store_trial_claims (
  owner_user_id uuid primary key references public."user"(id),
  store_id uuid references public."Sitios"("UUID"),
  request_id bigint unique references public.owner_requests(id) on delete set null,
  claimed_at timestamptz not null default now()
);

alter table public.store_trial_claims
  alter column store_id drop not null,
  add column if not exists request_id bigint unique
    references public.owner_requests(id) on delete set null;

alter table public.store_trial_claims enable row level security;
revoke all on public.store_trial_claims from anon, authenticated;
grant select on public.store_trial_claims to authenticated;

drop policy if exists store_trial_claims_read_own
  on public.store_trial_claims;
create policy store_trial_claims_read_own
  on public.store_trial_claims
  for select
  to authenticated
  using (owner_user_id = auth.uid());

insert into public.store_trial_claims (owner_user_id, store_id, claimed_at)
select distinct on (trial.owner_user_id)
  trial.owner_user_id,
  trial.store_id,
  trial.claimed_at
from (
  select
    store."Editor" as owner_user_id,
    store."UUID" as store_id,
    coalesce(store.created_at, now()) as claimed_at
  from public."Sitios" as store
  where store.plan = 'trial'
    and store."Editor" is not null
) as trial
order by trial.owner_user_id, trial.claimed_at, trial.store_id
on conflict (owner_user_id) do nothing;

do $$
begin
  if to_regclass('public.store_subscriptions') is not null then
    execute $backfill$
      insert into public.store_trial_claims (owner_user_id, store_id, claimed_at)
      select distinct on (member.user_id)
        member.user_id,
        subscription.store_id,
        coalesce(subscription.created_at, now())
      from public.store_subscriptions as subscription
      join public.store_members as member
        on member.store_id = subscription.store_id
       and member.store_role = 'owner'
       and member.active = true
      where subscription.billing_period = 'trial'
      order by member.user_id, subscription.created_at, subscription.store_id
      on conflict (owner_user_id) do nothing
    $backfill$;
  end if;
end;
$$;

insert into public.store_trial_claims (owner_user_id, request_id, claimed_at)
select
  request.user_id,
  request.id,
  coalesce(request.created_at, now())
from public.owner_requests as request
where request.trial_requested = true
  and request.status = 'pending'
on conflict (owner_user_id) do nothing;

create or replace function public.guard_store_security_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  plan_features record;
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
      select config.marketing, config.stocks, config.domicilio, config.carrito
        into plan_features
      from public.plan_config as config
      where config.id = new.plan;

      if not found
        or (new.marketing is true and plan_features.marketing is not true)
        or (new.stocks is true and plan_features.stocks is not true)
        or (new.domicilio is true and plan_features.domicilio is not true)
        or (new.carrito is true and plan_features.carrito is not true)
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

create or replace function public.create_sitio(
  _name text,
  _country text,
  _region text,
  _municipio text,
  _editor text,
  _email text,
  _stocks boolean,
  _cell bigint,
  _urlposter text,
  _parrrafo text,
  _domicilio boolean,
  _envios jsonb,
  _tipo text,
  _login boolean,
  _active boolean,
  _trial_requested boolean,
  _owner_request_id bigint
)
returns table (
  id bigint,
  "UUID" uuid,
  name text,
  sitioweb text,
  region text,
  municipio text,
  "Editor" uuid,
  email text,
  stocks boolean,
  cell bigint,
  created_at timestamp without time zone,
  plan text,
  plan_vence timestamptz
)
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_base_slug text;
  v_new_slug text;
  v_suffix integer := 0;
  v_editor_uuid uuid;
  v_region_country text;
  v_user_exists boolean;
  v_trial_dias integer;
  v_plan text;
  v_plan_vence timestamptz;
  v_plan_marketing boolean := false;
  v_plan_stocks boolean := false;
  v_plan_domicilio boolean := false;
  v_plan_carrito boolean := false;
  v_trial_claim public.store_trial_claims%rowtype;
  v_site public."Sitios"%rowtype;
begin
  if nullif(btrim(_name), '') is null then
    raise exception 'El nombre del sitio es obligatorio';
  end if;

  if _trial_requested is null then
    raise exception 'Debes indicar si solicitas la prueba gratuita';
  end if;

  begin
    v_editor_uuid := nullif(btrim(_editor), '')::uuid;
  exception
    when invalid_text_representation then
      raise exception 'El identificador del editor no es un UUID valido';
  end;

  if v_editor_uuid is null then
    raise exception 'El editor es obligatorio';
  end if;

  if auth.uid() is not null
     and auth.uid() <> v_editor_uuid
     and not exists (
       select 1
       from public."user" as actor
       where actor.id = auth.uid()
         and actor.role = 'admin'
     ) then
    raise exception 'No puedes crear un sitio para otro usuario';
  end if;

  select exists(
    select 1 from public."user" as profile where profile.id = v_editor_uuid
  ) into v_user_exists;

  if not v_user_exists then
    raise exception 'El usuario editor no existe';
  end if;

  if nullif(btrim(_region), '') is not null then
    select region.country_code
      into v_region_country
      from public.regions as region
     where region.region_code = btrim(_region)
       and coalesce(region.active, true) = true;
    if not found then
      raise exception 'La region indicada no existe o esta inactiva';
    end if;
    if nullif(btrim(_country), '') is not null
       and upper(btrim(_country)) <> upper(v_region_country) then
      raise exception 'La region no pertenece al pais indicado';
    end if;
  end if;

  if _trial_requested then
    select *
      into v_trial_claim
      from public.store_trial_claims as claim
     where claim.owner_user_id = v_editor_uuid
     for update;

    if found then
      if _owner_request_id is null
         or v_trial_claim.request_id is distinct from _owner_request_id then
        raise exception 'La prueba gratuita ya fue solicitada para esta cuenta';
      end if;
      if v_trial_claim.store_id is not null then
        raise exception 'La tienda de esta solicitud ya fue creada';
      end if;

      if not exists (
        select 1
        from public.owner_requests as owner_request
        where owner_request.id = _owner_request_id
          and owner_request.user_id = v_editor_uuid
          and owner_request.trial_requested = true
          and owner_request.status = 'approved'
      ) then
        raise exception 'La solicitud de prueba no está aprobada';
      end if;
    elsif _owner_request_id is not null then
      raise exception 'No existe una reserva de prueba para esta solicitud';
    end if;

    select config.duracion_dias
      into v_trial_dias
      from public.plan_config as config
     where config.id = 'trial';
    if not found or v_trial_dias is null or v_trial_dias <= 0 then
      raise exception 'No existe una configuracion valida para el plan trial';
    end if;

    v_plan := 'trial';
    v_plan_vence := now() + make_interval(days => v_trial_dias);

    if _owner_request_id is null then
      begin
        insert into public.store_trial_claims (owner_user_id)
        values (v_editor_uuid);
      exception
        when unique_violation then
          raise exception 'La prueba gratuita ya fue solicitada para esta cuenta'
            using errcode = '23505';
      end;
    end if;
  end if;

  if v_plan is not null then
    select config.marketing, config.stocks, config.domicilio, config.carrito
      into v_plan_marketing, v_plan_stocks, v_plan_domicilio, v_plan_carrito
      from public.plan_config as config
     where config.id = v_plan;
    if not found then
      raise exception 'No existe la configuracion para el plan seleccionado';
    end if;
  end if;

  v_base_slug := lower(regexp_replace(coalesce(_name, ''), '\s+', '_', 'g'));
  v_base_slug := regexp_replace(v_base_slug, '[^a-z0-9_]', '', 'g');
  if v_base_slug = '' then
    v_base_slug := 'site';
  end if;

  perform pg_advisory_xact_lock(hashtext(v_base_slug));
  v_new_slug := v_base_slug;

  loop
    exit when not exists (
      select 1 from public."Sitios" as store where store.sitioweb = v_new_slug
    );
    v_suffix := v_suffix + 1;
    v_new_slug := v_base_slug || '_' || v_suffix;
  end loop;

  insert into public."Sitios" (
    name, sitioweb, region, municipio, "Editor", email, stocks, cell,
    "urlPoster", parrrafo, domicilio, envios, tipo, login, active,
    plan, plan_vence, marketing, carrito
  ) values (
    btrim(_name), v_new_slug,
    nullif(btrim(_region), ''), nullif(btrim(_municipio), ''),
    v_editor_uuid, nullif(btrim(_email), ''),
    coalesce(_stocks, false) and v_plan_stocks, _cell,
    coalesce(nullif(btrim(_urlposter), ''),
      'https://res.cloudinary.com/dbgnyc842/image/upload/v1721753647/kiphxzqvoa66wisrc1qf.jpg'),
    _parrrafo, coalesce(_domicilio, false) and v_plan_domicilio, _envios::text,
    _tipo, coalesce(_login, false), coalesce(_active, true),
    v_plan, v_plan_vence, v_plan_marketing, v_plan_carrito
  )
  returning * into v_site;

  insert into public.store_members (store_id, user_id, store_role, invited_by)
  values (v_site."UUID", v_editor_uuid, 'owner', v_editor_uuid)
  on conflict (store_id, user_id) do nothing;

  if _trial_requested then
    update public.store_trial_claims
    set store_id = v_site."UUID"
    where owner_user_id = v_editor_uuid
      and (
        request_id = _owner_request_id
        or (_owner_request_id is null and request_id is null)
      );
  end if;

  return query
    select v_site.id, v_site."UUID", v_site.name, v_site.sitioweb,
           v_site.region, v_site.municipio, v_site."Editor", v_site.email,
           v_site.stocks, v_site.cell, v_site.created_at,
           v_site.plan, v_site.plan_vence;
end;
$function$;

create or replace function public.create_sitio(
  _name text,
  _country text,
  _region text,
  _municipio text,
  _editor text,
  _email text,
  _stocks boolean,
  _cell bigint,
  _urlposter text,
  _parrrafo text,
  _domicilio boolean,
  _envios jsonb,
  _tipo text,
  _login boolean,
  _active boolean
)
returns table (
  id bigint,
  "UUID" uuid,
  name text,
  sitioweb text,
  region text,
  municipio text,
  "Editor" uuid,
  email text,
  stocks boolean,
  cell bigint,
  created_at timestamp without time zone,
  plan text,
  plan_vence timestamptz
)
language sql
security definer
set search_path = public, pg_temp
as $function$
  select *
  from public.create_sitio(
    _name, _country, _region, _municipio, _editor, _email, _stocks, _cell,
    _urlposter, _parrrafo, _domicilio, _envios, _tipo, _login, _active, false,
    null
  );
$function$;

revoke all on function public.create_sitio(
  text, text, text, text, text, text, boolean, bigint, text, text, boolean,
  jsonb, text, boolean, boolean, boolean
) from public, anon;
grant execute on function public.create_sitio(
  text, text, text, text, text, text, boolean, bigint, text, text, boolean,
  jsonb, text, boolean, boolean, boolean
) to authenticated, service_role;

revoke all on function public.create_sitio(
  text, text, text, text, text, text, boolean, bigint, text, text, boolean,
  jsonb, text, boolean, boolean
) from public, anon;
grant execute on function public.create_sitio(
  text, text, text, text, text, text, boolean, bigint, text, text, boolean,
  jsonb, text, boolean, boolean
) to authenticated, service_role;

create or replace function public.reserve_owner_trial(p_request_id bigint)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_request public.owner_requests%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Debes iniciar sesión para solicitar la prueba gratuita'
      using errcode = '42501';
  end if;

  select *
    into v_request
    from public.owner_requests
   where id = p_request_id
     and user_id = auth.uid()
     and trial_requested = true
     and status = 'pending'
   for update;

  if not found then
    raise exception 'La solicitud de prueba no es válida'
      using errcode = '22023';
  end if;

  insert into public.store_trial_claims (owner_user_id, request_id)
  values (v_request.user_id, v_request.id);
exception
  when unique_violation then
    raise exception 'La prueba gratuita ya fue solicitada para esta cuenta'
      using errcode = '23505';
end;
$function$;

revoke all on function public.reserve_owner_trial(bigint)
  from public, anon;
grant execute on function public.reserve_owner_trial(bigint)
  to authenticated;

do $$
begin
  if to_regprocedure(
    'public.create_order_event_unrestricted(uuid,text,jsonb,uuid,text,bigint,text,text,uuid)'
  ) is null then
    if to_regprocedure(
      'public.create_order_event(uuid,text,jsonb,uuid,text,bigint,text,text,uuid)'
    ) is null then
      raise exception 'No se encontró public.create_order_event con la firma esperada';
    end if;

    alter function public.create_order_event(
      uuid, text, jsonb, uuid, text, bigint, text, text, uuid
    ) rename to create_order_event_unrestricted;
  end if;
end;
$$;

revoke all on function public.create_order_event_unrestricted(
  uuid, text, jsonb, uuid, text, bigint, text, text, uuid
) from public, anon, authenticated, service_role;

create or replace function public.create_order_event(
  p_uid uuid,
  p_events text,
  p_desc jsonb,
  p_uid_venta uuid,
  p_nombre text,
  p_phonenumber bigint,
  p_descripcion text,
  p_created_at text,
  p_user uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_plan text;
  v_plan_expires_at timestamptz;
  v_active boolean;
begin
  select store.plan_id, store.plan_expires_at, store.active
    into v_plan, v_plan_expires_at, v_active
    from public.stores as store
   where store.id_uuid = p_uid;

  if not found or not coalesce(v_active, false) then
    raise exception 'La tienda no está activa'
      using errcode = '42501';
  end if;

  if v_plan is null
     or (v_plan_expires_at is not null and v_plan_expires_at <= now())
     or (v_plan = 'trial' and v_plan_expires_at is null) then
    raise exception 'El plan de la tienda venció o no está activado'
      using errcode = '42501';
  end if;

  return public.create_order_event_unrestricted(
    p_uid,
    p_events,
    p_desc,
    p_uid_venta,
    p_nombre,
    p_phonenumber,
    p_descripcion,
    p_created_at,
    p_user
  );
end;
$function$;

revoke all on function public.create_order_event(
  uuid, text, jsonb, uuid, text, bigint, text, text, uuid
) from public, anon, authenticated;
grant execute on function public.create_order_event(
  uuid, text, jsonb, uuid, text, bigint, text, text, uuid
) to anon, authenticated, service_role;

create or replace function public.reject_manual_trial_subscription()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $function$
begin
  if new.billing_period = 'trial' then
    raise exception 'La prueba gratuita se solicita una sola vez desde Welcome al crear la tienda'
      using errcode = '22023';
  end if;
  return new;
end;
$function$;

drop trigger if exists reject_manual_trial_subscription
  on public.store_subscriptions;
create trigger reject_manual_trial_subscription
  before insert on public.store_subscriptions
  for each row
  execute function public.reject_manual_trial_subscription();

revoke all on function public.reject_manual_trial_subscription()
  from public, anon, authenticated;

notify pgrst, 'reload schema';

commit;
