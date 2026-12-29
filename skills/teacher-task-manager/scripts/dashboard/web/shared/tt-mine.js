/* 수업 시간표 관리 (TT-REBUILD-01): the group 「내 수업」 — 내 시간표 · 학급 시간표 · 교환·보강 · 알림 · 교실 예약.
   Design 5.1. A page gets one object `p`:
     v        the server's answer            now      the clock (ms)           week / move   the chosen week (shared by pages)
     run(action, payload, okText, words)     a write with its toast             write         a write without a toast
     say(text) a toast                       off      true while nothing may be written (busy, or a write without answer)
     go(section, arg)                        homeClass 'grade-group' of the homeroom class     arg   what another page handed over
   Nothing here replaces the page: a lesson opens in the right panel, a row opens under itself (owner 2026-12-13). */
(function () {
  'use strict';
  const TT = window.TMTT = window.TMTT || {};
  const { useState, useEffect } = window.preactHooks;
  const X = TT.Text, C = TT.Core, P = TT.Parts;
  const { html, Btn, Chip, Card, Empty, Sub, Why, KV, BA, WeekHead, Grid, Row, More, Pages, Popup, classLabel, classLong, whenOf, slotOf } = P;
  const SW = X.swap, V = X.view;

  // What a teacher sees when there is nothing to show yet. No invented lessons (owner 2026-12-13).
  function Nothing({ p }) {
    const { v } = p;
    if (!v.term) return html`<${Empty}>${X.noTerm}<//>
      ${v.admin ? html`<section class="tt-card tt-rowline"><${Sub}>${X.noTermAdmin}<//><span class="tt-sp"></span>
        ${p.openSettings ? html`<${Btn} onClick=${p.openSettings}>${X.openSettings}<//>` : null}</section>` : null}`;
    return html`<${Empty}>${X.notPublished}<//>`;
  }
  // 시험 감독 of a person's own, as the server answers it (exam/link.js): the class or the corridor, and the room where it has one.
  const dutyPlace = d => [(d.groups || []).length ? classLabel(d) : d.place, d.room].filter((t, i, all) => t && all.indexOf(t) === i).join(' · ');
  const dutyLine = d => [C.mdw(d.day), X.period(d.period), d.start ? d.start + ' ~ ' + d.end : '', dutyPlace(d), X.mine.dutyOf(d.index)].filter(Boolean).join(' ');
  const DutyLines = ({ rows }) => rows.map(d => html`<div class="tt-rowline tt-one" key=${d.id}><span class="tt-cut" title=${[d.name, dutyLine(d)].join('\n')}>${dutyLine(d)}</span></div>`);
  // The own uploaded supervision from today on, also where no timetable is uploaded: null while it is read, 'bad' when it could not be (C6).
  function useDuties(p, on) {
    const [got, setGot] = useState(null);
    useEffect(() => {
      if (!on || !p.ask) return undefined;
      let live = true;
      Promise.resolve(p.ask('/v1/data/school-exam/read', { action: 'examMine', payload: {} })).catch(() => null).then(r => { if (live) setGot(r && r.status === 200 && Array.isArray(r.body?.rows) ? r.body.rows : 'bad'); });
      return () => { live = false; };
    }, [on, p.v]);
    return got;
  }
  const requestTag = r => {
    if (!r) return null;
    if (r.status === 'approved') return X.tag.approved;
    if (r.kind === 'swap') return r.unmatched ? X.tag.swapAsked : r.status === 'agreed' ? X.tag.approve : X.tag.wait;
    return ['pending', 'expired'].includes(r.status) ? X.tag.asked : ['taken', 'reserved'].includes(r.status) ? X.tag.taken : X.tag.recruit;
  };

  /* ---------- 수업교환: what the teacher's pages and the 수업계's pages share ---------- */
  // The grey words of a cell that cannot be used, and the sentence of a reason (the server's code).
  const cellWhy = c => c.why === 'taken' ? SW.cell[c.kind === 'teacher' ? (c.side === 'mine' ? 'mine' : 'theirs') : c.kind === 'room' ? 'place' : 'klass']
    : SW.cell[c.why] || SW.cell.unknown;
  const whyText = code => SW.why[code] || SW.why.taken;
  const noteOf = r => [r.tag ? SW.tag[r.tag] : '', r.reason || ''].filter(Boolean).join(' · ');
  const teamNames = l => C.team(l).map(a => a.teacherName).filter(Boolean).join(' · ');
  // 지금 / 바꾼 뒤 of an exchange: one row a lesson.
  const moveRows = moves => moves.map(m => [[m.lesson.subject, teamNames(m.lesson), classLabel(m.lesson)].filter(Boolean).join(' · '), slotOf(m.lesson), m.to ? slotOf(m.to) : SW.unmatched]);
  const optionRows = o => o.rows.map(l => [[l.subject, l.teacherName, classLabel(l)].filter(Boolean).join(' · '), slotOf(l), slotOf(l.to)]);
  const optionLine = o => [slotOf(o.cell), o.people.map(a => a.teacherName).join(' · ')].filter(Boolean).join(' · ');
  const scoreChips = s => [SW.people(s.people), SW.days(s.days), SW.balance(s.balance), SW.streak(s.streak, s.streakName), SW.weekly(s.weekly), SW.moves(s.moves)];
  // The possible exchanges as a list: a tick box, the points, where the lesson goes and who has to consent. A row
  // opens under itself to 지금 / 바꾼 뒤 and the numbers the points are made of.
  function Options({ list, ticks, flip, off }) {
    const [open, setOpen] = useState('');
    return html`<div class="tt-opts">${list.map(o => html`<${Row} key=${o.key} open=${open === o.key} toggle=${() => setOpen(open === o.key ? '' : o.key)}
      lead=${html`<label class="tt-check tt-lead"><input type="checkbox" aria-label=${SW.pick + ' · ' + optionLine(o)} disabled=${off} checked=${ticks.includes(o.key)} onChange=${() => flip(o)} /></label>`}
      kind=${SW.points(o.score.total)} text=${optionLine(o)}
      chips=${(o.warnings || []).length ? html`<${Chip} tone="warn" title=${SW.cell[o.warnings[0].code] || SW.cell.unknown}>${SW.cell[o.warnings[0].code] || SW.cell.unknown}<//>` : null}>
      <${BA} rows=${optionRows(o)} />
      <div class="tt-picks">${scoreChips(o.score).map(t => html`<span class="tt-sub">${t}</span>`)}</div>
      ${(o.warnings || []).map(w => html`<${Why} tone="warn">${whyText(w.code)}<//>`)}<//>`)}</div>`;
  }
  // 사유: five chips and a memo, both optional (exchange-07).
  function Note({ tag, setTag, memo, setMemo }) {
    return html`<div class="tt-tags" role="group" aria-label=${SW.tagLabel}>${Object.keys(SW.tag).map(k => html`<button type="button" class=${'tt-tagb' + (tag === k ? ' on' : '')}
        aria-pressed=${tag === k ? 'true' : 'false'} onClick=${() => setTag(tag === k ? '' : k)}>${SW.tag[k]}</button>`)}</div>
      <input class="tt-input" aria-label=${SW.memo} placeholder=${SW.memo} maxlength="240" value=${memo} onInput=${e => setMemo(e.currentTarget.value)} />`;
  }
  const noteBody = (tag, memo) => ({ ...(tag ? { tag } : {}), ...(memo.trim() ? { reason: memo.trim() } : {}) });
  // One read of the possible exchanges of a lesson (`swapFind`), kept by the page that asked.
  //   state: null | { busy, error, cells, list, more, blocked, wish, deep }
  function useFinder(p, extra) {
    const [found, setFound] = useState(null);
    const seek = async (lessonId, wish, deep) => {
      setFound(old => ({ ...(old || {}), busy: true, error: '' }));
      const done = await p.query('swapFind', { lesson: lessonId, ...extra, ...(wish ? { wish } : {}), ...(deep ? { more: true } : {}) });
      if (!done.ok) { setFound(old => ({ ...(old || {}), busy: false, error: SW.failed })); return null; }
      const res = done.result;
      setFound(old => ({ busy: false, error: '', blocked: res.blocked || null, list: res.options, more: res.more, wish: wish || null, deep: !!deep,
        cells: wish && old?.cells ? old.cells.map(c => c.day === wish.day && c.period === wish.period ? res.cells[0] : c) : res.cells }));
      return res;
    };
    return [found, seek, () => setFound(null)];
  }

  /* ---------- 내 시간표 ---------- */
  function Mine({ p }) {
    const { v, week, now } = p;
    const [pick, setPick] = useState('');
    const [mode, setMode] = useState('');           // '' | 'swap'
    const [reason, setReason] = useState('');
    const [found, seek, forget] = useFinder(p);
    // The exchanges ticked for one press: option objects, at most one a lesson (a lesson stands in one open request).
    // They stay while another lesson of mine is chosen, so the exchanges of a whole day go out together (exchange-14).
    const [ticks, setTicks] = useState([]);
    const [tag, setTag] = useState('');
    const [fail, setFail] = useState('');
    const [look, setLook] = useState('');           // week-02: '' my own timetable, else 'teacher' | 'class' | 'room'
    const personal = v.personal || [], duties = v.planner?.myDuties || [];
    const lesson = personal.find(l => l.id === pick) || null;
    const duty = pick.startsWith('duty:') ? duties.find(d => 'duty:' + d.id === pick) : null;
    // A lesson that is no longer in the answer cannot stay chosen.
    useEffect(() => { if (pick && !lesson && !duty) { setPick(''); setMode(''); } }, [pick, lesson, duty]);
    // Neither can an exchange of a lesson that is no longer mine stay ticked.
    const mineIds = personal.map(l => l.id).join(' ');
    useEffect(() => { if (ticks.some(o => !personal.some(l => l.id === o.rows[0].id))) setTicks(ticks.filter(o => personal.some(l => l.id === o.rows[0].id))); }, [mineIds]);
    // 급식 지도 · 아침맞이 … of the week shown (duty-27), also where no timetable is uploaded.
    const [posts, setPosts] = useState({ week: '', rows: [] });
    useEffect(() => {
      if (!week || !p.workRead) return undefined;
      let live = true;
      p.workRead('dutyMine', { from: week, to: C.add(week, 4) }).then(b => { if (live) setPosts({ week, rows: b && Array.isArray(b.rows) ? b.rows : [], bad: !b }); });
      return () => { live = false; };
    }, [week, v.scope]);
    const mineToo = posts.week === week ? posts.rows : [];
    const postLine = r => [C.mdw(r.day), r.start ? r.start + ' – ' + r.end : '', r.title, r.place].filter(Boolean).join(' ');
    const postCard = mineToo.length ? html`<${Card} cls="tt-side" title=${X.mine.posts}>${mineToo.map(r => { const text = [postLine(r), r.by.length ? X.mine.postBy(r.by.join(', ')) : ''].filter(Boolean).join(' · ');
      return html`<div class="tt-rowline tt-one" key=${r.id}><span class="tt-cut" title=${text}>${text}</span></div>`; })}<//>`
      : posts.week === week && posts.bad ? html`<${Card} cls="tt-side" title=${X.mine.posts}><${Why} tone="warn">${X.mine.postsBad}<//><//>` : null;
    const plain = !v.term || !v.edition, ahead = useDuties(p, plain);
    if (plain) return html`<${Nothing} p=${p} />${ahead === 'bad' ? html`<${Card} cls="tt-side" title=${X.mine.dutyCard}><${Why} tone="warn">${X.mine.dutyBad}<//><//>`
      : ahead && ahead.length ? html`<${Card} cls="tt-side" title=${X.mine.dutyCard}><${DutyLines} rows=${ahead} /><//>` : null}${postCard}`;
    if (look && !v.phone) return html`<${TT.View.School} p=${p} own kind=${look} setKind=${setLook} />`;

    const clear = () => { setReason(''); setTag(''); setTicks([]); };
    const choose = id => { setPick(id === pick && !mode ? '' : id); setMode(''); forget(); };
    const start = kind => {
      setMode(kind); forget();
      if (kind === 'swap') {
        if (lesson.day < week || lesson.day > C.add(week, 4)) p.move(C.monday(lesson.day));
        seek(lesson.id);
      }
    };
    // [취소] leaves the lesson and takes its tick away; 「다른 수업 고르기」 leaves it ticked.
    const untick = id => setTicks(ticks.filter(o => o.rows[0].id !== id));
    const stop = () => { if (lesson) untick(lesson.id); setMode(''); forget(); };
    const aside = () => { setPick(''); setMode(''); forget(); };
    const tickLine = o => slotOf(o.rows[0]) + ' ' + o.rows[0].subject + ' → ' + optionLine(o);
    // What the server refused comes back with its reason; the exchange it named is no longer ticked.
    const refused = done => {
      if (['lost', 'gone', 'signin'].includes(done.error)) return;
      setFail(done.detail?.why ? whyText(done.detail.why) : p.words(done.error));
      const at = done.detail?.index;
      setTicks(Number.isInteger(at) && ticks.length > 1 ? ticks.filter((o, i) => i !== at) : []);
      if (mode === 'swap' && lesson) seek(lesson.id, found?.wish, found?.deep);
    };
    const send = async () => {
      const done = await p.write('swap', { requests: ticks.map(o => ({ moves: o.moves })), ...noteBody(tag, reason) });
      if (done.ok) { p.say(X.mine.swapSent(ticks.length)); clear(); setMode(''); forget(); } else refused(done);
    };
    // The ticked exchanges that the list on screen does not show: one line each, with 「빼기」.
    const chosen = rows => !rows.length ? null : html`<div class="tt-chosen" role="group" aria-label=${X.mine.swapChosen}>
      <${Sub}>${X.mine.swapChosen} ${rows.length}<//>
      ${rows.map(o => html`<div class="tt-rowline tt-one" key=${o.key}><span class="tt-cut" title=${tickLine(o)}>${tickLine(o)}</span><span class="tt-sp"></span>
        <button type="button" class="tt-link" disabled=${p.off} aria-label=${X.mine.swapDrop + ' · ' + tickLine(o)} onClick=${() => setTicks(ticks.filter(x => x.key !== o.key))}>${X.mine.swapDrop}</button></div>`)}</div>`;
    const failPop = fail ? html`<${Popup} title=${SW.refusedTitle} onClose=${() => setFail('')} foot=${html`<${Btn} primary data-autofocus onClick=${() => setFail('')}>${X.close}<//>`}>
      <p class="tt-say">${fail}</p><//>` : null;
    const counts = C.counts(v), next = C.nextLesson(v, now), changed = C.changedIds(v), home = C.homeRooms(v.classSchedule || []);
    const place = l => [classLabel(l), C.awayRoom(home, l)].filter(Boolean).join(' · ');

    /* the grid: my week, or the class's week while an exchange is chosen */
    let grid;
    if (mode === 'swap' && lesson) {
      // The week of the lesson's class: every cell says whether the lesson can go there, and why not (the server read it).
      const mon = C.monday(lesson.day);
      const rows = C.inWeek((v.classSchedule || []).filter(l => l.grade === lesson.grade && C.groupsOf(l).some(g => C.groupsOf(lesson).includes(g))), mon);
      const cells = found?.cells || [];
      const wish = found?.wish;
      grid = html`<${Card}>
        <div class="tt-week"><b>${X.mine.swapPick}</b><${Sub}>${classLong(lesson)} · ${C.md(mon)} – ${C.md(C.add(mon, 4))}<//><span class="tt-sp"></span>
          <${Btn} onClick=${aside}>${X.mine.swapOther}<//><${Btn} onClick=${stop}>${X.cancel}<//></div>
        <${Grid} small week=${mon} today=${v.today} periods=${C.periods(rows)} ...${C.gridTimes(rows, mon, v.today)} cell=${(day, period) => {
          const l = rows.find(x => x.day === day && x.period === period);
          if (!l) return null;
          const c = cells.find(x => x.day === day && x.period === period);
          if (l.id === lesson.id) return { b: l.subject, s: X.mine.cell.chosen, picked: true };
          if (!c) return { b: l.subject, s: found?.error ? '' : SW.finding, off: true };
          if (c.state === 'own') return { b: l.subject, s: X.mine.cell.mine, off: true };
          const on = !!wish && wish.day === day && wish.period === period;
          const go = () => seek(lesson.id, on ? null : { day, period }, false);
          if (c.state === 'way') return { b: l.subject, s: l.teacherName + ' · ' + SW.ways(c.ways), cls: 'can', picked: on,
            label: [slotOf(l), l.subject, l.teacherName].join(' '), pick: go };
          // Taken by a lesson of a teacher: a deeper search for this one period may still find a way.
          const deeper = c.why === 'taken' && c.kind === 'teacher' && !found?.blocked;
          return deeper ? { b: l.subject, s: cellWhy(c), cls: 'cant', picked: on, tip: SW.deeper, label: [slotOf(l), l.subject, cellWhy(c)].join(' '), pick: go }
            : { b: l.subject, s: cellWhy(c), off: true };
        }} />
      <//>`;
    } else {
      const lessons = C.inWeek(personal, week), weekDuties = C.inWeek(duties, week);
      const sheets = () => [TT.View.weekSheet(p, V.titleOf(v.me.name), week, lessons, (day, period) => {
        const l = lessons.find(x => x.day === day && x.period === period), d = weekDuties.find(x => x.day === day && x.period === period);
        return d ? [X.mine.dutyOf(d.index), dutyPlace(d)] : l ? [l.subject, place(l)] : ''; }, undefined, mineToo.map(postLine))];
      // The timetable of another teacher, a class or a room is chosen here too (week-02); a phone's session has neither.
      grid = html`<${Card}>
        <${WeekHead} v=${v} week=${week} move=${p.move} />
        ${v.phone ? null : html`<div class="tt-week tt-week2 tt-nowrapline">${TT.View.select(V.look, '', [['', V.mine], ...Object.entries(TT.View.kinds)], setLook, 'tt-short')}
          <span class="tt-sp"></span><${More} items=${TT.View.items(p, sheets, 'teacher')} /></div>`}
        <${Grid} week=${week} today=${v.today} periods=${C.periods([...lessons, ...weekDuties])} ...${C.gridTimes(lessons, week, v.today)} cell=${(day, period) => {
          const l = lessons.find(x => x.day === day && x.period === period);
          // The supervision comes first; a lesson at the same time is in its card.
          const d = weekDuties.find(x => x.day === day && x.period === period);
          if (d) return { b: X.mine.dutyOf(d.index), s: dutyPlace(d), tags: l ? [{ t: l.subject }] : [], cls: 'duty', tip: l ? X.mine.dutyCard + ' · ' + dutyPlace(d) + '\n' + l.subject + ' · ' + place(l) : null,
            picked: pick === 'duty:' + d.id || pick === l?.id && !!pick, label: [slotOf(d), X.mine.dutyCard, dutyPlace(d)].join(' '), pick: () => choose('duty:' + d.id) };
          if (l) {
            const tag = requestTag(C.requestOf(v, l.id));
            const tags = ticks.some(o => o.rows[0].id === l.id) ? [{ t: X.tag.swapTicked, tone: 'b' }] : tag ? [{ t: tag, tone: 'a' }] : C.moveMark(v, l.id) ? [{ t: X.tag.noMove }] : changed.has(l.id) ? [{ t: X.tag.changed, tone: 'b' }] : l.special ? [{ t: X.tag.cover, tone: 'g' }] : [];
            return { b: l.subject, s: place(l), tags, cls: (changed.has(l.id) ? 'chg ' : '') + (C.started(l, now) ? 'past' : ''),
              picked: pick === l.id, label: [slotOf(l), l.subject, classLabel(l)].join(' '), pick: () => choose(l.id) };
          }
          return null;
        }} />
        ${!personal.length ? html`<p class="tt-sub tt-legend">${X.mine.noLessons}</p>` : null}
      <//>`;
    }

    /* the right panel */
    let side;
    if (duty) {
      // The other own dates still to come (duty-27).
      const rest = duties.filter(d => d.id !== duty.id && d.day >= v.today);
      side = html`<${Card} cls="tt-side" title=${X.mine.dutyCard}>
        <b class="tt-big">${duty.name}</b>
        <${KV} rows=${[[X.mine.when, C.mdw(duty.day) + ' ' + X.period(duty.period) + (duty.start ? ' ' + duty.start + ' ~ ' + duty.end : '')],
          [X.mine.kind, X.mine.dutyOf(duty.index)], [X.mine.room, dutyPlace(duty)], duty.subject ? [X.mine.subject, duty.subject] : null]} />
        ${C.inWeek(personal, week).filter(l => l.day === duty.day && l.period === duty.period).map(l => html`<div class="tt-rowline tt-one"><span class="tt-sub">${X.room.lesson}</span><button type="button" class="tt-link tt-cut" title=${l.subject + ' · ' + place(l)} onClick=${() => choose(l.id)}>${l.subject} · ${place(l)}</button></div>`)}
        ${rest.length ? html`<h4 class="tt-h4 tt-resth">${X.mine.dutyRest}<small>${rest.length}</small></h4><div class="tt-dutyrest"><${DutyLines} rows=${rest} /></div>` : null}
      <//>`;
    } else if (lesson && mode === 'swap') {
      const list = found?.list || [], keys = ticks.map(o => o.key);
      // A tick takes the place of every ticked exchange that cannot stand beside it: one that moves one of the same
      // lessons, or one that would put the same teacher or the same class into the same period of the same day.
      const lands = o => o.moves.map((m, i) => ({ day: m.to.day, period: m.to.period, row: o.rows[i] || {} }));
      const meets = (a, b) => a.day === b.day && a.period === b.period && ((!!a.row.teacherName && a.row.teacherName === b.row.teacherName)
        || (a.row.grade === b.row.grade && C.groupsOf(a.row).some(g => C.groupsOf(b.row).includes(g))));
      const beside = (a, b) => !a.moves.some(m => b.moves.some(n => n.lesson === m.lesson)) && !lands(a).some(x => lands(b).some(y => meets(x, y)));
      const flip = o => setTicks(keys.includes(o.key) ? ticks.filter(x => x.key !== o.key) : [...ticks.filter(x => beside(x, o)), o]);
      // exchange-01 라: no partner found, or none wanted: the lesson goes to the 수업계.
      const toDesk = async () => {
        const done = await p.write('swap', { lessons: [lesson.id], ...noteBody(tag, reason) });
        if (done.ok) { p.say(SW.sentDesk(1)); stop(); } else refused(done);
      };
      const wishText = found?.wish ? SW.wish(slotOf(found.wish)) : '';
      side = html`<${Card} cls="tt-side tt-swapside" title=${X.mine.swapTitle} small=${list.length || ''}>
        ${found?.wish ? html`<div class="tt-rowline tt-one"><span class="tt-cut" title=${wishText}>${wishText}</span><span class="tt-sp"></span>
          <button type="button" class="tt-link" disabled=${p.off} onClick=${() => { setTicks([]); seek(lesson.id); }}>${SW.all}</button></div>` : null}
        <div class="tt-optbox" aria-busy=${found?.busy ? 'true' : 'false'}>
          ${found?.error ? html`<${Why} tone="warn">${found.error}<//>`
            : found?.blocked ? html`<${Why}>${whyText(found.blocked.code)}<//>`
            : !found || (found.busy && !found.list) ? html`<p class="tt-sub" role="status">${SW.finding}</p>`
            : list.length ? html`<${Options} list=${list} ticks=${keys} flip=${flip} off=${p.off} />`
            : html`<p class="tt-sub">${found.wish ? SW.noneWish : SW.none}</p>`}
        </div>
        ${chosen(ticks.filter(o => !list.some(x => x.key === o.key)))}
        <${Note} tag=${tag} setTag=${setTag} memo=${reason} setMemo=${setReason} />
        <div class="tt-acts">
          <${Btn} primary disabled=${!ticks.length || p.off} onClick=${send}>${X.mine.swapSend}${ticks.length > 1 ? ' ' + ticks.length : ''}<//>
          <${Btn} disabled=${p.off || !found || !found.more || !!found.blocked} onClick=${() => seek(lesson.id, found.wish, true)}>${SW.more}<//>
          <${Btn} disabled=${p.off || found?.blocked?.code === 'request'} onClick=${toDesk}>${SW.toDesk}<//>
        </div>
      <//>`;
    } else if (lesson) {
      const r = C.requestOf(v, lesson.id);
      const swapWhy = C.swapWhy(v, lesson);
      const mates = (lesson.assistants || []).map(a => a.teacherName).filter(Boolean);
      side = html`<${Card} cls="tt-side" title=${X.mine.picked}>
        <b class="tt-big">${lesson.subject} · ${classLong(lesson)}</b>
        <${KV} rows=${[[X.mine.when, html`${whenOf(lesson)}${lesson.estimatedTime ? html` <${Sub}>${X.estimated}<//>` : null}`], [X.mine.room, lesson.room],
          mates.length ? [X.mine.with, mates.join(' · ')] : null,
          lesson.cover ? [X.mine.coveredFor, lesson.cover.absent?.teacherName || ''] : null,
          changed.has(lesson.id) ? [X.tag.changed, C.stamp(changed.get(lesson.id))] : null,
          [X.mine.request, r ? html`<button type="button" class="tt-link" onClick=${() => p.go('req', { request: r.id })}>${X.req[r.kind]} · ${stateOf(v, r).text}</button>` : X.none]]} />
        <div class="tt-acts">
          <${Btn} disabled=${!!swapWhy || p.off} onClick=${() => start('swap')}>${X.mine.swap}<//>
          ${swapWhy ? html`<${Why}>${X.mine.why[swapWhy]}<//>` : null}
        </div>
      <//>`;
    } else {
      side = html`<${Card} cls="tt-side" title=${X.mine.picked}><p class="tt-sub">${X.mine.pickHint}</p><//>`;
    }
    // Exchanges ticked for other lessons wait beside my week until they are sent.
    if (mode !== 'swap' && ticks.length) side = html`<div class="tt-sidecol">${side}<${Card} cls="tt-side tt-swapside" title=${X.mine.swapTitle}>
      ${chosen(ticks)}
      <${Note} tag=${tag} setTag=${setTag} memo=${reason} setMemo=${setReason} />
      <div class="tt-acts"><${Btn} primary disabled=${p.off} onClick=${send}>${X.mine.swapSend}${ticks.length > 1 ? ' ' + ticks.length : ''}<//></div><//></div>`;

    if (mode !== 'swap' && postCard) side = html`<div class="tt-sidecol">${side}${postCard}</div>`;

    const nextDay = next && (next.day === v.today ? '' : next.day === C.add(v.today, 1) ? X.mine.tomorrow + ' ' : C.mdw(next.day) + ' ');
    return html`<${Card} cls="tt-next"><div class="tt-nextline"><${Sub}>${X.mine.next}<//>
        ${next ? html`<span class="tt-nextbig">${nextDay}${X.period(next.period)} ${C.hm(next.startAt)}</span><span>${classLong(next)} · ${next.subject} · ${next.room}</span>`
          : html`<span>${X.mine.nextNone}</span>`}
        <span class="tt-sp"></span>
        ${counts.req ? html`<${Sub}>${X.mine.toAnswer(counts.answer, counts.claim)}<//><button type="button" class="tt-link" onClick=${() => p.go('req')}>${X.mine.openReq}</button>` : null}
      </div><//>
      <div class="tt-cols tt-wide">${grid}${side}</div>${failPop}`;
  }

  /* ---------- 학급 시간표: every class of the school, and beside it a teacher or a room (week-02, day-17) ----------
     A session the server treats as a phone keeps the classes it teaches (cover-28). */
  function ClassWeek({ p }) {
    const [kind, setKind] = useState('class');
    return p.v.phone ? html`<${OwnClass} p=${p} />` : html`<${TT.View.School} p=${p} kind=${kind} setKind=${setKind} />`;
  }
  function OwnClass({ p }) {
    const { v, week } = p;
    const classes = C.myClasses(v);
    const [chosen, setChosen] = useState('');
    const key = classes.includes(chosen) ? chosen : classes.includes(p.homeClass) ? p.homeClass : classes[0] || '';
    if (!v.term || !v.edition) return html`<${Nothing} p=${p} />`;
    if (!key) return html`<${Empty}>${X.cls.none}<//>`;
    const [grade, group] = key.split('-').map(Number);
    const lessons = C.inWeek(C.classLessons(v, key), week), changed = C.changedIds(v), home = C.homeRooms(v.classSchedule || []);
    return html`<${Card}>
        <${WeekHead} v=${v} week=${week} move=${p.move} />
        <div class="tt-week tt-week2">
          ${classes.length > 1 ? html`<select class="tt-select" aria-label=${X.cls.pick} value=${key} onChange=${e => setChosen(e.currentTarget.value)}>
            ${classes.map(k => { const [g, n] = k.split('-').map(Number); return html`<option value=${k}>${X.classOf(g, n)}</option>`; })}</select>`
            : html`<b>${X.classOf(grade, group)}</b>`}
          ${key === p.homeClass ? html`<${Sub}>${X.cls.home}<//>` : null}
        </div>
        <${Grid} small week=${week} today=${v.today} periods=${C.periods(lessons)} ...${C.gridTimes(lessons, week, v.today)} cell=${(day, period) => {
          const l = lessons.find(x => x.day === day && x.period === period);
          if (!l) return null;
          const more = (l.assistants || []).length;
          return { b: l.subject, s: [l.teacherName + (more ? ' 외 ' + more : ''), C.awayRoom(home, l)].filter(Boolean).join(' · '),
            tags: changed.has(l.id) ? [{ t: X.tag.changed, tone: 'b' }] : [], cls: changed.has(l.id) ? 'chg' : '' };
        }} />
      <//>`;
  }

  /* ---------- 교환·보강 ---------- */
  // The word and the colour of a request's state for this person. Green only for what is public now.
  function stateOf(v, r) {
    const S = X.req.state, me = v.me.id;
    if (r.kind === 'swap') {
      // An exchange: nobody approves or rejects it. It waits for consents, then for [처리]; what cannot be done is 처리불가.
      const W = SW.state, mine = r.actor === me;
      switch (r.state || r.status) {
        case 'waiting': case 'pending': return r.canReply ? { text: W.myConsent, tone: 'warn' } : { text: W.otherConsent };
        case 'agreed': return { text: W.agreed };
        case 'asked': return { text: W.asked };
        case 'offered': return mine ? { text: W.offered, tone: 'warn' } : { text: W.offeredDesk };
        case 'approved': return { text: W.approved };
        case 'done': case 'published': return { text: W.done, tone: 'ok' };
        case 'unable': case 'stale': return { text: W.unable, tone: 'warn' };
        case 'refused': case 'rejected': return { text: W.refused };
        default: return { text: W[r.state] || S[r.status] || r.status };
      }
    }
    // A cover: the 수업계 starts a 모집, a teacher takes it (first press wins), the 수업계 handles it (cover-11 to -14).
    switch (r.status) {
      case 'pending': case 'expired': return { text: S.expired };
      case 'recruiting': return r.canReply ? { text: S.asked, tone: 'warn' } : { text: S.recruiting, tone: r.canClaim ? 'warn' : '' };
      case 'reserved': case 'taken': return { text: r.teacher === me ? S.takenMine : S.taken };
      case 'approved': return { text: S.approved };
      case 'published': return { text: S.published, tone: 'ok' };
      case 'stale': return { text: S.stale, tone: 'warn' };
      default: return { text: S[r.status] || r.status };
    }
  }
  const lessonLine = l => [slotOf(l), classLabel(l) + ' ' + l.subject, l.room].join(' · ');
  // One line for an exchange: two lessons side by side; more lessons by their number and the teachers.
  function describe(v, r) {
    if (r.kind === 'cover') return lessonLine(r.lesson);
    const moves = C.movesOf(r), me = v.me.id;
    if (r.unmatched || moves.length < 2) return [lessonLine(r.lesson), SW.unmatched].join(' · ');
    if (moves.length > 2) return [SW.several(moves.length), [...new Set(moves.map(m => m.lesson.teacherName))].join(' · '), slotOf(r.lesson)].join(' · ');
    const mine = moves.find(m => C.teaches(m.lesson, me))?.lesson, theirs = mine && moves.find(m => m.lesson !== mine).lesson;
    if (!mine) return moves.map(m => m.lesson.teacherName + ' ' + classLabel(m.lesson) + ' ' + m.lesson.subject + ' ' + slotOf(m.lesson)).join(' ↔ ');
    return [X.req.teacherOf(theirs.teacherName) + ' · ' + classLabel(theirs) + ' ' + theirs.subject + ' ' + slotOf(theirs),
      X.req.mineWord + ' ' + mine.subject + ' ' + slotOf(mine)].join(' ↔ ');
  }
  // What every reader of an exchange sees: the moves, who consented, the reason, and why it cannot be done.
  function SwapFacts({ v, r }) {
    const ended = ['published', 'corrected', 'cancelled'].includes(r.status);
    const consents = r.consents || [];
    const note = noteOf(r), by = (C.lessonsOf(r).find(l => l.id === r.why?.lesson) || null);
    return html`<${BA} head=${ended ? [X.ba.what, X.ba.before, X.ba.after] : null} rows=${moveRows(C.movesOf(r))} />
      ${consents.length ? html`<div class="tt-picks">${consents.map(a => html`<span>${a.teacherName} <${Chip} tone=${a.answer === true ? 'ok' : a.answer === false ? 'warn' : ''}>${a.answer === true ? SW.consented : a.answer === false ? SW.refused : SW.waiting}<//></span>`)}</div>` : null}
      ${note ? html`<p class="tt-sub tt-cut" title=${note}>${X.req.reason}: ${note}</p>` : null}
      ${r.status === 'stale' ? html`<${Why} tone="warn">${[whyText(r.why?.code), by ? slotOf(by) + ' ' + by.subject : ''].filter(Boolean).join(' · ')}<//>` : null}
      ${r.cancelReason ? html`<p class="tt-sub">${SW.cancelDone}: ${r.cancelReason}</p>` : null}`;
  }
  function RequestBody({ p, r }) {
    const { v } = p, me = v.me.id;
    const ended = ['published', 'corrected'].includes(r.status);
    const round = r.round ? { round: r.round } : {};
    if (r.kind === 'swap') {
      // The time my own lesson goes to: my own exam supervision there is mine to know (nobody else is told of it).
      const mine = C.movesOf(r).find(m => m.to && C.teaches(m.lesson, me));
      const duty = mine && C.going(r) && (v.planner?.myDuties || []).some(d => d.day === mine.to.day && d.period === mine.to.period);
      const mineAsk = r.actor === me, offers = mineAsk && r.state === 'offered' ? r.offers || [] : [];
      const use = moves => p.run('swap', { requests: [{ moves: moves.map(m => ({ lesson: m.lesson.id, to: m.to })) }], from: r.id }, X.mine.swapSent(1), { conflict: SW.unable });
      return html`<${SwapFacts} v=${v} r=${r} />
        ${duty ? html`<${Why} tone="warn">${X.req.overlapDuty(slotOf(mine.to))}<//>` : null}
        ${offers.length ? html`<h4 class="tt-h4">${SW.offers}</h4>${offers.map((o, i) => html`<div class="tt-offer" key=${i}><${BA} rows=${moveRows(o)} />
          <div class="tt-rowb"><${Btn} disabled=${p.off} onClick=${() => use(o)}>${SW.useOffer}<//></div></div>`)}` : null}
        <div class="tt-rowb">
          ${r.canWithdraw ? html`<${Btn} disabled=${p.off} onClick=${() => p.run('withdraw', { id: r.id }, X.req.sent.withdraw)}>${X.req.withdrawRequest}<//>` : null}
          ${r.canBack ? html`<${Btn} disabled=${p.off} onClick=${() => p.run('reply', { id: r.id, back: true }, SW.sent.back)}>${SW.back}<//>` : null}
          ${r.canReply ? html`<${Btn} disabled=${p.off} onClick=${() => p.run('reply', { id: r.id, accept: false }, SW.sent.no)}>${SW.refuse}<//>
            <${Btn} primary disabled=${p.off} onClick=${() => p.run('reply', { id: r.id, accept: true }, SW.sent.yes)}>${SW.consent}<//>` : null}
        </div>`;
    }
    // A 모집 (cover-11 to -14): the first teacher who presses [맡을게요] has it; the reason of the absence is not shown.
    const l = r.lesson, taker = r.teacher === me && ['taken', 'reserved'].includes(r.status);
    const take = async () => {
      const done = await p.write('claim', { id: r.id, round: r.round });
      if (done.ok) p.say(X.req.sent.take);
      else if (!['lost', 'gone', 'signin'].includes(done.error)) p.say(done.detail?.why === 'filled' ? X.req.filled : p.words(done.error));
    };
    return html`<${KV} rows=${[[X.mine.when, whenOf(l)], [X.mine.klass, classLong(l) + ' · ' + l.subject], [X.mine.room, l.room],
        C.teaches(l, me) ? null : [X.mine.teacher, r.absentName || l.teacherName],
        r.teacherName ? [X.req.substitute, r.teacherName] : null]} />
      ${r.status === 'stale' && r.why ? html`<${Why} tone="warn">${X.req.staleWhy[r.why.code || r.why] || X.req.state.stale}<//>` : null}
      <div class="tt-rowb">
        ${r.canWithdraw && (taker || r.actor === me) ? html`<${Btn} disabled=${p.off} onClick=${() => p.run('withdraw', { id: r.id, ...round }, X.req.sent.withdraw)}>${taker ? X.req.withdrawTake : X.req.withdrawRequest}<//>` : null}
        ${r.canReply ? html`<${Btn} disabled=${p.off} onClick=${() => p.run('reply', { id: r.id, accept: false, ...round }, X.req.sent.reply)}>${X.req.cannot}<//>
          <${Btn} primary disabled=${p.off} onClick=${() => p.run('reply', { id: r.id, accept: true, ...round }, X.req.sent.take)}>${X.req.willDo}<//>` : null}
        ${r.canClaim && !r.canReply ? html`<${Btn} primary disabled=${p.off} onClick=${take}>${X.req.willDo}<//>` : null}
      </div>`;
  }
  function Requests({ p }) {
    const { v } = p;
    const [open, setOpen] = useState(p.arg?.request || '');
    const [showEnded, setShowEnded] = useState(false);
    const lists = C.requestLists(v);
    useEffect(() => { if (p.arg?.request) setOpen(p.arg.request); }, [p.arg]);
    useEffect(() => { if (open && lists.ended.some(r => r.id === open)) setShowEnded(true); }, [open]);
    if (!v.term) return html`<${Nothing} p=${p} />`;
    const row = r => {
      const state = stateOf(v, r);
      return html`<${Row} key=${r.id} open=${open === r.id} toggle=${() => setOpen(open === r.id ? '' : r.id)} kind=${X.req[r.kind]} text=${describe(v, r)}
        chips=${html`<${Chip} tone=${state.tone}>${state.text}<//>`} time=${C.stamp(r.at)}>
        <${RequestBody} p=${p} r=${r} /><//>`;
    };
    if (!lists.answer.length && !lists.recruiting.length && !lists.going.length && !lists.ended.length) return html`<${Empty}>${X.req.emptyAll}<//>`;
    const list = (title, rows, blank) => html`<${Card} title=${title} small=${rows.length || ''}>
      ${rows.length ? html`<${Pages} rows=${rows} draw=${row} arrows label=${title + ' 쪽'} focus=${open} />` : html`<p class="tt-sub">${blank}</p>`}<//>`;
    return html`${list(X.req.answer, lists.answer, X.req.emptyAnswer)}
      ${list(X.req.recruiting, lists.recruiting, X.req.emptyRecruit)}
      ${list(X.req.going, lists.going, X.req.emptyGoing)}
      ${lists.ended.length ? html`<${Card}>
        ${showEnded ? html`<h3 class="tt-h3">${X.req.ended}<small>${lists.ended.length}</small><span class="tt-sp"></span>
            <button type="button" class="tt-link" onClick=${() => setShowEnded(false)}>${X.req.endedLess}</button></h3>
          <${Pages} rows=${lists.ended} draw=${row} />`
          : html`<button type="button" class="tt-link" onClick=${() => setShowEnded(true)}>${X.req.endedMore(lists.ended.length)}</button>`}
      <//>` : null}`;
  }

  /* ---------- 알림: opening a row is reading it (exchange-23); there is nothing to confirm ---------- */
  function Notices({ p }) {
    const { v } = p;
    const [open, setOpen] = useState('');
    // The timetable's notices and those of 학교 업무 (`wk`) in one list, the newest first.
    const wk = p.wk || { rows: [], bad: false }, notices = [...(v.notices || []), ...wk.rows.map(n => ({ ...n, wk: true }))].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
    const unread = wk.bad ? html`<${Card}><${Why} tone="warn">${X.notice.workBad}<//><//>` : null;
    if (!notices.length) return unread || html`<${Empty}>${X.notice.empty}<//>`;
    const toggle = n => {
      const opening = open !== n.id;
      setOpen(opening ? n.id : '');
      // Opening a row is reading it. A failure only leaves it unread.
      if (opening && !n.readAt && n.wk) p.seenWork(n.id);
      else if (opening && !n.readAt && !p.off) p.write('ack', { id: n.id });
    };
    // The lessons a change touched.
    const lessons = n => {
      const ids = [...new Set([...(n.before || []), ...(n.after || [])].map(l => l.id))];
      const find = (rows, id) => (rows || []).find(l => l.id === id);
      // A homeroom teacher reads who teaches them; a cover names who covers and whose lesson it is (cover-19).
      const named = ['homeroom', 'coverSet', 'coverCancel'].includes(n.kind);
      const show = (l, subject) => [slotOf(l), subject ? l.subject : '', named ? C.team(l).map(a => a.teacherName).filter(Boolean).join(' · ') : '',
        l.cover?.absent?.teacherName ? X.mine.coveredFor + ' ' + l.cover.absent.teacherName : '', l.room].filter(Boolean).join(' · ');
      const rows = ids.map(id => {
        const b = find(n.before, id), a = find(n.after, id), l = a || b;
        // A lesson whose subject changed (a cover with 자습) shows the subject on each side.
        const turned = !!a && !!b && a.subject !== b.subject;
        return [turned ? classLabel(l) : l.subject + ' · ' + classLabel(l), b ? show(b, turned) : X.ba.added, a ? show(a, turned) : X.ba.gone];
      });
      return rows.length ? html`<${BA} head=${[X.ba.what, X.ba.before, X.ba.after]} rows=${rows} />` : null;
    };
    const request = n => {
      const r = (v.requests || []).find(x => x.id === n.request);
      if (!r) return html`<p class="tt-sub">${X.notice.requestGone}</p>`;
      const state = stateOf(v, r);
      return html`<div class="tt-rowline"><b>${X.req[r.kind]}</b><span>${describe(v, r)}</span><span class="tt-sp"></span><${Chip} tone=${state.tone}>${state.text}<//>
        ${C.involves(v, r) ? html`<button type="button" class="tt-link" onClick=${() => p.go('req', { request: r.id })}>${X.notice.toRequest}</button>` : null}</div>`;
    };
    const changes = n => ['publish', 'homeroom', 'coverSet', 'coverCancel'].includes(n.kind);
    const replyLine = n => n.answer === 'yes' ? X.notice.line.replyYes : n.answer === 'no' ? X.notice.line.replyNo : n.answer === 'back' ? X.notice.line.replyBack : X.notice.line.reply;
    const body = n => {
      if (changes(n)) return html`${lessons(n)}${n.request ? request(n) : null}`;
      if (n.request) return request(n);
      return html`<p class="tt-sub">${X.notice.more[n.kind] || X.notice.line[n.kind] || ''}</p>`;
    };
    return html`${unread}<${Card}><${Pages} rows=${notices} draw=${n => {
        if (n.wk) return html`<${Row} key=${n.id} open=${open === n.id} toggle=${() => toggle(n)} kind=${n.title} text=${n.line || ''} bold=${!n.readAt} time=${C.stamp(n.at)}><${WorkNotice} p=${p} n=${n} /><//>`;
        const line = n.kind === 'homeroom' ? X.notice.line.homeroom(n.count || 0) : n.kind === 'reply' ? replyLine(n)
          : n.kind === 'times' ? X.notice.line.times + (n.day ? ' · ' + C.mdw(n.day) : '') : n.kind !== 'publish' ? X.notice.line[n.kind] || ''
          : (n.before || []).length ? X.notice.line.publish(n.count || 0) : X.notice.line.publishNew(n.count || 0);
        return html`<${Row} key=${n.id} open=${open === n.id} toggle=${() => toggle(n)} kind=${X.notice.kind[n.kind] || n.kind} text=${line} bold=${!n.readAt}
          time=${C.stamp(n.at)}>${body(n)}<//>`;
      }} /><//>`;
  }

  // A notice of a duty, opened: the own dates still to come (duty-10 「opening it shows all own places」), and who changed it.
  function WorkNotice({ p, n }) {
    const [got, setGot] = useState(n.kind === 'duty' ? null : []), ahead = useDuties(p, n.kind === 'exam');
    useEffect(() => { let live = true; if (n.kind === 'duty') p.workRead('dutyMine', { kind: n.ref?.page }).then(b => { if (live) setGot(b && Array.isArray(b.rows) ? b.rows : 'bad'); }); return () => { live = false; }; }, []);
    // 시험 감독 that changed ([감독표 업로드]): the own ones still to come.
    if (n.kind === 'exam') return html`<p class="tt-sub">${X.mine.postBy(n.by)}</p>${ahead === null ? html`<p class="tt-sub" role="status">${X.loading}</p>` : ahead === 'bad' ? html`<${Why} tone="warn">${X.mine.dutyBad}<//>`
      : ahead.length ? html`<${DutyLines} rows=${ahead} />` : html`<p class="tt-sub">${X.mine.dutyNone}</p>`}`;
    // 자료집계 that was not handed in when its date was over ([안 낸 분에게 알리기]): its answer in 학교 업무.
    if (n.kind === 'late') return html`<div class="tt-rowline"><span class="tt-sub">${X.mine.postBy(n.by)}</span><span class="tt-sp"></span>${p.openWork ? html`<button type="button" class="tt-link" onClick=${() => p.openWork(n.ref?.page || 'collect', n.ref?.id || '')}>${X.notice.toAnswer}</button>` : null}</div>`;
    // 동아리 명단, 자율동아리 지도 부탁: the page 「동아리」 of 학교 업무.
    if (n.ref?.page === 'club') return html`<div class="tt-rowline"><span class="tt-sub">${X.mine.postBy(n.by)}</span><span class="tt-sp"></span>${p.openWork ? html`<button type="button" class="tt-link" onClick=${() => p.openWork('club', '')}>${X.notice.toClub}</button>` : null}</div>`;
    return html`<p class="tt-sub">${X.mine.postBy(n.by)}</p>${got === null ? html`<p class="tt-sub" role="status">${X.loading}</p>` : got === 'bad' ? html`<${Why} tone="warn">${X.mine.postsBad}<//>`
      : got.map(r => html`<div class="tt-rowline tt-one" key=${r.id}><span class="tt-cut">${[C.mdw(r.day), r.start ? r.start + ' – ' + r.end : '', r.place].filter(Boolean).join(' ')}</span></div>`)}`;
  }

  /* ---------- 교실 예약 ---------- */
  function Rooms({ p }) {
    const { v, week } = p;
    const rooms = v.planner?.rooms || [], bookings = v.planner?.bookings || [];
    const [chosen, setChosen] = useState('');
    const [pick, setPick] = useState(null);          // { day, period } an empty cell, or { id } a booking of mine
    const [weeks, setWeeks] = useState(1);
    if (!v.term) return html`<${Nothing} p=${p} />`;
    if (!rooms.length) return html`<${Empty}>${X.room.none}<//>`;
    const room = rooms.find(r => r.name === chosen) || rooms[0];
    const rows = C.inWeek(bookings.filter(b => b.room === room.name), week);
    // Lessons in this room that this person's answer holds (own classes; every lesson for a manager). The rest is the server's to refuse.
    const flat = s => String(s || '').replace(/\s/g, '').toLowerCase();
    const known = new Map();
    for (const l of [...(v.classSchedule || []), ...(v.published || [])]) if (flat(l.room) === flat(room.name)) known.set(l.id, l);
    const lessons = C.inWeek([...known.values()], week);
    // The server refuses a booking at a time when the person who books has a lesson or a duty: such a cell is not offered.
    const mineThen = [...C.inWeek(v.personal || [], week), ...C.inWeek(v.planner?.myDuties || [], week)];
    const busy = (day, period) => mineThen.some(x => x.day === day && x.period === period);
    const mine = pick?.id ? bookings.find(b => b.id === pick.id && b.mine) : null;
    const slot = pick && !pick.id ? pick : null;
    const book = async () => {
      const done = await p.run('booking', { room: room.name, day: slot.day, period: slot.period, weeks },
        weeks > 1 ? X.room.bookedN(weeks) : X.room.booked1, { conflict: X.room.conflict });
      if (done.ok) { setPick(null); setWeeks(1); }
    };
    const cancel = async () => {
      const done = await p.run('bookingCancel', { id: mine.id }, X.room.cancelled);
      if (done.ok) setPick(null);
    };
    const side = mine ? html`<${Card} cls="tt-side" title=${X.room.mine}>
        <${KV} rows=${[[X.room.pick, mine.room], [X.room.when, slotOf(mine)]]} />
        <div class="tt-acts"><${Btn} disabled=${p.off} onClick=${cancel}>${X.room.cancelBooking}<//></div><//>`
      : slot ? html`<${Card} cls="tt-side" title=${X.room.panel}>
        <${KV} rows=${[[X.room.pick, room.name], [X.room.when, slotOf(slot)],
          [X.room.repeat, html`<select class="tt-select" aria-label=${X.room.repeat} value=${weeks} onChange=${e => setWeeks(Number(e.currentTarget.value))}>
            ${Array.from({ length: 16 }, (_, i) => html`<option value=${i + 1}>${i ? X.room.weeks(i + 1) : X.room.once}</option>`)}</select>`]]} />
        <div class="tt-acts"><${Btn} primary disabled=${p.off} onClick=${book}>${X.room.book}<//></div>
        <div class="tt-line"></div><p class="tt-sub">${X.room.note}</p><//>`
      : html`<${Card} cls="tt-side" title=${X.room.panel}><p class="tt-sub">${X.room.panelHint}</p><//>`;
    return html`<div class="tt-cols"><${Card}>
        <${WeekHead} v=${v} week=${week} move=${p.move} />
        <div class="tt-week tt-week2">
          ${rooms.length > 1 ? html`<select class="tt-select" aria-label=${X.room.pick} value=${room.name} onChange=${e => { setChosen(e.currentTarget.value); setPick(null); }}>
            ${rooms.map(r => html`<option value=${r.name}>${r.name}</option>`)}</select>` : html`<b>${room.name}</b>`}
          <${Sub}>${X.room.capacity(room.capacity)}<//>
        </div>
        <${Grid} small week=${week} today=${v.today} periods=${C.periods([...rows, ...lessons])} ...${C.gridTimes(lessons, week, v.today)} cell=${(day, period) => {
          const b = rows.find(x => x.day === day && x.period === period);
          const l = b ? null : lessons.find(x => x.day === day && x.period === period);
          if (l) return { b: X.room.lesson, s: classLabel(l) + ' ' + l.subject, cls: 'booked' };
          if (!b) return null;
          return b.mine ? { b: X.room.mine, cls: 'mineb', picked: pick?.id === b.id, label: slotOf(b) + ' ' + X.room.mine, pick: () => setPick(pick?.id === b.id ? null : { id: b.id }) }
            : { b: X.room.booked, cls: 'booked' };
        }} empty=${(day, period) => day < v.today || day < v.term.start || day > v.term.end || busy(day, period) ? null
          : { picked: slot?.day === day && slot?.period === period, label: slotOf({ day, period }) + ' ' + X.room.book,
            pick: () => setPick(slot?.day === day && slot?.period === period ? null : { day, period }) }} />
        <p class="tt-sub tt-legend">${X.room.legend}</p>
      <//>${side}</div>`;
  }

  TT.Mine = { Mine, ClassWeek, Requests, Notices, Rooms, Nothing, stateOf, describe, lessonLine,
    SwapFacts, Options, Note, noteBody, useFinder, whyText, cellWhy, moveRows, optionRows };
})();
