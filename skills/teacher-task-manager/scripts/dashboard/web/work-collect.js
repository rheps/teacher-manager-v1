/* 학교 업무 › 자료집계 (work.js page 'collect'; collection-02 to 10, 15, 24, 25; pictures collection-06 가, collection-10 나, collection-24 나):
   what a teacher asks of colleagues, one answer an item, and what has come in. Every registered teacher makes one.
   The page has 받은 요청 and 내가 보낸 요청, and 보낸 요청 모두 for the 학교 관리자; everything else is a popup, one at a time: a popup
   that needs another one (대상, 내 양식) hands over to it and comes back with what it holds (`form` is kept here).

   Server: src/work/requests.js. Reads reqList, reqRead { id }, reqInk { id, who }, reqPast, formList, people; writes reqMake, reqEdit,
   reqClose, reqOpen, reqDelete, reqAnswer, reqRemind, formSave, formDelete. C7: one press is one request id. A form that is being made or
   changed stays open while the answer of its save is not known, and the next press goes out under the same id (work.js saver); any other
   write without an answer is not sent again, the page reads again and says so. C6: what was not read is said, never shown as nothing.
   A date closes nothing (collection-10): only [마감] of the maker does.

   window.TMWorkForms is what 연수 서명 (work-sign.js) shares: the lists, 대상 and 공유자, 지난 요청 불러오기, the print sheet and the words. */
(function () {
  'use strict';
  const { h } = window.preact;
  const { useState, useEffect, useRef } = window.preactHooks;
  const P = window.TMTT.Parts, C = window.TMTT.Core, W = window.TMWire;
  const { html, Btn, Chip, Popup } = P;
  const { T: WT, ask, send, lost, Select, useRead, useFrame, saveTable, saver, madeBefore, useGuard, useRest } = window.TMWork;
  const { Pad } = window.TMWorkPad, FF = window.TMWorkFormFile;
  const TYPES = ['text', 'long', 'date', 'tick', 'pick', 'sign', 'photo'].map(k => [k, FF.T.kinds[k]]);
  const T = {
    title: '자료집계', make: '자료집계 만들기', pdf: '양식 PDF', xls: '양식 엑셀', making: '채운 양식을 만드는 중…', edit: '자료집계 고치기', got: '받은 요청', sent: '내가 보낸 요청', all: '보낸 요청 모두',
    name: '자료집계 이름', items: '받을 항목', item: '항목', type: '답 모양', options: '고를 것', optionsLike: '한식, 양식', addItem: '항목 추가', drop: '항목 빼기', to: '대상', until: '기한', free: '기간 제한 없음', view: '열람',
    own: '본인 입력자료만 열람', open: '누구나 열람', share: '공유자', noShare: '없음', nobody: '아직 없음', request: '요청', requestTo: n => n + '명에게 요청', save: '저장', cancel: '취소', ok: '확인', close: '닫기',
    forms: '내 양식', past: '지난 요청 불러오기', keep: '내 양식에 저장', load: '불러오기', noForms: '저장한 양식이 없어요.', noPast: '보낸 요청이 없어요.', sentOn: '보낸 날짜',
    fix: '고치기', del: '삭제', by: '만든 사람', count: '답', state: '상태', missing: '미제출', done: '제출 완료', closed: '마감됨', late: '지남', shared: '공유자',
    noGot: '받은 요청이 없어요.', noSent: '보낸 요청이 없어요.', reading: '읽는 중…', failed: '읽지 못했어요.', gone: '삭제된 요청이에요.', denied: '볼 수 없는 요청이에요.', unseen: '볼 수 없는 내용이에요.',
    everybody: '모두에게', some: '몇 분에게만', noApp: '앱 안 씀', find: '이름 찾기', homeroom: '담임', people: n => n + '명', allPeople: n => '모두 ' + n + '명', others: (name, n) => name + ' 외 ' + n + '명',
    submit: '제출', clear: '지우기', answers: '모인 답', seeAnswers: '모인 답 보기', notIn: n => '안 낸 분 ' + n + '명', allIn: n => n + '명 모두 제출', tell: '안 낸 분에게 알리기', print: '인쇄', excel: '엑셀', log: '기록',
    shut: '마감', reopen: '마감 취소', who: '이름', signed: '서명 완료', yes: '예', no: '아니요', leftSchool: '명단에 없음',
    told: n => (n ? n + '명에게 알렸어요.' : '알릴 분이 없어요.'), made: n => n + '명에게 요청했어요.', savedForm: '내 양식에 저장했어요.', changed: '저장했어요.', deleted: n => n + '개를 삭제했어요.', shutDone: '마감했어요.', openDone: '마감을 취소했어요.',
    ask: n => '자료집계 ' + n + '개를 삭제할까요?', askGone: '모인 답도 함께 삭제돼요.',
    needName: '자료집계 이름을 적어 주세요.', needItem: '항목 이름을 적어 주세요.', needOptions: '고를 것을 두 개 이상 적어 주세요.', needTo: '대상을 골라 주세요.', needApp: '앱을 쓰는 선생님을 한 명 이상 골라 주세요.', needUntil: '기한을 정해 주세요.', badUntil: '기한은 오늘부터 정할 수 있어요.', signs: '서명 항목은 3개까지 넣을 수 있어요.', unsigned: '서명을 읽지 못했어요.', replace: '지금 적은 내용을 지우고 불러올까요?',
    need: label => label + ': 답을 넣어 주세요.', refused: '저장하지 못했어요.', lost: '저장됐는지 확인하지 못했어요. 지금 저장된 내용을 다시 읽었어요.', stale: '다른 곳에서 바뀐 내용이 있어 다시 읽었어요.', closedNow: '마감된 요청이에요.', answered: '이미 답한 분이 있어 바꿀 수 없어요.',
    full: '더 만들 수 없어요. 지난 요청을 마감해 주세요.', formsFull: '내 양식은 40개까지 저장할 수 있어요.',
    what: { made: '요청함', title: '이름', item: '항목 이름', itemAdd: '항목 추가', itemType: '답 모양 바꿈', itemGone: '항목 뺌', itemOrder: '항목 순서', form: '양식 파일', until: '기한', view: '열람', toAdd: '대상 추가', toGone: '대상 뺌', sharers: '공유자', closed: '마감', opened: '마감 취소', told: '알림 보냄' },
  };
  // '05.20 (수)', as the pictures write a date.
  const dot = day => day.slice(5, 7) + '.' + day.slice(8) + ' (' + '일월화수목금토'[C.weekday(day)] + ')';
  const untilText = u => (u ? dot(u) : T.free);
  const errorOf = reply => (lost(reply) ? T.lost : ({ stale: T.stale, closed: T.closedNow, answered: T.answered, nobody: T.needApp, gone: T.gone, capacity: T.full, year: FF.T.year, files: FF.T.files })[reply.body && reply.body.error] || T.refused);
  const isLate = (r, today) => !!r.until && r.until < today;

  // A read of a popup: null while it runs, false when it failed, else the answer. `n` counts up to read again. A read again
  // that fails keeps the answer that is on the screen: what a teacher typed into a popup must not go with a lost connection.
  function useAsk(p, action, payload, n = 0) {
    const [got, setGot] = useState(null);
    useEffect(() => { let live = true; ask(p.opts, action, payload).then(r => { if (live) setGot(was => (r && r.status === 200 ? r.body : r && [403, 404].includes(r.status) ? { error: r.status } : was && !was.error ? was : false)); }); return () => { live = false; }; }, [n]);
    return got;
  }
  // gone, denied: the words of the page that asks; 요청 is a 자료집계.
  const Said = ({ got, gone = T.gone, denied = T.unseen }) => html`<p class="wk-empty" role="status">${got === null ? T.reading : got === false ? T.failed : got.error === 404 ? gone : denied}</p>`;

  /* ---------- a list with column names, ten rows a page ---------- */
  // cols: [{ k, label, cls, type, get(row), draw(row) }]; mark(row): the tick or null; press(row).
  function List({ name, rows, cols, none, press, tick, chosen }) {
    const [sort, setSort] = useState(null), [page, setPage] = useState(0);
    const by = Object.fromEntries(cols.filter(c => c.type).map(c => [c.k, c])), list = W.sort.rows(rows, by, sort), last = Math.max(0, Math.ceil(list.length / 10) - 1), at = Math.min(page, last);
    if (!rows.length) return html`<p class="wk-empty">${none}</p>`;
    return html`<table class="wk-table wk-reqs"><thead><tr>${tick ? html`<th class="wk-ck"></th>` : null}${cols.map(c => !c.type ? html`<th class=${c.cls || ''}>${c.label}</th>` : h(W.sort.Head, { sort, k: c.k, label: c.label, cls: c.cls, cols: by, set: s => { setSort(s); setPage(0); } }))}</tr></thead>
      <tbody>${list.slice(at * 10, at * 10 + 10).map(r => html`<tr key=${r.id} class="can" onClick=${e => { if (!e.target.closest('.wk-ck, .tt-btn')) press(r); }}>
        ${tick ? html`<td class="wk-ck">${r.shared ? null : html`<input type="checkbox" aria-label=${r.title} checked=${chosen.has(r.id)} onChange=${() => tick(r.id)} />`}</td>` : null}
        ${cols.map((c, i) => html`<td class=${c.cls || ''} title=${String(c.tip ? c.tip(r) : c.get(r) ?? '')}>${i ? c.draw(r) : html`<button type="button" class="wk-name">${c.draw(r)}</button>`}</td>`)}</tr>`)}</tbody></table>
      ${last > 0 ? html`<nav class="tt-pages" aria-label=${name + ' 쪽'}><button type="button" class="word arrow" aria-label="이전" disabled=${at === 0} onClick=${() => setPage(at - 1)}>‹</button>
        ${Array.from({ length: last + 1 }, (_, i) => html`<button type="button" key=${i} aria-current=${i === at ? 'page' : null} aria-label=${(i + 1) + '쪽'} onClick=${() => setPage(i)}>${i + 1}</button>`)}
        <button type="button" class="word arrow" aria-label="다음" disabled=${at === last} onClick=${() => setPage(at + 1)}>›</button></nav>` : null}`;
  }

  /* ---------- 대상 and 공유자 ---------- */
  // title; teachers: only who uses the app (공유자); ids, fixed (who cannot be taken off), extra (people of the request who
  // left the school list); okText(n): what the blue button says instead of [확인]; save(ids).
  function PeoplePop({ p, title, teachers, ids, fixed = [], extra = [], okText, other, save, close }) {
    const got = useAsk(p, 'people', {}), [on, setOn] = useState(() => new Set(ids)), [find, setFind] = useState('');
    const all = got && got.people ? [...got.people, ...extra.filter(x => !got.people.some(y => y.who === x.who))].filter(x => !teachers || x.app && x.name && x.who !== teachers) : [];
    const held = new Set(fixed), every = all.length > 0 && all.every(x => on.has(x.who));
    const set = (list, yes) => { const next = new Set(on); for (const x of list) if (yes) next.add(x.who); else if (!held.has(x.who)) next.delete(x.who); setOn(next); };
    const groups = !got || !got.people ? [] : [...got.kinds.map(k => [k, all.filter(x => x.kind === k)]), ...got.depts.map(d => [d, all.filter(x => x.dept === d)]), [T.homeroom, all.filter(x => x.homeroom)]].filter(([, list]) => list.length);
    const shown = all.filter(x => !find.trim() || x.name.includes(find.trim()));
    return html`<${Popup} title=${title} size="mid" onClose=${close} foot=${html`${other ? html`<span class="wk-left">${other}</span>` : null}<${Btn} onClick=${close}>${T.cancel}<//><${Btn} primary disabled=${!all.length || !!okText && !all.some(x => on.has(x.who))} onClick=${() => save(all.filter(x => on.has(x.who)).map(x => x.who), all)}>${okText ? okText(all.filter(x => on.has(x.who)).length) : T.ok}<//>`}>
      <div class="wk-bar">${teachers ? null : html`<button type="button" class=${'wk-one' + (every ? ' on' : '')} aria-pressed=${every ? 'true' : 'false'} onClick=${() => set(all, true)}>${T.everybody}</button>
        <button type="button" class=${'wk-one' + (every ? '' : ' on')} aria-pressed=${every ? 'false' : 'true'} onClick=${() => { if (every) set(all, false); }}>${T.some}</button>`}
        <b class="wk-count">${T.people(all.filter(x => on.has(x.who)).length)}</b><span class="tt-sp"></span>
        <input class="tt-input wk-find" type="search" data-autofocus aria-label=${T.find} placeholder=${T.find} value=${find} onInput=${e => setFind(e.target.value)} /></div>
      <div class="wk-groups">${groups.map(([name, list]) => { const n = list.filter(x => on.has(x.who)).length; return html`<label class="wk-tick" key=${name}><input type="checkbox" checked=${n === list.length} indeterminate=${n > 0 && n < list.length}
        onChange=${() => set(list, n < list.length)} /><span>${name}</span><small>${list.length}</small></label>`; })}</div>
      <div class="wk-pickbox wk-topick">${!got || !got.people ? html`<${Said} got=${got} />` : shown.map(x => html`<label class="wk-tick" key=${x.who}><input type="checkbox" checked=${on.has(x.who)} disabled=${held.has(x.who)} onChange=${() => set([x], !on.has(x.who))} />
        <span class="wk-cut" title=${x.name}>${x.name}</span>${x.app === false ? html`<${Chip}>${T.noApp}<//>` : null}<small class="wk-cut">${x.dept || (x.kind === '교원' ? '' : x.kind)}</small></label>`)}</div><//>`;
  }
  // 「교원 40명」, 「모두 43명」, 「김예시 외 2명」.
  function peopleText(ids, all) {
    const list = all.filter(x => ids.includes(x.who));
    if (!ids.length) return T.nobody;
    if (list.length === all.length) return T.allPeople(list.length);
    for (const key of ['kind', 'dept']) { const v = list[0] && list[0][key]; if (v && list.every(x => x[key] === v) && list.length > 1 && all.filter(x => x[key] === v).length === list.length) return v + ' ' + T.people(list.length); }
    return list.length === 1 ? list[0].name : list.length ? T.others(list[0].name, ids.length - 1) : T.people(ids.length);
  }

  /* ---------- 자료집계 만들기, 고치기 ---------- */
  const blank = (type = 'text') => ({ key: FF.key(), label: '', type, options: '' });
  // `form`: the places of the items on the form file, when there is one.
  const drafts = (items, form) => items.map(i => ({ key: FF.key(), id: i.id, label: i.label, type: i.type, options: (i.options || []).join(', '), ...(form && form.marks[i.id] ? { mark: form.marks[i.id] } : {}) }));
  const newForm = () => ({ id: '', title: '', items: [blank()], form: null, to: [], until: '', free: false, view: 'own', sharers: [], locked: [], saved: null });
  const optionsOf = text => [...new Set(text.split(/[,\n]/).map(s => s.trim()).filter(Boolean))];
  const itemsOut = f => FF.named(f.items).map(i => ({ ...(i.id ? { id: i.id } : {}), label: i.label.trim(), type: i.type, ...(i.type === 'pick' ? { options: optionsOf(i.options) } : {}) }));
  // How many a new request really asks: a person without the app is on the list but is not asked.
  const askedOf = (body, n) => { const b = body || {}, r = b.receipt || {}; return Number.isInteger(b.asked) ? b.asked : Number.isInteger(r.asked) ? r.asked : n; };
  // What people answer, as the server keeps it: to tell whether the questions of a saved request are still those a form was opened with.
  const squash = text => String(text || '').replace(/\s+/g, ' ').trim();
  const askKey = (items, form) => JSON.stringify([items.map(i => [i.id, squash(i.label), i.type, (i.options || []).map(squash)]), !form ? null : [form.source ? form.source.file : null, form.pages.map(x => x.file),
    Object.keys(form.marks).sort().map(k => { const m = form.marks[k]; return [k, m.page, m.boxes.map(b => b.map(v => Math.round(v * 10) / 10)), m.how || '', m.short === true]; })]]);
  // All of a request, of what was sent and of what the server answers: to tell whether an earlier press is what is saved now.
  const wholeKey = x => JSON.stringify([squash(x.title), squash(x.note), x.day || '', squash(x.place), x.until || null, x.view || '', (x.to || x.classes || []).map(t => t.who || t).sort(), (x.sharers || []).map(s => s.who || s).sort(), !!(x.held || x.hold), x.items ? askKey(x.items, x.form) : '']);
  // What a teacher put into a form, to tell whether closing it loses something.
  const formSig = f => (f ? JSON.stringify([f.title, f.note || '', f.items ? f.items.filter(i => i.label.trim() || i.mark).map(i => [i.label, i.type, i.options, i.mark ? [i.mark.page, i.mark.boxes] : null]) : null, f.form ? [f.form.name, f.form.size, f.form.pages.length] : null, f.day || '', f.place || '', f.to || f.classes, f.free ? '' : f.until, f.free, f.view || '', f.sharers || []]) : '');
  const itemTrouble = f => (f.items.length > FF.MOST ? FF.T.many : f.items.some(i => !i.label.trim()) ? T.needItem : f.items.some(i => i.type === 'pick' && optionsOf(i.options).length < 2) ? T.needOptions : f.items.filter(i => i.type === 'sign').length > 3 ? T.signs : '');

  // Once somebody answered: the items stay, and what only the maker sees stays so. Once somebody signed: the words too.
  function FormPop({ form: f, set, people, today, go, request, keep, close, leave, busy, note }) {
    const put = more => set({ ...f, ...more }), item = (key, more) => put({ items: f.items.map(i => (i.key === key ? { ...i, ...more } : i)) }), fixed = f.locked.length > 0, signed = fixed && f.items.some(i => i.type === 'sign'), box = useRef(null);
    const field = (label, body, cls) => html`<div class=${'wk-f' + (cls ? ' ' + cls : '')}><span class="wk-lab">${label}</span>${body}</div>`;
    const chip = (v, text) => html`<button type="button" class=${'wk-one' + (f.view === v ? ' on' : '')} aria-pressed=${f.view === v ? 'true' : 'false'} disabled=${fixed && f.saved === 'own'} onClick=${() => put({ view: v })}>${text}</button>`;
    const pick = (text, name, press) => html`<button type="button" class="tt-select wk-opener" title=${text} aria-label=${name + ' ' + text} aria-haspopup="dialog" onClick=${press}><span class="wk-cut">${text}</span></button>`;
    return html`<${Popup} title=${f.id ? T.edit : T.make} size="mid" busy=${busy} onClose=${() => leave()} foot=${html`<span class="wk-left">
        ${f.id ? null : html`<${Btn} disabled=${busy} onClick=${() => go('forms')}>${T.forms}<//><${Btn} disabled=${busy} onClick=${() => go('past')}>${T.past}<//>`}<${Btn} disabled=${busy} onClick=${keep}>${T.keep}<//></span>
        <${Btn} disabled=${busy} onClick=${() => leave()}>${T.cancel}<//><${Btn} primary disabled=${busy} onClick=${request}>${f.id ? T.save : f.to.length ? T.requestTo(f.to.length) : T.request}<//>`}>
      <div class="wk-make">
        ${field(T.name, html`<input class="tt-input" data-autofocus maxlength="100" aria-label=${T.name} disabled=${signed} value=${f.title} onInput=${e => put({ title: e.target.value })} />`)}
        ${field(FF.T.form, html`<button type="button" class=${'tt-select wk-opener' + (f.form ? '' : ' none')} title=${f.form ? f.form.name : FF.T.pick} aria-label=${FF.T.form} disabled=${busy || fixed || !f.form && P.WEB} onClick=${() => go('file')}><span class="wk-cut">${f.form ? f.form.name : FF.T.pick}</span></button>
          <button type="button" class="wk-x" aria-label=${FF.T.dropForm} title=${FF.T.dropForm} disabled=${busy || fixed || !f.form} onClick=${() => put({ form: null, items: f.items.map(({ mark: _m, ...i }) => i) })}>✕</button>${P.WEB && !f.form ? html`<${FF.PcTag} />` : null}`)}
        ${field(T.items, html`<div class="wk-items" ref=${box}>${f.items.map((i, n) => html`<div class="wk-item" key=${i.key}>
          <input class="tt-input" maxlength="60" aria-label=${T.item + ' ' + (n + 1)} disabled=${signed} value=${i.label} onInput=${e => item(i.key, { label: e.target.value })} />
          <${Select} label=${T.type + ' ' + (n + 1)} value=${i.type} options=${TYPES} disabled=${fixed} set=${v => item(i.key, { type: v })} />
          ${i.type === 'pick' ? html`<input class="tt-input" maxlength="420" aria-label=${T.options + ' ' + (n + 1)} title=${T.options + ' (' + T.optionsLike + ')'} value=${i.options} onInput=${e => item(i.key, { options: e.target.value })} />` : html`<i></i>`}
          <button type="button" class="wk-x" aria-label=${T.drop + ' ' + (n + 1)} title=${T.drop} disabled=${fixed || f.items.length < 2} onClick=${() => put({ items: f.items.filter(x => x.key !== i.key) })}>✕</button></div>`)}</div>
          <${Btn} disabled=${fixed || f.items.length >= FF.MOST} onClick=${() => { put({ items: [...f.items, blank()] }); setTimeout(() => { const el = box.current && box.current.lastElementChild; if (el) { el.scrollIntoView({ block: 'nearest' }); el.querySelector('input').focus(); } }, 30); }}>${T.addItem}<//>`, 'wk-fitems')}
        ${field(T.to, pick(peopleText(f.to, people), T.to, () => go('to')))}
        ${field(T.until, html`<input class="tt-input wk-date" type="date" aria-label=${T.until} min=${today} disabled=${f.free} value=${f.free ? '' : f.until} onInput=${e => put({ until: e.target.value })} />
          <label class="wk-tick"><input type="checkbox" checked=${f.free} onChange=${() => put({ free: !f.free })} /><span>${T.free}</span></label>`)}
        ${field(T.view, html`${chip('own', T.own)}${chip('all', T.open)}`)}
        ${field(T.share, pick(f.sharers.length ? peopleText(f.sharers, people.filter(x => x.app)) : T.noShare, T.share, () => go('share')))}
        <p class=${'wk-note wk-say' + ([FF.T.opening, FF.T.saving].includes(note) ? ' busy' : '')} role="alert">${note}</p></div><//>`;
  }

  // 내 양식 and 지난 요청 불러오기: choose one, [불러오기]. of: the kind of request; line(row): what stands beside its name; filled: the form
  // has something in it, so [불러오기] asks first.
  function SourcePop({ p, kind, filled, of = 'collect', line = r => r.items.map(i => i.label).join(' · '), none = T.noPast, waiting, use, close, reads = ['formList', 'reqPast'] }) {
    const [n, setN] = useState(0), got = useAsk(p, kind === 'forms' ? reads[0] : reads[1], {}, n), [on, setOn] = useState(''), [page, setPage] = useState(0), [busy, setBusy] = useState(false), [sure, setSure] = useState(false);
    const rows = (got && got.rows || []).filter(r => (r.kind || of) === of), one = rows.find(r => r.id === on), last = Math.max(0, Math.ceil(rows.length / 10) - 1), at = Math.min(page, last);
    const drop = async () => { setBusy(true); const r = await send(p.opts, 'formDelete', { id: on }); setBusy(false); setOn(''); setN(n + 1); if (!r || r.status !== 200) p.say(errorOf(r)); };
    return html`<${Popup} title=${kind === 'forms' ? T.forms : T.past} size="mid" busy=${busy || waiting || sure} onClose=${close} foot=${html`<${Btn} disabled=${waiting} onClick=${close}>${T.cancel}<//><${Btn} primary disabled=${!one || busy || waiting} onClick=${() => (filled ? setSure(true) : use(one))}>${T.load}<//>`}>
      ${kind === 'forms' ? html`<div class="wk-bar"><span class="tt-sp"></span><${Btn} disabled=${!one || busy} onClick=${drop}>${T.del}<//></div>` : null}
      <div class="wk-sources">${!got || !got.rows ? html`<${Said} got=${got} />` : !rows.length ? html`<p class="wk-empty">${kind === 'forms' ? T.noForms : none}</p>`
        : html`<ul class="wk-list">${rows.slice(at * 10, at * 10 + 10).map(r => html`<li key=${r.id}><label class="wk-tick"><input type="radio" name="wk-source" checked=${on === r.id} onChange=${() => setOn(r.id)} />
          <span class="wk-cut" title=${r.name || r.title}>${r.name || r.title}</span></label><span class="tt-sp"></span><small class="tt-sub wk-cut" title=${line(r)}>${line(r)}</small>${r.made ? html`<span class="wk-where" title=${T.sentOn}>${r.made.slice(0, 4) + '.' + dot(r.made)}</span>` : null}</li>`)}</ul>`}</div>
      <nav class="tt-pages" aria-label=${T.past + ' 쪽'}>${last > 0 ? Array.from({ length: last + 1 }, (_, i) => html`<button type="button" key=${i} aria-current=${i === at ? 'page' : null} aria-label=${(i + 1) + '쪽'} onClick=${() => setPage(i)}>${i + 1}</button>`) : null}</nav><//>
      ${sure && one ? html`<${Popup} key="sure" title=${T.load} onClose=${() => setSure(false)} foot=${html`<${Btn} data-autofocus onClick=${() => setSure(false)}>${T.cancel}<//><${Btn} primary onClick=${() => { setSure(false); use(one); }}>${T.load}<//>`}><p class="tt-say">${T.replace}</p><//>` : null}`;
  }

  /* ---------- answering ---------- */
  // One item: its field, or its value when `value` is given to be read.
  function ItemField({ item, value, set, disabled, mark, src }) {
    if (item.type === 'date') return html`<input class="tt-input wk-date" type="date" aria-label=${item.label} disabled=${disabled} value=${value || ''} onInput=${e => set(e.target.value)} />`;
    if (item.type === 'tick') return html`<label class="wk-tick"><input type="checkbox" checked=${!!value} disabled=${disabled} onChange=${() => set(!value)} /><span>${T.yes}</span></label>`;
    if (item.type === 'pick') return html`<div class="wk-picks" role="radiogroup" aria-label=${item.label}>${item.options.map(o => html`<button type="button" key=${o} role="radio" class=${'wk-one' + (value === o ? ' on' : '')} aria-checked=${value === o ? 'true' : 'false'} disabled=${disabled} title=${o} onClick=${() => set(o)}><span class="wk-cut">${o}</span></button>`)}</div>`;
    if (item.type === 'sign') return html`<${Pad} label=${item.label} clear=${T.clear} btn="tt-btn" value=${mark || ''} disabled=${disabled} onChange=${set} />`;
    if (item.type === 'photo') return html`<${FF.PhotoField} label=${item.label} src=${src} disabled=${disabled} set=${set} />`;
    if (item.type === 'long') return html`<textarea class="tt-area wk-long" maxlength="2000" aria-label=${item.label} disabled=${disabled} value=${value || ''} onInput=${e => set(e.target.value)}></textarea>`;
    return html`<input class="tt-input" maxlength="200" aria-label=${item.label} disabled=${disabled} value=${value || ''} onInput=${e => set(e.target.value)} />`;
  }
  // The photos of an answer as addresses: { item: address }; one chosen now is there at once.
  function usePhotos(p, action, id, items, values) {
    const [got, setGot] = useState({}), asked = useRef(new Set()), live = useRef(true), out = {};
    useEffect(() => () => { live.current = false; }, []);
    for (const i of items) { const v = i.type === 'photo' && values[i.id]; if (v) out[i.id] = v.data ? 'data:image/jpeg;base64,' + v.data : got[v.file]; }
    const files = items.map(i => i.type === 'photo' && values[i.id] && values[i.id].file).filter(Boolean).join();
    useEffect(() => { for (const f of files.split(',').filter(Boolean)) if (!asked.current.has(f)) { asked.current.add(f); FF.readFile(p, action, id, f).then(data => { if (live.current && data) setGot(g => ({ ...g, [f]: 'data:image/jpeg;base64,' + data })); }); } }, [files]);
    return out;
  }
  const valueText = (item, v) => (v === undefined ? '' : item.type === 'tick' ? (v ? T.yes : T.no) : item.type === 'date' ? dot(v) : item.type === 'sign' ? T.signed : item.type === 'photo' ? FF.T.kinds.photo : v);
  function ItemValue({ item, value, mark, src, open }) {
    if (item.type === 'photo' && open && value) return html`<button type="button" class="wk-link" onClick=${open}>${FF.T.kinds.photo}</button>`;
    if (item.type === 'photo' && src) return html`<img class="wk-shot" src=${src} alt=${item.label} />`;
    if (item.type === 'long' && !open) return html`<p class="wk-longsaid">${value}</p>`;
    if (item.type === 'sign' && mark) return html`<img class="wk-mark" src=${mark} alt=${T.signed} />`;
    const text = valueText(item, value);
    return html`<span class="wk-cut" title=${text}>${text}</span>`;
  }

  // A request that was sent to me: { id }; changed() after it was handed in; answers() opens 모인 답.
  function AnswerPop({ p, id, changed, answers, close }) {
    const [n, setN] = useState(0), got = useAsk(p, 'reqRead', { id }, n), ink = useAsk(p, 'reqInk', { id }, n);
    const [values, setValues] = useState(null), [edit, setEdit] = useState(false), [busy, setBusy] = useState(false), [note, setNote] = useState(''), [sheet, setSheet] = useState(null), side = useRef(null), [saved, setSaved] = useState(false);
    // What was handed in stays on the screen, and nothing can be pressed, until the request is read again.
    useEffect(() => { if (saved) { setSaved(false); setValues(null); setEdit(false); setNote(''); } }, [got]);
    const r = got && !got.error ? got : null, marks = ink && ink.marks && ink.marks[Object.keys(ink.marks)[0]] || {};
    const now = values || r && r.answer && r.answer.values || {}, writing = !!r && r.asked && !r.closed && (!r.answer || edit);
    const shots = usePhotos(p, 'reqFile', id, r ? r.items : [], now);
    // The pages of the form, once: null while they are read, false when that failed.
    useEffect(() => { if (r && r.form && sheet === null) { let live = true; FF.loadForm(p, 'reqFile', id, r.form).then(f => { if (live) setSheet(f || false); }); return () => { live = false; }; } return undefined; }, [!!(r && r.form)]);
    const put = (item, v) => { setNote(''); setValues(was => ({ ...(was || now), [item]: v })); };
    const focus = item => { const el = side.current && side.current.querySelector('[data-q="' + item + '"]'); if (el) { el.scrollIntoView({ block: 'nearest' }); const f = el.querySelector('input:not([hidden]), textarea, button, canvas'); if (f) f.focus(); } };
    const send1 = async () => {
      const miss = r.items.find(i => i.type !== 'tick' && !(typeof now[i.id] === 'string' ? now[i.id].trim() : now[i.id]));
      if (miss) { setNote(T.need(miss.label)); return; }
      setBusy(true); setNote('');
      const all = { ...now };
      for (const i of r.items) if (i.type === 'photo' && all[i.id].data) {
        const put1 = await send(p.opts, 'fileAdd', { type: 'jpg', data: all[i.id].data, until: r.until && r.until > r.today ? r.until : null });
        if (!put1 || put1.status !== 200) { setBusy(false); setNote(put1 && put1.body && put1.body.error === 'capacity' ? FF.T.full : errorOf(put1)); return; }
        all[i.id] = { file: put1.body.id || put1.body.receipt.id };
      }
      setValues(all);
      const reply = await send(p.opts, 'reqAnswer', { id, values: Object.fromEntries(r.items.map(i => [i.id, i.type === 'tick' ? !!all[i.id] : all[i.id]])) });
      setBusy(false);
      const good = reply && reply.status === 200;
      if (!good) setNote(errorOf(reply));
      if (good) setSaved(true);
      setN(n + 1); changed();
    };
    const head = !r ? null : html`<div class="wk-bar wk-ahead"><span class="tt-sub wk-cut">${r.by}</span><span class=${isLate(r, r.today) && !r.answer ? 'wk-late' : 'tt-sub'}>${r.until ? dot(r.until) + '까지' + (isLate(r, r.today) ? ' · ' + T.late : '') : T.free}</span>
      <${Chip}>${r.view === 'all' ? T.open : T.own}<//><span class="tt-sp"></span>${r.closed ? html`<${Chip}>${T.closed}<//>` : null}<${Chip} tone=${r.answer ? 'ok' : 'warn'}>${r.answer ? T.done : T.missing}<//></div>`;
    const was = r && r.answer && r.answer.values || {}, typed = writing && !saved && !!values && r.items.some(i => (values[i.id] || '') !== (was[i.id] || ''));
    const [leave, question] = useGuard(typed, close, busy);
    const inkOf = i => (typeof now[i.id] === 'string' && now[i.id].startsWith('data:') ? now[i.id] : now[i.id] === true ? marks[i.id] : ''), pics = r ? { ...shots, ...Object.fromEntries(r.items.filter(i => i.type === 'sign').map(i => [i.id, inkOf(i)])) } : {};
    return html`<${Popup} title=${r ? r.title : T.title} size=${r && r.form ? 'wide' : 'mid'} busy=${busy} onClose=${() => leave()} foot=${html`<span class="wk-left">${r && r.view === 'all' ? html`<${Btn} disabled=${busy} onClick=${() => leave(answers)}>${T.seeAnswers}<//>` : null}</span>
        ${writing ? html`<${Btn} disabled=${busy || saved} onClick=${() => leave()}>${T.cancel}<//><${Btn} primary disabled=${busy || saved} onClick=${send1}>${T.submit}<//>`
          : html`${r && r.answer && !r.closed ? html`<${Btn} onClick=${() => { setEdit(true); setValues({ ...r.answer.values }); }}>${T.fix}<//>` : null}<${Btn} primary onClick=${close}>${T.close}<//>`}`}>
      ${head}<div class=${r && r.form ? 'wk-fmark wk-ffill' : ''}>${r && r.form ? html`<div class="wk-fview">${sheet ? html`<${FF.FillSheet} form=${{ ...sheet, marks: r.form.marks }} items=${r.items} values=${now} pics=${pics} set=${put} focus=${focus} off=${!writing || busy} />` : html`<p class="wk-empty">${sheet === false ? FF.T.unread : T.reading}</p>`}</div>` : null}<div class="wk-answer" ref=${side}>${!r ? html`<${Said} got=${got} />` : r.items.map(i => html`<div class="wk-q" key=${i.id + (writing ? 'w' : 'r')} data-q=${i.id}><b class="wk-cut" title=${i.label}>${i.label}</b>
        ${writing ? (i.type === 'sign' && r.answer && ink === null ? html`<p class="tt-sub">${T.reading}</p>` : html`<${ItemField} item=${i} value=${now[i.id]} mark=${marks[i.id]} src=${shots[i.id]} disabled=${busy} set=${v => put(i.id, v)} />`)
          : html`<${ItemValue} item=${i} value=${now[i.id]} mark=${marks[i.id]} src=${shots[i.id]} />`}</div>`)}</div></div>
      <p class="wk-note wk-say" role="alert">${note}</p><//>${question}`;
  }

  // One sheet of paper: the page alone, printed, is `markup` (every text in it went through W.esc).
  function printSheet(markup) {
    document.getElementById('wk-print')?.remove();
    const host = document.createElement('div');
    host.id = 'wk-print';
    host.innerHTML = markup;
    document.body.setAttribute('data-wk-print', '1'); document.body.appendChild(host);
    const done = () => { host.remove(); document.body.removeAttribute('data-wk-print'); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done); window.print(); setTimeout(done, 60000);
  }
  // The signatures of those who signed, for the maker, forty at a time: { marks: { who: { item: picture } }, bad, again }. bad: some could
  // not be read; again() reads them once more.
  function useMarks(p, id, r, got, wanted) {
    const [marks, setMarks] = useState({}), [bad, setBad] = useState(false), [n, setN] = useState(0);
    useEffect(() => {
      if (!r || !r.mine || !wanted) return undefined;
      let live = true;
      (async () => {
        const list = r.rows.filter(x => x.values).map(x => x.who); let missed = false;
        for (let i = 0; i < list.length && live; i += 40) { const reply = await ask(p.opts, 'reqInk', { id, who: list.slice(i, i + 40) }); if (!live) return; if (reply && reply.status === 200) setMarks(m => ({ ...m, ...reply.body.marks })); else missed = true; }
        if (live) setBad(missed);
      })();
      return () => { live = false; };
    }, [got, n]);
    return { marks, bad, again: () => { setBad(false); setN(n + 1); } };
  }
  const Unsigned = ({ ink }) => (ink.bad ? html`<span class="wk-late">${T.unsigned}</span><${Btn} onClick=${ink.again}>${WT.again}<//>` : null);

  /* ---------- 모인 답 ---------- */
  function AnswersPop({ p, id, changed, close }) {
    const [n, setN] = useState(0), got = useAsk(p, 'reqRead', { id }, n), [sort, setSort] = useState(null), [busy, setBusy] = useState(false), [note, setNote] = useState(''), [resting, rest] = useRest();
    const r = got && got.rows ? got : null, hasSign = !!r && r.items.some(i => i.type === 'sign');
    const inks = useMarks(p, id, r, got, hasSign), { marks } = inks;
    const rows = r ? r.rows : [], cols = { name: { type: 'text', get: x => x.name }, ...Object.fromEntries((r ? r.items : []).map(i => [i.id, { type: i.type === 'date' ? 'date' : 'text', get: x => (x.values ? (i.type === 'date' ? x.values[i.id] : valueText(i, x.values[i.id])) : null) }])) };
    const list = W.sort.rows(rows, cols, sort), away = rows.filter(x => !x.values && !x.guest && !x.gone), late = !!r && isLate(r, r.today), names = away.map(x => x.name).join(' · ');
    const run = async (action, good) => { setBusy(true); setNote(''); const reply = await send(p.opts, action, { id }); setBusy(false); if (reply && reply.status === 200) p.say(good(reply.body)); else setNote(errorOf(reply)); setN(n + 1); changed(); };
    const finished = x => ({ name: x.name, values: x.values, marks: marks[x.who] }), given = list.filter(x => x.values);
    const save = async (how, more) => { setBusy(true); p.say(T.making); await how(p, { action: 'reqFile', id, title: r.title, form: r.form, items: r.items, people: given.map(finished), ...more }); setBusy(false); };
    const [shot, setShot] = useState(null);
    useEffect(() => { if (!shot) return undefined; const esc = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); setShot(null); } }; window.addEventListener('keydown', esc, true); return () => window.removeEventListener('keydown', esc, true); }, [shot]);   // the photo only, not the popup under it
    const view = async v => { const data = await FF.readFile(p, 'reqFile', id, v.file); if (data) setShot('data:image/jpeg;base64,' + data); else p.say(FF.T.noPhoto); };
    const state = x => (x.guest ? T.noApp : x.gone ? T.leftSchool : T.missing);
    const table = () => [[T.who, ...r.items.map(i => i.label)], ...list.map(x => [x.name, ...r.items.map((i, k) => (x.values ? valueText(i, x.values[i.id]) : k ? '' : state(x)))])];
    const print = () => {
      const esc = W.esc, [top, ...body] = table();
      printSheet('<h1>' + esc(r.title) + '</h1><table><thead><tr>' + top.map(t => '<th>' + esc(t) + '</th>').join('') + '</tr></thead><tbody>' + body.map((cells, y) => '<tr>' + cells.map((t, k) => {
        const mark = k && r.items[k - 1].type === 'sign' && (marks[list[y].who] || {})[r.items[k - 1].id];
        return '<td>' + (mark ? '<img src="' + esc(mark) + '" alt="">' : esc(String(t))) + '</td>'; }).join('') + '</tr>').join('') + '</tbody></table>');
    };
    const head = (k, label) => h(W.sort.Head, { sort, k, label, set: setSort, cols });
    const said = l => [T.what[l.what] || '', l.from && l.to ? l.from + ' → ' + l.to : l.from || l.to || ''].filter(Boolean).join(' · ');
    return html`<${Popup} title=${r ? r.title + ' · ' + T.answers : T.answers} size="wide" busy=${busy} onClose=${close} foot=${html`<span class="wk-left"><${Btn} disabled=${!r || busy} onClick=${print}>${T.print}<//><${Btn} disabled=${!r || busy} onClick=${() => saveTable(p.opts, p.say, r.title, r.title + '.xlsx', table())}>${T.excel}<//>
        ${r && r.mine && r.form ? html`<${Btn} disabled=${busy || !given.length || hasSign && given.some(x => !marks[x.who])} onClick=${() => save(FF.savePdf)}>${T.pdf}<//>${FF.isExcel(r.form) ? html`<${Btn} disabled=${busy || !given.length || P.WEB} onClick=${() => save(FF.saveExcel, { text: (i, x) => valueText(i, x.values[i.id]) })}>${T.xls}${P.WEB ? html`<${FF.PcTag} />` : null}<//>` : null}` : null}</span>
        ${r && r.mine ? html`<${Btn} disabled=${busy} onClick=${close}>${T.close}<//>${r.closed ? html`<${Btn} disabled=${busy} onClick=${() => run('reqOpen', () => T.openDone)}>${T.reopen}<//>` : html`<${Btn} primary disabled=${busy} onClick=${() => run('reqClose', () => T.shutDone)}>${T.shut}<//>`}`
          : html`<${Btn} primary onClick=${close}>${T.close}<//>`}`}>
      ${!r ? html`<div class="wk-gather"><${Said} got=${got && !got.rows && !got.error ? { error: 403 } : got} denied=${T.denied} /></div>` : html`
        <div class="wk-bar wk-ahead">${r.closed ? html`<${Chip}>${T.closed}<//>` : null}<${Chip} tone=${away.length ? 'warn' : 'ok'}>${away.length ? T.notIn(away.length) : T.allIn(r.got)}<//><span class="tt-sub wk-cut wk-names" title=${names}>${names}</span>
          <span class="tt-sp"></span><span class=${late && away.length && !r.closed ? 'wk-late' : 'tt-sub'}>${untilText(r.until) + (late ? ' · ' + T.late : '')}</span><${Unsigned} ink=${inks} />
          ${r.mine && r.until && !r.closed ? html`<${Btn} disabled=${busy || resting || !late || !away.length} onClick=${async () => { await run('reqRemind', b => T.told(b.told || 0)); rest(); }}>${T.tell}<//>` : null}</div>
        <div class="wk-tablewrap wk-gather"><table class=${'wk-table wk-got wk-n' + Math.min(r.items.length, 8)}><thead><tr>${head('name', T.who)}${r.items.map(i => head(i.id, i.label))}</tr></thead>
          <tbody>${list.map(x => html`<tr key=${x.who}><td title=${x.name}>${x.name}</td>${r.items.map((i, k) => html`<td>${x.values ? html`<${ItemValue} item=${i} value=${x.values[i.id]} mark=${(marks[x.who] || {})[i.id]} open=${() => view(x.values[i.id])} />`
            : k ? null : html`<${Chip} tone=${x.guest || x.gone ? '' : 'warn'}>${state(x)}<//>`}</td>`)}</tr>`)}</tbody></table></div>
        ${r.log ? html`<h5 class="wk-logh">${T.log}</h5><ul class="wk-list wk-log">${r.log.map((l, i) => html`<li key=${i}><span class="wk-where">${C.stamp(l.at)}</span><span class="wk-cut">${l.by}</span><span class="wk-cut" title=${said(l)}>${said(l)}</span></li>`)}</ul>` : null}
        ${shot ? html`<button type="button" class="wk-shotover" aria-label=${T.close} onClick=${() => setShot(null)}><img src=${shot} alt=${FF.T.kinds.photo} /></button>` : null}
        <p class="wk-note wk-say" role="alert">${note}</p>`}<//>`;
  }

  const ofKind = (data, kind) => data && { ...data, ...Object.fromEntries(['received', 'sent', 'shared', 'all'].filter(k => data[k]).map(k => [k, data[k].filter(r => r.kind === kind)])) };
  const untilCol = today => ({ k: 'until', label: T.until, cls: 'wk-w-until', type: 'date', first: 1, get: r => r.until, tip: r => untilText(r.until), draw: r => html`${r.until ? dot(r.until) : T.free}${isLate(r, today) && !r.closed && !r.done && (r.of === undefined || r.got !== r.of) ? html` <span class="wk-late">${T.late}</span>` : null}` });
  const card = (name, right, body) => html`<section class="tt-card wk-reqcard"><div class="wk-bar"><h3 class="tt-h3">${name}</h3><span class="tt-sp"></span>${right}</div>${body}</section>`;

  /* ---------- the page ---------- */
  function CollectPage(p) {
    const { opts, say } = p, R = useRead(() => ask(opts, 'reqList'), b => Array.isArray(b.received) && Array.isArray(b.sent));
    const [pop, setPop] = useState(null), [form, setForm] = useState(null), [people, setPeople] = useState([]), [note, setNote] = useState(''), [busy, setBusy] = useState(false);
    const [mine, setMine] = useState(new Set()), [every, setEvery] = useState(new Set()), [parents, setParents] = useState(null), start = useRef(''), held = useRef(null);
    if (!held.current) held.current = saver(opts);
    const close = () => { setPop(null); setNote(''); setParents(null); held.current.forget(); };
    // What is typed in the form counts in the popups it hands over to as well.
    const [leave, question] = useGuard(!!pop && ['form', 'mark', 'to', 'share', 'forms', 'past'].includes(pop.kind) && formSig(form) !== start.current, close, busy);
    useFrame(p, { busy: R.busy || busy, readAt: R.readAt, band: R.trouble ? { text: T.failed, again: true } : null, reload: R.read });
    useEffect(() => { if (p.target.id) setPop({ kind: 'answer', id: p.target.id }); }, [p.target.n, p.target.id]);
    // reqList has every kind; 연수 서명 is work-sign.js.
    const data = ofKind(R.data, 'collect');
    if (!data) return R.busy ? html`<p class="tt-loading" role="status">${T.reading}</p>` : null;
    const today = data.today, sent = [...data.sent, ...data.shared.map(r => ({ ...r, shared: true }))];

    const allPeople = async () => { const r = await ask(opts, 'people'); if (r && r.status === 200 && Array.isArray(r.body.people)) { setPeople(r.body.people); return r.body.people; } return null; };
    // The files of a form that is on the server; false when they could not be read. own: they are this request's already.
    const fetchForm = async (action, id, form, own = true) => { setBusy(true); const got = await FF.loadForm(p, action, id, form, true); setBusy(false); if (!got) { say(FF.T.unread); return false; } if (own) got.refs = { year: { ...FF.refsOf(form), until: '' } }; return got; };
    const file = async () => {
      if (form.form) { setPop({ kind: 'mark' }); return; }
      setBusy(true); setNote(FF.T.opening); const got = await FF.openForm(p); setBusy(false); setNote(got && got.error || '');
      if (got && !got.error) { setForm({ ...form, form: got, title: form.title || got.name.replace(/\.[^.]+$/, '').slice(0, 100) }); setPop({ kind: 'mark' }); }
    };
    const opened = f => { start.current = formSig(f); held.current.forget(); setForm(f); setNote(''); setPop({ kind: 'form' }); };
    const begin = () => { opened(newForm()); allPeople(); };
    const change = async id => {
      setBusy(true);
      const [r] = await Promise.all([ask(opts, 'reqRead', { id }), allPeople()]);
      setBusy(false);
      if (!r || r.status !== 200 || !r.body.mine) { say(r && r.status === 404 ? T.gone : T.failed); R.read(); return; }
      const b = r.body, file = b.form ? await fetchForm('reqFile', id, b.form) : null;
      if (file === false) return;
      opened({ id, title: b.title, items: drafts(b.items, b.form), form: file, to: b.to.map(x => x.who), until: b.until || '', free: !b.until, view: b.view, sharers: b.sharers.map(x => x.who), ...savedOf(b) });
    };
    // What a form that changes a request has to know of the saved one. base: its questions (askKey).
    const savedOf = b => ({ rev: b.rev, was: b.until, saved: b.view, base: askKey(b.items, b.form), locked: b.rows.filter(x => x.values).map(x => x.who), extra: b.to.map(x => ({ ...x, app: !x.guest })) });
    // A change that was made on an older copy: what is typed stays and takes the new `rev`, so that the next press can save it. When
    // the questions themselves were changed elsewhere the two cannot be put together: the form closes, as for a request that is gone.
    const catchUp = async (f, before) => {
      const r = await ask(opts, 'reqRead', { id: f.id }), b = r && r.status === 200 && r.body.mine && !r.body.closed ? r.body : null;
      if (!b) { if (r && [200, 403, 404].includes(r.status)) { close(); say(r.status === 404 ? T.gone : T.stale); } else setNote(T.failed); return; }
      const own = before.includes(wholeKey(b));
      if (!own && askKey(b.items, b.form) !== f.base) { close(); say(T.stale); return; }
      held.current.forget(); setForm({ ...f, ...savedOf(b) }); setNote(own ? WT.beforeEdit : T.stale); allPeople();
    };
    const request = async () => {
      const bad = !form.title.trim() ? T.needName : itemTrouble(form) || (!form.to.length ? T.needTo : !form.free && !form.until ? T.needUntil : !form.free && form.until < today && form.until !== form.was ? T.badUntil : '');
      if (bad) { setNote(bad); return; }
      setBusy(true); setNote(form.form ? FF.T.saving : '');
      const items = FF.named(form.items), f = { ...form, items }, file1 = f.form ? await FF.storeForm(p, f.form, items, '', f.free ? null : f.until) : { form: null };
      setForm(f);   // an item keeps the name it was sent under
      if (file1.error !== undefined) { setBusy(false); setNote(file1.error || errorOf(file1.reply)); return; }
      const body = { form: file1.form, ...(f.id ? { id: f.id, rev: f.rev } : { kind: 'collect' }), title: f.title.trim(), items: itemsOut({ items }), to: f.to, until: f.free ? null : f.until, view: f.view, sharers: f.sharers };
      const { reply, before } = await held.current.send(f.id ? 'reqEdit' : 'reqMake', body, f.id ? wholeKey(body) : R.data.sent.map(r => r.id));
      const error = !lost(reply) && reply.body && reply.body.error;
      if (error === 'stale') {
        if (f.id) await catchUp(f, before);
        else {
          const made = await madeBefore(() => ask(opts, 'reqList'), R.put, b => b.sent.map(r => r.id), before);
          if (made) { close(); setMine(new Set()); say(WT.before); }
          else { setNote(made === null ? T.failed : T.stale); if (made === false) { held.current.forget(); allPeople(); } }
        }
        setBusy(false); return;
      }
      setBusy(false);
      R.read();
      if (reply && reply.status === 200) { close(); setMine(new Set()); say(f.id ? T.changed : T.made(askedOf(reply.body, f.to.length))); return; }
      if (f.id && ['gone', 'closed'].includes(error)) { close(); say(errorOf(reply)); return; }
      setNote(lost(reply) ? WT.unsure : errorOf(reply));
    };
    const keep = async () => {
      const bad = !form.title.trim() ? T.needName : itemTrouble(form);
      if (bad) { setNote(bad); return; }
      setBusy(true); setNote(form.form ? FF.T.saving : '');
      const items = FF.named(form.items), file1 = form.form ? await FF.storeForm(p, form.form, items, 'keep') : { form: null };
      if (file1.error !== undefined) { setBusy(false); setNote(file1.error || errorOf(file1.reply)); return; }
      const { reply, before } = await held.current.send('formSave', { name: form.title.trim(), items: itemsOut({ items }), kind: 'collect', form: file1.form });
      setBusy(false); setNote('');
      if (reply && reply.status === 200) { FF.spent(form.form, 'keep'); say(T.savedForm); }
      else if (before.length && !lost(reply) && reply.body && reply.body.error === 'stale') { held.current.forget('formSave'); FF.spent(form.form, 'keep'); setNote(WT.before); }
      else setNote(lost(reply) ? WT.unsure : reply && reply.body && reply.body.error === 'capacity' ? T.formsFull : errorOf(reply));
    };
    const use = async (row, kind) => {
      const got = row.form ? await fetchForm(kind === 'forms' ? 'formFile' : 'reqFile', row.id, row.form, false) : null;
      if (got === false) return;
      setForm({ ...form, title: row.name || row.title, form: got, items: drafts(row.items, row.form).map(({ id: _id, ...i }) => i) }); setPop({ kind: 'form' }); setNote(''); };
    const erase = async ids => {
      setBusy(true); const reply = await send(opts, 'reqDelete', { ids }); setBusy(false);
      close(); setMine(new Set()); setEvery(new Set()); say(reply && reply.status === 200 ? T.deleted(ids.length) : errorOf(reply)); R.read();
    };
    const flip = (now, set) => id => { const next = new Set(now); if (!next.delete(id)) next.add(id); set(next); };
    const until = untilCol(today);
    const title = { k: 'title', label: T.title, type: 'text', get: r => r.title, draw: r => html`${r.title}` };
    const count = { k: 'got', label: T.count, cls: 'wk-w-got', type: 'num', get: r => r.got, tip: r => r.got + ' / ' + r.of, draw: r => html`<b>${r.got}</b> / ${r.of}` };
    const state = r => (r.done ? T.done : r.closed ? T.closed : T.missing), of = (set, rows) => rows.filter(r => set.has(r.id));
    const own = of(mine, data.sent), others = of(every, data.all || []);
    return html`<div class="wk-collect">
      <div class="wk-bar wk-top"><span class="tt-sp"></span><${Btn} primary disabled=${busy} onClick=${begin}>${T.make}<//></div>
      ${card(T.got, null, html`<${List} name=${T.got} none=${T.noGot} rows=${data.received} press=${r => setPop({ kind: 'answer', id: r.id })} cols=${[title,
        { k: 'by', label: T.by, cls: 'wk-w-by', type: 'text', get: r => r.by, draw: r => r.by }, until,
        { k: 'state', label: T.state, cls: 'wk-w-state', type: 'order', order: [T.missing, T.done, T.closed], get: state, draw: r => html`<${Chip} tone=${r.done ? 'ok' : r.closed ? '' : 'warn'}>${state(r)}<//>` }]} />`)}
      ${card(T.sent, html`<${Btn} disabled=${busy || own.length !== 1 || own[0].closed} onClick=${() => change(own[0].id)}>${T.fix}<//><${Btn} disabled=${busy || !own.length} onClick=${() => setPop({ kind: 'delete', rows: own })}>${T.del}<//>`,
        html`<${List} name=${T.sent} none=${T.noSent} rows=${sent} press=${r => setPop({ kind: 'answers', id: r.id })} tick=${flip(mine, setMine)} chosen=${mine} cols=${[title, count, until,
          { k: 'state', label: T.state, cls: 'wk-w-state', type: 'order', order: [T.closed, T.shared], get: r => (r.closed ? T.closed : r.shared ? T.shared : null), draw: r => html`${r.closed ? html`<${Chip}>${T.closed}<//>` : r.shared ? html`<${Chip}>${T.shared}<//>` : null}` }]} />`)}
      ${data.all ? card(T.all, html`<${Btn} disabled=${busy || !others.length} onClick=${() => setPop({ kind: 'delete', rows: others })}>${T.del}<//>`,
        html`<${List} name=${T.all} none=${T.noSent} rows=${data.all} press=${r => flip(every, setEvery)(r.id)} tick=${flip(every, setEvery)} chosen=${every} cols=${[title, { k: 'by', label: T.by, cls: 'wk-w-by', type: 'text', get: r => r.by, draw: r => r.by }, count, until]} />`) : null}
      ${p.work.includes('homeroom') || data.all ? html`<${window.TMWorkConsent.HomeConsents} p=${p} make=${parents} opened=${close} failed=${text => { setParents(null); say(text); }} />` : null}
      ${!pop ? null : pop.kind === 'form' ? html`<${FormPop} key="form" form=${form} set=${f => { setForm(f); setNote(''); }} people=${[...people, ...(form.extra || []).filter(x => !people.some(y => y.who === x.who))]} today=${today} busy=${busy} note=${note} go=${kind => (kind === 'file' ? file() : setPop({ kind }))} request=${request} keep=${keep} close=${close} leave=${leave} />`
        : pop.kind === 'mark' ? html`<${FF.MarkPop} key="mark" p=${p} form=${form.form} items=${form.items.filter(i => i.label.trim() || i.mark)} close=${() => { setPop({ kind: 'form' }); if (!form.items.some(i => i.mark)) setForm({ ...form, form: null }); }} ok=${items => { setForm({ ...form, items }); setPop({ kind: 'form' }); }} />`
        : pop.kind === 'to' ? html`<${PeoplePop} key="to" p=${p} title=${T.to} ids=${form.to} fixed=${form.locked} extra=${form.extra} other=${!form.id && p.work.includes('homeroom') ? html`<${Btn} disabled=${!!parents} onClick=${() => setParents({ title: form.title, until: form.until, free: form.free, items: form.items.filter(i => i.label.trim() || i.mark), form: form.form, filled: formSig(form) !== start.current })}>${window.TMWorkConsent.parents}<//>` : null} close=${() => setPop({ kind: 'form' })} save=${(to, all) => { setForm({ ...form, to }); setPeople(all); setNote(''); setPop({ kind: 'form' }); }} />`
        : pop.kind === 'share' ? html`<${PeoplePop} key="share" p=${p} title=${T.share} teachers=${data.me || ' '} ids=${form.sharers} close=${() => setPop({ kind: 'form' })} save=${sharers => { setForm({ ...form, sharers }); setPop({ kind: 'form' }); }} />`
        : pop.kind === 'forms' || pop.kind === 'past' ? html`<${SourcePop} key=${pop.kind} p=${p} kind=${pop.kind} filled=${!!form.form || !!form.title.trim() || form.items.some(i => i.label.trim())} waiting=${busy} use=${row => use(row, pop.kind)} close=${() => setPop({ kind: 'form' })} />`
        : pop.kind === 'answer' ? html`<${AnswerPop} key=${'a' + pop.id} p=${p} id=${pop.id} changed=${R.read} answers=${() => setPop({ kind: 'answers', id: pop.id })} close=${close} />`
        : pop.kind === 'answers' ? html`<${AnswersPop} key=${'g' + pop.id} p=${p} id=${pop.id} changed=${R.read} close=${close} />`
        : html`<${Popup} key="delete" title=${T.del} busy=${busy} onClose=${close} foot=${html`<${Btn} data-autofocus disabled=${busy} onClick=${close}>${T.cancel}<//><${Btn} primary disabled=${busy} onClick=${() => erase(pop.rows.map(r => r.id))}>${T.del}<//>`}>
          <p class="tt-say">${T.ask(pop.rows.length)}</p><p class="tt-say">${T.askGone}</p><ul class="wk-list wk-dels">${pop.rows.map(r => html`<li key=${r.id}><span class="wk-cut" title=${r.title}>${r.title}</span></li>`)}</ul><//>`}
      ${question}</div>`;
  }

  window.TMWorkForms = { T, itemTrouble, itemsOut, drafts, valueText, ItemValue, PeoplePop, SourcePop, List, Said, useAsk, useMarks, Unsigned, askedOf, askKey, wholeKey, formSig, printSheet, peopleText, dot, untilText, untilCol, isLate, errorOf, ofKind, card };
  // Every registered teacher has the row: 'requests' is what the server's list always holds.
  window.TMWork.page('collect', { title: T.title, icon: 'inbox', show: work => work.includes('requests'), component: CollectPage });
})();
