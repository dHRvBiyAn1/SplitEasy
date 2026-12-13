// Wiring shared by the second set of previews (Bento, Prism, Ledger): scrolling, routing render, dialogs, search and actions.
// Each page supplies its own views, shell and styles; this file holds no design.
(() => {
  'use strict';
  const { t, money, esc, icon } = SE;
  const av = (p, s) => `<span class="av" style="--h:${SE.people[p].hue}${s ? `;--s:${s}px` : ''}" aria-hidden="true">${SE.initials(p)}</span>`;
  const signed = (v, cur) => `<span class="${v > 0 ? 'owed' : v < 0 ? 'owes' : ''} num">${v ? (v > 0 ? '+' : '−') + money(Math.abs(v), cur) : esc(t('dash.allSquare'))}</span>`;
  const actText = (a) => (a.kind === 'expense' ? t('act.expense', { a: SE.first(a.actor), w: a.what }) : t('act.payment', { a: SE.first(a.actor), b: SE.first(a.target) }));
  const notifText = (n) => t('notif.' + n.kind, { a: SE.first(n.actor), w: n.what, g: n.g && SE.group(n.g).name, x: n.amt && money(n.amt, n.cur) });
  const mine = (e) => (e.by === 'me' ? e.amt : 0) - (SE.sharesOf(e).me || 0);
  const routeGroup = () => (SE.route().name === 'group' ? SE.route().id : undefined);

  // Dialog markup is the same on every page of this set; each page styles it.
  const seg = (name, items, checked) => `<div class="radios"><span class="blob" aria-hidden="true"></span>${items.map(([v, k], i) => `<input type="radio" name="${name}" value="${v}" id="${name}-${v}" ${v === checked ? 'checked' : ''}><label for="${name}-${v}" data-i18n="${k}"></label>`).join('')}</div>`;
  const close = '<button type="button" class="x" data-close data-i18n-label="common.close"><span data-icon="x"></span></button>';
  const DIALOGS = `
  <dialog id="dlg-expense" aria-labelledby="exp-h"><form id="f-expense" novalidate>
    <div class="dh"><h2 id="exp-h" data-i18n="exp.new"></h2>${close}</div>
    <div class="db">
      <label class="f"><span data-i18n="exp.amount"></span><span class="amount"><span data-cur></span><input name="amount" inputmode="decimal" autocomplete="off" placeholder="0.00" aria-describedby="err-amt"></span></label>
      <p class="err" id="err-amt" data-err="amount" hidden></p>
      <label class="f"><span data-i18n="exp.desc"></span><input class="in" name="desc" autocomplete="off" data-i18n-ph="exp.descHint" aria-describedby="err-desc"></label>
      <p class="err" id="err-desc" data-err="desc" hidden></p>
      <div class="two"><label class="f"><span data-i18n="exp.group"></span><select class="in" name="group"></select></label><label class="f"><span data-i18n="exp.paidBy"></span><select class="in" name="by"></select></label></div>
      <label class="f"><span data-i18n="exp.category"></span><select class="in" name="cat"></select></label>
      <fieldset><legend data-i18n="exp.split"></legend>${seg('split', [['equal', 'split.equal'], ['exact', 'split.exact'], ['percent', 'split.percent'], ['shares', 'split.shares']], 'equal')}</fieldset>
      <div class="split-rows" data-rows></div>
      <p class="status" data-status aria-live="polite"></p>
      <div class="foot"><button type="button" class="btn" data-close data-i18n="exp.cancel"></button><button class="btn primary" data-i18n="exp.save"></button></div>
    </div></form></dialog>
  <dialog id="dlg-settle" aria-labelledby="pay-h"><form id="f-settle" novalidate>
    <div class="dh"><h2 id="pay-h" data-i18n="pay.title"></h2>${close}</div>
    <div class="db">
      <div class="pay-done" id="pay-done" aria-hidden="true"><span class="ok"><span data-icon="check"></span></span><b data-i18n="pay.recorded"></b></div>
      <div id="pay-fields">
        <label class="f"><span data-i18n="pay.amount"></span><span class="amount"><span data-cur></span><input name="amount" inputmode="decimal" autocomplete="off" aria-describedby="err-pamt"></span></label>
        <p class="err" id="err-pamt" data-err="amount" hidden></p>
        <label class="f"><span data-i18n="exp.group"></span><select class="in" name="group"></select></label>
        <div class="two"><label class="f"><span data-i18n="pay.from"></span><select class="in" name="from"></select></label><label class="f"><span data-i18n="pay.to"></span><select class="in" name="to" aria-describedby="err-to"></select></label></div>
        <p class="err" id="err-to" data-err="to" hidden></p>
        <fieldset><legend data-i18n="pay.method"></legend>${seg('method', [['cash', 'pay.cash'], ['bank', 'pay.bank'], ['online', 'pay.online']], 'bank')}</fieldset>
        <label class="f"><span data-i18n="pay.note"></span><input class="in" name="note" autocomplete="off"></label>
        <div class="foot"><button type="button" class="btn" data-close data-i18n="exp.cancel"></button><button class="btn primary" data-i18n="pay.record"></button></div>
      </div>
    </div></form></dialog>
  <dialog id="dlg-cmd" data-i18n-label="cmd.hint">
    <div class="cmd-in"><span data-icon="search"></span><input id="cmd-q" role="combobox" aria-expanded="true" aria-controls="cmd-list" aria-autocomplete="list" autocomplete="off" data-i18n-ph="cmd.placeholder" data-i18n-label="cmd.hint"><kbd>esc</kbd></div>
    <ul class="cmd-list" id="cmd-list" role="listbox"></ul>
  </dialog>`;

  // Palettes live in palettes.css; every page gets the same switcher and the same stored choice.
  const PALS = [['aqua', 'Petrol & Aqua', '#F0EEE9', '#1F4E55', '#2CC6CB'], ['plum', 'Plum & Apricot', '#F4EEE7', '#47264B', '#FF9256'], ['indigo', 'Indigo & Citron', '#F1F0EC', '#262A63', '#D4F04A']];
  const palButtons = () => PALS.map(([k, name, a, b, c]) => `<button role="radio" data-pal="${k}" aria-checked="${document.documentElement.dataset.palette === k}"><span class="sw3" style="--a:${a};--b:${b};--c:${c}"></span><span>${esc(name)}</span></button>`).join('');
  function setPalette(p, origin) {
    const go = () => {
      document.documentElement.dataset.palette = p;
      try { localStorage.setItem('se-v2-palette', p); } catch { /* private mode keeps it for this page only */ }
      document.querySelectorAll('[data-pal]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.pal === p)));
      requestAnimationFrame(() => { const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = getComputedStyle(document.documentElement).backgroundColor; });
    };
    if (!document.startViewTransition || SE.reduced() || !origin) return go();
    const r = origin.getBoundingClientRect(), root = document.documentElement;
    root.style.setProperty('--vt-x', r.left + r.width / 2 + 'px'); root.style.setProperty('--vt-y', r.top + r.height / 2 + 'px');
    root.classList.add('theme-swap');
    const vt = document.startViewTransition(go);
    vt.ready.catch(() => {}); vt.finished.catch(() => {}).finally(() => root.classList.remove('theme-swap'));
  }
  document.addEventListener('click', (e) => { const p = e.target.closest('[data-pal]'); if (p) setPalette(p.dataset.pal, p); });

  function start(cfg) {
    document.body.insertAdjacentHTML('beforeend', DIALOGS + `<div class="pal" role="radiogroup" data-i18n-label="pal.title"><span class="pal-t" data-i18n="pal.title"></span>${palButtons()}</div>`);
    const view = document.getElementById('view');
    const hasGsap = !!(window.gsap && window.ScrollTrigger);
    let lenis;
    if (hasGsap) gsap.registerPlugin(ScrollTrigger);
    if (window.Lenis && hasGsap && !SE.reduced()) {
      lenis = new Lenis({ lerp: 0.2 });
      lenis.on('scroll', ScrollTrigger.update); gsap.ticker.add((time) => lenis.raf(time * 1000)); gsap.ticker.lagSmoothing(0);
    }
    SE.on('dialog:open', () => lenis?.stop());
    SE.on('dialog:close', () => !document.querySelector('dialog[open]') && lenis?.start());
    SE.scrollbar((y) => (lenis ? lenis.scrollTo(y, { immediate: true }) : window.scrollTo(0, y)));

    function shell(r) {
      const on = cfg.navFor ? cfg.navFor(r) : r.name;
      document.querySelectorAll('[data-r]').forEach((a) => (a.dataset.r === on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
      const unread = SE.notifications.filter((n) => !n.read).length;
      const badge = document.getElementById('badge'); if (badge) { badge.textContent = unread || ''; badge.hidden = !unread; }
      const menu = document.getElementById('m-notif');
      if (menu) menu.innerHTML = `<header><b>${esc(t('notif.title'))}</b><button id="mark-all">${esc(t('notif.markAll'))}</button></header>` +
        SE.notifications.map((n) => `<button role="menuitem" class="n-item" ${n.read ? '' : 'data-unread'}>${av(n.actor, 28)}<span>${esc(notifText(n))}<time>${esc(SE.date(n.date))}</time></span></button>`).join('');
      cfg.shell?.(r);
    }
    const placeBlob = (tab) => { const blob = tab?.parentElement.querySelector('.blob'); if (blob) { blob.style.left = tab.offsetLeft + 'px'; blob.style.width = tab.offsetWidth + 'px'; } };
    function bindTabs() {
      const tabs = [...view.querySelectorAll('[role=tab]')];
      const sel = (tab, focus) => {
        tabs.forEach((x) => { const on = x === tab; x.setAttribute('aria-selected', on); x.tabIndex = on ? 0 : -1; document.getElementById(x.getAttribute('aria-controls')).hidden = !on; if (on && focus) x.focus(); });
        placeBlob(tab);
        const pane = document.getElementById(tab.getAttribute('aria-controls'));
        if (hasGsap && !SE.reduced()) gsap.from(pane.children, { y: 12, opacity: 0, duration: 0.45, ease: 'expo.out', stagger: 0.03 });
      };
      tabs.forEach((tb, i) => {
        tb.addEventListener('click', () => sel(tb));
        tb.addEventListener('keydown', (e) => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (d) sel(tabs[(i + d + tabs.length) % tabs.length], true); });
      });
      requestAnimationFrame(() => placeBlob(tabs.find((x) => x.getAttribute('aria-selected') === 'true')));
    }
    // keep: a data change re-renders in place instead of jumping to the top and replaying entrances.
    function render({ keep = false } = {}) {
      const r = SE.route(), y = window.scrollY;
      if (hasGsap) ScrollTrigger.getAll().forEach((s) => s.kill());
      shell(r);
      view.innerHTML = (cfg.views[r.name] || cfg.views.dashboard)(r.id);
      SE.icons(view); SE.magnets(view, 0.2);
      bindTabs();
      const to = keep ? y : 0; window.scrollTo(0, to); lenis?.scrollTo(to, { immediate: true, force: true });
      document.getElementById('f-login')?.addEventListener('submit', (e) => { e.preventDefault(); SE.go('#/dashboard'); });
      view.querySelectorAll('[data-count]').forEach((el) => SE.countUp(el, +el.dataset.count, (v) => money(v, el.dataset.cur), 1200));
      if (hasGsap && !SE.reduced() && !keep) {
        gsap.from(view.querySelectorAll('[data-enter]'), { y: 18, opacity: 0, duration: 0.8, ease: 'expo.out', stagger: 0.05 });
        ScrollTrigger.batch(view.querySelectorAll('[data-reveal]'), { start: 'top 95%', once: true, onEnter: (els) => gsap.from(els, { y: 16, opacity: 0, duration: 0.6, ease: 'expo.out', stagger: 0.04 }) });
      }
      cfg.after?.(r, { view, hasGsap, lenis, keep, flash: keep ? flash : null });
      flash = null;
      if (hasGsap) requestAnimationFrame(() => ScrollTrigger.refresh());
    }

    // ---- dialogs ----
    const expenseDlg = document.getElementById('dlg-expense'), settleDlg = document.getElementById('dlg-settle');
    const ef = SE.expenseForm(document.getElementById('f-expense'), {
      row: (pid, c) => `<div class="prow"><button type="button" class="tg" data-toggle="${pid}" aria-pressed="${c.on}">${av(pid)}<span>${esc(c.name)}</span></button>
        ${c.type !== 'equal' ? `<input class="in" data-v="${pid}" inputmode="decimal" value="${esc(c.value)}" aria-label="${esc(c.name)}, ${esc(t('split.' + c.type))}" ${c.on ? '' : 'disabled'} placeholder="${c.type === 'percent' ? '%' : c.type === 'shares' ? '1' : '0.00'}">` : '<span></span>'}
        <span data-share="${pid}"></span></div>`,
      onSaved: (e, { edited }) => {
        SE.closeDialog(expenseDlg);
        if (!edited) keepNext = false; else flash = e?.id;
        SE.toast(t(!edited ? 'exp.saved' : e ? 'exp.updated' : 'exp.noChange'), { icon: edited && !e ? 'x' : 'check' });
      },
    });
    const done = document.getElementById('pay-done'), fields = document.getElementById('pay-fields');
    const sf = SE.settleForm(document.getElementById('f-settle'), {
      onSaved: () => {
        keepNext = false;
        fields.hidden = true; done.classList.add('show');
        setTimeout(() => { SE.closeDialog(settleDlg); SE.toast(t('pay.recorded')); }, SE.reduced() ? 600 : 1300);
      },
    });
    const cmd = SE.bindCommand(document.getElementById('cmd-q'), document.getElementById('cmd-list'),
      (c, i, on) => `<li role="option" id="cmd-opt-${i}" data-i="${i}" aria-selected="${on}">${icon(c.icon)}<span>${esc(c.label)}</span>${c.hint ? `<small>${esc(c.hint)}</small>` : ''}</li>`);
    // Sliding indicator for segmented radio groups.
    const placeRadio = (g) => { const b = g.querySelector('.blob'), l = g.querySelector('input:checked + label'); if (b && l) { b.style.left = l.offsetLeft + 'px'; b.style.width = l.offsetWidth + 'px'; } };
    SE.on('dialog:open', (d) => {
      if (d.id === 'dlg-cmd') { cmd.reset(); setTimeout(() => document.getElementById('cmd-q').focus(), 30); }
      if (d.id === 'dlg-settle') { fields.hidden = false; done.classList.remove('show'); }
      requestAnimationFrame(() => d.querySelectorAll('.radios').forEach(placeRadio));
    });
    document.addEventListener('change', (e) => { const g = e.target.closest('.radios'); if (g) placeRadio(g); if (e.target.id === 'motion') { SE.setReduced(e.target.checked); location.reload(); } });
    SE.on('command', () => SE.openDialog('dlg-cmd'));
    // One dialog for new and edit; only the title and the save label change.
    const label = (edit) => { document.getElementById('exp-h').dataset.i18n = edit ? 'exp.edit' : 'exp.new'; expenseDlg.querySelector('.foot .primary').dataset.i18n = edit ? 'exp.saveChanges' : 'exp.save'; SE.applyI18n(expenseDlg); };
    const openExpense = (g) => { label(false); ef.open(g); SE.openDialog(expenseDlg); setTimeout(() => expenseDlg.querySelector('[name=amount]').focus(), 50); };
    const openEdit = (id) => { const e = SE.expenses.find((x) => x.id === id); if (!e) return; label(true); ef.edit(e); SE.openDialog(expenseDlg); setTimeout(() => expenseDlg.querySelector('[name=amount]').select(), 50); };
    let keepNext = true, flash = null;
    const openSettle = (o) => { sf.open(o); SE.openDialog(settleDlg); };
    SE.on('action', (a) => (a === 'expense' ? openExpense(routeGroup()) : openSettle({ g: routeGroup() })));
    document.addEventListener('click', (e) => {
      const a = e.target.closest('[data-action]');
      if (a) {
        if (a.dataset.action === 'expense') openExpense(a.dataset.g || routeGroup());
        else if (a.dataset.friend) {
          const f = a.dataset.friend, g = SE.groups.find((x) => SE.transfers(x.id).some((tr) => [tr.from, tr.to].includes(f) && [tr.from, tr.to].includes('me')));
          const tr = g && SE.transfers(g.id).find((x) => [x.from, x.to].includes(f) && [x.from, x.to].includes('me'));
          openSettle({ g: g?.id, from: tr?.from, to: tr?.to });
        } else openSettle({ g: a.dataset.g, from: a.dataset.from, to: a.dataset.to });
      }
      const ex = e.target.closest('[data-expand]');
      if (ex) { const box = ex.closest('[data-row]'), on = !box.hasAttribute('data-open'); box.toggleAttribute('data-open', on); ex.setAttribute('aria-expanded', on); }
      const ed = e.target.closest('[data-edit]');
      if (ed) openEdit(ed.dataset.edit);
      const del = e.target.closest('[data-del]');
      if (del) { const go = () => { SE.deleteExpense(del.dataset.del); SE.toast(t('exp.deletedToast'), { icon: 'trash' }); }; cfg.onDelete && !SE.reduced() ? cfg.onDelete(del, go) : go(); }
      const rs = e.target.closest('[data-restore]');
      if (rs) { flash = rs.dataset.restore; SE.restoreExpense(rs.dataset.restore); SE.toast(t('exp.restored'), { icon: 'undo' }); }
      const rm = e.target.closest('[data-remind]');
      if (rm) { rm.disabled = true; SE.toast(t('group.reminded', { name: SE.first(rm.dataset.remind) }), { icon: 'send' }); }
      if (e.target.closest('#mark-all')) { SE.notifications.forEach((n) => (n.read = true)); SE.closeMenu(false); shell(SE.route()); }
    });

    SE.on('route', () => render()); SE.on('render', () => render());
    SE.on('data', () => setTimeout(() => { render({ keep: keepNext }); keepNext = true; }, 350));
    SE.on('lang', () => { if (expenseDlg.open) ef.repaint(); });
    SE.boot();
    return { render };
  }

  window.Kit = { start, av, signed, actText, mine, routeGroup, palButtons, PALS };
})();
