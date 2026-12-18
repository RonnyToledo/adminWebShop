-- ============================================================================
-- Opiniones comerciales (tienda y producto) + respuestas
-- ----------------------------------------------------------------------------
-- Cierra el ciclo de vida completo:
--   * lectura pública solo de registros publicados de tiendas/productos públicos
--   * autor: crear, leer sus propios registros, editar y eliminar
--   * propietario titular (stores.editor_id): moderar y eliminar por RPC
--   * edición de contenido reservada a los planes Pro/Business
--     (plan_features.feature_key = 'reviews_edit')
--   * auditoría de moderación, edición y borrado
--   * cascada de estados al rechazar y cascada de borrado por FKs
--
-- Tablas implicadas (no se mezclan con platform_reviews):
--   public.store_comments
--   public.product_comments
--   public.replies
--   public.replies_coment
--
-- La migración es autocontenida: elimina todas las políticas anteriores de
-- esas cuatro tablas y las reemplaza por las de este archivo.
-- ============================================================================

begin;

-- ----------------------------------------------------------------------------
-- 1. Tabla auxiliar de auditoría
-- ----------------------------------------------------------------------------
create table if not exists public.commercial_review_audit (
  id bigint generated always as identity primary key,
  kind text not null check (
    kind in ('store', 'product', 'store_reply', 'product_reply')
  ),
  record_id bigint not null,
  store_id uuid not null references public.stores(id_uuid) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null check (
    action in ('moderate', 'edit_content', 'edit_reply', 'delete')
  ),
  old_content jsonb,
  new_content jsonb,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists commercial_review_audit_record_idx
  on public.commercial_review_audit (kind, record_id, created_at desc);

create index if not exists commercial_review_audit_store_idx
  on public.commercial_review_audit (store_id, created_at desc);

alter table public.commercial_review_audit enable row level security;

-- ----------------------------------------------------------------------------
-- 2. Feature comercial reviews_edit (solo Pro y Business)
-- ----------------------------------------------------------------------------
do $$
declare
  v_plan record;
  v_enabled boolean;
begin
  for v_plan in select id from public.subscription_plans loop
    v_enabled := v_plan.id in ('pro', 'business');

    update public.plan_features
    set enabled = v_enabled,
        description = 'Edición de opiniones y respuestas comerciales'
    where plan_id = v_plan.id
      and feature_key = 'reviews_edit';

    if not found then
      insert into public.plan_features (
        plan_id,
        feature_key,
        enabled,
        description
      )
      values (
        v_plan.id,
        'reviews_edit',
        v_enabled,
        'Edición de opiniones y respuestas comerciales'
      );
    end if;
  end loop;
end;
$$;

-- ----------------------------------------------------------------------------
-- 3. Helpers de visibilidad pública y autorización
--    (compatibles con el esquema normalizado stores/products/categories)
-- ----------------------------------------------------------------------------
create or replace function public.is_public_store(p_store_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.stores s
    where s.id_uuid = p_store_id
      and s.active is true
      and (s.plan_expires_at is null or s.plan_expires_at > now())
  );
$$;

create or replace function public.is_public_product(p_product_id text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.products p
    left join public.categories c
      on c.id = p.category_id
     and c.store_id = p.store_id
    where p.product_id = p_product_id
      and p.visible is true
      and coalesce(p.for_sale, true)
      and (p.publish_at is null or p.publish_at <= now())
      and public.is_public_store(p.store_id)
      and (
        p.category_id is null
        or (
          c.active is true
          and (
            c.premium is not true
            or coalesce(public.get_premium_status(p.store_id), false)
          )
        )
      )
  );
$$;

create or replace function public.reviews_is_store_owner(p_store_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.stores s
    where s.id_uuid = p_store_id
      and s.editor_id = (select auth.uid())
  );
$$;

create or replace function public.reviews_store_has_feature(
  p_store_id uuid,
  p_feature_key text
)
returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_enabled boolean;
  v_has_subscription boolean;
begin
  select f.enabled
  into v_enabled
  from public.store_subscriptions s
  join public.plan_features f on f.plan_id = s.plan_id
  where s.store_id = p_store_id
    and s.status in ('active', 'trial')
    and s.starts_at <= now()
    and (s.expires_at is null or s.expires_at > now())
    and f.feature_key = p_feature_key
  order by s.created_at desc
  limit 1;

  if found then
    return coalesce(v_enabled, false);
  end if;

  select exists (
    select 1
    from public.store_subscriptions s
    where s.store_id = p_store_id
  ) into v_has_subscription;

  -- Si ya existe historial de suscripciones, no conceder por un plan viejo.
  if v_has_subscription then
    return false;
  end if;

  select f.enabled
  into v_enabled
  from public.stores st
  join public.plan_features f on f.plan_id = st.plan_id
  where st.id_uuid = p_store_id
    and (st.plan_expires_at is null or st.plan_expires_at > now())
    and f.feature_key = p_feature_key
  limit 1;

  return coalesce(v_enabled, false);
end;
$$;

create or replace function public.reviews_store_of_product(p_product_id text)
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p.store_id
  from public.products p
  where p.product_id = p_product_id
  limit 1;
$$;

create or replace function public.reviews_store_of_product_comment(
  p_comment_id bigint
)
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p.store_id
  from public.product_comments c
  join public.products p on p.product_id = c.product_id
  where c.id = p_comment_id
  limit 1;
$$;

create or replace function public.reviews_store_of_store_reply(p_reply_id bigint)
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select c.store_id
  from public.replies r
  join public.store_comments c on c.id = r.id_comment
  where r.id = p_reply_id
  limit 1;
$$;

create or replace function public.reviews_store_of_product_reply(p_reply_id bigint)
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p.store_id
  from public.replies_coment r
  join public.product_comments c on c.id = r.id_comment
  join public.products p on p.product_id = c.product_id
  where r.id = p_reply_id
  limit 1;
$$;

create or replace function public.reviews_is_published_store_comment(
  p_comment_id bigint
)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.store_comments c
    where c.id = p_comment_id
      and c.status = 'published'
  );
$$;

create or replace function public.reviews_is_published_product_comment(
  p_comment_id bigint
)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.product_comments c
    where c.id = p_comment_id
      and c.status = 'published'
  );
$$;

create or replace function public.reviews_is_published_store_reply(
  p_reply_id bigint
)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.replies r
    where r.id = p_reply_id
      and r.status = 'published'
  );
$$;

create or replace function public.reviews_is_published_product_reply(
  p_reply_id bigint
)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.replies_coment r
    where r.id = p_reply_id
      and r.status = 'published'
  );
$$;

-- ----------------------------------------------------------------------------
-- 4. Trigger de preparación, edición y moderación
-- ----------------------------------------------------------------------------
create or replace function public.prepare_commercial_review_record()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := (select auth.uid());
  v_is_service boolean := (select auth.role()) = 'service_role';
  v_store_id uuid;
  v_is_owner boolean := false;
  v_is_author boolean := false;
  v_content_changed boolean := false;
  v_edit_rpc boolean :=
    coalesce(current_setting('app.commercial_review_edit', true), '') = 'on';
  v_author_name text;
begin
  if tg_op = 'INSERT' then
    if tg_table_name = 'store_comments' then
      v_store_id := new.store_id;
    elsif tg_table_name = 'product_comments' then
      v_store_id := public.reviews_store_of_product(new.product_id);
    elsif tg_table_name = 'replies' then
      select c.store_id into v_store_id
      from public.store_comments c
      where c.id = new.id_comment;
    elsif tg_table_name = 'replies_coment' then
      v_store_id := public.reviews_store_of_product_comment(new.id_comment);
    end if;

    -- Toda creación nace pendiente, incluso si el cliente intenta otro estado.
    new.status := 'pending';
    new.updated_at := now();
    new.moderated_by := null;
    new.moderated_at := null;
    new.moderation_note := null;
    new.is_featured := coalesce(new.is_featured, false);

    if new.user_id is null and v_uid is not null then
      new.user_id := v_uid;
    end if;

    select coalesce(
      nullif(pg_catalog.btrim(u.name), ''),
      nullif(pg_catalog.split_part(coalesce(u.email, ''), '@', 1), ''),
      'Usuario'
    )
    into v_author_name
    from public."user" u
    where u.id = new.user_id;

    -- Para cuentas autenticadas prevalece el nombre confiable del perfil.
    if v_uid is not null and new.user_id is not distinct from v_uid then
      new.author_name_snapshot := coalesce(v_author_name, 'Usuario');
    else
      new.author_name_snapshot := coalesce(
        v_author_name,
        nullif(pg_catalog.btrim(new.author_name_snapshot), ''),
        'Usuario'
      );
    end if;

    -- El contenido solo puede crearse sobre tiendas/productos públicos.
    if tg_table_name = 'store_comments' then
      if not public.is_public_store(new.store_id) then
        raise exception 'La tienda no está disponible para recibir opiniones.'
          using errcode = '42501';
      end if;
    elsif tg_table_name = 'product_comments' then
      if not public.is_public_product(new.product_id) then
        raise exception 'El producto no está disponible para recibir opiniones.'
          using errcode = '42501';
      end if;
    elsif tg_table_name = 'replies' then
      if not public.is_public_store(v_store_id) then
        raise exception 'La tienda no está disponible para recibir respuestas.'
          using errcode = '42501';
      end if;
    elsif tg_table_name = 'replies_coment' then
      if not public.is_public_product((
        select c.product_id from public.product_comments c where c.id = new.id_comment
      )) then
        raise exception 'El producto no está disponible para recibir respuestas.'
          using errcode = '42501';
      end if;
    end if;

    -- Una respuesta solo puede nacer bajo una opinión y un padre publicados.
    if tg_table_name = 'replies' then
      if not public.reviews_is_published_store_comment(new.id_comment) then
        raise exception 'La opinión de tienda no está publicada.'
          using errcode = '42501';
      end if;
      if new.parent_reply_id is not null
         and not public.reviews_is_published_store_reply(new.parent_reply_id) then
        raise exception 'La respuesta padre no está publicada.'
          using errcode = '42501';
      end if;
    elsif tg_table_name = 'replies_coment' then
      if not public.reviews_is_published_product_comment(new.id_comment) then
        raise exception 'La opinión de producto no está publicada.'
          using errcode = '42501';
      end if;
      if new.parent_reply_id is not null
         and not public.reviews_is_published_product_reply(new.parent_reply_id) then
        raise exception 'La respuesta padre no está publicada.'
          using errcode = '42501';
      end if;
    end if;

    return new;
  end if;

  -- ---------------------------- UPDATE --------------------------------------
  -- La autorización usa siempre el registro original.
  if tg_table_name = 'store_comments' then
    v_store_id := old.store_id;
  elsif tg_table_name = 'product_comments' then
    v_store_id := public.reviews_store_of_product(old.product_id);
  elsif tg_table_name = 'replies' then
    select c.store_id into v_store_id
    from public.store_comments c
    where c.id = old.id_comment;
  elsif tg_table_name = 'replies_coment' then
    v_store_id := public.reviews_store_of_product_comment(old.id_comment);
  end if;

  -- Identidad y relaciones inmutables para cualquier actor.
  new.id := old.id;
  new.user_id := old.user_id;
  new.created_at := old.created_at;
  new.author_name_snapshot := old.author_name_snapshot;

  if tg_table_name in ('store_comments', 'product_comments') then
    if tg_table_name = 'store_comments' then
      new.store_id := old.store_id;
    else
      new.product_id := old.product_id;
    end if;
    v_content_changed :=
      new.comment is distinct from old.comment
      or new.rating is distinct from old.rating;
  else
    new.id_comment := old.id_comment;
    new.parent_reply_id := old.parent_reply_id;
    v_content_changed := new.cmt is distinct from old.cmt;
  end if;

  -- Contexto de servicio (service_role o SQL de mantenimiento).
  if v_is_service or v_uid is null then
    new.updated_at := now();
    if new.status is distinct from old.status then
      new.moderated_by := coalesce(new.moderated_by, v_uid);
      new.moderated_at := coalesce(new.moderated_at, now());
    end if;
    return new;
  end if;

  v_is_author := old.user_id is not distinct from v_uid;

  if v_store_id is not null then
    v_is_owner := public.reviews_is_store_owner(v_store_id);
  end if;

  -- El propietario titular conserva prioridad incluso si también es autor.
  if v_is_owner then
    -- El propietario solo puede editar contenido a través de las RPC, que
    -- validan el plan Pro/Business y dejan auditoría.
    if v_content_changed and not v_edit_rpc then
      raise exception
        'La edición de opiniones requiere la función reviews_edit del plan Pro o Business.'
        using errcode = '42501';
    end if;

    if new.status is distinct from old.status then
      if new.status = 'pending' and v_content_changed then
        new.moderated_by := null;
        new.moderated_at := null;
        new.moderation_note := null;
      else
        new.moderated_by := v_uid;
        new.moderated_at := now();
      end if;
    end if;
  elsif v_is_author then
    -- Edición del autor: vuelve a pendiente y reinicia la moderación.
    new.status := 'pending';
    new.moderated_by := null;
    new.moderated_at := null;
    new.moderation_note := null;
    new.is_featured := old.is_featured;
  else
    raise exception 'No autorizado para modificar esta opinión.'
      using errcode = '42501';
  end if;

  new.updated_at := now();
  return new;
end;
$$;

do $$
declare
  v_trigger record;
begin
  for v_trigger in
    select event_object_table, trigger_name
    from information_schema.triggers
    where trigger_schema = 'public'
      and event_object_table in (
        'store_comments',
        'product_comments',
        'replies',
        'replies_coment'
      )
      and action_statement ilike '%prepare_commercial_review_record%'
  loop
    execute format(
      'drop trigger if exists %I on public.%I',
      v_trigger.trigger_name,
      v_trigger.event_object_table
    );
  end loop;
end;
$$;

create trigger trg_prepare_commercial_review
before insert or update on public.store_comments
for each row execute function public.prepare_commercial_review_record();

create trigger trg_prepare_commercial_review
before insert or update on public.product_comments
for each row execute function public.prepare_commercial_review_record();

create trigger trg_prepare_commercial_review
before insert or update on public.replies
for each row execute function public.prepare_commercial_review_record();

create trigger trg_prepare_commercial_review
before insert or update on public.replies_coment
for each row execute function public.prepare_commercial_review_record();

-- ----------------------------------------------------------------------------
-- 5. Cascada de estado al rechazar (nunca republica automáticamente)
-- ----------------------------------------------------------------------------
create or replace function public.reviews_propagate_rejection()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.status = 'rejected' and old.status is distinct from new.status then
    if tg_table_name = 'store_comments' then
      update public.replies
      set status = 'rejected',
          moderation_note = coalesce(
            moderation_note,
            'Rechazada junto con la opinión de tienda.'
          ),
          moderated_by = coalesce(moderated_by, (select auth.uid())),
          moderated_at = coalesce(moderated_at, now()),
          updated_at = now()
      where id_comment = new.id
        and status <> 'rejected';

    elsif tg_table_name = 'product_comments' then
      update public.replies_coment
      set status = 'rejected',
          moderation_note = coalesce(
            moderation_note,
            'Rechazada junto con la opinión de producto.'
          ),
          moderated_by = coalesce(moderated_by, (select auth.uid())),
          moderated_at = coalesce(moderated_at, now()),
          updated_at = now()
      where id_comment = new.id
        and status <> 'rejected';

    elsif tg_table_name = 'replies' then
      update public.replies
      set status = 'rejected',
          moderation_note = coalesce(
            moderation_note,
            'Rechazada junto con su respuesta padre.'
          ),
          moderated_by = coalesce(moderated_by, (select auth.uid())),
          moderated_at = coalesce(moderated_at, now()),
          updated_at = now()
      where parent_reply_id = new.id
        and status <> 'rejected';

    elsif tg_table_name = 'replies_coment' then
      update public.replies_coment
      set status = 'rejected',
          moderation_note = coalesce(
            moderation_note,
            'Rechazada junto con su respuesta padre.'
          ),
          moderated_by = coalesce(moderated_by, (select auth.uid())),
          moderated_at = coalesce(moderated_at, now()),
          updated_at = now()
      where parent_reply_id = new.id
        and status <> 'rejected';
    end if;
  end if;

  return null;
end;
$$;

drop trigger if exists trg_reviews_propagate_rejection
  on public.store_comments;
drop trigger if exists trg_reviews_propagate_rejection
  on public.product_comments;
drop trigger if exists trg_reviews_propagate_rejection
  on public.replies;
drop trigger if exists trg_reviews_propagate_rejection
  on public.replies_coment;

create trigger trg_reviews_propagate_rejection
after update of status on public.store_comments
for each row execute function public.reviews_propagate_rejection();

create trigger trg_reviews_propagate_rejection
after update of status on public.product_comments
for each row execute function public.reviews_propagate_rejection();

create trigger trg_reviews_propagate_rejection
after update of status on public.replies
for each row execute function public.reviews_propagate_rejection();

create trigger trg_reviews_propagate_rejection
after update of status on public.replies_coment
for each row execute function public.reviews_propagate_rejection();

-- Los triggers antiguos propagaban cualquier cambio de estado y podían
-- republicar hijos al aprobar el padre. La nueva cascada solo propaga rechazos.
drop trigger if exists trg_sync_store_reply_children_status
  on public.replies;
drop trigger if exists trg_sync_product_reply_children_status
  on public.replies_coment;

-- Mantener validación de relación padre/opinión, pero no bloquear cambios de
-- estado/contenido (la cascada de rechazo actualiza status).
drop trigger if exists trg_validate_store_reply_parent
  on public.replies;
drop trigger if exists trg_validate_product_reply_parent
  on public.replies_coment;

do $$
begin
  if exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'validate_store_reply_parent'
  ) then
    create trigger trg_validate_store_reply_parent
    before insert or update of parent_reply_id, id_comment
    on public.replies
    for each row
    execute function public.validate_store_reply_parent();
  end if;

  if exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'validate_product_reply_parent'
  ) then
    create trigger trg_validate_product_reply_parent
    before insert or update of parent_reply_id, id_comment
    on public.replies_coment
    for each row
    execute function public.validate_product_reply_parent();
  end if;
end;
$$;

-- ----------------------------------------------------------------------------
-- 6. Auditoría de borrados directos (autor/propietario)
-- ----------------------------------------------------------------------------
create or replace function public.audit_commercial_review_delete()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_store_id uuid;
  v_kind text;
  v_skip boolean :=
    coalesce(current_setting('app.commercial_review_audit_skip', true), '') = 'on';
begin
  if v_skip then
    return old;
  end if;

  if tg_table_name = 'store_comments' then
    v_kind := 'store';
    v_store_id := old.store_id;
  elsif tg_table_name = 'product_comments' then
    v_kind := 'product';
    v_store_id := public.reviews_store_of_product(old.product_id);
  elsif tg_table_name = 'replies' then
    v_kind := 'store_reply';
    select c.store_id into v_store_id
    from public.store_comments c
    where c.id = old.id_comment;
  elsif tg_table_name = 'replies_coment' then
    v_kind := 'product_reply';
    v_store_id := public.reviews_store_of_product_comment(old.id_comment);
  end if;

  if v_store_id is not null then
    insert into public.commercial_review_audit (
      kind, record_id, store_id, actor_id, action, old_content, new_content, note
    ) values (
      v_kind,
      old.id,
      v_store_id,
      (select auth.uid()),
      'delete',
      to_jsonb(old),
      null,
      null
    );
  end if;

  return old;
end;
$$;

drop trigger if exists trg_audit_commercial_review_delete on public.store_comments;
drop trigger if exists trg_audit_commercial_review_delete on public.product_comments;
drop trigger if exists trg_audit_commercial_review_delete on public.replies;
drop trigger if exists trg_audit_commercial_review_delete on public.replies_coment;

create trigger trg_audit_commercial_review_delete
after delete on public.store_comments
for each row execute function public.audit_commercial_review_delete();

create trigger trg_audit_commercial_review_delete
after delete on public.product_comments
for each row execute function public.audit_commercial_review_delete();

create trigger trg_audit_commercial_review_delete
after delete on public.replies
for each row execute function public.audit_commercial_review_delete();

create trigger trg_audit_commercial_review_delete
after delete on public.replies_coment
for each row execute function public.audit_commercial_review_delete();

-- ----------------------------------------------------------------------------
-- 7. Cascada de borrado y relación padre-hija dentro de la misma opinión
-- ----------------------------------------------------------------------------
do $$
declare
  v_constraint record;
begin
  -- replies.id_comment -> store_comments(id)
  for v_constraint in
    select con.conname
    from pg_constraint con
    where con.conrelid = 'public.replies'::regclass
      and con.contype = 'f'
      and con.conkey = array[
        (
          select att.attnum
          from pg_attribute att
          where att.attrelid = 'public.replies'::regclass
            and att.attname = 'id_comment'
        )
      ]
  loop
    execute format(
      'alter table public.replies drop constraint %I',
      v_constraint.conname
    );
  end loop;

  -- replies.parent_reply_id -> replies(id) (simple o compuesta)
  for v_constraint in
    select con.conname
    from pg_constraint con
    where con.conrelid = 'public.replies'::regclass
      and con.contype = 'f'
      and (
        select att.attname
        from pg_attribute att
        where att.attrelid = 'public.replies'::regclass
          and att.attname = 'parent_reply_id'
      ) = any (
        select att2.attname
        from pg_attribute att2
        where att2.attrelid = 'public.replies'::regclass
          and att2.attnum = any(con.conkey)
      )
  loop
    execute format(
      'alter table public.replies drop constraint %I',
      v_constraint.conname
    );
  end loop;

  -- replies_coment.id_comment -> product_comments(id)
  for v_constraint in
    select con.conname
    from pg_constraint con
    where con.conrelid = 'public.replies_coment'::regclass
      and con.contype = 'f'
      and con.conkey = array[
        (
          select att.attnum
          from pg_attribute att
          where att.attrelid = 'public.replies_coment'::regclass
            and att.attname = 'id_comment'
        )
      ]
  loop
    execute format(
      'alter table public.replies_coment drop constraint %I',
      v_constraint.conname
    );
  end loop;

  -- replies_coment.parent_reply_id -> replies_coment(id) (simple o compuesta)
  for v_constraint in
    select con.conname
    from pg_constraint con
    where con.conrelid = 'public.replies_coment'::regclass
      and con.contype = 'f'
      and (
        select att.attname
        from pg_attribute att
        where att.attrelid = 'public.replies_coment'::regclass
          and att.attname = 'parent_reply_id'
      ) = any (
        select att2.attname
        from pg_attribute att2
        where att2.attrelid = 'public.replies_coment'::regclass
          and att2.attnum = any(con.conkey)
      )
  loop
    execute format(
      'alter table public.replies_coment drop constraint %I',
      v_constraint.conname
    );
  end loop;
end;
$$;

-- Soporte para FKs compuestas (id, id_comment).
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'replies_id_comment_unique'
      and conrelid = 'public.replies'::regclass
  ) then
    alter table public.replies
      add constraint replies_id_comment_unique unique (id, id_comment);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'replies_coment_id_comment_unique'
      and conrelid = 'public.replies_coment'::regclass
  ) then
    alter table public.replies_coment
      add constraint replies_coment_id_comment_unique unique (id, id_comment);
  end if;
end;
$$;

alter table public.replies
  drop constraint if exists replies_id_comment_fkey;
alter table public.replies
  drop constraint if exists replies_parent_same_comment_fkey;
alter table public.replies
  drop constraint if exists replies_parent_reply_cascade_fkey;
alter table public.replies_coment
  drop constraint if exists replies_coment_id_comment_fkey;
alter table public.replies_coment
  drop constraint if exists replies_coment_parent_same_comment_fkey;
alter table public.replies_coment
  drop constraint if exists replies_coment_parent_reply_cascade_fkey;

alter table public.replies
  add constraint replies_id_comment_fkey
  foreign key (id_comment) references public.store_comments(id)
  on delete cascade;

alter table public.replies
  add constraint replies_parent_same_comment_fkey
  foreign key (parent_reply_id, id_comment)
  references public.replies(id, id_comment)
  on delete cascade;

alter table public.replies_coment
  add constraint replies_coment_id_comment_fkey
  foreign key (id_comment) references public.product_comments(id)
  on delete cascade;

alter table public.replies_coment
  add constraint replies_coment_parent_same_comment_fkey
  foreign key (parent_reply_id, id_comment)
  references public.replies_coment(id, id_comment)
  on delete cascade;

-- ----------------------------------------------------------------------------
-- 8. RLS: se eliminan las políticas anteriores de estas cuatro tablas
-- ----------------------------------------------------------------------------
do $$
declare
  v_policy record;
begin
  for v_policy in
    select tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename in (
        'store_comments',
        'product_comments',
        'replies',
        'replies_coment'
      )
  loop
    execute format(
      'drop policy if exists %I on public.%I',
      v_policy.policyname,
      v_policy.tablename
    );
  end loop;
end;
$$;

alter table public.store_comments enable row level security;
alter table public.product_comments enable row level security;
alter table public.replies enable row level security;
alter table public.replies_coment enable row level security;

-- store_comments -------------------------------------------------------------
create policy reviews_store_comments_public_read
on public.store_comments for select
to anon, authenticated
using (
  status = 'published'
  and public.is_public_store(store_id)
);

create policy reviews_store_comments_author_read
on public.store_comments for select
to authenticated
using (user_id = (select auth.uid()));

create policy reviews_store_comments_owner_read
on public.store_comments for select
to authenticated
using (public.reviews_is_store_owner(store_id));

create policy reviews_store_comments_author_insert
on public.store_comments for insert
to authenticated
with check (
  user_id = (select auth.uid())
  and status = 'pending'
  and rating between 1 and 5
  and char_length(coalesce(comment, '')) <= 4000
  and public.is_public_store(store_id)
);

create policy reviews_store_comments_author_update
on public.store_comments for update
to authenticated
using (
  user_id = (select auth.uid())
  and not public.reviews_is_store_owner(store_id)
)
with check (
  user_id = (select auth.uid())
  and not public.reviews_is_store_owner(store_id)
  and status = 'pending'
  and rating between 1 and 5
  and char_length(coalesce(comment, '')) <= 4000
);

create policy reviews_store_comments_author_delete
on public.store_comments for delete
to authenticated
using (user_id = (select auth.uid()));

-- product_comments -----------------------------------------------------------
create policy reviews_product_comments_public_read
on public.product_comments for select
to anon, authenticated
using (
  status = 'published'
  and public.is_public_product(product_id)
);

create policy reviews_product_comments_author_read
on public.product_comments for select
to authenticated
using (user_id = (select auth.uid()));

create policy reviews_product_comments_owner_read
on public.product_comments for select
to authenticated
using (
  public.reviews_is_store_owner(
    public.reviews_store_of_product(product_id)
  )
);

create policy reviews_product_comments_author_insert
on public.product_comments for insert
to authenticated
with check (
  user_id = (select auth.uid())
  and status = 'pending'
  and rating between 1 and 5
  and char_length(coalesce(comment, '')) <= 4000
  and public.is_public_product(product_id)
);

create policy reviews_product_comments_author_update
on public.product_comments for update
to authenticated
using (
  user_id = (select auth.uid())
  and not public.reviews_is_store_owner(public.reviews_store_of_product(product_id))
)
with check (
  user_id = (select auth.uid())
  and not public.reviews_is_store_owner(public.reviews_store_of_product(product_id))
  and status = 'pending'
  and rating between 1 and 5
  and char_length(coalesce(comment, '')) <= 4000
);

create policy reviews_product_comments_author_delete
on public.product_comments for delete
to authenticated
using (user_id = (select auth.uid()));

-- replies --------------------------------------------------------------------
create policy reviews_replies_public_read
on public.replies for select
to anon, authenticated
using (
  status = 'published'
  and public.reviews_is_published_store_comment(id_comment)
  and public.is_public_store(
    (select c.store_id from public.store_comments c where c.id = id_comment)
  )
  and (
    parent_reply_id is null
    or public.reviews_is_published_store_reply(parent_reply_id)
  )
);

create policy reviews_replies_author_read
on public.replies for select
to authenticated
using (user_id = (select auth.uid()));

create policy reviews_replies_owner_read
on public.replies for select
to authenticated
using (
  public.reviews_is_store_owner(
    public.reviews_store_of_store_reply(id)
  )
);

create policy reviews_replies_author_insert
on public.replies for insert
to authenticated
with check (
  user_id = (select auth.uid())
  and status = 'pending'
  and char_length(coalesce(cmt, '')) between 1 and 4000
  and public.reviews_is_published_store_comment(id_comment)
  and public.is_public_store(
    (select c.store_id from public.store_comments c where c.id = id_comment)
  )
  and (
    parent_reply_id is null
    or public.reviews_is_published_store_reply(parent_reply_id)
  )
);

create policy reviews_replies_author_update
on public.replies for update
to authenticated
using (
  user_id = (select auth.uid())
  and not public.reviews_is_store_owner(
    (select c.store_id from public.store_comments c where c.id = id_comment)
  )
)
with check (
  user_id = (select auth.uid())
  and not public.reviews_is_store_owner(
    (select c.store_id from public.store_comments c where c.id = id_comment)
  )
  and status = 'pending'
  and char_length(coalesce(cmt, '')) between 1 and 4000
  and public.reviews_is_published_store_comment(id_comment)
);

create policy reviews_replies_author_delete
on public.replies for delete
to authenticated
using (user_id = (select auth.uid()));

-- replies_coment -------------------------------------------------------------
create policy reviews_replies_coment_public_read
on public.replies_coment for select
to anon, authenticated
using (
  status = 'published'
  and public.reviews_is_published_product_comment(id_comment)
  and public.is_public_product(
    (
      select p.product_id
      from public.product_comments c
      join public.products p on p.product_id = c.product_id
      where c.id = id_comment
    )
  )
  and (
    parent_reply_id is null
    or public.reviews_is_published_product_reply(parent_reply_id)
  )
);

create policy reviews_replies_coment_author_read
on public.replies_coment for select
to authenticated
using (user_id = (select auth.uid()));

create policy reviews_replies_coment_owner_read
on public.replies_coment for select
to authenticated
using (
  public.reviews_is_store_owner(
    public.reviews_store_of_product_reply(id)
  )
);

create policy reviews_replies_coment_author_insert
on public.replies_coment for insert
to authenticated
with check (
  user_id = (select auth.uid())
  and status = 'pending'
  and char_length(coalesce(cmt, '')) between 1 and 4000
  and public.reviews_is_published_product_comment(id_comment)
  and public.is_public_product(
    (select c.product_id from public.product_comments c where c.id = id_comment)
  )
  and (
    parent_reply_id is null
    or public.reviews_is_published_product_reply(parent_reply_id)
  )
);

create policy reviews_replies_coment_author_update
on public.replies_coment for update
to authenticated
using (
  user_id = (select auth.uid())
  and not public.reviews_is_store_owner(public.reviews_store_of_product_comment(id_comment))
)
with check (
  user_id = (select auth.uid())
  and not public.reviews_is_store_owner(public.reviews_store_of_product_comment(id_comment))
  and status = 'pending'
  and char_length(coalesce(cmt, '')) between 1 and 4000
  and public.reviews_is_published_product_comment(id_comment)
);

create policy reviews_replies_coment_author_delete
on public.replies_coment for delete
to authenticated
using (user_id = (select auth.uid()));

-- Auditoría: solo el propietario titular de la tienda puede leerla.
drop policy if exists commercial_review_audit_owner_read
  on public.commercial_review_audit;
create policy commercial_review_audit_owner_read
on public.commercial_review_audit for select
to authenticated
using (public.reviews_is_store_owner(store_id));

-- ----------------------------------------------------------------------------
-- 9. RPC de moderación (propietario titular)
-- ----------------------------------------------------------------------------
create or replace function public.moderate_commercial_review(
  p_kind text,
  p_id bigint,
  p_action text,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_store_id uuid;
  v_status text;
  v_old_status text;
  v_note text := nullif(pg_catalog.btrim(coalesce(p_note, '')), '');
  v_old jsonb;
  v_new jsonb;
begin
  if p_kind is null
     or p_kind not in ('store', 'product', 'store_reply', 'product_reply') then
    raise exception 'Tipo de opinión no válido.' using errcode = '22023';
  end if;

  if p_action is null
     or p_action not in ('approve', 'reject') then
    raise exception 'Acción de moderación no válida.' using errcode = '22023';
  end if;

  if p_action = 'reject' and (v_note is null or char_length(v_note) < 3) then
    raise exception 'Indica un motivo de rechazo de al menos 3 caracteres.'
      using errcode = '22023';
  end if;

  if p_kind = 'store' then
    select store_id, status, to_jsonb(c) into v_store_id, v_old_status, v_old
    from public.store_comments c where c.id = p_id;
  elsif p_kind = 'product' then
    select public.reviews_store_of_product(product_id), status, to_jsonb(c)
    into v_store_id, v_old_status, v_old
    from public.product_comments c where c.id = p_id;
  elsif p_kind = 'store_reply' then
    select public.reviews_store_of_store_reply(id), status, to_jsonb(r)
    into v_store_id, v_old_status, v_old
    from public.replies r where r.id = p_id;
  else
    select public.reviews_store_of_product_reply(id), status, to_jsonb(r)
    into v_store_id, v_old_status, v_old
    from public.replies_coment r where r.id = p_id;
  end if;

  if v_store_id is null then
    raise exception 'Opinión no encontrada.' using errcode = 'P0002';
  end if;

  if not public.reviews_is_store_owner(v_store_id) then
    raise exception 'Solo el propietario titular puede moderar opiniones.'
      using errcode = '42501';
  end if;

  v_status := case p_action when 'approve' then 'published' else 'rejected' end;

  -- No publicar una respuesta si su comentario/padre no está publicado.
  if p_action = 'approve' and p_kind = 'store_reply' then
    if not exists (
      select 1
      from public.replies r
      join public.store_comments c on c.id = r.id_comment
      where r.id = p_id
        and c.status = 'published'
        and (
          r.parent_reply_id is null
          or exists (
            select 1 from public.replies p
            where p.id = r.parent_reply_id and p.status = 'published'
          )
        )
    ) then
      raise exception 'No se puede aprobar la respuesta porque su comentario o respuesta padre no está publicado.'
        using errcode = '42501';
    end if;
  elsif p_action = 'approve' and p_kind = 'product_reply' then
    if not exists (
      select 1
      from public.replies_coment r
      join public.product_comments c on c.id = r.id_comment
      where r.id = p_id
        and c.status = 'published'
        and (
          r.parent_reply_id is null
          or exists (
            select 1 from public.replies_coment p
            where p.id = r.parent_reply_id and p.status = 'published'
          )
        )
    ) then
      raise exception 'No se puede aprobar la respuesta porque su comentario o respuesta padre no está publicado.'
        using errcode = '42501';
    end if;
  end if;

  if p_kind = 'store' then
    update public.store_comments
    set status = v_status,
        moderation_note = v_note,
        moderated_by = (select auth.uid()),
        moderated_at = now(),
        updated_at = now()
    where id = p_id
    returning to_jsonb(store_comments) into v_new;
  elsif p_kind = 'product' then
    update public.product_comments
    set status = v_status,
        moderation_note = v_note,
        moderated_by = (select auth.uid()),
        moderated_at = now(),
        updated_at = now()
    where id = p_id
    returning to_jsonb(product_comments) into v_new;
  elsif p_kind = 'store_reply' then
    update public.replies
    set status = v_status,
        moderation_note = v_note,
        moderated_by = (select auth.uid()),
        moderated_at = now(),
        updated_at = now()
    where id = p_id
    returning to_jsonb(replies) into v_new;
  else
    update public.replies_coment
    set status = v_status,
        moderation_note = v_note,
        moderated_by = (select auth.uid()),
        moderated_at = now(),
        updated_at = now()
    where id = p_id
    returning to_jsonb(replies_coment) into v_new;
  end if;

  insert into public.commercial_review_audit (
    kind, record_id, store_id, actor_id, action,
    old_content, new_content, note
  ) values (
    p_kind, p_id, v_store_id, (select auth.uid()), 'moderate',
    jsonb_build_object('status', v_old_status),
    jsonb_build_object('status', v_status),
    v_note
  );

  return jsonb_build_object(
    'ok', true,
    'kind', p_kind,
    'id', p_id,
    'status', v_status
  );
end;
$$;

-- ----------------------------------------------------------------------------
-- 10. RPC de edición de contenido (propietario + plan Pro/Business)
-- ----------------------------------------------------------------------------
create or replace function public.edit_commercial_review(
  p_kind text,
  p_id bigint,
  p_comment text,
  p_rating integer,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_store_id uuid;
  v_old jsonb;
  v_new jsonb;
  v_note text := nullif(pg_catalog.btrim(coalesce(p_note, '')), '');
begin
  if p_kind is null or p_kind not in ('store', 'product') then
    raise exception 'Tipo de opinión no válido.' using errcode = '22023';
  end if;

  if p_rating is null or p_rating < 1 or p_rating > 5 then
    raise exception 'La puntuación debe estar entre 1 y 5.' using errcode = '22023';
  end if;

  if char_length(coalesce(p_comment, '')) > 4000 then
    raise exception 'La opinión no puede superar 4000 caracteres.'
      using errcode = '22023';
  end if;

  if p_kind = 'store' then
    select store_id, to_jsonb(c) into v_store_id, v_old
    from public.store_comments c where c.id = p_id;
  else
    select public.reviews_store_of_product(product_id), to_jsonb(c)
    into v_store_id, v_old
    from public.product_comments c where c.id = p_id;
  end if;

  if v_store_id is null then
    raise exception 'Opinión no encontrada.' using errcode = 'P0002';
  end if;

  if not public.reviews_is_store_owner(v_store_id) then
    raise exception 'Solo el propietario titular puede editar opiniones.'
      using errcode = '42501';
  end if;

  if not public.reviews_store_has_feature(v_store_id, 'reviews_edit') then
    raise exception 'PLAN_REQUIRED: la edición de opiniones requiere el plan Pro o Business.'
      using errcode = '42501';
  end if;

  perform set_config('app.commercial_review_edit', 'on', true);

  if p_kind = 'store' then
    update public.store_comments
    set comment = nullif(pg_catalog.btrim(coalesce(p_comment, '')), ''),
        rating = p_rating,
        status = 'pending',
        moderation_note = v_note,
        moderated_by = null,
        moderated_at = null,
        updated_at = now()
    where id = p_id
    returning to_jsonb(store_comments) into v_new;
  else
    update public.product_comments
    set comment = nullif(pg_catalog.btrim(coalesce(p_comment, '')), ''),
        rating = p_rating,
        status = 'pending',
        moderation_note = v_note,
        moderated_by = null,
        moderated_at = null,
        updated_at = now()
    where id = p_id
    returning to_jsonb(product_comments) into v_new;
  end if;

  perform set_config('app.commercial_review_edit', 'off', true);

  insert into public.commercial_review_audit (
    kind, record_id, store_id, actor_id, action,
    old_content, new_content, note
  ) values (
    p_kind, p_id, v_store_id, (select auth.uid()), 'edit_content',
    v_old, v_new, v_note
  );

  return jsonb_build_object(
    'ok', true,
    'kind', p_kind,
    'id', p_id,
    'status', 'pending'
  );
end;
$$;

create or replace function public.edit_commercial_reply(
  p_kind text,
  p_id bigint,
  p_cmt text,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_store_id uuid;
  v_old jsonb;
  v_new jsonb;
  v_note text := nullif(pg_catalog.btrim(coalesce(p_note, '')), '');
begin
  if p_kind is null or p_kind not in ('store_reply', 'product_reply') then
    raise exception 'Tipo de respuesta no válido.' using errcode = '22023';
  end if;

  if char_length(coalesce(p_cmt, '')) > 4000 then
    raise exception 'La respuesta no puede superar 4000 caracteres.'
      using errcode = '22023';
  end if;

  if nullif(pg_catalog.btrim(coalesce(p_cmt, '')), '') is null then
    raise exception 'La respuesta no puede estar vacía.' using errcode = '22023';
  end if;

  if p_kind = 'store_reply' then
    select public.reviews_store_of_store_reply(id), to_jsonb(r)
    into v_store_id, v_old
    from public.replies r where r.id = p_id;
  else
    select public.reviews_store_of_product_reply(id), to_jsonb(r)
    into v_store_id, v_old
    from public.replies_coment r where r.id = p_id;
  end if;

  if v_store_id is null then
    raise exception 'Respuesta no encontrada.' using errcode = 'P0002';
  end if;

  if not public.reviews_is_store_owner(v_store_id) then
    raise exception 'Solo el propietario titular puede editar respuestas.'
      using errcode = '42501';
  end if;

  if not public.reviews_store_has_feature(v_store_id, 'reviews_edit') then
    raise exception 'PLAN_REQUIRED: la edición de respuestas requiere el plan Pro o Business.'
      using errcode = '42501';
  end if;

  perform set_config('app.commercial_review_edit', 'on', true);

  if p_kind = 'store_reply' then
    update public.replies
    set cmt = nullif(pg_catalog.btrim(coalesce(p_cmt, '')), ''),
        status = 'pending',
        moderation_note = v_note,
        moderated_by = null,
        moderated_at = null,
        updated_at = now()
    where id = p_id
    returning to_jsonb(replies) into v_new;
  else
    update public.replies_coment
    set cmt = nullif(pg_catalog.btrim(coalesce(p_cmt, '')), ''),
        status = 'pending',
        moderation_note = v_note,
        moderated_by = null,
        moderated_at = null,
        updated_at = now()
    where id = p_id
    returning to_jsonb(replies_coment) into v_new;
  end if;

  perform set_config('app.commercial_review_edit', 'off', true);

  insert into public.commercial_review_audit (
    kind, record_id, store_id, actor_id, action,
    old_content, new_content, note
  ) values (
    p_kind, p_id, v_store_id, (select auth.uid()), 'edit_reply',
    v_old, v_new, v_note
  );

  return jsonb_build_object(
    'ok', true,
    'kind', p_kind,
    'id', p_id,
    'status', 'pending'
  );
end;
$$;

-- ----------------------------------------------------------------------------
-- 11. RPC de borrado (la cascada la ejecuta PostgreSQL)
-- ----------------------------------------------------------------------------
create or replace function public.delete_commercial_review(
  p_kind text,
  p_id bigint
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_store_id uuid;
  v_old jsonb;
begin
  if p_kind is null
     or p_kind not in ('store', 'product', 'store_reply', 'product_reply') then
    raise exception 'Tipo de opinión no válido.' using errcode = '22023';
  end if;

  if p_kind = 'store' then
    select store_id, to_jsonb(c) into v_store_id, v_old
    from public.store_comments c where c.id = p_id;
  elsif p_kind = 'product' then
    select public.reviews_store_of_product(product_id), to_jsonb(c)
    into v_store_id, v_old
    from public.product_comments c where c.id = p_id;
  elsif p_kind = 'store_reply' then
    select public.reviews_store_of_store_reply(id), to_jsonb(r)
    into v_store_id, v_old
    from public.replies r where r.id = p_id;
  else
    select public.reviews_store_of_product_reply(id), to_jsonb(r)
    into v_store_id, v_old
    from public.replies_coment r where r.id = p_id;
  end if;

  if v_store_id is null then
    raise exception 'Opinión no encontrada.' using errcode = 'P0002';
  end if;

  if not public.reviews_is_store_owner(v_store_id) then
    raise exception 'Solo el propietario titular puede eliminar opiniones.'
      using errcode = '42501';
  end if;

  -- Auditoría explícita del registro raíz; el trigger AFTER DELETE cubre
  -- borrados directos del autor y se omite aquí para evitar duplicados.
  insert into public.commercial_review_audit (
    kind, record_id, store_id, actor_id, action,
    old_content, new_content, note
  ) values (
    p_kind, p_id, v_store_id, (select auth.uid()), 'delete',
    v_old, null, null
  );

  perform set_config('app.commercial_review_audit_skip', 'on', true);

  if p_kind = 'store' then
    delete from public.store_comments where id = p_id;
  elsif p_kind = 'product' then
    delete from public.product_comments where id = p_id;
  elsif p_kind = 'store_reply' then
    delete from public.replies where id = p_id;
  else
    delete from public.replies_coment where id = p_id;
  end if;

  perform set_config('app.commercial_review_audit_skip', 'off', true);

  return jsonb_build_object('ok', true, 'kind', p_kind, 'id', p_id);
end;
$$;

-- ----------------------------------------------------------------------------
-- 12. Permisos de tablas, funciones y PostgREST
-- ----------------------------------------------------------------------------
revoke all on table public.store_comments from anon, authenticated;
revoke all on table public.product_comments from anon, authenticated;
revoke all on table public.replies from anon, authenticated;
revoke all on table public.replies_coment from anon, authenticated;
revoke all on table public.commercial_review_audit from anon, authenticated;

grant select on table public.store_comments to anon;
grant select on table public.product_comments to anon;
grant select on table public.replies to anon;
grant select on table public.replies_coment to anon;

grant select, insert, update, delete on table public.store_comments
  to authenticated;
grant select, insert, update, delete on table public.product_comments
  to authenticated;
grant select, insert, update, delete on table public.replies
  to authenticated;
grant select, insert, update, delete on table public.replies_coment
  to authenticated;
grant select on table public.commercial_review_audit to authenticated;

revoke all on function public.moderate_commercial_review(text, bigint, text, text)
  from public, anon, authenticated;
revoke all on function public.edit_commercial_review(text, bigint, text, integer, text)
  from public, anon, authenticated;
revoke all on function public.edit_commercial_reply(text, bigint, text, text)
  from public, anon, authenticated;
revoke all on function public.delete_commercial_review(text, bigint)
  from public, anon, authenticated;
revoke all on function public.prepare_commercial_review_record()
  from public, anon, authenticated;
revoke all on function public.reviews_propagate_rejection()
  from public, anon, authenticated;
revoke all on function public.audit_commercial_review_delete()
  from public, anon, authenticated;

grant execute on function public.moderate_commercial_review(
  text, bigint, text, text
) to authenticated;
grant execute on function public.edit_commercial_review(
  text, bigint, text, integer, text
) to authenticated;
grant execute on function public.edit_commercial_reply(
  text, bigint, text, text
) to authenticated;
grant execute on function public.delete_commercial_review(
  text, bigint
) to authenticated;

revoke all on function public.reviews_is_store_owner(uuid)
  from public, anon, authenticated;
revoke all on function public.reviews_store_has_feature(uuid, text)
  from public, anon, authenticated;
revoke all on function public.reviews_store_of_product(text)
  from public, anon, authenticated;
revoke all on function public.reviews_store_of_product_comment(bigint)
  from public, anon, authenticated;
revoke all on function public.reviews_store_of_store_reply(bigint)
  from public, anon, authenticated;
revoke all on function public.reviews_store_of_product_reply(bigint)
  from public, anon, authenticated;
revoke all on function public.reviews_is_published_store_comment(bigint)
  from public, anon, authenticated;
revoke all on function public.reviews_is_published_product_comment(bigint)
  from public, anon, authenticated;
revoke all on function public.reviews_is_published_store_reply(bigint)
  from public, anon, authenticated;
revoke all on function public.reviews_is_published_product_reply(bigint)
  from public, anon, authenticated;

grant execute on function public.reviews_is_store_owner(uuid)
  to authenticated;
grant execute on function public.reviews_store_has_feature(uuid, text)
  to authenticated;
grant execute on function public.reviews_store_of_product(text)
  to authenticated;
grant execute on function public.reviews_store_of_product_comment(bigint)
  to authenticated;
grant execute on function public.reviews_store_of_store_reply(bigint)
  to authenticated;
grant execute on function public.reviews_store_of_product_reply(bigint)
  to authenticated;

grant execute on function public.reviews_is_published_store_comment(bigint)
  to anon, authenticated;
grant execute on function public.reviews_is_published_product_comment(bigint)
  to anon, authenticated;
grant execute on function public.reviews_is_published_store_reply(bigint)
  to anon, authenticated;
grant execute on function public.reviews_is_published_product_reply(bigint)
  to anon, authenticated;

grant execute on function public.is_public_store(uuid) to anon, authenticated;
grant execute on function public.is_public_product(text) to anon, authenticated;

-- Refrescar el esquema expuesto por PostgREST.
notify pgrst, 'reload schema';

commit;
