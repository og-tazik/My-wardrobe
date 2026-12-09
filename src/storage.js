import {withExpandedDemo} from './demo-state';
import {isDemoItem} from './wardrobe';

function readLocalRecords() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('personal-wardrobe', 1);
    request.onupgradeneeded = () => request.transaction.abort();
    request.onerror = () => {
      if (request.error?.name === 'AbortError') resolve([]);
      else reject(request.error);
    };
    request.onsuccess = () => {
      const db = request.result;
      const transaction = db.transaction('state');
      const store = transaction.objectStore('state');
      const keys = store.getAllKeys();
      const values = store.getAll();
      transaction.oncomplete = () => {
        db.close();
        resolve(keys.result.map((key, index) => [key, values.result[index]]));
      };
      transaction.onabort = () => { db.close(); reject(transaction.error); };
    };
  });
}

export async function readLocalSources(email) {
  const sources = [];
  const records = new Map(await readLocalRecords());
  for (const [key, record] of records) {
    if (typeof key !== 'string' || !record || !Array.isArray(record.items) || !Array.isArray(record.favorites)) continue;
    if (key !== 'wardrobe' && !key.startsWith('profile:')) continue;
    if (key === 'wardrobe' && records.get('wardrobe-imported')) continue;
    const bytes = new TextEncoder().encode(JSON.stringify([key, record]));
    const hash = await crypto.subtle.digest('SHA-256', bytes);
    sources.push({
      id: Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join(''),
      label: key === 'wardrobe' ? 'Старый гардероб без адреса' : key.slice('profile:'.length),
      preferred: key === `profile:${email?.trim().toLowerCase()}`,
      wardrobe: withExpandedDemo(record),
    });
  }
  return sources;
}

export function importItems(wardrobe) {
  return wardrobe.items.map(item => ({
    id: item.id, name: item.name, category: item.category, color: item.color, demo: isDemoItem(item),
  }));
}
