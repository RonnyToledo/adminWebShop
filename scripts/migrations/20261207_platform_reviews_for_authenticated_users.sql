begin;

alter table public.platform_reviews
  alter column store_id drop not null,
  alter column store_name_snapshot drop not null,
  add column if not exists author_name_snapshot text;

alter table public.platform_reviews
  drop constraint if exists platform_reviews_store_id_fkey,
  add constraint platform_reviews_store_id_fkey
    foreign key (store_id)
    references public.stores(id_uuid)
    on delete set null;

create or replace function private.prepare_platform_review()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_owner_id uuid;
  v_profile_name text;
  v_author_name text;
begin
  if tg_op = 'INSERT' then
    v_owner_id := (select auth.uid());
    if v_owner_id is null then
      raise exception 'Debes iniciar sesión para enviar una opinión'
        using errcode = '42501';
    end if;

    select account.name
      into v_profile_name
    from public."user" as account
    where account.id = v_owner_id;

    select candidate.value
      into v_author_name
    from unnest(array[
      v_profile_name,
      auth.jwt() -> 'user_metadata' ->> 'full_name',
      auth.jwt() -> 'user_metadata' ->> 'name'
    ]) with ordinality as candidate(value, priority)
    where nullif(pg_catalog.btrim(candidate.value), '') is not null
      and candidate.value !~*
        '[[:alnum:]._%+-]+@[[:alnum:].-]+\.[[:alpha:]]{2,}'
      and candidate.value !~*
        '[[:xdigit:]]{8}(-[[:xdigit:]]{4}){3}-[[:xdigit:]]{12}'
    order by candidate.priority
    limit 1;

    new.id := pg_catalog.gen_random_uuid();
    new.owner_user_id := v_owner_id;
    new.store_id := null;
    new.store_name_snapshot := null;
    new.author_name_snapshot := pg_catalog.left(
      coalesce(v_author_name, 'Usuario de RouMenu'),
      80
    );
    new.status := 'pending';
    new.is_featured := false;
    new.moderation_note := null;
    new.moderated_by := null;
    new.moderated_at := null;
    new.created_at := pg_catalog.now();
    new.updated_at := pg_catalog.now();
    return new;
  end if;

  if (select auth.role()) = 'service_role' then
    new.updated_at := pg_catalog.now();
    if new.status is distinct from old.status then
      new.moderated_by := (select auth.uid());
      new.moderated_at := pg_catalog.now();
    end if;
    return new;
  end if;

  if public.is_platform_admin() then
    if old.owner_user_id is not distinct from (select auth.uid())
      and new.id is not distinct from old.id
      and new.owner_user_id is not distinct from old.owner_user_id
      and new.store_id is not distinct from old.store_id
      and new.store_name_snapshot is not distinct from old.store_name_snapshot
      and new.author_name_snapshot is not distinct from old.author_name_snapshot
      and new.status is not distinct from old.status
      and new.is_featured is not distinct from old.is_featured
      and new.moderation_note is not distinct from old.moderation_note
      and new.moderated_by is not distinct from old.moderated_by
      and new.moderated_at is not distinct from old.moderated_at
      and new.created_at is not distinct from old.created_at
    then
      new.status := 'pending';
      new.is_featured := false;
      new.moderation_note := null;
      new.moderated_by := null;
      new.moderated_at := null;
    else
      new.updated_at := pg_catalog.now();
      if new.status is distinct from old.status then
        new.moderated_by := (select auth.uid());
        new.moderated_at := pg_catalog.now();
      end if;
      return new;
    end if;
  else
    if old.owner_user_id is distinct from (select auth.uid()) then
      raise exception 'Solo puedes modificar tu propia opinión'
        using errcode = '42501';
    end if;

    if new.id is distinct from old.id
      or new.owner_user_id is distinct from old.owner_user_id
      or new.store_id is distinct from old.store_id
      or new.store_name_snapshot is distinct from old.store_name_snapshot
      or new.author_name_snapshot is distinct from old.author_name_snapshot
      or new.status is distinct from old.status
      or new.is_featured is distinct from old.is_featured
      or new.moderation_note is distinct from old.moderation_note
      or new.moderated_by is distinct from old.moderated_by
      or new.moderated_at is distinct from old.moderated_at
      or new.created_at is distinct from old.created_at
    then
      raise exception 'No puedes modificar los campos de control de la opinión'
        using errcode = '42501';
    end if;

    new.status := 'pending';
    new.is_featured := false;
    new.moderation_note := null;
    new.moderated_by := null;
    new.moderated_at := null;
  end if;

  new.updated_at := pg_catalog.now();
  return new;
end;
$function$;

alter table public.platform_reviews enable row level security;

drop policy if exists platform_reviews_owner_insert
  on public.platform_reviews;
create policy platform_reviews_owner_insert
  on public.platform_reviews
  for insert
  to authenticated
  with check (owner_user_id = (select auth.uid()));

drop policy if exists platform_reviews_owner_read_own
  on public.platform_reviews;
create policy platform_reviews_owner_read_own
  on public.platform_reviews
  for select
  to authenticated
  using (owner_user_id = (select auth.uid()));

drop policy if exists platform_reviews_owner_update_pending
  on public.platform_reviews;
create policy platform_reviews_owner_update_pending
  on public.platform_reviews
  for update
  to authenticated
  using (owner_user_id = (select auth.uid()))
  with check (owner_user_id = (select auth.uid()));

drop policy if exists platform_reviews_owner_delete
  on public.platform_reviews;
create policy platform_reviews_owner_delete
  on public.platform_reviews
  for delete
  to authenticated
  using (owner_user_id = (select auth.uid()));

drop policy if exists platform_reviews_public_read_published
  on public.platform_reviews;

revoke all privileges on table public.platform_reviews
  from public, anon, authenticated;
revoke all privileges (
  id,
  owner_user_id,
  store_id,
  store_name_snapshot,
  author_name_snapshot,
  rating,
  would_recommend,
  headline,
  review_text,
  status,
  is_featured,
  moderation_note,
  moderated_by,
  moderated_at,
  created_at,
  updated_at
) on table public.platform_reviews
  from public, anon, authenticated;
grant select, insert, update, delete
  on table public.platform_reviews
  to authenticated;

create or replace view public.public_platform_reviews
with (security_barrier = true, security_invoker = false)
as
select
  review.id,
  public_author.name as store_name,
  review.rating,
  review.would_recommend,
  review.headline,
  review.review_text,
  review.is_featured,
  review.created_at,
  public_author.name as author_name
from public.platform_reviews as review
cross join lateral (
  select coalesce(
    nullif(pg_catalog.btrim(review.author_name_snapshot), ''),
    nullif(pg_catalog.btrim(review.store_name_snapshot), '')
  ) as candidate
) as name_candidate
cross join lateral (
  select case
    when name_candidate.candidate is null
      or name_candidate.candidate ~*
        '[[:alnum:]._%+-]+@[[:alnum:].-]+\.[[:alpha:]]{2,}'
      or name_candidate.candidate ~*
        '[[:xdigit:]]{8}(-[[:xdigit:]]{4}){3}-[[:xdigit:]]{12}'
      then 'Usuario de RouMenu'
    else pg_catalog.left(name_candidate.candidate, 80)
  end as name
) as public_author
where review.status = 'published';

revoke all privileges on table public.public_platform_reviews
  from public, anon, authenticated;
grant select on table public.public_platform_reviews
  to anon, authenticated;

create or replace function public.get_random_public_platform_reviews()
returns table (
  id uuid,
  store_name text,
  rating smallint,
  would_recommend boolean,
  headline text,
  review_text text,
  is_featured boolean,
  created_at timestamptz,
  author_name text
)
language sql
volatile
security invoker
set search_path = ''
as $function$
  select
    public_review.id,
    public_review.store_name,
    public_review.rating,
    public_review.would_recommend,
    public_review.headline,
    public_review.review_text,
    public_review.is_featured,
    public_review.created_at,
    public_review.author_name
  from public.public_platform_reviews as public_review
  order by pg_catalog.random()
  limit (3 + pg_catalog.floor(pg_catalog.random() * 3))::integer
$function$;

revoke all privileges
  on function public.get_random_public_platform_reviews()
  from public;
grant execute
  on function public.get_random_public_platform_reviews()
  to anon, authenticated;

commit;
