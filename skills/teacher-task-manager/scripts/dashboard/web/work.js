/* 학교 업무 (owner 2026-12-25; step 4, docs/design/merged-parts/build-step-4.en.md): the window. This file is its frame:
   the menu, which page is shown, and what every page shares. A page is a file of its own (work-students.js, …) that
   registers itself:

     TMWork.page(id, { title, group: 'all' | 'duty', icon, first, show(work), component })
       first        the row stands above those without it
       show(work)   whether this person has the row; work is the server's list ('requests', the duties held, 'homeroom')
       component    drawn in the frame with { opts, me, school, work, target, say, frame }
                      target   { id, n } what a notice or Home asked to open on this page (n counts the jumps); empty once
                               a menu row was pressed
                      say      a line that goes away by itself
                      keep     an object that lives as long as the window: what a page must still have after another row was shown
                      count    count(n): the number on the page's own menu row, as the page knows it now
                      frame    TMWork.useFrame(p, { busy, readAt, who, band, reload }): the page's part of the frame

   A menu row is there only while its page is registered and shown for the person. The rows of everybody come first, then a
   line and 「업무 담당자」 with the duties (docs/design/merged-parts/duty-screens/meal-duty.png, built-list.png).

   Server: POST /v1/data/school-work/read { action: 'mine' } answers who is on screen, the list `work` and the numbers on
   the rows, `counts` by row (src/work/index.js).
   C6: a read that failed is said so and the last answer stays. C7: one press is one request id; an answer that did not
   come is never sent again, the page reads again. No sentence explains use (UI-NO-EXPLAIN-01); a row is one line.
   The parts are those of 수업 시간표 관리 (shared/tt-parts.js, tt.css); on a tablet this is a screen of the teacher's page
   (public/teacher/tablet.js Work), told by TT.Parts.WEB.
   TMSchoolWork.mount(root, opts): dataCall(route, body) -> { status, body, unknown }, bridge(name, ...args), onClose(),
   tab, id (what to open on), home() (the tablet's 「홈」), onDialog(open) (whether a popup is open: the tablet's Back closes it with
   back()). Answers { close, jump(section, id), back() }.

   A popup with something typed in it asks once before Esc, the dark part, Back or a jump throws it away (useGuard); a jump waits
   until no such popup is open. */
(function () {
  'use strict';
  const { h, render } = window.preact;
  const { useState, useEffect, useLayoutEffect, useRef } = window.preactHooks;
  const P = window.TMTT.Parts;
  const { html, Btn, Frame, Empty } = P;
  const ROUTE = '/v1/data/school-work';
  // The two addresses of the module: `ask` for a read, `send` for a write (one press, one request id). Null: no answer.
  const post = async (opts, route, body) => { try { return await opts.dataCall(route, body); } catch (_) { return null; } };
  const ask = (opts, action, payload = {}) => post(opts, ROUTE + '/read', { action, payload });
  const send = (opts, action, payload, requestId = requestKey()) => post(opts, ROUTE, { action, requestId, payload });

  const T = {
    window: '학교 업무', menu: '학교 업무 화면', group: '업무 담당자', again: '다시 읽기', reading: '읽는 중…',
    failed: '학교 업무를 읽지 못했어요.',
    unsure: '저장됐는지 확인하지 못했어요. 다시 눌러 주세요.', before: '앞에서 누른 내용으로 이미 저장됐어요.', beforeEdit: '앞에서 누른 내용은 저장됐어요. 지금 내용으로 바꾸려면 다시 눌러 주세요.',
    leave: '저장하지 않고 닫을까요?', leaveGone: '입력한 내용이 사라져요.', stay: '계속 고치기', close: '닫기',
    denied: '학교 관리자가 등록한 선생님만 볼 수 있어요.', none: '맡은 업무가 없어요.', saved: '엑셀 파일을 저장했어요.', saveFailed: '엑셀 파일을 저장하지 못했어요.',
  };
  const requestKey = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, '0')).join('');
  const clock = () => { const d = new Date(); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  const lost = reply => !reply || reply.unknown || !reply.status || reply.status >= 500;
  const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const Select = ({ value, set, options, label, disabled }) => html`<select class="tt-select tt-short" aria-label=${label} value=${value} disabled=${disabled}
    onChange=${e => set(e.target.value)}>${options.map(([v, text]) => html`<option value=${v} selected=${String(v) === String(value)}>${text}</option>`)}</select>`;

  // Any table as an xlsx: the PC's save dialog, or a download on a tablet. Rows of texts and numbers. A title a teacher typed
  // may hold letters that no file name takes (bridge.py work_table_save): they become a space.
  async function saveTable(opts, say, sheet, file, rows) {
    const plain = (text, max) => text.replace(/[^\p{L}\p{N}_ ·-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, max).trim() || T.window;
    const name = plain(file.replace(/\.xlsx$/, ''), 60) + '.xlsx', tab = plain(sheet, 31);
    if (P.WEB) { try { const X = window.TMXlsxExport; X.download(X.workbook([[tab, rows.map(r => r.map(String))]]), name); say(T.saved); } catch (_) { say(T.saveFailed); } return; }
    let out = null;
    try { out = await opts.bridge('work_table_save', name, tab, rows); } catch (_) { out = null; }
    if (out && out.saved) say(T.saved); else if (!out || !out.cancelled) say(T.saveFailed);
  }

  // The saves of one form that is being made (C7). While the answer of a save is not known, the next press of the same command goes
  // out under the same request id, whatever the form says by then: the server saves it, or answers what it saved the first time,
  // or, for other contents, 409 stale. `noted` is what the page wants to have again then: `before` has it for every earlier press.
  // Such a stale stays held until the page has looked at what is saved and calls forget(); so does closing the form.
  function saver(opts) {
    let held = {};
    return {
      forget(action) { if (action) delete held[action]; else held = {}; },
      async send(action, payload, noted = null) {
        const box = held, now = box[action] || (box[action] = { id: requestKey(), noted: [] }), before = [...now.noted];
        now.noted.push(noted);
        const reply = await send(opts, action, payload, now.id);
        if (!lost(reply) && !(before.length && reply.body && reply.body.error === 'stale')) delete box[action];
        return { reply, before };
      },
    };
  }
  // A make that was answered stale: was an earlier press of it saved? rows(body): the ids of what the list has; before[0]: those it
  // had at the first press. null: the list could not be read. `put` shows the list that was read.
  async function madeBefore(read, put, rows, before) {
    const reply = await read();
    if (!reply || reply.status !== 200) return null;
    put(reply.body);
    return before.length > 0 && rows(reply.body).some(id => !before[0].includes(id));
  }

  // The popups with something typed in them, the outermost first, and the jump that waits for them.
  const guards = [];
  let waiting = null;
  const jumpTo = go => { if (!guards.length) { go(); return; } waiting = go; guards[0](); };
  // dirty: something would be lost; close(): throws it away. quiet: a jump waits without a question (a save that runs, 현장 서명).
  // Answers [leave, question]: leave(go = close) for the ways out that ask, and the question to draw behind the popup.
  function useGuard(dirty, close, quiet = false) {
    const [out, setOut] = useState(null), latest = useRef(null);
    latest.current = () => { if (!quiet && !out) setOut({ go: close }); };
    useEffect(() => {
      setOut(null);
      if (!dirty) return undefined;
      const me = () => latest.current();
      guards.push(me);
      return () => { guards.splice(guards.indexOf(me), 1); if (!guards.length && waiting) { const go = waiting; waiting = null; setTimeout(go, 0); } };
    }, [dirty]);
    const leave = (go = close) => { if (out) return; if (dirty) setOut({ go }); else go(); }, stay = () => setOut(null);
    return [leave, out && dirty ? html`<${P.Popup} key="leave" title=${T.leave} onClose=${stay} foot=${html`<${Btn} data-autofocus onClick=${stay}>${T.stay}<//><${Btn} primary onClick=${() => { setOut(null); out.go(); }}>${T.close}<//>`}><p class="tt-say">${T.leaveGone}</p><//>` : null];
  }

  // A button that was pressed and answered rests for two seconds, so that a quick second press does not send again: [resting, rest].
  function useRest() {
    const [on, set] = useState(false), timer = useRef(0);
    useEffect(() => () => clearTimeout(timer.current), []);
    return [on, () => { set(true); clearTimeout(timer.current); timer.current = setTimeout(() => set(false), 2000); }];
  }

  const pages = new Map();
  const page = (id, def) => { pages.set(id, { group: 'all', icon: 'list', show: () => true, ...def, id }); };

  // One read a page shows: { data, busy, readAt, trouble: null | 'read' | 'denied' }. `ask(data)` posts it, `good(body)` says
  // whether the answer is one. A read that failed keeps the last answer; a refusal (403) clears it. `put(data)` takes the
  // answer of a write. After the page is gone nothing is set (`live()`).
  function useRead(ask, good) {
    const [S, setS] = useState({ data: null, busy: true, readAt: '', trouble: null });
    const state = useRef(S), alive = useRef(true);
    state.current = S;
    const read = async () => {
      setS({ ...state.current, busy: true });
      let reply = null;
      try { reply = await ask(state.current.data); } catch (_) { reply = null; }
      if (!alive.current) return false;
      const ok = !!reply && reply.status === 200 && !!reply.body && good(reply.body), refused = !!reply && reply.status === 403;
      setS(ok ? { data: reply.body, busy: false, readAt: clock(), trouble: null }
        : { data: refused ? null : state.current.data, busy: false, readAt: state.current.readAt, trouble: refused ? 'denied' : 'read' });
      return ok;
    };
    useEffect(() => { read(); return () => { alive.current = false; }; }, []);
    return { ...S, read, put: data => setS({ data, busy: false, readAt: clock(), trouble: null }), live: () => alive.current };
  }

  // What a page says in the frame. band: { text, warn?, again? } (again: with [다시 읽기]).
  function useFrame(p, { busy = false, readAt = '', who = '', band = null, reload = null }) {
    p.frame.reload.current = reload;
    useLayoutEffect(() => { p.frame.set({ page: p.id, busy, readAt, who, band }); },
      [p.id, busy, readAt, who, band && band.text, band && !!band.warn, band && !!band.again]);
  }

  function Screen({ opts, target: asked }) {
    // A jump from outside waits for a popup with something typed in it.
    const [target, setTarget] = useState(asked), keep = useRef({}).current;
    useEffect(() => { if (asked.n !== target.n) jumpTo(() => setTarget(asked)); }, [asked.n]);
    const mine = useRead(() => ask(opts, 'mine'), body => Array.isArray(body.work));
    const [section, setSection] = useState(target.section || ''), [taken, setTaken] = useState(0);
    const [head, setHead] = useState({});
    // The numbers a page read after the last read of the menu.
    const [newer, setNewer] = useState({});
    useEffect(() => { setNewer({}); }, [mine.data]);
    const [toast, setToast] = useState(null);
    const toasts = useRef(0), reload = useRef(null);
    const say = text => setToast({ text, n: ++toasts.current });
    useEffect(() => {
      if (!toast) return undefined;
      const timer = setTimeout(() => setToast(null), 2600);
      return () => clearTimeout(timer);
    }, [toast]);
    useEffect(() => { if (target.n) setSection(target.section); }, [target.n]);

    const work = mine.data ? mine.data.work : [];
    const rows = mine.data ? [...pages.values()].filter(d => d.show(work)).sort((a, b) => !!b.first - !!a.first) : [];
    const now = rows.find(d => d.id === section) || rows[0] || null;
    const row = (d, cls) => { const count = newer[d.id] ?? mine.data.counts?.[d.id] ?? 0; return { id: d.id, icon: d.icon, title: d.title, cls, count, tip: count + '건' }; };
    const all = rows.filter(d => d.group !== 'duty'), duty = rows.filter(d => d.group === 'duty');
    const groups = [...(all.length ? [{ id: 'all', title: '', rows: all.map(d => row(d, 'wk-top')) }] : []),
      ...(duty.length ? [{ id: 'duty', icon: 'me', title: T.group, cls: all.length ? 'wk-line' : '', rows: duty.map(d => row(d, all.length ? 'wk-top' : '')) }] : [])];

    // The page's words belong to that page: another one starts without them.
    const say2 = now && head.page === now.id ? head : {};
    const own = mine.trouble === 'read' ? { text: T.failed, again: true } : null, band = own || say2.band || null;
    const again = () => { mine.read(); if (reload.current && !own) reload.current(); };
    const bands = !band ? null : html`<div class=${'att-band tt-band ' + (band.warn ? 'att-warn' : 'att-muted')} role=${band.warn ? 'alert' : 'status'}>
      <span>${band.text}</span>${band.again ? html`<span class="tt-sp"></span><${Btn} disabled=${mine.busy || say2.busy} onClick=${again}>${T.again}<//>` : null}</div>`;
    const props = now ? { id: now.id, opts, me: mine.data.me, school: mine.data.school, work, say, keep, count: n => setNewer(old => ({ ...old, [now.id]: n })), frame: { set: setHead, reload },
      target: target.section === now.id && taken <= target.n ? { id: target.id, n: target.n } : { id: '', n: 0 } } : null;
    return html`<div class="tt-root wk-root"><${Frame} dock=${true} v=${null} who=${say2.who || ''} label=${T.menu} groups=${groups} section=${now ? now.id : ''}
      show=${id => { setSection(id); setTaken(target.n + 1); }} sayOff=${() => {}} title=${now ? now.title : T.window} busy=${mine.busy || !!say2.busy} readAt=${say2.readAt || ''}
      reload=${again} home=${opts.home || null} bands=${bands} toast=${toast}>
      ${now ? html`<${now.component} key=${now.id} ...${props} />`
        : mine.data ? html`<${Empty}>${T.none}<//>`
        : mine.trouble === 'denied' ? html`<${Empty}>${T.denied}<//>`
        : mine.busy ? html`<p class="tt-loading" role="status">${T.reading}</p>` : null}<//></div>`;
  }

  window.TMWork = { T, ask, send, page, pages, useRead, useFrame, requestKey, clock, lost, range, Select, saveTable, saver, madeBefore, useGuard, useRest };
  window.TMSchoolWork = {
    mount(root, opts) {
      let target = { section: typeof opts.tab === 'string' ? opts.tab : '', id: typeof opts.id === 'string' ? opts.id : '', n: 0 };
      const draw = () => render(h(Screen, { opts, target }), root);
      P.popups.told = opts.onDialog || null;
      draw();
      return { close: opts.onClose, jump(section, id = '') { target = { section, id, n: target.n + 1 }; draw(); },
        // Back closes what Esc closes: an open menu, a photo, or the top popup (which asks, or stays while it saves).
        back() { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); },
        unmount() { waiting = null; P.popups.told = null; render(null, root); waiting = null; } };
    },
  };
})();
