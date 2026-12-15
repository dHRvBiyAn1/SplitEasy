// Shared by the three v2 previews: sample ledger, derived balances, four languages and the
// accessible behaviours (menus, dialogs, routing, command search, toasts). Nothing is sent anywhere.
(() => {
  'use strict';

  // ---------- sample ledger (minor units, explicit currency) ----------
  const people = {
    me: { name: 'Maya Rao', hue: 162 },
    sofia: { name: 'Sofia Alves', hue: 24 },
    dan: { name: 'Dan Okafor', hue: 210 },
    lena: { name: 'Lena Fischer', hue: 340 },
    arjun: { name: 'Arjun Mehta', hue: 48 },
    kenji: { name: 'Kenji Sato', hue: 120 },
  };
  const groups = [
    { id: 'lisbon', name: 'Lisbon trip', type: 'trip', currency: 'EUR', members: ['me', 'sofia', 'dan', 'lena'] },
    { id: 'flat', name: 'Flat 4B', type: 'home', currency: 'INR', members: ['me', 'arjun', 'kenji'] },
    { id: 'friday', name: 'Friday dinners', type: 'dining', currency: 'USD', members: ['me', 'dan', 'sofia', 'arjun', 'kenji'] },
    { id: 'thirty', name: "Lena's 30th", type: 'event', currency: 'EUR', members: ['me', 'lena', 'sofia'] },
  ];
  const all = (g) => groups.find((x) => x.id === g).members;
  const expenses = [
    { id: 'e1', g: 'lisbon', desc: 'Alfama apartment, 4 nights', cat: 'home', amt: 64000, by: 'me', date: '2026-11-08', among: all('lisbon') },
    { id: 'e2', g: 'lisbon', desc: 'Pastéis de Belém', cat: 'food', amt: 1840, by: 'sofia', date: '2026-11-09', among: all('lisbon') },
    { id: 'e3', g: 'lisbon', desc: 'Train to Sintra', cat: 'transport', amt: 3960, by: 'dan', date: '2026-11-10', among: all('lisbon') },
    { id: 'e4', g: 'lisbon', desc: 'Dinner at Taberna da Rua', cat: 'food', amt: 15620, by: 'lena', date: '2026-11-11', among: all('lisbon') },
    { id: 'e5', g: 'lisbon', desc: 'Tram 28 tickets', cat: 'transport', amt: 1200, by: 'me', date: '2026-11-11', among: ['me', 'sofia', 'dan'] },
    { id: 'e6', g: 'thirty', desc: 'Cake and candles', cat: 'food', amt: 4500, by: 'me', date: '2026-11-21', among: ['me', 'sofia'] },
    { id: 'e7', g: 'thirty', desc: 'Rooftop booking', cat: 'fun', amt: 24000, by: 'sofia', date: '2026-11-24', among: ['me', 'sofia'] },
    { id: 'e8', g: 'flat', desc: 'November rent', cat: 'home', amt: 4500000, by: 'arjun', date: '2026-11-01', among: all('flat'), recurring: true },
    { id: 'e9', g: 'flat', desc: 'Electricity bill', cat: 'utilities', amt: 342000, by: 'me', date: '2026-11-14', among: all('flat') },
    { id: 'e10', g: 'flat', desc: 'Groceries', cat: 'food', amt: 286500, by: 'kenji', date: '2026-11-19', among: all('flat') },
    { id: 'e11', g: 'flat', desc: 'Wi-Fi', cat: 'utilities', amt: 99900, by: 'me', date: '2026-11-20', among: all('flat'), recurring: true },
    { id: 'e12', g: 'friday', desc: 'Ramen Hood', cat: 'food', amt: 14250, by: 'dan', date: '2026-11-13', among: all('friday') },
    { id: 'e13', g: 'friday', desc: 'Tacos El Gordo', cat: 'food', amt: 9875, by: 'me', date: '2026-11-20', among: all('friday') },
    { id: 'e14', g: 'friday', desc: 'Wine for the table', cat: 'food', amt: 6400, by: 'kenji', date: '2026-11-20', among: ['me', 'dan', 'sofia', 'arjun'] },
  ];
  const payments = [
    { id: 'p1', g: 'lisbon', from: 'dan', to: 'me', amt: 8000, date: '2026-11-15', method: 'bank' },
    { id: 'p2', g: 'flat', from: 'me', to: 'arjun', amt: 1500000, date: '2026-11-02', method: 'online' },
  ];
  const notifications = [
    { id: 'n1', kind: 'expense', actor: 'sofia', what: 'Rooftop booking', g: 'thirty', date: '2026-11-24', read: false },
    { id: 'n2', kind: 'reminder', actor: 'arjun', g: 'flat', date: '2026-11-25', read: false },
    { id: 'n3', kind: 'payment', actor: 'dan', amt: 8000, cur: 'EUR', date: '2026-11-15', read: true },
    { id: 'n4', kind: 'comment', actor: 'kenji', what: 'Groceries', g: 'flat', date: '2026-11-19', read: true },
  ];

  // ---------- money maths (same rules as the backend: floor, payer absorbs the remainder) ----------
  function sharesOf(e) {
    if (e.shares) return e.shares;
    const n = e.among.length, base = Math.floor(e.amt / n), out = {};
    e.among.forEach((p) => (out[p] = base));
    const sink = e.among.includes(e.by) ? e.by : [...e.among].sort()[0];
    out[sink] += e.amt - base * n;
    return out;
  }
  function groupNets(gid) {
    const net = {};
    group(gid).members.forEach((m) => (net[m] = 0));
    expenses.filter((e) => e.g === gid).forEach((e) => {
      net[e.by] = (net[e.by] || 0) + e.amt;
      for (const [p, s] of Object.entries(sharesOf(e))) net[p] = (net[p] || 0) - s;
    });
    payments.filter((p) => p.g === gid).forEach((p) => {
      net[p.from] = (net[p.from] || 0) + p.amt;
      net[p.to] = (net[p.to] || 0) - p.amt;
    });
    return net;
  }
  // Greedy max-creditor / max-debtor match, ties by id, like NetSettlementCalculator.
  function transfers(gid) {
    const net = groupNets(gid);
    const cred = Object.entries(net).filter(([, v]) => v > 0).map(([p, v]) => ({ p, v }));
    const debt = Object.entries(net).filter(([, v]) => v < 0).map(([p, v]) => ({ p, v: -v }));
    const out = [];
    const order = (a, b) => b.v - a.v || (a.p < b.p ? -1 : 1);
    while (cred.length && debt.length) {
      cred.sort(order); debt.sort(order);
      const c = cred[0], d = debt[0], amt = Math.min(c.v, d.v);
      out.push({ from: d.p, to: c.p, amt });
      c.v -= amt; d.v -= amt;
      if (!c.v) cred.shift();
      if (!d.v) debt.shift();
    }
    return out;
  }
  const myNet = (gid) => groupNets(gid).me || 0;
  function totals() {
    const t = {};
    groups.forEach((g) => {
      const n = myNet(g.id), row = (t[g.currency] ||= { currency: g.currency, owed: 0, owe: 0 });
      if (n > 0) row.owed += n; else row.owe -= n;
    });
    return Object.values(t);
  }
  // Per person, per currency: positive means they owe me.
  function peopleBalances() {
    const out = {};
    groups.forEach((g) => transfers(g.id).forEach((t) => {
      if (t.from !== 'me' && t.to !== 'me') return;
      const other = t.from === 'me' ? t.to : t.from;
      const row = (out[other] ||= {});
      row[g.currency] = (row[g.currency] || 0) + (t.to === 'me' ? t.amt : -t.amt);
    }));
    return Object.entries(out).map(([pid, by]) => ({ pid, by }));
  }
  function activity(limit = 12, gid) {
    const items = [
      ...expenses.map((e) => ({ kind: 'expense', id: e.id, g: e.g, date: e.date, actor: e.by, what: e.desc, amt: e.amt, cur: group(e.g).currency, delta: (e.by === 'me' ? e.amt : 0) - (sharesOf(e).me || 0) })),
      ...payments.map((p) => ({ kind: 'payment', id: p.id, g: p.g, date: p.date, actor: p.from, target: p.to, amt: p.amt, cur: group(p.g).currency, delta: 0 })),
    ].filter((x) => !gid || x.g === gid);
    return items.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.id.localeCompare(a.id))).slice(0, limit);
  }
  // Self-check: every group's balances sum to zero.
  groups.forEach((g) => console.assert(Object.values(groupNets(g.id)).reduce((a, b) => a + b, 0) === 0, 'zero-sum', g.id));

  // Live split preview for the expense form. values: per-person raw input (minor units, basis points or units).
  function splitPreview({ amt, type, among, values = {}, by }) {
    const ids = [...among].sort();
    if (!amt || !ids.length) return { shares: {}, left: amt || 0, ok: false };
    if (type === 'equal') return { shares: sharesOf({ amt, among: ids, by }), left: 0, ok: true };
    if (type === 'exact') {
      const shares = {}; let sum = 0;
      ids.forEach((p) => { shares[p] = values[p] || 0; sum += shares[p]; });
      return { shares, left: amt - sum, ok: sum === amt };
    }
    // percent (basis points) and shares (units): floor, then the payer absorbs the remainder
    const weights = ids.map((p) => values[p] || 0), total = weights.reduce((a, b) => a + b, 0);
    if (type === 'percent' && total !== 10000) return { shares: {}, left: 10000 - total, ok: false, unit: 'bp' };
    if (!total) return { shares: {}, left: amt, ok: false };
    const shares = {}; let sum = 0;
    ids.forEach((p, i) => { shares[p] = Math.floor((amt * weights[i]) / total); sum += shares[p]; });
    const sink = ids.includes(by) && shares[by] !== undefined ? by : ids[0];
    shares[sink] += amt - sum;
    return { shares, left: 0, ok: true };
  }

  function group(id) { return groups.find((g) => g.id === id); }
  function addExpense(e) { e.id = 'e' + (expenses.length + 1) + Date.now(); expenses.push(e); emit('data'); return e; }
  // Edits keep a before/after snapshot (like ledger revisions); deletes are recoverable until reload.
  const deleted = [], TODAY = '2026-11-26';
  const snap = (e) => JSON.parse(JSON.stringify({ desc: e.desc, amt: e.amt, by: e.by, cat: e.cat, among: [...e.among].sort(), shares: e.shares, split: e.split, values: e.values }));
  function updateExpense(id, patch) {
    const e = expenses.find((x) => x.id === id); if (!e) return null;
    const before = snap(e);
    Object.assign(e, patch);
    const after = snap(e);
    if (JSON.stringify(before) === JSON.stringify(after)) return null;
    (e.history ||= []).push({ at: TODAY, actor: 'me', before, after });
    emit('data'); return e;
  }
  function deleteExpense(id) { const i = expenses.findIndex((x) => x.id === id); if (i < 0) return null; const [e] = expenses.splice(i, 1); deleted.push(e); emit('data'); return e; }
  function restoreExpense(id) { const i = deleted.findIndex((x) => x.id === id); if (i < 0) return null; const [e] = deleted.splice(i, 1); expenses.push(e); emit('data'); return e; }
  function addPayment(p) { p.id = 'p' + Date.now(); payments.push(p); emit('data'); return p; }

  // ---------- languages ----------
  const LOCALES = { en: 'English', hi: 'हिन्दी', es: 'Español', fr: 'Français' };
  const INTL = { en: 'en-US', hi: 'hi-IN', es: 'es-ES', fr: 'fr-FR' };
  const STR = {
    en: {
      'nav.overview': 'Overview', 'nav.groups': 'Groups', 'nav.friends': 'Friends', 'nav.activity': 'Activity', 'nav.profile': 'Profile',
      'nav.add': 'Add expense', 'nav.search': 'Search or jump to', 'nav.notifications': 'Notifications', 'nav.main': 'Main',
      'lang.label': 'Language', 'theme.label': 'Theme', 'theme.light': 'Light', 'theme.dark': 'Dark', 'theme.system': 'System',
      'theme.toDark': 'Switch to dark mode', 'theme.toLight': 'Switch to light mode',
      'dash.hello': 'Evening, {name}', 'dash.owed': 'You are owed', 'dash.owe': 'You owe', 'dash.groups': 'Groups', 'dash.people': 'People',
      'dash.activity': 'Recent activity', 'dash.allSquare': 'All square', 'dash.youreOwed': 'owes you', 'dash.youOwe': 'you owe',
      'dash.summary': 'Across {n} groups in {c} currencies', 'dash.seeAll': 'See all activity', 'dash.newGroup': 'New group',
      'group.members': '{n} members', 'group.expenses': 'Expenses', 'group.balances': 'Balances', 'group.payments': 'Payments',
      'group.settle': 'Settle up', 'group.suggested': 'Suggested payments', 'group.owes': '{a} owes {b}', 'group.youLent': 'you lent {x}',
      'group.youBorrowed': 'you borrowed {x}', 'group.notInvolved': 'not involved', 'group.paid': '{a} paid {x}', 'group.more': 'More options',
      'group.rename': 'Rename group', 'group.export': 'Export as CSV', 'group.recurring': 'Recurring expenses', 'group.archive': 'Archive group',
      'group.spent': 'Total spent', 'group.yourNet': 'Your balance', 'group.recurringTag': 'Monthly', 'group.noPayments': 'No payments yet. Record one when someone pays back.',
      'group.remind': 'Remind', 'group.reminded': 'Reminder sent to {name}', 'group.comments': '{n} comments', 'group.addComment': 'Add a comment',
      'group.shares': 'Who owes what', 'bal.gets': 'Gets back', 'bal.owes': 'Owes', 'dash.upNext': 'Up next', 'pal.title': 'Palette',
      'type.trip': 'Trip', 'type.home': 'Home', 'type.dining': 'Dining', 'type.event': 'Event', 'type.other': 'Other',
      'cat.food': 'Food', 'cat.transport': 'Transport', 'cat.home': 'Home', 'cat.utilities': 'Utilities', 'cat.fun': 'Fun', 'cat.other': 'Other',
      'exp.new': 'New expense', 'exp.desc': 'Description', 'exp.descHint': 'Dinner, rent, tickets…', 'exp.amount': 'Amount', 'exp.group': 'Group',
      'exp.paidBy': 'Paid by', 'exp.date': 'Date', 'exp.category': 'Category', 'exp.split': 'Split', 'split.equal': 'Equally', 'split.exact': 'Exact',
      'split.percent': 'Percent', 'split.shares': 'Shares', 'exp.left': '{x} left to assign', 'exp.over': '{x} too much', 'exp.adds': 'Adds up',
      'exp.pctLeft': '{x}% left to assign', 'exp.save': 'Save expense', 'exp.saved': 'Expense saved', 'exp.cancel': 'Cancel', 'exp.receipt': 'Attach receipt',
      'exp.edit': 'Edit expense', 'exp.saveChanges': 'Save changes', 'exp.updated': 'Changes saved', 'exp.noChange': 'Nothing changed', 'exp.delete': 'Delete', 'exp.deleted': '{w} was deleted', 'exp.deletedToast': 'Expense deleted', 'exp.undo': 'Undo', 'exp.restored': 'Expense restored', 'exp.edited': 'edited', 'exp.editNote': '{a} edited {w}', 'exp.changed': '{d} · {a}', 'exp.groupFixed': 'An expense stays in its group.',
      'exp.needDesc': 'Add a description so everyone knows what this was.', 'exp.needAmount': 'Enter an amount above zero.',
      'exp.multi': 'More than one person paid', 'exp.each': '{x} each',
      'pay.title': 'Record a payment', 'pay.from': 'From', 'pay.to': 'To', 'pay.amount': 'Amount', 'pay.method': 'Method', 'pay.note': 'Note',
      'pay.cash': 'Cash', 'pay.bank': 'Bank transfer', 'pay.card': 'Card', 'pay.online': 'Online', 'pay.other': 'Other',
      'pay.record': 'Record payment', 'pay.recorded': 'Payment recorded', 'pay.paid': 'Paid', 'pay.choose': 'Choose who paid whom',
      'notif.title': 'Notifications', 'notif.markAll': 'Mark all read', 'notif.expense': '{a} added “{w}” in {g}', 'notif.reminder': '{a} reminded you about {g}',
      'notif.payment': '{a} paid you {x}', 'notif.comment': '{a} commented on “{w}”', 'notif.empty': 'You are all caught up.',
      'act.expense': '{a} added “{w}”', 'act.payment': '{a} paid {b}', 'act.in': 'in {g}',
      'friends.title': 'Friends', 'friends.shared': 'Shared groups', 'friends.personal': 'Just between you two', 'friends.settleAll': 'Settle everything',
      'prof.title': 'Profile', 'prof.appearance': 'Appearance', 'prof.language': 'Language', 'prof.currency': 'Default currency',
      'prof.notify': 'Notify me about', 'prof.nExpenses': 'New and changed expenses', 'prof.nPayments': 'Payments and reminders', 'prof.nGroups': 'Group changes',
      'prof.devices': 'Signed-in devices', 'prof.export': 'Download my data', 'prof.signOut': 'Sign out', 'prof.motion': 'Reduce motion',
      'prof.thisDevice': 'This device', 'prof.since': 'Member since {d}',
      'auth.title': 'Split costs with the people you live, travel and eat with.', 'auth.email': 'Email', 'auth.password': 'Password',
      'auth.signIn': 'Sign in', 'auth.create': 'Create an account', 'auth.forgot': 'Forgot password?',
      'cmd.placeholder': 'Search groups, people or actions…', 'cmd.none': 'Nothing matches “{q}”', 'cmd.go': 'Go to', 'cmd.do': 'Actions',
      'cmd.hint': 'Search', 'cmd.toggleTheme': 'Switch theme',
      'common.close': 'Close', 'common.back': 'Back', 'common.undo': 'Undo', 'common.today': 'Today', 'common.yesterday': 'Yesterday',
      'common.you': 'You', 'common.and': '{a} and {b}', 'common.view': 'Open {x}', 'common.pause': 'Pause animation', 'common.play': 'Play animation',
      'common.skip': 'Skip to content',
    },
    hi: {
      'nav.overview': 'सारांश', 'nav.groups': 'समूह', 'nav.friends': 'दोस्त', 'nav.activity': 'गतिविधि', 'nav.profile': 'प्रोफ़ाइल',
      'nav.add': 'ख़र्च जोड़ें', 'nav.search': 'खोजें या जाएँ', 'nav.notifications': 'सूचनाएँ', 'nav.main': 'मुख्य',
      'lang.label': 'भाषा', 'theme.label': 'थीम', 'theme.light': 'हल्की', 'theme.dark': 'गहरी', 'theme.system': 'सिस्टम',
      'theme.toDark': 'गहरी थीम पर जाएँ', 'theme.toLight': 'हल्की थीम पर जाएँ',
      'dash.hello': 'नमस्ते, {name}', 'dash.owed': 'आपको मिलने हैं', 'dash.owe': 'आपको देने हैं', 'dash.groups': 'समूह', 'dash.people': 'लोग',
      'dash.activity': 'हाल की गतिविधि', 'dash.allSquare': 'सब बराबर', 'dash.youreOwed': 'आपको देंगे', 'dash.youOwe': 'आपको देना है',
      'dash.summary': '{n} समूहों में, {c} मुद्राओं में', 'dash.seeAll': 'पूरी गतिविधि देखें', 'dash.newGroup': 'नया समूह',
      'group.members': '{n} सदस्य', 'group.expenses': 'ख़र्च', 'group.balances': 'हिसाब', 'group.payments': 'भुगतान',
      'group.settle': 'हिसाब चुकाएँ', 'group.suggested': 'सुझाए गए भुगतान', 'group.owes': '{a} को {b} को देना है', 'group.youLent': 'आपने {x} उधार दिए',
      'group.youBorrowed': 'आपने {x} उधार लिए', 'group.notInvolved': 'शामिल नहीं', 'group.paid': '{a} ने {x} दिए', 'group.more': 'और विकल्प',
      'group.rename': 'समूह का नाम बदलें', 'group.export': 'CSV के रूप में निर्यात करें', 'group.recurring': 'दोहराए जाने वाले ख़र्च', 'group.archive': 'समूह संग्रहित करें',
      'group.spent': 'कुल ख़र्च', 'group.yourNet': 'आपका हिसाब', 'group.recurringTag': 'मासिक', 'group.noPayments': 'अभी कोई भुगतान नहीं। जब कोई पैसे लौटाए तो दर्ज करें।',
      'group.remind': 'याद दिलाएँ', 'group.reminded': '{name} को याद दिलाया गया', 'group.comments': '{n} टिप्पणियाँ', 'group.addComment': 'टिप्पणी जोड़ें',
      'group.shares': 'किसका कितना', 'bal.gets': 'लेना है', 'bal.owes': 'देना है', 'dash.upNext': 'आगे करना है', 'pal.title': 'रंग',
      'type.trip': 'यात्रा', 'type.home': 'घर', 'type.dining': 'खाना', 'type.event': 'आयोजन', 'type.other': 'अन्य',
      'cat.food': 'खाना', 'cat.transport': 'यातायात', 'cat.home': 'घर', 'cat.utilities': 'बिल', 'cat.fun': 'मनोरंजन', 'cat.other': 'अन्य',
      'exp.new': 'नया ख़र्च', 'exp.desc': 'विवरण', 'exp.descHint': 'खाना, किराया, टिकट…', 'exp.amount': 'राशि', 'exp.group': 'समूह',
      'exp.paidBy': 'किसने दिए', 'exp.date': 'तारीख़', 'exp.category': 'श्रेणी', 'exp.split': 'बँटवारा', 'split.equal': 'बराबर', 'split.exact': 'सटीक',
      'split.percent': 'प्रतिशत', 'split.shares': 'हिस्से', 'exp.left': '{x} बाँटना बाक़ी', 'exp.over': '{x} ज़्यादा', 'exp.adds': 'हिसाब ठीक है',
      'exp.pctLeft': '{x}% बाँटना बाक़ी', 'exp.save': 'ख़र्च सहेजें', 'exp.saved': 'ख़र्च सहेजा गया', 'exp.cancel': 'रद्द करें', 'exp.receipt': 'रसीद जोड़ें',
      'exp.edit': 'ख़र्च बदलें', 'exp.saveChanges': 'बदलाव सहेजें', 'exp.updated': 'बदलाव सहेजे गए', 'exp.noChange': 'कुछ नहीं बदला', 'exp.delete': 'हटाएँ', 'exp.deleted': '{w} हटाया गया', 'exp.deletedToast': 'ख़र्च हटाया गया', 'exp.undo': 'वापस लें', 'exp.restored': 'ख़र्च वापस आया', 'exp.edited': 'बदला गया', 'exp.editNote': '{a} ने {w} बदला', 'exp.changed': '{d} · {a}', 'exp.groupFixed': 'ख़र्च अपने समूह में ही रहता है।',
      'exp.needDesc': 'विवरण लिखें ताकि सबको पता रहे यह किस चीज़ का था।', 'exp.needAmount': 'शून्य से ज़्यादा राशि लिखें।',
      'exp.multi': 'एक से ज़्यादा लोगों ने दिए', 'exp.each': 'हर व्यक्ति {x}',
      'pay.title': 'भुगतान दर्ज करें', 'pay.from': 'किसने', 'pay.to': 'किसे', 'pay.amount': 'राशि', 'pay.method': 'तरीका', 'pay.note': 'नोट',
      'pay.cash': 'नकद', 'pay.bank': 'बैंक ट्रांसफ़र', 'pay.card': 'कार्ड', 'pay.online': 'ऑनलाइन', 'pay.other': 'अन्य',
      'pay.record': 'भुगतान दर्ज करें', 'pay.recorded': 'भुगतान दर्ज हुआ', 'pay.paid': 'चुकाया', 'pay.choose': 'चुनें किसने किसे दिए',
      'notif.title': 'सूचनाएँ', 'notif.markAll': 'सब पढ़ा हुआ करें', 'notif.expense': '{a} ने {g} में “{w}” जोड़ा', 'notif.reminder': '{a} ने {g} के बारे में याद दिलाया',
      'notif.payment': '{a} ने आपको {x} दिए', 'notif.comment': '{a} ने “{w}” पर टिप्पणी की', 'notif.empty': 'कोई नई सूचना नहीं।',
      'act.expense': '{a} ने “{w}” जोड़ा', 'act.payment': '{a} ने {b} को दिए', 'act.in': '{g} में',
      'friends.title': 'दोस्त', 'friends.shared': 'साझा समूह', 'friends.personal': 'सिर्फ़ आप दोनों के बीच', 'friends.settleAll': 'सारा हिसाब चुकाएँ',
      'prof.title': 'प्रोफ़ाइल', 'prof.appearance': 'रूप', 'prof.language': 'भाषा', 'prof.currency': 'डिफ़ॉल्ट मुद्रा',
      'prof.notify': 'मुझे इनकी सूचना दें', 'prof.nExpenses': 'नए और बदले हुए ख़र्च', 'prof.nPayments': 'भुगतान और रिमाइंडर', 'prof.nGroups': 'समूह में बदलाव',
      'prof.devices': 'साइन-इन डिवाइस', 'prof.export': 'मेरा डेटा डाउनलोड करें', 'prof.signOut': 'साइन आउट', 'prof.motion': 'एनिमेशन कम करें',
      'prof.thisDevice': 'यह डिवाइस', 'prof.since': '{d} से सदस्य',
      'auth.title': 'जिनके साथ रहते, घूमते और खाते हैं, उनके साथ ख़र्च बाँटें।', 'auth.email': 'ईमेल', 'auth.password': 'पासवर्ड',
      'auth.signIn': 'साइन इन', 'auth.create': 'खाता बनाएँ', 'auth.forgot': 'पासवर्ड भूल गए?',
      'cmd.placeholder': 'समूह, लोग या काम खोजें…', 'cmd.none': '“{q}” से कुछ नहीं मिला', 'cmd.go': 'यहाँ जाएँ', 'cmd.do': 'काम',
      'cmd.hint': 'खोजें', 'cmd.toggleTheme': 'थीम बदलें',
      'common.close': 'बंद करें', 'common.back': 'वापस', 'common.undo': 'पूर्ववत करें', 'common.today': 'आज', 'common.yesterday': 'कल',
      'common.you': 'आप', 'common.and': '{a} और {b}', 'common.view': '{x} खोलें', 'common.pause': 'एनिमेशन रोकें', 'common.play': 'एनिमेशन चलाएँ',
      'common.skip': 'सामग्री पर जाएँ',
    },
    es: {
      'nav.overview': 'Resumen', 'nav.groups': 'Grupos', 'nav.friends': 'Amigos', 'nav.activity': 'Actividad', 'nav.profile': 'Perfil',
      'nav.add': 'Añadir gasto', 'nav.search': 'Buscar o ir a', 'nav.notifications': 'Notificaciones', 'nav.main': 'Principal',
      'lang.label': 'Idioma', 'theme.label': 'Tema', 'theme.light': 'Claro', 'theme.dark': 'Oscuro', 'theme.system': 'Sistema',
      'theme.toDark': 'Cambiar a modo oscuro', 'theme.toLight': 'Cambiar a modo claro',
      'dash.hello': 'Buenas tardes, {name}', 'dash.owed': 'Te deben', 'dash.owe': 'Debes', 'dash.groups': 'Grupos', 'dash.people': 'Personas',
      'dash.activity': 'Actividad reciente', 'dash.allSquare': 'Todo saldado', 'dash.youreOwed': 'te debe', 'dash.youOwe': 'le debes',
      'dash.summary': 'En {n} grupos y {c} monedas', 'dash.seeAll': 'Ver toda la actividad', 'dash.newGroup': 'Nuevo grupo',
      'group.members': '{n} miembros', 'group.expenses': 'Gastos', 'group.balances': 'Saldos', 'group.payments': 'Pagos',
      'group.settle': 'Saldar cuentas', 'group.suggested': 'Pagos sugeridos', 'group.owes': '{a} debe a {b}', 'group.youLent': 'prestaste {x}',
      'group.youBorrowed': 'te prestaron {x}', 'group.notInvolved': 'no participas', 'group.paid': '{a} pagó {x}', 'group.more': 'Más opciones',
      'group.rename': 'Renombrar grupo', 'group.export': 'Exportar como CSV', 'group.recurring': 'Gastos recurrentes', 'group.archive': 'Archivar grupo',
      'group.spent': 'Gasto total', 'group.yourNet': 'Tu saldo', 'group.recurringTag': 'Mensual', 'group.noPayments': 'Aún no hay pagos. Registra uno cuando alguien devuelva dinero.',
      'group.remind': 'Recordar', 'group.reminded': 'Recordatorio enviado a {name}', 'group.comments': '{n} comentarios', 'group.addComment': 'Añadir un comentario',
      'group.shares': 'Quién debe qué', 'bal.gets': 'Recibe', 'bal.owes': 'Debe', 'dash.upNext': 'Pendiente', 'pal.title': 'Paleta',
      'type.trip': 'Viaje', 'type.home': 'Casa', 'type.dining': 'Comidas', 'type.event': 'Evento', 'type.other': 'Otro',
      'cat.food': 'Comida', 'cat.transport': 'Transporte', 'cat.home': 'Casa', 'cat.utilities': 'Suministros', 'cat.fun': 'Ocio', 'cat.other': 'Otro',
      'exp.new': 'Nuevo gasto', 'exp.desc': 'Descripción', 'exp.descHint': 'Cena, alquiler, entradas…', 'exp.amount': 'Importe', 'exp.group': 'Grupo',
      'exp.paidBy': 'Pagado por', 'exp.date': 'Fecha', 'exp.category': 'Categoría', 'exp.split': 'Reparto', 'split.equal': 'A partes iguales', 'split.exact': 'Exacto',
      'split.percent': 'Porcentaje', 'split.shares': 'Partes', 'exp.left': 'Faltan {x} por asignar', 'exp.over': '{x} de más', 'exp.adds': 'Cuadra',
      'exp.pctLeft': 'Falta {x}% por asignar', 'exp.save': 'Guardar gasto', 'exp.saved': 'Gasto guardado', 'exp.cancel': 'Cancelar', 'exp.receipt': 'Adjuntar recibo',
      'exp.edit': 'Editar gasto', 'exp.saveChanges': 'Guardar cambios', 'exp.updated': 'Cambios guardados', 'exp.noChange': 'No hay cambios', 'exp.delete': 'Eliminar', 'exp.deleted': '{w} se eliminó', 'exp.deletedToast': 'Gasto eliminado', 'exp.undo': 'Deshacer', 'exp.restored': 'Gasto restaurado', 'exp.edited': 'editado', 'exp.editNote': '{a} editó {w}', 'exp.changed': '{d} · {a}', 'exp.groupFixed': 'Un gasto se queda en su grupo.',
      'exp.needDesc': 'Añade una descripción para que todos sepan qué fue.', 'exp.needAmount': 'Introduce un importe mayor que cero.',
      'exp.multi': 'Pagó más de una persona', 'exp.each': '{x} cada uno',
      'pay.title': 'Registrar un pago', 'pay.from': 'De', 'pay.to': 'Para', 'pay.amount': 'Importe', 'pay.method': 'Método', 'pay.note': 'Nota',
      'pay.cash': 'Efectivo', 'pay.bank': 'Transferencia', 'pay.card': 'Tarjeta', 'pay.online': 'En línea', 'pay.other': 'Otro',
      'pay.record': 'Registrar pago', 'pay.recorded': 'Pago registrado', 'pay.paid': 'Pagado', 'pay.choose': 'Elige quién pagó a quién',
      'notif.title': 'Notificaciones', 'notif.markAll': 'Marcar todo como leído', 'notif.expense': '{a} añadió «{w}» en {g}', 'notif.reminder': '{a} te recordó {g}',
      'notif.payment': '{a} te pagó {x}', 'notif.comment': '{a} comentó en «{w}»', 'notif.empty': 'Estás al día.',
      'act.expense': '{a} añadió «{w}»', 'act.payment': '{a} pagó a {b}', 'act.in': 'en {g}',
      'friends.title': 'Amigos', 'friends.shared': 'Grupos en común', 'friends.personal': 'Solo entre vosotros', 'friends.settleAll': 'Saldar todo',
      'prof.title': 'Perfil', 'prof.appearance': 'Apariencia', 'prof.language': 'Idioma', 'prof.currency': 'Moneda predeterminada',
      'prof.notify': 'Avísame de', 'prof.nExpenses': 'Gastos nuevos y modificados', 'prof.nPayments': 'Pagos y recordatorios', 'prof.nGroups': 'Cambios en grupos',
      'prof.devices': 'Dispositivos conectados', 'prof.export': 'Descargar mis datos', 'prof.signOut': 'Cerrar sesión', 'prof.motion': 'Reducir movimiento',
      'prof.thisDevice': 'Este dispositivo', 'prof.since': 'Miembro desde {d}',
      'auth.title': 'Reparte gastos con quienes vives, viajas y comes.', 'auth.email': 'Correo', 'auth.password': 'Contraseña',
      'auth.signIn': 'Iniciar sesión', 'auth.create': 'Crear una cuenta', 'auth.forgot': '¿Olvidaste la contraseña?',
      'cmd.placeholder': 'Busca grupos, personas o acciones…', 'cmd.none': 'Nada coincide con «{q}»', 'cmd.go': 'Ir a', 'cmd.do': 'Acciones',
      'cmd.hint': 'Buscar', 'cmd.toggleTheme': 'Cambiar tema',
      'common.close': 'Cerrar', 'common.back': 'Volver', 'common.undo': 'Deshacer', 'common.today': 'Hoy', 'common.yesterday': 'Ayer',
      'common.you': 'Tú', 'common.and': '{a} y {b}', 'common.view': 'Abrir {x}', 'common.pause': 'Pausar animación', 'common.play': 'Reproducir animación',
      'common.skip': 'Saltar al contenido',
    },
    fr: {
      'nav.overview': 'Aperçu', 'nav.groups': 'Groupes', 'nav.friends': 'Amis', 'nav.activity': 'Activité', 'nav.profile': 'Profil',
      'nav.add': 'Ajouter une dépense', 'nav.search': 'Rechercher ou aller à', 'nav.notifications': 'Notifications', 'nav.main': 'Principale',
      'lang.label': 'Langue', 'theme.label': 'Thème', 'theme.light': 'Clair', 'theme.dark': 'Sombre', 'theme.system': 'Système',
      'theme.toDark': 'Passer en mode sombre', 'theme.toLight': 'Passer en mode clair',
      'dash.hello': 'Bonsoir, {name}', 'dash.owed': 'On vous doit', 'dash.owe': 'Vous devez', 'dash.groups': 'Groupes', 'dash.people': 'Personnes',
      'dash.activity': 'Activité récente', 'dash.allSquare': 'Tout est réglé', 'dash.youreOwed': 'vous doit', 'dash.youOwe': 'vous lui devez',
      'dash.summary': 'Sur {n} groupes et {c} devises', 'dash.seeAll': 'Voir toute l’activité', 'dash.newGroup': 'Nouveau groupe',
      'group.members': '{n} membres', 'group.expenses': 'Dépenses', 'group.balances': 'Soldes', 'group.payments': 'Paiements',
      'group.settle': 'Régler', 'group.suggested': 'Paiements suggérés', 'group.owes': '{a} doit à {b}', 'group.youLent': 'vous avez prêté {x}',
      'group.youBorrowed': 'vous avez emprunté {x}', 'group.notInvolved': 'non concerné', 'group.paid': '{a} a payé {x}', 'group.more': 'Plus d’options',
      'group.rename': 'Renommer le groupe', 'group.export': 'Exporter en CSV', 'group.recurring': 'Dépenses récurrentes', 'group.archive': 'Archiver le groupe',
      'group.spent': 'Total dépensé', 'group.yourNet': 'Votre solde', 'group.recurringTag': 'Mensuel', 'group.noPayments': 'Aucun paiement. Enregistrez-en un quand quelqu’un rembourse.',
      'group.remind': 'Relancer', 'group.reminded': 'Rappel envoyé à {name}', 'group.comments': '{n} commentaires', 'group.addComment': 'Ajouter un commentaire',
      'group.shares': 'Qui doit quoi', 'bal.gets': 'Récupère', 'bal.owes': 'Doit', 'dash.upNext': 'À faire', 'pal.title': 'Palette',
      'type.trip': 'Voyage', 'type.home': 'Maison', 'type.dining': 'Repas', 'type.event': 'Événement', 'type.other': 'Autre',
      'cat.food': 'Repas', 'cat.transport': 'Transport', 'cat.home': 'Logement', 'cat.utilities': 'Factures', 'cat.fun': 'Loisirs', 'cat.other': 'Autre',
      'exp.new': 'Nouvelle dépense', 'exp.desc': 'Description', 'exp.descHint': 'Dîner, loyer, billets…', 'exp.amount': 'Montant', 'exp.group': 'Groupe',
      'exp.paidBy': 'Payé par', 'exp.date': 'Date', 'exp.category': 'Catégorie', 'exp.split': 'Partage', 'split.equal': 'À parts égales', 'split.exact': 'Exact',
      'split.percent': 'Pourcentage', 'split.shares': 'Parts', 'exp.left': 'Reste {x} à répartir', 'exp.over': '{x} en trop', 'exp.adds': 'Le compte est bon',
      'exp.pctLeft': 'Reste {x} % à répartir', 'exp.save': 'Enregistrer la dépense', 'exp.saved': 'Dépense enregistrée', 'exp.cancel': 'Annuler', 'exp.receipt': 'Joindre un reçu',
      'exp.edit': 'Modifier la dépense', 'exp.saveChanges': 'Enregistrer', 'exp.updated': 'Modifications enregistrées', 'exp.noChange': 'Aucun changement', 'exp.delete': 'Supprimer', 'exp.deleted': '{w} a été supprimé', 'exp.deletedToast': 'Dépense supprimée', 'exp.undo': 'Annuler', 'exp.restored': 'Dépense restaurée', 'exp.edited': 'modifié', 'exp.editNote': '{a} a modifié {w}', 'exp.changed': '{d} · {a}', 'exp.groupFixed': 'Une dépense reste dans son groupe.',
      'exp.needDesc': 'Ajoutez une description pour que chacun sache de quoi il s’agit.', 'exp.needAmount': 'Saisissez un montant supérieur à zéro.',
      'exp.multi': 'Plusieurs personnes ont payé', 'exp.each': '{x} chacun',
      'pay.title': 'Enregistrer un paiement', 'pay.from': 'De', 'pay.to': 'À', 'pay.amount': 'Montant', 'pay.method': 'Moyen', 'pay.note': 'Note',
      'pay.cash': 'Espèces', 'pay.bank': 'Virement', 'pay.card': 'Carte', 'pay.online': 'En ligne', 'pay.other': 'Autre',
      'pay.record': 'Enregistrer le paiement', 'pay.recorded': 'Paiement enregistré', 'pay.paid': 'Payé', 'pay.choose': 'Choisissez qui a payé qui',
      'notif.title': 'Notifications', 'notif.markAll': 'Tout marquer comme lu', 'notif.expense': '{a} a ajouté « {w} » dans {g}', 'notif.reminder': '{a} vous a relancé pour {g}',
      'notif.payment': '{a} vous a payé {x}', 'notif.comment': '{a} a commenté « {w} »', 'notif.empty': 'Vous êtes à jour.',
      'act.expense': '{a} a ajouté « {w} »', 'act.payment': '{a} a payé {b}', 'act.in': 'dans {g}',
      'friends.title': 'Amis', 'friends.shared': 'Groupes en commun', 'friends.personal': 'Rien qu’entre vous deux', 'friends.settleAll': 'Tout régler',
      'prof.title': 'Profil', 'prof.appearance': 'Apparence', 'prof.language': 'Langue', 'prof.currency': 'Devise par défaut',
      'prof.notify': 'Me prévenir pour', 'prof.nExpenses': 'Dépenses nouvelles ou modifiées', 'prof.nPayments': 'Paiements et rappels', 'prof.nGroups': 'Changements de groupe',
      'prof.devices': 'Appareils connectés', 'prof.export': 'Télécharger mes données', 'prof.signOut': 'Se déconnecter', 'prof.motion': 'Réduire les animations',
      'prof.thisDevice': 'Cet appareil', 'prof.since': 'Membre depuis {d}',
      'auth.title': 'Partagez les frais avec ceux avec qui vous vivez, voyagez et mangez.', 'auth.email': 'E-mail', 'auth.password': 'Mot de passe',
      'auth.signIn': 'Se connecter', 'auth.create': 'Créer un compte', 'auth.forgot': 'Mot de passe oublié ?',
      'cmd.placeholder': 'Rechercher des groupes, des personnes ou des actions…', 'cmd.none': 'Aucun résultat pour « {q} »', 'cmd.go': 'Aller à', 'cmd.do': 'Actions',
      'cmd.hint': 'Rechercher', 'cmd.toggleTheme': 'Changer de thème',
      'common.close': 'Fermer', 'common.back': 'Retour', 'common.undo': 'Annuler', 'common.today': 'Aujourd’hui', 'common.yesterday': 'Hier',
      'common.you': 'Vous', 'common.and': '{a} et {b}', 'common.view': 'Ouvrir {x}', 'common.pause': 'Mettre en pause', 'common.play': 'Lire l’animation',
      'common.skip': 'Aller au contenu',
    },
  };

  // ---------- events + persistence ----------
  const handlers = {};
  function on(ev, fn) { (handlers[ev] ||= []).push(fn); }
  function emit(ev, x) { (handlers[ev] || []).forEach((fn) => fn(x)); }
  const store = {
    get: (k, d) => { try { return localStorage.getItem('se-v2-' + k) ?? d; } catch { return d; } },
    set: (k, v) => { try { localStorage.setItem('se-v2-' + k, v); } catch { /* private mode: keep in memory only */ } },
  };

  let lang = store.get('lang', 'en');
  if (!LOCALES[lang]) lang = 'en';
  function t(key, vars = {}) {
    const s = STR[lang][key] ?? STR.en[key] ?? key;
    return s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
  }
  function setLang(l) {
    if (!LOCALES[l] || l === lang) return;
    lang = l; store.set('lang', l);
    document.documentElement.lang = l;
    applyI18n(); emit('lang', l); emit('render');
  }
  function applyI18n(root = document) {
    root.querySelectorAll('[data-i18n]').forEach((el) => (el.textContent = t(el.dataset.i18n)));
    root.querySelectorAll('[data-i18n-label]').forEach((el) => el.setAttribute('aria-label', t(el.dataset.i18nLabel)));
    root.querySelectorAll('[data-i18n-ph]').forEach((el) => el.setAttribute('placeholder', t(el.dataset.i18nPh)));
    root.querySelectorAll('[data-lang-current]').forEach((el) => (el.textContent = el.dataset.langCurrent === 'code' ? lang.toUpperCase() : LOCALES[lang]));
    root.querySelectorAll('[data-lang]').forEach((el) => el.setAttribute('aria-checked', String(el.dataset.lang === lang)));
  }

  // ---------- theme ----------
  const dark = matchMedia('(prefers-color-scheme: dark)');
  let theme = store.get('theme', 'system');
  const resolved = () => (theme === 'system' ? (dark.matches ? 'dark' : 'light') : theme);
  function applyTheme() {
    const r = resolved();
    document.documentElement.dataset.theme = r;
    document.documentElement.style.colorScheme = r;
    document.querySelectorAll('[data-theme-toggle]').forEach((b) => {
      b.setAttribute('aria-label', t(r === 'dark' ? 'theme.toLight' : 'theme.toDark'));
      b.setAttribute('aria-pressed', String(r === 'dark'));
    });
    document.querySelectorAll('[data-theme-set]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.themeSet === theme)));
    const meta = document.querySelector('meta[name=theme-color]');
    if (meta) requestAnimationFrame(() => meta.content = getComputedStyle(document.documentElement).backgroundColor);
    emit('theme', r);
  }
  function setTheme(v, origin) {
    const go = () => { theme = v; store.set('theme', v); applyTheme(); };
    // A circular reveal from the control that changed it, where View Transitions exist.
    if (!document.startViewTransition || reduced()) return go();
    const r = origin?.getBoundingClientRect?.();
    const x = r ? r.left + r.width / 2 : innerWidth / 2, y = r ? r.top + r.height / 2 : 0;
    document.documentElement.style.setProperty('--vt-x', x + 'px');
    document.documentElement.style.setProperty('--vt-y', y + 'px');
    document.documentElement.classList.add('theme-swap');
    const vt = document.startViewTransition(go);
    vt.ready.catch(() => {});
    vt.finished.catch(() => {}).finally(() => document.documentElement.classList.remove('theme-swap'));
  }
  dark.addEventListener('change', () => theme === 'system' && applyTheme());

  // ---------- motion ----------
  const rm = matchMedia('(prefers-reduced-motion: reduce)');
  const reduced = () => rm.matches || store.get('motion', 'full') === 'reduced';
  function setReduced(on) { store.set('motion', on ? 'reduced' : 'full'); document.documentElement.dataset.motion = on ? 'reduced' : 'full'; emit('motion', reduced()); }
  rm.addEventListener('change', () => emit('motion', reduced()));

  // ---------- formatting ----------
  const DIGITS = { EUR: 2, USD: 2, INR: 2, GBP: 2, JPY: 0, KWD: 3 };
  function money(minor, cur, { signed = false, compact = false } = {}) {
    const d = DIGITS[cur] ?? 2;
    const v = minor / 10 ** d;
    const f = new Intl.NumberFormat(INTL[lang], {
      style: 'currency', currency: cur, minimumFractionDigits: compact && Number.isInteger(v) ? 0 : d, maximumFractionDigits: d,
      signDisplay: signed ? 'exceptZero' : 'auto',
    });
    return f.format(v);
  }
  function date(iso, opts = { day: 'numeric', month: 'short' }) {
    const today = '2026-11-26', yest = '2026-11-25';
    if (iso === today) return t('common.today');
    if (iso === yest) return t('common.yesterday');
    return new Intl.DateTimeFormat(INTL[lang], opts).format(new Date(iso + 'T12:00:00'));
  }
  const first = (pid) => (pid === 'me' ? t('common.you') : people[pid].name.split(' ')[0]);
  const initials = (pid) => people[pid].name.split(' ').map((w) => w[0]).join('').slice(0, 2);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  // ---------- icons (Lucide-style strokes, 24 grid) ----------
  const P = {
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.8c1.9.7 3.1 2.4 3.5 5.2"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4.2 4-6.5 8-6.5s7 2.3 8 6.5"/>',
    pulse: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/>',
    chevron: '<path d="m6 9 6 6 6-6"/>',
    left: '<path d="M15 18 9 12l6-6"/>',
    right: '<path d="m9 18 6-6-6-6"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7"/>',
    more: '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
    trip: '<path d="M2.5 13.5 21 6l-4.5 14-4-6-6-1z"/><path d="m12.5 14 4-4"/>',
    dining: '<path d="M7 3v8M4.5 3v5a2.5 2.5 0 0 0 5 0V3M7 11v10M17 21V3c-2.5 1.5-3.5 4-3.5 7s1.5 4 3.5 4"/>',
    event: '<path d="M4 21 9 8l7 7z"/><path d="M14 3v3M19 6l-2 2M21 11h-3M13.5 7.5c1.5-1 3-1 4 0"/>',
    other: '<rect x="4" y="4" width="16" height="16" rx="4"/>',
    receipt: '<path d="M5 3h14v18l-2.3-1.5-2.4 1.5-2.3-1.5-2.4 1.5-2.3-1.5L5 21z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M4.2 6.2l2.1 2.1M17.7 15.7l2.1 2.1M2.5 12h3M18.5 12h3M4.2 17.8l2.1-2.1M17.7 8.3l2.1-2.1"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5M4 20h16"/>',
    repeat: '<path d="M17 2l3 3-3 3M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3M20 13v2a4 4 0 0 1-4 4H4"/>',
    archive: '<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v11h14V9M10 13h4"/>',
    trash: '<path d="M4 7h16"/><path d="M10 11v6M14 11v6"/><path d="M6 7l1 13h10l1-13"/><path d="M9 7V4h6v3"/>',
    undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-4"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
    send: '<path d="M21 3 10 14M21 3l-7 18-4-7-7-4z"/>',
    clip: '<path d="m20 11.5-8.2 8.2a5 5 0 0 1-7-7L13 4.5a3.3 3.3 0 0 1 4.7 4.7l-8.3 8.3a1.7 1.7 0 0 1-2.4-2.4L14.5 7.6"/>',
    chat: '<path d="M4 5h16v11H9l-5 4z"/>',
    logout: '<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h11"/>',
    device: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8"/>',
    phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
    wallet: '<path d="M3 7a2 2 0 0 1 2-2h13v4"/><rect x="3" y="7" width="18" height="13" rx="2"/><circle cx="16.5" cy="13.5" r="1.3"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    food: '<path d="M4 11h16a8 8 0 0 1-16 0z"/><path d="M8 7c0-2 1.5-2 1.5-4M12 7c0-2 1.5-2 1.5-4"/>',
    transport: '<rect x="5" y="3" width="14" height="14" rx="3"/><path d="M5 11h14M8 21l1.5-4M16 21l-1.5-4"/><circle cx="9" cy="14" r=".6"/><circle cx="15" cy="14" r=".6"/>',
    utilities: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
    fun: '<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5c1.8 2 5.2 2 7 0M9 9.5h.01M15 9.5h.01"/>',
    pause: '<path d="M8 5v14M16 5v14"/>',
    play: '<path d="M7 4.5v15L19.5 12z"/>',
    command: '<path d="M9 6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3z"/>',
  };
  const icon = (n, cls = 'i') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || P.other}</svg>`;
  function icons(root = document) { root.querySelectorAll('[data-icon]').forEach((el) => { if (!el.firstElementChild) el.innerHTML = icon(el.dataset.icon); }); }

  // ---------- router ----------
  function route() {
    const [name = 'dashboard', id] = location.hash.replace(/^#\/?/, '').split('/');
    return { name: name || 'dashboard', id };
  }
  function go(hash) { if (location.hash !== hash) location.hash = hash; else emit('route', route()); }
  addEventListener('hashchange', () => {
    const swap = () => emit('route', route());
    if (!document.startViewTransition || reduced()) return swap();
    const vt = document.startViewTransition(swap);
    vt.ready.catch(() => {}); vt.finished.catch(() => {}); // a newer navigation may skip this one; that is fine
  });

  // ---------- menus: button[aria-haspopup][aria-controls] + [role=menu|listbox] ----------
  let openMenu = null;
  function closeMenu(focusBack = true) {
    if (!openMenu) return;
    const { btn, menu } = openMenu;
    btn.setAttribute('aria-expanded', 'false');
    menu.classList.remove('is-open');
    menu.addEventListener('transitionend', () => { if (!menu.classList.contains('is-open')) menu.hidden = true; }, { once: true });
    if (reduced()) menu.hidden = true;
    if (focusBack) btn.focus();
    openMenu = null;
  }
  function items(menu) { return [...menu.querySelectorAll('[role=menuitem],[role=menuitemradio],[role=option]')].filter((x) => !x.disabled); }
  function toggleMenu(btn) {
    const menu = document.getElementById(btn.getAttribute('aria-controls'));
    if (openMenu?.btn === btn) return closeMenu();
    closeMenu(false);
    menu.hidden = false;
    requestAnimationFrame(() => menu.classList.add('is-open'));
    btn.setAttribute('aria-expanded', 'true');
    openMenu = { btn, menu };
    const list = items(menu);
    (list.find((x) => x.getAttribute('aria-checked') === 'true') || list[0])?.focus({ preventScroll: true });
  }
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[aria-haspopup][aria-controls]');
    if (btn) { e.preventDefault(); return toggleMenu(btn); }
    const lang = e.target.closest('[data-lang]');
    if (lang) { setLang(lang.dataset.lang); closeMenu(); return; }
    const th = e.target.closest('[data-theme-set]');
    if (th) { setTheme(th.dataset.themeSet, th); if (openMenu?.menu.contains(th)) closeMenu(); return; }
    const tog = e.target.closest('[data-theme-toggle]');
    if (tog) return setTheme(resolved() === 'dark' ? 'light' : 'dark', tog);
    if (openMenu && !openMenu.menu.contains(e.target)) closeMenu(false);
    if (openMenu && e.target.closest('[role=menuitem]')) closeMenu(false);
    const op = e.target.closest('[data-open]');
    if (op) { e.preventDefault(); openDialog(op.dataset.open, op); }
    const cl = e.target.closest('[data-close]');
    if (cl) closeDialog(cl.closest('dialog'));
  });
  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); emit('command'); return; }
    if (!openMenu) return;
    const list = items(openMenu.menu), i = list.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeMenu(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); list[(i + 1) % list.length]?.focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); list[(i - 1 + list.length) % list.length]?.focus(); }
    else if (e.key === 'Home') { e.preventDefault(); list[0]?.focus(); }
    else if (e.key === 'End') { e.preventDefault(); list.at(-1)?.focus(); }
    else if (e.key === 'Tab') closeMenu(false);
  }, true);

  // ---------- dialogs: native <dialog> gives focus trapping, Escape and an inert page ----------
  function openDialog(id, opener) {
    const d = typeof id === 'string' ? document.getElementById(id) : id;
    if (!d || d.open) return;
    d._opener = opener || document.activeElement;
    emit('dialog:open', d);
    d.showModal();
    d.classList.remove('is-closing');
    document.documentElement.classList.add('has-dialog');
  }
  function closeDialog(d) {
    if (!d?.open || d.classList.contains('is-closing')) return;
    const done = () => { d.classList.remove('is-closing'); d.close(); };
    d.classList.add('is-closing');
    if (reduced()) done(); else setTimeout(done, 220);
  }
  document.addEventListener('close', (e) => {
    if (e.target.tagName !== 'DIALOG') return;
    if (!document.querySelector('dialog[open]')) document.documentElement.classList.remove('has-dialog');
    emit('dialog:close', e.target);
    e.target._opener?.focus?.({ preventScroll: true });
  }, true);
  document.addEventListener('cancel', (e) => { if (e.target.tagName === 'DIALOG') { e.preventDefault(); closeDialog(e.target); } }, true);
  document.addEventListener('mousedown', (e) => { if (e.target.tagName === 'DIALOG' && e.target.open) e.target._downOnBackdrop = true; });
  document.addEventListener('click', (e) => { if (e.target.tagName === 'DIALOG' && e.target._downOnBackdrop) closeDialog(e.target); if (e.target.tagName === 'DIALOG') e.target._downOnBackdrop = false; });

  // ---------- command search ----------
  function commands() {
    return [
      ...[['dashboard', 'nav.overview', 'home'], ['friends', 'nav.friends', 'users'], ['activity', 'nav.activity', 'pulse'], ['profile', 'nav.profile', 'user']]
        .map(([r, k, ic]) => ({ section: 'cmd.go', label: t(k), icon: ic, run: () => go('#/' + r) })),
      ...groups.map((g) => ({ section: 'cmd.go', label: g.name, hint: t('type.' + g.type), icon: g.type, run: () => go('#/group/' + g.id) })),
      ...Object.keys(people).filter((p) => p !== 'me').map((p) => ({ section: 'cmd.go', label: people[p].name, hint: t('nav.friends'), icon: 'user', run: () => go('#/friends/' + p) })),
      { section: 'cmd.do', label: t('nav.add'), icon: 'plus', run: () => emit('action', 'expense') },
      { section: 'cmd.do', label: t('group.settle'), icon: 'wallet', run: () => emit('action', 'settle') },
      { section: 'cmd.do', label: t('cmd.toggleTheme'), icon: 'moon', run: () => setTheme(resolved() === 'dark' ? 'light' : 'dark') },
      ...Object.entries(LOCALES).map(([k, v]) => ({ section: 'cmd.do', label: `${t('lang.label')}: ${v}`, icon: 'globe', run: () => setLang(k) })),
    ];
  }
  function searchCommands(q) {
    q = q.trim().toLowerCase();
    return commands().filter((c) => !q || (c.label + ' ' + (c.hint || '')).toLowerCase().includes(q));
  }
  // Wire a combobox: input + listbox of options rendered by render(list). Arrow keys move, Enter runs.
  function bindCommand(input, listEl, renderItem) {
    let list = [], active = 0;
    const paint = () => {
      list = searchCommands(input.value);
      active = Math.min(active, Math.max(0, list.length - 1));
      if (!list.length) { listEl.innerHTML = `<p class="cmd-empty">${esc(t('cmd.none', { q: input.value }))}</p>`; input.removeAttribute('aria-activedescendant'); return; }
      let sec = '';
      listEl.innerHTML = list.map((c, i) => {
        const head = c.section !== sec ? `<li role="presentation" class="cmd-sec">${esc(t((sec = c.section)))}</li>` : '';
        return head + renderItem(c, i, i === active);
      }).join('');
      input.setAttribute('aria-activedescendant', 'cmd-opt-' + active);
      listEl.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' });
    };
    const run = (i) => { const c = list[i]; if (!c) return; closeDialog(input.closest('dialog')); setTimeout(c.run, 60); };
    input.addEventListener('input', () => { active = 0; paint(); });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); active = (active + 1) % list.length; paint(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); active = (active - 1 + list.length) % list.length; paint(); }
      else if (e.key === 'Enter') { e.preventDefault(); run(active); }
    });
    listEl.addEventListener('click', (e) => { const o = e.target.closest('[data-i]'); if (o) run(+o.dataset.i); });
    listEl.addEventListener('mousemove', (e) => { const o = e.target.closest('[data-i]'); if (o && +o.dataset.i !== active) { active = +o.dataset.i; paint(); } });
    return { reset() { input.value = ''; active = 0; paint(); } };
  }

  // ---------- toast ----------
  function toast(msg, opts = {}) {
    let host = document.getElementById('toasts');
    if (!host) { host = document.createElement('div'); host.id = 'toasts'; host.setAttribute('role', 'status'); host.setAttribute('aria-live', 'polite'); document.body.append(host); }
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = `${icon(opts.icon || 'check')}<span>${esc(msg)}</span>`;
    host.append(el);
    requestAnimationFrame(() => el.classList.add('is-in'));
    setTimeout(() => { el.classList.remove('is-in'); setTimeout(() => el.remove(), 400); }, opts.ms || 3200);
  }

  // ---------- pointer helpers ----------
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  // Magnetic pull toward the pointer for [data-magnet] elements.
  function magnets(root = document, strength = 0.28) {
    if (!fine.matches) return;
    root.querySelectorAll('[data-magnet]').forEach((el) => {
      if (el._mag) return; el._mag = 1;
      el.addEventListener('pointermove', (e) => {
        if (reduced()) return;
        const r = el.getBoundingClientRect();
        el.style.translate = `${(e.clientX - r.left - r.width / 2) * strength}px ${(e.clientY - r.top - r.height / 2) * strength}px`;
      });
      el.addEventListener('pointerleave', () => (el.style.translate = ''));
    });
  }
  // Count a number up into el; text is formatted by fmt(value).
  function countUp(el, to, fmt, ms = 1100) {
    if (reduced()) { el.textContent = fmt(to); return; }
    const t0 = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - k, 4);
      el.textContent = fmt(Math.round(to * e));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // ---------- amounts typed by people → integer minor units (no float maths) ----------
  function parseMinor(str, cur) {
    const d = DIGITS[cur] ?? 2;
    const s = String(str).trim().replace(/[\s,](?=\d{3}\b)/g, '').replace(',', '.');
    if (!/^\d+(\.\d+)?$/.test(s)) return NaN;
    const [w, f = ''] = s.split('.');
    if (f.length > d) return NaN;
    return Number(w) * 10 ** d + Number((f + '0'.repeat(d)).slice(0, d) || 0);
  }
  const toInput = (minor, cur) => { const d = DIGITS[cur] ?? 2; return d ? (minor / 10 ** d).toFixed(d) : String(minor); };
  console.assert(parseMinor('12.5', 'EUR') === 1250 && parseMinor('1,200', 'INR') === 120000 && Number.isNaN(parseMinor('1.234', 'USD')), 'parseMinor');

  // ---------- expense form controller; the variant supplies only row markup ----------
  // Expects: [name=desc] [name=amount] select[name=group|by|cat] radios[name=split] [data-rows] [data-status] [data-cur] [data-err=desc|amount]
  // row(pid, ctx) must render a [data-toggle=pid] button, a [data-v=pid] input when ctx.type !== 'equal', and a [data-share=pid] slot.
  function expenseForm(form, { row, onSaved, onPreview }) {
    const st = { g: groups[0].id, by: 'me', among: new Set(), type: 'equal', values: {}, edit: null };
    const el = form.elements, rows = form.querySelector('[data-rows]'), status = form.querySelector('[data-status]');
    const cur = () => group(st.g).currency;
    const err = (k, msg) => { const e = form.querySelector(`[data-err=${k}]`); if (e) { e.textContent = msg || ''; e.hidden = !msg; } el[k]?.setAttribute?.('aria-invalid', String(!!msg)); };
    const amt = () => { const v = parseMinor(el.amount.value || '0', cur()); return Number.isFinite(v) ? v : 0; };
    const preview = () => splitPreview({ amt: amt(), type: st.type, among: [...st.among], values: st.values, by: st.by });
    function fillSelects() {
      el.group.innerHTML = groups.map((g) => `<option value="${g.id}">${esc(g.name)}</option>`).join('');
      el.group.value = st.g;
      el.by.innerHTML = group(st.g).members.map((p) => `<option value="${p}">${esc(p === 'me' ? `${people.me.name} (${t('common.you')})` : people[p].name)}</option>`).join('');
      el.by.value = st.by;
      const c = el.cat.value || 'food';
      el.cat.innerHTML = ['food', 'transport', 'home', 'utilities', 'fun', 'other'].map((x) => `<option value="${x}">${esc(t('cat.' + x))}</option>`).join('');
      el.cat.value = c;
      form.querySelectorAll('[data-cur]').forEach((x) => (x.textContent = cur()));
    }
    function paintLive() {
      const p = preview(), a = amt();
      rows.querySelectorAll('[data-share]').forEach((s) => { const id = s.dataset.share; s.textContent = st.among.has(id) && p.shares[id] !== undefined ? money(p.shares[id], cur()) : ''; });
      let msg = '';
      if (a && st.type === 'percent' && !p.ok) msg = t('exp.pctLeft', { x: new Intl.NumberFormat(INTL[lang]).format(p.left / 100) });
      else if (a && p.left > 0) msg = t('exp.left', { x: money(p.left, cur()) });
      else if (a && p.left < 0) msg = t('exp.over', { x: money(-p.left, cur()) });
      else if (a) msg = st.type === 'equal' ? t('exp.each', { x: money(Math.floor(a / Math.max(1, st.among.size)), cur()) }) : t('exp.adds');
      status.textContent = msg;
      status.dataset.state = !a ? 'idle' : p.ok ? 'ok' : 'bad';
      onPreview?.(p, st);
    }
    function paint() {
      rows.innerHTML = group(st.g).members.map((pid) => row(pid, {
        on: st.among.has(pid), type: st.type, cur: cur(), name: pid === 'me' ? t('common.you') : people[pid].name,
        value: st.values[pid] === undefined ? '' : st.type === 'exact' ? toInput(st.values[pid], cur()) : st.type === 'percent' ? String(st.values[pid] / 100) : String(st.values[pid]),
      })).join('');
      icons(rows); paintLive();
    }
    form.addEventListener('change', (e) => {
      if (e.target === el.group) { if (st.edit) return; st.g = el.group.value; st.by = 'me'; st.among = new Set(group(st.g).members); st.values = {}; fillSelects(); }
      else if (e.target === el.by) st.by = el.by.value;
      else if (e.target.name === 'split') { st.type = e.target.value; st.values = {}; }
      else return;
      paint();
    });
    form.addEventListener('input', (e) => {
      if (e.target === el.amount) { err('amount'); return paintLive(); }
      if (e.target === el.desc) return err('desc');
      const pid = e.target.dataset.v; if (!pid) return;
      const raw = e.target.value.trim();
      delete st.values[pid];
      if (raw && st.type === 'exact') { const v = parseMinor(raw, cur()); if (Number.isFinite(v)) st.values[pid] = v; }
      else if (raw && st.type === 'percent') { const v = Math.round(parseFloat(raw.replace(',', '.')) * 100); if (Number.isFinite(v) && v >= 0 && v <= 10000) st.values[pid] = v; }
      else if (raw) { const v = parseInt(raw, 10); if (v > 0) st.values[pid] = v; }
      paintLive();
    });
    rows.addEventListener('click', (e) => {
      const b = e.target.closest('[data-toggle]'); if (!b) return;
      const pid = b.dataset.toggle;
      if (st.among.has(pid)) { if (st.among.size > 1) st.among.delete(pid); } else st.among.add(pid);
      paint();
      rows.querySelector(`[data-toggle="${pid}"]`)?.focus();
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const desc = el.desc.value.trim(), a = amt(), p = preview();
      err('desc', desc ? '' : t('exp.needDesc'));
      err('amount', a > 0 ? '' : t('exp.needAmount'));
      if (!desc) return el.desc.focus();
      if (!(a > 0)) return el.amount.focus();
      if (!p.ok) { status.classList.remove('shake'); void status.offsetWidth; status.classList.add('shake'); return; }
      const fields = { desc, cat: el.cat.value, amt: a, by: st.by, among: [...st.among], shares: st.type === 'equal' ? undefined : p.shares, split: st.type === 'equal' ? undefined : st.type, values: st.type === 'equal' ? undefined : { ...st.values } };
      if (st.edit) onSaved?.(updateExpense(st.edit, fields), { edited: true });
      else onSaved?.(addExpense({ g: st.g, date: TODAY, ...fields }), { edited: false });
    });
    return {
      open(gid) {
        if (gid && group(gid)) st.g = gid;
        st.by = 'me'; st.type = 'equal'; st.values = {}; st.among = new Set(group(st.g).members); st.edit = null;
        form.reset(); el.group.disabled = false; fillSelects(); err('desc'); err('amount');
        paint();
      },
      // Same form, filled in. The group (and so the currency) stays fixed, as in the real app.
      edit(e) {
        st.edit = e.id; st.g = e.g; st.by = e.by; st.among = new Set(e.among);
        st.type = e.split || (e.shares ? 'exact' : 'equal');
        st.values = e.split ? { ...e.values } : e.shares ? { ...e.shares } : {};
        form.reset(); fillSelects(); err('desc'); err('amount');
        el.group.disabled = true; el.cat.value = e.cat; el.desc.value = e.desc; el.amount.value = toInput(e.amt, cur());
        const r = form.querySelector(`[name=split][value="${st.type}"]`); if (r) r.checked = true;
        paint();
      },
      repaint() { fillSelects(); paint(); },
      state: st,
    };
  }

  // ---------- settle-up form controller ----------
  // Expects: select[name=group|from|to] [name=amount] radios[name=method] [name=note] [data-cur] [data-err=amount|to]
  function settleForm(form, { onSaved, onChange }) {
    const el = form.elements; let g = groups[0].id;
    const cur = () => group(g).currency;
    const opt = (p) => `<option value="${p}">${esc(p === 'me' ? `${people.me.name} (${t('common.you')})` : people[p].name)}</option>`;
    const err = (k, msg) => { const e = form.querySelector(`[data-err=${k}]`); if (e) { e.textContent = msg || ''; e.hidden = !msg; } };
    const mine = () => transfers(g).find((x) => x.from === 'me' || x.to === 'me') || transfers(g)[0] || {};
    function fill(from, to) {
      el.group.innerHTML = groups.map((x) => `<option value="${x.id}">${esc(x.name)}</option>`).join(''); el.group.value = g;
      const m = group(g).members;
      el.from.innerHTML = m.map(opt).join(''); el.to.innerHTML = m.map(opt).join('');
      el.from.value = from || 'me'; el.to.value = to || m.find((p) => p !== el.from.value);
      form.querySelectorAll('[data-cur]').forEach((c) => (c.textContent = cur()));
    }
    function suggest() {
      const tr = transfers(g).find((x) => x.from === el.from.value && x.to === el.to.value);
      el.amount.value = tr ? toInput(tr.amt, cur()) : '';
    }
    const changed = () => onChange?.({ g, from: el.from.value, to: el.to.value });
    form.addEventListener('change', (e) => {
      if (e.target === el.group) { g = el.group.value; const tr = mine(); fill(tr.from, tr.to); suggest(); }
      else if (e.target === el.from || e.target === el.to) suggest();
      err('to'); changed();
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const a = parseMinor(el.amount.value || '0', cur());
      err('to', el.from.value === el.to.value ? t('pay.choose') : '');
      err('amount', a > 0 ? '' : t('exp.needAmount'));
      if (el.from.value === el.to.value) return el.to.focus();
      if (!(a > 0)) return el.amount.focus();
      onSaved?.(addPayment({ g, from: el.from.value, to: el.to.value, amt: a, date: '2026-11-26', method: form.querySelector('[name=method]:checked')?.value || 'other', note: el.note?.value || '' }));
    });
    return {
      open({ g: gid, from, to } = {}) {
        if (gid && group(gid)) g = gid;
        form.reset(); err('to'); err('amount');
        const tr = from ? { from, to } : mine();
        fill(tr.from, tr.to); suggest();
        const m = form.querySelector('[name=method][value=bank]'); if (m) m.checked = true;
        changed();
      },
      get value() { return { g, from: el.from.value, to: el.to.value, amt: parseMinor(el.amount.value || '0', cur()), cur: cur() }; },
    };
  }

  // ---------- custom page scrollbar: the variant styles .sbar / .sbar-thumb through --p (0..1) and --v (speed 0..1) ----------
  // Native keyboard and wheel scrolling stay untouched; this only replaces the visible bar, so it is aria-hidden.
  function scrollbar(scrollTo = (y) => window.scrollTo(0, y)) {
    const bar = document.createElement('div');
    bar.className = 'sbar'; bar.setAttribute('aria-hidden', 'true');
    bar.innerHTML = '<i class="sbar-thumb"></i>';
    document.body.append(bar);
    const thumb = bar.firstChild, root = document.documentElement;
    let last = scrollY, v = 0, decaying = false, drag = null;
    const max = () => root.scrollHeight - innerHeight;
    const travel = () => bar.clientHeight - thumb.offsetHeight;
    function paint() {
      const m = max(), p = m > 0 ? Math.min(1, Math.max(0, scrollY / m)) : 0;
      bar.hidden = m < 8;
      bar.style.setProperty('--p', p.toFixed(4));
      thumb.dataset.p = Math.round(p * 100);
      thumb.style.transform = `translateY(${p * travel()}px)`;
    }
    function decay() {
      v *= 0.88;
      bar.style.setProperty('--v', v.toFixed(3));
      bar.classList.toggle('is-moving', v > 0.02 || drag !== null);
      if (v > 0.005 || drag !== null) requestAnimationFrame(decay); else decaying = false;
    }
    addEventListener('scroll', () => {
      v = Math.min(1, v * 0.5 + Math.abs(scrollY - last) / 60); last = scrollY;
      paint();
      if (!decaying) { decaying = true; requestAnimationFrame(decay); }
    }, { passive: true });
    const jump = (clientY, offset) => scrollTo(((clientY - bar.getBoundingClientRect().top - offset) / travel()) * max());
    thumb.addEventListener('pointerdown', (e) => { e.preventDefault(); thumb.setPointerCapture(e.pointerId); drag = e.clientY - thumb.getBoundingClientRect().top; bar.classList.add('is-drag'); if (!decaying) { decaying = true; requestAnimationFrame(decay); } });
    thumb.addEventListener('pointermove', (e) => { if (drag !== null) jump(e.clientY, drag); });
    thumb.addEventListener('pointerup', () => { drag = null; bar.classList.remove('is-drag'); });
    bar.addEventListener('pointerdown', (e) => { if (e.target === bar) jump(e.clientY, thumb.offsetHeight / 2); });
    new ResizeObserver(paint).observe(document.body);
    addEventListener('resize', paint);
    paint();
    return { paint };
  }

  function boot() {
    document.documentElement.lang = lang;
    document.documentElement.dataset.motion = store.get('motion', 'full');
    applyTheme(); applyI18n(); icons();
    emit('route', route());
  }

  window.SE = {
    people, groups, expenses, payments, notifications, group, sharesOf, groupNets, transfers, myNet, totals, peopleBalances, activity,
    splitPreview, addExpense, addPayment, updateExpense, deleteExpense, restoreExpense, deleted, LOCALES, t, setLang, get lang() { return lang; }, applyI18n, setTheme, get theme() { return theme; },
    resolved, reduced, setReduced, money, date, first, initials, esc, icon, icons, route, go, on, emit, openDialog, closeDialog, closeMenu,
    bindCommand, toast, magnets, countUp, fine, boot, DIGITS, parseMinor, toInput, expenseForm, settleForm, scrollbar,
  };
})();
