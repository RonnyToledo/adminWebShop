-- Use epoch arithmetic so remaining days are correct beyond one calendar month.
create or replace view public.plan_status
with (security_invoker=true)
as
select
 s.id_uuid as "UUID",
 s.slug as sitioweb,
 s.name,
 s.editor_id as "Editor",
 s.plan_id as plan,
 s.plan_expires_at as plan_vence,
 s.active,
 pc.nombre as plan_nombre,
 pc.precio_mensual,
 pc.max_productos,
 case when s.plan_expires_at is not null
   then ceil(extract(epoch from (s.plan_expires_at-now()))/86400)::integer
   else null::integer end as dias_restantes,
 case when s.active is false then 'inactivo'::text
      when s.plan_expires_at is null or s.plan_expires_at>now() then 'activo'::text
      else 'vencido'::text end as estado,
 (select count(*) from public.products p where p.store_id=s.id_uuid) as productos_actuales,
 s.billing_period,
 s.billing_currency
from public.stores s
left join public.plan_config pc on pc.id=s.plan_id;
alter view public.plan_status set (security_invoker=true);
