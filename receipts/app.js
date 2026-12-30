const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const rm = n => 'RM' + n.toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const showDate = d => new Date(d + 'T00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const SUGGESTED = ['Fuel & tolls', 'Meals', 'Medical', 'Books & training', 'Office'];

let folders = [];
let receipts = [];
let query = '';
let syncing = null;
let syncError = '';

async function load() {
  folders = (await store.all('folders')).sort((a, b) => a.name.localeCompare(b.name, 'en'));
  receipts = (await store.all('receipts')).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
}
async function refresh() { await load(); render(); }

/* ---------- Screens ---------- */
// Plain names only: #home, #setup, #folder-<id>
const route = () => location.hash.slice(1);
const count = n => `${n} receipt${n === 1 ? '' : 's'}`;
const total = list => list.reduce((s, r) => s + (r.amount || 0), 0);

function render() {
  const page = route();
  const folder = folders.find(f => 'folder-' + f.id === page);
  $('#main').innerHTML = `
    <div class="strip"><div class="in"><span>${count(receipts.length)}</span><span>Total ${rm(total(receipts))}</span></div></div>
    <nav class="nav"><a href="#home">Folders</a><a class="logo" href="#home" aria-label="My Receipts, home"><i>MY</i>RECEIPTS</a><a href="#setup">Setup</a></nav>
    ${page === 'setup' ? settingsView() : folder ? folderView(folder) : homeView()}`;
  // Set from script because the page's security policy blocks inline style attributes.
  for (const h of document.querySelectorAll('h1[data-n]')) h.style.setProperty('--n', h.dataset.n);
}

function statusBar() {
  const waiting = receipts.filter(r => !r.synced).length;
  const left = `${count(waiting)} not in Drive yet${store.temporary ? '. Keep this page open' : ''}`;
  const bar = (kind, text, button = '') => `<div class="checks"></div><div class="status ${kind}"><div class="in"><span>${esc(text)}</span>${button}</div></div>`;
  if (syncing) return bar('', waiting ? `Saving ${count(waiting)} to Google Drive…` : 'Checking Google Drive…');
  if (!drive.connected()) {
    const n = drive.notice();
    return bar('warn', waiting && n.label ? left : n.text, n.href ? `<a class="btn small" href="${n.href}">${n.label}</a>`
      : n.act ? `<button class="btn small" data-act="${n.act}">${n.label}</button>` : '');
  }
  if (syncError) return bar('bad', syncError, '<button class="btn small" data-act="sync">Try again</button>');
  return bar('ok', waiting ? left : 'Everything is saved in Google Drive', '<button class="btn small" data-act="sync">Sync</button>');
}

function homeView() {
  const q = query.trim().toLowerCase();
  const root = pref.get('rootId');
  return `
    <header class="hero ${folders.length ? 'busy' : ''}"><div class="in">
      <div>${lettering(pref.get('rootName') || DEFAULT_ROOT).replace('</h1>', SPARK + '</h1>')}
      <p>${count(receipts.length)} in ${folders.length} folder${folders.length === 1 ? '' : 's'}</p>
      ${root ? `<a class="btn primary" href="${drive.folderUrl(root)}" target="_blank" rel="noopener">Open in Google Drive</a>` : ''}</div>
      <div class="picture">${SCENE}${SUN}</div></div></header>
    ${statusBar()}
    <div class="in body">${folders.length ? '<h2>Pick a <b>folder.</b></h2>' : ''}
    ${receipts.length ? `<input type="search" id="search" placeholder="Search shop, date or amount" aria-label="Search receipts" value="${esc(query)}">` : ''}
    <div id="results">${q ? searchResults(q) : folderGrid()}</div>
    </div>
    ${folders.length ? addBar() : ''}`;
}

function folderGrid() {
  if (!folders.length && syncing) return '';
  if (!folders.length) return `
    <section class="empty"><h2>Start with <b>one folder.</b></h2>
      <p>Pick a suggestion or name your own. Each receipt goes into one folder as a PDF.</p>
      <div class="chips">${SUGGESTED.map(s => `<button class="chip" data-act="suggest" data-name="${esc(s)}">${esc(s)}</button>`).join('')}</div>
      <button class="btn primary" data-act="newFolder">New folder</button></section>`;
  return `<ul class="grid">${folders.map((f, i) => {
    const list = receipts.filter(r => r.folderId === f.id);
    return `<li><a class="folder c${i % 4}" href="#folder-${f.id}"><strong>${esc(f.name)}</strong>
      <span>${count(list.length)}</span><b>${rm(total(list))}</b></a></li>`;
  }).join('')}<li><button class="folder new" data-act="newFolder">New folder</button></li></ul>`;
}

function searchResults(q) {
  const name = Object.fromEntries(folders.map(f => [f.id, f.name]));
  const hits = receipts.filter(r => [r.merchant, r.name, r.amount?.toFixed(2), showDate(r.date), name[r.folderId]].join(' ').toLowerCase().includes(q));
  return hits.length ? receiptList(hits, name) : `<p class="none">No receipts match this search.</p>`;
}

function receiptList(list, folderName) {
  return `<ul class="receipts">${list.map(r => `<li>
    ${r.synced ? `<a class="open" href="${drive.fileUrl(r.driveId)}" target="_blank" rel="noopener">` : `<button class="open" data-act="open" data-id="${r.id}">`}
      <strong>${esc(r.merchant || 'No shop name')}</strong>
      <span>${showDate(r.date)}${folderName ? ' · ' + esc(folderName[r.folderId] || '') : ''}${r.synced ? '' : ' · <em>Not in Drive yet</em>'}</span>
    ${r.synced ? '</a>' : '</button>'}
    <b>${r.amount == null ? '–' : rm(r.amount)}</b>
    <div class="acts"><button class="link" data-act="edit" data-id="${r.id}">Edit</button>
    <button class="link" data-act="delete" data-id="${r.id}">Delete</button></div></li>`).join('')}</ul>`;
}

function folderView(f) {
  const list = receipts.filter(r => r.folderId === f.id);
  const years = [...new Set(list.map(r => r.date.slice(0, 4)))];
  return `
    <header class="head in"><a class="back" href="#home">All folders</a>${lettering(f.name)}</header>
    ${statusBar()}
    <div class="in body"><div class="row tools">
      ${f.synced ? `<a class="btn small" href="${drive.folderUrl(f.driveId)}" target="_blank" rel="noopener">Open in Drive</a>
      <button class="btn small" data-act="copyLink" data-id="${f.id}">Copy link</button>` : ''}
      <button class="btn small" data-act="renameFolder" data-id="${f.id}">Rename</button>
      ${list.length ? '' : `<button class="btn small" data-act="deleteFolder" data-id="${f.id}">Delete folder</button>`}
    </div>
    ${list.length ? years.map(y => {
      const part = list.filter(r => r.date.startsWith(y));
      return `<section><h2 class="year"><span>${y}</span><span>${rm(total(part))}</span></h2>${receiptList(part)}</section>`;
    }).join('') : `<p class="none">This folder is empty. Take a photo of your first receipt.</p>`}</div>
    ${addBar(f.id)}`;
}

const addBar = (id = '') => `<div class="addbar">
  <button class="btn primary" data-act="add" data-src="camera" data-folder="${id}">Photograph receipt</button>
  <button class="btn" data-act="add" data-src="gallery" data-folder="${id}">Choose photos</button></div>`;

const setupHead = () => `<header class="head in"><a class="back" href="#home">All folders</a>${lettering('Setup')}</header>`;
const rootPanel = () => `<section class="panel"><h2>Main folder</h2>
      <form id="rootForm"><label class="field">Name in Google Drive <input id="rootName" maxlength="60" value="${esc(pref.get('rootName') || DEFAULT_ROOT)}"></label>
      <button class="btn">Save name</button></form></section>`;

function settingsView() {
  const link = (u, t) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`;
  return `
    ${setupHead()}<div class="in">${rootPanel()}
    <section class="panel"><h2>Google Drive</h2>
      <p>${drive.connected() ? 'Connected' + (pref.get('account') ? ' as ' + esc(pref.get('account')) : '') + '.' : 'Not connected.'}</p>
      ${drive.connected() ? '<button class="btn" data-act="disconnect">Disconnect</button>'
        : drive.clientId() ? '<button class="btn primary" data-act="connect">Connect Google</button>' : '<p>Enter the Client ID below first.</p>'}
      <p class="small-print">This app can only see files it created itself, not your whole Drive.</p></section>
    <section class="panel"><h2>One-time setup</h2>
      <ol>
        <li>${link('https://console.cloud.google.com/projectcreate', 'Create a Google Cloud project')}.</li>
        <li>${link('https://console.cloud.google.com/apis/library/drive.googleapis.com', 'Turn on the Google Drive API')}.</li>
        <li>${link('https://console.cloud.google.com/auth/overview', 'Fill in Google Auth Platform')}: choose <b>External</b>, then under <b>Audience</b> press <b>Publish app</b>.</li>
        <li>${link('https://console.cloud.google.com/auth/clients', 'Create a client')} of type <b>Web application</b>. Under <b>Authorized redirect URIs</b>, paste this exact address:
          <code id="redirect">${esc(drive.redirectUri())}</code> <button class="btn small" data-act="copyRedirect">Copy address</button></li>
        <li>Paste the <b>Client ID</b> here. Do not paste the client secret.</li>
      </ol>
      <form id="clientForm"><label class="field">Client ID <input id="clientId" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="….apps.googleusercontent.com" value="${esc(drive.clientId())}"></label>
      <p class="error" id="cError" role="alert"></p><button class="btn primary">Save Client ID</button></form></section></div>`;
}

/* ---------- Sync ---------- */
function sync() {
  if (syncing || !drive.connected()) return syncing;
  syncError = '';
  syncing = drive.sync()
    .catch(e => { if (!(e instanceof drive.AuthError)) syncError = e.message; })
    .finally(async () => {
      syncing = null;
      await refresh();
    });
  render();
  return syncing;
}
// A receipt saved during a sync may be missed, so sync once more after it ends.
async function syncAfterChange() { if (syncing) await syncing; return sync(); }

/* ---------- Receipt form ---------- */
const form = { pages: [], editing: null };

const parseAmount = s => {
  const t = s.trim().replace(/^rm\s*/i, '').replace(/,/g, '');
  if (!t) return null;
  return /^\d+(\.\d{1,2})?$/.test(t) ? Number(t) : NaN;
};
const fileName = (r, part = '') => [r.date, r.merchant.replace(/[\\/:*?"<>|_\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim() || 'Receipt',
  r.amount == null ? '' : 'RM' + r.amount.toFixed(2), part].filter(Boolean).join('_') + '.pdf';
const formValues = () => ({ folderId: $('#rFolder').value, merchant: $('#rMerchant').value.trim(), date: $('#rDate').value, amount: parseAmount($('#rAmount').value) });
const splitting = () => !form.editing && form.pages.length > 1 && $('#split').checked;

function openReceipt(folderId, editing = null) {
  form.pages = [];
  form.editing = editing;
  $('#receiptForm').reset();
  $('#receiptTitle').textContent = editing ? 'Edit receipt' : 'New receipt';
  $('#rSave').textContent = editing ? 'Save changes' : 'Save PDF';
  $('#pageArea').hidden = !!editing;
  $('#rFolder').innerHTML = folders.map(f => `<option value="${f.id}">${esc(f.name)}</option>`).join('');
  $('#rFolder').value = editing?.folderId || folderId || pref.get('lastFolder');
  if (!$('#rFolder').value) $('#rFolder').selectedIndex = 0;
  $('#rDate').value = editing?.date || today();
  $('#rMerchant').value = editing?.merchant || '';
  $('#rAmount').value = editing?.amount?.toFixed(2) ?? '';
  $('#rError').textContent = '';
  drawPages();
  $('#receiptDialog').showModal();
}

function drawPages() {
  $('#pages').replaceChildren(...form.pages.map((p, i) => {
    const el = document.createElement('figure');
    const c = drawPage(p.img, { rotate: p.rotate, scan: $('#scan').checked }, 480);
    c.setAttribute('role', 'img');
    c.setAttribute('aria-label', `Page ${i + 1}`);
    const cap = document.createElement('figcaption');
    cap.innerHTML = `<button type="button" class="link" data-act="rotate" data-i="${i}">Rotate</button><button type="button" class="link" data-act="dropPage" data-i="${i}">Remove</button>`;
    el.append(c, cap);
    return el;
  }));
  $('#splitRow').hidden = form.pages.length < 2;
  updateName();
}

function updateName() {
  const v = formValues();
  if (Number.isNaN(v.amount)) v.amount = null;
  $('#rAmount').disabled = $('#rMerchant').disabled = splitting();
  $('#rName').textContent = splitting()
    ? `${form.pages.length} separate PDFs. Add shop names and amounts later with Edit.`
    : v.date ? 'File name: ' + fileName(v) : '';
}

async function addImages(files) {
  $('#rError').textContent = '';
  for (const f of files) {
    try { form.pages.push({ img: await decodeImage(f), rotate: 0 }); }
    catch (e) { $('#rError').textContent = e.message; }
  }
  drawPages();
}

async function saveReceipt() {
  const v = formValues();
  const fail = m => { $('#rError').textContent = m; };
  if (!form.editing && !form.pages.length) return fail('Add at least one photo.');
  if (!v.date) return fail('Choose the receipt date.');
  if (!splitting() && Number.isNaN(v.amount)) return fail('The amount must be a number, like 12.50.');

  if (form.editing) {
    if (syncing) await syncing;
    const old = await store.get('receipts', form.editing.id);
    if (!old) return fail('This receipt is gone. It may have been deleted in Drive.');
    const next = { ...old, ...v, name: fileName(v) };
    if (old.synced) {
      const from = folders.find(f => f.id === old.folderId);
      const to = folders.find(f => f.id === v.folderId);
      if (!to?.synced) return fail('That folder is not in Drive yet. Press Sync first.');
      await drive.updateReceipt(next, from.driveId, to.driveId);
      next.syncedAt = Date.now();
    }
    await store.put('receipts', next);
  } else {
    const scan = $('#scan').checked;
    const multi = splitting();
    const docs = [];
    const jpegs = [];
    for (const p of form.pages) jpegs.push(await canvasToJpeg(drawPage(p.img, { rotate: p.rotate, scan })));
    if (multi) jpegs.forEach((j, i) => docs.push({ blob: buildPdf([j]), merchant: '', amount: null, part: String(i + 1) }));
    else docs.push({ blob: buildPdf(jpegs), merchant: v.merchant, amount: v.amount, part: '' });
    for (const d of docs) {
      const r = { id: crypto.randomUUID(), folderId: v.folderId, date: v.date, merchant: d.merchant, amount: d.amount, createdAt: Date.now(), synced: false, driveId: null };
      await store.put('receipts', { ...r, name: fileName(r, d.part), pdf: await d.blob.arrayBuffer() });
    }
    navigator.storage?.persist?.().catch(() => {});
  }
  pref.set('lastFolder', v.folderId);
  $('#receiptDialog').close();
  await refresh();
  toast(form.editing ? 'Changes saved' : drive.connected() ? 'PDF made, saving to Google Drive' : 'PDF saved on this device');
  if (!form.editing) syncAfterChange();
}

/* ---------- Folders ---------- */
let renaming = null;
function openFolder(f = null) {
  renaming = f;
  $('#folderTitle').textContent = f ? 'Rename folder' : 'New folder';
  $('#fName').value = f?.name || '';
  $('#fError').textContent = '';
  $('#folderDialog').showModal();
}
async function saveFolder(name) {
  name = name.trim();
  if (!name) throw new Error('Enter a folder name.');
  if (folders.some(f => f.id !== renaming?.id && f.name.toLowerCase() === name.toLowerCase())) throw new Error('A folder with this name already exists.');
  if (syncing) await syncing;
  if (renaming) {
    const f = await store.get('folders', renaming.id);
    if (!f) throw new Error('This folder is gone.');
    if (f.synced) await drive.rename(f.driveId, name);
    await store.put('folders', { ...f, name, syncedAt: Date.now() });
  } else {
    await store.put('folders', { id: crypto.randomUUID(), name, createdAt: Date.now(), driveId: null, synced: false });
  }
  await refresh();
  syncAfterChange();
}

/* ---------- Actions ---------- */
function ask(text) {
  const d = $('#askDialog');
  $('#askText').textContent = text;
  d.showModal();
  return new Promise(res => {
    let yes = false;
    $('#askYes').onclick = () => { yes = true; d.close(); };
    d.onclose = () => res(yes);
  });
}

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 3500);
}
const copy = async s => { await navigator.clipboard.writeText(s); toast('Copied'); };

const actions = {
  connect: () => drive.connect(),
  disconnect: () => { drive.disconnect(); render(); },
  sync: () => sync(),
  newFolder: () => openFolder(),
  suggest: el => { renaming = null; return saveFolder(el.dataset.name); },
  renameFolder: el => openFolder(folders.find(f => f.id === el.dataset.id)),
  async deleteFolder(el) {
    if (!await ask('Delete this empty folder?')) return;
    if (syncing) await syncing;
    const f = await store.get('folders', el.dataset.id);
    if ((await store.all('receipts')).some(r => r.folderId === el.dataset.id)) throw new Error('This folder is no longer empty.');
    if (f?.synced) { await drive.trash(f.driveId); trashedIds.add(f.driveId); }
    await store.del('folders', el.dataset.id);
    location.hash = 'home';
    await refresh();
  },
  add: el => { openReceipt(el.dataset.folder); $(`#${el.dataset.src}Input`).click(); },
  camera: () => $('#cameraInput').click(),
  gallery: () => $('#galleryInput').click(),
  close: el => el.closest('dialog').close(),
  rotate: el => { const p = form.pages[el.dataset.i]; p.rotate = (p.rotate + 90) % 360; drawPages(); },
  dropPage: el => { form.pages.splice(el.dataset.i, 1); drawPages(); },
  open(el) {
    const r = receipts.find(x => x.id === el.dataset.id);
    const url = URL.createObjectURL(new Blob([r.pdf], { type: 'application/pdf' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: r.name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  },
  edit: el => openReceipt('', receipts.find(r => r.id === el.dataset.id)),
  async delete(el) {
    const seen = receipts.find(r => r.id === el.dataset.id);
    if (!await ask(seen.synced ? `Delete "${seen.name}"? It moves to the Google Drive bin.` : `Delete "${seen.name}"? It is not in Drive yet, so it will be gone for good.`)) return;
    if (syncing) await syncing;
    const r = await store.get('receipts', seen.id);
    if (r?.synced) { await drive.trash(r.driveId); trashedIds.add(r.driveId); }
    await store.del('receipts', seen.id);
    await refresh();
    toast('Receipt deleted');
  },
  copyLink: el => copy(drive.folderUrl(folders.find(f => f.id === el.dataset.id).driveId)),
  copyRedirect: () => copy(drive.redirectUri()),
};

document.addEventListener('click', async e => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  try { await actions[el.dataset.act](el); } catch (err) { toast(err.message); await refresh(); }
});

document.addEventListener('submit', async e => {
  e.preventDefault();
  const buttons = e.target.querySelectorAll('button[type=submit], button:not([type])');
  const showError = id => err => { $(id).textContent = err.message; };
  buttons.forEach(b => { b.disabled = true; });
  try {
    if (e.target.id === 'receiptForm') await saveReceipt().catch(showError('#rError'));
    if (e.target.id === 'folderForm') await saveFolder($('#fName').value).then(() => $('#folderDialog').close(), showError('#fError'));
    if (e.target.id === 'rootForm') {
      const name = $('#rootName').value.trim();
      if (!name) return toast('Enter a name for the main folder.');
      if (syncing) await syncing;
      if (pref.get('rootId')) await drive.rename(pref.get('rootId'), name);
      pref.set('rootName', name);
      toast('Main folder name saved');
    }
    if (e.target.id === 'clientForm') {
      const id = $('#clientId').value.trim();
      if (id && !/^[\w-]+\.apps\.googleusercontent\.com$/.test(id)) { $('#cError').textContent = 'The Client ID must end with .apps.googleusercontent.com'; return; }
      pref.set('clientId', id);
      render();
      toast('Client ID saved');
    }
  } catch (err) { toast(err.message); } finally { buttons.forEach(b => { b.disabled = false; }); }
});

document.addEventListener('input', e => {
  if (e.target.id === 'search') {
    query = e.target.value;
    const q = query.trim().toLowerCase();
    $('#results').innerHTML = q ? searchResults(q) : folderGrid();
  }
  if (e.target.id === 'scan') drawPages();
  else if (e.target.closest('#receiptForm')) updateName();
});
for (const id of ['#cameraInput', '#galleryInput']) {
  $(id).addEventListener('change', async e => { const files = [...e.target.files]; e.target.value = ''; await addImages(files); });
}
window.addEventListener('hashchange', () => { render(); scrollTo(0, 0); });
window.addEventListener('online', () => sync());

(async () => {
  const back = drive.handleRedirect();
  await refresh();
  if (back?.error) toast(back.error);
  sync();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
})();
