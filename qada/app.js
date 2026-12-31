const $ = s => document.querySelector(s);
const fmt = n => n.toLocaleString('en-MY');
const prayers = n => `${fmt(n)} ${n === 1 ? 'prayer' : 'prayers'}`;
const CANT_SAVE = 'Couldn’t save. This browser’s storage is full or blocked.';
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = () => iso(new Date());
const shift = (s, n) => { const d = new Date(s + 'T12:00'); d.setDate(d.getDate() + n); return iso(d); };
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const dateText = (s, year) => { const [y, m, d] = s.split('-').map(Number); return `${d} ${MONTHS[m - 1]}${year ? ' ' + y : ''}`; };
const monday = s => shift(s, -((new Date(s + 'T12:00').getDay() + 6) % 7));
const nameOf = id => PRAYERS.find(p => p.id === id).name;
const TICK = '<svg class="tick" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10.5L8.5 15L16 6" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';

let week = monday(today()), niat = 'subuh', group = 'after', undoIds = [], toastTimer;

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
  catch { toast(CANT_SAVE); return false; }
}

function summary() {
  const lefts = PRAYERS.map(p => Store.left(p.id)), done = Store.doneCount();
  if (lefts.some(n => n === null)) {
    return `<p>${done ? `${prayers(done)} made up.` : 'Tick each prayer you make up.'}</p>
      <button type="button" class="pill yellow" data-act="baki">Set what’s left</button>`;
  }
  const total = lefts.reduce((a, b) => a + b, 0);
  if (!total) return `<p class="big">Done</p><p>${done ? `Alhamdulillah, ${prayers(done)} made up.` : 'Nothing left to make up.'}</p>`;
  const per = Store.state.perDay, days = Math.ceil(Math.max(...lefts) / per);
  const end = new Date(); end.setDate(end.getDate() + days - 1);
  return `<p class="big">${fmt(total)}</p><p>left, ${fmt(done)} made up</p>
    <progress max="${total + done}" value="${done}" aria-label="Progress"></progress>
    <p class="small">${per} ${per === 1 ? 'set' : 'sets'} a day: done around ${MONTHS[end.getMonth()]} ${end.getFullYear()}</p>`;
}

function cards() {
  return PRAYERS.map(p => {
    const left = Store.left(p.id), now = Store.doneCount(p.id, today()), can = Store.next(p.id, today());
    const line = left === null ? `<b>${fmt(Store.doneCount(p.id))}</b> made up` : left ? `<b>${fmt(left)}</b> left` : '<b>Done</b>';
    return `<article class="card ${p.id}">
      <div class="arch">${Art[p.id]()}${now ? `<span class="badge">${TICK}${now}<span class="sr"> today</span></span>` : ''}</div>
      <h3>${p.name}</h3><p>${line}</p>
      <button type="button" class="pill maroon" data-act="mark" data-p="${p.id}" aria-label="Tick one ${p.name} made up"${can ? '' : ' disabled'}>Made up</button>
    </article>`;
  }).join('');
}

const esc = s => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const zikirIn = g => [...ZIKIR, ...Mine.list].filter(z => z.g === g);
function zikirView() {
  $('#zikirTabs').innerHTML = ZIKIR_GROUPS.map(([id, name]) => `<button type="button" class="pill ${id === group ? 'maroon' : 'line'}" data-act="group" data-g="${id}" aria-pressed="${id === group}">${name}</button>`).join('');
  $('#zikirList').innerHTML = zikirIn(group).map(z => `<li class="zikir" id="z-${z.id}">
    <h2>${esc(z.name)}</h2>${z.note ? `<p>${z.note}</p>` : ''}
    ${z.arab ? `<p class="arab" lang="ar" dir="rtl">${esc(z.arab)}</p>` : ''}${z.rumi ? `<p class="rumi">${esc(z.rumi)}</p>` : ''}${z.en ? `<p>${esc(z.en)}</p>` : ''}
    <div class="foot">${z.url ? `<a href="${z.url}" target="_blank" rel="noopener noreferrer">${z.src}</a>` : `<button type="button" class="text" data-act="editZikir" data-id="${z.id}" aria-label="Edit ${esc(z.name)}">Edit</button>`}
    <button type="button" class="count" data-act="count" data-id="${z.id}"></button></div></li>`).join('');
  zikirIn(group).forEach(drawCount);
}
function drawCount(z) {
  const n = Counts.get(z.id), done = z.n > 0 && n >= z.n, b = $(`#z-${z.id} .count`);
  b.classList.toggle('full', done);
  b.innerHTML = done ? `${TICK}<span>Done</span>` : `<b>${n}</b><span>${z.n ? `of ${z.n}` : 'times'}</span>`;
  b.setAttribute('aria-label', done ? `${z.name} done. Tap to start again` : `Count ${z.name}: ${n}${z.n ? ` of ${z.n}` : ''}`);
}

function weekView() {
  const days = DAYS.map((_, i) => shift(week, i)), now = today();
  const rows = Store.state.done.filter(x => x.d >= days[0] && x.d <= days[6]).sort((a, b) => a.d < b.d ? 1 : a.d > b.d ? -1 : 0);
  $('#weekText').textContent = `${dateText(days[0])} – ${dateText(days[6], true)}: ${prayers(rows.reduce((t, x) => t + x.n, 0))} made up.`;
  $('[data-act=next]').disabled = days[6] >= now;
  $('#week').innerHTML = `<table><thead><tr><th><span class="sr">Prayer</span></th>${days.map((d, i) => `<th scope="col"${d === now ? ' class="now"' : ''}>${DAYS[i]}<span>${Number(d.slice(8))}</span></th>`).join('')}</tr></thead>
    <tbody>${PRAYERS.map(p => `<tr><th scope="row">${p.name}</th>${days.map(d => {
      const n = Store.doneCount(p.id, d);
      return `<td>${n ? `<span class="bloom">${Art.daisy()}<b>${n}</b></span>` : '<i aria-label="0"></i>'}</td>`;
    }).join('')}</tr>`).join('')}</tbody></table>`;
  $('#logBox').hidden = !rows.length;
  const dates = new Map(Store.state.misses.map(m => [m.id, m.d]));
  $('#log').innerHTML = rows.map(x => `<li><span><b>${nameOf(x.p)}${x.n > 1 ? ` × ${fmt(x.n)}` : ''}</b> ${dateText(x.d)}${dates.has(x.ref) ? `, for ${dateText(dates.get(x.ref), true)}` : ''}</span>
    <button type="button" class="text" data-act="dropDone" data-id="${x.id}" aria-label="Delete entry ${nameOf(x.p)} ${dateText(x.d)}">Delete</button></li>`).join('');
}

function niatView() {
  $('#niatTabs').innerHTML = PRAYERS.map(p => `<button type="button" class="pill ${p.id === niat ? 'green' : 'line'}" data-act="niat" data-p="${p.id}" aria-pressed="${p.id === niat}">${p.name}</button>`).join('');
  const p = PRAYERS.find(x => x.id === niat);
  $('#niatCard').innerHTML = `<div class="art">${Art[p.id]()}</div><div><h3>${p.name}, ${p.rakaat} rakaat</h3>
    <p class="arab" lang="ar" dir="rtl">${p.arab}</p><p class="rumi">${p.rumi}</p>
    <p>I intend to pray the obligatory ${p.name} prayer, ${p.words} rakaat, as qada’, for Allah Ta’ala.</p></div>`;
}

function render() {
  $('#summary').innerHTML = summary();
  $('#cards').innerHTML = cards();
  $('#totals').innerHTML = `<p><b class="sum">${fmt(Store.doneCount())}</b> ${Store.doneCount() === 1 ? 'prayer' : 'prayers'} made up in total</p>
    <ul>${PRAYERS.map(p => `<li><b>${fmt(Store.doneCount(p.id))}</b>${p.name}</li>`).join('')}</ul>`;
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

const ZFIELDS = ['name', 'arab', 'rumi', 'en', 'g'];
let editing = '', installPrompt = null;
function openZikir(z) {
  open('#zikirDialog');
  editing = z.id;
  for (const k of ZFIELDS) $('#z_' + k).value = z[k];
  $('#z_n').value = z.n || '';
  $('#zikirTitle').textContent = z.id ? 'Edit zikir' : 'Add your own zikir';
  $('#zikirDialog [data-act=dropZikir]').hidden = !z.id;
}

const acts = {
  mark(b) {
    const row = Store.next(b.dataset.p, today());
    if (!row) return;
    mark([row], `${nameOf(row.p)} ticked.`);
    $(`[data-act=mark][data-p=${row.p}]`).focus({ preventScroll: true });
  },
  set() {
    const rows = PRAYERS.map(p => Store.next(p.id, today())).filter(Boolean);
    if (!rows.length) return toast('Nothing left to tick.');
    mark(rows, rows.length === 5 ? 'Full set ticked.' : `${rows.map(r => nameOf(r.p)).join(', ')} ticked. The rest are done.`);
  },
  undo() {
    if (attempt(() => Store.removeDone(undoIds))) { render(); toast('Undone.'); }
  },
  dropDone(b) { if (confirm('Delete this entry? That prayer will count as not made up.') && attempt(() => Store.removeDone([b.dataset.id]))) render(); },
  prev() { week = shift(week, -7); weekView(); },
  next() { week = shift(week, 7); weekView(); },
  niat(b) { niat = b.dataset.p; niatView(); $(`[data-act=niat][data-p=${niat}]`).focus({ preventScroll: true }); },
  baki() {
    open('#bakiDialog');
    for (const p of PRAYERS) $(`#baki-${p.id}`).value = Store.left(p.id) ?? '';
    $('#perDay').value = Store.state.perDay;
  },
  calc() {
    const [y, m, d, h] = ['#cYear', '#cMonth', '#cDay', '#cHaid'].map(s => num($(s)) ?? 0);
    const out = $('#calcOut');
    if ([y, m, d, h].some(Number.isNaN) || h > 15) { out.textContent = 'Use whole numbers only, with no more than 15 period days.'; return; }
    const days = Math.ceil(y * 365.25 + m * 30.44 + d), minus = Math.floor(days / 30.44) * h, n = days - minus;
    if (!n || n > Store.MAX) { out.textContent = 'Enter how long you missed first.'; return; }
    for (const p of PRAYERS) $(`#baki-${p.id}`).value = n;
    out.textContent = `${fmt(days)} days${minus ? ` minus ${fmt(minus)} period days` : ''} = ${fmt(n)} of each prayer. This is an estimate; change it if you need to.`;
  },
  group(b) { group = b.dataset.g; zikirView(); $(`[data-act=group][data-g=${group}]`).focus({ preventScroll: true }); },
  count(b) {
    const z = zikirIn(group).find(x => x.id === b.dataset.id), n = Counts.get(z.id);
    Counts.set([z.id], z.n && n >= z.n ? 0 : n + 1);
    drawCount(z);
    if (n + 1 === z.n) navigator.vibrate?.(60);
  },
  addZikir() { openZikir({ id: '', g: group, name: '', n: 0, arab: '', rumi: '', en: '' }); },
  editZikir(b) { openZikir(Mine.list.find(z => z.id === b.dataset.id)); },
  dropZikir() {
    if (!confirm('Delete this zikir from your list?') || !attempt(() => Mine.remove(editing))) return;
    $('#zikirDialog').close();
    zikirView();
    toast('Zikir deleted.');
  },
  resetCounts() {
    const list = zikirIn(group);
    Counts.set(list.map(z => z.id), 0);
    list.forEach(drawCount);
    toast('Counters reset.');
  },
  bulk() { open('#bulkDialog'); $('#bulkDate').value = $('#bulkDate').max = today(); },
  async install() {
    const p = installPrompt;
    installPrompt = null;
    $('[data-act=install]').hidden = true;
    await p?.prompt();
  },
  async share() {
    const url = location.origin + location.pathname;
    try {
      if (navigator.share) await navigator.share({ title: 'Qada’ Solat', url });
      else { await navigator.clipboard.writeText(url); toast('Link copied.'); }
    } catch (e) { if (e.name !== 'AbortError') toast(`Copy this link: ${url}`); }
  },
  export() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'qada-solat', ...Store.state, zikir: Mine.list }, null, 1)], { type: 'application/json' }));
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
    if (Number.isNaN(vals[p.id])) return fail(e.target, `${p.name} needs a whole number, up to ${fmt(Store.MAX)}.`, el);
  }
  const per = num($('#perDay'), 1) ?? 1;
  if (Number.isNaN(per)) return fail(e.target, 'The target must be at least 1.', $('#perDay'));
  if (attempt(() => Store.setLeft(vals, per))) { $('#bakiDialog').close(); render(); toast('Saved.'); }
  else fail(e.target, CANT_SAVE);
});

$('#zikirForm').addEventListener('submit', e => {
  e.preventDefault();
  const z = { id: editing, n: num($('#z_n')) ?? 0 };
  for (const k of ZFIELDS) z[k] = $('#z_' + k).value.trim();
  if (!z.name) return fail(e.target, 'Give it a name.', $('#z_name'));
  if (!z.arab && !z.rumi && !z.en) return fail(e.target, 'Add the words in Arabic, romanised or English.', $('#z_arab'));
  if (Number.isNaN(z.n)) return fail(e.target, `Enter a whole number, up to ${fmt(Store.MAX)}, or leave it blank.`, $('#z_n'));
  let saved;
  try { saved = Mine.save(z); } catch { return fail(e.target, CANT_SAVE); }
  $('#zikirDialog').close();
  group = saved.g;
  zikirView();
  $('#z-' + saved.id).scrollIntoView({ block: 'center' });
  toast(editing ? 'Zikir updated.' : 'Zikir added.');
});

$('#bulkForm').addEventListener('submit', e => {
  e.preventDefault();
  const d = $('#bulkDate').value, rows = [];
  if (!Store.isDate(d) || d > today()) return fail(e.target, 'Choose today or an earlier date.', $('#bulkDate'));
  for (const p of PRAYERS) {
    const el = $(`#bulk-${p.id}`), n = num(el), left = Store.undatedLeft(p.id);
    if (Number.isNaN(n)) return fail(e.target, `${p.name} needs a whole number.`, el);
    if (!n) continue;
    if (left !== null && n > left) return fail(e.target, `Only ${fmt(left)} ${p.name} left.`, el);
    rows.push({ p: p.id, d, n });
  }
  if (!rows.length) return fail(e.target, 'Enter at least one number.', $('#bulk-subuh'));
  $('#bulkDialog').close();
  mark(rows, `${prayers(rows.reduce((t, r) => t + r.n, 0))} ticked for ${dateText(d)}.`);
});

$('#importFile').addEventListener('change', async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  let data = null, raw;
  try { raw = JSON.parse(await file.text()); data = Store.clean(raw); } catch { /* not JSON */ }
  if (!data) return toast('That file isn’t a Qada’ Solat backup.');
  if (confirm(`Replace all your current records with this backup? (${prayers(data.done.reduce((t, x) => t + x.n, 0))} made up)`) && attempt(() => { Store.replace(data); if (Array.isArray(raw.zikir)) Mine.replace(raw.zikir); })) { render(); zikirView(); toast('Backup restored.'); }
});

window.addEventListener('storage', e => { if (e.key === Store.KEY) { Store.load(); render(); } if (e.key === Mine.KEY) { Mine.load(); zikirView(); } });
// Android and desktop browsers offer a real install button; iPhones only have the Share menu.
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installPrompt = e; $('[data-act=install]').hidden = false; });
window.addEventListener('appinstalled', () => { $('[data-act=install]').hidden = true; toast('Installed.'); });
if (matchMedia('(display-mode: standalone)').matches || navigator.standalone) $('#install h2').textContent = 'Share it with others';
let seen = today();
document.addEventListener('visibilitychange', () => {
  if (document.hidden || seen === today()) return;
  seen = today(); week = monday(seen); Counts.load(seen); render(); zikirView();
});

document.querySelectorAll('[data-art]').forEach(el => { el.innerHTML = Art[el.dataset.art](); });
document.querySelectorAll('[data-squiggle]').forEach(el => { el.innerHTML = Art.squiggle; });
$('#bakiFields').innerHTML = PRAYERS.map(p => field('baki', p, 'Not sure')).join('');
$('#z_g').innerHTML = ZIKIR_GROUPS.map(([id, name]) => `<option value="${id}">${name}</option>`).join('');
$('#bulkFields').innerHTML = PRAYERS.map(p => field('bulk', p, '0')).join('');
// One section on screen at a time, chosen by the address (#zikir, #record ...).
function route() {
  const views = [...document.querySelectorAll('[data-view]')], want = location.hash.slice(1);
  const now = views.some(v => v.dataset.view === want) ? want : 'home';
  for (const v of views) v.hidden = v.dataset.view !== now;
  document.querySelectorAll('nav a').forEach(a => a.hash === '#' + now ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  scrollTo(0, 0);
}
window.addEventListener('hashchange', route);
Store.load();
Counts.load(today());
Mine.load();
render();
zikirView();
niatView();
route();
navigator.storage?.persist?.().catch(() => {});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
