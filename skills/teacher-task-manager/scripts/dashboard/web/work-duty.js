/* 학교 업무 › 급식 지도 · 아침맞이 and the duties a school added (work.js pages; duty-01, 02, 03, 09, 10, 12, 24, 28; picture
   docs/design/merged-parts/duty-screens/meal-duty.png): one page for every kind, for its person in charge.
   Every change is saved and shown at once: no [저장], no [업로드], no question before it. One dark-blue button: [자동 배정].

   Server: src/work/duty.js. Reads dutyRead { kind, month }, dutyFree { kind, day }, dutyStats { kind, year }; writes dutySet, dutyOrder,
   dutyDay, dutyAuto with the `rev` of the copy on screen. Another person's change in between is 409: the page reads again and says so.
   C7: one press is one request id; a write without an answer is never sent again, the month is read again. Presses wait for each
   other, so a change always goes out with the `rev` of the answer before it. A name with a lesson at that time has 「겹침 · 수업」; why somebody
   else cannot is never said. The order is kept as it is (TABLE-SORT-01: a list addressed by position). */
(function () {
  'use strict';
  const { h } = window.preact;
  const { useState, useEffect, useRef } = window.preactHooks;
  const P = window.TMTT.Parts, C = window.TMTT.Core, W = window.TMWire;
  const { html, Btn, Chip, Popup, More } = P;
  const { ask, send, lost, Select, useRead, useFrame, saveTable } = window.TMWork;
  const KINDS = { meal: '급식 지도', greet: '아침맞이', study: '아침 자습 지도', traffic: '교통 안전 지도', lunch: '점심시간 지도', patrol: '교내 순회·생활지도', clean: '청소 지도',
    recycle: '분리수거 지도', leaving: '하교 지도', outside: '교외 생활지도', night: '야간자율학습 감독', dorm: '기숙사 사감' };
  const T = {
    who: (me, title) => me + ' · ' + title + ' 담당자', time: '시각', from: '시작 시각', to: '끝 시각', place: '장소', perDay: '하루 인원', n: n => n + '명', each: '요일마다', eachMore: '요일마다 다르게', cancel: '취소', ok: '확인',
    stats: '통계', excel: '엑셀', auto: '자동 배정', order: '차례', pick: '선생님 고르기', find: '이름 찾기', prev: '이전 달', next: '다음 달', month: m => m.slice(0, 4) + '년 ' + Number(m.slice(5)) + '월',
    up: '위로', down: '아래로', take: '빼기', busy: '겹침 · 수업', close: '닫기', teacher: '선생님', date: '날짜', total: '계', here: '이 날짜', free: '맡을 수 있는 선생님', others: '그 밖의 선생님', unknown: '선생님',
    noTimetable: '업로드된 시간표가 없어 수업과 겹치는지 확인하지 못했어요.', times: n => n + '번', gone: '명단에 없음', swap: name => name + ' 대신', drop: name => name + ' 빼기', nobody: '아직 없음', none: '없음',
    badTime: '시각을 확인해 주세요.', needTime: '시각을 먼저 적어 주세요.', needOrder: '차례에 넣을 선생님을 먼저 골라 주세요.', 
    failed: '읽지 못했어요.', stale: '다른 곳에서 바뀐 내용이 있어 다시 읽었어요.', lost: '저장됐는지 확인하지 못했어요. 지금 저장된 내용을 다시 읽었어요.', refused: '저장하지 못했어요.', denied: '이 업무의 담당자가 아니에요.',
    noCalendar: '학사일정을 읽지 못해 쉬는 날을 확인하지 못했어요.', autoCalendar: '학사일정을 읽지 못해 배정하지 않았어요.', reading: '읽는 중…',
    filled: n => (n ? n + '일을 채웠어요.' : '채운 날짜가 없어요.'), short: '인원을 다 채우지 못한 날짜', shortRow: r => C.mdw(r.day) + ' ' + r.need + '명 가운데 ' + r.got + '명', moved: '다른 날짜로 옮긴 선생님',
    movedRow: r => r.name + ' ' + C.mdw(r.from) + ' → ' + (r.to ? C.mdw(r.to) : '이번 달에 없음'), unchecked: '수업과 겹치는지 확인하지 못한 날짜',
  };
  const WEEKDAYS = ['월', '화', '수', '목', '금'];
  const addMonth = (m, n) => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5)) - 1 + n, 1)).toISOString().slice(0, 7);
  const yearOf = m => Number(m.slice(0, 4)) - (m.slice(5) < '03' ? 1 : 0);
  // '1250', '12:50', '8:20' as HH:MM; '' for nothing, null for no time.
  const clockText = text => { const s = String(text).trim(); if (!s) return ''; const m = /^(\d{1,2})\s*[:.]?\s*(\d{2})$/.exec(s); return m && Number(m[1]) < 24 && Number(m[2]) < 60 ? m[1].padStart(2, '0') + ':' + m[2] : null; };
  const nameLine = people => people.map(x => x.name).join(', ');

  // 시각 and 장소: typed values go out when the field is left (or Enter). A pair that is no time, or only half of one, goes back to
  // what is saved. `typed` holds the fields the teacher has changed until what was typed in them is saved: the answer of one save
  // never writes over what is being typed in another field. The other fields show the saved value.
  function TimePlace({ value, save, say, label, place }) {
    const [typed, setTyped] = useState({}), box = useRef(null), now = key => typed[key] ?? value[key] ?? '';
    const drop = (keys, sent) => setTyped(t => { const next = { ...t }; for (const k of keys) if (!sent || next[k] === sent[k]) delete next[k]; return next; });
    // What was sent stays on the screen until the answer; then the saved value is shown, unless something else was typed meanwhile.
    const put = async sent => { setTyped(t => ({ ...t, ...sent })); await save(sent); drop(Object.keys(sent), sent); };
    const enter = e => {
      if (e.key !== 'Enter') return;
      const other = box.current && box.current.contains(e.target) && [...box.current.querySelectorAll('input')].find(x => x !== e.target);
      if (other && e.target.value.trim() && !other.value.trim()) other.focus(); else e.target.blur();   // on to the half that is still empty
    };
    const leave = e => {
      if (box.current && box.current.contains(e.relatedTarget)) return;         // on to the other half of the pair
      if (typed.start === undefined && typed.end === undefined) return;
      const start = clockText(now('start')), end = clockText(now('end'));
      if (start === value.start && end === value.end) { drop(['start', 'end']); return; }
      if (start === null || end === null || !start !== !end || (start && start >= end)) { say(T.badTime); drop(['start', 'end']); return; }
      put({ start, end });
    };
    const leavePlace = () => {
      if (typed.place === undefined) return;
      const text = typed.place.trim();
      if (text === value.place) drop(['place']); else put({ place: text });
    };
    const type = key => e => { const text = e.target.value; setTyped(t => ({ ...t, [key]: text })); };
    const field = (key, name) => html`<input class="tt-input wk-clock" inputmode="numeric" maxlength="5" aria-label=${label + name} value=${now(key)} onInput=${type(key)} onKeyDown=${enter} onBlur=${leave} />`;
    return html`<span class="wk-lab">${T.time}</span><span class="wk-pair" ref=${box}>${field('start', T.from)}<i>~</i>${field('end', T.to)}</span>
      <span class="wk-lab">${T.place}</span><input class="tt-input wk-place" maxlength="30" aria-label=${label + T.place} value=${now('place')} ref=${place} onInput=${type('place')} onKeyDown=${enter} onBlur=${leavePlace} />`;
  }

  // 하루 인원: one number for the five days, or 「요일마다」, whose numbers are in a popup, so the bar stays one line. The entry of the
  // popup stands beside the 「요일마다」 that is chosen: a <select> tells nothing when its chosen entry is pressed again.
  function PerDay({ per, same, counts, each, all }) {
    const box = useRef(null), now = same ? String(per[0]) : 'now';
    return html`<select class="tt-select tt-short" aria-label=${T.perDay} ref=${box} value=${now} onChange=${e => {
      const v = e.target.value;
      if (v === 'each') { box.current.value = now; each(); } else if (v !== now) all(Number(v));
    }}>${[...counts, ...(same ? [] : [['now', T.each]]), ['each', T.eachMore]].map(([v, text]) => html`<option key=${v} value=${v} selected=${String(v) === now}>${text}</option>`)}</select>`;
  }
  function EachPop({ per, counts, save, close }) {
    const [list, setList] = useState(per);
    return html`<${Popup} title=${T.eachMore} onClose=${close} foot=${html`<${Btn} onClick=${close}>${T.cancel}<//><${Btn} primary onClick=${() => save(list)}>${T.ok}<//>`}>
      <div class="wk-each">${WEEKDAYS.map((w, i) => html`<label key=${w}><span class="wk-lab">${w}</span><${Select} label=${w + ' ' + T.perDay} value=${list[i]} options=${counts} set=${v => setList(list.map((n, k) => (k === i ? Number(v) : n)))} /></label>`)}</div><//>`;
  }

  /* ---------- the popups ---------- */
  function OrderPop({ p, order, save, busy, close }) {
    const [got, setGot] = useState(null), [find, setFind] = useState('');
    useEffect(() => { let live = true; ask(p.opts, 'people').then(r => { if (live) setGot(r && r.status === 200 && Array.isArray(r.body.people) ? r.body.people : false); }); return () => { live = false; }; }, []);
    const ids = order.filter(x => !x.gone).map(x => x.who), shown = (got || []).filter(x => !find.trim() || x.name.includes(find.trim()));
    // A tick puts the person at the end of the order; taking it off leaves the order of the others.
    const flip = who => save(ids.includes(who) ? ids.filter(x => x !== who) : [...ids, who]);
    return html`<${Popup} title=${T.pick} onClose=${close} foot=${html`<${Btn} primary onClick=${close}>${T.close}<//>`}>
      <div class="wk-bar"><input class="tt-input wk-find" type="search" data-autofocus aria-label=${T.find} placeholder=${T.find} value=${find} onInput=${e => setFind(e.target.value)} /><span class="tt-sp"></span><span class="tt-sub">${T.n(ids.length)}</span></div>
      <div class="wk-pickbox">${got === null ? html`<p class="wk-empty">${T.reading}</p>` : got === false ? html`<p class="wk-empty">${T.failed}</p>`
        : shown.map(x => html`<label class="wk-tick" key=${x.who}><input type="checkbox" checked=${ids.includes(x.who)} disabled=${busy} onChange=${() => flip(x.who)} /><span class="wk-cut" title=${x.name}>${x.name}</span>${x.dept ? html`<small class="wk-cut">${x.dept}</small>` : null}</label>`)}</div><//>`;
  }

  // One date: its names with ✕, its own time and place, and who could take it. A name that is pressed is the one the next
  // press replaces; without one the press adds.
  function DayPop({ p, kind, data, day, first, write, busy, close }) {
    const d = data.days.find(x => x.day === day) || { people: [] }, ids = d.people.map(x => x.who);
    const [swap, setSwap] = useState(first || ''), [got, setGot] = useState(null), [find, setFind] = useState('');
    const usual = { start: d.start ?? data.start, end: d.end ?? data.end, place: d.place ?? data.place };
    useEffect(() => { let live = true; ask(p.opts, 'dutyFree', { kind, day }).then(r => { if (live) setGot(r && r.status === 200 && Array.isArray(r.body.people) ? r.body.people : false); }); return () => { live = false; }; }, [data.rev]);
    const at = ids.includes(swap) ? swap : '';
    const put = people => { setSwap(''); write('dutyDay', { day, people }); };
    const take = who => put(at ? ids.map(x => (x === at ? who : x)) : [...ids, who]);
    const rest = (got || []).filter(x => !ids.includes(x.who) && (!find.trim() || x.name.includes(find.trim())));
    const can = rest.filter(x => x.free !== false), cannot = rest.filter(x => x.free === false), blind = !!got && got.some(x => x.free === null);
    const row = x => html`<button type="button" key=${x.who} class=${'wk-person' + (x.free === false ? ' cant' : '')} disabled=${busy} onClick=${() => take(x.who)}><span class="wk-cut" title=${x.name}>${x.name}</span>${x.why === 'lesson' ? html`<${Chip} tone="warn">${T.busy}<//>` : null}<span class="tt-sp"></span><small>${T.times(x.count)}</small></button>`;
    return html`<${Popup} title=${C.mdw(day)} onClose=${close} foot=${html`<${Btn} primary data-autofocus onClick=${close}>${T.close}<//>`}>
      <div class="wk-bar wk-daybar"><${TimePlace} value=${usual} say=${p.say} label=${C.mdw(day) + ' '} save=${v => write('dutyDay', { day, ...v })} /></div>
      <div class="wk-here" role="group" aria-label=${T.here}>${d.people.length ? d.people.map(x => html`<span class=${'wk-one' + (at === x.who ? ' on' : '')} key=${x.who}>
        <button type="button" class="wk-cut" aria-pressed=${at === x.who ? 'true' : 'false'} title=${x.name + (x.busy ? ' · ' + T.busy : '')} onClick=${() => setSwap(at === x.who ? '' : x.who)}>${x.name}</button>
        ${x.busy ? html`<${Chip} tone="warn">${T.busy}<//>` : null}<button type="button" class="wk-x" aria-label=${T.drop(x.name)} title=${T.drop(x.name)} disabled=${busy} onClick=${() => put(ids.filter(y => y !== x.who))}>✕</button></span>`) : html`<span class="tt-sub">${T.nobody}</span>`}</div>
      <div class="wk-bar"><b class="wk-cut">${at ? T.swap(d.people.find(x => x.who === at).name) : blind ? T.unknown : T.free}</b><span class="tt-sp"></span><input class="tt-input wk-find" type="search" aria-label=${T.find} placeholder=${T.find} value=${find} onInput=${e => setFind(e.target.value)} /></div>
      ${blind ? html`<p class="wk-note" title=${T.noTimetable}>${T.noTimetable}</p>` : null}
      <div class="wk-people">${got === null ? html`<p class="wk-empty">${T.reading}</p>` : got === false ? html`<p class="wk-empty">${T.failed}</p>`
        : html`${can.map(row)}${cannot.length ? html`<h5>${T.others}</h5>${cannot.map(row)}` : null}`}</div><//>`;
  }

  function ResultPop({ out, close }) {
    const part = (title, rows) => (rows.length ? html`<h5>${title}<small>${rows.length}</small></h5><ul class="wk-list">${rows.map((t, i) => html`<li key=${i}><span class="wk-cut" title=${t}>${t}</span></li>`)}</ul>` : null);
    return html`<${Popup} title=${T.auto} onClose=${close} foot=${html`<${Btn} primary data-autofocus onClick=${close}>${T.close}<//>`}>
      <div class="wk-change"><p class="tt-say">${T.filled(out.filled)}</p>${part(T.short, out.short.map(T.shortRow))}${part(T.moved, out.moved.map(T.movedRow))}
        ${out.unchecked.length ? html`<h5>${T.unchecked}<small>${out.unchecked.length}</small></h5><p class="tt-say">${out.unchecked.map(C.mdw).join(', ')}</p>` : null}</div><//>`;
  }

  function StatsPop({ p, kind, title, year, close }) {
    const [got, setGot] = useState(null), [sort, setSort] = useState(null);
    useEffect(() => { let live = true; ask(p.opts, 'dutyStats', { kind, year }).then(r => { if (live) setGot(r && r.status === 200 && Array.isArray(r.body.rows) ? r.body : false); }); return () => { live = false; }; }, []);
    const months = got ? got.months : [], cols = { name: { type: 'text', get: r => r.name }, total: { type: 'num', get: r => r.total }, ...Object.fromEntries(months.map((m, i) => ['m' + i, { type: 'num', get: r => r.months[i] }])) };
    const rows = got ? W.sort.rows(got.rows, cols, sort) : [], label = m => Number(m.slice(5)) + '월';
    const head = (k, text) => h(W.sort.Head, { sort, k, label: text, set: setSort, cols });
    const excel = () => saveTable(p.opts, p.say, title, title + ' 통계 ' + year + '.xlsx', [[T.teacher, ...months.map(label), T.total], ...rows.map(r => [r.name, ...r.months, r.total])]);
    return html`<${Popup} title=${title + ' ' + T.stats + ' · ' + year + '학년도'} size="wide" onClose=${close} foot=${html`<${Btn} disabled=${!got} onClick=${excel}>${T.excel}<//><${Btn} primary data-autofocus onClick=${close}>${T.close}<//>`}>
      ${got === null ? html`<p class="wk-empty">${T.reading}</p>` : got === false ? html`<p class="wk-empty">${T.failed}</p>`
        : html`<table class="wk-table wk-stats"><thead><tr>${head('name', T.teacher)}${months.map((m, i) => head('m' + i, label(m)))}${head('total', T.total)}</tr></thead>
          <tbody>${rows.map(r => html`<tr key=${r.who}><td title=${r.name}>${r.name}</td>${r.months.map(n => html`<td>${n || ''}</td>`)}<td><b>${r.total}</b></td></tr>`)}</tbody></table>`}<//>`;
  }

  /* ---------- the page ---------- */
  function DutyPage(p) {
    const { opts, say, id: kind } = p, title = KINDS[kind];
    const [month, setMonth] = useState(() => C.dayOf(new Date().toISOString()).slice(0, 7)), want = useRef(month);
    const [pop, setPop] = useState(null), [trouble, setTrouble] = useState(''), [waiting, setWaiting] = useState(0);
    const [drag, setDrag] = useState(null);
    const line = useRef(Promise.resolve()), latest = useRef(null);
    const R = useRead(async () => {
      for (;;) { const m = want.current, reply = await ask(opts, 'dutyRead', { kind, month: m }); if (m === want.current) { if (reply && reply.status === 200) latest.current = reply.body; return reply; } }
    }, body => Array.isArray(body.days));
    const data = R.data, now = data && data.month === month ? data : null;
    const band = trouble ? { text: trouble, warn: true } : R.trouble === 'denied' ? { text: T.denied } : R.trouble === 'read' ? { text: T.failed, again: true } : now && !now.calendar ? { text: T.noCalendar, warn: true } : null;
    useFrame(p, { busy: R.busy || waiting > 0, readAt: R.readAt, who: T.who(p.me, title), band, reload: () => { setTrouble(''); R.read(); } });
    useEffect(() => { if (p.target.n && /^\d{4}-\d\d-\d\d$/.test(p.target.id)) go(p.target.id.slice(0, 7)); }, [p.target.n]);

    // One change after the other, each with the `rev` of the last answer; the month is read again after every one.
    const write = (action, payload) => {
      setWaiting(n => n + 1); setTrouble('');
      const run = async () => {
        const base = latest.current;
        if (!base || !R.live()) return null;
        const m = want.current, reply = await send(opts, action, { kind, rev: base.rev, ...(action === 'dutySet' || action === 'dutyOrder' ? { year: base.year } : {}), ...payload });
        if (!R.live()) return null;
        const error = reply && reply.body && reply.body.error;
        if (reply && reply.status === 200) { if (m === want.current) await R.read(); return reply.body; }
        if (error === 'no-time') say(T.needTime); else if (error === 'no-order') say(T.needOrder); else if (error === 'calendar') setTrouble(T.autoCalendar);
        else setTrouble(lost(reply) ? T.lost : reply.status === 403 ? T.denied : error === 'stale' ? T.stale : T.refused);
        await R.read();
        return null;
      };
      const mine = line.current.then(run, run).finally(() => { if (R.live()) setWaiting(n => n - 1); });
      line.current = mine;
      return mine;
    };
    const go = m => { if (m === want.current) return; want.current = m; setMonth(m); setPop(null); setTrouble(''); line.current.then(() => R.read()); };
    const auto = async () => {
      if (!data.start || !data.end) { say(T.needTime); return; }
      if (!data.order.some(x => !x.gone)) { say(T.needOrder); return; }
      const out = await write('dutyAuto', { month });
      if (out && Array.isArray(out.short)) setPop({ kind: 'result', out });
    };
    if (!data) return R.busy ? html`<p class="tt-loading" role="status">${T.reading}</p>` : null;

    const busy = waiting > 0, same = data.perDay.every(n => n === data.perDay[0]);
    const counts = [1, 2, 3, 4, 5].map(n => [n, T.n(n)]);
    const order = data.order, ids = order.map(x => x.who);
    const place = (who, to) => { const next = ids.filter(x => x !== who); next.splice(to, 0, who); if (next.join() !== ids.join()) write('dutyOrder', { order: next }); };
    const first = data.today.slice(0, 7), min = (yearOf(first) - 1) + '-03', max = (yearOf(first) + 2) + '-02';
    const excel = () => saveTable(opts, say, title, title + ' ' + T.month(month) + '.xlsx', [[T.date, T.time, T.place, T.teacher],
      ...now.days.filter(d => d.people.length).map(d => { const s = d.start ?? now.start, e = d.end ?? now.end; return [C.mdw(d.day), s ? s + ' ~ ' + e : '', d.place ?? now.place, nameLine(d.people)]; })]);

    // Five rows always: a month from Monday to Friday never needs more, and the card keeps its size.
    const start = C.monday(C.add(month + '-01', [1, 0, 0, 0, 0, 0, 2][C.weekday(month + '-01')]));
    const cell = day => {
      if (day.slice(0, 7) !== month) return html`<div class="wk-c out" key=${day}></div>`;
      const d = now ? now.days.find(x => x.day === day) : null, own = d && (d.start !== undefined || d.place !== undefined);
      const clash = d ? d.people.filter(x => x.busy) : [], small = own ? [d.start !== undefined ? d.start + ' ~ ' + d.end : '', d.place].filter(Boolean).join(' ') : '';
      return html`<div key=${day} class=${'wk-c' + (d && d.off ? ' off' : '') + (day === data.today ? ' today' : '')} title=${d && d.people.length ? nameLine(d.people) : null}>
        <button type="button" class="wk-c-b" disabled=${!d} aria-label=${C.mdw(day) + (d && d.off ? ' ' + d.off : '') + (d && d.people.length ? ' ' + nameLine(d.people) : '')} aria-haspopup="dialog" onClick=${() => setPop({ kind: 'day', day })}></button>
        <span class="wk-c-h"><i>${Number(day.slice(8))}</i>${small ? html`<em title=${small}>${small}</em>` : null}</span>
        ${d && d.off ? html`<span class="wk-c-off" title=${d.off}>${d.off}</span>` : null}
        ${d && d.people.length ? html`<span class="wk-c-n">${d.people.map((x, i) => html`${i ? ', ' : ''}<button type="button" key=${x.who} tabindex="-1" class=${x.gone ? 'gone' : ''} title=${x.gone ? x.name + ' · ' + T.gone : null} onClick=${() => setPop({ kind: 'day', day, who: x.who })}>${x.name}</button>`)}</span>` : null}
        ${clash.length ? html`<span class="wk-c-x" title=${T.busy + ' · ' + nameLine(clash)}>${T.busy}</span>` : null}</div>`;
    };

    return html`<div class="wk-duty">
      <section class="tt-card wk-dutybar"><div class="wk-bar">
        <${TimePlace} value=${data} say=${say} label="" save=${v => write('dutySet', v)} />
        <span class="wk-lab">${T.perDay}</span><${PerDay} per=${data.perDay} same=${same} counts=${counts} each=${() => setPop({ kind: 'each' })} all=${n => write('dutySet', { perDay: Array(5).fill(n) })} />
        <span class="tt-sp"></span><${Btn} onClick=${() => setPop({ kind: 'stats' })}>${T.stats}<//><${Btn} disabled=${!now} onClick=${excel}>${T.excel}<//>
        <${Btn} primary disabled=${busy || !now} onClick=${auto}>${T.auto}<//></div></section>
      <section class="tt-card wk-order"><h3 class="tt-h3">${T.order}</h3>
        <ol>${order.map((x, i) => html`<li key=${x.who} class=${(drag && drag.who === x.who ? 'drag' : '') + (drag && drag.over === i ? ' over' : '')} draggable=${!busy}
          onDragStart=${e => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', ''); setDrag({ who: x.who, over: i }); }} onDragEnd=${() => setDrag(null)}
          onDragOver=${e => { if (drag) { e.preventDefault(); if (drag.over !== i) setDrag({ ...drag, over: i }); } }} onDrop=${e => { e.preventDefault(); if (drag) place(drag.who, i); setDrag(null); }}>
          <span class="wk-no">${i + 1}.</span><span class=${'wk-cut' + (x.gone ? ' gone' : '')} title=${x.name + (x.gone ? ' · ' + T.gone : '')}>${x.name}</span><span class="tt-sp"></span>
          <${More} label=${x.name} items=${[{ text: T.up, off: busy || i === 0, run: () => place(x.who, i - 1) }, { text: T.down, off: busy || i === order.length - 1, run: () => place(x.who, i + 1) }, { line: true }, { text: T.take, off: busy, run: () => write('dutyOrder', { order: ids.filter(y => y !== x.who) }) }]} /></li>`)}</ol>
        <${Btn} onClick=${() => setPop({ kind: 'order' })}>${T.pick}<//></section>
      <section class="tt-card wk-month"><div class="wk-bar"><${Btn} disabled=${month <= min} onClick=${() => go(addMonth(month, -1))}>${T.prev}<//><b class="wk-mname">${T.month(month)}</b><${Btn} disabled=${month >= max} onClick=${() => go(addMonth(month, 1))}>${T.next}<//></div>
        <div class="wk-cal">${WEEKDAYS.map(w => html`<div class="wk-wd" key=${w}>${w}</div>`)}${[0, 1, 2, 3, 4].flatMap(r => [0, 1, 2, 3, 4].map(c => cell(C.add(start, r * 7 + c))))}</div></section>
      ${pop && pop.kind === 'each' ? html`<${EachPop} per=${data.perDay} counts=${counts} close=${() => setPop(null)} save=${perDay => { setPop(null); if (perDay.join() !== data.perDay.join()) write('dutySet', { perDay }); }} />`
        : pop && pop.kind === 'order' ? html`<${OrderPop} p=${p} order=${order} busy=${busy} save=${next => write('dutyOrder', { order: next })} close=${() => setPop(null)} />`
        : pop && pop.kind === 'day' && now ? html`<${DayPop} key=${pop.day} p=${p} kind=${kind} data=${now} day=${pop.day} first=${pop.who} write=${write} busy=${busy} close=${() => setPop(null)} />`
        : pop && pop.kind === 'result' ? html`<${ResultPop} out=${pop.out} close=${() => setPop(null)} />`
        : pop && pop.kind === 'stats' ? html`<${StatsPop} p=${p} kind=${kind} title=${title} year=${data.year} close=${() => setPop(null)} />` : null}
    </div>`;
  }
  for (const [kind, title] of Object.entries(KINDS)) window.TMWork.page(kind, { title, group: 'duty', icon: 'cal', show: work => work.includes(kind), component: DutyPage });
})();
