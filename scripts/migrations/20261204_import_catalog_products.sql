begin;

create or replace function public.import_catalog_products(
  _store_id uuid,
  _products jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  p jsonb;
  v_ordinality bigint;
  v_row bigint;
  v_title text;
  v_slug text;
  v_product_id text;
  v_created jsonb := '[]'::jsonb;
  v_errors jsonb := '[]'::jsonb;
  v_default_count bigint;
  v_invalid_default_count bigint;
  v_fractional_values boolean;
  v_plan_id text;
  v_plan_expires_at timestamptz;
  v_max_products integer;
  v_product_count bigint;
begin
  if auth.uid() is null or _store_id is null or not (
    exists (
      select 1
      from public.store_members as membership
      where membership.store_id = _store_id
        and membership.user_id = auth.uid()
        and membership.active is true
        and membership.store_role in ('owner', 'admin', 'editor')
    )
    or exists (
      select 1
      from public.stores as store
      where store.id_uuid = _store_id
        and store.editor_id = auth.uid()
    )
  ) then
    raise exception using
      errcode = '42501',
      message = 'No tienes permiso para importar en esta tienda';
  end if;

  if pg_catalog.jsonb_typeof(_products) is distinct from 'array'
    or pg_catalog.jsonb_array_length(_products) = 0 then
    raise exception using
      errcode = '22023',
      message = '_products debe ser una lista no vacía';
  end if;

  if pg_catalog.jsonb_array_length(_products) > 100 then
    raise exception using
      errcode = '22023',
      message = 'Cada solicitud admite hasta 100 productos';
  end if;

  select coalesce(store.plan_id, 'trial'), store.plan_expires_at
    into v_plan_id, v_plan_expires_at
  from public.stores as store
  where store.id_uuid = _store_id
  for update;

  if not found then
    raise exception using
      errcode = '22023',
      message = 'Tienda no encontrada';
  end if;

  if v_plan_expires_at is not null and v_plan_expires_at <= pg_catalog.now() then
    raise exception using
      errcode = '42501',
      message = 'El plan de la tienda ha vencido';
  end if;

  select config.max_productos
    into v_max_products
  from public.plan_config as config
  where config.id = v_plan_id;

  if not found then
    raise exception using
      errcode = '22023',
      message = 'No existe la configuración del plan de la tienda';
  end if;

  select count(*)
    into v_product_count
  from public.products as product
  where product.store_id = _store_id;

  for p, v_ordinality in
    select item.value, item.ordinality
    from pg_catalog.jsonb_array_elements(_products)
      with ordinality as item(value, ordinality)
  loop
    v_row := v_ordinality;
    v_title := null;

    begin
      if pg_catalog.jsonb_typeof(p) is distinct from 'object' then
        raise exception 'La fila debe ser un objeto JSON';
      end if;

      if coalesce(p->>'sourceRow', '') ~ '^[1-9][0-9]{0,8}$' then
        v_row := (p->>'sourceRow')::bigint;
      end if;
      v_title := nullif(pg_catalog.btrim(p->>'title'), '');

      if v_title is null then
        raise exception 'Falta el nombre';
      end if;
      if nullif(p->>'caja', '') is null then
        raise exception 'Falta la categoría';
      end if;
      if pg_catalog.jsonb_typeof(p->'product_variants') is distinct from 'array' then
        raise exception 'Las variantes deben estar en una lista';
      end if;

      select
        count(*) filter (where variant.default_variant is true),
        count(*) filter (
          where variant.default_variant is true
            and (variant.price is null or variant.price < 0)
        )
        into v_default_count, v_invalid_default_count
      from pg_catalog.jsonb_to_recordset(p->'product_variants')
        as variant(default_variant boolean, price double precision);

      if v_default_count <> 1 or v_invalid_default_count > 0 then
        raise exception 'Debe existir una sola variante principal con precio válido';
      end if;

      select pg_catalog.bool_or(
        (variant.old_price is not null and variant.old_price <> pg_catalog.trunc(variant.old_price))
        or (variant.stock is not null and variant.stock <> pg_catalog.trunc(variant.stock))
      )
        into v_fractional_values
      from pg_catalog.jsonb_to_recordset(p->'product_variants')
        as variant(old_price numeric, stock numeric);

      if coalesce(v_fractional_values, false) then
        raise exception 'Stock y precio anterior deben ser números enteros';
      end if;

      if v_max_products <> -1 and v_product_count >= v_max_products then
        raise exception 'Se alcanzó el límite de productos del plan';
      end if;

      v_slug := pg_catalog.btrim(
        pg_catalog.regexp_replace(
          pg_catalog.lower(v_title),
          '[^a-z0-9]+',
          '_',
          'g'
        ),
        '_'
      );
      if v_slug = '' then
        v_slug := 'producto';
      end if;

      perform pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended(v_slug, 0)
      );

      v_product_id := (
        public.create_product(
          _title := v_title,
          _default_moneda := nullif(p->>'default_moneda', '')::bigint,
          _caja := nullif(p->>'caja', '')::uuid,
          _venta := coalesce((p->>'venta')::boolean, true),
          _descripcion := p->>'descripcion',
          _span := coalesce((p->>'span')::boolean, false),
          _caracteristicas := case
            when p->'caracteristicas' is null
              or p->'caracteristicas' = 'null'::jsonb
              then '[]'
            else (p->'caracteristicas')::text
          end,
          _storeid := _store_id,
          _creado := pg_catalog.now(),
          _order := 10000 + v_row,
          _visible := coalesce((p->>'visible')::boolean, true),
          _publish_at := nullif(p->>'publish_at', '')::timestamptz
        )
      )->>'product_id';

      if v_product_id is null then
        raise exception 'La RPC no devolvió product_id';
      end if;

      insert into public.product_variants (
        product_id,
        label,
        attributes,
        price,
        old_price,
        stock,
        image,
        default_variant
      )
      select
        v_product_id,
        coalesce(variant.label, ''),
        coalesce(variant.attributes, '{}'::jsonb),
        coalesce(variant.price, 0),
        coalesce(variant.old_price, 0)::bigint,
        coalesce(variant.stock, 0)::bigint,
        nullif(variant.image, ''),
        coalesce(variant.default_variant, false)
      from pg_catalog.jsonb_to_recordset(p->'product_variants')
        as variant(
          label text,
          attributes jsonb,
          price double precision,
          old_price numeric,
          stock numeric,
          image text,
          default_variant boolean
        );

      v_product_count := v_product_count + 1;
      v_created := v_created || pg_catalog.jsonb_build_array(
        pg_catalog.jsonb_build_object(
          'row', v_row,
          'title', v_title,
          'productId', v_product_id
        )
      );
    exception when others then
      v_errors := v_errors || pg_catalog.jsonb_build_array(
        pg_catalog.jsonb_build_object(
          'row', v_row,
          'title', v_title,
          'message', sqlerrm
        )
      );
    end;
  end loop;

  return pg_catalog.jsonb_build_object(
    'created', pg_catalog.jsonb_array_length(v_created),
    'failed', pg_catalog.jsonb_array_length(v_errors),
    'results', v_created,
    'errors', v_errors
  );
end;
$function$;

revoke all on function public.import_catalog_products(uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.import_catalog_products(uuid, jsonb)
  to authenticated;

commit;
