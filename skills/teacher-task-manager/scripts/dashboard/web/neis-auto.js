/* NEIS-AUTO-01: the 월별 출결 나이스 자동 입력 screen. Owner 2026-12-16: not the month's sheet again but what to enter and
   how, as five rows, and one [자동 입력] at the end.
     1 기간            모든 기간 · 일 · 주 · 월 · 여러 날
     2 대상 학생        1번부터 끝번호까지 전부 · 일부 학생 빼기
     3 지각과 조퇴가 함께 있는 날   입력하지 않고 선생님께 알리기 · 지각으로 입력하기 · 조퇴로 입력하기
     4 저장과 마감      저장만 하기 · 마감까지 하기 (마감 is only ever up to yesterday; today is entered and saved)
     5 나이스를 열 브라우저   Edge · Chrome
   [자동 입력] opens the program's own browser window (the teacher signs in there), compares the asked days by fixed rules
   (neis-check.js, no AI), enters every day that has something to enter at once, presses [저장] and reads each day again.
   What subject teachers marked is never changed; the homeroom teacher's own entry follows TM; what cannot be entered is
   only listed. 출결마감 and 마감취소 are never pressed (NEIS-NO-CLOSE-01). Nothing is sent again by itself (C7): a stop
   says where, and [자동 입력] starts from a new comparison.
   NEIS-RESULT-TABLE-01 (owner 2026-12-28 「후만 나오면 되지. 자동입력이라는건 지금 tm을 기준으로 나이스를 바꾸라는거잖아」, mockup
   prototype-2026-12-28-neis-result-table.html): no window asks before the entry, and the run ends in one table with every
   student-day: 날짜, 학생, TM, 나이스 (입력 전), 결과. It is entered once per comparison, and only from the rows the sheet
   still has when the entry starts. The settings stay on this PC (localStorage); the students left out do not: every visit starts with all.
   NEIS-KEEP-01 (owner 2026-12-28 「tm에서 나이스를 고쳤어. 자동이니까. 그런데 이건 되돌리고싶어」, mockup
   prototype-2026-12-28-neis-keep-original.html 「이대로 만들기」): the rows whose NEIS content was the better one are checked, and
   [나이스 내용으로 맞추기] makes both sides that content: a 수정 row is put back in NEIS and then in TM, a 나이스에만 row is put into
   TM. NEIS goes first; TM is only edited for a day that came back saved. A box that cannot be checked says why in its title.
   NEIS-FIX-01 (owner 2026-12-24 「이런 상황에서 팝업에서 월별출결 시트도 추가로 띄워주면서 나이스도 해당 날짜로 이동하면 좋겠는데」,
   mockup prototype-2026-12-24-neis-result-sheet.html 「둘 다 바꿔 줘」): a press on a 실패 row opens a small window with the
   sheet's own rows of that student and day (p.fix, attendance.js), which are fixed right there. NEIS follows to the chosen
   row's day (`show`; never while NEIS holds edits that are not saved, unless the teacher says so), the foot's left says where
   the NEIS window stands, and one button compares and enters the 실패 days again. The window keeps its size while things
   are fixed and while the table is filtered.
   TMNeisAuto(props) is drawn by attendance.js NeisTab. */
(function () {
  'use strict';
  const { h } = window.preact, html = window.htm.bind(h), { useState, useEffect, useLayoutEffect, useRef, useMemo } = window.preactHooks;
  const { addDays, dow, mondayOf, WD, pad, lastDayOf, monOf, md, lastHangul } = window.TMAttCore;
  const WHY = {
    NO_BROWSER: '이 PC에서 Edge와 Chrome을 찾지 못했어요.',
    BROWSER_START: '나이스 창을 열지 못했어요. 다시 눌러 주세요.',
    BROWSER_CLOSED: '나이스 창이 닫혔어요. [자동 입력]을 다시 눌러 주세요.',
    SIGN_IN: '나이스에 먼저 로그인해 주세요.',
    BUSY: '아직 앞의 작업을 하고 있어요.',
    CANCELLED: '멈췄어요.',
    MENU: '출결관리 화면을 열지 못했어요. 나이스 창에서 학급담임 → 학적 → 출결관리 → 출결관리를 연 뒤 다시 눌러 주세요.',
    OTHER_CLASS: '나이스에 열린 반이 Teacher Manager의 반과 달라요. 나이스 창에서 학년과 반을 확인해 주세요.',
    DATE: '나이스의 날짜를 바꾸지 못했어요.',
    LOADING: '나이스가 오래 답하지 않아 멈췄어요.',
    NO_ANSWER: '나이스가 오래 답하지 않아 멈췄어요.',
    DIALOG: '나이스에 안내 창이 떠서 멈췄어요. 나이스 창에서 내용을 확인해 주세요.',
    PAGE_CHANGED: '나이스 화면이 알고 있는 모양과 달라 멈췄어요.',
    PAGE_GONE: '나이스 화면이 닫히거나 바뀌어 멈췄어요.',
    STUDENT: '나이스에서 학생을 찾지 못해 멈췄어요.',
    NOT_AS_ENTERED: '입력한 내용이 나이스에 그대로 들어가지 않아 멈췄어요.',
    NOT_SAVED: '저장한 내용이 나이스에 그대로 남지 않았어요. 나이스 창에서 확인해 주세요.',
    SAVE: '나이스의 [저장]을 누를 수 없어 멈췄어요.',
    SAVE_UNKNOWN: '저장됐는지 확인하지 못했어요. 나이스 창에서 확인해 주세요.',
    CLOSE: '나이스의 [출결마감]을 누를 수 없어 멈췄어요.',
    CLOSE_UNKNOWN: '마감됐는지 확인하지 못했어요. 다시 누르지 않았어요. 나이스 창에서 확인해 주세요.',
    TABLE_PART: '나이스 출결 표를 빠짐없이 읽지 못해 멈췄어요. 나이스에는 아무것도 입력하지 않았어요.',
  };
  // An unknown window: what it says is quoted in the sentence that names it. The program pressed nothing in that window;
  // what it pressed before (저장, 출결마감) is told by outcome(). neis_browser gives a DIALOG stop a detail only when it
  // is the words of such a window; without one the sentence does not say what was or was not pressed.
  const why = e => (e && e.code === 'DIALOG' && e.detail ? '나이스에 「' + e.detail.slice(0, 80) + '」 안내 창이 떠서 멈췄어요. 그 창에서는 아무것도 누르지 않았어요. 나이스 창에서 내용을 확인해 주세요.' : WHY[e && e.code] || '끝내지 못하고 멈췄어요.');
  // 12/9(수)는 · 12/7(월)은: the particle follows the last syllable of the last date.
  // NEIS-ROWS-01: a NEIS row whose 번호 or 성명 was not read is named by its row in the table.
  const who = x => x.who || x.n + '번 ' + x.name;
  // NEIS-RESULT-TABLE-01: the chips over the table, and what a kept log of an earlier version (no rows) can still show.
  // NEIS-KEEP-01: a row TM has nothing for (NOT_IN_TM) is 나이스에만; for the rest of this screen it stays a row to look at ('no').
  const CHIPS = [['all', '전체'], ['no', '실패'], ['only', '나이스에만'], ['fix', '수정'], ['new', '새로 입력'], ['same', '같음'], ['keep', '그대로 둠'], ['kept', '나이스에 맞춤']];
  const shows = x => (x.state === 'no' && x.code === 'NOT_IN_TM' ? 'only' : x.state);
  const chipOf = x => (x.state === 'kept' ? (x.how === 'back' ? '되돌림' : 'TM에 넣음') : CHIPS.find(c => c[0] === shows(x))[1]);
  const count = (rows, k) => (k === 'all' ? rows.length : rows.filter(x => shows(x) === k).length);
  const rowKey = x => x.date + '|' + x.n + '|' + x.name;
  // Why a box cannot be checked (neis-check.js fit); what TM's rows of now say against it comes from p.fix.can.
  const CANT = { NEW: '입력하기 전 나이스에 내용이 없었음', SAME: 'TM과 나이스가 같음', LEFT_OUT: '입력에서 뺀 학생', KEPT: '나이스 내용으로 맞춤', FAILED: '나이스에 입력하지 않은 줄', KIND: '종류를 선택해야 함',
    CELLS: '나이스 교시가 이어지지 않아서 TM에 적을 수 없음', EMPTY: '나이스에 빈 교시가 있던 결석이라서 되돌릴 수 없음', SIGN: '교과 표시가 바뀌어서 되돌릴 수 없음', OLD: '이전 버전에서 저장한 결과' };
  // What a checked row says when it did not come out: how its day came back from NEIS (neis_auto restore), then TM's save.
  // Each is short enough to stand whole in a window 980 px wide.
  const NOT_BACK = { changed: '되돌리지 못함 · 나이스가 바뀜', entering: '되돌리지 못함 · 저장 전에 멈춤', unknown: '되돌렸는지 확인하지 못함', none: '되돌리지 못함 · 중간에 멈춤', lost: '되돌렸는지 확인하지 못함',
    BROWSER_CLOSED: '되돌리지 못함 · 창이 닫힘', SIGN_IN: '되돌리지 못함 · 로그인 필요' };
  const NOT_PUT = { back: ['나이스만 되돌림 · TM 저장 실패', '나이스만 되돌림 · TM 확인 필요'], put: ['TM에 넣지 못함', 'TM에 넣었는지 확인하지 못함'] };
  const oldRows = log => (log.made.lines || []).filter(x => !x.held && x.code !== 'HELD').concat(log.fails || []).map(x => Object.assign({}, x, { state: 'no', a: x.tm || '없음', b: '—', say: x.text || '' }))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (Number(a.n) || 999) - (Number(b.n) || 999)));
  const eun = w => { const c = lastHangul(w); return c >= 0 && c % 28 === 0 ? '는' : '은'; };

  // Kept on this PC: the browser picked last, and the four settings. Never the students left out.
  const KEPT = 'tm-neis-browser', SET = 'tm-neis-set';
  const kept = k => { try { return localStorage.getItem(k) || ''; } catch (_) { return ''; } };
  const keep = (k, v) => { try { localStorage.setItem(k, v); } catch (_) { /* asked again next time */ } };
  const PERS = [['all', '모든 기간'], ['day', '일'], ['week', '주'], ['month', '월'], ['days', '여러 날']];
  const BOTH = [['ask', '입력하지 않고 선생님께 알리기'], ['late', '지각으로 입력하기'], ['early', '조퇴로 입력하기']];
    const loadSet = () => {
    let s = {};
    try { s = JSON.parse(kept(SET) || '{}') || {}; } catch (_) { s = {}; }
    return { per: PERS.some(x => x[0] === s.per) ? s.per : 'all', both: BOTH.some(x => x[0] === s.both) ? s.both : 'ask', close: false, empty: false };   // NEIS-NO-CLOSE-01: TM never closes a day
  };

  // The sheet's box in the small window of one row: its head, TM's rows and the line's words; at least two lines.
  const fixH = x => 32 + 35 * Math.max(2, (Array.isArray(x.a) ? x.a.length : 0) + 1);
  const LOST = '나이스에 입력했는지 확인하지 못했어요. 나이스 창에서 확인해 주세요.';
  const least = (a, b) => (a < b ? a : b);
  // The rows as one text, whatever their order: after a save the server's read brings the same rows in another order.
  const rowsText = rows => JSON.stringify(rows.map(r => JSON.stringify(r)).sort());
  const isDay = d => /^\d{4}-\d{2}-\d{2}$/.test(String(d || ''));
  const long = d => monOf(d) + '월 ' + Number(d.slice(8, 10)) + '일';
  const longW = d => long(d) + '(' + WD[dow(d)] + ')';
  // NEIS-LOG-01: a kept comparison is named by the local time it started, 20261218-143205-123.
  const checkId = t => { const z = (n, w) => String(n).padStart(w || 2, '0'); return t.getFullYear() + z(t.getMonth() + 1) + z(t.getDate()) + '-' + z(t.getHours()) + z(t.getMinutes()) + z(t.getSeconds()) + '-' + z(t.getMilliseconds(), 3); };
  const ymEnd = ym => ym + '-' + pad(lastDayOf(Number(ym.slice(0, 4)), Number(ym.slice(5, 7))));
  const ICON = {
    cal: html`<svg class="ns-i" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>`,
    x: html`<svg class="ns-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>`,
    ok: html`<svg class="ns-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`,
  };

  // The chips of one row are as wide as each other (w) while the row has the room; in a narrow window they give way down
  // to their own words, and no chip is cut or wrapped (NO-WRAP-01: what is pressed stays whole).
  function Chips(p) {
    return html`<span class="na-pick" role="group" aria-label=${p.label}>${p.items.map(([v, t]) => html`<button type="button" key=${v} class=${'na-chip' + (v === p.value ? ' na-on' : '')}
      style=${'width:' + p.w + 'px'} aria-pressed=${v === p.value ? 'true' : 'false'} onClick=${() => p.pick(v)}>${t}</button>`)}</span>`;
  }
  // One month to pick a day (or a week) from. A day with a record has a dot; a day after today, before the school year or
  // without school cannot be picked.
  function Cal(p) {
    const y = Number(p.ym.slice(0, 4)), m = Number(p.ym.slice(5, 7)), cells = [];
    for (let i = 0; i < dow(p.ym + '-01'); i++) cells.push(null);
    for (let d = 1; d <= lastDayOf(y, m); d++) cells.push(p.ym + '-' + pad(d));
    const prev = m === 1 ? (y - 1) + '-12' : y + '-' + pad(m - 1), next = m === 12 ? (y + 1) + '-01' : y + '-' + pad(m + 1);
    return html`<div class="att-cal"><div class="att-cal-head"><button type="button" class="att-cal-nav" aria-label="이전 달" disabled=${prev < p.start.slice(0, 7)} onClick=${() => p.setYm(prev)}>‹</button>
        <strong>${y + '년 ' + m + '월'}</strong><button type="button" class="att-cal-nav" aria-label="다음 달" disabled=${next > p.today.slice(0, 7)} onClick=${() => p.setYm(next)}>›</button></div>
      <div class="att-cal-grid" role="grid" aria-label=${y + '년 ' + m + '월'}>${WD.map((w, i) => html`<span key=${'w' + i} class=${'att-cal-wd' + (i === 0 || i === 6 ? ' att-cal-rest' : '')}>${w}</span>`)}
        ${cells.map((d, i) => (!d ? html`<span key=${'e' + i}></span>` : html`<button type="button" key=${d} disabled=${d > p.today || d < p.start || !p.school(d)} aria-pressed=${p.on(d) ? 'true' : 'false'}
          aria-label=${longW(d) + (p.recs.has(d) ? ', 출결 기록 있음' : '')} class=${'att-cal-day' + (p.on(d) ? ' att-on' : '') + (d === p.today ? ' att-cal-today' : '') + (!p.school(d) ? ' att-cal-rest' : '') + (p.recs.has(d) ? ' ns-rec' : '')}
          onClick=${() => p.pick(d)}>${Number(d.slice(8, 10))}</button>`))}</div></div>`;
  }
  // What the job did, in the sentence the screen had before (the result screen of the mockup was left for later by the owner).
  // A day whose [저장] or [출결마감] was pressed and could not be read again is named as such: the sentence never says
  // 「마감한 날은 없어요」 or 「입력한 날이 없어요」 about a day the program does not know the end of (C7). A day the run
  // stopped in before [저장] (state entering) may have values typed into the NEIS table that were not saved: the sentence
  // then says 「저장한 날이 없어요」, never 「입력한 날이 없어요」, and tells the teacher not to press [저장] there.
  // NEIS-SHEET-CHECK-01: every student of a day sent to NEIS whose entry was not read back as saved, with why.
  const FAIL_TEXT = { changed: '대조한 뒤 나이스가 바뀌어 입력하지 않았어요.', unknown: '[저장]을 눌렀지만 저장됐는지 확인하지 못했어요. 다시 누르지 않았어요.', entering: '입력하다 멈춰 저장하지 않았어요.', none: '중간에 멈춰 이 날은 입력을 시작하지 못했어요.' };
  const tmOf = src => { try { return JSON.parse(src).map(t => JSON.parse(t)).map(r => window.TMNeisCheck.say({ cat: r[0], kind: r[1], p: r[2] })).join(' + '); } catch (e) { return ''; } };
  function notEntered(job, sent) {
    const by = new Map((job.result || []).map(r => [r.date, r]));
    return (sent || []).flatMap(d => {
      const r = by.get(d.date), state = r ? r.state : 'none';
      if (state === 'saved' || state === 'same') return [];
      return (d.items || []).map(x => ({ date: d.date, n: String(x.n), name: x.name, code: 'NOT_ENTERED', src: x.src || '', tm: tmOf(x.src) || x.cat + ' ' + x.kind, text: FAIL_TEXT[state] || FAIL_TEXT.none }));
    });
  }
  function outcome(job, sent, closing, label, today) {
    const res = job.result || [], by = new Map(res.map(r => [r.date, r])), names = a => a.map(r => label(r.date)).join(', '), code = job.error && job.error.code;
    const topic = a => { const t = names(a); return t + eun(t); };
    const saved = res.filter(r => r.state === 'saved'), shut = res.filter(r => r.close === 'closed'), tails = [];
    const unsure = res.filter(r => r.state === 'unknown'), unshut = res.filter(r => r.close === 'unknown'), half = res.filter(r => r.state === 'entering');
    // UI-NO-EXPLAIN-01 (owner 2026-12-21 「그냥 fact랑 정보만 보여줘」): what happened is a few short facts (facts); only what
    // went wrong is a sentence (tails). text keeps both for the kept log.
    const facts = [saved.length ? '입력·저장 ' + saved.length + '일 ' + saved.reduce((n, r) => n + r.count, 0) + '건' : '입력·저장 0건'];
    let text = facts[0];
    if (closing) {
      const plan = new Map(sent.map(d => [d.date, d])), open = saved.filter(r => r.close === ''), was = r => (plan.get(r.date) || {}).open;
      const now = open.filter(r => r.date >= today), left = open.filter(r => r.date < today && was(r) === 'left'), other = open.filter(r => r.date < today && was(r) === 'reason'), moved = res.filter(r => r.close === 'changed');
      text += shut.length ? ' ' + shut.length + '일치를 마감했어요.' : unshut.length ? '' : ' 마감한 날은 없어요.';
      if (now.length) text += ' 오늘은 저장만 했어요.';
      if (left.length) text += ' 학생을 뺀 ' + topic(left) + ' 저장만 했어요.';
      const listedOpen = open.filter(r => r.date < today && was(r) === 'listed'), held = res.filter(r => r.close === 'held');
      if (listedOpen.length) text += ' 확인할 출결이 있는 ' + topic(listedOpen) + ' 저장만 했어요.';
      if (held.length) text += ' 교시출결마감이 끝나지 않은 학생이 있는 ' + topic(held) + ' 마감하지 않았어요.';
      if (other.length) text += ' 나이스에 적힌 사유가 Teacher Manager와 다른 ' + topic(other) + ' 저장만 했어요.';
      if (moved.length) tails.push(topic(moved) + ' 대조한 뒤에 나이스의 다른 줄이 바뀌어 마감하지 않았어요.');
    }
    const changed = res.filter(r => r.state === 'changed');
    if (changed.length) tails.push(topic(changed) + ' 대조한 뒤에 나이스가 바뀌어 입력하지 않았어요. [자동 입력]을 다시 눌러 주세요.');
    if (job.status === 'stopped') {
      const rest = sent.filter(d => !by.has(d.date)).length;
      tails.push(code === 'CANCELLED' ? '[멈추기]를 눌러 멈췄어요.' : (job.at ? label(job.at) + '에서 ' : '') + why(job.error));
      if (half.length) tails.push(topic(half) + ' 저장하지 않았어요.' + (code === 'BROWSER_CLOSED' ? '' : ' 입력하던 내용이 남아 있을 수 있으니 나이스 창에서 [저장]을 누르지 마세요.'));
      if (unsure.length && code !== 'SAVE_UNKNOWN' && code !== 'NOT_SAVED') tails.push(topic(unsure) + ' [저장]을 눌렀지만 저장됐는지 확인하지 못했어요. 다시 누르지 않았어요.');
      if (unshut.length && code !== 'CLOSE_UNKNOWN') tails.push(topic(unshut) + ' [출결마감]을 눌렀지만 마감됐는지 확인하지 못했어요. 다시 누르지 않았어요.');
      if (rest) tails.push('남은 ' + rest + '일은 시작하지 않았어요.');
    }
    return { tone: tails.length ? 'warn' : 'ok', text: [text].concat(tails).join(' '), facts, tails, stopped: job.status === 'stopped' };
  }

  // p: call(action, args), rows (the year's live rows up to today), students [{ n, name }], today, start, months [{ ym, m }],
  //    asked { dates } and askedTaken(): NEIS-DAYS-01, the days chosen on the sheet; taken once.
  //    school(iso), grade, cls, label(iso) 12/2(수), Wheel (attendance.js WheelRow), fix (attendance.js neisFix)
  function Screen(p) {
    const today = p.today;
    const [set, setSet] = useState(loadSet), [want, setWant] = useState(() => kept(KEPT));
    const lastSchool = () => { let d = today; for (let i = 0; i < 14 && !p.school(d); i++) d = addDays(d, -1); return d; };
    const [day, setDay] = useState(lastSchool), [wk, setWk] = useState(() => mondayOf(today)), [ym, setYm] = useState(() => today.slice(0, 7));
    const [days, setDays] = useState(() => [lastSchool()]);   // NEIS-DAYS-01: never empty
    const [out, setOut] = useState([]), [pop, setPop] = useState(null), [calYm, setCalYm] = useState(''), [kids, setKids] = useState(null);
    const [st, setSt] = useState({ phase: 'closed', job: {}, browsers: null }), [run, setRun0] = useState(null), [note, setNote] = useState(null);
    const [past, setPast] = useState(null);   // NEIS-LOG-01: the list of kept results, while its window is open
    const [busy, setBusy] = useState(false), [halting, setHalting] = useState(false);
    // NEIS-FIX-01, the result window: where the NEIS window stands (nw), the small window that asks before NEIS is moved
    // away from edits (over), a failed 열기 (openErr), and a count that says a `show` call was answered (shown).
    const [nw, setNw] = useState(null), [over, setOver] = useState(null), [openErr, setOpenErr] = useState(null), [shown, setShown] = useState(0);
    // NEIS-RESULT-TABLE-01: the chip that filters the table, and the 실패 row whose sheet rows are open (rows index).
    const [flt, setFlt] = useState('all'), [fixAt, setFixAt] = useState(null), [boxH, setBoxH] = useState(0);
    // NEIS-KEEP-01: the checked rows (rowKey), and one press at a time.
    const [sel, setSel] = useState(() => new Set()), fitting = useRef(false);
    const alive = useRef(true), lock = useRef(false), owned = useRef(''), starting = useRef(false), whenBox = useRef(null), now = useRef(null);
    const mv = useRef({ busy: false, want: null, seq: 0 }), stNow = useRef(null), mainBtn = useRef(null), seen = useRef(null), phaseWas = useRef(''), opening = useRef(false);
    // stop: [멈추기] was pressed in this run (also between the comparison and the entry); logs: the kept logs go one after another.
    const stop = useRef(false), logs = useRef(Promise.resolve()), tableBox = useRef(null), live = useRef(p);
    live.current = p;
    // The run is also kept where an effect of an older draw can read it: such an effect must see the stage of now, or it
    // would start the comparison a second time.
    const setRun = v => { const next = typeof v === 'function' ? v(now.current) : v; now.current = next; setRun0(next); };
    useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
    // A `show` job only moves the NEIS window for the result window: it is not 「나이스 작업 중」.
    const job = st.job || {}, moving = job.kind === 'show' && job.status === 'running', running = job.status === 'running' && job.kind !== 'show', stage = run ? run.stage : '';
    stNow.current = st;
    const change = more => { setSet(old => { const next = Object.assign({}, old, more); keep(SET, JSON.stringify(next)); return next; }); setNote(null); };

    // NEIS-DAYS-01 (owner 2026-12-29 「특정 날짜만 자동으로 나이스 입력할 수 있게」): rows chosen on the sheet bring their days here.
    // One day is 일, more are 여러 날. Nothing starts by itself: [자동 입력] does.
    useEffect(() => {
      const dates = p.asked && p.asked.dates;
      if (!dates || !dates.length) return;
      if (dates.length === 1) setDay(dates[0]); else setDays(dates);
      setSet(old => Object.assign({}, old, { per: dates.length === 1 ? 'day' : 'days' }));   // not kept as the next visit's 기간
      setPop(null); setNote(null); p.askedTaken();
    }, [p.asked]);

    // ---- what the five rows say
    const rowsKey = rowsText(p.rows), outKey = out.join('\n');
    const recDates = useMemo(() => [...new Set(p.rows.map(r => r.date))].sort(), [rowsKey]);
    const months = p.months.length ? p.months : [{ ym: today.slice(0, 7), m: monOf(today) }];
    const month = months.some(x => x.ym === ym) ? ym : months[months.length - 1].ym;
    const from = set.per === 'day' ? day : set.per === 'week' ? wk : set.per === 'month' ? month + '-01' : set.per === 'days' ? days[0] : recDates[0] || '';
    // 모든 기간 ends at the last record; when days without a record are closed too it goes on to today, so that the days
    // after the last record are asked as well (only days before today are ever closed).
    const whole = set.close && set.empty;
    const to = set.per === 'day' ? day : set.per === 'week' ? least(addDays(wk, 4), today) : set.per === 'month' ? least(ymEnd(month), today) : set.per === 'days' ? days[days.length - 1] : !recDates.length ? '' : whole ? today : recDates[recDates.length - 1];
    const pickedOut = useMemo(() => new Set(out), [outKey]);
    const plan = (() => {
      const inside = d => (set.per === 'days' ? days.includes(d) : !!from && d >= from && d <= to), dates = new Set(recDates.filter(inside));
      // 모든 기간 asks NEIS only for the days that have a record (a year of school days would take many minutes); the other
      // three ask for every school day of the span. Closing days without a record needs every school day from the first
      // record on as well.
      if (from && (set.per !== 'all' || whole)) for (let d = from; d <= to; d = addDays(d, 1)) if (inside(d) && p.school(d)) dates.add(d);
      const rows = p.rows.filter(r => inside(r.date));
      // count: the sheet's rows, as the sheet counts them (a 지각 and a 조퇴 of one day are two records and one NEIS entry).
      return { dates: [...dates].sort(), rows, count: rows.filter(r => !pickedOut.has(r.n + '|' + r.name)).length };
    })();
    const daysText = days.length > 3 ? long(days[0]) + ' 외 ' + (days.length - 1) + '일' : days.map(long).join(', ');
    const spanText = !from ? '' : set.per === 'days' && days.length > 1 ? daysText : from === to ? longW(from) : long(from) + '~' + long(to);
    const whoText = out.length ? p.students.length + '명 가운데 ' + out.length + '명 뺌' : '1번부터 끝번호까지';
    const known = Array.isArray(st.browsers), have = known ? st.browsers : ['Edge', 'Chrome'], pick = have.includes(want) ? want : have[0] || '';
    const useful = plan.count > 0 || (set.close && set.empty && plan.dates.some(d => d < today));
    const can = !!from && plan.dates.length > 0 && useful && known && !!pick;
    const sum = !from ? html`입력된 출결 기록이 없어요` : !plan.dates.length || !useful ? html`${spanText} · ${whoText} · 출결 기록이 없어요`
      : html`${spanText} · ${whoText} · ${plan.count ? html`<b>${'출결 기록 ' + plan.count + '건'}</b>을 나이스에 입력하고 ` : '출결 기록은 없고 '}<b>${set.close ? '어제까지는 마감까지' : '저장까지'}</b> 해요`;
    const sumTitle = !from ? '입력된 출결 기록이 없어요' : spanText + ' · ' + whoText + ' · ' + (!plan.dates.length || !useful ? '출결 기록이 없어요'
      : (plan.count ? '출결 기록 ' + plan.count + '건을 나이스에 입력하고 ' : '출결 기록은 없고 ') + (set.close ? '어제까지는 마감까지' : '저장까지') + ' 해요');

    // ---- talking to the program
    const take = o => { if (!alive.current) return null; if (o && o.phase) setSt(o); return o; };
    // → the program's answer, null when the call failed (the note says why), undefined when another call is still going.
    const act = async (name, args) => {
      if (lock.current) return undefined;
      lock.current = true; setBusy(true); setNote(null);
      try { const o = take(await p.call(name, args || {})); if (o && o.error && alive.current) setNote({ tone: 'warn', text: why(o.error) }); return o; }
      catch (e) { if (alive.current) setNote({ tone: 'warn', text: (e && e.message) || WHY.BROWSER_START }); return null; }
      finally { lock.current = false; if (alive.current) setBusy(false); }
    };
    // Asked once when the screen opens, then only while something is awaited: the sign-in, or a job.
    // NEIS-FIX-01: also while the result window is open (every 2 s, 400 ms while NEIS is being moved), so that a closed
    // NEIS window or an ended sign-in shows there.
    const watch = stage === 'login' || running || stage === 'done', every = running || moving ? 400 : stage === 'done' ? 2000 : 1500;
    useEffect(() => {
      let stop = false, timer = 0;
      const tick = async () => {
        // NEIS-FIX-01 (C6): while the result window is open the program also says where NEIS really stands (stands).
        const ask = !!now.current && now.current.stage === 'done', at = mv.current.seq;
        try { const o = await p.call('state', ask ? { stands: true } : {}); if (!stop) { take(o); if (ask && o) stand(o, at); } } catch (_) { /* the next press says why */ }
        if (!stop && watch) timer = setTimeout(tick, every);
      };
      tick();
      return () => { stop = true; clearTimeout(timer); };
    }, [watch, every]);
    // NEIS-FIX-01 (C6): the teacher may open another day in NEIS by hand, or save there. The foot follows what the program
    // reads; this never moves NEIS. seq: an answer asked for before a press does not undo that press. No stands (a job
    // runs, NEIS loads, an older program): nothing changes.
    const stand = (o, seq) => {
      const s = o.stands, r = now.current, m = mv.current;
      if (!s || typeof s.day !== 'string' || !r || r.stage !== 'done' || o.phase !== 'ready' || m.want || m.busy || m.seq !== seq) return;
      setNw(v => {
        if (v && (v.state === 'moving' || v.state === 'failed')) return v;
        if (!s.day) return null;
        if (!isDay(s.day)) return v;
        if (!v || v.day !== s.day || (v.state === 'unsaved' && s.clean === true)) return { state: 'at', day: s.day };
        return v;
      });
    };
    // NEIS-FIX-01: a run for the lines' days (prev) that is cancelled, stopped, refused or not started gives way to the
    // result window it came from, as it was; what went wrong is that window's amber note.
    // follow: NEIS stands somewhere on the compared days, so the window that comes back moves it to the chosen line again.
    const before = () => { const v = now.current && now.current.prev; return v ? Object.assign({}, v, { follow: true }) : null; };
    const back = text => { owned.current = ''; stop.current = false; setRun(before()); setHalting(false); if (text) setNote({ tone: 'warn', text }); };
    // NEIS-LOG-01 (owner 2026-12-18 「이거 한 번 하고 나면 저장되게」): every comparison is kept in the account's folder on this PC,
    // named by the time it started: once when the entry starts (rows whose end is not known yet), again with the result. A
    // failure to keep never stops the run. NEIS-RESULT-TABLE-01: made.rows is the table; head.need counts its 실패 rows.
    // NEIS-SHEET-CHECK-01: the log also keeps the days it compared (dates) and what was planned but not entered (fails), so
    // that the 월별 출결 현황 기록 시트 can put 「확인」 on those students' days.
    const keepLog = (snap, made, rows, result, fails, open) => {
      if (!snap || !snap.id || !made) return null;
      const log = { id: snap.id, head: { at: new Date().toISOString(), span: snap.span, close: !!snap.close, lines: made.lines.length, done: made.done || 0, need: count(rows, 'no'), only: count(rows, 'only'), state: result ? (result.stopped ? 'stopped' : 'entered') : open ? 'open' : 'compared' },
        span: snap.span, close: !!snap.close, dates: snap.dates || [], made: { rows, lines: made.lines, done: made.done || 0, closed: made.closed || 0, listedDays: made.listedDays || 0 }, result: result || null, fails: fails || [] };
      logs.current = logs.current.then(() => p.call('keep', { log })).catch(() => {});
      return log;
    };
    // NEIS-KEEP-01: the rows of the result window changed. The same log (also one opened from 「지난 결과」) is written again
    // with them; its time stays, because the sheet's 「확인」 goes by when the comparison was made.
    const writeLog = rows => {
      const was = now.current.log, log = was && Object.assign({}, was, { head: Object.assign({}, was.head, { need: count(rows, 'no'), only: count(rows, 'only') }), made: Object.assign({}, was.made, { rows }) });
      if (log && log.id) logs.current = logs.current.then(() => p.call('keep', { log })).catch(() => {});
      return log;
    };
    const setRows = (rows, more) => setRun(Object.assign({}, now.current, { rows, log: writeLog(rows) }, more));
    const openPast = async () => {
      setPast({ list: null });
      const o = await p.call('checks', {}).catch(() => null);
      if (!alive.current) return;
      setPast({ list: o && Array.isArray(o.checks) ? o.checks : null, failed: !o || !Array.isArray(o.checks) });
    };
    const showPast = async id => {
      const o = await p.call('check', { id }).catch(() => null);
      if (!alive.current) return;
      const log = o && o.log;
      if (!log || !log.made) { setPast(v => Object.assign({}, v, { failed: true })); return; }
      setPast(null); setNote(null);   // the window shows only the sentence of its own rerun, not one that stands on the settings
      setRun({ stage: 'done', past: true, log, snap: { span: log.span || '', close: !!log.close }, made: log.made, rows: Array.isArray(log.made.rows) ? log.made.rows : null, old: Array.isArray(log.made.rows) ? null : oldRows(log), none: !log.result, result: log.result || null });
    };
    // The number of the job an answer started: only that job's end is this run's end. An answer asked for earlier may come
    // later and tell of an older comparison; nothing is ever entered from that one.
    const jobNo = o => (o && o.job && o.job.no != null ? o.job.no : null);
    const beginRead = async () => {
      if (starting.current || !now.current || now.current.stage !== 'login') return;
      starting.current = true;
      const snap = now.current.snap;
      // guard: the comparison for the lines' days does not move NEIS away from edits that are not saved (UNSAVED, ELSEWHERE).
      const o = await act('read', Object.assign({ days: snap.dates, grade: p.grade, cls: p.cls }, snap.guard ? { guard: true } : {}));
      starting.current = false;
      if (!alive.current || o === undefined || !now.current || now.current.stage !== 'login') return;
      if (!o || o.error) { setRun(before()); return; }
      owned.current = 'read'; setRun(r => r && Object.assign({}, r, { stage: 'read', no: jobNo(o) }));
    };
    const go = async () => {
      if (!can || now.current || lock.current) return;
      const snap = { id: checkId(new Date()), dates: plan.dates, rows: plan.rows, rowsKey, opt: { both: set.both, out: new Set(out), close: set.close, empty: set.empty, today, students: p.students, roster: p.roster },
        head: spanText + ' · ' + whoText + ' · ' + (set.close ? '마감까지' : '저장까지'), span: spanText + ' · ' + whoText, close: set.close, browser: pick };
      begin(snap, null);
    };
    const begin = async (snap, prev) => {
      stop.current = false;
      setRun({ stage: 'login', snap, opened: false, prev });
      const first = await act('state');
      if (!alive.current) return;
      if (!first) { setRun(prev); return; }
      if (first.phase !== 'ready') { const o = await act('open', { browser: snap.browser }); if (!alive.current) return; if (!o || o.error) { setRun(prev); return; } }
      setRun(r => r && Object.assign({}, r, { opened: true }));
    };
    // The sign-in is the teacher's; when NEIS is open the comparison starts by itself.
    useEffect(() => {
      const r = now.current;
      if (!r || r.stage !== 'login' || !r.opened || busy || lock.current) return;
      if (st.phase === 'ready') beginRead();
      else if (st.phase === 'closed') back(WHY.BROWSER_CLOSED);
    }, [stage, run && run.opened, st.phase, busy]);
    // The job this screen started has ended.
    useEffect(() => {
      const run = now.current, stage = run ? run.stage : '';
      if (!run || running || !owned.current || job.kind !== owned.current) return;
      if (run.no != null && job.no != null && job.no !== run.no) {
        if (job.no < run.no) return;
        // A later job took the page's place, so how this one ended is not known.
        if (stage === 'enter') finish(null); else back('끝내지 못하고 멈췄어요. 나이스에는 아무것도 입력하지 않았어요.');
        return;
      }
      if (stage === 'read') {
        owned.current = '';
        const code = job.error && job.error.code;
        // NEIS-FIX-01: NEIS holds edits that are not saved, or stands on a day TM has not read. Nothing was pressed: the
        // result window comes back and asks before the comparison is started without the guard.
        if (job.status !== 'done' && run.prev && (code === 'UNSAVED' || code === 'ELSEWHERE')) {
          const day = isDay(job.error.detail) ? job.error.detail : '', line = rowsOf(run.prev)[atOf(run.prev)];
          setRun(Object.assign({}, run.prev, { follow: false })); setHalting(false);
          setNw({ state: code === 'UNSAVED' ? 'unsaved' : 'elsewhere', day, to: line ? line.date : '' }); setOver({ code, day, again: true });
          return;
        }
        if (job.status !== 'done' || stop.current) { back((stop.current || code === 'CANCELLED' ? WHY.CANCELLED : why(job.error)) + ' 나이스에는 아무것도 입력하지 않았어요.'); return; }
        // The rows changed in the very draw the comparison ended in: the effect below sends the run back.
        if (run.snap.rowsKey !== keyNow(run.snap)) return;
        const made = window.TMNeisCheck.month(run.snap.rows, job.result, run.snap.opt);
        // stood: the day the comparison left NEIS on (its last day), for a result window without rows to look at.
        if (made.enter.length) setRun(Object.assign({}, run, { stage: 'enter', ready: true, made, sent: made.enter, read: job.total }));
        else setRun(Object.assign({}, run, { stage: 'done', none: true, prev: null, fresh: true, stood: run.snap.dates[run.snap.dates.length - 1] || '', made, rows: made.rows, read: job.total, log: keepLog(run.snap, made, made.rows, null) }));
      } else if (stage === 'enter') finish(job);
    }, [job.status, job.kind, job.no, stage, run && run.no]);
    // The entry has ended, was not started ({ status: 'stopped', result: [] }) or its answer was lost (null: the program does
    // not know what NEIS holds now, and says so on every row). A row is 수정 or 새로 입력 only when its day came back saved.
    const finish = job => {
      const run = now.current;
      owned.current = ''; stop.current = false; setHalting(false);
      const by = job && new Map((job.result || []).map(r => [r.date, r.state])), left = new Map(((job && job.result) || []).flatMap(r => (r.left || []).map(x => [r.date + '|' + x.n + '|' + x.name, { close: x.close, reason: x.reason, marks: x.marks }])));
      const rows = window.TMNeisCheck.settle(run.made.rows, by, left);
      const result = job ? outcome(job, run.sent, run.snap.close, p.label, today) : { tone: 'warn', text: LOST, facts: [], tails: [LOST], stopped: true };
      const log = keepLog(run.snap, run.made, rows, result, job ? notEntered(job, run.sent) : rows.filter(x => x.code === 'NOT_ENTERED'));
      setRun(Object.assign({}, run, { stage: 'done', ready: false, sending: false, rows, result, log, prev: null, fresh: true, stood: job && job.status === 'done' && run.sent.length ? run.sent[run.sent.length - 1].date : '' }));
    };
    // NEIS-FIX-01: a run for the 실패 days looks at the rows of its own days only.
    const keyNow = snap => (snap.only ? rowsText(p.rows.filter(r => snap.dates.includes(r.date))) : rowsKey);
    // The sheet changed after [자동 입력] (↻, a new report): what was compared is no longer what the sheet says.
    useEffect(() => {
      const run = now.current, stage = run ? run.stage : '';
      if (!run || !(['login', 'read'].includes(stage) || (stage === 'enter' && run.ready)) || run.snap.rowsKey === keyNow(run.snap)) return;
      if (stage === 'read' && running) p.call('cancel', {}).catch(() => {});
      back('출결 기록이 바뀌었어요. [자동 입력]을 다시 눌러 주세요. 나이스에는 아무것도 입력하지 않았어요.');
    }, [rowsKey]);
    const halt = async () => {
      if (stage === 'login') { back(''); return; }
      stop.current = true; setHalting(true);
      // Straight to the program: a call that is still going (the start of the entry) must not swallow the press. A press
      // before the job exists is told to it again as soon as the program answered (enter below).
      if (running) try { take(await p.call('cancel', {})); } catch (_) { if (alive.current) { stop.current = false; setHalting(false); } }
    };
    // NEIS-NO-CLOSE-01 (owner 2026-12-21 「마감은 기능을 삭제하자 … 마감은 담임의 고유권한 … tm 은 저장까지만」): every day is
    // entered and saved only; 출결마감 is never asked for.
    // NEIS-RESULT-TABLE-01: started by the effect below, once: `ready` is taken away before the program is called and never
    // comes back, so one comparison is entered at most once. The program looks at each day again before it types (sig).
    const STOPPED = error => ({ status: 'stopped', error, result: [] });
    const enter = async () => {
      const run = now.current;
      if (!run || run.stage !== 'enter' || !run.ready || lock.current) return;
      if (stop.current) { finish(STOPPED({ code: 'CANCELLED' })); return; }
      if (run.snap.rowsKey !== keyNow(run.snap)) return;   // the effect above sends the run back
      setRun(Object.assign({}, run, { ready: false, sending: true }));
      keepLog(run.snap, run.made, window.TMNeisCheck.settle(run.made.rows, null), null, [], true);
      const o = await act('enter', { days: run.sent.map(d => ({ date: d.date, sig: d.sig, items: d.items, close: false })), grade: p.grade, cls: p.cls });
      if (!alive.current) return;
      setNote(null);   // the result window tells it
      // Refused: nothing was started. No answer: whether it started is not known. Neither is sent again (C7).
      if (!o || o.error) { finish(o ? STOPPED(o.error) : null); return; }
      owned.current = 'enter'; setRun(r => r && Object.assign({}, r, { sending: false, no: jobNo(o) }));
      if (stop.current) p.call('cancel', {}).then(take, () => {});
    };
    useEffect(() => { if (run && run.ready && !busy) enter(); }, [run && run.ready, busy, rowsKey]);
    const show = () => act('open', { browser: (run && run.snap.browser) || pick });

    // ---- NEIS-FIX-01: the result window. NEIS follows to the chosen row; the 실패 days are entered again
    const rowsOf = r => (r && (r.rows || r.old)) || [];
    // The chosen row; until one is chosen the first one to look at (-1: there is none).
    const atOf = r => (r.at != null ? r.at : rowsOf(r).findIndex(x => x.state === 'no'));
    const againDays = r => [...new Set(rowsOf(r).filter(x => x.state === 'no').map(x => x.date))].filter(p.fix.day).sort();
    // One `show` call on its way at most; pressing through several rows ends on the last one, because only the newest
    // wish is sent when the call is answered. A move never uses act's lock and never blocks the window.
    const pump = async () => {
      const m = mv.current;
      if (m.busy || !m.want) return;
      const w = m.want; m.want = null; m.busy = true;
      setNw({ state: 'moving', to: w.day, no: null, ask: w.ask ? w.line : null });
      let o = null;
      try { o = take(await p.call('show', { day: w.day, n: w.n, name: w.name, grade: p.grade, cls: p.cls, force: w.force })); } catch (_) { o = null; }
      m.busy = false;
      if (!alive.current || !now.current || now.current.stage !== 'done') { m.want = null; return; }
      if (m.want) { pump(); return; }
      // Not started: no NEIS tab or no window (the line then says so from the phase), or it could not be asked.
      if (!o || o.error) setNw(o && o.error && (o.error.code === 'SIGN_IN' || o.error.code === 'BROWSER_CLOSED') ? null : { state: 'failed', to: w.day, error: (o && o.error) || null });
      // The job's number: only that job's end is this move's end (a state answer asked earlier may arrive later).
      else { const no = o.job && o.job.no != null ? o.job.no : null; setNw(v => (v && v.state === 'moving' && v.to === w.day ? Object.assign({}, v, { no }) : v)); }
      setShown(n => n + 1);
    };
    // ask: the press on 「…로 옮기기」 was the wish to move, so a refusal (UNSAVED, ELSEWHERE) opens the small window at once.
    const moveTo = (line, force, ask) => { if (!line || !isDay(line.date)) return; mv.current.seq += 1; mv.current.want = { day: line.date, n: String(line.n || ''), name: line.name || '', force: !!force, ask: !!ask, line }; pump(); };
    // The `show` job this window asked for has ended.
    useEffect(() => {
      if (stage !== 'done' || !nw || nw.state !== 'moving' || mv.current.busy || mv.current.want) return;
      if (job.kind !== 'show' || (nw.no != null ? job.no !== nw.no : job.at !== nw.to) || job.status === 'running') return;
      const e = job.error || {}, day = isDay(e.detail) ? e.detail : '';
      if (job.status === 'done') setNw({ state: 'at', day: nw.to });
      else if (e.code === 'UNSAVED' || e.code === 'ELSEWHERE') {
        setNw({ state: e.code === 'UNSAVED' ? 'unsaved' : 'elsewhere', day, to: nw.to });
        if (nw.ask) setOver({ code: e.code, day, line: nw.ask });
      }
      else if (e.code === 'CANCELLED') setNw(null);   // another job took its place: where NEIS stands is not known
      else setNw({ state: 'failed', to: nw.to, error: job.error || null });
    }, [stage, job.kind, job.status, job.at, job.no, nw && nw.state, nw && nw.to, nw && nw.no, shown]);
    // The window opens: 나이스's 「입력」 marks are read again, and after a job NEIS moves to the first 실패 row by itself;
    // so it does when it comes back from a rerun that was cancelled, stopped or refused (follow). A kept result moves
    // nothing until a row is pressed.
    useEffect(() => {
      const r = now.current;
      if (!r || r.stage !== 'done') { seen.current = null; return; }
      if (seen.current === r.snap) return;
      seen.current = r.snap;
      setFlt('all'); setFixAt(null); setSel(new Set());
      p.fix.marks();
      if (!r.fresh && !r.follow) return;
      const row = rowsOf(r)[atOf(r)];
      if (row && stNow.current.phase === 'ready') moveTo(row);
      else if (!row && isDay(r.stood)) setNw({ state: 'at', day: r.stood });
    }, [stage, run && run.snap]);
    // The table's own height when the window opens is its height from then on (a filter leaves room under the rows); a small
    // window makes it lower, and the rows scroll inside.
    useLayoutEffect(() => {
      const t = stage === 'done' && tableBox.current && tableBox.current.firstElementChild;
      if (flt === 'all') setBoxH(t ? t.offsetHeight + 2 : 0);
    }, [stage, run && run.snap, flt]);
    // After the teacher signed in again, NEIS moves to the chosen line by itself.
    useEffect(() => {
      const was = phaseWas.current, r = now.current;
      phaseWas.current = st.phase;
      if (st.phase !== 'closed') setOpenErr(null);
      if (!r || r.stage !== 'done') return;
      if (st.phase !== 'ready') { mv.current.want = null; setNw(null); return; }
      if (was && was !== 'ready' && rowsOf(r)[atOf(r)]) moveTo(rowsOf(r)[atOf(r)]);
    }, [st.phase, stage]);
    // press: a press, not the arrow keys going from row to row. A press on the chosen row tries again (guarded) while NEIS is
    // not known to stand on that row's day and no move is on its way; on a 실패 row it also opens its sheet rows.
    const canFix = x => x.state === 'no' && p.fix.open(x);
    const pickLine = (i, press) => {
      const r = now.current, line = r && rowsOf(r)[i];
      if (!r || r.stage !== 'done' || !line || r.fit) return;
      if (press && canFix(line)) setFixAt(i);
      if (atOf(r) === i) {
        if (press && stNow.current.phase === 'ready' && !mv.current.busy && !mv.current.want && (!nw || nw.state === 'unsaved' || nw.state === 'elsewhere' || nw.state === 'failed' || (nw.state === 'at' && nw.day !== line.date))) moveTo(line);
        return;
      }
      const next = Object.assign({}, r, { at: i });
      now.current = next; setRun(next);   // at once: the focus event of the same press must find the line chosen
      if (stNow.current.phase === 'ready') moveTo(line);
    };
    // 보기 · 열기: the NEIS window comes forward, or a new one opens (the teacher then signs in there).
    const seeNeis = async () => {
      if (opening.current) return;
      opening.current = true;
      let o = null;
      try { o = take(await p.call('open', { browser: (now.current && now.current.snap.browser) || pick })); } catch (_) { o = null; }
      opening.current = false;
      if (alive.current) setOpenErr(!o || o.error ? (o && o.error) || {} : null);
    };
    const closeDone = () => { if (now.current && now.current.fit) return; mv.current.want = null; setFixAt(null); setNw(null); setOver(null); setOpenErr(null); setNote(null); back(''); };
    const focusMain = () => setTimeout(() => { if (alive.current && mainBtn.current) mainBtn.current.focus(); }, 30);
    const focusRow = i => setTimeout(() => { const tr = alive.current && tableBox.current && tableBox.current.querySelector('tr[data-i="' + i + '"]'); if (tr) tr.focus(); }, 30);
    // The small window of one row closes: what was typed there is saved as on leaving the row, and the row has the focus.
    const closeFix = () => { p.fix.settle(); const i = fixAt; setFixAt(null); if (i != null) focusRow(i); };
    // 「… 다시 자동 입력」: the flow of [자동 입력] for the lines' days only. The press took the focus out of the cell, which
    // starts that row's save; it is waited for, and the run starts with the next draw (the effect below), from the rows as
    // they are then.
    const again = async guard => {
      const r = now.current;
      if (!r || r.stage !== 'done' || r.again || r.fit || fitting.current || lock.current) return;
      await p.fix.settle();
      if (!alive.current) return;
      setRun(v => (v && v.stage === 'done' && v.snap === r.snap && !v.again ? Object.assign({}, v, { again: { guard } }) : v));
    };
    useEffect(() => {
      const r = now.current;
      if (!r || r.stage !== 'done' || !r.again) return;
      const prev = Object.assign({}, r, { again: null, fresh: false }), days = againDays(r);
      // A row whose save was refused or is not known (C7): nothing starts, the reason is on the row.
      const stuck = days.length && !lock.current ? p.fix.stuck(days) : null;
      if (!days.length || lock.current || stuck) {
        setRun(prev);
        const i = stuck && stuck.date ? rowsOf(r).findIndex(x => x.state === 'no' && x.date === stuck.date && x.n === stuck.n && x.name === stuck.name) : -1;
        if (i >= 0) { setRun(Object.assign({}, prev, { at: i })); setFixAt(i); }
        return;
      }
      // both and the students left out are those of the run the lines belong to; a kept result takes the screen's.
      const was = (!r.past && r.snap.opt) || { both: set.both, out: new Set(out) }, left = was.out || new Set();
      const rows = p.rows.filter(x => days.includes(x.date));
      const span = longW(days[0]) + (days.length > 1 ? ' 외 ' + (days.length - 1) + '일' : '') + ' · ' + (left.size ? p.students.length + '명 가운데 ' + left.size + '명 뺌' : '1번부터 끝번호까지');
      mv.current.want = null; setNw(null); setOver(null);
      begin({ id: checkId(new Date()), dates: days, rows, rowsKey: rowsText(rows), only: true, guard: !!r.again.guard, opt: { both: was.both, out: left, close: false, empty: false, today, students: p.students, roster: p.roster },
        head: span + ' · 저장까지', span, close: false, browser: r.snap.browser || pick }, prev);
    }, [run && run.again]);

    // ---- NEIS-KEEP-01: 「나이스 내용으로 맞추기」. run.fit is the press on its way: { step: 'start' | 'neis' | 'tm', picks }
    // → { to } what TM would hold, or { why }: the box cannot be checked.
    const able = x => {
      const to = !run || run.old ? { why: 'OLD' } : window.TMNeisCheck.fit(x), no = to.why ? CANT[to.why] : p.fix.can(x, to);
      return no ? { why: no } : { to };
    };
    // guard: NEIS is not moved away from edits that are not saved without the teacher's word (as in 다시 자동 입력).
    const match = async (guard, picks) => {
      const r = now.current;
      if (!r || r.stage !== 'done' || !picks.length || r.again || r.fit || fitting.current || lock.current) return;
      fitting.current = true;
      await p.fix.settle();
      const same = now.current && now.current.stage === 'done' && now.current.snap === r.snap && !now.current.again;
      if (!alive.current || !same) { fitting.current = false; return; }
      setNote(null); setOver(null);
      setRun(Object.assign({}, now.current, { fit: { step: 'start', picks, guard } }));
    };
    const fitStop = () => { fitting.current = false; stop.current = false; if (alive.current) setHalting(false); };
    // NEIS first, by day. The draw of the press has TM's rows of now, so a row that cannot be taken any more is left out here.
    const fitStart = async () => {
      const r = now.current, f = r.fit, lines = r.rows.filter(x => f.picks.includes(rowKey(x))).map(x => [x, able(x).to]).filter(l => l[1]);
      const back = lines.filter(([x, to]) => to.how === 'back' && !x.part), picks = lines.map(l => rowKey(l[0]));
      if (!lines.length) { fitStop(); setSel(new Set()); setRun(Object.assign({}, r, { fit: null })); return; }
      stop.current = false;
      if (!back.length) { fitTm(r.rows, picks); return; }
      const days = [...new Set(back.map(l => l[0].date))].sort().map(date => ({ date, items: back.filter(l => l[0].date === date).map(([x, to]) => ({ n: x.n, name: x.name, src: to.src,
        was: { cat: x.was.cat, kind: x.was.kind, reason: x.was.reason, marks: x.was.marks, cols: x.was.cols }, left: x.left })) }));
      mv.current.want = null; setNw(null);
      const cells = new Map(back.map(([x]) => [rowKey(x), p.fix.cells(x)]));
      setRun(Object.assign({}, r, { fit: { step: 'neis', picks, sending: true, days, cells } }));
      // Until its end is known the log says that it is not (the screen may be closed before).
      writeLog(r.rows.map(x => (cells.has(rowKey(x)) ? Object.assign({}, x, { bad: NOT_BACK.lost, tip: '' }) : x)));
      const o = await act('restore', { days, grade: p.grade, cls: p.cls, guard: !!f.guard });
      if (alive.current) setNote(null);   // the rows tell it
      // Refused: nothing was started. No answer: whether it started is not known. Neither is sent again (C7).
      if (!o || o.error) { fitBack(o === null ? null : STOPPED(o ? o.error : { code: 'BUSY' })); return; }
      setRun(Object.assign({}, now.current, { fit: Object.assign({}, now.current.fit, { sending: false, no: jobNo(o) }) }));
      if (stop.current) p.call('cancel', {}).then(take, () => {});
    };
    useEffect(() => { if (run && run.fit && run.fit.step === 'start') fitStart(); }, [run && run.fit]);
    useEffect(() => {
      const f = now.current && now.current.fit;
      if (!f || f.step !== 'neis' || f.sending || running) return;
      // A later job took the page's place, so how this one ended is not known.
      if (f.no != null && job.no != null && job.no !== f.no) { if (job.no > f.no) fitBack(null); return; }
      if (job.kind === 'restore') fitBack(job);
    }, [job.status, job.kind, job.no, run && run.fit]);
    // The restore has ended (null: nobody knows how). part: NEIS stands back, with TM's rows of that moment; TM follows.
    const fitBack = job => {
      const r = now.current, f = r.fit, code = (job && job.error && job.error.code) || '', by = job && new Map((job.result || []).map(d => [d.date, d.state]));
      if (code === 'UNSAVED' || code === 'ELSEWHERE') {
        const day = isDay(job.error.detail) ? job.error.detail : '';
        fitStop(); setRun(Object.assign({}, r, { fit: null }));
        setNw({ state: code === 'UNSAVED' ? 'unsaved' : 'elsewhere', day, to: f.days[0].date }); setOver({ code, day, fit: f.picks });
        return;
      }
      const rows = r.rows.map(x => {
        if (!f.cells.has(rowKey(x))) return x;
        const st = by ? by.get(x.date) || 'none' : 'lost';
        return Object.assign({}, x, st === 'saved' ? { part: f.cells.get(rowKey(x)), bad: '', tip: '' } : { bad: (st === 'none' && NOT_BACK[code]) || NOT_BACK[st] || NOT_BACK.lost, tip: '' });
      });
      if (job && job.status === 'done') setNw({ state: 'at', day: f.days[f.days.length - 1].date });
      if (job && job.status === 'stopped' && !['CANCELLED', 'BROWSER_CLOSED', 'SIGN_IN'].includes(code)) {
        const half = (job.result || []).filter(d => d.state === 'entering').map(d => p.label(d.date)).join(', ');
        setNote({ tone: 'warn', text: (job.at ? p.label(job.at) + '에서 ' : '') + why(job.error) + (half ? ' ' + half + eun(half) + ' 저장하지 않았어요. 고치던 내용이 남아 있을 수 있으니 나이스 창에서 [저장]을 누르지 마세요.' : '') });
      }
      // [멈추기]: the rows that touch TM only are not begun either; they stay checked.
      const go = k => !stop.current || f.cells.has(k);
      fitTm(rows, f.picks.filter(go), f.picks.filter(k => !go(k)));
    };
    // TM's rows, one line after another, as the sheet saves them. A save whose answer is lost ends it: nothing more is sent.
    const fitTm = async (rows, picks, rest) => {
      const C = window.TMNeisCheck, left = new Set(rest || []);
      setRun(Object.assign({}, now.current, { rows, fit: Object.assign({}, now.current.fit, { step: 'tm', picks }) }));
      writeLog(rows.map(x => (x.part && picks.includes(rowKey(x)) ? Object.assign({}, x, { bad: NOT_PUT.back[0], tip: '' }) : x)));
      let lost = false;
      for (const k of picks) {
        const x = rows.find(q => rowKey(q) === k), to = C.fit(x);
        if (to.why || (to.how === 'back' && !x.part)) continue;
        if (lost && to.how === 'put') { left.add(k); continue; }
        const fx = live.current.fix, no = lost ? '' : fx.same(x, to) ? '' : fx.can(x, to), out = lost || no ? { why: no } : await fx.put(x, to);
        if (out.unknown) lost = true;
        rows = rows.map(q => (q !== x ? q : out.ok ? C.kept(q) : Object.assign({}, q, { bad: NOT_PUT[to.how][out.unknown ? 1 : 0], tip: out.why || '', miss: !!out.unknown })));
      }
      fitStop();
      setRows(rows, { fit: null });
      if (!alive.current) return;
      setSel(left); setFlt(v => (count(rows, v) ? v : 'all'));
      live.current.fix.marks();
    };
    // A save that was not known, or that was refused, and TM holds the content now (↻ sent it again, or the teacher wrote it).
    useEffect(() => {
      const r = now.current, C = window.TMNeisCheck;
      if (!r || r.stage !== 'done' || r.fit || !r.rows) return;
      const rows = r.rows.map(x => { const to = x.part || x.miss ? C.fit(x) : null; return to && !to.why && p.fix.same(x, to) ? C.kept(x) : x; });
      if (rows.some((x, i) => x !== r.rows[i])) setRows(rows);
    }, [rowsKey, run && run.rows, run && run.fit]);
    // [멈추기]: the day NEIS is in is finished (saved and read back) and no other is begun.
    const fitHalt = async () => {
      stop.current = true; setHalting(true);
      if (running) try { take(await p.call('cancel', {})); } catch (_) { if (alive.current) { stop.current = false; setHalting(false); } }
    };

    // ---- small windows: the calendar closes on a press outside or Esc, the two dialogs on Esc
    useEffect(() => {
      const fixing = fixAt != null && stage === 'done';
      if (pop !== 'cal' && !kids && !fixing && !over) return undefined;
      const key = ev => { if (ev.key !== 'Escape') return; if (pop === 'cal') setPop(null); else if (kids) setKids(null); else if (over) setOver(null); else if (fixing && !ev.defaultPrevented && !live.current.fix.busy()) closeFix(); };
      const down = ev => { if (pop === 'cal' && whenBox.current && !whenBox.current.contains(ev.target)) setPop(null); };
      document.addEventListener('keydown', key); document.addEventListener('mousedown', down);
      return () => { document.removeEventListener('keydown', key); document.removeEventListener('mousedown', down); };
    }, [pop, !!kids, stage, fixAt, !!over]);
    const focusFirst = el => { if (el && !el.dataset.seen) { el.dataset.seen = '1'; el.focus(); } };

    // ---- 1 기간
    const stepDay = n => { let d = addDays(day, n); for (let i = 0; i < 30 && !p.school(d); i++) d = addDays(d, n); return d; };
    const prevDay = stepDay(-1), nextDay = stepDay(1), firstWk = mondayOf(p.start);
    const recSet = useMemo(() => new Set(recDates), [rowsKey]);
    // Short enough to stand whole beside the four chips in a 1200 px window; the long form is the tooltip and the summary.
    const allText = recDates.length ? '출결 기록 ' + recDates.length + '일치 · ' + md(from) + '~' + md(to) : '입력된 출결 기록이 없어요';
    const when = set.per === 'all' ? html`<span class="ns-plain" title=${recDates.length ? '출결 기록이 있는 날 ' + recDates.length + '일 · ' + long(from) + '~' + long(to) + ' · ' + (whole ? '첫 출결 기록이 있는 날부터 오늘까지, 학교 가는 날을 모두 나이스와 대조해요.' : '출결 기록이 있는 날만 나이스와 대조해요.') : null}>${allText}</span>`
      : set.per === 'month' ? html`<span class="att-bezel ns-bez"><span class="att-bezel-track"><${p.Wheel} label="달" cls="att-wheel-sm" items=${months.map(x => ({ key: x.ym, text: x.m + '월', on: x.ym === month, pick: () => { setYm(x.ym); setNote(null); } }))} /></span></span>`
      : set.per === 'days' ? html`<span class="ns-when" ref=${whenBox}>
            <button type="button" class="ns-date" aria-haspopup="dialog" aria-expanded=${pop === 'cal' ? 'true' : 'false'} title=${days.map(longW).join(', ')} onClick=${() => { setCalYm(days[days.length - 1].slice(0, 7)); setPop(pop === 'cal' ? null : 'cal'); }}>${ICON.cal}<span>${daysText}</span></button>
            ${pop === 'cal' ? html`<div class="ns-pop" role="dialog" aria-label="날짜 고르기"><${Cal} ym=${calYm} setYm=${setCalYm} today=${today} start=${p.start} school=${d => p.school(d) || recSet.has(d)} recs=${recSet} on=${d => days.includes(d)}
              pick=${d => { setDays(old => (!old.includes(d) ? old.concat(d).sort() : old.length > 1 ? old.filter(x => x !== d) : old)); setNote(null); }} /></div>` : null}</span>`
        : html`<span class="ns-when" ref=${whenBox}>
            <button type="button" class="ns-ar" aria-label=${set.per === 'day' ? '앞 날' : '앞 주'} disabled=${set.per === 'day' ? prevDay < p.start : addDays(wk, -7) < firstWk} onClick=${() => { if (set.per === 'day') setDay(prevDay); else setWk(addDays(wk, -7)); setNote(null); }}>‹</button>
            <button type="button" class="ns-date" aria-haspopup="dialog" aria-expanded=${pop === 'cal' ? 'true' : 'false'} onClick=${() => { setCalYm((set.per === 'day' ? day : wk).slice(0, 7)); setPop(pop === 'cal' ? null : 'cal'); }}>${ICON.cal}<span>${set.per === 'day' ? longW(day) : long(wk) + '~' + long(addDays(wk, 4))}</span></button>
            <button type="button" class="ns-ar" aria-label=${set.per === 'day' ? '뒤 날' : '뒤 주'} disabled=${set.per === 'day' ? nextDay > today : addDays(wk, 7) > today} onClick=${() => { if (set.per === 'day') setDay(nextDay); else setWk(addDays(wk, 7)); setNote(null); }}>›</button>
            ${pop === 'cal' ? html`<div class="ns-pop" role="dialog" aria-label=${set.per === 'day' ? '날짜 고르기' : '주 고르기'}><${Cal} ym=${calYm} setYm=${setCalYm} today=${today} start=${p.start} school=${p.school} recs=${recSet}
              on=${d => (set.per === 'day' ? d === day : d >= wk && d <= addDays(wk, 4))} pick=${d => { if (set.per === 'day') setDay(d); else setWk(mondayOf(d)); setPop(null); setNote(null); }} /></div>` : null}</span>`;

    // ---- 2 대상 학생
    const keyOf = s => s.n + '|' + s.name, gone = p.students.filter(s => pickedOut.has(keyOf(s)));
    const openKids = () => setKids(new Set(out));
    const outs = !gone.length ? null : html`<span class="ns-outs"><span class="ns-out"><span>${gone[0].n + '번 ' + gone[0].name}</span><button type="button" aria-label=${gone[0].n + '번 ' + gone[0].name + ' 다시 포함하기'} title="다시 포함하기" onClick=${() => setOut(out.filter(k => k !== keyOf(gone[0])))}>${ICON.x}</button></span>
      ${gone.length > 1 ? html`<button type="button" class="att-link ns-etc" title=${gone.slice(1).map(s => s.n + '번 ' + s.name).join(' · ')} onClick=${openKids}>${'외 ' + (gone.length - 1) + '명'}</button>` : null}</span>`;
    const kidsDlg = !kids ? null : html`<div class="att-dlg-ov" onClick=${ev => { if (ev.target === ev.currentTarget) setKids(null); }}><div class="att-dlg" role="dialog" aria-modal="true" aria-labelledby="ns-kids-h"><h4 id="ns-kids-h">나이스에 입력할 학생</h4>
      <label class="na-all"><input type="checkbox" checked=${!kids.size} ref=${el => { if (el) el.indeterminate = kids.size > 0 && kids.size < p.students.length; }} onChange=${() => setKids(kids.size ? new Set() : new Set(p.students.map(keyOf)))} /><b>모두 고르기</b></label>
      <div class="ns-kids">${p.students.map(s => { const k = keyOf(s), off = kids.has(k); return html`<label class=${'ns-ck' + (off ? ' ns-offk' : '')} key=${k}><input type="checkbox" checked=${!off} onChange=${() => setKids(now => { const next = new Set(now); if (next.has(k)) next.delete(k); else next.add(k); return next; })} /><span title=${s.n + '번 ' + s.name}>${s.n + '번 ' + s.name}</span></label>`; })}</div>
      <div class="att-ov-foot"><span class="ns-fnote">${kids.size ? p.students.length + '명 가운데 ' + kids.size + '명을 빼요' : p.students.length + '명 모두 입력해요'}</span>
        <button type="button" class="att-btn-quiet" ref=${focusFirst} onClick=${() => setKids(null)}>취소</button>
        <button type="button" class="att-btn" disabled=${kids.size >= p.students.length} onClick=${() => { setOut(p.students.map(keyOf).filter(k => kids.has(k))); setKids(null); setNote(null); }}>확인</button></div></div></div>`;

    // ---- the card: the settings, or the run
    const row = (no, name, body, hint) => html`<div class="ns-row"><i class="ns-no" aria-hidden="true">${no}</i><b class="ns-l">${name}</b><div class="ns-c">${body}</div>${hint ? html`<div class="ns-h">${hint}</div>` : null}</div>`;
    const settings = () => html`<section class="att-card na-card ns-card" aria-label="나이스 자동 입력 설정">
      ${row(1, '기간', html`<${Chips} label="기간" items=${PERS} value=${set.per} w=${84} pick=${v => { setPop(null); change({ per: v }); }} />${when}`)}
      ${row(2, '대상 학생', html`<${Chips} label="대상 학생" items=${[['all', '1번부터 끝번호까지 전부'], ['some', '일부 학생 빼기']]} value=${out.length ? 'some' : 'all'} w=${172} pick=${v => { if (v === 'all') { setOut([]); setNote(null); } else openKids(); }} />${outs}`)}
      ${row(3, html`<span title="나이스는 지각과 조퇴 가운데 하나만 받아요. 하나로 입력할 때 교시와 사유는 둘 다 입력해요.">지각과 조퇴가 함께 있는 날</span>`, html`<${Chips} label="지각과 조퇴가 함께 있는 날" items=${BOTH} value=${set.both} w=${184} pick=${v => change({ both: v })} />`)}
      ${row(4, '나이스를 열 브라우저', have.length ? html`<${Chips} label="나이스를 열 브라우저" items=${have.map(b => [b, b])} value=${pick} w=${142} pick=${b => { setWant(b); keep(KEPT, b); setNote(null); }} />`
        : html`<span class="ns-plain ns-amb">${WHY.NO_BROWSER}</span>`)}
      ${row(5, '지난 결과', html`<button type="button" class="att-btn-quiet" onClick=${openPast}>지난 결과 보기</button>`)}
      ${note ? html`<div class=${'na-note na-' + note.tone} role="alert">${note.text}</div>` : null}
      <div class="ns-foot"><p class="ns-sum" role="status" title=${sumTitle}>${sum}</p><button type="button" class="att-btn" disabled=${!can || busy} onClick=${go}>자동 입력</button></div>
    </section>`;

    const bar = (job = st.job || {}) => html`<span class="ns-bar" role="progressbar" aria-valuemin="0" aria-valuenow=${job.done || 0} aria-valuemax=${job.total || 0}><span style=${'width:' + (job.total ? Math.round(100 * job.done / job.total) : 0) + '%'}></span></span><em>${(job.done || 0) + '/' + (job.total || 0) + '일' + (job.at ? ' · ' + longW(job.at) : '')}</em>`;
    // at: below 0 = done, 0 = now, above 0 = to come. o.wait: the teacher's turn (amber); o.more: a button at the row's end.
    const step = (no, name, at, text, o) => html`<div class=${'ns-st ' + (at < 0 ? 'ns-done' : at === 0 ? 'ns-now' + (o && o.wait ? ' ns-wait' : '') : 'ns-todo')}><i aria-hidden="true">${at < 0 ? ICON.ok : at === 0 && !(o && o.wait) ? html`<s></s>` : no}</i><b>${name}</b><span class="ns-tx" title=${at <= 0 && typeof text === 'string' ? text : null}>${at > 0 ? null : text}</span>${at === 0 && o && o.more ? o.more : null}</div>`;
    const runCard = () => {
      const at = { login: 1, read: 2, enter: 3 }[stage], snap = run.snap, where = st.browser || snap.browser;
      return html`<section class="att-card na-card ns-card ns-run" aria-label="나이스에 자동 입력하는 중"><div class="ns-rh"><b>나이스에 자동 입력</b><span title=${snap.head}>${snap.head}</span></div>
        ${step(1, '나이스 로그인', 1 - at, at === 1 ? (run.opened ? where + ' 창에서 인증서로 로그인하고 업무포털에서 나이스를 열어 주세요.' : '나이스 창을 여는 중이에요.') : where + ' 창에 나이스가 열려 있어요',
          at === 1 && run.opened ? { wait: true, more: html`<button type="button" class="att-btn-quiet" disabled=${busy} onClick=${show}>나이스 창 보기</button>` } : null)}
        ${step(2, '나이스와 대조', 2 - at, at === 2 ? bar() : run.read + '일 대조함')}
        ${step(3, snap.close ? '입력하고 마감' : '입력하고 저장', 3 - at, at === 3 ? (job.kind === 'enter' && !run.sending && !run.ready ? bar() : bar({ total: run.sent.length })) : '')}
        <div class="ns-foot"><p class="ns-sum ns-dim" role="status">${at === 1 ? '로그인하면 저절로 다음으로 넘어가요.' : at === 3 && halting ? '입력하던 날의 저장과 확인까지 마치고 멈춰요.' : '나이스 창은 뒤에 두어도 돼요. 창을 닫으면 멈춰요.'}</p>
          <button type="button" class="att-btn-quiet" title=${at === 3 ? '입력하던 날의 저장과 확인까지 마치고 멈춰요.' : null} disabled=${halting} onClick=${halt}>${halting ? '멈추는 중…' : '멈추기'}</button></div></section>`;
    };
    // The result (NEIS-RESULT-POPUP-01, owner 2026-12-18 「자동 입력 버튼 누르고 나서 나오는 결과는 창으로, 팝업 창으로 떠야지」):
    // always a window over the settings; [닫기] goes back to the settings.
    // NEIS-RESULT-TABLE-01: one table with every case; the chips filter it. What went wrong with the run itself is the amber
    // line over it. A 실패 row opens its sheet rows in a small window (fixDlg), so each window has one grid.
    // NEIS-FIX-01: the foot's left says where the NEIS window stands, and the blue button enters the 실패 days again.
    const neisLine = () => {
      const line = rowsOf(run)[atOf(run)] || null, to = d => longW(d) + '로';   // the bracket is read 목요일: 「로」 always
      const link = (text, on) => html`<button type="button" class="att-link nf-see" key=${text} onClick=${on}>${text}</button>`;
      if (run.fit) { const text = run.fit.step === 'tm' ? 'TM에 저장하는 중…' : '나이스 창: ' + (running && job.at ? longW(job.at) + ' ' : '') + '되돌리는 중…'; return html`<span class="ns-fnote nf-at" role="status"><span class="nf-tx" title=${text}>${text}</span></span>`; }
      const see = link('보기', seeNeis), away = (code, day) => (line && line.date !== day ? link(long(line.date) + '로 옮기기', () => setOver({ code, day, line })) : null);
      const s = openErr && st.phase === 'closed' ? { text: '열지 못함', warn: true, tip: WHY[openErr.code] ? why(openErr) : WHY.BROWSER_START, links: [link('열기', seeNeis)] }
        : st.phase === 'closed' ? { text: '닫혀 있음', links: [link('열기', seeNeis)] }
        : st.phase !== 'ready' ? { text: '로그인 필요', warn: true, links: [see] }
        : !nw ? { text: '열려 있음', links: [see] }
        : nw.state === 'moving' ? { text: to(nw.to) + ' 옮기는 중…', links: [] }
        : nw.state === 'at' ? { text: longW(nw.day), links: [see, line && line.date !== nw.day ? link(long(line.date) + '로 옮기기', () => moveTo(line, false, true)) : null] }
        : nw.state === 'unsaved' ? { text: (nw.day ? longW(nw.day) + ' · ' : '') + '고친 내용 있음', warn: true, links: [see, away('UNSAVED', nw.day)] }
        : nw.state === 'elsewhere' ? { text: nw.day ? longW(nw.day) : '열려 있음', links: [see, away('ELSEWHERE', nw.day)] }
        : { text: to(nw.to) + ' 옮기지 못함', warn: true, tip: why(nw.error), links: [see] };
      return html`<span class=${'ns-fnote nf-at' + (s.warn ? ' nf-warn' : '')} role="status"><span class="nf-tx" title=${s.tip || '나이스 창: ' + s.text}>${'나이스 창: ' + s.text}</span>${s.links}</span>`;
    };
    const cell = c => (typeof c === 'string' ? html`<span class="nr-f">${c}</span>` : c.map((l, i) => html`<div key=${i} title=${l.map(x => x[0]).join('')}>${l.map((x, j) => (x[1] ? html`<mark key=${j}>${x[0]}</mark>` : x[0]))}</div>`));
    const table = (rows, at, box) => {
      const see = rows.map((x, i) => [x, i]).filter(([x]) => flt === 'all' || shows(x) === flt), tab = see.some(([, i]) => i === at) ? at : see.length ? see[0][1] : -1;
      const key = (ev, i) => {
        if (ev.target !== ev.currentTarget) return;
        if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); pickLine(i, true); return; }
        const j = see.findIndex(q => q[1] === i) + (ev.key === 'ArrowDown' ? 1 : ev.key === 'ArrowUp' ? -1 : 0);
        if (!/^Arrow(Up|Down)$/.test(ev.key)) return;
        ev.preventDefault();
        if (see[j]) { pickLine(see[j][1], false); focusRow(see[j][1]); }
      };
      let prev = '', shade = true;
      return html`<table class="att-rt nr-t" aria-label="나이스 자동 입력 결과"><colgroup><col class="nr-c0" /><col class="nr-c1" /><col class="nr-c2" /><col class="nr-c3" /><col class="nr-c4" /><col /></colgroup>
        <thead><tr><th scope="col" aria-label="고르기"></th><th scope="col">날짜</th><th scope="col">학생</th><th scope="col">TM</th><th scope="col">나이스 (입력 전)</th><th scope="col">결과</th></tr></thead>
        <tbody>${see.map(([x, i]) => { if (x.date !== prev) shade = !shade; const name = x.n ? x.n + '번 ' + x.name : who(x), k = rowKey(x), no = box[i].why || null, on = !no && sel.has(k); prev = x.date;
          return html`<tr key=${i} data-i=${i} tabindex=${i === tab ? 0 : -1} aria-current=${i === at ? 'true' : null} class=${'nr-' + x.state + (shade ? ' nr-sh' : '') + (i === at || on ? ' nr-on' : '') + (canFix(x) ? ' nr-go' : '')} onClick=${() => pickLine(i, true)} onKeyDown=${ev => key(ev, i)}>
            <td class="nr-ck" onClick=${ev => ev.stopPropagation()}><label title=${no}><input type="checkbox" checked=${on} disabled=${!!no || !!run.fit} aria-label=${p.label(x.date) + ' ' + name + ' 나이스 내용으로 맞추기'} title=${no} onChange=${() => setSel(old => { const next = new Set(old); if (!next.delete(k)) next.add(k); return next; })} /></label></td>
            <td><span class="att-dt">${p.label(x.date)}</span></td><td title=${name}><span class="att-nm">${x.n ? name : '—'}</span></td><td>${cell(x.a)}</td><td>${cell(x.b)}</td>
            <td><span class="nr-rs"><b class=${'att-chip nr-chip nr-k-' + shows(x)}>${chipOf(x)}</b><span title=${x.bad ? x.bad + (x.tip ? ' · ' + x.tip : '') : x.say}>${x.bad || x.say}</span>${x.state === 'no' && !x.bad && p.fix.fixed(x) ? html`<span class="att-chip att-muted">TM에서 고침</span>` : null}</span></td></tr>`; })}</tbody></table>`;
    };
    const doneDlg = () => {
      const made = run.made, rows = rowsOf(run), res = run.none ? { tails: [] } : run.result;
      // A kept log of an earlier version has no table: what it listed is shown as rows, with its facts (or its one sentence)
      // in place of the chips, which would count what it does not know.
      const facts = !run.old ? null : run.none ? ['입력·저장 0건'] : res.facts ? res.facts.concat(made.done ? ['이미 나이스에 있음 ' + made.done + '건'] : [], made.closed ? ['이미 마감 ' + made.closed + '일'] : []) : null;
      // note: why a run for the 실패 days did not come to its own result (stopped, refused, not started).
      const tails = (run.none || res.facts ? res.tails || [] : [res.text]).concat(note ? [note.text] : []);
      const box = rows.map(able), picks = rows.filter((x, i) => box[i].to && sel.has(rowKey(x))).map(rowKey);
      const mended = rows.filter(x => x.state === 'no' && !x.bad && p.fix.fixed(x)).length, days = againDays(run), shut = !run.old && made.closed ? ' · 이미 마감 ' + made.closed + '일' : '';
      return html`<div class="att-dlg-ov" inert=${over || fixAt != null ? true : null} onClick=${ev => { if (ev.target === ev.currentTarget) closeDone(); }}><div class="att-dlg nr-win" role="dialog" aria-modal="true" aria-labelledby="na-done"><h4 id="na-done">나이스 자동 입력 결과</h4>
        <p class="ns-dsub nr-sub" title=${run.snap.span + shut}>${run.snap.span + shut}</p>
        ${facts ? html`<div class="na-facts">${facts.map(f => html`<span class="na-fact" key=${f}>${f}</span>`)}</div>` : null}
        ${tails.length ? html`<div class="na-note na-warn" role="alert">${tails.join(' ')}</div>` : null}
        ${run.old && !mended ? null : html`<div class="nr-bar">${run.old ? null : html`<span class="att-seg" role="group" aria-label="결과 고르기">${CHIPS.map(([k, t]) => { const n = count(rows, k); return html`<button type="button" key=${k} class=${flt === k ? 'att-on' : ''} data-k=${k} aria-pressed=${flt === k ? 'true' : 'false'} disabled=${!n && k !== 'all'} onClick=${() => setFlt(k)}>${t + ' ' + n}</button>`; })}</span>`}
          ${mended ? html`<span class="att-chip att-muted nr-mend">${'TM에서 고침 ' + mended + '건'}</span>` : null}</div>`}
        ${rows.length ? html`<div class="att-sheetwrap nr-box" ref=${tableBox} style=${boxH ? 'flex-basis:' + boxH + 'px' : null}>${table(rows, atOf(run), box)}</div>` : html`<p class="na-foot">출결 0건</p>`}
        <div class="att-ov-foot nf-foot">${neisLine()}${run.fit ? html`<button type="button" class="att-btn-quiet" key="s" disabled=${halting || run.fit.step !== 'neis'} onClick=${fitHalt}>${halting ? '멈추는 중…' : '멈추기'}</button>`
          : html`<button type="button" class="att-btn-quiet" key="x" ref=${focusFirst} onClick=${closeDone}>닫기</button>`}
          ${days.length ? html`<button type="button" class="att-btn-quiet" key="a" ref=${mainBtn} disabled=${busy || !!run.again || !!run.fit} onClick=${() => again(true)}>${days.length === 1 ? long(days[0]) + '만 다시 자동 입력' : '실패한 날만 다시 자동 입력'}</button>` : null}
          <button type="button" class="att-btn" key="k" id="nr-match" disabled=${busy || !!run.again || !!run.fit || !picks.length} onClick=${() => match(true, picks)}>${'나이스 내용으로 맞추기' + (picks.length ? ' ' + picks.length + '건' : '')}</button></div></div></div>`;
    };
    // The sheet's own rows of one 실패 row, to be fixed there. They are saved as in the sheet (on leaving the row).
    // The sheet's line under the rows: what NEIS held, then the result in the table's own words.
    const plain = c => (typeof c === 'string' ? c : c.map(l => l.map(q => q[0]).join('')).join(', '));
    const inNeis = x => (run.old ? x.text : x.code === 'NOT_IN_TM' ? plain(x.b) : '나이스 ' + plain(x.b) + ' · ' + x.say);
    const fixDlg = () => {
      const x = rowsOf(run)[fixAt];
      if (!x) return null;
      return html`<div class="att-dlg-ov" onClick=${ev => { if (ev.target === ev.currentTarget) closeFix(); }}><div class="att-dlg ns-wide nr-fixw" role="dialog" aria-modal="true" aria-labelledby="nr-fix" onScroll=${p.fix.scroll}><h4 id="nr-fix"><span>${p.label(x.date) + ' ' + who(x)}</span>${p.fix.fixed(x) ? html`<span class="att-chip att-muted">TM에서 고침</span>` : null}</h4>
        ${p.fix.sheet({ lines: [Object.assign({}, x, { text: inNeis(x) })], on: 0, pick: () => {}, height: fixH(x), entered: () => focusClose() })}
        <div class="att-ov-foot"><button type="button" class="att-btn" id="nr-fix-x" ref=${focusFirst} onClick=${closeFix}>닫기</button></div></div></div>`;
    };
    const focusClose = () => setTimeout(() => { const b = document.getElementById('nr-fix-x'); if (b) b.focus(); }, 30);
    // NEIS-FIX-01: NEIS is not moved away from edits that are not saved, or from a day TM has not read, without the
    // teacher's word. [취소] has the first focus; Esc and the dark part cancel.
    const overDlg = () => {
      const go = () => { const o = over; setOver(null); if (o.fit) match(false, o.fit); else if (o.again) again(false); else moveTo(o.line, true); };
      return html`<div class="att-dlg-ov" onClick=${ev => { if (ev.target === ev.currentTarget) setOver(null); }}><div class="att-dlg" role="dialog" aria-modal="true" aria-labelledby="nf-over"><h4 id="nf-over">${over.code === 'ELSEWHERE' && over.day ? '나이스에 ' + longW(over.day) + '이 열려 있어요' : '나이스에 고친 내용이 있어요'}</h4>
        <p class="ns-dsub">${over.code === 'ELSEWHERE' ? '저장하지 않은 내용이 있으면 사라져요.' : '저장하지 않았으면 사라져요.'}</p>
        <div class="att-ov-foot"><button type="button" class="att-btn-quiet" ref=${focusFirst} onClick=${() => setOver(null)}>취소</button><button type="button" class="att-btn" onClick=${go}>${over.fit ? '나이스 내용으로 맞추기' : over.again ? '다시 자동 입력' : long(over.line.date) + '로 옮기기'}</button></div></div></div>`;
    };
    // A job this screen did not start (the window was opened again while one ran): it is shown, and can be stopped.
    const otherCard = () => html`<section class="att-card na-card ns-card ns-run" aria-label="나이스 작업 중"><div class="ns-rh"><b>${job.kind === 'read' ? '나이스와 대조하는 중이에요' : job.kind === 'restore' ? '나이스를 되돌리는 중이에요' : '나이스에 입력하는 중이에요'}</b><span>앞에서 시작한 작업이에요.</span></div>
      ${step(1, job.kind === 'read' ? '나이스와 대조' : job.kind === 'restore' ? '되돌리고 저장' : '입력하고 저장', 0, bar(), null)}
      <div class="ns-foot"><p class="ns-sum ns-dim" role="status">끝나면 이 화면이 설정으로 돌아가요. 결과는 나이스 창에서 확인해 주세요.</p><button type="button" class="att-btn-quiet" disabled=${halting} onClick=${halt}>${halting ? '멈추는 중…' : '멈추기'}</button></div></section>`;
    useEffect(() => { if (!run && !running) setHalting(false); }, [running, !!run]);

    const STATE = { compared: '대조만 함', open: '끝을 모름', entered: '입력함', stopped: '중간에 멈춤' };
    const pastDlg = !past ? null : html`<div class="att-dlg-ov" onClick=${ev => { if (ev.target === ev.currentTarget) setPast(null); }}><div class="att-dlg ns-wide" role="dialog" aria-modal="true" aria-labelledby="ns-past-h"><h4 id="ns-past-h">지난 결과</h4>
      ${past.failed ? html`<div class="na-note na-warn" role="alert">지난 결과를 읽지 못했어요.</div>` : null}
      ${!past.list && !past.failed ? html`<p class="ns-dsub">읽는 중…</p>` : past.list && !past.list.length ? html`<p class="ns-dsub">아직 저장된 결과가 없어요.</p>` : null}
      ${past.list && past.list.length ? html`<div class="ns-bad ns-bad-done">${past.list.map(c => html`<button type="button" class="ns-b ns-past" key=${c.id} disabled=${!!c.broken} onClick=${() => showPast(c.id)}><span>${c.id.slice(4, 6) + '/' + c.id.slice(6, 8) + ' ' + c.id.slice(9, 11) + ':' + c.id.slice(11, 13)}</span><b>${c.broken ? '읽을 수 없음' : STATE[c.state] || ''}</b><span title=${c.span || ''}>${c.span || ''}</span><span class=${c.need || c.only || c.lines ? 'na-warn' : ''}>${c.broken ? '' : c.need != null ? '실패 ' + c.need + '건' + (c.only ? ' · 나이스에만 ' + c.only + '건' : '') : c.lines ? '맞지 않는 출결 ' + c.lines + '건' : '맞지 않는 출결 없음'}</span></button>`)}</div>` : null}
      <div class="att-ov-foot"><button type="button" class="att-btn" ref=${focusFirst} onClick=${() => setPast(null)}>닫기</button></div></div></div>`;
    return html`${run && stage !== 'done' ? runCard() : running && !run ? otherCard() : settings()}${kidsDlg}${pastDlg}${stage === 'done' ? doneDlg() : null}${stage === 'done' && fixAt != null ? fixDlg() : null}${stage === 'done' && over ? overDlg() : null}`;
  }
  window.TMNeisAuto = Screen;
})();
