// All data stays in this browser.
// base[p]: undated prayers owed since the start (null = the person has not given a number)
// misses:  {id, p, d}            one prayer missed on a known date (older versions only; see fold)
// done:    {id, p, d, n, ref}    n prayers made up on date d; ref = the dated miss it settles
const PRAYERS = [
  { id: 'subuh', name: 'Subuh', rakaat: 2, words: 'two', rumi: "Usolli fardhos-subhi rak'ataini qadha'an lillahi ta'ala", arab: 'أُصَلِّي فَرْضَ الصُّبْحِ رَكْعَتَيْنِ قَضَاءً لِلّٰهِ تَعَالَى' },
  { id: 'zohor', name: 'Zohor', rakaat: 4, words: 'four', rumi: "Usolli fardhoz-zuhri arba'a raka'atin qadha'an lillahi ta'ala", arab: 'أُصَلِّي فَرْضَ الظُّهْرِ أَرْبَعَ رَكَعَاتٍ قَضَاءً لِلّٰهِ تَعَالَى' },
  { id: 'asar', name: 'Asar', rakaat: 4, words: 'four', rumi: "Usolli fardhol-'asri arba'a raka'atin qadha'an lillahi ta'ala", arab: 'أُصَلِّي فَرْضَ الْعَصْرِ أَرْبَعَ رَكَعَاتٍ قَضَاءً لِلّٰهِ تَعَالَى' },
  { id: 'maghrib', name: 'Maghrib', rakaat: 3, words: 'three', rumi: "Usolli fardhol-maghribi thalatha raka'atin qadha'an lillahi ta'ala", arab: 'أُصَلِّي فَرْضَ الْمَغْرِبِ ثَلَاثَ رَكَعَاتٍ قَضَاءً لِلّٰهِ تَعَالَى' },
  { id: 'isyak', name: 'Isyak', rakaat: 4, words: 'four', rumi: "Usolli fardhol-'isya'i arba'a raka'atin qadha'an lillahi ta'ala", arab: 'أُصَلِّي فَرْضَ الْعِشَاءِ أَرْبَعَ رَكَعَاتٍ قَضَاءً لِلّٰهِ تَعَالَى' }
];
const Store = (() => {
  const KEY = 'qada-solat-v1', MAX = 99999;
  const isDate = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && !isNaN(new Date(d + 'T12:00'));
  const isP = p => PRAYERS.some(x => x.id === p);
  const isInt = (n, lo) => Number.isInteger(n) && n >= lo && n <= MAX;
  const blank = () => ({ base: Object.fromEntries(PRAYERS.map(p => [p.id, null])), misses: [], done: [], perDay: 1 });

  // Accepts only well-formed data, so a damaged or foreign file can never reach the page.
  function clean(x) {
    if (!x || typeof x !== 'object' || !x.base || !Array.isArray(x.misses) || !Array.isArray(x.done)) return null;
    const s = blank(), okId = i => typeof i === 'string' && /^[\w-]{1,40}$/.test(i);
    for (const p of PRAYERS) if (isInt(x.base[p.id], 0)) s.base[p.id] = x.base[p.id];
    s.misses = x.misses.filter(m => m && okId(m.id) && isP(m.p) && isDate(m.d)).map(({ id, p, d }) => ({ id, p, d }));
    s.done = x.done.filter(m => m && okId(m.id) && isP(m.p) && isDate(m.d) && isInt(m.n, 1))
      .map(({ id, p, d, n, ref }) => ({ id, p, d, n, ref: okId(ref) ? ref : null }));
    if (isInt(x.perDay, 1)) s.perDay = x.perDay;
    return fold(s);
  }
  // The app once had its own list of dated misses. Unpaid ones now join the plain total, so no debt is lost.
  function fold(s) {
    const paid = new Set(s.done.map(x => x.ref));
    s.misses = s.misses.filter(m => paid.has(m.id) || s.base[m.p] === null || (s.base[m.p]++, false));
    return s;
  }
  let state = blank();
  function load() {
    try { state = clean(JSON.parse(localStorage.getItem(KEY))) || blank(); } catch { state = blank(); }
  }
  function commit(next) { localStorage.setItem(KEY, JSON.stringify(next)); state = next; } // throws when storage is full or blocked
  const uid = () => Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9);
  const sum = a => a.reduce((t, x) => t + x.n, 0);

  const undatedDone = p => sum(state.done.filter(x => x.p === p && !x.ref));
  const openMisses = p => {
    const paid = new Set(state.done.map(x => x.ref));
    return state.misses.filter(m => (!p || m.p === p) && !paid.has(m.id)).sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
  };
  const undatedLeft = p => state.base[p] === null ? null : Math.max(0, state.base[p] - undatedDone(p));
  const left = p => undatedLeft(p) === null ? null : undatedLeft(p) + openMisses(p).length;
  const doneCount = (p, d) => sum(state.done.filter(x => (!p || x.p === p) && (!d || x.d === d)));

  const addDone = rows => {
    const made = rows.map(r => ({ id: uid(), n: 1, ref: null, ...r }));
    commit({ ...state, done: [...state.done, ...made] });
    return made.map(m => m.id);
  };
  // One prayer: undated debt first, then the oldest dated one, then a free tick if no total was given.
  function next(p, d) {
    if (undatedLeft(p) > 0) return { p, d };
    const m = openMisses(p)[0];
    if (m) return { p, d, ref: m.id };
    return state.base[p] === null ? { p, d } : null;
  }
  return {
    KEY, MAX, load, clean, left, undatedLeft, openMisses, doneCount, next, addDone, isDate,
    get state() { return state; },
    replace: s => commit(s),
    removeDone: ids => commit({ ...state, done: state.done.filter(x => !ids.includes(x.id)) }),
    // The number typed is what is left today, so what is already ticked is added back.
    setLeft: (vals, perDay) => {
      const paid = new Set(state.done.map(x => x.ref));
      commit({ ...state, perDay, misses: state.misses.filter(m => paid.has(m.id) || vals[m.p] === null),
        base: Object.fromEntries(PRAYERS.map(({ id }) => [id, vals[id] === null ? null : vals[id] + undatedDone(id)])) });
    }
  };
})();

// Today's zikir counts, kept apart from the prayer records and cleared each new day.
const Counts = (() => {
  const KEY = 'qada-zikir-v1';
  let s = { d: '', c: {} };
  return {
    load(d) {
      try { const x = JSON.parse(localStorage.getItem(KEY)); s = x && x.d === d && x.c && typeof x.c === 'object' ? { d, c: x.c } : { d, c: {} }; } catch { s = { d, c: {} }; }
    },
    get: id => Number.isInteger(s.c[id]) && s.c[id] > 0 ? s.c[id] : 0,
    set(ids, n) {
      for (const id of ids) s.c[id] = n;
      try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* counting still works until the page closes */ }
    }
  };
})();

// Zikir the person adds: {id, g, name, n, arab, rumi, en}. Free text, so escape it before it joins any HTML.
const Mine = (() => {
  const KEY = 'qada-my-zikir-v1', LIMIT = { name: 60, arab: 3000, rumi: 3000, en: 3000 };
  const text = (v, k) => typeof v === 'string' ? v.trim().slice(0, LIMIT[k]) : '';
  const clean = x => !Array.isArray(x) ? [] : x.filter(z => z && /^my-[\w-]{1,40}$/.test(z.id) && ZIKIR_GROUPS.some(([g]) => g === z.g) && text(z.name, 'name'))
    .map(z => ({ id: z.id, g: z.g, name: text(z.name, 'name'), n: Number.isInteger(z.n) && z.n > 0 && z.n <= Store.MAX ? z.n : 0, arab: text(z.arab, 'arab'), rumi: text(z.rumi, 'rumi'), en: text(z.en, 'en') }));
  let list = [];
  const commit = next => { localStorage.setItem(KEY, JSON.stringify(next)); list = next; }; // throws when storage is full or blocked
  return {
    KEY, clean,
    get list() { return list; },
    load() { try { list = clean(JSON.parse(localStorage.getItem(KEY))); } catch { list = []; } },
    replace: x => commit(clean(x)),
    save(z) {
      const [item] = clean([{ ...z, id: z.id || 'my-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7) }]);
      commit(list.some(x => x.id === item.id) ? list.map(x => x.id === item.id ? item : x) : [...list, item]);
      return item;
    },
    remove: id => commit(list.filter(z => z.id !== id))
  };
})();
