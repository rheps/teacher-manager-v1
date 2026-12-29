/* 수업 시간표 관리: the pages of the one who makes the timetable. The menu is 컴시간's (planning-34; step 2 part 1,
   「시수표 넣기」, picture confirmed by the owner 2026-12-25):
     기초자료     교사별시수표 불러오기 (load) · 기본사항 등록 (basics) · 요일별 시수 (dayhours) · 시수표 등록부 (register) ·
                  일과시간 등록 (bells)
     특별작업     이동/배정금지 (forbid) · 일괄 배정하기 (batch) · 연속수업 배정 (consec) · 동시수업 배정 (sync) ·
                  특별실 배정 (sroom) · 복수교사 열람 (multi) · 특별작업 도구 (tools)
     시간표 배정  기초 시간표 (base)
     일과진행     날짜등록 (dates) · 기초시간표 반영하기 (apply)
   The page object `p` is described in tt-mine.js; `p.readSheet(name, base64)` is the PC program's spreadsheet reader.

   Server facts these pages lean on (src/timetable/index.js, hours.js, named.js, planner.js, calendar.js, imports.js):
   - A school year has both terms from the start (`year`); one date, 「2학기 준비 시작일」, divides them (`termSplit`).
   - 교사별시수표 불러오기: the page finds the rows of the sheet, the server judges them (`hoursLoadPreview`, `hoursLoad`).
     A teacher who has not joined is in by name (`planner.named`).
   - 일과시간 등록 (week-17): `bellTable` saves one table for the school in one command (every grade gets the same
     times; the periods behind the school's last one are short fillers) with the 점심 of each grade.
   - 날짜등록 (week-01, week-16): `weekRegister` registers the weeks from a first to a last week with their 휴업일;
     `weekRemove` is 컴시간's [현재이후 삭제하기]. The 휴업일 of the 학사일정 are read through `p.ask` and marked beforehand.
   - 기초시간표 반영하기 (planning-24 · 25 · 26): `basePreview` says what a 반영 일자 would do, `baseApply` does it and uploads
     it at once.
   - Changing only the hours of a row of 시수표 keeps its placed lessons; changing another condition takes them off.
   - A 기초 시간표 with a room used twice at one time cannot be applied (`basePreview` lists the places). */
(function () {
  'use strict';
  const TT = window.TMTT = window.TMTT || {};
  const { useState, useEffect, useLayoutEffect, useRef } = window.preactHooks;
  const X = TT.Text, C = TT.Core, P = TT.Parts, M = TT.Mine;
  const { html, Btn, Chip, Card, Empty, Sub, Why, KV, BA, Grid, More, Popup, Pages, classLabel } = P;
  const L = X.plan;

  const field = (label, control) => html`<label class="tt-field"><span>${label}</span>${control}</label>`;
  const text = (value, set, more = {}) => html`<input class="tt-input" value=${value} onInput=${e => set(e.currentTarget.value)} ...${more} />`;
  const pick = (value, set, options, more = {}) => html`<select class="tt-select" value=${value} onChange=${e => set(e.currentTarget.value)} ...${more}>
    ${options.map(o => html`<option value=${o[0]}>${o[1]}</option>`)}</select>`;
  const gradesOf = v => C.grades(v);
  const firstGrade = v => v.grant?.grade || [...new Set((v.planner?.demands || []).map(d => d.grade))].sort((a, b) => a - b)[0] || 1;
  const gradePick = (v, grade, set) => gradesOf(v).length > 1 ? pick(grade, val => set(Number(val)), gradesOf(v).map(g => [g, L.gradeOf(g)]), { 'aria-label': X.hours.grade, class: 'tt-select tt-short' })
    : html`<b>${L.gradeOf(grade)}</b>`;

  /* ---------- the term on top of a page ---------- */
  // Both terms of a school year exist from its start: the page says which one it shows, and the other is one choice away.
  function TermPick({ p }) {
    const { v } = p, terms = v.terms || [];
    if (!v.term) return null;
    return html`<div class="tt-stage">${terms.length > 1 ? pick(v.term.id, id => p.read(id), terms.map(t => [t.id, L.termName(t)]), { 'aria-label': L.term, disabled: p.off })
      : html`<b>${L.termName(v.term)}</b>`}</div>`;
  }

  /* ---------- 일과시간 등록 (week-17): one table for the school, 점심 by grade ---------- */
  const mins = t => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  const hhmm = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  const goodTime = t => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t || '');
  const FILLER = 5;   // minutes of a filler period behind the school's last one
  const BELL_BASE = { first: '08:50', lesson: 45, rest: 10, lunch: 60, count: 7 };
  // The saved table: the real periods of the first grade that has them (`bellTable` gives every grade the same).
  function bellRows(v) {
    const all = (v.planner?.bells || []).filter(b => mins(b.end) - mins(b.start) > FILLER);
    const grade = [...new Set(all.map(b => b.grade))].sort((a, b) => a - b)[0];
    return all.filter(b => b.grade === grade).sort((a, b) => a.period - b.period).map(b => ({ start: b.start, end: b.end }));
  }
  function Bells({ p }) {
    const { v } = p, plan = v.planner || {};
    const grades = C.grades({ ...v, grant: null });
    const whole = !!v.canPlan && !v.grant?.grade;
    const saved = bellRows(v);
    const [rows, setRows] = useState(null);       // [{ start, end }] as typed; null = as saved
    const [lunch, setLunch] = useState(null);     // { grade: after which period } as chosen; null = as saved
    const [fill, setFill] = useState(() => ({ ...BELL_BASE, ...(plan.dayBase || {}), count: saved.length || BELL_BASE.count }));
    const [busy, setBusy] = useState(false);
    // week-15: periods that hold uploaded lessons can be changed; what is concerned is shown first (tt-ops.js usePreview).
    const pv = TT.OpsParts.usePreview(p);
    useLayoutEffect(() => { setRows(null); setLunch(null); }, [v.version]);
    // Before any time is saved the table is already there, with empty fields for the chosen 교시 수: the page has the
    // same shape before and after 자동작성.
    const blank = Array.from({ length: Math.min(12, Math.max(1, Math.floor(Number(fill.count)) || BELL_BASE.count)) }, () => ({ start: '', end: '' }));
    const shown = rows || (saved.length ? saved : blank);
    const lunches = lunch || plan.lunch || {};
    const set = (k, val) => setFill(old => ({ ...old, [k]: val }));
    // 자동작성: one table. The long break stands after the period most grades have their 점심 after.
    const doFill = () => {
      if (!goodTime(fill.first)) { p.say(L.bellBad); return; }
      const votes = grades.map(g => Number(lunches[g]) || 0).filter(Boolean);
      const after = votes.sort((a, b) => votes.filter(x => x === b).length - votes.filter(x => x === a).length || a - b)[0] || 4;
      let t = mins(fill.first);
      const out = [];
      for (let i = 1; i <= Number(fill.count); i++) {
        out.push({ start: hhmm(t), end: hhmm(t + Number(fill.lesson)) });
        t += Number(fill.lesson) + (i === after ? Number(fill.lunch) : Number(fill.rest));
      }
      if (!out.length || t > 23 * 60) { p.say(L.bellLate); return; }
      setRows(out);
      if (!votes.length) setLunch(Object.fromEntries(grades.map(g => [g, Math.min(after, out.length - 1)])));
    };
    const edit = (i, key, val) => setRows(shown.map((r, j) => j === i ? { ...r, [key]: val } : r));
    const save = async () => {
      if (!shown.length || shown.some(r => !goodTime(r.start) || !goodTime(r.end) || r.start >= r.end)
        || shown.some((r, i) => i && shown[i - 1].end > r.start)) { p.say(L.bellBad); return; }
      if (mins(shown[shown.length - 1].end) + (20 - shown.length) * FILLER > 23 * 60 + 59) { p.say(L.bellLate); return; }
      const at = Object.fromEntries(grades.map(g => [g, Number(lunches[g]) || 0]).filter(([, n]) => n > 0 && n < shown.length));
      const base = goodTime(fill.first) && [fill.lesson, fill.rest, fill.lunch].every(n => Number.isInteger(Number(n)) && Number(n) > 0 && Number(n) <= 120)
        ? { first: fill.first, lesson: Number(fill.lesson), rest: Number(fill.rest), lunch: Number(fill.lunch) } : null;
      setBusy(true);
      // A save without an answer: the window's band and its [결과 확인] take over; nothing is sent again.
      await pv.ask('bellTable', { rows: shown, lunch: at, ...(base ? { base } : {}) }, { title: X.menu.bells, ok: L.bellSaved,
        words: sent => (sent.error === 'conflict' ? L.bellPublished : sent.error === 'invalid' ? L.bellBad : '') });
      setBusy(false);
    };
    const changed = !!rows || !!lunch;
    const off = p.off || busy || !whole;
    const num = (key, max) => html`<input type="number" class="tt-input tt-mini" min="1" max=${max} aria-label=${L[key]} disabled=${!whole} value=${fill[key]} onInput=${e => set(key, e.currentTarget.value)} />`;
    return html`<${Card} title=${L.bells}>
      <div class="tt-week">
        <span class="tt-pair"><${Sub}>${L.first}<//><input type="time" class="tt-input tt-date" aria-label=${L.first} disabled=${!whole} value=${fill.first} onInput=${e => set('first', e.currentTarget.value)} /></span>
        <span class="tt-pair"><${Sub}>${L.lesson}<//>${num('lesson', 120)}<${Sub}>${L.minutes}<//></span>
        <span class="tt-pair"><${Sub}>${L.rest}<//>${num('rest', 60)}<${Sub}>${L.minutes}<//></span>
        <span class="tt-pair"><${Sub}>${L.lunchAfter}<//>${num('lunch', 120)}<${Sub}>${L.minutes}<//></span>
        <span class="tt-pair"><${Sub}>${L.count}<//>${num('count', 12)}</span>
        <${Btn} disabled=${off} why=${whole ? null : L.wholeOnly} onClick=${doFill}>${L.fillDo}<//></div>
      <table class="tt-ba tt-bells"><thead><tr><th>${L.period}</th>${shown.map((_, i) => html`<th>${i + 1}</th>`)}</tr></thead>
        <tbody><tr><td>${L.from}</td>${shown.map((r, i) => html`<td><input type="time" class="tt-input tt-time" aria-label=${X.period(i + 1) + ' ' + L.from} disabled=${!whole} value=${r.start} onInput=${e => edit(i, 'start', e.currentTarget.value)} /></td>`)}</tr>
          <tr><td>${L.to}</td>${shown.map((r, i) => html`<td><input type="time" class="tt-input tt-time" aria-label=${X.period(i + 1) + ' ' + L.to} disabled=${!whole} value=${r.end} onInput=${e => edit(i, 'end', e.currentTarget.value)} /></td>`)}</tr></tbody></table>
      <div class="tt-week tt-lunches">${grades.map(g => html`<span class="tt-pair"><${Sub}>${L.lunchOf(g)}<//>
        ${pick(Number(lunches[g]) || 0, val => setLunch({ ...lunches, [g]: Number(val) }), [[0, L.lunchNone], ...shown.slice(0, -1).map((_, i) => [i + 1, L.afterPeriod(i + 1)])],
          { class: 'tt-select tt-short', 'aria-label': L.lunchOf(g), disabled: !whole })}</span>`)}</div>
      <div class="tt-rowb"><${Btn} primary disabled=${off || !changed} why=${whole ? null : L.wholeOnly} onClick=${save}>${L.bellSave}<//></div>
      ${pv.pop}
    <//>`;
  }
  /* ---------- 기본사항 등록: the school year, 2학기 준비 시작일, the rooms ---------- */
  function Rooms({ p }) {
    const { v } = p, plan = v.planner || {};
    const [r, setR] = useState({ name: '', capacity: '', grade: firstGrade(v) });
    const addRoom = async () => {
      if (!r.name.trim() || !(Number(r.capacity) > 0)) { p.say(L.needAll); return; }
      const done = await p.run('room', { grade: Number(r.grade), name: r.name.trim(), capacity: Number(r.capacity) }, L.roomAdded, { conflict: L.roomSame });
      if (done.ok) setR({ name: '', capacity: '', grade: r.grade });
    };
    return html`<${Card} title=${L.rooms}>
      ${(plan.rooms || []).length ? plan.rooms.map(x => html`<div class="tt-lrow"><b>${x.name}</b><${Sub}>${L.capacityOf(x.capacity)} · ${L.gradeOf(x.grade)}<//></div>`) : html`<p class="tt-sub">${L.roomNone}</p>`}
      <div class="tt-lrow"><input class="tt-input tt-name" placeholder=${L.roomName} maxlength="36" value=${r.name} onInput=${e => { const name = e.currentTarget.value; setR(old => ({ ...old, name })); }} />
        <input type="number" class="tt-input tt-num" placeholder=${L.capacity} min="1" max="2000" value=${r.capacity} onInput=${e => { const capacity = e.currentTarget.value; setR(old => ({ ...old, capacity })); }} />
        ${pick(r.grade, val => setR(old => ({ ...old, grade: Number(val) })), gradesOf(v).map(g => [g, L.gradeOf(g)]), { class: 'tt-select tt-short', 'aria-label': X.hours.grade })}
        <${Btn} disabled=${p.off} onClick=${addRoom}>${L.add}<//></div>
    <//>`;
  }
  function Basics({ p }) {
    const { v } = p, terms = v.terms || [];
    const y = Number(v.today.slice(0, 4)), m = Number(v.today.slice(5, 7));
    // From November on the next school year is the one being prepared; in January and February it is this calendar year.
    const coming = m >= 11 ? y + 1 : y;
    const years = [...new Set(terms.map(t => t.year))].sort((a, b) => a - b);
    const [year, setYear] = useState(years.includes(coming) ? coming + 1 : coming);
    const shown = v.term ? v.term.year : 0;
    const halves = yr => [1, 2].map(half => terms.find(t => t.year === yr && t.half === half));
    const [, two] = halves(shown);
    const [day, setDay] = useState('');
    useEffect(() => { setDay(''); }, [v.version, shown]);
    const make = async () => {
      const yr = Number(year);
      if (!Number.isInteger(yr) || yr < 2000 || yr > 2100) { p.say(L.needAll); return; }
      if (halves(yr).every(Boolean)) { p.say(L.yearHas); return; }
      await p.run('year', { year: yr }, L.yearMade, { conflict: L.yearHas });
    };
    const split = async () => {
      if (!day || day <= shown + '-03-01' || day >= (shown + 1) + '-03-01') { p.say(L.splitBad(shown)); return; }
      await p.run('termSplit', { year: shown, day }, L.splitSaved, { conflict: L.splitBusy, invalid: L.splitBad(shown) });
    };
    const span = t => t ? C.mdw(t.start) + ' – ' + C.mdw(t.end) : L.yearNone;
    return html`<${TermPick} p=${p} />
      <${Card} title=${L.yearCard} right=${html`<input type="number" class="tt-input tt-num" aria-label=${L.yearCard} min="2000" max="2100" value=${year} onInput=${e => setYear(e.currentTarget.value)} />
          <${Btn} primary=${!v.term} disabled=${p.off || !v.canCreateTerm} onClick=${make}>${L.yearMake}<//>`}>
        ${years.length ? html`<table class="wk-table tt-years"><thead><tr><th>${L.yearCard}</th><th>${L.half1}</th><th>${L.half2}</th></tr></thead>
          <tbody>${years.map(yr => { const [a, b] = halves(yr); return html`<tr><td><b>${L.yearName(yr)}</b></td><td class=${a ? '' : 'tt-sub'}>${span(a)}</td><td class=${b ? '' : 'tt-sub'}>${span(b)}</td></tr>`; })}</tbody></table>` : null}
        ${two && halves(shown)[0] ? html`<div class="tt-lrow tt-split"><b>${L.yearName(shown)} ${L.split}</b><span class="tt-sp"></span>
          <input type="date" class="tt-input tt-date" aria-label=${L.split} min=${C.add(shown + '-03-01', 1)} max=${C.add((shown + 1) + '-03-01', -2)} value=${day || two.start} onInput=${e => setDay(e.currentTarget.value)} />
          <${Btn} disabled=${p.off || !v.canPlan || !day || day === two.start} onClick=${split}>${L.splitSave}<//></div>` : null}
      <//>
      ${v.term && v.canPlan && !v.grant?.grade ? html`<${Classes} p=${p} />` : null}
      ${v.term && v.canPlan ? html`<${Rooms} p=${p} />` : null}`;
  }
  function BellsPage({ p }) {
    if (!p.v.term) return html`<${M.Nothing} p=${p} />`;
    return html`<${TermPick} p=${p} /><${Bells} p=${p} />`;
  }

  /* ---------- 날짜등록 (week-01, week-16): the weeks the timetable runs in, with their 휴업일 ---------- */
  const CAL_ROUTE = '/v1/data/school-calendar/read', CAL_SPAN = 83;   // days in one read of the 학사일정 (the server takes 92)
  const schoolDay = day => { const n = C.weekday(day); return n >= 1 && n <= 5; };
  // The whole-school days off of the 학사일정 between two days: Map day -> name; null when a read failed (never "none").
  async function daysOff(p, from, to) {
    const out = new Map();
    for (let a = from; a <= to; a = C.add(a, CAL_SPAN + 1)) {
      const b = C.add(a, CAL_SPAN) < to ? C.add(a, CAL_SPAN) : to;
      let r;
      try { r = await p.ask(CAL_ROUTE, { action: 'read', payload: { from: a, to: b } }); } catch (_) { r = null; }
      if (!r || r.status !== 200 || !Array.isArray(r.body?.events) || r.body.neis === false) return null;
      for (const e of r.body.events) {
        if (e.off !== true || (e.src === 'neis' ? (e.grades || []).length : e.grade)) continue;
        const days = Array.isArray(e.days) ? e.days : Array.from({ length: Math.min(120, Math.round((Date.parse(e.to) - Date.parse(e.from)) / 86400000) + 1) }, (_, i) => C.add(e.from, i));
        for (const day of days) if (day >= from && day <= to && schoolDay(day) && !out.has(day)) out.set(day, String(e.title || '').slice(0, 36));
      }
    }
    return out;
  }
  function Weeks({ p }) {
    const { v } = p, plan = v.planner || {}, term = v.term;
    const have = plan.weeks || [], registered = new Set(have);
    const first = C.monday(term.start), last = C.monday(term.end);
    const all = []; for (let m = first; m <= last; m = C.add(m, 7)) all.push(m);
    const open = all.find(m => !registered.has(m));
    const [f, setF] = useState(() => ({ from: open && open > term.start ? open : term.start, to: term.end }));
    const [cal, setCal] = useState({ key: '', state: 'wait', off: new Map() });   // the 학사일정 of the chosen weeks
    const [mine, setMine] = useState(new Map());                                   // day -> true | false, as pressed
    const [tick, setTick] = useState(0);
    const [said, setSaid] = useState(null);                                        // the end of [등록하기], in a popup
    const [drop, setDrop] = useState(null);                                        // 현재이후 삭제하기: { from, busy, done, why }
    const good = f.from && f.to && f.from <= f.to;
    const a = good ? C.monday(f.from) : '', b = good ? C.add(C.monday(f.to), 4) : '';
    const key = a + '~' + b + '~' + tick;
    useEffect(() => {
      if (!good) return undefined;
      let on = true;
      setCal({ key, state: 'wait', off: new Map() });
      daysOff(p, a, b).then(off => { if (on) setCal({ key, state: off ? 'ok' : 'fail', off: off || new Map() }); });
      return () => { on = false; };
    }, [key]);
    const weeks = good ? all.filter(m => m >= a && m <= b) : [];
    const fresh = weeks.filter(m => !registered.has(m));
    const held = new Map((plan.holidays || []).filter(h => !h.grade).map(h => [h.day, h.label || '']));
    const inTerm = day => day >= term.start && day <= term.end;
    const isOff = day => mine.has(day) ? mine.get(day) : cal.off.has(day);
    const press = day => setMine(old => new Map(old).set(day, !isOff(day)));
    const pickDay = (k, val) => { setF(old => ({ ...old, [k]: val })); setMine(new Map()); };
    const register = async () => {
      const off = fresh.flatMap(m => [0, 1, 2, 3, 4].map(i => C.add(m, i))).filter(day => inTerm(day) && isOff(day) && !held.has(day))
        .map(day => ({ day, label: cal.off.get(day) || '' }));
      const sent = await p.write('weekRegister', { from: f.from, to: f.to, off });
      if (sent.error === 'lost' || ['gone', 'signin'].includes(sent.error)) return;
      if (sent.ok) setMine(new Map());
      setSaid(sent.ok ? { result: sent.result } : { why: L.reg.why[sent.error] || (sent.error === 'conflict' ? L.applyConflict : p.words(sent.error)) });
    };
    const later = have.find(m => m > v.today) || '';
    const remove = async () => {
      setDrop(old => ({ ...old, busy: true, why: '' }));
      const sent = await p.write('weekRemove', { from: drop.from });
      if (sent.error === 'lost' || ['gone', 'signin'].includes(sent.error)) { setDrop(null); return; }
      setDrop(old => sent.ok ? { ...old, busy: false, done: sent.result } : { ...old, busy: false, why: L.reg.why[sent.error] || p.words(sent.error) });
    };
    const cell = (m, i, done) => {
      const day = C.add(m, i);
      if (!inTerm(day)) return html`<td></td>`;
      const off = done ? held.has(day) : isOff(day), name = done ? held.get(day) : cal.off.get(day);
      return html`<td><button type="button" class=${'tt-offday' + (off ? ' on' : '')} disabled=${done || p.off} aria-pressed=${off ? 'true' : 'false'}
        aria-label=${L.reg.offOf(C.mdw(day))} title=${off && name ? name : null} onClick=${() => press(day)}><span>${C.md(day)}</span><b>${off ? L.reg.off : ''}</b></button></td>`;
    };
    const R = L.reg.result;
    return html`<${Card} title=${X.menu.dates} small=${L.reg.count(have.length)} right=${html`<${More} items=${[{ text: L.reg.remove, run: () => setDrop({ from: later, busy: false, done: null, why: '' }) }]} />`}>
      <div class="tt-week">
        <input type="date" class="tt-input tt-date" aria-label=${L.reg.from} min=${term.start} max=${term.end} value=${f.from} onInput=${e => pickDay('from', e.currentTarget.value)} /><${Sub}>–<//>
        <input type="date" class="tt-input tt-date" aria-label=${L.reg.to} min=${term.start} max=${term.end} value=${f.to} onInput=${e => pickDay('to', e.currentTarget.value)} />
        <span class="tt-sp"></span><${Btn} primary disabled=${p.off || !fresh.length || cal.state === 'wait'} onClick=${register}>${L.reg.go}<//></div>
      ${cal.state === 'fail' ? html`<div class="tt-rowline"><${Why} tone="warn">${L.reg.unread}<//><button type="button" class="tt-link" onClick=${() => setTick(tick + 1)}>${L.reg.reread}</button></div>` : null}
      <div class="tt-tl tt-savedlist"><table class="wk-table tt-regweeks"><colgroup><col class="c-w" /><col /><col /><col /><col /><col /><col class="c-s" /></colgroup>
        <thead><tr><th></th>${L.weekdays.map(d => html`<th>${d}</th>`)}<th></th></tr></thead>
        <tbody>${weeks.map(m => { const done = registered.has(m); return html`<tr class=${done ? 'done' : ''}><td>${C.md(m)} – ${C.md(C.add(m, 4))}</td>
          ${[0, 1, 2, 3, 4].map(i => cell(m, i, done))}<td>${done ? html`<${Chip}>${L.reg.done}<//>` : null}</td></tr>`; })}</tbody></table></div>
      ${said ? html`<${Popup} title=${X.menu.dates} onClose=${() => setSaid(null)} foot=${html`<${Btn} data-autofocus onClick=${() => setSaid(null)}>${X.close}<//>`}>
        ${said.why ? html`<p class="tt-say" role="status">${said.why}</p>` : html`<${KV} rows=${[[R.weeks, said.result.weeks], [R.off, said.result.off], [R.added, said.result.added],
          said.result.unplacedCount ? [R.unplaced, said.result.unplacedCount] : null, said.result.bare ? [R.bare, said.result.bare] : null]} />
          ${said.result.unplacedCount ? html`<${Unplaced} rows=${said.result.unplaced} />` : null}`}<//>` : null}
      ${drop ? html`<${Popup} title=${L.reg.remove} busy=${drop.busy} onClose=${() => setDrop(null)}
        foot=${html`<${Btn} data-autofocus disabled=${drop.busy} onClick=${() => setDrop(null)}>${drop.done ? X.close : X.cancel}<//>
          ${drop.done ? null : html`<${Btn} primary disabled=${p.off || drop.busy || !drop.from} onClick=${remove}>${L.reg.removeGo}<//>`}`}>
        ${drop.done ? html`<${KV} rows=${[[R.gone, drop.done.weeks], [R.lessons, drop.done.lessons]]} />`
          : html`<div class="tt-week"><${Sub}>${L.reg.removeFrom}<//><input type="date" class="tt-input tt-date" aria-label=${L.reg.removeFrom} min=${term.start} max=${term.end}
            value=${drop.from} onInput=${e => { const from = e.currentTarget.value; setDrop(old => ({ ...old, from, why: '' })); }} /></div>
            ${drop.why ? html`<${Why} tone="warn">${drop.why}<//>` : null}`}<//>` : null}
    <//>`;
  }
  // Lessons that found no place on their day: one line each, the list scrolls inside the popup.
  const Unplaced = ({ rows }) => html`<div class="tt-tl tt-poplist"><table class="wk-table"><tbody>${rows.map(x => html`<tr><td>${C.mdw(x.day)} ${X.period(x.period)}</td>
    <td>${X.classShort(x.grade, x.group)}</td><td class="tt-cut" title=${x.subject}>${x.subject}</td><td class="tt-cut" title=${x.teacherName}>${x.teacherName}</td></tr>`)}</tbody></table></div>`;
  function Dates({ p }) {
    const { v } = p, plan = v.planner || {};
    const [h, setH] = useState({ day: '', grade: 0, label: '' });
    // week-15: a day that already holds lessons can become a 휴업일; what is concerned is shown first.
    const pv = TT.OpsParts.usePreview(p);
    if (!v.term) return html`<${M.Nothing} p=${p} />`;
    const addHoliday = () => {
      if (!h.day) { p.say(L.needAll); return; }
      pv.ask('holiday', { day: h.day, grade: Number(h.grade), label: h.label.trim() }, { title: L.holidays, ok: L.holidayAdded, toast: true,
        words: done => (done.error === 'conflict' ? L.holidayBusy : ''), after: () => setH({ day: '', grade: 0, label: '' }) });
    };
    const holidays = [...(plan.holidays || [])].sort((a, b) => a.day.localeCompare(b.day));
    return html`<${TermPick} p=${p} />
      ${v.canPlan && !v.grant?.grade ? html`<${Weeks} key=${v.term.id} p=${p} />` : null}
      <${Card} title=${L.holidays}>
        ${holidays.length ? html`<${P.Pages} rows=${holidays} arrows label=${L.holidays + ' 쪽'} draw=${x => html`<div class="tt-lrow"><b>${C.mdw(x.day)}</b><span>${x.label}</span><${Sub}>${x.grade ? L.gradeOf(x.grade) : L.allGrades}<//><span class="tt-sp"></span>
          <${More} items=${[{ text: L.remove, run: () => p.run('holidayRemove', { id: x.id }, L.holidayRemoved) }]} /></div>`} />` : html`<p class="tt-sub">${L.holidayNone}</p>`}
        <div class="tt-lrow"><input type="date" class="tt-input tt-date" aria-label=${L.day} min=${v.term.start} max=${v.term.end} value=${h.day} onInput=${e => { const day = e.currentTarget.value; setH(old => ({ ...old, day })); }} />
          ${pick(h.grade, val => setH(old => ({ ...old, grade: Number(val) })), [[0, L.allGrades], ...gradesOf(v).map(g => [g, L.gradeOf(g)])], { class: 'tt-select tt-short', 'aria-label': X.hours.grade })}
          <input class="tt-input tt-name" placeholder=${L.label} maxlength="36" value=${h.label} onInput=${e => { const label = e.currentTarget.value; setH(old => ({ ...old, label })); }} />
          <${Btn} disabled=${p.off} onClick=${addHoliday}>${L.add}<//></div>
      <//>${pv.pop}`;
  }

  /* ---------- 교사별시수표 불러오기 (planning-08) ---------- */
  const FILE_MAX = 20 * 1024 * 1024, LINES_MAX = 1500;
  const letters = i => { let s = '', n = i + 1; while (n > 0) { s = String.fromCharCode(65 + (n - 1) % 26) + s; n = Math.floor((n - 1) / 26); } return s; };
  const base64 = async file => {
    const bytes = new Uint8Array(await file.arrayBuffer());
    let out = '';
    for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(out);
  };
  // The rows of a school's 교사별 시수표 in one sheet: a row a subject and teacher, a column a class. The class columns
  // stand under a row of grades (1학년 …, a merged cell counts for the columns behind it) and a row of class numbers,
  // or each column names its class itself (1-1, 1학년 1반). Only the place of every cell is worked out here; whether a
  // row can be read is the server's judgement. Row n of the grid is row n of the sheet.
  function sheetRows(grid) {
    const cell = (r, i) => String(grid[r]?.[i] ?? '').trim();
    let cols = [], heads = [], first = 0;
    for (let r = 0; r < Math.min(grid.length, 40) && !cols.length; r++) {
      const row = grid[r] || [];
      const own = row.map((c, i) => { const m = /^(\d{1,2})\s*(?:-|학년)\s*(\d{1,2})\s*반?$/.exec(String(c).trim()); return m ? { i, grade: Number(m[1]), group: Number(m[2]) } : null; }).filter(Boolean);
      if (own.length >= 2) { cols = own; heads = [r]; first = r + 1; break; }
      if (!row.some(c => /^\d{1,2}\s*학년$/.test(String(c).trim()))) continue;
      let g = 0;
      const found = [];
      for (let i = 0; i < Math.max(row.length, (grid[r + 1] || []).length); i++) {
        const c = cell(r, i), m = /^(\d{1,2})\s*학년$/.exec(c);
        if (m) g = Number(m[1]); else if (c) g = 0;
        const n = /^(\d{1,2})\s*반?$/.exec(cell(r + 1, i));
        if (g && n) found.push({ i, grade: g, group: Number(n[1]) });
      }
      if (found.length) { cols = found; heads = [r, r + 1]; first = r + 2; }
    }
    if (!cols.length) return null;
    const taken = new Set(cols.map(c => c.i)), width = Math.max(...heads.map(r => (grid[r] || []).length));
    // A heading is the whole cell (a title line above the table that only holds the word is no heading).
    const at = re => { for (let i = 0; i < width; i++) if (!taken.has(i) && heads.some(r => re.test(cell(r, i).replace(/\s/g, '')))) return i; return -1; };
    const where = { serial: at(/^(순|순번|연번|번호|no\.?)$/i), teacher: at(/^(담당|지도)?(교사|교사명|교사성명|성명|선생님|이름)$/), short: at(/^단축(과목|교과목)?명?$/), subject: at(/^정식(과목|교과목)?명?$/) };
    if (where.subject < 0) where.subject = at(/^(과목|교과목)명?$/);
    if (where.teacher < 0 || (where.subject < 0 && where.short < 0)) return null;
    // A class named twice keeps its first column.
    const seen = new Set();
    cols = cols.filter(c => c.grade >= 1 && c.grade <= 12 && c.group >= 1 && c.group <= 99 && !seen.has(c.grade + '-' + c.group) && seen.add(c.grade + '-' + c.group));
    const lines = [];
    for (let r = first; r < grid.length; r++) {
      const get = k => where[k] < 0 ? '' : cell(r, where[k]).slice(0, 80);
      const hours = cols.map((c, k) => [k, cell(r, c.i).slice(0, 80)]).filter(h => h[1]);
      const line = { row: r + 1, serial: get('serial'), teacher: get('teacher'), subject: get('subject'), short: get('short'), hours };
      // A row of sums, and a row that only carries a number or a name, is not a row of the table.
      if ([line.serial, line.teacher, line.subject, line.short].some(c => /^(총계|합계|소계|계|시수\s*계|학급\s*계)$/.test(c.replace(/\s/g, '')))) continue;
      // The totals under the last teacher often have no word beside them: a row without a name whose numbers are the sums so far.
      if (![line.serial, line.teacher, line.subject, line.short].some(c => c.trim())
        && hours.filter(h => String(h[1]).trim()).every(([k, value]) => Number(value) === lines.reduce((sum, l) => sum + (Number((l.hours.find(h => h[0] === k) || [])[1]) || 0), 0))) continue;
      if (!hours.length && !line.subject && !line.short) continue;
      lines.push(line);
    }
    return { serial: where.serial >= 0, classes: cols.map(({ grade, group }) => ({ grade, group })), lines, where, cols };
  }
  function Load({ p }) {
    const { v } = p;
    const [busy, setBusy] = useState(false);
    const [over, setOver] = useState(false);
    const [seen, setSeen] = useState(null);      // { payload, result, sheet, termId }: what the popup shows
    const [going, setGoing] = useState(false);
    const input = useRef(null);
    useEffect(() => {
      // A file dropped beside the drop area must not replace the page with the file.
      const stop = e => { if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) e.preventDefault(); };
      document.addEventListener('dragover', stop);
      document.addEventListener('drop', stop);
      return () => { document.removeEventListener('dragover', stop); document.removeEventListener('drop', stop); };
    }, []);
    if (!v.term) return html`<${M.Nothing} p=${p} />`;
    const can = !p.off && !busy && !!p.readSheet;
    const take = async file => {
      if (!file || !can) return;
      if (!/\.(xlsx|xlsm|xls|csv)$/i.test(file.name)) { p.say(L.fileKind); return; }
      if (file.size > FILE_MAX) { p.say(L.fileBig); return; }
      setBusy(true);
      let out = null;
      try { out = await p.readSheet(file.name, await base64(file)); } catch (_) { out = null; }
      if (!out || out.error || !Array.isArray(out.sheets)) { setBusy(false); p.say(out && out.error === 'locked' ? L.fileLocked : L.fileBad); return; }
      const sheet = out.sheets.map(x => sheetRows(x.grid || [])).find(x => x && x.lines.length) || null;
      if (!sheet) { setBusy(false); p.say(out.sheets.some(x => sheetRows(x.grid || [])) ? L.fileEmpty : L.fileShape); return; }
      if (sheet.lines.length > LINES_MAX || sheet.classes.length > 150) { setBusy(false); p.say(L.fileBig); return; }
      const name = file.name.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(-120) || 'file';
      const payload = { file: name, serial: sheet.serial, classes: sheet.classes, lines: sheet.lines };
      const termId = v.term.id;
      const done = await p.query('hoursLoadPreview', payload);
      setBusy(false);
      if (!done.ok) { p.say(p.words(done.error)); return; }
      setSeen({ payload, result: done.result, sheet, termId, half: v.term.half });
    };
    const close = () => setSeen(null);
    const go = async () => {
      setGoing(true);
      const done = await p.write('hoursLoad', seen.payload);
      setGoing(false);
      if (done.ok) { p.say(L.loadDone); close(); }
      // No answer: the popup gives way to the window's band and its [결과 확인]; nothing is sent again.
      else if (done.error === 'lost') close();
      else { p.say(p.words(done.error)); if (done.error === 'stale') close(); }
    };
    const where = i => {
      const { sheet } = seen;
      if (i.field === 'hours') { const c = sheet.cols[i.k]; return c ? L.columnAt(letters(c.i), X.classOf(c.grade, c.group)) : ''; }
      const at = sheet.where[i.field];
      return at >= 0 ? L.columnAt(letters(at), L.column[i.field]) : L.column[i.field];
    };
    const year = v.term.year;
    const rows = [1, 2].map(half => (v.terms || []).find(t => t.year === year && t.half === half)).filter(Boolean);
    const r = seen?.result;
    return html`<${TermPick} p=${p} />
      <div class=${'wk-drop' + (over ? ' over' : '') + (can ? '' : ' off')} role="button" tabindex=${can ? 0 : -1} aria-disabled=${can ? null : 'true'}
        onClick=${() => { if (can) input.current.click(); }} onKeyDown=${e => { if (can && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); input.current.click(); } }}
        onDragOver=${e => { e.preventDefault(); if (can) setOver(true); }} onDragLeave=${() => setOver(false)}
        onDrop=${e => { e.preventDefault(); setOver(false); take(e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]); }}>
        <b>${busy ? L.dropBusy : L.drop}</b>
        <input type="file" hidden ref=${input} accept=".xlsx,.xlsm,.xls,.csv" onChange=${e => { const file = e.currentTarget.files[0]; e.currentTarget.value = ''; take(file); }} /></div>
      <${Card} title=${L.loaded}>
        <table class="wk-table tt-loads"><colgroup><col class="c-term" /><col /><col class="c-n" /><col class="c-n" /><col class="c-n" /><col class="c-sum" /><col class="c-at" /></colgroup>
          <thead><tr><th>${L.loadHead.term}</th><th>${L.loadHead.file}</th><th class="n">${L.loadHead.rows}</th><th class="n">${L.loadHead.teachers}</th><th class="n">${L.loadHead.subjects}</th><th class="n">${L.loadHead.hours}</th><th class="n">${L.loadHead.at}</th></tr></thead>
          <tbody>${rows.map(t => { const x = (v.loads || {})[t.id]; return x
            ? html`<tr><td><b>${t.half === 1 ? L.half1 : L.half2}</b></td><td title=${x.file}>${x.file}</td><td class="n">${x.read}</td><td class="n">${x.teachers}</td><td class="n">${x.subjects}</td><td class="n">${x.hours}</td><td class="n">${C.stamp(x.at)}</td></tr>`
            : html`<tr><td><b>${t.half === 1 ? L.half1 : L.half2}</b></td><td class="tt-sub">${L.loadNone}</td><td></td><td></td><td></td><td></td><td></td></tr>`; })}</tbody></table>
      <//>
      ${seen ? html`<${Popup} title=${X.menu.load} size="mid" busy=${going} onClose=${close}
        foot=${html`<${Btn} disabled=${going} onClick=${close}>${L.loadCancel}<//><${Btn} primary data-autofocus disabled=${p.off || going || !r.read || seen.termId !== v.term.id} onClick=${go}>${L.loadGo}<//>`}>
        <p class="tt-sub">${L.termName(v.term)} · ${seen.payload.file}</p>
        <div class="tt-tiles">${[[r.read, L.loadTile.read], [r.unread, L.loadTile.unread], [r.teachers, L.loadTile.teachers], [r.hours, L.loadTile.hours]].map(([n, t]) => html`<div class="tt-tile"><b>${n}</b><span>${t}</span></div>`)}</div>
        ${r.issues.length ? html`<h3 class="tt-h3 tt-h3-in">${L.unread}</h3>
          <table class="wk-table tt-bad"><colgroup><col class="c-row" /><col class="c-col" /><col class="c-val" /><col /></colgroup>
            <thead><tr><th>${L.badHead.row}</th><th>${L.badHead.column}</th><th>${L.badHead.value}</th><th>${L.badHead.why}</th></tr></thead>
            <tbody>${r.issues.map(i => { const why = L.bad[i.field + '/' + i.reason] || L.bad[i.reason] || i.reason; return html`<tr><td><b>${L.rowAt(i.row)}</b></td><td title=${where(i)}>${where(i)}</td>
              <td class=${i.value ? '' : 'tt-sub'} title=${i.value || null}>${i.value || L.blank}</td><td title=${why}>${why}</td></tr>`; })}</tbody></table>` : null}
        ${r.replaces ? html`<p class="tt-why warn">${L.replaces(seen.half)}</p>` : null}
        ${r.unplaced ? html`<p class="tt-why warn">${L.unplaces(r.unplaced)}</p>` : null}
      <//>` : null}`;
  }

  /* ---------- 요일별 시수 (planning-10) ---------- */
  function DayHours({ p }) {
    const { v } = p, saved = v.planner?.dayHours || null;
    const [f, setF] = useState(null);     // { max, grades: { g: ['', …] } } as typed; null = as saved
    useLayoutEffect(() => { setF(null); }, [v.version, v.term?.id]);
    if (!v.term) return html`<${M.Nothing} p=${p} />`;
    const grades = gradesOf(v);
    const now = f || { max: saved?.max || 7, grades: Object.fromEntries(grades.map(g => [g, (saved?.grades?.[g] || ['', '', '', '', '']).map(String)])) };
    const put = change => setF(change({ max: now.max, grades: Object.fromEntries(Object.entries(now.grades).map(([g, list]) => [g, [...list]])) }));
    const num = t => /^\d{1,2}$/.test(String(t).trim()) ? Number(t) : String(t).trim() === '' ? 0 : NaN;
    const save = async () => {
      const max = num(now.max);
      const out = Object.fromEntries(grades.map(g => [g, now.grades[g].map(num)]));
      if (!(max >= 1 && max <= 20) || Object.values(out).some(list => list.some(n => Number.isNaN(n)))) { p.say(L.needAll); return; }
      if (Object.values(out).some(list => list.some(n => n > max))) { p.say(L.dayOver); return; }
      await p.run('dayHours', { max, grades: out }, L.daySaved, { invalid: L.dayOver });
    };
    const sum = list => list.reduce((a, t) => a + (num(t) || 0), 0);
    return html`<${TermPick} p=${p} />
      <${Card} title=${X.menu.dayhours} right=${html`<${Btn} primary disabled=${p.off || !f} onClick=${save}>${L.regSave}<//>`}>
        <div class="tt-week"><span class="tt-pair"><b>${L.maxPeriods}</b>
          <input type="number" class="tt-input tt-mini" aria-label=${L.maxPeriods} min="1" max="20" value=${now.max} onInput=${e => { const max = e.currentTarget.value; put(x => ({ ...x, max })); }} /></span></div>
        <table class="wk-table tt-hc tt-days"><thead><tr><th>${L.gradeHead}</th>${L.weekdays.map(d => html`<th class="n">${d}</th>`)}<th class="n">${L.sum}</th></tr></thead>
          <tbody>${grades.map(g => html`<tr><td><b>${L.gradeOf(g)}</b></td>
            ${now.grades[g].map((t, i) => html`<td class="n"><input class="tt-input tt-cell" inputmode="numeric" maxlength="2" aria-label=${L.gradeOf(g) + ' ' + L.weekdays[i]} value=${t}
              onInput=${e => { const val = e.currentTarget.value; put(x => { x.grades[g][i] = val; return x; }); }} /></td>`)}
            <td class="n"><b>${sum(now.grades[g])}</b></td></tr>`)}</tbody></table>
      <//>`;
  }

  /* ---------- 시수표 등록부 with 시수표 배정현황 (planning-09, -33) ---------- */
  // One class, no course and no time band: the rows this page edits (src/timetable/hours.js `simple`).
  const simple = d => d.groups.length === 1 && !d.course && !d.timeBand;
  const nameOf = d => ({ full: d.full || d.subject, short: d.full && d.full !== d.subject ? d.subject : '' });
  function Register({ p }) {
    const { v } = p, plan = v.planner || {};
    const demands = plan.demands || [];
    const [who, setWho] = useState('');
    const [rows, setRows] = useState(null);     // the chosen teacher's rows as typed; null = as saved
    const [grade, setGrade] = useState(firstGrade(v));
    // With the paint, not after it: a late frame would throw away what is typed right after a teacher was chosen. The other pages here do the same.
    useLayoutEffect(() => { setRows(null); }, [who, v.version, v.term?.id]);
    if (!v.term) return html`<${M.Nothing} p=${p} />`;
    // Everybody who can hold a row: the registered teachers, the teachers who are only a name yet, whoever holds one.
    const people = new Map();
    for (const t of [...(v.staff || []), ...(plan.named || [])]) people.set(t.id, { id: t.id, post: t.post, name: t.name, hours: 0, subjects: new Set() });
    for (const d of demands) {
      if (!people.has(d.teacher)) people.set(d.teacher, { id: d.teacher, post: d.post, name: d.teacherName, hours: 0, subjects: new Set() });
      const one = people.get(d.teacher);
      one.hours += d.hours; one.subjects.add(d.subject);
    }
    const list = [...people.values()].filter(t => t.hours || (v.staff || []).some(s => s.id === t.id)).sort((a, b) => a.name.localeCompare(b.name, 'ko') || a.id.localeCompare(b.id));
    if (!demands.length && !list.length) return html`<${TermPick} p=${p} /><${Empty}>${L.regNone}<//>`;
    const chosen = list.find(t => t.id === who) || list.find(t => t.hours) || list[0];
    // 실제학급수 · 가상학급수 (기본사항 등록): a class that holds no row yet has its column too.
    const counted = g => { const c = plan.classes?.[g]; return c ? Array.from({ length: c[0] + c[1] }, (_, i) => i + 1) : []; };
    const groups = [...new Set([...demands.flatMap(d => d.groups), ...gradesOf(v).flatMap(counted)])].sort((a, b) => a - b);
    const cols = groups.length ? groups : [1];
    const mine = demands.filter(d => d.teacher === chosen.id);
    const saved = () => {
      const map = new Map();
      for (const d of mine.filter(simple)) {
        const key = d.grade + '\u0000' + d.subject;
        if (!map.has(key)) map.set(key, { ...nameOf(d), grade: d.grade, cells: {} });
        map.get(key).cells[d.group] = String(d.hours);
      }
      return [...map.values()].sort((a, b) => a.grade - b.grade || a.full.localeCompare(b.full, 'ko'));
    };
    const now = rows || saved();
    const edit = (i, change) => setRows(now.map((r, j) => j === i ? change({ ...r, cells: { ...r.cells } }) : r));
    const hoursOf = t => /^\d{1,2}$/.test(String(t ?? '').trim()) ? Number(t) : String(t ?? '').trim() === '' ? 0 : NaN;
    const total = r => cols.reduce((a, g) => a + (hoursOf(r.cells[g]) || 0), 0);
    const fixed = mine.filter(d => !simple(d));
    const save = async () => {
      const out = [], keys = new Set();
      for (const r of now) {
        const full = r.full.trim(), short = r.short.trim(), cells = cols.map(g => [g, hoursOf(r.cells[g])]);
        if (!full && !short && cells.every(c => !c[1])) continue;
        if ((!full && !short) || cells.some(c => Number.isNaN(c[1]) || c[1] > 40)) { p.say(L.needAll); return; }
        const subject = short || full, key = r.grade + '\u0000' + C.flat(subject);
        if (keys.has(key)) { p.say(L.regSame); return; }
        keys.add(key);
        out.push({ grade: Number(r.grade), subject, full: short ? full : '', cells: cells.filter(c => c[1] > 0) });
      }
      const done = await p.write('hoursSave', { teacher: chosen.id, post: chosen.post, rows: out });
      if (done.ok) p.say(L.regSaved + (done.result?.unplaced ? ' ' + L.unplaces(done.result.unplaced) : ''));
      else if (!['lost', 'gone', 'signin'].includes(done.error)) p.say(done.error === 'conflict' ? L.demandDup : p.words(done.error));
    };
    const head = cols.map(g => html`<th class="n">${L.groupOf(g)}</th>`);
    // Both tables keep every column at its width and the name column at 110 px or more: with many classes or a
    // narrow window the table is wider than its card and scrolls inside it (.tt-hcwrap), no column is squeezed away.
    const NAME = 110, SHORT = 92;
    const wide = { minWidth: NAME + SHORT + 58 + 50 * (cols.length + 1) }, wideStatus = n => ({ minWidth: NAME + SHORT + 58 * n });
    const day = plan.dayHours?.grades?.[grade];
    const need = day ? day.reduce((a, n) => a + n, 0) : null;
    const inGrade = demands.filter(d => d.grade === grade);
    const gcols = [...new Set([...inGrade.flatMap(d => d.groups), ...counted(grade)])].sort((a, b) => a - b);
    const virtual = g => isVirtual(plan, grade, g);
    const scols = gcols.length ? gcols : cols;
    const got = g => inGrade.filter(d => d.groups.includes(g)).reduce((a, d) => a + d.hours, 0);
    const subjects = new Map();
    for (const d of inGrade) {
      if (!subjects.has(d.subject)) subjects.set(d.subject, { ...nameOf(d), cells: {} });
      for (const g of d.groups) subjects.get(d.subject).cells[g] = (subjects.get(d.subject).cells[g] || 0) + d.hours;
    }
    const byName = [...subjects.values()].sort((a, b) => a.full.localeCompare(b.full, 'ko'));
    const sheets = () => (byName.length ? [{ title: L.status, sub: TT.View.subOf(p, X.pub.gradeOf(grade)), wide: true, head: [L.full, L.short, ...scols.map(g => groupName(plan, grade, g))],
      rows: [[L.sumDay, '', ...scols.map(g => (need == null || virtual(g) ? '' : String(need)))], [L.sumTable, '', ...scols.map(g => String(got(g)))],
        ...byName.map(x => [x.full, x.short || x.full, ...scols.map(g => String(x.cells[g] || ''))])] }] : []);
    return html`<${TermPick} p=${p} />
      <div class="tt-reg">
        <${Card} title=${L.regTeachers} small=${L.people(list.length)}><div class="tt-tl"><table class="wk-table"><colgroup><col class="c-no" /><col class="c-name" /><col class="c-h" /><col /></colgroup>
          <thead><tr><th class="n">${L.regHead.no}</th><th>${L.regHead.name}</th><th class="n">${L.regHead.hours}</th><th>${L.regHead.subject}</th></tr></thead>
          <tbody>${list.map((t, i) => html`<tr class=${'can' + (t.id === chosen.id ? ' sel' : '')} onClick=${() => setWho(t.id)}><td class="n">${i + 1}</td>
            <td><button type="button" class="wk-name" aria-pressed=${t.id === chosen.id ? 'true' : 'false'} title=${t.name}>${t.name}</button></td><td class="n">${t.hours || ''}</td>
            <td title=${[...t.subjects].join(', ')}>${[...t.subjects].join(', ')}</td></tr>`)}</tbody></table></div><//>
        <div class="tt-reg-right">
          <${Card} title=${chosen.name} small=${L.hoursOf(mine.reduce((a, d) => a + d.hours, 0))}
            right=${html`<${Btn} disabled=${p.off} onClick=${() => setRows([...now, { full: '', short: '', grade, cells: {} }])}>${L.rowAdd}<//><${Btn} primary disabled=${p.off || !rows} onClick=${save}>${L.regSave}<//>`}>
            <div class="tt-hcwrap"><table class="wk-table tt-hc" style=${wide}><colgroup><col /><col class="c-short" /><col class="c-grade" />${cols.map(() => html`<col class="c-g" />`)}<col class="c-g" /></colgroup>
              <thead><tr><th>${L.full}</th><th>${L.short}</th><th class="n">${L.gradeHead}</th>${head}<th class="n">${L.sum}</th></tr></thead>
              <tbody>${now.map((r, i) => html`<tr>
                  <td><input class="tt-input tt-cell l" maxlength="36" aria-label=${L.full} value=${r.full} onInput=${e => { const val = e.currentTarget.value; edit(i, x => ({ ...x, full: val })); }} /></td>
                  <td><input class="tt-input tt-cell l" maxlength="36" aria-label=${L.short} value=${r.short} onInput=${e => { const val = e.currentTarget.value; edit(i, x => ({ ...x, short: val })); }} /></td>
                  <td class="n">${gradesOf(v).length > 1 ? pick(r.grade, val => edit(i, x => ({ ...x, grade: Number(val) })), gradesOf(v).map(g => [g, g]), { class: 'tt-select tt-cell', 'aria-label': L.gradeHead }) : r.grade}</td>
                  ${cols.map(g => html`<td class="n"><input class="tt-input tt-cell" inputmode="numeric" maxlength="2" aria-label=${L.groupOf(g)} value=${r.cells[g] || ''}
                    onInput=${e => { const val = e.currentTarget.value; edit(i, x => { x.cells[g] = val; return x; }); }} /></td>`)}
                  <td class="n"><b>${total(r)}</b></td></tr>`)}
                ${fixed.map(d => { const n = nameOf(d); return html`<tr class="dim"><td title=${n.full}>${n.full}</td><td title=${n.short}>${n.short}</td><td class="n">${d.grade}</td>
                  ${cols.map(g => html`<td class="n">${d.groups.includes(g) ? d.hours + '*' : ''}</td>`)}<td class="n">${d.hours}</td></tr>`; })}</tbody></table></div>
          <//>
          <${Card} title=${L.status} right=${html`${gradePick(v, grade, setGrade)}<${More} items=${TT.View.items(p, sheets, 'class', true)} />`}>
            <div class="tt-hcwrap"><table class="wk-table tt-hc" style=${wideStatus(scols.length)}><colgroup><col /><col class="c-short" />${scols.map(() => html`<col class="c-s" />`)}</colgroup>
              <thead><tr><th>${L.full}</th><th>${L.short}</th>${scols.map(g => html`<th class="n" title=${groupName(plan, grade, g)}>${groupName(plan, grade, g)}</th>`)}</tr></thead>
              <tbody><tr class="sum"><td colspan="2">${L.sumDay}</td>${scols.map(g => html`<td class="n">${need == null || virtual(g) ? '' : need}</td>`)}</tr>
                <tr class="sum"><td colspan="2">${L.sumTable}</td>${scols.map(g => html`<td class=${'n' + (need != null && !virtual(g) && got(g) !== need ? ' short' : '')}>${got(g)}</td>`)}</tr>
                ${byName.map(x => html`<tr><td title=${x.full}>${x.full}</td><td title=${x.short || x.full}>${x.short || x.full}</td>${scols.map(g => html`<td class="n">${x.cells[g] || ''}</td>`)}</tr>`)}</tbody></table></div>
          <//>
        </div>
      </div>`;
  }

  /* ---------- 손으로 짜기 (step 2, part 2): what the four pages share ----------
     One reading of the plan for 수동으로 수정하기, 이동/배정금지 and 일괄 배정하기. The server decides (planner.js `board`,
     `beyond`); this only paints the cells and names what stands in the way before a press is sent. */
  function planOf(v) {
    const plan = v.planner || {};
    const demands = new Map((plan.demands || []).map(d => [d.id, d]));
    const unitMap = new Map((plan.units || []).map(u => [u.id, u]));
    const placed = new Map((plan.placements || []).map(x => [x.id, x]));
    const blocks = plan.blocks || [];
    const ds = u => u.demands.map(id => demands.get(id)).filter(Boolean);
    const label = u => { const d = ds(u)[0]; return d ? [d.teacherName, d.subject, classLabel(d)].join(' · ') + (u.demands.length > 1 ? ' 외 ' + (u.demands.length - 1) : '') : ''; };
    // Every period a placed lesson takes, for every demand in it (all grades: a teacher or a room is shared).
    const taken = [];
    // The room of one hour of a lesson: its 특별실 for the hours registered there (`special`), else the lesson's own room.
    const roomAt = (u, d, k) => { const s = (u.special || []).find(x => x[0] === d.id && x[1] === k); return s ? s[2] : d.room; };
    for (const [id, pl] of placed) { const u = unitMap.get(id); if (u) for (const d of ds(u)) for (let k = 0; k < u.length; k++) taken.push({ id, w: pl.weekday, period: pl.period + k, d, lock: pl.lock, room: roomAt(u, d, k) }); }
    const teachersOf = d => [d.teacher, ...(d.assistants || []).map(a => a.teacher)];
    // A teacher or a class is never in two lessons at one time; a room taken twice is only marked (planning-23).
    const hit = (d, e) => teachersOf(d).some(t => teachersOf(e.d).includes(t)) ? 'teacher' : d.grade === e.d.grade && d.groups.some(g => e.d.groups.includes(g)) ? 'group' : '';
    const sameRoom = e => taken.some(x => x.id !== e.id && x.w === e.w && x.period === e.period && C.flat(x.room) === C.flat(e.room));
    // A teacher's mark has no grade: it holds wherever the teacher teaches.
    const blockedBy = (d, w, period) => blocks.find(b => (b.grade == null || b.grade === d.grade) && (!b.weekday || b.weekday === w) && (!b.period || b.period === period)
      && (!b.teacher || teachersOf(d).includes(b.teacher)) && (!b.group || d.groups.includes(b.group)) && (!b.room || C.flat(b.room) === C.flat(d.room)));
    // 요일별 시수: the number of periods of that grade on that day (nothing entered for the grade: no limit).
    const dayLimit = (grade, w) => { const list = plan.dayHours?.grades?.[grade]; return list && list.some(n => n > 0) ? list[w - 1] || 0 : 20; };
    const rows = Math.max(7, plan.dayHours?.max || 0, ...taken.map(e => e.period));
    // What stands in the way of lesson `u` on a cell. `hard`: nothing can be done there. `ids`: the lessons that
    // would have to give way; `fixed`: one of them carries a mark.
    const way = (u, w, period) => {
      const out = { hard: '', why: '', ids: new Set(), fixed: false, room: false };
      for (let k = 0; k < u.length && !out.hard; k++) for (const d of ds(u)) {
        if (period + k > dayLimit(d.grade, w)) { out.hard = 'hours'; break; }
        const b = blockedBy(d, w, period + k);
        if (b) { out.hard = b.temp ? 'temp' : 'block'; break; }
        for (const e of taken) if (e.id !== u.id && e.w === w && e.period === period + k) {
          const why = hit(d, e);
          if (why) { out.ids.add(e.id); out.why = out.why || why; if (e.lock !== 'none') out.fixed = true; }
          else if (C.flat(roomAt(u, d, k)) === C.flat(e.room)) out.room = true;
        }
      }
      return out;
    };
    const teacherRef = id => { const d = [...demands.values()].find(x => x.teacher === id); return d ? { teacher: d.teacher, post: d.post } : null; };
    const markTag = lock => lock === 'none' ? [] : [{ t: L.markWord[lock] || L.lock, tone: lock === 'temporary' ? 'd' : '' }];
    return { plan, demands, unitMap, placed, blocks, ds, label, taken, teachersOf, dayLimit, rows, way, teacherRef, markTag, sameRoom };
  }
  const slotWord = (w, period) => L.weekdays[w - 1] + ' ' + X.period(period);

  /* ---------- 수동으로 수정하기 (planning-22, -23) ---------- */
  function Base({ p }) {
    const { v } = p;
    const [grade, setGrade] = useState(firstGrade(v));
    const [mode, setMode] = useState('class');
    const [which, setWhich] = useState('');
    const [unit, setUnit] = useState('');             // a lesson that is being placed: one not placed yet, or a placed one that moves
    const [sel, setSel] = useState(null);             // { id } a placed lesson, { w, period } an empty cell
    const [ask, setAsk] = useState(null);             // { w, period, ids }: the cell holds other lessons; the popup asks what to do with them
    const [askBusy, setAskBusy] = useState(false);
    const [auto, setAuto] = useState(null);           // null | { mode, priority, periods, seen }: the popup 「자동으로 채우기」
    const [autoBusy, setAutoBusy] = useState(false);  // a command of that popup is running
    if (!v.term) return html`<${M.Nothing} p=${p} />`;
    const { plan, demands, unitMap, placed, blocks, ds, label, taken, teachersOf, dayLimit, rows, way, teacherRef, markTag, sameRoom } = planOf(v);
    const units = (plan.units || []).filter(u => u.grade === grade);
    const inGrade = [...demands.values()].filter(d => d.grade === grade);
    const options = mode === 'class' ? [...new Set(inGrade.flatMap(d => d.groups))].sort((a, b) => a - b).map(g => [String(g), X.classOf(grade, g)])
      : mode === 'teacher' ? [...new Map(inGrade.map(d => [d.teacher, d.teacherName]))].sort((a, b) => a[1].localeCompare(b[1], 'ko'))
      : [...new Set(inGrade.flatMap(d => d.specialRoom ? [d.room, d.specialRoom] : [d.room]))].sort((a, b) => a.localeCompare(b, 'ko')).map(r => [r, r]);
    const key = options.some(o => o[0] === which) ? which : options[0]?.[0] || '';
    // `e`: a placed hour (its own room counts); without it, a lesson that is in that room for any of its hours.
    const inView = (d, e) => mode === 'class' ? d.grade === grade && d.groups.includes(Number(key)) : mode === 'teacher' ? teachersOf(d).includes(key)
      : e ? C.flat(e.room) === C.flat(key) : [d.room, d.specialRoom || ''].some(r => C.flat(r) === C.flat(key));
    // Only the lessons of the shown class, teacher or room; the same lesson several times is one chip with its count.
    const waiting = units.filter(u => !placed.has(u.id) && ds(u).some(d => inView(d)));
    const piles = [...waiting.reduce((m, u) => { const k = label(u) + '|' + u.length; (m.get(k) || m.set(k, []).get(k)).push(u); return m; }, new Map()).values()];
    // A lesson that was placed or taken off meanwhile is no longer chosen.
    const chosen = unit && unitMap.get(unit) || null;
    const moving = !!chosen && placed.has(chosen.id);
    const picked = sel?.id && placed.has(sel.id) ? unitMap.get(sel.id) || null : null;
    const applied = (v.draft || []).some(l => l.demandId);
    const top = Math.max(rows, ...(chosen ? [chosen.length] : []));
    const viewBlock = (w, period) => blocks.find(b => (!b.weekday || b.weekday === w) && (!b.period || b.period === period)
      && (mode === 'teacher' ? b.teacher === key && (b.grade == null || b.grade === grade)
        : b.grade === grade && (mode === 'class' ? b.group === Number(key) : b.room && C.flat(b.room) === C.flat(key))));
    const put = async (w, period, more) => {
      const done = await p.run('place', { id: chosen.id, weekday: w, period, ...(more || {}) }, moving ? L.movedOne : L.placedOne);
      if (done.ok) { setUnit(''); setSel(null); }
      return done;
    };
    const press = (w, period) => {
      const at = way(chosen, w, period);
      if (at.ids.size) setAsk({ w, period, ids: [...at.ids] }); else put(w, period);
    };
    // 함께 옮기기: the lessons of that cell go to the cell this lesson leaves. 빼고 옮기기: they go back to 아직 못 놓은 수업.
    const settle = async together => {
      setAskBusy(true);
      const from = placed.get(chosen.id);
      const done = together ? await p.run('move', { rows: [{ id: chosen.id, weekday: ask.w, period: ask.period }, ...ask.ids.map(id => ({ id, weekday: from.weekday, period: from.period }))] }, L.movedOne, { conflict: L.swapNo })
        : await put(ask.w, ask.period, { displace: ask.ids });
      setAskBusy(false);
      if (together && done.ok) { setUnit(''); setSel(null); }
      if (done.ok || done.error === 'lost') setAsk(null);
    };
    const askCard = ask && chosen ? html`<${Popup} title=${moving ? L.moveTitle : L.putTitle} busy=${askBusy} onClose=${() => setAsk(null)}
      foot=${html`<${Btn} disabled=${askBusy} onClick=${() => setAsk(null)}>${X.cancel}<//>
        ${moving ? html`<${Btn} disabled=${p.off || askBusy} onClick=${() => settle(false)}>${L.moveOut}<//><${Btn} primary data-autofocus disabled=${p.off || askBusy} onClick=${() => settle(true)}>${L.moveSwap}<//>`
          : html`<${Btn} primary data-autofocus disabled=${p.off || askBusy} onClick=${() => settle(false)}>${L.putOut}<//>`}`}>
      <${KV} rows=${[[L.moveWhat, label(chosen)], [L.moveTo, slotWord(ask.w, ask.period)],
        [L.moveThere, html`${ask.ids.map(id => html`<div class="tt-cut" title=${label(unitMap.get(id))}>${label(unitMap.get(id))}</div>`)}`]]} /><//>` : null;

    const teacher = mode === 'teacher' ? teacherRef(key) : null;
    const scope = () => mode === 'teacher' ? { ...teacher, ...(v.grant?.grade ? { grade } : {}) } : mode === 'class' ? { grade, group: Number(key) } : { grade, room: key };
    const markCell = async kind => {
      const b = viewBlock(sel.w, sel.period);
      if (b) { const done = await p.run('blockRemove', { id: b.id }, L.markOff[b.temp ? 'temporary' : 'forbid']); if (!done.ok || kind === 'none') return; }
      if (kind !== 'none') await p.run('block', { ...scope(), cells: [[sel.w, sel.period]], ...(kind === 'temporary' ? { temp: true } : {}) }, L.markOn[kind]);
    };

    let side;
    if (picked) {
      const pl = placed.get(picked.id);
      const take = async () => { const done = await p.run('unplace', { id: picked.id }, L.unplaced1); if (done.ok) setSel(null); };
      const mark = lock => p.run('lock', { id: picked.id, lock }, lock === 'none' ? L.markOff[pl.lock === 'temporary' ? 'temporary' : 'manual'] : L.markOn[lock]);
      side = html`<${Card} cls="tt-side" title=${L.unitPanel}>
        <b class="tt-big tt-cut" title=${label(picked)}>${label(picked)}</b>
        <${KV} rows=${[[X.mine.when, slotWord(pl.weekday, pl.period) + (picked.length > 1 ? ' · ' + L.run(picked.length) : '')],
          [L.lock, pick(pl.lock, mark, [['none', L.lockWord.none], ['manual', L.lockWord.manual], ['temporary', L.lockWord.temporary], ...(pl.lock === 'batch' ? [['batch', L.lockWord.batch]] : [])],
            { 'aria-label': L.lock, disabled: p.off, title: L.markTip[pl.lock] || L.markTip.manual })]]} />
        <div class="tt-acts">
          <${Btn} disabled=${p.off || pl.lock !== 'none'} why=${pl.lock !== 'none' ? L.cant.locked : null} onClick=${() => { setUnit(picked.id); setSel(null); }}>${L.move}<//>
          <${Btn} disabled=${p.off || pl.lock !== 'none'} why=${pl.lock !== 'none' ? L.cant.locked : null} onClick=${take}>${L.unplace}<//>
        </div><//>`;
    } else if (sel && !sel.id) {
      const b = viewBlock(sel.w, sel.period);
      side = html`<${Card} cls="tt-side" title=${L.emptyPanel}>
        <${KV} rows=${[[X.mine.when, slotWord(sel.w, sel.period)], [X.ops.view, options.find(o => o[0] === key)?.[1] || ''],
          [L.lock, pick(b ? (b.temp ? 'temporary' : 'forbid') : 'none', markCell, [['none', L.lockWord.none], ['forbid', L.forbidWord], ['temporary', L.tempWord]],
            { 'aria-label': L.lock, disabled: p.off || !key, title: b ? L.markTip[b.temp ? 'temporary' : 'forbid'] : L.markTip.forbid })]]} /><//>`;
    } else {
      side = html`<${Card} cls="tt-side" title=${chosen ? L.unitPanel : L.emptyPanel}>
        ${chosen ? html`<b class="tt-big tt-cut" title=${label(chosen)}>${label(chosen)}</b>
          ${moving ? html`<div class="tt-acts"><${Btn} onClick=${() => { setSel({ id: chosen.id }); setUnit(''); }}>${L.moveStop}<//></div>` : null}` : null}<//>`;
    }

    const body = () => ({ mode: auto.mode, priority: auto.priority, periods: Number(auto.periods), grade });
    const preview = async () => {
      setAutoBusy(true);
      const done = await p.query('autoPreview', body());
      setAutoBusy(false);
      if (done.ok) setAuto({ ...auto, seen: done.result }); else p.say(p.words(done.error));
    };
    const applyAuto = async () => {
      setAutoBusy(true);
      const done = await p.run('autoPlan', { ...body(), candidate: auto.seen.candidate }, L.autoApplied);
      setAutoBusy(false);
      // Applied, or no answer: the popup closes (the window's band then holds [결과 확인]; nothing is sent again).
      if (done.ok || done.error === 'lost') setAuto(null);
    };
    const closeAuto = () => setAuto(null);
    // The choices, [미리 보기], what it would do and [적용] are one popup (owner 2026-12-18); the whole list of lessons it
    // cannot place is there, the middle scrolls.
    const autoCard = auto ? html`<${Popup} title=${L.auto} size="mid" busy=${autoBusy} onClose=${closeAuto}
      foot=${html`<${Btn} disabled=${autoBusy} onClick=${closeAuto}>${X.cancel}<//><${Btn} primary disabled=${p.off || autoBusy || !auto.seen?.canApply} onClick=${applyAuto}>${L.autoApply}<//>`}>
      <div class="tt-week">
        <span class="tt-pair"><${Sub}>${L.autoScope}<//>${pick(auto.mode, val => setAuto({ ...auto, mode: val, seen: null }), [['fill', L.autoFill], ['rebuild', L.autoRebuild]])}</span>
        <span class="tt-pair"><${Sub}>${L.autoPriority}<//>${pick(auto.priority, val => setAuto({ ...auto, priority: val, seen: null }), [['spread', L.autoSpread], ['load', L.autoLoad]])}</span>
        <span class="tt-pair"><${Sub}>${L.autoPeriods}<//><input type="number" class="tt-input tt-mini" min="1" max="12" value=${auto.periods} onInput=${e => setAuto({ ...auto, periods: e.currentTarget.value, seen: null })} /></span>
        <span class="tt-sp"></span><${Btn} disabled=${p.off || autoBusy} onClick=${preview}>${L.autoPreview}<//></div>
      ${auto.seen ? html`<p class="tt-sub">${[L.autoPlaced(auto.seen.placements.length), L.autoLeft(auto.seen.unassigned.length)].join(' · ')}${!auto.seen.canApply ? ' · ' + L.autoNothing : ''}</p>
        ${auto.seen.limited ? html`<${Why} tone="warn">${L.autoLimited}<//>` : null}
        ${auto.seen.unassigned.map(x => html`<div class="tt-lrow"><span>${unitMap.get(x.id) ? label(unitMap.get(x.id)) : ''}</span><span class="tt-sp"></span>
          <${Sub}>${x.reasons.map(r => L.autoWhy[r] || r).join(' · ')}<//></div>`)}` : null}
    <//>` : null;

    // 중복교시 (planning-23): the same subject of a class twice on one day is only marked.
    const twice = e => taken.some(x => x !== e && x.id !== e.id && x.w === e.w && x.d.id === e.d.id);
    // A timetable that is still being made is printed only here, by the one who makes it (cover-24).
    const sheets = () => { const at = (w, period) => taken.find(x => x.w === w && x.period === period && inView(x.d, x));
      return [{ title: X.view.titleOf(options.find(o => o[0] === key)?.[1] || ''), sub: TT.View.subOf(p, L.baseStage(applied)), grid: true, head: [X.view.period, ...L.weekdays],
        rows: Array.from({ length: top }, (_, i) => [String(i + 1), ...[1, 2, 3, 4, 5].map(w => { const e = at(w, i + 1);
          return e ? [e.d.subject, mode === 'teacher' ? classLabel(e.d) : mode === 'room' ? classLabel(e.d) + ' · ' + e.d.teacherName : e.d.teacherName] : ''; })]) }]; };
    return html`<${TermPick} p=${p} />
      <div class="tt-stage"><${Chip}>${L.baseStage(applied)}<//><span class="tt-sp"></span>
        ${gradePick(v, grade, g => { setGrade(g); setUnit(''); setSel(null); })}
        ${v.grant?.grade ? html`<${Btn} ground disabled=${p.off || !units.length} onClick=${() => setAuto({ mode: 'fill', priority: 'spread', periods: 7, seen: null })}>${L.auto}<//>` : null}</div>
      ${autoCard}${askCard}
      <${Card} title=${L.unplaced} small=${waiting.length || ''}>
        ${waiting.length ? html`<div class="tt-pool">${piles.map(pile => { const u = pile.find(x => x.id === unit) || pile[0]; return html`<button type="button" class=${'tt-poolitem' + (unit === u.id ? ' on' : '')} aria-pressed=${unit === u.id ? 'true' : 'false'}
          onClick=${() => { setUnit(unit === u.id ? '' : u.id); setSel(null); }}>${label(u)}${u.length > 1 ? html`<i>${L.run(u.length)}</i>` : null}${pile.length > 1 ? html`<i>${pile.length}</i>` : null}</button>`; })}</div>`
          : html`<p class="tt-sub">${units.length ? L.unplacedNone : L.baseNoDemand}</p>`}
      <//>
      ${units.length ? html`<div class="tt-cols"><${Card}>
        <div class="tt-week tt-week2"><${Sub}>${X.ops.view}<//>
          ${pick(mode, val => { setMode(val); setWhich(''); setSel(null); }, [['class', X.ops.byClass], ['teacher', X.ops.byTeacher], ['room', X.ops.byRoom]], { class: 'tt-select tt-short', 'aria-label': X.ops.view })}
          ${pick(key, val => { setWhich(val); setSel(null); }, options, { 'aria-label': X.ops.which })}
          <span class="tt-sp"></span><${More} items=${TT.View.items(p, sheets, mode, true)} /></div>
        <${Grid} small heads=${L.weekdays} periods=${Array.from({ length: top }, (_, i) => i + 1)} cell=${(w, period) => {
          const where = slotWord(w, period);
          if (chosen) {
            const own = taken.find(x => x.id === chosen.id && x.w === w && x.period === period && inView(x.d, x));
            if (own) return { b: own.d.subject, s: L.move, picked: true };
            const at = way(chosen, w, period);
            const here = taken.find(x => x.w === w && x.period === period && inView(x.d, x));
            const name = here ? here.d.subject : '';
            if (period + chosen.length - 1 > top) return { b: name, s: L.cant.short, off: true, tip: L.cant.short };
            if (at.hard) return { b: at.hard === 'hours' ? 'X' : name, s: L.cant[at.hard], off: true, cls: at.hard === 'hours' ? 'none' : at.hard === 'temp' ? 'tmp' : '', tip: at.hard === 'hours' ? X.error.period : L.markTip[at.hard === 'temp' ? 'temporary' : 'forbid'] };
            if (at.fixed) return { b: name, s: L.cant.locked, off: true, tip: L.markTip.manual };
            if (at.ids.size) return { b: name || ds(chosen)[0]?.subject || '', s: L.withOthers(at.ids.size), cls: 'need', label: where, tip: [...at.ids].map(id => label(unitMap.get(id))).join('\n'), pick: () => press(w, period) };
            return { b: ds(chosen)[0]?.subject || '', s: at.room ? L.roomTwice : '', cls: 'can', label: where, pick: () => press(w, period) };
          }
          const e = taken.find(x => x.w === w && x.period === period && inView(x.d, x));
          if (e) return { b: e.d.subject, s: mode === 'teacher' ? classLabel(e.d) : mode === 'room' ? classLabel(e.d) + ' · ' + e.d.teacherName : e.d.teacherName,
            tags: [...markTag(e.lock), ...(mode === 'class' && twice(e) ? [{ t: L.twice, tone: 'a' }] : []), ...(sameRoom(e) ? [{ t: L.roomTwice, tone: 'a' }] : [])], picked: sel?.id === e.id, cls: e.lock === 'temporary' ? 'tmp' : '',
            label: [where, e.d.subject].join(' '), tip: e.lock !== 'none' ? L.markTip[e.lock] : null, pick: () => setSel(sel?.id === e.id ? null : { id: e.id }) };
          const b = viewBlock(w, period);
          if (b) return { b: b.temp ? L.tempWord : L.forbidWord, s: '', cls: b.temp ? 'booked tmp' : 'booked', tip: L.markTip[b.temp ? 'temporary' : 'forbid'], picked: sel?.w === w && sel?.period === period, label: where, pick: () => setSel({ w, period }) };
          if (period > dayLimit(grade, w)) return { b: 'X', s: '', cls: 'none', off: true, tip: X.error.period };
          return null;
        }} empty=${(w, period) => chosen ? null : { picked: sel?.w === w && sel?.period === period, label: slotWord(w, period),
          pick: () => setSel(sel?.w === w && sel?.period === period ? null : { w, period }) }} />
      <//>${side}</div>` : null}`;
  }

  /* ---------- 이동/배정금지 (planning-20, -21): the marks on a teacher's timetable ---------- */
  function Forbid({ p }) {
    const { v } = p;
    const [who, setWho] = useState('');
    const [kind, setKind] = useState('assign');      // 'assign': 이동금지 on a lesson, 배정금지 on an empty cell · 'temp': 임시금지 on both
    const [clear, setClear] = useState(null);        // null | { all, teachers: [] }: the popup 「임시금지 풀기」
    const [busy, setBusy] = useState(false);
    if (!v.term) return html`<${M.Nothing} p=${p} />`;
    const { demands, placed, blocks, taken, teachersOf, rows, teacherRef, markTag } = planOf(v);
    const names = new Map();
    for (const d of demands.values()) { names.set(d.teacher, d.teacherName); for (const a of d.assistants || []) if (!names.has(a.teacher)) names.set(a.teacher, a.teacherName || a.name || ''); }
    const list = [...names].sort((a, b) => a[1].localeCompare(b[1], 'ko'));
    const key = names.has(who) ? who : list[0]?.[0] || '';
    const mine = e => teachersOf(e.d).includes(key);
    const marksOf = id => blocks.filter(b => b.teacher === id).length + new Set(taken.filter(e => e.lock !== 'none' && teachersOf(e.d).includes(id)).map(e => e.id)).size;
    const tempOf = id => blocks.some(b => b.teacher === id && b.temp) || taken.some(e => e.lock === 'temporary' && teachersOf(e.d).includes(id));
    const lessonAt = (w, period) => taken.find(e => e.w === w && e.period === period && mine(e));
    const blockAt = (w, period) => blocks.find(b => b.teacher === key && (!b.weekday || b.weekday === w) && (!b.period || b.period === period));
    const ref = () => ({ ...teacherRef(key), ...(v.grant?.grade ? { grade: v.grant.grade } : {}) });
    const temp = kind === 'temp';
    const word = temp ? 'temporary' : 'forbid';
    // A press on a cell: a lesson gets 이동금지 (or 임시금지), an empty cell 배정금지 (or 임시금지); a press on a mark takes it off.
    const cellPress = (w, period) => {
      const e = lessonAt(w, period);
      if (e) { const lock = temp ? 'temporary' : 'manual'; return e.lock === 'none' ? p.run('lock', { id: e.id, lock }, L.markOn[lock]) : p.run('lock', { id: e.id, lock: 'none' }, L.markOff[e.lock === 'temporary' ? 'temporary' : 'manual']); }
      const b = blockAt(w, period);
      return b ? p.run('blockRemove', { id: b.id }, L.markOff[b.temp ? 'temporary' : 'forbid']) : p.run('block', { ...ref(), cells: [[w, period]], ...(temp ? { temp: true } : {}) }, L.markOn[word]);
    };
    // A day name or a period number: every empty cell of it at once; when all of them carry the mark, it comes off.
    const many = cells => {
      const free = cells.filter(([w, period]) => !lessonAt(w, period));
      const open = free.filter(([w, period]) => !blockAt(w, period));
      if (open.length) return p.run('block', { ...ref(), cells: open, ...(temp ? { temp: true } : {}) }, L.markOn[word]);
      const ids = [...new Set(free.map(([w, period]) => blockAt(w, period)).filter(b => b && b.id).map(b => b.id))];
      return ids.length ? p.run('blockRemove', { ids }, L.markOff[word]) : null;
    };
    const periods = Array.from({ length: rows }, (_, i) => i + 1);
    const dayPress = Object.assign(w => { if (key && !p.off) many(periods.map(period => [w, period])); }, { tip: L.dayTip });
    const periodPress = Object.assign(period => { if (key && !p.off) many([1, 2, 3, 4, 5].map(w => [w, period])); }, { tip: L.periodTip });
    const temps = list.filter(([id]) => tempOf(id));
    const doClear = async () => {
      setBusy(true);
      const done = await p.write('tempClear', clear.all ? { all: true } : { teachers: clear.teachers });
      setBusy(false);
      if (done.ok) { p.say(L.tempCleared(done.result?.count || 0)); setClear(null); }
      else if (done.error === 'lost') setClear(null);
      else if (!['gone', 'signin'].includes(done.error)) p.say(p.words(done.error));
    };
    const flip = id => setClear({ all: false, teachers: clear.teachers.includes(id) ? clear.teachers.filter(x => x !== id) : [...clear.teachers, id] });
    const clearCard = clear ? html`<${Popup} title=${L.tempClear} busy=${busy} onClose=${() => setClear(null)}
      foot=${html`<${Btn} disabled=${busy} onClick=${() => setClear(null)}>${X.cancel}<//><${Btn} primary disabled=${p.off || busy || !(clear.all || clear.teachers.length)} onClick=${doClear}>${L.tempDo}<//>`}>
      ${temps.length ? html`<label class="tt-check"><input type="checkbox" checked=${clear.all} onChange=${() => setClear({ all: !clear.all, teachers: [] })} /><span>${L.tempAll}</span></label>
        <div class="tt-line"></div>
        ${temps.map(([id, name]) => html`<label class=${'tt-check' + (clear.all ? ' off' : '')}><input type="checkbox" checked=${clear.all || clear.teachers.includes(id)} disabled=${clear.all} onChange=${() => flip(id)} /><span>${name}</span></label>`)}`
        : html`<p class="tt-sub">${L.tempNone}</p>`}<//>` : null;
    if (!list.length) return html`<${TermPick} p=${p} /><${Empty}>${L.baseNoDemand}<//>`;
    return html`<${TermPick} p=${p} />${clearCard}
      <div class="tt-reg">
        <${Card} title=${L.regTeachers} small=${L.people(list.length)}>
          <div class="tt-tl"><table class="wk-table"><thead><tr><th>${L.markHead.name}</th><th class="n c-h">${L.markHead.count}</th></tr></thead>
            <tbody>${list.map(([id, name]) => { const n = marksOf(id); return html`<tr class=${'can' + (id === key ? ' sel' : '')} onClick=${() => setWho(id)}>
              <td><button type="button" class="wk-name" title=${name} aria-pressed=${id === key ? 'true' : 'false'}>${name}</button></td><td class="n">${n || ''}</td></tr>`; })}</tbody></table></div>
        <//>
        <div class="tt-reg-right"><${Card} title=${names.get(key)} right=${html`<span class="tt-pair"><${Sub}>${L.markKind}<//>
            ${pick(kind, setKind, [['assign', L.markKinds.assign], ['temp', L.markKinds.temp]], { 'aria-label': L.markKind })}</span>
            <${Btn} disabled=${p.off} onClick=${() => setClear({ all: false, teachers: tempOf(key) ? [key] : [] })}>${L.tempClear}<//>`}>
          <${Grid} small heads=${L.weekdays} headPick=${dayPress} periodPick=${periodPress} periods=${periods} cell=${(w, period) => {
            const where = slotWord(w, period), e = lessonAt(w, period);
            if (e) return { b: e.d.subject, s: classLabel(e.d), tags: markTag(e.lock), cls: e.lock === 'temporary' ? 'tmp' : '', off: p.off, label: [where, e.d.subject].join(' '),
              tip: L.markTip[e.lock === 'none' ? (temp ? 'temporary' : 'manual') : e.lock], pick: () => cellPress(w, period) };
            const b = blockAt(w, period);
            if (b) return { b: b.temp ? L.tempWord : L.forbidWord, s: '', cls: b.temp ? 'booked tmp' : 'booked', off: p.off, label: where, tip: L.markTip[b.temp ? 'temporary' : 'forbid'], pick: () => cellPress(w, period) };
            return null;
          }} empty=${(w, period) => ({ label: slotWord(w, period), pick: () => { if (!p.off) cellPress(w, period); } })} />
        <//></div>
      </div>`;
  }

  /* ---------- 일괄 배정하기 (planning-11): one lesson of many classes onto one day and period ---------- */
  function Batch({ p }) {
    const { v } = p;
    const [grade, setGrade] = useState(0);            // 0: every grade
    const [slot, setSlot] = useState(null);           // { w, period }
    const [subject, setSubject] = useState('');
    const [off, setOff] = useState([]);               // unit ids the 수업계 took out of this run
    const [seen, setSeen] = useState(null);           // the preview: { rows: [{ id, reasons }], count }
    const [busy, setBusy] = useState(false);
    if (!v.term) return html`<${M.Nothing} p=${p} />`;
    const { plan, placed, ds, taken, dayLimit, rows, unitMap } = planOf(v);
    const grades = gradesOf(v).filter(g => !v.grant?.grade || g === v.grant.grade);
    const scope = grade ? [grade] : grades;
    // Lessons of one class that are not placed yet.
    const open = (plan.units || []).filter(u => scope.includes(u.grade) && !placed.has(u.id) && ds(u).length === 1 && ds(u)[0].groups.length === 1);
    const subjects = [...new Set(open.map(u => ds(u)[0].subject))].sort((a, b) => a.localeCompare(b, 'ko'));
    const chosen = subjects.includes(subject) ? subject : subjects[0] || '';
    const lines = [];
    for (const u of open) { const d = ds(u)[0]; if (d.subject === chosen && !lines.some(x => x.d.grade === d.grade && x.d.groups[0] === d.groups[0])) lines.push({ u, d }); }
    lines.sort((a, b) => a.d.grade - b.d.grade || a.d.groups[0] - b.d.groups[0]);
    const going = lines.filter(x => !off.includes(x.u.id));
    const batchAt = (w, period) => new Set(taken.filter(e => e.lock === 'batch' && e.w === w && e.period === period && scope.includes(e.d.grade)).map(e => e.id)).size;
    const preview = async () => {
      if (!slot) { p.say(L.batchSlotFirst); return; }
      const done = await p.query('batchPreview', { rows: going.map(x => ({ id: x.u.id, weekday: slot.w, period: slot.period })) });
      if (done.ok) setSeen(done.result); else p.say(p.words(done.error));
    };
    const can = seen ? seen.rows.filter(r => !r.reasons.length) : [];
    const apply = async () => {
      setBusy(true);
      const done = await p.run('placeBatch', { rows: can.map(r => ({ id: r.id, weekday: slot.w, period: slot.period })) }, L.batchDone(can.length));
      setBusy(false);
      if (done.ok || done.error === 'lost') { setSeen(null); setOff([]); }
    };
    const close = () => setSeen(null);
    const pop = seen ? html`<${Popup} title=${X.menu.batch} size="mid" busy=${busy} onClose=${close}
      foot=${html`<${Btn} data-autofocus disabled=${busy} onClick=${close}>${X.cancel}<//><${Btn} primary disabled=${p.off || busy || !can.length} onClick=${apply}>${L.batchApply(can.length)}<//>`}>
      <${KV} rows=${[[L.batchSlot, slotWord(slot.w, slot.period)], [L.subject, chosen]]} />
      <table class="wk-table"><thead><tr><th>${L.batchHead.klass}</th><th>${L.batchHead.teacher}</th><th>${L.batchHead.result}</th></tr></thead>
        <tbody>${seen.rows.map(r => { const d = unitMap.get(r.id) && ds(unitMap.get(r.id))[0]; const why = r.reasons.map(x => L.batchWhy[x] || L.autoWhy[x] || x).join(' · ');
          return html`<tr class=${r.reasons.length ? 'dim' : ''}><td>${d ? X.classShort(d.grade, d.groups[0]) : ''}</td><td class="tt-cut" title=${d?.teacherName}>${d?.teacherName}</td>
            <td class="tt-cut" title=${why || L.batchCan}>${why || L.batchCan}</td></tr>`; })}</tbody></table><//>` : null;
    const periods = Array.from({ length: rows }, (_, i) => i + 1);
    return html`<${TermPick} p=${p} />${pop}
      <div class="tt-stage"><span class="tt-sp"></span>
        ${pick(grade, val => { setGrade(Number(val)); setOff([]); }, [...(grades.length > 1 ? [[0, L.allGrades]] : []), ...grades.map(g => [g, L.gradeOf(g)])], { 'aria-label': X.hours.grade })}
        ${pick(chosen, val => { setSubject(val); setOff([]); }, subjects.map(s => [s, s]), { 'aria-label': L.subject, disabled: !subjects.length })}
        <${Btn} primary disabled=${p.off || !going.length} onClick=${preview}>${L.batchDo}<//></div>
      <div class="tt-cols">
        <${Card} title=${L.batchSlot} small=${slot ? slotWord(slot.w, slot.period) : ''}>
          <${Grid} small heads=${L.weekdays} periods=${periods} cell=${(w, period) => {
            const n = batchAt(w, period), on = slot?.w === w && slot?.period === period;
            if (scope.every(g => period > dayLimit(g, w))) return { b: 'X', s: '', cls: 'none', off: true, tip: X.error.period };
            return n ? { b: L.batchCount(n), s: '', picked: on, label: slotWord(w, period), pick: () => setSlot(on ? null : { w, period }) } : null;
          }} empty=${(w, period) => ({ picked: slot?.w === w && slot?.period === period, label: slotWord(w, period), pick: () => setSlot(slot?.w === w && slot?.period === period ? null : { w, period }) })} />
        <//>
        <${Card} cls="tt-side" title=${L.batchLessons} small=${lines.length ? going.length + '/' + lines.length : ''}>
          ${lines.length ? html`<div class="tt-tl tt-batch">${lines.map(x => html`<label class="tt-check"><input type="checkbox" checked=${!off.includes(x.u.id)}
            onChange=${() => setOff(off.includes(x.u.id) ? off.filter(id => id !== x.u.id) : [...off, x.u.id])} /><b>${X.classShort(x.d.grade, x.d.groups[0])}</b>
            <span class="tt-cut" title=${x.d.teacherName}>${x.d.teacherName}</span></label>`)}</div>` : html`<p class="tt-sub">${L.batchNone}</p>`}
        <//></div>`;
  }

  /* ---------- 작업기록 열람 (planning-27): what was done to the plan, and going back to a line ---------- */
  function Worklog({ p }) {
    const { v } = p;
    const [sel, setSel] = useState('');
    const [ask, setAsk] = useState(false);
    const [busy, setBusy] = useState(false);
    const [clash, setClash] = useState(false);
    if (!v.term) return html`<${M.Nothing} p=${p} />`;
    const lines = v.planner?.worklog || [];
    const when = at => C.stamp(at);
    const what = e => {
      const i = e.info || {}, out = [L.logAction[e.action] || L.logAction.other];
      if (i.lesson) {
        const s = i.lesson;
        out.push([s.teacher, s.subject, (s.groups || []).map(g => X.classShort(s.grade, g)).join(',')].join(' · ') + (s.more ? ' 외 ' + s.more : ''));
        if (s.from || s.to) out.push([s.from ? L.slot(s.from[0], s.from[1]) : '', s.to ? L.slot(s.to[0], s.to[1]) : ''].filter(Boolean).join(' → '));
      } else for (const k of ['placed', 'moved', 'removed']) if (i[k]) out.push(L.logCount(L.logKind[k], i[k]));
      if (i.marked && !i.lesson) out.push(L.logCount(L.lock, i.marked));
      if (i.rows) out.push(L.logRows(i.rows));
      if (i.marksOn) out.push(L.logCount(L.markSet.forbid, L.logCells(i.marksOn)));
      if (i.marksOff) out.push(L.logCount(L.markSet.none, L.logCells(i.marksOff)));
      if (i.back) out.push(L.logBack(when(i.back.at)));
      if (i.year) out.push(String(i.year));
      if (i.date) out.push(C.mdw(i.date[0] + '-' + String(i.date[1]).padStart(2, '0') + '-' + String(i.date[2]).padStart(2, '0')));
      if (i.weeks) out.push(L.logWeeks(i.weeks));
      if (i.periods) out.push(L.logPeriods(i.periods));
      if (i.name) out.push(i.name);
      return out.join(' · ');
    };
    const at = lines.findIndex(e => e.id === sel), line = at >= 0 ? lines[at] : null;
    const restore = async () => {
      setBusy(true);
      const done = await p.write('planRestore', { id: line.id });
      setBusy(false);
      if (done.ok) { p.say(L.restored); setAsk(false); setSel(''); }
      else if (done.error === 'conflict') setClash(true);
      else if (done.error === 'lost') setAsk(false);
      else if (!['gone', 'signin'].includes(done.error)) p.say(p.words(done.error));
    };
    const close = () => { setAsk(false); setClash(false); };
    const pop = ask && line ? html`<${Popup} title=${L.restore} busy=${busy} onClose=${close}
      foot=${html`<${Btn} data-autofocus disabled=${busy} onClick=${close}>${clash ? X.close : X.cancel}<//><${Btn} primary disabled=${p.off || busy || clash} onClick=${restore}>${L.restore}<//>`}>
      <${KV} rows=${[[L.logHead.at, when(line.at)], [L.logHead.actor, line.actor], [L.logHead.what, html`<span title=${what(line)}>${what(line)}</span>`]]} />
      <p class="tt-say">${L.restoreNote}</p>
      ${clash ? html`<${Why} tone="warn">${L.restoreClash}<//>` : null}<//>` : null;
    const chunks = [];
    for (let i = 0; i < lines.length; i += 10) chunks.push({ id: 'c' + i, from: i, rows: lines.slice(i, i + 10) });
    return html`<${TermPick} p=${p} />${pop}
      <${Card} title=${X.menu.worklog} small=${lines.length ? L.logLines(lines.length) : ''}
        right=${html`<${Btn} primary disabled=${p.off || !line || at === 0} onClick=${() => { setClash(false); setAsk(true); }}>${L.restore}<//>`}>
        ${lines.length ? html`<${Pages} rows=${chunks} size=${1} arrows label=${X.menu.worklog} draw=${c => html`<table class="wk-table tt-wl"><thead><tr><th class="c-at">${L.logHead.at}</th><th class="c-who">${L.logHead.actor}</th><th>${L.logHead.what}</th></tr></thead>
          <tbody>${c.rows.map((e, i) => html`<tr class=${'can' + (e.id === sel ? ' sel' : '')} onClick=${() => setSel(e.id === sel ? '' : e.id)}>
            <td><button type="button" class="wk-name" aria-pressed=${e.id === sel ? 'true' : 'false'}>${when(e.at)}</button>${c.from + i === 0 ? html` <${Chip}>${L.logNow}<//>` : null}</td>
            <td class="tt-cut" title=${e.actor}>${e.actor}</td><td class="tt-cut" title=${what(e)}>${what(e)}</td></tr>`)}</tbody></table>`} />`
          : html`<p class="tt-sub">${L.logNone}</p>`}
      <//>`;
  }

  /* ---------- 특별작업 (step 2, part 3): 연속수업 · 동시수업 · 특별실 배정, 복수교사 열람, 특별작업 도구 ----------
     The server decides (src/timetable/special.js). One rule for the lessons already placed: they keep their weekday
     and period, and only a lesson that no longer fits there is 미배정 again; the answer says how many hours. */
  const send = async (p, action, payload, said, own) => {
    const done = await p.write(action, payload);
    if (done.ok) p.say(said + (done.result?.unplaced ? ' ' + L.lostPlace(done.result.unplaced) : ''));
    else if (!['lost', 'gone', 'signin'].includes(done.error)) p.say((own && own[done.error]) || p.words(done.error));
    return done;
  };
  const plainRow = d => !d.course && !d.timeBand;
  const isVirtual = (plan, grade, g) => { const c = plan.classes?.[grade]; return !!c && g > c[0] && g <= c[0] + c[1]; };
  const groupName = (plan, grade, g) => isVirtual(plan, grade, g) ? L.virtualOf(g) : L.groupOf(g);
  const byClass = (a, b) => a.grade - b.grade || a.group - b.group || a.subject.localeCompare(b.subject, 'ko');
  // 연속시수 as 컴시간 writes it: 「2」, 「2,2」, 「3」, 「3,2」 … for a lesson of `hours` a week.
  const runsFor = hours => {
    const out = [];
    const go = (list, left, max) => { for (let n = 2; n <= Math.min(max, left); n++) { const next = [...list, n]; out.push(next.join(',')); go(next, left - n, n); } };
    go([], hours, 4);
    return out.slice(0, 40);
  };
  const runPick = (value, set, hours, more) => pick(value, set, [['', L.lockWord.none], ...[...new Set([...runsFor(hours), ...(value && value !== '?' ? [value] : [])])].map(r => [r, r]),
    ...(value === '?' ? [['?', L.consecMixed]] : [])], { class: 'tt-select tt-cell', 'aria-label': L.consecRuns, ...more });
  const runs = text => text ? text.split(',').map(Number) : [];

  /* 연속수업 배정 (planning-17): 연속수업 등록부 */
  function Consec({ p }) {
    const { v } = p;
    const [grade, setGrade] = useState(firstGrade(v));
    if (!v.term) return html`<${M.Nothing} p=${p} />`;
    const plan = v.planner || {};
    const lines = new Map();
    for (const d of (plan.demands || []).filter(d => d.grade === grade && !d.sync && plainRow(d))) {
      const key = d.subject + '\u0000' + d.teacher;
      (lines.get(key) || lines.set(key, { d, list: [] }).get(key)).list.push(d);
    }
    const sorted = [...lines.values()].sort((a, b) => a.d.subject.localeCompare(b.d.subject, 'ko') || a.d.teacherName.localeCompare(b.d.teacherName, 'ko'));
    const set = (line, val) => send(p, 'consecutive', { grade, subject: line.d.subject, teacher: line.d.teacher, post: line.d.post, blocks: runs(val) }, L.consecSaved);
    return html`<${TermPick} p=${p} />
      <${Card} title=${L.consecCard} right=${gradePick(v, grade, setGrade)}>
        ${sorted.length ? html`<table class="wk-table tt-hc tt-sp3"><colgroup><col /><col class="c-who" /><col /><col class="c-g" /><col class="c-run" /></colgroup>
          <thead><tr><th>${L.subject}</th><th>${L.teacher}</th><th>${L.klassHead}</th><th class="n">${L.regHead.hours}</th><th>${L.consecRuns}</th></tr></thead>
          <tbody>${sorted.map(line => {
            const hours = line.list.map(d => d.hours), low = Math.min(...hours), high = Math.max(...hours);
            const kinds = new Set(line.list.map(d => (d.blocks || []).join(','))), value = kinds.size > 1 ? '?' : [...kinds][0];
            const classes = line.list.flatMap(d => d.groups).sort((a, b) => a - b).map(g => groupName(plan, grade, g)).join(' · ');
            return html`<tr><td title=${line.d.subject}>${line.d.subject}</td><td title=${line.d.teacherName}>${line.d.teacherName}</td><td title=${classes}>${classes}</td>
              <td class="n">${low === high ? low : low + '–' + high}</td><td>${runPick(value, val => { if (val !== '?') set(line, val); }, low, { disabled: p.off })}</td></tr>`; })}</tbody></table>`
          : html`<p class="tt-sub">${L.baseNoDemand}</p>`}
      <//>`;
  }

  /* 동시수업 배정 (planning-31): 동시수업 등록부. A line is a group; a class has at most one lesson in it. */
  function Sync({ p }) {
    const { v } = p;
    const [grade, setGrade] = useState(firstGrade(v));
    const [sel, setSel] = useState('');
    const [draft, setDraft] = useState(null);     // { members: { class: row id }, runs }; null = as saved
    useLayoutEffect(() => { setDraft(null); }, [sel, grade, v.version, v.term?.id]);
    if (!v.term) return html`<${M.Nothing} p=${p} />`;
    const plan = v.planner || {};
    const all = (plan.demands || []).filter(d => d.grade === grade && plainRow(d) && d.groups.length === 1);
    const names = [...new Set(all.filter(d => d.sync).map(d => d.sync))].sort((a, b) => a.localeCompare(b, 'ko'));
    const fresh = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').find(c => !names.includes(c)) || String(names.length + 1);
    const name = sel !== '+' && names.includes(sel) ? sel : sel !== '+' && names[0] || fresh;
    const isNew = !names.includes(name);
    const of = n => all.filter(d => d.sync === n);
    const saved = { members: Object.fromEntries(of(name).map(d => [d.group, d.id])), runs: (of(name)[0]?.blocks || []).join(',') };
    const now = draft || saved;
    const classes = [...new Set(all.map(d => d.group))].sort((a, b) => a - b);
    const chosen = classes.map(g => all.find(d => d.id === now.members[g])).filter(Boolean);
    const low = chosen.length ? Math.min(...chosen.map(d => d.hours)) : 0;
    const save = async () => {
      if (chosen.length < 2) { p.say(L.syncNeed); return; }
      const done = await send(p, 'syncSet', { grade, name, members: chosen.map(d => d.id), blocks: runs(now.runs).reduce((a, n) => a + n, 0) <= low ? runs(now.runs) : [] }, L.syncSaved, { conflict: L.syncClash });
      if (done.ok) setSel(name);
    };
    const remove = async () => { const done = await send(p, 'syncSet', { grade, name, members: [] }, L.syncRemoved); if (done.ok) setSel(''); };
    return html`<${TermPick} p=${p} />
      <div class="tt-reg wide">
        <${Card} title=${L.syncCard} small=${names.length || ''} right=${html`${gradePick(v, grade, g => { setGrade(g); setSel(''); })}<${Btn} disabled=${p.off} onClick=${() => setSel('+')}>${L.syncAdd}<//>`}>
          ${names.length ? html`<div class="tt-tl"><table class="wk-table"><thead><tr><th>${L.syncHead.name}</th><th class="n c-h">${L.syncHead.count}</th><th class="n c-h">${L.syncHead.hours}</th><th class="c-name">${L.syncHead.runs}</th></tr></thead>
            <tbody>${names.map(n => { const list = of(n); return html`<tr class=${'can' + (!isNew && n === name ? ' sel' : '')} onClick=${() => setSel(n)}>
              <td><button type="button" class="wk-name" title=${n} aria-pressed=${!isNew && n === name ? 'true' : 'false'}>${n}</button></td><td class="n">${list.length}</td>
              <td class="n">${Math.min(...list.map(d => d.hours))}</td><td>${(list[0].blocks || []).join(',')}</td></tr>`; })}</tbody></table></div>`
            : html`<p class="tt-sub">${L.syncNone}</p>`}
        <//>
        <div class="tt-reg-right"><${Card} title=${L.syncName(name)} right=${html`<span class="tt-pair"><${Sub}>${L.syncHead.runs}<//>
            ${runPick(now.runs, val => setDraft({ ...now, runs: val }), low, { class: 'tt-select tt-short', disabled: p.off || chosen.length < 2 })}</span>
            ${isNew ? null : html`<${More} items=${[{ text: L.syncRemove, run: remove }]} />`}<${Btn} primary disabled=${p.off || !draft} onClick=${save}>${L.regSave}<//>`}>
          ${classes.length ? html`<table class="wk-table tt-hc tt-sp3"><colgroup><col class="c-run" /><col /></colgroup>
            <thead><tr><th>${L.klassHead}</th><th>${L.syncLesson}</th></tr></thead>
            <tbody>${classes.map(g => html`<tr><td><b>${groupName(plan, grade, g)}</b></td><td>${pick(now.members[g] || '', val => setDraft({ ...now, members: { ...now.members, [g]: val } }),
              [['', L.lockWord.none], ...all.filter(d => d.group === g && (!d.sync || d.sync === name)).sort(byClass).map(d => [d.id, [d.subject, d.teacherName, L.hoursOf(d.hours)].join(' · ')])],
              { class: 'tt-select tt-cell l', 'aria-label': groupName(plan, grade, g), disabled: p.off })}</td></tr>`)}</tbody></table>`
            : html`<p class="tt-sub">${L.baseNoDemand}</p>`}
        <//></div>
      </div>`;
  }

  /* 특별실 배정 (planning-13, -23, week-19): 특별실 등록부. A 특별실 is a name with the lessons that use it. */
  function SRoom({ p }) {
    const { v } = p;
    const [room, setRoom] = useState('');
    const [added, setAdded] = useState([]);       // names typed here that have no lesson yet
    const [name, setName] = useState('');
    const [grade, setGrade] = useState(firstGrade(v));
    const [subject, setSubject] = useState('');   // '': the lessons registered for the room
    const [draft, setDraft] = useState(null);     // { row id: hours as typed }; null = as saved
    useLayoutEffect(() => { setDraft(null); }, [room, grade, subject, v.version, v.term?.id]);
    if (!v.term) return html`<${M.Nothing} p=${p} />`;
    const { plan, demands, taken, sameRoom } = planOf(v);
    const all = [...demands.values()];
    const same = (a, b) => C.flat(a || '') === C.flat(b || '');
    const names = [];
    for (const n of [...all.map(d => d.specialRoom).filter(Boolean), ...added]) if (!names.some(x => same(x, n))) names.push(n);
    names.sort((a, b) => a.localeCompare(b, 'ko'));
    const cur = names.find(n => same(n, room)) || names[0] || '';
    const users = n => all.filter(d => same(d.specialRoom, n));
    const twice = n => taken.some(e => same(e.room, n) && sameRoom(e));
    const subjects = [...new Set(all.filter(d => d.grade === grade).map(d => d.subject))].sort((a, b) => a.localeCompare(b, 'ko'));
    const shown = (!cur ? [] : subject ? all.filter(d => d.grade === grade && d.subject === subject) : users(cur)).sort(byClass);
    const savedOf = d => same(d.specialRoom, cur) ? String(d.specialHours) : '';
    const value = d => draft && d.id in draft ? draft[d.id] : savedOf(d);
    const add = () => {
      const n = name.trim();
      if (!n) { p.say(L.sroomNameFirst); return; }
      if (!names.some(x => same(x, n))) setAdded([...added, n]);
      setRoom(n); setName('');
    };
    const save = async () => {
      const rows = [];
      for (const d of shown) {
        const t = String(value(d)).trim(), n = t === '' ? 0 : /^\d{1,2}$/.test(t) ? Number(t) : NaN;
        if (Number.isNaN(n) || n > d.hours) { p.say(L.needAll); return; }
        if (t !== savedOf(d) && (n || savedOf(d))) rows.push({ id: d.id, hours: n });
      }
      if (!rows.length) { setDraft(null); return; }
      await send(p, 'specialRoom', { name: cur, rows }, L.sroomSaved, { conflict: L.sroomOther });
    };
    return html`<${TermPick} p=${p} />
      <div class="tt-reg">
        <${Card} title=${L.sroomCard} small=${names.length || ''}>
          ${names.length ? html`<div class="tt-tl"><table class="wk-table"><thead><tr><th>${L.sroomHead.name}</th><th class="n c-h">${L.sroomHead.count}</th><th class="c-h">${L.sroomHead.twice}</th></tr></thead>
            <tbody>${names.map(n => html`<tr class=${'can' + (n === cur ? ' sel' : '')} onClick=${() => setRoom(n)}>
              <td><button type="button" class="wk-name" title=${n} aria-pressed=${n === cur ? 'true' : 'false'}>${n}</button></td><td class="n">${users(n).length || ''}</td>
              <td>${twice(n) ? html`<${Chip} tone="warn">${L.sroomYes}<//>` : ''}</td></tr>`)}</tbody></table></div>`
            : html`<p class="tt-sub">${L.sroomNone}</p>`}
          <div class="tt-lrow tt-nowrap"><input class="tt-input tt-name" placeholder=${L.sroomName} aria-label=${L.sroomName} maxlength="36" value=${name} onInput=${e => setName(e.currentTarget.value)}
            onKeyDown=${e => { if (e.key === 'Enter') add(); }} /><${Btn} onClick=${add}>${L.add}<//></div>
        <//>
        <div class="tt-reg-right"><${Card} title=${cur || L.sroomCard} right=${html`${subject ? gradePick(v, grade, setGrade) : null}
            ${pick(subject, setSubject, [['', L.sroomIn], ...subjects.map(s => [s, s])], { class: 'tt-select tt-short', 'aria-label': L.subject, disabled: !cur })}
            <${Btn} primary disabled=${p.off || !draft || !cur} onClick=${save}>${L.regSave}<//>`}>
          ${shown.length ? html`<div class="tt-hcwrap"><table class="wk-table tt-hc tt-sp3"><colgroup><col class="c-run" /><col /><col class="c-who" /><col class="c-g" /><col class="c-g" /></colgroup>
            <thead><tr><th>${L.klassHead}</th><th>${L.subject}</th><th>${L.teacher}</th><th class="n">${L.regHead.hours}</th><th class="n">${L.sroomUse}</th></tr></thead>
            <tbody>${shown.map(d => html`<tr><td title=${classLabel(d)}>${classLabel(d)}</td><td title=${d.subject}>${d.subject}</td><td title=${d.teacherName}>${d.teacherName}</td><td class="n">${d.hours}</td>
              <td class="n"><input class="tt-input tt-cell" inputmode="numeric" maxlength="2" aria-label=${classLabel(d) + ' ' + L.sroomUse} disabled=${p.off} value=${value(d)}
                onInput=${e => { const val = e.currentTarget.value; setDraft({ ...(draft || {}), [d.id]: val }); }} /></td></tr>`)}</tbody></table></div>`
            : html`<p class="tt-sub">${cur ? L.sroomEmpty : L.sroomNone}</p>`}
        <//></div>
      </div>`;
  }

  /* 복수교사 열람 (week-28): the lessons more than one teacher teaches, and 복수교사 배정하기 */
  function Multi({ p }) {
    const { v } = p;
    const [ask, setAsk] = useState(null);         // { grade, group, id, teacher }: the popup 「복수교사 배정하기」
    const [busy, setBusy] = useState(false);
    if (!v.term) return html`<${M.Nothing} p=${p} />`;
    const plan = v.planner || {};
    const all = plan.demands || [];
    const rows = all.filter(d => (d.assistants || []).length).sort(byClass);
    const staff = [...(v.staff || []), ...(plan.named || [])];
    const names = d => [d.teacherName, ...d.assistants.map(a => a.teacherName)].join(' · ');
    const open = () => { const grade = firstGrade(v); setAsk({ grade, group: 0, id: '', teacher: '' }); };
    const groups = ask ? [...new Set(all.filter(d => d.grade === ask.grade).flatMap(d => d.groups))].sort((a, b) => a - b) : [];
    const group = ask && (groups.includes(ask.group) ? ask.group : groups[0] || 0);
    const lessons = ask ? all.filter(d => d.grade === ask.grade && d.groups.includes(group)).sort(byClass) : [];
    const lesson = ask && (lessons.find(d => d.id === ask.id) || lessons[0] || null);
    const others = lesson ? staff.filter(t => t.id !== lesson.teacher && !lesson.assistants.some(a => a.teacher === t.id)).sort((a, b) => a.name.localeCompare(b.name, 'ko')) : [];
    const mate = ask && others.find(t => t.id === ask.teacher) || null;
    const ref = a => ({ teacher: a.teacher, post: a.post });
    const save = async () => {
      setBusy(true);
      const done = await send(p, 'coTeach', { id: lesson.id, assistants: [...lesson.assistants.map(ref), { teacher: mate.id, post: mate.post }] }, L.multiSaved, { conflict: L.multiSame });
      setBusy(false);
      if (done.ok || done.error === 'lost') setAsk(null);
    };
    const pop = ask ? html`<${Popup} title=${L.multiDo} busy=${busy} onClose=${() => setAsk(null)}
      foot=${html`<${Btn} disabled=${busy} onClick=${() => setAsk(null)}>${X.cancel}<//><${Btn} primary disabled=${p.off || busy || !lesson || !mate} onClick=${save}>${L.regSave}<//>`}>
      <div class="tt-fields">
        ${field(L.gradeHead, pick(ask.grade, val => setAsk({ ...ask, grade: Number(val), group: 0, id: '' }), gradesOf(v).map(g => [g, L.gradeOf(g)])))}
        ${field(L.klassHead, pick(group, val => setAsk({ ...ask, group: Number(val), id: '' }), groups.map(g => [g, groupName(plan, ask.grade, g)])))}
        ${field(L.syncLesson, pick(lesson?.id || '', val => setAsk({ ...ask, id: val }), lessons.map(d => [d.id, [d.subject, names(d)].join(' · ')])))}
        ${field(L.mates, pick(mate?.id || '', val => setAsk({ ...ask, teacher: val }), [['', ''], ...others.map(t => [t.id, t.name])]))}
      </div><//>` : null;
    const totals = new Map((plan.totals || []).map(t => [t.id, t]));
    return html`<${TermPick} p=${p} />${pop}
      <${Card} title=${X.menu.multi} small=${rows.length || ''} right=${html`<${Btn} disabled=${p.off || !all.length} onClick=${open}>${L.multiDo}<//>`}>
        ${rows.length ? html`<table class="wk-table tt-sp3"><colgroup><col class="c-who" /><col /><col /><col class="c-g" /><col class="c-who" /><col class="c-more" /></colgroup>
          <thead><tr><th>${L.klassHead}</th><th>${L.subject}</th><th>${L.teacher}</th><th class="n">${L.regHead.hours}</th><th class="n">${L.swapLost}</th><th></th></tr></thead>
          <tbody>${rows.map(d => { const t = totals.get(d.id); return html`<tr><td title=${classLabel(d)}>${classLabel(d)}</td><td title=${d.subject}>${d.subject}</td><td title=${names(d)}>${names(d)}</td>
            <td class="n">${d.hours}</td><td class="n">${t ? Math.max(0, t.remaining) || '' : ''}</td>
            <td class="tt-morecell"><${More} items=${[{ text: L.multiOff, run: () => send(p, 'coTeach', { id: d.id, assistants: [] }, L.multiOffDone) }]} /></td></tr>`; })}</tbody></table>`
          : html`<p class="tt-sub">${L.multiNone}</p>`}
      <//>`;
  }

  /* 특별작업 도구 (planning-04, -18, -19, -28, -32): 시수 넘기기 · 과목 바꾸기 · 합반 · 요일간 · 교시간 맞교환하기 */
  function HandTools({ p, tool }) {
    const { v } = p, plan = v.planner || {};
    const [who, setWho] = useState('');
    const [taker, setTaker] = useState('');
    const [take, setTake] = useState({});         // row id -> hours to hand over, as typed
    const [line, setLine] = useState('');         // the chosen row of 과목 바꾸기, or the subject whose classes are ticked for 합반
    const [name, setName] = useState({ full: '', short: '' });
    const [ticks, setTicks] = useState([]);
    useLayoutEffect(() => { setTake({}); setLine(''); setName({ full: '', short: '' }); setTicks([]); }, [who, tool, v.version, v.term?.id]);
    const demands = plan.demands || [];
    const people = new Map();
    for (const t of [...(v.staff || []), ...(plan.named || [])]) people.set(t.id, { id: t.id, post: t.post, name: t.name, hours: 0 });
    for (const d of demands) {
      if (!people.has(d.teacher)) people.set(d.teacher, { id: d.teacher, post: d.post, name: d.teacherName, hours: 0 });
      people.get(d.teacher).hours += d.hours;
    }
    const by = (a, b) => a.name.localeCompare(b.name, 'ko') || a.id.localeCompare(b.id);
    const list = [...people.values()].filter(t => t.hours).sort(by);
    if (!list.length) return html`<${Empty}>${L.regNone}<//>`;
    const chosen = list.find(t => t.id === who) || list[0];
    const mine = demands.filter(d => d.teacher === chosen.id && !d.course).sort(byClass);
    const ref = t => ({ teacher: t.id, post: t.post });
    const to = people.get(taker);
    const lines = new Map();
    for (const d of mine) { const key = d.grade + '\u0000' + d.subject; (lines.get(key) || lines.set(key, { key, d, list: [] }).get(key)).list.push(d); }
    const hand = async () => {
      const rows = [];
      for (const d of mine) {
        const t = String(take[d.id] ?? '').trim();
        if (!t) continue;
        if (!/^\d{1,2}$/.test(t) || Number(t) > d.hours) { p.say(L.handNeed); return; }
        if (Number(t)) rows.push({ id: d.id, hours: Number(t) });
      }
      if (!to || to.id === chosen.id || !rows.length) { p.say(L.handNeed); return; }
      const hours = rows.reduce((a, r) => a + r.hours, 0);
      await send(p, 'handover', { from: ref(chosen), to: ref(to), rows }, L.handDone(hours), { conflict: L.handClash });
    };
    const rename = async () => {
      const at = lines.get(line), full = name.full.trim(), short = name.short.trim();
      if (!at || (!full && !short)) { p.say(L.subjNeed); return; }
      await send(p, 'subjectChange', { ids: at.list.map(d => d.id), subject: short || full, full: short ? full : '' }, L.subjDone, { conflict: L.subjClash });
    };
    const single = d => d.groups.length === 1 && plainRow(d);
    const join = async () => {
      const at = lines.get(line), ids = at ? at.list.filter(d => single(d) && ticks.includes(d.id)).map(d => d.id) : [];
      if (ids.length < 2) { p.say(L.mergeNeed); return; }
      await send(p, 'merge', { ids }, L.mergeDone, { conflict: L.mergeClash });
    };
    // 합반 풀기: the one ticked lesson of several classes.
    const joined = (lines.get(line)?.list || []).filter(d => d.groups.length > 1 && ticks.includes(d.id));
    const apart = () => send(p, 'split', { id: joined[0].id }, L.mergeOffDone);
    const tick = (key, id) => { const now = line === key ? ticks : []; setLine(key); setTicks(now.includes(id) ? now.filter(x => x !== id) : [...now, id]); };
    const go = tool === 'handover' ? hand : tool === 'subject' ? rename : join;
    const head = tool === 'handover' ? html`<span class="tt-pair"><${Sub}>${L.taker}<//>${pick(taker, setTaker, [['', ''], ...[...people.values()].filter(t => t.id !== chosen.id).sort(by).map(t => [t.id, t.name])], { class: 'tt-select tt-short', 'aria-label': L.taker })}</span>`
      : tool === 'subject' ? html`<input class="tt-input tt-name" placeholder=${L.full} aria-label=${L.newSubject + ' ' + L.full} maxlength="36" value=${name.full} onInput=${e => { const full = e.currentTarget.value; setName(old => ({ ...old, full })); }} />
          <input class="tt-input tt-name" placeholder=${L.short} aria-label=${L.newSubject + ' ' + L.short} maxlength="36" value=${name.short} onInput=${e => { const short = e.currentTarget.value; setName(old => ({ ...old, short })); }} />`
      : html`<${More} items=${[{ text: L.mergeOff, run: apart, off: p.off || joined.length !== 1 || ticks.length !== 1, why: L.mergeOffNeed, say: p.say }]} />`;
    const body = tool === 'handover' ? html`<table class="wk-table tt-hc tt-sp3"><colgroup><col class="c-who" /><col /><col class="c-g" /><col class="c-who" /></colgroup>
        <thead><tr><th>${L.klassHead}</th><th>${L.subject}</th><th class="n">${L.regHead.hours}</th><th class="n">${L.takeHours}</th></tr></thead>
        <tbody>${mine.map(d => html`<tr><td title=${classLabel(d)}>${classLabel(d)}</td><td title=${d.subject}>${d.subject}</td><td class="n">${d.hours}</td>
          <td class="n"><input class="tt-input tt-cell" inputmode="numeric" maxlength="2" aria-label=${classLabel(d) + ' ' + d.subject + ' ' + L.takeHours} disabled=${p.off} value=${take[d.id] ?? ''}
            onInput=${e => { const val = e.currentTarget.value; setTake(old => ({ ...old, [d.id]: val })); }} /></td></tr>`)}</tbody></table>`
      : html`<table class="wk-table tt-hc tt-sp3"><colgroup><col class="c-g" /><col class="c-subj" /><col /><col class="c-g" /></colgroup>
        <thead><tr><th class="n">${L.gradeHead}</th><th>${L.subject}</th><th>${L.klassHead}</th><th class="n">${L.sum}</th></tr></thead>
        <tbody>${[...lines.values()].map(at => { const n = nameOf(at.d), label = n.short ? n.full + ' (' + n.short + ')' : n.full;
          return html`<tr class=${tool === 'subject' ? 'can' + (line === at.key ? ' sel' : '') : ''} onClick=${tool === 'subject' ? () => setLine(at.key) : null}><td class="n">${at.d.grade}</td>
            <td title=${label}>${tool === 'subject' ? html`<button type="button" class="wk-name" aria-pressed=${line === at.key ? 'true' : 'false'}>${label}</button>` : label}</td>
            <td>${tool === 'subject' ? html`<span title=${at.list.map(classLabel).join(' · ')}>${at.list.map(classLabel).join(' · ')}</span>`
              : html`<span class="tt-ticks">${at.list.map(d => html`<label class=${'tt-check' + (d.sync || !plainRow(d) ? ' off' : '')}><input type="checkbox" disabled=${p.off || !!d.sync || !plainRow(d)}
                checked=${line === at.key && ticks.includes(d.id)} onChange=${() => tick(at.key, d.id)} /><span>${d.groups.length > 1 ? d.groups.join('·') + '반' : groupName(plan, d.grade, d.group)}</span></label>`)}</span>`}</td>
            <td class="n">${at.list.reduce((a, d) => a + d.hours, 0)}</td></tr>`; })}</tbody></table>`;
    return html`<div class="tt-reg">
      <${Card} title=${L.regTeachers} small=${L.people(list.length)}><div class="tt-tl"><table class="wk-table"><thead><tr><th>${L.regHead.name}</th><th class="n c-h">${L.regHead.hours}</th></tr></thead>
        <tbody>${list.map(t => html`<tr class=${'can' + (t.id === chosen.id ? ' sel' : '')} onClick=${() => setWho(t.id)}>
          <td><button type="button" class="wk-name" aria-pressed=${t.id === chosen.id ? 'true' : 'false'} title=${t.name}>${t.name}</button></td><td class="n">${t.hours}</td></tr>`)}</tbody></table></div><//>
      <div class="tt-reg-right"><${Card} title=${chosen.name} small=${L.hoursOf(chosen.hours)} right=${html`${head}<${Btn} primary disabled=${p.off} onClick=${go}>${tool === 'merge' ? L.tools.merge : L.toolGo}<//>`}>
        <div class="tt-hcwrap">${body}</div><//></div>
    </div>`;
  }
  function SwapTools({ p, tool }) {
    const { v } = p;
    const [days, setDays] = useState([1, 2]);
    const [cells, setCells] = useState([[1, 1], [2, 1]]);
    const [seen, setSeen] = useState(null);       // the answer, in the popup
    const [busy, setBusy] = useState(false);
    const { rows, unitMap, label } = planOf(v);
    const day = tool === 'daySwap';
    const go = async () => {
      if (day ? days[0] === days[1] : cells[0].join() === cells[1].join()) { p.say(day ? L.swapDayNeed : L.swapCellNeed); return; }
      setBusy(true);
      const done = await p.write(tool, day ? { a: days[0], b: days[1] } : { a: cells[0], b: cells[1] });
      setBusy(false);
      if (done.ok) setSeen(done.result);
      else if (!['lost', 'gone', 'signin'].includes(done.error)) p.say(p.words(done.error));
    };
    const dayPick = (value, set, name) => pick(value, val => set(Number(val)), L.weekdays.map((d, i) => [i + 1, d]), { class: 'tt-select tt-short', 'aria-label': name });
    const cellPick = (i, name) => html`<span class="tt-pair"><b>${name}</b>${dayPick(cells[i][0], w => setCells(cells.map((c, j) => j === i ? [w, c[1]] : c)), name + ' ' + L.weekday)}
      ${pick(cells[i][1], val => setCells(cells.map((c, j) => j === i ? [c[0], Number(val)] : c)), Array.from({ length: rows }, (_, k) => [k + 1, X.period(k + 1)]), { class: 'tt-select tt-short', 'aria-label': name + ' ' + L.period })}</span>`;
    const lost = (seen?.lost || []).map(id => unitMap.get(id)).filter(Boolean);
    return html`<${Card} title=${L.tools[tool]} small=${L.allGrades} right=${html`<${Btn} primary disabled=${p.off || busy} onClick=${go}>${L.toolGo}<//>`}>
        <div class="tt-week">${day ? html`<span class="tt-pair"><b>${L.swapDays}</b>${dayPick(days[0], w => setDays([w, days[1]]), L.swapDays + ' 1')}${dayPick(days[1], w => setDays([days[0], w]), L.swapDays + ' 2')}</span>`
          : html`${cellPick(0, L.cell1)}${cellPick(1, L.cell2)}`}</div>
      <//>
      ${seen ? html`<${Popup} title=${L.tools[tool]} onClose=${() => setSeen(null)} foot=${html`<${Btn} data-autofocus onClick=${() => setSeen(null)}>${X.close}<//>`}>
        <div class="tt-tiles">${[[seen.moved, L.swapMoved], [seen.lost.length, L.swapLost]].map(([n, t]) => html`<div class="tt-tile"><b>${n}</b><span>${t}</span></div>`)}</div>
        ${lost.map(u => html`<div class="tt-cut" title=${label(u)}>${label(u)}</div>`)}<//>` : null}`;
  }
  function Tools({ p }) {
    const [tool, setTool] = useState('handover');
    if (!p.v.term) return html`<${M.Nothing} p=${p} />`;
    return html`<${TermPick} p=${p} />
      <div class="tt-stage"><span class="tt-pair"><${Sub}>${L.tool}<//>${pick(tool, setTool, Object.entries(L.tools), { 'aria-label': L.tool })}</span></div>
      ${tool === 'daySwap' || tool === 'periodSwap' ? html`<${SwapTools} key=${tool} p=${p} tool=${tool} />` : html`<${HandTools} p=${p} tool=${tool} />`}`;
  }

  /* 실제학급수 · 가상학급수 (planning-32): the 가상학급 are the class numbers after the real ones */
  function Classes({ p }) {
    const { v } = p, saved = v.planner?.classes || {};
    const [f, setF] = useState(null);             // { grade: [real, virtual] } as typed; null = as saved
    useLayoutEffect(() => { setF(null); }, [v.version, v.term?.id]);
    const grades = gradesOf(v);
    const now = f || Object.fromEntries(grades.map(g => [g, [String(saved[g]?.[0] || ''), String(saved[g]?.[1] || '')]]));
    const num = t => /^\d{1,2}$/.test(String(t).trim()) ? Number(t) : String(t).trim() === '' ? 0 : NaN;
    const save = async () => {
      const out = Object.fromEntries(grades.map(g => [g, now[g].map(num)]));
      if (Object.values(out).some(pair => pair.some(n => Number.isNaN(n)))) { p.say(L.needAll); return; }
      if (Object.values(out).some(pair => (!pair[0] && pair[1]) || pair[1] > 30 || pair[0] + pair[1] > 99)) { p.say(L.classBad); return; }
      await p.run('classCount', { grades: out }, L.classSaved, { invalid: L.classBad });
    };
    const cell = (g, i, name) => html`<td class="n"><input class="tt-input tt-cell" inputmode="numeric" maxlength="2" aria-label=${L.gradeOf(g) + ' ' + name} value=${now[g][i]}
      onInput=${e => { const val = e.currentTarget.value; setF({ ...now, [g]: now[g].map((t, j) => j === i ? val : t) }); }} /></td>`;
    return html`<${Card} title=${L.classCard} right=${html`<${Btn} disabled=${p.off || !f} onClick=${save}>${L.regSave}<//>`}>
      <table class="wk-table tt-hc tt-days"><thead><tr><th>${L.gradeHead}</th><th class="n">${L.realCount}</th><th class="n">${L.virtualCount}</th></tr></thead>
        <tbody>${grades.map(g => html`<tr><td><b>${L.gradeOf(g)}</b></td>${cell(g, 0, L.realCount)}${cell(g, 1, L.virtualCount)}</tr>`)}</tbody></table>
    <//>`;
  }

  /* ---------- 배정검색(자동배정) (step 2, part 4; planning-14, -15, -16, -29) ----------
     The server searches and decides (src/timetable/auto.js). The page: the 검색조건 with the number of teachers each one
     catches, whose which weekday for the chosen one, and the commands. What a press did is a popup. */
  function Search({ p }) {
    const { v } = p, S = L.search;
    const [target, setTarget] = useState('all');
    const [rounds, setRounds] = useState('1');
    const [cond, setCond] = useState('unassigned');
    const [busy, setBusy] = useState(false);
    const [res, setRes] = useState(null);         // { title, kind, r }: what the last press did
    const [form, setForm] = useState(null);       // { kind: 'reset' | 'save' | 'list' | 'fresh', ... }: the open popup
    if (!v.term) return html`<${M.Nothing} p=${p} />`;
    const { plan, unitMap, label } = planOf(v);
    const rows = plan.search?.rows || [], saved = plan.saved || [];
    const row = rows.find(r => r.id === cond) || rows[0] || { id: cond, count: 0, hits: [] };
    const names = new Map((plan.demands || []).flatMap(d => [[d.teacher, d.teacherName], ...(d.assistants || []).map(a => [a.teacher, a.teacherName])]));
    const people = [...new Map((plan.demands || []).map(d => [d.teacher, { id: d.teacher, post: d.post, name: d.teacherName }])).values()].sort((a, b) => a.name.localeCompare(b.name, 'ko') || a.id.localeCompare(b.id));
    const none = !(plan.units || []).length;
    // One command at a time; its result opens as a popup. No answer: the window's band holds [결과 확인], nothing is sent again.
    const act = async (title, kind, action, payload) => {
      setBusy(true);
      const done = await p.write(action, payload);
      setBusy(false);
      if (done.ok) { setForm(null); setRes({ title, kind, r: done.result || {} }); }
      else if (done.error === 'lost') setForm(null);
      else if (!['gone', 'signin'].includes(done.error)) p.say(p.words(done.error));
      return done;
    };
    // A short command of the saved timetables: a line at the bottom says what was done.
    const quick = async (action, payload, said, own, keep) => {
      setBusy(true);
      const done = await p.write(action, payload);
      setBusy(false);
      if (done.ok) { p.say(said); setForm(keep ? { kind: 'list', id: '', name: '' } : null); }
      else if (done.error === 'lost') setForm(null);
      else if (!['gone', 'signin'].includes(done.error)) p.say((own && own[done.error]) || p.words(done.error));
    };
    const count = r => r.count == null ? html`<span title=${S.noLunch}>–</span>` : r.count;
    const tile = (n, word) => html`<div class="tt-tile"><b>${n}</b><span>${word}</span></div>`;
    const why = x => x.reasons.map(r => r === 'period' ? S.whyPeriod : L.autoWhy[r] || r).join(' · ');
    const resCard = res ? html`<${Popup} title=${res.title} size="mid" onClose=${() => setRes(null)} foot=${html`<${Btn} primary data-autofocus onClick=${() => setRes(null)}>${X.close}<//>`}>
      ${res.kind === 'reset' ? html`<div class="tt-tiles">${tile(res.r.count, S.resetCount)}${tile(res.r.hours, S.resetHours)}${tile(res.r.kept, S.resetKept)}</div>`
        : html`<div class="tt-tiles">${tile(res.r.hours, S.placed)}${tile(res.r.moved, S.moved)}${tile(res.r.lostCount, S.lost)}${tile(res.r.leftCount, S.left)}</div>
          ${res.r.limited && res.r.leftCount ? html`<${Why} tone="warn">${L.autoLimited}<//>` : null}
          <table class="wk-table tt-hc tt-sc"><colgroup><col /><col class="c-n" /><col class="c-n" /></colgroup>
            <thead><tr><th>${S.head.name}</th><th class="n">${S.before}</th><th class="n">${S.after}</th></tr></thead>
            <tbody>${Object.keys(S.names).map(id => html`<tr><td title=${S.names[id]}>${S.names[id]}</td><td class="n">${res.r.before?.[id] ?? '–'}</td><td class="n"><b>${res.r.after?.[id] ?? '–'}</b></td></tr>`)}</tbody></table>
          ${(res.r.left || []).length ? html`<h3 class="tt-h3 tt-h3-in">${S.left}<small>${res.r.leftCount}</small></h3>
            ${res.r.left.map(x => html`<div class="tt-lrow tt-nowrap"><span class="tt-cut" title=${unitMap.get(x.id) ? label(unitMap.get(x.id)) : ''}>${unitMap.get(x.id) ? label(unitMap.get(x.id)) : ''}</span><span class="tt-sp"></span>
              <${Sub} cls="tt-cut">${why(x)}<//></div>`)}
            ${res.r.leftCount > res.r.left.length ? html`<p class="tt-sub">${S.more(res.r.leftCount - res.r.left.length)}</p>` : null}` : null}`}
    <//>` : null;

    const closeForm = () => setForm(null);
    const typed = () => (form.name || '').trim();
    let formCard = null;
    if (form?.kind === 'reset') {
      const go = () => {
        const who = people.find(t => t.id === form.teacher);
        if (form.what === 'teacher' && !who) { p.say(S.needTeacher); return; }
        act(S.reset, 'reset', 'planReset', { what: form.what, ...(form.what === 'teacher' ? { teacher: who.id, post: who.post } : {}), ...(form.locked ? { locked: true } : {}) });
      };
      formCard = html`<${Popup} title=${S.reset} busy=${busy} onClose=${closeForm}
        foot=${html`<${Btn} disabled=${busy} onClick=${closeForm}>${X.cancel}<//><${Btn} primary disabled=${p.off || busy} onClick=${go}>${S.resetDo}<//>`}>
        ${field(S.resetWhat, pick(form.what, val => setForm({ ...form, what: val }), Object.entries(S.resets)))}
        ${field(S.head.teacher, pick(form.teacher, val => setForm({ ...form, teacher: val }), [['', ''], ...people.map(t => [t.id, t.name])], { disabled: form.what !== 'teacher' }))}
        <label class="tt-check"><input type="checkbox" checked=${!!form.locked} onChange=${() => setForm({ ...form, locked: !form.locked })} /><span>${S.resetLocked}</span></label><//>`;
    } else if (form?.kind === 'save' || form?.kind === 'fresh') {
      const fresh = form.kind === 'fresh';
      const go = () => {
        if (!typed()) { p.say(S.needName); return; }
        quick(fresh ? 'planNew' : 'planSave', { name: typed() }, fresh ? S.freshDone : S.saved, { conflict: S.sameName, capacity: S.full });
      };
      formCard = html`<${Popup} title=${fresh ? S.fresh : S.save} busy=${busy} onClose=${closeForm}
        foot=${html`<${Btn} disabled=${busy} onClick=${closeForm}>${X.cancel}<//><${Btn} primary disabled=${p.off || busy} onClick=${go}>${fresh ? S.freshDo : S.saveDo}<//>`}>
        ${field(fresh ? S.freshName : S.name, text(form.name || '', val => setForm({ ...form, name: val }), { maxlength: 36 }))}<//>`;
    } else if (form?.kind === 'list') {
      const one = saved.find(s => s.id === form.id) || null;
      const ask = form.ask && one ? form.ask : '';
      const stop = () => setForm({ ...form, ask: '' });
      formCard = ask ? html`<${Popup} title=${ask === 'open' ? S.open : S.remove} busy=${busy} onClose=${stop}
          foot=${html`<${Btn} data-autofocus disabled=${busy} onClick=${stop}>${X.cancel}<//>
            ${ask === 'open' ? html`<${Btn} primary disabled=${p.off || busy} onClick=${() => quick('planOpen', { id: one.id }, S.opened, { conflict: S.openClash })}>${S.open}<//>`
              : html`<${Btn} primary disabled=${p.off || busy} onClick=${() => quick('planDelete', { id: one.id }, S.removed, null, true)}>${S.remove}<//>`}`}>
          <${KV} rows=${[[S.listHead.name, html`<span class="tt-cut" title=${one.name}>${one.name}</span>`], [S.listHead.at, C.stamp(one.at)], [S.listHead.actor, one.actor], [S.listHead.left, L.hoursOf(one.unplaced)]]} />
          ${ask === 'remove' ? html`<p class="tt-say">${S.removeAsk}</p>` : null}<//>`
        : html`<${Popup} title=${S.list} size="mid" busy=${busy} onClose=${closeForm}
          foot=${html`<${Btn} disabled=${busy} onClick=${closeForm}>${X.close}<//><${Btn} disabled=${p.off || busy || !one} onClick=${() => setForm({ ...form, ask: 'remove' })}>${S.remove}<//>
            <${Btn} primary disabled=${p.off || busy || !one} onClick=${() => setForm({ ...form, ask: 'open' })}>${S.open}<//>`}>
          <div class="tt-week"><span class="tt-pair"><${Sub}>${S.name}<//>${text(form.name || '', val => setForm({ ...form, name: val }), { maxlength: 36, disabled: !one, 'aria-label': S.name, class: 'tt-input tt-sname' })}</span>
            <${Btn} disabled=${p.off || busy || !one || !typed() || typed() === one.name} onClick=${() => quick('planRename', { id: one.id, name: typed() }, S.renamed, { conflict: S.sameName }, true)}>${S.rename}<//></div>
          <div class="tt-tl tt-savedlist"><table class="wk-table tt-sv"><colgroup><col /><col class="c-at" /><col class="c-who" /><col class="c-n" /></colgroup>
            <thead><tr><th>${S.listHead.name}</th><th>${S.listHead.at}</th><th>${S.listHead.actor}</th><th class="n">${S.listHead.left}</th></tr></thead>
            <tbody>${saved.map(s => html`<tr class=${'can' + (s.id === form.id ? ' sel' : '')} onClick=${() => setForm({ ...form, id: s.id, name: s.name })}>
              <td><button type="button" class="wk-name" aria-pressed=${s.id === form.id ? 'true' : 'false'} title=${s.name}>${s.name}</button></td>
              <td>${C.stamp(s.at)}</td><td title=${s.actor}>${s.actor}</td><td class="n">${s.unplaced}</td></tr>`)}</tbody></table>
            ${saved.length ? null : html`<p class="tt-sub">${S.listNone}</p>`}</div><//>`;
    }

    const more = [
      { text: S.reset, run: () => setForm({ kind: 'reset', what: 'auto', teacher: '', locked: false }) },
      { line: true },
      { text: S.save, run: () => setForm({ kind: 'save', name: '' }) },
      { text: S.list, run: () => setForm({ kind: 'list', id: '', name: '' }) },
      { text: S.fresh, run: () => setForm({ kind: 'fresh', name: '' }) }];
    const dayWord = w => w ? L.weekdays[w - 1] : '';
    return html`<${TermPick} p=${p} />${resCard}${formCard}
      <div class="tt-stage tt-nowrapline">
        <span class="tt-pair"><${Sub}>${S.target}<//>${pick(target, setTarget, Object.entries(S.targets), { 'aria-label': S.target })}</span>
        <${Btn} primary disabled=${p.off || busy || none} onClick=${() => act(S.assign, 'assign', 'autoAssign', { target })}>${S.assign}<//>
        <span class="tt-pair"><${Sub}>${S.rounds}<//>${pick(rounds, setRounds, [1, 2, 3, 4, 5, 6].map(n => [String(n), S.roundsOf(n)]), { 'aria-label': S.rounds, class: 'tt-select tt-short' })}</span>
        <${Btn} disabled=${p.off || busy || none} onClick=${() => act(S.adjust, 'adjust', 'autoAdjust', { rounds: Number(rounds) })}>${S.adjust}<//>
        <span class="tt-sp"></span><${More} items=${more} /></div>
      <div class="tt-reg">
        <${Card} title=${S.card}><div class="tt-tl tt-fit"><table class="wk-table tt-sc"><colgroup><col /><col class="c-n" /></colgroup>
          <thead><tr><th>${S.head.name}</th><th class="n">${S.head.count}</th></tr></thead>
          <tbody>${rows.map(r => html`<tr class=${'can' + (r.id === row.id ? ' sel' : '')} onClick=${() => setCond(r.id)}>
            <td><button type="button" class="wk-name" aria-pressed=${r.id === row.id ? 'true' : 'false'} title=${S.names[r.id]}>${S.names[r.id]}</button></td><td class="n">${count(r)}</td></tr>`)}</tbody></table></div><//>
        <${Card} title=${S.names[row.id] || ''} small=${row.count == null ? '' : L.people(row.count)}
          right=${html`<${Btn} disabled=${p.off || busy || !row.count} onClick=${() => act(S.adjust, 'adjust', 'autoAdjust', { rounds: Number(rounds), only: row.id })}>${S.adjustOne}<//>`}>
          <div class="tt-tl"><table class="wk-table tt-sc"><colgroup><col /><col class="c-d" /><col class="c-g" /><col class="c-h" /></colgroup>
            <thead><tr><th>${S.head.teacher}</th><th>${S.head.day}</th><th>${S.head.group}</th><th class="n">${S.head.hours}</th></tr></thead>
            <tbody>${(row.hits || []).map(h => html`<tr><td title=${names.get(h[0]) || ''}>${names.get(h[0]) || ''}</td><td>${dayWord(h[1])}</td><td>${h[2] ? X.classShort(h[2], h[3]) : ''}</td><td class="n">${h[4] || ''}</td></tr>`)}</tbody></table>
            ${(row.hits || []).length ? (row.more ? html`<p class="tt-sub">${S.more(row.more)}</p>` : null) : html`<p class="tt-sub">${row.count == null ? S.noLunch : S.none}</p>`}</div><//>
      </div>`;
  }

  /* ---------- 기초시간표 반영하기 (planning-24 · 25 · 26) ---------- */
  function Apply({ p }) {
    const { v } = p, plan = v.planner || {};
    const term = v.term;
    // 반영 일자 starts on today when today is a day of the term, else on the term's first day; again when another term is chosen.
    const inTerm = d => !!term && d >= term.start && d <= term.end;
    const first = term ? (inTerm(v.today) ? v.today : term.start) : '';
    const [day, setDay] = useState(first);
    useEffect(() => { setDay(first); }, [term?.id]);
    const [seen, setSeen] = useState(null);          // what the 반영 would do (or did: seen.applied), in the popup
    const [keep, setKeep] = useState(true);          // 기 수업교환된 교시는 그대로 유지하고 적용한다
    const [busy, setBusy] = useState(false);
    const [why, setWhy] = useState('');
    const [fail, setFail] = useState('');            // why [반영하기] could not even look, in a popup
    if (!term) return html`<${M.Nothing} p=${p} />`;
    const dayOut = L.applyDayOut(C.md(term.start), C.md(term.end));
    // The reason of a refusal; a row of the 시수표 that no longer holds is named (teacher · class · subject).
    const reason = done => {
      const d = done.error === 'stale' && done.detail;
      if (d) return (d.why === 'course' ? L.applyRowCourse : L.applyRowTeacher)([d.teacherName, classLabel(d), d.subject].filter(Boolean).join(' · '));
      return { day: dayOut, weeks: L.applyNoWeeks, rooms: L.applyRoomsWhy, same: L.applyNothing, conflict: L.applyConflict }[done.error] || p.words(done.error);
    };
    const look = async kept => {
      if (!inTerm(day)) { setFail(dayOut); return; }
      setBusy(true);
      const done = await p.query('basePreview', { day, keep: kept });
      setBusy(false);
      if (done.ok) { setKeep(kept); setWhy(''); setSeen(done.result); }
      else if (['gone', 'signin'].includes(done.error)) return;
      else if (seen) setWhy(reason(done));
      // What only this page can say (the date, the row of the 시수표) is a popup; the window's own words stay a toast.
      else if (done.detail || done.error === 'day') setFail(reason(done));
      else p.say(reason(done));
    };
    const apply = async () => {
      setBusy(true); setWhy('');
      const done = await p.write('baseApply', { day, keep });
      setBusy(false);
      if (done.ok) setSeen({ ...done.result, applied: true, canApply: false });
      // No answer: the popup gives way to the window's band and its [결과 확인]; nothing is sent again.
      else if (done.error === 'lost' || ['gone', 'signin'].includes(done.error)) setSeen(null);
      else setWhy(reason(done));
    };
    const close = () => { setSeen(null); setWhy(''); };
    const s = seen;
    const pop = s ? html`<${Popup} title=${X.menu.apply} size="mid" busy=${busy} onClose=${close}
      foot=${html`<${Btn} data-autofocus disabled=${busy} onClick=${close}>${s.applied ? X.close : X.cancel}<//>
        ${s.applied ? null : html`<${Btn} primary disabled=${p.off || busy || !s.canApply} onClick=${apply}>${L.applyGo}<//>`}`}>
      ${s.applied ? html`<p class="tt-say" role="status">${L.applied}</p>` : null}
      <${KV} rows=${[[L.applyDay, C.mdw(s.day)], [L.applyRange, s.to ? L.applyTo(C.mdw(s.to)) : L.applyOpen]]} />
      <div class="tt-tiles">${[[L.applyAdded, s.added], [L.applyUpdated, s.updated], [L.applyRemoved, s.removed], [L.applyKept, s.kept]].map(([name, n]) =>
        html`<div class="tt-tile"><b>${n}</b><span>${name}</span></div>`)}</div>
      ${s.roomCount ? html`<${Why} tone="warn">${L.applyRooms(s.roomCount)} · ${L.applyRoomsWhy}<//>
        <div class="tt-tl tt-poplist"><table class="wk-table"><thead><tr><th>${L.roomHead.day}</th><th>${L.roomHead.period}</th><th>${L.roomHead.room}</th><th class="n">${L.roomHead.count}</th></tr></thead>
          <tbody>${s.rooms.map(r => html`<tr><td>${L.weekdays[r.weekday - 1]}</td><td>${X.period(r.period)}</td><td class="tt-cut" title=${r.room}>${r.room}</td><td class="n">${r.count}</td></tr>`)}</tbody></table></div>` : null}
      ${!s.applied && !s.weeks ? html`<${Why} tone="warn">${L.applyNoWeeks}<//>` : null}
      ${!s.applied && s.weeks && !s.roomCount && !s.canApply ? html`<${Why} tone="warn">${s.blocked ? L.applyConflict : L.applyNothing}<//>` : null}
      ${s.exchangedCount ? html`<h3 class="tt-h3 tt-h3-in">${L.exTitle(s.exchangedCount)}</h3>
        ${s.applied ? null : html`<div class="tt-keeps" role="radiogroup" aria-label=${L.exTitle(s.exchangedCount)}>${[[true, L.keepOn], [false, L.keepOff]].map(([val, word]) => html`<label class="tt-radio">
          <input type="radio" name="tt-keep" checked=${keep === val} disabled=${busy || p.off} onChange=${() => look(val)} /><span>${word}</span></label>`)}</div>`}
        <div class="tt-tl tt-poplist"><table class="wk-table"><thead><tr><th>${L.exHead.now}</th><th>${L.exHead.teacher}</th><th>${L.exHead.subject}</th><th>${L.exHead.was}</th></tr></thead>
          <tbody>${s.exchanged.map(x => html`<tr><td>${C.mdw(x.day)} ${X.period(x.period)}</td><td class="tt-cut" title=${x.teacherName}>${x.teacherName}</td><td class="tt-cut" title=${x.subject}>${x.subject}</td>
            <td>${x.wasDay ? C.mdw(x.wasDay) + ' ' + X.period(x.wasPeriod) : ''}</td></tr>`)}</tbody></table></div>` : null}
      ${s.unplacedCount ? html`<h3 class="tt-h3 tt-h3-in">${s.applied ? L.applyUnplacedDone(s.unplacedCount) : L.applyUnplaced(s.unplacedCount)}</h3><${Unplaced} rows=${s.unplaced} />` : null}
      ${s.requests || s.left ? html`<p class="tt-sub">${[s.requests ? L.applyRequests(s.requests) : '', s.left ? L.applyLeft(s.left) : ''].filter(Boolean).join(' · ')}</p>` : null}
      ${why ? html`<${Why} tone="warn">${why}<//>` : null}
    <//>` : null;
    const done = plan.applied || [];
    const chunks = Array.from({ length: Math.ceil(done.length / 10) }, (_, i) => ({ id: 'c' + i, rows: done.slice(i * 10, i * 10 + 10) }));
    const H = L.histHead;
    return html`<${TermPick} p=${p} />
      <${Card} title=${X.menu.apply}>
        <div class="tt-week"><${Sub}>${L.applyDay}<//>
          <input type="date" class="tt-input tt-date" aria-label=${L.applyDay} min=${term.start} max=${term.end} value=${day} onInput=${e => setDay(e.currentTarget.value)} />
          <span class="tt-sp"></span><${Btn} primary disabled=${p.off || busy || !day} onClick=${() => look(true)}>${L.applyGo}<//></div>
        ${pop}
        ${fail ? html`<${Popup} title=${X.menu.apply} onClose=${() => setFail('')} foot=${html`<${Btn} data-autofocus onClick=${() => setFail('')}>${X.close}<//>`}>
          <p class="tt-say" role="status">${fail}</p><//>` : null}
      <//>
      <${Card} title=${L.histCard} small=${done.length || ''}>
        ${done.length ? html`<${Pages} rows=${chunks} size=${1} arrows label=${L.histCard} draw=${c => html`<table class="wk-table tt-hist"><colgroup><col class="c-d" /><col class="c-at" /><col /><col class="c-m" /><col class="c-n" /></colgroup>
          <thead><tr><th>${H.day}</th><th>${H.at}</th><th>${H.actor}</th><th>${H.mode}</th><th>${H.count}</th></tr></thead>
          <tbody>${c.rows.map(x => html`<tr><td>${C.mdw(x.day)}${x.to ? ' – ' + C.mdw(x.to) : ''}</td><td>${C.stamp(x.at)}</td><td class="tt-cut" title=${x.actor}>${x.actor}</td>
            <td>${x.keep ? L.histKeep : L.histIgnore}</td><td><span class="tt-cut" title=${L.histCount(x.added, x.updated, x.removed)}>${L.histCount(x.added, x.updated, x.removed)}</span></td></tr>`)}</tbody></table>`} />`
          : html`<p class="tt-sub">${L.histNone}</p>`}
      <//>`;
  }

  TT.Plan = { load: Load, basics: Basics, dayhours: DayHours, register: Register, bells: BellsPage, forbid: Forbid, batch: Batch, consec: Consec, sync: Sync, sroom: SRoom, multi: Multi, tools: Tools, base: Base, worklog: Worklog, search: Search, dates: Dates, apply: Apply };
  TT.PlanParts = { TermPick, field, text, pick, gradesOf, firstGrade, gradePick, sheetRows };
})();
