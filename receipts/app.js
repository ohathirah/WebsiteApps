const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const rm = n => 'RM' + n.toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const showDate = d => new Date(d + 'T00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const SUGGESTED = ['Fuel & tolls', 'Meals', 'Medical', 'Books & training', 'Office'];

let folders = [];
let receipts = [];
let query = '';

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
    <nav class="nav"><a href="#home">Folders</a><a class="logo" href="#home" aria-label="My Receipts, home"><i>MY</i>RECEIPTS</a><a href="#setup">Help</a></nav>
    ${page === 'setup' ? settingsView() : folder ? folderView(folder) : homeView()}`;
  // Set from script because the page's security policy blocks inline style attributes.
  for (const h of document.querySelectorAll('h1[data-n]')) h.style.setProperty('--n', h.dataset.n);
}

const unsaved = list => list.filter(r => !r.savedAt);
const bar = (text, button = '') => `<div class="checks"></div><div class="status"><div class="in"><span>${esc(text)}</span>${button}</div></div>`;

function homeBar() {
  if (!receipts.length) return bar('Turn receipt photos into PDFs. Everything stays on this device.');
  const n = unsaved(receipts).length;
  return bar(n ? `${count(n)} not saved to your files yet${store.temporary ? '. Keep this page open' : ''}` : 'All receipts are saved to your files',
    '<button class="btn small" data-act="saveAll">Save all as ZIP</button>');
}
function folderBar(f, list) {
  if (!list.length) return bar('No receipts in this folder yet');
  const n = unsaved(list).length;
  return bar(n ? `${count(n)} not saved to your files yet` : 'This folder is saved to your files',
    `<button class="btn small" data-act="saveFolder" data-id="${f.id}">${n ? `Save ${n} new` : 'Save again'}</button>`);
}

function homeView() {
  const q = query.trim().toLowerCase();
  return `
    <header class="hero ${folders.length ? 'busy' : ''}"><div class="in">
      <div>${lettering(pref.get('rootName') || DEFAULT_ROOT).replace('</h1>', SPARK + '</h1>')}
      <p>${count(receipts.length)} in ${folders.length} folder${folders.length === 1 ? '' : 's'}</p></div>
      <div class="picture">${SCENE}${SUN}</div></div></header>
    ${homeBar()}
    <div class="in body">${folders.length ? '<h2>Pick a <b>folder.</b></h2>' : ''}
    ${receipts.length ? `<input type="search" id="search" placeholder="Search shop, date or amount" aria-label="Search receipts" value="${esc(query)}">` : ''}
    <div id="results">${q ? searchResults(q) : folderGrid()}</div>
    </div>
    ${folders.length ? addBar() : ''}`;
}

function folderGrid() {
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
    <button class="open" data-act="saveOne" data-id="${r.id}">
      <strong>${esc(r.merchant || 'No shop name')}</strong>
      <span>${showDate(r.date)}${folderName ? ' · ' + esc(folderName[r.folderId] || '') : ''}${r.savedAt ? '' : ' · <em>Not saved yet</em>'}</span>
    </button>
    <b>${r.amount == null ? '–' : rm(r.amount)}</b>
    <div class="acts"><button class="link" data-act="saveOne" data-id="${r.id}">Save PDF</button>
    <button class="link" data-act="edit" data-id="${r.id}">Edit</button>
    <button class="link" data-act="delete" data-id="${r.id}">Delete</button></div></li>`).join('')}</ul>`;
}

function folderView(f) {
  const list = receipts.filter(r => r.folderId === f.id);
  const years = [...new Set(list.map(r => r.date.slice(0, 4)))];
  return `
    <header class="head in"><a class="back" href="#home">All folders</a>${lettering(f.name)}</header>
    ${folderBar(f, list)}
    <div class="in body"><div class="row tools">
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

function settingsView() {
  const root = esc(cleanName(pref.get('rootName') || DEFAULT_ROOT));
  return `
    <header class="head in"><a class="back" href="#home">All folders</a>${lettering('Help')}</header><div class="in">
    <section class="panel"><h2>Save one receipt</h2>
      <ol><li>Photograph the receipt and press <b>Save PDF</b>.</li>
        <li>${isApple ? 'Press <b>Save to Files</b>, then choose <b>Save to Files</b> again in the menu that opens.' : 'Press <b>Download</b>. The PDF goes to your Downloads folder.'}</li>
        <li>${isApple ? 'Pick the folder you want, on your iPhone or in iCloud Drive.' : 'Move it to the folder you want.'}</li></ol></section>
    <section class="panel"><h2>Save everything at once</h2>
      <p>On the first screen, press <b>Save all as ZIP</b>. ${isApple ? 'In the Files app, tap the ZIP to open it.' : 'Open the ZIP on your device.'} You get one main folder with all your folders inside:</p>
      <code>${root} / ${esc(folders[0] ? cleanName(folders[0].name) : 'Medical')} / 2027-01-05_Petronas_RM50.00.pdf</code>
      <p>Each ZIP holds only the receipts still on this site. If you have deleted any here, keep your older ZIP too.</p></section>
    <section class="panel"><h2>Keep your receipts safe</h2>
      <p>Receipts live only in this browser on this device. They are lost if you clear the browser's data, and Safari may clear them after seven days of use without opening this site. Save them to your files soon after adding them.</p>
      ${isApple ? '<p>Adding this site to your Home Screen lowers that risk: press Share in Safari, then <b>Add to Home Screen</b>. Do this before you add receipts, because the Home Screen app keeps its own list.</p>' : ''}</section>
    <section class="panel"><h2>Main folder name</h2>
      <form id="rootForm"><label class="field">Name of the main folder in the ZIP <input id="rootName" maxlength="60" value="${esc(pref.get('rootName') || DEFAULT_ROOT)}"></label>
      <button class="btn">Save name</button></form></section></div>`;
}

/* ---------- Saving to the user's files ---------- */
const pdfOf = async r => {
  const x = await store.get('pdfs', r.id);
  if (!x) throw new Error(`The PDF for "${r.name}" is missing on this device.`);
  return x.pdf;
};
async function pdfFiles(list) {
  const used = new Set();
  const files = [];
  for (const r of list) files.push(new File([await pdfOf(r)], uniquePath(r.name, used), { type: 'application/pdf' }));
  return files;
}
async function zipFile(list, name) {
  const root = cleanName(pref.get('rootName') || DEFAULT_ROOT);
  const usedFolders = new Set(), used = new Set();
  const dir = new Map(folders.map(f => [f.id, uniquePath(cleanName(f.name), usedFolders)]));
  const blob = await buildZip(list.map(r => ({
    path: uniquePath(`${root}/${dir.get(r.folderId)}/${r.name}`, used), date: r.date, load: () => pdfOf(r),
  })));
  return new File([blob], cleanName(name) + '.zip', { type: 'application/zip' });
}

// The share sheet only opens straight after a tap, so files are prepared first and a button does the rest.
const ready = { files: [], list: [], url: '' };
function showReady(files, list, hint) {
  Object.assign(ready, { files, list });
  const pdf = files.length === 1 && files[0].type === 'application/pdf';
  const share = canShare(files);
  $('#readyName').textContent = files.length === 1 ? files[0].name : `${files.length} PDFs`;
  $('#readyHint').textContent = share && isApple ? hint : '';
  $('#readyShare').hidden = !share;
  $('#readyShare').textContent = isApple ? 'Save to Files' : 'Share';
  $('#readyDownload').hidden = share && isApple;
  URL.revokeObjectURL(ready.url);
  ready.url = pdf ? URL.createObjectURL(files[0]) : '';
  $('#readyView').hidden = !pdf;
  $('#readyView').href = ready.url || '#home';
  $('#readyDialog').showModal();
}
async function markSaved() {
  $('#readyDialog').close();
  for (const { id } of ready.list) {
    const r = await store.get('receipts', id);
    if (r) await store.put('receipts', { ...r, savedAt: Date.now() });
  }
  await refresh();
}
async function offer(list) {
  const f = folders.find(x => x.id === list[0].folderId);
  const files = await pdfFiles(list);
  // Without a share sheet, several files are easier to handle as one ZIP.
  if (files.length > 1 && !(isApple && canShare(files))) return showReady([await zipFile(list, f.name)], list, 'Choose Save to Files. Then tap the ZIP in the Files app to open it.');
  showReady(files, list, `Choose Save to Files, then pick your "${f.name}" folder.`);
}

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
  const made = [];
  const fail = m => { $('#rError').textContent = m; };
  if (!form.editing && !form.pages.length) return fail('Add at least one photo.');
  if (!v.date) return fail('Choose the receipt date.');
  if (!splitting() && Number.isNaN(v.amount)) return fail('The amount must be a number, like 12.50.');

  if (form.editing) {
    const old = await store.get('receipts', form.editing.id);
    if (!old) return fail('This receipt is gone.');
    const name = fileName(v);
    const changed = name !== old.name || v.folderId !== old.folderId; // the saved copy is now out of date
    await store.put('receipts', { ...old, ...v, name, savedAt: changed ? null : old.savedAt });
  } else {
    const scan = $('#scan').checked;
    const multi = splitting();
    const docs = [];
    const jpegs = [];
    for (const p of form.pages) jpegs.push(await canvasToJpeg(drawPage(p.img, { rotate: p.rotate, scan })));
    if (multi) jpegs.forEach((j, i) => docs.push({ blob: buildPdf([j]), merchant: '', amount: null, part: String(i + 1) }));
    else docs.push({ blob: buildPdf(jpegs), merchant: v.merchant, amount: v.amount, part: '' });
    for (const d of docs) {
      const r = { id: crypto.randomUUID(), folderId: v.folderId, date: v.date, merchant: d.merchant, amount: d.amount, createdAt: Date.now(), savedAt: null };
      r.name = fileName(r, d.part);
      await store.put('pdfs', { id: r.id, pdf: await d.blob.arrayBuffer() }); // first, so no receipt is listed without its PDF
      await store.put('receipts', r);
      made.push(r);
    }
    navigator.storage?.persist?.().catch(() => {});
  }
  pref.set('lastFolder', v.folderId);
  $('#receiptDialog').close();
  await refresh();
  if (form.editing) toast('Changes saved');
  else await offer(made);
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
  if (renaming) {
    const f = await store.get('folders', renaming.id);
    if (!f) throw new Error('This folder is gone.');
    await store.put('folders', { ...f, name });
  } else {
    await store.put('folders', { id: crypto.randomUUID(), name, createdAt: Date.now() });
  }
  await refresh();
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

const actions = {
  saveOne: el => offer([receipts.find(r => r.id === el.dataset.id)]),
  saveFolder(el) {
    const list = receipts.filter(r => r.folderId === el.dataset.id);
    const fresh = unsaved(list);
    return offer(fresh.length ? fresh : list);
  },
  async saveAll(el) {
    el.disabled = true;
    el.textContent = 'Making ZIP…';
    const list = [...receipts];
    showReady([await zipFile(list, pref.get('rootName') || DEFAULT_ROOT)], list, 'Choose Save to Files. Then tap the ZIP in the Files app to open it.');
    render();
  },
  async share() {
    try { await navigator.share({ files: ready.files }); }
    catch (e) { if (e.name === 'AbortError') return; throw new Error('The share menu could not open. Try again.'); }
    await markSaved();
    toast('Marked as saved');
  },
  async download() {
    ready.files.forEach(download);
    await markSaved();
    toast('Sent to your Downloads folder');
  },
  newFolder: () => openFolder(),
  suggest: el => { renaming = null; return saveFolder(el.dataset.name); },
  renameFolder: el => openFolder(folders.find(f => f.id === el.dataset.id)),
  async deleteFolder(el) {
    if (!await ask('Delete this empty folder?')) return;
    if ((await store.all('receipts')).some(r => r.folderId === el.dataset.id)) throw new Error('This folder is no longer empty.');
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
  edit: el => openReceipt('', receipts.find(r => r.id === el.dataset.id)),
  async delete(el) {
    const seen = receipts.find(r => r.id === el.dataset.id);
    if (!await ask(seen.savedAt ? `Delete "${seen.name}" from this site? The copy in your files stays.` : `Delete "${seen.name}"? You have not saved it to your files, so it will be gone for good.`)) return;
    await store.del('receipts', seen.id);
    await store.del('pdfs', seen.id);
    await refresh();
    toast('Receipt deleted');
  },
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
      pref.set('rootName', name);
      toast('Main folder name saved');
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

(async () => {
  for (const k of ['clientId', 'account', 'rootId']) pref.set(k, ''); // left over from the Google Drive version
  await refresh();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
})();
