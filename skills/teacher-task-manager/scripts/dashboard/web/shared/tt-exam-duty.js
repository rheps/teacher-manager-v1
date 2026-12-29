/* 수업 시간표 관리, group 「시험감독」 (step 5 part 2): 「감독 배정」 of the exam module (src/exam). One date at a time: under each
   period 정감독 and 부감독, a row a class with the subject of the grade above it, then the corridors and the rooms.
   - The seat table is the only grid of the page (ONE-GRID-01, owner 2026-12-27 「모두 팝업으로 바꿔.」). A press on a seat opens its popup:
     who can take it, the free ones first, then those whom [자동배정] would avoid, then the others with what they have at that time
     by the clock. Nobody is refused: the seat is marked instead (duty-12, examrules-15). A name puts that person in and closes it.
     A name put in by hand is light blue: 이동금지 (duty-20).
   - Ctrl and Shift choose several seats without the popup; ⋮ has the three commands for them. Without a keyboard 「여러 곳 선택」 of ⋮ does it:
     every press adds a seat or takes it out, until a command, [취소] or Esc.
   - 배정 이동 (duty-19) is started in the popup; then the next seat that is pressed is the target, also on another date. Esc ends it.
   - 수동배정하기 (duty-20, ⋮) keeps the popup open and goes to the next empty seat of the date by itself.
   - The marks are worked out by the server at every read; the page keeps none. Where no lessons are uploaded for the date it says so (C6).
   - [감독표 업로드] sends whole dates (examrules-27). Until then nobody without the exam right is told anything.
   - Beside a name stand 오늘 and 누계 (examrules-03); where they do not fit they are in the tooltip and in the popup.
   - [자동배정] fills at once (duty-28); its result is a popup, which ⋮ 「배정 결과」 opens again from the seats as they are then.
   - 배정 초기화 (duty-21) is a popup; [작업기록] and 「복원하기」 are tt-exam-log.js; 「인쇄(…)」 and [누적통계] are tt-exam-print.js.
   - [감독 명단] is a page of its own in the same place (tt-exam-people.js).
   The wire and the shared popups are tt-exam-kit.js. */
(function () {
  'use strict';
  const TT = window.TMTT = window.TMTT || {};
  const { useState, useEffect, useRef } = window.preactHooks;
  const X = TT.Text, T = X.exams, S1 = X.seats, C = TT.Core, P = TT.Parts;
  const { html, Btn, Card, Chip, Empty, Popup, More } = P;
  const { useExams, keep, dot, spanOf, why, useLeave, useSettle, Told, flat, also, roleOf, Clash, Band, Which } = TT.ExamKit;
  const idOf = s => s.period + '/' + s.row + '/' + s.role;
  const sideOf = role => (role === 1 ? 1 : 2);          // a third supervisor of an earlier version stands beside 부감독
  const clockOf = p => (p.start ? p.start + ' ~ ' + p.end : '');
  const placeOf = p => (p.kind === 'hall' || p.kind === 'room' || !p.grade ? p.place : X.classShort(p.grade, p.group));
  const SHOWN = { day: '', people: false };             // the date in view and 감독 명단, kept while the window lives
  // A seat or a line of the list: whose it is, and the reference a command takes.
  const pid = s => (s ? s.teacher || s.guest || s.parent || '' : '');
  const refOf = t => (t.guest ? { guest: t.guest } : t.parent ? { parent: t.parent } : { teacher: t.teacher, post: t.post });
  const nameOf = s => s.name || S1.parent;              // the names of the parents are deleted on 1 March
  // [오늘, 누계, lessons in 오늘, lessons in 누계]
  const numbers = (n, lessons) => (n ? [S1.today + ' ' + n[0] + (lessons ? ' (' + S1.apart(n[0] - n[2], n[2]) + ')' : ''), S1.total + ' ' + n[1] + (lessons ? ' (' + S1.apart(n[1] - n[3], n[3]) + ')' : '')] : []);

  /* ---------- the date and its seats, read beside the exam ---------- */
  function useDate(e, p, day) {
    const { S } = e, exam = S.data && S.data.exam, [got, setGot] = useState({ key: '', date: null, bad: false }), turn = useRef(0), had = useRef('');
    const key = exam && day ? [exam.id, day, exam.rev, S.reads].join('/') : '';
    // The answer of a command holds the date as it is now: it needs no read of its own.
    const put = (rev, date) => { had.current = [exam.id, date.day, rev, S.reads].join('/'); turn.current++; setGot({ key: exam.id + '/' + date.day, date, bad: false }); };
    const read = async () => {
      const me = ++turn.current;
      let reply = null;
      try { reply = await p.ask('/v1/data/school-exam/read', { action: 'seatsRead', payload: { id: exam.id, day } }); } catch (_) { reply = null; }
      if (me !== turn.current) return;
      had.current = key;
      if (reply?.status === 200) {
        setGot({ key: exam.id + '/' + day, date: reply.body.date, bad: false });
        if (reply.body.exam.rev !== exam.rev) e.read();
      } else if (reply?.status === 409) e.read();
      else setGot(old => ({ ...old, bad: true }));
    };
    const date = exam && got.key === exam.id + '/' + day ? got.date : null;
    // While an answer is missing the page keeps what it shows; a page that has nothing yet still reads.
    useEffect(() => { if (key && had.current !== key && (!e.lost || !date)) read(); }, [key, e.lost]);
    useEffect(() => () => { turn.current = -1e9; }, []);
    return { date, bad: got.bad, again: read, put };
  }

  /* ---------- the table ---------- */
  // Its rows, the same for every period: a line for each grade, its classes, then the corridors and the rooms.
  function rowsOf(date) {
    const lines = [], grades = [...new Set(date.places.filter(p => p.grade).map(p => p.grade))].sort((a, b) => a - b);
    for (const grade of grades) {
      const mine = date.places.filter(p => p.grade === grade);
      lines.push({ head: true, id: 'g' + grade, text: T.grade(grade), of: n => { const p = mine.find(x => x.period === n); return p ? (p.kind === 'study' ? T.kind.study : p.subject || T.noSubject) : ''; } });
      for (const group of [...new Set(mine.map(p => p.group))].sort((a, b) => a - b)) lines.push({ id: grade + '-' + group, row: mine.find(p => p.group === group).row, text: X.classShort(grade, group) });
    }
    for (const kind of ['hall', 'room']) {
      const rows = new Map(date.places.filter(p => p.kind === kind).map(p => [p.row, p.place]));
      if (rows.size) lines.push({ head: true, id: kind, text: T[kind] }, ...[...rows].map(([row, text]) => ({ id: row, row, text })));
    }
    return lines;
  }
  const seatWords = (s, date, id) => (!s ? S1.none : s.x ? S1.x : [nameOf(s) + (s.parent && s.name ? ' · ' + S1.parent : ''), ...numbers(date.counts[pid(s)], date.lessons), s.lock ? S1.lock : '', s.parent && !s.name ? S1.parentGone : '', s.mark ? S1.mark[s.mark] : '', ...(date.notes[id] || []).filter(x => x !== 'twice').map(x => S1.check[x])].filter(Boolean).join('\n'));
  // Where a supervisor who is being moved cannot go: a seat without supervisor, and 정감독 for a 학부모 of either seat.
  const cannot = (move, s, role) => !!s && !!s.x || (move.parent && role === 1) || (!!s && !!s.parent && move.role === 1);
  function Table({ date, day, two, chosen, move, pick, off }) {
    const periods = [...new Set(date.places.map(p => p.period))].sort((a, b) => a - b), lines = rowsOf(date), sides = two ? [1, 2] : [1];
    const at = new Map(date.places.map(p => [p.period + '/' + p.row, p]));
    const cell = (line, n, side) => {
      const p = at.get(n + '/' + line.row), roles = p ? Object.keys(p.seats).map(Number).filter(r => sideOf(r) === side) : [], cls = side === 1 ? 'first' : '';
      if (!roles.length) return html`<td key=${n + '/' + side} class=${cls + ' none'}></td>`;
      return html`<td key=${n + '/' + side} class=${cls}><div class="tt-xs-two">${roles.map(role => { const s = p.seats[role], id = idOf({ ...p, role }), on = chosen.includes(id), n = date.counts[pid(s)], source = !!move && move.day === day && move.id === id;
        return html`<button type="button" key=${id} data-seat=${id} class=${'tt-xs-seat' + (s && s.lock ? ' lock' : '') + (s && s.x ? ' x' : '') + (s && s.mark ? ' warn' : date.notes[id] ? ' note' : '') + (source ? ' from' : on ? ' on' : '')} aria-pressed=${on ? 'true' : 'false'} disabled=${off || (!!move && !source && cannot(move, s, role))}
          title=${seatWords(s, date, id)} aria-label=${[X.period(p.period), placeOf(p), roleOf(role), seatWords(s, date, id).replace(/\n/g, ', ')].join(' ')} onClick=${ev => pick({ period: p.period, row: p.row, role }, ev)}><span>${s ? (s.x ? 'X' : nameOf(s)) : ''}</span>${n ? html`<small aria-hidden="true">${n[0]} · ${n[1]}</small>` : null}</button>`; })}</div></td>`;
    };
    return html`<div class="tt-xp-scroll tt-xs-scroll"><table class="tt-grid sm tt-xs-table" style=${{ minWidth: 72 + periods.length * sides.length * 116 + 'px' }}><thead>
      <tr><th class="ph" rowspan="2"></th>${periods.map((n, i) => { const p = date.places.find(x => x.period === n), tip = [clockOf(p), p.est ? S1.est : ''].filter(Boolean).join('\n');
        return html`<th key=${n} colspan=${sides.length} class="first" title=${tip}><b>${(i ? '' : dot(day) + ' ') + X.period(n)}</b></th>`; })}</tr>
      <tr>${periods.map(n => sides.map(side => html`<th key=${n + '/' + side} class=${side === 1 ? 'first' : ''}>${side === 1 ? T.main : T.sub}</th>`))}</tr></thead>
      <tbody>${lines.map(line => (line.head && !line.of ? html`<tr key=${line.id} class="tt-xs-head"><td class="wide" colspan=${1 + periods.length * sides.length}><span>${line.text}</span></td></tr>` : line.head ? html`<tr key=${line.id} class="tt-xs-head"><td class="ph">${line.text}</td>${periods.map(n => html`<td key=${n} colspan=${sides.length} class="first" title=${line.of(n)}>${line.of(n)}</td>`)}</tr>`
        : html`<tr key=${line.id}><td class="ph" title=${line.text}>${line.text}</td>${periods.map(n => sides.map(side => cell(line, n, side)))}</tr>`))}</tbody></table></div>`;
  }
  // The seats between two of them, for Shift: the rows and the columns of the table.
  function between(date, a, b) {
    const order = rowsOf(date).filter(l => !l.head).map(l => l.row), col = s => s.period * 10 + sideOf(s.role), seat = id => { const [period, row, role] = id.split('/'); return { period: Number(period), row, role: Number(role) }; };
    const [x, y] = [seat(a), seat(b)], [r1, r2] = [order.indexOf(x.row), order.indexOf(y.row)].sort((m, n) => m - n), [c1, c2] = [col(x), col(y)].sort((m, n) => m - n);
    return date.places.filter(p => { const r = order.indexOf(p.row); return r >= r1 && r <= r2; }).flatMap(p => Object.keys(p.seats).map(role => ({ period: p.period, row: p.row, role: Number(role) }))).filter(s => col(s) >= c1 && col(s) <= c2).map(idOf);
  }

  /* ---------- the popup of a seat ---------- */
  // The empty seats of a date in the order 수동배정하기 goes: period after period, 정감독 then 부감독, down the rows.
  function empties(date) {
    const order = rowsOf(date).filter(l => !l.head).map(l => l.row);
    return date.places.flatMap(q => Object.keys(q.seats).filter(r => !q.seats[r]).map(r => ({ period: q.period, row: q.row, role: Number(r) }))).sort((a, b) => a.period - b.period || sideOf(a.role) - sideOf(b.role) || order.indexOf(a.row) - order.indexOf(b.row) || a.role - b.role);
  }
  // The one after this seat, from the beginning again when none is left behind it.
  function nextOf(date, seat) {
    const list = empties(date).filter(s => !seat || idOf(s) !== idOf(seat)), order = rowsOf(date).filter(l => !l.head).map(l => l.row), rank = s => [s.period, sideOf(s.role), order.indexOf(s.row), s.role];
    const after = s => { const [a, b] = [rank(s), rank(seat)]; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] > b[i]; return false; };
    return (seat && list.find(after)) || list[0] || null;
  }
  // mode: '' a press on the seat; 'hand' 수동배정하기; inside it 배정 넣기 lists who can be added to the room.
  function SeatPopup({ e, p, exam, date, day, seat, mode, act, busy, close, settle, move, go }) {
    const place = date.places.find(x => x.period === seat.period && x.row === seat.row), now = place.seats[seat.role], [adding, setAdding] = useState(false), hand = mode === 'hand';
    const [got, setGot] = useState({ key: '', rows: null, known: true, bad: false }), [find, setFind] = useState(''), [bad, setBad] = useState(''), box = useRef(null), role = adding ? 0 : seat.role;
    const id = [exam.id, day, seat.period, seat.row, role].join('/'), key = [id, exam.rev, e.S.reads].join('/');
    const read = () => { let live = true;
      p.ask('/v1/data/school-exam/read', { action: 'seatFree', payload: { id: exam.id, day, period: seat.period, row: seat.row, role } }).catch(() => null)
        .then(r => { if (live) setGot(old => (r && r.status === 200 ? { id, rows: r.body.rows, known: r.body.known, lessons: r.body.lessons, bad: false } : { ...old, bad: true })); });
      return () => { live = false; }; };
    useEffect(() => (e.lost ? undefined : read()), [key, e.lost]);
    useEffect(() => { setFind(''); setBad(''); if (box.current) box.current.focus(); }, [id]);
    const off = busy || e.lost, mine = got.id === id, list = mine && got.rows ? got.rows.filter(t => flat(t.name).includes(flat(find))) : [], has = t => (t.avoid && t.avoid.length ? 1 : 0);
    const free = list.filter(t => !t.why.length).sort((a, b) => has(a) - has(b)), rows = [...free, ...list.filter(t => t.why.length)];
    const told = now ? [now.mark ? S1.mark[now.mark] : '', ...(date.notes[idOf(seat)] || []).filter(x => x !== 'twice').map(x => S1.check[x])].filter(Boolean).join(' ') : '', left = hand ? empties(date).length : 0;
    // After a command: the popup closes, or 수동배정하기 goes on. A refusal stays in the popup.
    const run = async (action, payload, done) => { setBad(''); const out = await act(action, payload, done, true); if (out.ok) go(out.body); else if (out.error && out.error !== 'lost') setBad(why(out.error)); };
    const put = t => run(adding ? 'seatAdd' : 'seatPut', { period: seat.period, row: seat.row, ...(adding ? {} : { role: seat.role }), ...refOf(t) }, adding ? S1.done.add : S1.done.put);
    const enter = ev => { if (ev.key !== 'Enter' || ev.isComposing || off || !find.trim()) return; const can = rows.filter(t => !t.bar); if (can.length === 1) put(can[0]); };
    const where = [dot(day), X.period(seat.period), placeOf(place), adding ? '' : roleOf(seat.role)].filter(Boolean).join(' '), title = hand ? S1.hand : adding ? S1.add : where, one = [{ period: seat.period, row: seat.row, role: seat.role }];
    const none = html`<${Btn} disabled=${off || (now && now.x)} onClick=${() => run('seatNone', { seats: one }, S1.done.none)}>${S1.setNone}<//>`;
    return html`<${Popup} title=${title} busy=${busy} onClose=${close} foot=${html`${hand ? html`<${Btn} disabled=${off || left < 2} onClick=${() => go({ date })}>${S1.next}<//>` : null}<${Btn} onClick=${close}>${X.close}<//>`}>
      <div class="tt-xs-now">${hand || adding ? html`<b class="tt-cut" title=${where}>${where}</b>` : now && now.x ? html`<b>${S1.x}</b>` : now ? html`<b class="tt-cut" title=${nameOf(now)}>${nameOf(now)}</b>${now.lock ? html`<${Chip} tone="blue">${S1.lock}<//>` : null}` : html`<span class="tt-sub">${S1.none}</span>`}
        <span class="tt-sp"></span>${hand ? html`<${Chip} tone="warn">${S1.unfilled(left)}<//>` : html`<span class="tt-sub">${clockOf(place)}</span>`}</div>
      <p class=${'tt-xs-mark' + (told && !adding ? ' warn' : '')} title=${told || null}>${(!adding && told) || (place.est ? S1.est : '')}</p>
      <input class="tt-input" type="search" maxlength="30" ref=${box} data-autofocus aria-label=${S1.find} placeholder=${S1.find} disabled=${e.lost} value=${find} onInput=${ev => { setFind(ev.currentTarget.value); setBad(''); }} onKeyDown=${enter} />
      <div class="tt-xs-cap" aria-hidden="true"><span>${S1.teacher}</span><b>${S1.today}</b><b>${S1.total}</b></div>
      <div class="tt-xs-list" role="group" aria-label=${S1.teacher}>
        ${got.bad ? html`<div class="tt-rowline"><span class="tt-warnl">${S1.freeBad}</span><span class="tt-sp"></span><${Btn} onClick=${read}>${X.band.again}<//></div>` : mine && !got.known ? html`<p class="tt-warnl">${S1.unknown}</p>` : null}
        ${!mine && !got.bad ? html`<p class="tt-sub" role="status">${X.loading}</p>` : rows.map(t => { const here = !adding && now && !now.x && pid(now) === pid(t), reason = [...t.why, ...(t.why.length ? [] : t.avoid || [])].map(w => S1.why[w]).join(' · ');
          return html`<button type="button" key=${pid(t)} class=${'tt-xs-t' + (t.why.length ? ' busy' : '') + (here ? ' on' : '')} aria-pressed=${here ? 'true' : 'false'} title=${[t.name + (t.parent ? ' · ' + S1.parent : ''), ...numbers(t.n, got.lessons), ...t.why.map(w => S1.mark[w]), ...(t.avoid || []).map(w => S1.why[w])].join('\n')} disabled=${off || !!t.bar}
            onClick=${() => put(t)}><span class="tt-cut">${t.name}</span><small class="tt-cut">${reason}</small><b>${t.n[0]}</b><b>${t.n[1]}</b></button>`; })}
      </div>
      <${Told} text=${bad} e=${e} settle=${settle} />
      <div class="tt-xs-do">${hand ? none : adding ? null : html`
        <${Btn} disabled=${off || !now || now.x} onClick=${() => move(now)}>${S1.move}<//><${Btn} disabled=${off || Object.keys(place.seats).length > (exam.count === 2 && place.kind !== 'study' ? 4 : 3)} onClick=${() => setAdding(true)}>${S1.add}<//><${Btn} disabled=${off || !now} onClick=${() => run('seatClear', { seats: one }, S1.done.clear)}>${S1.clear}<//>
        ${none}<${Btn} disabled=${off || !now || !now.lock} onClick=${() => run('seatLock', { seats: one }, S1.done.unlock)}>${S1.unlock}<//>`}</div>
    <//>`;
  }

  /* ---------- [감독표 업로드] ---------- */
  function UploadPopup({ e, p, exam, day, close, settle, done }) {
    const [got, setGot] = useState(null), [days, setDays] = useState([day]), [busy, setBusy] = useState(false), [bad, setBad] = useState('');
    // Read again whenever the exam changed under it (another window saved): the ticks stay.
    const first = useRef(true), read = () => p.ask('/v1/data/school-exam/read', { action: 'uploadPreview', payload: { id: exam.id, days: exam.dates } }).catch(() => null).then(r => {
      if (!r || r.status !== 200) { setGot('bad'); return; }
      setGot(r.body);
      if (!first.current) return;
      first.current = false;
      const news = r.body.days.filter(d => d.state !== 'same'), here = news.find(d => d.day === day);
      setDays(here ? [day] : news.length === 1 ? [news[0].day] : []);
    });
    useEffect(() => { read(); }, [exam.rev]);
    const behind = !!got && got.rev < exam.rev, list = got && got !== 'bad' ? got.days : [], ticked = list.filter(d => days.includes(d.day) && d.state !== 'same');
    // A line for each duty that changed: what was and what is now at one period stand beside each other; a duty that stays is left out.
    const line = r => (r ? [r.place, roleOf(r.role), clockOf(r)].filter(Boolean).join(' ') : '–');
    const changed = t => { const same = (a, b) => a.period === b.period && line(a) === line(b), was = t.was.filter(a => !t.now.some(b => same(a, b))), now = t.now.filter(b => !t.was.some(a => same(a, b)));
      return [...new Set([...was, ...now].map(r => r.period))].sort((a, b) => a - b).flatMap(period => { const [a, b] = [was, now].map(l => l.filter(r => r.period === period)); return Array.from({ length: Math.max(a.length, b.length) }, (_, i) => ({ period, a: line(a[i]), b: line(b[i]) })); }); };
    const go = async () => {
      setBusy(true); setBad('');
      const out = await e.write('examUpload', () => ({ rev: got.rev, days: ticked.map(d => d.day) }));
      setBusy(false);
      if (out.ok) done(); else if (out.error !== 'lost') setBad(out.error === 'same' ? S1.same : why(out.error));
    };
    // One list: a line for each date with its tick, and below a ticked one the people whose supervision changes with it.
    return html`<${Popup} title=${S1.upload} busy=${busy} size="wide" onClose=${close} foot=${html`<${Btn} disabled=${busy} onClick=${close}>${X.close}<//><${Btn} primary data-autofocus disabled=${busy || e.lost || behind || !ticked.length} onClick=${go}>${S1.send}<//>`}>
      <div class="tt-tl tt-xs-people"><table class="wk-table" aria-label=${S1.changes}><thead><tr><th class="tt-xs-n">${S1.teacher}</th><th class="tt-xs-p">${T.period}</th><th>${S1.before}</th><th>${S1.after}</th></tr></thead>
        <tbody>${got === null ? html`<tr><td colspan="4" class="tt-sub" role="status">${X.loading}</td></tr>` : list.map(d => { const on = ticked.includes(d); return html`<tr key=${d.day} class="tt-xs-date"><th colspan="4" scope="rowgroup"><label class=${'tt-check tt-oneline' + (d.state === 'same' ? ' off' : '')}><input type="checkbox" disabled=${busy || e.lost || d.state === 'same'} checked=${on} onChange=${() => setDays(on ? days.filter(x => x !== d.day) : [...days, d.day])} />
            <b>${dot(d.day)}</b><span class="tt-sub">${S1.state[d.state]}</span>${d.unfilled ? html`<${Chip} tone="warn">${S1.unfilled(d.unfilled)}<//>` : null}</label></th></tr>
          ${!on ? null : d.people.length ? d.people.map((t, i) => changed(t).map((r, n) => html`<tr key=${d.day + i + '/' + n}><td title=${t.name}>${n ? '' : t.name}</td><td>${X.period(r.period)}</td><td title=${r.a}>${r.a}</td><td title=${r.b}>${r.b}</td></tr>`)) : html`<tr key=${d.day + 'none'}><td colspan="4" class="tt-sub">${S1.nobody}</td></tr>`}`; })}</tbody></table></div>
      ${got === 'bad' ? html`<div class="tt-xp-told"><span class="tt-warnl tt-cut">${S1.failed}</span><${Btn} onClick=${() => { setGot(null); read(); }}>${X.band.again}<//></div>` : html`<${Told} text=${bad} e=${e} settle=${settle} />`}<//>`;
  }

  /* ---------- [자동배정], its result, 시수누계 연계 ---------- */
  function AutoPopup({ e, p, exam, holds, today, close, settle, done }) {
    const [got, setGot] = useState(null), [days, setDays] = useState(exam.dates.filter(d => d >= today)), [start, setStart] = useState(''), [emptyOnly, setEmpty] = useState(false), [busy, setBusy] = useState(false), [bad, setBad] = useState('');
    const read = () => p.ask('/v1/data/school-exam/read', { action: 'peopleRead', payload: { id: exam.id } }).catch(() => null).then(r => { if (!r || r.status !== 200) setGot('bad'); else { setGot(r.body.rows.filter(t => t.on)); setStart(r.body.start); } });
    useEffect(() => { read(); }, []);
    const lost = days.reduce((n, d) => n + (holds[d] ? holds[d].auto : 0), 0), list = Array.isArray(got) ? got : [], go = async () => {
      setBusy(true); setBad('');
      const out = await e.write('seatAuto', () => ({ days, start, emptyOnly }));
      setBusy(false);
      if (out.ok) done(out.body); else if (out.error !== 'lost') setBad(why(out.error));
    };
    return html`<${Popup} title=${S1.auto} busy=${busy} onClose=${close} foot=${html`<${Btn} disabled=${busy} onClick=${close}>${X.close}<//><${Btn} primary data-autofocus disabled=${busy || e.lost || !days.length || !start} onClick=${go}>${S1.auto}<//>`}>
      <h5 class="tt-h4">${T.day}</h5><div class="tt-xs-days" role="group" aria-label=${T.day}>${exam.dates.map(d => { const over = d < today; return html`<label key=${d} class=${'tt-check tt-oneline' + (over ? ' off' : '')} title=${over ? S1.past : null}><input type="checkbox" disabled=${busy || e.lost || over} checked=${days.includes(d)} onChange=${() => setDays(days.includes(d) ? days.filter(x => x !== d) : [...days, d])} /><b>${dot(d)}</b></label>`; })}</div>
      <label class="tt-field">${S1.start}<select class="tt-select" disabled=${busy || e.lost || !list.length} value=${start} onChange=${ev => setStart(ev.currentTarget.value)}>${list.map(t => html`<option value=${t.key}>${t.name}</option>`)}</select></label>
      <label class="tt-check tt-oneline tt-xs-only"><input type="checkbox" disabled=${busy || e.lost} checked=${emptyOnly} onChange=${ev => setEmpty(ev.currentTarget.checked)} />${S1.emptyOnly}${emptyOnly ? null : html`<span class=${'tt-xs-span' + (lost ? ' tt-warnl' : ' tt-sub')} role="status">${S1.cleared(lost)}</span>`}</label>
      ${got === 'bad' ? html`<div class="tt-xp-told"><span class="tt-warnl tt-cut">${X.crew.failed}</span><${Btn} onClick=${() => { setGot(null); read(); }}>${X.band.again}<//></div>` : html`<${Told} text=${bad || (got && !list.length ? S1.noStart : '')} e=${e} settle=${settle} />`}<//>`;
  }
  // 배정 초기화 (duty-21): the dates, what stays, and how many seats lose somebody.
  function ResetPopup({ e, exam, holds, day, today, act, busy, close, settle }) {
    const [days, setDays] = useState([day]), [keepIt, setKeep] = useState('lock'), [bad, setBad] = useState(''), of = d => { const h = holds[d] || { plain: 0, lock: 0, x: 0 }; return h.plain + (keepIt === 'lock' ? 0 : h.lock) + (keepIt === 'none' ? h.x : 0); };
    const lost = days.reduce((n, d) => n + of(d), 0), off = busy || e.lost;
    const go = async () => { setBad(''); const out = await act('seatReset', { days, keep: keepIt }, b => S1.done.reset(b.count), true); if (out.ok) close(); else if (out.error && out.error !== 'lost') setBad(why(out.error)); };
    return html`<${Popup} title=${S1.reset} busy=${busy} onClose=${close} foot=${html`<${Btn} data-autofocus disabled=${busy} onClick=${close}>${X.close}<//><${Btn} primary disabled=${off || !lost} onClick=${go}>${S1.reset}<//>`}>
      <h5 class="tt-h4">${T.day}</h5><div class="tt-xs-days" role="group" aria-label=${T.day}>${exam.dates.map(d => html`<label key=${d} class="tt-check tt-oneline" title=${d < today ? S1.past : null}><input type="checkbox" disabled=${off} checked=${days.includes(d)} onChange=${() => setDays(days.includes(d) ? days.filter(x => x !== d) : [...days, d])} /><b>${dot(d)}</b><span class="tt-sub tt-xs-span">${S1.places(of(d))}</span></label>`)}</div>
      <div class="tt-xs-keep" role="radiogroup" aria-label=${S1.reset}>${['none', 'x', 'lock'].map(k => html`<label class="tt-radio"><input type="radio" name="tt-xs-keep" disabled=${off} checked=${keepIt === k} onChange=${() => setKeep(k)} />${S1.keep[k]}</label>`)}</div>
      <p class=${'tt-xs-mark' + (lost ? ' warn' : '')} role="status">${S1.cleared(lost)}</p><${Told} text=${bad} e=${e} settle=${settle} /><//>`;
  }
  // The five lists. `first`: the answer of [자동배정]; without it (⋮, or after a lost answer) they are read.
  const LISTS = ['empty', 'twice', 'homeroom', 'subject', 'again'];
  function ResultPopup({ p, exam, first, go, close }) {
    const [got, setGot] = useState(first ? first.checks : null);
    const read = () => p.ask('/v1/data/school-exam/read', { action: 'countsRead', payload: { id: exam.id } }).catch(() => null).then(r => setGot(r && r.status === 200 ? r.body.checks : 'bad'));
    useEffect(() => { if (!first) read(); }, []);
    const c = got && got !== 'bad' ? got : null, unknown = c ? c.unknown : [];
    return html`<${Popup} title=${S1.result} size="mid" onClose=${close} foot=${html`<${Btn} primary data-autofocus onClick=${close}>${X.close}<//>`}>
      <div class="tt-xs-told">${first ? html`<b>${S1.filled(first.filled || 0)}</b>` : null}${unknown.length ? html`<span class="tt-warnl tt-cut" title=${unknown.map(dot).join(', ')}>${S1.noLessons + ' · ' + unknown.map(dot).join(', ')}</span>` : null}
        ${got === 'bad' ? html`<span class="tt-warnl">${S1.failed}</span><${Btn} onClick=${() => { setGot(null); read(); }}>${X.band.again}<//>` : got === null ? html`<span class="tt-sub" role="status">${X.loading}</span>` : null}</div>
      <div class="tt-tl tt-xs-result"><table class="wk-table" aria-label=${S1.result}><tbody>${!c ? null : LISTS.map(k => html`<tr key=${k} class="tt-xs-kind"><th colspan="4" scope="rowgroup">${S1.check[k]}</th><td class=${'n' + (c[k].length ? ' has' : '')}>${S1.places(c[k].length)}</td></tr>
        ${c[k].map(l => { const text = [dot(l.day), X.period(l.period), /^\d+-\d+$/.test(l.row) ? X.classShort(...l.row.split('-').map(Number)) : l.place, roleOf(l.role), l.name]; return html`<tr key=${k + l.day + idOf(l)} class="can" onClick=${() => go(l)}><td class="tt-xs-d"><button type="button" class="tt-link" aria-label=${text.join(' ')} onClick=${ev => { ev.stopPropagation(); go(l); }}>${text[0]}</button></td><td class="tt-xs-p">${text[1]}</td><td title=${text[2]}>${text[2]}</td><td class="tt-xs-r">${text[3]}</td><td class="tt-xs-n" title=${text[4]}>${text[4]}</td></tr>`; })}`)}</tbody></table></div><//>`;
  }
  function LinkPopup({ e, p, exam, close, settle, done }) {
    const [got, setGot] = useState(null), [on, setOn] = useState([]), [busy, setBusy] = useState(false), [bad, setBad] = useState('');
    const read = () => p.ask('/v1/data/school-exam/read', { action: 'peopleRead', payload: { id: exam.id } }).catch(() => null).then(r => { if (!r || r.status !== 200) setGot('bad'); else { setGot(r.body); setOn(r.body.links); } });
    useEffect(() => { read(); }, []);
    // A linked exam that is not an earlier one any more (its dates were moved) stays in sight: it still counts.
    const b = got && got !== 'bad' ? got : null, list = b ? [...b.exams, ...e.S.list.filter(r => b.links.includes(r.id) && !b.exams.some(x => x.id === r.id))] : [], dirty = !!b && [...on].sort().join() !== [...b.links].sort().join(), [leave, question] = useLeave(dirty && !e.lost, close);
    const go = async () => { setBusy(true); setBad(''); const out = await e.write('linkSet', () => ({ ids: on })); setBusy(false); if (out.ok) done(); else if (out.error !== 'lost') setBad(why(out.error)); };
    return html`<${Popup} title=${S1.link} busy=${busy} onClose=${leave} foot=${html`<${Btn} disabled=${busy} onClick=${leave}>${X.close}<//><${Btn} primary disabled=${busy || e.lost || !dirty} onClick=${go}>${T.save}<//>`}>
      <div class="tt-xc-box">${got === null ? html`<p class="tt-sub" role="status">${X.loading}</p>` : !b ? html`<div class="tt-rowline"><span class="tt-warnl">${X.examLog.bringBad}</span><span class="tt-sp"></span><${Btn} onClick=${() => { setGot(null); read(); }}>${X.band.again}<//></div>` : list.length ? list.map(r => html`<label key=${r.id} class="tt-check tt-oneline"><input type="checkbox" disabled=${busy || e.lost} checked=${on.includes(r.id)} onChange=${() => setOn(on.includes(r.id) ? on.filter(x => x !== r.id) : [...on, r.id])} /><span class="tt-cut" title=${r.name}>${r.name}</span><span class="tt-sub tt-xs-span">${spanOf(r)}</span></label>`) : html`<p class="tt-sub">${S1.noLink}</p>`}</div>
      <${Told} text=${bad} e=${e} settle=${settle} /><//>${question}`;
  }

  /* ---------- the page ---------- */
  function Seats({ p }) {
    const e = useExams(p), { S } = e, exam = S.data && S.data.exam, [popup, setPopup] = useState(null), [day, setDay] = useState(SHOWN.day), [chosen, setChosen] = useState([]), [from, setFrom] = useState(''), [busy, setBusy] = useState(false), [people, setPeople] = useState(SHOWN.people), [move, setMove] = useState(null), [many, setMany] = useState(false);
    // The date in view: the one chosen, else the first that has not passed.
    const on = exam && exam.dates.length ? (exam.dates.includes(day) ? day : exam.dates.find(d => d >= S.today) || exam.dates.at(-1)) : '';
    const D = useDate(e, p, on), { date } = D, close = () => setPopup(null);
    const show = d => { SHOWN.day = d; setDay(d); setChosen([]); setFrom(''); };
    const open = id => { keep(id); setMove(null); setMany(false); SHOWN.day = ''; setDay(''); setChosen([]); setFrom(''); e.read(id); };
    const turn = v => { SHOWN.people = v; setPeople(v); setPopup(null); setMany(false); setChosen([]); };
    // What could not come back has to be seen; else the toast says it.
    const restored = r => setPopup(r && ((r.left && r.left.length) || r.parents) ? { kind: 'restored', r: { left: r.left || [], parents: r.parents } } : null);
    // After a lost answer of [자동배정] its result is read from the seats, that of 「복원하기」 from its line of the work record. Neither runs twice.
    // A move that was waiting for its target ends too: its seat may have been the one that was moved.
    const settle = useSettle(e, p, popup, setPopup, ok => { setMove(null); if (ok) { setChosen([]); setMany(false); } }, (was, body) => {
      if (was === 'auto') { setPopup({ kind: 'result' }); return true; }
      if (was !== 'log') return false;
      if (body.restored) { restored(body.restored); return true; }
      if (body.line) p.ask('/v1/data/school-exam/read', { action: 'logRead', payload: { id: exam.id, line: body.line } }).catch(() => null).then(r => { const row = r && r.status === 200 && r.body.row; if (row && row.action === 'examRestore') restored(row.info); });
      return false;
    });
    // Esc ends a move that waits for its target, and 「여러 곳 선택」; an open popup takes Esc first.
    useEffect(() => {
      if (!(move || many) || popup) return undefined;
      const esc = ev => { if (ev.key === 'Escape') { setMove(null); setMany(false); setChosen([]); } };
      document.addEventListener('keydown', esc);
      return () => document.removeEventListener('keydown', esc);
    }, [move, many, popup]);
    // The seat whose popup opens is in sight: 배정 결과 and 수동배정하기 go to seats the table has scrolled away.
    const looked = popup && popup.kind === 'seat' ? idOf(popup.seat) : '', sight = useRef(null);
    useEffect(() => { const el = looked && date && sight.current && sight.current.querySelector('[data-seat="' + looked + '"]'); if (el) el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, [looked, !!date, on]);
    if (!S.list) return html`${S.trouble === 'denied' ? html`<${Empty}>${X.error.denied}<//>` : S.trouble && !(e.lost && S.busy) ? html`<${Card}><div class="tt-rowline"><b>${S1.pageFailed}</b><span class="tt-sp"></span><${Btn} disabled=${S.busy} onClick=${() => e.read()}>${X.band.again}<//></div><//>`
      : html`<p class="tt-loading" role="status">${S1.reading}</p>`}`;
    if (people && exam) return html`<${TT.ExamPeople.page} e=${e} p=${p} day=${on} back=${() => turn(false)} />`;
    const there = date ? new Set(date.places.flatMap(q => Object.keys(q.seats).map(role => idOf({ ...q, role })))) : new Set(), kept = chosen.filter(id => there.has(id));
    const seats = kept.map(id => { const [period, row, role] = id.split('/'); return { period: Number(period), row, role: Number(role) }; });
    const pick = (s, ev) => {
      const id = idOf(s);
      if (move) { if (busy) return; if (move.day === on && move.id === id) setMove(null); else moveTo(s); return; }
      if (ev.shiftKey && from && there.has(from)) { setChosen(between(date, from, id)); return; }
      setFrom(id);
      if (many || ev.ctrlKey || ev.metaKey) { setChosen(kept.includes(id) ? kept.filter(x => x !== id) : [...kept, id]); return; }
      setChosen([]); setPopup({ kind: 'seat', seat: s });
    };
    // `quiet`: the popup that asked says what was refused.
    const act = async (action, payload, done, quiet) => {
      setBusy(true);
      const out = await e.write(action, () => ({ ...(action === 'examSet' ? {} : { day: on }), ...payload }));
      setBusy(false);
      if (out.ok) { if (out.body.date) D.put(out.body.exam.rev, out.body.date); if (done) p.say(also(typeof done === 'function' ? done(out.body) : done, out.body)); } else if (out.error !== 'lost' && !quiet) p.say(why(out.error));
      return out;
    };
    const moveTo = async to => {
      const out = await act('seatMove', { day: move.day, seat: move.seat, to: { day: on, ...to } }, null);
      if (out.ok) { setMove(null); p.say(also(out.body.swapped ? S1.done.swap : S1.done.move, out.body)); if (out.body.clash) setPopup({ kind: 'clash', clash: out.body.clash }); } else if (out.error === 'stale') setMove(null);
    };
    const several = async (action, done) => { const out = await act(action, { seats }, done); if (out.ok) { setChosen([]); setMany(false); } };
    const hand = (d, seat) => { const s = nextOf(d, seat); if (s) setPopup({ kind: 'seat', mode: 'hand', seat: s }); else { setPopup(null); p.say(S1.full); } };
    const filled = seats.map(s => (date.places.find(x => x.period === s.period && x.row === s.row) || { seats: {} }).seats[s.role]), some = seats.length ? S1.many(seats.length) + ' · ' : '';
    const two = exam && (exam.count === 2 || !!date && date.places.some(q => Object.keys(q.seats).some(r => Number(r) > 1))), stop = busy || e.lost || !date;
    // 「교사 1명」 takes every 부감독 away and 「자율학습 감독1명 배정」 those of 자율학습: that is asked first.
    const set = more => { const next = { count: exam.count, selfStudy: exam.selfStudy, ...more }, lost = more.count === 1 ? date.drop.one : more.selfStudy ? date.drop.study : 0;
      if (lost) setPopup({ kind: 'set', next, lost, study: !!more.selfStudy }); else act('examSet', next, S1.done.set); };
    const counted = [S1.today, S1.total].join(' · ') + (date && date.links.length ? ' + ' + date.links.join(', ') : '');
    const goTo = l => { SHOWN.day = l.day; setDay(l.day); setChosen([]); setFrom(idOf(l)); setPopup({ kind: 'seat', seat: { period: l.period, row: l.row, role: l.role } }); };
    const again = !!date && !!date.up, n = date ? date.changes + date.left.length : 0, at = again && date.up !== 'before' ? new Date(Date.parse(date.up) + 9 * 3600000).toISOString() : '';
    const stamp = at ? Number(at.slice(5, 7)) + '.' + Number(at.slice(8, 10)) + ' ' + at.slice(11, 16) : '';
    return html`
      <${Band} e=${e} settle=${settle} popup=${popup} failed=${S1.pageFailed} more=${D} />
      <div class="tt-stage tt-nowrapline tt-xp-head"><${Which} e=${e} open=${open} />
        <span class="tt-sp"></span>
        ${exam && on ? html`<div class="tt-xs-set" role="radiogroup" aria-label=${S1.count}><b>${S1.count}</b>${[1, 2].map(c => html`<label class="tt-radio"><input type="radio" name="tt-xs-count" disabled=${stop} checked=${exam.count === c} onChange=${() => set({ count: c })} />${S1.of(c)}</label>`)}
          <label class="tt-check tt-oneline"><input type="checkbox" disabled=${stop} checked=${!!exam.selfStudy} onChange=${ev => { const v = ev.currentTarget.checked; ev.currentTarget.checked = !!exam.selfStudy; set({ selfStudy: v }); }} />${S1.study}</label></div>` : null}</div>
      ${!S.list.length ? html`<${Empty}>${T.none}<//>` : !exam ? null : !on ? html`<${Empty}>${T.noDay}<//>` : html`
        <${Card} cls="tt-xp-main">
          <div class="tt-xp-bar tt-xs-bar">${exam.dates.length > 1 ? html`<select class="tt-select tt-xs-day" aria-label=${T.day} disabled=${busy} value=${on} onChange=${ev => show(ev.currentTarget.value)}>${exam.dates.map(d => html`<option value=${d}>${dot(d)}</option>`)}</select>` : html`<b>${dot(on)}</b>`}<span class="tt-sub tt-cut tt-xs-legend" title=${counted}>${counted}</span><span class="tt-sp"></span>
            ${move ? html`<span class="tt-chip blue tt-cut" role="status" title=${S1.moving(move.name)}>${S1.moving(move.name)}</span><${Btn} disabled=${busy} onClick=${() => setMove(null)}>${X.cancel}<//>` : html`${many ? html`<span class="tt-chip blue tt-cut" role="status">${S1.many(seats.length)}</span><${Btn} onClick=${() => { setMany(false); setChosen([]); }}>${X.cancel}<//>` : html`<${Btn} onClick=${() => turn(true)}>${X.crew.title}<//><${Btn} disabled=${stop} onClick=${() => setPopup({ kind: 'link' })}>${S1.link}<//><${Btn} disabled=${stop} onClick=${() => setPopup({ kind: 'auto' })}>${S1.auto}<//>`}
            <${More} items=${[{ text: S1.hand, off: stop, run: () => hand(date) }, { text: S1.reset, off: stop, run: () => setPopup({ kind: 'reset' }) }, { line: true }, { text: S1.choose, off: stop || many, run: () => setMany(true) },
              { text: some + S1.clear, off: stop || !filled.some(Boolean), run: () => several('seatClear', S1.done.clear) }, { text: some + S1.setNone, off: stop || !seats.length || filled.every(s => s && s.x), run: () => several('seatNone', S1.done.none) }, { text: some + S1.unlock, off: stop || !filled.some(s => s && s.lock), run: () => several('seatLock', S1.done.unlock) }, { line: true },
              { text: (date && date.lessons ? '✓ ' : '') + S1.lessons, off: stop, run: () => act('countLessons', { on: !date.lessons }, date.lessons ? S1.done.lessonsOff : S1.done.lessonsOn) }, { text: S1.result, off: stop, run: () => setPopup({ kind: 'result' }) }, { line: true },
              ...['class', 'teacher', ...(date && date.parents ? ['parent'] : [])].map(what => ({ text: X.examPrint.menu[what], off: stop, run: () => setPopup({ kind: 'print', what }) }))]} />`}</div>
          ${!date ? html`<div class="tt-xp-scroll tt-xs-scroll"><p class="tt-sub" role="status">${D.bad ? '' : S1.reading}</p></div>` : date.places.length ? html`<${Table} date=${date} day=${on} two=${two} chosen=${popup && popup.kind === 'seat' ? [idOf(popup.seat)] : kept} move=${move} pick=${pick} off=${e.lost} />` : html`<div class="tt-xp-scroll tt-xs-scroll"><p class="tt-sub">${S1.empty}</p></div>`}
          <div class="tt-xs-foot" ref=${el => { sight.current = el && el.parentNode; }}>${!date ? null : html`<${Chip} tone=${again && !n ? 'ok' : again || n ? 'warn' : ''}>${!again && !date.left.length ? S1.never : n ? S1.differs(n) : S1.uploaded(stamp)}<//>
              ${date.unfilled ? html`<${Chip} tone="warn">${S1.unfilled(date.unfilled)}<//>` : null}`}
            <span class="tt-sp"></span><${Btn} disabled=${stop || !!move} onClick=${() => setPopup({ kind: 'stats' })}>${X.examPrint.stats}<//><${Btn} disabled=${stop || !!move} onClick=${() => setPopup({ kind: 'log' })}>${S1.log}<//><${Btn} primary disabled=${stop || !!move || (again && !n && exam.dates.length === 1)} onClick=${() => setPopup({ kind: 'upload' })}>${S1.upload}<//></div>
        <//>
      `}
      ${!popup ? null : popup.kind === 'upload' ? html`<${UploadPopup} e=${e} p=${p} exam=${exam} day=${on} close=${close} settle=${settle} done=${() => { close(); p.say(S1.done.upload); e.read(); }} />`
        : popup.kind === 'auto' ? html`<${AutoPopup} e=${e} p=${p} exam=${exam} holds=${date ? date.holds : {}} today=${S.today} close=${close} settle=${settle} done=${body => setPopup({ kind: 'result', first: body })} />`
        : popup.kind === 'seat' ? (!date || !there.has(idOf(popup.seat)) ? null : html`<${SeatPopup} e=${e} p=${p} exam=${exam} date=${date} day=${on} seat=${popup.seat} mode=${popup.mode} act=${act} busy=${busy} close=${close} settle=${settle}
            go=${body => { if (popup.mode === 'hand') hand(body.date || date, popup.seat); else close(); }} move=${s => { close(); setMove({ day: on, id: idOf(popup.seat), seat: popup.seat, role: popup.seat.role, name: nameOf(s), parent: !!s.parent }); }} />`)
        : popup.kind === 'reset' ? html`<${ResetPopup} e=${e} exam=${exam} holds=${date ? date.holds : {}} day=${on} today=${S.today} act=${act} busy=${busy} close=${close} settle=${settle} />`
        : popup.kind === 'log' ? html`<${TT.ExamLog.LogPopup} e=${e} p=${p} exam=${exam} close=${close} settle=${settle} done=${r => { restored(r); p.say(X.examLog.restored); e.read(); }} />`
        : popup.kind === 'print' ? html`<${TT.ExamPrint.PrintPopup} e=${e} p=${p} exam=${exam} what=${popup.what} close=${close} />` : popup.kind === 'stats' ? html`<${TT.ExamPrint.StatsPopup} p=${p} exam=${exam} close=${close} />`
        : popup.kind === 'restored' ? html`<${TT.ExamLog.RestoredPopup} r=${popup.r} close=${close} />`
        : popup.kind === 'result' ? html`<${ResultPopup} p=${p} exam=${exam} first=${popup.first && popup.first.checks ? popup.first : null} go=${goTo} close=${close} />`
        : popup.kind === 'link' ? html`<${LinkPopup} e=${e} p=${p} exam=${exam} close=${close} settle=${settle} done=${() => { close(); p.say(S1.done.link); }} />`
        : popup.kind === 'clash' ? html`<${Popup} title=${S1.title} onClose=${close} foot=${html`<${Btn} primary data-autofocus onClick=${close}>${X.close}<//>`}><${Clash} rows=${popup.clash} /><//>`
        : html`<${Popup} title=${S1.count} busy=${busy} onClose=${close} foot=${html`<${Btn} data-autofocus disabled=${busy} onClick=${close}>${X.close}<//><${Btn} primary disabled=${busy || e.lost} onClick=${async () => { const out = await act('examSet', popup.next, S1.done.set); if (out.error !== 'lost') close(); }}>${S1.change}<//>`}>
          <p class="tt-say">${(popup.study ? S1.dropStudy : S1.dropTwo)(popup.lost)}</p><${Told} text="" e=${e} settle=${settle} /><//>`}`;
  }

  TT.ExamDuty = { seats: Seats };
})();
