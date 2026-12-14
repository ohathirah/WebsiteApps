/* Athirah's Diary – insurance agent planning workbook
 * One master list of cases, stored on this device (localStorage).
 * Every other tab is a filtered view of that list, driven by Status.
 */
(function () {
  'use strict';

  // ---------- Constants ----------
  const STORE_KEY = 'agentWorkbook.v1';

  const STATUS = {
    NEW: 'New Request',
    PREP: 'Preparing Quotation',
    SENT: 'Quotation Sent',
    FU: 'Follow-Up',
    NOREPLY: 'No Reply',
    NOTINT: 'Not Interested',
    PEND: 'Signed Up – Pending Activation',
    POSTP: 'Postponed',
    DEFER: 'Deferred',
    FORCE: 'In Force',
    DECL: 'Declined',
  };
  const STATUSES = Object.values(STATUS);
  const STATUS_CLASS = {
    [STATUS.NEW]: 's-new', [STATUS.PREP]: 's-prep', [STATUS.SENT]: 's-sent', [STATUS.FU]: 's-fu',
    [STATUS.NOREPLY]: 's-norep', [STATUS.NOTINT]: 's-notint', [STATUS.PEND]: 's-pend', [STATUS.POSTP]: 's-postp',
    [STATUS.DEFER]: 's-defer', [STATUS.FORCE]: 's-force', [STATUS.DECL]: 's-decl',
  };
  const QUOTE_STATUSES = [STATUS.NEW, STATUS.PREP, STATUS.SENT];
  const FU_STATUSES = [STATUS.FU, STATUS.NOREPLY];
  const OPEN_STATUSES = [STATUS.NEW, STATUS.PREP, STATUS.SENT, STATUS.FU, STATUS.NOREPLY];
  const CLOSED_STATUSES = [STATUS.NOTINT, STATUS.DECL];
  // Postponed / Deferred = underwriting decision still pending, so they sit with signed-up policies.
  const POLICY_STATUSES = [STATUS.PEND, STATUS.POSTP, STATUS.DEFER, STATUS.FORCE];
  const tabForStatus = s => QUOTE_STATUSES.includes(s) ? 'quotes' : FU_STATUSES.includes(s) ? 'followups'
    : CLOSED_STATUSES.includes(s) ? 'rejected' : 'policies';
  const TAB_NAMES = { quotes: 'Cases › Quotes', followups: 'Follow-Up', rejected: 'Cases › Closed', policies: 'Clients' };
  // Statuses used by older versions of the app, mapped to the current ones.
  const OLD_STATUS = { 'Rejected / Not Proceeding': STATUS.NOTINT };

  const RELATIONSHIPS = ['Self', 'Spouse', 'Child', 'Parent', 'Other'];
  const FREQUENCIES = ['Monthly', 'Quarterly', 'Half-yearly', 'Yearly'];
  const PER_MONTH = { Monthly: 1, Quarterly: 1 / 3, 'Half-yearly': 1 / 6, Yearly: 1 / 12 };

  const DEFAULT_LISTS = {
    quoteTypes: ['Medical / Hospitalisation', 'Life', 'Critical Illness', 'Personal Accident', 'Savings / Investment',
      'Education', 'Retirement', 'Family Takaful', 'Medical Takaful', 'Other'],
    reasons: ['Too expensive', 'Already has coverage', 'Not the right time', 'Chose another agent / company',
      'No response', 'Declined by underwriting', 'Other'],
    coverageTypes: ['Hospital & Surgical', 'Life / Death & TPD', 'Critical Illness', 'Personal Accident',
      'Savings / Endowment', 'Investment-linked', 'Education', 'Retirement', 'Other'],
    copyCats: ['WhatsApp Follow-Up', 'Greeting / Festive', 'Social Media Post', 'Promotion', 'Reminder', 'Other'],
  };

  // ---------- Field definitions ----------
  // type: text | tel | date | money | select | textarea | combo (text with suggestions)
  const F = {
    status: { label: 'Status', type: 'select', options: () => STATUSES },
    customer: { label: 'Customer name', type: 'combo', list: 'customerList', required: true },
    contact: { label: 'Contact number', type: 'tel' },
    insured: { label: 'Quotation / policy is for', type: 'select', options: () => RELATIONSHIPS, blank: true },
    insuredName: { label: 'Person insured (name)', type: 'text', help: 'Leave blank if same as customer.' },
    qtype: { label: 'Quotation type', type: 'select', options: () => state.lists.quoteTypes, blank: true },
    plan: { label: 'Plan name', type: 'text' },
    coverage: { label: 'Coverage type', type: 'combo', list: 'coverageList' },
    budget: { label: 'Budget', type: 'money' },
    premium: { label: 'Premium / contribution', type: 'money', help: 'Quoted amount, or the actual amount once signed up.' },
    freq: { label: 'Payment frequency', type: 'select', options: () => FREQUENCIES, blank: true },
    dateRequested: { label: 'Date requested', type: 'date' },
    dateSent: { label: 'Date quotation sent', type: 'date' },
    lastContact: { label: 'Last contact date', type: 'date' },
    nextFollowUp: { label: 'Next follow-up date', type: 'date' },
    nextAction: { label: 'Next action', type: 'text', help: 'e.g. Call to explain benefits, send revised quote' },
    dateDeclined: { label: 'Date closed', type: 'date', help: 'When they said not interested, or the application was declined.' },
    reason: { label: 'Reason', type: 'select', options: () => state.lists.reasons, blank: true },
    checkIn: { label: 'Future check-in date (optional)', type: 'date', help: 'Only if they are open to being contacted again.' },
    signUp: { label: 'Sign-up date', type: 'date' },
    effective: { label: 'Policy effective date', type: 'date' },
    review: { label: 'Next review date', type: 'date' },
    notes: { label: 'Notes (keep brief)', type: 'textarea', full: true, max: 200 },
  };

  const GROUPS = [
    { id: 'plan', title: 'Plan & premium', fields: ['qtype', 'plan', 'coverage', 'budget', 'premium', 'freq'],
      relevant: () => true },
    { id: 'quote', title: 'Quotation dates', fields: ['dateRequested', 'dateSent'],
      relevant: s => OPEN_STATUSES.includes(s) },
    { id: 'fu', title: 'Follow-up', fields: ['lastContact', 'nextFollowUp', 'nextAction'],
      relevant: s => OPEN_STATUSES.includes(s) },
    { id: 'rej', title: 'Not proceeding', fields: ['dateDeclined', 'reason', 'checkIn'],
      relevant: s => CLOSED_STATUSES.includes(s) },
    { id: 'pol', title: 'Policy', fields: ['signUp', 'effective', 'review'],
      relevant: s => POLICY_STATUSES.includes(s) },
    { id: 'notes', title: 'Notes', fields: ['notes'], relevant: () => true },
  ];

  // ---------- Date & money helpers ----------
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const todayStr = () => ymd(new Date());
  const addDays = (n, base) => { const d = base ? parseDate(base) : new Date(); d.setDate(d.getDate() + n); return ymd(d); };
  const addMonths = (n) => { const d = new Date(); d.setMonth(d.getMonth() + n); return ymd(d); };
  function parseDate(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function fmtDate(s) {
    if (!s) return '';
    const d = parseDate(s);
    return `${pad(d.getDate())} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
  }
  function daysFromToday(s) {
    if (!s) return null;
    return Math.round((parseDate(s) - parseDate(todayStr())) / 86400000);
  }
  const moneyFmt = new Intl.NumberFormat('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  function fmtRM(v) {
    if (v === '' || v == null || isNaN(v)) return '';
    return 'RM ' + moneyFmt.format(Number(v));
  }
  function toNum(v) {
    if (v === '' || v == null) return '';
    const n = Number(String(v).replace(/[^0-9.\-]/g, ''));
    return isNaN(n) ? '' : Math.round(n * 100) / 100;
  }
  function monthlyEquivalent(c) {
    const p = Number(c.premium);
    if (!p || !PER_MONTH[c.freq]) return 0;
    return p * PER_MONTH[c.freq];
  }

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, ch => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

  // ---------- State & storage ----------
  let state = load();

  function blankState() {
    return { version: 2, seq: 0, cases: [], copies: [], copySeq: 0, copySeeded: false,
      profile: { name: 'Athirah', phone: '', dob: '', company: '', email: '', photo: '' },
      lists: JSON.parse(JSON.stringify(DEFAULT_LISTS)), lastBackup: null, seeded: false };
  }
  // Bring data saved by an older version (or an older backup) up to date.
  function upgrade(s) {
    const base = blankState();
    const out = Object.assign(base, s, {
      lists: Object.assign(base.lists, s.lists || {}),
      profile: Object.assign(base.profile, s.profile || {}),
      copies: Array.isArray(s.copies) ? s.copies : [],
    });
    out.cases.forEach(c => {
      if (OLD_STATUS[c.status]) c.status = OLD_STATUS[c.status];
      if (c.reason === 'Not eligible / declined by underwriting') c.reason = 'Declined by underwriting';
    });
    out.version = 2;
    return out;
  }
  function load() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        return upgrade(JSON.parse(raw));
      }
    } catch (e) { console.error(e); }
    return blankState();
  }
  function save() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(state));
    } catch (e) {
      alert('Could not save on this device: ' + e.message + '\nPlease download a backup now.');
    }
  }
  function nextId() {
    state.seq += 1;
    return 'C-' + String(state.seq).padStart(4, '0');
  }

  function seedExamples() {
    const t = todayStr();
    const mk = (o) => Object.assign({
      id: nextId(), status: STATUS.NEW, customer: '', contact: '', insured: '', insuredName: '', qtype: '', plan: '',
      coverage: '', budget: '', premium: '', freq: '', dateRequested: '', dateSent: '', lastContact: '', nextFollowUp: '',
      nextAction: '', dateDeclined: '', reason: '', checkIn: '', signUp: '', effective: '', review: '', notes: '',
      example: true, created: Date.now(), updated: Date.now(),
    }, o);
    state.cases.push(
      mk({ status: STATUS.SENT, customer: 'Example: Aisyah Tan', contact: '012-000 0001', insured: 'Child',
        insuredName: 'Example: Adam Tan', qtype: 'Medical / Hospitalisation', plan: 'Example MedCare Junior',
        budget: 200, premium: 180, freq: 'Monthly', dateRequested: addDays(-5), dateSent: addDays(-2),
        lastContact: addDays(-2), nextFollowUp: t, nextAction: 'Call to walk through hospital benefits',
        notes: 'FICTIONAL EXAMPLE. Prefers WhatsApp after 8pm.' }),
      mk({ status: STATUS.FU, customer: 'Example: Ravi Kumar', contact: '013-000 0002', insured: 'Self',
        qtype: 'Critical Illness', plan: 'Example CI Shield 36', budget: 150, premium: 135.5, freq: 'Monthly',
        dateRequested: addDays(-14), dateSent: addDays(-10), lastContact: addDays(-6), nextFollowUp: addDays(-1),
        nextAction: 'Send comparison of RM100k vs RM150k cover', notes: 'FICTIONAL EXAMPLE. Wants to discuss with wife.' }),
      mk({ status: STATUS.NOTINT, customer: 'Example: Mei Ling Wong', contact: '016-000 0003', insured: 'Parent',
        qtype: 'Medical / Hospitalisation', plan: 'Example Senior MedPlus', budget: 300, premium: 420, freq: 'Monthly',
        dateRequested: addDays(-30), dateSent: addDays(-25), dateDeclined: addDays(-12), reason: 'Too expensive',
        checkIn: addMonths(6), notes: 'FICTIONAL EXAMPLE. Open to a lower-cover option next year.' }),
      mk({ status: STATUS.FORCE, customer: 'Example: Ahmad Faizal', contact: '019-000 0004', insured: 'Self',
        qtype: 'Life', plan: 'Example LifeSecure 20', coverage: 'Life / Death & TPD', premium: 2400, freq: 'Yearly',
        dateRequested: addDays(-75), dateSent: addDays(-70), signUp: addDays(-60), effective: addDays(-45),
        review: addMonths(10), notes: 'FICTIONAL EXAMPLE. Annual payment by bank transfer.' }),
    );
    state.seeded = true;
    save();
  }
  if (!state.seeded && state.cases.length === 0) seedExamples();

  function seedCopies() {
    const mk = o => Object.assign({ id: 'T-' + (++state.copySeq), fav: false, note: '', example: true, updated: Date.now() }, o);
    state.copies.push(
      mk({ title: 'Example: Follow-up after sending quotation', category: 'WhatsApp Follow-Up', fav: true,
        text: 'Hi {name}, hope you are well! Just checking if you had a chance to look at the quotation I sent. ' +
          'Happy to explain anything or adjust it to your budget. When is a good time for a quick call?',
        note: '2–3 days after sending a quotation.' }),
      mk({ title: 'Example: Gentle nudge (no reply)', category: 'WhatsApp Follow-Up',
        text: 'Hi {name}, sorry to disturb. I know things get busy, so no rush at all. ' +
          'Just let me know if you would still like to go ahead, or if now is not the right time. Thank you!',
        note: 'When the customer has not replied for a week.' }),
      mk({ title: 'Example: Festive greeting', category: 'Greeting / Festive',
        text: 'Hi {name}, wishing you and your family a joyful celebration filled with love and good health. Take care always!' }),
      mk({ title: 'Example: Instagram post – why medical cover matters', category: 'Social Media Post',
        text: 'One hospital stay can cost more than a year of savings. 🏥\n\nA medical plan helps you focus on getting better, ' +
          'not on the bill. DM me for a free, no-obligation quotation that fits your budget. 🌸',
        note: 'Pair with a bright, simple photo.' }),
    );
    state.copySeeded = true;
    save();
  }
  if (!state.copySeeded && state.copies.length === 0) seedCopies();

  // ---------- Views (tabs) ----------
  const isFollowUpCase = c => FU_STATUSES.includes(c.status) || (OPEN_STATUSES.includes(c.status) && !!c.nextFollowUp);
  const planOf = c => c.plan || c.qtype || '';
  const insuredOf = c => {
    if (c.insured === 'Self' || (!c.insured && !c.insuredName)) return c.insuredName || (c.insured ? 'Self' : '');
    return [c.insured, c.insuredName].filter(Boolean).join(': ');
  };

  // column: key, label, kind (text|date|money|status|notes|freqmo), get (value), sortVal
  const COLS = {
    id: { label: 'Case ID', get: c => c.id },
    status: { label: 'Status', kind: 'status', get: c => c.status, sortVal: c => STATUSES.indexOf(c.status) },
    customer: { label: 'Customer', kind: 'customer', get: c => c.customer },
    contact: { label: 'Contact', get: c => c.contact },
    qtype: { label: 'Quotation type', get: c => c.qtype, wide: true },
    insured: { label: 'For', get: insuredOf },
    budget: { label: 'Budget', kind: 'money', get: c => c.budget },
    premium: { label: 'Premium / contribution', kind: 'money', get: c => c.premium },
    freq: { label: 'Frequency', get: c => c.freq },
    monthly: { label: 'Monthly equiv.', kind: 'money', get: c => monthlyEquivalent(c) || '' },
    dateRequested: { label: 'Requested', kind: 'date', get: c => c.dateRequested },
    dateSent: { label: 'Sent', kind: 'date', get: c => c.dateSent },
    planDiscussed: { label: 'Quotation / plan discussed', get: planOf, wide: true },
    plan: { label: 'Plan name', get: c => c.plan, wide: true },
    coverage: { label: 'Coverage type', get: c => c.coverage, wide: true },
    lastContact: { label: 'Last contact', kind: 'date', get: c => c.lastContact },
    nextFollowUp: { label: 'Next follow-up', kind: 'due', get: c => c.nextFollowUp },
    nextAction: { label: 'Next action', get: c => c.nextAction, wide: true },
    dateDeclined: { label: 'Date closed', kind: 'date', get: c => c.dateDeclined },
    reason: { label: 'Reason', get: c => c.reason, wide: true },
    checkIn: { label: 'Check-in date', kind: 'due', get: c => c.checkIn },
    signUp: { label: 'Sign-up', kind: 'date', get: c => c.signUp },
    effective: { label: 'Effective', kind: 'date', get: c => c.effective },
    review: { label: 'Next review', kind: 'date', get: c => c.review },
    notes: { label: 'Notes', kind: 'notes', get: c => c.notes },
  };

  const VIEWS = {
    master: {
      color: 'c-yellow', title: 'All cases', blurb: 'Every case in one place. Change the status and the case moves to the right list.',
      filter: () => true, statuses: STATUSES, dateKey: 'dateRequested', dateLabel: 'Requested',
      cols: ['id', 'status', 'customer', 'contact', 'insured', 'qtype', 'planDiscussed', 'premium', 'freq',
        'nextFollowUp', 'notes'],
      sort: { key: 'id', dir: -1 }, inlineStatus: true,
    },
    quotes: {
      color: 'c-pink', title: 'Quotes', blurb: 'New Request, Preparing Quotation and Quotation Sent.',
      filter: c => QUOTE_STATUSES.includes(c.status), statuses: QUOTE_STATUSES, dateKey: 'dateRequested', dateLabel: 'Requested',
      cols: ['id', 'status', 'dateRequested', 'customer', 'contact', 'qtype', 'insured', 'budget', 'premium', 'freq',
        'dateSent', 'notes'],
      sort: { key: 'dateRequested', dir: 1 }, inlineStatus: true,
    },
    followups: {
      color: 'c-yellow', title: 'Follow-Up', blurb: 'Follow-Up and No Reply cases, plus any open case with a follow-up date. Earliest first. Red = overdue, amber = due today.',
      filter: isFollowUpCase, statuses: OPEN_STATUSES, dateKey: 'nextFollowUp', dateLabel: 'Follow-up',
      cols: ['id', 'nextFollowUp', 'customer', 'contact', 'planDiscussed', 'lastContact', 'nextAction', 'status', 'notes'],
      sort: { key: 'nextFollowUp', dir: 1 }, rowClass: c => dueClass(c.nextFollowUp), inlineStatus: true,
    },
    rejected: {
      color: 'c-blue', title: 'Closed', blurb: 'Not Interested (customer said no) and Declined (application not accepted). Add a check-in date if they are open to hearing from you again.',
      filter: c => CLOSED_STATUSES.includes(c.status), statuses: CLOSED_STATUSES, dateKey: 'dateDeclined', dateLabel: 'Closed',
      cols: ['id', 'status', 'customer', 'planDiscussed', 'dateDeclined', 'reason', 'checkIn', 'notes'],
      sort: { key: 'dateDeclined', dir: -1 }, rowClass: c => dueClass(c.checkIn), inlineStatus: true,
    },
    policies: {
      color: 'c-red', title: 'Clients', blurb: 'Pending Activation, Postponed and Deferred (waiting on underwriting), and In Force policies.',
      filter: c => POLICY_STATUSES.includes(c.status), statuses: POLICY_STATUSES, dateKey: 'signUp', dateLabel: 'Sign-up',
      cols: ['id', 'status', 'customer', 'insured', 'plan', 'coverage', 'premium', 'freq', 'monthly', 'signUp',
        'effective', 'review', 'notes'],
      sort: { key: 'status', dir: -1 }, inlineStatus: true,
    },
  };

  function dueClass(date) {
    const d = daysFromToday(date);
    if (d == null) return '';
    if (d < 0) return 'overdue';
    if (d === 0) return 'due-today';
    return '';
  }

  // Per-view UI state (not saved)
  const ui = {};
  Object.keys(VIEWS).forEach(k => {
    ui[k] = { open: false, q: '', status: '', qtype: '', freq: '', from: '', to: '', sort: Object.assign({}, VIEWS[k].sort) };
  });
  let currentTab = 'dashboard';
  // The Cases section holds three lists, picked with chips at the top.
  const CASE_SUBS = [['master', 'All'], ['quotes', 'Quotes'], ['rejected', 'Closed']];
  let casesSub = 'master';
  const activeView = () => currentTab === 'cases' ? casesSub : currentTab;
  const NAV_TABS = ['dashboard', 'cases', 'followups', 'policies', 'copy'];
  // Accept a section or list name (also old links) and return [section, list].
  function resolveTab(t) {
    if (t === 'home') return ['dashboard', null];
    if (CASE_SUBS.some(([k]) => k === t)) return ['cases', t];
    if (NAV_TABS.includes(t)) return [t, null];
    return null;
  }

  // ---------- Rendering ----------
  const $ = (sel, root = document) => root.querySelector(sel);
  const main = $('#main');

  const firstName = () => (state.profile.name || 'Athirah').trim().split(/\s+/)[0];
  const diaryTitle = () => `${firstName()}'s Diary`;
  function avatarHtml() {
    const p = state.profile;
    return p.photo ? `<img src="${esc(p.photo)}" alt="">` : esc(firstName().charAt(0).toUpperCase() || '✿');
  }

  function render() {
    $('#todayLabel').textContent = 'Today: ' + fmtDate(todayStr());
    $('#appTitle').textContent = diaryTitle();
    document.title = diaryTitle();
    $('#headerAvatar').innerHTML = avatarHtml();
    const addLabel = currentTab === 'copy' ? 'New template' : 'New case';
    $('#addBtn').setAttribute('aria-label', addLabel);
    $('#addBtn').title = addLabel;
    document.body.classList.toggle('on-home', currentTab === 'dashboard');
    document.querySelectorAll('#tabs button').forEach(b => {
      b.setAttribute('aria-selected', String(b.dataset.tab === currentTab));
    });
    updateTabBadges();
    if (currentTab === 'dashboard') renderDashboard();
    else if (currentTab === 'copy') renderCopy();
    else renderView(activeView());
    updateCustomerList();
  }

  function updateTabBadges() {
    const due = state.cases.filter(c => isFollowUpCase(c) && daysFromToday(c.nextFollowUp) != null && daysFromToday(c.nextFollowUp) <= 0).length;
    const pill = $('#tabs button[data-tab="followups"] .pill');
    pill.hidden = !due;
    pill.textContent = due;
    pill.title = 'Overdue or due today';
  }

  function cellHtml(col, c, view) {
    const v = col.get(c);
    switch (col.kind) {
      case 'status':
        if (view.inlineStatus) {
          return `<select class="status-select" data-status-for="${esc(c.id)}" aria-label="Status for ${esc(c.id)}">` +
            STATUSES.map(s => `<option${s === c.status ? ' selected' : ''}>${esc(s)}</option>`).join('') + '</select>';
        }
        return `<span class="badge ${STATUS_CLASS[v] || ''}">${esc(v)}</span>`;
      case 'customer':
        return `<span class="cust-link" data-customer="${esc(v)}" title="Show all cases for this customer">${esc(v)}</span>` +
          (c.example ? '<span class="badge example">EXAMPLE</span>' : '');
      case 'money': return fmtRM(v);
      case 'date': return fmtDate(v);
      case 'due': {
        if (!v) return '';
        const d = daysFromToday(v);
        let tag = '';
        if (d < 0) tag = ` <span class="badge overdue">${-d}d overdue</span>`;
        else if (d === 0) tag = ' <span class="badge today">Today</span>';
        return fmtDate(v) + tag;
      }
      default: return esc(v);
    }
  }
  function cellClass(col) {
    return { money: 'num', date: 'date', due: 'date', notes: 'notes' }[col.kind] || (col.wide ? 'wide' : '');
  }

  function viewRows(key) {
    const view = VIEWS[key], f = ui[key];
    const q = f.q.trim().toLowerCase();
    let rows = state.cases.filter(view.filter).filter(c => {
      if (f.status && c.status !== f.status) return false;
      if (f.qtype && c.qtype !== f.qtype) return false;
      if (f.freq && c.freq !== f.freq) return false;
      const dv = c[view.dateKey];
      if (f.from && (!dv || dv < f.from)) return false;
      if (f.to && (!dv || dv > f.to)) return false;
      if (q) {
        const hay = [c.id, c.customer, c.contact, c.plan, c.qtype, c.coverage, c.insuredName, c.nextAction, c.reason, c.notes, c.status]
          .join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    const col = COLS[f.sort.key];
    const sv = col.sortVal || (c => {
      const v = col.get(c);
      return (v === '' || v == null) ? null : (typeof v === 'number' ? v : String(v).toLowerCase());
    });
    rows.sort((a, b) => {
      const x = sv(a), y = sv(b);
      if (x == null && y == null) return 0;
      if (x == null) return 1;          // blanks always last
      if (y == null) return -1;
      return (x < y ? -1 : x > y ? 1 : 0) * f.sort.dir || (a.id < b.id ? -1 : 1);
    });
    return rows;
  }

  function renderView(key) {
    const view = VIEWS[key], f = ui[key];
    const rows = viewRows(key);
    const total = state.cases.filter(view.filter).length;
    const opt = (list, sel, label) => `<option value="">${label}</option>` +
      list.map(s => `<option${s === sel ? ' selected' : ''}>${esc(s)}</option>`).join('');

    const nActive = ['status','qtype','freq','from','to'].filter(k => f[k]).length;
    let html = '';
    if (currentTab === 'cases') {
      html += '<div class="chips" role="tablist">' + CASE_SUBS.map(([k, label]) => {
        const n = state.cases.filter(VIEWS[k].filter).length;
        return `<button role="tab" data-sub="${k}" aria-selected="${k === casesSub}">${label} <span>${n}</span></button>`;
      }).join('') + '</div>';
    }
    html += `<div class="view-head ${view.color || ''}"><h2>${esc(view.title)}</h2><p>${esc(view.blurb)}</p></div>`;
    html += backupNotice();
    html += `<div class="toolbar" data-view="${key}">
      <input type="search" data-f="q" placeholder="Search name, phone, plan, notes…" value="${esc(f.q)}" aria-label="Search">
      <button class="btn small filter-toggle" data-toggle-filters aria-expanded="${!!f.open}">Filters${nActive ? ` (${nActive})` : ''}</button>
      <div class="more-filters${f.open ? ' open' : ''}">
      ${view.statuses ? `<select data-f="status" aria-label="Filter by status">${opt(view.statuses, f.status, 'All statuses')}</select>` : ''}
      <select data-f="qtype" aria-label="Filter by quotation type">${opt(state.lists.quoteTypes, f.qtype, 'All types')}</select>
      <select data-f="freq" aria-label="Filter by payment frequency">${opt(FREQUENCIES, f.freq, 'All frequencies')}</select>
      <label class="inline">${esc(view.dateLabel)} from <input type="date" data-f="from" value="${esc(f.from)}"></label>
      <label class="inline">to <input type="date" data-f="to" value="${esc(f.to)}"></label>
      </div>
      <button class="btn small ghost" data-clear>Clear filters</button>
      <button class="btn small" data-csv>Export view (.csv)</button>
      <span class="count">${rows.length} of ${total} case${total === 1 ? '' : 's'}</span>
    </div>`;

    html += '<div class="table-wrap"><table><thead><tr>' + view.cols.map(k => {
      const arrow = f.sort.key === k ? (f.sort.dir === 1 ? '▲' : '▼') : '';
      return `<th data-sort="${k}" aria-sort="${f.sort.key === k ? (f.sort.dir === 1 ? 'ascending' : 'descending') : 'none'}">${esc(COLS[k].label)} <span class="arrow">${arrow}</span></th>`;
    }).join('') + '</tr></thead><tbody>';

    if (!rows.length) {
      html += `<tr><td colspan="${view.cols.length}" class="empty" style="position:static">${total ? 'No cases match these filters.' : 'No cases here yet.'}</td></tr>`;
    } else {
      html += rows.map(c => {
        const rc = view.rowClass ? view.rowClass(c) : '';
        return `<tr data-id="${esc(c.id)}" class="${rc}">` +
          view.cols.map(k => `<td class="${cellClass(COLS[k])}">${cellHtml(COLS[k], c, view)}</td>`).join('') + '</tr>';
      }).join('');
    }
    html += '</tbody></table></div>';

    if (key === 'policies') {
      const inForce = state.cases.filter(c => c.status === STATUS.FORCE);
      const mo = inForce.reduce((s, c) => s + monthlyEquivalent(c), 0);
      html += `<p class="sub" style="margin-top:8px">In-force total (monthly equivalent): <strong>${fmtRM(mo)}</strong> · Yearly equivalent: <strong>${fmtRM(mo * 12)}</strong></p>`;
    }
    main.innerHTML = html;
  }

  function backupNotice() {
    const realCases = state.cases.filter(c => !c.example).length;
    if (!realCases) return '';
    const last = state.lastBackup ? Math.floor((Date.now() - state.lastBackup) / 86400000) : null;
    if (last != null && last < 14) return '';
    return `<div class="notice warn"><p>${last == null ? 'You have not downloaded a backup yet.' : `Last backup was ${last} days ago.`}
      Your cases are saved only on this device, so download a backup regularly.</p>
      <button class="btn small" data-action="backup">Download backup</button></div>`;
  }

  function renderDashboard() {
    const cases = state.cases;
    const count = s => cases.filter(c => c.status === s).length;
    const fu = cases.filter(isFollowUpCase);
    const overdue = fu.filter(c => c.nextFollowUp && daysFromToday(c.nextFollowUp) < 0).length;
    const dueToday = fu.filter(c => c.nextFollowUp && daysFromToday(c.nextFollowUp) === 0).length;
    const next7 = fu.filter(c => { const d = daysFromToday(c.nextFollowUp); return d != null && d > 0 && d <= 7; }).length;
    const noDate = fu.filter(c => !c.nextFollowUp).length;
    const inForce = cases.filter(c => c.status === STATUS.FORCE);
    const monthly = inForce.reduce((s, c) => s + monthlyEquivalent(c), 0);
    const missingAmt = inForce.filter(c => !monthlyEquivalent(c)).length;
    const byFreq = FREQUENCIES.map(fq => {
      const list = inForce.filter(c => c.freq === fq);
      return { fq, n: list.length, raw: list.reduce((s, c) => s + Number(c.premium || 0), 0), mo: list.reduce((s, c) => s + monthlyEquivalent(c), 0) };
    });
    const pending = count(STATUS.PEND);
    const uw = count(STATUS.POSTP) + count(STATUS.DEFER);
    const reviews30 = cases.filter(c => POLICY_STATUSES.includes(c.status) && c.review &&
      daysFromToday(c.review) >= 0 && daysFromToday(c.review) <= 30).length;
    const reviewsOver = cases.filter(c => POLICY_STATUSES.includes(c.status) && c.review && daysFromToday(c.review) < 0).length;
    const checkInsDue = cases.filter(c => CLOSED_STATUSES.includes(c.status) && c.checkIn && daysFromToday(c.checkIn) <= 0).length;
    const max = Math.max(1, ...STATUSES.map(count));
    const exampleCount = cases.filter(c => c.example).length;

    const p = state.profile;
    const isBday = p.dob && p.dob.slice(5) === todayStr().slice(5);
    const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
    const row = (label, n, go, status, extra) => `<li data-go="${go}"${status ? ` data-status="${esc(status)}"` : ''}>
      <span class="lbl">${esc(label)}</span>
      <span class="track">${n ? `<span style="width:${Math.max(8, (n / max) * 100)}%"></span>` : ''}</span>
      <span class="n">${extra != null ? extra : n}</span></li>`;

    let html = `<section class="home-head">
      <div><h2>Today</h2><p>Your cases at a glance</p></div>
      <button class="home-flower" data-action="settings" aria-label="Settings and profile" title="Settings and profile">${flowerSvg('#f2d488', '#c9473b')}</button>
    </section>`;
    if (isBday) html += `<div class="notice bday"><p>🌸 <strong>Happy birthday, ${esc(firstName())}!</strong> Wishing you a wonderful year ahead.</p></div>`;

    html += `<div class="home-hero" data-go="policies" data-status="${esc(STATUS.FORCE)}">
      <svg class="deco" viewBox="0 0 200 200" aria-hidden="true">
        <g fill="#f6ebdc">${[0, 72, 144, 216, 288].map(r => `<circle cx="100" cy="48" r="52" transform="rotate(${r} 100 100)"/>`).join('')}<circle cx="100" cy="100" r="60"/></g>
        <circle cx="112" cy="118" r="34" fill="#f2d488"/><circle cx="124" cy="104" r="5" fill="#fff8ea"/>
        <circle cx="118" cy="50" r="13" fill="#f2d488"/><circle cx="80" cy="56" r="6" fill="#afcada"/>
      </svg>
      <p class="lbl">In-force premium, monthly equivalent</p>
      <p class="big">${fmtRM(monthly)}</p>
      <p class="sub">${plural(inForce.length, 'policy', 'policies')} in force · ${fmtRM(monthly * 12)} a year${missingAmt ? ` · ${missingAmt} missing amount` : ''}</p>
    </div>
    <div class="home-pair">
      <div class="home-tile t-yellow" data-go="followups" data-due="overdue">
        <span class="deco-circle" aria-hidden="true"></span>
        <p class="big">${overdue}</p><p class="lbl">Follow-ups overdue</p>
      </div>
      <div class="home-tile t-blue" data-go="followups" data-due="today">
        <span class="deco-flower" aria-hidden="true">${flowerSvg('#ffffff', '#f2d488')}</span>
        <p class="big">${dueToday}</p><p class="lbl">Follow-ups due today</p>
      </div>
    </div>`;

    html += `<section class="home-sec"><h3>Cases by stage</h3><ul class="home-list">` +
      STATUSES.map(st => row(st, count(st), tabForStatus(st), st)).join('') +
      `<li data-go="master"><span class="lbl"><strong>Total cases</strong></span><span class="track"></span><span class="n">${cases.length}</span></li>` +
      `</ul></section>`;

    html += `<section class="home-sec"><h3>Coming up</h3><ul class="home-list plain">
      <li data-go="followups"><span class="lbl">Follow-ups in the next 7 days</span><span class="n">${next7}</span></li>
      ${noDate ? `<li data-go="followups"><span class="lbl">Follow-ups with no date set</span><span class="n">${noDate}</span></li>` : ''}
      <li data-go="policies" data-status="${esc(STATUS.PEND)}"><span class="lbl">Pending activation${uw ? ` (+${uw} postponed / deferred)` : ''}</span><span class="n">${pending}</span></li>
      <li data-go="policies"><span class="lbl">Policy reviews in the next 30 days${reviewsOver ? ` · ${reviewsOver} past due` : ''}</span><span class="n">${reviews30}</span></li>
      <li data-go="rejected"><span class="lbl">Closed cases ready to check in again</span><span class="n">${checkInsDue}</span></li>
    </ul></section>`;

    html += `<section class="home-sec"><h3>Premium by frequency</h3><ul class="home-list plain">` +
      byFreq.map(r => `<li data-go="policies"><span class="lbl">${r.fq} <small>${plural(r.n, 'policy', 'policies')} · ${fmtRM(r.raw)}</small></span><span class="n">${fmtRM(r.mo)}</span></li>`).join('') +
      `<li data-go="policies"><span class="lbl"><strong>Total per month</strong></span><span class="n">${fmtRM(monthly)}</span></li></ul>
      <p class="home-note">Monthly equivalent = Monthly × 1, Quarterly ÷ 3, Half-yearly ÷ 6, Yearly ÷ 12.</p></section>`;

    html += backupNotice();
    if (exampleCount) {
      html += `<div class="notice"><p><strong>${exampleCount} fictional example case${exampleCount > 1 ? 's are' : ' is'} included</strong> (marked EXAMPLE). Remove them when you are ready to start.</p>
        <button class="btn small" data-action="remove-examples">Remove examples</button></div>`;
    }
    if (deferredInstall) {
      html += `<div class="notice"><p>Install this diary on your home screen for one-tap access.</p><button class="btn small primary" data-action="install">Install</button></div>`;
    }
    main.innerHTML = html;
  }

  function flowerSvg(petal, center) {
    const petals = [0, 72, 144, 216, 288].map(r => `<circle cx="50" cy="27" r="22" transform="rotate(${r} 50 50)"/>`).join('');
    return `<svg viewBox="0 0 100 100" aria-hidden="true"><g fill="${petal}">${petals}<circle cx="50" cy="50" r="26"/></g><circle cx="50" cy="50" r="14" fill="${center}"/></svg>`;
  }

  // ---------- Case form ----------
  const dlg = $('#caseDialog');
  const formBody = $('#formBody');
  let editingId = null;

  function fieldHtml(key, c) {
    const f = F[key];
    const v = c[key] == null ? '' : c[key];
    const id = 'f_' + key;
    let input;
    switch (f.type) {
      case 'select': {
        const opts = f.options();
        const extra = v && !opts.includes(v) ? [v] : [];
        input = `<select id="${id}" name="${key}">${f.blank ? '<option value="">— Select —</option>' : ''}` +
          opts.concat(extra).map(o => `<option${o === v ? ' selected' : ''}>${esc(o)}</option>`).join('') + '</select>';
        break;
      }
      case 'money':
        input = `<div class="money"><span>RM</span><input id="${id}" name="${key}" type="text" inputmode="decimal" autocomplete="off" placeholder="0.00" value="${v === '' ? '' : esc(Number(v).toFixed(2))}"></div>`;
        break;
      case 'textarea':
        input = `<textarea id="${id}" name="${key}" maxlength="${f.max}" rows="2">${esc(v)}</textarea>`;
        break;
      case 'combo':
        input = `<input id="${id}" name="${key}" type="text" list="${f.list}" autocomplete="off" value="${esc(v)}">`;
        break;
      case 'tel':
        input = `<input id="${id}" name="${key}" type="tel" inputmode="tel" autocomplete="off" value="${esc(v)}">`;
        break;
      default:
        input = `<input id="${id}" name="${key}" type="${f.type}" autocomplete="off" value="${esc(v)}">`;
    }
    let help = f.help ? `<span class="help">${esc(f.help)}</span>` : '';
    if (key === 'notes') help = `<span class="help warn">Brief notes only. Do not enter IC numbers, medical details, or card / bank details.</span>`;
    return `<div class="field${f.full ? ' full' : ''}" data-field="${key}"><label for="${id}">${esc(f.label)}${f.required ? ' *' : ''}</label>${input}${help}</div>`;
  }

  function openForm(c, isNew) {
    editingId = isNew ? null : c.id;
    $('#formTitle').textContent = isNew ? 'New case' : `Edit ${c.id}`;
    $('#deleteBtn').hidden = isNew;
    $('#dupBtn').hidden = isNew;
    let html = `<p class="idline">${isNew ? 'A Case ID will be assigned when you save.' : `Case ID <strong>${esc(c.id)}</strong>${c.example ? ' <span class="badge example">EXAMPLE – fictional</span>' : ''}`}</p>`;
    html += `<datalist id="coverageList">${state.lists.coverageTypes.map(o => `<option value="${esc(o)}">`).join('')}</datalist>`;
    html += '<div class="status-row">' + ['status', 'customer', 'contact', 'insured', 'insuredName'].map(k => fieldHtml(k, c)).join('') + '</div>';
    html += GROUPS.map(g => `<details class="group" data-group="${g.id}"><summary>${esc(g.title)}<span class="hint"></span></summary>
      <div class="fields">${g.fields.map(k => fieldHtml(k, c)).join('')}</div></details>`).join('');
    formBody.innerHTML = html;
    syncGroups(true);
    dlg.showModal();
    if (isNew) setTimeout(() => $('#f_customer').focus(), 50);
  }

  function syncGroups(setOpen) {
    const s = $('#f_status').value;
    formBody.querySelectorAll('details.group').forEach(d => {
      const g = GROUPS.find(x => x.id === d.dataset.group);
      const rel = g.relevant(s);
      d.classList.toggle('relevant', rel);
      d.querySelector('.hint').textContent = rel && g.id !== 'notes' && g.id !== 'plan' ? 'for this status' : '';
      if (setOpen) d.open = rel;
      else if (rel) d.open = true;
    });
  }

  // Fill a blank date when the status moves forward, so the day's work is quick.
  function autoDatesForStatus(s) {
    const t = todayStr();
    const setIfBlank = (k) => { const el = $('#f_' + k); if (el && !el.value) el.value = t; };
    if (s === STATUS.NEW) setIfBlank('dateRequested');
    if (s === STATUS.SENT) setIfBlank('dateSent');
    if (CLOSED_STATUSES.includes(s)) setIfBlank('dateDeclined');
    if (s === STATUS.PEND) setIfBlank('signUp');
  }

  function readForm() {
    const data = {};
    Object.keys(F).forEach(k => {
      const el = formBody.querySelector(`[name="${k}"]`);
      if (!el) return;
      let v = el.value.trim();
      if (F[k].type === 'money') v = toNum(v);
      data[k] = v;
    });
    return data;
  }

  formBody.addEventListener('change', e => {
    if (e.target.id === 'f_status') { autoDatesForStatus(e.target.value); syncGroups(true); }
    if (e.target.id === 'f_customer') {
      // Existing customer: copy contact number if blank
      const name = e.target.value.trim().toLowerCase();
      const prev = state.cases.find(c => c.customer.toLowerCase() === name && c.contact);
      const contact = $('#f_contact');
      if (prev && !contact.value) contact.value = prev.contact;
    }
    if (e.target.closest('.money')) {
      const n = toNum(e.target.value);
      e.target.value = n === '' ? '' : n.toFixed(2);
    }
  });

  $('#caseForm').addEventListener('submit', e => {
    e.preventDefault();
    const data = readForm();
    const custField = formBody.querySelector('[data-field="customer"]');
    if (!data.customer) {
      custField.classList.add('invalid');
      $('#f_customer').focus();
      toast('Please enter the customer name');
      return;
    }
    custField.classList.remove('invalid');
    if (editingId) {
      const c = state.cases.find(x => x.id === editingId);
      Object.assign(c, data, { updated: Date.now() });
      toast(`${c.id} saved`);
    } else {
      const c = Object.assign({ id: nextId(), example: false, created: Date.now(), updated: Date.now() }, blankCase(), data);
      state.cases.push(c);
      toast(`${c.id} added`);
    }
    save();
    dlg.close();
    render();
  });

  function blankCase() {
    const c = {};
    Object.keys(F).forEach(k => { c[k] = ''; });
    c.status = STATUS.NEW;
    return c;
  }

  $('#deleteBtn').addEventListener('click', () => {
    const c = state.cases.find(x => x.id === editingId);
    if (!c) return;
    if (!confirm(`Delete ${c.id} (${c.customer})? This cannot be undone.`)) return;
    state.cases = state.cases.filter(x => x.id !== editingId);
    save(); dlg.close(); render();
    toast(`${c.id} deleted`);
  });

  $('#dupBtn').addEventListener('click', () => {
    const cur = readForm();
    const c = blankCase();
    c.customer = cur.customer; c.contact = cur.contact; c.dateRequested = todayStr();
    dlg.close();
    openForm(c, true);
  });

  document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => b.closest('dialog').close()));

  // ---------- Events ----------
  $('#tabs').addEventListener('click', e => {
    const b = e.target.closest('button[data-tab]');
    if (!b) return;
    go(b.dataset.tab);
  });

  function go(tab, opts) {
    const r = resolveTab(tab);
    if (!r) return;
    currentTab = r[0];
    if (r[1]) casesSub = r[1];
    const v = activeView();
    if (opts && ui[v]) Object.assign(ui[v], opts);
    const h = currentTab === 'dashboard' ? 'home' : currentTab === 'cases' ? casesSub : currentTab;
    if (location.hash !== '#' + h) location.hash = h;
    render();
    window.scrollTo(0, 0);
  }

  $('#addBtn').addEventListener('click', () => {
    if (currentTab === 'copy') { openCopyEditor(null); return; }
    const c = blankCase();
    c.dateRequested = todayStr();
    openForm(c, true);
  });

  main.addEventListener('click', e => {
    const act = e.target.closest('[data-action]');
    if (act) { doAction(act.dataset.action); return; }

    const card = e.target.closest('[data-go]');
    if (card) {
      const tab = card.dataset.go;
      const opts = { q: '', status: '', qtype: '', freq: '', from: '', to: '' };
      if (card.dataset.status && VIEWS[tab].statuses && VIEWS[tab].statuses.includes(card.dataset.status)) opts.status = card.dataset.status;
      if (card.dataset.due === 'overdue') { opts.to = addDays(-1); }
      if (card.dataset.due === 'today') { opts.from = todayStr(); opts.to = todayStr(); }
      go(tab, opts);
      return;
    }

    const th = e.target.closest('th[data-sort]');
    if (th) {
      const s = ui[activeView()].sort;
      if (s.key === th.dataset.sort) s.dir *= -1; else { s.key = th.dataset.sort; s.dir = 1; }
      render();
      return;
    }
    const sub = e.target.closest('[data-sub]');
    if (sub) { go(sub.dataset.sub); return; }
    if (e.target.closest('[data-toggle-filters]')) { ui[activeView()].open = !ui[activeView()].open; render(); return; }
    if (e.target.closest('[data-clear]')) {
      Object.assign(ui[activeView()], { q: '', status: '', qtype: '', freq: '', from: '', to: '' });
      render(); return;
    }
    if (e.target.closest('[data-csv]')) {
      downloadCSV(viewRows(activeView()), `${activeView()}-${todayStr()}.csv`); return;
    }
    if (e.target.closest('select.status-select')) return;
    const cust = e.target.closest('[data-customer]');
    if (cust && activeView() !== 'master') {
      go('master', { q: cust.dataset.customer, status: '', qtype: '', freq: '', from: '', to: '' });
      return;
    }
    const tr = e.target.closest('tr[data-id]');
    if (tr) {
      const c = state.cases.find(x => x.id === tr.dataset.id);
      if (c) openForm(Object.assign({}, c), false);
    }
  });

  main.addEventListener('change', e => {
    const sel = e.target.closest('select.status-select');
    if (sel) {
      const c = state.cases.find(x => x.id === sel.dataset.statusFor);
      if (!c) return;
      const s = sel.value;
      c.status = s;
      const t = todayStr();
      if (s === STATUS.SENT && !c.dateSent) c.dateSent = t;
      if (CLOSED_STATUSES.includes(s) && !c.dateDeclined) c.dateDeclined = t;
      if (s === STATUS.PEND && !c.signUp) c.signUp = t;
      c.updated = Date.now();
      save();
      const dest = TAB_NAMES[tabForStatus(s)];
      toast(`${c.id} → ${s} (now in ${dest})`);
      render();
      return;
    }
    handleFilter(e);
  });
  main.addEventListener('input', e => { if (e.target.matches('input[type="search"]')) handleFilter(e); });

  function handleFilter(e) {
    const el = e.target.closest('[data-f]');
    if (!el) return;
    ui[activeView()][el.dataset.f] = el.value;
    const pos = el.selectionStart;
    render();
    const again = main.querySelector(`[data-f="${el.dataset.f}"]`);
    if (again && el.type === 'search') { again.focus(); try { again.setSelectionRange(pos, pos); } catch (_) { /* ignore */ } }
  }

  $('#settingsBtn').addEventListener('click', openSettings);

  function doAction(a) {
    if (a === 'backup') return downloadBackup();
    if (a === 'restore') return $('#restoreInput').click();
    if (a === 'csv-all') return downloadCSV(state.cases.slice().sort((x, y) => (x.id < y.id ? -1 : 1)), `all-cases-${todayStr()}.csv`);
    if (a === 'remove-examples') {
      const n = state.cases.filter(c => c.example).length + state.copies.filter(c => c.example).length;
      if (!n) { toast('There are no examples left'); return; }
      if (!confirm('Remove all fictional example cases and templates? Your own cases and templates are not affected.')) return;
      state.cases = state.cases.filter(c => !c.example);
      state.copies = state.copies.filter(c => !c.example);
      save(); render(); toast('Examples removed');
      return;
    }
    if (a === 'lists') return openListEditor();
    if (a === 'settings') return openSettings();
    if (a === 'help') return openHelp();
    if (a === 'install' && deferredInstall) {
      deferredInstall.prompt();
      deferredInstall.userChoice.finally(() => { deferredInstall = null; render(); });
    }
  }

  // ---------- Backup / restore / CSV ----------
  function download(name, text, type) {
    const blob = new Blob([text], { type });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  function downloadBackup() {
    state.lastBackup = Date.now();
    save();
    download(`agent-workbook-backup-${todayStr()}.json`, JSON.stringify(state, null, 2), 'application/json');
    toast('Backup downloaded. Keep it somewhere safe.');
    render();
  }
  $('#restoreInput').addEventListener('change', e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const s = JSON.parse(reader.result);
        if (!s || !Array.isArray(s.cases)) throw new Error('This file is not a workbook backup.');
        if (!confirm(`Restore ${s.cases.length} case(s) from this backup? This replaces everything currently on this device.`)) return;
        state = upgrade(Object.assign({}, s, { seeded: true, copySeeded: true }));
        const maxSeq = state.cases.reduce((m, c) => Math.max(m, parseInt(String(c.id).replace(/\D/g, ''), 10) || 0), 0);
        state.seq = Math.max(state.seq || 0, maxSeq);
        save(); render();
        toast('Backup restored');
      } catch (err) { alert('Could not restore: ' + err.message); }
    };
    reader.readAsText(file);
  });

  const CSV_FIELDS = [['id', 'Case ID'], ['status', 'Status'], ['customer', 'Customer name'], ['contact', 'Contact number'],
    ['insured', 'For (relationship)'], ['insuredName', 'Person insured'], ['qtype', 'Quotation type'], ['plan', 'Plan name'],
    ['coverage', 'Coverage type'], ['budget', 'Budget (RM)'], ['premium', 'Premium / contribution (RM)'], ['freq', 'Payment frequency'],
    ['_monthly', 'Monthly equivalent (RM)'], ['dateRequested', 'Date requested'], ['dateSent', 'Date sent'], ['lastContact', 'Last contact'],
    ['nextFollowUp', 'Next follow-up'], ['nextAction', 'Next action'], ['dateDeclined', 'Date declined'], ['reason', 'Reason'],
    ['checkIn', 'Future check-in'], ['signUp', 'Sign-up date'], ['effective', 'Effective date'], ['review', 'Next review'],
    ['notes', 'Notes'], ['_example', 'Example?']];
  function downloadCSV(rows, name) {
    const q = v => {
      let s = String(v == null ? '' : v);
      if (/^[=+\-@]/.test(s)) s = "'" + s;              // stop spreadsheets treating text as formulas
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = [CSV_FIELDS.map(f => q(f[1])).join(',')];
    rows.forEach(c => {
      lines.push(CSV_FIELDS.map(([k]) => {
        if (k === '_monthly') { const m = monthlyEquivalent(c); return m ? m.toFixed(2) : ''; }
        if (k === '_example') return c.example ? 'Yes' : '';
        if (k === 'budget' || k === 'premium') return c[k] === '' ? '' : Number(c[k]).toFixed(2);
        return q(c[k]);
      }).join(','));
    });
    download(name, '﻿' + lines.join('\r\n'), 'text/csv;charset=utf-8');
    toast(`Exported ${rows.length} case${rows.length === 1 ? '' : 's'}`);
  }

  // ---------- Dropdown list editor & help ----------
  const info = $('#infoDialog');
  function openListEditor() {
    $('#infoTitle').textContent = 'Edit dropdown lists';
    $('#infoBody').innerHTML = `<div class="list-editor">
      <p class="sub">One item per line. Statuses, relationships and payment frequencies are fixed so the tabs and dashboard keep working.</p>
      <h3>Quotation types</h3><textarea id="le_quoteTypes">${esc(state.lists.quoteTypes.join('\n'))}</textarea>
      <h3>Reasons for not proceeding</h3><textarea id="le_reasons">${esc(state.lists.reasons.join('\n'))}</textarea>
      <h3>Coverage type suggestions</h3><textarea id="le_coverageTypes">${esc(state.lists.coverageTypes.join('\n'))}</textarea>
      <h3>Copywriting categories</h3><textarea id="le_copyCats">${esc(state.lists.copyCats.join('\n'))}</textarea>
      <p style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px">
        <button class="btn ghost" id="le_reset">Reset to defaults</button>
        <button class="btn primary" id="le_save">Save lists</button></p></div>`;
    info.showModal();
    $('#le_save').onclick = () => {
      ['quoteTypes', 'reasons', 'coverageTypes', 'copyCats'].forEach(k => {
        const items = $('#le_' + k).value.split('\n').map(s => s.trim()).filter(Boolean);
        state.lists[k] = Array.from(new Set(items));
      });
      save(); info.close(); render(); toast('Lists saved');
    };
    $('#le_reset').onclick = () => {
      Object.keys(DEFAULT_LISTS).forEach(k => { $('#le_' + k).value = DEFAULT_LISTS[k].join('\n'); });
    };
  }

  function openHelp() {
    $('#infoTitle').textContent = 'How to use';
    $('#infoBody').innerHTML = `<div class="help-text">
      <h3>1. Add each case once</h3>
      <p>Tap <strong>＋ New Case</strong>. Each quotation or policy gets its own Case ID (C-0001, C-0002…), so one customer can have several cases. Use <em>“+ Another case for this customer”</em> to start a new one with the name and number already filled in.</p>
      <h3>2. Change the status, and the case moves for you</h3>
      <ul>
        <li><strong>New Request / Preparing Quotation / Quotation Sent</strong> → <strong>Cases › Quotes</strong></li>
        <li><strong>Follow-Up / No Reply</strong>, and any open case with a next follow-up date → <strong>Follow-Up</strong></li>
        <li><strong>Not Interested</strong> (customer said no) and <strong>Declined</strong> (application not accepted) → <strong>Cases › Closed</strong></li>
        <li><strong>Signed Up – Pending Activation / Postponed / Deferred / In Force</strong> → <strong>Clients</strong></li>
      </ul>
      <p><strong>Cases › All</strong> shows every case (the master list).</p>
      <p>You can change the status straight from the table, or open the case. Blank dates are filled with today when a case moves to Quotation Sent, Not Interested, Declined or Signed Up.</p>
      <h3>3. Daily routine</h3>
      <p>Open <strong>Follow-Up</strong>: red rows are overdue, amber rows are due today. After each call, update the last contact date, the next follow-up date and the next action.</p>
      <h3>4. Dashboard totals</h3>
      <p>In-force premiums are converted to a monthly equivalent before adding up: Monthly × 1, Quarterly ÷ 3, Half-yearly ÷ 6, Yearly ÷ 12.</p>
      <h3>5. Keep your data safe</h3>
      <p>Cases are saved only in this browser on this device. Nothing is sent online. Use <strong>⚙️ Settings → Download backup</strong> regularly, and <strong>Restore from backup</strong> on a new phone. Clearing the browser’s website data deletes the cases.</p>
      <p>Keep notes brief. Do not record full IC numbers, medical details or payment card / bank information.</p>
      <h3>6. Copy (copywriting)</h3>
      <p>Save messages and posts you use often. Type <code>{name}</code> where the customer's name goes; when you tap <strong>Copy</strong> you can pick the customer and it fills in for you. Then paste into WhatsApp, Instagram or Facebook.</p>
      <h3>7. Add to home screen</h3>
      <p><strong>iPhone (Safari):</strong> Share → Add to Home Screen. <strong>Android (Chrome):</strong> ⋮ menu → Add to Home screen / Install app.</p>
    </div>`;
    info.showModal();
  }


  // ---------- Settings & profile ----------
  function openSettings() {
    const p = state.profile;
    const fld = (k, label, type, extra) => `<div class="field"><label for="p_${k}">${label}</label>
      <input id="p_${k}" type="${type}" value="${esc(p[k])}" autocomplete="off" ${extra || ''}></div>`;
    $('#infoTitle').textContent = 'Settings';
    $('#infoBody').innerHTML = `
      <div class="settings-sec"><h3>My profile</h3>
        <div class="photo-row"><span class="avatar" id="p_avatar">${avatarHtml()}</span>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn small" id="p_photo">${p.photo ? 'Change photo' : 'Add photo'}</button>
            ${p.photo ? '<button class="btn small ghost danger" id="p_photoDel">Remove photo</button>' : ''}
          </div></div>
        <div class="fields">
          ${fld('name', 'Name', 'text')}
          ${fld('phone', 'Phone number', 'tel', 'inputmode="tel"')}
          ${fld('dob', 'Date of birth', 'date')}
          ${fld('company', 'Company / agency (optional)', 'text')}
          ${fld('email', 'Email (optional)', 'email')}
        </div>
        <p style="display:flex;justify-content:flex-end;margin:12px 0 0"><button class="btn primary" id="p_save">Save profile</button></p>
        <p class="privacy">Your photo and details stay on this phone only. They are included in your backup file.</p>
      </div>
      <div class="settings-sec"><h3>My data</h3>
        <div class="btn-list">
          <button class="btn" data-set="backup">⬇️  Download backup (.json)</button>
          <button class="btn" data-set="restore">⬆️  Restore from backup…</button>
          <button class="btn" data-set="csv-all">📊  Export all cases for Excel (.csv)</button>
          <button class="btn" data-set="lists">📝  Edit dropdown lists</button>
          <button class="btn" data-set="remove-examples">🧹  Remove example cases &amp; templates</button>
          <button class="btn" data-set="help">❓  How to use</button>
        </div>
        <p class="privacy">${state.lastBackup ? 'Last backup: ' + esc(fmtDate(ymd(new Date(state.lastBackup)))) : 'No backup downloaded yet.'}</p>
      </div>`;
    if (!info.open) info.showModal();
    $('#p_photo').onclick = () => $('#photoInput').click();
    if ($('#p_photoDel')) $('#p_photoDel').onclick = () => {
      state.profile.photo = ''; save(); render();
      $('#p_avatar').innerHTML = avatarHtml(); $('#p_photoDel').remove(); $('#p_photo').textContent = 'Add photo';
    };
    $('#p_save').onclick = () => {
      ['name', 'phone', 'dob', 'company', 'email'].forEach(k => { state.profile[k] = $('#p_' + k).value.trim(); });
      if (!state.profile.name) state.profile.name = 'Athirah';
      save(); info.close(); render(); toast('Profile saved');
    };
    $('#infoBody').querySelectorAll('[data-set]').forEach(b => b.addEventListener('click', () => {
      const a = b.dataset.set;
      if (a === 'lists' || a === 'help') { info.close(); doAction(a); return; }
      if (a === 'remove-examples') { info.close(); }
      doAction(a);
      if (a === 'backup' && info.open) openSettings();
    }));
  }

  // Shrink the photo so it stays small on the device.
  $('#photoInput').addEventListener('change', e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const size = 320, cv = document.createElement('canvas');
      cv.width = cv.height = size;
      const side = Math.min(img.width, img.height);
      cv.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
      URL.revokeObjectURL(url);
      state.profile.photo = cv.toDataURL('image/jpeg', 0.85);
      save(); render();
      // Update the picture only, so details typed but not yet saved are kept.
      if ($('#p_avatar')) { $('#p_avatar').innerHTML = avatarHtml(); $('#p_photo').textContent = 'Change photo'; }
      toast('Photo updated');
    };
    img.onerror = () => { URL.revokeObjectURL(url); alert('Sorry, that picture could not be opened. Please try a JPG or PNG.'); };
    img.src = url;
  });

  // ---------- Copywriting ----------
  const copyUi = { q: '', cat: '' };
  function renderCopy() {
    const q = copyUi.q.trim().toLowerCase();
    const list = state.copies.filter(t => (!copyUi.cat || t.category === copyUi.cat) &&
      (!q || [t.title, t.text, t.note, t.category].join(' ').toLowerCase().includes(q)))
      .sort((a, b) => (b.fav - a.fav) || (b.updated - a.updated));
    const cats = state.lists.copyCats;
    let html = `<div class="view-head c-pink"><h2>Copywriting</h2><p>Your saved messages and posts. Tap Copy, then paste into WhatsApp, Instagram or Facebook. Use {name} for the customer's name.</p></div>`;
    html += `<div class="toolbar">
      <input type="search" data-cf="q" placeholder="Search templates…" value="${esc(copyUi.q)}" aria-label="Search templates">
      <select data-cf="cat" aria-label="Filter by category"><option value="">All categories</option>${cats.map(c => `<option${c === copyUi.cat ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select>
      <span class="count">${list.length} of ${state.copies.length}</span></div>`;
    if (!list.length) {
      html += `<div class="card empty">${state.copies.length ? 'No templates match.' : 'No templates yet. Tap ＋ New Template to add your first one.'}</div>`;
    } else {
      html += '<div class="copy-grid">' + list.map(t => `<article class="copy-card" data-copy-id="${esc(t.id)}">
        <div class="top"><h3>${esc(t.title)}</h3>
          <button class="star${t.fav ? ' on' : ''}" data-fav aria-label="${t.fav ? 'Unpin' : 'Pin to top'}" title="${t.fav ? 'Unpin' : 'Pin to top'}">★</button></div>
        <div><span class="badge">${esc(t.category || 'Other')}</span>${t.example ? '<span class="badge example">EXAMPLE</span>' : ''}</div>
        <p class="text">${esc(t.text)}</p>
        ${t.note ? `<p class="when">When to use: ${esc(t.note)}</p>` : ''}
        <div class="actions"><button class="btn primary small" data-copy>Copy</button><button class="btn small" data-edit>Edit</button></div>
      </article>`).join('') + '</div>';
    }
    main.innerHTML = html;
  }

  main.addEventListener('input', e => {
    const el = e.target.closest('[data-cf]');
    if (!el) return;
    copyUi[el.dataset.cf] = el.value;
    const pos = el.selectionStart;
    renderCopy();
    const again = main.querySelector(`[data-cf="${el.dataset.cf}"]`);
    if (again && el.type === 'search') { again.focus(); try { again.setSelectionRange(pos, pos); } catch (_) { /* ignore */ } }
  });
  main.addEventListener('click', e => {
    const card = e.target.closest('[data-copy-id]');
    if (!card) return;
    const t = state.copies.find(x => x.id === card.dataset.copyId);
    if (!t) return;
    if (e.target.closest('[data-fav]')) { t.fav = !t.fav; save(); renderCopy(); return; }
    if (e.target.closest('[data-edit]')) { openCopyEditor(t); return; }
    if (e.target.closest('[data-copy]')) {
      if (t.text.includes('{name}')) openNamePicker(t); else copyText(t.text);
    }
  });

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
    } catch (_) {
      const ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } catch (__) { /* ignore */ }
      ta.remove();
    }
    toast('Copied! Paste it into your chat or post.');
  }

  function openNamePicker(t) {
    $('#infoTitle').textContent = 'Who is it for?';
    $('#infoBody').innerHTML = `<div class="field"><label for="np_name">Customer name</label>
        <input id="np_name" type="text" list="customerList" autocomplete="off" placeholder="Type or pick a name"></div>
      <p class="privacy">Only the first name is used, e.g. “Hi Aisyah”. Leave blank to keep {name} in the text.</p>
      <p style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px">
        <button class="btn primary" id="np_copy">Copy message</button></p>`;
    info.showModal();
    setTimeout(() => $('#np_name').focus(), 50);
    const go = () => {
      const full = $('#np_name').value.trim().replace(/^Example:\s*/i, '');
      const first = full.split(/\s+/)[0];
      copyText(first ? t.text.split('{name}').join(first) : t.text);
      info.close();
    };
    $('#np_copy').onclick = go;
    $('#np_name').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); go(); } };
  }

  function openCopyEditor(t) {
    const isNew = !t;
    const cur = t || { title: '', category: state.lists.copyCats[0] || '', text: '', note: '' };
    const cats = state.lists.copyCats.includes(cur.category) || !cur.category ? state.lists.copyCats : state.lists.copyCats.concat(cur.category);
    $('#infoTitle').textContent = isNew ? 'New template' : 'Edit template';
    $('#infoBody').innerHTML = `<div class="fields" style="padding:0">
        <div class="field full"><label for="ce_title">Title *</label><input id="ce_title" type="text" value="${esc(cur.title)}" autocomplete="off" placeholder="e.g. Follow-up after quotation"></div>
        <div class="field full"><label for="ce_cat">Category</label><select id="ce_cat">${cats.map(c => `<option${c === cur.category ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select></div>
        <div class="field full"><label for="ce_text">Message / caption *</label><textarea id="ce_text" rows="7">${esc(cur.text)}</textarea>
          <span class="help">Type {name} where the customer's name should go.</span></div>
        <div class="field full"><label for="ce_note">When to use (optional)</label><input id="ce_note" type="text" value="${esc(cur.note)}" autocomplete="off"></div>
      </div>
      <p style="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap">
        ${isNew ? '' : '<button class="btn danger ghost" id="ce_del">Delete</button>'}
        <span style="flex:1"></span>
        <button class="btn primary" id="ce_save">Save</button></p>`;
    info.showModal();
    $('#ce_save').onclick = () => {
      const title = $('#ce_title').value.trim(), text = $('#ce_text').value.trim();
      if (!title || !text) { toast('Please add a title and the message'); return; }
      const data = { title, text, category: $('#ce_cat').value, note: $('#ce_note').value.trim(), updated: Date.now() };
      if (isNew) state.copies.push(Object.assign({ id: 'T-' + (++state.copySeq), fav: false, example: false }, data));
      else Object.assign(t, data);
      save(); info.close(); if (currentTab === 'copy') renderCopy(); toast('Template saved');
    };
    if ($('#ce_del')) $('#ce_del').onclick = () => {
      if (!confirm(`Delete the template “${t.title}”?`)) return;
      state.copies = state.copies.filter(x => x.id !== t.id);
      save(); info.close(); renderCopy(); toast('Template deleted');
    };
  }

  // ---------- Misc ----------
  function updateCustomerList() {
    let dl = $('#customerList');
    if (!dl) { dl = document.createElement('datalist'); dl.id = 'customerList'; document.body.appendChild(dl); }
    const names = Array.from(new Set(state.cases.map(c => c.customer).filter(Boolean))).sort();
    dl.innerHTML = names.map(n => `<option value="${esc(n)}">`).join('');
  }

  let toastTimer;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
  }

  let deferredInstall = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; if (currentTab === 'dashboard') render(); });

  // Keep "today" correct if the app stays open past midnight or is reopened from the home screen.
  let lastDay = todayStr();
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && todayStr() !== lastDay) { lastDay = todayStr(); render(); }
  });
  // Pick up changes made in another tab.
  window.addEventListener('storage', e => { if (e.key === STORE_KEY) { state = load(); render(); } });

  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  window.addEventListener('hashchange', () => {
    const r = resolveTab(location.hash.replace('#', ''));
    if (r && (r[0] !== currentTab || (r[1] && r[1] !== casesSub))) { currentTab = r[0]; if (r[1]) casesSub = r[1]; render(); }
  });

  const initial = resolveTab(location.hash.replace('#', ''));
  if (initial) { currentTab = initial[0]; if (initial[1]) casesSub = initial[1]; }
  render();
})();
