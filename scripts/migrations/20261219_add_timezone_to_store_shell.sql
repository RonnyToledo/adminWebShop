-- 20261219: expose the store IANA timezone in the public shell RPC.
-- Applied to project Cafe. Additive change; preserves the RPC signature and existing payload.
CREATE OR REPLACE FUNCTION public.get_store_shell(tienda_slug text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  s public.stores%ROWTYPE;
  v_categories jsonb; v_products jsonb; v_blogs jsonb; v_codes jsonb;
  v_comments jsonb; v_currencies jsonb; v_schedule jsonb; v_region jsonb;
  v_events jsonb;
BEGIN
  SELECT * INTO s FROM public.stores
  WHERE slug=tienda_slug AND COALESCE(active,true) LIMIT 1;
  IF NOT FOUND THEN RETURN '{}'::jsonb; END IF;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id',c.id,'name',c.name,'description',c.description,'order',c.sort_order,
    'image',c.image_url,'active',c.active,'subtienda',c.is_substore,
    'premium',c.premium,'visitas',c.visitas
  ) ORDER BY c.sort_order NULLS LAST,c.created_at),'[]'::jsonb)
  INTO v_categories FROM public.categories c
  WHERE c.store_id=s.id_uuid AND c.active=true;

  SELECT COALESCE(jsonb_agg(to_jsonb(p)||jsonb_build_object(
    'productId',p.product_id,'storeId',p.store_id,'caja',p.category_id,
    'descripcion',p.description,'creado',p.created_at,'modified',p.updated_at,
    'order',p.sort_order,'caracteristicas',public.safe_jsonb(p.characteristics,'[]'::jsonb),
    'venta',p.for_sale,'default_moneda',p.default_currency_id,'favorito',p.favorite,
    'variants',COALESCE(v.variants,'[]'::jsonb),'selected_variant',v.selected_variant
  ) ORDER BY p.sort_order NULLS LAST,p.created_at DESC),'[]'::jsonb)
  INTO v_products
  FROM public.products p
  LEFT JOIN LATERAL (
    SELECT jsonb_agg(to_jsonb(pv) ORDER BY pv.default_variant DESC,pv.created_at) variants,
      (jsonb_agg(to_jsonb(pv) ORDER BY
        CASE WHEN pv.default_variant AND pv.stock>0 THEN 0 WHEN pv.stock>0 THEN 1
             WHEN pv.default_variant THEN 2 ELSE 3 END,pv.created_at))[1] selected_variant
    FROM public.product_variants pv WHERE pv.product_id=p.product_id
  ) v ON true
  WHERE p.store_id=s.id_uuid AND p.visible=true
    AND (p.publish_at IS NULL OR p.publish_at<=now());

  SELECT COALESCE(jsonb_agg(to_jsonb(b) ORDER BY b.created_at DESC),'[]'::jsonb)
  INTO v_blogs
  FROM (
    SELECT * FROM public.blogs
    WHERE ui_store=s.id_uuid AND COALESCE(published,true)
      AND (publish_at IS NULL OR publish_at<=now())
    ORDER BY created_at DESC
    LIMIT 3
  ) b;

  -- Eventos publicados de esta tienda; nunca se consulta la tabla legacy Events.
  SELECT COALESCE(
    jsonb_agg(to_jsonb(e) ORDER BY e.starts_at ASC),
    '[]'::jsonb
  )
  INTO v_events
  FROM public.events e
  WHERE e.store_id=s.id_uuid
    AND e.status='published';

  SELECT COALESCE(jsonb_agg(to_jsonb(d) ORDER BY d.expires_at),'[]'::jsonb)
  INTO v_codes FROM public.discount_codes d
  WHERE d.store_id=s.id_uuid AND d.expires_at>=now();

  SELECT jsonb_build_object(
    'promedio',COALESCE(AVG(c.rating),0),
    'total',COUNT(*)::int,
    'data',COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id',x.id,'comment',x.comment,'rating',x.rating,
        'created_at',x.created_at,'user_id',x.user_id,
        'user_name',CASE WHEN private.is_store_team_author(s.id_uuid,x.user_id) THEN s.name ELSE u.name END,
        'avatar_url',CASE WHEN private.is_store_team_author(s.id_uuid,x.user_id) THEN s.poster_url ELSE u.image END,
        'author_type',CASE WHEN private.is_store_team_author(s.id_uuid,x.user_id) THEN 'store' ELSE 'user' END,
        'replies',COALESCE((
          SELECT jsonb_agg(jsonb_build_object(
            'id',r.id,'cmt',r.cmt,'created_at',r.created_at,'user_id',r.user_id,
            'author_name_snapshot',CASE WHEN private.is_store_team_author(s.id_uuid,r.user_id) THEN s.name ELSE r.author_name_snapshot END,
            'user_name',CASE WHEN private.is_store_team_author(s.id_uuid,r.user_id) THEN s.name ELSE COALESCE(ru.name,r.author_name_snapshot,'Usuario') END,
            'avatar_url',CASE WHEN private.is_store_team_author(s.id_uuid,r.user_id) THEN s.poster_url ELSE ru.image END,
            'author_type',CASE WHEN private.is_store_team_author(s.id_uuid,r.user_id) THEN 'store' ELSE 'user' END,
            'parent_reply_id',r.parent_reply_id
          ) ORDER BY r.created_at,r.id)
          FROM public.replies r
          LEFT JOIN public.public_user_profiles ru ON ru.id=r.user_id
          WHERE r.id_comment=x.id AND r.status='published'
        ),'[]'::jsonb)
      ) ORDER BY x.created_at DESC)
      FROM (
        SELECT * FROM public.store_comments
        WHERE store_id=s.id_uuid AND status='published'
        ORDER BY created_at DESC
        LIMIT 3
      ) x
      LEFT JOIN public.public_user_profiles u ON u.id=x.user_id
    ),'[]'::jsonb)
  )
  INTO v_comments
  FROM public.store_comments c
  WHERE c.store_id=s.id_uuid AND c.status='published';

  SELECT COALESCE(jsonb_agg(to_jsonb(m) ORDER BY m.id),'[]'::jsonb)
  INTO v_currencies FROM public.monedas m WHERE m.ui_store=s.id_uuid;

  SELECT COALESCE(jsonb_agg(to_jsonb(h) ORDER BY h.dia,h.turno),'[]'::jsonb)
  INTO v_schedule FROM public.horarios h WHERE h.sitio_id=s.id_uuid;

  SELECT jsonb_build_object('region',r.region_code,'region_name',r.name,
    'municipio',s.municipality,'country',co.code,'country_name',co.name)
  INTO v_region FROM public.regions r
  LEFT JOIN public.countries co ON co.code=r.country_code
  WHERE r.region_code=s.region_code LIMIT 1;

  RETURN
    jsonb_build_object(
      'id',s.id,'UUID',s.id_uuid,'name',s.name,'color',s.color,'sitioweb',s.slug,
      'urlPoster',s.poster_url,'banner',s.banner_url,'parrrafo',s.description,
      'tipo',s.category_type,'region',COALESCE(v_region,'{}'::jsonb),
      'municipio',s.municipality,'direccion',s.address,'cell',s.phone,
      'email',s.email,'redes',to_jsonb(s.social_links),'contacto',to_jsonb(s.contacts),
      'envios',public.safe_jsonb(s.shipping_config,'null'::jsonb),
      'horario',COALESCE(v_schedule,'[]'::jsonb),'estadoHorario','{}'::jsonb,
      'categorias',COALESCE(v_categories,'[]'::jsonb),'products',COALESCE(v_products,'[]'::jsonb),
      'blogs',COALESCE(v_blogs,'[]'::jsonb),
      'eventos',COALESCE(v_events,'[]'::jsonb),
      'events',COALESCE(v_events,'[]'::jsonb),
      'codeDiscount',COALESCE(v_codes,'[]'::jsonb),
      'comentarios',COALESCE(v_comments,'{}'::jsonb),'monedas',COALESCE(v_currencies,'[]'::jsonb),
      'api_monedas',s.api_monedas,'active',s.active,'plan',s.plan_id,'billing_period',s.billing_period,'billing_currency',s.billing_currency,
      'plan_vence',s.plan_expires_at,'verified',s.verified,'created_at',s.created_at,
      'updated',s.updated_at,'visitas',s.visitas
    )
    || jsonb_build_object(
      'slug',s.slug,'store_id',s.id_uuid,'poster_url',s.poster_url,
      'banner_url',s.banner_url,'description',s.description,'category_type',s.category_type,
      'region_code',s.region_code,'municipality',s.municipality,'address',s.address,
      'phone',s.phone,'social_links',to_jsonb(s.social_links),'contacts',to_jsonb(s.contacts),
      'shipping_config',s.shipping_config,'categories',COALESCE(v_categories,'[]'::jsonb),
      'discount_codes',COALESCE(v_codes,'[]'::jsonb),'plan_id',s.plan_id,
      'plan_expires_at',s.plan_expires_at,'updated_at',s.updated_at,
      'stocks',s.stock_enabled,'domicilio',s.delivery_enabled,'cart_enabled',s.cart_enabled,
      'marketing',s.marketing,'login',s.login_enabled,
      'productEnStock',EXISTS(SELECT 1 FROM public.products p
        JOIN public.product_variants pv ON pv.product_id=p.product_id
        WHERE p.store_id=s.id_uuid AND p.visible AND pv.stock>0),
      'accept_orders_when_closed',s.accept_orders_when_closed,
      'timezone_name',s.timezone_name,
      'order_config',COALESCE(s.order_config,'{"mode":"detailed"}'::jsonb)
    )
    || jsonb_build_object(
      'edit',jsonb_build_object(
        'catalogLayout',s.catalog_layout,
        'category_hidden',s.hide_category_bar,
        'colorAutomatic',s.color_automatic,
        'minimalista',s.minimalist,
        'view_news',s.show_news
      )
    );
END;
$function$
;
