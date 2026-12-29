/* 수업 시간표 관리 (TT-REBUILD-01): the window. It holds the one session with the server, the chosen page and week,
   the toast and the bands, and hands every page the same object `p` (see tt-mine.js).
   Props (tool-window.js gives them): call(route, body) -> { status, body, unknown }, close(), homeClass 'grade-group',
   initialSection, tick (Home says the roles changed), jumpTick (Home opened the window again on a page),
   openSettings() (opens 기본 설정 on Home; optional), openWork(section, id) (학교 업무; optional), saveFile(name, text) and saveTable(name, title, rows) (the window's native save dialog; optional),
   readSheet(name, base64) (the PC program reads a spreadsheet's cells; optional: a tablet has none),
   home() (TABLET-PC-PAGES-02: only a tablet's page gives it; the frame then has a 「홈」 row).
   The window reads again after a write, on tick, on jumpTick and when it gets the focus back after a minute. No polling. */
(function () {
  'use strict';
  const TT = window.TMTT = window.TMTT || {};
  const { h } = window.preact;
  const { useState, useEffect, useRef } = window.preactHooks;
  const X = TT.Text, C = TT.Core, P = TT.Parts;
  const { html, Btn, Card, Empty, Frame } = P;

  const PAGES = () => ({ mine: TT.Mine.Mine, class: TT.Mine.ClassWeek, req: TT.Mine.Requests, notice: TT.Mine.Notices, room: TT.Mine.Rooms,
    ...(TT.Ops || {}), ...(TT.Views || {}), ...(TT.Plan || {}), ...(TT.ExamPlan || {}), ...(TT.ExamDuty || {}) });
  const OWN = ['mine', 'class', 'daytable', 'freetime', 'req', 'notice', 'room'];
  const FOCUS_GAP = 60000;
  const roles = v => v && !v.needsConfirmation ? ['admin', 'canPlan', 'canPublish', 'canCover', 'canApprove', 'canExam'].map(k => v[k] ? '1' : '0').join('') : null;

  function Screen({ call, close, homeClass, initialSection, tick, jumpTick, openSettings, openWork, saveFile, saveTable, readSheet, home }) {
    const [S, setS] = useState({ view: null, busy: true, readAt: '', trouble: null, pending: null, ended: false });
    const [gen, setGen] = useState(0);
    const session = useRef(null), saving = useRef(false);
    if (!session.current) session.current = C.createSession(call, setS);
    const [section, setSection] = useState(initialSection || '');
    const [arg, setArg] = useState(null);
    const [week, setWeek] = useState('');
    const [toast, setToast] = useState(null);
    const [now, setNow] = useState(Date.now());
    const toasts = useRef(0), readAtMs = useRef(0), body = useRef(null);
    const v = S.view;
    const say = text => { if (text) setToast({ text, n: ++toasts.current }); };

    useEffect(() => {
      session.current.read();
      // The clock only moves 「다음 수업」 and what has already started; it asks the server nothing.
      const clock = setInterval(() => setNow(Date.now()), 30000);
      return () => { clearInterval(clock); session.current.dispose(); };
    }, []);
    useEffect(() => { if (S.readAt) readAtMs.current = Date.now(); }, [S.readAt, v]);
    useEffect(() => { if (S.ended && close) close(); }, [S.ended]);
    useEffect(() => {
      if (!toast) return undefined;
      const timer = setTimeout(() => setToast(null), 2600);
      return () => clearTimeout(timer);
    }, [toast]);
    // A new term (or another employment) starts on its own default week; a term the week header moved into starts
    // on the week that was asked for.
    const jump = useRef(null);
    useEffect(() => {
      if (!v || v.needsConfirmation) return;
      const to = jump.current;
      jump.current = null;
      setWeek(to && C.termOfWeek(v, to, false)?.id === v.term?.id ? to : C.defaultWeek(v));
    }, [v?.term?.id, v?.scope]);

    // The notices of 학교 업무 (급식 지도 · 아침맞이 …; src/work/inbox.js) stand in the same list 「알림」: read beside the timetable,
    // also where no term is made. A read that failed keeps the last list and says so on the page (C6).
    const [wk, setWk] = useState({ rows: [], bad: false }), wkAlive = useRef(true);
    const WORK = '/v1/data/school-work';
    const workRead = async (action, payload = {}) => { try { const r = await call(WORK + '/read', { action, payload }); return r && r.status === 200 ? r.body : null; } catch (_) { return null; } };
    const readWork = () => workRead('notices').then(b => { if (wkAlive.current) setWk(old => b && Array.isArray(b.rows) ? { rows: b.rows, bad: false } : { rows: old.rows, bad: true }); });
    useEffect(() => { if (S.readAt && v && !v.needsConfirmation) readWork(); }, [S.readAt, v?.scope]);
    useEffect(() => () => { wkAlive.current = false; }, []);
    // Opening a notice is reading it; a failure only leaves it unread.
    const seenWork = id => {
      setWk(old => ({ ...old, rows: old.rows.map(n => (n.id === id ? { ...n, readAt: n.readAt || 'now' } : n)) }));
      Promise.resolve(call(WORK, { action: 'noticeRead', requestId: Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, '0')).join(''), payload: { id } })).catch(() => {});
    };

    const reread = () => { const s = session.current.state(); if (!s.busy && !s.pending && !s.ended) session.current.read(); };
    const firstTick = useRef(tick), firstJump = useRef(jumpTick);
    useEffect(() => { if (tick !== firstTick.current) { firstTick.current = tick; reread(); } }, [tick]);
    useEffect(() => {
      if (jumpTick === firstJump.current) return;
      firstJump.current = jumpTick;
      if (initialSection) { setSection(initialSection); setArg(null); }
      reread();
    }, [jumpTick]);
    useEffect(() => {
      const focus = () => { if (Date.now() - readAtMs.current > FOCUS_GAP) reread(); };
      window.addEventListener('focus', focus);
      return () => window.removeEventListener('focus', focus);
    }, []);

    const newWork = wk.rows.filter(n => !n.readAt).length;
    const groups = C.menu(v).map(g => !newWork ? g : { ...g, rows: g.rows.map(r => (r.id === 'notice' ? { ...r, count: r.count + newWork, tip: X.count.notice(r.count + newWork) } : r)) });
    const rows = groups.flatMap(g => g.rows);
    const current = rows.some(r => r.id === section && !r.off) ? section : v && !v.needsConfirmation ? C.home(v) : '';
    // The page the window opened on stays: making the term must not carry the 수업계 away from 「학기·일과」.
    useEffect(() => { if (!section && current) setSection(current); }, [section, current]);
    // The roles of this person changed (Home's 담당자 지정, or the grant ran out): say so; a page that is gone closes.
    const had = useRef(null), mark = roles(v);
    useEffect(() => {
      if (mark == null) return;
      const before = had.current;
      had.current = mark;
      if (before == null || before === mark) return;
      const gained = [...mark].some((c, i) => c === '1' && before[i] === '0');
      if (section && !rows.some(r => r.id === section && !r.off)) { setSection(''); setArg(null); say(X.done.roleGone); }
      else if (gained) say(X.done.roleNew);
    }, [mark]);

    const show = (id, value) => {
      // Another page opens on its own default week, not on the week the last page was moved to.
      // A page that needs another week (a lesson in 주간 시간표) moves there itself after it opens.
      if (id !== current && v && !v.needsConfirmation) setWeek(C.defaultWeek(v));
      setSection(id); setArg(value || null);
      if (body.current) { const box = body.current.querySelector('.tt-body'); if (box) box.scrollTop = 0; }
      // A teacher's own pages follow the date: another term chosen on a planning page is left behind.
      if (OWN.includes(id) && session.current.chosenTerm()) session.current.read(null);
    };
    const words = code => X.error[code] || X.error.failed;
    const write = (action, payload) => session.current.write(action, payload);
    const run = async (action, payload, ok, own) => {
      const done = await write(action, payload);
      if (done.ok) say(ok);
      else if (!['lost', 'gone', 'signin'].includes(done.error)) say((own && own[done.error]) || words(done.error));
      return done;
    };
    // Once a write without an answer is settled the page is built again from the new answer: a list or a tick it
    // still held belongs to the timetable before that write.
    const check = async () => { const done = await session.current.check(); if (done.ok) { say(X.done.result); setGen(g => g + 1); } };
    const drop = async () => { await session.current.drop(); setGen(g => g + 1); };

    const off = S.busy || !!S.pending;
    const bands = S.trouble === 'read' ? html`<div class="att-band att-muted tt-band" role="status"><span>${X.band.read}</span><span class="tt-sp"></span>
        <${Btn} disabled=${S.busy} onClick=${() => session.current.read()}>${X.band.again}<//></div>`
      : S.trouble === 'lost' ? html`<div class="att-band att-warn tt-band" role="alert"><span>${X.band.lost}</span><span class="tt-sp"></span>
        <${Btn} disabled=${S.busy} onClick=${check}>${X.band.check}<//></div>`
      : S.trouble === 'empty' ? html`<div class="att-band att-warn tt-band" role="alert"><span>${X.band.empty}</span><span class="tt-sp"></span>
        <${Btn} disabled=${S.busy} onClick=${check}>${X.band.check}<//><${Btn} disabled=${S.busy} onClick=${drop}>${X.band.drop}<//></div>`
      : null;

    let content;
    if (!v) content = S.busy ? html`<p class="tt-loading" role="status">${X.loading}</p>` : null;
    else if (v.needsConfirmation) content = html`<${Card}><b class="tt-big">${v.school}</b><p class="tt-sub">${X.confirmSchool}</p>
      <div class="tt-acts row"><${Btn} primary disabled=${off} onClick=${() => run('confirmSchool', {})}>${X.confirmYes}<//></div><//>`;
    else {
      const Page = PAGES()[current];
      // {saved} | {cancelled} | {error}: a cancelled dialog says nothing, a failure says why. One dialog at a time.
      const saver = send => !send ? null : async (...args) => {
        if (saving.current) return false;
        saving.current = true;
        let out;
        try { out = await send(...args); } catch (_) { out = null; } finally { saving.current = false; }
        if (out === true || out?.saved === true || out?.started === true) return true;
        if (out === false || out?.cancelled) return false;
        say(out?.error === 'denied' ? X.error.denied : out?.error === 'capacity' ? X.save.big : X.save.failed);
        return false;
      };
      // Moving the week. A week of another term of the school is shown by reading that term (its lessons, classes
      // and teachers); a week no term has is not moved to. A teacher's own pages read today's term without a choice.
      const own = OWN.includes(current);
      // One step from a week: the next week, or, when no term has it (the weeks between two terms), the nearest
      // week of the term beyond.
      const near = (from, n) => {
        const to = C.add(from, n * 7);
        if (!v.term || C.termOfWeek(v, to, own)) return to;
        const kind = v.termsWith || {};
        const list = (v.terms || []).filter(t => t.id !== v.term.id && (own ? kind[t.id] === 'uploaded' : !!kind[t.id]));
        const beyond = n > 0 ? list.filter(t => t.start > to).sort((a, b) => a.start.localeCompare(b.start))[0]
          : list.filter(t => t.end < to).sort((a, b) => b.end.localeCompare(a.end))[0];
        return beyond ? (n > 0 ? C.defaultWeek({ today: beyond.start, term: beyond }) : C.monday(beyond.end)) : null;
      };
      const move = Object.assign(to => {
        const t = C.termOfWeek(v, to, own);
        if (v.term && !t) { say(X.week.none); return; }
        if (!t || !v.term || t.id === v.term.id) { setWeek(to); return; }
        jump.current = to;
        session.current.read(own && C.todayTerm(v)?.id === t.id ? null : t.id).then(done => { if (!done.ok) jump.current = null; });
      }, { near, now: () => {
        const t = C.todayTerm(v), here = C.defaultWeek(v);
        if (!t || !v.term || t.id === v.term.id) return here;
        const there = C.defaultWeek({ today: v.today, term: t });
        return C.termOfWeek(v, there, own)?.id === t.id ? there : here;
      } });
      const p = { v, now, week: week || C.defaultWeek(v), move, run, write, say, words, off, go: show, homeClass: homeClass || '', arg,
        query: (action, payload) => session.current.query(action, payload), read: id => session.current.read(id), openSettings, saveFile: saver(saveFile), saveTable: saver(saveTable), readSheet,
        // Another read route of the server (날짜등록 reads the 학사일정): { status, body, unknown }.
        ask: (route, body) => call(route, body),
        // 학교 업무: its notices, 읽음 of one, and a read of the module (the own duties of a week).
        // openWork(section, id): one of its pages, in the window 「학교 업무」.
        wk, seenWork, workRead, openWork };
      content = Page ? html`<${Page} key=${current + '/' + gen} p=${p} />` : html`<${Empty}>${X.notBuilt}<//>`;
    }
    const title = rows.find(r => r.id === current)?.title || X.title;
    return html`<div class="tt-root" ref=${body}><${Frame} v=${v} groups=${groups} section=${current} show=${show} sayOff=${r => say(r && r.pc ? P.WEB.pcOnly : X.termFirst)} title=${title}
      busy=${S.busy} locked=${!!S.pending} readAt=${S.readAt} reload=${() => session.current.read()} bands=${bands} toast=${toast} home=${home}>${content}<//></div>`;
  }

  // An account whose school timetable is not live: the title and one card. Nothing is asked of the server.
  const Vacant = ({ home }) => html`<div class="tt-root"><${Frame} v=${null} groups=${[]} section="" title=${X.title} busy=${false} home=${home}><${Empty}>${X.vacant}<//><//></div>`;

  TT.Screen = Screen;
  TT.Vacant = Vacant;
})();
