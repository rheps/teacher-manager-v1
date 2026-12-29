/* 학교 업무 › 연수 서명 (work.js page 'sign'; collection-01, 02, 05, 07, 09, 10, 24, 25): colleagues sign for a 연수 in the app, on
   the day at the QR code of [현장 서명], or on the blank sheet that is printed.
   The page has 서명할 연수 and 내가 만든 연수, and 만든 연수 모두 for the 학교 관리자; everything else is a popup, one at a time, as in 자료집계.

   Server: src/work/requests.js kind 'sign' and src/work/sign.js. Reads reqList, reqRead, reqInk, reqPast, people; writes reqMake, reqEdit
   (hold: kept with its blank sheet printed, nobody asked yet), reqAnswer, signBack, signRemove, signPrinted, signOpen, signBeat,
   signShut, reqClose, reqOpen, reqDelete, reqRemind. C7: one press is one request id; a form whose save got no answer
   stays open and goes out again under the same id (work.js saver), and nothing else is sent again.
   [현장 서명]: the address in the QR code is answered once and lives only in that popup's state; it is never written or logged. The
   code works while the popup stands there: a beat every 20 seconds, over with [닫기] or a minute after the last beat
   (shared/work-pad.js useOpening, which the phone uses too). Nothing but [닫기] ends it: Esc and a press beside the popup do nothing. */
(function () {
  'use strict';
  const { h } = window.preact;
  const { useState, useEffect, useRef } = window.preactHooks;
  const P = window.TMTT.Parts, C = window.TMTT.Core, W = window.TMWire;
  const { html, Btn, Chip, Popup } = P;
  const { T: WT, ask, send, lost, useRead, useFrame, saveTable, saver, madeBefore, useGuard, useRest } = window.TMWork;
  const F = window.TMWorkForms, { Pad, Qr, useOpening } = window.TMWorkPad;
  const { PeoplePop, SourcePop, List, Said, useAsk, useMarks, Unsigned, askedOf, wholeKey, formSig, printSheet, peopleText, dot, untilText, untilCol, isLate, errorOf, ofKind, card } = F;
  const T = { ...F.T,
    title: '연수 서명', make: '연수 만들기', edit: '연수 고치기', got: '서명할 연수', sent: '내가 만든 연수', all: '만든 연수 모두',
    name: '연수 이름', day: '날짜', place: '장소', ask: '서명 받기', askTo: n => n + '명에게 서명 받기', sign: '서명', again: '다시 서명', done: '서명 완료', missing: '미서명', kept: '요청 전',
    register: '등록부', away: n => '안 한 분 ' + n + '명', allIn: n => n + '명 모두 서명', tell: '안 한 분에게 알리기', wipe: '서명 지우기', live: '현장 서명', no: '번호', name1: '이름', dept: '부서', log: '처리 내역',
    noGot: '서명할 연수가 없어요.', noSent: '만든 연수가 없어요.', gone: '삭제된 연수예요.', needName: '연수 이름을 적어 주세요.', needDay: '날짜를 정해 주세요.', needSign: '서명해 주세요.',
    signedNow: '서명했어요.', backDone: '서명을 취소했어요.', wiped: n => n + '명의 서명을 지웠어요.', own: '본인이 앱에서 한 서명은 지울 수 없어요.', answered: '이미 서명한 분이 있어 바꿀 수 없어요.', closedNow: '마감된 연수예요.',
    dels: n => '연수 ' + n + '개를 삭제할까요?', delsGone: '받은 서명도 함께 삭제돼요.', opening: 'QR 코드를 만드는 중…', openFailed: 'QR 코드를 만들지 못했어요.', cut: '연결이 끊겨 지금은 서명을 받을 수 없어요.', over: '현장 서명이 끝났어요.', qr: '현장 서명 QR 코드',
    what: { ...F.T.what, made: '서명 요청', title: '연수 이름', day: '날짜', place: '장소', printed: '서명지 인쇄', signed: '서명', signedQr: '현장 서명', back: '서명 취소', removed: '서명 지움' },
  };
  const wrong = reply => (lost(reply) ? T.lost : ({ own: T.own, answered: T.answered, closed: T.closedNow, gone: T.gone })[reply.body && reply.body.error] || errorOf(reply));
  const next = day => new Date(Date.parse(day) + 86400000).toISOString().slice(0, 10);
  const where = r => [r.day ? dot(r.day) : '', r.place].filter(Boolean).join(' · ');
  const numbered = list => list.map((x, i) => ({ ...x, no: i + 1 }));

  /* ---------- paper: 번호 · 부서 · 이름 · 서명 ---------- */
  function printList(r, rows, marks = {}) {
    const e = W.esc;
    printSheet('<h1>' + e(r.title) + '</h1><p>' + e(where(r)) + '</p><table class="wk-sheet"><thead><tr>' + [T.no, T.dept, T.name1, T.sign].map(t => '<th>' + e(t) + '</th>').join('') + '</tr></thead><tbody>'
      + rows.map(x => '<tr><td>' + x.no + '</td><td>' + e(x.dept || '') + '</td><td>' + e(x.name) + '</td><td>' + (marks[x.who] ? '<img src="' + e(marks[x.who]) + '" alt="">' : e(x.values ? T.done : '')) + '</td></tr>').join('') + '</tbody></table>');
  }

  /* ---------- 연수 만들기, 고치기 ---------- */
  const newForm = today => ({ id: '', title: '', day: today, place: '', to: [], until: next(today), auto: true, free: false, sharers: [], locked: [], held: false });
  function FormPop({ form: f, set, people, today, go, request, print, close, leave, busy, note }) {
    const put = more => set({ ...f, ...more }), fixed = f.locked.length > 0;
    const field = (label, body) => html`<div class="wk-f"><span class="wk-lab">${label}</span>${body}</div>`;
    const pick = (text, name, press) => html`<button type="button" class="tt-select wk-opener" title=${text} aria-label=${name + ' ' + text} aria-haspopup="dialog" onClick=${press}><span class="wk-cut">${text}</span></button>`;
    // The deadline starts the day after the 연수 and follows its date until the maker sets one.
    const dayTo = day => put({ day, ...(f.auto && day ? { until: next(day) < today ? today : next(day) } : {}) });
    const asked = f.id && !f.held;
    return html`<${Popup} title=${f.id ? T.edit : T.make} size="mid" busy=${busy} onClose=${() => leave()} foot=${html`<span class="wk-left">
        ${f.id ? null : html`<${Btn} disabled=${busy} onClick=${() => go('past')}>${T.past}<//>`}<${Btn} disabled=${busy} onClick=${print}>${T.print}<//></span>
        <${Btn} disabled=${busy} onClick=${() => leave()}>${T.cancel}<//><${Btn} primary disabled=${busy} onClick=${request}>${asked ? T.save : f.held || !f.to.length ? T.ask : T.askTo(f.to.length)}<//>`}>
      <div class="wk-make">
        ${field(T.name, html`<input class="tt-input" data-autofocus maxlength="100" aria-label=${T.name} disabled=${fixed} value=${f.title} onInput=${e => put({ title: e.target.value })} />`)}
        ${field(T.day, html`<input class="tt-input wk-date" type="date" aria-label=${T.day} disabled=${fixed} value=${f.day} onInput=${e => dayTo(e.target.value)} />`)}
        ${field(T.place, html`<input class="tt-input" maxlength="60" aria-label=${T.place} disabled=${fixed} value=${f.place} onInput=${e => put({ place: e.target.value })} />`)}
        ${field(T.to, pick(peopleText(f.to, people), T.to, () => go('to')))}
        ${field(T.until, html`<input class="tt-input wk-date" type="date" aria-label=${T.until} min=${today} disabled=${f.free} value=${f.free ? '' : f.until} onInput=${e => put({ until: e.target.value, auto: false })} />
          <label class="wk-tick"><input type="checkbox" checked=${f.free} onChange=${() => put({ free: !f.free })} /><span>${T.free}</span></label>`)}
        ${field(T.share, pick(f.sharers.length ? peopleText(f.sharers, people.filter(x => x.app)) : T.noShare, T.share, () => go('share')))}
        <p class="wk-note wk-say" role="alert">${note}</p></div><//>`;
  }

  /* ---------- signing ---------- */
  function SignPop({ p, id, changed, close }) {
    const [n, setN] = useState(0), got = useAsk(p, 'reqRead', { id }, n), ink = useAsk(p, 'reqInk', { id }, n), [mark, setMark] = useState(null), [busy, setBusy] = useState(false), [note, setNote] = useState('');
    const r = got && !got.error ? got : null, kept = ink && ink.marks && (ink.marks[Object.keys(ink.marks)[0]] || {}).i1, writing = !!r && r.asked && !r.closed && !r.answer, [leave, question] = useGuard(writing && !!mark, close, busy);
    const run = async (action, payload, good) => {
      setBusy(true); setNote('');
      const reply = await send(p.opts, action, payload); setBusy(false);
      if (reply && reply.status === 200) { setMark(null); p.say(good); } else setNote(wrong(reply));
      setN(n + 1); changed();
    };
    return html`<${Popup} title=${r ? r.title : T.title} size="mid" busy=${busy} onClose=${() => leave()} foot=${writing
      ? html`<${Btn} disabled=${busy} onClick=${() => leave()}>${T.cancel}<//><${Btn} primary disabled=${busy} onClick=${() => (mark ? run('reqAnswer', { id, values: { i1: mark } }, T.signedNow) : setNote(T.needSign))}>${T.sign}<//>`
      : html`${r && r.answer && !r.closed ? html`<${Btn} disabled=${busy} onClick=${() => run('signBack', { id }, T.backDone)}>${T.again}<//>` : null}<${Btn} primary disabled=${busy} onClick=${close}>${T.close}<//>`}>
      ${!r ? null : html`<div class="wk-bar wk-ahead"><span class="wk-cut" title=${where(r)}>${where(r)}</span><span class="tt-sub wk-cut">${r.by}</span><span class="tt-sp"></span>
        <span class=${isLate(r, r.today) && !r.answer ? 'wk-late' : 'tt-sub'}>${r.until ? dot(r.until) + '까지' + (isLate(r, r.today) ? ' · ' + T.late : '') : T.free}</span>
        ${r.closed ? html`<${Chip}>${T.closed}<//>` : null}<${Chip} tone=${r.answer ? 'ok' : 'warn'}>${r.answer ? T.done : T.missing}<//></div>`}
      <div class="wk-signbox">${!r ? html`<${Said} got=${got} gone=${T.gone} />` : writing ? html`<${Pad} key="w" label=${T.sign} clear=${T.clear} btn="tt-btn" value="" disabled=${busy} onChange=${v => { setMark(v); if (v) setNote(''); }} />`
        : r.answer && kept ? html`<div class="wkp"><img class="wkp-box" src=${kept} alt=${T.done} /></div>` : r.answer && ink === null ? html`<p class="tt-sub">${T.reading}</p>` : null}</div>
      <p class="wk-note wk-say" role="alert">${note}</p><//>${question}`;
  }

  /* ---------- 현장 서명 ---------- */
  const sayOf = s => ({ cut: T.cut, over: T.over, failed: T.openFailed })[s] || '';
  function LivePop({ p, id, title, changed, close }) {
    const S = useOpening({ send: (a, b) => send(p.opts, a, b), read: (a, b) => ask(p.opts, a, b) }, id), on = S.state === 'on';
    const end = () => { changed(); close(); };
    useGuard(true, end, true);   // people are signing: a jump waits
    return html`<${Popup} title=${title + ' · ' + T.live} size="mid" onClose=${() => {}} foot=${html`<${Btn} onClick=${end}>${T.close}<//>`}>
      <div class="wk-live">${S.url ? html`<${Qr} text=${S.url} off=${!on} label=${T.qr} />` : html`<p class="wk-empty" role="status">${S.state === 'wait' ? T.opening : ''}</p>`}
        <p class="wk-liven">${S.of === null ? '' : html`${T.sign} <b>${S.got}</b> / ${S.of}`}</p><p class="wk-note wk-say" role="alert">${sayOf(S.state)}</p></div><//>`;
  }

  /* ---------- 등록부 ---------- */
  function RegisterPop({ p, id, changed, live, close }) {
    const [n, setN] = useState(0), got = useAsk(p, 'reqRead', { id }, n), [sort, setSort] = useState(null), [on, setOn] = useState(new Set()), [busy, setBusy] = useState(false), [note, setNote] = useState(''), [resting, rest] = useRest();
    const r = got && got.rows ? got : null, inks = useMarks(p, id, r, got, true), marks = Object.fromEntries(Object.entries(inks.marks).map(([who, m]) => [who, m.i1]));
    const rows = r ? numbered(r.rows) : [], cols = { no: { type: 'num', get: x => x.no, first: 1 }, dept: { type: 'text', get: x => x.dept || null }, name: { type: 'text', get: x => x.name }, sign: { type: 'date', get: x => x.at || null } };
    const list = W.sort.rows(rows, cols, sort), away = rows.filter(x => !x.values && !x.gone), names = away.map(x => x.name).join(' · '), late = !!r && isLate(r, r.today), picked = rows.filter(x => on.has(x.who) && x.via === 'qr');
    const run = async (action, payload, good) => { setBusy(true); setNote(''); const reply = await send(p.opts, action, payload); setBusy(false); if (reply && reply.status === 200) { setOn(new Set()); p.say(good(reply.body)); } else setNote(wrong(reply)); setN(n + 1); changed(); };
    const flip = who => { const s = new Set(on); if (!s.delete(who)) s.add(who); setOn(s); };
    const cell = x => (x.values ? T.done + ' ' + C.stamp(x.at) + (x.via ? ' · ' + T.live : '') : '');
    const head = (k, label, cls) => h(W.sort.Head, { sort, k, label, cls, set: setSort, cols });
    const said = l => [T.what[l.what] || '', l.from && l.to ? l.from + ' → ' + l.to : l.from || l.to || ''].filter(Boolean).join(' · ');
    return html`<${Popup} title=${r ? r.title + ' · ' + T.register : T.register} size="wide" busy=${busy} onClose=${close} foot=${html`<span class="wk-left"><${Btn} disabled=${!r || busy} onClick=${() => printList(r, list, marks)}>${T.print}<//><${Btn} disabled=${!r || busy} onClick=${() => saveTable(p.opts, p.say, r.title, r.title + ' ' + T.register + '.xlsx', [[T.no, T.dept, T.name1, T.sign], ...list.map(x => [x.no, x.dept || '', x.name, cell(x)])])}>${T.excel}<//></span>
        ${r && r.mine ? html`<${Btn} disabled=${busy} onClick=${close}>${T.close}<//>${r.closed ? html`<${Btn} disabled=${busy} onClick=${() => run('reqOpen', { id }, () => T.openDone)}>${T.reopen}<//>` : html`<${Btn} primary disabled=${busy} onClick=${() => run('reqClose', { id }, () => T.shutDone)}>${T.shut}<//>`}`
          : html`<${Btn} primary onClick=${close}>${T.close}<//>`}`}>
      ${!r ? html`<div class="wk-gather"><${Said} got=${got && !got.rows && !got.error ? { error: 403 } : got} gone=${T.gone} /></div>` : html`
        <div class="wk-bar wk-ahead">${r.closed ? html`<${Chip}>${T.closed}<//>` : null}<${Chip} tone=${away.length ? 'warn' : 'ok'}>${away.length ? T.away(away.length) : T.allIn(r.got)}<//><span class="tt-sub wk-cut wk-names" title=${names}>${names}</span>
          <span class="tt-sp"></span><${Unsigned} ink=${inks} /><span class="tt-sub wk-cut" title=${where(r)}>${where(r)}</span>
          ${r.mine && !r.closed ? html`${r.until ? html`<${Btn} disabled=${busy || resting || !late || !away.some(x => !x.guest)} onClick=${async () => { await run('reqRemind', { id }, b => T.told(b.told || 0)); rest(); }}>${T.tell}<//>` : null}<${Btn} disabled=${busy || !away.length} onClick=${() => live(r.title)}>${T.live}<//>` : null}</div>
        ${r.mine && !r.closed ? html`<div class="wk-bar wk-wipe"><span class="tt-sp"></span><${Btn} disabled=${busy || !picked.length} onClick=${() => run('signRemove', { id, who: picked.map(x => x.who) }, () => T.wiped(picked.length))}>${T.wipe}<//></div>` : null}
        <div class="wk-tablewrap wk-gather"><table class="wk-table wk-got wk-reg"><thead><tr>${r.mine && !r.closed ? html`<th class="wk-ck"></th>` : null}${head('no', T.no, 'wk-w-no')}${head('dept', T.dept, 'wk-w-dept')}${head('name', T.name1, 'wk-w-who')}${head('sign', T.sign)}</tr></thead>
          <tbody>${list.map(x => html`<tr key=${x.who}>${r.mine && !r.closed ? html`<td class="wk-ck">${x.via === 'qr' ? html`<input type="checkbox" aria-label=${x.name} checked=${on.has(x.who)} disabled=${busy} onChange=${() => flip(x.who)} />` : null}</td>` : null}
            <td>${x.no}</td><td title=${x.dept}>${x.dept}</td><td title=${x.name}>${x.name}</td><td title=${cell(x)}>${x.values ? html`<span class="wk-signed">${marks[x.who] ? html`<img class="wk-mark" src=${marks[x.who]} alt=${T.done} />` : html`<span class="wk-cut">${T.done}</span>`}${x.via ? html`<small>${T.live}</small>` : null}</span>` : null}</td></tr>`)}</tbody></table></div>
        <h5 class="wk-logh">${T.log}</h5><ul class="wk-list wk-log">${r.log.map((l, i) => html`<li key=${i}><span class="wk-where">${C.stamp(l.at)}</span><span class="wk-cut">${l.by}</span><span class="wk-cut" title=${said(l)}>${said(l)}</span></li>`)}</ul>
        <p class="wk-note wk-say" role="alert">${note}</p>`}<//>`;
  }

  /* ---------- the page ---------- */
  function SignPage(p) {
    const { opts, say } = p, R = useRead(() => ask(opts, 'reqList'), b => Array.isArray(b.received) && Array.isArray(b.sent));
    const [pop, setPop] = useState(null), [form, setForm] = useState(null), [people, setPeople] = useState([]), [note, setNote] = useState(''), [busy, setBusy] = useState(false);
    const [mine, setMine] = useState(new Set()), [every, setEvery] = useState(new Set()), start = useRef(''), held = useRef(null);
    if (!held.current) held.current = saver(opts);
    const close = () => { setPop(null); setNote(''); held.current.forget(); };
    // What is typed in the form counts in the popups it hands over to as well.
    const [leave, question] = useGuard(!!pop && ['form', 'to', 'askTo', 'share', 'past'].includes(pop.kind) && formSig(form) !== start.current, close, busy);
    useFrame(p, { busy: R.busy || busy, readAt: R.readAt, band: R.trouble ? { text: T.failed, again: true } : null, reload: R.read });
    useEffect(() => { if (p.target.id) setPop({ kind: 'sign', id: p.target.id }); }, [p.target.n, p.target.id]);
    const data = ofKind(R.data, 'sign');
    if (!data) return R.busy ? html`<p class="tt-loading" role="status">${T.reading}</p>` : null;
    const today = data.today, sent = [...data.sent, ...data.shared.map(r => ({ ...r, shared: true }))];

    const allPeople = async () => { const r = await ask(opts, 'people'); if (r && r.status === 200 && Array.isArray(r.body.people)) { setPeople(r.body.people); return r.body.people; } return null; };
    const formFrom = b => ({ id: b.id, title: b.title, day: b.day, place: b.place, to: b.to.map(x => x.who), until: b.until || '', auto: false, free: !b.until, sharers: b.sharers.map(x => x.who), ...savedOf(b) });
    // What a form that changes a 연수 has to know of the saved one.
    const savedOf = b => ({ rev: b.rev, was: b.until, held: !!b.held, locked: b.rows.filter(x => x.values).map(x => x.who), extra: b.to.map(x => ({ ...x, app: !x.guest })) });
    const opened = f => { start.current = formSig(f); held.current.forget(); setForm(f); setNote(''); setPop({ kind: 'form' }); };
    const begin = () => { opened(newForm(today)); allPeople(); };
    const change = async id => {
      setBusy(true);
      const [r] = await Promise.all([ask(opts, 'reqRead', { id }), allPeople()]);
      setBusy(false);
      if (!r || r.status !== 200 || !r.body.mine) { say(r && r.status === 404 ? T.gone : T.failed); R.read(); return; }
      opened(formFrom(r.body));
    };
    const trouble = f => (!f.title.trim() ? T.needName : !f.day ? T.needDay : !f.to.length ? T.needTo : !f.free && !f.until ? T.needUntil : !f.free && f.until < today && f.until !== f.was ? T.badUntil : '');
    const bodyOf = (f, more) => ({ ...(f.id ? { id: f.id, rev: f.rev } : { kind: 'sign' }), title: f.title.trim(), day: f.day, place: f.place.trim(), to: f.to, until: f.free ? null : f.until, sharers: f.sharers, ...more });
    // Answers { id, … } when it was saved, or null after it has said why not. A save without an answer, or on an older copy, leaves the form
    // as it is typed: the next press goes on from there.
    const save = async (f, more) => {
      const bad = trouble(f), back = text => { setPop({ kind: 'form' }); setNote(text); };
      if (bad) { back(bad); return null; }
      setBusy(true); setNote('');
      const { reply, before } = await held.current.send(f.id ? 'reqEdit' : 'reqMake', bodyOf(f, more), f.id ? wholeKey(bodyOf(f, more)) : R.data.sent.map(r => r.id)), error = !lost(reply) && reply.body && reply.body.error;
      if (error === 'stale' && f.id) {
        const r = await ask(opts, 'reqRead', { id: f.id }), b = r && r.status === 200 && r.body.mine && !r.body.closed ? r.body : null;
        if (b) {
          // [서명 받기] of an earlier press may be what is saved: then the people are those who were asked by it.
          held.current.forget(); setForm({ ...form, ...(form.held && !b.held ? { to: b.to.map(x => x.who) } : {}), ...savedOf(b) }); allPeople();
          back(before.includes(wholeKey({ ...b, items: null, view: '' })) ? WT.beforeEdit : T.stale);
        }
        else if (r && [200, 403, 404].includes(r.status)) { close(); say(r.status === 404 ? T.gone : T.stale); } else back(T.failed);
      } else if (error === 'stale') {
        const made = await madeBefore(() => ask(opts, 'reqList'), R.put, b => b.sent.map(r => r.id), before);
        if (made) { close(); setMine(new Set()); say(WT.before); }
        else { back(made === null ? T.failed : T.stale); if (made === false) { held.current.forget(); allPeople(); } }
      }
      setBusy(false);
      if (error === 'stale') return null;
      R.read();
      if (reply && reply.status === 200) return { ...reply.body, id: f.id || reply.body.id || reply.body.receipt && reply.body.receipt.id };
      if (f.id && ['gone', 'closed'].includes(error)) { close(); say(wrong(reply)); return null; }
      back(lost(reply) ? WT.unsure : wrong(reply));
      return null;
    };
    const request = async f => { const made = await save(f); if (made) { close(); setMine(new Set()); say(f.id && !f.held ? T.changed : T.made(askedOf(made, f.to.length))); } };
    // After the blank sheet was printed, [서명 받기] asks for the people again, on 「몇 분에게만」 (collection-02): who signed on
    // paper is not asked.
    const press = () => { const bad = form.held && trouble(form); if (bad) setNote(bad); else if (form.held) setPop({ kind: 'askTo' }); else request(form); };
    const print = async () => {
      const f = form;
      if (f.id && !f.held) {
        const bad = trouble(f); if (bad) { setNote(bad); return; }
        setBusy(true); const reply = await send(opts, 'signPrinted', { id: f.id }); setBusy(false);
        if (!reply || reply.status !== 200) { setNote(wrong(reply)); return; }
      } else {
        const made = await save(f, { hold: true });
        if (!made) return;
        const r = await ask(opts, 'reqRead', { id: made.id });
        if (r && r.status === 200) opened(formFrom(r.body)); else { close(); say(T.failed); }
      }
      const known = [...people, ...(f.extra || []).filter(x => !people.some(y => y.who === x.who))], order = new Map(f.to.map((who, i) => [who, i]));
      printList(f, numbered(known.filter(x => order.has(x.who)).sort((a, b) => order.get(a.who) - order.get(b.who))));
    };
    const use = row => { setForm({ ...form, title: row.title, place: row.place || '' }); setPop({ kind: 'form' }); setNote(''); };
    const erase = async ids => {
      setBusy(true); const reply = await send(opts, 'reqDelete', { ids }); setBusy(false);
      close(); setMine(new Set()); setEvery(new Set()); say(reply && reply.status === 200 ? T.deleted(ids.length) : wrong(reply)); R.read();
    };
    const flip = (now, set) => id => { const s = new Set(now); if (!s.delete(id)) s.add(id); set(s); };
    const until = untilCol(today), text = (k, label, cls, get) => ({ k, label, cls, type: 'text', get, draw: r => get(r) || '' });
    const title = text('title', T.title.split(' ')[0], '', r => r.title), day = { k: 'day', label: T.day, cls: 'wk-w-day', type: 'date', get: r => r.day, tip: r => dot(r.day), draw: r => dot(r.day) };
    const count = { k: 'got', label: T.sign, cls: 'wk-w-got', type: 'num', get: r => (r.held ? null : r.got), tip: r => (r.held ? '' : r.got + ' / ' + r.of), draw: r => (r.held ? null : html`<b>${r.got}</b> / ${r.of}`) };
    const state = r => (r.done ? T.done : r.closed ? T.closed : T.missing), of = (set, rows) => rows.filter(r => set.has(r.id)), stateOf = r => (r.closed ? T.closed : r.held ? T.kept : r.shared ? T.shared : null);
    const own = of(mine, data.sent), others = of(every, data.all || []), known = form ? [...people, ...(form.extra || []).filter(x => !people.some(y => y.who === x.who))] : [];
    const dels = rows => html`<${Btn} disabled=${busy || !rows.length} onClick=${() => setPop({ kind: 'delete', rows })}>${T.del}<//>`;
    return html`<div class="wk-collect">
      <div class="wk-bar wk-top"><span class="tt-sp"></span><${Btn} primary disabled=${busy} onClick=${begin}>${T.make}<//></div>
      ${card(T.got, null, html`<${List} name=${T.got} none=${T.noGot} rows=${data.received} press=${r => setPop({ kind: 'sign', id: r.id })} cols=${[title, day, text('place', T.place, 'wk-w-place', r => r.place), text('by', T.by, 'wk-w-by', r => r.by), until,
        { k: 'state', label: T.state, cls: 'wk-w-state', type: 'order', order: [T.missing, T.done, T.closed], get: state, draw: r => html`<${Chip} tone=${r.done ? 'ok' : r.closed ? '' : 'warn'}>${state(r)}<//>` }]} />`)}
      ${card(T.sent, html`<${Btn} disabled=${busy || own.length !== 1 || own[0].closed} onClick=${() => change(own[0].id)}>${T.fix}<//>${dels(own)}`,
        html`<${List} name=${T.sent} none=${T.noSent} rows=${sent} press=${r => (r.held ? change(r.id) : setPop({ kind: 'register', id: r.id }))} tick=${flip(mine, setMine)} chosen=${mine} cols=${[title, day, count, until,
          { k: 'state', label: T.state, cls: 'wk-w-state', type: 'order', order: [T.kept, T.closed, T.shared], get: stateOf, draw: r => html`${stateOf(r) ? html`<${Chip}>${stateOf(r)}<//>` : null}` }]} />`)}
      ${data.all ? card(T.all, dels(others), html`<${List} name=${T.all} none=${T.noSent} rows=${data.all} press=${r => flip(every, setEvery)(r.id)} tick=${flip(every, setEvery)} chosen=${every} cols=${[title, text('by', T.by, 'wk-w-by', r => r.by), day, count, until]} />`) : null}
      ${!pop ? null : pop.kind === 'form' ? html`<${FormPop} key="form" form=${form} set=${f => { setForm(f); setNote(''); }} people=${known} today=${today} busy=${busy} note=${note} go=${kind => setPop({ kind })} request=${press} print=${print} close=${close} leave=${leave} />`
        : pop.kind === 'to' ? html`<${PeoplePop} key="to" p=${p} title=${T.to} ids=${form.to} fixed=${form.locked} extra=${form.extra} close=${() => setPop({ kind: 'form' })} save=${(to, all) => { setForm({ ...form, to }); setPeople(all); setNote(''); setPop({ kind: 'form' }); }} />`
        : pop.kind === 'askTo' ? html`<${PeoplePop} key="askTo" p=${p} title=${T.ask} ids=${[]} extra=${form.extra} okText=${n => (n ? T.askTo(n) : T.ask)} close=${() => setPop({ kind: 'form' })} save=${to => request({ ...form, to })} />`
        : pop.kind === 'share' ? html`<${PeoplePop} key="share" p=${p} title=${T.share} teachers=${data.me || ' '} ids=${form.sharers} close=${() => setPop({ kind: 'form' })} save=${sharers => { setForm({ ...form, sharers }); setPop({ kind: 'form' }); }} />`
        : pop.kind === 'past' ? html`<${SourcePop} key="past" p=${p} kind="past" filled=${!!(form.title.trim() || form.place.trim())} of="sign" line=${where} none=${T.noSent} use=${use} close=${() => setPop({ kind: 'form' })} />`
        : pop.kind === 'sign' ? html`<${SignPop} key=${'s' + pop.id} p=${p} id=${pop.id} changed=${R.read} close=${close} />`
        : pop.kind === 'register' ? html`<${RegisterPop} key=${'r' + pop.id} p=${p} id=${pop.id} changed=${R.read} live=${name => setPop({ kind: 'live', id: pop.id, title: name })} close=${close} />`
        : pop.kind === 'live' ? html`<${LivePop} key=${'l' + pop.id} p=${p} id=${pop.id} title=${pop.title} changed=${R.read} close=${() => setPop({ kind: 'register', id: pop.id })} />`
        : html`<${Popup} key="delete" title=${T.del} busy=${busy} onClose=${close} foot=${html`<${Btn} data-autofocus disabled=${busy} onClick=${close}>${T.cancel}<//><${Btn} primary disabled=${busy} onClick=${() => erase(pop.rows.map(r => r.id))}>${T.del}<//>`}>
          <p class="tt-say">${T.dels(pop.rows.length)}</p><p class="tt-say">${T.delsGone}</p><ul class="wk-list wk-dels">${pop.rows.map(r => html`<li key=${r.id}><span class="wk-cut" title=${r.title}>${r.title}</span></li>`)}</ul><//>`}
      ${question}</div>`;
  }

  window.TMWork.page('sign', { title: T.title, icon: 'pen', first: true, show: work => work.includes('requests'), component: SignPage });
})();
