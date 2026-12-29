/* 수업 시간표 관리: 보기와 출력 (step 3 part 5; docs/design/merged-parts/build-step-3.en.md).
   Two things live here:
   1. The one way every timetable page prints and saves a table (cover-24, cover-25): `items(p, sheets, form)` gives the
      ⋮ items [인쇄] and [엑셀] for the tables a page has on screen.
        a sheet   { title, sub, head: [text], rows: [[cell]], grid, wide }     cell: a text, or a list of lines
        print     through the browser's own print window, with the date and time of printing under each table. Nothing is
                  recorded (cover-27), there is no 결재 칸 (cover-25), and a phone has none of this (cover-28).
        book      시험감독: an .xlsx under a name of its own on both.
        file      a tablet's browser page: an .xlsx whose cells are all texts (public/teacher/xlsx-export.js). The Windows
                  app: a .csv through its own save dialog, under the only names that dialog takes (bridge.py
                  timetable_save_file). A text that starts with = + - @ stays a text in both.
   2. The pages: any teacher's, class's or room's week (week-02, day-17), 전체 시간표 of a day (week-05), 공강 시간 확인
      (week-08), 결보강 내역 (cover-26) and 나이스용 수업교환 목록 (exchange-24). They show what the server reads of the
      uploaded timetable (services/central-chat-sender/src/timetable/views.js) and write nothing. */
(function () {
  'use strict';
  const TT = window.TMTT = window.TMTT || {};
  const { useState, useEffect, useRef } = window.preactHooks;
  const X = TT.Text, C = TT.Core, P = TT.Parts;
  const { html, Btn, Card, Sub, Why, WeekHead, Grid, More, Popup, classLabel } = P;
  const V = X.view, H = X.hours, F = X.cover.free, PB = X.pub, DAYS = ['월', '화', '수', '목', '금'];

  /* ---------- printing and files ---------- */
  const lines = cell => (Array.isArray(cell) ? cell : [cell]).map(t => String(t ?? '')).filter(Boolean);
  const flat = cell => lines(cell).join(' ').replace(/[\u0000-\u001f]+/g, ' ');
  const stamp = () => C.korea(Date.now()).slice(0, 16).replace('T', ' ');
  const el = (name, text, cls) => { const n = document.createElement(name); if (cls) n.setAttribute('class', cls); if (text) n.appendChild(document.createTextNode(text)); return n; };

  // The sheets are put beside the window for the time of printing; tt.css shows only them on paper. Everything goes in as
  // text nodes, and no <style> is added: a tablet's page does not allow one.
  let printed = null;
  function print(p, sheets) {
    if (!sheets.length) { p.say(V.nothing); return; }
    if (printed) printed();
    const host = el('div');
    host.setAttribute('id', 'tt-print');
    const at = V.printedAt + ' ' + stamp();
    for (const s of sheets) {
      const box = el('section', '', s.wide ? 'wide' : ''), table = el('table', '', s.grid ? 'grid' : '');
      box.appendChild(el('h1', s.title));
      if (s.sub) box.appendChild(el('p', s.sub));
      const row = (cells, tag) => { const tr = el('tr'); for (const c of cells) { const td = el(tag), t = lines(c); t.forEach((x, i) => td.appendChild(el('div', x, i ? 'more' : ''))); tr.appendChild(td); } return tr; };
      const head = el('thead'), body = el('tbody');
      head.appendChild(row(s.head, 'th'));
      for (const r of s.rows) body.appendChild(row(r, 'td'));
      table.appendChild(head); table.appendChild(body); box.appendChild(table);
      for (const line of s.more || []) box.appendChild(el('p', line));      // the duties of the week under the table
      box.appendChild(el('p', at, 'at'));
      host.appendChild(box);
    }
    document.body.appendChild(host);
    document.body.setAttribute('data-tt-print', '1');
    let timer = 0;
    const done = () => {
      if (printed !== done) return;
      printed = null; clearTimeout(timer);
      host.remove(); document.body.removeAttribute('data-tt-print'); window.removeEventListener('afterprint', done);
    };
    printed = done;
    window.addEventListener('afterprint', done);
    window.print();
    // A browser that never says the window was closed: the sheets go away by themselves.
    timer = setTimeout(done, 60000);
  }

  const grids = sheets => sheets.map(s => [[s.title], ...(s.sub ? [[s.sub]] : []), s.head.map(flat), ...s.rows.map(r => r.map(flat)), ...(s.more || []).map(t => [t])]);
  // A text that starts like a formula gets ' in front of it, so that a spreadsheet program shows it and never counts it.
  const csvCell = t => '"' + (/^\s*[=+\-@]/.test(t) ? "'" + t : t).replace(/"/g, '""') + '"';
  const csv = sheets => '\ufeff' + grids(sheets).map(rows => rows.map(r => r.map(csvCell).join(',')).join('\r\n')).join('\r\n\r\n');
  // A sheet's tab: 31 letters, without the signs Excel does not take, each name once.
  function tabs(sheets) {
    const used = new Set();
    return grids(sheets).map((rows, i) => {
      const base = flat(sheets[i].title).replace(/[\[\]:*?\/\\']/g, ' ').trim().slice(0, 26) || String(i + 1);
      let name = base;
      for (let n = 2; used.has(name.toLowerCase()); n++) name = base + ' ' + n;
      used.add(name.toLowerCase());
      return [name, rows];
    });
  }
  // form: 'class' | 'teacher' | 'room' | 'neis' | 'changes'; made: a timetable that is still being made.
  async function file(p, sheets, form, made) {
    if (!sheets.length) { p.say(V.nothing); return; }
    if (P.WEB) {
      try {
        const X2 = window.TMXlsxExport;
        X2.download(X2.workbook(tabs(sheets)), flat(sheets[0].title).replace(/[\\/:*?"<>|]/g, ' ').trim() + '.xlsx');
        p.say(H.exported);
      } catch (_) { p.say(V.fileFailed); }
      return;
    }
    const t = p.v.term;
    if (await p.saveFile(['timetable', t.year, t.half, made ? 'draft' : 'published', p.v.version, form].join('-') + '.csv', csv(sheets))) p.say(H.exported);
  }
  // An .xlsx of its own name, for the pages with a door of their own (시험감독, step 5: bridge.py exam_table_save): the sheets under one
  // another on one tab, the same on the PC and on a tablet. Every cell is a text, so a formula is never one.
  const plain = (text, most) => flat(text).replace(/[^\p{L}\p{N}_ ·-]/gu, ' ').replace(/ +/g, ' ').trim().slice(0, most).trim();
  async function book(p, sheets, name) {
    if (!sheets.length) { p.say(V.nothing); return; }
    const rows = grids(sheets).flatMap((list, i) => [...(i ? [['']] : []), ...list]), title = plain(name, 31) || '1', file = (plain(name, 60) || '1') + '.xlsx';
    if (P.WEB) { try { window.TMXlsxExport.download(window.TMXlsxExport.workbook([[title, rows]]), file); p.say(H.exported); } catch (_) { p.say(V.fileFailed); } return; }
    if (await p.saveTable(file, title, rows)) p.say(H.exported);
  }
  // `sheets` is a list or a function that gives one (or a promise of one; null: it could not be read and was said).
  const got = async (sheets, use) => { const s = await (typeof sheets === 'function' ? sheets() : sheets); if (s) await use(s); };
  // form { book: name }: the .xlsx above.
  const items = (p, sheets, form, made) => [
    { text: V.print, run: () => got(sheets, s => print(p, s)) },
    { text: V.excel, off: !P.WEB && !(form && form.book ? p.saveTable : p.saveFile), why: H.exportOff, say: p.say, run: () => got(sheets, s => (form && form.book ? book(p, s, form.book) : file(p, s, form, made))) }];

  /* ---------- a week as a sheet ---------- */
  const namesOf = l => (l.teachers || C.team(l).map(a => a.teacherName)).filter(Boolean).join(' · ');
  const weekText = week => C.md(week) + ' – ' + C.md(C.add(week, 4));
  const subOf = (p, text) => [p.v.school, text].filter(Boolean).join(' · ');
  // The two lines of a lesson: what it is, and who and where, seen from a class, a teacher or a room.
  const linesOf = (l, kind, home) => [l.subject, (kind === 'teacher' ? [classLabel(l), l.room] : kind === 'room' ? [classLabel(l), namesOf(l)]
    : [namesOf(l), home ? C.awayRoom(home, l) : l.room]).filter(Boolean).join(' · ')];
  const joined = list => (list.length === 1 ? list[0] : [0, 1].map(i => [...new Set(list.map(t => t[i]).filter(Boolean))].join(' / ')));
  // cell(day, period) -> a cell of the sheet; until: the last day that is shown.
  function weekSheet(p, title, week, rows, cell, until, more = []) {
    const { times } = C.gridTimes(rows, week, p.v.today);
    return { title, sub: subOf(p, weekText(week)), grid: true, head: [V.period, ...C.weekDays(week).map((d, i) => DAYS[i] + ' ' + C.md(d))],
      rows: C.periods(rows).map(n => [[String(n), times.get(n) || ''], ...C.weekDays(week).map(d => (until && d > until ? V.hidden : cell(d, n)))]), ...(more.length ? { more } : {}) };
  }
  const lessonSheet = (p, title, week, rows, kind, until) => { const home = kind === 'class' ? C.homeRooms(rows) : null;
    return weekSheet(p, title, week, rows, (d, n) => { const here = rows.filter(l => l.day === d && l.period === n); return here.length ? joined(here.map(l => linesOf(l, kind, home))) : ''; }, until); };

  /* ---------- reading ---------- */
  // One question at a time goes to the server; while the window reads something else, the question waits.
  const pause = ms => new Promise(r => setTimeout(r, ms));
  async function ask(p, action, payload) {
    for (let i = 0; ; i++) {
      const done = await p.query(action, payload);
      if (done.ok || done.error !== 'busy' || i >= 60) return done;
      await pause(200);
    }
  }
  // { result, error, busy } of a read; a result is only ever shown under the question it answers.
  function useRead(p, action, payload) {
    const [S, setS] = useState(null);
    const asked = payload ? JSON.stringify(payload) : '';
    useEffect(() => {
      if (!asked) return undefined;
      let live = true;
      ask(p, action, payload).then(done => { if (live) setS({ asked, ...(done.ok ? { result: done.result } : { error: done.error }) }); });
      return () => { live = false; };
    }, [asked, p.v.version, p.v.term?.id]);
    return asked && S?.asked === asked ? { result: S.result || null, error: S.error || '', busy: false } : { result: null, error: '', busy: !!asked };
  }
  const oops = (p, code) => (code ? html`<${Why} tone="warn">${p.words(code)}<//>` : null);
  const select = (label, value, options, set, cls) => html`<select class=${'tt-select' + (cls ? ' ' + cls : '')} aria-label=${label} value=${value} onChange=${e => set(e.currentTarget.value)}>
    ${options.map(([k, t]) => html`<option value=${k}>${t}</option>`)}</select>`;
  const tick = (label, on, set) => html`<label class="tt-check tt-oneline"><input type="checkbox" checked=${on} onChange=${() => set(!on)} /><span>${label}</span></label>`;
  const classText = key => { const [g, n] = key.split('-').map(Number); return X.classOf(g, n); };
  const personText = t => t.name + (t.subject ? ' (' + t.subject + ')' : '');
  const KINDS = { teacher: V.teacher, class: V.klass, room: V.room };
  const optionsOf = (lists, kind) => !lists ? [] : kind === 'teacher' ? lists.teachers.map(t => [t.id, personText(t)])
    : kind === 'class' ? lists.classes.map(k => [k, classText(k)]) : lists.rooms.map(r => [r, r]);
  const dayText = day => C.mdw(day);
  // The day a page of one date opens on: today, or the first school day of the week it is given.
  const nearDay = (v, week) => { const t = v.term, wd = C.weekday(v.today);
    const day = wd >= 1 && wd <= 5 && v.today >= t.start && v.today <= t.end ? v.today : week; return day < t.start ? t.start : day; };
  const dateBox = (v, day, set) => html`<input type="date" class="tt-input tt-date" aria-label=${V.day} min=${v.term.start} max=${v.term.end} value=${day}
    onInput=${e => { const val = e.currentTarget.value; if (val >= v.term.start && val <= v.term.end) set(val); }} />`;

  /* ---------- a teacher's, a class's or a room's week (week-02, day-17): lessons of the uploaded timetable only ----------
     `own`: the page is 내 시간표, whose own timetable is the first choice; setKind('') goes back to it. */
  function School({ p, kind, setKind, own }) {
    const { v, week } = p;
    const [ids, setIds] = useState({ teacher: '', class: p.homeClass || '', room: '' });
    const lists = useRef(null);
    const id = ids[kind];
    const seen = useRead(p, 'schoolWeek', v.term && v.edition ? (id ? { week, kind, id } : { week }) : null), r = seen.result;
    if (r) lists.current = r.lists;
    const options = optionsOf(lists.current, kind);
    useEffect(() => {
      // Nothing chosen yet: the first of the list. What was chosen is no longer there: the list is read again.
      if (seen.error === 'stale' && id) setIds(old => ({ ...old, [kind]: '' }));
      else if (r && !id && options.length) setIds(old => ({ ...old, [kind]: options[0][0] }));
    }, [r, seen.error, id, kind]);
    if (!v.term || !v.edition) return html`<${TT.Mine.Nothing} p=${p} />`;
    const rows = r && r.kind === kind ? r.rows : [], until = r?.until || '', home = kind === 'class' ? C.homeRooms(rows) : null;
    const name = options.find(o => o[0] === id)?.[1] || (kind === 'class' && id ? classText(id) : '');
    // The mark 「바뀜」 of my own lessons stays on the table of a class I teach.
    const changed = C.changedIds(v), marks = new Set((v.classSchedule || []).filter(l => changed.has(l.id)).flatMap(l => C.groupsOf(l).map(g => [l.day, l.period, l.grade, g].join('/'))));
    const marked = l => l.groups.some(g => marks.has([l.day, l.period, l.grade, g].join('/')));
    const sheets = () => (r && id ? [lessonSheet(p, V.titleOf(name), week, rows, kind, until)] : []);
    return html`<${Card}>
        <${WeekHead} v=${v} week=${week} move=${p.move} />
        <div class="tt-week tt-week2 tt-nowrapline">
          ${select(V.look, kind, [...(own ? [['', V.mine]] : []), ...Object.entries(KINDS)], setKind, 'tt-short')}
          ${select(KINDS[kind], id, options.length ? options : [[id, name]], val => setIds(old => ({ ...old, [kind]: val })))}
          ${kind === 'class' && id && id === p.homeClass ? html`<${Sub}>${X.cls.home}<//>` : null}
          <span class="tt-sp"></span><${More} items=${items(p, sheets, kind)} /></div>
        ${seen.error === 'stale' ? null : oops(p, seen.error)}
        <div aria-busy=${seen.busy ? 'true' : 'false'}><${Grid} small week=${week} today=${v.today} periods=${C.periods(rows)} ...${C.gridTimes(rows, week, v.today)}
          holiday=${day => (until && day > until ? V.hidden : '')} cell=${(day, period) => {
            const here = rows.filter(l => l.day === day && l.period === period);
            if (!here.length) return null;
            const [b, s] = joined(here.map(l => linesOf(l, kind, home))), chg = here.some(marked);
            return { b, s, tip: [b, s].filter(Boolean).join('\n'), tags: chg ? [{ t: X.tag.changed, tone: 'b' }] : [], cls: chg ? 'chg' : '' };
          }} /></div>
      <//>`;
  }

  /* ---------- 전체 시간표 of a day (week-05): the classes are the columns, the periods the rows ---------- */
  function DayTable({ p }) {
    const { v, week } = p;
    const [day, setDay] = useState(() => (v.term ? nearDay(v, week) : ''));
    const [grade, setGrade] = useState(Number((p.homeClass || '').split('-')[0]) || 0);
    const [who, setWho] = useState(true);
    const seen = useRead(p, 'schoolDay', v.term && v.edition && day ? { day } : null), r = seen.result;
    const known = useRef([]);
    if (r) known.current = r.classes;
    if (!v.term || !v.edition) return html`<${TT.Mine.Nothing} p=${p} />`;
    const all = known.current, grades = [...new Set(all.map(k => Number(k.split('-')[0])))], g = grades.includes(grade) ? grade : grades[0] || 0;
    const rows = r?.rows || [], columns = n => all.filter(k => Number(k.split('-')[0]) === n), cols = columns(g);
    const at = (key, n) => { const [x, y] = key.split('-').map(Number); const here = rows.filter(l => l.period === n && l.grade === x && l.groups.includes(y));
      return here.length ? joined(here.map(l => [l.subject, who ? namesOf(l) : ''])) : null; };
    const top = C.periods(rows);
    const { times } = C.gridTimes(rows.filter(l => l.grade === g), day, day);
    const sheet = n => { const t = C.gridTimes(rows.filter(l => l.grade === n), day, day).times; return { title: V.dayTitle(PB.gradeOf(n)), sub: subOf(p, dayText(day)), grid: true, wide: true,
      head: [V.period, ...columns(n).map(classText)], rows: top.map(x => [[String(x), t.get(x) || ''], ...columns(n).map(k => at(k, x) || '')]) }; };
    const ready = () => (r && !r.hidden && rows.length);
    const more = [...items(p, () => (ready() ? [sheet(g)] : []), 'class'), ...(grades.length > 1 ? [{ line: true },
      { text: V.allGradesPrint, run: () => print(p, ready() ? grades.map(sheet) : []) }] : [])];
    return html`<${Card}>
        <div class="tt-week tt-nowrapline">${dateBox(v, day, setDay)}
          ${select(H.grade, String(g), grades.length ? grades.map(n => [String(n), PB.gradeOf(n)]) : [['0', '']], val => setGrade(Number(val)), 'tt-short')}
          ${tick(V.names, who, setWho)}<span class="tt-sp"></span><${More} items=${more} /></div>
        ${oops(p, seen.error)}
        <div class="tt-tl tt-freebox" aria-busy=${seen.busy ? 'true' : 'false'}><table class="wk-table tt-cv tt-day" style=${{ minWidth: 60 + cols.length * 84 }}>
          <thead><tr><th class="c-p">${V.period}</th>${cols.map(k => html`<th>${classText(k)}</th>`)}</tr></thead>
          <tbody>${r && (r.hidden || !rows.length) ? html`<tr><td colspan=${cols.length + 1} class="tt-sub">${r.hidden ? V.hiddenDay : H.noneDay}</td></tr>`
            : top.map(n => html`<tr><td class="c-p">${n}${times.get(n) ? html`<i>${times.get(n)}</i>` : null}</td>
              ${cols.map(k => { const t = at(k, n); return html`<td title=${t ? t.filter(Boolean).join('\n') : null}>${t ? html`<b class="tt-cut">${t[0]}</b><span class="tt-cut">${t[1]}</span>` : null}</td>`; })}</tr>`)}</tbody></table></div>
      <//>`;
  }

  /* ---------- 공강 시간 확인 (week-08) ---------- */
  const MOST = 40;
  function FreeTime({ p }) {
    const { v, week } = p;
    const [picked, setPicked] = useState([]);
    const [choose, setChoose] = useState(false);
    const [slot, setSlot] = useState(null);
    const on = !!(v.term && v.edition);
    // The list of teachers does not change with the week that is shown.
    const list = useRead(p, 'schoolWeek', on ? { week } : null);
    const people = useRef([]);
    if (list.result) people.current = list.result.lists.teachers;
    const known = picked.filter(id => people.current.some(t => t.id === id));
    const seen = useRead(p, 'freeTogether', on && known.length ? { week, teachers: known } : null), r = known.length ? seen.result : null;
    useEffect(() => { setSlot(null); }, [week, known.join(' ')]);
    if (!on) return html`<${TT.Mine.Nothing} p=${p} />`;
    const until = (r || list.result)?.until || '', count = known.length;
    const busy = (day, period) => r.cells.find(c => c.day === day && c.period === period)?.busy || [];
    const flip = id => setPicked(old => (old.includes(id) ? old.filter(x => x !== id) : [...old, id]));
    const who = known.map(id => people.current.find(t => t.id === id)).map(personText);
    const here = r && slot && !(until && slot.day > until) ? busy(slot.day, slot.period) : null;
    const top = C.periods(r?.cells || []);
    const sheets = () => (r ? [{ title: V.freeTitle, sub: subOf(p, weekText(week) + ' · ' + who.join(', ')), grid: true, head: [V.period, ...C.weekDays(week).map((d, i) => DAYS[i] + ' ' + C.md(d))],
      rows: top.map(n => [String(n), ...C.weekDays(week).map(d => { if (until && d > until) return V.hidden; const b = busy(d, n); return [b.length + '/' + count, b.join(' · ')]; })]) }] : []);
    return html`<div class="tt-cols"><${Card}>
        <${WeekHead} v=${v} week=${week} move=${p.move} />
        <div class="tt-week tt-week2 tt-nowrapline"><${Btn} primary disabled=${!people.current.length} onClick=${() => setChoose(true)}>${F.pick}${count ? ' ' + count : ''}<//>
          <${Sub} cls="tt-cut">${who.join(' · ')}<//><span class="tt-sp"></span><${More} items=${items(p, sheets, 'teacher')} /></div>
        ${oops(p, list.error || seen.error)}
        <div aria-busy=${seen.busy ? 'true' : 'false'}><${Grid} small week=${week} today=${v.today} periods=${top} holiday=${day => (until && day > until ? V.hidden : '')} cell=${(day, period) => {
          if (!r) return null;
          const n = busy(day, period).length, me = slot?.day === day && slot?.period === period;
          return { b: n + '/' + count, s: '', cls: n ? '' : 'can', picked: me, label: C.mdw(day) + ' ' + X.period(period) + ' ' + V.hasLesson + ' ' + n + '/' + count, pick: () => setSlot(me ? null : { day, period }) };
        }} /></div>
      <//><${Card} cls="tt-side" title=${V.hasLesson}>
        ${here ? html`<b class="tt-big">${C.mdw(slot.day)} ${X.period(slot.period)}</b>
          ${here.length ? html`<div class="tt-names">${here.map(n => html`<div class="tt-cut" title=${n}>${n}</div>`)}</div>` : html`<p class="tt-sub">${V.allFree}</p>`}` : null}<//></div>
      ${choose ? html`<${Popup} title=${F.pickTitle} onClose=${() => setChoose(false)} foot=${html`<${Btn} primary data-autofocus onClick=${() => setChoose(false)}>${X.close}<//>`}>
        <div class="tt-picks tt-pickbox">${people.current.map(t => { const full = !picked.includes(t.id) && picked.length >= MOST;
          return html`<label class=${'tt-check' + (full ? ' off' : '')}><input type="checkbox" checked=${picked.includes(t.id)} disabled=${full} onChange=${() => flip(t.id)} /><span>${personText(t)}</span></label>`; })}</div><//>` : null}`;
  }

  /* ---------- 결보강 내역 (cover-26) ---------- */
  const USELESS = ['holiday', 'hours', 'exam'];      // [불필요 변경시간 제거하기]: periods an event took away, not a teacher
  const gone = r => USELESS.includes(r.why);
  const side = s => (s ? [s.subject, s.teachers.map(t => t.name).filter(Boolean).join(' · ')].filter(Boolean).join(' · ') : '');
  const nextText = r => (r.now ? [side(r.now), r.was && r.was.room === r.now.room ? '' : r.now.room].filter(Boolean).join(' · ') : PB.gone);
  const noteText = r => (r.with ? V.swapped(C.mdw(r.with.day) + ' ' + X.period(r.with.period)) : r.why ? V.why[r.why] : '');
  const split = rows => ({ mine: rows.filter(r => !r.busy), other: rows.filter(r => r.busy).length });
  function Changes({ p }) {
    const { v, week } = p;
    const [day, setDay] = useState(() => (v.term ? nearDay(v, week) : ''));
    const [by, setBy] = useState('class');
    const [less, setLess] = useState(false);
    const seen = useRead(p, 'lessonChanges', v.term && day ? { from: day, to: day } : null), r = seen.result;
    if (!v.term) return html`<${TT.Mine.Nothing} p=${p} />`;
    const { mine, other } = split(r?.rows || []), shown = less ? mine.filter(x => !gone(x)) : mine, hidden = mine.length - shown.length;
    // By teacher: a line for everybody the change touches, the one whose lesson it was and the one who has it now.
    const list = by === 'class' ? [...shown].sort((a, b) => a.grade - b.grade || a.groups[0] - b.groups[0] || a.period - b.period).map(x => ({ x, name: '' }))
      : shown.flatMap(x => [...new Map([...(x.was?.teachers || []), ...(x.now?.teachers || [])].map(t => [t.id, t.name])).values()].map(name => ({ x, name })))
        .sort((a, b) => a.name.localeCompare(b.name, 'ko') || a.x.period - b.x.period);
    const head = [...(by === 'teacher' ? [V.teacher] : []), V.period, V.klass, V.kind, V.was, V.next, V.note];
    const cells = ({ x, name }) => [...(by === 'teacher' ? [name] : []), String(x.period), classLabel(x), V.kinds[x.kind], side(x.was) || PB.none, nextText(x), noteText(x)];
    const wide = by === 'teacher' ? ['c-name'] : [], cls = [...wide, 'c-p', 'c-k', 'c-kind', '', '', 'c-note'];
    const sheets = () => (r && list.length ? [{ title: X.menu.changes, sub: subOf(p, dayText(day)), head, rows: list.map(cells) }] : []);
    const count = [hidden ? V.hiddenRows(hidden) : '', other ? V.otherGrades(other) : ''].filter(Boolean).join(' · ');
    return html`<${Card}>
        <div class="tt-week tt-nowrapline">${dateBox(v, day, setDay)}
          ${select(V.sortBy, by, [['class', V.byClass], ['teacher', V.byTeacher]], setBy, 'tt-short')}
          ${tick(V.useless, less, setLess)}<${Sub}>${count}<//><span class="tt-sp"></span><${More} items=${items(p, sheets, 'changes')} /></div>
        ${oops(p, seen.error)}<${List} head=${head} cls=${cls} rows=${list.map(cells)} busy=${seen.busy} none=${r ? V.noneDay : ''} />
      <//>`;
  }
  const List = ({ head, cls, rows, busy, none }) => html`<div class="tt-tl tt-freebox tt-list" aria-busy=${busy ? 'true' : 'false'}><table class="wk-table tt-cv">
      <thead><tr>${head.map((t, i) => html`<th class=${cls[i]}>${t}</th>`)}</tr></thead>
      <tbody>${rows.map(r => html`<tr>${r.map((t, i) => html`<td class=${'tt-cut' + (cls[i] ? ' ' + cls[i] : '')} title=${t || null}>${t}</td>`)}</tr>`)}
        ${!rows.length && none ? html`<tr><td colspan=${head.length} class="tt-sub">${none}</td></tr>` : null}</tbody></table></div>`;

  /* ---------- 나이스용 수업교환 목록 (exchange-24): a week, to be read only; nothing is ticked and nothing is sent ---------- */
  function NeisList({ p }) {
    const { v, week } = p;
    const [once, setOnce] = useState(false);
    const [cover, setCover] = useState(false);
    const seen = useRead(p, 'lessonChanges', v.term ? { from: week < v.term.start ? v.term.start : week, to: C.add(week, 4) > v.term.end ? v.term.end : C.add(week, 4) } : null), r = seen.result;
    if (!v.term) return html`<${TT.Mine.Nothing} p=${p} />`;
    // What an event took away from the whole school is not a change of a lesson to type into NEIS.
    const { mine, other } = split(r?.rows || []);
    const rows = mine.filter(x => !gone(x) && (!once || !x.twin) && (!cover || x.special));
    const head = [V.date, V.period, V.klass, V.nextSubject, V.nextTeacher, V.note], cls = ['c-d', 'c-p', 'c-k', '', '', 'c-note2'];
    const cells = x => [C.mdw(x.day), String(x.period), classLabel(x), x.now ? x.now.subject : PB.gone, x.now ? x.now.teachers.map(t => t.name).filter(Boolean).join(' · ') : '',
      [x.was ? V.before(side(x.was)) : '', x.with ? V.swapped(C.mdw(x.with.day) + ' ' + X.period(x.with.period)) : ''].filter(Boolean).join(' · ')];
    const sheets = () => (r && rows.length ? [{ title: X.menu.neislist, sub: subOf(p, weekText(week)), head, rows: rows.map(cells) }] : []);
    return html`<${Card}>
        <${WeekHead} v=${v} week=${week} move=${p.move} />
        <div class="tt-week tt-week2 tt-nowrapline">${tick(V.once, once, setOnce)}${tick(V.coverOnly, cover, setCover)}<${Sub}>${other ? V.otherGrades(other) : ''}<//>
          <span class="tt-sp"></span><${More} items=${items(p, sheets, 'neis')} /></div>
        ${oops(p, seen.error)}<${List} head=${head} cls=${cls} rows=${rows.map(cells)} busy=${seen.busy} none=${r ? V.noneWeek : ''} />
      <//>`;
  }

  /* ---------- the bulk prints of the 수업계 (cover-24): one sheet a teacher or a class, of the uploaded timetable ---------- */
  function bulk(p, week) {
    const { v } = p;
    const run = (kind, onlyChanged) => async () => {
      const done = await ask(p, 'schoolWeek', { week, kind: 'all' });
      const list = !done.ok ? done : !onlyChanged ? null : await ask(p, 'lessonChanges', { from: week < v.term.start ? v.term.start : week, to: C.add(week, 4) > v.term.end ? v.term.end : C.add(week, 4) });
      if (list && !list.ok) { if (!['gone', 'signin'].includes(list.error)) p.say(p.words(list.error)); return; }
      const all = done.result, touched = list && new Set(list.result.rows.filter(r => !r.busy).flatMap(r => (kind === 'class' ? r.groups.map(g => r.grade + '-' + g)
        : [...(r.was?.teachers || []), ...(r.now?.teachers || [])].map(t => t.id))));
      const has = (l, id) => (kind === 'class' ? l.groups.some(g => l.grade + '-' + g === id) : l.ids.includes(id));
      const sheets = optionsOf(all.lists, kind).filter(([id]) => (touched ? touched.has(id) : all.rows.some(l => has(l, id))))
        .map(([id, name]) => lessonSheet(p, V.titleOf(name), week, all.rows.filter(l => has(l, id)), kind));
      print(p, sheets);
    };
    const no = v.canPlan || v.canCover || v.canApprove ? '' : X.error.denied;
    return [{ text: V.bulk.teachers, run: run('teacher') }, { text: V.bulk.classes, run: run('class') },
      { text: V.bulk.changedTeachers, off: !!no, why: no, say: p.say, run: run('teacher', true) }, { text: V.bulk.changedClasses, off: !!no, why: no, say: p.say, run: run('class', true) }];
  }

  TT.View = { print, file, book, csv, tabs, items, weekSheet, lessonSheet, weekText, subOf, linesOf, bulk, School, select, kinds: KINDS, DAYS };
  TT.Views = { daytable: DayTable, freetime: FreeTime, changes: Changes, neislist: NeisList };
})();
