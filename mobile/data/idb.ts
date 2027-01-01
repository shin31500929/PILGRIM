/** IndexedDB を Promise で使うための小さな包み */
export function openDb(name: string, stores: Record<string, IDBObjectStoreParameters | undefined>) {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(name, 1);
    request.onupgradeneeded = () => {
      for (const [store, options] of Object.entries(stores))
        request.result.createObjectStore(store, options);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function result<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** まとめて書き込む。全部書けたときだけ成功する */
export function write(db: IDBDatabase, stores: string[], body: (tx: IDBTransaction) => void) {
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(stores, "readwrite");
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
    body(tx);
  });
}

export function read<T>(db: IDBDatabase, store: string, key: IDBValidKey) {
  return result<T | undefined>(db.transaction(store).objectStore(store).get(key));
}
