/* 수업 시간표 관리 (TT-REBUILD-01): the parts every page is built from.
   The window frame is the frame of the other tool windows (attendance.css .att-win / .att-menu rules): a left menu of
   bold group rows that are not pressed and rows under them, the title with the grey identity text, the read time and ↻.
   The groups never collapse (owner 2026-12-14). Colours are the --tm-* tokens only (DESIGN-01). */
(function () {
  'use strict';
  const TT = window.TMTT = window.TMTT || {};
  const { h, render, Fragment } = window.preact;
  const { useState, useEffect, useLayoutEffect, useRef } = window.preactHooks;
  const html = window.htm.bind(h);
  const X = TT.Text, C = TT.Core;
  /* TABLET-PC-PAGES-02 (owner 2026-12-17 「태블릿 도우미랑 시간표도 PC 화면으로 만들어」): these pages are also shown on a tablet's
     browser page (public/teacher/tablet.js; window.TMWeb is set there and does not exist in the Windows app, where nothing
     is different). There the frame has a 「홈」 row (the page has no window to close), and saving a file to the computer
     stays where it is, grey with 「PC 전용」; a press says WEB.pcOnly. */
  const WEB = window.TMWeb || null;
  const PcTag = () => html`<span class="att-pc-tag">PC 전용</span>`;

  /* ---------- icons (24 grid, lines, as the app's other icons) ---------- */
  const ICONS = {
    menu: 'M4 7h16M4 12h16M4 17h16',
    home: 'M3 11l9-8 9 8M5.500 9.500V20h13V9.500M10 20v-6h4v6',
    me: 'M12 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM5 20c1-4 4-5.500 7-5.500s6 1.500 7 5.500',
    grid: 'M5.500 4.500h13a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-11a2 2 0 0 1 2-2zM3.500 10h17M9 4.500v15M15 4.500v15',
    class: 'M4 19V8l8-4 8 4v11M4 19h16M9 19v-5h6v5',
    swap: 'M4 8h14l-3-3M20 16H6l3 3',
    bell: 'M6 17V11a6 6 0 0 1 12 0v6l1.500 2h-15zM10 21h4',
    room: 'M5 20V5h10v15M15 9h4v11M3 20h18M9 12v1',
    send: 'M21 3L10 14M21 3l-7 18-4-7-7-4z',
    list: 'M8 6h12M8 12h12M8 18h12M4 6h.010M4 12h.010M4 18h.010',
    cal: 'M5.500 5h13a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM3.500 10h17M8 3v4M16 3v4',
    calp: 'M5.500 5h13a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM3.500 10h17M8 3v4M16 3v4M12 13v4M10 15h4',
    pen: 'M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3',
    eye: 'M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12zM12 14.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z',
    sum: 'M5 20V10M12 20V4M19 20v-7',
    inbox: 'M4 13l2-8h12l2 8v6H4zM4 13h5l1 2h4l1-2h5',
    flag: 'M5 21V4M5 5h11l-2 3.500 2 3.500H5',
    table: 'M5.500 4.500h13a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-11a2 2 0 0 1 2-2zM3.500 9.500h17M3.500 14.500h17M9 9.500v10',
    down: 'M12 4v11M7 11l5 5 5-5M5 20h14',
    people: 'M9 12a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 19c.800-3 3-4.500 6-4.500s5.200 1.500 6 4.500M16 6.500a3 3 0 0 1 0 5.500M18 14.800c1.800.600 2.700 2 3 4.200',
    doc: 'M7 3.500h7l4 4V20.500H7zM14 3.500v4h4M10 12h5M10 16h5',
    folder: 'M3.500 7V19h17V9h-8l-2-2.500h-7z',
    reload: 'M21 12a9 9 0 1 1-2.640-6.360L21 8M21 3v5h-5'
  };
  const Icon = ({ name, cls }) => html`<svg class=${cls || 'att-menu-ic'} viewBox="0 0 24 24" aria-hidden="true"><path d=${ICONS[name] || ''} /></svg>`;

  /* ---------- small pieces ---------- */
  const Btn = ({ primary, ground, children, why, ...rest }) => html`<button type="button"
    class=${'tt-btn' + (primary ? ' primary' : '') + (ground ? ' ground' : '')} title=${why || null} ...${rest}>${children}</button>`;
  const Chip = ({ tone, title, children }) => html`<span class=${'tt-chip' + (tone ? ' ' + tone : '')} title=${title || null}>${children}</span>`;
  const Card = ({ title, small, right, children, cls }) => html`<section class=${'tt-card' + (cls ? ' ' + cls : '')}>
    ${title ? html`<h3 class="tt-h3">${title}${small != null && small !== '' ? html`<small>${small}</small>` : null}${right ? html`<span class="tt-sp"></span>${right}` : null}</h3>` : null}
    ${children}</section>`;
  const Empty = ({ children }) => html`<section class="tt-card tt-empty"><b>${children}</b></section>`;
  const Sub = ({ children, cls }) => html`<span class=${'tt-sub' + (cls ? ' ' + cls : '')}>${children}</span>`;
  // The reason beside a control that cannot be used: always words on the page, never a tooltip only.
  const Why = ({ children, tone }) => children ? html`<p class=${'tt-why' + (tone ? ' ' + tone : '')}>${children}</p>` : null;
  const KV = ({ rows }) => html`<dl class="tt-kv">${rows.filter(Boolean).map(([k, v]) => html`<dt>${k}</dt><dd>${v}</dd>`)}</dl>`;
  // 지금 / 바꾼 뒤: one row a lesson, the changed value bold.
  const BA = ({ head, rows }) => html`<table class="tt-ba"><thead><tr>${(head || [X.ba.what, X.ba.now, X.ba.next]).map(t => html`<th>${t}</th>`)}</tr></thead>
    <tbody>${rows.map(r => html`<tr>${r.map((cell, i) => html`<td class=${i === r.length - 1 && r.length > 2 ? 'new' : ''}>${cell}</td>`)}</tr>`)}</tbody></table>`;

  const classLabel = l => C.groupsOf(l).map(g => X.classShort(l.grade, g)).join(' · ');
  const classLong = l => C.groupsOf(l).map(g => X.classOf(l.grade, g)).join(' · ');
  // '12/16(수) 3교시 10:50 – 11:40'
  const whenOf = (l, withTime = true) => C.mdw(l.day) + ' ' + X.period(l.period) + (withTime && l.startAt && !l.estimatedTime ? ' ' + C.hm(l.startAt) + ' – ' + C.hm(l.endAt) : '');
  const slotOf = l => C.mdw(l.day) + ' ' + X.period(l.period);

  /* ---------- week header: bold dates and the three grey buttons (owner 2026-12-13) ---------- */
  // label: what the bold text says when the page shows a range of its own (공개); 이번 주 then stays pressable.
  // `move.near(week, n)`: the week one step before or after that can be shown, or null (the window's `move` knows
  // the other terms of the school); `move.now()`: the week of today.
  function WeekHead({ v, week, move, children, label }) {
    const now = move.now ? move.now() : C.defaultWeek(v);
    const near = n => move.near ? move.near(week, n) : C.canMove(v, week, n) ? C.add(week, n * 7) : null;
    const prev = near(-1), next = near(1);
    return html`<div class="tt-week">
      <b>${label || C.md(week) + ' – ' + C.md(C.add(week, 4))}</b>${children}<span class="tt-sp"></span>
      <${Btn} disabled=${!prev} onClick=${() => move(prev)}>${X.week.prev}<//>
      <${Btn} disabled=${week === now && !label} onClick=${() => move(now)}>${X.week.now}<//>
      <${Btn} disabled=${!next} onClick=${() => move(next)}>${X.week.next}<//>
    </div>`;
  }

  /* ---------- the week grid ----------
     cell(day, period) -> null (empty) or { b, s, tags: [{ t, tone }], cls, pick, picked, label, off }
       pick   pressing the cell; without it the cell is text
       off    the cell cannot be chosen (its reason is in `s`)
     empty(day, period) -> { pick, picked, label } for an empty cell that can be pressed (교실 예약)
     holiday(day) -> a label when the whole day is a day off.
     heads: five column names for a frame of weekdays without dates (기초 시간표); cell and empty then get 1..5 for the day. */
  // headPick(weekday) and periodPick(period) make the day names and the period numbers buttons (이동/배정금지: a whole
  // day, or one period of every day); a cell's `tip` is its tooltip.
  // dayTimes(day, period): the start time of a day that has times of its own; shown small in the cell when it is
  // not the time of the left column (week-06).
  function Grid({ week, today, periods, times, dayTimes, cell, empty, holiday, small, lunch, heads, headPick, periodPick }) {
    const days = heads ? [1, 2, 3, 4, 5] : C.weekDays(week);
    const off = days.map(d => holiday ? holiday(d) : '');
    const box = c => html`${(c.tags || []).map(t => html`<em class=${'tt-tg ' + (t.tone || '')}>${t.t}</em>`)}<b title=${c.b}>${c.b}</b>${c.s ? html`<span>${c.s}</span>` : null}`;
    return html`<table class=${'tt-grid' + (small ? ' sm' : '')}>
      <thead><tr><th></th>${days.map((d, i) => html`<th class=${d === today ? 'tdy' : ''} aria-current=${d === today ? 'date' : null}>${heads && headPick ? html`<button type="button" class="tt-hb" title=${headPick.tip || null} onClick=${() => headPick(i + 1)}>${heads[i]}</button>`
        : heads ? heads[i] : '월화수목금'[i] + ' ' + C.md(d)}</th>`)}</tr></thead>
      <tbody>${periods.map((p, row) => html`
        ${lunch && lunch.after === p - 1 ? html`<tr class="lunch"><td colspan="6">${lunch.label}</td></tr>` : null}
        <tr><td class="ph">${periodPick ? html`<button type="button" class="tt-hb" aria-label=${X.period(p)} title=${periodPick.tip || null} onClick=${() => periodPick(p)}>${p}</button>` : p}${times && times.get(p) ? html`<i>${times.get(p)}</i>` : null}</td>
        ${days.map((d, i) => {
          if (off[i]) return row === 0 ? html`<td class="hol" rowspan=${periods.length}>${off[i]}</td>` : null;
          const c = cell(d, p), tdy = d === today ? ' today' : '';
          if (!c) {
            const e = empty ? empty(d, p) : null;
            if (!e) return html`<td class=${'none' + tdy}></td>`;
            return html`<td class=${'free' + (e.picked ? ' pick' : '') + tdy}><button type="button" class="tt-cell" aria-pressed=${e.picked ? 'true' : 'false'} aria-label=${e.label} onClick=${e.pick}></button></td>`;
          }
          const cls = (c.cls || '') + (c.picked ? ' pick' : '') + (c.off ? ' cant' : '') + tdy;
          const own = dayTimes ? dayTimes(d, p) : '', odd = own && times && times.get(p) && own !== times.get(p) ? own : '';
          return html`<td class=${cls + (odd ? ' own' : '')} title=${c.tip || null}>${odd ? html`<i class="tt-ct">${odd}</i>` : null}${c.pick && !c.off
            ? html`<button type="button" class="tt-cell" aria-pressed=${c.picked ? 'true' : 'false'} aria-label=${c.label || null} onClick=${c.pick}>${box(c)}</button>`
            : html`<div class="tt-cell">${box(c)}</div>`}</td>`;
        })}</tr>`)}</tbody></table>`;
  }

  /* ---------- a row that opens under itself (nothing replaces the page, owner 2026-12-13) ---------- */
  // `lead`: something in front of the row that is not part of its button (a tick box). Such a row is one line: its
  // text is cut with … and stands whole in the tooltip (NO-WRAP-01).
  function Row({ open, toggle, kind, text, chips, time, bold, lead, children }) {
    const head = html`<button type="button" class=${'tt-row' + (bold ? ' un' : '')} aria-expanded=${open ? 'true' : 'false'} onClick=${toggle}>
        <span class="tt-car" aria-hidden="true"></span><b>${kind}</b><span class="tt-row-t" title=${lead && typeof text === 'string' ? text : null}>${text}</span><span class="tt-sp"></span>${chips}${time ? html`<${Sub}>${time}<//>` : null}
      </button>`;
    return html`<div class=${'tt-entry' + (open ? ' open' : '')}>
      ${lead ? html`<div class="tt-rowx tt-one">${lead}${head}</div>` : head}
      ${open ? html`<div class="tt-open">${children}</div>` : null}
    </div>`;
  }

  /* ---------- the ⋮ menu (MORE-MENU-01): items that cannot be used stay, grey, and say why ---------- */
  function More({ items, label }) {
    const [open, setOpen] = useState(false);
    const box = useRef(null), dots = useRef(null);
    // An item goes away with the menu: the focus is on the ⋮ before its command runs, so a popup it opens gives it back there.
    const shut = () => { setOpen(false); if (dots.current) dots.current.focus(); };
    useLayoutEffect(() => {
      if (!open) return undefined;
      const away = e => { if (!box.current || !box.current.contains(e.target)) setOpen(false); };
      // Esc closes the menu alone: nothing the page listens for (a move, a choice of several) ends with it.
      const esc = e => { if (e.key === 'Escape') { e.stopImmediatePropagation(); shut(); } };
      document.addEventListener('mousedown', away);
      document.addEventListener('keydown', esc, true);
      popups.menus.push(shut); tell();
      return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc, true); popups.menus = popups.menus.filter(x => x !== shut); tell(); };
    }, [open]);
    return html`<span class="tt-more" ref=${box}>
      <button type="button" class="att-more" ref=${dots} aria-haspopup="menu" aria-expanded=${open ? 'true' : 'false'} aria-label=${label || X.more} title=${label || X.more} onClick=${() => setOpen(!open)}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="1.800"/><circle cx="12" cy="12" r="1.800"/><circle cx="12" cy="19" r="1.800"/></svg></button>
      ${open ? html`<div class="tt-pop" role="menu">${items.map(it => it.line ? html`<div class="tt-pop-line"></div>`
        : html`<button type="button" role="menuitem" class=${it.off ? 'off' : ''} aria-disabled=${it.off ? 'true' : null} title=${it.off ? it.why : null}
            onClick=${() => { shut(); if (it.off) { if (it.say) it.say(it.why); } else it.run(); }}>${it.text}${it.pc ? html`<${PcTag} />` : null}</button>`)}</div>` : null}
    </span>`;
  }

  /* ---------- pages of ten (LIST-PAGE-01): numbers are buttons, 이전 · 다음 are words ----------
     LIST-PAGE-02 (owner 2026-12-18 「계속 늘어날수록 페이지가 아래로 넘어가지 않게 … < 1,2,3 ... >」): with `arrows` the ends
     are the plain glyphs ‹ › (「‹ 1 2 3 ›」) and `label` names the pager. `focus` is the id of the row that is open: the
     page goes to that row when it changes, so a request opened from a notice is on screen. */
  function Pages({ rows, draw, size = 10, arrows, label, focus }) {
    const [page, setPage] = useState(0);
    useEffect(() => { const i = focus ? rows.findIndex(r => r.id === focus) : -1; if (i >= 0) setPage(Math.floor(i / size)); }, [focus]);
    const last = Math.max(0, Math.ceil(rows.length / size) - 1), at = Math.min(page, last);
    if (arrows) return html`${rows.slice(at * size, at * size + size).map(draw)}
      ${last > 0 ? html`<nav class="tt-pages" aria-label=${label}>
        <button type="button" class="word arrow" aria-label=${X.pagePrev} disabled=${at === 0} onClick=${() => setPage(at - 1)}>‹</button>
        ${Array.from({ length: last + 1 }, (_, i) => html`<button type="button" aria-current=${i === at ? 'page' : null} aria-label=${(i + 1) + '쪽'} onClick=${() => setPage(i)}>${i + 1}</button>`)}
        <button type="button" class="word arrow" aria-label=${X.pageNext} disabled=${at === last} onClick=${() => setPage(at + 1)}>›</button>
      </nav>` : null}`;
    return html`${rows.slice(at * size, at * size + size).map(draw)}
      ${last > 0 ? html`<div class="tt-pages">
        <button type="button" class="word" disabled=${at === 0} onClick=${() => setPage(at - 1)}>${X.pagePrev}</button>
        ${Array.from({ length: last + 1 }, (_, i) => html`<button type="button" aria-current=${i === at ? 'page' : null} onClick=${() => setPage(i)}>${i + 1}</button>`)}
        <button type="button" class="word" disabled=${at === last} onClick=${() => setPage(at + 1)}>${X.pageNext}</button>
      </div>` : null}`;
  }

  /* ---------- a popup window ----------
     Owner 2026-12-18: 「좌측 메뉴를 눌렀을 때 … 그냥 메인 창에 뜨는 거고, 그 메인 창에서 무언가를 눌렀을 때 결과는 무조건 팝업」.
     What a press on a page asks for (a preview, a reading, a run of saves) opens here with the next step that belongs to
     it in the foot. It is drawn over the whole window, outside the page (into the frame's .tt-app, the classes of the
     attendance dialogs), and the window behind it is inert while it is open.
       title   the action's own name
       foot    the buttons of the next step; the confirming one is the only dark blue one (BTN-SURFACE-01)
       busy    a command started here is running: Esc and the dark part do not close it
       size    'mid' | 'wide' (default: the width of the other dialogs)
     The keyboard focus goes in ([data-autofocus] first) and comes back to what was pressed. Long contents scroll inside;
     the box never grows past the window. */
  let popupSeq = 0, lastFocus = null;
  // The popups that stand open, the top one last: a question over a popup (work.js useGuard) makes that popup inert, not the
  // window again. `popups.told(open)` hears whether one, or a ⋮ menu, is open (the Back layer of a window on a tablet);
  // `popups.back()` closes the top one as its own [닫기] does, so a popup that asks first asks here too.
  const popups = { open: [], menus: [], told: null, back() {
    const top = popups.open[popups.open.length - 1];
    if (popups.menus.length) popups.menus[popups.menus.length - 1]();
    else if (top && !top.ttProps.busy) top.ttProps.onClose();
  } };
  const tell = () => { if (popups.told) popups.told(popups.open.length + popups.menus.length > 0); };
  // The button that asked may have been turned off while its command ran, which takes the focus away from it: the last
  // element that had the focus is where the focus goes back.
  document.addEventListener('focusin', e => { lastFocus = e.target; }, true);
  const idle = () => !document.activeElement || document.activeElement === document.body;
  // A button that is still off (its window is reading) gets the focus when it is on again; nobody else's focus is taken.
  const focusBack = (el, tries) => {
    if (!el || !el.isConnected || typeof el.focus !== 'function' || !idle()) return;
    el.focus();
    if (document.activeElement !== el && tries > 0) setTimeout(() => focusBack(el, tries - 1), 150);
  };
  // Where the focus goes when the last popup is gone: what a popup was opened from may have gone with the popup under it
  // (a question over a popup closes both).
  let cameFrom = null;
  function PopupBox({ title, onClose, busy, size, children, foot }) {
    const box = useRef(null), live = useRef(null), down = useRef(null);
    const id = useRef('tt-dlg-' + (++popupSeq)).current;
    live.current = { onClose, busy };
    useEffect(() => {
      const el = box.current;
      const first = el && (el.querySelector('[data-autofocus]:not([disabled])') || el.querySelector('input:not([disabled]),select:not([disabled]),textarea:not([disabled])'));
      if (first) first.focus(); else if (el) el.focus();
      // Escape is for the top popup only.
      const key = e => { const top = popups.open[popups.open.length - 1]; if (e.key === 'Escape' && !live.current.busy && (!top || top.contains(box.current))) { e.preventDefault(); live.current.onClose(); } };
      document.addEventListener('keydown', key);
      return () => document.removeEventListener('keydown', key);
    }, []);
    // A field or a button that was turned off, or went away, takes the focus with it: it stays in the popup, on the box itself.
    useEffect(() => { const el = box.current, top = popups.open[popups.open.length - 1]; if (el && idle() && (!top || top.contains(el))) el.focus(); });
    // A run that ends here hands the focus to the button that now can be pressed.
    useEffect(() => {
      const el = box.current, ready = el && !busy && document.activeElement === el && el.querySelector('[data-autofocus]:not([disabled])');
      if (ready) ready.focus();
    }, [busy]);
    // Only a press that starts and ends on the dark part closes it (a selection dragged out of the box does not). The second
    // press of a double-click that opened the popup is none: it was meant for what lies below.
    return html`<div class="att-dlg-ov tt-dlg-ov" onMouseDown=${e => { down.current = e.target; }}
      onClick=${e => { if (e.target === e.currentTarget && down.current === e.currentTarget && !busy && !(e.detail > 1)) onClose(); }}>
      <div class=${'att-dlg tt-dlg' + (size === 'wide' ? ' att-dlg-wide' : size === 'mid' ? ' tt-dlg-mid' : '')} role="dialog" aria-modal="true" aria-labelledby=${id}
        aria-busy=${busy ? 'true' : 'false'} tabindex="-1" ref=${box}>
        <h4 id=${id}>${title}</h4>
        <div class="tt-dlg-body">${children}</div>
        ${foot ? html`<div class="att-ov-foot">${foot}</div>` : null}
      </div></div>`;
  }
  function Popup(props) {
    const anchor = useRef(null), host = useRef(null);
    useLayoutEffect(() => {
      const app = anchor.current && anchor.current.closest('.tt-app') || document.body;
      const shell = app.querySelector(':scope > .att-modal');
      const back = idle() ? lastFocus : document.activeElement;
      const el = document.createElement('div');
      el.ttProps = props;
      app.appendChild(el);
      host.current = el;
      if (shell) shell.inert = true;
      for (const under of popups.open) under.inert = true;
      popups.open.push(el); tell();
      return () => {
        render(null, el);
        el.remove();
        host.current = null;
        popups.open = popups.open.filter(x => x !== el);
        const top = popups.open[popups.open.length - 1];
        if (top) top.inert = false; else if (shell) shell.inert = false;
        tell();
        if (back && back.isConnected) cameFrom = back;
        focusBack(cameFrom, 12);
      };
    }, []);
    useLayoutEffect(() => { if (host.current) { host.current.ttProps = props; render(h(PopupBox, props), host.current); } });
    return html`<i hidden ref=${anchor}></i>`;
  }

  /* ---------- a band in the window's own title row ----------
     No answer came, or a page could not be read. It lies over the free middle of the row, from the end of the page's name to the
     time of the last read, so it is always in view, covers no control and moves nothing. */
  function HeadBand({ children }) {
    const anchor = useRef(null), host = useRef(null), [bare, setBare] = useState(false);
    useLayoutEffect(() => {
      const app = anchor.current && anchor.current.closest('.tt-app'), head = app && app.querySelector('.att-head');
      if (!head) { setBare(true); return undefined; }
      const el = document.createElement('div'), title = head.querySelector('.att-title'), read = head.querySelector('.att-save');
      const place = () => {
        const box = head.getBoundingClientRect(), name = document.createRange();
        name.selectNodeContents(title.firstChild || title);
        el.style.left = Math.ceil(name.getBoundingClientRect().right - box.left) + 12 + 'px';
        el.style.right = Math.ceil(box.right - read.getBoundingClientRect().left) + 12 + 'px';
      };
      el.className = 'tt-headband';
      head.appendChild(el);
      host.current = el;
      place();
      const seen = new ResizeObserver(place);
      seen.observe(head); seen.observe(read);
      return () => { seen.disconnect(); render(null, el); el.remove(); host.current = null; };
    }, []);
    useLayoutEffect(() => { if (host.current) render(h(Fragment, null, children), host.current); });
    return html`<i hidden class="tt-headat" ref=${anchor}></i>${bare ? children : null}`;
  }

  /* ---------- the window frame ---------- */
  function Frame({ v, groups, section, show, sayOff, title, busy, locked, readAt, reload, bands, toast, home, children, who: whoText, label, dock }) {
    // MENU-OVER-02 (owner 2026-12-18 「pc 앱도 무조건 덮개로 바꿔. 덮어야해. 메인 화면이 밀리면 안돼.」): the open menu lies over
    // the content at every width; the content never moves.
    // dock (학교 업무, picture confirmed by the owner 2026-12-25): a short menu that always stands beside the content.
    const narrow = !dock;
    // MENU-OPEN-FIRST-01 (owner 2026-12-15): the first scene has the menu open at any width.
    // MENU-STAY-OPEN-01 (owner 2026-12-17): only the ☰ button and, when the menu lies over the content, a press on the dark
    // part beside it fold the menu. A chosen row, Esc and a change of width do not.
    // TABLET-PC-PAGES-02: a tablet held upright starts with the menu folded, as the other windows do there (attendance.js).
    const [open, setOpen] = useState(!!dock || !(WEB && window.innerHeight > window.innerWidth));
    const ham = useRef(null), hover = useRef(0), byHover = useRef(false);
    const drawer = narrow && open, rail = !open;
    // MENU-HOVER-OPEN-01 / MENU-HOVER-CLOSE-01 (owner 2026-12-21): a mouse resting on the folded rail opens the menu; a menu
    // the mouse opened folds again when the mouse leaves it, unless ☰ was pressed on it (then it stays, MENU-STAY-OPEN-01).
    const enter = ev => {
      if (ev && ev.pointerType && ev.pointerType !== 'mouse') return;
      clearTimeout(hover.current);
      if (rail) hover.current = setTimeout(() => { byHover.current = true; setOpen(true); }, 180);
    };
    const leave = ev => {
      clearTimeout(hover.current);
      if (byHover.current && open && !(ev && ev.pointerType && ev.pointerType !== 'mouse')) hover.current = setTimeout(() => { byHover.current = false; setOpen(false); }, 300);
    };
    useEffect(() => { if (!open) byHover.current = false; }, [open]);
    useEffect(() => () => clearTimeout(hover.current), []);
    // A group whose name can be pressed (`fold`) opens and folds on its own: opening one never folds another, and the
    // choice is kept while the window lives. The group of the page on screen opens when that page is shown.
    const here = groups.find(g => g.rows.some(r => r.id === section))?.id || '';
    const [shown, setShown] = useState(() => new Set(here ? [here] : []));
    useEffect(() => { if (here) setShown(old => old.has(here) ? old : new Set(old).add(here)); }, [here]);
    const toggle = id => setShown(old => { const next = new Set(old); if (!next.delete(id)) next.add(id); return next; });
    // A group without a title is only its rows (학교 업무: what every teacher has stands first, without a heading).
    const head = g => {
      if (!g.title) return null;
      const name = html`<${Icon} name=${g.icon} /><span class="att-menu-nm"><span class="att-menu-t">${g.title}</span></span>`;
      return g.fold ? html`<button type="button" key=${'g-' + g.id} class="att-menu-row att-menu-grp fold" aria-expanded=${shown.has(g.id) ? 'true' : 'false'}
          aria-hidden=${rail ? 'true' : null} tabindex=${rail ? -1 : null} onClick=${() => toggle(g.id)}>${name}<span class="tt-car"></span></button>`
        : html`<div key=${g.id} class=${'att-menu-row att-menu-grp' + (g.cls ? ' ' + g.cls : '')} aria-hidden=${rail ? 'true' : null}>${name}</div>`;
    };
    const row = r => {
      const on = r.id === section;
      const name = r.title + (r.count && r.tip ? ' · ' + r.tip : '') + (r.pc ? ' · PC 전용' : '');
      return html`<button type="button" key=${r.id} data-tab=${r.id} aria-current=${on ? 'page' : null}
        class=${'att-menu-row att-menu-sub' + (on ? ' att-on' : '') + (r.off ? ' tt-menu-off' : '') + (r.cls ? ' ' + r.cls : '')} aria-disabled=${r.off ? 'true' : null}
        title=${r.count && r.tip || rail && r.pc ? name : rail ? r.title : null} aria-label=${name}
        onClick=${() => { if (r.off) sayOff(r); else show(r.id); }}>
        <${Icon} name=${r.icon} /><span class="att-menu-nm"><span class="att-menu-t">${r.title}</span><span class="att-menu-b" aria-hidden="true">${r.title}</span></span>
        ${r.count ? html`<span class="att-cnt">${r.count}</span>` : null}${r.pc && !rail ? html`<${PcTag} />` : null}</button>`;
    };
    // 학교 업무 (work.js) is another window in this frame: it says who is on screen and names its own menu.
    const who = whoText != null ? whoText : v && !v.needsConfirmation && v.school ? [v.school, v.me?.name, C.roleName(v)].filter(Boolean).join(' · ') : '';
    return html`<div class="tt-app att att-overlay att-win" aria-busy=${busy ? 'true' : 'false'}>
      <div class=${'att-modal att-win-shell' + (narrow ? ' att-win-narrow' : '')}>
        ${groups.length ? html`<nav class=${'att-menu' + (rail ? ' att-menu-rail' : drawer ? ' att-menu-drawer' : '')} aria-label=${label || X.menuLabel} onPointerEnter=${enter} onPointerLeave=${leave}>
          ${dock ? null : html`<button type="button" class="att-menu-ham" ref=${ham} title=${open ? X.menuClose : X.menuOpen} aria-label=${open ? X.menuClose : X.menuOpen}
            aria-expanded=${open ? 'true' : 'false'} onClick=${() => { if (byHover.current && open) { byHover.current = false; clearTimeout(hover.current); return; } setOpen(!open); }}><${Icon} name="menu" /></button>`}
          ${home ? html`<button type="button" class="att-menu-row att-menu-home" title=${rail ? X.home : null} onClick=${home}><${Icon} name="home" /><span class="att-menu-nm"><span class="att-menu-t">${X.home}</span></span></button>` : null}
          ${groups.map(g => html`${head(g)}${!g.fold || shown.has(g.id) ? g.rows.map(row) : null}`)}
        </nav>` : null}
        ${drawer && groups.length ? html`<div class="att-win-scrim" onClick=${() => setOpen(false)}></div>` : null}
        <div class="att-win-main" inert=${drawer && groups.length ? true : null}>
          <div class="att-head">
            ${home && !groups.length ? html`<${Btn} onClick=${home}>${X.home}<//>` : null}
            <h2 class="att-title">${title}${who ? html`<small class="att-title-sub">${who}</small>` : null}</h2>
            <span class="att-save">${readAt ? X.readAt(readAt) : ''}</span>
            ${reload ? html`<button type="button" class=${'att-refresh' + (busy ? ' att-checking' : '')} title=${X.reload} aria-label=${X.reload}
              aria-disabled=${busy || locked ? 'true' : 'false'} disabled=${busy || locked} onClick=${reload}><${Icon} name="reload" cls="att-refresh-ic" /></button>` : null}
          </div>
          ${bands}
          <div class="att-body tt-body">${children}</div>
        </div>
        ${toast ? html`<div class="att-toast att-toast-fade" role="status" key=${toast.n}>${toast.text}</div>` : null}
      </div>
    </div>`;
  }

  TT.Parts = { WEB, PcTag, html, Icon, Btn, Chip, Card, Empty, Sub, Why, KV, BA, WeekHead, Grid, Row, More, Pages, Popup, popups, HeadBand, Frame, classLabel, classLong, whenOf, slotOf };
})();
