begin;

create table if not exists public.store_marketing_subscribers (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id_uuid) on delete cascade,
  email text not null,
  status text not null default 'pending'
    check (status in ('pending', 'confirmed', 'unsubscribed')),
  consent_at timestamptz not null default now(),
  confirmed_at timestamptz,
  unsubscribed_at timestamptz,
  confirmation_token_hash text unique,
  confirmation_token_expires_at timestamptz,
  unsubscribe_token_hash text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (store_id, email)
);

create index if not exists store_marketing_subscribers_store_status_idx
  on public.store_marketing_subscribers (store_id, status);

alter table public.store_marketing_subscribers enable row level security;

create policy "Store managers read confirmed marketing subscribers"
  on public.store_marketing_subscribers
  for select
  to authenticated
  using (
    status = 'confirmed'
    and (
      exists (
        select 1
        from public.store_members as membership
        where membership.store_id = store_marketing_subscribers.store_id
          and membership.user_id = (select auth.uid())
          and membership.active is true
          and membership.store_role in ('owner', 'admin')
      )
      or exists (
        select 1
        from public.stores as store
        where store.id_uuid = store_marketing_subscribers.store_id
          and store.editor_id = (select auth.uid())
      )
    )
  );

revoke all on table public.store_marketing_subscribers from anon, authenticated;
grant select on table public.store_marketing_subscribers to authenticated;

commit;
