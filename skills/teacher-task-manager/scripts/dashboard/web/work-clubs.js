/* 학교 업무 › 동아리 (work.js pages; collection-19, 20, 21, 22, 25; pictures duty-screens/clubs.png, collection-19 가 · 나,
   collection-20 가, collection-22 가). Three pages:
     clubs       the person in charge: the club table and [신청 예약]; from the opening on 신청 현황 (추첨: 추첨 결과 after [마감]) with the
                 students who have no club; a club's row opens its students, who can be moved to another club
     free-clubs  the person in charge: 신청 기간 and the list of 자율동아리
     club        지도교사 and 담임: 내 동아리 명단 (먼저 뽑을 학생 until the opening), 우리 반 명단, 자율동아리 지도 부탁

   Server: src/work/clubs.js. Reads clubRead, clubMine, clubPupils { club }; writes clubSet, clubBook, clubPlace, clubClose, clubPick,
   freeSet, freeAnswer. C7: one press is one request id and is never sent again; after every write the page reads again. C6: a read
   that failed is said so and the last answer stays. Numbers of an open application are the ones of the last read (↻). */
(function () {
  'use strict';
  const { h } = window.preact;
  const { useState, useEffect } = window.preactHooks;
  const P = window.TMTT.Parts, C = window.TMTT.Core, W = window.TMWire;
  const { html, Btn, Chip, Popup, More } = P;
  const { ask, send, lost, useRead, useFrame, saveTable } = window.TMWork;
  const { useAsk, Said } = window.TMWorkForms;
  const T = {
    title: '동아리', count: n => '동아리 ' + n + '개', role: me => me + ' · 동아리 담당자', paste: '엑셀에서 붙여 넣기', add: '동아리 추가', edit: '동아리 고치기', excel: '엑셀', log: '기록',
    club: '동아리', name: '동아리 이름', adviser: '지도교사', capacity: '정원', place: '장소', picked: '먼저 뽑은 학생', none: '없음', n: n => n + '명', empty: '아직 동아리가 없어요.',
    way: '신청 방법', first: '선착순', draw: '추첨', opens: '신청 시작', day: '신청 시작 날짜', time: '신청 시작 시각', book: '신청 예약', booked: '예약됨', bookDone: '신청을 예약했어요.',
    status: '신청 현황', result: '추첨 결과', applied: (n, of) => '신청 ' + n + ' / ' + of, close: '마감', closed: '마감됨', taken: '신청', full: '가득 참', wish1: '1지망', lots: '추첨', drew: n => n + '명 뽑음',
    not: '아직 신청하지 않은 학생', left: '배정하지 못한 학생', allApplied: '모든 학생이 신청했어요.', allPlaced: '모든 학생이 동아리에 배정됐어요.', pick: '고르기', out: '배정 안 됨', students: '학생 명단', noStudents: '아직 학생이 없어요.',
    klass: '반', number: '번호', who: '이름', grade: '학년', cancel: '취소', save: '저장', ok: '확인', shut: '닫기', del: '삭제',
    ask: '신청을 마감할까요?', askDraw: '신청을 마감하고 추첨할까요?', askLine: '마감하면 학생이 신청하거나 취소할 수 없어요.', closeDone: '신청을 마감했어요.', drawDone: '추첨을 마쳤어요.', moved: '저장했어요.', saved: '동아리를 저장했어요.',
    needName: '동아리 이름을 적어 주세요.', needCapacity: '정원은 1 이상의 숫자로 적어 주세요.', twice: '같은 이름의 동아리가 이미 있어요.', taking: '동아리에 있는 학생 수보다 정원을 적게 할 수 없어요.', wanted: '학생이 신청한 동아리는 삭제할 수 없어요.', hasStudents: '학생이 있는 동아리는 삭제할 수 없어요.',
    needTime: '신청 시작 날짜와 시각을 정해 주세요.', past: '신청 시작은 지금부터 이번 학년도 안에서 정해 주세요.', opened: '신청이 이미 시작되어 바꿀 수 없어요.', isFull: '정원이 찬 동아리예요.', closedNow: '마감된 신청이에요.', early: '신청이 아직 시작되지 않았어요.',
    stale: '다른 곳에서 바뀐 내용이 있어 다시 읽었어요.', lost: '저장됐는지 확인하지 못했어요. 지금 저장된 내용을 다시 읽었어요.', refused: '저장하지 못했어요.', failed: '읽지 못했어요.', reading: '읽는 중…',
    here: '여기에 붙여 넣기', unread: '붙여 넣은 내용에서 동아리 표를 찾지 못했어요.', unused: '쓰지 않음', fresh: '새 동아리', changes: '바뀌는 동아리', noOne: '명단에 없음', again: '다시 붙여 넣기', nothing: '바꿀 내용이 없어요.',
    mine: '내 동아리 명단', ours: '우리 반 명단', notYet: '아직 신청 안 함', did: '신청함', student: '학생', toPick: '먼저 뽑을 학생', find: '이름 찾기', allClasses: '모든 반', elsewhere: '다른 동아리', pickDone: '먼저 뽑을 학생을 저장했어요.', most: n => '정원 ' + n + '명까지 고를 수 있어요.',
    free: '자율동아리', period: '신청 기간', from: '시작 날짜', to: '끝 날짜', periodDone: '신청 기간을 저장했어요.', badPeriod: '신청 기간을 확인해 주세요.', noFree: '아직 자율동아리가 없어요.', request: '자율동아리 지도 부탁', activity: '활동 내용', maker: name => '대표 ' + name, people: n => '학생 ' + n + '명',
    take: '맡기', refuse: '맡지 않기', took: '자율동아리 지도를 맡았어요.', refused2: '자율동아리 지도를 맡지 않기로 했어요.', state: { new: '보내기 전', asked: '지도교사 답 기다림', on: '등록', no: '맡지 않음' }, stateName: '상태',
    what: { added: '동아리 추가', changed: '동아리 고침', removed: '동아리 삭제', table: '동아리 표 바꿈', booked: '신청 예약', placed: '학생 옮김', left: '자리 비움', closed: '신청 마감', drawn: '신청 마감 · 추첨', free: '자율동아리 신청 기간' },
  };
  const wrong = reply => (lost(reply) ? T.lost : ({ stale: T.stale, taken: T.taking, twice: T.twice, opened: T.opened, past: T.past, full: T.isFull, closed: T.closedNow, early: T.early })[reply.body && reply.body.error] || T.refused);
  const classOf = s => s.grade + '-' + s.group;
  const clockText = text => { const m = /^(\d{1,2})\s*[:.]?\s*(\d{2})$/.exec(String(text).trim()); return m && Number(m[1]) < 24 && Number(m[2]) < 60 ? m[1].padStart(2, '0') + ':' + m[2] : ''; };
  const kst = iso => new Date(Date.parse(iso) + 9 * 3600000).toISOString();
  const heads = (sort, set, cols) => cols.map(c => h(W.sort.Head, { sort, k: c.k, label: c.label, cls: c.cls, cols: Object.fromEntries(cols.map(x => [x.k, x])), set }));
  const STUDENT_COLS = [{ k: 'klass', label: T.klass, type: 'num', first: 1, get: s => s.grade * 100 + s.group, cls: 'wk-w-no' }, { k: 'number', label: T.number, type: 'num', first: 1, get: s => s.number, cls: 'wk-w-no' }, { k: 'who', label: T.who, type: 'text', get: s => s.name }];
  const byCols = cols => Object.fromEntries(cols.map(c => [c.k, c]));

  // One write at a time; every one is followed by a read. `run` answers whether it was saved; what went wrong is said in the
  // popup that is open (`note`) or in a toast.
  function useWrite(p, read) {
    const [busy, setBusy] = useState(false), [note, setNote] = useState('');
    const run = async (action, payload, good, inPopup, why = wrong) => {
      setBusy(true); setNote('');
      const reply = await send(p.opts, action, payload), done = !!reply && reply.status === 200;
      await read(); setBusy(false);
      if (done) { if (good) p.say(good); } else if (inPopup) setNote(why(reply)); else p.say(why(reply));
      return done;
    };
    return { busy, note, setNote, run };
  }

  // 「고르기」: the clubs with a seat left; a full one stays, greyed.
  const ClubSelect = ({ clubs, value, none, set, disabled, label }) => html`<select class="tt-select wk-clubsel" aria-label=${label} value=${value || ''} disabled=${disabled} onChange=${e => { const v = e.target.value; e.target.value = value || ''; set(v); }}>
    <option value="" selected=${!value}>${none}</option>${clubs.map(c => html`<option key=${c.id} value=${c.id} selected=${c.id === value} disabled=${c.id !== value && c.taken >= c.capacity}>${c.name + (c.id !== value && c.taken >= c.capacity ? ' · ' + T.full : '')}</option>`)}</select>`;

  /* ---------- 동아리 추가, 고치기 ---------- */
  function ClubPop({ club, people, W: w, save, remove, close }) {
    const [f, setF] = useState(() => ({ name: club?.name || '', adviser: club?.adviser?.who || '', capacity: String(club?.capacity || ''), place: club?.place || '' }));
    const put = more => { setF({ ...f, ...more }); w.setNote(''); }, gone = club?.adviser?.gone ? [{ who: club.adviser.who, name: club.adviser.name + ' · ' + T.noOne }] : [];
    const go = () => {
      const capacity = Number(f.capacity);
      if (!f.name.trim()) return w.setNote(T.needName);
      if (!Number.isInteger(capacity) || capacity < 1 || capacity > 999) return w.setNote(T.needCapacity);
      return save({ ...(club ? { id: club.id } : {}), name: f.name.trim(), adviser: f.adviser || null, capacity, place: f.place.trim() });
    };
    return html`<${Popup} title=${club ? T.edit : T.add} busy=${w.busy} onClose=${close} foot=${html`<span class="wk-left">${club ? html`<${Btn} disabled=${w.busy || club.taken > 0} title=${club.taken > 0 ? T.hasStudents : null} onClick=${remove}>${T.del}<//>` : null}</span>
        <${Btn} disabled=${w.busy} onClick=${close}>${T.cancel}<//><${Btn} primary disabled=${w.busy} onClick=${go}>${T.save}<//>`}>
      <div class="wk-form">
        <label class="tt-field">${T.name}<input class="tt-input" maxlength="40" data-autofocus value=${f.name} onInput=${e => put({ name: e.target.value })} /></label>
        <label class="tt-field">${T.adviser}<select class="tt-select" value=${f.adviser} onChange=${e => put({ adviser: e.target.value })}><option value="" selected=${!f.adviser}>${T.none}</option>${[...gone, ...people].map(x => html`<option key=${x.who} value=${x.who} selected=${x.who === f.adviser}>${x.name}</option>`)}</select></label>
        <label class="tt-field">${T.capacity}<input class="tt-input" type="number" min="1" max="999" value=${f.capacity} onInput=${e => put({ capacity: e.target.value })} /></label>
        <label class="tt-field">${T.place}<input class="tt-input" maxlength="30" value=${f.place} onInput=${e => put({ place: e.target.value })} /></label>
      </div><p class="wk-note wk-say" role="alert">${w.note}</p><//>`;
  }

  /* ---------- 엑셀에서 붙여 넣기 ---------- */
  // A table with the column names, or without them (then the four columns in the order of the page). A club of the same name is
  // changed, any other is new; no club is taken off.
  const HEADS = { name: /^(동아리|동아리명|동아리이름|반이름|부서명)$/, adviser: /^(지도교사|담당교사|교사|지도교사명|담당|선생님)$/, capacity: /^(정원|인원|모집인원|최대인원)$/, place: /^(장소|활동장소|교실|강의실)$/ };
  function readTable(text) {
    const grid = text.replace(/\r/g, '').split('\n').map(l => l.split('\t').map(c => c.replace(/^"|"$/g, '').trim())).filter(r => r.some(Boolean)), width = Math.max(0, ...grid.map(r => r.length));
    const at = grid.findIndex(r => r.some(c => HEADS.name.test(c.replace(/\s/g, ''))) && r.some(c => HEADS.capacity.test(c.replace(/\s/g, '')))), cols = Array.from({ length: width }, (_, i) => { const c = at < 0 ? '' : (grid[at][i] || '').replace(/\s/g, ''); return Object.keys(HEADS).find(k => HEADS[k].test(c)) || ''; });
    return { grid: at < 0 ? grid : grid.slice(at + 1), cols: at >= 0 ? cols : width >= 4 ? cols.map((_, i) => ['name', 'adviser', 'capacity', 'place'][i] || '') : cols };
  }
  function rowsOf({ grid, cols }, clubs, people) {
    const i = Object.fromEntries(cols.map((k, n) => [k, n]).filter(([k]) => k)), rows = [], seen = new Set();
    if (i.name === undefined || i.capacity === undefined) return [];
    for (const r of grid) {
      const name = (r[i.name] || '').replace(/\s+/g, ' ').slice(0, 40), capacity = Number(/\d+/.exec(r[i.capacity] || '')?.[0]);
      if (!name || seen.has(name) || !Number.isInteger(capacity) || capacity < 1 || capacity > 999) continue;
      seen.add(name);
      const typed = i.adviser === undefined ? '' : (r[i.adviser] || '').replace(/\s|선생님|교사$/g, ''), found = typed ? people.filter(x => x.name.replace(/\s/g, '') === typed) : [], was = clubs.find(c => c.name === name);
      const adviser = found.length === 1 ? found[0].who : i.adviser === undefined && was ? was.adviser?.who || null : null, place = i.place === undefined ? was?.place || '' : (r[i.place] || '').slice(0, 30);
      const same = was && (was.adviser?.who || null) === adviser && was.capacity === capacity && was.place === place;
      rows.push({ ...(was ? { id: was.id } : {}), name, adviser, capacity, place, typed, unsure: !!typed && found.length !== 1, same });
    }
    return rows;
  }
  function PastePop({ clubs, people, W: w, save, close }) {
    const [got, setGot] = useState(null), rows = got ? rowsOf(got, clubs, people) : [], work = rows.filter(r => !r.same), ROLES = [['', T.unused], ['name', T.club], ['adviser', T.adviser], ['capacity', T.capacity], ['place', T.place]];
    const take = text => { if (!text.trim()) return; const t = readTable(text); if (!t.grid.length || !t.cols.length || t.cols.length < 2) { w.setNote(T.unread); return; } w.setNote(''); setGot(t); };
    const role = (c, v) => { w.setNote(''); setGot({ ...got, cols: got.cols.map((k, n) => (n === c ? v : k === v ? '' : k)) }); };
    const part = (title, list) => html`<section class="wk-group"><h5>${title}<small>${list.length}</small></h5><ul class="wk-list">${list.map(r => html`<li key=${r.name}><b title=${r.name}>${r.name}</b><span class="tt-sp"></span>${r.unsure ? html`<${Chip} tone="warn">${r.typed + ' · ' + T.noOne}<//>` : html`<span class="tt-sub">${people.find(x => x.who === r.adviser)?.name || ''}</span>`}<span class="tt-sub wk-w-cap">${T.n(r.capacity)}</span><span class="tt-sub wk-cut wk-w-room" title=${r.place}>${r.place}</span></li>`)}</ul></section>`;
    return html`<${Popup} title=${T.paste} size="mid" busy=${w.busy} onClose=${close} foot=${html`${got ? html`<span class="wk-left"><${Btn} disabled=${w.busy} onClick=${() => { setGot(null); w.setNote(''); }}>${T.again}<//></span>` : null}
        <${Btn} disabled=${w.busy} onClick=${close}>${T.cancel}<//><${Btn} primary disabled=${w.busy || !work.length} onClick=${() => save([...clubs.filter(c => !rows.some(r => r.id === c.id)).map(kept), ...rows.map(({ typed: _t, unsure: _u, same: _s, ...r }) => r)])}>${T.save}<//>`}>
      ${!got ? html`<textarea class="tt-input wk-paste" data-autofocus aria-label=${T.here} onPaste=${e => { e.preventDefault(); take(e.clipboardData.getData('text/plain')); }} onInput=${e => take(e.target.value)}></textarea>`
        : html`<div class="wk-change wk-pasted"><div class="wk-gridwrap"><table class="wk-grid"><thead><tr>${got.cols.map((k, c) => html`<th key=${c}><select class="tt-select tt-short" aria-label=${ROLES.map(r => r[1]).join(' / ')} value=${k} onChange=${e => role(c, e.target.value)}>${ROLES.map(([v, t]) => html`<option key=${v} value=${v} selected=${v === k}>${t}</option>`)}</select></th>`)}</tr></thead>
            <tbody>${got.grid.slice(0, 3).map((r, n) => html`<tr key=${n}>${got.cols.map((_, c) => html`<td key=${c} title=${r[c] || ''}>${r[c] || ''}</td>`)}</tr>`)}</tbody></table></div>
          ${part(T.fresh, rows.filter(r => !r.id))}${part(T.changes, rows.filter(r => r.id && !r.same))}</div>`}
      <p class="wk-note wk-say" role="alert">${w.note || (got && !rows.length ? T.unread : got && !work.length ? T.nothing : '')}</p><//>`;
  }
  const kept = c => ({ id: c.id, name: c.name, adviser: c.adviser?.who || null, capacity: c.capacity, place: c.place });

  /* ---------- the students of a club, 기록, [마감] ---------- */
  function MembersPop({ d, club, W: w, place, edit, close }) {
    const [sort, setSort] = useState(null), list = W.sort.rows(d.students.filter(s => s.club === club.id), byCols(STUDENT_COLS), sort);
    return html`<${Popup} title=${club.name} size="mid" busy=${w.busy} onClose=${close} foot=${html`<span class="wk-left"><${Btn} disabled=${w.busy} onClick=${edit}>${T.edit}<//></span><${Btn} primary data-autofocus disabled=${w.busy} onClick=${close}>${T.shut}<//>`}>
      <div class="wk-bar wk-ahead"><span class="wk-cut">${club.adviser?.name || ''}</span><span class="tt-sub wk-cut">${club.place}</span><span class="tt-sp"></span><${Chip} tone=${club.taken >= club.capacity ? 'ok' : ''}>${club.taken + ' / ' + club.capacity}<//></div>
      <div class="wk-tablewrap wk-gather">${list.length ? html`<table class="wk-table"><thead><tr>${heads(sort, setSort, STUDENT_COLS)}<th class="wk-w-sel"></th></tr></thead>
        <tbody>${list.map(s => html`<tr key=${s.id}><td>${classOf(s)}</td><td>${s.number}</td><td title=${s.name}>${s.name}</td><td><${ClubSelect} label=${s.name + ' ' + T.club} clubs=${d.clubs} value=${s.club} none=${T.out} disabled=${w.busy} set=${v => place(s, v)} /></td></tr>`)}</tbody></table>` : html`<p class="wk-empty">${T.noStudents}</p>`}</div>
      <p class="wk-note wk-say" role="alert">${w.note}</p><//>`;
  }
  // The server writes the opening of 신청 as '2026-12-28 16:00' into the line; here it is a date like the others.
  const onDay = text => (text ? String(text).replace(/\b(\d{4}-\d\d-\d\d) (\d\d:\d\d)\b/g, (_, day, time) => C.mdw(day) + ' ' + time) : '');
  const LogPop = ({ log, close }) => html`<${Popup} title=${T.log} size="mid" onClose=${close} foot=${html`<${Btn} primary data-autofocus onClick=${close}>${T.shut}<//>`}>
    <ul class="wk-list wk-log wk-tall">${log.map((l, i) => { const text = [T.what[l.what] || '', onDay(l.to), onDay(l.from)].filter(Boolean).join(' · '); return html`<li key=${i}><span class="wk-where">${C.stamp(l.at)}</span><b>${l.by}</b><span class="wk-cut" title=${text}>${text}</span></li>`; })}</ul><//>`;
  const ClosePop = ({ way, W: w, go, close }) => html`<${Popup} title=${way === 'draw' ? T.askDraw : T.ask} busy=${w.busy} onClose=${close} foot=${html`<${Btn} disabled=${w.busy} onClick=${close}>${T.cancel}<//><${Btn} primary data-autofocus disabled=${w.busy} onClick=${go}>${T.close}<//>`}>
    <p>${T.askLine}</p><p class="wk-note wk-say" role="alert">${w.note}</p><//>`;

  /* ---------- the person in charge ---------- */
  function Book({ d, W: w, note }) {
    const at = d.round ? kst(d.round.opensAt) : '', [f, setF] = useState(null), v = f || { way: d.round?.way || 'first', day: at.slice(0, 10), time: at.slice(11, 16) || '16:00' };
    const put = more => { setF({ ...v, ...more }); w.setNote(''); };
    const go = async () => {
      const time = clockText(v.time);
      if (!v.day || !time) return w.setNote(T.needTime);
      if (await w.run('clubBook', { rev: d.rev, way: v.way, opensAt: v.day + 'T' + time }, T.bookDone, true)) setF(null);
      return undefined;
    };
    return html`<section class="tt-card wk-card wk-book"><div class="wk-bar">
      <span class="wk-lab">${T.way}</span>${[['first', T.first], ['draw', T.draw]].map(([k, text]) => html`<label class="wk-tick" key=${k}><input type="radio" name="wk-way" checked=${v.way === k} onChange=${() => put({ way: k })} /><span>${text}</span></label>`)}
      <span class="wk-lab">${T.opens}</span><input class="tt-input wk-date" type="date" aria-label=${T.day} min=${d.today} value=${v.day} onInput=${e => put({ day: e.target.value })} />
      <input class="tt-input wk-clock" inputmode="numeric" maxlength="5" aria-label=${T.time} value=${v.time} onInput=${e => put({ time: e.target.value })} onBlur=${() => { const t = clockText(v.time); if (t && t !== v.time) put({ time: t }); }} />
      ${d.round && !f ? html`<${Chip} tone="ok">${T.booked}<//>` : null}<span class="tt-sp"></span><span class="wk-note" role="alert" title=${note}>${note}</span><${Btn} primary disabled=${w.busy || !d.clubs.length} onClick=${go}>${T.book}<//></div></section>`;
  }
  function ClubsPage(p) {
    const R = useRead(() => ask(p.opts, 'clubRead'), b => Array.isArray(b.clubs) && Array.isArray(b.students)), d = R.data, w = { ...useWrite(p, R.read), say: p.say };
    const [pop, setPop] = useState(null), [sort, setSort] = useState(null), [sort2, setSort2] = useState(null), close = () => { setPop(null); w.setNote(''); }, open = what => { w.setNote(''); setPop(what); };
    useFrame(p, { busy: R.busy || w.busy, readAt: R.readAt, who: T.role(p.me), band: R.trouble ? { text: T.failed, again: true } : null, reload: R.read });
    if (!d) return R.busy ? html`<p class="tt-loading" role="status">${T.reading}</p>` : null;
    const state = d.round?.state || 'none', live = state === 'open' || state === 'closed', lots = d.round?.way === 'draw', closed = state === 'closed', club = pop && d.clubs.find(c => c.id === pop.id);
    // The server refuses a smaller 정원 and a club that is taken off with one word; which of the two it was is known here.
    const table = async (clubs, why) => { if (await w.run('clubSet', { rev: d.rev, clubs }, T.saved, true, why)) close(); };
    const untable = id => table(d.clubs.filter(c => c.id !== id).map(kept), r => (!lost(r) && r.body && r.body.error === 'taken' ? T.wanted : wrong(r)));
    const saveOne = row => table(row.id ? d.clubs.map(c => (c.id === row.id ? row : kept(c))) : [...d.clubs.map(kept), row]);
    const place = (s, to) => w.run('clubPlace', { student: s.id, club: to || null, was: s.club }, T.moved, !!pop);
    const waiting = d.students.filter(s => !s.club && !(lots && !closed && s.wished)), applied = d.students.length - waiting.length;
    const excel = () => (live ? saveTable(p.opts, p.say, T.title, T.title + ' ' + d.year + '.xlsx', [[T.grade, T.klass, T.number, T.who, T.club], ...d.students.map(s => [s.grade, s.group, s.number, s.name, d.clubs.find(c => c.id === s.club)?.name || ''])])
      : saveTable(p.opts, p.say, T.title, T.title + ' ' + d.year + '.xlsx', [[T.club, T.adviser, T.capacity, T.place, T.picked], ...d.clubs.map(c => [c.name, c.adviser?.name || '', c.capacity, c.place, c.picked])]));
    const cols = [{ k: 'name', label: T.club, type: 'text', get: c => c.name, draw: c => c.name }, { k: 'adviser', label: T.adviser, type: 'text', cls: 'wk-w-adv', get: c => c.adviser?.name || null, draw: c => (c.adviser?.gone ? html`<${Chip} tone="warn">${c.adviser.name + ' · ' + T.noOne}<//>` : c.adviser?.name || '') },
      ...(!live ? [{ k: 'capacity', label: T.capacity, type: 'num', cls: 'wk-w-cap', get: c => c.capacity, draw: c => c.capacity }, { k: 'place', label: T.place, type: 'text', cls: 'wk-w-room', get: c => c.place || null, draw: c => c.place },
          { k: 'picked', label: T.picked, type: 'num', cls: 'wk-w-got2', get: c => c.picked, draw: c => (c.picked ? html`<${Chip} tone="blue">${T.n(c.picked)}<//>` : html`<span class="tt-sub">${T.none}</span>`) }]
        : lots ? [{ k: 'first', label: T.wish1, type: 'num', cls: 'wk-w-cap', get: c => c.first, draw: c => c.first }, { k: 'capacity', label: T.capacity, type: 'num', cls: 'wk-w-cap', get: c => c.capacity, draw: c => c.capacity },
          ...(closed ? [{ k: 'taken', label: T.lots, type: 'num', cls: 'wk-w-got2', get: c => c.taken, draw: c => html`${c.taken + ' / ' + c.capacity}${c.drawn ? html` <${Chip} tone="warn">${T.drew(c.capacity - c.picked)}<//>` : null}` }] : [])]
        : [{ k: 'taken', label: T.taken, type: 'num', cls: 'wk-w-got2', get: c => c.taken, draw: c => html`${c.taken + ' / ' + c.capacity}${c.taken >= c.capacity ? html` <${Chip} tone="ok">${T.full}<//>` : null}` }])];
    const rows = W.sort.rows(d.clubs, byCols(cols), sort), rest = W.sort.rows(waiting, byCols(STUDENT_COLS), sort2);
    return html`<div class="wk-clubs">
      <section class="tt-card wk-card"><div class="wk-bar"><h3 class="tt-h3">${!live ? T.count(d.clubs.length) : lots && closed ? T.result : T.status}</h3>
          ${live ? html`<${Chip} tone="ok">${T.applied(applied, d.students.length)}<//>` : null}${closed ? html`<${Chip}>${T.closed}<//>` : null}<span class="tt-sp"></span>
          ${!live ? html`<${Btn} disabled=${w.busy} onClick=${() => open({ kind: 'paste' })}>${T.paste}<//>` : null}
          <${More} items=${[{ text: T.add, run: () => open({ kind: 'club' }) }, { text: T.excel, run: excel }, { text: T.log, run: () => open({ kind: 'log' }) }]} />
          ${state === 'open' ? html`<${Btn} primary disabled=${w.busy} onClick=${() => open({ kind: 'close' })}>${T.close}<//>` : null}</div>
        <div class="wk-tablewrap">${rows.length ? html`<table class="wk-table"><thead><tr>${heads(sort, setSort, cols)}</tr></thead><tbody>${rows.map(c => html`<tr key=${c.id} class="can" onClick=${() => open({ kind: live ? 'members' : 'club', id: c.id })}>
          ${cols.map((k, i) => html`<td key=${k.k} title=${String(k.get(c) ?? '')}>${i ? k.draw(c) : html`<button type="button" class="wk-name">${k.draw(c)}</button>`}</td>`)}</tr>`)}</tbody></table>` : html`<p class="wk-empty">${T.empty}</p>`}</div></section>
      ${!live ? html`<${Book} d=${d} W=${w} note=${pop ? '' : w.note} />` : html`<section class="tt-card wk-card"><div class="wk-bar"><h3 class="tt-h3">${closed ? T.left : T.not}</h3><b class="wk-num">${waiting.length}</b></div>
        <div class="wk-tablewrap">${rest.length ? html`<table class="wk-table"><thead><tr>${heads(sort2, setSort2, STUDENT_COLS)}<th class="wk-w-sel"></th></tr></thead><tbody>${rest.map(s => html`<tr key=${s.id}><td>${classOf(s)}</td><td>${s.number}</td><td title=${s.name}>${s.name}</td>
          <td><${ClubSelect} label=${s.name + ' ' + T.club} clubs=${d.clubs} value="" none=${T.pick} disabled=${w.busy} set=${v => { if (v) place(s, v); }} /></td></tr>`)}</tbody></table>` : html`<p class="wk-empty">${closed ? T.allPlaced : T.allApplied}</p>`}</div></section>`}
      ${pop?.kind === 'paste' ? html`<${PastePop} clubs=${d.clubs} people=${d.people} W=${w} save=${table} close=${close} />` : null}
      ${pop?.kind === 'club' && (!pop.id || club) ? html`<${ClubPop} key=${pop.id || 'new'} club=${club} people=${d.people} W=${w} save=${saveOne} remove=${() => untable(pop.id)} close=${close} />` : null}
      ${pop?.kind === 'members' && club ? html`<${MembersPop} d=${d} club=${club} W=${w} place=${place} edit=${() => { open({ kind: 'club', id: club.id }); }} close=${close} />` : null}
      ${pop?.kind === 'log' ? html`<${LogPop} log=${d.log} close=${close} />` : null}
      ${pop?.kind === 'close' ? html`<${ClosePop} way=${d.round?.way} W=${w} go=${async () => { if (await w.run('clubClose', {}, lots ? T.drawDone : T.closeDone, true)) close(); }} close=${close} />` : null}</div>`;
  }

  /* ---------- 자율동아리 ---------- */
  const FREE_COLS = [{ k: 'name', label: T.free, type: 'text', get: f => f.name }, { k: 'adviser', label: T.adviser, type: 'text', cls: 'wk-w-adv', get: f => f.adviser.name }, { k: 'n', label: T.student, type: 'num', cls: 'wk-w-cap', get: f => f.students.length }, { k: 'state', label: T.stateName, type: 'text', cls: 'wk-w-got2', get: f => T.state[f.state] }];
  const toneOf = state => ({ on: 'ok', asked: 'warn' })[state] || '';
  function FreePop({ f, W: w, answer, close }) {
    const asked = !!answer && f.state === 'asked';
    return html`<${Popup} title=${f.name} size="mid" busy=${w?.busy} onClose=${close} foot=${asked ? html`<${Btn} disabled=${w.busy} onClick=${() => answer(false)}>${T.refuse}<//><${Btn} primary disabled=${w.busy} onClick=${() => answer(true)}>${T.take}<//>` : html`<${Btn} primary data-autofocus onClick=${close}>${T.shut}<//>`}>
      <div class="wk-bar wk-ahead"><span class="wk-cut">${f.adviser.name}</span><span class="tt-sub wk-cut">${T.maker(f.maker)}</span><span class="tt-sp"></span><${Chip} tone=${toneOf(f.state)}>${T.state[f.state]}<//></div>
      <div class="wk-freebody"><h5>${T.activity}</h5><p>${f.activity}</p><h5>${T.people(f.students.length)}</h5><p>${f.students.join(', ')}</p></div><p class="wk-note wk-say" role="alert">${w?.note || ''}</p><//>`;
  }
  function FreePage(p) {
    const R = useRead(() => ask(p.opts, 'clubRead'), b => Array.isArray(b.frees)), d = R.data, w = useWrite(p, R.read), [draft, setDraft] = useState(null), [sort, setSort] = useState(null), [open, setOpen] = useState('');
    useFrame(p, { busy: R.busy || w.busy, readAt: R.readAt, who: T.role(p.me), band: R.trouble ? { text: T.failed, again: true } : null, reload: R.read });
    if (!d) return R.busy ? html`<p class="tt-loading" role="status">${T.reading}</p>` : null;
    const v = draft || d.free || { from: '', to: '' }, rows = W.sort.rows(d.frees, byCols(FREE_COLS), sort), f = d.frees.find(x => x.id === open);
    const save = async () => { if (!v.from || !v.to || v.from > v.to) { p.say(T.badPeriod); return; } if (await w.run('freeSet', { free: { from: v.from, to: v.to } }, T.periodDone)) setDraft(null); };
    const excel = () => saveTable(p.opts, p.say, T.free, T.free + ' ' + d.year + '.xlsx', [[T.free, T.adviser, T.activity, T.stateName, T.student], ...rows.flatMap(x => (x.students.length ? x.students : ['']).map(s => [x.name, x.adviser.name, x.activity, T.state[x.state], s]))]);
    return html`<div class="wk-clubs"><section class="tt-card wk-card"><div class="wk-bar"><span class="wk-lab">${T.period}</span><input class="tt-input wk-date" type="date" aria-label=${T.from} value=${v.from} onInput=${e => setDraft({ ...v, from: e.target.value })} /><i>~</i>
        <input class="tt-input wk-date" type="date" aria-label=${T.to} min=${v.from} value=${v.to} onInput=${e => setDraft({ ...v, to: e.target.value })} /><${Btn} primary disabled=${w.busy || !draft} onClick=${save}>${T.save}<//><span class="tt-sp"></span><${Btn} disabled=${!d.frees.length} onClick=${excel}>${T.excel}<//></div>
      <div class="wk-tablewrap">${rows.length ? html`<table class="wk-table"><thead><tr>${heads(sort, setSort, FREE_COLS)}</tr></thead><tbody>${rows.map(x => html`<tr key=${x.id} class="can" onClick=${() => setOpen(x.id)}><td title=${x.name}><button type="button" class="wk-name">${x.name}</button></td><td title=${x.adviser.name}>${x.adviser.name}</td><td>${T.n(x.students.length)}</td>
        <td><${Chip} tone=${toneOf(x.state)}>${T.state[x.state]}<//></td></tr>`)}</tbody></table>` : html`<p class="wk-empty">${T.noFree}</p>`}</div></section>${f ? html`<${FreePop} f=${f} close=${() => setOpen('')} />` : null}</div>`;
  }

  /* ---------- 지도교사 and 담임 ---------- */
  function PickPop({ p, club, W: w, save, close }) {
    const got = useAsk(p, 'clubPupils', { club: club.id }), [on, setOn] = useState(null), [klass, setKlass] = useState(''), [find, setFind] = useState('');
    const all = got && got.students ? got.students : [], now = on || new Set(all.filter(s => s.club === club.id).map(s => s.id)), max = got?.capacity || club.capacity, shown = all.filter(s => (!klass || classOf(s) === klass) && (!find.trim() || s.name.includes(find.trim())));
    const flip = s => { const n = new Set(now); if (!n.delete(s.id)) { if (n.size >= max) { w.setNote(T.most(max)); return; } n.add(s.id); } w.setNote(''); setOn(n); };
    return html`<${Popup} title=${club.name + ' · ' + T.toPick} size="mid" busy=${w.busy} onClose=${close} foot=${html`<${Btn} disabled=${w.busy} onClick=${close}>${T.cancel}<//><${Btn} primary disabled=${w.busy || !on} onClick=${() => save([...now])}>${T.save}<//>`}>
      <div class="wk-bar"><select class="tt-select tt-short" aria-label=${T.klass} value=${klass} onChange=${e => setKlass(e.target.value)}><option value="">${T.allClasses}</option>${[...new Set(all.map(classOf))].map(k => html`<option key=${k} value=${k}>${k}</option>`)}</select>
        <input class="tt-input wk-find" type="search" data-autofocus aria-label=${T.find} placeholder=${T.find} value=${find} onInput=${e => setFind(e.target.value)} /><span class="tt-sp"></span><b class="wk-num">${now.size + ' / ' + max}</b></div>
      <div class="wk-pickbox wk-topick">${!got || got.error ? html`<${Said} got=${got} />` : shown.map(s => { const other = !!s.club && s.club !== club.id; return html`<label class="wk-tick" key=${s.id}><input type="checkbox" checked=${now.has(s.id)} disabled=${w.busy || other} onChange=${() => flip(s)} /><span class="wk-cut" title=${classOf(s) + ' ' + s.number + ' ' + s.name}>${classOf(s) + ' ' + s.number + ' ' + s.name}</span>${other ? html`<small class="tt-sub">${T.elsewhere}</small>` : null}</label>`; })}</div>
      <p class="wk-note wk-say" role="alert">${w.note}</p><//>`;
  }
  function MinePage(p) {
    const R = useRead(() => ask(p.opts, 'clubMine'), b => Array.isArray(b.clubs) && Array.isArray(b.asks)), d = R.data, w = useWrite(p, R.read), [pop, setPop] = useState(null), close = () => { setPop(null); w.setNote(''); };
    useFrame(p, { busy: R.busy || w.busy, readAt: R.readAt, band: R.trouble ? { text: T.failed, again: true } : null, reload: R.read });
    useEffect(() => { if (d) p.count(d.asks.filter(x => x.state === 'asked').length); }, [d]);
    if (!d) return R.busy ? html`<p class="tt-loading" role="status">${T.reading}</p>` : null;
    const before = !d.round || d.round.state === 'soon', lots = d.round?.way === 'draw' && d.round.state === 'open', f = pop?.kind === 'free' && d.asks.find(x => x.id === pop.id), club = pop?.kind === 'pick' && d.clubs.find(c => c.id === pop.id);
    const waiting = s => (before ? '' : lots && s.wished ? html`<${Chip} tone="ok">${T.did}<//>` : html`<${Chip} tone="warn">${d.round.state === 'closed' ? T.out : T.notYet}<//>`);
    const card = (key, title, count, buttons, body) => html`<section class="tt-card wk-card" key=${key}><div class="wk-bar"><h3 class="tt-h3 wk-cut" title=${title}>${title}</h3>${count === null ? null : html`<b class="wk-num">${count}</b>`}<span class="tt-sp"></span>${buttons}</div><div class="wk-tablewrap">${body}</div></section>`;
    const list = (rows, last) => (rows.length ? html`<table class="wk-table"><tbody>${rows.map(s => html`<tr key=${s.id}>${last ? null : html`<td class="wk-w-no">${classOf(s)}</td>`}<td class="wk-w-no">${s.number}</td><td title=${s.name}>${s.name}</td>${last ? html`<td title=${s.club || ''}>${s.club || waiting(s)}</td>` : null}</tr>`)}</tbody></table>` : html`<p class="wk-empty">${T.noStudents}</p>`);
    const answer = async take => { if (await w.run('freeAnswer', { id: f.id, take }, take ? T.took : T.refused2, true)) close(); };
    return html`<div class="wk-clubs wk-two">
      ${d.asks.length ? card('asks', T.request, d.asks.length, null, html`<table class="wk-table"><tbody>${d.asks.map(x => html`<tr key=${x.id} class="can" onClick=${() => setPop({ kind: 'free', id: x.id })}><td title=${x.name}><button type="button" class="wk-name">${x.name}</button></td><td title=${x.maker}>${T.maker(x.maker)}</td><td class="wk-w-got2"><${Chip} tone=${x.state === 'on' ? 'ok' : 'warn'}>${x.state === 'on' ? T.state.on : T.people(x.students.length)}<//></td></tr>`)}</tbody></table>`) : null}
      ${d.clubs.map(c => card(c.id, T.mine + ' · ' + c.name, c.students.length, html`${before ? html`<${Btn} disabled=${w.busy} onClick=${() => { setPop({ kind: 'pick', id: c.id }); }}>${T.toPick}<//>` : null}<${Btn} disabled=${!c.students.length} onClick=${() => saveTable(p.opts, p.say, c.name, c.name + ' ' + d.year + '.xlsx', [[T.klass, T.number, T.who], ...c.students.map(s => [classOf(s), s.number, s.name])])}>${T.excel}<//>`, list(c.students)))}
      ${d.klass ? card('klass', T.ours + ' · ' + d.klass.key, d.klass.students.length, html`<${Btn} onClick=${() => saveTable(p.opts, p.say, d.klass.key, d.klass.key + ' ' + T.title + ' ' + d.year + '.xlsx', [[T.number, T.who, T.club], ...d.klass.students.map(s => [s.number, s.name, s.club || ''])])}>${T.excel}<//>`, list(d.klass.students, true)) : null}
      ${f ? html`<${FreePop} f=${f} W=${w} answer=${answer} close=${close} />` : null}
      ${club ? html`<${PickPop} p=${p} club=${club} W=${w} save=${async students => { if (await w.run('clubPick', { club: club.id, students }, T.pickDone, true)) close(); }} close=${close} />` : null}</div>`;
  }

  window.TMWork.page('club', { title: T.title, icon: 'list', show: work => work.includes('club'), component: MinePage });
  window.TMWork.page('clubs', { title: T.title, group: 'duty', icon: 'list', show: work => work.includes('clubs'), component: ClubsPage });
  window.TMWork.page('free-clubs', { title: T.free, group: 'duty', icon: 'list', show: work => work.includes('clubs'), component: FreePage });
})();
