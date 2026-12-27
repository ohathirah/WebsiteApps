const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const rm = n => 'RM' + n.toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const showDate = d => new Date(d + 'T00:00').toLocaleDateString('ms-MY', { day: 'numeric', month: 'short', year: 'numeric' });
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const SUGGESTED = ['Petrol & tol', 'Makan', 'Perubatan', 'Buku & latihan', 'Pejabat'];

let folders = [];
let receipts = [];
let query = '';
let syncing = null;
let syncError = '';

async function load() {
  folders = (await store.all('folders')).sort((a, b) => a.name.localeCompare(b.name, 'ms'));
  receipts = (await store.all('receipts')).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
}
async function refresh() { await load(); render(); }

/* ---------- Skrin ---------- */
const route = () => location.hash.replace(/^#\/?/, '').split('/');
const total = list => list.reduce((s, r) => s + (r.amount || 0), 0);

function render() {
  const [page, id] = route();
  const folder = page === 'f' && folders.find(f => f.id === id);
  $('#main').innerHTML = page === 'tetapan' ? settingsView() : folder ? folderView(folder) : homeView();
}

function statusBar() {
  const waiting = receipts.filter(r => !r.synced).length;
  const n = `${waiting} resit belum masuk Drive`;
  if (syncing) return `<div class="status"><span>Sedang menyimpan ke Google Drive…</span></div>`;
  if (!drive.clientId()) return `<div class="status warn"><span>${waiting ? n + '. ' : ''}Google Drive belum disambung.</span><a class="btn small" href="#/tetapan">Sediakan</a></div>`;
  if (!drive.connected()) return `<div class="status warn"><span>${waiting ? n : 'Sambung untuk kemas kini dari Drive'}</span><button class="btn small" data-act="connect">Sambung Google</button></div>`;
  if (syncError) return `<div class="status bad"><span>${esc(syncError)}</span><button class="btn small" data-act="sync">Cuba lagi</button></div>`;
  return `<div class="status ok"><span>${waiting ? n : 'Semua resit ada dalam Google Drive'}</span><button class="btn small" data-act="sync">Segerak</button></div>`;
}

function homeView() {
  const q = query.trim().toLowerCase();
  const root = pref.get('rootId');
  return `
    <header class="top">
      <div><h1>${esc(pref.get('rootName') || 'Resit Saya')}</h1>
      <p>${receipts.length} resit dalam ${folders.length} folder</p></div>
      <a class="btn quiet" href="#/tetapan">Tetapan</a>
    </header>
    ${statusBar()}
    ${receipts.length ? `<input type="search" id="search" placeholder="Cari kedai, tarikh atau jumlah" aria-label="Cari resit" value="${esc(query)}">` : ''}
    <div id="results">${q ? searchResults(q) : folderGrid()}</div>
    ${root && drive.clientId() ? `<p class="foot"><a href="${drive.folderUrl(root)}" target="_blank" rel="noopener">Buka folder utama dalam Google Drive</a></p>` : ''}
    ${folders.length ? addBar() : ''}`;
}

function folderGrid() {
  if (!folders.length) return `
    <section class="empty"><h2>Mula dengan satu folder</h2>
      <p>Pilih cadangan di bawah atau namakan folder sendiri. Setiap resit akan masuk ke satu folder sebagai PDF.</p>
      <div class="chips">${SUGGESTED.map(s => `<button class="chip" data-act="suggest" data-name="${esc(s)}">${esc(s)}</button>`).join('')}</div>
      <button class="btn primary" data-act="newFolder">Folder baru</button></section>`;
  return `<ul class="grid">${folders.map((f, i) => {
    const list = receipts.filter(r => r.folderId === f.id);
    return `<li><a class="folder c${i % 4}" href="#/f/${f.id}"><strong>${esc(f.name)}</strong>
      <span>${list.length} resit</span><b>${rm(total(list))}</b></a></li>`;
  }).join('')}<li><button class="folder new" data-act="newFolder">Folder baru</button></li></ul>`;
}

function searchResults(q) {
  const name = Object.fromEntries(folders.map(f => [f.id, f.name]));
  const hits = receipts.filter(r => [r.merchant, r.name, r.amount?.toFixed(2), showDate(r.date), name[r.folderId]].join(' ').toLowerCase().includes(q));
  return hits.length ? receiptList(hits, name) : `<p class="none">Tiada resit sepadan dengan carian ini.</p>`;
}

function receiptList(list, folderName) {
  return `<ul class="receipts">${list.map(r => `<li>
    <button class="open" data-act="open" data-id="${r.id}">
      <strong>${esc(r.merchant || 'Tanpa nama kedai')}</strong>
      <span>${showDate(r.date)}${folderName ? ' · ' + esc(folderName[r.folderId] || '') : ''}${r.synced ? '' : ' · <em>Belum masuk Drive</em>'}</span>
    </button>
    <b>${r.amount == null ? '–' : rm(r.amount)}</b>
    <div class="acts"><button class="link" data-act="edit" data-id="${r.id}">Ubah</button>
    <button class="link" data-act="delete" data-id="${r.id}">Padam</button></div></li>`).join('')}</ul>`;
}

function folderView(f) {
  const list = receipts.filter(r => r.folderId === f.id);
  const years = [...new Set(list.map(r => r.date.slice(0, 4)))];
  return `
    <header class="top"><div><a class="back" href="#/">Semua folder</a><h1>${esc(f.name)}</h1></div></header>
    ${statusBar()}
    <div class="row tools">
      ${f.synced && drive.clientId() ? `<a class="btn small" href="${drive.folderUrl(f.driveId)}" target="_blank" rel="noopener">Buka dalam Drive</a>
      <button class="btn small" data-act="copyLink" data-id="${f.id}">Salin pautan</button>` : ''}
      <button class="btn small" data-act="renameFolder" data-id="${f.id}">Tukar nama</button>
      ${list.length ? '' : `<button class="btn small" data-act="deleteFolder" data-id="${f.id}">Padam folder</button>`}
    </div>
    ${list.length ? years.map(y => {
      const part = list.filter(r => r.date.startsWith(y));
      return `<section><h2 class="year"><span>${y}</span><span>${rm(total(part))}</span></h2>${receiptList(part)}</section>`;
    }).join('') : `<p class="none">Folder ini masih kosong. Ambil gambar resit pertama.</p>`}
    ${addBar(f.id)}`;
}

const addBar = (id = '') => `<div class="addbar">
  <button class="btn primary" data-act="add" data-src="camera" data-folder="${id}">Ambil gambar resit</button>
  <button class="btn" data-act="add" data-src="gallery" data-folder="${id}">Pilih gambar</button></div>`;

function settingsView() {
  const link = (u, t) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`;
  return `
    <header class="top"><div><a class="back" href="#/">Semua folder</a><h1>Tetapan</h1></div></header>
    <section class="panel"><h2>Folder utama</h2>
      <form id="rootForm"><label class="field">Nama dalam Google Drive <input id="rootName" maxlength="60" value="${esc(pref.get('rootName') || 'Resit Saya')}"></label>
      <button class="btn">Simpan nama</button></form></section>
    <section class="panel"><h2>Google Drive</h2>
      <p>${drive.connected() ? 'Disambung' + (pref.get('account') ? ' sebagai ' + esc(pref.get('account')) : '') + '.' : 'Tidak disambung.'}</p>
      ${drive.connected() ? '<button class="btn" data-act="disconnect">Putuskan sambungan</button>'
        : drive.clientId() ? '<button class="btn primary" data-act="connect">Sambung Google</button>' : '<p>Isi Client ID di bawah dahulu.</p>'}
      <p class="small-print">App ini hanya boleh lihat fail yang dibuat olehnya sendiri, bukan seluruh Drive anda.</p></section>
    <section class="panel"><h2>Persediaan sekali sahaja</h2>
      <ol>
        <li>${link('https://console.cloud.google.com/projectcreate', 'Buat projek Google Cloud')}.</li>
        <li>${link('https://console.cloud.google.com/apis/library/drive.googleapis.com', 'Hidupkan Google Drive API')}.</li>
        <li>${link('https://console.cloud.google.com/auth/overview', 'Isi maklumat Google Auth Platform')}: pilih <b>External</b>, kemudian di <b>Audience</b> tekan <b>Publish app</b>.</li>
        <li>${link('https://console.cloud.google.com/auth/clients', 'Buat client')} jenis <b>Web application</b>. Di <b>Authorized redirect URIs</b>, tampal alamat ini dengan tepat:
          <code id="redirect">${esc(drive.redirectUri())}</code> <button class="btn small" data-act="copyRedirect">Salin alamat</button></li>
        <li>Salin <b>Client ID</b> ke sini. Jangan salin client secret.</li>
      </ol>
      <form id="clientForm"><label class="field">Client ID <input id="clientId" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="….apps.googleusercontent.com" value="${esc(drive.clientId())}"></label>
      <p class="error" id="cError" role="alert"></p><button class="btn primary">Simpan Client ID</button></form></section>`;
}

/* ---------- Segerak ---------- */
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
// Resit yang disimpan semasa segerak berjalan mungkin terlepas; ulang sekali selepas ia selesai.
async function syncAfterChange() { if (syncing) await syncing; return sync(); }

/* ---------- Borang resit ---------- */
const form = { pages: [], editing: null };

const parseAmount = s => {
  const t = s.trim().replace(/^rm\s*/i, '').replace(/,/g, '');
  if (!t) return null;
  return /^\d+(\.\d{1,2})?$/.test(t) ? Number(t) : NaN;
};
const fileName = (r, part = '') => [r.date, r.merchant.replace(/[\\/:*?"<>|\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim() || 'Resit',
  r.amount == null ? '' : 'RM' + r.amount.toFixed(2), part].filter(Boolean).join('_') + '.pdf';
const formValues = () => ({ folderId: $('#rFolder').value, merchant: $('#rMerchant').value.trim(), date: $('#rDate').value, amount: parseAmount($('#rAmount').value) });
const splitting = () => !form.editing && form.pages.length > 1 && $('#split').checked;

function openReceipt(folderId, editing = null) {
  form.pages = [];
  form.editing = editing;
  $('#receiptForm').reset();
  $('#receiptTitle').textContent = editing ? 'Ubah resit' : 'Resit baru';
  $('#rSave').textContent = editing ? 'Simpan perubahan' : 'Simpan PDF';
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
    c.setAttribute('aria-label', `Halaman ${i + 1}`);
    const cap = document.createElement('figcaption');
    cap.innerHTML = `<button type="button" class="link" data-act="rotate" data-i="${i}">Pusing</button><button type="button" class="link" data-act="dropPage" data-i="${i}">Buang</button>`;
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
    ? `${form.pages.length} PDF berasingan. Isi nama kedai dan jumlah kemudian melalui Ubah.`
    : v.date ? 'Nama fail: ' + fileName(v) : '';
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
  if (!form.editing && !form.pages.length) return fail('Tambah sekurang-kurangnya satu gambar.');
  if (!v.date) return fail('Pilih tarikh resit.');
  if (!splitting() && Number.isNaN(v.amount)) return fail('Jumlah mesti nombor, contoh 12.50.');

  if (form.editing) {
    if (syncing) await syncing;
    const old = await store.get('receipts', form.editing.id);
    if (!old) return fail('Resit ini sudah tiada. Mungkin ia dipadam di Drive.');
    const next = { ...old, ...v, name: fileName(v) };
    if (old.synced) {
      const from = folders.find(f => f.id === old.folderId);
      const to = folders.find(f => f.id === v.folderId);
      if (!to?.synced) return fail('Folder itu belum ada dalam Drive. Tekan Segerak dahulu.');
      await drive.updateReceipt(next, from.driveId, to.driveId);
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
    navigator.storage?.persist?.();
  }
  pref.set('lastFolder', v.folderId);
  $('#receiptDialog').close();
  await refresh();
  toast(form.editing ? 'Perubahan disimpan' : drive.connected() ? 'PDF disimpan, sedang dihantar ke Drive' : 'PDF disimpan dalam peranti ini');
  if (!form.editing) syncAfterChange();
}

/* ---------- Folder ---------- */
let renaming = null;
function openFolder(f = null) {
  renaming = f;
  $('#folderTitle').textContent = f ? 'Tukar nama folder' : 'Folder baru';
  $('#fName').value = f?.name || '';
  $('#fError').textContent = '';
  $('#folderDialog').showModal();
}
async function saveFolder(name) {
  name = name.trim();
  if (!name) throw new Error('Isi nama folder.');
  if (folders.some(f => f.id !== renaming?.id && f.name.toLowerCase() === name.toLowerCase())) throw new Error('Folder dengan nama ini sudah ada.');
  if (syncing) await syncing;
  if (renaming) {
    const f = await store.get('folders', renaming.id);
    if (!f) throw new Error('Folder ini sudah tiada.');
    if (f.synced) await drive.rename(f.driveId, name);
    await store.put('folders', { ...f, name });
  } else {
    await store.put('folders', { id: crypto.randomUUID(), name, createdAt: Date.now(), driveId: null, synced: false });
  }
  await refresh();
  syncAfterChange();
}

/* ---------- Tindakan ---------- */
let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 3500);
}
const copy = async s => { await navigator.clipboard.writeText(s); toast('Pautan disalin'); };

const actions = {
  connect: () => drive.connect(),
  disconnect: () => { drive.disconnect(); render(); },
  sync: () => sync(),
  newFolder: () => openFolder(),
  suggest: el => { renaming = null; return saveFolder(el.dataset.name); },
  renameFolder: el => openFolder(folders.find(f => f.id === el.dataset.id)),
  async deleteFolder(el) {
    if (!confirm('Padam folder kosong ini?')) return;
    if (syncing) await syncing;
    const f = await store.get('folders', el.dataset.id);
    if ((await store.all('receipts')).some(r => r.folderId === el.dataset.id)) throw new Error('Folder ini tidak lagi kosong.');
    if (f?.synced) await drive.trash(f.driveId);
    await store.del('folders', el.dataset.id);
    location.hash = '#/';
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
    if (r.synced) return void window.open(drive.fileUrl(r.driveId), '_blank', 'noopener');
    const url = URL.createObjectURL(new Blob([r.pdf], { type: 'application/pdf' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: r.name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  },
  edit: el => openReceipt('', receipts.find(r => r.id === el.dataset.id)),
  async delete(el) {
    const seen = receipts.find(r => r.id === el.dataset.id);
    if (!confirm(seen.synced ? `Padam "${seen.name}"? Ia akan masuk ke Tong Sampah Google Drive.` : `Padam "${seen.name}"? Ia belum ada dalam Drive, jadi ia akan hilang terus.`)) return;
    if (syncing) await syncing;
    const r = await store.get('receipts', seen.id);
    if (r?.synced) await drive.trash(r.driveId);
    await store.del('receipts', seen.id);
    await refresh();
    toast('Resit dipadam');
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
      if (!name) return toast('Isi nama folder utama.');
      if (syncing) await syncing;
      if (pref.get('rootId')) await drive.rename(pref.get('rootId'), name);
      pref.set('rootName', name);
      toast('Nama folder utama disimpan');
    }
    if (e.target.id === 'clientForm') {
      const id = $('#clientId').value.trim();
      if (id && !/^[\w-]+\.apps\.googleusercontent\.com$/.test(id)) { $('#cError').textContent = 'Client ID mesti berakhir dengan .apps.googleusercontent.com'; return; }
      pref.set('clientId', id);
      render();
      toast('Client ID disimpan');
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
