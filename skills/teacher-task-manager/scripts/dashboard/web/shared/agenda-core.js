/* AGENDA-CORE-01 (owner 2026-12-22, docs/tm6/DECISIONS.ko.md 「2차 시안 답」): what 「오늘 일정」, 「마감」, 「주간 일정」 and the Home
   bar 「일정 · 할 일」 hold, worked out from three things the screens already have: the teacher's 하루 일과 (the account
   settings' profile), the timetable grid, and the answer of POST /v1/data/agenda/read.
   Pure reckoning: no screen state, no request, nothing stored, no word of the screen. Days and clocks are Korean time.

   - Period times follow parse_settings.py (_build_period_times): the first period starts at 1교시시작, the fifth at
     점심종료시간, every other one ten minutes after the one before; a lesson is 40, 45 or 50 minutes by 학교급.
   - A free period has no row: no work is placed into it (owner 「공강시간에 내 업무 밀어 넣는거는 안하기로 했어」).
   - 조회 and 종례 are rows of a 담임 only.
   - A 제출 마감 is one point in time: the end of its calendar event (google-targets.js eventBody).
   - A calendar that could not be read makes the answer `partial`; it is never taken for a calendar without events (C6).

   Loaded by the PC's Home and its 「일정 · 할 일」 window, and by the phone page (scripts/sync_phone_shared.py COPIES). */
(function (root) {
  'use strict';
  const KST = 9 * 3600000, DAY_MS = 86400000;
  const WEEKDAYS = ['월', '화', '수', '목', '금'];
  const LESSON_MINUTES = { '초': 40, '중': 45, '고': 50 };
  const BREAK_MINUTES = 10, HOMEROOM_MINUTES = 10;
  const ROLES = ['담임', '부장', '계원', '그 외'];
  // Rows that start at the same minute stand in this order.
  const ORDER = ['work-start', 'homeroom', 'class', 'duty', 'post', 'booking', 'lunch', 'event', 'deadline', 'closing', 'work-end'];

  const pad = n => String(n).padStart(2, '0');
  const minutesOf = text => {
    const m = /^\s*(\d{1,2}):(\d{2})\s*$/.exec(text == null ? '' : String(text));
    return m && +m[1] < 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : null;
  };
  const clock = minutes => pad(Math.floor(minutes / 60)) + ':' + pad(minutes % 60);
  const dayOf = ms => new Date(ms + KST).toISOString().slice(0, 10);
  const minuteOf = ms => { const d = new Date(ms + KST); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
  const startOf = day => Date.parse(day + 'T00:00:00+09:00');
  const addDays = (day, n) => dayOf(startOf(day) + n * DAY_MS);
  const dayNumber = day => new Date(startOf(day) + KST).getUTCDay();   // 0 일 … 6 토
  // 1 (월) … 5 (금); 0 on a Saturday or a Sunday.
  const weekdayOf = day => { const n = dayNumber(day); return n >= 1 && n <= 5 ? n : 0; };
  // The Monday of the week a day shows: on a Saturday or a Sunday the coming week (TT-WINDOW-01 defaultWeek).
  const mondayOf = day => { const n = dayNumber(day); return addDays(day, n === 0 ? 1 : n === 6 ? 2 : 1 - n); };

  // app.js profileRole: a profile from before the choice of four has 담임여부 only.
  function roleOf(profile) {
    const p = profile || {};
    if (ROLES.includes(p['역할'])) return p['역할'];
    return p['담임여부'] === '예' ? '담임' : p['담임여부'] === '아니오' ? '계원' : '';
  }

  // The fixed times of one weekday. `known` is false when the 하루 일과 does not give the periods (a field empty or not
  // a time): the screens then show the events alone and say nothing about lessons.
  function dayPlan(profile, weekday) {
    const p = profile || {};
    const plan = { weekday, workStart: minutesOf(p['출근시간']), workEnd: minutesOf(p['퇴근시간']), periods: [],
      homeroom: null, lunch: null, closing: null, known: false };
    if (!weekday) { plan.known = true; return plan; }
    const lesson = LESSON_MINUTES[String(p['학교급'] || '').trim()];
    const first = minutesOf(p['1교시시작']), fifth = minutesOf(p['점심종료시간'] || p['5교시시작']);
    const last = Number(p[WEEKDAYS[weekday - 1] + '요일마지막교시']);
    if (!lesson || first === null || !Number.isInteger(last) || last < 1 || last > 7 || (last >= 5 && fifth === null)) return plan;
    for (let n = 1; n <= last; n++) {
      const start = n === 1 ? first : n === 5 ? fifth : plan.periods[n - 2].end + BREAK_MINUTES;
      plan.periods.push({ n, start, end: start + lesson });
    }
    if (last >= 4 && fifth !== null && fifth > plan.periods[3].end) plan.lunch = { start: plan.periods[3].end, end: fifth };
    if (roleOf(p) === '담임') {
      const assembly = minutesOf(p['조회시작']), end = plan.periods[last - 1].end;
      if (assembly !== null) plan.homeroom = { start: assembly, end: assembly + HOMEROOM_MINUTES };
      plan.closing = { start: end, end: end + HOMEROOM_MINUTES };
    }
    plan.known = true;
    return plan;
  }

  // The grid is seven rows [교시, 월, 화, 수, 목, 금] (engine.read_timetable_grid).
  function cellOf(grid, period, weekday) {
    const row = (Array.isArray(grid) ? grid : []).find(r => Array.isArray(r) && String(r[0]).trim() === String(period));
    return row ? String(row[weekday] == null ? '' : row[weekday]).trim() : '';
  }

  // LAB-TO-V6-01 (the lab's lessonLabel, scripts/tm5-lessons.js): a cell of the grid is free text. Only a class label
  // that cannot be read another way (「2-1」, 「2학년 1반」) at its start or end is taken out as `sub`; everything else
  // (a room number, two classes at once) stays in the title. A cell that is only a class label reads 「수업」.
  const CLASS_LABEL = '(\\d{1,2}-\\d{1,2}|\\d{1,2}학년\\s*\\d{1,2}반)';
  const LABEL_FIRST = new RegExp('^' + CLASS_LABEL + '(?:\\s+(.+))?$', 's'), LABEL_LAST = new RegExp('^(.+?)\\s+' + CLASS_LABEL + '$', 's');
  function lessonLabel(text) {
    const cell = String(text == null ? '' : text).trim(), first = LABEL_FIRST.exec(cell);
    // Two classes at once (「1-2 1-3 체육」) are not one label: the cell stays whole.
    const more = rest => LABEL_FIRST.test(rest) || LABEL_LAST.test(rest);
    if (first) return first[2] && more(first[2]) ? { title: cell, sub: '' } : { title: first[2] || '수업', sub: first[1] };
    const last = LABEL_LAST.exec(cell);
    return last && !more(last[1]) ? { title: last[1], sub: last[2] } : { title: cell, sub: '' };
  }

  // Every event of the calendars that were read. `calendars` not an array: nothing was read at all.
  function eventsOf(calendars) {
    const events = [];
    let partial = !Array.isArray(calendars);
    (Array.isArray(calendars) ? calendars : []).forEach(cal => {
      if (!cal || cal.state !== 'ready') { partial = true; return; }
      (cal.events || []).forEach(e => events.push(Object.assign({}, e, { calendarId: cal.id, role: cal.role })));
    });
    return { events, partial };
  }

  // AGENDA-SCHOOL-01 (owner 2026-12-22, answer 2가): the rows of one day from the school's published timetable, as the
  // agenda read answers them (`school`: { live, term, lessons, duties, bookings, days, collects }, clocks 'HH:MM').
  // null when the school has no published timetable for this account, or the day lies outside its term: the grid of
  // 기본 설정 「시간표」 then stands, as before. Each row carries `school`, the screen of 「수업 시간표 관리」 it opens.
  const klassOf = row => (Array.isArray(row.groups) ? row.groups : []).map(g => row.grade + '-' + g).join(' · ');
  function schoolDay(school, day) {
    if (!school || school.live !== true || !school.term || day < school.term.start || day > school.term.end) return null;
    const on = rows => (Array.isArray(rows) ? rows : []).filter(r => r && r.day === day);
    const span = r => ({ start: minutesOf(r.start), end: minutesOf(r.end) });
    const timed = rows => rows.filter(r => r.start !== null && r.end !== null);
    return {
      classes: timed(on(school.lessons).map(l => Object.assign(span(l), { n: l.period, id: l.id, title: [klassOf(l), l.subject].filter(Boolean).join(' '), sub: '', changed: l.changed === true }))),
      extra: timed(on(school.bookings).map(b => Object.assign(span(b), { kind: 'booking', id: b.id, period: b.period, title: b.room || '' }))),
      // cover-20 (step 3 part 6): the changed lessons of my homeroom class stand on top of their day (`school.homeroom`).
      top: on(school.homeroom).map(h => ({ kind: 'homeClass', id: 'home-' + h.id, calendarId: '', role: 'school', title: h.title, from: day, to: day, school: 'mine' }))
    };
  }
  // 자료집계 (`school.collects`, work/requests.js): the open requests I have not answered, [{ id, kind, title, until | null }], also
  // without a published timetable. One whose date is this day stands on top of the day. A 연수 서명 is one of them: `school`, the
  // page of 학교 업무 it opens, is 'sign' instead of 'collect'.
  const asksOf = school => (school && Array.isArray(school.collects) ? school.collects : []).filter(c => c && c.id);
  const pageOf = c => (c.kind === 'sign' ? 'sign' : 'collect');
  const collectTop = (school, day) => asksOf(school).filter(c => c.until === day)
    .map(c => ({ kind: 'collect', id: 'collect-' + c.id, ask: c.id, calendarId: '', role: 'school', title: c.title, from: day, to: day, school: pageOf(c) }));
  // 학사일정 (owner 2026-12-25): the school's events of a day (`school.days`: NEIS and the app's, each name once a day),
  // also where the school has no published timetable. An event of several days has one id on all of them, so the
  // week shows it as one bar. `cal` says the row is of the screen 「학사일정」 of this window; a row of a server from
  // before it has no id and opens 수업 시간표 관리 as it did. A name the teacher's own 휴일·학사일정 holds on that day
  // (`taken`) is left out.
  function calendarTop(school, day, taken) {
    const said = new Set(taken ? [taken] : []), out = [];
    (school && Array.isArray(school.days) ? school.days : []).forEach((a, i) => {
      if (!a || a.day !== day || said.has(a.title)) return;
      said.add(a.title);
      out.push(Object.assign({ kind: 'schoolDay', id: a.id ? 'cal-' + a.id : 'school-day-' + day + '-' + i, calendarId: '', role: 'school', title: a.title,
        grade: a.grade || 0, from: a.from || day, to: a.to || day }, a.id ? { cal: true } : { school: 'data' }));
    });
    return out;
  }

  // 급식 지도 · 아침맞이 … (`school.posts`, work/duty.js): the own dates of a day, also without a published timetable. One whose
  // time was not set yet has no place among the timed rows and stands on top.
  function postsOf(school, day) {
    return (school && Array.isArray(school.posts) ? school.posts : []).filter(r => r && r.day === day).map(r => ({ id: r.id, title: r.title, duty: r.kind,
      sub: [r.place, (r.by || []).length ? '담당 ' + r.by.join(', ') : ''].filter(Boolean).join(' · '), start: minutesOf(r.start), end: minutesOf(r.end), school: 'post' }));
  }

  // 시험 감독 (`school.duties`, exam/link.js): the own supervision of the uploaded dates, also without a published timetable.
  function dutiesOf(school, day) {
    return (school && Array.isArray(school.duties) ? school.duties : []).filter(d => d && d.day === day).map(d => {
      const klass = klassOf(d), where = [klass || d.place, d.room].filter((t, i, all) => t && all.indexOf(t) === i).join(' ');
      return { id: d.id, day, period: d.period, title: [where, d.subject].filter(Boolean).join(' '), sub: '', chief: !d.index, exam: d.name || '', where, start: minutesOf(d.start), end: minutesOf(d.end), school: 'duty' };
    });
  }

  // One day: `top` is the all-day and many-day events (학사일정 first), `rows` everything with a time, in time order.
  //   input.school   the agenda read's `school` (AGENDA-SCHOOL-01): on a day of its term the lessons come from the
  //                  published timetable in place of the grid, with 내 교실 예약 and 학교 일정. null (it could not be read) makes the day `partial` (C6).
  //   input.classes  the day's lessons given by the caller, in place of the grid:
  //                  [{ n, start, end, title, sub, changed }] (minutes of the day)
  //   input.extra    rows from elsewhere: [{ kind, start, end, title, sub }]
  //   input.holidays the days that are no school days, [{ date, name, type, from, to }] (AGENDA-HOLIDAY-01). A period
  //                  (방학, HOLIDAY-PERIOD-01) comes day by day with its first and last day, and is one row and one bar. On such a day the day's
  //                  own plan (출근, 조회, the grid's lessons, 점심, 종례, 퇴근) is left out and the day's name stands on
  //                  top. Not an array (the list was not read): every day is taken as a school day.
  // With `nowMs` each row says whether it is over (`past`) or going on (`current`).
  function dayRows(input, day, nowMs) {
    const weekday = weekdayOf(day), plan = dayPlan(input.profile, weekday), read = eventsOf(input.calendars);
    const from = startOf(day), to = from + DAY_MS, rows = [], top = [];
    const put = (kind, start, end, more) => rows.push(Object.assign({ kind, start, end }, more));
    const off = (Array.isArray(input.holidays) && weekday && input.holidays.find(h => h && h.date === day)) || null;
    if (!off && weekday && plan.workStart !== null) put('work-start', plan.workStart, plan.workStart);
    if (!off && plan.homeroom) put('homeroom', plan.homeroom.start, plan.homeroom.end);
    const sch = schoolDay(input.school, day);
    const lessons = sch ? sch.classes : Array.isArray(input.classes) ? input.classes
      : off ? [] : plan.periods.map(p => Object.assign({ cell: cellOf(input.grid, p.n, weekday) }, p)).filter(p => p.cell)
        .map(p => Object.assign(p, lessonLabel(p.cell)));
    lessons.forEach(c => put('class', c.start, c.end, Object.assign({ period: c.n, title: c.title, sub: c.sub || '', changed: Boolean(c.changed) }, sch ? { school: 'mine' } : null)));
    if (sch) sch.extra.forEach(x => put(x.kind, x.start, x.end, { id: x.id, period: x.period, title: x.title, sub: '', school: 'room' }));
    const posts = postsOf(input.school, day), noTime = r => r.start === null || r.end === null;
    posts.filter(r => !noTime(r)).forEach(r => put('post', r.start, r.end, r));
    dutiesOf(input.school, day).filter(r => !noTime(r)).forEach(r => put('duty', r.start, r.end, r));
    if (!off && plan.lunch) put('lunch', plan.lunch.start, plan.lunch.end);
    if (!off && plan.closing) put('closing', plan.closing.start, plan.closing.end);
    if (!off && weekday && plan.workEnd !== null) put('work-end', plan.workEnd, plan.workEnd);
    (Array.isArray(input.extra) ? input.extra : []).forEach(x => put(x.kind || 'event', x.start, x.end, { title: x.title, sub: x.sub || '' }));
    read.events.forEach(e => {
      const head = { id: e.id, calendarId: e.calendarId, role: e.role, title: e.title };
      if (e.allDay) {
        // Google's end day of an all-day event is the day after its last day.
        if (e.start <= day && day < e.end) top.push(Object.assign({ kind: 'allDay', from: e.start, to: addDays(e.end, -1) }, head));
        return;
      }
      const s = Date.parse(e.start), f = Date.parse(e.end);
      if (!Number.isFinite(s) || !Number.isFinite(f)) return;
      if (e.kind === 'deadline') {
        if (f >= from && f < to) put('deadline', minuteOf(f), minuteOf(f), Object.assign({ done: Boolean(e.done) }, head));
        return;
      }
      if (f <= from || s >= to) return;
      // The grey words after the title: the place, else the first line of the 세부 내용 (EVENT-NOTES-01).
      // startsBefore · endsAfter: the event began on an earlier day or goes on past midnight, so 00:00 and 24:00 are
      // not its own times and the screens say 「계속」 there (LAB-TO-V6-01, the lab's 「계속」).
      put('event', s < from ? 0 : minuteOf(s), f >= to ? 1440 : minuteOf(f), Object.assign({ sub: e.location || String(e.notes || '').split('\n')[0].trim(),
        startsBefore: s < from, endsAfter: f >= to }, head));
    });
    rows.sort((a, b) => a.start - b.start || ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || a.end - b.end);
    top.sort((a, b) => (a.role === 'school' ? 0 : 1) - (b.role === 'school' ? 0 : 1) || (a.from < b.from ? -1 : a.from > b.from ? 1 : 0));
    calendarTop(input.school, day, off ? off.name : '').forEach(t => top.push(t));
    posts.filter(noTime).forEach(r => top.push(Object.assign({}, r, { kind: 'post', calendarId: '', role: 'school', from: day, to: day })));
    if (sch) sch.top.forEach(t => top.push(t));
    collectTop(input.school, day).forEach(t => top.push(t));
    if (off) top.unshift({ kind: 'holiday', id: 'holiday-' + (off.from || day), calendarId: '', role: 'school', title: off.name || '', type: off.type || '',
      from: off.from || day, to: off.to || day });
    let nowAt = null;
    if (Number.isFinite(nowMs)) {
      const today = dayOf(nowMs);
      nowAt = day === today ? minuteOf(nowMs) : null;
      rows.forEach(r => {
        if (day !== today) { r.past = day < today; r.current = false; return; }
        r.past = r.end > r.start ? r.end <= nowAt : r.start < nowAt;
        r.current = r.end > r.start && r.start <= nowAt && nowAt < r.end;
      });
    }
    return { day, weekday, nowAt, known: plan.known, partial: read.partial || input.school === null, holiday: Boolean(off), top, rows };
  }

  // 「오늘 일정」: input { profile, grid, calendars, now, classes?, extra? }.
  const today = input => dayRows(input, dayOf(input.now), input.now);

  // 「마감」: every 제출 마감 of the read range that is not ticked off, the oldest first (so: 지남, 오늘, D-1 …), and the
  // ticked ones apart. `left` is the days from today to the due day (0 today), `late` that its time is over.
  function deadlines(input) {
    const read = eventsOf(input.calendars), day = dayOf(input.now), open = [], done = [];
    read.events.forEach(e => {
      if (e.kind !== 'deadline' || e.allDay) return;
      const due = Date.parse(e.end);
      if (!Number.isFinite(due)) return;
      const dueDay = dayOf(due);
      (e.done ? done : open).push({ id: e.id, calendarId: e.calendarId, title: e.title, due, day: dueDay, at: minuteOf(due),
        left: Math.round((startOf(dueDay) - startOf(day)) / DAY_MS), late: due < input.now });
    });
    open.sort((a, b) => a.due - b.due);
    done.sort((a, b) => b.due - a.due);
    // The 자료집계 I have not answered, by their date; one without a date (`day` '') is last. They are answered in 학교 업무.
    // A date closes nothing (collection-10): `late` from the day after it until the answer or [마감].
    const collects = asksOf(input.school).map(c => {
      const due = typeof c.until === 'string' ? c.until : '', left = due ? Math.round((startOf(due) - startOf(day)) / DAY_MS) : null;
      return { id: 'collect-' + c.id, ask: c.id, title: c.title, day: due, left, late: left !== null && left < 0, school: pageOf(c) };
    }).sort((a, b) => (a.day || '~').localeCompare(b.day || '~'));
    // `list`: both together as the card shows them, the oldest day first (지남, 오늘, D-1 …), 기간 제한 없음 last.
    const list = open.concat(collects).map((row, i) => ({ row, i, key: row.day || '~' })).sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : a.i - b.i)).map(x => x.row);
    return { open, done, collects, list, partial: read.partial || input.school === null };
  }

  // The Home bar (owner 「오늘일정만 나오게해. 오늘 일정, 오늘까지 마감. 딱 두가지만.」): today's 학사일정, then what is still to
  // come today in time order: lessons, 일정 with a time, and the 제출 마감 due today. What is over is left out.
  function chips(input) {
    const t = today(input), out = [];
    // mark (AGENDA-SCHOOL-01): 'schoolDay' · 'collect' · 'sign' on top, 'duty' · 'booking' among the timed chips; the bar adds the word.
    t.top.forEach(a => out.push(Object.assign({ kind: a.kind === 'holiday' ? 'holiday' : 'allDay', school: a.role === 'school', title: a.title, type: a.type || '' },
      a.kind === 'schoolDay' || a.kind === 'collect' || a.kind === 'homeClass' ? { mark: a.kind === 'collect' ? a.school : a.kind } : null)));
    t.rows.forEach(r => {
      if (r.past) return;
      if (r.kind === 'class') out.push({ kind: 'class', period: r.period, at: r.start, title: r.sub ? r.title + ' ' + r.sub : r.title, current: r.current, changed: r.changed });
      else if (r.kind === 'duty' || r.kind === 'booking') out.push({ kind: 'event', mark: r.kind, at: r.start, title: r.title, current: r.current });
      else if (r.kind === 'event' || r.kind === 'post') out.push({ kind: 'event', at: r.start, title: r.title, current: r.current });
      else if (r.kind === 'deadline' && !r.done) out.push({ kind: 'deadline', at: r.start, title: r.title });
    });
    return { chips: out, known: t.known, partial: t.partial };
  }

  // 「주간 일정」: Monday to Friday of the week `input.day` (or today) shows.
  function week(input) {
    const monday = mondayOf(input.day || dayOf(input.now));
    return { monday, days: [0, 1, 2, 3, 4].map(n => dayRows(input, addDays(monday, n), input.now)) };
  }

  root.TMAgenda = { minutesOf, clock, dayOf, addDays, weekdayOf, mondayOf, roleOf, dayPlan, lessonLabel, today, deadlines, chips, week };
})(typeof window !== 'undefined' ? window : globalThis);
