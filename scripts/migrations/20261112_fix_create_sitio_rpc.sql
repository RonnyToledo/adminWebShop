-- CREATE OR REPLACE public.create_sitio
-- Same signature expected by adminWebShop route POST /api/tienda
-- Inserts matching columns only; registers store_members(owner).
-- Does not touch public.user.role.

begin;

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
  v_plan text := 'trial';
  v_plan_vence timestamptz;
  v_site public."Sitios"%rowtype;
begin
  if nullif(btrim(_name), '') is null then
    raise exception 'El nombre del sitio es obligatorio';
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

  if auth.uid() is not null and auth.uid() <> v_editor_uuid then
    raise exception 'No puedes crear un sitio para otro usuario';
  end if;

  select exists(
    select 1 from public."user" u where u.id = v_editor_uuid
  ) into v_user_exists;

  if not v_user_exists then
    raise exception 'El usuario editor no existe';
  end if;

  if nullif(btrim(_region), '') is not null then
    select r.country_code
      into v_region_country
      from public.regions r
     where r.region_code = btrim(_region)
       and coalesce(r.active, true) = true;
    if not found then
      raise exception 'La region indicada no existe o esta inactiva';
    end if;
    if nullif(btrim(_country), '') is not null
       and upper(btrim(_country)) <> upper(v_region_country) then
      raise exception 'La region no pertenece al pais indicado';
    end if;
  end if;

  select pc.duracion_dias
    into v_trial_dias
    from public.plan_config pc
   where pc.id = v_plan;
  if not found or v_trial_dias is null or v_trial_dias <= 0 then
    raise exception 'No existe una configuracion valida para el plan trial';
  end if;

  v_plan_vence := now() + make_interval(days => v_trial_dias);

  v_base_slug := lower(regexp_replace(coalesce(_name, ''), '\s+', '_', 'g'));
  v_base_slug := regexp_replace(v_base_slug, '[^a-z0-9_]', '', 'g');
  if v_base_slug = '' then
    v_base_slug := 'site';
  end if;

  perform pg_advisory_xact_lock(hashtext(v_base_slug));
  v_new_slug := v_base_slug;

  loop
    exit when not exists (
      select 1 from public."Sitios" s where s.sitioweb = v_new_slug
    );
    v_suffix := v_suffix + 1;
    v_new_slug := v_base_slug || '_' || v_suffix;
  end loop;

  insert into public."Sitios" (
    name, sitioweb, region, municipio, "Editor", email, stocks, cell,
    "urlPoster", parrrafo, domicilio, envios, tipo, login, active,
    plan, plan_vence
  ) values (
    btrim(_name), v_new_slug,
    nullif(btrim(_region), ''), nullif(btrim(_municipio), ''),
    v_editor_uuid, nullif(btrim(_email), ''),
    coalesce(_stocks, false), _cell,
    coalesce(nullif(btrim(_urlposter), ''),
      'https://res.cloudinary.com/dbgnyc842/image/upload/v1721753647/kiphxzqvoa66wisrc1qf.jpg'),
    _parrrafo, coalesce(_domicilio, false), _envios::text,
    _tipo, coalesce(_login, false), coalesce(_active, true),
    v_plan, v_plan_vence
  )
  returning * into v_site;

  if v_site."Editor" is not null then
    insert into public.store_members (store_id, user_id, store_role, invited_by)
    values (v_site."UUID", v_site."Editor", 'owner', v_site."Editor")
    on conflict (store_id, user_id) do nothing;
  end if;

  return query
    select v_site.id, v_site."UUID", v_site.name, v_site.sitioweb,
           v_site.region, v_site.municipio, v_site."Editor", v_site.email,
           v_site.stocks, v_site.cell, v_site.created_at,
           v_site.plan, v_site.plan_vence;
end;
$function$;

revoke all on function public.create_sitio(
  text, text, text, text, text, text, boolean, bigint, text, text, boolean, jsonb, text, boolean, boolean
) from public;
revoke all on function public.create_sitio(
  text, text, text, text, text, text, boolean, bigint, text, text, boolean, jsonb, text, boolean, boolean
) from anon;
grant execute on function public.create_sitio(
  text, text, text, text, text, text, boolean, bigint, text, text, boolean, jsonb, text, boolean, boolean
) to authenticated, service_role;

commit;
