// Drive connection for the version hosted on claude.ai: it uses the viewer's own
// Google Drive connector, so no Google Cloud set-up is needed. Same interface as drive.js.
const drive = (() => {
  const SERVER = 'Google Drive';
  const FOLDER = 'application/vnd.google-apps.folder';
  let mcp = null;
  let loading = true;
  let fileArgs = false;

  function explain(e) {
    const text = {
      needs_reauth: 'Google Drive needs to be reconnected in claude.ai: Settings, then Connectors.',
      server_not_connected: 'Google Drive is not connected. Add it in claude.ai: Settings, then Connectors.',
      selection_required: 'You have more than one Google Drive connector. Choose one when Claude asks.',
      approval_required: 'Google Drive access was not allowed. Try again and choose Allow.',
      not_in_manifest: 'Google Drive access was not allowed for this page.',
      consent_required: 'Google Drive access was not allowed. Try again and choose Allow.',
      blocked_by_policy: 'This Google Drive action is unavailable for your account.',
      tool_error: 'Google Drive refused this: ' + e?.message,
      held_export: e?.message || 'Google Drive cannot be used in this view.',
    }[e?.code] || 'Google Drive did not answer. Try again in a minute.';
    return Object.assign(new Error(text), { code: e?.code, detail: e?.message || '' });
  }
  async function call(tool, input) {
    if (!mcp) throw new Error('Google Drive is not available in this view.');
    try { return (await mcp.callTool(SERVER, tool, input, { cache: false })).payload || {}; }
    catch (e) { throw explain(e); }
  }

  async function search(query) {
    const files = [];
    let pageToken;
    do {
      const r = await call('search_files', { query, excludeContentSnippets: true, pageSize: 100, ...(pageToken && { pageToken }) });
      files.push(...(r.files || []));
      pageToken = r.nextPageToken;
    } while (pageToken);
    return files.filter(f => !f.trashed);
  }
  const marked = (name, value) => search(`appProperties has { key = '${name}' and value = '${value}' }`);

  async function findRoot() {
    const known = pref.get('rootId');
    const found = (await marked('receiptsRoot', '1')).sort((a, b) => a.createdTime.localeCompare(b.createdTime));
    let root = found.find(f => f.id === known) || found[0];
    if (!root && known) {
      try {
        const f = await call('get_file_metadata', { fileId: known, excludeContentSnippets: true });
        if (!f.trashed) root = f;
      } catch (e) { if (!/not.?found/i.test(e.detail)) throw e; }
    }
    pref.set('rootId', root?.id || '');
    if (root) pref.set('rootName', root.title);
    return root?.id;
  }
  async function createFolder(title, extra) {
    return (await call('create_file', { title, contentMimeType: FOLDER, ...extra })).id;
  }

  const toBase64 = buffer => new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result.split(',')[1]);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(new Blob([buffer]));
  });
  async function upload(r, parentId) {
    if (!fileArgs && r.pdf.byteLength > 700000) throw new Error('This PDF is too large to send from this view. Open the page in a browser at claude.ai.');
    const base64Content = fileArgs
      ? { $file: { data: new Blob([r.pdf], { type: 'application/pdf' }), name: 'receipt.pdf', type: 'application/pdf' } }
      : await toBase64(r.pdf);
    const file = await call('create_file', {
      title: r.name, parentId, contentMimeType: 'application/pdf', disableConversionToGoogleType: true, base64Content,
      addAppProperties: [{ name: 'receiptId', value: r.id }],
    });
    return file.id;
  }

  async function markSaved(r, driveId) {
    const { pdf, tried, ...rest } = r; // safely in Drive: free the space on this device
    await store.put('receipts', { ...rest, driveId, synced: true, syncedAt: Date.now() });
  }

  // byUser: a write whose answer was lost is only repeated after a tap, and only once Drive says it is not there.
  async function sync(byUser) {
    let rootId = await findRoot();
    // Settle uploads whose answer was lost before listing, or they would show up twice.
    for (const r of (await store.all('receipts')).filter(r => !r.synced && r.tried)) {
      const file = (await marked('receiptId', r.id))[0];
      if (file) await markSaved(r, file.id);
    }
    if (rootId) {
      const [folders, files] = await Promise.all([
        search(`parentId = '${rootId}' and mimeType = '${FOLDER}'`),
        search(`'${rootId}' in ancestors and mimeType = 'application/pdf'`),
      ]);
      await mergeRemote(folders.map(f => ({ id: f.id, name: f.title })), files.map(f => ({
        id: f.id, name: f.title, parentId: f.parentId, createdAt: Date.parse(f.createdTime), ...parseName(f.title, f.createdTime),
      })));
    }
    const pending = (await store.all('folders')).filter(f => !f.synced);
    if (!byUser && pending.some(f => f.tried)) return;
    if (pending.length && !rootId) {
      rootId = await createFolder(pref.get('rootName') || 'My Receipts', { addAppProperties: [{ name: 'receiptsRoot', value: '1' }] });
      pref.set('rootId', rootId);
    }
    for (const f of pending) {
      await store.put('folders', { ...f, tried: true });
      const { tried, ...rest } = f;
      await store.put('folders', { ...rest, driveId: await createFolder(f.name, { parentId: rootId }), synced: true, syncedAt: Date.now() });
    }

    const folders = new Map((await store.all('folders')).map(f => [f.id, f]));
    let failed = null;
    for (const { id } of (await store.all('receipts')).filter(r => !r.synced)) {
      const r = await store.get('receipts', id); // read again: it may have changed meanwhile
      const folder = r && folders.get(r.folderId);
      if (!folder?.driveId || r.synced || (r.tried && !byUser)) continue;
      try {
        await store.put('receipts', { ...r, tried: true });
        await markSaved(r, await upload(r, folder.driveId));
      } catch (e) { failed = e; }
    }
    if (failed) throw failed;
  }

  return {
    hosted: true,
    AuthError: class extends Error {},
    handleRedirect: () => null,
    async ready() {
      mcp = await (window.claude?.use?.('mcp') ?? null);
      if (mcp) fileArgs = await mcp.listTools().then(r => !!r.fileArgs, () => false);
      loading = false;
    },
    connected: () => !!mcp,
    notice: () => loading ? { text: 'Connecting to Google Drive…' }
      : { text: 'Google Drive is not available in this view. Open this page on claude.ai while signed in.' },
    sync,
    rename: (id, title) => call('update_file', { fileId: id, title }),
    trash: id => call('trash_file', { fileId: id }),
    updateReceipt: (r, from, to) => call('update_file', { fileId: r.driveId, title: r.name, ...(from !== to && { parentId: to }) }),
    folderUrl: id => `https://drive.google.com/drive/folders/${id}`,
    fileUrl: id => `https://drive.google.com/file/d/${id}/view`,
  };
})();
