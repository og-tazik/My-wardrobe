import {withExpandedDemo} from './demo-state';
import {isDemoItem, outfitKey} from './wardrobe';

let connection;
export function database() {
  if (!connection) connection = new Promise((resolve, reject) => {
    const request = indexedDB.open('personal-wardrobe', 1);
    let blocked = false;
    request.onupgradeneeded = () => request.result.createObjectStore('state');
    request.onsuccess = () => {
      const db = request.result;
      if (blocked) {db.close();return;}
      db.onversionchange = () => {db.close();connection = undefined;};
      resolve(db);
    };
    request.onerror = () => {if (!blocked) connection = undefined; reject(request.error);};
    request.onblocked = () => {
      blocked = true;
      connection = undefined;
      reject(new Error('Закройте другие вкладки приложения и обновите страницу.'));
    };
  });
  return connection;
}
const profileKey = email => `profile:${email}`;
const legacyKey = 'wardrobe';
const importKey = 'wardrobe-imported';
const canImport = (legacy, imported) => Boolean(legacy && !imported);

export async function loadProfile(email) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('state');
    const store = transaction.objectStore('state');
    const profile = store.get(profileKey(email));
    const legacy = store.get(legacyKey);
    const imported = store.get(importKey);
    transaction.oncomplete = () => resolve({
      wardrobe: withExpandedDemo(profile.result),
      canImport: canImport(legacy.result, imported.result),
    });
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}
async function updateStore(operation) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('state', 'readwrite');
    let result;
    let error;
    const store = transaction.objectStore('state');
    const apply = callback => {
      try {result = callback();}
      catch (cause) {error = cause; transaction.abort();}
    };
    operation(store, apply);
    transaction.oncomplete = () => resolve(result);
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(error || transaction.error || new Error('Сохранение прервано'));
  });
}

export function updateProfile(email, update) {
  return updateStore((store, apply) => {
    const key = profileKey(email);
    const profile = store.get(key);
    profile.onsuccess = () => apply(() => {
      const next = update(withExpandedDemo(profile.result));
      store.put(next, key);
      return next;
    });
  });
}

export function importWardrobe(email) {
  return updateStore((store, apply) => {
    const key = profileKey(email);
    const profile = store.get(key);
    const legacy = store.get(legacyKey);
    const imported = store.get(importKey);
    imported.onsuccess = () => apply(() => {
      if (!canImport(legacy.result, imported.result)) {
        return {wardrobe: withExpandedDemo(profile.result), imported: false};
      }
      const source = withExpandedDemo(legacy.result);
      let wardrobe = source;
      if (profile.result) {
        const current = withExpandedDemo(profile.result);
        const items = new Map(current.items.map(item => [item.id, item]));
        const favorites = new Map(current.favorites.map(ids => [outfitKey(ids), ids]));
        const referenced = new Set(source.favorites.flat());
        for (const item of source.items) {
          if (!items.has(item.id) && (!isDemoItem(item) || referenced.has(item.id))) items.set(item.id, item);
        }
        for (const ids of source.favorites) favorites.set(outfitKey(ids), ids);
        wardrobe = {...current, items: [...items.values()], favorites: [...favorites.values()]};
      }
      store.put(wardrobe, key);
      store.put(true, importKey);
      return {wardrobe, imported: true};
    });
  });
}
