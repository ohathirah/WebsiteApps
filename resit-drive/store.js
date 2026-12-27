// Simpanan dalam peranti: folder dan resit dalam IndexedDB, tetapan dalam localStorage.
const store = (() => {
  let dbp;
  const open = () => dbp ||= new Promise((res, rej) => {
    const r = indexedDB.open('resit-drive', 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('folders', { keyPath: 'id' });
      r.result.createObjectStore('receipts', { keyPath: 'id' });
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  const run = async (name, mode, fn) => {
    const db = await open();
    return new Promise((res, rej) => {
      const tx = db.transaction(name, mode);
      const req = fn(tx.objectStore(name));
      tx.oncomplete = () => res(req.result);
      tx.onerror = tx.onabort = () => rej(tx.error || new Error('Simpanan peranti gagal.'));
    });
  };
  return {
    all: name => run(name, 'readonly', s => s.getAll()),
    get: (name, id) => run(name, 'readonly', s => s.get(id)),
    put: (name, v) => run(name, 'readwrite', s => s.put(v)),
    del: (name, id) => run(name, 'readwrite', s => s.delete(id)),
  };
})();

// Awalan "resit." kerana app lain di domain yang sama berkongsi localStorage.
const pref = {
  get: k => localStorage.getItem('resit.' + k) || '',
  set: (k, v) => v ? localStorage.setItem('resit.' + k, v) : localStorage.removeItem('resit.' + k),
};
