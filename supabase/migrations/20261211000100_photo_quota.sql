begin;

-- Per-account guard for active photos and incomplete upload reservations.
-- The advisory lock serializes reservation calls for the same owner.
create or replace function public.wardrobe_reserve_photos(p_ids uuid[]) returns text[]
language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := wardrobe_private.lock_user();
  requested_ids uuid[];
  paths text[];
  occupied_count bigint;
  pending_count bigint;
  new_count bigint;
begin
  select coalesce(array_agg(item_id), '{}') into requested_ids
    from (select distinct item_id
      from unnest(coalesce(p_ids, '{}'::uuid[])) as ids(item_id)
      where item_id is not null) distinct_ids;

  select count(*) filter (where status in ('pending', 'active', 'deleting')),
         count(*) filter (where status = 'pending')
    into occupied_count, pending_count
    from wardrobe_private.photos
    where path like owner_id::text || '/%';

  select count(*) into new_count
    from unnest(requested_ids) as ids(item_id)
    where not exists (
      select from wardrobe_private.photos
      where path = owner_id::text || '/' || item_id::text || '.jpg'
    );

  if occupied_count + new_count > 50 then
    raise exception 'WARDROBE_PHOTO_LIMIT: maximum is 50 personal photos per account'
      using errcode = 'P0001';
  end if;

  if pending_count + new_count > 3 then
    raise exception 'WARDROBE_PHOTO_LIMIT: maximum is 3 pending photo uploads per account'
      using errcode = 'P0001';
  end if;

  insert into wardrobe_private.photos (path, status, retry_at)
    select owner_id::text || '/' || item_id::text || '.jpg', 'pending', now() + interval '24 hours'
    from unnest(requested_ids) as ids(item_id)
    on conflict (path) do update set retry_at = excluded.retry_at
      where wardrobe_private.photos.status = 'pending';

  select coalesce(array_agg(path), '{}') into paths
    from wardrobe_private.photos
    where path = any(array(
      select owner_id::text || '/' || item_id::text || '.jpg'
      from unnest(requested_ids) as ids(item_id)
    )) and status = 'pending';
  return paths;
end;
$$;

commit;
