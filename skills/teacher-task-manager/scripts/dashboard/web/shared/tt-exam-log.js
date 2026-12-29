/* 수업 시간표 관리, group 「시험감독」 (step 5 part 4): two popups of an exam.
   - 「작업기록 열람」 with 「복원하기」 (duty-19, examrules-27), opened by [작업기록] of 「감독 배정」. The newest work first, ten a page (LIST-PAGE-03).
     Going back is one work more, so one can come forth again; what was uploaded stays as it is. Before it runs the popup says how
     many later works go away and what cannot come back; the server works that out (restorePreview).
   - 「이전고사에서 기초자료 가져오기」 (examrules-24), in ⋮ of 「고사 시간표」: what is here now, what will be, what is left out.
   The wire and the shared popups are tt-exam-kit.js. */
(function () {
  'use strict';
  const TT = window.TMTT = window.TMTT || {};
  const { useState, useEffect, useRef } = window.preactHooks;
  const X = TT.Text, T = X.exams, S1 = X.seats, W = X.examLog, C = TT.Core, P = TT.Parts;
  const { html, Btn, Chip, KV, Popup } = P;
  const { dot, spanOf, why, Told, roleOf } = TT.ExamKit;
  const ROUTE = '/v1/data/school-exam/read';

  /* ---------- a line of the work record in words ---------- */
  const klass = row => (/^\d+-\d+$/.test(row) ? X.classShort(...row.split('-').map(Number)) : row);
  const seatOf = i => [dot(i.day), X.period(i.period), klass(i.row), roleOf(i.role)].join(' ');
  const daysOf = list => (list || []).map(dot).join(', ');
  const cellOf = i => [dot(i.day), i.grade ? T.grade(i.grade) : '', X.period(i.period)].filter(Boolean).join(' ');
  const someone = i => (i.parent ? S1.parent : i.name || '');
  // [what was done, where]: from `info` of the line (src/exam: what each command says about itself).
  const SAY = {
    examMake: i => [T.make, dot(i.day)],
    examName: i => [T.rename, i.was + ' → ' + i.name],
    examDay: i => (i.op === 'move' ? [T.dayMove, dot(i.day) + ' → ' + dot(i.to)] : [i.op === 'add' ? T.dayAdd : T.dayRemove, dot(i.day)]),
    examCell: i => [W.cells, i.cells ? W.cellCount(i.cells) : cellOf(i) + ' · ' + T.kind[i.kind]],
    examMove: i => [T.move, cellOf({ ...i.from, grade: i.grade }) + ' → ' + cellOf(i.to)],
    examMixed: i => [i.op === 'add' ? T.mixed : T.mixed + ' · ' + (i.op === 'clear' ? T.clear : T.del), i.op === 'add' ? klass(i.a.join('-')) + ' · ' + klass(i.b.join('-')) : W.pairs(i.count)],
    examRow: i => (i.op === 'end' ? [T.room + ' · ' + T.roomEnd, W.count(i.count)] : i.op === 'remove' ? [W.rowDrop, i.names.join(', ')] : i.op === 'rename' ? [T.hallRename, i.was + ' → ' + i.name] : [T[i.kind], i.name]),
    examSet: i => [S1.count, S1.of(i.count) + (i.selfStudy ? ' · ' + S1.study : '')],
    seatPut: i => [W.put, seatOf(i) + ' · ' + someone(i)],
    seatClear: i => [S1.clear, i.row ? seatOf(i) : dot(i.day) + ' · ' + S1.places(i.count)],
    seatNone: i => [S1.setNone, i.row ? seatOf(i) : dot(i.day) + ' · ' + S1.places(i.count)],
    seatLock: i => [S1.unlock, i.row ? seatOf(i) : dot(i.day) + ' · ' + S1.places(i.count)],
    seatMove: i => [S1.move, someone(i) + ' · ' + seatOf(i) + (i.swap ? ' ↔ ' : ' → ') + seatOf(i.to)],
    seatAdd: i => [S1.add, seatOf(i) + ' · ' + someone(i)],
    seatReset: i => [S1.reset, daysOf(i.days) + ' · ' + S1.keep[i.keep]],
    seatAuto: i => [S1.auto, daysOf(i.days) + ' · ' + S1.places(i.count)],
    peopleSet: i => [W.people, [i.name || X.crew.count(i.count), ...(i.set || []).map(k => ({ on: X.crew.on, sub: X.crew.sub, subjects: X.crew.subject })[k])].filter(Boolean).join(' · ')],
    peopleAdd: i => [X.crew.add, i.names.join(', ')],
    peopleDrop: i => [W.nameDrop, i.names.join(', ')],
    parentsPut: i => [W.parents, X.crew.count(i.count)],
    awaySet: i => [i.op === 'set' ? X.crew.set : i.op === 'clear' ? X.crew.clear : X.crew.period, [daysOf(i.days), i.period ? X.period(i.period) : '', i.name || X.crew.count(i.count), i.why ? X.crew.why[i.why] : ''].filter(Boolean).join(' · ')],
    awayCopy: i => [X.crew.copy, dot(i.from) + ' → ' + daysOf(i.to)],
    homeroomOut: i => [X.crew.homerooms, [dot(i.day), T.grade(i.grade), X.crew.periods(i.periods)].join(' ')],
    linkSet: i => [S1.link, i.names.join(', ')],
    countLessons: i => [S1.lessons, i.on ? W.on : W.off],
    examUpload: i => [S1.upload, [daysOf(i.days), i.back && i.back.length ? W.taken + ' ' + daysOf(i.back) : ''].filter(Boolean).join(' · ')],
    examRestore: i => [W.restore, W.to(C.stamp(i.back.at))],
    examBring: i => [W.bring, i.name]
  };
  // A line of a later version is still a line.
  const said = r => { const [what, where] = (SAY[r.action] && (() => { try { return SAY[r.action](r.info || {}); } catch (_) { return null; } })()) || [W.other, '']; return { what, where: [where, r.info && r.info.gone ? T.goneToo(r.info.gone).replace(/\.$/, '') : ''].filter(Boolean).join(' · ') }; };

  /* ---------- 작업기록 열람 ---------- */
  // The numbers of the pages keep their width whatever page is shown: at most seven places.
  function Pager({ page, pages, go, off }) {
    if (pages < 2) return html`<div class="tt-pages" aria-hidden="true"></div>`;
    const all = pages <= 7 ? Array.from({ length: pages }, (_, i) => i + 1) : page <= 4 ? [1, 2, 3, 4, 5, 0, pages] : page >= pages - 3 ? [1, 0, ...[4, 3, 2, 1, 0].map(n => pages - n)] : [1, 0, page - 1, page, page + 1, 0, pages];
    return html`<nav class="tt-pages" aria-label=${W.title}><button type="button" class="word arrow" aria-label=${X.pagePrev} disabled=${off || page === 1} onClick=${() => go(page - 1)}>‹</button>
      ${all.map((n, i) => (n ? html`<button type="button" key=${n} aria-current=${n === page ? 'page' : null} aria-label=${n + '쪽'} disabled=${off} onClick=${() => go(n)}>${n}</button>` : html`<span key=${'gap' + i} class="tt-xl-gap" aria-hidden="true">…</span>`))}
      <button type="button" class="word arrow" aria-label=${X.pageNext} disabled=${off || page === pages} onClick=${() => go(page + 1)}>›</button></nav>`;
  }
  const Lost = ({ r }) => html`${r.left.length ? html`<p class="tt-say">${W.left(r.left.length)}</p><p class="tt-sub tt-cut" title=${r.left.map(seatLine).join('\n')}>${r.left.map(seatLine).join(', ')}</p>` : null}${r.parents ? html`<p class="tt-say">${W.parentsGone}</p>` : null}`;
  const seatLine = l => [dot(l.day), X.period(l.period), klass(l.place), roleOf(l.role), l.name].filter(Boolean).join(' ');
  function RestorePopup({ e, p, exam, line, close, settle, done }) {
    const [got, setGot] = useState(null), [busy, setBusy] = useState(false), [bad, setBad] = useState(''), words = said(line);
    const read = () => p.ask(ROUTE, { action: 'restorePreview', payload: { id: exam.id, line: line.id } }).catch(() => null).then(r => { if (r && r.status === 200) setGot(r.body); else { const code = r && r.body && r.body.error; setGot('bad'); setBad(code === 'stale' ? W.lineGone : code === 'gone' ? T.error.gone : W.failed); } });
    // Read again when the exam changed under it (another window saved); why the press was refused stays.
    useEffect(() => { read(); }, [exam.rev]);
    const g = got && got !== 'bad' ? got : null, behind = !!g && g.rev < exam.rev, go = async () => {
      setBusy(true); setBad('');
      const out = await e.write('examRestore', () => ({ line: line.id, rev: g.rev }));
      setBusy(false);
      if (out.ok) done(out.body.restored); else if (out.error !== 'lost') setBad(why(out.error));
    };
    return html`<${Popup} title=${W.restore} busy=${busy} onClose=${close} foot=${html`<${Btn} data-autofocus disabled=${busy} onClick=${close}>${X.close}<//><${Btn} primary disabled=${busy || e.lost || behind || !g || !g.works} onClick=${go}>${W.restore}<//>`}>
      <${KV} rows=${[[W.head.at, C.stamp(line.at)], [W.head.who, line.by], [W.head.what, words.what], [W.head.where, html`<span class="tt-cut" title=${words.where}>${words.where || '–'}</span>`]]} />
      <div class="tt-xl-ask">${got === null ? html`<p class="tt-sub" role="status">${X.loading}</p>` : g ? html`<p class="tt-say"><b>${g.works ? W.works(g.works) : T.error.same}</b></p><${Lost} r=${g} />` : null}</div>
      <${Told} text=${bad} e=${e} settle=${settle} /><//>`;
  }
  function LogPopup({ e, p, exam, close, settle, done }) {
    const [got, setGot] = useState(null), [bad, setBad] = useState(false), [sel, setSel] = useState(null), [ask, setAsk] = useState(false), turn = useRef(0);
    const read = page => { const me = ++turn.current; setBad(false); p.ask(ROUTE, { action: 'logRead', payload: { id: exam.id, page } }).catch(() => null).then(r => { if (me !== turn.current) return; if (r && r.status === 200) setGot(r.body); else setBad(true); }); };
    useEffect(() => { read(1); return () => { turn.current = -1e9; }; }, []);
    const now = r => got.last === r.id;
    return html`<${Popup} title=${W.title} size="mid" onClose=${close} foot=${html`<${Btn} data-autofocus onClick=${close}>${X.close}<//><${Btn} primary disabled=${e.lost || !sel || !got || now(sel)} onClick=${() => setAsk(true)}>${W.restore}<//>`}>
      <div class="tt-tl tt-xl-list"><table class="wk-table tt-wl" aria-label=${W.title}><thead><tr><th class="tt-xl-at">${W.head.at}</th><th class="tt-xl-who">${W.head.who}</th><th class="tt-xl-what">${W.head.what}</th><th>${W.head.where}</th></tr></thead>
        <tbody>${got ? got.rows.map(r => { const s = said(r), on = !!sel && sel.id === r.id; return html`<tr key=${r.id} class=${'can' + (on ? ' sel' : '')} onClick=${() => setSel(on ? null : r)}>
          <td><button type="button" class="wk-name" aria-pressed=${on ? 'true' : 'false'} aria-label=${[C.stamp(r.at), r.by, s.what, s.where].join(' ')}>${C.stamp(r.at)}</button>${now(r) ? html` <${Chip}>${W.now}<//>` : null}</td><td title=${r.by}>${r.by}</td><td title=${s.what}>${s.what}</td><td title=${s.where}>${s.where}</td></tr>`; }) : html`<tr><td colspan="4" class="tt-sub" role="status">${bad ? '' : W.reading}</td></tr>`}</tbody></table></div>
      ${bad ? html`<div class="tt-xp-told"><span class="tt-warnl tt-cut">${W.failed}</span><${Btn} onClick=${() => read(got ? got.page : 1)}>${X.band.again}<//></div>` : html`<${Pager} page=${got ? got.page : 1} pages=${got ? got.pages : 1} go=${read} off=${false} />`}
      ${ask && sel ? html`<${RestorePopup} e=${e} p=${p} exam=${exam} line=${sel} close=${() => setAsk(false)} settle=${settle} done=${done} />` : null}<//>`;
  }
  // Only when something could not come back; else a toast says it.
  const RestoredPopup = ({ r, close }) => html`<${Popup} title=${W.restore} onClose=${close} foot=${html`<${Btn} primary data-autofocus onClick=${close}>${X.close}<//>`}><p class="tt-say"><b>${W.restored}</b></p><${Lost} r=${r} /><//>`;

  /* ---------- 이전고사에서 기초자료 가져오기 ---------- */
  // `first`: what a 가져오기 did whose answer was lost.
  function BringPopup({ e, p, exam, first, close, settle, done }) {
    const list = e.S.list.filter(r => r.id !== exam.id && r.from && (!exam.dates.length || r.from <= exam.dates[0]));
    const [from, setFrom] = useState(list[0] ? list[0].id : ''), [got, setGot] = useState(null), [over, setOver] = useState(first || null), [busy, setBusy] = useState(false), [bad, setBad] = useState(''), turn = useRef(0);
    const seen = useRef(''), read = () => { if (!from || over) return; const me = ++turn.current; if (seen.current !== from) { setGot(null); setBad(''); } seen.current = from; p.ask(ROUTE, { action: 'bringPreview', payload: { id: exam.id, from } }).catch(() => null).then(r => { if (me !== turn.current) return; if (r && r.status === 200) setGot(r.body); else { setGot('bad'); setBad(r && r.body && T.error[r.body.error] || W.bringBad); } }); };
    // Read again when the exam changed under it; why the press was refused stays.
    useEffect(() => { read(); }, [from, exam.rev]);
    const g = over || (got && got !== 'bad' ? got : null), behind = !!g && g.rev < exam.rev, go = async () => {
      setBusy(true); setBad('');
      const out = await e.write('examBring', () => ({ from, rev: g.rev }));
      setBusy(false);
      if (out.ok) { setOver({ ...out.body.brought, gone: out.body.gone || 0 }); done(); } else if (out.error !== 'lost') setBad(why(out.error));
    };
    const val = (r, v) => (r.what === 'count' ? S1.of(v) : r.what === 'study' ? (v ? W.on : W.off) : r.what === 'mixed' ? W.pairs(v) : ['guests', 'sub', 'subjects'].includes(r.what) ? X.crew.count(v) : r.what === 'times' ? W.count(v) : S1.places(v));
    const lost = r => [...(r.gone || []), r.left ? W.away(r.left) : '', r.ends ? W.ends(r.ends) : ''].filter(Boolean).join(', ');
    return html`<${Popup} title=${over ? W.brought : W.bring} busy=${busy} size="mid" onClose=${close} foot=${over ? html`<${Btn} primary data-autofocus onClick=${close}>${X.close}<//>`
        : html`<${Btn} disabled=${busy} onClick=${close}>${X.close}<//><${Btn} primary disabled=${busy || e.lost || behind || !g} onClick=${go}>${W.take}<//>`}>
      ${over ? html`<p class="tt-say tt-xl-from"><b class="tt-cut">${over.from}</b></p>` : html`<label class="tt-field">${W.from}<select class="tt-select" data-autofocus disabled=${busy || e.lost || !list.length} value=${from} onChange=${ev => setFrom(ev.currentTarget.value)}>${list.length ? list.map(r => html`<option value=${r.id}>${r.name + ' (' + spanOf(r) + ')'}</option>`) : html`<option value="">${S1.noLink}</option>`}</select></label>`}
      <div class="tt-tl tt-xl-bring"><table class="wk-table" aria-label=${W.bring}><thead><tr><th class="tt-xl-i">${W.item}</th><th class="tt-xl-v">${over ? X.ba.before : S1.before}</th><th class="tt-xl-v">${W.after}</th><th>${W.out}</th></tr></thead>
        <tbody>${g ? g.rows.map(r => html`<tr key=${r.what}><td title=${W.items[r.what]}>${W.items[r.what]}</td><td>${val(r, r.was)}</td><td>${r.now === r.was ? val(r, r.now) : html`<b>${val(r, r.now)}</b>`}</td><td title=${lost(r)}>${lost(r)}</td></tr>`) : html`<tr><td colspan="4" class="tt-sub" role="status">${from && got === null ? X.loading : ''}</td></tr>`}</tbody></table></div>
      <div class="tt-xp-told">${g && g.gone ? html`<span class="tt-warnl tt-cut">${over ? T.goneToo(g.gone) : W.goneToo(g.gone)}</span>` : got === 'bad' && !over ? html`<span class="tt-warnl tt-cut">${bad}</span><${Btn} onClick=${read}>${X.band.again}<//>` : null}</div>
      ${over ? html`<div class="tt-xp-told"></div>` : html`<${Told} text=${got === 'bad' ? '' : bad} e=${e} settle=${settle} />`}<//>`;
  }

  TT.ExamLog = { LogPopup, RestoredPopup, BringPopup };
})();
