/* 수업 시간표 관리, group 「시험감독」 (step 5 part 3): 「감독 명단」 of one exam, a page inside 「감독 배정」 (tt-exam-duty.js).
   - One table (ONE-GRID-01, owner 2026-12-27 「이런식으로 한페이지 안에 두개 그리드이상 나오게하지마」): the tick, 성명, 담임학급, 「과목」, 부감독만,
     누계, 감독제외; the 학부모 stand in it below the teachers, only when there are any (examrules-10, -11). Never cut into pages
     (LIST-PAGE-03); a press on a column name orders it (TABLE-SORT-01), the 학부모 stay below.
   - [감독제외] of the people that are chosen in the table (a press; Ctrl and Shift for several, or 「여러 명 선택」 of ⋮ without a keyboard) is a popup: dates, one of the four
     reasons, and the single periods as small squares (examrules-14). It belongs to its date, also when the exam has left it
     (examrules-28). 「감독제외 복사」 and 「학급담임 배제」 are in ⋮.
   Everything is saved with its press. The wire and the shared popups are tt-exam-kit.js. */
(function () {
  'use strict';
  const TT = window.TMTT = window.TMTT || {};
  const { useState, useEffect, useRef } = window.preactHooks;
  const X = TT.Text, T = X.exams, S1 = X.seats, L = X.crew, P = TT.Parts, TS = window.TMWire.sort;
  const { html, Btn, Card, More, Popup } = P;
  const { range, flat, dot, why, useLeave, useSettle, Told, also, Band, Which } = TT.ExamKit;
  const WHY = ['trip', 'leave', 'manage', 'etc'];

  // peopleRead of the exam in view, read again after each command (not while others still wait).
  function usePeople(e, p) {
    const { S } = e, exam = S.data && S.data.exam, [got, setGot] = useState({ id: '', body: null, bad: false }), turn = useRef(0), key = exam ? [exam.id, exam.rev, S.reads].join('/') : '';
    const read = async () => {
      const me = ++turn.current;
      const r = await p.ask('/v1/data/school-exam/read', { action: 'peopleRead', payload: { id: exam.id } }).catch(() => null);
      if (me !== turn.current) return;
      if (r && r.status === 200) { setGot({ id: exam.id, body: r.body, bad: false }); if (r.body.exam.rev !== exam.rev) e.read(); } else if (r && r.status === 409) e.read(); else setGot(old => ({ ...old, bad: true }));
    };
    useEffect(() => { if (key && (!e.lost || !(got.body && got.id === exam.id)) && !S.saving) read(); }, [key, e.lost, S.saving > 0]);
    useEffect(() => () => { turn.current = -1e9; }, []);
    // What was just pressed shows at once; the read after it has the last word.
    const patch = change => setGot(old => (old.body ? { ...old, body: change(old.body) } : old));
    return { body: exam && got.id === exam.id ? got.body : null, bad: got.bad, again: read, patch };
  }

  const awayText = (away, dates, key) => [...new Set([...dates, ...Object.keys(away)])].sort().flatMap(day => { const a = away[day] && away[day][key]; return a ? [Number(day.slice(5, 7)) + '.' + Number(day.slice(8)) + ' ' + [a.why ? L.why[a.why] : '', a.periods ? L.periods(a.periods) : ''].filter(Boolean).join(' ')] : []; }).join(', ');
  const COLS = { name: { type: 'text', get: r => r.name }, homeroom: { type: 'text', get: r => r.homeroom }, subject: { type: 'text', get: r => r.subjects.join(' · ') }, total: { type: 'num', get: r => r.n[1] }, away: { type: 'text', get: r => r.said }, klass: { type: 'text', get: r => r.klass } };

  /* ---------- popups ---------- */
  const Foot = ({ busy, off, close, go, text }) => html`<${Btn} disabled=${busy} onClick=${close}>${X.close}<//><${Btn} primary disabled=${busy || off} onClick=${go}>${text}<//>`;
  // One command behind a popup: `send` gives [action, payload].
  function useSend(e, p, close, taken) {
    const [busy, setBusy] = useState(false), [bad, setBad] = useState('');
    const send = async (action, payload, done) => {
      setBusy(true); setBad('');
      const out = await e.write(action, () => payload);
      setBusy(false);
      if (out.ok) { close(); p.say(also(typeof done === 'function' ? done(out.body) : done, out.body)); } else if (out.error !== 'lost') setBad(why(out.error, taken));
      return out;
    };
    return { busy, bad, setBad, send, taken };
  }
  function SubjectPopup({ e, p, row, close, settle }) {
    const all = [...new Set([...row.offers, ...row.subjects])], [on, setOn] = useState(row.subjects), Q = useSend(e, p, close), dirty = on.join() !== row.subjects.join(), [leave, question] = useLeave(dirty && !e.lost, close);
    return html`<${Popup} title=${row.name + ' · ' + L.subject} busy=${Q.busy} onClose=${leave} foot=${html`<${Foot} busy=${Q.busy} off=${e.lost || !dirty} close=${leave} text=${T.save} go=${() => Q.send('peopleSet', { people: [{ key: row.key, subjects: on }] }, L.done.subject)} />`}>
      <div class="tt-xc-box">${all.length ? all.map(s => html`<label key=${s} class="tt-check tt-oneline"><input type="checkbox" disabled=${e.lost} checked=${on.includes(s)} onChange=${() => setOn(on.includes(s) ? on.filter(x => x !== s) : all.filter(x => x === s || on.includes(x)))} /><span class="tt-cut" title=${s}>${s}</span></label>`) : html`<p class="tt-sub">${L.noSubject}</p>`}</div>
      <${Told} text=${Q.bad} e=${e} settle=${settle} taken=${Q.taken} /><//>${question}`;
  }
  function AddPopup({ e, p, others, close, settle }) {
    const [name, setName] = useState(''), [on, setOn] = useState([]), Q = useSend(e, p, close, T.error.name), names = [...(name.trim() ? [name.trim().replace(/\s+/g, ' ')] : []), ...on], [leave, question] = useLeave(names.length > 0 && !e.lost, close);
    const go = () => { if (names.length && !Q.busy && !e.lost) { if (new Set(names.map(flat)).size !== names.length) Q.setBad(T.error.name); else Q.send('peopleAdd', { names }, T.done.add); } };
    return html`<${Popup} title=${L.add} busy=${Q.busy} onClose=${leave} foot=${html`<${Foot} busy=${Q.busy} off=${e.lost || !names.length} close=${leave} text=${T.add} go=${go} />`}>
      <label class="tt-field">${L.name}<input class="tt-input" maxlength="40" data-autofocus disabled=${e.lost} value=${name} onInput=${ev => { setName(ev.currentTarget.value); Q.setBad(''); }} onKeyDown=${ev => { if (ev.key === 'Enter' && !ev.isComposing) go(); }} /></label>
      ${others.length ? html`<h5 class="tt-h4">${L.others}</h5><div class="tt-xc-box low">${others.map(s => html`<label key=${s} class="tt-check tt-oneline"><input type="checkbox" disabled=${e.lost} checked=${on.includes(s)} onChange=${() => setOn(on.includes(s) ? on.filter(x => x !== s) : [...on, s])} /><span class="tt-cut" title=${s}>${s}</span></label>`)}</div>` : null}
      <${Told} text=${Q.bad} e=${e} settle=${settle} taken=${Q.taken} /><//>${question}`;
  }

  // 학부모: 성명 and 학생학급, typed, pasted from two columns, or the classes one after the other. Saved as one list.
  // '1-2', '1학년 2반', '1 2' and '102' are the same class; null: it cannot be read.
  const klassOf = text => { const s = String(text || '').trim(); if (!s) return ''; const m = /^(\d{1,2})\s*(?:-|학년|\/|\.|\s)\s*(\d{1,2})\s*반?$/.exec(s) || /^(\d)(\d\d)$/.exec(s); return m && Number(m[1]) && Number(m[2]) ? Number(m[1]) + '-' + Number(m[2]) : null; };
  function PastePopup({ add, close }) {
    const [text, setText] = useState(''), [leave, question] = useLeave(!!text.trim(), close);
    const lines = text.split(/\r?\n/).filter(l => l.trim()).map(l => { const cut = l.includes('\t') ? l.split('\t') : (/^(.*?)[\s,]+(\d.*)$/.exec(l.trim()) || [0, l.trim(), '']).slice(1), klass = klassOf(cut[1]); return { name: cut[0].trim().replace(/\s+/g, ' ').slice(0, 40), klass }; });
    const good = lines.filter(l => l.name && l.klass !== null), lost = lines.length - good.length;
    return html`<${Popup} title=${L.paste} onClose=${leave} foot=${html`<${Btn} onClick=${leave}>${X.close}<//><${Btn} primary disabled=${!good.length} onClick=${() => { add(good); close(); }}>${T.add}<//>`}>
      <label class="tt-field">${L.name + ' · ' + L.child}<textarea class="tt-input tt-xc-paste" data-autofocus value=${text} onInput=${ev => setText(ev.currentTarget.value)}></textarea></label>
      <div class="tt-xp-told" role="status">${lost ? html`<span class="tt-warnl">${L.unread(lost)}</span>` : good.length ? html`<span class="tt-sub">${L.read(good.length)}</span>` : null}</div><//>${question}`;
  }
  function FillPopup({ classes, fill, close }) {
    const [a, setA] = useState(classes[0] || ''), [b, setB] = useState(classes.at(-1) || ''), i = classes.indexOf(a), j = classes.indexOf(b);
    const pick = (label, v, set, first) => html`<label class="tt-field">${label}<select class="tt-select" data-autofocus=${first ? true : null} value=${v} onChange=${ev => set(ev.currentTarget.value)}>${classes.map(c => html`<option value=${c}>${c}</option>`)}</select></label>`;
    return html`<${Popup} title=${L.fill} onClose=${close} foot=${html`<${Btn} onClick=${close}>${X.close}<//><${Btn} primary disabled=${i < 0 || j < i} onClick=${() => { fill(classes.slice(i, j + 1)); close(); }}>${L.fillGo}<//>`}>
      <div class="tt-xp-clock">${pick(L.first, a, setA, true)}${pick(L.last, b, setB)}</div><//>`;
  }
  // The list another window saved meanwhile (`now`; `was`: the one this popup knew) and what is typed here, as one: a line nobody touched here
  // is as it is now, a new one comes, one that was deleted there goes unless it was changed here.
  function mergeRows(rows, was, now) {
    const old = new Map(was.map(r => [r.id, r])), there = new Map(now.map(r => [r.id, r])), like = r => flat(r.name) + '/' + (klassOf(r.klass) ?? r.klass), untouched = r => old.has(r.id) && old.get(r.id).name === r.name && old.get(r.id).klass === r.klass;
    const kept = rows.flatMap(r => (!r.id ? [r] : untouched(r) ? (there.has(r.id) ? [there.get(r.id)] : []) : [there.has(r.id) ? r : { ...r, id: undefined, tmp: 'x' + r.id }]));
    const fresh = now.filter(r => !old.has(r.id)), mine = new Map(kept.filter(r => !r.id && r.name.trim()).map(r => [like(r), r]));
    return [...kept.map(r => { const same = !r.id && fresh.find(x => mine.get(like(x)) === r); return same || r; }), ...fresh.filter(r => !mine.has(like(r)))];
  }
  function ParentsPopup({ e, p, parents, fresh, classes, close, settle }) {
    const start = parents.map(r => ({ id: r.key, name: r.name, klass: r.klass })), seq = useRef(0), blank = () => ({ tmp: ++seq.current, name: '', klass: '' });
    const [rows, setRows] = useState(() => (start.length ? start : [blank()])), [on, setOn] = useState([]), [sub, setSub] = useState(''), [here, setHere] = useState(''), known = useRef(start), Q = useSend(e, p, close, L.twice), idOf = r => r.id || 'n' + r.tmp;
    useEffect(() => { const was = known.current; if (JSON.stringify(was) !== JSON.stringify(start)) { known.current = start; setRows(old => mergeRows(old, was, start)); } }, [parents]);
    const real = rows.filter(r => r.name.trim() || r.klass.trim()), dirty = JSON.stringify(real.map(r => [r.id, r.name, r.klass])) !== JSON.stringify(start.map(r => [r.id, r.name, r.klass])), [leave, question] = useLeave(dirty && !e.lost, close);
    const wrong = r => { const k = klassOf(r.klass); return k === null || (k && classes.length && !classes.includes(k)); }, bad = real.some(r => !r.name.trim()) || real.some(wrong), shown = r => idOf(r) !== here && wrong(r);
    const put = (r, change) => { setRows(rows.map(x => (x === r ? { ...x, ...change } : x))); Q.setBad(''); }, flip = id => setOn(on.includes(id) ? on.filter(x => x !== id) : [...on, id]);
    const fill = list => { let n = 0; setRows(rows.map(r => ((on.length ? on.includes(idOf(r)) : r.name.trim()) && n < list.length ? { ...r, klass: list[n++] } : r))); };
    const off = Q.busy || e.lost;
    return html`<${Popup} title=${L.parents} busy=${Q.busy} size="mid" onClose=${leave} foot=${html`<${Foot} busy=${Q.busy} off=${e.lost || !fresh || !dirty || bad} close=${leave} text=${T.save}
        go=${() => Q.send('parentsPut', { rows: real.map(r => ({ ...(r.id ? { id: r.id } : {}), name: r.name.trim(), klass: klassOf(r.klass) })) }, L.done.parents)} />`}>
      <div class="tt-xc-bar"><${Btn} disabled=${off} onClick=${() => setRows([...rows, blank()])}>${T.add}<//><${Btn} disabled=${off} onClick=${() => setSub('paste')}>${L.paste}<//><${Btn} disabled=${off || !real.length || !classes.length} onClick=${() => setSub('fill')}>${L.fill}<//>
        <span class="tt-sp"></span><${Btn} disabled=${off || !on.length} onClick=${() => { setRows(rows.filter(r => !on.includes(idOf(r)))); setOn([]); }}>${T.del}<//></div>
      <div class="tt-tl tt-xp-list tt-xc-parents"><table class="wk-table" aria-label=${L.parents}><thead><tr><th class="tt-xp-t"><label class="tt-hit"><input type="checkbox" aria-label=${L.all} disabled=${off || !rows.length} checked=${rows.length > 0 && on.length === rows.length} onChange=${ev => setOn(ev.currentTarget.checked ? rows.map(idOf) : [])} /></label></th><th>${L.name}</th><th class="tt-xc-k">${L.child}</th></tr></thead>
        <tbody>${rows.map(r => html`<tr key=${idOf(r)}><td class="tt-xp-t"><label class="tt-hit"><input type="checkbox" aria-label=${r.name || L.name} disabled=${off} checked=${on.includes(idOf(r))} onChange=${() => flip(idOf(r))} /></label></td>
          <td><input class="tt-input" maxlength="40" aria-label=${L.name} disabled=${off} value=${r.name} onInput=${ev => put(r, { name: ev.currentTarget.value })} /></td>
          <td><input class=${'tt-input' + (shown(r) ? ' tt-xc-bad' : '')} maxlength="12" aria-label=${L.child} aria-invalid=${shown(r) ? 'true' : null} title=${shown(r) ? L.badClass : null} disabled=${off} value=${r.klass} onFocus=${() => setHere(idOf(r))} onBlur=${() => setHere('')} onInput=${ev => put(r, { klass: ev.currentTarget.value })} /></td></tr>`)}
          ${rows.length ? null : html`<tr><td colspan="3" class="tt-sub">${X.none}</td></tr>`}</tbody></table></div>
      <${Told} text=${Q.bad || (real.some(shown) ? L.badClass : '')} e=${e} settle=${settle} taken=${Q.taken} />
      ${sub === 'paste' ? html`<${PastePopup} add=${list => setRows([...real, ...list.map(l => ({ ...blank(), ...l }))])} close=${() => setSub('')} />` : sub === 'fill' ? html`<${FillPopup} classes=${classes} fill=${fill} close=${() => setSub('')} />` : null}<//>${question}`;
  }
  // 감독제외 복사: what the chosen people (nobody chosen: everybody) have on one date, to others.
  function CopyPopup({ e, p, away, dates, chosen, name, close, settle }) {
    const has = Object.keys(away).filter(d => !chosen.length || chosen.some(k => away[d][k])).sort(), [from, setFrom] = useState(has[0] || ''), [to, setTo] = useState([]), Q = useSend(e, p, close), list = dates.filter(d => d !== from), on = to.filter(d => list.includes(d));
    return html`<${Popup} title=${L.copy} busy=${Q.busy} onClose=${close} foot=${html`<${Foot} busy=${Q.busy} off=${e.lost || !from || !on.length} close=${close} text=${L.doCopy} go=${() => Q.send('awayCopy', { from, to: on, ...(chosen.length ? { people: chosen } : {}) }, L.done.copy)} />`}>
      ${has.length ? html`<p class="tt-say">${chosen.length ? name : L.all}</p><label class="tt-field">${L.from}<select class="tt-select" data-autofocus value=${from} disabled=${e.lost} onChange=${ev => setFrom(ev.currentTarget.value)}>${has.map(d => html`<option value=${d}>${dot(d) + (dates.includes(d) ? '' : ' · ' + S1.state.left)}</option>`)}</select></label>
        <h5 class="tt-h4">${L.to}</h5><div class="tt-xc-box low">${list.map(d => html`<label key=${d} class="tt-check tt-oneline"><input type="checkbox" disabled=${e.lost} checked=${on.includes(d)} onChange=${() => setTo(on.includes(d) ? on.filter(x => x !== d) : [...on, d])} />${dot(d)}</label>`)}</div>` : html`<p class="tt-say">${L.noCopy}</p>`}
      <${Told} text=${Q.bad} e=${e} settle=${settle} taken=${Q.taken} /><//>`;
  }
  // 「학급담임 배제」: every homeroom teacher of a grade out of some periods of a date.
  function HomeroomPopup({ e, p, dates, day, grades, periods, choose, close, settle }) {
    const [at, setAt] = useState(day), [grade, setGrade] = useState(1), [on, setOn] = useState([]), Q = useSend(e, p, close);
    const go = async () => { const out = await Q.send('homeroomOut', { day: at, grade, periods: on }, b => L.done.homeroom((b.people || []).length)); if (out.ok && out.body.people) choose(out.body.people, at); };
    return html`<${Popup} title=${L.homerooms} busy=${Q.busy} onClose=${close} foot=${html`<${Foot} busy=${Q.busy} off=${e.lost || !on.length} close=${close} text=${L.outGo} go=${go} />`}>
      <div class="tt-xp-clock"><label class="tt-field">${T.day}<select class="tt-select" data-autofocus disabled=${e.lost} value=${at} onChange=${ev => setAt(ev.currentTarget.value)}>${dates.map(d => html`<option value=${d}>${dot(d)}</option>`)}</select></label>
        <label class="tt-field">${L.homeroom}<select class="tt-select" disabled=${e.lost} value=${grade} onChange=${ev => { setGrade(Number(ev.currentTarget.value)); Q.setBad(''); }}>${range(grades).map(g => html`<option value=${g}>${T.grade(g)}</option>`)}</select></label></div>
      <h5 class="tt-h4">${L.period}</h5><div class="tt-xc-ps big" role="group" aria-label=${L.period}>${periods.map(n => html`<button type="button" key=${n} class=${on.includes(n) ? 'on' : ''} aria-pressed=${on.includes(n) ? 'true' : 'false'} disabled=${e.lost} onClick=${() => setOn(on.includes(n) ? on.filter(x => x !== n) : [...on, n].sort())}>${n}</button>`)}</div>
      <${Told} text=${Q.bad} e=${e} settle=${settle} taken=${Q.taken} /><//>`;
  }

  // 감독제외 of the chosen people, date by date; a date the exam has left stays while something stands there. Every press is saved.
  function AwayPopup({ e, act, flip, away, dates, keys, title, periods, days, setDays, close, settle }) {
    const gone = Object.keys(away).filter(d => !dates.includes(d) && keys.some(k => away[d][k])).sort(), dayRows = [...dates, ...gone].sort(), ticked = days.filter(d => dayRows.includes(d)), inExam = ticked.filter(d => dates.includes(d)), off = e.lost || !keys.length;
    const one = (d, k) => (away[d] && away[d][k]) || {}, reason = d => { const list = [...new Set(keys.map(k => one(d, k).why || ''))]; return list.length === 1 ? (list[0] ? L.why[list[0]] : '') : list.length ? '…' : ''; }, out = (d, n) => keys.length > 0 && keys.every(k => (one(d, k).periods || []).includes(n));
    return html`<${Popup} title=${L.away} onClose=${close} foot=${html`<${Btn} primary onClick=${close}>${X.close}<//>`}>
      <p class="tt-say"><b class="tt-cut" title=${title}>${title}</b></p>
      <div class="tt-tl tt-xc-days"><table class="wk-table" aria-label=${L.away}><tbody>${dayRows.map(d => html`<tr key=${d} title=${dates.includes(d) ? null : S1.state.left}><td class="tt-xc-d"><label class="tt-check tt-oneline"><input type="checkbox" disabled=${off} checked=${ticked.includes(d)} onChange=${() => setDays(ticked.includes(d) ? ticked.filter(x => x !== d) : [...ticked, d])} />${dot(d)}</label></td><td class="tt-xc-w">${reason(d)}</td>
        <td><div class="tt-xc-ps" role="group" aria-label=${dot(d) + ' ' + L.period}>${periods.map(n => html`<button type="button" key=${n} class=${out(d, n) ? 'on' : ''} aria-pressed=${out(d, n) ? 'true' : 'false'} title=${L.period + ' ' + X.period(n)} aria-label=${X.period(n)} disabled=${off || !dates.includes(d)} onClick=${() => flip(d, n, !out(d, n))}>${n}</button>`)}</div></td></tr>`)}</tbody></table></div>
      <h5 class="tt-h4">${L.set}</h5>
      <div class="tt-xc-why">${WHY.map(w => html`<${Btn} disabled=${off || !inExam.length} onClick=${() => act('awaySet', { op: 'set', days: inExam, people: keys, why: w }, L.done.set)}>${L.why[w]}<//>`)}<${Btn} disabled=${off || !ticked.some(d => keys.some(k => away[d] && away[d][k]))} onClick=${() => act('awaySet', { op: 'clear', days: ticked.filter(d => dates.includes(d) || away[d]), people: keys }, L.done.clear)}>${L.clear}<//></div>
      <${Told} text="" e=${e} settle=${settle} /><//>`;
  }

  /* ---------- the page ---------- */
  function People({ e, p, day, back }) {
    const { S } = e, exam = S.data.exam, D = usePeople(e, p), { body } = D, [popup, setPopup] = useState(null), [chosen, setChosen] = useState([]), [from, setFrom] = useState(''), [order, setOrder] = useState(null), [days, setDays] = useState(day ? [day] : []), [many, setMany] = useState(false);
    useEffect(() => { if (!many || popup) return undefined; const esc = ev => { if (ev.key === 'Escape') { setMany(false); setChosen([]); } }; document.addEventListener('keydown', esc); return () => document.removeEventListener('keydown', esc); }, [many, popup]);
    const close = () => setPopup(null), settle = useSettle(e, p, popup, setPopup);
    const head = html`<${Band} e=${e} settle=${settle} popup=${popup} failed=${L.failed} more=${body ? D : null} /><div class="tt-stage tt-nowrapline tt-xp-head"><${Btn} ground onClick=${back}>‹ ${S1.title}<//><${Which} e=${{ ...e, S: { ...S, list: S.list.filter(r => r.id === exam.id) } }} open=${() => {}} /></div>`;
    if (!body) return html`${head}<${Card}>${D.bad ? html`<div class="tt-rowline"><b>${L.failed}</b><span class="tt-sp"></span><${Btn} onClick=${D.again}>${X.band.again}<//></div>` : html`<p class="tt-sub" role="status">${L.reading}</p>`}<//>`;
    const { away } = body, dates = exam.dates, said = r => ({ ...r, said: r.leave ? L.leave : awayText(away, dates, r.key) });
    const rows = TS.rows(body.rows.map(said), COLS, order), parents = body.parents.map(said), all = [...rows, ...parents], picked = all.filter(r => chosen.includes(r.key)), keys = picked.map(r => r.key), off = e.lost;
    const classes = [...new Set(Object.values(S.data.terms).flatMap(t => Object.entries(t.classes).flatMap(([g, list]) => list.map(n => g + '-' + n))))].sort((a, b) => { const [x, y] = [a.split('-').map(Number), b.split('-').map(Number)]; return x[0] - y[0] || x[1] - y[1]; });
    const used = [...new Set(Object.values(exam.cells).flatMap(d => Object.keys(d).map(k => Number(k.split('-')[1]))))].sort((a, b) => a - b), periods = used.length ? used : range(7);
    const pick = (key, ev) => {
      if (ev.shiftKey && from && all.some(r => r.key === from)) { const [a, b] = [from, key].map(k => all.findIndex(r => r.key === k)).sort((x, y) => x - y); setChosen(all.slice(a, b + 1).map(r => r.key)); return; }
      setFrom(key); setChosen(many || ev.ctrlKey || ev.metaKey ? (keys.includes(key) ? keys.filter(k => k !== key) : [...keys, key]) : keys.length === 1 && keys[0] === key ? [] : [key]);
    };
    const act = async (action, payload, done) => { const out = await e.write(action, () => payload); if (out.ok) { if (done) p.say(also(done, out.body)); } else if (out.error !== 'lost') { p.say(why(out.error)); D.again(); } return out; };
    // 제외교시 of the chosen people: it shows at once, so the next press is the other way round.
    const flipPeriod = (d, n, out) => {
      D.patch(b => { const day = { ...b.away[d] };
        for (const k of keys) { const { periods, ...rest } = day[k] || {}, list = (periods || []).filter(x => x !== n).concat(out ? [n] : []).sort((x, y) => x - y), one = { ...rest, ...(list.length ? { periods: list } : {}) }; if (Object.keys(one).length) day[k] = one; else delete day[k]; }
        return { ...b, away: { ...b.away, [d]: day } }; });
      act('awaySet', { op: 'period', days: [d], people: keys, period: n, out }, L.done.period);
    };
    const set = (r, change) => { D.patch(b => ({ ...b, rows: b.rows.map(x => (x.key === r.key ? { ...x, ...change } : x)) })); act('peopleSet', { people: [{ key: r.key, ...change }] }); };
    const line = r => html`<tr key=${r.key} class=${keys.includes(r.key) ? 'sel can' : 'can'} onClick=${ev => { if (!ev.target.closest('input,button,label')) pick(r.key, ev); }}>
      <td class="tt-xc-c"><label class="tt-hit"><input type="checkbox" aria-label=${L.on + ' ' + r.name} disabled=${off || r.leave} checked=${r.on} onChange=${() => set(r, { on: !r.on })} /></label></td>
      <td><button type="button" class="tt-xc-name" aria-pressed=${keys.includes(r.key) ? 'true' : 'false'} title=${r.name} onClick=${ev => pick(r.key, ev)}>${r.name}</button></td><td>${r.homeroom}</td>
      <td>${r.kind === 'teacher' ? html`<button type="button" class=${'tt-link tt-xc-sub' + (r.subjects.length ? '' : ' none')} title=${r.subjects.join(' · ') || L.subject} aria-label=${[r.name, L.subject, ...r.subjects].join(' ')} disabled=${off} onClick=${() => setPopup({ kind: 'subject', row: r })}>${r.subjects.join(' · ') || '–'}</button>` : ''}</td>
      <td class="tt-xc-c"><label class="tt-hit"><input type="checkbox" aria-label=${L.sub + ' ' + r.name} disabled=${off || r.leave} checked=${r.sub} onChange=${() => set(r, { sub: !r.sub })} /></label></td><td class="n">${r.n[1]}</td><td title=${r.said}>${r.said}</td></tr>`;
    const Head = (k, label, cls) => html`<${TS.Head} sort=${order} k=${k} label=${label} cols=${COLS} set=${setOrder} cls=${cls} />`;
    const guests = picked.length > 0 && picked.every(r => r.kind === 'guest'), title = !picked.length ? L.away : picked.length === 1 ? picked[0].name : L.many(picked.length);
    const box = { e, p, close, settle }, first = days.find(d => dates.includes(d)) || dates[0];
    return html`${head}
      <${Card} cls="tt-xp-main" title=${L.title} right=${html`<span class="tt-xc-tools">${many ? html`<span class="tt-chip blue tt-cut" role="status">${L.many(keys.length)}</span><${Btn} onClick=${() => { setMany(false); setChosen([]); }}>${X.cancel}<//>` : html`<${Btn} disabled=${off} onClick=${() => setPopup({ kind: 'add' })}>${L.add}<//>`}<${Btn} disabled=${off || !guests} onClick=${() => act('peopleDrop', { ids: keys }, T.done.del)}>${T.del}<//>${many ? null : html`<${Btn} disabled=${off} onClick=${() => setPopup({ kind: 'parents' })}>${L.parents}<//>`}<${Btn} disabled=${off || !keys.length || !dates.length} onClick=${() => setPopup({ kind: 'away' })}>${L.away}<//>
          <${More} items=${[{ text: L.choose, off: off || many, run: () => setMany(true) }, { line: true }, { text: L.copy, off: off || !dates.length, run: () => setPopup({ kind: 'copy' }) }, { text: L.homerooms, off: off || !dates.length, run: () => setPopup({ kind: 'homerooms' }) }]} /></span>`}>
        <div class="tt-tl tt-xc-list"><table class="wk-table" aria-label=${L.title}><thead><tr><th class="tt-xc-c tt-xc-t">${L.on}</th>${Head('name', L.name, 'tt-xc-n')}${Head('homeroom', L.homeroom, 'tt-xc-h')}${Head('subject', L.subject, 'tt-xc-j')}<th class="tt-xc-c tt-xc-s">${L.sub}</th>${Head('total', S1.total, 'n tt-xc-u')}${Head('away', L.away)}</tr></thead><tbody>${rows.map(line)}
          ${parents.length ? html`<tr key="parents" class="tt-xc-part"><th></th><th scope="rowgroup">${L.parents}</th><th>${L.child}</th><th colspan="4"></th></tr>` : null}
          ${parents.map(r => html`<tr key=${r.key} class=${keys.includes(r.key) ? 'sel can' : 'can'} onClick=${ev => { if (!ev.target.closest('button')) pick(r.key, ev); }}><td></td><td><button type="button" class="tt-xc-name" aria-pressed=${keys.includes(r.key) ? 'true' : 'false'} title=${r.name} onClick=${ev => pick(r.key, ev)}>${r.name}</button></td><td>${r.klass}</td><td></td><td></td><td class="n">${r.n[1]}</td><td title=${r.said}>${r.said}</td></tr>`)}</tbody></table></div>
      <//>
      ${!popup ? null : popup.kind === 'subject' ? html`<${SubjectPopup} ...${box} row=${popup.row} />` : popup.kind === 'add' ? html`<${AddPopup} ...${box} others=${body.others} />`
        : popup.kind === 'parents' ? html`<${ParentsPopup} ...${box} parents=${body.parents} fresh=${body.exam.rev >= exam.rev} classes=${classes} />` : popup.kind === 'away' ? html`<${AwayPopup} e=${e} act=${act} flip=${flipPeriod} away=${away} dates=${dates} keys=${keys} title=${title} periods=${periods} days=${days} setDays=${setDays} close=${close} settle=${settle} />`
        : popup.kind === 'copy' ? html`<${CopyPopup} ...${box} away=${away} dates=${dates} chosen=${keys} name=${title} />`
        : html`<${HomeroomPopup} ...${box} dates=${dates} day=${first} grades=${S.data.grades} periods=${periods} choose=${(list, d) => { setChosen(list); setDays([d]); }} />`}`;
  }

  TT.ExamPeople = { page: People };
})();
