/* 학교 업무 › 전교생 명단 (work.js page 'students'; owner 2026-12-25, confirmed picture
   docs/design/merged-parts/duty-screens/student-list.png), for its person in charge.

   전교생 명단: the student list of the whole school for one school year. Nobody has one file of the whole school, so
   the person drops any Excel tables (several at once: a file a class), or pastes a table from Excel. What was read is
   shown in the popup 「명단 바꾸기」 before anything changes: the classes that were read, the new students, the students
   whose class or number changed, the students of those classes who are not in the files (they become 전출 … only when
   ticked, with 학적 and 변동일), and what could be read two ways (never applied). Only the classes in the files are
   compared. A file that names no class asks for 학년 and 반; a table whose columns are not recognised asks which column
   is 반, 번호 and 이름. Nobody is deleted.

   Server: POST /v1/data/school-students { action: read | preview | apply | add | edit } (src/timetable/students.js).
   C6: a read that failed is said so and the last list stays. C7: one press is one request id; an answer that did not
   come is never sent again, the list is read again. No sentence explains use (UI-NO-EXPLAIN-01); a row is one line.
   On a tablet (TT.Parts.WEB) a file is not read: the reader is the PC program's, so the drop area stands grey with
   「PC 전용」; 엑셀 is made on the device (xlsx-export.js).
   opts (work.js): dataCall(route, body) -> { status, body, unknown }, bridge(name, ...args): student_list_read, _place, _save. */
(function () {
  'use strict';
  const { h } = window.preact;
  const { useState, useEffect, useRef } = window.preactHooks;
  const P = window.TMTT.Parts, C = window.TMTT.Core, W = window.TMWire;
  const { html, Btn, Chip, Popup, Empty, WEB, PcTag } = P;
  const { Select, range, requestKey, lost, useRead, useFrame } = window.TMWork;
  const ROUTE = '/v1/data/school-students';
  const FILE_MAX = 15 * 1024 * 1024, ROWS_MAX = 4000;

  const T = {
    students: '전교생 명단', role: '전교생 명단 담당자',
    drop: '학생 명단 엑셀 파일을 끌어다 놓기', allGrades: '모든 학년', allGroups: '모든 반', grade: n => n + '학년', klass: n => n + '반',
    total: n => '전교 ' + n + '명', people: n => n + '명', number: n => n + '번',
    colClass: '반', colNumber: '번호', colName: '이름', colStatus: '학적', colGrade: '학년', date: '변동일', unused: '쓰지 않음',
    add: '학생 추가', print: '인쇄', excel: '엑셀', edit: '학생 정보 고치기', change: '명단 바꾸기',
    cancel: '취소', save: '저장', apply: '바꾸기', next: '다음', pasted: '붙여 넣은 표',
    added: '새 학생', moved: '반이나 번호가 바뀐 학생', left: '파일에 없는 학생', same: '바뀌지 않은 학생', uncertain: '확인이 필요한 학생',
    why: { twice: '파일에 반과 번호가 같은 학생이 둘 이상 있어요.', apart: '두 파일에서 이 학생의 번호가 달라요.',
      gone: '명단에서 재적이 아닌 학생이에요.', name: '이름이 같은 학생이 있어요.', taken: '명단의 같은 반, 같은 번호에 다른 학생이 있어요.' },
    unread: '이 파일을 학생 명단으로 읽지 못했어요. 바뀐 내용은 없어요.', unopened: '이 파일을 열지 못했어요.', locked: '암호가 걸린 파일이라 열 수 없어요. 암호를 풀고 저장해서 다시 넣어 주세요.',
    stale: '그사이 명단이 바뀌어 다시 읽었어요.', invalid: '입력한 내용을 확인해 주세요.', failed: '학생 명단을 읽지 못했어요.',
    lost: '결과를 확인하지 못해 명단을 다시 읽었어요.', changed: '학생 명단을 바꿨어요.', saved: '저장했어요.',
    empty: '명단에 학생이 아직 없어요.', saveFailed: '파일을 저장하지 못했어요.', denied: '전교생 명단 담당자만 볼 수 있어요.',
    nothing: '바꿀 내용이 없어요.', reading: '읽는 중…',
  };
  const ENROLLED = '재적';
  const classOf = r => r.grade + '-' + r.group;
  const dayShort = iso => iso ? Number(iso.slice(5, 7)) + '.' + Number(iso.slice(8, 10)) : '';
  const base64 = file => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
  const textBase64 = text => { let out = ''; for (const b of new TextEncoder().encode(text)) out += String.fromCharCode(b); return btoa(out); };

  const COLS = {
    klass: { get: r => r.grade * 100 + r.group, type: 'num', first: 1 },
    number: { get: r => r.number, type: 'num', first: 1 },
    name: { get: r => r.name, type: 'text' },
    status: { get: r => r.status, type: 'text' },
  };

  /* ---------- one student: 학생 추가, 학생 정보 고치기 ---------- */
  function StudentPopup({ row, start, statuses, school, close, send }) {
    const [f, setF] = useState(() => row ? { ...row, statusDate: row.statusDate || '' } : { grade: start.grade || 1, group: start.group || 1, number: '', name: '', status: ENROLLED, statusDate: '' });
    const [busy, setBusy] = useState(false), [note, setNote] = useState('');
    const put = more => { setF({ ...f, ...more }); setNote(''); };
    const groups = range(1, Math.max(20, Number(f.group) || 1));
    const save = async () => {
      const number = Number(f.number), name = String(f.name).trim();
      if (!Number.isInteger(number) || number < 1 || number > 999 || !name) { setNote(T.invalid); return; }
      setBusy(true);
      const student = { grade: Number(f.grade), group: Number(f.group), number, name,
        ...(row ? { status: f.status, statusDate: f.status === ENROLLED ? '' : f.statusDate } : {}) };
      const out = await send(row ? 'edit' : 'add', row ? { id: row.id, student } : { student });
      if (out === 'done' || out === 'closed') return;
      setBusy(false);
      setNote(out === 'taken' ? T.why.taken : T.invalid);
    };
    return html`<${Popup} title=${row ? T.edit : T.add} busy=${busy} onClose=${close}
      foot=${html`${note ? html`<span class="tt-dlg-say wk-note" role="alert">${note}</span>` : null}
        <${Btn} disabled=${busy} onClick=${close}>${T.cancel}<//><${Btn} primary data-autofocus=${row ? true : null} disabled=${busy} onClick=${save}>${T.save}<//>`}>
      <div class="wk-form">
        <label class="tt-field">${T.colGrade}<${Select} label=${T.colGrade} value=${f.grade} set=${v => put({ grade: Number(v) })} options=${[...new Set([...C.grades({ school }), Number(f.grade)])].sort((a, b) => a - b).map(n => [n, T.grade(n)])} disabled=${busy} /></label>
        <label class="tt-field">${T.colClass}<${Select} label=${T.colClass} value=${f.group} set=${v => put({ group: Number(v) })} options=${groups.map(n => [n, T.klass(n)])} disabled=${busy} /></label>
        <label class="tt-field">${T.colNumber}<input class="tt-input" type="number" min="1" max="999" value=${f.number} disabled=${busy} onInput=${e => put({ number: e.target.value })} /></label>
        <label class="tt-field">${T.colName}<input class="tt-input" type="text" maxlength="40" value=${f.name} disabled=${busy} onInput=${e => put({ name: e.target.value })} /></label>
        ${row ? html`<label class="tt-field">${T.colStatus}<${Select} label=${T.colStatus} value=${f.status} set=${v => put({ status: v })}
            options=${[...new Set([...statuses, f.status])].map(s => [s, s])} disabled=${busy} /></label>
          <label class="tt-field">${T.date}<input class="tt-input" type="date" min="2000-01-01" value=${f.status === ENROLLED ? '' : f.statusDate}
            disabled=${busy || f.status === ENROLLED} onInput=${e => put({ statusDate: e.target.value })} /></label>` : null}
      </div><//>`;
  }

  /* ---------- 명단 바꾸기 ---------- */
  // parts: [{ name, error?, rows, loose, grid, cols, grade, group }] one a file (or the pasted table).
  const roleOptions = [['', T.unused], ['class', T.colClass], ['number', T.colNumber], ['name', T.colName]];
  const gridReady = part => part.cols.filter(c => c === 'number').length === 1 && part.cols.filter(c => c === 'name').length === 1
    && part.cols.filter(c => c === 'class').length <= 1;
  const looseNeeds = part => ({ grade: part.loose.length > 0, group: part.loose.some(r => r.group == null) });
  const looseReady = part => { const need = looseNeeds(part); return (!need.grade || part.grade) && (!need.group || part.group); };
  const asks = part => !part.error && (part.grid || part.loose.length);

  function FilePopup({ first, statuses, close, bridge, preview, apply }) {
    const [parts, setParts] = useState(first);
    const [plan, setPlan] = useState(null);
    const [left, setLeft] = useState({});
    const [busy, setBusy] = useState(false), [note, setNote] = useState('');
    const fileRows = useRef(null);
    const change = (i, more) => setParts(parts.map((p, at) => at === i ? { ...p, ...more } : p));
    const asking = parts.some(asks);

    const look = async list => {
      const rows = list.flatMap((p, src) => p.error ? [] : p.rows.map(r => ({ ...r, src })));
      if (!rows.length || rows.length > ROWS_MAX) { setBusy(false); setNote(T.unread); return; }
      const out = await preview(rows);
      if (out === 'closed') return;
      setBusy(false);
      if (!out) { setNote(T.failed); return; }
      fileRows.current = { rows, version: out.version };
      setPlan(out.result);
    };
    // The first look when nothing has to be asked.
    useEffect(() => { if (!asking) { setBusy(true); look(parts); } }, []);

    const next = async () => {
      setBusy(true); setNote('');
      const list = [];
      for (const part of parts) {
        let p = part;
        if (!p.error && p.grid) {
          let out = null;
          try { out = await bridge('student_list_place', p.grid, p.grid[0] ? range(0, Math.max(...p.grid.map(r => r.length)) - 1).map(i => p.cols[i] || '') : []); } catch (_) { out = null; }
          p = out && Array.isArray(out.rows) ? { ...p, grid: null, rows: out.rows, loose: out.loose || [] } : { ...p, error: true };
        }
        if (!p.error && p.loose.length && looseReady(p)) {
          p = { ...p, rows: [...p.rows, ...p.loose.map(r => ({ grade: Number(p.grade), group: r.group != null ? r.group : Number(p.group), number: r.number, name: r.name }))], loose: [] };
        }
        list.push(p);
      }
      setParts(list);
      if (list.some(asks)) { setBusy(false); return; }
      await look(list);
    };
    const go = async () => {
      setBusy(true); setNote('');
      const leaving = plan.left.filter(r => left[r.id]?.on).map(r => ({ id: r.id, status: left[r.id].status, statusDate: left[r.id].statusDate || '' }));
      const out = await apply(fileRows.current.rows, leaving, fileRows.current.version);
      if (out === 'done' || out === 'closed') return;
      setBusy(false);
      setNote(T.invalid);
    };

    const fileName = part => html`<b class="wk-file" title=${part.name}>${part.name}</b>`;
    const bad = parts.filter(p => p.error);
    const badList = bad.length ? html`<ul class="wk-list wk-bad">${bad.map(p => html`<li>${fileName(p)}<span class="wk-why">${p.locked ? T.locked : T.unopened}</span></li>`)}</ul>` : null;
    const where = r => html`<span class="wk-where">${classOf(r)} · ${T.number(r.number)}</span>`;
    const leaveStatuses = statuses.filter(s => s !== ENROLLED);

    let body, foot;
    if (!plan && asking) {
      const ready = parts.every(p => !asks(p) || (p.grid ? gridReady(p) : looseReady(p)));
      body = html`${badList}${parts.map((p, i) => !asks(p) ? null : html`<section class="wk-ask">
        <div class="wk-askhead">${fileName(p)}
          ${!p.grid && looseNeeds(p).grade ? html`<${Select} label=${T.colGrade} value=${p.grade || ''} set=${v => change(i, { grade: v })} disabled=${busy}
            options=${[['', T.colGrade], ...range(1, 6).map(n => [n, T.grade(n)])]} />` : null}
          ${!p.grid && looseNeeds(p).group ? html`<${Select} label=${T.colClass} value=${p.group || ''} set=${v => change(i, { group: v })} disabled=${busy}
            options=${[['', T.colClass], ...range(1, 30).map(n => [n, T.klass(n)])]} />` : null}
          ${!p.grid ? html`<span class="tt-sub">${T.people(p.loose.length)}</span>` : null}</div>
        ${p.grid ? html`<div class="wk-gridwrap"><table class="wk-grid"><thead><tr>${range(0, Math.max(...p.grid.slice(0, 6).map(r => r.length)) - 1).map(c => html`<th>
            <${Select} label=${T.colClass + ' / ' + T.colNumber + ' / ' + T.colName} value=${p.cols[c] || ''} disabled=${busy}
              set=${v => { const cols = [...p.cols]; cols[c] = v; change(i, { cols }); }} options=${roleOptions} /></th>`)}</tr></thead>
          <tbody>${p.grid.slice(0, 6).map(r => html`<tr>${range(0, Math.max(...p.grid.slice(0, 6).map(x => x.length)) - 1).map(c => html`<td title=${r[c] || ''}>${r[c] || ''}</td>`)}</tr>`)}</tbody></table></div>` : null}
      </section>`)}`;
      foot = html`<${Btn} disabled=${busy} onClick=${close}>${T.cancel}<//><${Btn} primary disabled=${busy || !ready} onClick=${next}>${T.next}<//>`;
    } else if (!plan) {
      body = html`${badList}${busy ? html`<p class="tt-loading" role="status">${T.reading}</p>` : null}`;
      foot = html`${note ? html`<span class="tt-dlg-say wk-note" role="alert">${note}</span>` : null}<${Btn} disabled=${busy} onClick=${close}>${T.cancel}<//>`;
    } else {
      const ticked = plan.left.filter(r => left[r.id]?.on).length;
      const some = plan.added.length + plan.moved.length + ticked > 0;
      const tick = (r, more) => setLeft({ ...left, [r.id]: { on: false, status: leaveStatuses[0], statusDate: '', ...left[r.id], ...more } });
      const group = (title, count, list) => html`<section class="wk-group"><h5>${title}<small>${T.people(count)}</small></h5>${list}</section>`;
      body = html`${badList}
        <div class="wk-classes">${plan.classes.map(c => html`<${Chip}>${classOf(c)} ${T.people(c.count)}<//>`)}</div>
        ${group(T.added, plan.added.length, plan.added.length ? html`<ul class="wk-list">${plan.added.map(r => html`<li>${where(r)}<b>${r.name}</b></li>`)}</ul>` : null)}
        ${group(T.moved, plan.moved.length, plan.moved.length ? html`<ul class="wk-list">${plan.moved.map(r => html`<li>${where(r.from)}<span aria-hidden="true">→</span>${where(r.to)}<b>${r.name}</b></li>`)}</ul>` : null)}
        ${group(T.left, plan.left.length, plan.left.length ? html`<ul class="wk-list">${plan.left.map(r => { const s = left[r.id] || {}; return html`<li>
            <label class="wk-tick"><input type="checkbox" checked=${!!s.on} disabled=${busy} onChange=${e => tick(r, { on: e.target.checked })} />${where(r)}<b>${r.name}</b></label>
            <span class="tt-sp"></span>
            <${Select} label=${T.colStatus} value=${s.status || leaveStatuses[0]} set=${v => tick(r, { status: v })} options=${leaveStatuses.map(x => [x, x])} disabled=${busy || !s.on} />
            <input class="tt-input wk-date" type="date" min="2000-01-01" aria-label=${T.date} value=${s.on ? s.statusDate || '' : ''} disabled=${busy || !s.on} onInput=${e => tick(r, { statusDate: e.target.value })} /></li>`; })}</ul>` : null)}
        ${group(T.uncertain, plan.uncertain.length, plan.uncertain.length ? html`<ul class="wk-list">${plan.uncertain.map(r => html`<li>${where(r)}<b>${r.name}</b><span class="wk-why">${T.why[r.why] || ''}</span></li>`)}</ul>` : null)}
        ${group(T.same, plan.same, null)}`;
      foot = html`${note || !some ? html`<span class="tt-dlg-say wk-note" role=${note ? 'alert' : null}>${note || T.nothing}</span>` : null}
        <${Btn} disabled=${busy} onClick=${close}>${T.cancel}<//><${Btn} primary data-autofocus disabled=${busy || !some} onClick=${go}>${T.apply}<//>`;
    }
    return html`<${Popup} title=${T.change} size="mid" busy=${busy} onClose=${close} foot=${foot}><div class="wk-change">${body}</div><//>`;
  }

  /* ---------- the page 전교생 명단 ---------- */
  function Students({ view, school, off, bridge, send, call, say, warn }) {
    const [grade, setGrade] = useState(''), [group, setGroup] = useState('');
    const [sort, setSort] = useState(null);
    const [pop, setPop] = useState(null);
    const [over, setOver] = useState(false);
    const picker = useRef(null), live = useRef(null);
    const can = view.canEdit && !off;
    // A file (or a pasted table) is read by the PC program: a tablet has everything but that.
    const files = can && !WEB;
    live.current = { can: files, pop };

    const grades = [...new Set(view.rows.map(r => r.grade))].sort((a, b) => a - b);
    const groups = [...new Set(view.rows.filter(r => !grade || r.grade === Number(grade)).map(r => r.group))].sort((a, b) => a - b);
    const shown = W.sort.rows(view.rows.filter(r => (!grade || r.grade === Number(grade)) && (!group || r.group === Number(group))), COLS, sort);
    const enrolled = view.rows.filter(r => r.status === ENROLLED).length;

    // Files (or the pasted table) -> what each holds. One file that cannot be opened does not stop the others.
    const take = async sources => {
      if (!live.current.can || live.current.pop || !sources.length) return;
      setPop({ kind: 'wait' });
      const parts = [];
      for (const source of sources.slice(0, 60)) {
        let out = null;
        try { out = source.size > FILE_MAX ? null : await bridge('student_list_read', source.name, await source.data()); } catch (_) { out = null; }
        parts.push(out && Array.isArray(out.rows) && (out.rows.length || (out.loose || []).length || out.grid)
          ? { name: source.label || source.name, rows: out.rows, loose: out.loose || [], grid: out.grid || null, cols: [], grade: '', group: '' }
          : { name: source.label || source.name, error: true, locked: !!out && out.error === 'locked', rows: [], loose: [], grid: null, cols: [] });
      }
      if (parts.every(p => p.error)) { setPop(null); warn(parts.every(p => p.locked) ? T.locked : T.unread); return; }
      setPop({ kind: 'file', parts });
    };
    const fromFiles = list => take(Array.from(list || []).map(file => ({ name: file.name, size: file.size, data: () => base64(file) })));
    useEffect(() => {
      // A file dropped beside the drop area must not replace the page with the file.
      const stop = e => { e.preventDefault(); };
      const paste = e => {
        const el = e.target;
        if (!live.current.can || live.current.pop || (el && el.closest && el.closest('input,textarea,select,[contenteditable]'))) return;
        const text = e.clipboardData && e.clipboardData.getData('text/plain');
        if (!text || !text.trim()) return;
        e.preventDefault();
        take([{ name: 'paste.tsv', label: T.pasted, size: text.length, data: async () => textBase64(text) }]);
      };
      document.addEventListener('dragover', stop);
      document.addEventListener('drop', stop);
      document.addEventListener('paste', paste);
      return () => { document.removeEventListener('dragover', stop); document.removeEventListener('drop', stop); document.removeEventListener('paste', paste); };
    }, []);

    // One write of a popup: 'done' (the popup closes), 'closed' (the list was read again; the popup is gone), or the refusal.
    const write = async (action, payload, version) => {
      const out = await send(action, payload, version);
      if (out === 'done') { setPop(null); say(action === 'apply' ? T.changed : T.saved); }
      else if (out === 'closed') setPop(null);
      return out;
    };
    const preview = async rows => {
      const reply = await call({ action: 'preview', year: view.year, payload: { rows } });
      if (reply && reply.status === 200 && reply.body && reply.body.result) return reply.body;
      if (reply && reply.status === 403) { setPop(null); return 'closed'; }
      return null;
    };
    const saveExcel = async () => {
      const rows = [[T.colGrade, T.colClass, T.colNumber, T.colName, T.colStatus, T.date],
        ...shown.map(r => [String(r.grade), String(r.group), String(r.number), r.name, r.status, r.statusDate || ''])];
      if (WEB) {
        const X = window.TMXlsxExport;
        try { X.download(X.workbook([[T.students, rows]]), T.students + ' ' + view.year + '.xlsx'); say(T.saved); } catch (_) { warn(T.saveFailed); }
        return;
      }
      let out = null;
      try { out = await bridge('student_list_save', T.students + ' ' + view.year + '.xlsx', rows); } catch (_) { out = null; }
      if (out && out.saved) say(T.saved);
      else if (!out || !out.cancelled) warn(T.saveFailed);
    };
    const print = () => {
      document.getElementById('wk-print')?.remove();   // a list whose printing never said it ended
      const host = document.createElement('div');   // work.css shows only it on paper (no style of its own: the tablet page's content policy)
      host.id = 'wk-print';
      const esc = W.esc;
      host.innerHTML = '<h1>' + esc(T.students + (grade ? ' ' + T.grade(grade) : '') + (group ? ' ' + T.klass(group) : '')) + '</h1><table><thead><tr>'
        + [T.colClass, T.colNumber, T.colName, T.colStatus].map(t => '<th>' + esc(t) + '</th>').join('') + '</tr></thead><tbody>'
        + shown.map(r => '<tr><td>' + esc(classOf(r)) + '</td><td>' + esc(String(r.number)) + '</td><td>' + esc(r.name) + '</td><td>'
          + esc(r.status === ENROLLED ? r.status : (r.status + ' ' + dayShort(r.statusDate)).trim()) + '</td></tr>').join('') + '</tbody></table>';
      document.body.setAttribute('data-wk-print', '1');
      document.body.appendChild(host);
      const done = () => { host.remove(); document.body.removeAttribute('data-wk-print'); window.removeEventListener('afterprint', done); };
      window.addEventListener('afterprint', done);
      window.print();
      setTimeout(done, 60000);
    };

    const press = () => { if (WEB) say(WEB.pcOnly); else if (files && picker.current) picker.current.click(); };
    const head = (k, label) => h(W.sort.Head, { sort, k, label, set: setSort, cols: COLS });
    return html`
      ${view.canEdit ? html`<div class=${'wk-drop' + (over ? ' over' : '') + (files ? '' : ' off')} role="button" tabindex=${files || WEB ? 0 : -1} aria-disabled=${files ? null : 'true'}
        onClick=${press} onKeyDown=${e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); press(); } }}
        onDragOver=${e => { e.preventDefault(); if (files) setOver(true); }} onDragLeave=${() => setOver(false)}
        onDrop=${e => { e.preventDefault(); setOver(false); fromFiles(e.dataTransfer && e.dataTransfer.files); }}>
        <b>${T.drop}</b>${WEB ? html`<${PcTag} />` : null}
        ${WEB ? null : html`<input type="file" hidden multiple accept=".xlsx,.xlsm,.xls,.csv" ref=${picker} onChange=${e => { const list = Array.from(e.target.files || []); e.target.value = ''; fromFiles(list); }} />`}
      </div>` : null}
      <section class="tt-card wk-card">
        <div class="wk-bar">
          <${Select} label=${T.colGrade} value=${grade} set=${v => { setGrade(v); setGroup(''); }} options=${[['', T.allGrades], ...grades.map(n => [n, T.grade(n)])]} />
          <${Select} label=${T.colClass} value=${group} set=${setGroup} options=${[['', T.allGroups], ...groups.map(n => [n, T.klass(n)])]} />
          <span class="tt-sub wk-total">${T.total(enrolled)}</span><span class="tt-sp"></span>
          ${view.canEdit ? html`<${Btn} disabled=${!can} onClick=${() => setPop({ kind: 'add' })}>${T.add}<//>` : null}
          <${Btn} disabled=${!shown.length} onClick=${print}>${T.print}<//>
          <${Btn} disabled=${!shown.length} onClick=${saveExcel}>${T.excel}<//>
        </div>
        ${view.rows.length ? html`<div class="wk-tablewrap"><table class="wk-table">
          <thead><tr>${head('klass', T.colClass)}${head('number', T.colNumber)}${head('name', T.colName)}${head('status', T.colStatus)}</tr></thead>
          <tbody>${shown.map(r => html`<tr key=${r.id} class=${can ? 'can' : ''} onClick=${() => { if (can) setPop({ kind: 'edit', row: r }); }}>
            <td>${classOf(r)}</td><td>${r.number}</td>
            <td>${can ? html`<button type="button" class="wk-name" onClick=${e => { e.stopPropagation(); setPop({ kind: 'edit', row: r }); }}>${r.name}</button>` : r.name}</td>
            <td>${r.status === ENROLLED ? r.status : html`<${Chip} tone="warn">${(r.status + ' ' + dayShort(r.statusDate)).trim()}<//>`}</td></tr>`)}</tbody>
        </table></div>` : html`<p class="wk-empty">${T.empty}</p>`}
      </section>
      ${pop && pop.kind === 'wait' ? html`<${Popup} title=${T.change} busy=${true} onClose=${() => {}}><p class="tt-loading" role="status">${T.reading}</p><//>` : null}
      ${pop && (pop.kind === 'add' || pop.kind === 'edit') ? html`<${StudentPopup} row=${pop.row} school=${school} start=${{ grade: Number(grade) || grades[0], group: Number(group) || groups[0] }}
        statuses=${view.statuses} close=${() => setPop(null)} send=${(action, payload) => write(action, payload, view.version)} />` : null}
      ${pop && pop.kind === 'file' ? html`<${FilePopup} first=${pop.parts} statuses=${view.statuses} bridge=${bridge} close=${() => setPop(null)}
        preview=${preview} apply=${(rows, left, version) => write('apply', { rows, left }, version)} />` : null}`;
  }

  function StudentsPage(p) {
    const { opts, say } = p, [band, setBand] = useState('');
    const call = async body => { try { return await opts.dataCall(ROUTE, body); } catch (_) { return null; } };
    const R = useRead(data => call({ action: 'read', ...(data ? { year: data.year } : {}) }), body => Array.isArray(body.rows)), v = R.data;
    // One press, one request id. 'done' | 'closed' (read again, said in the band) | 'taken' | 'invalid'.
    const send = async (action, payload, version) => {
      setBand('');
      const reply = await call({ action, requestId: requestKey(), version, year: v.year, payload });
      if (!R.live()) return 'closed';
      if (reply && reply.status === 200 && reply.body && reply.body.receipt) { R.put(reply.body); return 'done'; }
      if (reply && reply.status === 409 && reply.body && reply.body.error === 'taken') return 'taken';
      if (reply && reply.status === 400) return 'invalid';
      // Not known (C7: never sent again) or changed meanwhile or refused: the list is read again.
      setBand(lost(reply) || reply.status === 200 ? T.lost : reply.status === 409 ? T.stale : reply.status === 403 ? '' : T.failed);
      await R.read();
      return 'closed';
    };
    useFrame(p, { busy: R.busy, readAt: R.readAt, reload: R.read, who: v ? [v.me, v.canEdit ? T.role : ''].filter(Boolean).join(' · ') : '',
      band: R.trouble === 'read' ? { text: T.failed, again: true } : band ? { text: band, warn: true } : null });
    return v ? html`<${Students} view=${v} school=${p.school} off=${R.busy} bridge=${opts.bridge} send=${send} call=${call} say=${say} warn=${setBand} />`
      : R.trouble === 'denied' ? html`<${Empty}>${T.denied}<//>`
      : R.busy ? html`<p class="tt-loading" role="status">${T.reading}</p>` : null;
  }

  window.TMWork.page('students', { title: T.students, group: 'duty', icon: 'list', show: work => work.includes('students'), component: StudentsPage });
})();
