-- Agregados de Ventas: devuelve únicamente métricas, rankings y las últimas
-- 10 transacciones por moneda. No descarga el histórico completo de pedidos.
-- SECURITY INVOKER conserva las políticas RLS de orders, order_items,
-- order_shipping, order_payments y discount_codes.

create or replace function public.get_store_sales_dashboard(p_store_id uuid)
returns jsonb
language sql
stable
security invoker
set search_path = pg_catalog, public
as $function$
with purchases as materialized (
  select
    o.id,
    coalesce(o.external_order_id::text, o.id::text) as uid_venta,
    coalesce(o.customer_name, o.legacy_desc ->> 'people', '') as people,
    coalesce(o.customer_phone::text, o.legacy_desc ->> 'phonenumber', '') as phone,
    coalesce(o.total, 0)::numeric as total,
    coalesce(
      nullif(
        coalesce(o.currency, payment.currency, o.legacy_desc ->> 'moneda', ''),
        ''
      ),
      'CUP'
    ) as currency,
    coalesce(
      o.payment_method,
      payment.method,
      o.legacy_desc ->> 'pago',
      ''
    ) as payment_method,
    coalesce(
      o.fulfillment_location,
      o.shipping_zone,
      shipping.zone,
      o.legacy_desc ->> 'lugar',
      ''
    ) as delivery_place,
    coalesce(
      o.order_code,
      o.legacy_desc #>> '{code,name}',
      ''
    ) as discount_code,
    o.created_at
  from public.orders as o
  left join public.order_shipping as shipping
    on shipping.order_id = o.id
  left join lateral (
    select op.method, op.currency
    from public.order_payments as op
    where op.order_id = o.id
    order by (op.status = 'pending') desc, op.created_at asc
    limit 1
  ) as payment on true
  where o.store_id = p_store_id
    and coalesce(o.event_type, 'compra') = 'compra'
),
currencies as materialized (
  select distinct currency
  from purchases
),
-- Los meses se agrupan en la zona horaria operativa principal de RouMenu (Cuba).
month_calendar as (
  select month_start
  from generate_series(
    date_trunc('month', now() at time zone 'America/Havana') - interval '6 months',
    date_trunc('month', now() at time zone 'America/Havana'),
    interval '1 month'
  ) as months(month_start)
),
monthly as (
  select
    c.currency,
    to_char(m.month_start, 'YYYY-MM') as month,
    coalesce(sum(p.total), 0) as ingresos,
    count(p.id)::integer as pedidos
  from currencies as c
  cross join month_calendar as m
  left join purchases as p
    on p.currency = c.currency
   and date_trunc('month', p.created_at at time zone 'America/Havana') = m.month_start
  group by c.currency, m.month_start
),
summaries as (
  select
    currency,
    coalesce(sum(total), 0) as total_revenue,
    count(*)::bigint as total_orders,
    coalesce(
      sum(total) filter (
        where created_at >= now() - interval '24 hours'
      ),
      0
    ) as last_24h_revenue,
    count(*) filter (
      where nullif(discount_code, '') is null
    )::bigint as no_code_count,
    count(*) filter (
      where delivery_place = 'place'
    )::bigint as delivery_place_count
  from purchases
  group by currency
),
affiliates as (
  select
    currency,
    coalesce(nullif(discount_code, ''), '(directo)') as code,
    coalesce(sum(total), 0) as ingresos,
    count(*)::bigint as ventas,
    round(sum(total) / nullif(count(*), 0)) as ticket_promedio
  from purchases
  group by currency, coalesce(nullif(discount_code, ''), '(directo)')
),
product_sales as (
  select
    p.currency,
    coalesce(i.product_title, i.product_snapshot ->> 'title', 'Producto') as title,
    coalesce(sum(i.quantity), 0) as cant,
    coalesce(
      sum(coalesce(i.unit_price, 0) * coalesce(i.quantity, 0)),
      0
    ) as total
  from purchases as p
  join public.order_items as i
    on i.order_id = p.id
  group by
    p.currency,
    coalesce(i.product_title, i.product_snapshot ->> 'title', 'Producto')
),
code_sales as (
  select
    p.currency,
    p.discount_code as code,
    coalesce(sum(p.total), 0) as ingresos,
    count(*)::bigint as ventas,
    coalesce(max(dc.visits), 0)::bigint as visitas
  from purchases as p
  left join public.discount_codes as dc
    on dc.store_id = p_store_id
   and dc.code = p.discount_code
  where nullif(p.discount_code, '') is not null
  group by p.currency, p.discount_code
),
payment_sales as (
  select
    currency,
    case payment_method
      when 'cash' then 'Efectivo'
      when 'transfer' then 'Transferencia'
      when 'card' then 'Tarjeta'
      else payment_method
    end as name,
    count(*)::bigint as value
  from purchases
  group by currency, case payment_method
    when 'cash' then 'Efectivo'
    when 'transfer' then 'Transferencia'
    when 'card' then 'Tarjeta'
    else payment_method
  end
),
delivery_sales as (
  select
    currency,
    case delivery_place
      when 'Local' then 'Local'
      when 'place' then 'Domicilio'
      when 'pickup' then 'Recogida'
      else delivery_place
    end as name,
    count(*)::bigint as value
  from purchases
  group by currency, case delivery_place
    when 'Local' then 'Local'
    when 'place' then 'Domicilio'
    when 'pickup' then 'Recogida'
    else delivery_place
  end
),
ranked_recent as (
  select
    p.*,
    row_number() over (
      partition by p.currency
      order by p.created_at desc nulls last, p.id desc
    ) as position
  from purchases as p
),
recent_sales as (
  select
    r.currency,
    jsonb_agg(
      jsonb_build_object(
        'people', coalesce(nullif(r.people, ''), '—'),
        'pedido', coalesce(items.lines, '[]'::jsonb),
        'pago', r.payment_method,
        'lugar', r.delivery_place,
        'total', r.total,
        'created_at', r.created_at,
        'UID_Venta', r.uid_venta
      )
      order by r.created_at desc nulls last, r.id desc
    ) as rows
  from ranked_recent as r
  left join lateral (
    select jsonb_agg(
      jsonb_build_object(
        'title', coalesce(i.product_title, i.product_snapshot ->> 'title', 'Producto'),
        'Cant', coalesce(i.quantity, 0),
        'price', coalesce(i.unit_price, 0)
      )
      order by i.line_number
    ) as lines
    from public.order_items as i
    where i.order_id = r.id
  ) as items on true
  where r.position <= 10
  group by r.currency
)
select jsonb_build_object(
  'currencyOptions',
  coalesce(
    (select jsonb_agg(c.currency order by c.currency) from currencies as c),
    '[]'::jsonb
  ),
  'byCurrency',
  coalesce(
    (
      select jsonb_object_agg(
        c.currency,
        jsonb_build_object(
          'totalRevenue', coalesce(s.total_revenue, 0),
          'totalOrders', coalesce(s.total_orders, 0),
          'last24hRevenue', coalesce(s.last_24h_revenue, 0),
          'noCodeCount', coalesce(s.no_code_count, 0),
          'deliveryPlaceCount', coalesce(s.delivery_place_count, 0),
          'monthly',
            coalesce((
              select jsonb_agg(
                jsonb_build_object(
                  'month', m.month,
                  'ingresos', m.ingresos,
                  'pedidos', m.pedidos
                )
                order by m.month
              )
              from monthly as m
              where m.currency = c.currency
            ), '[]'::jsonb),
          'affiliates',
            coalesce((
              select jsonb_agg(
                jsonb_build_object(
                  'code', a.code,
                  'ingresos', a.ingresos,
                  'ventas', a.ventas,
                  'ticketPromedio', a.ticket_promedio
                )
                order by a.ingresos desc, a.code
              )
              from affiliates as a
              where a.currency = c.currency
            ), '[]'::jsonb),
          'products',
            coalesce((
              select jsonb_agg(
                jsonb_build_object(
                  'title', ranked.title,
                  'cant', ranked.cant,
                  'total', ranked.total
                )
                order by ranked.cant desc, ranked.title
              )
              from (
                select ps.title, ps.cant, ps.total
                from product_sales as ps
                where ps.currency = c.currency
                order by ps.cant desc, ps.title
                limit 6
              ) as ranked
            ), '[]'::jsonb),
          'codes',
            coalesce((
              select jsonb_agg(
                jsonb_build_object(
                  'code', cs.code,
                  'ingresos', cs.ingresos,
                  'ventas', cs.ventas,
                  'visitas', cs.visitas,
                  'conversion',
                    case
                      when cs.visitas > 0
                        then round((cs.ventas::numeric / cs.visitas) * 100, 1)::text
                      else null
                    end
                )
                order by cs.ingresos desc, cs.code
              )
              from code_sales as cs
              where cs.currency = c.currency
            ), '[]'::jsonb),
          'payments',
            coalesce((
              select jsonb_agg(
                jsonb_build_object('name', ps.name, 'value', ps.value)
                order by ps.name
              )
              from payment_sales as ps
              where ps.currency = c.currency
            ), '[]'::jsonb),
          'deliveries',
            coalesce((
              select jsonb_agg(
                jsonb_build_object('name', ds.name, 'value', ds.value)
                order by ds.name
              )
              from delivery_sales as ds
              where ds.currency = c.currency
            ), '[]'::jsonb),
          'recentPurchases',
            coalesce((
              select rs.rows
              from recent_sales as rs
              where rs.currency = c.currency
            ), '[]'::jsonb)
        )
      )
      from currencies as c
      left join summaries as s on s.currency = c.currency
    ),
    '{}'::jsonb
  ),
  'customerHistory',
  coalesce(
    (
      select jsonb_agg(
        jsonb_build_object(
          'events', 'compra',
          'phonenumber', p.phone,
          'nombre', p.people,
          'desc', jsonb_build_object(
            'total', p.total,
            'code', jsonb_build_object('name', p.discount_code)
          ),
          'created_at', p.created_at
        )
        order by p.created_at asc nulls first, p.id asc
      )
      from purchases as p
    ),
    '[]'::jsonb
  )
);
$function$;

revoke all on function public.get_store_sales_dashboard(uuid) from public;
revoke all on function public.get_store_sales_dashboard(uuid) from anon;
grant execute on function public.get_store_sales_dashboard(uuid) to authenticated;

comment on function public.get_store_sales_dashboard(uuid) is
  'Returns per-currency sales aggregates, top products, recent transactions and internal loyalty input. Runs as invoker so underlying RLS policies remain active.';
