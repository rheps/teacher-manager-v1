/* 학교 업무 › 학부모 동의서 (work.js page 'consent'; collection-06, 07, 11, 24; docs/design/merged-parts/duty-screens/parent-consent.png):
   what the parents of whole classes are asked, and their 동의 · 미동의 with a signature. The person in charge has the page; a homeroom
   teacher makes one for the own class out of 자료집계 만들기 (대상: 우리 반 학부모) and sees 우리 반 학부모 동의서 there (HomeConsents).
   Only the parent writes: there is nothing here that enters or changes an answer.

   The question is the teacher's own form file (work-form.js) or, without one, a few lines of 내용. A date closes nothing: only [마감] does.
   Server: src/work/consent.js. Reads conList, conRead { id }, conInk { id, who }, conFile { id, file }, conPast; writes conMake, conEdit,
   conClose, conOpen, conDelete { ids }, conRemind { id }. C6 and C7 as in work-collect.js. What is typed on the page stays while the window
   is open (p.keep), also when another row of the menu was shown. */
(function () {
  'use strict';
  const { useState, useEffect, useRef } = window.preactHooks;
  const P = window.TMTT.Parts, C = window.TMTT.Core, W = window.TMWire, { html, Btn, Chip, Popup, More } = P;
  const { T: WT, ask, send, lost, useRead, useFrame, saveTable, Select, saver, madeBefore, useGuard, useRest } = window.TMWork, FF = window.TMWorkFormFile;
  const { T: G, SourcePop, List, Said, useAsk, printSheet, dot, untilText, untilCol, isLate, errorOf, card, itemTrouble, itemsOut, drafts, valueText, ItemValue, askKey, wholeKey, formSig } = window.TMWorkForms;
  const T = {
    title: '학부모 동의서', person: '학부모 동의서 담당자', name: '이름', to: '대상', until: G.until, words: '내용', sent: '보낸 동의서', all: '보낸 동의서 모두', home: '우리 반 학부모 동의서', parents: '우리 반 학부모', fix: '동의서 고치기',
    yes: '동의', no: '미동의', missing: '미제출', at: '제출한 때', klass: '반', number: '번호', every: '모든 반', none: '보낸 동의서가 없어요.', agree: '동의 여부', sign: '학부모 서명', add: '항목 추가', item: '항목',
    pickTo: '반 고르기', count: n => '학부모 ' + n + '명', grade: g => g + '학년', failed: '학부모 동의서를 읽지 못했어요.',
    needName: '동의서 이름을 적어 주세요.', needWords: '내용을 적거나 양식 파일을 골라 주세요.', needAgree: '동의와 미동의 칸을 표시해 주세요.', needSign: '학부모 서명 칸을 표시해 주세요.', needTo: '반을 골라 주세요.',
    made: n => '학생 ' + n + '명의 학부모에게 보냈어요.', told: n => (n === null ? '알림을 보냈는지 확인하지 못했어요.' : n ? '학생 ' + n + '명의 학부모에게 알렸어요.' : '알림을 받을 수 있는 휴대폰이 없어요.'),
    del: n => '동의서 ' + n + '개를 삭제할까요?', delGone: '학부모가 낸 답과 서명도 함께 삭제돼요.', answered: '이미 답한 학부모가 있어 바꿀 수 없어요.', gone: '삭제된 동의서예요.', closedNow: '마감된 동의서예요.', left: '이 반에 없음',
    what: { made: '요청함', words: '내용 바꿈', until: '기한', classes: '대상', closed: '마감', opened: '마감 취소', told: '알림 보냄' },
  };
  const wrong = r => (!lost(r) && ({ answered: T.answered, gone: T.gone, closed: T.closedNow })[r.body && r.body.error] || errorOf(r));
  const two = () => [{ key: FF.key(), label: T.agree, type: 'agree', options: '' }, { key: FF.key(), label: T.sign, type: 'sign', options: '' }];
  const fresh = (more = {}) => ({ id: '', title: '', note: '', items: two(), form: null, until: '', free: false, classes: [], locked: false, duty: true, ...more });
  const targetText = (classes, all) => {
    const has = new Set(classes), keys = all.map(c => c.key), out = [];
    if (!classes.length) return T.pickTo;
    if (keys.length && keys.every(k => has.has(k))) return '전교 ' + T.every;
    for (const g of [...new Set(classes.map(k => k.split('-')[0]))].sort()) { const grade = keys.filter(k => k.startsWith(g + '-')); if (grade.length > 1 && grade.every(k => has.has(k))) out.push(T.grade(g) + ' ' + T.every); else out.push(...classes.filter(k => k.startsWith(g + '-'))); }
    return out.join(' · ');
  };
  const squash = text => String(text || '').replace(/\s+/g, ' ').trim();
  const heads = (classes, all) => all.filter(c => classes.includes(c.key)).reduce((n, c) => n + c.n, 0);

  function trouble(f, today) {
    if (!f.title.trim()) return T.needName;
    if (!f.form && !f.note.trim()) return T.needWords;
    const agree = f.items.find(i => i.type === 'agree'), sign = f.items.find(i => i.type === 'sign');
    if (!agree || f.form && !(agree.mark && agree.mark.boxes.length > 1)) return T.needAgree;
    if (!sign || f.form && !sign.mark) return T.needSign;
    return itemTrouble(f) || (!f.classes.length ? T.needTo : !f.free && !f.until ? G.needUntil : !f.free && f.until < today && f.until !== f.was ? G.badUntil : '');
  }

  // The form file at the left (or 내용), what is asked at the right. In the page and in a popup; foot: the buttons under it.
  function ConsentForm({ p, f, set, all, today, busy, note, go, foot, own }) {
    const put = more => set({ ...f, ...more }), m = FF.useMarking(f.items, items => put({ items })), off = busy || f.locked, props = { form: f.form, items: f.items, set: m.set, hot: m.hot, setHot: m.setHot, say: p.say, parent: true, off };
    const field = (label, body) => html`<div class="wk-f"><span class="wk-lab">${label}</span>${body}</div>`;
    const opener = (text, label, press, no, faint) => html`<button type="button" class=${'tt-select wk-opener' + (faint ? ' none' : '')} title=${text} aria-label=${label + ' ' + text} aria-haspopup="dialog" disabled=${no} onClick=${press}><span class="wk-cut">${text}</span></button>`;
    const file = async () => {
      go({ busy: true, note: FF.T.opening });
      const got = await FF.openForm(p);
      go({ busy: false, note: got && got.error || '' });
      if (got && !got.error) put({ form: got, items: [], title: f.title || got.name.replace(/\.[^.]+$/, '').slice(0, 100) });
    };
    const find = () => { let over = false; const next = FF.findAll(f.form, f.items, true, () => { over = true; }), n = next.length - f.items.length; if (n > 0) m.set(next); p.say(over ? FF.T.many : n > 0 ? FF.T.found(n) : FF.T.none); };
    const target = targetText(f.classes, all), n = heads(f.classes, all);
    return html`<div class="wk-con"><div class="wk-conleft">${f.form ? html`<div class="wk-fview"><${FF.MarkSheet} ...${props} ghost=${m.ghost} /></div>`
      : html`<label class="wk-words"><span class="wk-lab">${T.words}</span><textarea class="tt-area" maxlength="2000" disabled=${off} value=${f.note} onInput=${e => put({ note: e.target.value })}></textarea></label>`}</div>
      <div class="wk-conright">
        ${field(FF.T.form, html`${opener(f.form ? f.form.name : FF.T.pick, FF.T.form, file, off || P.WEB, !f.form)}<button type="button" class="wk-x" aria-label=${FF.T.dropForm} title=${FF.T.dropForm} disabled=${off || !f.form} onClick=${() => put({ form: null, items: two() })}>✕</button>${P.WEB ? html`<${FF.PcTag} />` : null}`)}
        ${field(T.name, html`<input class="tt-input" maxlength="100" aria-label=${T.name} disabled=${off} value=${f.title} onInput=${e => put({ title: e.target.value })} />`)}
        ${field(T.to, own ? html`<span class="wk-cut">${own}</span>` : opener(f.classes.length ? target + ' · ' + T.count(n) : target, T.to, () => go({ pop: 'to' }), busy, !f.classes.length))}
        ${field(T.until, html`<input class="tt-input wk-date" type="date" aria-label=${T.until} min=${today} disabled=${busy || f.free} value=${f.free ? '' : f.until} onInput=${e => put({ until: e.target.value })} />
          <label class="wk-tick"><input type="checkbox" checked=${f.free} disabled=${busy} onChange=${() => put({ free: !f.free })} /><span>${G.free}</span></label>`)}
        <div class="wk-fside"><${FF.ItemList} ...${props} setGhost=${m.setGhost} fixed=${i => !f.form && (i.type === 'agree' || i.type === 'sign' && f.items.filter(x => x.type === 'sign').length === 1)} /></div>
        <div class="wk-bar wk-confoot">${f.form ? html`<${Btn} disabled=${off} onClick=${find}>${FF.T.find}<//>` : html`<${Btn} disabled=${off || f.items.length >= FF.MOST} onClick=${() => m.set([...f.items, { key: FF.key(), label: T.item + ' ' + (f.items.length - 1), type: 'text', options: '' }])}>${T.add}<//>`}
          <${Btn} disabled=${off || !m.canUndo} onClick=${m.undo}>${FF.T.undo}<//><span class="tt-sp"></span>${foot || null}</div>
        <p class=${'wk-note wk-say' + ([FF.T.opening, FF.T.saving].includes(note) ? ' busy' : '')} role="alert">${note}</p></div></div>`;
  }

  function ClassPop({ all, on: first, save, close }) {
    const [on, setOn] = useState(new Set(first)), grades = [...new Set(all.map(c => c.key.split('-')[0]))], of = g => all.filter(c => c.key.startsWith(g + '-'));
    const flip = (list, yes) => setOn(was => { const next = new Set(was); for (const c of list) if (yes) next.add(c.key); else next.delete(c.key); return next; });
    const tick = (list, text) => { const n = list.filter(c => on.has(c.key)).length; return html`<label class="wk-tick"><input type="checkbox" checked=${n > 0 && n === list.length} indeterminate=${n > 0 && n < list.length} onChange=${() => flip(list, n < list.length)} /><span>${text}</span><small class="tt-sub">${list.reduce((a, c) => a + c.n, 0)}</small></label>`; };
    return html`<${Popup} title=${T.to} size="mid" onClose=${close} foot=${html`<${Btn} onClick=${close}>${G.cancel}<//><${Btn} primary disabled=${!on.size} onClick=${() => save([...on])}>${G.ok}<//>`}>
      <div class="wk-bar wk-ahead">${tick(all, '전교 ' + T.every)}<span class="tt-sp"></span><b>${T.count(heads([...on], all))}</b></div>
      <div class="wk-conclasses">${grades.map(g => html`<div class="wk-congrade" key=${g}>${tick(of(g), T.grade(g) + ' ' + T.every)}<div>${of(g).map(c => html`<button type="button" key=${c.key} class=${'wk-one' + (on.has(c.key) ? ' on' : '')} aria-pressed=${on.has(c.key) ? 'true' : 'false'} title=${T.count(c.n)} onClick=${() => flip([c], !on.has(c.key))}>${c.key}</button>`)}</div></div>`)}</div><//>`;
  }

  /* ---------- what came in ---------- */
  function ResultPop({ p, id, changed, close }) {
    const [n, setN] = useState(0), got = useAsk(p, 'conRead', { id }, n), [klass, setKlass] = useState(''), [sort, setSort] = useState(null), [busy, setBusy] = useState(false), [note, setNote] = useState(''), [resting, rest] = useRest();
    const r = got && got.rows ? got : null, all = r ? r.rows : [], keys = [...new Set(all.map(x => x.klass))], items = r ? r.items.filter(i => !['agree', 'stNo', 'stName'].includes(i.type)) : [];
    const rows = all.filter(x => !klass || x.klass === klass), given = rows.filter(x => x.at), away = rows.filter(x => !x.at), late = !!r && isLate(r, r.today);
    const said = x => (x.at ? (x.yes ? T.yes : T.no) : T.missing), cell = (i, x) => (x.at ? valueText(i, x.values[i.id]) : '');
    const cols = { klass: { type: 'text', get: x => x.klass }, number: { type: 'num', first: 1, get: x => x.number }, name: { type: 'text', get: x => x.name }, yes: { type: 'order', order: [T.missing, T.no, T.yes], get: said }, at: { type: 'date', get: x => x.at || null }, ...Object.fromEntries(items.map(i => [i.id, { type: 'text', get: x => cell(i, x) || null }])) };
    const list = W.sort.rows(rows, cols, sort), head = (k, label, cls) => W.sort.Head({ sort, k, label, cls, set: setSort, cols });
    const run = async (action, good) => { setBusy(true); setNote(''); const reply = await send(p.opts, action, { id }); setBusy(false); if (reply && reply.status === 200) p.say(good(reply.body)); else setNote(wrong(reply)); setN(n + 1); changed(); };
    const table = () => [[T.klass, T.number, G.who, T.agree, ...items.map(i => i.label), T.at], ...list.map(x => [x.klass, x.number, x.name, said(x), ...items.map(i => cell(i, x)), x.at ? C.stamp(x.at) : ''])];
    const file = klass && r ? r.title + ' ' + klass : r && r.title;
    const print = () => { const [top, ...body] = table(), esc = W.esc, line = (tag, cells) => '<tr>' + cells.map(t => '<' + tag + '>' + esc(String(t)) + '</' + tag + '>').join('') + '</tr>'; printSheet('<h1>' + esc(file) + '</h1><table><thead>' + line('th', top) + '</thead><tbody>' + body.map(b => line('td', b)).join('') + '</tbody></table>'); };
    // The signatures are read only for the forms that are made now.
    const pdf = async () => {
      setBusy(true); p.say(G.making);
      const marks = {}; let good = true;
      for (let i = 0; i < given.length && good; i += 40) { const reply = await ask(p.opts, 'conInk', { id, who: given.slice(i, i + 40).map(x => x.student) }); if (reply && reply.status === 200) Object.assign(marks, reply.body.marks); else good = false; }
      if (good) await FF.savePdf(p, { action: 'conFile', id, title: file, form: r.form, items: r.items, people: given.map(x => { const [grade, group] = x.klass.split('-'); return { name: x.klass + ' ' + x.number + ' ' + x.name, values: x.values, marks: marks[x.student], me: { grade, group, number: x.number, name: x.name } }; }) }); else p.say(FF.T.unsaved);
      setBusy(false);
    };
    const log = l => [T.what[l.what] || '', l.from && l.to ? l.from + ' → ' + l.to : l.from || l.to || ''].filter(Boolean).join(' · ');
    return html`<${Popup} title=${r ? r.title : T.title} size="wide" busy=${busy} onClose=${close} foot=${html`<span class="wk-left"><${Btn} disabled=${!r || busy} onClick=${print}>${G.print}<//><${Btn} disabled=${!r || busy} onClick=${() => saveTable(p.opts, p.say, r.title, file + '.xlsx', table())}>${G.excel}<//>
        ${r && r.mine && r.form ? html`<${Btn} disabled=${busy || !given.length || given.length > 60} why=${given.length > 60 ? T.needTo : null} onClick=${pdf}>${G.pdf}<//>` : null}</span>
        ${r && r.mine ? html`<${Btn} disabled=${busy} onClick=${close}>${G.close}<//>${r.closed ? html`<${Btn} disabled=${busy} onClick=${() => run('conOpen', () => G.openDone)}>${G.reopen}<//>` : html`<${Btn} primary disabled=${busy} onClick=${() => run('conClose', () => G.shutDone)}>${G.shut}<//>`}` : html`<${Btn} primary onClick=${close}>${G.close}<//>`}`}>
      ${!r ? html`<div class="wk-gather"><${Said} got=${got} gone=${T.gone} /></div>` : html`
        <div class="wk-bar wk-ahead">${keys.length > 1 ? html`<${Select} label=${T.klass} value=${klass} set=${setKlass} options=${[['', T.every], ...keys.map(k => [k, k])]} />` : null}
          <${Chip} tone="ok">${T.yes + ' ' + given.filter(x => x.yes).length}<//><${Chip}>${T.no + ' ' + given.filter(x => !x.yes).length}<//><${Chip} tone=${away.length ? 'warn' : ''}>${T.missing + ' ' + away.length}<//>${r.closed ? html`<${Chip}>${G.closed}<//>` : null}
          <span class="tt-sp"></span><span class=${late && away.length && !r.closed ? 'wk-late' : 'tt-sub'}>${untilText(r.until) + (late ? ' · ' + G.late : '')}</span>
          ${r.mine && r.until && !r.closed ? html`<${Btn} disabled=${busy || resting || !late || !all.some(x => !x.at)} onClick=${async () => { await run('conRemind', b => T.told(b.told)); rest(); }}>${G.tell}<//>` : null}</div>
        <div class="wk-tablewrap wk-gather"><table class="wk-table wk-conrows"><thead><tr>${head('klass', T.klass, 'wk-w-no')}${head('number', T.number, 'wk-w-no')}${head('name', G.who, 'wk-w-by')}${head('yes', T.agree, 'wk-w-got')}${items.map(i => head(i.id, i.label))}${head('at', T.at, 'wk-w-at')}</tr></thead>
          <tbody>${list.map(x => html`<tr key=${x.student}><td>${x.klass}</td><td class="wk-num">${x.number}</td><td title=${x.name + (x.gone ? ' · ' + T.left : '')}>${x.name}${x.gone ? html` <span class="tt-sub">${T.left}</span>` : null}</td><td><${Chip} tone=${!x.at ? 'warn' : x.yes ? 'ok' : ''}>${said(x)}<//></td>
            ${items.map(i => html`<td>${x.at ? html`<${ItemValue} item=${i} value=${x.values[i.id]} open=${() => {}} />` : null}</td>`)}<td class="wk-num">${x.at ? C.stamp(x.at) : ''}</td></tr>`)}</tbody></table></div>
        ${r.log ? html`<h5 class="wk-logh">${G.log}</h5><ul class="wk-list wk-log">${r.log.map((l, i) => html`<li key=${i}><span class="wk-where">${C.stamp(l.at)}</span><span class="wk-cut">${l.by}</span><span class="wk-cut" title=${log(l)}>${log(l)}</span></li>`)}</ul>` : null}
        <p class="wk-note wk-say" role="alert">${note}</p>`}<//>`;
  }

  /* ---------- what the page and the homeroom teacher's part share ---------- */
  function useConsents(p) {
    const { opts, say } = p, R = useRead(() => ask(opts, 'conList'), b => Array.isArray(b.sent) && Array.isArray(b.own));
    const [S, setS] = useState({ busy: false, note: '' }), put = more => setS(s => ({ ...s, ...more }));
    const all = R.data ? R.data.classes || (R.data.home ? [{ key: R.data.home, n: R.data.homeSize }] : []) : [];
    // The files of a form that is on the server; false when they could not be read.
    const fetchForm = async (action, id, form, own) => { if (!form) return null; put({ busy: true }); const got = await FF.loadForm(p, action, id, form, true); put({ busy: false }); if (!got) { say(FF.T.unread); return false; } if (own) got.refs = { year: { ...FF.refsOf(form), until: '' } }; return got; };
    // What a form that changes a 동의서 has to know of the saved one. base: its questions; without a form file the 내용 is one of them.
    const questions = b => squash(b.note) + askKey(b.items, b.form), savedOf = b => ({ rev: b.rev, was: b.until, base: questions(b), locked: b.rows.some(x => x.at) });
    // Sends the form f with the request id `held` keeps for it (work.js saver); set(f): what the form is afterwards. true when it was
    // taken, 'gone' when the list has to be looked at instead, false when the form stays: then the note says why.
    const request = async (from, held, set) => {
      const bad = trouble(from, R.data.today);
      if (bad) { put({ note: bad }); return false; }
      put({ busy: true, note: from.form ? FF.T.saving : '' });
      const items = FF.named(from.items), f = { ...from, items }, file = f.form ? await FF.storeForm(p, f.form, items, '', f.free ? null : f.until) : { form: null };
      set(f);   // an item keeps the name it was sent under
      if (file.error !== undefined) { put({ busy: false, note: file.error || wrong(file.reply) }); return false; }
      const body = { ...(f.id ? { id: f.id, rev: f.rev } : { duty: f.duty }), title: f.title.trim(), note: f.form ? '' : f.note.trim(), until: f.free ? null : f.until, classes: f.classes, items: itemsOut({ items }), form: file.form };
      const rows = b => [...b.sent, ...b.own].map(r => r.id), { reply, before } = await held.send(f.id ? 'conEdit' : 'conMake', body, f.id ? wholeKey(body) : rows(R.data)), error = !lost(reply) && reply.body && reply.body.error;
      const stays = note => { put({ busy: false, note }); return false; }, gone = text => { put({ busy: false, note: '' }); held.forget(); say(text); return 'gone'; };
      if (error === 'stale' && f.id) {
        const r = await ask(opts, 'conRead', { id: f.id }), b = r && r.status === 200 && r.body.mine && !r.body.closed ? r.body : null;
        R.read();
        if (!b) return r && [200, 403, 404].includes(r.status) ? gone(r.status === 404 ? T.gone : G.stale) : stays(G.failed);
        const own = before.includes(wholeKey(b));
        if (!own && questions(b) !== f.base) return gone(G.stale);
        held.forget(); set({ ...f, ...savedOf(b) });
        return stays(own ? WT.beforeEdit : G.stale);
      }
      if (error === 'stale') {
        const made = await madeBefore(() => ask(opts, 'conList'), R.put, rows, before);
        if (made) { FF.spent(f.form); return gone(WT.before); }
        if (made === false) held.forget();
        return stays(made === null ? G.failed : G.stale);
      }
      R.read();
      if (reply && reply.status === 200) { put({ busy: false, note: '' }); if (!f.id) FF.spent(f.form); say(f.id ? G.changed : T.made(heads(f.classes, all))); return true; }
      if (f.id && ['gone', 'closed'].includes(error)) return gone(wrong(reply));
      return stays(lost(reply) ? WT.unsure : wrong(reply));
    };
    const keep = async (f, held) => {
      const bad = !f.title.trim() ? T.needName : trouble({ ...f, classes: ['-'], free: true, note: f.note || '-' }, ''); if (bad) { put({ note: bad }); return; }
      put({ busy: true, note: f.form ? FF.T.saving : '' });
      const items = FF.named(f.items), file = f.form ? await FF.storeForm(p, f.form, items, 'keep') : { form: null };
      if (file.error !== undefined) { put({ busy: false, note: file.error || wrong(file.reply) }); return; }
      const { reply, before } = await held.send('formSave', { name: f.title.trim(), items: itemsOut({ items }), kind: 'consent', form: file.form }), ok = reply && reply.status === 200;
      const earlier = before.length > 0 && !lost(reply) && !!reply.body && reply.body.error === 'stale';   // a press before this one was saved
      if (ok || earlier) FF.spent(f.form, 'keep');
      if (ok) say(G.savedForm); else if (earlier) held.forget('formSave');
      put({ busy: false, note: ok ? '' : earlier ? WT.before : lost(reply) ? WT.unsure : reply && reply.body && reply.body.error === 'capacity' ? G.formsFull : wrong(reply) });
    };
    const load = async (f, row, kind) => { const got = await fetchForm(kind === 'forms' ? 'formFile' : 'conFile', row.id, row.form, false); return got === false ? null : { ...f, title: row.name || row.title, note: row.note || '', form: got, items: drafts(row.items, row.form).map(({ id: _id, ...i }) => i) }; };
    const change = async id => {
      put({ busy: true }); const r = await ask(opts, 'conRead', { id }); put({ busy: false });
      if (!r || r.status !== 200 || !r.body.mine) { say(r && r.status === 404 ? G.gone : G.failed); R.read(); return null; }
      const b = r.body, got = await fetchForm('conFile', id, b.form, true);
      return got === false ? null : { id, title: b.title, note: b.note, items: drafts(b.items, b.form), form: got, until: b.until || '', free: !b.until, classes: b.classes, duty: b.duty, ...savedOf(b) };
    };
    const erase = async ids => { put({ busy: true }); const reply = await send(opts, 'conDelete', { ids }); put({ busy: false }); say(reply && reply.status === 200 ? G.deleted(ids.length) : wrong(reply)); R.read(); };
    const shut = async r => { put({ busy: true }); const reply = await send(opts, r.closed ? 'conOpen' : 'conClose', { id: r.id }); put({ busy: false }); say(reply && reply.status === 200 ? (r.closed ? G.openDone : G.shutDone) : wrong(reply)); R.read(); };
    return { R, all, busy: S.busy, note: S.note, put, request, keep, load, change, erase, shut };
  }
  const colsOf = (today, X, by) => {
    const count = (k, label, tone) => ({ k, label, cls: 'wk-w-no3', type: 'num', get: r => r[k], draw: r => html`<${Chip} tone=${r[k] ? tone : ''}>${r[k]}<//>` });
    return [{ k: 'title', label: T.name, type: 'text', get: r => r.title, draw: r => r.title }, ...(by ? [{ k: 'by', label: G.by, cls: 'wk-w-by', type: 'text', get: r => r.by, draw: r => r.by }] : []),
      { k: 'target', label: T.to, cls: 'wk-w-room', type: 'text', get: r => r.target, draw: r => r.target }, { ...untilCol(today), draw: r => html`${untilText(r.until)}${isLate(r, today) && !r.closed && r.missing ? html` <span class="wk-late">${G.late}</span>` : null}` },
      count('yes', T.yes, 'ok'), count('no', T.no, ''), count('missing', T.missing, 'warn'),
      ...(X ? [{ k: 'shut', label: '', cls: 'wk-w-shut', get: () => '', draw: r => (r.manage ? html`<${Btn} disabled=${X.busy} aria-label=${r.title + ' ' + (r.closed ? G.reopen : G.shut)} onClick=${() => X.shut(r)}>${r.closed ? G.reopen : G.shut}<//>` : r.closed ? html`<${Chip}>${G.closed}<//>` : null) }] : [])];
  };
  const DeletePop = ({ rows, busy, close, run }) => html`<${Popup} title=${G.del} busy=${busy} onClose=${close} foot=${html`<${Btn} data-autofocus disabled=${busy} onClick=${close}>${G.cancel}<//><${Btn} primary disabled=${busy} onClick=${run}>${G.del}<//>`}>
    <p class="tt-say">${T.del(rows.length)}</p><p class="tt-say">${T.delGone}</p><ul class="wk-list wk-dels">${rows.map(r => html`<li key=${r.id}><span class="wk-cut" title=${r.title}>${r.title}</span></li>`)}</ul><//>`;
  // Whether [불러오기] would write over something.
  const filled = f => !!(f.title.trim() || f.note.trim() || f.form || f.items.length > 2);
  // A consent in a popup: the homeroom teacher's own, and every one that is changed. first.filled: it came with what was typed elsewhere.
  function ConsentPop({ p, X, first, own, today, close, done }) {
    const [f, setF] = useState(first), [pop, setPop] = useState(''), held = useRef(null), [leave, question] = useGuard(!!first.filled || formSig(f) !== formSig(first), close, X.busy);
    if (!held.current) held.current = saver(p.opts);
    const go = more => { if (more.pop) setPop(more.pop); else X.put(more); };
    if (pop === 'to') return html`<${ClassPop} key="to" all=${X.all} on=${f.classes} close=${() => setPop('')} save=${classes => { setF({ ...f, classes }); X.put({ note: '' }); setPop(''); }} />${question}`;
    if (pop) return html`<${SourcePop} key=${pop} p=${p} filled=${filled(f)} kind=${pop} of="consent" reads=${['formList', 'conPast']} none=${T.none} waiting=${X.busy} close=${() => setPop('')} use=${async row => { const next = await X.load(f, row, pop); if (next) { setF(next); setPop(''); } }} />${question}`;
    return html`<${Popup} key="form" title=${f.id ? T.fix : T.title} size="wide" busy=${X.busy} onClose=${() => leave()} foot=${html`<span class="wk-left">${f.id ? null : html`<${Btn} disabled=${X.busy} onClick=${() => setPop('forms')}>${G.forms}<//><${Btn} disabled=${X.busy} onClick=${() => setPop('past')}>${G.past}<//>`}<${Btn} disabled=${X.busy} onClick=${() => X.keep(f, held.current)}>${G.keep}<//></span>
      <${Btn} disabled=${X.busy} onClick=${() => leave()}>${G.cancel}<//><${Btn} primary disabled=${X.busy} onClick=${async () => { const r = await X.request(f, held.current, setF); if (r) done(r === true); }}>${f.id ? G.save : G.request}<//>`}>
      <${ConsentForm} p=${p} f=${f} set=${next => { setF(next); if (X.note) X.put({ note: '' }); }} all=${X.all} today=${today} busy=${X.busy} note=${X.note} go=${go} own=${own} /><//>${question}`;
  }

  function ConsentPage(p) {
    // The draft and the request id of its save: they outlive this page.
    const kept = p.keep.consent || (p.keep.consent = { f: fresh(), held: saver(p.opts) }), X = useConsents(p), { R } = X, [f, show] = useState(kept.f), setF = next => { kept.f = next; show(next); }, [pop, setPop] = useState(null), [mine, setMine] = useState(new Set());
    useFrame(p, { busy: R.busy || X.busy, readAt: R.readAt, who: [p.me, T.person].filter(Boolean).join(' · '), band: R.trouble ? { text: T.failed, again: true } : null, reload: R.read });
    if (!R.data) return R.busy ? html`<p class="tt-loading" role="status">${G.reading}</p>` : null;
    const { today } = R.data, sent = R.data.sent, own = sent.filter(r => mine.has(r.id)), close = () => { setPop(null); X.put({ note: '' }); };
    const more = [{ text: G.forms, run: () => setPop({ kind: 'forms' }) }, { text: G.past, run: () => setPop({ kind: 'past' }) }, { text: G.keep, run: () => X.keep(f, kept.held) }];
    return html`<div class="wk-collect wk-conpage"><section class="tt-card"><${ConsentForm} key=${f.n || 0} p=${p} f=${f} set=${next => { setF(next); if (X.note) X.put({ note: '' }); }} all=${X.all} today=${today} busy=${X.busy} note=${pop ? '' : X.note} go=${m => { if (m.pop) setPop({ kind: 'to' }); else X.put(m); }}
        foot=${html`<${More} items=${more} /><${Btn} primary disabled=${X.busy} onClick=${async () => { if (await X.request(f, kept.held, setF)) { kept.held.forget(); setF(fresh({ n: (f.n || 0) + 1 })); } }}>${G.request}<//>`} /></section>
      ${card(T.sent, html`<${Btn} disabled=${X.busy || own.length !== 1 || own[0].closed} onClick=${async () => { const next = await X.change(own[0].id); if (next) setPop({ kind: 'form', first: next }); }}>${G.fix}<//><${Btn} disabled=${X.busy || !own.length || own.some(r => !r.del)} onClick=${() => setPop({ kind: 'delete', rows: own })}>${G.del}<//>`,
        html`<${List} name=${T.sent} none=${T.none} rows=${sent} press=${r => setPop({ kind: 'rows', id: r.id })} chosen=${mine} tick=${id => { const s = new Set(mine); if (!s.delete(id)) s.add(id); setMine(s); }} cols=${colsOf(today, X)} />`)}
      ${!pop ? null : pop.kind === 'to' ? html`<${ClassPop} all=${X.all} on=${f.classes} close=${close} save=${classes => { setF({ ...f, classes }); close(); }} />`
        : pop.kind === 'rows' ? html`<${ResultPop} key=${pop.id} p=${p} id=${pop.id} changed=${R.read} close=${close} />`
        : pop.kind === 'form' ? html`<${ConsentPop} key=${pop.first.id} p=${p} X=${X} first=${pop.first} today=${today} close=${close} done=${() => { setMine(new Set()); close(); }} />`
        : pop.kind === 'delete' ? html`<${DeletePop} rows=${pop.rows} busy=${X.busy} close=${close} run=${async () => { await X.erase(pop.rows.map(r => r.id)); setMine(new Set()); close(); }} />`
        : html`<${SourcePop} key=${pop.kind} p=${p} filled=${filled(f)} kind=${pop.kind} of="consent" reads=${['formList', 'conPast']} none=${T.none} waiting=${X.busy} close=${close} use=${async row => { const next = await X.load(f, row, pop.kind); if (next) { setF({ ...next, n: (f.n || 0) + 1 }); close(); } }} />`}</div>`;
  }

  // The items of a 자료집계 as those of a 동의서: 동의 · 미동의 and the parent's signature belong to it, and parents hand in no photo. On a
  // form file 동의 · 미동의 is marked by the teacher.
  const itemsFrom = ({ items, form }) => { const own = items.map(({ id: _id, ...i }) => (i.type === 'photo' ? { ...i, type: 'text' } : i)), [agree, sign] = two(); return form ? own : [agree, ...(own.some(i => i.type === 'sign') ? [] : [sign]), ...own]; };
  // On the page 자료집계: what the own class is asked, and what the 학교 관리자 may delete. make: { title, until, free, items, form, filled }
  // when 자료집계 만들기 is to become one for the parents of the own class; opened(): its popup stands; failed(text): it cannot be opened.
  function HomeConsents({ p, make, opened, failed }) {
    const X = useConsents(p), { R } = X, [pop, setPop] = useState(null), [mine, setMine] = useState(new Set()), [every, setEvery] = useState(new Set());
    useEffect(() => {
      if (!make) return;
      if (!R.data) { R.read().then(good => { if (!good) failed(T.failed); }); return; }
      if (!R.data.home) { failed(T.failed); return; }
      setPop({ kind: 'form', first: fresh({ ...make, items: itemsFrom(make), form: make.form ? { ...make.form, refs: undefined } : null, duty: false, classes: [R.data.home] }) }); opened();
    }, [make, !!R.data]);
    if (!R.data) return R.trouble ? card(T.home, null, html`<p class="wk-empty">${T.failed}</p>`) : null;
    const { today, home, homeSize } = R.data, close = () => { setPop(null); X.put({ note: '' }); }, flip = (now, set) => id => { const s = new Set(now); if (!s.delete(id)) s.add(id); set(s); };
    const rows = R.data.own.map(r => ({ ...r, shared: !r.manage })), own = rows.filter(r => mine.has(r.id)), others = (R.data.all || []).filter(r => every.has(r.id));
    return html`${home ? card(T.home, html`<${Btn} disabled=${X.busy || own.length !== 1 || own[0].closed} onClick=${async () => { const next = await X.change(own[0].id); if (next) setPop({ kind: 'form', first: next }); }}>${G.fix}<//><${Btn} disabled=${X.busy || !own.length || own.some(r => !r.del)} onClick=${() => setPop({ kind: 'delete', rows: own })}>${G.del}<//>`,
        html`<${List} name=${T.home} none=${T.none} rows=${rows} press=${r => setPop({ kind: 'rows', id: r.id })} chosen=${mine} tick=${flip(mine, setMine)} cols=${colsOf(today, X, true).filter(c => c.k !== 'target')} />`) : null}
      ${R.data.all ? card(T.all, html`<${Btn} disabled=${X.busy || !others.length} onClick=${() => setPop({ kind: 'delete', rows: others })}>${G.del}<//>`, html`<${List} name=${T.all} none=${T.none} rows=${R.data.all} press=${r => flip(every, setEvery)(r.id)} chosen=${every} tick=${flip(every, setEvery)} cols=${colsOf(today, null, true)} />`) : null}
      ${!pop ? null : pop.kind === 'rows' ? html`<${ResultPop} key=${pop.id} p=${p} id=${pop.id} changed=${R.read} close=${close} />`
        : pop.kind === 'form' ? html`<${ConsentPop} key=${'f' + pop.first.id} p=${p} X=${X} first=${pop.first} own=${T.parents + ' ' + homeSize + '명'} today=${today} close=${close} done=${() => { setMine(new Set()); close(); }} />`
        : html`<${DeletePop} rows=${pop.rows} busy=${X.busy} close=${close} run=${async () => { await X.erase(pop.rows.map(r => r.id)); setMine(new Set()); setEvery(new Set()); close(); }} />`}`;
  }

  window.TMWorkConsent = { HomeConsents, parents: T.parents };
  window.TMWork.page('consent', { title: T.title, group: 'duty', icon: 'pen', show: work => work.includes('consent'), component: ConsentPage });
})();
