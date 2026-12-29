// Google sign-in and Drive sync.
// Scope drive.file: the app only sees files it created itself, not the whole Drive.
const DEFAULT_ROOT = '2027 Receipts'; // the one main folder in Google Drive

const drive = (() => {
  const SCOPE = 'https://www.googleapis.com/auth/drive.file';
  const API = 'https://www.googleapis.com/drive/v3';
  const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
  const FOLDER = 'application/vnd.google-apps.folder';

  const clientId = () => pref.get('clientId') || window.RECEIPTS_CLIENT_ID || '';
  const redirectUri = () => location.origin + location.pathname.replace(/[^/]*$/, '');

  class AuthError extends Error {}
  const token = () => {
    const t = JSON.parse(sessionStorage.getItem('receipts.token') || 'null');
    return t && t.exp > Date.now() ? t.value : null;
  };

  // Full-page redirect, not a popup: phones often block popups.
  function connect() {
    const state = crypto.randomUUID();
    sessionStorage.setItem('receipts.state', state);
    const p = new URLSearchParams({
      client_id: clientId(), redirect_uri: redirectUri(), response_type: 'token',
      scope: SCOPE, state, include_granted_scopes: 'false',
    });
    if (pref.get('account')) p.set('login_hint', pref.get('account'));
    location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + p);
  }

  // Called when the app opens. Returns null unless Google has just sent the user back.
  function handleRedirect() {
    const p = new URLSearchParams(location.hash.slice(1));
    if (!p.has('state')) return null;
    history.replaceState(null, '', location.pathname);
    const expected = sessionStorage.getItem('receipts.state');
    sessionStorage.removeItem('receipts.state');
    if (!expected || p.get('state') !== expected) return { error: 'That sign-in was not valid. Try again.' };
    if (p.get('error') === 'access_denied') return { error: 'Google Drive access was not given.' };
    if (p.has('error')) return { error: 'Google refused the sign-in: ' + p.get('error') };
    if (!(p.get('scope') || '').split(' ').includes(SCOPE)) return { error: 'Tick the Google Drive permission when signing in, then try again.' };
    sessionStorage.setItem('receipts.token', JSON.stringify({
      value: p.get('access_token'), exp: Date.now() + ((Number(p.get('expires_in')) || 3600) - 60) * 1000,
    }));
    return { ok: true };
  }

  async function request(url, opts = {}) {
    const t = token();
    if (!t) throw new AuthError('The Google connection has expired.');
    let res;
    try {
      res = await fetch(url, { ...opts, headers: { ...opts.headers, Authorization: 'Bearer ' + t } });
    } catch {
      throw new Error('No internet connection. Your receipts are safe on this device.');
    }
    if (res.ok) return res;
    if (res.status === 401) { sessionStorage.removeItem('receipts.token'); throw new AuthError('The Google connection has expired.'); }
    const body = await res.json().catch(() => null);
    const reason = body?.error?.errors?.[0]?.reason;
    const err = new Error(
      reason === 'storageQuotaExceeded' ? 'Your Google Drive is full.'
      : reason === 'accessNotConfigured' ? 'The Google Drive API is not turned on in Google Cloud.'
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
  // IDs are reserved first: if the reply is lost after a file arrives, the retry gets a 409 instead of a second copy.
  const ignore409 = e => { if (e.status !== 409) throw e; };

  const createFolder = (id, name, extra) =>
    json(`${API}/files?fields=id`, 'POST', { id, name, mimeType: FOLDER, ...extra }).catch(ignore409);

  async function upload(meta, buffer) {
    const pdf = new Blob([buffer], { type: 'application/pdf' });
    const type = { 'Content-Type': 'application/json; charset=UTF-8' };
    if (pdf.size > 4.5e6) { // multipart uploads are limited to 5 MB
      const start = await request(`${UPLOAD}?uploadType=resumable`, { method: 'POST', headers: type, body: JSON.stringify(meta) });
      return request(start.headers.get('Location'), { method: 'PUT', body: pdf });
    }
    const b = 'receipt' + crypto.randomUUID();
    const body = new Blob([
      `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: application/pdf\r\n\r\n`,
      pdf, `\r\n--${b}--`]);
    return request(`${UPLOAD}?uploadType=multipart&fields=id`, {
      method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${b}` }, body,
    });
  }

  // Different account: drop the old account's Drive references, keep whatever was not uploaded.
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
    const found = await list(`mimeType='${FOLDER}' and trashed=false and appProperties has { key='receiptsRoot' and value='1' }`, 'id,name');
    if (found[0]) {
      id = found[0].id;
      pref.set('rootName', found[0].name);
    } else {
      // Store the ID before creating, so a retry uses the same one.
      id = await newId();
      pref.set('rootId', id);
      await createFolder(id, pref.get('rootName') || DEFAULT_ROOT, { appProperties: { receiptsRoot: '1' } });
    }
    pref.set('rootId', id);
    return id;
  }

  async function pull(rootId) {
    const folders = await list(`'${rootId}' in parents and mimeType='${FOLDER}' and trashed=false`, 'id,name');
    const files = await list(`mimeType='application/pdf' and trashed=false`, 'id,name,parents,createdTime');
    await mergeRemote(folders, files.map(x => ({
      id: x.id, name: x.name, parentId: x.parents?.[0], createdAt: Date.parse(x.createdTime), ...parseName(x.name, x.createdTime),
    })));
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
      const r = await store.get('receipts', id); // read again: it may have changed meanwhile
      if (!r || r.synced) continue;
      const folder = folders.get(r.folderId);
      if (!folder) continue;
      try {
        if (!r.driveId) { r.driveId = await newId(); await store.put('receipts', r); }
        await upload({ id: r.driveId, name: r.name, parents: [folder.driveId], mimeType: 'application/pdf' }, r.pdf).catch(ignore409);
        const { pdf, ...rest } = r; // safely in Drive: free the space on this device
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
    notice: () => clientId() ? { text: 'Connect to save receipts to Google Drive', act: 'connect', label: 'Connect Google' }
      : { text: 'Google Drive is not set up yet', href: '#setup', label: 'Set up' },
    clientId, redirectUri, connect, handleRedirect, sync, AuthError,
    connected: () => !!token(),
    disconnect: () => sessionStorage.removeItem('receipts.token'),
    rename: (id, name) => json(`${API}/files/${id}?fields=id`, 'PATCH', { name }),
    trash: id => json(`${API}/files/${id}?fields=id`, 'PATCH', { trashed: true }).catch(e => { if (e.status !== 404) throw e; }),
    updateReceipt: (r, from, to) => json(
      `${API}/files/${r.driveId}?fields=id${from === to ? '' : `&addParents=${to}&removeParents=${from}`}`,
      'PATCH', { name: r.name }),
    folderUrl: id => `https://drive.google.com/drive/folders/${id}`,
    fileUrl: id => `https://drive.google.com/file/d/${id}/view`,
  };
})();
