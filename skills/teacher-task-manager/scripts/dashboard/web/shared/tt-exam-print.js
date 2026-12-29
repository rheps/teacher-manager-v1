/* 수업 시간표 관리, group 「시험감독」 (step 5 part 5): paper, files and [누적통계] of an exam (src/exam/print.js, people.js `stats`).
   - ⋮ of 「고사 시간표」: 「인쇄」 and 「엑셀」 of the timetable of the exam, all dates in one table.
   - ⋮ of 「감독 배정」: 「인쇄(학급)」 a table a date, 「인쇄(교사)」 each one's own dates, 「인쇄(학부모)」 name, date, period and room (examrules-12).
     Each opens a popup that shows what will be on the paper, one table at a time (ONE-GRID-01), with [엑셀] and [인쇄].
   - A date that is not uploaded, or is other than what was uploaded, says so in the head of the paper. Neither the counts 오늘 and 누계 nor
     감독제외 are ever in it: the server does not send them.
   - Every table is asked for at the server when it is opened, which asks for the exam right each time.
   Printing itself and the .xlsx are tt-view.js. */
(function () {
  'use strict';
  const TT = window.TMTT = window.TMTT || {};
  const { useState, useEffect, useRef } = window.preactHooks;
  const X = TT.Text, T = X.exams, S1 = X.seats, L = X.crew, O = X.examPrint, V = X.view, H = X.hours, P = TT.Parts, TS = window.TMWire.sort;
  const { html, Btn, Popup } = P;
  const { range, dot, roleOf } = TT.ExamKit;
  const ROUTE = '/v1/data/school-exam/read';
  const ask = (p, action, payload) => p.ask(ROUTE, { action, payload }).catch(() => null).then(r => (r && r.status === 200 ? r.body : null));

  /* ---------- the answer as sheets: { title, sub, head, rows, wide } of tt-view.js ---------- */
  const span = r => (r.est ? '' : r.start + ' ~ ' + r.end), placeOf = r => (r.grade && r.group ? X.classShort(r.grade, r.group) : r.place);
  const nameOf = s => (!s ? '' : typeof s === 'string' ? s : s.x ? 'X' : [s.parent, S1.parent].filter(Boolean).join(' · '));
  // 업로드 전 / 업로드 안 한 변경, with its dates when not every date of the sheet has it.
  function marks(days) {
    const word = (list, text) => (!list.length ? '' : text + (list.length === days.length ? '' : ' ' + list.map(d => dot(d.day)).join(', ')));
    const changed = days.filter(d => d.state === 'changed');
    return [word(days.filter(d => d.state === 'new'), S1.never), word(changed, S1.differs(changed.reduce((n, d) => n + d.changes, 0)))].filter(Boolean);
  }
  const sheet = (p, b, title, days, more) => ({ title: b.name + ' · ' + title, sub: [p.v.school, days.length === 1 ? dot(days[0].day) : '', ...marks(days)].filter(Boolean).join(' · '), ...more });
  function tableSheet(p, b) {
    const grades = range(b.grades), cell = c => (!c ? '' : c.kind === 'lesson' ? T.kind.lesson : [c.kind === 'study' ? T.kind.study : c.subjects.length ? c.subjects.join(' · ') : T.noSubject, [span(c), c.off ? T.offMark(c.off) : ''].filter(Boolean).join(' · ')]);
    return [sheet(p, b, T.title, b.days, { head: [T.day, T.period, ...grades.map(T.grade)], rows: b.rows.map(r => [dot(r.day), X.period(r.period), ...grades.map(g => cell(r.cells[g]))]) })];
  }
  // One table a date, as the page shows it: a line for each grade with its subject and its time, the classes, then the corridors and the rooms.
  function classSheets(p, b) {
    return b.days.map(d => {
      const mine = b.rows.filter(r => r.day === d.day), periods = [...new Set(mine.map(r => r.period))].sort((x, y) => x - y), at = new Map(mine.map(r => [r.period + '/' + r.row, r])), two = mine.some(r => Object.keys(r.seats).some(k => k !== '1'));
      const wide = cells => cells.flatMap(c => (two ? [c, ''] : [c])), rows = [], parts = [];
      const line = (text, row) => rows.push([text, ...periods.flatMap(n => { const r = at.get(n + '/' + row), names = keys => keys.map(k => nameOf(r.seats[k])).filter(Boolean).join(', '); return !r ? (two ? ['', ''] : ['']) : two ? [names(['1']), names(Object.keys(r.seats).filter(k => k !== '1'))] : [names(['1'])]; })]);
      for (const grade of [...new Set(mine.filter(r => r.grade).map(r => r.grade))].sort((x, y) => x - y)) {
        const own = mine.filter(r => r.grade === grade);
        parts.push(rows.length); rows.push([T.grade(grade), ...wide(periods.map(n => { const r = own.find(x => x.period === n); return r ? [r.kind === 'study' ? T.kind.study : r.subject || T.noSubject, span(r)] : ''; }))]);
        for (const group of [...new Set(own.map(r => r.group))].sort((x, y) => x - y)) line(X.classShort(grade, group), own.find(r => r.group === group).row);
      }
      for (const kind of ['hall', 'room']) {
        const own = new Map(mine.filter(r => r.kind === kind).map(r => [r.row, r.place]));
        if (own.size) { parts.push(rows.length); rows.push([T[kind], ...wide(periods.map(() => ''))]); }
        for (const [row, text] of own) line(text, row);
      }
      return sheet(p, b, O.title.class, [d], { empty: !mine.length, parts, two, wide: periods.length * (two ? 2 : 1) > 4, head: [O.klass, ...periods.flatMap(n => (two ? [T.main, T.sub] : [T.main]).map(role => X.period(n) + ' ' + role))], rows });
    });
  }
  const listSheet = (p, b) => { const own = b.what === 'teacher', used = new Set(b.rows.map(r => r.day));
    return [sheet(p, b, O.title[b.what], b.days, { empty: !used.size, head: [L.name, T.day, T.period, O.time, ...(own ? [O.room, T.subjects, L.on] : [O.room])],
      rows: b.rows.map(r => [r.name || S1.parent, dot(r.day), X.period(r.period), span(r), placeOf(r), ...(own ? [r.kind === 'study' ? T.kind.study : r.subject, roleOf(r.role)] : [])]) })]; };
  const sheetsOf = (p, b) => (b.what === 'table' ? tableSheet(p, b) : b.what === 'class' ? classSheets(p, b) : listSheet(p, b));

  // The two items of 「고사 시간표」: the table is asked for when they are pressed.
  const tableItems = (p, exam, off) => {
    const sheets = async () => { const b = await ask(p, 'examPrint', { id: exam.id, what: 'table', days: exam.dates }); if (!b) { p.say(O.failed); return null; } return b.rows.length ? tableSheet(p, b) : []; };
    return TT.View.items(p, sheets, { book: exam.name + ' ' + T.title }).map(it => ({ ...it, off: it.off || off, say: it.off ? it.say : undefined }));
  };

  /* ---------- the popup of 「인쇄(…)」 ---------- */
  function PrintPopup({ e, p, exam, what, close }) {
    const [day, setDay] = useState(''), [got, setGot] = useState(null), [at, setAt] = useState(0), turn = useRef(0);
    const read = () => { const me = ++turn.current; setGot(null); setAt(0); ask(p, 'examPrint', { id: exam.id, what, days: day ? [day] : exam.dates }).then(b => { if (me === turn.current) setGot(b ? sheetsOf(p, b) : 'bad'); }); };
    useEffect(() => { read(); }, [day, exam.rev]);
    useEffect(() => () => { turn.current = -1e9; }, []);
    const all = Array.isArray(got) ? got : [], full = all.filter(s => !s.empty), shown = full[Math.min(at, full.length - 1)], file = !!P.WEB || !!p.saveTable;
    const lines = c => (Array.isArray(c) ? c : [c]).filter(Boolean).join(' · ');
    return html`<${Popup} title=${O.menu[what]} size="wide" onClose=${close} foot=${html`<${Btn} onClick=${close}>${X.close}<//><${Btn} disabled=${!full.length || !file} onClick=${() => TT.View.book(p, full, exam.name + ' ' + O.title[what])}>${V.excel}<//><${Btn} primary data-autofocus disabled=${!full.length} onClick=${() => TT.View.print(p, full)}>${V.print}<//>`}>
      <div class="tt-xo-bar">${exam.dates.length > 1 ? html`<select class="tt-select tt-xs-day" aria-label=${T.day} value=${day} onChange=${ev => setDay(ev.currentTarget.value)}><option value="">${O.allDays}</option>${exam.dates.map(d => html`<option value=${d}>${dot(d)}</option>`)}</select>` : null}
        ${got === 'bad' ? html`<span class="tt-warnl tt-cut">${O.failed}</span><${Btn} onClick=${read}>${X.band.again}<//>` : got === null ? html`<span class="tt-sub" role="status">${X.loading}</span>` : shown ? html`<span class="tt-sub tt-cut" title=${shown.sub}>${shown.sub}</span>` : html`<span class="tt-sub">${V.nothing}</span>`}</div>
      <div class="tt-tl tt-xo-paper" role="group" aria-label=${O.preview}>${shown ? html`<table class=${'wk-table tt-xo-' + what} style=${{ minWidth: what === 'class' ? 74 + (shown.head.length - 1) * (shown.two ? 92 : 184) + 'px' : null }} aria-label=${shown.title}><thead><tr>${shown.head.map((t, i) => html`<th key=${i} title=${t}>${t}</th>`)}</tr></thead>
        <tbody>${shown.rows.map((r, i) => html`<tr key=${i} class=${shown.parts && shown.parts.includes(i) ? 'part' : ''}>${r.map((c, j) => { const text = lines(c), part = shown.two && shown.parts.includes(i); return part && j && j % 2 === 0 ? null : html`<td key=${j} colspan=${part && j ? 2 : null} title=${text}>${text}</td>`; })}</tr>`)}</tbody></table>` : null}</div>
      <div class="tt-xo-foot">${full.length > 1 ? html`<nav class="tt-pages" aria-label=${O.pages}><button type="button" class="word arrow" aria-label=${X.pagePrev} disabled=${at === 0} onClick=${() => setAt(at - 1)}>‹</button>
          ${full.map((s, i) => html`<button type="button" key=${i} aria-current=${i === at ? 'page' : null} aria-label=${i + 1 + '쪽'} onClick=${() => setAt(i)}>${i + 1}</button>`)}
          <button type="button" class="word arrow" aria-label=${X.pageNext} disabled=${at === full.length - 1} onClick=${() => setAt(at + 1)}>›</button></nav>` : null}</div><//>`;
  }

  /* ---------- [누적통계] ---------- */
  // One list: 성명, 정감독, 부감독, 수업 while it is counted, 합계, and with linked exams how much of it is of which exam.
  function StatsPopup({ p, exam, close }) {
    const [got, setGot] = useState(null), [order, setOrder] = useState(null);
    const read = () => ask(p, 'statsRead', { id: exam.id }).then(b => setGot(b || 'bad'));
    useEffect(() => { read(); }, []);
    const b = got && got !== 'bad' ? got : null, exams = b && b.exams.length > 1 ? b.exams : [], num = get => ({ type: 'num', get });
    const cols = { name: { type: 'text', get: r => r.name || S1.parent }, main: num(r => r.main), sub: num(r => r.sub), lessons: num(r => r.lessons), total: num(r => r.total), ...Object.fromEntries(exams.map((x, i) => ['e' + i, num(r => r.by[i])])) };
    const Head = (k, label, cls) => html`<${TS.Head} sort=${order} k=${k} label=${label} cols=${cols} set=${setOrder} cls=${cls} />`;
    const rows = b ? TS.rows(b.rows, cols, order) : [], n = v => html`<td class="n">${v}</td>`, width = 420 + (b && b.lessons ? 72 : 0) + exams.length * 132;
    return html`<${Popup} title=${O.stats} size=${exams.length > 2 ? 'wide' : 'mid'} onClose=${close} foot=${html`<${Btn} primary data-autofocus onClick=${close}>${X.close}<//>`}>
      <div class="tt-xs-told">${got === 'bad' ? html`<span class="tt-warnl">${O.statsFailed}</span><${Btn} onClick=${() => { setGot(null); read(); }}>${X.band.again}<//>` : got === null ? html`<span class="tt-sub" role="status">${X.loading}</span>` : b.unknown.length ? html`<span class="tt-warnl tt-cut" title=${b.unknown.map(dot).join(', ')}>${S1.noLessons + ' · ' + b.unknown.map(dot).join(', ')}</span>` : html`<span class="tt-sub">${L.count(b.rows.length)}</span>`}</div>
      <div class="tt-tl tt-xo-stats">${b ? html`<table class="wk-table" style=${{ minWidth: width + 'px' }} aria-label=${O.stats}><thead><tr>${Head('name', L.name)}${Head('main', T.main, 'n c')}${Head('sub', T.sub, 'n c')}${b.lessons ? Head('lessons', T.busy.lesson, 'n c') : null}${Head('total', O.sum, 'n c')}${exams.map((x, i) => html`<${TS.Head} key=${x.id} sort=${order} k=${'e' + i} label=${html`<span class="tt-cut" title=${x.name}>${x.name}</span>`} cols=${cols} set=${setOrder} cls="n e" />`)}</tr></thead>
        <tbody>${rows.map((r, i) => { const text = [r.name, r.kind === 'parent' ? S1.parent : ''].filter(Boolean).join(' · '); return html`<tr key=${r.key || 'none' + i}><td title=${text}>${text}</td>${n(r.main)}${n(r.sub)}${b.lessons ? n(r.lessons) : null}<td class="n"><b>${r.total}</b></td>${exams.map((x, j) => n(r.by[j]))}</tr>`; })}
          ${rows.length ? null : html`<tr><td colspan="4" class="tt-sub">${X.none}</td></tr>`}</tbody></table>` : null}</div><//>`;
  }

  TT.ExamPrint = { tableItems, sheetsOf, PrintPopup, StatsPopup };
})();
