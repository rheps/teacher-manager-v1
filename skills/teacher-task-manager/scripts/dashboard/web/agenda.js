/* AGENDA-WIN-01 (owner 2026-12-22, docs/tm6/DECISIONS.ko.md 「2차 시안 답」; mockup prototype-2026-12-22-schedule-tasks-3.html):
   the window 「일정 · 할 일」. Three screens, each a row of the left menu:
     오늘 일정  two cards of the same size: left the day in time order, right the 제출 마감 (owner 「그냥 반반으로 딱 나눠.
               왼쪽엔 오늘 일정. 그리고 오른쪽에는 마감. … 사이즈 동일하게 맞춰줘」)
     주간 일정  Monday to Friday of one week: the 학사일정 and other all-day 일정 as bars over the days they hold, and
               under each day its lessons, 일정 with a time and 제출 마감, in time order. 이전 주 · 이번 주 · 다음 주.
     할 일      the app's own 할 일 in one card a 카테고리. The 카테고리 are the teacher's (TASK-CATEGORIES-01, owner
               「카테고리 명, 카테고리 구분을 자유롭게 생성」): the ones the 역할 gives until the teacher adds, renames, moves or
               deletes one. One 카테고리 is one wide card, two stand side by side, three and more go two a row
               (owner 「좌우분할해서 하나씩 더 늘어나는 식으로. 2-2-1 2-2-2 2-2-2-2」). A card keeps its size; its list
               scrolls, and past the limit 「남은 할 일 n개 더 보기」 opens the whole 카테고리 (owner 「그리드 사이즈 변하게
               하지마 … 더 보기 버튼」). A 할 일 is a title and its 세부 내용; the row shows the start of them in grey and
               the whole of them when the mouse rests on it (owner 「구글 tasks 처럼 세부 내용을 볼수 있게 … 마우스
               갖다대면 툴팁처럼 세부내용이 뜨게」).
   Data: POST /v1/data/account-settings/read (하루 일과, the timetable grid), /v1/data/app-tasks/read (the 할 일 and the
   카테고리), /v1/data/app-tasks, /v1/data/app-tasks/categories, /v1/data/agenda/read, /v1/data/agenda/event. Everything goes through opts.dataCall ({ status, body, unknown }).
   C6: a read that failed is said as such and the last answer stays on screen; it is never shown as an empty list.
   C7: a write whose answer did not come is never sent again; the list is read again and shows what the server holds.
   No sentence on these screens explains use (UI-NO-EXPLAIN-01); a list row is one line (NO-WRAP-01).
   The frame's look is attendance.css (the classes of the other tool windows); this file's own rules are agenda.css. */
(function () {
  'use strict';
  const h = window.preact.h, render = window.preact.render;
  const { useState, useEffect, useRef, useLayoutEffect } = window.preactHooks;
  const html = window.htm.bind(h);
  const A = window.TMAgenda;

  const T = {
    WINDOW: '일정 · 할 일', TODAY: '오늘 일정', WEEK: '주간 일정', TASKS: '할 일', DEADLINES: '마감',
    WEEK_PREV: '이전 주', WEEK_THIS: '이번 주', WEEK_NEXT: '다음 주', DEADLINE_MARK: '마감',
    MENU_FOLD: '메뉴 접기', MENU_OPEN: '메뉴 펼치기', HOME: '홈', REFRESH: '새로 읽기', READING: '읽는 중…',
    GROUPS: { relay: '조종례 전달', admin: '행정 업무', class: '담임 업무', subject: '교과 업무' },
    ADD: '할 일 추가', EDIT: '할 일 수정', MOVE: '카테고리 이동', DELETE: '삭제', FIX: '수정', MORE: '더보기',
    TITLE: '제목', GROUP: '카테고리', NOTES: '세부 내용', CANCEL: '취소', SAVE: '저장', CLOSE: '닫기', MOVE_GO: '이동', UNDO: '되돌리기',
    CAT_ADD: '카테고리 추가', CAT_RENAME: '카테고리 이름 수정', CAT_NAME: '이름', CAT_RENAME_ITEM: '이름 수정', CAT_FORWARD: '앞으로 이동', CAT_BACK: '뒤로 이동',
    CAT_DELETE: '카테고리 삭제', CAT_ADD_GO: '추가', CAT_MENU: name => name + ' 카테고리 작업',
    CAT_DELETE_ASK: name => `「${name}」 카테고리를 삭제할까요?`, CAT_DELETE_MOVE: (n, to) => `할 일 ${n}개는 「${to}」 카테고리로 옮겨요.`,
    CAT_NAME_NEEDED: '이름을 적어 주세요.', CAT_NAME_TAKEN: '같은 이름의 카테고리가 있어요.', CAT_LIMIT: '카테고리는 12개까지 만들 수 있어요.',
    CAT_LAST: '카테고리는 하나 이상 있어야 해요.', CAT_FIRST_ALREADY: '맨 앞 카테고리예요.', CAT_LAST_ALREADY: '맨 뒤 카테고리예요.',
    NO_TASKS: '할 일이 없어요.', NO_DEADLINES: '마감이 없어요.', NO_ROWS: '오늘 일정이 없어요.',
    DONE_TASKS: n => `끝낸 일 ${n}개`, DONE_DEADLINES: n => `끝낸 마감 ${n}건`, REST: n => `남은 할 일 ${n}개 더 보기`,
    ATTENDANCE: '출결', SCHOOL: '학사일정', ALL_DAY: '하루 종일', LATE: '지남', DUE_TODAY: '오늘',
    KIND: { 'work-start': '출근', homeroom: '조회', lunch: '점심', event: '일정', deadline: '마감', closing: '종례', 'work-end': '퇴근', duty: '시험감독', booking: '교실 예약', post: '업무' },
    // AGENDA-SCHOOL-01: the school timetable's own words (tt-text.js): 「바뀜」, 「학교 일정」, 「자료집계」, 감독 정 · 부.
    CHANGED: '바뀜', GOES_ON: '계속', LIVE: '진행 중', SCHOOL_DAY: '학사일정', COLLECT: '자료집계', SIGN: '연수 서명', HOME_CLASS: '담임학급 수업 변경', POST: '업무', POST_NONE: '남은 날짜가 없어요.', POST_UNREAD: '날짜를 읽지 못했어요.', POST_BY: names => '담당 ' + names, DUTY_ROLE: chief => '감독 · ' + (chief ? '정' : '부'), DUTY_REST: '남은 감독', DUTY_NONE: '남은 감독이 없어요.', DUTY_UNREAD: '감독 날짜를 읽지 못했어요.', LAST_DAY: '마감일', UNTIL: day => day + '까지', NO_UNTIL: '기간 제한 없음',
    PERIOD: n => n + '교시',
    DELETED: '할 일을 삭제했어요.', TITLE_NEEDED: '제목을 적어 주세요.',
    TASKS_UNREAD: '할 일을 읽지 못했어요.', AGENDA_UNREAD: '일정을 읽지 못했어요.', SETTINGS_UNREAD: '내 정보를 읽지 못했어요.',
    NOT_SAVED: '저장하지 못했어요.', STALE: '다른 곳에서 바뀌어 다시 읽었어요.', UNKNOWN: '저장 결과를 확인하지 못해 다시 읽었어요.',
    SESSION: 'Teacher Manager에 다시 로그인해 주세요.', DOWN: '서버에 연결하지 못했어요',
    NO_MOVE: '옮길 카테고리가 없어요.', ATT_FIXED: '출결 서류 할 일은 옮길 수 없어요.',
    NO_CALENDAR: 'Calendar를 아직 만들지 않았어요.', OPEN_SETUP: '기본 설정 열기',
    ROW_MENU: name => name + ' 작업', DONE_LABEL: name => name + ' 끝냄',
    ADD_ANY: '추가', WHAT: '종류', WHAT_EVENT: '일정', WHAT_DEADLINE: '마감', WHAT_TASK: '할 일',
    DAY: '날짜', START: '시작', END: '끝', DUE: '기한', AT: '시각',
    DAY_NEEDED: '날짜를 골라 주세요.', TIME_NEEDED: '시각을 골라 주세요.', TIME_ORDER: '끝 시각은 시작 시각보다 늦어야 해요.',
    DEADLINE_DONE: '끝낸 마감으로 옮겼어요.', HOLIDAY: '휴일', BREAK: '방학',
    EVENT_EDIT: '일정 수정', DEADLINE_EDIT: '마감 수정', EVENT_DELETE: '일정 삭제', DEADLINE_DELETE: '마감 삭제',
    EVENT_DELETE_ASK: name => `「${name}」 일정을 삭제할까요?`, DEADLINE_DELETE_ASK: name => `「${name}」 마감을 삭제할까요?`,
    EVENT_DELETED: '일정을 삭제했어요.', DEADLINE_DELETED: '마감을 삭제했어요.',
    // The phone's screens (AGENDA-PHONE-01): the counts beside a heading, the strip of days, a day without rows.
    COUNT: n => n + '개', COUNT_DUE: n => n + '건', DAY_PICK: '요일', DEADLINE_HAS: n => `마감 ${n}건`, NO_DAY_ROWS: '일정이 없어요.',
    // 학사일정 (owner 2026-12-25): the school's calendar, a month at a time.
    MONTH: (y, m) => `${y}년 ${m}월`, MONTH_PREV: '이전 달', MONTH_THIS: '이번 달', MONTH_NEXT: '다음 달', CAL_ADD: '일정 추가', CAL_EDIT: '일정 수정',
    NAME: '이름', GRADE: '학년', GRADE_ALL: '전 학년', GRADE_OF: list => list.join('·') + '학년', ENTERED: '입력', NEIS: '나이스', MORE_N: n => n + '개 더',
    WEEKEND: '토·일', CAL_UNREAD: '학사일정을 읽지 못했어요.', NAME_NEEDED: '이름을 적어 주세요.',
    DAY_ORDER: '끝 날짜는 시작 날짜보다 빠를 수 없어요.', DAY_YEAR: '한 학년도 안의 날짜로 적어 주세요.', CAL_SAME: '같은 일정이 있어요.', CAL_SAVED: '일정을 저장했어요.',
  };
  const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
  // The day's own rows (owner 2026-12-22, 「한 번만 보이게」): their word stands once, as the title, without a chip.
  const PLAN_KINDS = ['work-start', 'homeroom', 'lunch', 'closing', 'work-end'];
  // AGENDA-SCHOOL-01: the agenda read's `school`. A server from before it gives none: taken as no school timetable.
  const schoolOf = body => (body.school === undefined ? { live: false } : body.school);
  const SCHOOL_KINDS = ['duty', 'booking'];
  // The chip of a row on top of a day: 휴일 · 방학, the school timetable's 학교 일정 and 자료집계, 학사일정, 하루 종일.
  const topWord = (T, a) => (a.kind === 'holiday' ? (a.type === '방학' ? T.BREAK : T.HOLIDAY) : a.kind === 'schoolDay' ? T.SCHOOL_DAY : a.kind === 'collect' ? (a.school === 'sign' ? T.SIGN : T.COLLECT) : a.kind === 'homeClass' ? T.HOME_CLASS : a.kind === 'post' ? T.POST
    : a.role === 'school' ? T.SCHOOL : T.ALL_DAY);
  const ROLE_GROUPS = { '담임': ['relay', 'admin', 'class', 'subject'], '부장': ['admin', 'subject'], '계원': ['admin', 'subject'], '그 외': ['admin'] };
  const ALL_GROUPS = ROLE_GROUPS['담임'];
  const CATEGORY_MAX = 12, CATEGORY_NAME_MAX = 20, CHIPS_MAX = 4;
  // A card's list scrolls to about three times what it shows; what is left goes behind 「남은 할 일 n개 더 보기」.
  // Low cards (three 카테고리 and more) show about five rows, tall ones about fourteen.
  const listLimit = n => (n >= 3 ? 15 : 42);
  const AGENDA_BACK = 30, AGENDA_AHEAD = 60;   // days read around today (the server takes at most 92)

  const ICONS = {
    menu: html`<line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="20" y2="17"/>`,
    clock: html`<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>`,
    week: html`<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M3.5 9.5h17M9 4.5v15M15 4.5v15"/>`,
    check: html`<rect x="3.5" y="3.5" width="17" height="17" rx="3"/><path d="m8 12 3 3 5-6"/>`,
    home: html`<path d="M3 11 12 3l9 8"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-6h4v6"/>`,
    cal: html`<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>`,
  };
  const newCategoryId = () => 'c' + Array.from(crypto.getRandomValues(new Uint8Array(4)), b => b.toString(16).padStart(2, '0')).join('');
  // The start of the 세부 내용 for the row: its lines without their list marks, one after the other.
  const excerpt = notes => String(notes || '').split('\n').map(line => line.replace(/^[\s\u00A0•·–\-]+/, '').trim()).filter(Boolean).join(' · ');
  const Icon = p => html`<svg class="att-menu-ic" viewBox="0 0 24 24" aria-hidden="true">${ICONS[p.name]}</svg>`;
  const RefreshIcon = () => html`<svg class="att-refresh-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36L21 8"></path><path d="M21 3v5h-5"></path></svg>`;
  const PlusIcon = () => html`<svg class="att-plus-ic" viewBox="0 0 24 24" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`;
  const BackIcon = () => html`<svg class="att-plus-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="m14.5 5.5-6.5 6.5 6.5 6.5"/></svg>`;
  const MoreIcon = () => html`<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="12" cy="19" r="1.8"/></svg>`;

  const newId = () => {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  };
  const dayLabel = day => { const [, m, d] = day.split('-').map(Number); return `${m}월 ${d}일(${WEEK[new Date(Date.parse(day + 'T00:00:00+09:00') + 9 * 3600000).getUTCDay()]})`; };
  const shortDay = day => { const [, m, d] = day.split('-').map(Number); return `${m}/${d}(${WEEK[new Date(Date.parse(day + 'T00:00:00+09:00') + 9 * 3600000).getUTCDay()]})`; };
  const stamp = ms => { const d = new Date(ms + 9 * 3600000); return `${d.getUTCHours()}:${String(d.getUTCMinutes()).padStart(2, '0')}`; };

  // An 일정 or a 제출 마감 as the fields of 「추가」: its day and clock times here (KST). `span` is how many days an
  // all-day 일정 goes on after its first.
  const minuteAt = ms => Math.floor((ms + 9 * 3600000) / 60000) % 1440;
  function fieldsOf(e) {
    const notes = e.notes || '';
    if (e.allDay) return { kind: 'allDay', title: e.title, notes, day: e.start, span: Math.max(0, Math.round((Date.parse(e.end) - Date.parse(e.start)) / 86400000) - 1) };
    const s = Date.parse(e.start), f = Date.parse(e.end);
    if (e.kind === 'deadline') return { kind: 'deadline', title: e.title, notes, day: A.dayOf(f), time: A.clock(minuteAt(f)) };
    return { kind: 'timed', title: e.title, notes, day: A.dayOf(s), start: A.clock(minuteAt(s)), end: A.clock(minuteAt(f)) };
  }
  // The popup holds one day: an 일정 with a time that goes over midnight cannot be changed here.
  const editable = e => Boolean(e) && (e.allDay ? /^\d{4}-\d{2}-\d{2}$/.test(e.start) && /^\d{4}-\d{2}-\d{2}$/.test(e.end)
    : Number.isFinite(Date.parse(e.start)) && Number.isFinite(Date.parse(e.end)) && (e.kind === 'deadline' || A.dayOf(Date.parse(e.start)) === A.dayOf(Date.parse(e.end))))
    // EVENT-GUARD-01: an event with guests, or one Google keeps itself, is shown and never changed here.
    && e.locked !== true;

  // ---------------------------------------------------------------- 학사일정: the month and its cells
  // The answer of POST /v1/data/school-calendar/read: events { id, src: 'neis' | 'app', from, to, days?, title, grade |
  // grades, off?, by?, year?, old? }. A month is always five rows of Monday to Friday (a month of four weeks shows the
  // week after it, empty), so a cell is as high in one month as in another.
  const CAL_ROWS = 5, CAL_LINES = 3;
  const monthOf = day => day.slice(0, 7), weekdayNo = day => new Date(Date.parse(day + 'T00:00:00Z')).getUTCDay();
  const schoolYearOf = day => Number(day.slice(0, 4)) - (day.slice(5, 7) < '03' ? 1 : 0);
  const shiftMonth = (month, n) => { const [y, m] = month.split('-').map(Number), at = y * 12 + m - 1 + n; return Math.floor(at / 12) + '-' + String(at % 12 + 1).padStart(2, '0'); };
  // The Monday of the first row: the week of the month's first weekday.
  const calStart = month => { const first = month + '-01', n = weekdayNo(first); return A.addDays(first, n === 0 ? 1 : n === 6 ? 2 : 1 - n); };
  const calSpan = month => { const from = calStart(month); return { from: from < month + '-01' ? from : month + '-01', to: A.addDays(from, CAL_ROWS * 7 - 1) }; };
  const calGrades = e => (e.src === 'neis' ? e.grades || [] : e.grade ? [e.grade] : []);
  const calText = (T, e) => e.title + (calGrades(e).length ? ' ' + T.GRADE_OF(calGrades(e)) : '');
  const calDays = e => (Array.isArray(e.days) ? e.days : Array.from({ length: Math.round((Date.parse(e.to) - Date.parse(e.from)) / 86400000) + 1 }, (_, i) => A.addDays(e.from, i)));
  // A Saturday or a Sunday is shown only where somebody put an event on it: NEIS names that day (a day off there is
  // every weekend and says nothing), or an event of the app starts or ends on a weekend.
  const calOnDay = (e, day) => {
    if (!calDays(e).includes(day)) return false;
    const n = weekdayNo(day);
    if (n !== 0 && n !== 6) return true;
    return e.src === 'neis' ? !e.off : [e.from, e.to].some(d => [0, 6].includes(weekdayNo(d)));
  };
  // The events of one day, each name once: a day off first, then NEIS, then the app's.
  function calOf(events, day) {
    const rank = e => (e.off ? 0 : e.src === 'neis' ? 1 : e.old ? 3 : 2), seen = new Set();
    return (events || []).filter(e => calOnDay(e, day)).sort((a, b) => rank(a) - rank(b) || a.title.localeCompare(b.title, 'ko'))
      .filter(e => !seen.has(e.title) && seen.add(e.title));
  }
  const calSpanText = e => (e.from === e.to ? dayLabel(e.from) : dayLabel(e.from) + ' ~ ' + dayLabel(e.to));

  function mount(root, opts) {
    let api = null;
    render(html`<${App} opts=${opts} bind=${value => { api = value; }} />`, root);
    return {
      jump(tab) { if (api) api.setTab(tab); },
      close() { opts.onClose(); },
      hasDialog() { return Boolean(api && api.hasDialog()); },
      // The phone page (AGENDA-PHONE-01): its Back closes what is open first, its own tick reads again, and leaving the
      // screen takes it out of the page.
      closeDialog() { if (api) api.closeDialog(); },
      refresh() { if (api) api.refresh(); },
      unmount() { render(null, root); },
    };
  }

  function App(p) {
    const opts = p.opts, phone = Boolean(opts.phone);   // phone: one page with tabs (AGENDA-PHONE-01)
    const tabOf = value => (['tasks', 'week'].includes(value) || (value === 'cal' && !phone) ? value : 'today');
    const [tab, setTab0] = useState(tabOf(opts.startTab));
    const lastFocus = useRef(null), opener = useRef(null), openerKey = useRef(''), hadDialog = useRef(false);
    // What has the keyboard when a popup opens is what gets it back (a menu's item hands it to its ⋮ first).
    const setDialog = next => {
      if (next && !hadDialog.current) {
        const el = document.activeElement;
        opener.current = el && el !== document.body && el.closest && el.closest('.att-win-shell') && !el.closest('.ag-pop') ? el : lastFocus.current;
        openerKey.current = (opener.current && opener.current.getAttribute && opener.current.getAttribute('data-focus')) || '';
        hadDialog.current = true;
      }
      // A popup that opens starts without an older line; one that closes takes its own line with it.
      setFailure(f => (!f ? f : next ? null : f.inDialog && !f.keep ? null : f));
      setDialog0(next);
    };
    const [weekOf, setWeekOf] = useState('');      // the Monday of the week shown; '' is this week
    const [weekRead, setWeekRead] = useState(null); // the read of a week outside the days read around today
    const [weekTick, setWeekTick] = useState(0);
    // EVENT-GUARD-01: Google's version of every event that was read or written, sent back with a change of it, so a
    // change made elsewhere meanwhile is not written over (the server refuses, and the screen reads again). Kept
    // apart from the lists because an undo runs later than the render that made it.
    const etags = useRef({});
    const noteEtags = cals => (Array.isArray(cals) ? cals : []).forEach(cal => (cal.events || []).forEach(e => { if (e.etag) etags.current[cal.id + '\n' + e.id] = e.etag; }));
    const noteEtag = (calendarId, e) => { if (e && e.etag) etags.current[calendarId + '\n' + e.id] = e.etag; };
    const etagOf = (calendarId, id) => etags.current[calendarId + '\n' + id] || '';
    const changedElsewhere = r => r.status === 409 && r.body && r.body.error === 'AGENDA_EVENT_CHANGED';
    const [weekDay, setWeekDay] = useState('');    // the phone's 주간 일정: the day of the strip that is chosen ('' is today)
    // 학사일정: the month shown ('' is this month) and its read. `seen` says the server answered this account once, so
    // the menu has the row; an account without a school that takes part is refused (403) and never gets it.
    const [calMonth, setCalMonth] = useState(''), [calTick, setCalTick] = useState(0);
    const [cal, setCal] = useState({ state: 'loading', month: '', body: null, seen: false, readAt: 0 });
    // A tablet (opts.onHome: the page has its own Home) starts with the menu folded, as its other windows do.
    const [menuOpen, setMenuOpen] = useState(!opts.onHome);
    const [settings, setSettings] = useState({ state: 'loading', profile: null, grid: null });
    const [tasks, setTasks] = useState({ state: 'loading', rows: [], cats: null, catsVersion: 0, readAt: 0 });
    const [tip, setTip] = useState(null);          // the 세부 내용 of the row the mouse rests on
    const [agenda, setAgenda] = useState({ state: 'loading', calendars: null, readAt: 0 });
    const [net, setNet] = useState('ok');          // 'ok' | 'down' | 'session'
    const [busy, setBusy] = useState({});          // task id or event id -> true while its write is on the way
    const [dialog, setDialog0] = useState(null);
    const [toast, setToast] = useState(null);
    const [now, setNow] = useState(() => (opts.now ? opts.now() : Date.now()));
    const alive = useRef(true), toastTimer = useRef(0), seq = useRef(0), sending = useRef({});   // sending: ids whose write is on the way
    const tipTimer = useRef(0);
    const clock = () => (opts.now ? opts.now() : Date.now());

    const say = (text, act) => {
      clearTimeout(toastTimer.current);
      const id = ++seq.current;
      setToast({ id, text, act: act || null });
      toastTimer.current = setTimeout(() => { if (alive.current) setToast(t => (t && t.id === id ? null : t)); }, act ? 6000 : 2600);
    };
    // What a write could not do, or whose result is not known, is not a toast (HINT-TOAST-01): it stays until the next
    // write, a ↻ or its ✕. While a popup is open the line stands in the popup, above its buttons; `keep` leaves it on
    // the screen when that popup closes (the list was read again and the teacher has to know why it changed).
    const [failure, setFailure] = useState(null);
    const warn = (text, keep) => setFailure({ id: ++seq.current, text, inDialog: hadDialog.current, keep: Boolean(keep) });
    const send = (route, body) => { setFailure(null); return ask(route, body); };
    const ask = async (route, body) => {
      let reply;
      try { reply = await opts.dataCall(route, body || {}); }
      catch (_) { reply = { status: 0, body: null, unknown: true }; }
      if (!alive.current) return { status: -1, body: null };
      if (reply && reply.status === 401) setNet('session');
      else if (!reply || reply.status === 0 || reply.unknown) setNet('down');
      else setNet('ok');
      return reply || { status: 0, body: null, unknown: true };
    };
    const readSettings = async () => {
      const r = await ask('/v1/data/account-settings/read');
      if (r.status === -1) return;
      if (r.status === 200 && r.body) {
        const s = r.body.settings || {};
        setSettings({ state: 'ok', profile: s.profile || {}, grid: s.grid || [] });
      } else setSettings(old => ({ ...old, state: old.profile ? 'stale' : 'failed' }));
    };
    const readTasks = async () => {
      setTasks(old => ({ ...old, state: old.readAt ? 'reading' : 'loading' }));
      const r = await ask('/v1/data/app-tasks/read');
      if (r.status === -1) return null;
      // categories: the teacher's 카테고리 (a server from before them gives none; the 역할's groups stand then).
      if (r.status === 200 && r.body && Array.isArray(r.body.tasks)) {
        setTasks({ state: 'ok', rows: r.body.tasks, readAt: clock(),
          cats: Array.isArray(r.body.categories) && r.body.categories.length ? r.body.categories : null, catsVersion: r.body.categoriesVersion || 0 });
        return r.body.tasks;
      }
      setTasks(old => ({ ...old, state: old.readAt ? 'stale' : 'failed' }));
      return null;
    };
    const readAgenda = async () => {
      setAgenda(old => ({ ...old, state: old.readAt ? 'reading' : 'loading' }));
      const today = A.dayOf(clock());
      const r = await ask('/v1/data/agenda/read', { from: A.addDays(today, -AGENDA_BACK), to: A.addDays(today, AGENDA_AHEAD), open: true });
      if (r.status === -1) return null;
      if (r.status === 200 && r.body && Array.isArray(r.body.calendars)) {
        // DEADLINE-OPEN-01: the 제출 마감 not ticked off that lie outside the days read stand with their calendar's
        // events, so the 마감 card, the tick and the popup treat them like the others. null: they could not be read.
        const far = Array.isArray(r.body.openDeadlines) ? r.body.openDeadlines : [];
        const calendars = r.body.calendars.map(cal => {
          const have = new Set((cal.events || []).map(e => e.id)), more = far.filter(e => e && e.calendarId === cal.id && !have.has(e.id)).map(({ calendarId, ...e }) => e);
          return more.length ? { ...cal, events: (cal.events || []).concat(more) } : cal;
        });
        noteEtags(calendars);
        // holidays: the days without lessons (AGENDA-HOLIDAY-01); null when the server gave none or could not read them.
        // school (AGENDA-SCHOOL-01): the school timetable's rows; a server from before it answers none ({ live: false }),
        // null says they could not be read.
        setAgenda({ state: 'ok', calendars, holidays: Array.isArray(r.body.holidays) ? r.body.holidays : null, school: schoolOf(r.body), readAt: clock(),
          from: A.addDays(today, -AGENDA_BACK), to: A.addDays(today, AGENDA_AHEAD), openUnread: r.body.openDeadlines === null });
        return calendars;
      }
      setAgenda(old => ({ ...old, state: old.readAt ? 'stale' : 'failed' }));
      return null;
    };
    const readAll = () => { setNow(clock()); readSettings(); readTasks(); readAgenda(); setWeekTick(n => n + 1); setCalTick(n => n + 1); };

    useEffect(() => {
      readAll();
      const tick = setInterval(() => setNow(clock()), 60000);   // the now-line and what is over move with the clock; nothing is requested
      const still = () => { clearTimeout(tipTimer.current); setTip(null); };
      window.addEventListener('scroll', still, true);
      window.addEventListener('mousedown', still, true);
      return () => { alive.current = false; clearInterval(tick); clearTimeout(toastTimer.current); clearTimeout(tipTimer.current);
        window.removeEventListener('scroll', still, true); window.removeEventListener('mousedown', still, true); };
    }, []);
    // A popup gives the keyboard back to what opened it (a row's or a card's ⋮, 「+」, a title), when that is still there.
    useEffect(() => {
      if (!dialog && hadDialog.current) {
        // The ⋮ of a row that went to another card is a new button: it is found by the row it belongs to.
        let el = opener.current;
        if (!(el && el.isConnected) && openerKey.current) el = [...document.querySelectorAll('.att-win-shell [data-focus]')].find(b => b.getAttribute('data-focus') === openerKey.current) || null;
        opener.current = null;
        // What opened it is gone (an 일정 that was deleted): the keyboard stays in the list it stood in.
        if (!(el && el.isConnected)) el = document.querySelector('.att-win-main .ag-list, .att-win-main .ag-wk-scroll');
        if (el && el.isConnected && !el.disabled) el.focus();
      }
      hadDialog.current = Boolean(dialog);
    }, [dialog]);
    useEffect(() => {
      if (phone) return undefined;   // the phone page closes what is open itself (its Back and Esc, opts.onDialog)
      const key = ev => { if (ev.key === 'Escape' && dialog) { ev.preventDefault(); setDialog(null); } };
      document.addEventListener('keydown', key);
      return () => document.removeEventListener('keydown', key);
    }, [dialog]);
    useEffect(() => { if (opts.onDialog) opts.onDialog(Boolean(dialog)); }, [Boolean(dialog)]);
    p.bind({ setTab: value => setTab0(tabOf(value)), hasDialog: () => Boolean(dialog), closeDialog: () => setDialog(null),
      refresh: () => { if (!reading) { setFailure(null); readAll(); } } });
    useEffect(() => {
      const seen = ev => { const el = ev.target; if (el && el.closest && el.closest('.att-win-shell') && !el.closest('.ag-pop')) lastFocus.current = el; };
      document.addEventListener('focusin', seen);
      return () => document.removeEventListener('focusin', seen);
    }, []);

    // ----- 주간 일정: the week shown. Its 일정 come from the read around today when the week lies in it, else from a
    // read of that week alone (one request a week, again only with ↻).
    const thisMonday = A.mondayOf(A.dayOf(now)), monday = weekOf || thisMonday, friday = A.addDays(monday, 4);
    const weekInRead = Boolean(agenda.from) && monday >= agenda.from && friday <= agenda.to;
    useEffect(() => {
      if (tab !== 'week' || weekInRead) return undefined;
      let stop = false;
      setWeekRead({ monday, state: 'loading', calendars: null });
      ask('/v1/data/agenda/read', { from: monday, to: friday }).then(r => {
        if (stop || r.status === -1) return;
        if (r.status === 200 && r.body) noteEtags(r.body.calendars);
        setWeekRead(r.status === 200 && r.body && Array.isArray(r.body.calendars)
          ? { monday, state: 'ok', calendars: r.body.calendars, holidays: Array.isArray(r.body.holidays) ? r.body.holidays : null, school: schoolOf(r.body) } : { monday, state: 'failed', calendars: null, holidays: null });
      });
      return () => { stop = true; };
    }, [tab, monday, weekInRead, weekTick]);
    const week = weekInRead ? { monday, state: agenda.state, calendars: agenda.calendars, holidays: agenda.holidays, school: agenda.school }
      : weekRead && weekRead.monday === monday ? weekRead : { monday, state: 'loading', calendars: null };

    // ----- 학사일정: one read a month shown (again with ↻ and after a write). The server answers the school years
    // around this one, so the months go from April of last school year to January after the next.
    const monthNow = monthOf(A.dayOf(now)), yearNow = schoolYearOf(A.dayOf(now));
    const monthMin = (yearNow - 1) + '-04', monthMax = (yearNow + 2) + '-01';
    const monthShown = calMonth && calMonth >= monthMin && calMonth <= monthMax ? calMonth : monthNow;
    useEffect(() => {
      if (phone) return undefined;
      let stop = false;
      setCal(old => ({ ...old, state: old.body && old.month === monthShown ? 'reading' : 'loading' }));
      ask('/v1/data/school-calendar/read', { action: 'read', payload: calSpan(monthShown) }).then(r => {
        if (stop || r.status === -1) return;
        if (r.status === 200 && r.body && Array.isArray(r.body.events)) setCal({ state: 'ok', month: monthShown, body: r.body, seen: true, readAt: clock() });
        else if (r.status === 403 || r.status === 404) setCal({ state: 'off', month: monthShown, body: null, seen: false, readAt: 0 });
        else setCal(old => ({ ...old, state: old.body && old.month === monthShown ? 'stale' : 'failed', body: old.month === monthShown ? old.body : null, month: monthShown }));
      });
      return () => { stop = true; };
    }, [monthShown, calTick]);
    useEffect(() => { if (tab === 'cal' && cal.state === 'off') setTab0('today'); }, [tab, cal.state]);
    // One write of the 수업계: add, edit or delete. Its answer says only that it was stored; the month is read again.
    // Nothing is sent a second time (C7). Returns '' when the popup may close, else why it stays.
    const changeCal = async (action, year, payload) => {
      const key = 'cal:' + (payload.id || 'new');
      if (sending.current[key]) return 'busy';
      sending.current[key] = true;
      // The version of the school year the event is in; a day outside the month shown asks for it first.
      let version = ((cal.body && cal.body.versions) || {})[year];
      if (version === undefined) {
        const had = await ask('/v1/data/school-calendar/read', { action: 'read', payload: { from: payload.from, to: payload.from } });
        version = had.status === 200 && had.body && had.body.versions ? had.body.versions[year] : undefined;
        if (version === undefined) { delete sending.current[key]; if (had.status !== -1 && had.status !== 401) warn(T.NOT_SAVED); return had.status === -1 ? 'gone' : 'failed'; }
      }
      const r = await send('/v1/data/school-calendar', { action, requestId: newId(), version, payload });
      delete sending.current[key];
      if (r.status === -1) return 'gone';
      if (r.status === 200) { setCalTick(n => n + 1); readAgenda(); return ''; }
      if (r.status === 0 || r.unknown) { warn(T.UNKNOWN, true); setCalTick(n => n + 1); return ''; }
      if (r.status === 409 && r.body && r.body.error === 'conflict') return 'same';
      if (r.status === 409) { warn(T.STALE, true); setCalTick(n => n + 1); return ''; }
      if (r.status !== 401) warn(T.NOT_SAVED);
      return 'failed';
    };

    // ----- 할 일: one change a request -----
    const changeTask = async (body, after) => {
      if (sending.current[body.id]) return false;
      sending.current[body.id] = true;
      setBusy(b => ({ ...b, [body.id]: true }));
      const r = await send('/v1/data/app-tasks', body);
      delete sending.current[body.id];
      if (r.status === -1) return false;
      setBusy(b => { const next = { ...b }; delete next[body.id]; return next; });
      if (r.status === 200 && r.body && r.body.task) {
        const task = r.body.task;
        setTasks(old => {
          const rest = old.rows.filter(t => t.id !== task.id);
          return { ...old, rows: task.deleted ? rest : [...rest, task] };   // the 카테고리 stay as they were read
        });
        if (after) after(task);
        return true;
      }
      // Nothing is sent a second time: the list is read again and shows what the server holds (C7). When what was
      // sent is in that read, the popup that sent it has nothing left to do and closes ('landed').
      if (r.status === 0 || r.unknown) {
        warn(T.UNKNOWN, true);
        const rows = await readTasks(), now = rows && rows.find(t => t.id === body.id);
        const landed = Boolean(now) && (body.action === 'create' || (body.action === 'edit'
          && (body.title === undefined || now.title === body.title) && (body.notes === undefined || (now.notes || '') === body.notes)
          && (body.list === undefined || now.list === body.list)));
        return landed ? 'landed' : false;
      }
      if (r.status === 409 && r.body && r.body.error === 'STALE') { warn(T.STALE, true); readTasks(); }
      else if (r.status === 404) { warn(T.STALE, true); readTasks(); }
      else if (r.status !== 401) warn(T.NOT_SAVED);
      return false;
    };
    const tickTask = task => changeTask({ action: 'done', id: task.id, version: task.version, done: !task.done });
    const removeTask = task => changeTask({ action: 'delete', id: task.id, version: task.version }, gone =>
      say(T.DELETED, { label: T.UNDO, run: () => { setToast(null); changeTask({ action: 'restore', id: gone.id, version: gone.version }); } }));

    // ----- 카테고리: one change a request, against the list's version -----
    // Answers '' when it was done, else the server's word for why not (the popup says it), or 'failed'.
    const changeCats = async body => {
      if (sending.current.cats) return 'busy';
      sending.current.cats = true;
      const r = await send('/v1/data/app-tasks/categories', { ...body, version: tasks.catsVersion });
      delete sending.current.cats;
      if (r.status === -1) return 'failed';
      if (r.status === 200 && r.body && Array.isArray(r.body.categories)) {
        setTasks(old => ({ ...old, cats: r.body.categories, catsVersion: r.body.categoriesVersion || 0 }));
        if (body.action === 'delete') readTasks();   // its 할 일 moved: their versions changed
        return '';
      }
      const code = r.body && r.body.error;
      if (r.status === 0 || r.unknown) { warn(T.UNKNOWN, true); readTasks(); }
      else if (code === 'STALE' || r.status === 404) { warn(T.STALE, true); readTasks(); }
      else if (['CATEGORY_NAME_TAKEN', 'CATEGORY_LIMIT', 'CATEGORY_LAST'].includes(code)) return code;
      else if (r.status !== 401) warn(T.NOT_SAVED);
      return 'failed';
    };
    // The whole title and 세부 내용 of a row, a moment after the mouse rests on it or the keyboard reaches it.
    const tipOn = (task, el) => {
      if (phone) return;   // no mouse rests on a phone's row: a press opens the 할 일
      clearTimeout(tipTimer.current);
      const cut = el.querySelector('.ag-row-tt'), clipped = cut && cut.scrollWidth > cut.clientWidth + 1;
      if (!task.notes && !clipped) return;
      tipTimer.current = setTimeout(() => {
        if (!alive.current || !el.isConnected) return;
        const r = el.getBoundingClientRect();
        setTip({ id: task.id, title: task.title, notes: task.notes || '', left: r.left, top: r.top, bottom: r.bottom });
      }, 350);
    };
    const tipOff = () => { clearTimeout(tipTimer.current); setTip(null); };

    // ----- 마감: the tick of a 제출 마감 is its calendar event's mark -----
    const tickDeadline = async (row, done) => {
      if (sending.current[row.id]) return;
      sending.current[row.id] = true;
      setBusy(b => ({ ...b, [row.id]: true }));
      const r = await send('/v1/data/agenda/event', { action: 'done', calendarId: row.calendarId, eventId: row.id, done, etag: etagOf(row.calendarId, row.id) });
      delete sending.current[row.id];
      if (r.status === -1) return;
      setBusy(b => { const next = { ...b }; delete next[row.id]; return next; });
      if (r.status === 200) {
        const written = r.body && r.body.event && r.body.event.id === row.id ? r.body.event : null;
        noteEtag(row.calendarId, written);
        mapEvents(row.calendarId, events => events.map(e => (e.id === row.id ? { ...e, ...(written || {}), done } : e)));
        if (done) say(T.DEADLINE_DONE, { label: T.UNDO, run: () => { setToast(null); tickDeadline(row, false); } });
        return;
      }
      if (r.status === 0 || r.unknown) { warn(T.UNKNOWN, true); readAgenda(); }
      else if (r.status === 404 || changedElsewhere(r)) { warn(T.STALE, true); readAgenda(); setWeekTick(n => n + 1); }
      else if (r.status !== 401) warn(T.NOT_SAVED);
    };
    // The title row's 「+」: an 일정 or a 제출 마감 of the teacher's own, written to the 업무 calendar. The server makes the
    // event's id from the request id, so the same request sent again meets the event that is there (AGENDA-WRITE-01).
    // '' saved · 'no-calendar' · 'unknown' (read again, not found there) · 'failed'.
    const addEvent = async body => {
      const r = await send('/v1/data/agenda/event', body);
      if (r.status === -1) return 'failed';
      if (r.status === 200 && r.body && r.body.event) { readAgenda(); setWeekTick(n => n + 1); return ''; }
      if (r.status === 0 || r.unknown) {
        warn(T.UNKNOWN, true);
        const calendars = await readAgenda();
        setWeekTick(n => n + 1);
        const at = body.kind === 'allDay' ? 0 : Date.parse(`${body.day}T${body.kind === 'deadline' ? body.time : body.start}:00+09:00`);
        const there = (calendars || []).some(cal => (cal.events || []).some(e => e.title === body.title && (body.kind === 'allDay' ? e.allDay && e.start === body.day
          : !e.allDay && (body.kind === 'deadline' ? e.kind === 'deadline' && Date.parse(e.end) === at : e.kind !== 'deadline' && Date.parse(e.start) === at))));
        return there ? '' : 'unknown';
      }
      if (r.status === 409 && r.body && r.body.error === 'AGENDA_CALENDAR_MISSING') return 'no-calendar';
      if (r.status !== 401) warn(T.NOT_SAVED);
      return 'failed';
    };
    // What a write changed is put into both reads (the days around today, and a far week read by itself).
    const mapEvents = (calendarId, fn) => {
      const over = cals => cals.map(cal => (cal.id === calendarId ? { ...cal, events: fn(cal.events || []) } : cal));
      setAgenda(old => (Array.isArray(old.calendars) ? { ...old, calendars: over(old.calendars) } : old));
      setWeekRead(old => (old && Array.isArray(old.calendars) ? { ...old, calendars: over(old.calendars) } : old));
    };
    // 일정 수정 · 마감 수정: the fields of 「추가」 written over the event. The write is a state, so the same press may
    // be sent again (C7). '' saved · 'gone' (deleted elsewhere) · 'unknown' · 'failed'.
    const editEvent = async (event, body) => {
      const r = await send('/v1/data/agenda/event', { action: 'edit', calendarId: event.calendarId, eventId: event.id, ...body, etag: etagOf(event.calendarId, event.id) });
      if (r.status === -1) return 'failed';
      if (r.status === 200 && r.body && r.body.event) {
        noteEtag(event.calendarId, r.body.event);
        mapEvents(event.calendarId, events => events.map(e => (e.id === event.id ? r.body.event : e)));
        return '';
      }
      if (r.status === 0 || r.unknown) {
        warn(T.UNKNOWN, true);
        const calendars = await readAgenda();
        setWeekTick(n => n + 1);
        const now = ((calendars || []).find(cal => cal.id === event.calendarId) || { events: [] }).events.find(e => e.id === event.id);
        const was = now ? fieldsOf(now) : null;
        const same = was && was.title === body.title && was.kind === body.kind && was.day === body.day
          && (body.kind === 'deadline' ? was.time === body.time : body.kind === 'timed' ? was.start === body.start && was.end === body.end : A.addDays(was.day, was.span) === body.endDay)
          && (body.notes === undefined || was.notes === body.notes);
        return same ? '' : 'unknown';
      }
      if (r.status === 404) { warn(T.STALE, true); readAgenda(); setWeekTick(n => n + 1); return 'gone'; }
      // Changed elsewhere since it was read: nothing was written. The lists are read again and the popup closes, as for
      // an event that is gone, because what it shows is no longer the event.
      if (changedElsewhere(r)) { warn(T.STALE, true); readAgenda(); setWeekTick(n => n + 1); return 'gone'; }
      if (r.status !== 401) warn(T.NOT_SAVED);
      return 'failed';
    };
    // 일정 삭제 · 마감 삭제 (asked first in a popup). An event that is already gone counts as deleted.
    const removeEvent = async event => {
      const r = await send('/v1/data/agenda/event', { action: 'delete', calendarId: event.calendarId, eventId: event.id, etag: etagOf(event.calendarId, event.id) });
      if (r.status === -1) return false;
      if (changedElsewhere(r)) { warn(T.STALE, true); readAgenda(); setWeekTick(n => n + 1); return true; }
      if (r.status === 200) {
        delete etags.current[event.calendarId + '\n' + event.id];
        mapEvents(event.calendarId, events => events.filter(e => e.id !== event.id));
        say(event.kind === 'deadline' ? T.DEADLINE_DELETED : T.EVENT_DELETED);
        return true;
      }
      if (r.status === 0 || r.unknown) { warn(T.UNKNOWN, true); readAgenda(); setWeekTick(n => n + 1); return true; }
      if (r.status !== 401) warn(T.NOT_SAVED);
      return false;
    };

    const profile = settings.profile || {};
    const role = A.roleOf(profile);
    // The 카테고리 in the order of the screen. A server from before them: the 역할's groups, which cannot be changed here.
    const cats = tasks.cats || (ROLE_GROUPS[role] || ALL_GROUPS).map(id => ({ id, name: T.GROUPS[id] }));
    const groups = cats.map(c => c.id), nameOf = id => (cats.find(c => c.id === id) || {}).name || '';
    // A 할 일 of a 카테고리 the teacher does not have is shown with the first one.
    const placeOf = task => (groups.includes(task.group) ? task.group : groups[0]);
    const openTasks = tasks.rows.filter(t => !t.done), reading = tasks.state === 'loading' || tasks.state === 'reading' || agenda.state === 'loading' || agenda.state === 'reading';
    const read = tab === 'tasks' ? tasks : tab === 'cal' ? cal : agenda;
    const readText = reading || (tab === 'week' && week.state === 'loading') || (tab === 'cal' && ['loading', 'reading'].includes(cal.state)) ? T.READING : read.readAt ? stamp(read.readAt) + '에 읽음' : '';
    // The event behind a row, wherever it was read; null when it cannot be changed in the popup.
    const eventOf = (calendarId, id) => {
      for (const cals of [agenda.calendars, week.calendars]) {
        const cal = (Array.isArray(cals) ? cals : []).find(c => c.id === calendarId), e = cal && (cal.events || []).find(x => x.id === id);
        if (e) return editable(e) ? { ...e, calendarId, role: cal.role } : null;
      }
      return null;
    };
    const openEvent = row => setDialog({ kind: 'event-edit', calendarId: row.calendarId, id: row.id });
    const weekLabel = (() => { const [, m1, d1] = monday.split('-').map(Number), [, m2, d2] = friday.split('-').map(Number); return `${m1}/${d1} – ${m2}/${d2}`; })();
    // The phone's 주간 일정: the day shown is the one that was pressed, else today, else the week's Monday. Another week
    // keeps the weekday; a press on the dates goes back to this week and today.
    const dayNow = A.dayOf(now), dayShown = weekDay >= monday && weekDay <= friday ? weekDay : dayNow >= monday && dayNow <= friday ? dayNow : monday;
    const goWeek = n => { if (!n) { setWeekOf(''); setWeekDay(''); return; } setWeekOf(A.addDays(monday, n * 7)); setWeekDay(A.addDays(dayShown, n * 7)); };
    // 「+」: the day the screen shows (today; in 주간 일정 the chosen day, on the PC today or the week's Monday).
    const addAny = () => setDialog({ kind: 'new', day: tab !== 'week' ? dayNow : phone ? dayShown : dayNow < monday || dayNow > friday ? monday : dayNow });
    const ctx = { T, opts, cats, groups, nameOf, catsOwn: Boolean(tasks.cats), placeOf, busy, say, setDialog, changeTask, changeCats, tickTask, removeTask, tickDeadline, addEvent,
      eventOf, openEvent, editEvent, removeEvent, tipOn, tipOff,
      // AGENDA-SCHOOL-01: a row of the school timetable is read only here; a press opens its screen of 수업 시간표 관리
      // ('mine' 내 시간표, 'room' 교실 예약). A 자료집계 ('collect') or 연수 서명 ('sign') opens in 학교 업무, on its answer.
      // 급식 지도 · 아침맞이 … ('post') has no screen of its own for a teacher: a press shows the dates still to come (duty-27).
      openSchool: (screen, row) => (screen === 'post' ? setDialog({ kind: 'posts', duty: row.duty, title: row.title }) : screen === 'duty' ? setDialog({ kind: 'duties', row: row }) : screen === 'collect' || screen === 'sign' ? opts.openLinked({ kind: 'work', section: screen, id: row.ask }) : opts.openLinked({ kind: 'timetable', tab: screen === 'data' ? 'mine' : screen })),
      // 학사일정: a row of the school's calendar on top of a day opens its month here.
      calSeen: cal.seen && !phone, openCal: day => { setCalMonth(monthOf(day)); setTab0('cal'); },
      cal, monthShown, monthNow, monthMin, monthMax, setCalMonth, changeCal,
      failId: failure ? failure.id : 0, failText: failure ? failure.text : '', role, now, profile, grid: settings.grid, tasks, agenda, settings, week,
      phone, setTab: setTab0, dayShown, setWeekDay, goWeek, weekLabel };
    const canAddCat = ctx.catsOwn && cats.length < CATEGORY_MAX;

    const MENU = [['today', T.TODAY, 'clock', 0], ['week', T.WEEK, 'week', 0], ['tasks', T.TASKS, 'check', openTasks.length],
      ...(ctx.calSeen ? [['cal', T.SCHOOL, 'cal', 0]] : [])];
    const rail = !menuOpen;
    // LAYOUT-STABLE-01 (owner 2026-12-22, answer 5 「응」): what the window has to say (a write that failed or whose result is
    // not known, the sign-in, the server) has a place that is always there: in the head row on the PC and a tablet, a line
    // of its own under the tabs on a phone. Nothing under it moves when a sentence comes or goes. One sentence at a time:
    // the write's, which stays until its ✕ (HINT-TOAST-01), before the read's.
    const word = failure && !dialog ? { key: 'f' + failure.id, text: failure.text, tone: 'warn', close: true }
      : net === 'session' ? { key: 'session', text: T.SESSION, tone: 'warn' } : net === 'down' ? { key: 'down', text: T.DOWN, tone: 'muted' } : null;
    const said = cls => html`<div class=${cls + (word ? ' ag-said-' + word.tone : '')}>${word ? html`<span key=${word.key} role=${word.close ? 'alert' : 'status'} title=${word.text}>${word.text}</span>
      ${word.close ? html`<button type="button" class="ag-band-x" title=${T.CLOSE} aria-label=${T.CLOSE} onClick=${() => setFailure(null)}>✕</button>` : null}` : null}</div>`;
    const refreshBtn = cls => html`<button type="button" class=${cls + (reading ? ' att-checking' : '')} title=${T.REFRESH} aria-label=${T.REFRESH} aria-disabled=${reading ? 'true' : null}
      onClick=${() => { if (!reading) { setFailure(null); readAll(); } }}><${RefreshIcon} /></button>`;
    const toastEl = toast ? html`<div key=${toast.id} class="att-toast" role="status"><span>${toast.text}</span>${toast.act ? html`<button type="button" onClick=${toast.act.run}>${toast.act.label}</button>` : null}</div>` : null;
    // The phone: ‹ and the window's name, 「+」 (not on 할 일, where every 카테고리 has its own) and ↻, which keeps its place;
    // under them the three screens as tabs.
    if (phone) return html`<div class="agp">
      <div class="agp-shell att-win-shell" inert=${dialog ? true : null}>
        <header class="agp-bar">
          <button type="button" class="agp-ib" title=${opts.backLabel || T.CLOSE} aria-label=${opts.backLabel || T.CLOSE} onClick=${opts.onClose}><${BackIcon} /></button>
          <h1 class="agp-h" id="att-title">${T.WINDOW}</h1>
          ${tab !== 'tasks' ? html`<button type="button" class="agp-ib agp-plus" title=${T.ADD_ANY} aria-label=${T.ADD_ANY} onClick=${addAny}><${PlusIcon} /></button>` : null}
          ${refreshBtn('agp-ib')}
        </header>
        <div class="agp-tabs" role="tablist" aria-label=${T.WINDOW + ' 화면'}>${MENU.map(row => html`<button type="button" role="tab" key=${row[0]} data-tab=${row[0]}
          aria-selected=${tab === row[0] ? 'true' : 'false'} class=${tab === row[0] ? 'ag-on' : ''} onClick=${() => setTab0(row[0])}>${row[1]}</button>`)}</div>
        ${said('agp-said')}
        <main class="agp-main att-win-main">${tab === 'tasks' ? html`<${PhoneTasks} ctx=${ctx} />` : tab === 'week' ? html`<${PhoneWeek} ctx=${ctx} />` : html`<${PhoneToday} ctx=${ctx} />`}</main>
      </div>
      ${dialog ? html`<${DialogHost} ctx=${ctx} d=${dialog} />` : null}
      ${toastEl}
    </div>`;
    return html`<div class="att att-overlay att-win ag">
      <div class="att-modal att-win-shell att-win-narrow" inert=${dialog ? true : null}>
        <nav class=${'att-menu att-menu-note' + (rail ? ' att-menu-rail' : ' att-menu-drawer')} aria-label=${T.WINDOW + ' 화면'}>
          <button type="button" class="att-menu-ham" aria-label=${menuOpen ? T.MENU_FOLD : T.MENU_OPEN} title=${menuOpen ? T.MENU_FOLD : T.MENU_OPEN} aria-expanded=${menuOpen ? 'true' : 'false'} onClick=${() => setMenuOpen(!menuOpen)}><${Icon} name="menu" /></button>
          ${opts.onHome ? html`<button type="button" class="att-menu-row att-menu-home" title=${rail ? T.HOME : null} aria-label=${rail ? T.HOME : null} onClick=${() => opts.onHome()}>
            <${Icon} name="home" /><span class="att-menu-nm"><span class="att-menu-t">${T.HOME}</span></span></button>` : null}
          ${MENU.map(row => html`<button type="button" key=${row[0]} data-tab=${row[0]} class=${'att-menu-row' + (tab === row[0] ? ' att-on' : '')} aria-current=${tab === row[0] ? 'page' : null}
            title=${rail ? row[1] : null} aria-label=${rail ? row[1] + (row[3] ? ' ' + row[3] : '') : null} onClick=${() => setTab0(row[0])}>
            <${Icon} name=${row[2]} /><span class="att-menu-nm"><span class="att-menu-t">${row[1]}</span><span class="att-menu-b" aria-hidden="true">${row[1]}</span></span>
            ${row[3] ? html`<span class="ag-menu-n">${row[3]}</span>` : null}</button>`)}
        </nav>
        ${menuOpen ? html`<div class="att-win-scrim" onClick=${() => setMenuOpen(false)}></div>` : null}
        <div class="att-win-main">
          <div class="att-head">
            <h2 class="att-title" id="att-title">${tab === 'tasks' ? T.TASKS : tab === 'week' ? T.WEEK : tab === 'cal' ? T.SCHOOL : T.TODAY}${tab === 'cal' && cal.body ? html`<small class="ag-title-n">${cal.body.school}</small>` : null}${tab === 'tasks' && tasks.readAt ? html`<small class="ag-title-n">${openTasks.length}</small>` : null}${tab === 'today' ? html`<small class="ag-title-n">${dayLabel(A.dayOf(now))}</small>` : null}</h2>
            ${/* The week: 「‹ 12/21 – 12/25 ›」, the dates in the middle (owner 2026-12-22 「가운데에 12/21 - 12/25 있고 왼쪽 오른쪽에 < >
                 이거 두면 돼 … 버튼 나열 금지」, and 「3번도 응」 for the PC and the tablet). A press on the dates is this week. */ null}
            ${tab === 'week' ? html`<span class="ag-wk">
              <button type="button" class="ag-wk-go" title=${T.WEEK_PREV} aria-label=${T.WEEK_PREV} onClick=${() => setWeekOf(A.addDays(monday, -7))}>‹</button>
              <button type="button" class="ag-wk-range" title=${T.WEEK_THIS} aria-label=${weekLabel + ' · ' + T.WEEK_THIS} onClick=${() => setWeekOf('')}>${weekLabel}</button>
              <button type="button" class="ag-wk-go" title=${T.WEEK_NEXT} aria-label=${T.WEEK_NEXT} onClick=${() => setWeekOf(A.addDays(monday, 7))}>›</button></span>` : null}
            ${said('ag-said')}
            ${tab === 'tasks' && ctx.catsOwn ? html`<button type="button" class=${'att-btn-quiet ag-catadd' + (canAddCat ? '' : ' ag-off')} aria-disabled=${canAddCat ? null : 'true'} title=${canAddCat ? null : T.CAT_LIMIT}
              onClick=${() => (canAddCat ? setDialog({ kind: 'cat-add' }) : say(T.CAT_LIMIT))}>${T.CAT_ADD}</button>` : null}
            <span class="att-save">${readText}</span>
            ${tab !== 'tasks' && tab !== 'cal' ? html`<button type="button" class="att-btn-quiet att-plus" title=${T.ADD_ANY} aria-label=${T.ADD_ANY} onClick=${addAny}><${PlusIcon} /></button>` : null}
            ${refreshBtn('att-refresh')}
          </div>
          <div class="att-body ag-body">
            ${tab === 'tasks' ? html`<${TasksPage} ctx=${ctx} />` : tab === 'week' ? html`<${WeekPage} ctx=${ctx} />` : tab === 'cal' ? html`<${CalPage} ctx=${ctx} />` : html`<${TodayPage} ctx=${ctx} />`}
          </div>
        </div>
      </div>
      ${dialog ? html`<${DialogHost} ctx=${ctx} d=${dialog} />` : null}
      ${tip && !dialog ? html`<${Tip} tip=${tip} />` : null}
      ${toastEl}
    </div>`;
  }

  // ---------------------------------------------------------------- 할 일
  const newestFirst = (a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0);
  function groupRows(ctx, group) {
    const mine = ctx.tasks.rows.filter(t => ctx.placeOf(t) === group);
    return { open: mine.filter(t => !t.done).sort(newestFirst), done: mine.filter(t => t.done).sort((a, b) => ((a.doneAt || '') < (b.doneAt || '') ? 1 : -1)) };
  }

  function TasksPage(p) {
    const ctx = p.ctx, T = ctx.T, n = ctx.groups.length;
    if (ctx.tasks.state === 'failed') return html`<div class="att-notice att-warn ag-fail" role="status">${T.TASKS_UNREAD}</div>`;
    // One 카테고리: one wide card. Two: side by side. Three and more: two a row, a row more for every two (2-2-1, 2-2-2 …).
    return html`<div class="ag-page">
      ${ctx.tasks.state === 'stale' ? html`<div class="att-notice att-warn ag-in" role="status">${T.TASKS_UNREAD}</div>` : null}
      <div class=${'ag-grid ' + (n === 1 ? 'ag-grid1' : n === 2 ? 'ag-grid2' : 'ag-gridn')}>${ctx.cats.map((cat, i) => html`<${GroupCard} key=${cat.id} ctx=${ctx} group=${cat.id} at=${i} limit=${listLimit(n)} />`)}</div>
    </div>`;
  }

  function GroupCard(p) {
    const ctx = p.ctx, T = ctx.T, rows = groupRows(ctx, p.group), name = ctx.nameOf(p.group);
    const shown = rows.open.slice(0, p.limit), rest = rows.open.length - shown.length;
    const loading = ctx.tasks.state === 'loading';
    return html`<section class="ag-card" aria-label=${name}>
      <header class="ag-card-h"><h3 title=${name}>${name}</h3><span class="ag-card-n">${loading ? '' : rows.open.length}</span><span class="ag-fill"></span>
        <button type="button" class="att-btn-quiet att-plus" title=${T.ADD} aria-label=${name + ' ' + T.ADD} onClick=${() => ctx.setDialog({ kind: 'add', group: p.group })}><${PlusIcon} /></button>
        ${ctx.catsOwn ? html`<${CatMenu} ctx=${ctx} id=${p.group} at=${p.at} />` : null}</header>
      <div class="ag-list" tabindex="-1">
        ${loading ? html`<p class="ag-empty">${T.READING}</p>` : !rows.open.length ? html`<p class="ag-empty">${T.NO_TASKS}</p>` : null}
        ${shown.map(task => html`<${TaskRow} key=${task.id} ctx=${ctx} task=${task} />`)}
        ${rest > 0 ? html`<div class="ag-rest"><button type="button" class="ag-link" onClick=${() => ctx.setDialog({ kind: 'group', group: p.group, mode: 'open' })}>${T.REST(rest)}</button></div>` : null}
      </div>
      <footer class="ag-card-f">${rows.done.length ? html`<button type="button" class="ag-fold" onClick=${() => ctx.setDialog({ kind: 'group', group: p.group, mode: 'done' })}>${T.DONE_TASKS(rows.done.length)}</button>` : null}</footer>
    </section>`;
  }

  function TaskRow(p) {
    const ctx = p.ctx, T = ctx.T, task = p.task, wait = Boolean(ctx.busy[task.id]);
    const att = task.source && task.source.kind === 'attendance';
    return html`<div class=${'ag-row' + (task.done ? ' ag-done' : '') + (wait ? ' ag-wait' : '')}>
      <input type="checkbox" class="ag-ck" checked=${task.done} disabled=${wait} aria-label=${T.DONE_LABEL(task.title)} onChange=${() => ctx.tickTask(task)} />
      <button type="button" class="ag-row-t" onClick=${() => { ctx.tipOff(); ctx.setDialog({ kind: 'edit', id: task.id }); }}
        onMouseEnter=${ev => ctx.tipOn(task, ev.currentTarget)} onMouseLeave=${ctx.tipOff} onFocus=${ev => ctx.tipOn(task, ev.currentTarget)} onBlur=${ctx.tipOff}>
        <span class="ag-row-tt">${task.title}</span>${task.notes ? html`<span class="ag-row-nt">${excerpt(task.notes)}</span>` : null}</button>
      ${att ? html`<span class="att-chip att-muted">${T.ATTENDANCE}</span>` : null}
      ${p.where ? html`<span class="ag-when" title=${p.where}>${p.where}</span>` : null}
      ${p.plain ? null : html`<${RowMenu} ctx=${ctx} task=${task} />`}
    </div>`;
  }

  // A ⋮ and its menu. items: [label, run, why] or null for the line; an item with a `why` stays, grey, and a press says
  // why it cannot be used (MORE-MENU-01).
  function Menu(p) {
    const ctx = p.ctx, T = ctx.T, [open, setOpen] = useState(false), box = useRef(null), pop = useRef(null);
    useEffect(() => {
      if (!open) return undefined;
      const away = ev => { if (box.current && !box.current.contains(ev.target)) setOpen(false); };
      const key = ev => { if (ev.key === 'Escape') { ev.stopPropagation(); ev.preventDefault(); setOpen(false); } };
      document.addEventListener('mousedown', away, true);
      document.addEventListener('keydown', key, true);
      return () => { document.removeEventListener('mousedown', away, true); document.removeEventListener('keydown', key, true); };
    }, [open]);
    // The menu stays inside the window: it opens upward when it would not fit below.
    useLayoutEffect(() => {
      const el = pop.current;
      if (!open || !el) return;
      el.classList.remove('ag-pop-up');
      if (el.getBoundingClientRect().bottom > window.innerHeight - 8) el.classList.add('ag-pop-up');
    }, [open]);
    return html`<span class="ag-more" ref=${box}>
      <button type="button" class="att-more" data-focus=${p.focusKey || null} aria-haspopup="menu" aria-expanded=${open ? 'true' : 'false'} aria-label=${p.label} title=${T.MORE} onClick=${() => { ctx.tipOff(); setOpen(!open); }}><${MoreIcon} /></button>
      ${open ? html`<span class="ag-pop" role="menu" ref=${pop}>${p.items.map((item, i) => (item === null ? html`<span key=${i} class="ag-sep" role="separator"></span>`
        : html`<button type="button" key=${i} role="menuitem" class=${item[2] ? 'ag-off' : ''} aria-disabled=${item[2] ? 'true' : null} title=${item[2] || null}
            onClick=${() => { const more = box.current && box.current.querySelector('.att-more'); if (more) more.focus(); setOpen(false); if (item[2]) ctx.say(item[2]); else item[1](); }}>${item[0]}</button>`))}
      </span>` : null}
    </span>`;
  }
  // A row's ⋮: 카테고리 이동 · 수정 · — · 삭제.
  function RowMenu(p) {
    const ctx = p.ctx, T = ctx.T, task = p.task;
    const att = task.source && task.source.kind === 'attendance';
    const noMove = att ? T.ATT_FIXED : ctx.groups.length < 2 ? T.NO_MOVE : '';
    // A phone opens the same menu as a popup in the middle of the screen (RowPop).
    if (ctx.phone) return html`<button type="button" class="att-more" data-focus=${'row:' + task.id} aria-haspopup="dialog" aria-label=${T.ROW_MENU(task.title)} title=${T.MORE}
      onClick=${() => ctx.setDialog({ kind: 'row-menu', id: task.id })}><${MoreIcon} /></button>`;
    return html`<${Menu} ctx=${ctx} label=${T.ROW_MENU(task.title)} focusKey=${'row:' + task.id} items=${[
      [T.MOVE, () => ctx.setDialog({ kind: 'move', id: task.id }), noMove],
      [T.FIX, () => ctx.setDialog({ kind: 'edit', id: task.id })],
      null,
      [T.DELETE, () => ctx.removeTask(task)]]} />`;
  }
  // A card's ⋮: 이름 수정 · 앞으로 이동 · 뒤로 이동 · — · 삭제.
  function CatMenu(p) {
    const ctx = p.ctx, T = ctx.T, n = ctx.cats.length, move = to => () => ctx.changeCats({ action: 'move', id: p.id, to });
    return html`<${Menu} ctx=${ctx} label=${T.CAT_MENU(ctx.nameOf(p.id))} focusKey=${'cat:' + p.id} items=${[
      [T.CAT_RENAME_ITEM, () => ctx.setDialog({ kind: 'cat-rename', id: p.id })],
      [T.CAT_FORWARD, move(p.at - 1), p.at === 0 ? T.CAT_FIRST_ALREADY : ''],
      [T.CAT_BACK, move(p.at + 1), p.at === n - 1 ? T.CAT_LAST_ALREADY : ''],
      null,
      [T.DELETE, () => ctx.setDialog({ kind: 'cat-delete', id: p.id }), n < 2 ? T.CAT_LAST : '']]} />`;
  }
  // The whole title and 세부 내용 of the row under the mouse: under the row, or over it when there is no room below.
  function Tip(p) {
    const t = p.tip, box = useRef(null);
    useLayoutEffect(() => {
      const el = box.current;
      if (!el) return;
      const w = el.offsetWidth, h = el.offsetHeight, below = t.bottom + 6;
      el.style.left = Math.max(8, Math.min(t.left, window.innerWidth - w - 8)) + 'px';
      el.style.top = (below + h <= window.innerHeight - 8 ? below : Math.max(8, t.top - h - 6)) + 'px';
      el.style.visibility = 'visible';
    }, [t.id, t.left, t.top]);
    return html`<div class="ag-tip" role="tooltip" ref=${box}><b>${t.title}</b>${t.notes ? html`<p>${t.notes}</p>` : null}</div>`;
  }

  // ---------------------------------------------------------------- 오늘 일정
  function TodayPage(p) {
    const ctx = p.ctx, T = ctx.T;
    const input = { profile: ctx.profile, grid: ctx.grid, calendars: ctx.agenda.calendars, holidays: ctx.agenda.holidays, school: ctx.agenda.school, now: ctx.now };
    const day = A.today(input), dl = A.deadlines(input);
    const agendaFailed = ctx.agenda.state === 'failed' || ctx.agenda.state === 'stale' || (ctx.agenda.state === 'ok' && day.partial);
    const deadlinesFailed = agendaFailed || ctx.agenda.openUnread === true;   // DEADLINE-OPEN-01 (C6)
    const loading = ctx.agenda.state === 'loading';
    const noCalendar = ctx.agenda.state === 'ok' && Array.isArray(ctx.agenda.calendars) && !ctx.agenda.calendars.length;
    // The now-line stands before the first row that is not over.
    const at = day.rows.findIndex(r => !r.past);
    return html`<div class="ag-halves">
      <section class="ag-card ag-half" aria-label=${T.TODAY}>
        <header class="ag-card-h"><h3>${T.TODAY}</h3><span class="ag-card-n">${dayLabel(day.day)}</span></header>
        <div class="ag-list" tabindex="-1">
          ${agendaFailed ? html`<div class="att-notice att-warn ag-in" role="status">${T.AGENDA_UNREAD}</div>` : null}
          ${ctx.settings.state === 'failed' ? html`<div class="att-notice att-warn ag-in" role="status">${T.SETTINGS_UNREAD}</div>` : null}
          ${day.top.map(a => html`<div class="ag-trow ag-top" key=${a.calendarId + a.id}>
            <span class=${'att-chip ' + (a.role === 'school' ? 'ag-chip-school' : 'att-muted')}>${topWord(T, a)}</span>
            ${a.school ? html`<button type="button" class="ag-t ag-open" title=${a.title} data-focus=${'sc:' + a.id} onClick=${() => ctx.openSchool(a.school, a)}>${a.title}</button>`
              : a.cal && ctx.calSeen ? html`<button type="button" class="ag-t ag-open" title=${a.title} data-focus=${'sc:' + a.id} onClick=${() => ctx.openCal(a.from)}>${a.title}</button>`
              : a.kind !== 'holiday' && ctx.eventOf(a.calendarId, a.id) ? html`<button type="button" class="ag-t ag-open" title=${a.title} data-focus=${'ev:' + a.id} onClick=${() => ctx.openEvent(a)}>${a.title}</button>`
              : html`<span class="ag-t" title=${a.title}>${a.title}</span>`}
            ${a.from !== a.to ? html`<span class="ag-when">${shortDay(a.from) + ' ~ ' + shortDay(a.to)}</span>` : a.kind === 'collect' ? html`<span class="ag-when">${T.LAST_DAY}</span>` : a.kind === 'post' ? html`<span class="ag-sub" title=${a.sub}>${a.sub}</span>` : a.role === 'school' && a.kind !== 'holiday' && a.kind !== 'homeClass' ? html`<span class="ag-when">${T.ALL_DAY}</span>` : null}</div>`)}
          ${!day.rows.length && !day.top.length && !loading && !agendaFailed ? html`<p class="ag-empty">${T.NO_ROWS}</p>` : null}
          ${day.rows.map((r, i) => html`${i === at && day.nowAt !== null ? html`<div class="ag-now" key="now" aria-hidden="true"><b>${A.clock(day.nowAt)}</b></div>` : null}
            <div key=${r.kind + r.start + (r.id || r.period || '')} class=${'ag-trow' + (r.past ? ' ag-past' : '') + (r.current ? ' ag-cur' : '') + (r.kind === 'deadline' && r.done ? ' ag-done' : '')}>
              <span class="ag-time"><b>${r.startsBefore ? T.GOES_ON : A.clock(r.start)}</b>${r.end > r.start && !r.endsAfter ? html`<i>${A.clock(r.end)}</i>` : null}</span>
              ${PLAN_KINDS.includes(r.kind) ? null : html`<span class=${'att-chip ' + (r.kind === 'class' ? 'ag-chip-class' : r.kind === 'deadline' ? 'att-warn' : 'att-muted')}>${r.kind === 'class' ? T.PERIOD(r.period) : T.KIND[r.kind] || T.KIND.event}</span>`}
              ${r.school ? html`<button type="button" class="ag-t ag-open" title=${r.title || null} data-focus=${'sc:' + r.kind + r.start} onClick=${() => ctx.openSchool(r.school, r)}>${r.title || T.KIND[r.kind] || ''}</button>`
                : r.id && ctx.eventOf(r.calendarId, r.id) ? html`<button type="button" class="ag-t ag-open" title=${r.title || null} data-focus=${'ev:' + r.id} onClick=${() => ctx.openEvent(r)}>${r.title || T.KIND[r.kind] || ''}</button>`
                : html`<span class="ag-t" title=${r.title || null}>${r.title || T.KIND[r.kind] || ''}</span>`}
              ${r.changed ? html`<span class="att-chip ag-chip-chg">${T.CHANGED}</span>` : null}
              ${r.kind === 'duty' ? html`<span class="ag-sub">${T.DUTY_ROLE(r.chief)}</span>` : r.kind === 'booking' ? html`<span class="ag-sub">${T.PERIOD(r.period)}</span>` : r.sub ? html`<span class="ag-sub" title=${r.sub}>${r.sub}</span>` : null}
              ${r.current ? html`<span class="ag-when ag-live">${T.LIVE}</span>` : null}
            </div>`)}
          ${at < 0 && day.nowAt !== null && day.rows.length ? html`<div class="ag-now" aria-hidden="true"><b>${A.clock(day.nowAt)}</b></div>` : null}
        </div>
      </section>
      <section class="ag-card ag-half" aria-label=${T.DEADLINES}>
        <header class="ag-card-h"><h3>${T.DEADLINES}</h3><span class="ag-card-n">${ctx.agenda.readAt ? dl.list.length : ''}</span></header>
        <div class="ag-list" tabindex="-1">
          ${deadlinesFailed ? html`<div class="att-notice att-warn ag-in" role="status">${T.AGENDA_UNREAD}</div>` : null}
          ${loading ? html`<p class="ag-empty">${T.READING}</p>` : null}
          ${noCalendar ? html`<p class="ag-empty">${T.NO_CALENDAR}</p>
            <div class="ag-rest ag-center"><button type="button" class="att-btn-quiet" onClick=${() => ctx.opts.openLinked({ kind: 'setup', row: 'lists' })}>${T.OPEN_SETUP}</button></div>` : null}
          ${!loading && !noCalendar && !deadlinesFailed && !dl.list.length ? html`<p class="ag-empty">${T.NO_DEADLINES}</p>` : null}
          ${dl.list.map(row => (row.ask ? html`<${CollectRow} key=${row.id} ctx=${ctx} row=${row} />` : html`<${DeadlineRow} key=${row.calendarId + row.id} ctx=${ctx} row=${row} />`))}
        </div>
        <footer class="ag-card-f">${dl.done.length ? html`<button type="button" class="ag-fold" onClick=${() => ctx.setDialog({ kind: 'deadlines' })}>${T.DONE_DEADLINES(dl.done.length)}</button>` : null}</footer>
      </section>
    </div>`;
  }

  // A 자료집계 or 연수 서명 I have not answered. No tick box: a press opens it in 학교 업무, where it is answered.
  function CollectRow(p) {
    const ctx = p.ctx, T = ctx.T, row = p.row, today = A.dayOf(ctx.now);
    const mark = !row.day ? '' : row.late ? T.LATE : row.left === 0 ? T.DUE_TODAY : 'D-' + row.left;
    // The same columns as a 마감 of my own: the tick box's place stays empty, then the day mark, the title, the day.
    return html`<div class="ag-row ag-collect">
      <span class="ag-ck ag-ck-none" aria-hidden="true"></span>
      ${mark ? html`<span class=${'att-chip ' + (row.late ? 'ag-chip-late' : row.left === 0 ? 'att-warn' : 'att-muted')}>${mark}</span>` : null}
      <span class="att-chip ag-chip-school">${row.school === 'sign' ? T.SIGN : T.COLLECT}</span>
      <button type="button" class="ag-row-t ag-open" title=${row.title} data-focus=${'sc:' + row.id} onClick=${() => ctx.openSchool(row.school, row)}><span class="ag-row-tt">${row.title}</span></button>
      <span class=${'ag-when' + (row.late ? ' ag-when-late' : '')}>${row.day ? T.UNTIL(row.day === today ? T.DUE_TODAY : shortDay(row.day)) : T.NO_UNTIL}</span></div>`;
  }

  function DeadlineRow(p) {
    const ctx = p.ctx, T = ctx.T, row = p.row, wait = Boolean(ctx.busy[row.id]);
    const today = A.dayOf(ctx.now);
    const mark = row.late ? T.LATE : row.left === 0 ? T.DUE_TODAY : 'D-' + row.left;
    const when = (row.day === today ? T.DUE_TODAY : shortDay(row.day)) + ' ' + A.clock(row.at);
    return html`<div class=${'ag-row' + (wait ? ' ag-wait' : '') + (p.done ? ' ag-done' : '')}>
      <input type="checkbox" class="ag-ck" checked=${Boolean(p.done)} disabled=${wait} aria-label=${T.DONE_LABEL(row.title)} onChange=${() => ctx.tickDeadline(row, !p.done)} />
      ${p.done ? null : html`<span class=${'att-chip ' + (row.late ? 'ag-chip-late' : row.left === 0 ? 'att-warn' : 'att-muted')}>${mark}</span>`}
      ${!p.done && ctx.eventOf(row.calendarId, row.id) ? html`<button type="button" class="ag-row-t" title=${row.title} data-focus=${'due:' + row.id} onClick=${() => ctx.openEvent(row)}><span class="ag-row-tt">${row.title}</span></button>`
        : html`<span class="ag-row-t ag-plain" title=${row.title}>${row.title}</span>`}
      <span class=${'ag-when' + (row.late && !p.done ? ' ag-when-late' : '')}>${when}</span>
    </div>`;
  }

  // ---------------------------------------------------------------- 주간 일정
  function WeekPage(p) {
    const ctx = p.ctx, T = ctx.T, w = ctx.week, today = A.dayOf(ctx.now);
    const view = A.week({ profile: ctx.profile, grid: ctx.grid, calendars: w.calendars, holidays: w.holidays, school: w.school, now: ctx.now, day: w.monday });
    const failed = w.state === 'failed' || w.state === 'stale' || (w.state === 'ok' && view.days.some(d => d.partial));
    // An all-day 일정 is one bar over the days of this week it holds.
    const bars = new Map();
    view.days.forEach((d, i) => d.top.forEach(a => {
      const key = a.calendarId + '\n' + a.id, bar = bars.get(key) || { ...a, first: i, last: i };
      bar.last = i;
      bars.set(key, bar);
    }));
    const head = d => { const [, m, dd] = d.day.split('-').map(Number); return html`<div key=${d.day} class=${'ag-wk-dh' + (d.day === today ? ' ag-on' : '')}>${WEEK[d.weekday]}<span>${m}/${dd}</span></div>`; };
    const item = (r, i) => {
      const lead = r.kind === 'class' ? T.PERIOD(r.period) : r.startsBefore ? T.GOES_ON : A.clock(r.start);
      const text = r.kind === 'deadline' ? T.DEADLINE_MARK + ' ' + r.title : SCHOOL_KINDS.includes(r.kind) ? T.KIND[r.kind] + ' ' + r.title : r.title + (r.kind === 'class' && r.sub ? ' ' + r.sub : '');
      const cls = 'ag-wk-it' + (r.kind === 'class' ? ' ag-cls' : r.kind === 'deadline' ? ' ag-due' : '') + (r.kind === 'deadline' && r.done ? ' ag-done' : '');
      const inner = html`<span class="ag-wk-t">${lead}</span><span class="ag-wk-x" title=${text}>${text}</span>${r.changed ? html`<span class="ag-wk-chg">${T.CHANGED}</span>` : null}`;
      if (r.school) return html`<button type="button" key=${r.kind + r.start + (r.id || r.period || i)} class=${cls + ' ag-open'} data-focus=${'wk:' + r.kind + r.start} onClick=${() => ctx.openSchool(r.school, r)}>${inner}</button>`;
      return r.id && ctx.eventOf(r.calendarId, r.id)
        ? html`<button type="button" key=${r.kind + r.start + r.id} class=${cls + ' ag-open'} data-focus=${'wk:' + r.id} onClick=${() => ctx.openEvent(r)}>${inner}</button>`
        : html`<div key=${r.kind + r.start + (r.id || r.period || i)} class=${cls}>${inner}</div>`;
    };
    return html`<section class="ag-card ag-week" aria-label=${T.WEEK}>
      ${failed ? html`<div class="att-notice att-warn ag-in" role="status">${T.AGENDA_UNREAD}</div>` : null}
      ${ctx.settings.state === 'failed' ? html`<div class="att-notice att-warn ag-in" role="status">${T.SETTINGS_UNREAD}</div>` : null}
      <div class="ag-wk-scroll" tabindex="-1">
        <div class="ag-wk-head">${view.days.map(head)}</div>
        ${bars.size ? html`<div class="ag-wk-band">${[...bars.values()].map(b => {
          const text = b.title + (b.from !== b.to ? ' · ' + shortDay(b.from) + ' ~ ' + shortDay(b.to) : ''), place = { gridColumn: (b.first + 1) + ' / ' + (b.last + 2) };
          if (b.school) return html`<button type="button" key=${b.calendarId + b.id} class="ag-open" style=${place} title=${b.title} data-focus=${'wk:' + b.id} onClick=${() => ctx.openSchool(b.school, b)}>${topWord(T, b) + ' ' + text}</button>`;
          if (b.cal && ctx.calSeen) return html`<button type="button" key=${b.calendarId + b.id} class="ag-open" style=${place} title=${b.title} data-focus=${'wk:' + b.id} onClick=${() => ctx.openCal(b.from)}>${text}</button>`;
          return b.kind !== 'holiday' && ctx.eventOf(b.calendarId, b.id)
            ? html`<button type="button" key=${b.calendarId + b.id} class=${(b.role === 'school' ? '' : 'ag-work ') + 'ag-open'} style=${place} title=${b.title} data-focus=${'wk:' + b.id} onClick=${() => ctx.openEvent(b)}>${text}</button>`
            : html`<div key=${b.calendarId + b.id} class=${b.role === 'school' ? '' : 'ag-work'} style=${place} title=${b.title}>${text}</div>`;
        })}</div>` : null}
        <div class="ag-wk-cols">${view.days.map(d => html`<div key=${d.day} class="ag-wk-col">${d.rows.filter(r => ['class', 'duty', 'post', 'booking', 'event', 'deadline'].includes(r.kind)).map(item)}</div>`)}</div>
      </div>
    </section>`;
  }

  // ---------------------------------------------------------------- 학사일정
  // The school's calendar of one month (owner 2026-12-25, docs/design/merged-parts/duty-screens/calendar-month.png):
  // Monday to Friday, five rows. Blue is an event of NEIS, green one entered in the app, a day off has the grey cell
  // and its name in red. A cell shows three lines; with more events the third line is 「n개 더」 and opens the day.
  // The column 「토·일」 is there only in a month in which a Saturday or a Sunday has an event; the weekend days of the
  // month stand in the row of their week, and the ones before the first Monday in the first row.
  function CalPage(p) {
    const ctx = p.ctx, T = ctx.T, c = ctx.cal, month = ctx.monthShown, today = A.dayOf(ctx.now);
    const body = c.month === month ? c.body : null, events = body ? body.events : [];
    const [y, m] = month.split('-').map(Number), start = calStart(month);
    const inMonth = day => monthOf(day) === month;
    const rows = Array.from({ length: CAL_ROWS }, (_, r) => {
      const monday = A.addDays(start, r * 7);
      const ends = [A.addDays(monday, 5), A.addDays(monday, 6)].concat(r === 0 ? [A.addDays(monday, -2), A.addDays(monday, -1)] : []).filter(inMonth).sort();
      return { days: [0, 1, 2, 3, 4].map(i => A.addDays(monday, i)), ends: ends.map(day => ({ day, list: calOf(events, day) })).filter(x => x.list.length) };
    });
    const weekend = rows.some(r => r.ends.length);
    const go = n => ctx.setCalMonth(shiftMonth(month, n));
    const off = (dis, run) => ({ 'aria-disabled': dis ? 'true' : null, onClick: () => { if (!dis) run(); } });
    const chip = (e, day, lead) => html`<button type="button" key=${e.id + day} class=${'ag-cal-ev ' + (e.off ? 'ag-cal-off' : e.src === 'neis' ? 'ag-cal-neis' : 'ag-cal-app')} title=${calText(T, e)}
      data-focus=${'cal:' + e.id + day} onClick=${() => ctx.setDialog({ kind: 'cal-event', id: e.id, day })}>${(lead || '') + calText(T, e)}</button>`;
    const more = (n, day) => html`<button type="button" class="ag-cal-more" data-focus=${'cal:more' + day} onClick=${() => ctx.setDialog({ kind: 'cal-day', day })}>${T.MORE_N(n)}</button>`;
    const cell = day => {
      if (!inMonth(day)) return html`<div key=${day} class="ag-cal-c"></div>`;
      const list = calOf(events, day), closed = list.some(e => e.off && !calGrades(e).length);
      const show = list.length > CAL_LINES ? list.slice(0, CAL_LINES - 1) : list;
      return html`<div key=${day} class=${'ag-cal-c' + (closed ? ' ag-cal-closed' : '') + (day === today ? ' ag-cal-today' : '')}><i>${Number(day.slice(8))}</i>
        ${show.map(e => chip(e, day))}${list.length > show.length ? more(list.length - show.length, day) : null}</div>`;
    };
    // The weekend cell says its days, and each line its day when the cell holds more than one.
    const endCell = (r, i) => {
      const all = r.ends.flatMap(x => x.list.map(e => ({ e, day: x.day })));
      const show = all.length > CAL_LINES ? all.slice(0, CAL_LINES - 1) : all;
      return html`<div key=${'w' + i} class="ag-cal-c ag-cal-end"><i>${r.ends.map(x => Number(x.day.slice(8)) + '(' + WEEK[weekdayNo(x.day)] + ')').join(' · ')}</i>
        ${show.map(x => chip(x.e, x.day, r.ends.length > 1 ? Number(x.day.slice(8)) + ' ' : ''))}${all.length > show.length ? more(all.length - show.length, all[show.length].day) : null}</div>`;
    };
    const failed = c.state === 'failed' || c.state === 'stale';
    return html`<section class="ag-card ag-cal" aria-label=${T.SCHOOL}>
      <header class="ag-cal-h"><b>${T.MONTH(y, m)}</b><span class="ag-fill"></span>
        <button type="button" class="att-btn-quiet" ...${off(month <= ctx.monthMin, () => go(-1))}>${T.MONTH_PREV}</button>
        <button type="button" class="att-btn-quiet" ...${off(month === ctx.monthNow, () => ctx.setCalMonth(''))}>${T.MONTH_THIS}</button>
        <button type="button" class="att-btn-quiet" ...${off(month >= ctx.monthMax, () => go(1))}>${T.MONTH_NEXT}</button>
        ${body && body.canEdit ? html`<button type="button" class="att-btn" data-focus="cal:add" onClick=${() => ctx.setDialog({ kind: 'cal-form', day: inMonth(today) ? today : month + '-01' })}>${T.CAL_ADD}</button>` : null}</header>
      ${failed ? html`<div class="att-notice att-warn ag-in" role="status">${T.CAL_UNREAD}</div>` : null}
      <div class="ag-wk-scroll" tabindex="-1">
        <div class=${'ag-cal-grid' + (weekend ? ' ag-cal-six' : '')}>
          ${['월', '화', '수', '목', '금'].concat(weekend ? [T.WEEKEND] : []).map(w => html`<div key=${w} class="ag-cal-wd">${w}</div>`)}
          ${rows.map((r, i) => html`${r.days.map(cell)}${weekend ? endCell(r, i) : null}`)}
        </div>
      </div>
    </section>`;
  }

  // ---------------------------------------------------------------- the phone's screens
  // AGENDA-PHONE-01 (owner 2026-12-22, mockup prototype-2026-12-22-agenda-phone.html): the same window on a phone. One page
  // with three tabs in place of the left menu. 오늘 일정 is the day in time order and under it the 마감 that are open and
  // the first 할 일; 주간 일정 is one day at a time, chosen in a strip of the five days; 할 일 is one list a 카테고리.
  // The state and every request are App's, as on the PC: only what is drawn differs.
  const PHONE_TODAY_TASKS = 3;
  const phoneNotice = text => html`<div class="att-notice att-warn" role="status">${text}</div>`;
  // The rows of one day. p.only leaves rows out (주간 일정 shows lessons, 일정 and 마감, as the PC's week does); p.today
  // marks what is over and what is going on.
  function PhoneDayRows(p) {
    const ctx = p.ctx, T = ctx.T, day = p.day;
    return html`${day.top.map(a => html`<div class="agp-trow agp-top" key=${a.calendarId + a.id}>
        <span class=${'att-chip ' + (a.role === 'school' ? 'ag-chip-school' : 'att-muted')}>${topWord(T, a)}</span>
        ${a.school ? html`<button type="button" class="agp-t ag-open" data-focus=${'sc:' + a.id} onClick=${() => ctx.openSchool(a.school, a)}>${a.title}</button>`
          : a.kind !== 'holiday' && ctx.eventOf(a.calendarId, a.id) ? html`<button type="button" class="agp-t ag-open" data-focus=${'ev:' + a.id} onClick=${() => ctx.openEvent(a)}>${a.title}</button>`
          : html`<span class="agp-t">${a.title}</span>`}
        ${a.from !== a.to ? html`<span class="agp-r">${shortDay(a.from) + ' ~ ' + shortDay(a.to)}</span>` : a.kind === 'collect' ? html`<span class="agp-r">${T.LAST_DAY}</span>` : null}</div>`)}
      ${day.rows.filter(p.only || (() => true)).map((r, i) => {
        // A 시험감독 or a 교실 예약 leads with its period like a lesson, and its word stands before the title: the narrow
        // lead column holds three letters.
        const ofSchool = SCHOOL_KINDS.includes(r.kind), plan = PLAN_KINDS.includes(r.kind), lead = r.kind === 'class' || ofSchool ? T.PERIOD(r.period) : T.KIND[r.kind] || T.KIND.event;
        const right = r.kind === 'post' ? '~' + A.clock(r.end) : r.kind === 'deadline' ? (p.today && !r.done ? T.DUE_TODAY : '') : r.kind === 'event' ? (r.end > r.start && !r.endsAfter ? '~' + A.clock(r.end) : '')
          : r.changed ? T.CHANGED : r.kind === 'duty' ? T.DUTY_ROLE(r.chief) : r.sub || '';
        const cls = 'agp-trow' + (r.kind === 'class' ? ' agp-cls' : r.kind === 'deadline' ? ' agp-due' : '') + (r.changed ? ' agp-chg' : '')
          + (p.today && r.past ? ' ag-past' : '') + (p.today && r.current ? ' ag-cur' : '') + (r.kind === 'deadline' && r.done ? ' ag-done' : '');
        return html`<div key=${r.kind + r.start + (r.id || r.period || i)} class=${cls}>
          <b class="agp-time">${r.startsBefore ? T.GOES_ON : A.clock(r.start)}</b><span class="agp-kind">${lead}</span>
          ${plan ? html`<span class="agp-t"></span>` : r.school ? html`<button type="button" class="agp-t ag-open" data-focus=${'sc:' + r.kind + r.start} onClick=${() => ctx.openSchool(r.school, r)}>${(ofSchool ? T.KIND[r.kind] + ' ' : '') + r.title + (r.kind === 'post' && r.sub ? ' · ' + r.sub : '')}</button>` : r.id && ctx.eventOf(r.calendarId, r.id)
            ? html`<button type="button" class="agp-t ag-open" data-focus=${'ev:' + r.id} onClick=${() => ctx.openEvent(r)}>${r.title}</button>`
            : html`<span class="agp-t">${r.title || ''}</span>`}
          ${right ? html`<span class="agp-r">${right}</span>` : null}</div>`; })}`;
  }

  function PhoneToday(p) {
    const ctx = p.ctx, T = ctx.T;
    const input = { profile: ctx.profile, grid: ctx.grid, calendars: ctx.agenda.calendars, holidays: ctx.agenda.holidays, school: ctx.agenda.school, now: ctx.now };
    const day = A.today(input), dl = A.deadlines(input);
    const failed = ctx.agenda.state === 'failed' || ctx.agenda.state === 'stale' || (ctx.agenda.state === 'ok' && day.partial) || ctx.agenda.openUnread === true;
    const loading = ctx.agenda.state === 'loading';
    const noCalendar = ctx.agenda.state === 'ok' && Array.isArray(ctx.agenda.calendars) && !ctx.agenda.calendars.length;
    const open = ctx.tasks.rows.filter(t => !t.done).sort(newestFirst), shown = open.slice(0, PHONE_TODAY_TASKS);
    return html`
      <h2 class="agp-sec"><span>${T.TODAY}</span><small>${dayLabel(day.day)}</small></h2>
      ${failed ? phoneNotice(T.AGENDA_UNREAD) : null}${ctx.settings.state === 'failed' ? phoneNotice(T.SETTINGS_UNREAD) : null}
      <div class="agp-list" tabindex="-1">
        ${!day.rows.length && !day.top.length && !failed ? html`<p class="ag-empty">${loading ? T.READING : T.NO_ROWS}</p>` : null}
        <${PhoneDayRows} ctx=${ctx} day=${day} today=${true} />
      </div>
      <h2 class="agp-sec"><span>${T.DEADLINES}</span><small>${ctx.agenda.readAt ? T.COUNT_DUE(dl.list.length) : ''}</small></h2>
      <div class="agp-list">
        ${loading ? html`<p class="ag-empty">${T.READING}</p>` : null}
        ${noCalendar ? html`<p class="ag-empty">${T.NO_CALENDAR}</p>
          <div class="ag-rest ag-center"><button type="button" class="att-btn-quiet" onClick=${() => ctx.opts.openLinked({ kind: 'setup', row: 'lists' })}>${T.OPEN_SETUP}</button></div>` : null}
        ${!loading && !noCalendar && !failed && !dl.list.length ? html`<p class="ag-empty">${T.NO_DEADLINES}</p>` : null}
        ${dl.list.map(row => (row.ask ? html`<${CollectRow} key=${row.id} ctx=${ctx} row=${row} />` : html`<${DeadlineRow} key=${row.calendarId + row.id} ctx=${ctx} row=${row} />`))}
      </div>
      ${dl.done.length ? html`<div class="agp-under"><button type="button" class="ag-fold" onClick=${() => ctx.setDialog({ kind: 'deadlines' })}>${T.DONE_DEADLINES(dl.done.length)}</button></div>` : null}
      <h2 class="agp-sec"><span>${T.TASKS}</span><small>${ctx.tasks.readAt ? T.COUNT(open.length) : ''}</small></h2>
      ${ctx.tasks.state === 'failed' || ctx.tasks.state === 'stale' ? phoneNotice(T.TASKS_UNREAD) : null}
      <div class="agp-list">
        ${ctx.tasks.state === 'loading' ? html`<p class="ag-empty">${T.READING}</p>` : ctx.tasks.state !== 'failed' && !open.length ? html`<p class="ag-empty">${T.NO_TASKS}</p>` : null}
        ${shown.map(task => html`<${TaskRow} key=${task.id} ctx=${ctx} task=${task} plain=${true} where=${ctx.groups.length > 1 ? ctx.nameOf(ctx.placeOf(task)) : ''} />`)}
      </div>
      ${open.length > shown.length ? html`<div class="agp-under agp-mid"><button type="button" class="ag-link" onClick=${() => ctx.setTab('tasks')}>${T.REST(open.length - shown.length)}</button></div>` : null}`;
  }

  // 주간 일정: 「‹ 12/21 – 12/25 ›」 on one line (owner 「가운데에 12/21 - 12/25 있고 왼쪽 오른쪽에 < > … 버튼 나열 금지」), the five
  // days as a strip, and under it the day that is chosen. A press on the dates in the middle shows this week again.
  function PhoneWeek(p) {
    const ctx = p.ctx, T = ctx.T, w = ctx.week, today = A.dayOf(ctx.now);
    const view = A.week({ profile: ctx.profile, grid: ctx.grid, calendars: w.calendars, holidays: w.holidays, school: w.school, now: ctx.now, day: w.monday });
    const failed = w.state === 'failed' || w.state === 'stale' || (w.state === 'ok' && view.days.some(d => d.partial));
    const chosen = view.days.find(d => d.day === ctx.dayShown) || view.days[0];
    const only = r => ['class', 'duty', 'post', 'booking', 'event', 'deadline'].includes(r.kind), none = !chosen.top.length && !chosen.rows.some(only);
    return html`
      <div class="agp-wk">
        <button type="button" class="agp-wk-go" aria-label=${T.WEEK_PREV} title=${T.WEEK_PREV} onClick=${() => ctx.goWeek(-1)}>‹</button>
        <button type="button" class="agp-wk-range" title=${T.WEEK_THIS} aria-label=${ctx.weekLabel + ' ' + T.WEEK_THIS} onClick=${() => ctx.goWeek(0)}>${ctx.weekLabel}</button>
        <button type="button" class="agp-wk-go" aria-label=${T.WEEK_NEXT} title=${T.WEEK_NEXT} onClick=${() => ctx.goWeek(1)}>›</button>
      </div>
      <div class="agp-days" role="tablist" aria-label=${T.DAY_PICK}>${view.days.map(d => {
        const due = d.rows.filter(r => r.kind === 'deadline' && !r.done).length, off = d.top.find(a => a.kind === 'holiday');
        const word = off ? (off.type === '방학' ? T.BREAK : T.HOLIDAY) : '', dd = Number(d.day.slice(8));
        return html`<button type="button" role="tab" key=${d.day} aria-selected=${d === chosen ? 'true' : 'false'} class=${(d === chosen ? 'agp-on' : '') + (d.day === today ? ' agp-today' : '')}
          aria-label=${dayLabel(d.day) + (word ? ' ' + word : '') + (due ? ' ' + T.DEADLINE_HAS(due) : '')} onClick=${() => ctx.setWeekDay(d.day)}>
          <i>${WEEK[d.weekday]}</i><b>${dd}</b><em>${word}${due ? html`<u></u>` : null}</em></button>`; })}</div>
      ${failed ? phoneNotice(T.AGENDA_UNREAD) : null}${ctx.settings.state === 'failed' ? phoneNotice(T.SETTINGS_UNREAD) : null}
      <div class="agp-list" tabindex="-1">
        ${none && !failed ? html`<p class="ag-empty">${w.state === 'loading' ? T.READING : T.NO_DAY_ROWS}</p>` : null}
        <${PhoneDayRows} ctx=${ctx} day=${chosen} only=${only} today=${chosen.day === today} />
      </div>`;
  }

  // 할 일: the 카테고리 one under the other, each with its 「+」; what was ticked off is behind one line at the foot.
  function PhoneTasks(p) {
    const ctx = p.ctx, T = ctx.T;
    if (ctx.tasks.state === 'failed') return phoneNotice(T.TASKS_UNREAD);
    const done = ctx.tasks.rows.filter(t => t.done).length, loading = ctx.tasks.state === 'loading';
    return html`${ctx.tasks.state === 'stale' ? phoneNotice(T.TASKS_UNREAD) : null}
      ${ctx.cats.map(cat => {
        const rows = groupRows(ctx, cat.id);
        return html`<section key=${cat.id} aria-label=${cat.name}>
          <div class="agp-sech"><h2 class="agp-sec" title=${cat.name}><span>${cat.name}</span><small>${loading ? '' : T.COUNT(rows.open.length)}</small></h2>
            <button type="button" class="agp-add" title=${T.ADD} aria-label=${cat.name + ' ' + T.ADD} onClick=${() => ctx.setDialog({ kind: 'add', group: cat.id })}><${PlusIcon} /></button></div>
          <div class="agp-list">${loading ? html`<p class="ag-empty">${T.READING}</p>` : !rows.open.length ? html`<p class="ag-empty">${T.NO_TASKS}</p>` : null}
            ${rows.open.map(task => html`<${TaskRow} key=${task.id} ctx=${ctx} task=${task} />`)}</div>
        </section>`; })}
      ${done ? html`<div class="agp-under agp-mid"><button type="button" class="ag-link" onClick=${() => ctx.setDialog({ kind: 'group', group: '', mode: 'done' })}>${T.DONE_TASKS(done)}</button></div>` : null}`;
  }

  // ---------------------------------------------------------------- popups
  // LAYOUT-STABLE-01 (owner 2026-12-22 「높이가 달라지지 않게 … 높이 모양, 그리드가 때때로 달라지는거 금지」): what a popup has to
  // say (a field that is not filled, a save that failed) stands at the right of its title, on the title's own line.
  // Nothing is put between the fields and the buttons, so a popup keeps its height and every field and button its place.
  function Head(p) {
    const ctx = p.ctx, text = p.say || ctx.failText;
    return html`<div class="ag-dlg-h"><h4 id="att-dlg-title" title=${p.cut ? p.title : null}>${p.title}${p.n != null ? html`<small class="ag-title-n">${p.n}</small>` : null}</h4>
      ${text ? html`<span key=${text + ':' + ctx.failId} class="ag-dlg-say" role="alert" title=${text}>${text}</span>` : null}</div>`;
  }
  // On a phone what is typed comes up from the bottom; a question, a menu and a list are popups in the middle (owner
  // 「아래에서 위로 밀려올라오는 거는 입력하는거만」).
  const SHEETS = ['new', 'add', 'edit', 'event-edit'], LISTS = ['group', 'deadlines', 'cal-day', 'posts', 'duties'];
  function DialogHost(p) {
    const ctx = p.ctx, d = p.d, box = useRef(null);
    useEffect(() => {
      const root = box.current;
      if (!root) return;
      // On a phone the keyboard comes up by itself only for what is new; what is opened to be looked at keeps the screen.
      const el = ctx.phone && !['new', 'add'].includes(d.kind) ? root : root.querySelector('[data-autofocus]') || root.querySelector('input,textarea,button');
      if (el) el.focus();
    }, [d]);
    // A save that failed had its button disabled while it ran, so the keyboard fell out of the popup: back to the button.
    useEffect(() => {
      const el = box.current;
      if (!ctx.failId || !el || el.contains(document.activeElement)) return;
      const to = el.querySelector('.att-ov-foot .att-btn:not([disabled])') || el.querySelector('[data-autofocus]') || el.querySelector('button:not([disabled])');
      if (to) to.focus();
    }, [ctx.failId]);
    const close = () => ctx.setDialog(null);
    const Comp = { new: NewForm, add: TaskForm, edit: TaskForm, move: MoveForm, group: GroupList, deadlines: DoneDeadlines, posts: PostList, duties: DutyList, 'row-menu': RowPop,
      'cat-add': CatForm, 'cat-rename': CatForm, 'cat-delete': CatDelete, 'event-edit': EventForm, 'event-delete': EventDelete,
      'cal-event': CalEvent, 'cal-day': CalDay, 'cal-form': CalForm, 'cal-delete': CalDelete }[d.kind];
    const away = ev => { if (ev.target === ev.currentTarget) close(); };
    if (ctx.phone) {
      const sheet = SHEETS.includes(d.kind);
      return html`<div class=${'agp-ov' + (sheet ? ' agp-ov-sheet' : '')} onClick=${away}>
        <div class=${(sheet ? 'agp-sheet' : 'agp-pop') + (LISTS.includes(d.kind) ? ' agp-pop-list' : '')} role="dialog" aria-modal="true" aria-labelledby="att-dlg-title" tabindex="-1" ref=${box}>
          ${sheet ? html`<i class="agp-grab" aria-hidden="true"></i>` : null}<${Comp} ctx=${ctx} d=${d} close=${close} />
        </div></div>`;
    }
    return html`<div class="att-dlg-ov" onClick=${away}>
      <div class=${'att-dlg ag-dlg' + (LISTS.includes(d.kind) ? ' ag-dlg-list' : '')} role="dialog" aria-modal="true" aria-labelledby="att-dlg-title" ref=${box}>
        <${Comp} ctx=${ctx} d=${d} close=${close} />
      </div></div>`;
  }
  // The choice of a 카테고리: chips for a few, a list for more (a row of chips does not go to a second line). A phone
  // always has the list, as wide as the other fields.
  const Pick = p => (p.phone || (p.options.length > CHIPS_MAX && !p.chips)
    ? html`<select id=${p.id || null} class=${p.phone ? 'agp-in' : 'ag-sel'} aria-label=${p.label} value=${p.value} onChange=${ev => p.set(ev.target.value)}>${p.options.map(([value, text]) => html`<option key=${value} value=${value}>${text}</option>`)}</select>`
    : html`<span class="ag-chips" role="radiogroup" aria-label=${p.label}>${p.options.map(([value, text]) => html`<button type="button" key=${value} role="radio"
        aria-checked=${p.value === value ? 'true' : 'false'} class=${'ag-pick' + (p.value === value ? ' ag-on' : '')} title=${text} onClick=${() => p.set(value)}>${text}</button>`)}</span>`);
  // The 세부 내용 of an 일정 or a 제출 마감 (EVENT-NOTES-01): one line high, and it scrolls when it holds more.
  const NOTES_MAX = 8192;
  const noteBox = (value, set, cls) => html`<textarea id="ag-notes" class=${cls} rows="1" maxlength=${NOTES_MAX} value=${value} onInput=${ev => set(ev.target.value)}></textarea>`;
  const Foot = p => html`<div class="att-ov-foot">${p.left || null}<button type="button" class="att-btn-quiet" disabled=${p.running} onClick=${p.close}>${p.T.CANCEL}</button>
    <button type="button" class="att-btn" disabled=${p.running} onClick=${p.save}>${p.label || p.T.SAVE}</button></div>`;

  // 「추가」: one popup for an 일정, a 제출 마감 or a 할 일 (mockup 3, scene 2 ④). The choice on top changes the fields under
  // it, and the popup is as high for one as for another (LAYOUT-STABLE-01):
  //   일정  제목 · 날짜 · 시작 · 끝 · 하루 종일 · 세부 내용     마감  제목 · 기한 · 시각 (the teacher's 퇴근 시각 is filled in) · 세부 내용
  //   할 일  제목 · 카테고리 · 세부 내용 (as high as the two rows the others have there)
  function NewForm(p) {
    const ctx = p.ctx, T = ctx.T, d = p.d, phone = ctx.phone;
    const nowAt = Math.floor((ctx.now + 9 * 3600000) / 60000) % 1440;   // minutes of the day here (KST)
    const first = Math.min(22 * 60, (Math.floor(nowAt / 60) + 1) * 60), leave = A.minutesOf((ctx.profile || {})['퇴근시간']);
    const [what, setWhat] = useState('event'), [title, setTitle] = useState(''), [notes, setNotes] = useState(''), [group, setGroup] = useState(ctx.groups[0]);
    const [day, setDay] = useState(d.day), [whole, setWhole] = useState(false);
    const [start, setStart] = useState(A.clock(first)), [end, setEnd] = useState(A.clock(first + 60)), [time, setTime] = useState(leave === null ? '' : A.clock(leave));
    const [bad, setBad] = useState(null), [running, setRunning] = useState(false);
    const taskId = useRef(newId()), requestId = useRef(newId()), sent = useRef('');
    const fail = (field, text) => { setBad({ field, text }); const el = document.getElementById('ag-' + field); if (el) el.focus(); };
    const save = async () => {
      if (running) return;
      const name = title.trim();
      if (!name) { fail('title', T.TITLE_NEEDED); return; }
      if (what === 'task') {
        setRunning(true);
        if (await ctx.changeTask({ action: 'create', id: taskId.current, list: group, title: name, notes })) p.close(); else setRunning(false);
        return;
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) { fail('day', T.DAY_NEEDED); return; }
      const clockOf = value => /^\d{2}:\d{2}$/.test(value);
      let body;
      if (what === 'deadline') {
        if (!clockOf(time)) { fail('time', T.TIME_NEEDED); return; }
        body = { kind: 'deadline', day, time };
      } else if (whole) body = { kind: 'allDay', day };
      else {
        if (!clockOf(start)) { fail('start', T.TIME_NEEDED); return; }
        if (!clockOf(end)) { fail('end', T.TIME_NEEDED); return; }
        if (end <= start) { fail('end', T.TIME_ORDER); return; }
        body = { kind: 'timed', day, start, end };
      }
      if (notes.trim()) body.notes = notes;
      // One request id stands for one event: what was typed anew after a lost answer is a new event.
      const key = JSON.stringify([body, name]);
      if (sent.current && sent.current !== key) requestId.current = newId();
      sent.current = key;
      setRunning(true);
      const why = await ctx.addEvent({ action: 'create', requestId: requestId.current, calendar: 'work', title: name, ...body });
      if (!why) { p.close(); return; }
      setRunning(false);
      if (why === 'no-calendar') setBad({ field: '', text: T.NO_CALENDAR });
    };
    const cls = (base, field) => base + (bad && bad.field === field ? ' ag-bad' : '');
    const enter = ev => { if (ev.key === 'Enter' && !ev.isComposing) save(); };
    const pick = value => { setWhat(value); setBad(null); };
    const KINDS = [['event', T.WHAT_EVENT], ['deadline', T.WHAT_DEADLINE], ['task', T.WHAT_TASK]];
    const input = (id, type, value, set, base, more) => html`<input id=${'ag-' + id} type=${type} class=${cls(base, id)} value=${value} aria-invalid=${bad && bad.field === id ? 'true' : null}
      onInput=${ev => { set(ev.target.value); setBad(null); }} onKeyDown=${enter} ...${more || {}} />`;
    const allDay = html`<label class="ag-whole"><input type="checkbox" class="ag-ck" checked=${whole} onChange=${ev => { setWhole(ev.target.checked); setBad(null); }} />${T.ALL_DAY}</label>`;
    const cats = ctx.cats.map(c => [c.id, c.name]);
    if (phone) return html`<${Head} ctx=${ctx} title=${T.ADD_ANY} say=${bad && bad.text} />
      <div class="agp-kinds" role="radiogroup" aria-label=${T.WHAT}>${KINDS.map(([value, text]) => html`<button type="button" key=${value} role="radio" aria-checked=${what === value ? 'true' : 'false'}
        class=${what === value ? 'ag-on' : ''} onClick=${() => pick(value)}>${text}</button>`)}</div>
      <div class="agp-form">
        <div class="agp-f"><label for="ag-title">${T.TITLE}</label>${input('title', 'text', title, setTitle, 'agp-in', { maxlength: 300, autocomplete: 'off', 'data-autofocus': '1' })}</div>
        ${what === 'task' ? html`
          <div class="agp-f"><label for="ag-group">${T.GROUP}</label><${Pick} phone=${true} id="ag-group" label=${T.GROUP} options=${cats} value=${group} set=${setGroup} /></div>
          <div class="agp-f agp-tall"><label for="ag-notes">${T.NOTES}</label><textarea id="ag-notes" class="agp-in" maxlength=${NOTES_MAX} value=${notes} onInput=${ev => setNotes(ev.target.value)}></textarea></div>` : html`
          <div class="agp-f"><span class="agp-lr"><label for="ag-day">${what === 'deadline' ? T.DUE : T.DAY}</label>${what === 'deadline' ? null : allDay}</span>${input('day', 'date', day, setDay, 'agp-in')}</div>
          ${what === 'deadline' ? html`<div class="agp-f"><label for="ag-time">${T.AT}</label>${input('time', 'time', time, setTime, 'agp-in')}</div>` : html`<div class="agp-two">
            <div class="agp-f"><label for="ag-start">${T.START}</label>${input('start', 'time', start, setStart, 'agp-in', { disabled: whole })}</div>
            <div class="agp-f"><label for="ag-end">${T.END}</label>${input('end', 'time', end, setEnd, 'agp-in', { disabled: whole })}</div></div>`}
          <div class="agp-f"><label for="ag-notes">${T.NOTES}</label>${noteBox(notes, setNotes, 'agp-in agp-one')}</div>`}
      </div>
      <${Foot} T=${T} running=${running} close=${p.close} save=${save} />`;
    return html`<${Head} ctx=${ctx} title=${T.ADD_ANY} say=${bad && bad.text} />
      <div class="ag-form ag-form-5">
        <span class="ag-lab">${T.WHAT}</span><${Pick} chips=${true} label=${T.WHAT} options=${KINDS} value=${what} set=${pick} />
        <label for="ag-title">${T.TITLE}</label>
        <span>${input('title', 'text', title, setTitle, 'ag-in-t', { maxlength: 300, autocomplete: 'off', 'data-autofocus': '1' })}</span>
        ${what === 'task' ? html`
          <span class="ag-lab">${T.GROUP}</span><${Pick} label=${T.GROUP} options=${cats} value=${group} set=${setGroup} />
          <label for="ag-notes" class="ag-lab-2">${T.NOTES}</label><textarea id="ag-notes" class="ag-in-n ag-in-2" maxlength=${NOTES_MAX} value=${notes} onInput=${ev => setNotes(ev.target.value)}></textarea>` : html`
          <label for="ag-day">${what === 'deadline' ? T.DUE : T.DAY}</label>
          <span>${input('day', 'date', day, setDay, 'ag-in-t ag-in-day')}</span>
          ${what === 'deadline' ? html`
            <label for="ag-time">${T.AT}</label>
            <span>${input('time', 'time', time, setTime, 'ag-in-t ag-in-clock')}</span>` : html`
            <label for="ag-start">${T.START}</label>
            <span><span class="ag-span">${input('start', 'time', start, setStart, 'ag-in-t ag-in-clock', { disabled: whole })}
              <label for="ag-end" class="ag-lab">${T.END}</label>
              ${input('end', 'time', end, setEnd, 'ag-in-t ag-in-clock', { disabled: whole })}${allDay}</span></span>`}
          <label for="ag-notes">${T.NOTES}</label>${noteBox(notes, setNotes, 'ag-in-n ag-in-1')}`}
      </div>
      <${Foot} T=${T} running=${running} close=${p.close} save=${save} />`;
  }

  // 일정 수정 · 마감 수정: the fields of 「추가」 for an 일정 or a 제출 마감 that is there, and 삭제 at the left of the foot.
  // An all-day 일정 of several days keeps its length when its first day is changed. The 세부 내용 is sent only when it
  // was changed, so what Google holds there in its own form stays as it is otherwise (EVENT-NOTES-01).
  function EventForm(p) {
    const ctx = p.ctx, T = ctx.T, d = p.d, ev = ctx.eventOf(d.calendarId, d.id), phone = ctx.phone;
    const was = useRef(ev ? fieldsOf(ev) : null).current || {};
    const nowAt = minuteAt(ctx.now), first = Math.min(22 * 60, (Math.floor(nowAt / 60) + 1) * 60);
    const deadline = was.kind === 'deadline';
    const [title, setTitle] = useState(was.title || ''), [day, setDay] = useState(was.day || ''), [whole, setWhole] = useState(was.kind === 'allDay');
    const [start, setStart] = useState(was.start || A.clock(first)), [end, setEnd] = useState(was.end || A.clock(first + 60)), [time, setTime] = useState(was.time || '');
    const [notes, setNotes] = useState(was.notes || '');
    const [bad, setBad] = useState(null), [running, setRunning] = useState(false);
    useEffect(() => { if (!ev) p.close(); }, [!ev]);   // the 일정 went away under the popup (deleted elsewhere, read again)
    if (!ev) return null;
    const fail = (field, text) => { setBad({ field, text }); const el = document.getElementById('ag-' + field); if (el) el.focus(); };
    const save = async () => {
      if (running) return;
      const name = title.trim();
      if (!name) { fail('title', T.TITLE_NEEDED); return; }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) { fail('day', T.DAY_NEEDED); return; }
      const clockOf = value => /^\d{2}:\d{2}$/.test(value);
      let body;
      if (deadline) {
        if (!clockOf(time)) { fail('time', T.TIME_NEEDED); return; }
        body = { kind: 'deadline', day, time };
      } else if (whole) body = { kind: 'allDay', day, endDay: A.addDays(day, was.kind === 'allDay' ? was.span : 0) };
      else {
        if (!clockOf(start)) { fail('start', T.TIME_NEEDED); return; }
        if (!clockOf(end)) { fail('end', T.TIME_NEEDED); return; }
        if (end <= start) { fail('end', T.TIME_ORDER); return; }
        body = { kind: 'timed', day, start, end };
      }
      if (notes !== (was.notes || '')) body.notes = notes;
      setRunning(true);
      const why = await ctx.editEvent(ev, { title: name, ...body });
      if (!why || why === 'gone') { p.close(); return; }
      setRunning(false);
    };
    const cls = (base, field) => base + (bad && bad.field === field ? ' ag-bad' : '');
    const enter = ev2 => { if (ev2.key === 'Enter' && !ev2.isComposing) save(); };
    const input = (id, type, value, set, base, more) => html`<input id=${'ag-' + id} type=${type} class=${cls(base, id)} value=${value} aria-invalid=${bad && bad.field === id ? 'true' : null}
      onInput=${e => { set(e.target.value); setBad(null); }} onKeyDown=${enter} ...${more || {}} />`;
    const allDay = html`<label class="ag-whole"><input type="checkbox" class="ag-ck" checked=${whole} onChange=${e => { setWhole(e.target.checked); setBad(null); }} />${T.ALL_DAY}</label>`;
    const remove = html`<button type="button" class="att-btn-quiet att-btn-danger ag-foot-left" disabled=${running} onClick=${() => ctx.setDialog({ kind: 'event-delete', calendarId: d.calendarId, id: d.id })}>${T.DELETE}</button>`;
    const head = html`<${Head} ctx=${ctx} title=${deadline ? T.DEADLINE_EDIT : T.EVENT_EDIT} say=${bad && bad.text} />`;
    if (phone) return html`${head}
      <div class="agp-form">
        <div class="agp-f"><label for="ag-title">${T.TITLE}</label>${input('title', 'text', title, setTitle, 'agp-in', { maxlength: 300, autocomplete: 'off' })}</div>
        <div class="agp-f"><span class="agp-lr"><label for="ag-day">${deadline ? T.DUE : T.DAY}</label>${deadline ? null : allDay}</span>${input('day', 'date', day, setDay, 'agp-in')}</div>
        ${deadline ? html`<div class="agp-f"><label for="ag-time">${T.AT}</label>${input('time', 'time', time, setTime, 'agp-in')}</div>` : html`<div class="agp-two">
          <div class="agp-f"><label for="ag-start">${T.START}</label>${input('start', 'time', start, setStart, 'agp-in', { disabled: whole })}</div>
          <div class="agp-f"><label for="ag-end">${T.END}</label>${input('end', 'time', end, setEnd, 'agp-in', { disabled: whole })}</div></div>`}
        <div class="agp-f"><label for="ag-notes">${T.NOTES}</label>${noteBox(notes, setNotes, 'agp-in agp-one')}</div>
      </div>
      <${Foot} T=${T} running=${running} close=${p.close} save=${save} left=${remove} />`;
    return html`${head}
      <div class="ag-form ag-form-4">
        <label for="ag-title">${T.TITLE}</label>
        <span>${input('title', 'text', title, setTitle, 'ag-in-t', { maxlength: 300, autocomplete: 'off', 'data-autofocus': '1' })}</span>
        <label for="ag-day">${deadline ? T.DUE : T.DAY}</label>
        <span>${input('day', 'date', day, setDay, 'ag-in-t ag-in-day')}</span>
        ${deadline ? html`
          <label for="ag-time">${T.AT}</label>
          <span>${input('time', 'time', time, setTime, 'ag-in-t ag-in-clock')}</span>` : html`
          <label for="ag-start">${T.START}</label>
          <span><span class="ag-span">${input('start', 'time', start, setStart, 'ag-in-t ag-in-clock', { disabled: whole })}
            <label for="ag-end" class="ag-lab">${T.END}</label>
            ${input('end', 'time', end, setEnd, 'ag-in-t ag-in-clock', { disabled: whole })}${allDay}</span></span>`}
        <label for="ag-notes">${T.NOTES}</label>${noteBox(notes, setNotes, 'ag-in-n ag-in-1')}
      </div>
      <${Foot} T=${T} running=${running} close=${p.close} save=${save} left=${remove} />`;
  }

  // 일정 삭제 · 마감 삭제: asked first, because the event leaves the calendar.
  function EventDelete(p) {
    const ctx = p.ctx, T = ctx.T, ev = ctx.eventOf(p.d.calendarId, p.d.id), [running, setRunning] = useState(false);
    useEffect(() => { if (!ev) p.close(); }, [!ev]);
    if (!ev) return null;
    const deadline = ev.kind === 'deadline';
    const go = async () => {
      if (running) return;
      setRunning(true);
      if (await ctx.removeEvent(ev)) p.close(); else setRunning(false);
    };
    return html`<${Head} ctx=${ctx} title=${deadline ? T.DEADLINE_DELETE : T.EVENT_DELETE} />
      <p class="ag-ask">${(deadline ? T.DEADLINE_DELETE_ASK : T.EVENT_DELETE_ASK)(ev.title)}</p>
      <div class="att-ov-foot"><button type="button" class="att-btn-quiet" data-autofocus="1" disabled=${running} onClick=${p.close}>${T.CANCEL}</button>
        <button type="button" class="att-btn-quiet att-btn-danger" disabled=${running} onClick=${go}>${T.DELETE}</button></div>`;
  }

  // ----- 학사일정's popups (the PC and the tablet) -----
  const calEventOf = (ctx, id) => ((ctx.cal.body && ctx.cal.body.events) || []).find(e => e.id === id) || null;
  // The 수업계 changes what was entered in the app (not the old 학교 일정 of a term, not NEIS), within the grade of the right.
  const calMine = (ctx, e) => Boolean(ctx.cal.body && ctx.cal.body.canEdit && e && e.src === 'app' && !e.old && (!ctx.cal.body.editGrade || e.grade === ctx.cal.body.editGrade));
  // One event: its name, its days, its grades and who entered it; 수정 and 삭제 for the 수업계.
  function CalEvent(p) {
    const ctx = p.ctx, T = ctx.T, e = calEventOf(ctx, p.d.id);
    useEffect(() => { if (!e) p.close(); }, [!e]);
    if (!e) return null;
    const grades = calGrades(e), mine = calMine(ctx, e), who = e.src === 'neis' ? T.NEIS : e.by || '';
    return html`<${Head} ctx=${ctx} title=${e.title} cut=${true} />
      <div class="ag-form ag-cal-read">
        <span class="ag-lab">${T.DAY}</span><span>${calSpanText(e)}</span>
        <span class="ag-lab">${T.GRADE}</span><span>${grades.length ? T.GRADE_OF(grades) : T.GRADE_ALL}</span>
        <span class="ag-lab">${who ? T.ENTERED : ''}</span><span title=${who || null}>${who}</span>
      </div>
      <div class="att-ov-foot">${mine ? html`<button type="button" class="att-btn-quiet att-btn-danger ag-foot-left" onClick=${() => ctx.setDialog({ kind: 'cal-delete', id: e.id })}>${T.DELETE}</button>
        <button type="button" class="att-btn-quiet" onClick=${() => ctx.setDialog({ kind: 'cal-form', id: e.id })}>${T.FIX}</button>` : null}
        <button type="button" class="att-btn" data-autofocus="1" onClick=${p.close}>${T.CLOSE}</button></div>`;
  }
  // 「n개 더」: every event of the day; a press on one shows it.
  function CalDay(p) {
    const ctx = p.ctx, T = ctx.T, list = calOf((ctx.cal.body && ctx.cal.body.events) || [], p.d.day);
    return html`<${Head} ctx=${ctx} title=${dayLabel(p.d.day)} n=${list.length} />
      <div class="ag-dlg-rows">${list.map(e => html`<div class="ag-row" key=${e.id}>
        <button type="button" class=${'ag-row-t ag-cal-line ' + (e.off ? 'ag-cal-off' : e.src === 'neis' ? 'ag-cal-neis' : 'ag-cal-app')} title=${calText(T, e)} onClick=${() => ctx.setDialog({ kind: 'cal-event', id: e.id, day: p.d.day })}><span class="ag-row-tt">${calText(T, e)}</span></button></div>`)}</div>
      <div class="att-ov-foot"><button type="button" class="att-btn-quiet" data-autofocus="1" onClick=${p.close}>${T.CLOSE}</button></div>`;
  }
  // 일정 추가 · 일정 수정 (calendar-add.png): 날짜 from ~ to (to may stay empty), 이름, 학년.
  function CalForm(p) {
    const ctx = p.ctx, T = ctx.T, d = p.d, b = ctx.cal.body || {}, e = d.id ? calEventOf(ctx, d.id) : null;
    const was = useRef(e).current;
    const [from, setFrom] = useState(was ? was.from : d.day || ''), [to, setTo] = useState(was && was.to !== was.from ? was.to : '');
    const [title, setTitle] = useState(was ? was.title : ''), [grade, setGrade] = useState(String(was ? was.grade : b.editGrade || 0));
    const [bad, setBad] = useState(null), [running, setRunning] = useState(false);
    useEffect(() => { if (d.id && !e) p.close(); }, [Boolean(d.id) && !e]);
    if (d.id && !e) return null;
    const fail = (field, text) => { setBad({ field, text }); const el = document.getElementById('ag-' + field); if (el) el.focus(); };
    const isDay = value => /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value);
    const save = async () => {
      if (running) return;
      const name = title.trim(), last = to || from;
      if (!isDay(from)) { fail('from', T.DAY_NEEDED); return; }
      if (to && !isDay(to)) { fail('to', T.DAY_NEEDED); return; }
      if (last < from) { fail('to', T.DAY_ORDER); return; }
      if (schoolYearOf(from) !== schoolYearOf(last) || (was && schoolYearOf(from) !== was.year)) { fail('from', T.DAY_YEAR); return; }
      if (!name) { fail('title', T.NAME_NEEDED); return; }
      setRunning(true);
      const payload = { ...(was ? { id: was.id, year: was.year } : {}), from, to: last, title: name, grade: Number(grade) };
      const why = await ctx.changeCal(was ? 'edit' : 'add', schoolYearOf(from), payload);
      if (!why) { ctx.setCalMonth(monthOf(from)); ctx.say(T.CAL_SAVED); p.close(); return; }
      if (why === 'gone') return;
      setRunning(false);
      if (why === 'same') fail('title', T.CAL_SAME);
    };
    const cls = (base, field) => base + (bad && bad.field === field ? ' ag-bad' : '');
    const enter = ev => { if (ev.key === 'Enter' && !ev.isComposing) save(); };
    const input = (id, type, value, set, base, more) => html`<input id=${'ag-' + id} type=${type} class=${cls(base, id)} value=${value} aria-invalid=${bad && bad.field === id ? 'true' : null}
      onInput=${ev => { set(ev.target.value); setBad(null); }} onKeyDown=${enter} ...${more || {}} />`;
    const grades = b.editGrade ? [b.editGrade] : [0].concat(Array.from({ length: b.grades || 3 }, (_, i) => i + 1));
    return html`<${Head} ctx=${ctx} title=${was ? T.CAL_EDIT : T.CAL_ADD} say=${bad && bad.text} />
      <div class="ag-form ag-form-3">
        <label for="ag-from">${T.DAY}</label>
        <span><span class="ag-span">${input('from', 'date', from, setFrom, 'ag-in-t ag-in-day')}<span class="ag-lab">~</span>
          ${input('to', 'date', to, setTo, 'ag-in-t ag-in-day', { 'aria-label': T.END, min: from || null })}</span></span>
        <label for="ag-title">${T.NAME}</label>
        <span>${input('title', 'text', title, setTitle, 'ag-in-t', { maxlength: 40, autocomplete: 'off', 'data-autofocus': '1' })}</span>
        <label for="ag-grade">${T.GRADE}</label>
        <span><select id="ag-grade" class="ag-sel" value=${grade} onChange=${ev => setGrade(ev.target.value)}>${grades.map(g => html`<option key=${g} value=${String(g)}>${g ? T.GRADE_OF([g]) : T.GRADE_ALL}</option>`)}</select></span>
      </div>
      <${Foot} T=${T} running=${running} close=${p.close} save=${save} />`;
  }
  // 일정 삭제: asked first.
  function CalDelete(p) {
    const ctx = p.ctx, T = ctx.T, e = calEventOf(ctx, p.d.id), [running, setRunning] = useState(false);
    useEffect(() => { if (!e) p.close(); }, [!e]);
    if (!e) return null;
    const go = async () => {
      if (running) return;
      setRunning(true);
      const why = await ctx.changeCal('delete', e.year, { id: e.id, year: e.year });
      if (!why) { ctx.say(T.EVENT_DELETED); p.close(); } else if (why !== 'gone') setRunning(false);
    };
    return html`<${Head} ctx=${ctx} title=${T.EVENT_DELETE} />
      <p class="ag-ask">${T.EVENT_DELETE_ASK(e.title)}</p>
      <div class="att-ov-foot"><button type="button" class="att-btn-quiet" data-autofocus="1" disabled=${running} onClick=${p.close}>${T.CANCEL}</button>
        <button type="button" class="att-btn-quiet att-btn-danger" disabled=${running} onClick=${go}>${T.DELETE}</button></div>`;
  }

  // 할 일 추가 · 할 일 수정
  function TaskForm(p) {
    const ctx = p.ctx, T = ctx.T, d = p.d, phone = ctx.phone;
    const task = d.kind === 'edit' ? ctx.tasks.rows.find(t => t.id === d.id) : null;
    const [title, setTitle] = useState(task ? task.title : ''), [notes, setNotes] = useState(task ? task.notes || '' : '');
    const [group, setGroup] = useState(d.group || ctx.groups[0]), [bad, setBad] = useState(false), [running, setRunning] = useState(false);
    const idRef = useRef(newId()), gone = d.kind === 'edit' && !task;
    useEffect(() => { if (gone) p.close(); }, [gone]);   // the 할 일 went away under the popup (deleted elsewhere, read again)
    if (gone) return null;
    const save = async () => {
      if (running) return;
      if (!title.trim()) { setBad(true); const el = document.getElementById('ag-title'); if (el) el.focus(); return; }
      setRunning(true);
      const ok = d.kind === 'add' ? await ctx.changeTask({ action: 'create', id: idRef.current, list: group, title: title.trim(), notes })
        : await ctx.changeTask({ action: 'edit', id: task.id, version: task.version, title: title.trim(), notes });
      if (ok) p.close(); else setRunning(false);
    };
    const add = d.kind === 'add', cats = ctx.cats.map(c => [c.id, c.name]);
    const name = base => html`<input id="ag-title" class=${base + (bad ? ' ag-bad' : '')} value=${title} maxlength="300" autocomplete="off" data-autofocus="1" aria-invalid=${bad ? 'true' : null}
      onInput=${ev => { setTitle(ev.target.value); setBad(false); }} onKeyDown=${ev => { if (ev.key === 'Enter' && !ev.isComposing) save(); }} />`;
    const text = base => html`<textarea id="ag-notes" class=${base} maxlength=${NOTES_MAX} value=${notes} onInput=${ev => setNotes(ev.target.value)}></textarea>`;
    const head = html`<${Head} ctx=${ctx} title=${add ? T.ADD : T.EDIT} say=${bad ? T.TITLE_NEEDED : ''} />`;
    // The phone's sheet is as high as 「추가」's without its row of kinds: with no 카테고리 row (수정) the 세부 내용 takes its room.
    if (phone) return html`${head}
      <div class="agp-form">
        <div class="agp-f"><label for="ag-title">${T.TITLE}</label>${name('agp-in')}</div>
        ${add ? html`<div class="agp-f"><label for="ag-group">${T.GROUP}</label><${Pick} phone=${true} id="ag-group" label=${T.GROUP} options=${cats} value=${group} set=${setGroup} /></div>` : null}
        <div class=${'agp-f ' + (add ? 'agp-tall' : 'agp-tall3')}><label for="ag-notes">${T.NOTES}</label>${text('agp-in')}</div>
      </div>
      <${Foot} T=${T} running=${running} close=${p.close} save=${save} />`;
    return html`${head}
      <div class="ag-form">
        <label for="ag-title">${T.TITLE}</label>
        <span>${name('ag-in-t')}</span>
        ${add && ctx.groups.length > 1 ? html`<span class="ag-lab">${T.GROUP}</span><${Pick} label=${T.GROUP} options=${cats} value=${group} set=${setGroup} />` : null}
        <label for="ag-notes">${T.NOTES}</label>${text('ag-in-n' + (add ? ' ag-in-short' : ''))}
      </div>
      <${Foot} T=${T} running=${running} close=${p.close} save=${save} />`;
  }

  function MoveForm(p) {
    const ctx = p.ctx, T = ctx.T, task = ctx.tasks.rows.find(t => t.id === p.d.id);
    const [group, setGroup] = useState(task ? ctx.placeOf(task) : ''), [running, setRunning] = useState(false);
    useEffect(() => { if (!task) p.close(); }, [!task]);
    if (!task) return null;
    const go = async () => {
      if (running) return;
      if (group === ctx.placeOf(task)) { p.close(); return; }
      setRunning(true);
      if (await ctx.changeTask({ action: 'edit', id: task.id, version: task.version, list: group })) p.close(); else setRunning(false);
    };
    return html`<${Head} ctx=${ctx} title=${T.MOVE} />
      <p class="ag-what" title=${task.title}>${task.title}</p>
      <div class=${ctx.phone ? 'agp-form' : 'ag-form'}>${ctx.phone ? html`<div class="agp-f"><label for="ag-group">${T.GROUP}</label><${Pick} phone=${true} id="ag-group" label=${T.GROUP} options=${ctx.cats.map(c => [c.id, c.name])} value=${group} set=${setGroup} /></div>`
        : html`<span class="ag-lab">${T.GROUP}</span><${Pick} label=${T.GROUP} options=${ctx.cats.map(c => [c.id, c.name])} value=${group} set=${setGroup} />`}</div>
      <div class="att-ov-foot"><button type="button" class="att-btn-quiet" data-autofocus="1" disabled=${running} onClick=${p.close}>${T.CANCEL}</button>
        <button type="button" class="att-btn" disabled=${running} onClick=${go}>${T.MOVE_GO}</button></div>`;
  }

  // The phone's ⋮ of a 할 일: its menu as a popup in the middle (owner 「현장체험학습 동의서 걷기는 가운데 팝업으로」).
  function RowPop(p) {
    const ctx = p.ctx, T = ctx.T, task = ctx.tasks.rows.find(t => t.id === p.d.id);
    useEffect(() => { if (!task) p.close(); }, [!task]);
    if (!task) return null;
    const att = task.source && task.source.kind === 'attendance', noMove = att ? T.ATT_FIXED : ctx.groups.length < 2 ? T.NO_MOVE : '';
    return html`<${Head} ctx=${ctx} title=${task.title} cut=${true} />
      <div class="agp-menu" role="menu">
        <button type="button" role="menuitem" onClick=${() => ctx.setDialog({ kind: 'edit', id: task.id })}>${T.EDIT}</button>
        <button type="button" role="menuitem" class=${noMove ? 'ag-off' : ''} aria-disabled=${noMove ? 'true' : null} onClick=${() => (noMove ? ctx.say(noMove) : ctx.setDialog({ kind: 'move', id: task.id }))}>${T.MOVE}</button>
        <button type="button" role="menuitem" class="agp-danger" onClick=${() => { p.close(); ctx.removeTask(task); }}>${T.DELETE}</button>
      </div>`;
  }

  // The whole of one group (「남은 할 일 n개 더 보기」) or what was ticked off in it (「끝낸 일 n개」). Only the list scrolls.
  // On a phone 「끝낸 일 n개」 is one line for every 카테고리 together (group '').
  function GroupList(p) {
    const ctx = p.ctx, T = ctx.T, done = p.d.mode === 'done';
    const rows = p.d.group ? groupRows(ctx, p.d.group) : { open: [], done: ctx.tasks.rows.filter(t => t.done).sort((a, b) => ((a.doneAt || '') < (b.doneAt || '') ? 1 : -1)) };
    const list = done ? rows.done : rows.open;
    return html`<${Head} ctx=${ctx} title=${p.d.group ? ctx.nameOf(p.d.group) : T.TASKS} n=${done ? T.DONE_TASKS(list.length) : list.length} />
      <div class="ag-dlg-rows">${list.length ? list.map(task => html`<${TaskRow} key=${task.id} ctx=${ctx} task=${task} plain=${done} />`) : html`<p class="ag-empty">${T.NO_TASKS}</p>`}</div>
      <div class="att-ov-foot"><button type="button" class="att-btn-quiet" data-autofocus="1" onClick=${p.close}>${T.CLOSE}</button></div>`;
  }

  // 카테고리 추가 · 카테고리 이름 수정
  function CatForm(p) {
    const ctx = p.ctx, T = ctx.T, d = p.d, cat = d.kind === 'cat-rename' ? ctx.cats.find(c => c.id === d.id) : null;
    const [name, setName] = useState(cat ? cat.name : ''), [bad, setBad] = useState(''), [running, setRunning] = useState(false);
    const idRef = useRef(newCategoryId()), gone = d.kind === 'cat-rename' && !cat;
    useEffect(() => { if (gone) p.close(); }, [gone]);
    if (gone) return null;
    const save = async () => {
      if (running) return;
      const value = name.trim().replace(/\s+/g, ' ');
      const back = () => { const el = document.getElementById('ag-cat'); if (el) el.focus(); };
      if (!value) { setBad(T.CAT_NAME_NEEDED); back(); return; }
      if (cat && value === cat.name) { p.close(); return; }
      if (ctx.cats.some(c => c.name === value && (!cat || c.id !== cat.id))) { setBad(T.CAT_NAME_TAKEN); back(); return; }
      setRunning(true);
      const why = await ctx.changeCats(cat ? { action: 'rename', id: cat.id, name: value } : { action: 'add', id: idRef.current, name: value });
      if (!why) { p.close(); return; }
      setRunning(false);
      if (why === 'CATEGORY_NAME_TAKEN') setBad(T.CAT_NAME_TAKEN);
      else if (why === 'CATEGORY_LIMIT') setBad(T.CAT_LIMIT);
    };
    return html`<${Head} ctx=${ctx} title=${cat ? T.CAT_RENAME : T.CAT_ADD} say=${bad} />
      <div class="ag-form">
        <label for="ag-cat">${T.CAT_NAME}</label>
        <span><input id="ag-cat" class=${'ag-in-t' + (bad ? ' ag-bad' : '')} value=${name} maxlength=${CATEGORY_NAME_MAX} autocomplete="off" data-autofocus="1" aria-invalid=${bad ? 'true' : null}
          onInput=${ev => { setName(ev.target.value); setBad(''); }} onKeyDown=${ev => { if (ev.key === 'Enter' && !ev.isComposing) save(); }} /></span>
      </div>
      <${Foot} T=${T} running=${running} close=${p.close} save=${save} label=${cat ? T.SAVE : T.CAT_ADD_GO} />`;
  }

  // 카테고리 삭제: its 할 일 go to the first 카테고리 that stays, and the popup says so before the press.
  function CatDelete(p) {
    const ctx = p.ctx, T = ctx.T, cat = ctx.cats.find(c => c.id === p.d.id), [running, setRunning] = useState(false);
    useEffect(() => { if (!cat) p.close(); }, [!cat]);
    if (!cat) return null;
    const to = ctx.cats.find(c => c.id !== cat.id), held = ctx.tasks.rows.filter(t => ctx.placeOf(t) === cat.id).length;
    const go = async () => {
      if (running) return;
      setRunning(true);
      const why = await ctx.changeCats({ action: 'delete', id: cat.id });
      if (!why) { p.close(); return; }
      setRunning(false);
      if (why === 'CATEGORY_LAST') { ctx.say(T.CAT_LAST); p.close(); }
    };
    return html`<${Head} ctx=${ctx} title=${T.CAT_DELETE} />
      <p class="ag-ask">${T.CAT_DELETE_ASK(cat.name)}</p>
      ${held && to ? html`<p class="ag-ask ag-ask-sub">${T.CAT_DELETE_MOVE(held, to.name)}</p>` : null}
      <div class="att-ov-foot"><button type="button" class="att-btn-quiet" data-autofocus="1" disabled=${running} onClick=${p.close}>${T.CANCEL}</button>
        <button type="button" class="att-btn-quiet att-btn-danger" disabled=${running} onClick=${go}>${T.DELETE}</button></div>`;
  }

  function DoneDeadlines(p) {
    const ctx = p.ctx, T = ctx.T, dl = A.deadlines({ calendars: ctx.agenda.calendars, now: ctx.now });
    return html`<${Head} ctx=${ctx} title=${T.DEADLINES} n=${T.DONE_DEADLINES(dl.done.length)} />
      <div class="ag-dlg-rows">${dl.done.length ? dl.done.map(row => html`<${DeadlineRow} key=${row.calendarId + row.id} ctx=${ctx} row=${row} done=${true} />`) : html`<p class="ag-empty">${T.NO_DEADLINES}</p>`}</div>
      <div class="att-ov-foot"><button type="button" class="att-btn-quiet" data-autofocus="1" onClick=${p.close}>${T.CLOSE}</button></div>`;
  }

  // 급식 지도 · 아침맞이 …: the own dates of one duty from today on, with who is in charge (duty-12, duty-27).
  function PostList(p) {
    const ctx = p.ctx, T = ctx.T, [got, setGot] = useState(null);
    useEffect(() => {
      let live = true;
      ctx.opts.dataCall('/v1/data/school-work/read', { action: 'dutyMine', payload: { kind: p.d.duty } }).catch(() => null)
        .then(r => { if (live) setGot(r && r.status === 200 && r.body && Array.isArray(r.body.rows) ? r.body.rows : 'failed'); });
      return () => { live = false; };
    }, []);
    const by = Array.isArray(got) && got.length ? got[0].by.join(', ') : '';
    return html`<${Head} ctx=${ctx} title=${p.d.title} n=${by ? T.POST_BY(by) : ''} />
      <div class="ag-dlg-rows">${got === null ? html`<p class="ag-empty">${T.READING}</p>` : got === 'failed' ? html`<p class="ag-empty">${T.POST_UNREAD}</p>`
        : got.length ? got.map(r => { const text = [r.start ? r.start + ' ~ ' + r.end : '', r.place].filter(Boolean).join(' · '); return html`<div class="ag-row" key=${r.id}>
          <span class="ag-row-t ag-plain" title=${dayLabel(r.day) + ' ' + text}>${dayLabel(r.day)} ${text}</span></div>`; }) : html`<p class="ag-empty">${T.POST_NONE}</p>`}</div>
      <div class="att-ov-foot"><button type="button" class="att-btn-quiet" data-autofocus="1" onClick=${p.close}>${T.CLOSE}</button></div>`;
  }

  // A press on an own 시험 감독 (duty-27): the exam, this place and its time, and the other own ones still to come.
  function DutyList(p) {
    const ctx = p.ctx, T = ctx.T, r = p.d.row, [got, setGot] = useState(null);
    useEffect(() => {
      let live = true;
      ctx.opts.dataCall('/v1/data/school-exam/read', { action: 'examMine', payload: {} }).catch(() => null)
        .then(a => { if (live) setGot(a && a.status === 200 && a.body && Array.isArray(a.body.rows) ? a.body.rows : 'failed'); });
      return () => { live = false; };
    }, []);
    const klass = d => (d.groups || []).map(g => d.grade + '-' + g).join(' · ') || d.place;
    const where = d => [klass(d), d.room].filter((t, i, all) => t && all.indexOf(t) === i).join(' ');
    const line = (day, start, end, place, chief) => (ctx.opts.phone ? shortDay : dayLabel)(day) + ' ' + [start + ' ~ ' + end, place, T.DUTY_ROLE(chief)].filter(Boolean).join(' · ');
    const rest = Array.isArray(got) ? got.filter(d => d.id !== r.id) : [];
    const row = (key, text, cls) => html`<div class="ag-row" key=${key}><span class=${'ag-row-t ag-plain' + (cls || '')} title=${text}>${text}</span></div>`;
    return html`<${Head} ctx=${ctx} title=${r.exam || T.KIND.duty} n="" />
      <div class="ag-dlg-rows">${row('me', line(r.day, A.clock(r.start), A.clock(r.end), r.where, r.chief), ' ag-duty')}
        <p class="ag-sub ag-duty-rest">${T.DUTY_REST}</p>${got === null ? html`<p class="ag-empty">${T.READING}</p>` : got === 'failed' ? html`<p class="ag-empty">${T.DUTY_UNREAD}</p>`
        : rest.length ? rest.map(d => row(d.id, line(d.day, d.start, d.end, where(d), !d.index))) : html`<p class="ag-empty">${T.DUTY_NONE}</p>`}</div>
      <div class="att-ov-foot"><button type="button" class="att-btn-quiet" data-autofocus="1" onClick=${p.close}>${T.CLOSE}</button></div>`;
  }

  window.TMAgendaWin = { mount };
})();
