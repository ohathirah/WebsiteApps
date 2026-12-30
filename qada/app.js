const $ = s => document.querySelector(s);
const fmt = n => n.toLocaleString('en-MY');
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = () => iso(new Date());
const shift = (s, n) => { const d = new Date(s + 'T12:00'); d.setDate(d.getDate() + n); return iso(d); };
const BULAN = ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ogos', 'Sep', 'Okt', 'Nov', 'Dis'];
const HARI = ['Isn', 'Sel', 'Rab', 'Kha', 'Jum', 'Sab', 'Aha'];
const tarikh = (s, year) => { const [y, m, d] = s.split('-').map(Number); return `${d} ${BULAN[m - 1]}${year ? ' ' + y : ''}`; };
const monday = s => shift(s, -((new Date(s + 'T12:00').getDay() + 6) % 7));
const nameOf = id => PRAYERS.find(p => p.id === id).name;
const TICK = '<svg class="tick" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10.5L8.5 15L16 6" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';

let week = monday(today()), niat = 'subuh', showAll = false, undoIds = [], toastTimer;

function toast(text, ids = []) {
  undoIds = ids;
  $('#toast span').textContent = text;
  $('#toast button').hidden = !ids.length;
  $('#toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('#toast').hidden = true; }, 7000);
}
// Nothing counts as saved until the browser has really stored it.
function attempt(fn) {
  try { return fn() ?? true; }
  catch { toast('Tak dapat simpan. Storan browser penuh atau disekat.'); return false; }
}

function summary() {
  const lefts = PRAYERS.map(p => Store.left(p.id)), done = Store.doneCount();
  if (lefts.some(n => n === null)) {
    return `<p>${done ? `${fmt(done)} solat dah diganti.` : 'Tanda setiap solat yang dah diganti.'}</p>
      <button type="button" class="pill yellow" data-act="baki">Isi baki</button>`;
  }
  const total = lefts.reduce((a, b) => a + b, 0);
  if (!total) return `<p class="big">Selesai</p><p>${done ? `Alhamdulillah, ${fmt(done)} solat dah diganti.` : 'Tiada baki qada\'.'}</p>`;
  const per = Store.state.perDay, days = Math.ceil(Math.max(...lefts) / per);
  const end = new Date(); end.setDate(end.getDate() + days - 1);
  return `<p class="big">${fmt(total)}</p><p>solat lagi, ${fmt(done)} dah diganti</p>
    <progress max="${total + done}" value="${done}" aria-label="Kemajuan qada'"></progress>
    <p class="small">${per} set sehari: habis sekitar ${BULAN[end.getMonth()]} ${end.getFullYear()}</p>`;
}

function cards() {
  return PRAYERS.map(p => {
    const left = Store.left(p.id), now = Store.doneCount(p.id, today()), can = Store.next(p.id, today());
    const line = left === null ? `<b>${fmt(Store.doneCount(p.id))}</b> dah diganti` : left ? `<b>${fmt(left)}</b> lagi` : '<b>Selesai</b>';
    return `<article class="card ${p.id}">
      <div class="arch">${Art[p.id]()}${now ? `<span class="badge">${TICK}${now}<span class="sr"> hari ini</span></span>` : ''}</div>
      <h3>${p.name}</h3><p>${line}</p>
      <button type="button" class="pill maroon" data-act="mark" data-p="${p.id}" aria-label="Tanda ${p.name} dah qada'"${can ? '' : ' disabled'}>Dah qada'</button>
    </article>`;
  }).join('');
}

function misses() {
  const open = Store.openMisses(), shown = showAll ? open : open.slice(0, 8);
  if (!open.length) return '<p class="empty">Tiada yang tertinggal di sini. Kalau terlepas satu waktu, tekan Tambah supaya tak lupa.</p>';
  return `<ul>${shown.map(m => `<li>
      <button type="button" class="round check" data-act="settle" data-id="${m.id}" aria-label="Tanda ${nameOf(m.p)} ${tarikh(m.d, true)} dah qada'">${TICK}</button>
      <span><b>${nameOf(m.p)}</b> ${tarikh(m.d, true)}</span>
      <button type="button" class="text" data-act="dropMiss" data-id="${m.id}" aria-label="Padam ${nameOf(m.p)} ${tarikh(m.d, true)}">Padam</button></li>`).join('')}</ul>`
    + (open.length > 8 ? `<button type="button" class="text" data-act="all">${showAll ? 'Tunjuk sikit' : `Tunjuk semua ${fmt(open.length)}`}</button>` : '');
}

function weekView() {
  const days = HARI.map((_, i) => shift(week, i)), now = today();
  const rows = Store.state.done.filter(x => x.d >= days[0] && x.d <= days[6]).sort((a, b) => a.d < b.d ? 1 : a.d > b.d ? -1 : 0);
  $('#weekText').textContent = `${tarikh(days[0])} – ${tarikh(days[6], true)}: ${fmt(rows.reduce((t, x) => t + x.n, 0))} solat diganti.`;
  $('[data-act=next]').disabled = days[6] >= now;
  $('#week').innerHTML = `<table><thead><tr><th><span class="sr">Waktu</span></th>${days.map((d, i) => `<th scope="col"${d === now ? ' class="now"' : ''}>${HARI[i]}<span>${Number(d.slice(8))}</span></th>`).join('')}</tr></thead>
    <tbody>${PRAYERS.map(p => `<tr><th scope="row">${p.name}</th>${days.map(d => {
      const n = Store.doneCount(p.id, d);
      return `<td>${n ? `<span class="bloom">${Art.daisy()}<b>${n}</b></span>` : '<i aria-label="0"></i>'}</td>`;
    }).join('')}</tr>`).join('')}</tbody></table>`;
  $('#logBox').hidden = !rows.length;
  const dates = new Map(Store.state.misses.map(m => [m.id, m.d]));
  $('#log').innerHTML = rows.map(x => `<li><span><b>${nameOf(x.p)}${x.n > 1 ? ` × ${fmt(x.n)}` : ''}</b> ${tarikh(x.d)}${dates.has(x.ref) ? `, untuk ${tarikh(dates.get(x.ref), true)}` : ''}</span>
    <button type="button" class="text" data-act="dropDone" data-id="${x.id}" aria-label="Padam rekod ${nameOf(x.p)} ${tarikh(x.d)}">Padam</button></li>`).join('');
}

function niatView() {
  $('#niatTabs').innerHTML = PRAYERS.map(p => `<button type="button" class="pill ${p.id === niat ? 'green' : 'line'}" data-act="niat" data-p="${p.id}" aria-pressed="${p.id === niat}">${p.name}</button>`).join('');
  const p = PRAYERS.find(x => x.id === niat);
  $('#niatCard').innerHTML = `<div class="art">${Art[p.id]()}</div><div><h3>${p.name}, ${p.rakaat} rakaat</h3>
    <p class="arab" lang="ar" dir="rtl">${p.arab}</p><p class="rumi">${p.rumi}</p>
    <p>Sahaja aku solat fardu ${p.name} ${p.kata} rakaat qada' kerana Allah Ta'ala.</p></div>`;
}

function render() {
  $('#summary').innerHTML = summary();
  $('#cards').innerHTML = cards();
  $('#misses').innerHTML = misses();
  $('header .pill').textContent = PRAYERS.some(p => Store.state.base[p.id] === null) ? 'Isi baki' : 'Ubah baki';
  weekView();
}
// Re-rendering replaces the pressed button, so put the keyboard focus back on its twin.
function mark(rows, text) {
  const ids = attempt(() => Store.addDone(rows));
  if (!ids) return;
  week = monday(rows[0].d);
  render();
  toast(text, ids);
}

const num = (el, lo = 0) => { const v = el.value.replace(/[\s,]/g, ''); return /^\d+$/.test(v) && +v >= lo && +v <= Store.MAX ? +v : v === '' ? null : NaN; };
const fail = (form, text, el) => { form.querySelector('.err').textContent = text; el?.focus(); };
const field = (prefix, p, hint) => `<label>${p.name} <input id="${prefix}-${p.id}" inputmode="numeric" autocomplete="off" placeholder="${hint}"></label>`;
function open(id) { const f = $(id + ' form'); f.reset(); f.querySelector('.err').textContent = ''; $(id).showModal(); }

const acts = {
  mark(b) {
    const row = Store.next(b.dataset.p, today());
    if (!row) return;
    mark([row], `${nameOf(row.p)} ditanda.`);
    $(`[data-act=mark][data-p=${row.p}]`).focus({ preventScroll: true });
  },
  set() {
    const rows = PRAYERS.map(p => Store.next(p.id, today())).filter(Boolean);
    if (!rows.length) return toast('Tiada baki untuk ditanda.');
    mark(rows, rows.length === 5 ? 'Satu set ditanda.' : `${rows.map(r => nameOf(r.p)).join(', ')} ditanda. Yang lain dah selesai.`);
  },
  settle(b) {
    const m = Store.openMisses().find(x => x.id === b.dataset.id);
    if (m) mark([{ p: m.p, d: today(), ref: m.id }], `${nameOf(m.p)} ${tarikh(m.d)} ditanda.`);
  },
  undo() {
    if (attempt(() => Store.removeDone(undoIds))) { render(); toast('Dibatalkan.'); }
  },
  dropMiss(b) { if (confirm('Padam solat ini dari senarai tertinggal?') && attempt(() => Store.removeMiss(b.dataset.id))) render(); },
  dropDone(b) { if (confirm('Padam rekod ini? Baki akan naik semula.') && attempt(() => Store.removeDone([b.dataset.id]))) render(); },
  all() { showAll = !showAll; render(); },
  prev() { week = shift(week, -7); weekView(); },
  next() { week = shift(week, 7); weekView(); },
  niat(b) { niat = b.dataset.p; niatView(); $(`[data-act=niat][data-p=${niat}]`).focus({ preventScroll: true }); },
  baki() {
    open('#bakiDialog');
    for (const p of PRAYERS) $(`#baki-${p.id}`).value = Store.undatedLeft(p.id) ?? '';
    $('#perDay').value = Store.state.perDay;
  },
  calc() {
    const [y, m, d, h] = ['#cYear', '#cMonth', '#cDay', '#cHaid'].map(s => num($(s)) ?? 0);
    const out = $('#calcOut');
    if ([y, m, d, h].some(Number.isNaN) || h > 15) { out.textContent = 'Guna nombor bulat sahaja, dan hari haid tidak lebih 15.'; return; }
    const days = Math.ceil(y * 365.25 + m * 30.44 + d), minus = Math.floor(days / 30.44) * h, n = days - minus;
    if (!n || n > Store.MAX) { out.textContent = 'Isi tempoh tertinggal dahulu.'; return; }
    for (const p of PRAYERS) $(`#baki-${p.id}`).value = n;
    out.textContent = `${fmt(days)} hari${minus ? ` tolak ${fmt(minus)} hari haid` : ''} = ${fmt(n)} setiap waktu. Ini anggaran, ubah kalau perlu.`;
  },
  miss() { open('#missDialog'); $('#missDate').value = $('#missDate').max = today(); },
  bulk() { open('#bulkDialog'); $('#bulkDate').value = $('#bulkDate').max = today(); },
  export() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'qada-solat', ...Store.state }, null, 1)], { type: 'application/json' }));
    a.download = `qada-solat-${today()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  },
  import() { $('#importFile').click(); }
};

document.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (b?.dataset.act) acts[b.dataset.act](b);
  else if (b && 'close' in b.dataset) b.closest('dialog').close();
});

$('#bakiForm').addEventListener('submit', e => {
  e.preventDefault();
  const vals = {};
  for (const p of PRAYERS) {
    const el = $(`#baki-${p.id}`);
    vals[p.id] = num(el);
    if (Number.isNaN(vals[p.id])) return fail(e.target, `Baki ${p.name} perlu nombor bulat, paling banyak ${fmt(Store.MAX)}.`, el);
  }
  const per = num($('#perDay'), 1) ?? 1;
  if (Number.isNaN(per)) return fail(e.target, 'Sasaran perlu sekurang-kurangnya 1.', $('#perDay'));
  if (attempt(() => Store.setLeft(vals, per))) { $('#bakiDialog').close(); render(); toast('Baki disimpan.'); }
  else fail(e.target, 'Tak dapat simpan. Storan browser penuh atau disekat.');
});

$('#missForm').addEventListener('submit', e => {
  e.preventDefault();
  const d = $('#missDate').value, picked = [...document.querySelectorAll('#missPrayers input:checked')].map(i => i.value);
  if (!Store.isDate(d) || d > today()) return fail(e.target, 'Pilih tarikh hari ini atau sebelumnya.', $('#missDate'));
  if (!picked.length) return fail(e.target, 'Pilih sekurang-kurangnya satu waktu.');
  const fresh = picked.filter(p => !Store.state.misses.some(m => m.p === p && m.d === d));
  if (!fresh.length) return fail(e.target, 'Tarikh dan waktu itu dah ada dalam senarai.');
  if (attempt(() => Store.addMisses(fresh.map(p => ({ p, d }))))) { $('#missDialog').close(); render(); toast(`${fresh.map(nameOf).join(', ')} ditambah.`); }
  else fail(e.target, 'Tak dapat simpan. Storan browser penuh atau disekat.');
});

$('#bulkForm').addEventListener('submit', e => {
  e.preventDefault();
  const d = $('#bulkDate').value, rows = [];
  if (!Store.isDate(d) || d > today()) return fail(e.target, 'Pilih tarikh hari ini atau sebelumnya.', $('#bulkDate'));
  for (const p of PRAYERS) {
    const el = $(`#bulk-${p.id}`), n = num(el), left = Store.undatedLeft(p.id);
    if (Number.isNaN(n)) return fail(e.target, `${p.name} perlu nombor bulat.`, el);
    if (!n) continue;
    if (left !== null && n > left) return fail(e.target, `Baki ${p.name} cuma ${fmt(left)}. Yang bertarikh perlu ditanda dalam senarainya.`, el);
    rows.push({ p: p.id, d, n });
  }
  if (!rows.length) return fail(e.target, 'Isi sekurang-kurangnya satu waktu.', $('#bulk-subuh'));
  $('#bulkDialog').close();
  mark(rows, `${fmt(rows.reduce((t, r) => t + r.n, 0))} solat ditanda untuk ${tarikh(d)}.`);
});

$('#importFile').addEventListener('change', async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  let data = null;
  try { data = Store.clean(JSON.parse(await file.text())); } catch { /* not JSON */ }
  if (!data) return toast('Fail itu bukan salinan Qada\' Solat.');
  if (confirm(`Ganti semua rekod sekarang dengan salinan ini? (${fmt(data.done.reduce((t, x) => t + x.n, 0))} solat dah diganti)`) && attempt(() => Store.replace(data))) { render(); toast('Salinan dibuka.'); }
});

window.addEventListener('storage', e => { if (e.key === Store.KEY) { Store.load(); render(); } });
let seen = today();
document.addEventListener('visibilitychange', () => {
  if (document.hidden || seen === today()) return;
  seen = today(); week = monday(seen); render();
});

$('#defs').innerHTML = Art.defs;
document.querySelectorAll('[data-art]').forEach(el => { el.innerHTML = Art[el.dataset.art](); });
document.querySelectorAll('[data-squiggle]').forEach(el => { el.innerHTML = Art.squiggle; });
$('#sprigL').innerHTML = Art.sprig('#d9776a', '#f2c15c');
$('#sprigR').innerHTML = Art.sprig('#ecb84f', '#a5493f');
$('#bakiFields').innerHTML = PRAYERS.map(p => field('baki', p, 'Tak pasti')).join('');
$('#bulkFields').innerHTML = PRAYERS.map(p => field('bulk', p, '0')).join('');
$('#missPrayers').innerHTML = PRAYERS.map(p => `<label class="chip"><input type="checkbox" value="${p.id}"><span>${p.name}</span></label>`).join('');
Store.load();
render();
niatView();
navigator.storage?.persist?.().catch(() => {});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
