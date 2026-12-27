// Log masuk Google + segerak dengan Drive.
// Skop drive.file: app hanya nampak fail yang app ini sendiri cipta, bukan seluruh Drive.
const drive = (() => {
  const SCOPE = 'https://www.googleapis.com/auth/drive.file';
  const API = 'https://www.googleapis.com/drive/v3';
  const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
  const FOLDER = 'application/vnd.google-apps.folder';
  const GRACE = 2 * 60 * 1000; // fail baru mungkin belum muncul dalam senarai Drive

  const clientId = () => pref.get('clientId') || window.RESIT_CLIENT_ID || '';
  const redirectUri = () => location.origin + location.pathname.replace(/[^/]*$/, '');

  class AuthError extends Error {}
  const token = () => {
    const t = JSON.parse(sessionStorage.getItem('resit.token') || 'null');
    return t && t.exp > Date.now() ? t.value : null;
  };

  // Guna redirect penuh, bukan popup: popup kerap disekat pada telefon.
  function connect() {
    const state = crypto.randomUUID();
    sessionStorage.setItem('resit.state', state);
    const p = new URLSearchParams({
      client_id: clientId(), redirect_uri: redirectUri(), response_type: 'token',
      scope: SCOPE, state, include_granted_scopes: 'false',
    });
    if (pref.get('account')) p.set('login_hint', pref.get('account'));
    location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + p);
  }

  // Dipanggil semasa app dibuka. Pulangkan null jika ini bukan balikan daripada Google.
  function handleRedirect() {
    const p = new URLSearchParams(location.hash.slice(1));
    if (!p.has('state')) return null;
    history.replaceState(null, '', location.pathname);
    const expected = sessionStorage.getItem('resit.state');
    sessionStorage.removeItem('resit.state');
    if (!expected || p.get('state') !== expected) return { error: 'Log masuk tidak sah. Cuba sekali lagi.' };
    if (p.get('error') === 'access_denied') return { error: 'Kebenaran Google Drive tidak diberikan.' };
    if (p.has('error')) return { error: 'Google menolak log masuk: ' + p.get('error') };
    if (!(p.get('scope') || '').split(' ').includes(SCOPE)) return { error: 'Tandakan kebenaran Google Drive semasa log masuk, kemudian cuba lagi.' };
    sessionStorage.setItem('resit.token', JSON.stringify({
      value: p.get('access_token'), exp: Date.now() + ((Number(p.get('expires_in')) || 3600) - 60) * 1000,
    }));
    return { ok: true };
  }

  async function request(url, opts = {}) {
    const t = token();
    if (!t) throw new AuthError('Sambungan Google telah tamat.');
    let res;
    try {
      res = await fetch(url, { ...opts, headers: { ...opts.headers, Authorization: 'Bearer ' + t } });
    } catch {
      throw new Error('Tiada sambungan internet. Resit selamat dalam peranti ini.');
    }
    if (res.ok) return res;
    if (res.status === 401) { sessionStorage.removeItem('resit.token'); throw new AuthError('Sambungan Google telah tamat.'); }
    const body = await res.json().catch(() => null);
    const reason = body?.error?.errors?.[0]?.reason;
    const err = new Error(
      reason === 'storageQuotaExceeded' ? 'Google Drive anda sudah penuh.'
      : reason === 'accessNotConfigured' ? 'Google Drive API belum dihidupkan dalam Google Cloud.'
      : `Google Drive: ${body?.error?.message || res.status}`);
    err.status = res.status;
    throw err;
  }
  const json = async (url, method = 'GET', body) => (await request(url, body === undefined ? { method } : {
    method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  })).json();

  async function list(q, fields) {
    const files = [];
    let pageToken = '';
    do {
      const p = new URLSearchParams({ q, fields: `nextPageToken,files(${fields})`, pageSize: '1000', orderBy: 'createdTime' });
      if (pageToken) p.set('pageToken', pageToken);
      const r = await json(`${API}/files?${p}`);
      files.push(...r.files);
      pageToken = r.nextPageToken;
    } while (pageToken);
    return files;
  }

  const newId = async () => (await json(`${API}/files/generateIds?count=1&space=drive&type=files`)).ids[0];
  // ID ditempah dahulu: jika internet putus selepas fail diterima, cubaan semula dapat 409, bukan salinan kedua.
  const ignore409 = e => { if (e.status !== 409) throw e; };

  const createFolder = (id, name, extra) =>
    json(`${API}/files?fields=id`, 'POST', { id, name, mimeType: FOLDER, ...extra }).catch(ignore409);

  async function upload(meta, buffer) {
    const pdf = new Blob([buffer], { type: 'application/pdf' });
    const type = { 'Content-Type': 'application/json; charset=UTF-8' };
    if (pdf.size > 4.5e6) { // had multipart ialah 5 MB
      const start = await request(`${UPLOAD}?uploadType=resumable`, { method: 'POST', headers: type, body: JSON.stringify(meta) });
      return request(start.headers.get('Location'), { method: 'PUT', body: pdf });
    }
    const b = 'resit' + crypto.randomUUID();
    const body = new Blob([
      `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: application/pdf\r\n\r\n`,
      pdf, `\r\n--${b}--`]);
    return request(`${UPLOAD}?uploadType=multipart&fields=id`, {
      method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${b}` }, body,
    });
  }

  // Drive hadkan setiap appProperties kepada 124 bait (kunci + nilai).
  function clip(s, max = 110) {
    while (new TextEncoder().encode(s).length > max) s = [...s].slice(0, -1).join('');
    return s;
  }
  const props = r => ({ date: r.date, merchant: clip(r.merchant), amount: r.amount == null ? '' : String(r.amount) });

  // Akaun lain: buang rujukan Drive akaun lama, kekalkan apa yang belum dimuat naik.
  async function checkAccount() {
    const { user } = await json(`${API}/about?fields=user(emailAddress)`);
    if (pref.get('account') && pref.get('account') !== user.emailAddress) {
      pref.set('rootId', '');
      for (const r of await store.all('receipts')) {
        if (r.synced) await store.del('receipts', r.id);
        else await store.put('receipts', { ...r, driveId: null });
      }
      for (const f of await store.all('folders')) await store.put('folders', { ...f, driveId: null, synced: false });
    }
    pref.set('account', user.emailAddress);
  }

  async function ensureRoot() {
    let id = pref.get('rootId');
    if (id) {
      try {
        const f = await json(`${API}/files/${id}?fields=id,name,trashed`);
        if (!f.trashed) { pref.set('rootName', f.name); return id; }
      } catch (e) { if (e.status !== 404) throw e; }
      pref.set('rootId', '');
    }
    const found = await list(`mimeType='${FOLDER}' and trashed=false and appProperties has { key='resitRoot' and value='1' }`, 'id,name');
    if (found[0]) {
      id = found[0].id;
      pref.set('rootName', found[0].name);
    } else {
      // Simpan ID sebelum cipta supaya cubaan semula guna ID yang sama.
      id = await newId();
      pref.set('rootId', id);
      await createFolder(id, pref.get('rootName') || 'Resit Saya', { appProperties: { resitRoot: '1' } });
    }
    pref.set('rootId', id);
    return id;
  }

  async function pull(rootId) {
    const remote = await list(`'${rootId}' in parents and mimeType='${FOLDER}' and trashed=false`, 'id,name');
    const local = await store.all('folders');
    const receipts = await store.all('receipts');
    const settled = x => x.synced && Date.now() - (x.syncedAt || 0) > GRACE;

    for (const rf of remote) {
      const same = n => n.trim().toLowerCase();
      const m = local.find(f => f.driveId === rf.id) || local.find(f => !f.synced && same(f.name) === same(rf.name));
      const next = { id: m?.id || crypto.randomUUID(), createdAt: m?.createdAt || Date.now(), syncedAt: m?.syncedAt, name: rf.name, driveId: rf.id, synced: true };
      if (m) Object.assign(m, next); else local.push(next);
      await store.put('folders', next);
    }
    for (const f of local) {
      if (!settled(f) || remote.some(rf => rf.id === f.driveId)) continue;
      // Folder dipadam di Drive. Kekalkan jika masih ada resit yang belum naik.
      if (receipts.some(r => r.folderId === f.id && !r.synced)) await store.put('folders', { ...f, driveId: null, synced: false });
      else await store.del('folders', f.id);
    }

    const byDrive = new Map((await store.all('folders')).filter(f => f.driveId).map(f => [f.driveId, f.id]));
    const files = (await list(`mimeType='application/pdf' and trashed=false`, 'id,name,parents,appProperties,createdTime'))
      .filter(x => byDrive.has(x.parents?.[0]));
    for (const x of files) {
      const m = receipts.find(r => r.driveId === x.id);
      const p = x.appProperties || {};
      await store.put('receipts', {
        id: m?.id || crypto.randomUUID(), folderId: byDrive.get(x.parents[0]), name: x.name,
        date: p.date || x.createdTime.slice(0, 10), merchant: p.merchant || '', amount: p.amount ? Number(p.amount) : null,
        createdAt: Date.parse(x.createdTime), driveId: x.id, synced: true, syncedAt: m?.syncedAt,
      });
    }
    for (const r of receipts) if (settled(r) && !files.some(x => x.id === r.driveId)) await store.del('receipts', r.id);
  }

  async function push(rootId) {
    for (const f of await store.all('folders')) {
      if (f.synced) continue;
      if (!f.driveId) { f.driveId = await newId(); await store.put('folders', f); }
      await createFolder(f.driveId, f.name, { parents: [rootId] });
      await store.put('folders', { ...f, synced: true, syncedAt: Date.now() });
    }
    const folders = new Map((await store.all('folders')).map(f => [f.id, f]));
    let failed = null;
    for (const { id } of (await store.all('receipts')).filter(r => !r.synced)) {
      const r = await store.get('receipts', id); // baca semula: mungkin diubah semasa segerak
      if (!r || r.synced) continue;
      const folder = folders.get(r.folderId);
      if (!folder) continue;
      try {
        if (!r.driveId) { r.driveId = await newId(); await store.put('receipts', r); }
        await upload({ id: r.driveId, name: r.name, parents: [folder.driveId], mimeType: 'application/pdf', appProperties: props(r) }, r.pdf).catch(ignore409);
        const { pdf, ...rest } = r; // sudah selamat di Drive, lepaskan ruang peranti
        await store.put('receipts', { ...rest, synced: true, syncedAt: Date.now() });
      } catch (e) {
        if (e instanceof AuthError) throw e;
        failed = e;
      }
    }
    if (failed) throw failed;
  }

  async function sync() {
    await checkAccount();
    const rootId = await ensureRoot();
    await pull(rootId);
    await push(rootId);
  }

  return {
    clientId, redirectUri, connect, handleRedirect, sync, AuthError,
    connected: () => !!token(),
    disconnect: () => sessionStorage.removeItem('resit.token'),
    rename: (id, name) => json(`${API}/files/${id}?fields=id`, 'PATCH', { name }),
    trash: id => json(`${API}/files/${id}?fields=id`, 'PATCH', { trashed: true }).catch(e => { if (e.status !== 404) throw e; }),
    updateReceipt: (r, from, to) => json(
      `${API}/files/${r.driveId}?fields=id${from === to ? '' : `&addParents=${to}&removeParents=${from}`}`,
      'PATCH', { name: r.name, appProperties: props(r) }),
    folderUrl: id => `https://drive.google.com/drive/folders/${id}`,
    fileUrl: id => `https://drive.google.com/file/d/${id}/view`,
  };
})();
