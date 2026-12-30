// On-device storage. PDFs live apart from their details so that listing receipts stays light.
// Falls back to memory where the browser blocks storage (store.temporary is then true).
const store = (() => {
  const mem = { folders: new Map(), receipts: new Map(), pdfs: new Map() };
  let dbp;
  const open = () => dbp ||= new Promise((res, rej) => {
    const r = indexedDB.open('receipts-app', 2);
    r.onupgradeneeded = e => {
      const db = r.result;
      for (const name of Object.keys(mem)) if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: 'id' });
      if (e.oldVersion !== 1) return;
      // Version 1 kept each PDF inside its receipt.
      const pdfs = r.transaction.objectStore('pdfs');
      r.transaction.objectStore('receipts').openCursor().onsuccess = ev => {
        const cursor = ev.target.result;
        if (!cursor) return;
        const { pdf, ...rest } = cursor.value;
        if (pdf) { pdfs.put({ id: rest.id, pdf }); cursor.update(rest); }
        cursor.continue();
      };
    };
    r.onsuccess = () => { r.result.onversionchange = () => r.result.close(); res(r.result); };
    r.onerror = () => rej(r.error);
  }).catch(() => { api.temporary = true; return null; });
  const run = async (name, mode, fn, memFn) => {
    const db = await open();
    if (!db) return memFn(mem[name]);
    return new Promise((res, rej) => {
      const tx = db.transaction(name, mode);
      const req = fn(tx.objectStore(name));
      tx.oncomplete = () => res(req.result);
      tx.onerror = tx.onabort = () => rej(tx.error?.name === 'QuotaExceededError'
        ? new Error('This device is out of space. Save your receipts to your files, then delete some here.')
        : new Error('This device could not save the data.'));
    });
  };
  const api = {
    temporary: false,
    all: name => run(name, 'readonly', s => s.getAll(), m => [...m.values()].map(v => ({ ...v }))),
    get: (name, id) => run(name, 'readonly', s => s.get(id), m => m.has(id) ? { ...m.get(id) } : undefined),
    put: (name, v) => run(name, 'readwrite', s => s.put(v), m => { m.set(v.id, { ...v }); }),
    del: (name, id) => run(name, 'readwrite', s => s.delete(id), m => { m.delete(id); }),
  };
  return api;
})();

// Prefixed because other apps on the same domain share localStorage.
const pref = (() => {
  const mem = {};
  return {
    get: k => { try { return localStorage.getItem('receipts.' + k) || ''; } catch { return mem[k] || ''; } },
    set: (k, v) => {
      try { v ? localStorage.setItem('receipts.' + k, v) : localStorage.removeItem('receipts.' + k); } catch { mem[k] = v; }
    },
  };
})();
