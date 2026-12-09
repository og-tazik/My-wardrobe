begin;

create schema wardrobe_private;
revoke all on schema wardrobe_private from public, anon, authenticated;

create table wardrobe_private.demo (
  id text primary key,
  name text not null,
  category text not null,
  color text not null,
  starter boolean not null,
  position integer not null
);

insert into wardrobe_private.demo values
  ('t1', 'Белая футболка', 'top', 'white', true, 0),
  ('t2', 'Синий свитер', 'top', 'navy', true, 1),
  ('t3', 'Зелёная рубашка', 'top', 'green', true, 2),
  ('b1', 'Бежевые брюки', 'bottom', 'beige', true, 3),
  ('b2', 'Чёрные джинсы', 'bottom', 'black', true, 4),
  ('b3', 'Голубые джинсы', 'bottom', 'blue', true, 5),
  ('s1', 'Белые кеды', 'shoes', 'white', false, 6),
  ('s2', 'Чёрные ботинки', 'shoes', 'black', false, 7),
  ('s3', 'Серые кроссовки', 'shoes', 'gray', true, 8),
  ('t4', 'Чёрная футболка', 'top', 'black', false, 9),
  ('t5', 'Серая водолазка', 'top', 'gray', false, 10),
  ('t6', 'Бежевая рубашка', 'top', 'beige', false, 11),
  ('t7', 'Белое поло', 'top', 'white', false, 12),
  ('t8', 'Голубая рубашка', 'top', 'blue', false, 13),
  ('t9', 'Розовый свитшот', 'top', 'pink', false, 14),
  ('t10', 'Красная футболка', 'top', 'red', false, 15),
  ('t11', 'Жёлтое поло', 'top', 'yellow', false, 16),
  ('t12', 'Фиолетовый свитер', 'top', 'purple', false, 17),
  ('t13', 'Коричневая рубашка', 'top', 'brown', false, 18),
  ('t14', 'Оранжевая футболка', 'top', 'orange', false, 19),
  ('t15', 'Тёмно-синее поло', 'top', 'navy', false, 20),
  ('b4', 'Серые брюки', 'bottom', 'gray', false, 21),
  ('b5', 'Тёмно-синие джинсы', 'bottom', 'navy', false, 22),
  ('b6', 'Белые брюки', 'bottom', 'white', false, 23),
  ('b7', 'Бежевые шорты', 'bottom', 'beige', false, 24),
  ('b8', 'Чёрная юбка', 'bottom', 'black', false, 25),
  ('b9', 'Зелёные брюки', 'bottom', 'green', false, 26),
  ('b10', 'Коричневые чиносы', 'bottom', 'brown', false, 27),
  ('b11', 'Голубые шорты', 'bottom', 'blue', false, 28),
  ('b12', 'Розовая юбка', 'bottom', 'pink', false, 29),
  ('b13', 'Красные брюки', 'bottom', 'red', false, 30),
  ('b14', 'Серые шорты', 'bottom', 'gray', false, 31),
  ('b15', 'Бежевая юбка', 'bottom', 'beige', false, 32),
  ('s4', 'Бежевые кеды', 'shoes', 'beige', false, 33),
  ('s5', 'Тёмно-синие кроссовки', 'shoes', 'navy', false, 34),
  ('s6', 'Коричневые ботинки', 'shoes', 'brown', true, 35),
  ('s7', 'Чёрные лоферы', 'shoes', 'black', false, 36),
  ('s8', 'Белые кроссовки', 'shoes', 'white', false, 37),
  ('s9', 'Красные кеды', 'shoes', 'red', true, 38),
  ('s10', 'Зелёные кроссовки', 'shoes', 'green', false, 39),
  ('s11', 'Серые лоферы', 'shoes', 'gray', false, 40),
  ('s12', 'Бежевые ботинки', 'shoes', 'beige', false, 41),
  ('s13', 'Голубые кеды', 'shoes', 'blue', false, 42),
  ('s14', 'Розовые кроссовки', 'shoes', 'pink', false, 43),
  ('s15', 'Тёмно-синие лоферы', 'shoes', 'navy', false, 44);

create table public.wardrobe_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  demo_packs text[] not null default array['expanded-demo-2026-11-11'],
  removed_demo_ids text[] not null default '{}',
  changed boolean not null default false
);

create table public.wardrobe_items (
  user_id uuid not null references public.wardrobe_state(user_id) on delete cascade,
  item_id text not null,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  category text not null check (category in ('top', 'bottom', 'shoes')),
  color text not null check (color in ('white', 'black', 'gray', 'beige', 'navy', 'blue', 'green', 'red', 'pink', 'yellow', 'brown', 'purple', 'orange')),
  demo_id text references wardrobe_private.demo(id),
  photo_path text,
  created_at timestamptz not null default clock_timestamp(),
  position bigint generated always as identity,
  primary key (user_id, item_id),
  unique (user_id, item_id, category),
  check (
    (demo_id is not null and demo_id = item_id and photo_path is null)
    or
    (demo_id is null and item_id ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      and photo_path is not null and photo_path = user_id::text || '/' || item_id || '.jpg')
  )
);

create table public.favorite_outfits (
  user_id uuid not null,
  top_id text not null,
  bottom_id text not null,
  shoes_id text not null,
  created_at timestamptz not null default clock_timestamp(),
  position bigint generated always as identity,
  top_category text generated always as ('top'::text) stored,
  bottom_category text generated always as ('bottom'::text) stored,
  shoes_category text generated always as ('shoes'::text) stored,
  primary key (user_id, top_id, bottom_id, shoes_id),
  foreign key (user_id, top_id, top_category)
    references public.wardrobe_items(user_id, item_id, category) on delete cascade,
  foreign key (user_id, bottom_id, bottom_category)
    references public.wardrobe_items(user_id, item_id, category) on delete cascade,
  foreign key (user_id, shoes_id, shoes_category)
    references public.wardrobe_items(user_id, item_id, category) on delete cascade
);

create index favorite_outfits_bottom on public.favorite_outfits (user_id, bottom_id);
create index favorite_outfits_shoes on public.favorite_outfits (user_id, shoes_id);

create table public.wardrobe_imports (
  user_id uuid not null references public.wardrobe_state(user_id) on delete cascade,
  source_id text not null check (source_id ~ '^[0-9a-f]{64}$'),
  result jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, source_id)
);

alter table public.wardrobe_state enable row level security;
alter table public.wardrobe_items enable row level security;
alter table public.favorite_outfits enable row level security;
alter table public.wardrobe_imports enable row level security;

revoke all on public.wardrobe_state, public.wardrobe_items, public.favorite_outfits, public.wardrobe_imports from public, anon, authenticated;
grant select on public.wardrobe_state, public.wardrobe_items, public.favorite_outfits, public.wardrobe_imports to authenticated;
create policy own_state on public.wardrobe_state for select to authenticated using ((select auth.uid()) = user_id);
create policy own_items on public.wardrobe_items for select to authenticated using ((select auth.uid()) = user_id);
create policy own_favorites on public.favorite_outfits for select to authenticated using ((select auth.uid()) = user_id);
create policy own_imports on public.wardrobe_imports for select to authenticated using ((select auth.uid()) = user_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('wardrobe-photos', 'wardrobe-photos', false, 6291456, array['image/jpeg']);

create table wardrobe_private.photos (
  path text primary key,
  status text not null check (status in ('pending', 'active', 'deleting', 'deleted')),
  retry_at timestamptz not null,
  was_active boolean not null default false
);
create index photos_cleanup on wardrobe_private.photos (retry_at) where status in ('pending', 'deleting');

create function public.wardrobe_can_upload(p_path text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select p_path like auth.uid()::text || '/%'
    and exists (select from wardrobe_private.photos
      where path = p_path and status = 'pending' and retry_at > now());
$$;
revoke all on function public.wardrobe_can_upload(text) from public, anon, authenticated;
grant execute on function public.wardrobe_can_upload(text) to anon, authenticated;

create policy own_wardrobe_photo_read on storage.objects for select to authenticated
  using (bucket_id = 'wardrobe-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy own_wardrobe_photo_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'wardrobe-photos' and public.wardrobe_can_upload(name));

-- Keep the bucket isolated even when the project has broader Storage policies.
create policy wardrobe_photo_read_fence on storage.objects as restrictive for select
  using (bucket_id <> 'wardrobe-photos' or coalesce((storage.foldername(name))[1] = (select auth.uid())::text, false));
create policy wardrobe_photo_upload_fence on storage.objects as restrictive for insert
  with check (bucket_id <> 'wardrobe-photos' or coalesce(public.wardrobe_can_upload(name), false));
create policy wardrobe_photo_no_update on storage.objects as restrictive for update
  using (bucket_id <> 'wardrobe-photos') with check (bucket_id <> 'wardrobe-photos');
create policy wardrobe_photo_no_delete on storage.objects as restrictive for delete
  using (bucket_id <> 'wardrobe-photos');

create function wardrobe_private.lock_user() returns uuid
language plpgsql set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
begin
  if owner_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(owner_id::text, 0));
  return owner_id;
end;
$$;

create function wardrobe_private.initialize(p_owner uuid) returns void
language plpgsql set search_path = '' as $$
begin
  insert into public.wardrobe_state (user_id) values (p_owner)
    on conflict do nothing;
  if found then
    insert into public.wardrobe_items (user_id, item_id, name, category, color, demo_id)
      select p_owner, id, name, category, color, id from wardrobe_private.demo
      where starter order by position;
  end if;
end;
$$;

create function wardrobe_private.snapshot(p_owner uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'items', coalesce((select jsonb_agg(to_jsonb(i) order by i.position)
      from public.wardrobe_items i where i.user_id = p_owner), '[]'::jsonb),
    'favorites', coalesce((select jsonb_agg(jsonb_build_array(top_id, bottom_id, shoes_id) order by position)
      from public.favorite_outfits where user_id = p_owner), '[]'::jsonb)
  );
$$;

create function public.wardrobe_load() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := wardrobe_private.lock_user();
begin
  perform wardrobe_private.initialize(owner_id);
  return wardrobe_private.snapshot(owner_id);
end;
$$;

create function public.wardrobe_reserve_photos(p_ids uuid[]) returns text[]
language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := wardrobe_private.lock_user();
  paths text[];
begin
  insert into wardrobe_private.photos (path, status, retry_at)
    select distinct owner_id::text || '/' || item_id::text || '.jpg', 'pending', now() + interval '24 hours'
    from unnest(p_ids) item_id
    where item_id is not null
    on conflict (path) do update set retry_at = excluded.retry_at
      where photos.status = 'pending';
  select coalesce(array_agg(path), '{}') into paths from wardrobe_private.photos
    where path in (select owner_id::text || '/' || item_id::text || '.jpg' from unnest(p_ids) item_id)
      and status = 'pending';
  return paths;
end;
$$;

create function wardrobe_private.add_personal(p_owner uuid, p_id uuid, p_name text, p_category text, p_color text)
returns void language plpgsql set search_path = '' as $$
declare
  photo text := p_owner::text || '/' || p_id::text || '.jpg';
begin
  -- The same item ID can be retried after a lost response.
  if exists (select from public.wardrobe_items where user_id = p_owner and item_id = p_id::text) then
    return;
  end if;

  update wardrobe_private.photos set status = 'active', was_active = true
    where path = photo and status = 'pending';
  if not found or not exists (select from storage.objects where bucket_id = 'wardrobe-photos' and name = photo) then
    raise exception 'Photo upload not finalized' using errcode = 'P0001';
  end if;

  insert into public.wardrobe_items (user_id, item_id, name, category, color, photo_path)
    values (p_owner, p_id::text, btrim(p_name), p_category, p_color, photo);
end;
$$;

create function public.wardrobe_add_item(p_id uuid, p_name text, p_category text, p_color text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := wardrobe_private.lock_user();
begin
  perform wardrobe_private.initialize(owner_id);
  perform wardrobe_private.add_personal(owner_id, p_id, p_name, p_category, p_color);
  update public.wardrobe_state set changed = true where user_id = owner_id;
  return wardrobe_private.snapshot(owner_id);
end;
$$;

create function wardrobe_private.queue_deleted_photo() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update wardrobe_private.photos set status = 'deleting', retry_at = now()
    where path = old.photo_path;
  return old;
end;
$$;

create trigger queue_wardrobe_photo after delete on public.wardrobe_items
  for each row when (old.photo_path is not null) execute function wardrobe_private.queue_deleted_photo();

create function public.wardrobe_remove_item(p_id text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := wardrobe_private.lock_user();
begin
  perform wardrobe_private.initialize(owner_id);
  update public.wardrobe_state set removed_demo_ids = array_append(removed_demo_ids, p_id)
    where user_id = owner_id and exists (select from public.wardrobe_items
      where user_id = owner_id and item_id = p_id and demo_id is not null);
  delete from public.wardrobe_items where user_id = owner_id and item_id = p_id;
  if found then
    update public.wardrobe_state set changed = true where user_id = owner_id;
  end if;
  return wardrobe_private.snapshot(owner_id);
end;
$$;

create function public.wardrobe_set_favorite(p_top text, p_bottom text, p_shoes text, p_save boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := wardrobe_private.lock_user();
begin
  perform wardrobe_private.initialize(owner_id);
  if p_save then
    insert into public.favorite_outfits (user_id, top_id, bottom_id, shoes_id)
      values (owner_id, p_top, p_bottom, p_shoes) on conflict do nothing;
  else
    delete from public.favorite_outfits where user_id = owner_id
      and top_id = p_top and bottom_id = p_bottom and shoes_id = p_shoes;
  end if;
  if found then
    update public.wardrobe_state set changed = true where user_id = owner_id;
  end if;
  return wardrobe_private.snapshot(owner_id);
end;
$$;

create function public.wardrobe_import(
  p_source text, p_items jsonb, p_favorites jsonb, p_packs text[]
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := wardrobe_private.lock_user();
  pristine boolean;
  item record;
  trio jsonb;
  report jsonb;
  skipped jsonb := '[]'::jsonb;
begin
  perform wardrobe_private.initialize(owner_id);
  select result into report from public.wardrobe_imports where user_id = owner_id and source_id = p_source;
  if found then
    return jsonb_build_object('wardrobe', wardrobe_private.snapshot(owner_id), 'report', report, 'repeated', true);
  end if;

  select not changed into pristine from public.wardrobe_state where user_id = owner_id;
  if pristine then
    delete from public.wardrobe_items where user_id = owner_id;
  end if;

  for item in select * from jsonb_to_recordset(p_items) as i(id text, name text, category text, color text, demo boolean)
  loop
    if item.demo then
      if pristine or (
        exists (select from jsonb_array_elements(p_favorites) f where f ? item.id)
        and not exists (select from public.wardrobe_state
          where user_id = owner_id and item.id = any(removed_demo_ids))
      ) then
        insert into public.wardrobe_items (user_id, item_id, name, category, color, demo_id)
          select owner_id, id, name, category, color, id from wardrobe_private.demo where id = item.id
          on conflict do nothing;
      end if;
    elsif not exists (
      select from wardrobe_private.photos
      where path = owner_id::text || '/' || item.id::uuid::text || '.jpg'
        and was_active and status in ('deleting', 'deleted')
    ) then
      perform wardrobe_private.add_personal(owner_id, item.id::uuid, item.name, item.category, item.color);
    end if;
  end loop;

  for trio in select value from jsonb_array_elements(p_favorites)
  loop
    begin
      insert into public.favorite_outfits (user_id, top_id, bottom_id, shoes_id)
        values (owner_id, trio->>0, trio->>1, trio->>2) on conflict do nothing;
    exception when foreign_key_violation or not_null_violation then
      skipped := skipped || jsonb_build_array(trio);
    end;
  end loop;

  update public.wardrobe_state set changed = true,
    removed_demo_ids = case when pristine then array(
      select d.id from wardrobe_private.demo d where not exists (
        select from public.wardrobe_items i where i.user_id = owner_id and i.demo_id = d.id
      )
    ) else removed_demo_ids end,
    demo_packs = array(select distinct pack from unnest(demo_packs || p_packs) pack)
    where user_id = owner_id;
  report := jsonb_build_object('skipped', skipped);
  insert into public.wardrobe_imports (user_id, source_id, result) values (owner_id, p_source, report);
  return jsonb_build_object('wardrobe', wardrobe_private.snapshot(owner_id), 'report', report, 'repeated', false);
end;
$$;

create function public.wardrobe_claim_photo_cleanup() returns text[]
language sql security definer set search_path = '' as $$
  with candidates as (
    select path from wardrobe_private.photos
      where status in ('pending', 'deleting') and retry_at <= now()
      order by retry_at limit 50 for update skip locked
  ), leased as (
    update wardrobe_private.photos p
      set status = 'deleting', retry_at = now() + interval '5 minutes'
      from candidates where p.path = candidates.path returning p.path
  )
  select coalesce(array_agg(path), '{}') from leased;
$$;

create function public.wardrobe_finish_photo_cleanup(p_paths text[]) returns void
language sql security definer set search_path = '' as $$
  with finished as (
    delete from wardrobe_private.photos p
      where path = any(p_paths) and status = 'deleting' and not was_active
        and not exists (select from storage.objects where bucket_id = 'wardrobe-photos' and name = p.path)
  )
  update wardrobe_private.photos p set status = 'deleted'
    where path = any(p_paths) and status = 'deleting' and was_active
      and not exists (select from storage.objects where bucket_id = 'wardrobe-photos' and name = p.path);
$$;

revoke all on function public.wardrobe_load(), public.wardrobe_reserve_photos(uuid[]),
  public.wardrobe_add_item(uuid, text, text, text), public.wardrobe_remove_item(text),
  public.wardrobe_set_favorite(text, text, text, boolean), public.wardrobe_import(text, jsonb, jsonb, text[])
  from public, anon, authenticated;
grant execute on function public.wardrobe_load(), public.wardrobe_reserve_photos(uuid[]),
  public.wardrobe_add_item(uuid, text, text, text), public.wardrobe_remove_item(text),
  public.wardrobe_set_favorite(text, text, text, boolean), public.wardrobe_import(text, jsonb, jsonb, text[])
  to authenticated;

revoke all on function public.wardrobe_claim_photo_cleanup(), public.wardrobe_finish_photo_cleanup(text[])
  from public, anon, authenticated;
grant execute on function public.wardrobe_claim_photo_cleanup(), public.wardrobe_finish_photo_cleanup(text[])
  to service_role;

commit;
