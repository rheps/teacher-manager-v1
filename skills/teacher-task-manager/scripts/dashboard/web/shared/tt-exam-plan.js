/* 수업 시간표 관리, group 「시험감독」 (step 5): 「고사 시간표」 of the exam module (src/exam, docs/design/merged-parts/build-step-5.en.md
   part 1). One exam holds every grade and its own dates; a cell of the table is a grade and a period of a date.
   - The table is the only grid of the page (ONE-GRID-01, owner 2026-12-27 「모두 팝업으로 바꿔.」), as wide as the page. A press on a cell opens
     its popup: 구분, the times, 과목 as its one list, 응시하지 않는 반 as small squares, 교시 이동. Every change is saved with its press.
   - 교시 이동 closes the popup; the next cell of the same grade that is pressed is the target. Esc or [취소] ends it.
   The wire, the writes one after the other and the popups are tt-exam-kit.js. */
(function () {
  'use strict';
  const TT = window.TMTT = window.TMTT || {};
  const { useState, useEffect, useLayoutEffect, useRef } = window.preactHooks;
  const X = TT.Text, T = X.exams, C = TT.Core, P = TT.Parts;
  const { html, Btn, Card, Empty, Sub, More, Popup } = P;
  const { useExams, keep, range, flat, dot, keyOf, why, useLeave, useSettle, Told, FieldPopup, AskPopup, PickTable, useList, also, Clash, Band, Which } = TT.ExamKit;
  const klass = ([grade, group]) => X.classShort(grade, group);
  const cellOf = (exam, at) => (exam.cells[at.day] || {})[keyOf(at.grade, at.period)] || null;

  /* ---------- 혼합반, 복도감독, 따로 보는 교실 ---------- */
  function MixedPopup({ e, p, classes, close, settle }) {
    const { exam } = e.S.data, L = useList(e, p), [pair, setPair] = useState(['', '']), [ask, setAsk] = useState(false), first = useRef(null);
    const rows = exam.mixed.map(m => ({ id: m.id, cells: [klass(m.a), klass(m.b)] })), chosen = L.chosen.filter(id => rows.some(r => r.id === id));
    const ref = v => { const [grade, group] = v.split('-').map(Number); return { grade, group }; };
    const add = async () => {
      if (pair[0] === pair[1]) { L.setBad(T.error.two); return; }
      if (await L.run('examMixed', { op: 'add', a: ref(pair[0]), b: ref(pair[1]) }, { taken: T.error.pair, ok: T.done.add, field: first })) setPair(['', '']);
    };
    const pick = (i, label) => html`<select class="tt-select" ref=${i ? null : first} aria-label=${label} disabled=${L.off || !classes.length} value=${pair[i]} onChange=${ev => { const next = [...pair]; next[i] = ev.currentTarget.value; setPair(next); L.setBad(''); }}>
      <option value="">${label}</option>${classes.map(c => html`<option value=${c}>${c}</option>`)}</select>`;
    return html`<${Popup} title=${T.mixed} busy=${L.busy} onClose=${close} foot=${html`<${Btn} disabled=${L.off || !chosen.length} onClick=${async () => { if (await L.run('examMixed', { op: 'remove', ids: chosen }, { ok: T.done.del })) L.setChosen([]); }}>${T.del}<//>
        <${Btn} disabled=${L.off || !rows.length} onClick=${() => setAsk(true)}>${T.clear}<//><${Btn} onClick=${close}>${X.close}<//>`}>
      <div class="tt-xp-add">${pick(0, T.group)}${pick(1, T.mixedWith)}<${Btn} disabled=${L.off || !pair[0] || !pair[1]} onClick=${add}>${T.add}<//></div>
      <${PickTable} label=${T.mixed} cols=${[{ label: T.group }, { label: T.mixedWith }]} rows=${rows} chosen=${chosen} setChosen=${L.setChosen} />
      <${Told} text=${L.bad} e=${e} settle=${settle} />
    <//>${ask ? html`<${AskPopup} e=${e} title=${T.clearAsk(rows.length)} lines=${[]} settle=${settle} close=${() => setAsk(false)} send=${() => e.write('examMixed', () => ({ op: 'clear' }))} done=${() => { L.setChosen([]); p.say(T.done.del); }} />` : null}`;
  }

  // 복도감독 (kind 'hall') and 따로 보는 교실 (kind 'room'), which can have an own end at some dates and periods.
  function RowsPopup({ e, p, kind, close, settle }) {
    const { exam, limits } = e.S.data, room = kind === 'room', L = useList(e, p), E = useList(e, p);
    const [name, setName] = useState(''), [rename, setRename] = useState(null), [end, setEnd] = useState({ row: '', day: '', period: '', end: '' }), nameBox = useRef(null), endBox = useRef(null);
    const mine = exam.rows.filter(r => r.kind === kind), chosen = L.chosen.filter(id => mine.some(r => r.id === id));
    // One list: a room, and under it its own ends of some periods. A room that is deleted takes its ends along.
    const endsOf = r => Object.entries(r.ends || {}).map(([at, clock]) => { const [day, period] = at.split('/'); return { id: r.id + '|' + at, row: r.id, day, period: Number(period), end: clock, label: r.name, cells: ['', dot(day), X.period(period), clock] }; }).sort((a, b) => a.day.localeCompare(b.day) || a.period - b.period);
    const lines = mine.flatMap(r => [{ id: r.id, cells: room ? [r.name, '', '', ''] : [r.name] }, ...(room ? endsOf(r) : [])]), ends = lines.filter(r => r.row), picked = L.chosen.filter(id => lines.some(r => r.id === id)), gone = ends.filter(r => picked.includes(r.id) && !chosen.includes(r.row));
    const drop = async () => {
      if (gone.length && !await L.run('examRow', { op: 'end', ends: gone.map(({ row, day, period }) => ({ row, day, period, end: '' })) }, { ok: T.done.del })) return;
      if (!chosen.length || await L.run('examRow', { op: 'remove', ids: chosen }, { ok: T.done.del })) L.setChosen([]);
    };
    const [leave, question] = useLeave(!e.lost && (!!name.trim() || !!end.end), close);
    const add = async () => { if (name.trim() && await L.run('examRow', { op: 'add', kind, name }, { taken: T.error.name, ok: T.done.add, field: nameBox })) setName(''); };
    const setTime = async () => { const { row, day, period, end: clock } = end;
      if (await E.run('examRow', { op: 'end', ends: [{ row, day, period: Number(period), end: clock }] }, { ok: T.done.add, field: endBox })) setEnd({ ...end, end: '' }); };
    const pick = (key, label, options) => html`<select class="tt-select tt-short" aria-label=${label} disabled=${E.off || !mine.length} value=${end[key]} onChange=${ev => { const v = ev.currentTarget.value; setEnd(old => ({ ...old, [key]: v })); E.setBad(''); }}>
      <option value="">${label}</option>${options.map(([v, t]) => html`<option value=${v}>${t}</option>`)}</select>`;
    const one = chosen.length === 1 && mine.find(r => r.id === chosen[0]);
    return html`<${Popup} title=${room ? T.room : T.hall} busy=${L.busy || E.busy} onClose=${leave} foot=${html`<${Btn} onClick=${leave}>${X.close}<//>`}>
      <div class="tt-xp-add"><input class="tt-input" type="text" maxlength="30" ref=${nameBox} aria-label=${room ? T.roomName : T.hallName} placeholder=${room ? T.roomName : T.hallName} data-autofocus disabled=${L.off} value=${name}
          onInput=${ev => { setName(ev.currentTarget.value); L.setBad(''); }} onKeyDown=${ev => { if (ev.key === 'Enter' && !ev.isComposing) add(); }} /><${Btn} disabled=${L.off || !name.trim()} onClick=${add}>${T.add}<//></div>
      ${room ? html`<div class="tt-xp-add">${pick('row', T.roomName, mine.map(r => [r.id, r.name]))}${pick('day', T.day, exam.dates.map(d => [d, dot(d)]))}${pick('period', T.period, range(limits.periods).map(n => [n, X.period(n)]))}
          <input class="tt-input tt-xp-time" type="time" ref=${endBox} aria-label=${T.roomEnd} title=${T.roomEnd} disabled=${E.off || !mine.length} value=${end.end} onInput=${ev => { setEnd({ ...end, end: ev.currentTarget.value }); E.setBad(''); }} />
          <${Btn} disabled=${E.off || !end.row || !end.day || !end.period || !end.end} onClick=${setTime}>${T.add}<//></div>` : null}
      <${PickTable} label=${room ? T.room : T.hall} cols=${room ? [{ label: T.roomName }, { label: T.day, cls: 'tt-xp-d' }, { label: T.period, cls: 'tt-xp-p' }, { label: T.roomEnd, cls: 'tt-xp-e' }] : [{ label: T.hallName }]} rows=${lines} chosen=${picked} setChosen=${L.setChosen} />
      <div class="tt-xp-foot"><${Told} text=${L.bad || E.bad} e=${e} settle=${settle} />
        ${room ? null : html`<${Btn} disabled=${L.off || !one} onClick=${() => { L.setBad(''); setRename(one); }}>${T.hallRename}<//>`}
        <${Btn} disabled=${L.off || E.busy || !picked.length} onClick=${drop}>${T.del}<//></div>
    <//>${question}${rename ? html`<${FieldPopup} e=${e} title=${T.hallRename} fields=${[{ key: 'name', label: T.hallName, value: rename.name, max: 30 }]} button=${T.save} taken=${T.error.name} settle=${settle} close=${() => setRename(null)}
      send=${f => e.write('examRow', () => ({ op: 'rename', row: rename.id, name: f.name }))} done=${() => p.say(T.done.name)} />` : null}`;
  }

  /* ---------- the popup of a cell ---------- */
  // Every change is saved when it is made. `cell` is the cell as the teacher has it while its write is on the way.
  function CellPopup({ e, at, cell, day, term, change, move, say, close, settle }) {
    const [typed, setTyped] = useState('');
    const c = cell || { kind: '' }, kind = c.kind, exam = kind === 'exam', seats = exam || kind === 'study', off = e.lost;
    const chosen = c.subjects || [], known = (term && term.subjects[at.grade]) || [], klasses = (term && term.classes[at.grade]) || [];
    const names = [...chosen.filter(s => !known.some(k => flat(k) === flat(s))), ...known], full = chosen.length >= e.S.data.limits.subjects;
    const usual = (day && day.times[at.grade] && day.times[at.grade][at.period - 1]) || null;
    const shown = seats ? (c.start ? [c.start, c.end] : usual || ['', '']) : ['', ''];
    const [clock, setClock] = useState(shown), [bad, setBad] = useState(''), [saved, setSaved] = useState(false), mark = shown.join(), had = useRef({}), box = useRef(null);
    // A time that was typed stays until it is saved, also when the exam is read again or the write was refused.
    const own = useRef(null);
    useLayoutEffect(() => { if (!own.current) setClock(shown); }, [mark, at.day, at.grade, at.period]);
    // 「저장했어요」 is said of a change of this popup that was saved, of nothing else.
    const save = async next => { setSaved(false); const ok = await change(next); setSaved(ok); return ok; };
    const set = more => save({ ...c, ...more });
    // What the cell had under the 구분 before comes back with it.
    const kindTo = to => {
      if (to === kind) return;
      if (seats) { const { kind: _, ...own } = c; had.current = { ...(exam ? {} : { subjects: had.current.subjects }), ...own }; }
      // A cell that is filled for the first time begins without the 가상학급.
      const spare = (term && term.virtual && term.virtual[at.grade]) || [], first = !seats && !Object.keys(had.current).length;
      const { subjects, ...rest } = first && spare.length ? { off: spare } : had.current;
      if (!to || to === 'lesson') save(to ? { kind: to } : null);
      else save({ ...rest, kind: to, ...(to === 'exam' ? { subjects: subjects || [] } : {}) });
    };
    const has = s => chosen.some(x => flat(x) === flat(s));
    const tick = s => set({ subjects: has(s) ? chosen.filter(x => flat(x) !== flat(s)) : [...chosen, s] });
    const clean = typed.trim().replace(/\s+/g, ' ');
    // What was typed goes out of the field when it is saved, not before.
    const add = async () => { const s = clean, sent = typed;
      if (!s) return;
      if (box.current) box.current.focus();
      if (has(s)) { say(T.error.subject); return; }
      if (full) { say(T.error.subjects); return; }
      if (await set({ subjects: [...chosen, known.find(k => flat(k) === flat(s)) || s] })) setTyped(now => (now === sent ? '' : now)); };
    // The two times are kept together; one that is not the 일과 of the date is an own time. `open`: typed and not to be saved, half or wrong.
    const [start, end] = clock, open = seats && clock.join() !== mark && (!start || !end || start >= end);
    const saveClock = () => {
      setBad(open && start && end ? T.error.time : '');
      if (seats && clock.join() === mark) own.current = null;
      if (off || !seats || open || clock.join() === mark) return !open;
      const { start: _s, end: _e, ...rest } = c;
      save(usual && start === usual[0] && end === usual[1] ? rest : { ...rest, start, end }).then(ok => { if (ok && own.current && own.current.join() === clock.join()) own.current = null; });
      return true;
    };
    const [leave, question] = useLeave(!off && (open || exam && !!clean && !has(clean)), close), out = () => { saveClock(); leave(); };
    const time = (i, label) => html`<label class="tt-field">${label}<input class="tt-input tt-xp-time" type="time" disabled=${off || !seats} value=${seats ? clock[i] : ''}
      onInput=${ev => { const next = [...clock]; next[i] = ev.currentTarget.value; own.current = next; setClock(next); setBad(''); }} onBlur=${saveClock} onKeyDown=${ev => { if (ev.key === 'Enter') saveClock(); }} /></label>`;
    const outs = c.off || [], title = dot(at.day) + ' ' + T.grade(at.grade) + ' ' + X.period(at.period);
    const flip = n => { const next = outs.includes(n) ? outs.filter(x => x !== n) : [...outs, n].sort((a, b) => a - b), { off: _, ...rest } = c; save(next.length ? { ...rest, off: next } : rest); };
    return html`<${Popup} title=${title} onClose=${out} foot=${html`<span class="tt-dlg-say tt-sub tt-xp-state" role="status">${off ? '' : e.S.saving ? T.saving : saved && (!seats || clock.join() === mark) ? T.saved : ''}</span><${Btn} disabled=${off || !cell} onClick=${() => { if (saveClock()) move(); }}>${T.move}<//><${Btn} primary data-autofocus onClick=${out}>${X.close}<//>`}>
      <div class="tt-xp-kinds" role="radiogroup" aria-label=${title}>${['exam', 'study', 'lesson', ''].map((k, i) => html`<label class="tt-radio"><input type="radio" name="tt-xp-kind" disabled=${off} checked=${kind === k} onChange=${() => kindTo(k)} />${T.kind[k]}</label>`)}</div>
      <div class="tt-xp-clock tt-xp-when">${time(0, T.start)}${time(1, T.end)}<button type="button" class="tt-link tt-xp-usual" disabled=${off || !c.start} onClick=${() => { const { start: _s, end: _e, ...rest } = c; own.current = null; setBad(''); save(rest); }}>${T.usual}</button></div>
      <h5 class="tt-h4">${T.subjects}${chosen.length ? html` <small>${chosen.length}</small>` : null}</h5>
      <div class="tt-xp-subjects" role="group" aria-label=${T.subjects}>${names.map(s => html`<label key=${s} class=${'tt-check tt-oneline' + (!exam || full && !has(s) ? ' off' : '')} title=${s}><input type="checkbox" disabled=${off || !exam || (full && !has(s))} checked=${exam && has(s)} onChange=${() => tick(s)} /><span class="tt-cut">${s}</span></label>`)}
        ${names.length ? null : html`<${Sub}>${T.noSubjects}<//>`}</div>
      <div class="tt-xp-add"><input class="tt-input" type="text" maxlength="36" ref=${box} aria-label=${T.typed} placeholder=${T.typed} disabled=${off || !exam} value=${typed} onInput=${ev => setTyped(ev.currentTarget.value)}
        onKeyDown=${ev => { if (ev.key === 'Enter' && !ev.isComposing) add(); }} /><${Btn} disabled=${off || !exam || !typed.trim()} onClick=${add}>${T.add}<//></div>
      <h5 class="tt-h4">${T.off}</h5>
      <div class="tt-xc-ps big tt-xp-outs" role="group" aria-label=${T.off}>${klasses.length ? klasses.map(n => html`<button type="button" key=${n} class=${seats && outs.includes(n) ? 'on' : ''} aria-pressed=${seats && outs.includes(n) ? 'true' : 'false'} disabled=${off || !seats} onClick=${() => flip(n)}>${T.klass(n)}</button>`) : html`<${Sub}>${X.none}<//>`}</div>
      <${Told} text=${bad} e=${e} settle=${settle} taken=${T.error.subject} />
    <//>${question}`;
  }

  /* ---------- the table: a row a period, within a date one column a grade ---------- */
  const textOf = c => (!c ? '' : c.kind === 'exam' ? (c.subjects.length ? c.subjects.join(' · ') : T.noSubject) : T.kind[c.kind]);
  const notesOf = c => (!c ? ['', ''] : [c.start ? c.start + '–' + c.end : '', c.off ? T.offMark(c.off) : '']);
  function Table({ data, cells, at, pick, moving, menuOf, busy }) {
    const { exam, days, grades, limits } = data, G = range(grades), info = new Map(days.map(d => [d.day, d]));
    const cell = (day, grade, period) => {
      const c = cells({ day, grade, period }), here = at && at.day === day && at.grade === grade && at.period === period;
      const target = moving && !!at && grade === at.grade && !here, b = textOf(c), notes = notesOf(c), s = notes.filter(Boolean).join(' · ');
      const name = [dot(day), T.grade(grade), X.period(period), b || T.kind[''], s].filter(Boolean).join(' ');
      return html`<td key=${day + grade} class=${[here ? 'pick' : '', target ? 'can' : moving && !here ? 'cant' : '', c && c.kind === 'exam' && !c.subjects.length ? 'need' : '', grade === 1 ? 'first' : ''].filter(Boolean).join(' ')}>
        <button type="button" class=${'tt-cell' + (c && c.kind !== 'exam' ? ' soft' : '')} title=${b ? [b, s].filter(Boolean).join('\n') : null} aria-label=${name} aria-pressed=${here ? 'true' : 'false'} disabled=${busy || (moving && !target && !here)}
          onClick=${() => pick({ day, grade, period })}><b>${b}</b>${notes.map(n => html`<span>${n}</span>`)}</button></td>`;
    };
    return html`<div class="tt-xp-scroll"><table class="tt-grid sm tt-xp-table" style=${{ minWidth: 48 + exam.dates.length * grades * 86 + 'px' }}><thead>
      <tr><th class="ph" rowspan="2"></th>${exam.dates.map(d => { const off = info.get(d)?.off; return html`<th key=${d} colspan=${grades} class="first"><span class="tt-xp-day"><b>${dot(d)}</b>${off ? html`<small class="tt-cut" title=${off}>${off}</small>` : null}<${More} label=${dot(d)} items=${menuOf(d)} /></span></th>`; })}</tr>
      <tr>${exam.dates.map(d => G.map(g => html`<th key=${d + g} class=${g === 1 ? 'first' : ''}>${T.grade(g)}</th>`))}</tr></thead>
      <tbody>${range(limits.periods).map(n => html`<tr key=${n}><td class="ph">${X.period(n)}</td>${exam.dates.map(d => G.map(g => cell(d, g, n)))}</tr>`)}</tbody></table></div>`;
  }

  /* ---------- the page ---------- */
  function Exams({ p }) {
    const e = useExams(p), { S } = e, data = S.data, exam = data && data.exam;
    const [popup, setPopup] = useState(null), [spot, setSpot] = useState(null), [moving, setMoving] = useState(false), [local, setLocal] = useState({});
    const close = () => setPopup(null), tag = a => exam.id + '/' + a.day + '/' + keyOf(a.grade, a.period);
    // The cell whose popup is open, or that is being moved; none once its date went away.
    const at = exam && spot && exam.dates.includes(spot.day) && spot.grade <= data.grades && (moving || (popup && ['cell', 'moved'].includes(popup.kind))) ? spot : null;
    const cells = a => (Object.hasOwn(local, tag(a)) ? local[tag(a)].cell : cellOf(exam, a));
    useEffect(() => { if (!moving) return undefined; const key = ev => { if (ev.key === 'Escape') setMoving(false); }; document.addEventListener('keydown', key); return () => document.removeEventListener('keydown', key); }, [moving]);
    useEffect(() => { setMoving(false); }, [exam && exam.id]);
    // After [결과 확인] what the page held for itself is gone: the exam that was read says how it is.
    // A 가져오기 shows what it did, from the answer or from its line of the work record; it never runs twice.
    const settle = useSettle(e, p, popup, setPopup, () => { setLocal({}); setMoving(false); }, (was, body) => {
      if (was !== 'bring') return false;
      const show = (brought, gone) => { if (brought) setPopup({ kind: 'bring', first: { ...brought, gone: gone || 0 } }); };
      if (body.brought) { show(body.brought, body.gone); return true; }
      if (body.line) p.ask('/v1/data/school-exam/read', { action: 'logRead', payload: { id: exam.id, line: body.line } }).catch(() => null).then(r => { const row = r && r.status === 200 && r.body.row; if (row && row.action === 'examBring') show(row.info.brought, row.info.gone); });
      return false;
    });

    const seq = useRef(0);
    const change = async cell => {
      const a = at, id = tag(a), n = ++seq.current;
      setLocal(old => ({ ...old, [id]: { n, cell } }));
      const out = await e.write('examCell', () => ({ cells: [{ day: a.day, grade: a.grade, period: a.period, kind: '', ...cell }] }));
      if (out.error === 'lost') return false;
      // A newer change of the same cell is on its way: it decides what the page shows.
      setLocal(old => { if (!old[id] || old[id].n !== n) return old; const { [id]: _, ...rest } = old; return rest; });
      if (out.error) p.say(why(out.error, T.error.subject)); else if (out.body.gone) p.say(also('', out.body));
      return !!out.ok;
    };
    const pick = async to => {
      if (!moving || !at) { setMoving(false); setSpot(to); setPopup({ kind: 'cell' }); return; }
      setMoving(false);
      if (to.day === at.day && to.period === at.period && to.grade === at.grade) return;
      const from = at, what = [textOf(cells(from)), textOf(cells(to))];
      const out = await e.write('examMove', () => ({ from, to: { day: to.day, period: to.period } }));
      if (out.error) { if (out.error !== 'lost') p.say(why(out.error)); return; }
      setSpot({ ...to, grade: from.grade });
      const m = out.body.moved;
      const { clash } = out.body;
      if (m && (m.swapped || m.over.length || m.times || clash)) { setPopup({ kind: 'moved', m, what, clash }); if (out.body.gone) p.say(also('', out.body)); } else p.say(also(T.done.move, out.body));
    };
    const open = id => { keep(id); setSpot(null); setLocal({}); e.read(id); };

    if (!S.list) return html`${S.trouble === 'denied' ? html`<${Empty}>${X.error.denied}<//>` : S.trouble && !(e.lost && S.busy) ? html`<${Card}><div class="tt-rowline"><b>${T.failed}</b><span class="tt-sp"></span><${Btn} disabled=${S.busy} onClick=${() => e.read()}>${X.band.again}<//></div><//>`
      : html`<p class="tt-loading" role="status">${T.reading}</p>`}`;

    const line = exam && S.list.find(r => r.id === exam.id), stop = e.lost || !data;
    const day = exam && at ? data.days.find(d => d.day === at.day) : null, term = day ? data.terms[day.term] : null;
    const classes = data ? [...new Set(Object.values(data.terms).flatMap(t => Object.entries(t.classes).flatMap(([g, list]) => list.map(n => g + '-' + n))))].sort((a, b) => { const [x, y] = [a.split('-'), b.split('-')]; return x[0] - y[0] || x[1] - y[1]; }) : [];
    const count = d => Object.keys(exam.cells[d] || {}).length, say = p.say;
    const showMake = () => setPopup({ kind: 'make' });
    const menuOf = d => [
      { text: T.dayMove, off: stop, run: () => setPopup({ kind: 'dayMove', day: d }) },
      { text: T.dayRemove, off: stop, run: () => (count(d) ? setPopup({ kind: 'dayRemove', day: d }) : e.write('examDay', () => ({ op: 'remove', day: d })).then(out => { if (out.error !== 'lost') say(out.ok ? also(T.done.dayRemove, out.body) : why(out.error)); })) }];
    const box = { e, p, settle, close };
    return html`
      <${Band} e=${e} settle=${settle} popup=${popup} failed=${T.failed} />
      <div class="tt-stage tt-nowrapline tt-xp-head">
        <${Which} e=${e} open=${open} />
        <span class="tt-sp"></span>
        ${exam ? html`<${More} items=${[
          { text: T.rename, off: stop, run: () => setPopup({ kind: 'rename' }) }, { text: T.mixed, off: stop, run: () => setPopup({ kind: 'mixed' }) }, { text: T.hall, off: stop, run: () => setPopup({ kind: 'hall' }) },
          { text: T.room, off: stop, run: () => setPopup({ kind: 'room' }) },
          { text: X.examLog.bring, off: stop, run: () => setPopup({ kind: 'bring' }) }, { line: true }, ...TT.ExamPrint.tableItems(p, exam, stop || !exam.dates.length), { line: true }, { text: T.remove, off: stop, run: () => setPopup({ kind: 'remove' }) }]} />` : null}
        <${Btn} ground disabled=${e.lost} onClick=${showMake}>${T.make}<//>
      </div>
      ${!S.list.length ? html`<${Empty}>${T.none}<//>` : !exam ? null : html`<${Card} cls="tt-xp-main">
          <div class="tt-xp-bar"><b>${T.day}</b>${moving ? null : data.calendar ? null : html`<span class="tt-warnl">${T.calendar}</span>`}<span class="tt-sp"></span>
            ${moving ? html`<span class="tt-chip blue tt-cut" role="status">${T.moving}</span><${Btn} onClick=${() => setMoving(false)}>${X.cancel}<//>` : html`<${Btn} disabled=${stop} onClick=${() => setPopup({ kind: 'dayAdd' })}>${T.dayAdd}<//>`}</div>
          ${exam.dates.length ? html`<${Table} data=${data} cells=${cells} at=${at} pick=${pick} moving=${moving} menuOf=${menuOf} busy=${false} />` : html`<p class="tt-sub">${T.noDay}</p>`}
        <//>`}
      ${!popup ? null : popup.kind === 'cell' ? (at ? html`<${CellPopup} key=${tag(at)} ...${box} at=${at} cell=${cells(at)} day=${day} term=${term} change=${change} say=${say} move=${() => { setPopup(null); setMoving(true); }} />` : null)
        : popup.kind === 'make' ? html`<${FieldPopup} ...${box} today=${S.today} title=${T.make} button=${T.make} fields=${[{ key: 'name', label: T.name }, { key: 'day', label: T.day, day: true }]}
          send=${f => e.write('examMake', () => ({ name: f.name, day: f.day }))} done=${out => { const id = out.body.exam ? out.body.exam.id : out.body.receipt.id; keep(id); setSpot(null); say(T.done.make); e.read(id); }} />`
        : popup.kind === 'rename' ? html`<${FieldPopup} ...${box} title=${T.rename} button=${T.save} fields=${[{ key: 'name', label: T.name, value: exam.name }]} send=${f => e.write('examName', () => ({ name: f.name }))} done=${() => { say(T.done.rename); e.read(); }} />`
        : popup.kind === 'dayAdd' ? html`<${FieldPopup} ...${box} today=${S.today} title=${T.dayAdd} button=${T.add} taken=${T.error.day} fields=${[{ key: 'day', label: T.day, day: true }]} send=${f => e.write('examDay', () => ({ op: 'add', day: f.day }))}
          done=${() => { say(T.done.dayAdd); e.read(); }} />`
        : popup.kind === 'dayMove' ? html`<${FieldPopup} ...${box} today=${S.today} title=${T.dayMove} button=${T.save} taken=${T.error.day} fields=${[{ key: 'day', label: T.day, day: true, value: popup.day }]} send=${f => e.write('examDay', () => ({ op: 'move', day: popup.day, to: f.day }))}
          done=${out => { say(also(T.done.dayMove, out.body)); if (out.body.clash) setPopup({ kind: 'clash', clash: out.body.clash }); e.read(); }} />`
        : popup.kind === 'dayRemove' ? html`<${AskPopup} ...${box} title=${T.dayAsk} lines=${[dot(popup.day), T.dayWhat(count(popup.day))]} send=${() => e.write('examDay', () => ({ op: 'remove', day: popup.day }))} done=${out => { say(also(T.done.dayRemove, out.body)); e.read(); }} />`
        : popup.kind === 'remove' ? html`<${AskPopup} ...${box} title=${T.removeAsk} lines=${[exam.name, T.removeWhat(exam.dates.length, exam.dates.reduce((n, d) => n + count(d), 0), line ? line.up.length : 0).join(' · '), T.noWayBack]}
          send=${() => e.write('examDelete', () => ({}))} done=${out => { keep(''); setSpot(null); say(also(T.done.remove, { gone: out.body.deleted && out.body.deleted.seats })); e.read(''); }} />`
        : popup.kind === 'bring' ? html`<${TT.ExamLog.BringPopup} key=${popup.first ? 'over' : 'bring'} ...${box} exam=${exam} first=${popup.first} done=${() => e.read()} />`
        : popup.kind === 'mixed' ? html`<${MixedPopup} ...${box} classes=${classes} />`
        : popup.kind === 'moved' ? html`<${Popup} title=${T.move} onClose=${close} foot=${html`<${Btn} primary data-autofocus onClick=${close}>${X.close}<//>`}>
            ${popup.m.swapped ? html`<p class="tt-say">${T.swapped}</p><p class="tt-sub tt-cut">${popup.what.join(' ↔ ')}</p>` : null}
            ${popup.m.over.length ? html`<p class="tt-say">${T.over}</p>${popup.m.over.map(o => html`<p class="tt-sub">${dot(o.day)} ${T.grade(o.grade)} ${X.period(o.period)} · ${X.period(o.other)}</p>`)}` : null}
            ${popup.m.times ? html`<p class="tt-say">${T.timesGone}</p>` : null}
            ${popup.clash ? html`<${Clash} rows=${popup.clash} />` : null}<//>`
        : popup.kind === 'clash' ? html`<${Popup} title=${T.dayMove} onClose=${close} foot=${html`<${Btn} primary data-autofocus onClick=${close}>${X.close}<//>`}><${Clash} rows=${popup.clash} /><//>`
        : html`<${RowsPopup} key=${popup.kind} ...${box} kind=${popup.kind} />`}`;
  }

  TT.ExamPlan = { exams: Exams };
})();
