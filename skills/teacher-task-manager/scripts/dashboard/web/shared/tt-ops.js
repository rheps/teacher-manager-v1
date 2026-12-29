/* 수업 시간표 관리 (TT-REBUILD-01): the group 「일과 운영」 — 주간 시간표 · 요청 처리 · 수업 시수 · 작업 기록.
   Design 5.2. The pages are for a teacher with a timetable role (plan, publish, cover, approve); the server sends the
   lessons only to them, already narrowed to the grades of the grant.
   바로 업로드 (step 3 part 1; exchange-05, week-07): a change is saved and uploaded by the same command, so there is one
   timetable on these pages, no page 「공개」 and no reason that has to be given (week-10). What an earlier version left
   between its two lists waits in 주간 시간표 as 「아직 올리지 않은 변경 n건」 with [업로드].
   A control that cannot be used stays, with its reason in words. The page object `p` is described in tt-mine.js. */
(function () {
  'use strict';
  const TT = window.TMTT = window.TMTT || {};
  const { useState, useEffect, useLayoutEffect, useRef } = window.preactHooks;
  // TABLE-SORT-01 (owner 2026-12-17): a press on a column name orders a list (tm-wire.js TMWire.sort).
  const TS = window.TMWire.sort;
  const heads = (cols, sort, set, labels) => labels.map(([k, label, cls]) => window.preact.h(TS.Head, { key: k, sort, k, label, cols, set, cls }));
  const X = TT.Text, C = TT.Core, P = TT.Parts, M = TT.Mine;
  const { html, Btn, Chip, Card, Empty, Sub, Why, KV, BA, WeekHead, Grid, Row, More, Pages, Popup, classLabel, classLong, whenOf, slotOf } = P;
  const O = X.ops, D = X.desk, PB = X.pub, H = X.hours, L = X.log, SW = X.swap, CV = X.cover;

  const names = l => C.team(l).map(a => a.teacherName).filter(Boolean).join(' · ');
  const classKeyOf = l => C.groupsOf(l).map(g => l.grade + '-' + g);
  const byClassKey = (a, b) => { const [x, y] = [a.split('-').map(Number), b.split('-').map(Number)]; return x[0] - y[0] || x[1] - y[1]; };
  const classText = key => { const [g, n] = key.split('-').map(Number); return X.classOf(g, n); };
  const rowsOf = v => v.canPlan || v.canPublish ? v.draft || [] : v.published || [];
  const input = (value, set, more = {}) => html`<input class="tt-input" value=${value} onInput=${e => set(e.currentTarget.value)} ...${more} />`;
  const field = (label, control) => html`<label class="tt-field"><span>${label}</span>${control}</label>`;
  const openRequest = (v, id) => (v.requests || []).find(r => C.going(r) && C.lessonsOf(r).some(l => l.id === id)) || null;
  // The words for what stands in the way of a lesson at a slot.
  function clashWords(list) {
    const seen = new Set(), out = [];
    for (const c of list) {
      const what = classLabel(c.lesson) + ' ' + c.lesson.subject;
      const text = c.kind === 'teacher' ? O.clashTeacher(c.name, what) : c.kind === 'class' ? O.clashClass(classLong(c.lesson), c.lesson.subject) : O.clashRoom(c.lesson.room, what);
      if (!seen.has(text)) { seen.add(text); out.push(text); }
    }
    return out;
  }
  // 「확인해 주세요」: what the server warned of before a change it can still make (이동금지 · 배정금지 of the week, the
  // rules of a lesson at [바로 교환]). `again` sends the same change once more with `force`.
  function Warn({ warn, close, off }) {
    return html`<${Popup} title=${warn.title} onClose=${close}
      foot=${warn.again ? html`<${Btn} data-autofocus onClick=${close}>${X.cancel}<//><${Btn} primary disabled=${off} onClick=${() => { close(); warn.again(); }}>${warn.force}<//>`
        : html`<${Btn} primary data-autofocus onClick=${close}>${X.close}<//>`}>
      ${warn.lines.map(t => html`<p class="tt-say">${t}</p>`)}<//>`;
  }
  const warnLines = (rows, detail) => (detail?.warnings || []).map(w => { const l = rows.find(x => x.id === w.lesson); return [l ? slotOf(l) + ' ' + l.subject : '', M.whyText(w.code)].filter(Boolean).join(' · '); });
  // The possible exchanges of one lesson for the one who handles the timetable, and the two things done with them:
  // [바로 교환] (exchange-17) and, for a request that came without a partner, 「선생님에게 알리기」 (exchange-01).
  function Direct({ p, lessonId, request, rows, done, stop }) {
    const [found, seek] = M.useFinder(p, { direct: true, ...(request ? { request: request.id } : {}) });
    const [ticks, setTicks] = useState([]);
    const [tag, setTag] = useState('');
    const [memo, setMemo] = useState('');
    const [warn, setWarn] = useState(null);
    useEffect(() => { seek(lessonId); }, [lessonId]);
    const list = found?.list || [], keys = ticks.map(o => o.key);
    const flip = o => setTicks(keys.includes(o.key) ? ticks.filter(x => x.key !== o.key) : [...ticks, o]);
    const refused = d => {
      if (['lost', 'gone', 'signin'].includes(d.error)) return;
      setWarn({ title: SW.refusedTitle, lines: [d.detail?.why ? M.whyText(d.detail.why) : p.words(d.error)] });
      setTicks([]); seek(lessonId, null, found?.deep);
    };
    const now = async force => {
      if (ticks.length !== 1) { p.say(SW.nowPick); return; }
      const d = await p.write('swapNow', { moves: ticks[0].moves, ...(request ? { request: request.id } : M.noteBody(tag, memo)), ...(force ? { force: true } : {}) });
      if (d.ok) { p.say(SW.nowDone); done(); }
      else if (d.error === 'marked') setWarn({ title: SW.warnTitle, lines: warnLines(rows, d.detail), force: SW.force, again: () => now(true) });
      else refused(d);
    };
    const tell = async () => {
      if (!ticks.length || ticks.length > 5) { p.say(SW.tellPick); return; }
      const d = await p.write('offer', { id: request.id, options: ticks.map(o => ({ moves: o.moves })) });
      if (d.ok) { p.say(SW.told); done(); } else refused(d);
    };
    return html`<div class="tt-optbox" aria-busy=${found?.busy ? 'true' : 'false'}>
        ${found?.error ? html`<${Why} tone="warn">${found.error}<//>`
          : !found || (found.busy && !found.list) ? html`<p class="tt-sub" role="status">${SW.finding}</p>`
          : list.length ? html`<${M.Options} list=${list} ticks=${keys} flip=${flip} off=${p.off} />` : html`<p class="tt-sub">${SW.none}</p>`}
      </div>
      ${request ? null : html`<${M.Note} tag=${tag} setTag=${setTag} memo=${memo} setMemo=${setMemo} />`}
      <div class="tt-acts">
        <${Btn} primary disabled=${p.off || ticks.length !== 1} onClick=${() => now(false)}>${SW.direct}<//>
        ${request ? html`<${Btn} disabled=${p.off || !ticks.length || ticks.length > 5} onClick=${tell}>${SW.tell}<//>` : null}
        <${Btn} disabled=${p.off || !found || !found.more} onClick=${() => seek(lessonId, null, true)}>${SW.more}<//>
        ${stop ? html`<${Btn} onClick=${stop}>${X.cancel}<//>` : null}
      </div>
      ${warn ? html`<${Warn} warn=${warn} off=${p.off} close=${() => setWarn(null)} />` : null}`;
  }
  const lessonCell = (l, mode, home) => (mode === 'teacher' ? [classLabel(l), C.awayRoom(home, l)] : mode === 'room' ? [classLabel(l), names(l)] : [names(l), C.awayRoom(home, l)]).filter(Boolean).join(' · ');

  /* ---------- 주간 시간표 ---------- */
  function Week({ p }) {
    const { v, week, now } = p;
    const [mode, setMode] = useState('class');
    const [which, setWhich] = useState('');
    const [pick, setPick] = useState(null);           // { id } a lesson, { day, period } an empty cell
    const [form, setForm] = useState('');             // '' | 'edit' | 'add' | 'remove' | 'swap'
    const [pop, setPop] = useState(null);             // 「특별보강 배정하기」: { lesson } or { lesson, entry } (a line of a list)
    const [rs, setRs] = useState(null);               // 「원래 기초시간표 복원하기」: { scope, day, period, busy, done, error }
    const [f, setF] = useState({});
    const set = (k, val) => setF(old => ({ ...old, [k]: val }));
    const [up, setUp] = useState(null);               // the popup of [업로드]: { busy, done, error }
    const [warn, setWarn] = useState(null);           // a warning of the server before a change: { title, lines, force, again }
    const [team, setTeam] = useState(null);           // 복수교사 배정하기 · 동일교시 합반배정: { kind, lesson }
    const loadPv = usePreview(p), loadInput = useRef(null);   // 불러오기: the file is read first, then the popup
    const editor = v.canPlan || v.canPublish;
    const work = rowsOf(v);
    const diff = C.draftDiff(v), changed = new Map(diff.map(d => [d.id, d]));
    const ghosts = diff.filter(d => !d.after).map(d => ({ ...d.before, ghost: true }));
    const all = [...work, ...ghosts];
    const staff = v.staff || [], home = C.homeRooms(all);
    // Another page asked for a lesson: show its class and week, and choose it.
    useEffect(() => {
      const id = p.arg?.lesson, l = id && all.find(x => x.id === id);
      if (!l) return;
      setMode('class'); setWhich(classKeyOf(l)[0]); setPick({ id }); setForm('');
      if (l.day < week || l.day > C.add(week, 4)) p.move(C.monday(l.day));
    }, [p.arg]);
    if (!v.term) return html`<${M.Nothing} p=${p} />`;

    const options = mode === 'class' ? [...new Set(all.flatMap(classKeyOf))].sort(byClassKey).map(k => [k, classText(k)])
      : mode === 'teacher' ? staff.filter(t => all.some(l => C.teaches(l, t.id))).map(t => [t.id, t.name])
      : [...new Set(all.map(l => l.room))].sort((a, b) => a.localeCompare(b, 'ko')).map(r => [r, r]);
    const key = options.some(o => o[0] === which) ? which : options[0]?.[0] || '';
    const shown = C.inWeek(all.filter(l => mode === 'class' ? classKeyOf(l).includes(key) : mode === 'teacher' ? C.teaches(l, key) : C.flat(l.room) === C.flat(key)), week);
    const lesson = pick?.id ? all.find(l => l.id === pick.id) || null : null;
    const weekSheets = () => { const rows = shown.filter(l => !l.ghost);
      return rows.length ? [TT.View.weekSheet(p, X.view.titleOf(options.find(o => o[0] === key)?.[1] || ''), week, rows, (day, period) => { const l = rows.find(x => x.day === day && x.period === period);
        return l ? [l.subject, lessonCell(l, mode, home)] : ''; })] : []; };
    const slot = pick && !pick.id ? pick : null;
    const lists = C.deskLists(v);
    const covers = (v.requests || []).filter(r => r.kind === 'cover' && (r.mayStart || r.mayProcess));
    const swaps = lists.todo.filter(r => r.kind === 'swap');
    const close = () => { setForm(''); setF({}); };
    const choose = next => { setPick(next); close(); };
    // A change that meets 이동금지 · 배정금지 of the week comes back as a warning; [그대로 저장] sends it once more.
    const guarded = async (action, payload, okText, after) => {
      const done = await p.write(action, payload);
      if (done.ok) { p.say(okText); after(); }
      else if (done.error === 'marked') setWarn({ title: SW.warnSave, lines: warnLines(all, done.detail), force: SW.forceSave, again: () => guarded(action, { ...payload, force: true }, okText, after) });
      else if (!['lost', 'gone', 'signin'].includes(done.error)) p.say(p.words(done.error));
    };
    const holidays = v.planner?.holidays || [];
    const gradeOfKey = mode === 'class' && key ? Number(key.split('-')[0]) : 0;
    const ownDays = v.planner?.times?.days || [];
    const dayOff = day => { const h = holidays.find(x => x.day === day && (!x.grade || !gradeOfKey || x.grade === gradeOfKey));
      return h ? O.holiday(h.label) : gradeOfKey && ownDays.some(d => d.day === day && d.grade === gradeOfKey && d.count === 0) ? X.day.none : ''; };
    // week-06: the left column shows the times of today (in another week: of its first day); a day with times of its
    // own shows its time small in the cell.
    const refDay = v.today >= week && v.today <= C.add(week, 4) ? v.today : week;
    const leftGrade = gradeOfKey || shown[0]?.grade || C.grades(v)[0];
    const leftTimes = new Map(C.periods(shown).map(n => [n, C.clockOf(v, refDay, leftGrade, n)]).filter(x => x[1]));
    const ownTime = (day, period) => C.clockOf(v, day, shown.find(x => x.day === day && x.period === period)?.grade || leftGrade, period);

    // What an earlier version left between its two lists. It is never uploaded silently: [업로드] shows it first.
    // A lesson with a request still open stays behind, and an approved exchange goes whole or not at all.
    const requests = v.requests || [];
    const held = new Set(diff.filter(d => requests.some(r => ['pending', 'agreed', 'recruiting', 'reserved'].includes(r.status) && C.lessonsOf(r).some(l => l.id === d.id))).map(d => d.id));
    for (const r of requests) {
      if (r.status !== 'approved') continue;
      const ids = C.lessonsOf(r).map(l => l.id), hit = ids.filter(id => changed.has(id));
      if (hit.length && (hit.length < ids.length || hit.some(id => held.has(id)))) for (const id of hit) held.add(id);
    }
    const go = diff.filter(d => !held.has(d.id));
    const leftDays = [...new Set(diff.map(d => C.mdw((d.after || d.before).day)))].slice(0, 4).join(' · ');
    const upload = async () => {
      setUp({ busy: true });
      const days = go.flatMap(d => [d.before, d.after]).filter(Boolean).map(l => l.day).sort();
      const done = await p.write('publish', { start: days[0], end: days[days.length - 1], ids: go.map(d => d.id) });
      if (done.ok) setUp({ done: done.result?.count ?? go.length });
      else if (['lost', 'gone', 'signin'].includes(done.error)) setUp(null);
      else setUp({ error: p.words(done.error) });
    };
    const leftText = (l, moved) => l ? [moved ? slotOf(l) : '', l.subject, names(l), l.room].filter(Boolean).join(' · ') : '';
    const upCard = up ? html`<${Popup} title=${PB.upload} size="mid" busy=${!!up.busy} onClose=${() => setUp(null)}
      foot=${up.done != null || up.error ? html`<${Btn} primary data-autofocus onClick=${() => setUp(null)}>${X.close}<//>`
        : html`<${Btn} data-autofocus disabled=${!!up.busy} onClick=${() => setUp(null)}>${X.cancel}<//><${Btn} primary disabled=${p.off || !!up.busy || !go.length} onClick=${upload}>${PB.upload}<//>`}>
      ${up.done != null ? html`<p class="tt-say">${PB.done(up.done)}</p>` : up.error ? html`<${Why} tone="warn">${up.error}<//>` : html`
        <div class="tt-tl tt-poplist"><table class="wk-table tt-up"><thead><tr><th class="c-d">${PB.head.day}</th><th class="c-k">${PB.head.klass}</th><th class="c-p">${PB.head.period}</th><th>${PB.head.now}</th><th>${PB.head.next}</th></tr></thead>
          <tbody>${go.map(d => { const l = d.before || d.after, moved = d.before && d.after && (d.before.day !== d.after.day || d.before.period !== d.after.period);
            const was = d.before ? leftText(d.before, false) : PB.none, will = d.after ? leftText(d.after, moved) : PB.gone;
            return html`<tr><td>${C.mdw(l.day)}</td><td>${classLabel(l)}</td><td>${l.period}</td><td class="tt-cut" title=${was}>${was}</td><td class="tt-cut" title=${will}>${will}</td></tr>`; })}</tbody></table></div>
        ${held.size ? html`<p class="tt-sub">${PB.held(held.size)}</p>` : null}`}<//>` : null;
    const mayHide = v.canPlan && !v.grant?.grade;
    const hideNow = Number.isInteger(v.hideAfter) ? v.hideAfter : null;
    const hideList = [...new Set([0, 1, 2, 3, 4, 5, 6, 7, 10, 14, 21, 30, ...(hideNow == null ? [] : [hideNow])])].sort((a, b) => a - b);
    const setHide = value => p.run('hideAfter', { days: value === '' ? null : Number(value) }, O.hideSaved);

    const first = editor || v.canCover || v.canApprove ? html`<${Card} title=${O.first}>
      ${!covers.length && !swaps.length && !(diff.length && v.canPublish) ? html`<p class="tt-sub">${O.firstNone}</p>` : null}
      ${covers.length ? html`<div class="tt-lrow"><b>${O.firstCover}</b><${Chip} tone="warn">${covers.length}<//>
        <span>${M.lessonLine(covers[0].lesson)}${covers.length > 1 ? ' ' + O.more(covers.length - 1) : ''}</span><span class="tt-sp"></span>
        <button type="button" class="tt-link" onClick=${() => p.go('week', { lesson: covers[0].lesson.id })}>${O.inGrid}</button>
        <button type="button" class="tt-link" onClick=${() => p.go('desk', { request: covers[0].id })}>${O.toDesk}</button></div>` : null}
      ${swaps.length ? html`<div class="tt-lrow"><b>${O.firstSwap}</b><${Chip} tone="warn">${swaps.length}<//>
        <span>${M.describe(v, swaps[0])}${swaps.length > 1 ? ' ' + O.more(swaps.length - 1) : ''}</span><span class="tt-sp"></span>
        <button type="button" class="tt-link" onClick=${() => p.go('week', { lesson: swaps[0].lesson.id })}>${O.inGrid}</button>
        <button type="button" class="tt-link" onClick=${() => p.go('desk', { request: swaps[0].id })}>${O.toDesk}</button></div>` : null}
      ${diff.length && v.canPublish ? html`<div class="tt-lrow tt-nowrap"><b>${PB.left(v.unuploaded ?? diff.length)}</b>
        <span class="tt-cut" title=${leftDays}>${leftDays}</span><span class="tt-sp"></span>
        <${Btn} disabled=${p.off} onClick=${() => setUp({})}>${PB.upload}<//></div>` : null}
    <//>` : null;

    /* the right panel */
    const req = lesson ? openRequest(v, lesson.id) : null;
    // A lesson with an open exchange can be changed (the exchange then becomes 처리불가); a cover still holds its lesson.
    // A 모집 does not hold its lesson (cover-11): assigning or changing the lesson ends it.
    const blocked = !lesson ? '' : req && ((req.kind === 'cover' && req.mode !== 'call') || req.status === 'approved') ? 'request' : lesson.lock && lesson.lock !== 'none' ? 'locked' : lesson.blockId ? 'block' : '';
    const mark = lesson ? C.moveMark(v, lesson.id) : null;
    const maxPeriod = C.periods(all).length;
    const periodSelect = (val, onPick) => html`<select class="tt-select" value=${val} onChange=${e => onPick(Number(e.currentTarget.value))}>
      ${Array.from({ length: Math.max(maxPeriod, 8) }, (_, i) => html`<option value=${i + 1}>${X.period(i + 1)}</option>`)}</select>`;
    const teacherSelect = (val, onPick, list = staff) => html`<select class="tt-select" value=${val} onChange=${e => onPick(e.currentTarget.value)}>
      <option value=""></option>${list.map(t => html`<option value=${t.teacher || t.id}>${t.name || t.teacherName}</option>`)}</select>`;
    const roomInput = (val, onPick) => html`${input(val, onPick, { list: 'tt-rooms', maxlength: 36 })}
      <datalist id="tt-rooms">${[...new Set([...(v.planner?.rooms || []).map(r => r.name), ...all.map(l => l.room)])].map(r => html`<option value=${r} />`)}</datalist>`;
    const goodDay = day => /^\d{4}-\d\d-\d\d$/.test(day || '') && day >= v.term.start && day <= v.term.end && C.weekday(day) >= 1 && C.weekday(day) <= 5;

    let side;
    if (lesson && form === 'edit') {
      const t = staff.find(x => x.id === f.teacher);
      const next = { ...lesson, day: f.day, period: f.period, subject: (f.subject || '').trim(), room: (f.room || '').trim(),
        teacher: f.teacher, teacherName: t?.name || '' };
      const okDay = goodDay(f.day), full = next.subject && next.room && t;
      const clash = okDay && full ? clashWords(C.clashes(work, next, [lesson.id])) : [];
      const base = lesson;
      const delta = [[O.day, slotOf(base), okDay ? slotOf(next) : '—'], [O.teacher, base.teacherName, next.teacherName], [O.room, base.room, next.room], [O.subject, base.subject, next.subject]]
        .filter(r => r[1] !== r[2]);
      const save = () => {
        if (!full) { p.say(O.needFields); return; }
        guarded('save', { id: lesson.id, day: f.day, period: f.period, grade: lesson.grade, group: lesson.group, subject: next.subject,
          room: next.room, teacher: t.id, post: t.post }, O.saved, close);
      };
      side = html`<${Card} cls="tt-side" title=${O.editTitle}>
        <b class="tt-big">${lesson.subject} · ${classLong(lesson)}</b>
        ${field(O.day, html`<span class="tt-inline"><input type="date" class="tt-input" min=${v.term.start} max=${v.term.end} value=${f.day} onInput=${e => set('day', e.currentTarget.value)} />${periodSelect(f.period, val => set('period', val))}</span>`)}
        ${field(O.teacher, teacherSelect(f.teacher, val => set('teacher', val)))}
        ${field(O.room, roomInput(f.room, val => set('room', val)))}
        ${field(O.subject, input(f.subject, val => set('subject', val), { maxlength: 36 }))}
        ${delta.length ? html`<${BA} head=${[X.ba.what, X.ba.now, X.ba.next]} rows=${delta} />` : null}
        ${!okDay ? html`<${Why} tone="warn">${O.weekdayOnly}<//>` : clash.length ? clash.map(text => html`<${Why} tone="warn">${text}<//>`) : full ? html`<p class="tt-okl">${O.clear}</p>` : null}
        <div class="tt-acts"><${Btn} primary disabled=${p.off || !okDay || !full || clash.length > 0 || !delta.length} onClick=${save}>${O.save}<//><${Btn} onClick=${close}>${X.cancel}<//></div>
      <//>`;
    } else if (lesson && form === 'remove') {
      // Taken out of the class timetable the lesson goes to 미배정학급 목록, out of a teacher's or a room's to 삭제 목록 (week-12).
      const send = () => guarded('remove', { id: lesson.id, from: mode === 'class' ? 'class' : 'teacher' }, O.removedDone, () => { close(); setPick(null); });
      side = html`<${Card} cls="tt-side" title=${O.removeTitle}>
        <b class="tt-big">${lesson.subject} · ${classLong(lesson)}</b>
        <${KV} rows=${[[X.mine.when, slotOf(lesson)], [O.teacher, names(lesson)], [O.room, lesson.room]]} />
        <div class="tt-acts"><${Btn} primary disabled=${p.off} onClick=${send}>${O.removeDo}<//><${Btn} onClick=${close}>${X.cancel}<//></div>
      <//>`;
    } else if (lesson && form === 'swap') {
      side = html`<${Card} cls="tt-side tt-swapside" title=${v.canCover && mode === 'teacher' ? O.general : SW.direct}>
        <b class="tt-big">${lesson.subject} · ${classLong(lesson)}</b>
        <${KV} rows=${[[X.mine.when, slotOf(lesson)], [O.teacher, names(lesson)]]} />
        <${Direct} key=${lesson.id} p=${p} lessonId=${lesson.id} rows=${all} done=${close} stop=${close} />
      <//>`;
    } else if (lesson) {
      const d = changed.get(lesson.id);
      const past = lesson.day < v.today;
      const coverWhy = lesson.ghost ? '' : past ? 'past' : d ? 'changed' : '';
      const begin = kind => {
        setForm(kind);
        setF({ day: lesson.day, period: lesson.period, teacher: lesson.teacher, room: lesson.room, subject: lesson.subject, reason: '' });
      };
      // cover-01: 일반보강 (an exchange) is offered on a teacher's timetable; 특별보강 on every view.
      const general = v.canCover && mode === 'teacher';
      const held = req && (req.status === 'approved' || (req.kind === 'cover' && req.mode !== 'call'));
      const generalWhy = coverWhy || (lesson.cover ? 'covered' : held ? 'request' : !v.canApprove ? 'denied' : '');
      const cancelCover = async () => {
        const done = await p.write('coverCancel', { lesson: lesson.id });
        if (done.ok) p.say(CV.cancelled);
        else if (!['lost', 'gone', 'signin'].includes(done.error)) p.say(done.error === 'later' ? CV.later : p.words(done.error));
      };
      // week-28: 복수교사 and 합반 of this one lesson (the next week is the 기초시간표 again).
      const teamWhy = !v.canPlan ? X.error.denied : lesson.ghost ? O.removedShort : blocked ? O.why[blocked] : '';
      const teamItems = [{ text: X.day.coTeach, off: !!teamWhy, why: teamWhy, say: p.say, run: () => setTeam({ kind: 'co', lesson }) },
        { text: X.day.merge, off: !!teamWhy || !!lesson.cover, why: teamWhy || O.why.covered, say: p.say, run: () => setTeam({ kind: 'merge', lesson }) }];
      side = html`<${Card} cls="tt-side" title=${O.picked} right=${html`<${More} items=${teamItems} label=${O.picked} />`}>
        <b class="tt-big">${lesson.subject} · ${classLong(lesson)}</b>
        <${KV} rows=${[[X.mine.when, slotOf(lesson)], [O.teacher, names(lesson)], [O.room, lesson.room]]} />
        ${req ? html`<${Why} tone="warn">${req.status === 'approved' ? O.approvedWait : req.kind === 'cover' ? O.openCover : O.openSwap}<//>` : null}
        ${lesson.cover ? html`<p class="tt-sub tt-cut" title=${O.hasCover(lesson.cover.absent?.teacherName)}>${O.hasCover(lesson.cover.absent?.teacherName)}</p>` : null}
        ${lesson.ghost ? html`<div class="tt-acts"><${Btn} onClick=${() => p.go('log')}>${X.menu.log}<//></div>` : html`<div class="tt-acts">
          ${req ? html`<${Btn} primary=${!!(req.mayStart || req.mayProcess || req.mayDirect)} onClick=${() => p.go('desk', { request: req.id })}>${O.toDesk}<//>` : null}
          ${general ? html`<${Btn} disabled=${!!generalWhy || p.off} onClick=${() => setForm('swap')}>${O.general}<//>`
            : v.canApprove && !req ? html`<${Btn} disabled=${p.off} onClick=${() => setForm('swap')}>${SW.direct}<//>` : null}
          ${v.canCover ? html`<${Btn} disabled=${!!coverWhy || p.off} onClick=${() => setPop({ lesson })}>${O.special}<//>
            ${lesson.cover ? html`<${Btn} disabled=${p.off} onClick=${cancelCover}>${O.coverCancel}<//>` : null}
            ${(general ? generalWhy : coverWhy) ? html`<${Why}>${O.why[general ? generalWhy : coverWhy] || X.error.denied}<//>` : null}` : null}
          ${v.canPlan ? html`<${Btn} disabled=${!!blocked || p.off} onClick=${() => begin('edit')}>${O.edit}<//>
            <${Btn} disabled=${!!blocked || p.off} onClick=${() => begin('remove')}>${O.remove}<//>
            ${blocked ? html`<${Why}>${O.why[blocked]}<//>` : null}
            <${Btn} disabled=${p.off} onClick=${() => p.run('weekMark', { kind: 'move', lesson: lesson.id, on: !mark }, SW.marked)}>${mark ? SW.markOff : SW.markOn}<//>` : html`<${Why}>${O.why.noPlan}<//>`}
        </div>`}
      <//>`;
    } else if (slot && v.canPlan) {
      const gradeList = C.grades(v);
      const cls = mode === 'class' ? key : f.group ? (f.grade || gradeList[0]) + '-' + Number(f.group) : '';
      const teacherId = mode === 'teacher' ? key : f.teacher || '';
      const room = mode === 'room' ? key : (f.room || '').trim();
      const t = staff.find(x => x.id === teacherId);
      const [grade, group] = cls ? cls.split('-').map(Number) : [0, 0];
      const subject = (f.subject || '').trim();
      const full = cls && t && room && subject;
      const next = { id: '', day: slot.day, period: slot.period, grade, group, subject, room, teacher: teacherId, teacherName: t?.name || '' };
      const clash = full ? clashWords(C.clashes(work, next)) : [];
      const save = () => {
        if (!full) { p.say(O.needFields); return; }
        guarded('save', { day: slot.day, period: slot.period, grade, group, subject, room, teacher: t.id, post: t.post }, O.saved, () => { close(); setPick(null); });
      };
      // 배정금지 of this week: a free period of the shown teacher on this date (week-11).
      const shownTeacher = mode === 'teacher' ? staff.find(x => x.id === key) : null;
      const noAssign = shownTeacher ? C.assignMark(v, shownTeacher.id, slot.day, slot.period) : null;
      side = html`<${Card} cls="tt-side" title=${O.addTitle}>
        <${KV} rows=${[[X.mine.when, slotOf(slot)]]} />
        ${mode === 'class' ? html`<${KV} rows=${[[O.klass, classText(key)]]} />` : field(O.klass, html`<span class="tt-pair"><select class="tt-select tt-short" aria-label=${X.hours.grade} value=${f.grade || gradeList[0]} onChange=${e => set('grade', Number(e.currentTarget.value))}>
          ${gradeList.map(g => html`<option value=${g}>${X.plan.gradeOf(g)}</option>`)}</select>
          <input type="number" class="tt-input tt-mini" aria-label=${O.klass} min="1" max="99" value=${f.group || ''} onInput=${e => set('group', e.currentTarget.value)} /><${Sub}>${O.klass}<//></span>`)}
        ${field(O.subject, input(f.subject || '', val => set('subject', val), { maxlength: 36 }))}
        ${mode === 'teacher' ? html`<${KV} rows=${[[O.teacher, t?.name || '']]} />` : field(O.teacher, teacherSelect(teacherId, val => set('teacher', val)))}
        ${mode === 'room' ? html`<${KV} rows=${[[O.room, key]]} />` : field(O.room, roomInput(f.room || '', val => set('room', val)))}
        ${clash.length ? clash.map(text => html`<${Why} tone="warn">${text}<//>`) : full ? html`<p class="tt-okl">${O.clear}</p>` : null}
        <div class="tt-acts"><${Btn} primary disabled=${p.off || !full || clash.length > 0} onClick=${save}>${O.save}<//>
          ${shownTeacher && !v.grant?.grade ? html`<${Btn} disabled=${p.off} onClick=${() => p.run('weekMark', { kind: 'assign', teacher: shownTeacher.id, post: shownTeacher.post, day: slot.day, period: slot.period, on: !noAssign }, SW.marked)}>${noAssign ? SW.assignOff : SW.assignOn}<//>` : null}
          <${Btn} onClick=${() => choose(null)}>${X.cancel}<//></div>
      <//>`;
    } else {
      side = html`<${Card} cls="tt-side" title=${O.picked}><p class="tt-sub">${O.pickHint}</p><//>`;
    }

    // 「몇일이후 알리미 미공개」 (exchange-06, week-01): teachers do not see days later than today plus n. Set by the 수업계.
    // 백업하기 · 불러오기 (exchange-20; backup.js): the timetable of the whole term as one file, for the whole school's 수업계.
    // The Windows app saves through its own dialog under the name it takes (bridge.py timetable_save_file); a tablet
    // and a browser download the file. 불러오기 reads the file, asks the server what would change and shows it first.
    const BK = X.backup, canSave = !!P.WEB || !!p.saveFile;
    const backupSave = async () => {
      const done = await p.write('backupSave', {});
      const made = done.ok && done.result?.file;
      if (!made) { if (!lost(done.error)) p.say(p.words(done.error)); return; }
      const text = JSON.stringify(made), at = new Date(Date.parse(made.at) + 9 * 3600000).toISOString().replace(/\D/g, '').slice(0, 12);
      if (!P.WEB) { if (await p.saveFile(['timetable', v.term.year, v.term.half, 'backup', at].join('-') + '.json', text)) p.say(BK.saved); return; }
      const a = document.createElement('a'), url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      a.href = url; a.download = [BK.file, v.term.year + '-' + v.term.half, at.slice(0, 8) + '-' + at.slice(8)].join(' ') + '.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      p.say(BK.saved);
    };
    const backupPick = async e => {
      const picked = e.currentTarget.files && e.currentTarget.files[0];
      e.currentTarget.value = '';
      if (!picked) return;
      let file = null;
      try { file = picked.size <= 4 * 1024 * 1024 ? JSON.parse(await picked.text()) : null; } catch (_) { file = null; }
      if (!file || file.kind !== 'tm-timetable-backup') { p.say(BK.why.unread); return; }
      loadPv.ask('backupLoad', { file }, { title: BK.load, ok: BK.loaded, always: true,
        words: done => (done.error !== 'backup' ? '' : done.detail?.why === 'teacher' ? BK.why.teacher(done.detail.name) : BK.why[done.detail?.why] || ''),
        head: r => html`<${KV} rows=${[[BK.at, C.stamp(r.at)], ...(r.first ? [[BK.span, r.first === r.last ? C.mdw(r.first) : C.mdw(r.first) + ' – ' + C.mdw(r.last)]] : []),
          ...(r.dates ? [[BK.dates, BK.count(r.dates)]] : [])]} />${r.undo ? null : html`<${Why} tone="warn">${BK.noUndo}<//>`}` });
    };
    const stage = editor ? html`<div class="tt-stage tt-nowrapline"><${Sub}>${O.hideAfter}<//>
      <select class="tt-select tt-short" aria-label=${O.hideAfter} disabled=${p.off || !mayHide} value=${hideNow == null ? '' : String(hideNow)} onChange=${e => setHide(e.currentTarget.value)}>
        <option value="">${O.hideNone}</option>${hideList.map(d => html`<option value=${String(d)}>${O.hideDays(d)}</option>`)}</select>
      ${mayHide ? html`<span class="tt-sp"></span><${Btn} disabled=${p.off || !canSave} title=${canSave ? null : H.exportOff} onClick=${backupSave}>${BK.save}<//>
        <${Btn} disabled=${p.off || loadPv.busy} onClick=${() => loadInput.current && loadInput.current.click()}>${BK.load}<//>
        <input type="file" accept=".json,application/json" hidden ref=${loadInput} onChange=${backupPick} />` : null}</div>` : null;
    return html`${stage}${loadPv.pop}${first}${upCard}${warn ? html`<${Warn} warn=${warn} off=${p.off} close=${() => setWarn(null)} />` : null}
      ${!all.length ? html`<${Empty}>${O.noLessons}<//>` : html`<div class="tt-cols tt-wide"><${Card}>
        <${WeekHead} v=${v} week=${week} move=${p.move}>
          <input type="date" class="tt-input tt-date" aria-label=${O.goDate} title=${O.goDate} min=${C.weekSpan(v, false).start} max=${C.weekSpan(v, false).end}
            onChange=${e => { if (e.currentTarget.value) p.move(C.monday(e.currentTarget.value)); }} /><//>
        <div class="tt-week tt-week2"><${Sub}>${O.view}<//>
          <select class="tt-select tt-short" aria-label=${O.view} value=${mode} onChange=${e => { setMode(e.currentTarget.value); setWhich(''); choose(null); }}>
            <option value="class">${O.byClass}</option><option value="teacher">${O.byTeacher}</option><option value="room">${O.byRoom}</option></select>
          <select class="tt-select" aria-label=${O.which} value=${key} onChange=${e => { setWhich(e.currentTarget.value); choose(null); }}>
            ${options.map(o => html`<option value=${o[0]}>${o[1]}</option>`)}</select>
          <span class="tt-sp"></span><${More} items=${[...TT.View.items(p, weekSheets, mode), { line: true }, ...TT.View.bulk(p, week)]} /></div>
        <${Grid} small week=${week} today=${v.today} periods=${C.periods(shown)} times=${leftTimes} dayTimes=${ownTime} holiday=${dayOff} cell=${(day, period) => {
          const l = shown.find(x => x.day === day && x.period === period && !x.ghost) || shown.find(x => x.day === day && x.period === period);
          if (!l) {
            // 배정금지 of the week on a free period of the shown teacher: the cell says so and stays pressable.
            if (mode !== 'teacher' || !C.assignMark(v, key, day, period)) return null;
            return { b: X.tag.noAssign, cls: 'cant', picked: slot?.day === day && slot?.period === period, label: slotOf({ day, period }) + ' ' + X.tag.noAssign,
              pick: v.canPlan ? () => choose(slot?.day === day && slot?.period === period ? null : { day, period }) : null };
          }
          const r = openRequest(v, l.id), d = changed.get(l.id);
          const need = r && r.kind === 'cover' && r.status !== 'approved';
          const tags = need ? [{ t: r.status === 'recruiting' ? X.req.state.recruiting : ['taken', 'reserved'].includes(r.status) ? X.tag.approve : D.noTeacher, tone: 'a' }]
            : r ? [{ t: r.status === 'approved' ? X.tag.approved : X.req[r.kind], tone: 'a' }]
            : l.cover ? [{ t: X.tag.cover, tone: 'b' }] : C.moveMark(v, l.id) ? [{ t: X.tag.noMove }] : d ? [{ t: X.tag.changed, tone: 'b' }] : [];
          return { b: l.subject, s: l.ghost ? O.removedShort : lessonCell(l, mode, home), tags,
            cls: (need ? 'need ' : '') + (d ? 'chg ' : '') + (l.ghost ? 'cant' : ''), picked: pick?.id === l.id,
            label: [slotOf(l), l.subject, classLabel(l)].join(' '), pick: () => choose(pick?.id === l.id ? null : { id: l.id }) };
        }} empty=${(day, period) => !v.canPlan || !key || day < v.term.start || day > v.term.end ? null
          : { picked: slot?.day === day && slot?.period === period, label: slotOf({ day, period }) + ' ' + O.add,
            pick: () => choose(slot?.day === day && slot?.period === period ? null : { day, period }) }} />
      <//><div class="tt-sidecol">${v.lists ? html`<${Lists} p=${p} slot=${slot} cover=${e => setPop({ lesson: e.lesson, entry: e.id })} restore=${() => setRs({ scope: mode === 'class' && key ? 'klass' : 'day', day: week, period: 1 })} />` : null}${side}</div></div>`}
      ${pop ? html`<${CoverPop} key=${pop.entry || pop.lesson.id} p=${p} lesson=${pop.lesson} entry=${pop.entry} live=${!pop.entry && !!openRequest(v, pop.lesson.id) && openRequest(v, pop.lesson.id).kind === 'cover'} close=${() => setPop(null)} />` : null}
      ${rs ? html`<${Restore} p=${p} rs=${rs} setRs=${setRs} week=${week} klass=${mode === 'class' ? key : ''} />` : null}
      ${team ? html`<${TeamPop} key=${team.kind + team.lesson.id} p=${p} lesson=${team.lesson} kind=${team.kind} rows=${work} close=${() => setTeam(null)} />` : null}
      <${Memo} p=${p} />`;
  }

  /* ---------- 요청 처리 ---------- */
  const deskState = r => {
    if (r.kind === 'swap') return r.mayProcess ? { text: SW.toProcess, tone: 'warn' } : r.mayDirect ? { text: r.state === 'offered' ? SW.state.offeredDesk : SW.toFind, tone: r.state === 'offered' ? '' : 'warn' } : null;
    return r.mayStart ? { text: D.noTeacher, tone: 'warn' } : r.mayProcess ? { text: D.toDecide, tone: 'warn' } : null;
  };
  const deskLine = (v, r) => r.kind === 'cover' ? [slotOf(r.lesson), classLabel(r.lesson) + ' ' + r.lesson.subject, X.req.teacherOf(names(r.lesson))].join(' · ')
    : (() => {
      const moves = C.movesOf(r);
      if (r.unmatched || moves.length < 2) return [slotOf(r.lesson), classLabel(r.lesson) + ' ' + r.lesson.subject, X.req.teacherOf(names(r.lesson)), SW.unmatched].join(' · ');
      if (moves.length > 2) return [SW.several(moves.length), [...new Set(moves.map(m => m.lesson.teacherName))].join(' · '), slotOf(r.lesson)].join(' · ');
      return moves.map(m => m.lesson.teacherName).join(' ↔ ') + ' · ' + classLabel(r.lesson) + ' · ' + moves.map(m => slotOf(m.lesson)).join(' ↔ ');
    })();
  function DeskBody({ p, r }) {
    const { v } = p;
    const [f, setF] = useState({});
    const set = (k, val) => setF(old => ({ ...old, [k]: val }));
    const who = id => (v.staff || []).find(t => t.id === id)?.name || '';
    if (r.kind === 'swap') {
      // An exchange is not judged by a person (exchange-09): everybody consented → [처리]; what cannot be done is 처리불가
      // already. Without a partner the 수업계 finds one: tells the teacher, or exchanges directly. A finished one can be cancelled.
      const cancel = async () => {
        set('ask', { busy: true });
        const done = await p.write('swapCancel', { id: r.id, ...((f.memo || '').trim() ? { reason: f.memo.trim() } : {}) });
        if (done.ok) { set('ask', null); p.say(SW.cancelled); }
        else if (['lost', 'gone', 'signin'].includes(done.error)) set('ask', null);
        else set('ask', { error: done.error === 'later' ? SW.later : p.words(done.error) });
      };
      const process = async () => {
        const done = await p.write('process', { id: r.id });
        if (done.ok) p.say(SW.processed);
        else if (!['lost', 'gone', 'signin'].includes(done.error)) p.say(done.detail?.why ? M.whyText(done.detail.why) : p.words(done.error));
      };
      const ask = f.ask;
      return html`<${M.SwapFacts} v=${v} r=${r} />
        ${r.state === 'waiting' ? html`<p class="tt-sub">${SW.waitConsent}</p>` : null}
        ${r.mayDirect ? f.find ? html`<${Direct} p=${p} lessonId=${r.lesson.id} request=${r} rows=${v.draft || []} done=${() => set('find', false)} stop=${() => set('find', false)} />`
          : html`<div class="tt-rowb"><${Btn} primary disabled=${p.off} onClick=${() => set('find', true)}>${SW.find}<//></div>` : null}
        ${r.mayProcess ? html`<div class="tt-rowb"><${Btn} primary disabled=${p.off} onClick=${process}>${SW.process}<//></div>` : null}
        ${r.canCancel ? html`<div class="tt-rowb"><${Btn} disabled=${p.off} onClick=${() => set('ask', {})}>${SW.cancelDone}<//></div>` : null}
        ${ask ? html`<${Popup} title=${SW.cancelDone} busy=${!!ask.busy} onClose=${() => set('ask', null)}
          foot=${ask.error ? html`<${Btn} primary data-autofocus onClick=${() => set('ask', null)}>${X.close}<//>`
            : html`<${Btn} data-autofocus disabled=${!!ask.busy} onClick=${() => set('ask', null)}>${X.cancel}<//><${Btn} primary disabled=${p.off || !!ask.busy} onClick=${cancel}>${SW.cancelDo}<//>`}>
          ${ask.error ? html`<${Why} tone="warn">${ask.error}<//>` : html`<${BA} head=${[X.ba.what, X.ba.now, X.ba.next]} rows=${C.movesOf(r).map(m => [m.lesson.subject + ' · ' + names(m.lesson), slotOf(m.to), slotOf(m.lesson)])} />
            ${field(SW.memo, input(f.memo || '', val => set('memo', val), { maxlength: 240 }))}`}<//>` : null}`;
    }
    // A cover (cover-11 to -14): the 수업계 starts a 모집, the first teacher who presses [맡을게요] has it, and [처리] puts
    // that teacher into the lesson. Nobody is judged: there is no deadline, no choice among applicants and no rejection.
    const l = r.lesson;
    const act = async (action, payload, ok) => {
      const done = await p.write(action, payload);
      if (done.ok) p.say(typeof ok === 'function' ? ok(done) : ok);
      else if (!['lost', 'gone', 'signin'].includes(done.error)) p.say(X.req.staleWhy[done.detail?.why] || (done.error === 'conflict' && action === 'recruitStart' ? O.why.recruiting : p.words(done.error)));
    };
    return html`<${KV} rows=${[[X.mine.when, whenOf(l)], [X.mine.klass, classLong(l) + ' · ' + l.subject], [O.absent, r.absentName || who(r.absent) || names(l)],
        r.teacherName ? [D.substitute, r.teacherName] : null, r.reason ? [X.req.reason, r.reason] : null]} />
      ${r.status === 'stale' && r.why ? html`<${Why} tone="warn">${X.req.staleWhy[r.why.code || r.why] || X.req.state.stale}<//>` : null}
      ${r.status === 'recruiting' && r.told != null ? html`<p class="tt-sub">${CV.told(r.told)}</p>` : null}
      <div class="tt-rowb">
        <button type="button" class="tt-link" onClick=${() => p.go('week', { lesson: l.id })}>${O.inGrid}</button>
        ${r.canWithdraw ? html`<${Btn} disabled=${p.off} onClick=${() => act('withdraw', { id: r.id }, CV.ended)}>${CV.endRecruit}<//>` : null}
        ${r.mayStart ? html`<${Btn} primary disabled=${p.off} onClick=${() => act('recruitStart', { id: r.id }, done => CV.started(done.result?.told ?? 0))}>${O.recruitStart}<//>` : null}
        ${r.mayProcess ? html`<${Btn} primary disabled=${p.off} onClick=${() => act('process', { id: r.id }, CV.processed)}>${CV.process}<//>` : null}
      </div>`;
  }
  function Desk({ p }) {
    const { v } = p;
    const [open, setOpen] = useState(p.arg?.request || '');
    const [showEnded, setShowEnded] = useState(false);
    const lists = C.deskLists(v);
    useEffect(() => { if (p.arg?.request) setOpen(p.arg.request); }, [p.arg]);
    useEffect(() => { if (open && lists.ended.some(r => r.id === open)) setShowEnded(true); }, [open]);
    if (!v.term) return html`<${M.Nothing} p=${p} />`;
    if (!lists.todo.length && !lists.waiting.length && !lists.ended.length) return html`<${Empty}>${D.emptyAll}<//>`;
    const row = r => {
      const state = deskState(r) || M.stateOf(v, r);
      return html`<${Row} key=${r.id} open=${open === r.id} toggle=${() => setOpen(open === r.id ? '' : r.id)} kind=${X.req[r.kind]} text=${deskLine(v, r)}
        chips=${html`<${Chip} tone=${state.tone}>${state.text}<//>`} time=${C.stamp(r.at)}><${DeskBody} key=${r.id + r.status + (r.round || 0)} p=${p} r=${r} /><//>`;
    };
    return html`<${Card} title=${D.todo} small=${lists.todo.length || ''}>${lists.todo.length ? html`<${Pages} rows=${lists.todo} draw=${row} arrows label=${D.todo + ' 쪽'} focus=${open} />` : html`<p class="tt-sub">${D.emptyTodo}</p>`}<//>
      <${Card} title=${D.waiting} small=${lists.waiting.length || ''}>${lists.waiting.length ? html`<${Pages} rows=${lists.waiting} draw=${row} arrows label=${D.waiting + ' 쪽'} focus=${open} />` : html`<p class="tt-sub">${D.emptyWaiting}</p>`}<//>
      ${lists.ended.length ? html`<${Card}>${showEnded ? html`<h3 class="tt-h3">${D.ended}<small>${lists.ended.length}</small><span class="tt-sp"></span>
          <button type="button" class="tt-link" onClick=${() => setShowEnded(false)}>${D.endedLess}</button></h3><${Pages} rows=${lists.ended} draw=${row} />`
        : html`<button type="button" class="tt-link" onClick=${() => setShowEnded(true)}>${D.endedMore(lists.ended.length)}</button>`}<//>` : null}`;
  }

  /* ---------- 결강과 보강 (step 3 part 3) ---------- */
  const lost = e => ['lost', 'gone', 'signin'].includes(e);
  const groupsText = l => (l.groups || C.groupsOf(l)).map(g => l.grade + '-' + g).join(' · ');
  const coverRefusal = (p, done) => {
    const d = done.detail || {};
    return done.error === 'later' ? CV.later : done.error === 'same' ? CV.refused.same
      : done.error === 'conflict' && d.why === 'taken' ? CV.refused[d.kind] || p.words('conflict') : p.words(done.error);
  };
  // 「특별보강 배정하기」 (cover-01, -06, -09): the teacher, the subject and the room of one lesson in one popup. A teacher
  // or a room that cannot be used stays in the list, grey, with the reason. `onPick` (특별보강 일괄배정) takes the choice
  // instead of sending it. The order of the teachers is the server's (cover-07 is not decided).
  function CoverPop({ p, lesson, entry, live, preset, onPick, close }) {
    const [found, setFound] = useState(null);          // the answer of `coverFind`, or { error }
    // cover-22: the first list holds the teachers without a lesson; with the tick off everybody is there, the busy ones grey.
    const [f, setF] = useState({ counted: true, freeOnly: true, teacher: undefined, subject: lesson.subject, room: lesson.room });
    const [busy, setBusy] = useState(false);
    const [warn, setWarn] = useState(null);            // { lines, again } what the server answered instead of doing it
    const set = (k, val) => setF(old => ({ ...old, [k]: val }));
    const seek = async absent => {
      const done = await p.query('coverFind', { ...(entry ? { entry } : { lesson: lesson.id }), ...(absent ? { absent } : {}) });
      if (!done.ok) { setFound({ error: p.words(done.error) }); return; }
      setFound(done.result);
      setF(old => ({ ...old, absent: done.result.absent, teacher: preset && preset.absent === done.result.absent ? (preset.teacher ? preset.teacher.teacher : null) : undefined,
        ...(preset ? { subject: preset.subject, room: preset.room } : {}) }));
    };
    useEffect(() => { seek(preset?.absent); }, []);
    const teachers = found?.teachers || [], team = C.team(lesson);
    const usable = t => t.free || t.why === 'forbid';
    const shown = f.freeOnly ? teachers.filter(t => t.free) : teachers;
    const subjects = [...new Set([f.subject, ...(found?.subjects || [])])].filter(Boolean);
    const rooms = found?.rooms || [];
    const roomList = rooms.some(r => r.name === f.room) || !f.room ? rooms : [{ name: f.room, free: true }, ...rooms];
    const send = async force => {
      if (f.teacher === undefined) { p.say(CV.pickTeacher); return; }
      const t = f.teacher === null ? null : teachers.find(x => x.teacher === f.teacher);
      const item = { ...(entry ? { entry } : { lesson: lesson.id }), absent: f.absent, teacher: t ? { teacher: t.teacher, post: t.post } : null, subject: f.subject, room: f.room };
      if (onPick) { onPick({ ...item, teacherName: t ? t.teacherName : '' }); return; }
      setBusy(true);
      const done = await p.write('coverSet', { ...item, counted: !!f.counted, ...(force ? { force: true } : {}) });
      setBusy(false);
      if (done.ok) { p.say(CV.assigned); close(); }
      else if (lost(done.error)) close();
      else if (done.error === 'marked') setWarn({ title: CV.forbidTitle, lines: [CV.forbidLine], again: () => { setWarn(null); send(true); } });
      else setWarn({ title: CV.refusedTitle, lines: [coverRefusal(p, done)] });
    };
    const recruit = async () => {
      setBusy(true);
      const done = await p.write('recruitStart', { lesson: lesson.id, absent: f.absent });
      setBusy(false);
      if (done.ok) { p.say(CV.started(done.result?.told ?? 0)); close(); }
      else if (lost(done.error)) close();
      else setWarn({ title: CV.refusedTitle, lines: [done.error === 'conflict' ? (done.detail?.why === 'exam' ? X.req.staleWhy.exam : O.why.recruiting) : p.words(done.error)] });
    };
    const recruitWhy = lesson.cover ? O.why.covered : live ? O.why.recruiting : '';
    const ready = found && !found.error;
    const line = (key, name, more, why, off, mark) => html`<tr key=${key} class=${(f.teacher === key ? 'sel' : '') + (off ? ' dim' : '')}>
      <td class="tt-cut"><label class=${'tt-check' + (off ? ' off' : '')}><input type="radio" name="tt-cover-teacher" checked=${f.teacher === key} disabled=${off || busy} onChange=${() => set('teacher', key)} />
        <span>${name}</span>${mark ? html`<${Sub}>${mark}<//>` : null}</label></td>
      <td class="n">${more}</td><td class="tt-cut" title=${why || null}>${why}</td></tr>`;
    return html`<${Popup} title=${warn ? warn.title : O.special} size="mid" busy=${busy} onClose=${close}
      foot=${warn ? html`<${Btn} data-autofocus primary=${!warn.again} onClick=${() => setWarn(null)}>${warn.again ? X.cancel : X.close}<//>
          ${warn.again ? html`<${Btn} primary disabled=${p.off} onClick=${warn.again}>${CV.force}<//>` : null}`
        : html`<${Btn} disabled=${busy} onClick=${close}>${X.cancel}<//>
          ${onPick || entry ? null : html`<${Btn} disabled=${!ready || busy || p.off || !!recruitWhy} why=${recruitWhy || null} onClick=${recruit}>${O.recruitStart}<//>`}
          <${Btn} primary disabled=${!ready || busy || p.off || f.teacher === undefined} onClick=${() => send(false)}>${CV.assign}<//>`}>
      ${warn ? warn.lines.map(t => html`<p class="tt-say">${t}</p>`) : html`
        <div class="tt-week tt-nowrapline"><b>${lesson.subject} · ${classLong(lesson)}</b><${Sub}>${slotOf(lesson)}<//></div>
        ${found?.error ? html`<${Why} tone="warn">${found.error}<//>` : null}
        <div class="tt-two">
          <div>
            ${team.length > 1 ? field(O.absent, html`<select class="tt-select" value=${f.absent || ''} disabled=${busy || !ready} onChange=${e => { set('teacher', undefined); seek(e.currentTarget.value); }}>
              ${team.map(a => html`<option value=${a.teacher}>${a.teacherName}</option>`)}</select>`)
              : html`<${KV} rows=${[[O.absent, lesson.cover?.absent?.teacherName || names(lesson)]]} />`}
            ${field(O.subject, html`<select class="tt-select" value=${f.subject} disabled=${busy || !ready} onChange=${e => set('subject', e.currentTarget.value)}>
              ${subjects.map(s => html`<option value=${s}>${s}</option>`)}</select>`)}
            ${field(O.room, html`<select class="tt-select" value=${f.room} disabled=${busy || !ready} onChange=${e => set('room', e.currentTarget.value)}>
              ${roomList.map(r => html`<option value=${r.name} disabled=${!r.free}>${r.name}${r.free ? '' : ' · ' + CV.why.room}</option>`)}</select>`)}
            ${onPick ? null : html`<label class="tt-check"><input type="checkbox" checked=${!!f.counted} disabled=${busy} onChange=${e => set('counted', e.currentTarget.checked)} /><span>${CV.counted}</span></label>`}
          </div>
          <div>
            <label class="tt-check"><input type="checkbox" checked=${f.freeOnly} onChange=${e => set('freeOnly', e.currentTarget.checked)} /><span>${CV.freeOnly}</span></label>
            <div class="tt-tl tt-coverlist" aria-busy=${found ? 'false' : 'true'}><table class="wk-table tt-cv"><thead><tr><th>${CV.teacher}</th><th class="c-h n">${CV.list.head.count}</th><th class="c-why"></th></tr></thead>
              <tbody>${!found ? html`<tr><td colspan="3" class="tt-sub" role="status">${SW.finding}</td></tr>` : !ready ? null : html`
                ${line(null, CV.none, '', '', false)}
                ${shown.map(t => line(t.teacher, t.teacherName, t.count == null ? '' : CV.count(t.count), t.free ? '' : CV.why[t.why] || CV.why.busy, !usable(t), t.absent ? O.absent : t.nameOnly ? CV.nameOnly : ''))}`}</tbody></table></div>
          </div>
        </div>`}<//>`;
  }
  // 「삭제 목록」 and 「미배정학급 목록」 (week-12): the lessons taken out of the week. Both stand in the same place and
  // size, also when they are empty. What is done with the ticked lines is in [더보기].
  function Lists({ p, slot, cover, restore }) {
    const { v } = p, lists = v.lists;
    const [ticks, setTicks] = useState([]);
    const all = [...lists.removed, ...lists.unassigned];
    const live = ticks.filter(id => all.some(e => e.id === id)), one = live.length === 1 ? all.find(e => e.id === live[0]) : null;
    const flip = id => setTicks(live.includes(id) ? live.filter(x => x !== id) : [...live, id]);
    const act = async (action, payload, ok) => {
      const done = await p.write(action, payload);
      if (done.ok) { p.say(ok); setTicks([]); }
      else if (!lost(done.error)) p.say(p.words(done.error));
    };
    const no = !v.canPlan ? X.error.denied : '';
    const items = [
      { text: CV.assign, off: !one || !v.canCover, why: !v.canCover ? X.error.denied : CV.tickUnassigned, say: p.say, run: () => cover(one) },
      { text: CV.toCell, off: !!no || !one || !slot, why: no || CV.tickOne, say: p.say, run: () => act('lessonBack', { ids: live, to: { day: slot.day, period: slot.period } }, CV.backDone) },
      { text: CV.back, off: !!no || !live.length, why: no || CV.tickFirst, say: p.say, run: () => act('lessonBack', { ids: live }, CV.backDone) },
      { line: true },
      { text: CV.restore, off: !!no, why: no, say: p.say, run: restore },
      { line: true },
      { text: CV.drop, off: !!no || !live.length, why: no || CV.tickFirst, say: p.say, run: () => act('lessonDrop', { ids: live }, CV.dropDone) }];
    const table = (title, rows) => html`<h4 class="tt-h4">${title}<small>${rows.length || ''}</small></h4>
      <div class="tt-tl tt-listbox"><table class="wk-table tt-cv"><thead><tr><th class="c-t"></th><th class="c-d">${CV.head.day}</th><th class="c-p">${CV.head.period}</th><th class="c-k">${CV.head.klass}</th><th>${CV.head.subject}</th><th>${CV.head.teacher}</th></tr></thead>
        <tbody>${rows.length ? rows.map(e => { const l = e.lesson, label = [C.mdw(l.day), X.period(l.period), groupsText(l), l.subject].join(' ');
          return html`<tr key=${e.id} class=${live.includes(e.id) ? 'sel' : ''}><td><input type="checkbox" aria-label=${label} checked=${live.includes(e.id)} disabled=${p.off} onChange=${() => flip(e.id)} /></td>
            <td>${C.md(l.day)}</td><td>${l.period}</td><td>${groupsText(l)}</td><td class="tt-cut" title=${l.subject}>${l.subject}</td><td class="tt-cut" title=${names(l)}>${names(l)}</td></tr>`; })
          : html`<tr><td colspan="6" class="tt-sub">${CV.noLines}</td></tr>`}</tbody></table></div>`;
    // 합반목록 (week-28): the lessons of this week that several classes have together.
    const merged = C.inWeek(rowsOf(v).filter(l => C.groupsOf(l).length > 1), p.week).sort(C.byTime);
    const list = (title, rows) => ({ title, sub: TT.View.subOf(p, ''), head: [CV.head.day, CV.head.period, CV.head.klass, CV.head.subject, CV.head.teacher],
      rows: rows.map(l => [C.mdw(l.day), String(l.period), groupsText(l), l.subject, names(l)]) });
    const sheets = () => [list(CV.removed, lists.removed.map(e => e.lesson)), list(CV.unassigned, lists.unassigned.map(e => e.lesson)), list(X.day.mergeList, merged)].filter(s => s.rows.length);
    return html`<${Card} cls="tt-lists" title=${CV.lists} right=${html`<${More} items=${[...items, { line: true }, ...TT.View.items(p, sheets, 'changes')]} label=${CV.lists} />`}>
      ${table(CV.removed, lists.removed)}${table(CV.unassigned, lists.unassigned)}
      <h4 class="tt-h4">${X.day.mergeList}<small>${merged.length || ''}</small></h4>
      <div class="tt-tl tt-listbox"><table class="wk-table tt-cv"><thead><tr><th class="c-t"></th><th class="c-d">${CV.head.day}</th><th class="c-p">${CV.head.period}</th><th class="c-k">${CV.head.klass}</th><th>${CV.head.subject}</th><th>${CV.head.teacher}</th></tr></thead>
        <tbody>${merged.length ? merged.map(l => html`<tr key=${l.id}><td></td><td>${C.md(l.day)}</td><td>${l.period}</td><td class="tt-cut" title=${groupsText(l)}>${groupsText(l)}</td><td class="tt-cut" title=${l.subject}>${l.subject}</td><td class="tt-cut" title=${names(l)}>${names(l)}</td></tr>`)
          : html`<tr><td colspan="6" class="tt-sub">${X.day.mergeNone}</td></tr>`}</tbody></table></div><//>`;
  }
  // 「원래 기초시간표 복원하기」 (week-13): a class's week, a day or a period goes back to the 기초시간표; the cells that
  // hold a cover, a finished exchange or a lesson that was taught are left and named.
  function Restore({ p, rs, setRs, week, klass }) {
    const days = [0, 1, 2, 3, 4].map(i => C.add(week, i));
    const set = more => setRs({ ...rs, ...more });
    const run = async () => {
      set({ busy: true });
      const [grade, group] = klass ? klass.split('-').map(Number) : [];
      const done = await p.write('weekRestore', { week, ...(rs.scope === 'klass' ? { grade, group } : rs.scope === 'day' ? { day: rs.day } : { day: rs.day, period: rs.period }) });
      if (done.ok) setRs({ done: done.result || {} });
      else if (lost(done.error)) setRs(null);
      else setRs({ ...rs, busy: false, error: CV.restoreWhy[done.error] || p.words(done.error) });
    };
    const d = rs.done, left = d?.left || [];
    return html`<${Popup} title=${CV.restoreTitle} busy=${!!rs.busy} onClose=${() => setRs(null)}
      foot=${d || rs.error ? html`<${Btn} primary data-autofocus onClick=${() => setRs(null)}>${X.close}<//>`
        : html`<${Btn} data-autofocus disabled=${!!rs.busy} onClick=${() => setRs(null)}>${X.cancel}<//><${Btn} primary disabled=${p.off || !!rs.busy} onClick=${run}>${CV.restoreDo}<//>`}>
      ${rs.error ? html`<${Why} tone="warn">${rs.error}<//>` : d ? html`
        <p class="tt-say">${d.restored || d.removed ? CV.restoreDone(d.restored || 0, d.removed || 0) : CV.restoreNone}</p>
        ${left.length ? html`<h4 class="tt-h4">${CV.left}<small>${d.leftCount ?? left.length}</small></h4>
          <div class="tt-tl tt-poplist"><table class="wk-table tt-cv"><thead><tr><th class="c-d">${CV.head.day}</th><th class="c-p">${CV.head.period}</th><th class="c-k">${CV.head.klass}</th><th>${CV.head.subject}</th><th></th></tr></thead>
            <tbody>${left.map(l => html`<tr><td>${C.mdw(l.day)}</td><td>${l.period}</td><td>${groupsText(l)}</td><td class="tt-cut" title=${l.subject}>${l.subject}</td>
              <td class="tt-cut" title=${CV.leftWhy[l.why] || ''}>${CV.leftWhy[l.why] || ''}</td></tr>`)}</tbody></table></div>` : null}` : html`
        ${field(CV.restoreScope, html`<select class="tt-select" value=${rs.scope} disabled=${!!rs.busy} onChange=${e => set({ scope: e.currentTarget.value })}>
          ${klass ? html`<option value="klass">${classText(klass)} · ${CV.restoreWhat.klass}</option>` : null}
          <option value="day">${CV.restoreWhat.day}</option><option value="period">${CV.restoreWhat.period}</option></select>`)}
        ${field(O.day, html`<select class="tt-select" value=${rs.day} disabled=${!!rs.busy || rs.scope === 'klass'} onChange=${e => set({ day: e.currentTarget.value })}>
          ${days.map(day => html`<option value=${day}>${C.mdw(day)}</option>`)}</select>`)}
        ${field(O.period, html`<select class="tt-select" value=${rs.period} disabled=${!!rs.busy || rs.scope !== 'period'} onChange=${e => set({ period: Number(e.currentTarget.value) })}>
          ${[1, 2, 3, 4, 5, 6, 7, 8].map(n => html`<option value=${n}>${X.period(n)}</option>`)}</select>`)}`}<//>`;
  }

  const weekdayNear = (v, week) => (C.weekday(v.today) >= 1 && C.weekday(v.today) <= 5 && v.term && v.today >= v.term.start && v.today <= v.term.end ? v.today : week);
  const numbers = (from, to) => Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);
  const pickNum = (label, value, list, set, text, off) => html`<select class="tt-select tt-short" aria-label=${label} value=${value} disabled=${off} onChange=${e => set(Number(e.currentTarget.value))}>
    ${list.map(n => html`<option value=${n}>${text(n)}</option>`)}</select>`;
  /* ---------- 일괄 배정하기 (cover-10): the lessons of a day go to the homeroom teachers, the subject's teachers or stay ---------- */
  function DBatch({ p }) {
    const { v, week } = p, B = CV.batch, grades = C.grades(v);
    const [f, setF] = useState({ day: weekdayNear(v, week), g1: grades[0], g2: grades[grades.length - 1], p1: 1, p2: 7, to: 'homeroom', subject: '', counted: true });
    const [seen, setSeen] = useState(null);           // the popup: { busy } | { preview } | { done } | { error }
    const set = (k, val) => setF(old => ({ ...old, [k]: val }));
    if (!v.term) return html`<${M.Nothing} p=${p} />`;
    const subjects = [...new Set((v.planner?.demands || []).map(d => d.subject).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ko'));
    const payload = () => ({ day: f.day, grades: [Math.min(f.g1, f.g2), Math.max(f.g1, f.g2)], periods: [Math.min(f.p1, f.p2), Math.max(f.p1, f.p2)], to: f.to,
      ...(f.subject ? { subject: f.subject } : {}), counted: !!f.counted });
    const failed = done => (done.error === 'grades' ? B.allGrades : done.error === 'same' ? B.none : p.words(done.error));
    const preview = async () => {
      if (f.to === 'subject' && !f.subject) { p.say(B.needSubject); return; }
      setSeen({ busy: true });
      const done = await p.query('coverBatchPreview', payload());
      setSeen(done.ok ? { preview: done.result } : lost(done.error) ? null : { error: failed(done) });
    };
    const run = async () => {
      setSeen({ ...seen, busy: true });
      const done = await p.write('coverBatch', payload());
      setSeen(done.ok ? { done: done.result?.count || 0 } : lost(done.error) ? null : { error: failed(done) });
    };
    const pv = seen?.preview;
    const nowOf = r => [r.subject, r.teacherName].filter(Boolean).join(' · ');
    const rowsTable = (rows, last, lastHead) => html`<div class="tt-tl tt-poplist"><table class="wk-table tt-cv"><thead><tr><th class="c-p">${B.head.period}</th><th class="c-k">${B.head.klass}</th><th>${B.head.now}</th><th>${lastHead}</th></tr></thead>
      <tbody>${rows.map(r => html`<tr><td>${r.period}</td><td>${groupsText(r)}</td><td class="tt-cut" title=${nowOf(r)}>${nowOf(r)}</td><td class="tt-cut" title=${last(r)}>${last(r)}</td></tr>`)}</tbody></table></div>`;
    return html`<${Card} title=${X.menu.dbatch}>
        <div class="tt-two">
          <div>${field(B.day, html`<input type="date" class="tt-input" min=${v.term.start} max=${v.term.end} value=${f.day} onInput=${e => set('day', e.currentTarget.value)} />`)}
            ${field(B.grades, html`<span class="tt-inline">${pickNum(B.grades + ' ' + B.from, f.g1, grades, val => set('g1', val), X.plan.gradeOf)}<${Sub}>–<//>${pickNum(B.grades + ' ' + B.until, f.g2, grades, val => set('g2', val), X.plan.gradeOf)}</span>`)}
            ${field(B.periods, html`<span class="tt-inline">${pickNum(B.periods + ' ' + B.from, f.p1, numbers(1, 8), val => set('p1', val), X.period)}<${Sub}>–<//>${pickNum(B.periods + ' ' + B.until, f.p2, numbers(1, 8), val => set('p2', val), X.period)}</span>`)}</div>
          <div>${field(B.to, html`<select class="tt-select" value=${f.to} onChange=${e => set('to', e.currentTarget.value)}>
              <option value="homeroom">${B.homeroom}</option><option value="subject">${B.subjectTeacher}</option><option value="all">${B.all}</option></select>`)}
            ${field(B.subject, html`<select class="tt-select" value=${f.subject} onChange=${e => set('subject', e.currentTarget.value)}>
              <option value="">${B.keep}</option><option value=${B.study}>${B.study}</option>${subjects.filter(s => s !== B.study).map(s => html`<option value=${s}>${s}</option>`)}</select>`)}
            <label class="tt-check"><input type="checkbox" checked=${f.counted} onChange=${e => set('counted', e.currentTarget.checked)} /><span>${CV.counted}</span></label></div>
        </div>
        <div class="tt-rowb"><${Btn} primary disabled=${p.off} onClick=${preview}>${B.preview}<//></div>
      <//>
      ${seen ? html`<${Popup} title=${X.menu.dbatch} size="mid" busy=${!!seen.busy} onClose=${() => setSeen(null)}
        foot=${pv && !seen.busy ? html`<${Btn} data-autofocus onClick=${() => setSeen(null)}>${X.cancel}<//><${Btn} primary disabled=${p.off || !pv.count} onClick=${run}>${B.run}<//>`
          : html`<${Btn} primary data-autofocus disabled=${!!seen.busy} onClick=${() => setSeen(null)}>${X.close}<//>`}>
        ${seen.error ? html`<${Why} tone="warn">${seen.error}<//>` : seen.done != null ? html`<p class="tt-say">${B.done(seen.done)}</p>`
          : !pv ? html`<p class="tt-sub" role="status">${SW.finding}</p>` : html`
            <h4 class="tt-h4">${B.will}<small>${pv.count}</small></h4>
            ${pv.rows.length ? rowsTable(pv.rows, r => [r.toSubject, r.to].filter(Boolean).join(' · '), B.head.next) : html`<p class="tt-sub">${B.none}</p>`}
            ${pv.left.length ? html`<h4 class="tt-h4">${B.left}<small>${pv.leftCount}</small></h4>${rowsTable(pv.left, r => B.why[r.why] || '', '')}` : null}`}<//>` : null}`;
  }

  /* ---------- 특별보강 일괄배정 (cover-10): the cells of a day are filled one by one, then assigned in one command ---------- */
  function SBatch({ p }) {
    const { v, week } = p, T = CV.table, grades = C.grades(v);
    const [day, setDay] = useState('');
    const [grade, setGrade] = useState(0);
    const [picks, setPicks] = useState({});           // lesson id → the choice of its popup
    const [counted, setCounted] = useState(true);
    const [pop, setPop] = useState(null);
    const [res, setRes] = useState(null);             // the popup after [일괄 배정하여라]: { busy } | { done } | { lines, again }
    const file = useRef(null);
    if (!v.term) return html`<${M.Nothing} p=${p} />`;
    const all = rowsOf(v), byId = new Map(all.map(l => [l.id, l]));
    const days = [0, 1, 2, 3, 4].map(i => C.add(week, i));
    const shownDay = days.includes(day) ? day : days.includes(v.today) ? v.today : days[0];
    // The grade shown first is the first one that has lessons.
    const g = grades.includes(grade) ? grade : grades.find(x => all.some(l => l.grade === x)) || grades[0];
    const rows = all.filter(l => l.day === shownDay && l.grade === g);
    const classes = [...new Set(rows.flatMap(l => C.groupsOf(l)))].sort((a, b) => a - b);
    const periods = numbers(1, Math.max(7, ...rows.map(l => l.period)));
    const chosen = Object.entries(picks).filter(([id]) => byId.has(id));
    const native = !!window.pywebview;
    const cellText = l => { const c = picks[l.id]; return c ? [c.teacherName || CV.none, c.subject].join(' · ') : [l.subject, names(l)].join(' · '); };
    const run = async force => {
      if (!chosen.length) { p.say(T.none); return; }
      setRes({ busy: true });
      const items = chosen.map(([, c]) => ({ lesson: c.lesson, absent: c.absent, teacher: c.teacher, subject: c.subject, room: c.room }));
      const done = await p.write('coverSet', { items, counted, ...(force ? { force: true } : {}) });
      if (done.ok) { setPicks({}); setRes({ done: done.result?.count ?? items.length }); return; }
      if (lost(done.error)) { setRes(null); return; }
      const at = byId.get(items[done.detail?.index]?.lesson), where = at ? [slotOf(at), classLabel(at), at.subject].join(' ') : '';
      if (done.error === 'marked') setRes({ lines: [CV.forbidLine], again: () => run(true) });
      else setRes({ lines: [[where, coverRefusal(p, done)].filter(Boolean).join(' · ')] });
    };
    const save = () => {
      if (!chosen.length) { p.say(T.none); return; }
      const data = { kind: 'tm-cover-batch', v: 1, items: chosen.map(([id, c]) => { const l = byId.get(id);
        return { weekday: C.weekday(l.day), period: l.period, grade: l.grade, group: l.group, absent: c.absent, teacher: c.teacher, teacherName: c.teacherName, subject: c.subject, room: c.room }; }) };
      const a = document.createElement('a'), url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
      a.href = url; a.download = T.file + ' ' + week + '.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      p.say(T.saved);
    };
    const load = async e => {
      const f = e.currentTarget.files && e.currentTarget.files[0];
      e.currentTarget.value = '';
      if (!f) return;
      let data = null;
      try { data = JSON.parse(await f.text()); } catch (_) { data = null; }
      if (!data || data.kind !== 'tm-cover-batch' || !Array.isArray(data.items) || data.items.length > 400) { p.say(T.unread); return; }
      const next = { ...picks };
      let ok = 0, miss = 0;
      for (const it of data.items) {
        const at = it && Number.isInteger(it.weekday) ? C.add(week, it.weekday - 1) : '';
        const l = all.find(x => x.day === at && x.period === it.period && x.grade === it.grade && C.groupsOf(x).includes(it.group));
        const fine = l && C.team(l).some(a => a.teacher === it.absent) && typeof it.subject === 'string' && typeof it.room === 'string'
          && (it.teacher === null || (it.teacher && typeof it.teacher.teacher === 'string' && typeof it.teacher.post === 'string'));
        if (!fine) { miss++; continue; }
        next[l.id] = { lesson: l.id, absent: it.absent, teacher: it.teacher ? { teacher: it.teacher.teacher, post: it.teacher.post } : null,
          teacherName: typeof it.teacherName === 'string' ? it.teacherName.slice(0, 40) : '', subject: it.subject.slice(0, 36), room: it.room.slice(0, 36) };
        ok++;
      }
      setPicks(next);
      p.say(T.loaded(ok, miss));
    };
    const items = [
      { text: T.save, off: native, why: T.noFile, say: p.say, run: save },
      { text: T.load, off: native, why: T.noFile, say: p.say, run: () => file.current && file.current.click() },
      { line: true },
      { text: T.clear, off: !chosen.length, why: T.none, say: p.say, run: () => setPicks({}) }];
    return html`<${Card}>
        <${WeekHead} v=${v} week=${week} move=${p.move}>
          <select class="tt-select tt-short" aria-label=${O.day} value=${shownDay} onChange=${e => setDay(e.currentTarget.value)}>${days.map(d => html`<option value=${d}>${C.mdw(d)}</option>`)}</select>
          ${pickNum(X.hours.grade, g, grades, setGrade, X.plan.gradeOf)}<//>
        <div class="tt-tl tt-sbatch"><table class="wk-table tt-cv"><thead><tr><th class="c-p">${CV.head.period}</th>${classes.map(n => html`<th>${X.classShort(g, n)}</th>`)}</tr></thead>
          <tbody>${periods.map(n => html`<tr><td>${n}</td>${classes.map(c => {
            const l = rows.find(x => x.period === n && C.groupsOf(x).includes(c));
            if (!l) return html`<td></td>`;
            const text = cellText(l), why = l.day < v.today ? O.why.past : '';
            return html`<td class=${picks[l.id] ? 'sel' : ''}><button type="button" class="tt-cellbtn tt-cut" disabled=${!!why || p.off} title=${why || text}
              aria-label=${[X.period(n), X.classShort(g, c), text].join(' ')} onClick=${() => setPop(l)}>${text}</button></td>`;
          })}</tr>`)}</tbody></table></div>
        <div class="tt-rowb tt-nowrap"><${Sub}>${T.filled(chosen.length)}<//><span class="tt-sp"></span>
          <label class="tt-check"><input type="checkbox" checked=${counted} onChange=${e => setCounted(e.currentTarget.checked)} /><span>${CV.counted}</span></label>
          <${More} items=${items} label=${X.menu.sbatch} />
          <${Btn} primary disabled=${p.off || !chosen.length} onClick=${() => run(false)}>${T.run}<//></div>
        <input type="file" accept=".json,application/json" hidden ref=${file} onChange=${load} />
      <//>
      ${pop ? html`<${CoverPop} key=${pop.id} p=${p} lesson=${pop} preset=${picks[pop.id]} onPick=${c => { setPicks({ ...picks, [pop.id]: c }); setPop(null); }} close=${() => setPop(null)} />` : null}
      ${res ? html`<${Popup} title=${res.again ? CV.forbidTitle : res.lines ? CV.refusedTitle : X.menu.sbatch} busy=${!!res.busy} onClose=${() => setRes(null)}
        foot=${res.again ? html`<${Btn} data-autofocus onClick=${() => setRes(null)}>${X.cancel}<//><${Btn} primary disabled=${p.off} onClick=${res.again}>${CV.force}<//>`
          : html`<${Btn} primary data-autofocus disabled=${!!res.busy} onClick=${() => setRes(null)}>${X.close}<//>`}>
        ${res.lines ? res.lines.map(t => html`<p class="tt-say">${t}</p>`) : res.done != null ? html`<p class="tt-say">${T.done(res.done)}</p>` : html`<p class="tt-sub" role="status">${SW.finding}</p>`}<//>` : null}`;
  }

  /* ---------- 수업없는 교사열람 (week-07): who has no lesson at a time; nothing is ranked (cover-07 is not decided) ---------- */
  function Free({ p }) {
    const { v, week } = p, F = CV.free;
    const [f, setF] = useState({ day: weekdayNear(v, week), period: 1, run: 1, mode: 'free', teachers: [] });
    const [seen, setSeen] = useState(null);           // { busy, result } | { error }
    const [choose, setChoose] = useState(false);
    const turn = useRef(0);
    const set = (k, val) => setF(old => ({ ...old, [k]: val }));
    useEffect(() => {
      if (!v.term) return;
      const mine = ++turn.current;
      setSeen(old => ({ ...(old || {}), busy: true }));
      p.query('freeTeachers', { day: f.day, period: f.period, run: f.run, mode: f.mode, ...(f.mode === 'picked' ? { teachers: f.teachers } : {}) }).then(done => {
        if (mine !== turn.current) return;
        setSeen(done.ok ? { result: done.result } : { error: p.words(done.error) });
      });
    }, [f.day, f.period, f.run, f.mode, f.teachers.join(' '), v.version]);
    if (!v.term) return html`<${M.Nothing} p=${p} />`;
    const r = seen?.result, rooms = r?.mode === 'rooms', rows = r ? (rooms ? r.rooms : r.teachers) || [] : [];
    const cols = numbers(1, r?.periods || 7), wanted = numbers(f.period, f.period + f.run - 1);
    const staff = v.staff || [];
    const flip = id => set('teachers', f.teachers.includes(id) ? f.teachers.filter(x => x !== id) : [...f.teachers, id]);
    const cellOf = (row, n) => { const c = (row.cells || []).find(x => x.period === n); return !c ? '' : c.busy ? X.day.busy : [c.subject, groupsText(c)].join(' '); };
    const sheets = () => (rows.length ? [{ title: X.menu.free, sub: TT.View.subOf(p, C.mdw(f.day) + ' ' + X.period(f.period) + ' · ' + F[f.mode]), head: [rooms ? F.room : F.teacher, ...cols.map(String)],
      rows: rows.map(row => [[rooms ? row.room : row.teacherName, row.forbid ? F.forbid : ''], ...cols.map(n => cellOf(row, n))]) }] : []);
    return html`<${Card} title=${X.menu.free}>
        <div class="tt-week tt-week2">
          <input type="date" class="tt-input tt-date" aria-label=${F.day} min=${v.term.start} max=${v.term.end} value=${f.day} onInput=${e => { if (e.currentTarget.value) set('day', e.currentTarget.value); }} />
          ${pickNum(F.period, f.period, numbers(1, 8), val => set('period', val), X.period)}
          <${Sub}>${F.run}<//>${pickNum(F.run, f.run, numbers(1, 4), val => set('run', val), n => n)}
          <select class="tt-select" aria-label=${F.mode} value=${f.mode} onChange=${e => set('mode', e.currentTarget.value)}>
            <option value="free">${F.free}</option><option value="busy">${F.busy}</option><option value="rooms">${F.rooms}</option><option value="picked">${F.picked}</option></select>
          <span class="tt-sp"></span><${Btn} disabled=${f.mode !== 'picked'} onClick=${() => setChoose(true)}>${F.pick}${f.teachers.length ? ' ' + f.teachers.length : ''}<//>
          <${More} items=${TT.View.items(p, sheets, rooms ? 'room' : 'teacher')} />
        </div>
        ${seen?.error ? html`<${Why} tone="warn">${seen.error}<//>` : null}
        <div class="tt-tl tt-freebox" aria-busy=${seen?.busy ? 'true' : 'false'}><table class="wk-table tt-cv"><thead><tr><th class="c-name">${rooms ? F.room : F.teacher}</th>${cols.map(n => html`<th class=${wanted.includes(n) ? 'sel' : ''}>${n}</th>`)}</tr></thead>
          <tbody>${rows.map(row => html`<tr><td class="tt-cut" title=${rooms ? row.room : row.teacherName}>${rooms ? row.room : row.teacherName}${row.forbid ? html` <${Sub}>${F.forbid}<//>` : null}</td>
            ${cols.map(n => { const t = cellOf(row, n); return html`<td class=${'tt-cut' + (wanted.includes(n) ? ' sel' : '')} title=${t || null}>${t}</td>`; })}</tr>`)}
            ${r && !rows.length ? html`<tr><td colspan=${cols.length + 1} class="tt-sub">${rooms ? F.noRoom : F.noTeacher}</td></tr>` : null}
            ${!r && !seen?.error ? html`<tr><td colspan=${cols.length + 1} class="tt-sub" role="status">${SW.finding}</td></tr>` : null}</tbody></table></div>
      <//>
      ${choose ? html`<${Popup} title=${F.pickTitle} onClose=${() => setChoose(false)} foot=${html`<${Btn} primary data-autofocus onClick=${() => setChoose(false)}>${X.close}<//>`}>
        <div class="tt-picks tt-pickbox">${staff.map(t => html`<label class="tt-check"><input type="checkbox" checked=${f.teachers.includes(t.id)} onChange=${() => flip(t.id)} /><span>${t.name}</span></label>`)}</div><//>` : null}`;
  }

  /* ---------- 특별보강 교사목록 (cover-08): one line a cover, and how often each teacher covered ---------- */
  function Covers({ p }) {
    const { v } = p, K = CV.list;
    const [f, setF] = useState({ from: v.term?.start || '', to: v.term?.end || '' });
    const [seen, setSeen] = useState(null);
    const turn = useRef(0);
    useEffect(() => {
      if (!v.term || !f.from || !f.to) return;
      const mine = ++turn.current;
      p.query('coverList', { from: f.from, to: f.to }).then(done => { if (mine === turn.current) setSeen(done.ok ? { result: done.result } : { error: p.words(done.error) }); });
    }, [f.from, f.to, v.version]);
    if (!v.term) return html`<${M.Nothing} p=${p} />`;
    const r = seen?.result, rows = r?.rows || [], totals = r?.totals || [];
    const date = key => html`<input type="date" class="tt-input tt-date" aria-label=${K[key]} min=${v.term.start} max=${v.term.end} value=${f[key]}
      onInput=${e => { const val = e.currentTarget.value; if (val) setF(old => ({ ...old, [key]: val })); }} />`;
    const span = TT.View.subOf(p, C.mdw(f.from) + ' – ' + C.mdw(f.to));
    const sheets = () => (rows.length ? [{ title: X.menu.covers, sub: span, head: [K.head.teacher, K.head.day, K.head.period, K.head.klass, K.head.subject, K.head.absent, ''],
      rows: rows.map(x => [x.teacherName || CV.none, C.mdw(x.day), String(x.period), groupsText(x), x.subject, x.absentName, x.counted ? '' : K.uncounted]) },
      { title: K.totals, sub: span, head: [K.head.teacher, K.head.count], rows: totals.map(t => [t.teacherName, CV.count(t.count)]) }] : []);
    return html`<div class="tt-cols"><${Card} title=${X.menu.covers} small=${r ? r.count : ''}>
        <div class="tt-week tt-week2">${date('from')}<${Sub}>–<//>${date('to')}<span class="tt-sp"></span><${More} items=${TT.View.items(p, sheets, 'teacher')} /></div>
        ${seen?.error ? html`<${Why} tone="warn">${seen.error}<//>` : null}
        <div class="tt-tl tt-freebox"><table class="wk-table tt-cv"><thead><tr><th class="c-name">${K.head.teacher}</th><th class="c-d">${K.head.day}</th><th class="c-p">${K.head.period}</th><th class="c-k">${K.head.klass}</th>
            <th>${K.head.subject}</th><th class="c-name">${K.head.absent}</th><th class="c-note"></th></tr></thead>
          <tbody>${rows.map(x => html`<tr><td class="tt-cut" title=${x.teacherName || CV.none}>${x.teacherName || CV.none}</td><td>${C.mdw(x.day)}</td><td>${x.period}</td><td>${groupsText(x)}</td>
              <td class="tt-cut" title=${x.subject}>${x.subject}</td><td class="tt-cut" title=${x.absentName}>${x.absentName}</td><td class="tt-cut">${x.counted ? '' : K.uncounted}</td></tr>`)}
            ${r && !rows.length ? html`<tr><td colspan="7" class="tt-sub">${K.none}</td></tr>` : null}
            ${!r && !seen?.error ? html`<tr><td colspan="7" class="tt-sub" role="status">${SW.finding}</td></tr>` : null}</tbody></table></div>
      <//>
      <${Card} cls="tt-side" title=${K.totals}>
        <div class="tt-tl tt-freebox"><table class="wk-table tt-cv"><thead><tr><th>${K.head.teacher}</th><th class="c-h n">${K.head.count}</th></tr></thead>
          <tbody>${totals.map(t => html`<tr><td class="tt-cut" title=${t.teacherName}>${t.teacherName}</td><td class="n">${CV.count(t.count)}</td></tr>`)}
            ${r && !totals.length ? html`<tr><td colspan="2" class="tt-sub">${CV.noLines}</td></tr>` : null}</tbody></table></div>
      <//></div>`;
  }

  /* ---------- 수업 시수: 기간 시수 and 누계 are separate columns ---------- */
  function Hours({ p }) {
    const { v } = p;
    const term = v.term;
    const [f, setF] = useState(() => ({ from: term ? term.start : '', to: term ? (v.today > term.end ? term.end : v.today < term.start ? term.start : v.today) : '', since: term ? term.start : '', grade: 0 }));
    const [report, setReport] = useState(null);
    const [hourSort, setHourSort] = useState({});
    const set = (k, val) => setF(old => ({ ...old, [k]: val }));
    if (!term) return html`<${M.Nothing} p=${p} />`;
    const grades = [...new Set((v.published || []).map(l => l.grade))].sort((a, b) => a - b);
    const body = extra => ({ from: f.from, to: f.to, cumulativeFrom: f.since, ...(f.grade ? { grade: f.grade } : {}), source: 'published', ...extra });
    const who = id => (v.staff || []).find(t => t.id === id)?.name || '';
    const run = async () => {
      const done = await p.query('report', body());
      if (done.ok) setReport({ ...done.result,
        byClass: [...done.result.byClass].sort((a, b) => a.grade - b.grade || a.group - b.group || a.subject.localeCompare(b.subject, 'ko')),
        byTeacher: [...done.result.byTeacher].sort((a, b) => who(a.teacher).localeCompare(who(b.teacher), 'ko')) });
      else if (done.error !== 'failed') p.say(p.words(done.error));
    };
    const classOf = r => X.classShort(r.grade, r.group) + ' · ' + r.subject;
    const colsOf = label => ({ name: { type: 'text', get: label }, hours: { type: 'num', get: r => r.hours }, cumulative: { type: 'num', get: r => r.cumulative } });
    const table = (title, rows, label, id) => { const cols = colsOf(label);
      return html`<table class="tt-ba num"><thead><tr>${heads(cols, hourSort[id], next => setHourSort(old => ({ ...old, [id]: next })), [['name', title], ['hours', H.period], ['cumulative', H.cumulative]])}</tr></thead>
      <tbody>${TS.rows(rows, cols, hourSort[id]).map(r => html`<tr><td class="nm">${label(r)}</td><td>${r.hours}</td><td>${r.cumulative}</td></tr>`)}</tbody></table>`; };
    // The rows as they are on screen, in the order the columns were sorted into.
    const sheet = (title, rows, label, id) => ({ title: X.menu.hours + ' ' + title, sub: TT.View.subOf(p, C.mdw(f.from) + ' – ' + C.mdw(f.to)), head: [title, H.period, H.cumulative],
      rows: TS.rows(rows, colsOf(label), hourSort[id]).map(r => [label(r), String(r.hours), String(r.cumulative)]) });
    const sheets = () => (report ? [sheet(H.classSubject, report.byClass, classOf, 'class'), sheet(H.teacher, report.byTeacher, r => who(r.teacher), 'teacher')] : []);
    return html`<${Card}>
        <div class="tt-week"><${Sub}>${H.range}<//>
          <input type="date" class="tt-input tt-date" aria-label=${PB.from} min=${term.start} max=${term.end} value=${f.from} onInput=${e => set('from', e.currentTarget.value)} /><${Sub}>–<//>
          <input type="date" class="tt-input tt-date" aria-label=${PB.to} min=${term.start} max=${term.end} value=${f.to} onInput=${e => set('to', e.currentTarget.value)} />
          <${Sub}>${H.cumulativeFrom}<//>
          <input type="date" class="tt-input tt-date" aria-label=${H.cumulativeFrom} min=${term.start} max=${term.end} value=${f.since} onInput=${e => set('since', e.currentTarget.value)} />
          <select class="tt-select tt-short" aria-label=${H.grade} value=${f.grade} onChange=${e => set('grade', Number(e.currentTarget.value))}>
            <option value="0">${H.allGrades}</option>${grades.map(g => html`<option value=${g}>${PB.gradeOf(g)}</option>`)}</select>
          <${Btn} primary disabled=${p.off} onClick=${run}>${H.run}<//><span class="tt-sp"></span>
          <${More} items=${TT.View.items(p, sheets, 'class')} /></div>
        ${report ? html`<div class="tt-two top">${table(H.classSubject, report.byClass, classOf, 'class')}
          ${table(H.teacher, report.byTeacher, r => who(r.teacher), 'teacher')}</div>` : html`<p class="tt-sub">${H.hint}</p>`}
      <//>`;
  }

  /* ---------- 작업 기록 ----------
     exchange-19: lines are undone in any order, with tick boxes and 전체 선택. A line that a later line was built on can
     only be undone with it (`links`, the server's): ticking it ticks those too and the head says how many; taking one
     of those out takes the earlier line out with it. The server undoes the newest first, uploads and tells the
     teachers. exchange-23: the opened line shows who has read the change. */
  function Log({ p }) {
    const { v } = p;
    const [open, setOpen] = useState(0);
    const [sel, setSel] = useState([]);              // the versions that will be undone
    const [own, setOwn] = useState([]);              // those of them the person ticked (the others came as links)
    const [ask, setAsk] = useState(null);            // the popup of [되돌리기]: { busy, done, error }
    const [reason, setReason] = useState('');
    const rows = v.history || [];
    // A school administrator without a role gets the record of role assignments instead; with a role, the work record
    // and the role assignments below it (roleHistory, owner 2026-12-14). An older server sends only the former.
    const note = v.admin && !v.roleHistory ? html`<p class="tt-sub tt-above">${L.admin}</p>` : null;
    const roleRows = v.roleHistory || [];
    if (!rows.length && !roleRows.length) return html`${note}<${Empty}>${L.empty}<//>`;
    const role = e => e.action === 'grant' || e.action === 'revoke';
    const grant = g => !g ? X.none : [Object.keys(X.role.job).filter(k => g[k] === true).map(k => X.role.job[k]).join(' · '),
      g.grade ? X.plan.gradeOf(g.grade) : L.allGrades, g.start && g.end ? C.md(g.start) + ' – ' + C.md(g.end) : ''].filter(Boolean).join(' · ');
    const title = e => e.action === 'decide' ? (e.status === 'approved' ? (e.kind === 'cover' ? L.decided.coverApproved : L.decided.swapApproved) : L.decided.rejected)
      : e.action === 'process' && e.kind === 'cover' ? L.action.coverProcess : L.action[e.action] || e.action;
    const about = e => {
      if (role(e)) return e.target || '';
      const l = (e.after || [])[0] || (e.before || [])[0] || e.lesson;
      const n = new Set([...(e.before || []), ...(e.after || [])].map(x => x.id)).size;
      const r = !l && e.request ? (v.requests || []).find(x => x.id === e.request) : null;
      if (r) return deskLine(v, r);
      if (e.mark) return [C.mdw(e.mark.day) + ' ' + X.period(e.mark.period), e.mark.teacherName || '', L.mark(e.mark)].filter(Boolean).join(' · ');
      // A line of 요일별시수 or 일일 일과시간 names its date and grades (what it set is kept as 'day/<date>/<grade>').
      const set = Object.keys(e.settings || {}).filter(k => k.startsWith('day/')).map(k => k.split('/'));
      const days = [...new Set(set.map(k => k[1]))].sort(), grades = [...new Set(set.map(k => Number(k[2])))].sort((a, b) => a - b);
      if (days.length) return [days.map(d => C.mdw(d)).join(', '), grades.map(g => X.plan.gradeOf(g)).join(' · '), n ? L.lessons(n) : ''].filter(Boolean).join(' · ');
      return [l ? slotOf(l) + ' · ' + classLabel(l) + ' ' + l.subject : '', n > 1 ? L.lessons(n) : ''].filter(Boolean).join(' · ');
    };
    const byVersion = new Map(rows.map(e => [e.version, e]));
    const can = e => !!e && !role(e) && e.recoverable === true;
    // A line and every later line it cannot be undone without.
    const withLinks = version => {
      const out = new Set(), walk = n => { if (out.has(n)) return; out.add(n); for (const m of byVersion.get(n)?.links || []) walk(m); };
      walk(version);
      return [...out];
    };
    const live = sel.filter(n => can(byVersion.get(n))), mine = own.filter(n => live.includes(n));
    const tick = e => {
      if (live.includes(e.version)) {
        // Out with it go the lines that need it.
        const gone = live.filter(n => withLinks(n).includes(e.version));
        setSel(live.filter(n => !gone.includes(n)));
        setOwn(mine.filter(n => !gone.includes(n)));
        if (gone.length > 1) p.say(L.unlinked(gone.length - 1));
      } else {
        setSel([...new Set([...live, ...withLinks(e.version)])]);
        setOwn([...new Set([...mine, e.version])]);
      }
    };
    const every = rows.filter(can).map(e => e.version);
    const allOn = every.length > 0 && every.every(n => live.includes(n));
    const tickAll = () => { setSel(allOn ? [] : every); setOwn(allOn ? [] : every); };
    const linked = live.length - mine.length;
    const undo = async () => {
      setAsk({ busy: true });
      const done = await p.write('restore', { versions: [...live].sort((a, b) => b - a), ...(reason.trim() ? { reason: reason.trim() } : {}) });
      if (done.ok) { setAsk({ done: true }); setSel([]); setOwn([]); setReason(''); setOpen(0); }
      else if (['lost', 'gone', 'signin'].includes(done.error)) setAsk(null);
      else setAsk({ error: done.error === 'stale' ? L.changed : p.words(done.error) });
    };
    const stop = () => setAsk(null);
    const pop = ask ? html`<${Popup} title=${L.undo} busy=${!!ask.busy} onClose=${stop}
      foot=${ask.done || ask.error ? html`<${Btn} primary data-autofocus onClick=${stop}>${X.close}<//>`
        : html`<${Btn} data-autofocus disabled=${!!ask.busy} onClick=${stop}>${X.cancel}<//><${Btn} primary disabled=${p.off || !!ask.busy || !live.length} onClick=${undo}>${L.undo}<//>`}>
      ${ask.done ? html`<p class="tt-say">${L.undone}</p>` : ask.error ? html`<${Why} tone="warn">${ask.error}<//>` : html`<p class="tt-say">${L.undoAsk(live.length)}</p>
        ${linked > 0 ? html`<p class="tt-sub">${L.linked(linked)}</p>` : null}
        ${field(X.reasonOptional, input(reason, setReason, { maxlength: 240 }))}`}<//>` : null;
    const body = e => {
      if (role(e)) return html`<${KV} rows=${[[X.ba.before, grant(e.previous)], [X.ba.after, grant(e.assigned)]]} />`;
      const ids = [...new Set([...(e.before || []), ...(e.after || [])].map(l => l.id))];
      const find = (list, id) => (list || []).find(l => l.id === id);
      const lines = ids.slice(0, 12).map(id => {
        const b = find(e.before, id), a = find(e.after, id), l = a || b;
        // A lesson whose subject changed (a cover with 자습) shows the subject on each side.
        const turned = !!a && !!b && a.subject !== b.subject;
        const show = x => x ? [slotOf(x), turned ? x.subject : '', names(x), x.room].filter(Boolean).join(' · ') : '';
        return [turned ? classLabel(l) : l.subject + ' · ' + classLabel(l), b ? show(b) : X.ba.added, a ? show(a) : X.ba.gone];
      });
      return html`${lines.length ? html`<${BA} head=${[X.ba.what, X.ba.before, X.ba.after]} rows=${lines} />` : null}
        ${(e.readers || []).length ? html`<div class="tt-picks">${e.readers.map(r => html`<span>${r.teacherName} <${Chip} tone=${r.read ? 'ok' : ''}>${r.read ? L.read : L.unread}<//></span>`)}</div>` : null}
        ${e.reversedBy ? html`<p class="tt-sub">${L.reversed}</p>` : null}
        ${['process', 'swapNow'].includes(e.action) && e.request && !e.reversedBy ? html`<div class="tt-rowb left"><button type="button" class="tt-link" onClick=${() => p.go('desk', { request: e.request })}>${O.toDesk}</button></div>`
          : e.draftChange && e.before && !['process', 'swapNow', 'swapCancel'].includes(e.action) && !e.recoverable && !e.reversedBy ? html`<${Why}>${L.cannot}<//>` : null}`;
    };
    const draw = pickable => e => {
      const side = [e.actor, e.reason ? L.reason(e.reason) : ''].filter(Boolean).join(' · ');
      return html`<${Row} key=${e.version} open=${open === e.version} toggle=${() => setOpen(open === e.version ? 0 : e.version)}
        lead=${pickable ? html`<label class="tt-check tt-lead" title=${can(e) ? null : L.cannot}><input type="checkbox" aria-label=${L.pick + ' · ' + title(e) + ' ' + about(e)}
          disabled=${p.off || !can(e)} checked=${live.includes(e.version)} onChange=${() => tick(e)} /></label>` : null}
        kind=${title(e)} text=${about(e)} chips=${html`<span class="tt-sub" title=${side}>${side}</span>`} time=${C.stamp(e.at)}>${body(e)}<//>`;
    };
    return html`${note}${pop}${rows.length ? html`<${Card}>
        <div class="tt-week tt-nowrapline"><label class=${'tt-check' + (every.length ? '' : ' off')}><input type="checkbox" disabled=${p.off || !every.length} checked=${allOn} onChange=${tickAll} /><span>${L.all}</span></label>
          <${Sub}>${linked > 0 ? L.linked(linked) : ''}<//><span class="tt-sp"></span>
          <${Btn} primary disabled=${p.off || !live.length} onClick=${() => setAsk({})}>${L.undo}<//></div>
        <${Pages} rows=${rows} draw=${draw(true)} /><//>` : html`<${Empty}>${L.empty}<//>`}
      ${roleRows.length ? html`<${Card} title=${L.roles}><${Pages} rows=${roleRows} draw=${draw(false)} /><//>` : null}`;
  }

  /* ---------- 하루와 한 주 바꾸기 (step 3 part 4; week-06, -09, -13, -15, -28) ----------
     Every change of a date is read first (`dayPreview`: the same function on the server, nothing written): the popup
     names what is concerned, then [실행] sends the change. A change that concerns nothing is sent at once. */
  const DY = X.day;
  const dayWhy = (p, done) => {
    const why = done.detail?.why;
    return done.error === 'same' ? DY.why.same : done.error === 'conflict' && DY.why[why] ? DY.why[why] : done.error === 'stale' && why === 'leftover' ? DY.why.leftover : p.words(done.error);
  };
  const concernedText = r => r.busy ? DY.busy : r.kind === 'booking' ? [r.room, r.teacherName].filter(Boolean).join(' · ') : [r.subject, r.teacherName].filter(Boolean).join(' · ');
  function ConcernedTable({ rows }) {
    return html`<div class="tt-tl tt-poplist"><table class="wk-table tt-cv"><thead><tr><th class="c-kind">${DY.head.kind}</th><th class="c-d">${DY.head.day}</th><th class="c-p">${DY.head.period}</th><th class="c-k">${DY.head.klass}</th><th>${DY.head.what}</th></tr></thead>
      <tbody>${rows.map(r => { const t = concernedText(r); return html`<tr><td>${DY.kind[r.kind] || ''}${r.gone ? ' · ' + DY.gone : ''}</td><td>${C.mdw(r.day)}</td><td>${r.period}</td>
        <td>${r.groups && r.groups.length ? groupsText(r) : ''}</td><td class="tt-cut" title=${t}>${t}</td></tr>`; })}</tbody></table></div>`;
  }
  // ask(what, payload, { title, ok, toast, words, after }) -> the popup element is `pop`.
  function usePreview(p) {
    const [seen, setSeen] = useState(null);           // { title, busy } | { ..., result } | { ..., error } | { ..., done }
    const send = async ({ result: _shown, ...job }) => {
      setSeen({ ...job, busy: true });
      const done = await p.write(job.what, job.payload);
      if (lost(done.error)) { setSeen(null); return; }
      if (!done.ok) { setSeen({ ...job, error: (job.words && job.words(done)) || dayWhy(p, done) }); return; }
      if (job.after) job.after(done);
      if (job.toast) { setSeen(null); p.say(job.ok); } else setSeen({ ...job, done: job.ok });
    };
    const ask = async (what, payload, more = {}) => {
      const job = { what, payload, ...more };
      setSeen({ ...job, busy: true });
      const done = await p.query('dayPreview', { what, payload });
      if (lost(done.error)) { setSeen(null); return; }
      if (!done.ok) { setSeen({ ...job, error: (job.words && job.words(done)) || dayWhy(p, done) }); return; }
      const r = done.result || {};
      // Nothing is concerned: the change is made at once.
      if (!(r.concerned || []).length && !(r.overlapCount || 0) && !(r.cut || 0) && !job.always) { send(job); return; }
      setSeen({ ...job, result: r });
    };
    const close = () => setSeen(null);
    const r = seen?.result, ended = seen && (seen.error || seen.done);
    const pop = seen ? html`<${Popup} title=${seen.title || ''} size="mid" busy=${!!seen.busy} onClose=${close}
      foot=${r && !seen.busy ? html`<${Btn} data-autofocus onClick=${close}>${X.cancel}<//><${Btn} primary disabled=${p.off || !!r.overlapCount} onClick=${() => send(seen)}>${DY.run}<//>`
        : html`<${Btn} primary data-autofocus disabled=${!!seen.busy} onClick=${close}>${X.close}<//>`}>
      ${seen.error ? html`<${Why} tone="warn">${seen.error}<//>` : seen.done ? html`<p class="tt-say">${seen.done}</p>`
        : !r ? html`<p class="tt-sub" role="status">${SW.finding}</p>` : html`
          ${seen.head ? seen.head(r) : null}
          <p class="tt-say">${DY.lessons(r.lessons || 0)}</p>
          ${r.cut ? html`<p class="tt-sub">${DY.cut(r.cut)}</p>` : null}
          ${r.overlapCount ? html`<${Why} tone="warn">${DY.why.overlap}<//><h4 class="tt-h4">${DY.overlaps}<small>${r.overlapCount}</small></h4><${ConcernedTable} rows=${r.overlaps} />` : null}
          <h4 class="tt-h4">${DY.concerned}<small>${(r.concerned || []).length || ''}</small></h4>
          ${(r.concerned || []).length ? html`<${ConcernedTable} rows=${r.concerned} />` : html`<p class="tt-sub">${DY.noneConcerned}</p>`}`}<//>` : null;
    return { ask, pop, busy: !!seen?.busy };
  }
  const dayInput = (v, value, set, label) => html`<input type="date" class="tt-input tt-date" aria-label=${label} min=${v.term.start} max=${v.term.end} value=${value} onInput=${e => { if (e.currentTarget.value) set(e.currentTarget.value); }} />`;
  const gradePickAll = (v, value, set, label) => html`<select class="tt-select tt-short" aria-label=${label} value=${value} onChange=${e => set(Number(e.currentTarget.value))}>
    ${v.grant?.grade ? null : html`<option value="0">${DY.allGrades}</option>`}${C.grades(v).map(g => html`<option value=${g}>${X.plan.gradeOf(g)}</option>`)}</select>`;
  const clockMin = t => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  const clockText = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');

  /* 일일 일과시간 · 요일별시수 of one date (week-15) */
  function DaySet({ p }) {
    const { v, week } = p;
    const [day, setDay] = useState(weekdayNear(v, week));
    const [counts, setCounts] = useState({});         // grade -> the value chosen ('base' | number); a grade not in it is as saved
    const base = v.planner?.dayBase || {};
    const [f, setF] = useState({ grade: v.grant?.grade || 0, first: base.first || '08:50', lesson: 40, rest: base.rest || 10, lunch: base.lunch || 60, after: 4, count: 7 });
    const pv = usePreview(p);
    useLayoutEffect(() => { setCounts({}); }, [day, v.version]);
    if (!v.term) return html`<${M.Nothing} p=${p} />`;
    const grades = C.grades(v), days = v.planner?.times?.days || [];
    const entry = g => days.find(d => d.day === day && d.grade === g) || null;
    const saved = g => { const n = entry(g)?.count; return n == null ? 'base' : n; };
    const shown = g => (g in counts ? counts[g] : saved(g));
    const changed = grades.filter(g => shown(g) !== saved(g));
    const set = (k, val) => setF(old => ({ ...old, [k]: val }));
    const saveCounts = () => pv.ask('dayHoursSet', { day, counts: changed.map(g => ({ grade: g, count: shown(g) === 'base' ? null : shown(g) })) }, { title: DY.hours, ok: DY.done.dayHoursSet });
    const own = (f.grade ? [f.grade] : grades).filter(g => entry(g)?.times);
    const rows = () => {
      const out = [];
      let t = clockMin(f.first);
      for (let i = 1; i <= f.count; i++) { out.push({ start: clockText(t), end: clockText(t + f.lesson) }); t += f.lesson + (i === f.after ? f.lunch : f.rest); }
      return out;
    };
    const good = /^\d\d:\d\d$/.test(f.first || '') && clockMin(f.first) + f.count * (f.lesson + f.rest) + f.lunch < 23 * 60;
    const saveTimes = () => pv.ask('dayTimesSet', { day, grade: f.grade, rows: rows() }, { title: DY.times, ok: DY.done.dayTimesSet });
    const resetTimes = () => pv.ask('dayTimesSet', { day, grade: f.grade, reset: true }, { title: DY.reset, ok: DY.done.dayTimesSet });
    const num = (key, list, text) => pickNum(DY[key === 'after' ? 'lunchAfter' : key], f[key], list, val => set(key, val), text || (n => n));
    const ownText = own.length ? own.map(g => X.plan.gradeOf(g) + ' ' + entry(g).times[0].start).join(' · ') : DY.usesBase;
    return html`<${Card} title=${DY.hours}>
        <div class="tt-dayrow">${dayInput(v, day, setDay, DY.date)}<${Sub}>${C.mdw(day)}<//></div>
        <div class="tt-dayrow">${grades.map(g => html`<span class="tt-pair"><${Sub}>${X.plan.gradeOf(g)}<//>
          <select class="tt-select tt-short" aria-label=${X.plan.gradeOf(g) + ' ' + DY.hours} value=${String(shown(g))} onChange=${e => { const val = e.currentTarget.value; setCounts(old => ({ ...old, [g]: val === 'base' ? 'base' : Number(val) })); }}>
            <option value="base">${DY.base}</option><option value="0">${DY.none}</option>${numbers(1, 8).map(n => html`<option value=${n}>${X.period(n)}</option>`)}</select></span>`)}
          <span class="tt-sp"></span><${Btn} primary disabled=${p.off || pv.busy || !changed.length} onClick=${saveCounts}>${DY.save}<//></div>
      <//>
      <${Card} title=${DY.times} right=${html`<${More} items=${[{ text: DY.reset, off: !own.length, why: DY.resetOff, say: p.say, run: resetTimes }]} label=${DY.times} />`}>
        <div class="tt-dayrow">${gradePickAll(v, f.grade, val => set('grade', val), DY.grade)}<${Sub} title=${ownText}>${ownText}<//></div>
        <div class="tt-dayrow">
          <span class="tt-pair"><${Sub}>${DY.first}<//><input type="time" class="tt-input tt-date" aria-label=${DY.first} value=${f.first} onInput=${e => set('first', e.currentTarget.value)} /></span>
          <span class="tt-pair"><${Sub}>${DY.lesson}<//>${num('lesson', [30, 35, 40, 45, 50], n => n + DY.minutes)}</span>
          <span class="tt-pair"><${Sub}>${DY.rest}<//>${num('rest', [5, 10, 15, 20], n => n + DY.minutes)}</span>
          <span class="tt-pair"><${Sub}>${DY.lunch}<//>${num('lunch', [40, 50, 60, 70, 80], n => n + DY.minutes)}</span>
          <span class="tt-pair"><${Sub}>${DY.lunchAfter}<//>${num('after', numbers(1, 7), X.period)}</span>
          <span class="tt-pair"><${Sub}>${DY.count}<//>${num('count', numbers(1, 10))}</span>
          <span class="tt-sp"></span><${Btn} disabled=${p.off || pv.busy || !good} onClick=${saveTimes}>${DY.save}<//></div>
      <//>${pv.pop}`;
  }

  /* 교시간 수업교환 · 요일간 수업교환 · 전학년 수업교시 변경하기 · 동일교시 학급교환 (week-13) */
  function DaySwap({ p }) {
    const { v, week } = p;
    const start = weekdayNear(v, week);
    const [f, setF] = useState({ tool: 'period', from: start, to: start, p1: 1, p2: 2, mode: 'swap', grade: v.grant?.grade || 0, order: [1, 2, 3, 4, 5, 6, 7], kg: C.grades(v)[0], a: 1, b: 2 });
    const pv = usePreview(p);
    if (!v.term) return html`<${M.Nothing} p=${p} />`;
    const set = (k, val) => setF(old => ({ ...old, [k]: val }));
    const classes = [...new Set(rowsOf(v).filter(l => l.grade === f.kg).flatMap(l => C.groupsOf(l)))].sort((a, b) => a - b);
    const classList = classes.length ? classes : [1, 2];
    const title = DY.tools[f.tool];
    const go = () => {
      const more = { title, ok: DY.done.lessons, always: true };
      if (f.tool === 'period') {
        if (f.from === f.to && f.p1 === f.p2) { p.say(DY.sameCell); return; }
        pv.ask('periodMove', { from: { day: f.from, period: f.p1 }, to: { day: f.to, period: f.p2 }, mode: f.mode, grade: f.grade }, more);
      } else if (f.tool === 'date') {
        if (f.from === f.to) { p.say(DY.sameCell); return; }
        pv.ask('dateCopy', { from: f.from, to: f.to, mode: f.mode, grade: f.grade }, more);
      } else if (f.tool === 'order') {
        if (new Set(f.order).size !== f.order.length) { p.say(DY.orderBad); return; }
        pv.ask('periodOrder', { day: f.from, grade: f.grade, order: f.order }, more);
      } else {
        if (f.a === f.b) { p.say(DY.sameCell); return; }
        pv.ask('classSwap', { day: f.from, period: f.p1, grade: f.kg, a: f.a, b: f.b }, more);
      }
    };
    const modePick = html`<select class="tt-select tt-short" aria-label=${DY.mode} value=${f.mode} onChange=${e => set('mode', e.currentTarget.value)}>
      ${['copy', 'move', 'swap'].map(m => html`<option value=${m}>${DY.modes[m]}</option>`)}</select>`;
    const per = key => pickNum(DY.period, f[key], numbers(1, 8), val => set(key, val), X.period);
    const body = f.tool === 'period' ? html`
        <div class="tt-dayrow"><${Sub}>${DY.source}<//>${dayInput(v, f.from, val => set('from', val), DY.source + ' ' + DY.date)}${per('p1')}
          <${Sub}>${DY.target}<//>${dayInput(v, f.to, val => set('to', val), DY.target + ' ' + DY.date)}${per('p2')}</div>
        <div class="tt-dayrow"><${Sub}>${DY.mode}<//>${modePick}<${Sub}>${DY.grade}<//>${gradePickAll(v, f.grade, val => set('grade', val), DY.grade)}</div>`
      : f.tool === 'date' ? html`
        <div class="tt-dayrow"><${Sub}>${DY.source}<//>${dayInput(v, f.from, val => set('from', val), DY.source + ' ' + DY.date)}<${Sub}>${C.mdw(f.from)}<//>
          <${Sub}>${DY.target}<//>${dayInput(v, f.to, val => set('to', val), DY.target + ' ' + DY.date)}<${Sub}>${C.mdw(f.to)}<//></div>
        <div class="tt-dayrow"><${Sub}>${DY.mode}<//>${modePick}<${Sub}>${DY.grade}<//>${gradePickAll(v, f.grade, val => set('grade', val), DY.grade)}</div>`
      : f.tool === 'order' ? html`
        <div class="tt-dayrow"><${Sub}>${DY.date}<//>${dayInput(v, f.from, val => set('from', val), DY.date)}<${Sub}>${DY.grade}<//>${gradePickAll(v, f.grade, val => set('grade', val), DY.grade)}</div>
        <div class="tt-dayrow"><${Sub}>${DY.order}<//><span class="tt-orderrow">${f.order.map((old, i) => pickNum(DY.orderOf(i + 1), old, numbers(1, f.order.length), val => set('order', f.order.map((x, j) => j === i ? val : x)), X.period))}</span></div>`
      : html`
        <div class="tt-dayrow"><${Sub}>${DY.date}<//>${dayInput(v, f.from, val => set('from', val), DY.date)}${per('p1')}</div>
        <div class="tt-dayrow"><${Sub}>${DY.grade}<//>${pickNum(DY.grade, f.kg, C.grades(v), val => set('kg', val), X.plan.gradeOf)}
          <${Sub}>${DY.klassA}<//>${pickNum(DY.klassA, classList.includes(f.a) ? f.a : classList[0], classList, val => set('a', val), n => X.classShort(f.kg, n))}
          <${Sub}>${DY.klassB}<//>${pickNum(DY.klassB, classList.includes(f.b) ? f.b : classList[classList.length - 1], classList, val => set('b', val), n => X.classShort(f.kg, n))}</div>`;
    return html`<${Card} title=${X.menu.dayswap}>
        <div class="tt-dayrow"><${Sub}>${DY.tool}<//><select class="tt-select" aria-label=${DY.tool} value=${f.tool} onChange=${e => set('tool', e.currentTarget.value)}>
          ${['period', 'date', 'order', 'klass'].map(k => html`<option value=${k}>${DY.tools[k]}</option>`)}</select></div>
        ${body}
        <div class="tt-rowb"><${Btn} primary disabled=${p.off || pv.busy} onClick=${go}>${DY.preview}<//></div>
      <//>${pv.pop}`;
  }

  /* 메모지 (week-09): one text of the 수업계 under the weekly timetable; a second writer is told, nothing is overwritten */
  function Memo({ p }) {
    const m = p.v.planner?.memo;
    const [text, setText] = useState(m ? m.text : '');
    const [orig, setOrig] = useState(m ? m.text : '');
    const [base, setBase] = useState(m ? m.rev : 0);
    const [clash, setClash] = useState(false);
    const sent = useRef(null);                        // what this page is saving: { rev, text }
    useEffect(() => {
      if (!m || m.rev === base) return;
      // my own save arriving with the new answer is no second writer
      if (sent.current && m.rev === sent.current.rev + 1 && m.text === sent.current.text) { setOrig(m.text); setBase(m.rev); setClash(false); return; }
      if (text === orig) { setText(m.text); setOrig(m.text); setBase(m.rev); setClash(false); } else setClash(true);
    }, [m?.rev]);
    if (!m) return null;
    const save = async keep => {
      sent.current = { rev: keep ? m.rev : base, text };
      const done = await p.write('memo', { text, rev: sent.current.rev });
      if (done.ok) { setOrig(text); setBase(sent.current.rev + 1); setClash(false); p.say(DY.memoSaved); }
      else if (done.error === 'memo') setClash(true);
      else if (!lost(done.error) && done.error !== 'stale') p.say(p.words(done.error));
    };
    const by = DY.memoBy(m.by, m.at ? C.stamp(m.at) : '');
    return html`<${Card} title=${DY.memo} small=${by} right=${html`<${Btn} disabled=${p.off || (text === orig && !clash)} onClick=${() => save(clash)}>${clash ? DY.memoKeep : DY.memoSave}<//>`}>
      ${clash ? html`<${Why} tone="warn">${DY.memoClash}<//><textarea class="tt-input tt-memo theirs" aria-label=${DY.memoTheirs} readonly value=${m.text}></textarea>` : null}
      <textarea class="tt-input tt-memo" aria-label=${clash ? DY.memoMine : DY.memo} maxlength="4000" value=${text} onInput=${e => setText(e.currentTarget.value)}></textarea><//>`;
  }

  /* 복수교사 배정하기 · 동일교시 합반배정 on a lesson of the week (week-28) */
  function TeamPop({ p, lesson, kind, rows, close }) {
    const { v } = p, staff = v.staff || [];
    const [ticks, setTicks] = useState(kind === 'co' ? (lesson.assistants || []).map(a => a.teacher) : []);
    const [state, setState] = useState(null);         // { busy } | { error }
    const flip = id => setTicks(ticks.includes(id) ? ticks.filter(x => x !== id) : [...ticks, id]);
    const at = rows.filter(l => l.day === lesson.day && l.period === lesson.period && l.id !== lesson.id && !l.ghost);
    const busy = id => at.some(l => C.teaches(l, id));
    const others = at.filter(l => l.grade === lesson.grade && !l.cover);
    const send = async () => {
      setState({ busy: true });
      const done = kind === 'co' ? await p.write('dayCoTeach', { id: lesson.id, assistants: ticks.map(id => { const t = staff.find(x => x.id === id); return { teacher: t.id, post: t.post }; }) })
        : await p.write('dayMerge', { ids: [lesson.id, ...ticks] });
      if (done.ok) { p.say(kind === 'co' ? DY.coDone : DY.mergeDone); close(); }
      else if (lost(done.error)) close();
      else setState({ error: dayWhy(p, done) });
    };
    const list = kind === 'co' ? staff.filter(t => t.id !== lesson.teacher).map(t => ({ id: t.id, text: t.name, off: busy(t.id) && !ticks.includes(t.id), why: DY.busy }))
      : others.map(l => ({ id: l.id, text: [classLabel(l), l.subject, names(l)].join(' · '), off: false }));
    return html`<${Popup} title=${kind === 'co' ? DY.coTeach : DY.merge} busy=${!!state?.busy} onClose=${close}
      foot=${html`<${Btn} data-autofocus disabled=${!!state?.busy} onClick=${close}>${X.cancel}<//>
        <${Btn} primary disabled=${p.off || !!state?.busy || (kind !== 'co' && !ticks.length)} onClick=${send}>${DY.save}<//>`}>
      <div class="tt-week tt-nowrapline"><b>${lesson.subject} · ${classLong(lesson)}</b><${Sub}>${slotOf(lesson)}<//></div>
      ${state?.error ? html`<${Why} tone="warn">${state.error}<//>` : null}
      ${list.length ? html`<div class="tt-picks tt-pickbox">${list.map(x => html`<label class=${'tt-check' + (x.off ? ' off' : '')} title=${x.off ? x.why : null}>
        <input type="checkbox" checked=${ticks.includes(x.id)} disabled=${x.off || !!state?.busy} onChange=${() => flip(x.id)} /><span>${x.text}</span>${x.off ? html`<${Sub}>${x.why}<//>` : null}</label>`)}</div>`
        : html`<p class="tt-sub">${DY.mergeNoOther}</p>`}<//>`;
  }

  TT.OpsParts = { usePreview };
  TT.Ops = { week: Week, desk: Desk, dbatch: DBatch, sbatch: SBatch, free: Free, covers: Covers, hours: Hours, log: Log, dayset: DaySet, dayswap: DaySwap };
})();
