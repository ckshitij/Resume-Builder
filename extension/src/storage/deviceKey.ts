const DATABASE = 'resume-builder-keys';
const STORE = 'keys';
const ID = 'device';

function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DATABASE, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const request = action(db.transaction(STORE, mode).objectStore(STORE));
      request.onsuccess = () => { resolve(request.result); db.close(); };
      request.onerror = () => { reject(request.error); db.close(); };
    };
  });
}

/** An encryption key that belongs to this Chrome profile. Its bytes can never be read back by code. */
export async function deviceKey(): Promise<CryptoKey> {
  const saved = await run<CryptoKey | undefined>('readonly', (store) => store.get(ID));
  if (saved) return saved;
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  await run('readwrite', (store) => store.put(key, ID));
  return key;
}
