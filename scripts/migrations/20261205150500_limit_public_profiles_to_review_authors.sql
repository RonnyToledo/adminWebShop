-- Public profile fields are visible only for authors of public reviews.
create or replace view public.public_user_profiles
with (security_barrier=true)
as
select u.id,u.name,u.image
from public."user" u
where exists(
 select 1 from public.store_comments sc
 where sc.user_id=u.id and public.is_public_store(sc.store_id)
)
or exists(
 select 1 from public.product_comments pc
 where pc.user_id=u.id and public.is_public_product(pc.product_id)
);
grant select on public.public_user_profiles to anon,authenticated;
