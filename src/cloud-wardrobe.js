import {supabase} from './supabase';
import {importItems} from './storage';
import {isDemoItem} from './wardrobe';

const bucket = () => supabase.storage.from('wardrobe-photos');

async function rpc(name, parameters) {
  const {data, error} = await supabase.rpc(name, parameters);
  if (error) throw error;
  return data;
}

function wardrobeFrom(data) {
  return {
    items: data.items.map(row => ({
      id: row.item_id,
      name: row.name,
      category: row.category,
      color: row.color,
      image: row.demo_id ? `/demo/${row.demo_id}.svg` : undefined,
      photoPath: row.photo_path,
    })),
    favorites: data.favorites,
  };
}

export async function loadWardrobe() {
  return wardrobeFrom(await rpc('wardrobe_load'));
}

export async function completedImports(userId) {
  const {data, error} = await supabase.from('wardrobe_imports').select('source_id').eq('user_id', userId);
  if (error) throw error;
  return new Set(data.map(record => record.source_id));
}

async function uploadPhotos(userId, items) {
  if (!items.length) return;
  const paths = new Set(await rpc('wardrobe_reserve_photos', {p_ids: items.map(item => item.id)}));
  for (const item of items) {
    const path = `${userId}/${item.id}.jpg`;
    if (!paths.has(path)) continue;
    if (!item.image?.startsWith('data:image/jpeg;base64,')) throw new Error('Invalid local photo');
    const photo = await (await fetch(item.image)).blob();
    const {error} = await bucket().upload(path, photo, {contentType: 'image/jpeg'});
    if (error) {
      // Storage may already have accepted this upload before the browser lost the response.
      const {error: infoError} = await bucket().info(path);
      if (infoError) throw error;
    }
  }
}

export async function downloadPhoto(path, signal) {
  const {data, error} = await bucket().download(path, {}, {signal});
  if (error) throw error;
  return data;
}

export async function addCloudItem(userId, item) {
  await uploadPhotos(userId, [item]);
  return wardrobeFrom(await rpc('wardrobe_add_item', {
    p_id: item.id, p_name: item.name, p_category: item.category, p_color: item.color,
  }));
}

export async function removeCloudItem(id) {
  return wardrobeFrom(await rpc('wardrobe_remove_item', {p_id: id}));
}

export async function setFavorite([top, bottom, shoes], save) {
  return wardrobeFrom(await rpc('wardrobe_set_favorite', {
    p_top: top, p_bottom: bottom, p_shoes: shoes, p_save: save,
  }));
}

export async function importToCloud(userId, source) {
  const {wardrobe} = source;
  await uploadPhotos(userId, wardrobe.items.filter(item => !isDemoItem(item)));
  const result = await rpc('wardrobe_import', {
    p_source: source.id,
    p_items: importItems(wardrobe),
    p_favorites: wardrobe.favorites,
    p_packs: wardrobe.demoPacks,
  });
  return {...result, wardrobe: wardrobeFrom(result.wardrobe)};
}
