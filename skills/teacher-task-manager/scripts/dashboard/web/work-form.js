/* 학교 업무: a teacher's own form file (step 4, part 6; collection-04 (2), form-marks/page.html), for 자료집계 (work-collect.js)
   and 학부모 동의서 (work-consent.js). The PC opens a 한글, Excel, Word or PDF file (bridge work_form_open, form_files.py); its pages
   become pictures, and the person shows where the answers go: a press on a blank, a drag over several, or a chip pulled onto the
   page (shared/form-snap.js finds the blank under the pointer). A tablet reads and fills such a form, and does not open a file.

   A form on screen: { name, ext, size, source: base64 | null, pages: [{ png: base64, url, w, h, geo }], refs? }. `refs` are the
   files the server already has for it. Its places are kept on the items: item.mark = { page, boxes, how?, short? }, in points.
   Server: fileAdd, reqFile, conFile, formFile (src/work/forms.js). */
(function () {
  'use strict';
  const { useState, useEffect, useRef } = window.preactHooks;
  const P = window.TMTT.Parts, S = window.TMFormSheet, { html, Btn, Popup, PcTag } = P, { ask, send, useGuard } = window.TMWork, { Pad } = window.TMWorkPad;
  const T = {
    form: '양식 파일', pick: '파일 고르기', opening: '파일을 여는 중…', items: '받을 항목', noItems: '아직 항목이 없어요.', find: '빈칸 모두 찾기', undo: '되돌리기', name: '이름 직접 적기', options: '고를 것', optionsLike: '한식, 양식',
    drop: '빼기', dropForm: '양식 파일 빼기', cancel: '취소', ok: '확인', item: '항목', found: n => '빈칸 ' + n + '개를 찾았어요.', none: '찾은 빈칸이 없어요.', saving: '양식을 저장하는 중…',
    saved: '채운 양식을 저장했어요.', unsaved: '채운 파일을 저장하지 못했어요.', noList: '엑셀 양식에서 목록을 찾지 못해 채우지 못했어요.', unread: '양식 그림을 읽지 못했어요.', photo: '사진 고르기', noPhoto: '사진을 읽지 못했어요.', clear: '지우기',
    kinds: { text: '짧은 글', long: '긴 글', date: '날짜', tick: '체크', pick: '고르기', sign: '서명', photo: '사진', agree: '동의 · 미동의', stNo: '학년 · 반 · 번호', stName: '학생 이름' },
    wrong: { type: '열 수 없는 파일이에요. 한글, 엑셀, 워드, PDF 파일을 골라 주세요.', size: '8MB까지 열 수 있어요.', program: '이 파일을 여는 프로그램이 이 PC에 없어요.', locked: '암호가 있는 파일이라 열지 못했어요.', pages: '10쪽까지 열 수 있어요.', other: '파일을 열지 못했어요.' },
    many: '항목은 30개까지 넣을 수 있어요.',
    files: '서버에 파일을 보관할 준비가 되지 않아 파일을 저장하지 못했어요.', full: '오늘은 파일을 더 올릴 수 없어요.', year: '기한은 이번 학년도 2월 말일까지 정할 수 있어요.',
  };
  const TEACHER = ['text', 'long', 'date', 'tick', 'pick', 'sign', 'photo'], PARENT = ['agree', 'stNo', 'stName', 'text', 'long', 'date', 'tick', 'pick', 'sign'];
  const UNITS = ['학년', '반', '번호'], AGREE = ['동의', '미동의'], NO = /^(미동의|부동의|비동의|동의하지|동의 ?안|불참|미참)/;
  let keys = 0;
  const key = () => 'f' + (++keys);
  const optionList = text => [...new Set(String(text || '').split(/[,\n]/).map(s => s.trim()).filter(Boolean))];

  /* ---------- a form file: opened, read again, put away ---------- */
  // A data address: the tablet's page allows pictures from itself and data: only (student-links.js securityHeaders).
  const url = png => 'data:image/png;base64,' + png;
  async function openForm(p) {
    let got = null;
    try { got = await p.opts.bridge('work_form_open'); } catch (_) { got = null; }
    if (got && got.cancelled) return null;
    if (!got || !Array.isArray(got.pages) || !got.pages.length) return { error: T.wrong[got && got.error] || T.wrong.other };
    return { name: got.name, ext: got.ext, size: got.size, source: got.source, pages: got.pages.map(x => ({ png: x.png, url: url(x.png), w: x.geo.w, h: x.geo.h, geo: x.geo })) };
  }
  const readFile = async (p, action, id, file) => { const r = await ask(p.opts, action, { id, file }); return r && r.status === 200 && typeof r.body.data === 'string' ? r.body.data : null; };
  // The pictures of the pages, one after another; null when one could not be read. all: with the file and its blanks, to change it.
  async function loadForm(p, action, id, form, all) {
    const pages = [];
    for (const page of form.pages) { const png = await readFile(p, action, id, page.file); if (!png) return null; pages.push({ png, url: url(png), w: page.w, h: page.h, geo: null }); }
    const out = { name: form.name, ext: form.source ? form.source.ext : '', size: form.source ? form.source.size : 0, source: null, pages };
    if (!all) return out;
    if (form.geo) { const raw = await readFile(p, action, id, form.geo); if (!raw) return null; try { JSON.parse(new TextDecoder().decode(S.bytes(raw))).forEach((g, n) => { if (pages[n]) pages[n].geo = g; }); } catch (_) { return null; } }
    if (form.source) { out.source = await readFile(p, action, id, form.source.file); if (!out.source) return null; }
    return out;
  }
  const refsOf = form => ({ source: form.source ? form.source.file : null, geo: form.geo, pages: form.pages.map(x => x.file) });
  // The form as a command takes it, its files uploaded first; { error } when that failed. mode: '' or 'keep' (내 양식).
  // What went up is remembered on the form, so that a press after a refusal does not upload it again.
  async function storeForm(p, form, items, mode, until) {
    const slot = mode || 'year', kept = form.refs && form.refs[slot], last = until || '';
    let refs = kept && (mode || !last || !kept.until || last <= kept.until) ? kept : null;
    if (!refs) {
      const up = async (type, data) => { const r = await send(p.opts, 'fileAdd', { type, data, ...(mode ? { keep: true } : { until: until || null }) }); if (!r || r.status !== 200) throw r; return r.body.receipt ? r.body.receipt.id : r.body.id; };
      try {
        refs = { pages: [], source: null, geo: null, until: last };
        for (const page of form.pages) refs.pages.push(await up('png', page.png));
        if (form.pages.every(x => x.geo)) refs.geo = await up('json', S.base64(new TextEncoder().encode(JSON.stringify(form.pages.map(x => x.geo)))));
        if (form.source) refs.source = await up('bin', form.source);
      } catch (r) { const e = r && r.body && r.body.error; return { error: { files: T.files, capacity: T.full }[e] || null, reply: r }; }
      form.refs = { ...form.refs, [slot]: refs };
    }
    return { form: { name: form.name, source: refs.source ? { file: refs.source, ext: form.ext, size: form.size } : null, geo: refs.geo, pages: form.pages.map((x, n) => ({ file: refs.pages[n], w: x.w, h: x.h })),
      marks: Object.fromEntries(items.filter(i => i.mark).map(i => [i.id, i.mark])) } };
  }
  // Uploaded files belong to the request that took them.
  const spent = (form, mode) => { if (form && form.refs) form.refs = { ...form.refs, [mode || 'year']: null }; };
  // Every item gets its own name before it is sent, so that a place on the form can say whose it is.
  function named(items) {
    const used = new Set(items.map(i => i.id).filter(Boolean)); let n = 0;
    return items.map(i => { if (i.id) return i; do { n += 1; } while (used.has('i' + n)); used.add('i' + n); return { ...i, id: 'i' + n }; });
  }

  /* ---------- blanks become items ---------- */
  const area = b => (b[2] - b[0]) * (b[3] - b[1]);
  const over = (p, q) => { const w = Math.min(p[2], q[2]) - Math.max(p[0], q[0]), h = Math.min(p[3], q[3]) - Math.max(p[1], q[1]); return w > 0 && h > 0 ? w * h / Math.min(area(p), area(q)) : 0; };
  const taken = (items, page, boxes) => items.some(i => i.mark && i.mark.page === page && i.mark.boxes.some(p => boxes.some(q => over(p, q) > .5)));
  const order = items => [...items.filter(i => i.mark).sort((a, b) => a.mark.page - b.mark.page || (Math.abs(a.mark.boxes[0][1] - b.mark.boxes[0][1]) > 6 ? a.mark.boxes[0][1] - b.mark.boxes[0][1] : a.mark.boxes[0][0] - b.mark.boxes[0][0])), ...items.filter(i => !i.mark)];
  function itemsOf(s, page, geo, parent, items) {
    // A row of a list that says 합계 at its left is no place for a person.
    const sums = b => /(합계|총계|소계|^계)$/.test(geo.words.filter(w => w[3] <= b[0] + 2 && (w[2] + w[4]) / 2 > b[1] && (w[2] + w[4]) / 2 < b[3]).sort((x, y) => x[1] - y[1]).map(w => w[0]).join('').replace(/\s/g, ''));
    if (s.how === '열' && geo && s.boxes.some(sums)) s = { ...s, boxes: s.boxes.filter(b => !sums(b)) };
    const how = s.how === '열' ? 'list' : s.kind === '고르기' ? 'ring' : undefined, mark = (boxes, more) => ({ page, boxes: boxes.slice(0, 80), ...(how ? { how } : {}), ...more });
    const label = (s.name || T.item).slice(0, 60), names = geo ? window.Snap.names(geo, s).map(n => n.slice(0, 60)) : [];
    const one = (type, boxes, more = {}, extra) => ({ key: key(), label, type, options: '', names, mark: mark(boxes, extra), ...more });
    if (s.name === '학년 반 번' && s.how === '날짜') {
      if (parent && !items.some(i => i.type === 'stNo')) return [one('stNo', s.boxes, { label: T.kinds.stNo })];
      if (!parent) return s.boxes.map((b, n) => one('text', [b], { label: UNITS[n + 3 - s.boxes.length] || label, names: UNITS }));
    }
    if (s.kind === '체크' || s.kind === '고르기') {
      const words = (s.options || []).map((o, n) => (o || label + ' ' + (n + 1)).replace(/,/g, ' ').slice(0, 40).trim()), no = words.findIndex(w => NO.test(w));
      if (parent && s.boxes.length === 2 && no >= 0 && !items.some(i => i.type === 'agree')) return [one('agree', no ? s.boxes : [s.boxes[1], s.boxes[0]], { label: names.find(n => !/동의/.test(n)) || label })];
      if (s.boxes.length > 1 && new Set(words).size === words.length && words.length === s.boxes.length) return [one('pick', s.boxes, { options: words.join(', ') })];
      return [one('tick', s.boxes.slice(0, 1))];
    }
    if (s.kind === '날짜') { const b = s.boxes[0], cy = (b[1] + b[3]) / 2; return [one('date', s.boxes, /^[년월일\s]+$/.test(label) ? { label: T.kinds.date } : {}, geo && s.boxes.length > 1 && geo.words.some(w => /^20$/.test(w[0]) && Math.abs((w[2] + w[4]) / 2 - cy) < 7 && w[3] <= b[0] + 2 && b[0] - w[3] < 12) ? { short: true } : {})]; }
    if (s.kind === '서명') return [one('sign', s.boxes.slice(0, how === 'list' ? 80 : 1), { label: label.trim(), names: [...new Set([label.trim(), ...names])] })];
    if (s.kind === '사진' && !parent) return [one('photo', s.boxes.slice(0, 1))];
    if (parent && s.kind === '짧은 글' && !items.some(i => i.type === 'stName')) {
      const b = s.boxes[0], no = items.find(i => i.type === 'stNo' && i.mark && i.mark.page === page), last = no && no.mark.boxes[no.mark.boxes.length - 1];
      if (/(학생|자녀).*(성명|이름)/.test(label) || last && Math.abs((last[1] + last[3]) - (b[1] + b[3])) < 10 && b[0] > last[0] && b[0] - last[2] < 60) return [one('stName', s.boxes.slice(0, 1), { label: T.kinds.stName })];
    }
    return [one(s.kind === '긴 글' ? 'long' : 'text', how === 'list' ? s.boxes : s.boxes.slice(0, 1))];
  }
  // The only signature of a form is 「서명」; two or more have the words before them too (names[0]: 「성명 서명」). A name the person
  // gave stays.
  const signsOf = items => items.filter(i => i.type === 'sign').length;
  function nameSigns(items) {
    const one = signsOf(items) < 2;
    return items.map(i => {
      const full = i.type === 'sign' && i.names && i.names[0], label = one ? T.kinds.sign : full;
      return !full || !/서명$/.test(full) || i.label === label || ![full, T.kinds.sign].includes(i.label) ? i : { ...i, label };
    });
  }
  // Thirty items are what the server takes. The items that are there stay; of new ones only as many as there is room for, and `over()`
  // is told when some were not taken.
  const MOST = 30;
  const fit = (list, over) => { if (list.length > MOST) over(); return order(list.slice(0, MOST)); };
  // All blanks of the form that nobody has marked yet, after the items there are.
  function findAll(form, items, parent, over) {
    let out = [...items];
    form.pages.forEach((page, n) => { if (!page.geo) return; const all = window.Snap.drag(page.geo, [0, 0, page.geo.w, page.geo.h]);
      // The rest of a heading's own cell is no blank when the empty cell right beside it has the same name.
      const rest = s => all.some(t => t !== s && t.name && t.name === s.name && t.kind === s.kind && s.boxes.length === 1 && t.boxes.length === 1 && Math.abs(t.boxes[0][0] - s.boxes[0][2]) < 8 && t.boxes[0][1] < s.boxes[0][3] && t.boxes[0][3] > s.boxes[0][1] && t.boxes[0][3] - t.boxes[0][1] > s.boxes[0][3] - s.boxes[0][1]);
      for (const s of all) if (!rest(s) && s.how !== '직접' && !taken(out, n, s.boxes)) out = [...out, ...itemsOf(s, n, page.geo, parent, out)]; });
    return fit(out, over);
  }

  /* ---------- the form with its places ---------- */
  const at = (b, page) => ({ left: b[0] / page.w * 100 + '%', top: b[1] / page.h * 100 + '%', width: (b[2] - b[0]) / page.w * 100 + '%', height: (b[3] - b[1]) / page.h * 100 + '%' });
  const spot = (el, page, e) => { const r = el.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * page.w, (e.clientY - r.top) / r.height * page.h, r.width / page.w]; };
  // items, set(items): every change; hot, setHot: the item the pointer is on, here or in the list beside.
  function MarkSheet({ form, items, set, parent, hot, setHot, off, ghost, say }) {
    const [see, setSee] = useState(null), down = useRef(null), live = useRef(items);
    live.current = items;
    const itemAt = (n, x, y) => items.find(i => i.mark && i.mark.page === n && i.mark.boxes.some(b => x >= b[0] - 1 && x <= b[2] + 1 && y >= b[1] - 1 && y <= b[3] + 1));
    const add = (n, list) => { let out = [...items]; for (const s of list) if (!taken(out, n, s.boxes)) out = [...out, ...itemsOf(s, n, form.pages[n].geo, parent, out)]; if (out.length > items.length) { const next = fit(out, () => say(T.many)); if (next.length > items.length) set(next); } };
    const move = (n, e) => {
      const page = form.pages[n], [x, y, k] = spot(e.currentTarget, page, e), d = down.current;
      if (d && d.page === n) {
        if (e.pointerType === 'touch' || !d.moved && Math.hypot(e.clientX - d.cx, e.clientY - d.cy) < 6) return;
        d.moved = true;
        if (d.item) {
          if (d.item.mark.boxes.length !== 1) return;
          const b = d.box, dx = x - d.x, dy = y - d.y, box = d.size ? [b[0], b[1], Math.max(b[0] + 8, b[2] + dx), Math.max(b[1] + 7, b[3] + dy)] : [b[0] + dx, b[1] + dy, b[2] + dx, b[3] + dy];
          set(live.current.map(i => (i.key === d.item.key ? { ...i, mark: { ...i.mark, boxes: [box] } } : i)), d.said); d.said = true; return;
        }
        d.rect = [Math.min(x, d.x), Math.min(y, d.y), Math.max(x, d.x), Math.max(y, d.y)];
        const now = performance.now();
        if (page.geo && now - (d.t || 0) > Math.max(60, (d.c || 0) * 3)) { d.t = now; d.found = window.Snap.drag(page.geo, d.rect).filter(s => s.how !== '직접' && !taken(items, n, s.boxes)); d.c = performance.now() - now; }
        setSee({ page: n, band: d.rect, snaps: d.found || [] });
        return;
      }
      if (e.pointerType === 'touch') return;
      const i = itemAt(n, x, y);
      if (i) { const b = i.mark.boxes[0]; setHot(i.key); setSee({ page: n, cursor: i.mark.boxes.length === 1 && x > b[2] - 9 / k && y > b[3] - 9 / k ? 'nwse-resize' : 'pointer', snaps: [] }); return; }
      setHot(null);
      const s = page.geo && window.Snap.pick(page.geo, x, y);
      setSee({ page: n, cursor: s ? 'pointer' : 'crosshair', snaps: s && !taken(items, n, s.boxes) ? [s] : [], tip: s && s.sure && s.name ? (s.kind === '서명' && !signsOf(items) ? s.kind : s.name + ' · ' + s.kind) : '', x, y });
    };
    const press = (n, e) => {
      if (e.button) return;
      const page = form.pages[n], [x, y, k] = spot(e.currentTarget, page, e), item = itemAt(n, x, y), b = item && item.mark.boxes[0];
      down.current = { page: n, x, y, cx: e.clientX, cy: e.clientY, item, box: b, size: b && item.mark.boxes.length === 1 && x > b[2] - 9 / k && y > b[3] - 9 / k };
      if (e.pointerType !== 'touch') e.currentTarget.setPointerCapture(e.pointerId);
    };
    const lift = (n, e) => {
      const d = down.current, page = form.pages[n];
      down.current = null; setSee(null);
      if (!d || d.page !== n || e.pointerType === 'touch' && Math.hypot(e.clientX - d.cx, e.clientY - d.cy) > 9) return;
      if (!d.moved) { if (d.item) set(items.filter(i => i !== d.item)); else { const s = page.geo && window.Snap.pick(page.geo, d.x, d.y); if (s) add(n, [s]); } return; }
      if (d.item) { set(order(live.current), true); return; }
      if (d.rect && d.rect[2] - d.rect[0] > 7 && d.rect[3] - d.rect[1] > 5) add(n, page.geo ? window.Snap.drag(page.geo, d.rect) : [{ boxes: [d.rect], name: T.item, kind: '짧은 글', how: '직접' }]);
    };
    const shown = ghost || see;
    return html`<div class="wk-fsheet">${form.pages.map((page, n) => html`<div class="wk-fpage" key=${n} data-fpage=${n} style=${{ aspectRatio: page.w + ' / ' + page.h, cursor: see && see.page === n ? see.cursor : null }}
      onPointerMove=${off ? null : e => move(n, e)} onPointerDown=${off ? null : e => press(n, e)} onPointerUp=${off ? null : e => lift(n, e)} onPointerCancel=${() => { down.current = null; setSee(null); }} onPointerLeave=${() => { if (!down.current) { setSee(null); setHot(null); } }}>
      <img src=${page.url} alt=${form.name + ' ' + (n + 1) + '쪽'} draggable=${false} />
      ${items.filter(i => i.mark && i.mark.page === n).flatMap(i => i.mark.boxes.map((b, k) => html`<div key=${i.key + '.' + k} class=${'wk-fm' + (i.mark.how === 'ring' ? ' ring' : '') + (hot === i.key ? ' hot' : '') + (b[3] - b[1] > 46 ? ' top' : '') + (i.mark.boxes.length === 1 ? ' one' : '')} style=${{ ...at(b, page), fontSize: 'min(12px, ' + (b[3] - b[1]) * .72 / page.w * 100 + 'cqw)' }}>${k === 0 && !['tick', 'pick', 'agree', 'stNo'].includes(i.type) && b[2] - b[0] > 34 ? i.label : ''}</div>`))}
      ${shown && shown.page === n ? html`${shown.snaps.flatMap((s, j) => s.boxes.map((b, k) => html`<div key=${'g' + j + '.' + k} class=${'wk-fg' + (s.sure || s.how === '직접' ? '' : ' weak') + (s.kind === '고르기' ? ' ring' : '')} style=${at(b, page)}></div>`))}
        ${shown.band ? html`<div class="wk-fband" style=${at(shown.band, page)}></div>` : null}
        ${shown.tip ? html`<div class="wk-ftip" style=${{ left: Math.min(72, shown.x / page.w * 100 + 2) + '%', top: 'calc(' + shown.y / page.h * 100 + '% + 20px)' }}>${shown.tip}</div>` : null}` : null}</div>`)}</div>`;
  }

  // 받을 항목: a chip pulled onto the form, then the list: a press on a name or a kind changes it.
  function ItemList({ form, items, set, parent, hot, setHot, off, setGhost, say, fixed = () => false }) {
    const [menu, setMenu] = useState(null), [text, setText] = useState(''), [opts, setOpts] = useState(''), box = useRef(null), list = useRef(null);
    useEffect(() => {
      if (!menu) return undefined;
      const away = e => { if (!box.current || !box.current.contains(e.target)) setMenu(null); };
      const esc = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); setMenu(null); } };   // the menu only, not the popup under it
      document.addEventListener('pointerdown', away, true); window.addEventListener('keydown', esc, true);
      return () => { document.removeEventListener('pointerdown', away, true); window.removeEventListener('keydown', esc, true); };
    }, [menu]);
    useEffect(() => { const el = hot && list.current && list.current.querySelector('[data-k="' + hot + '"]'); if (el && !el.matches(':hover')) el.scrollIntoView({ block: 'nearest' }); }, [hot]);
    const put = (k, more) => { set(items.map(i => (i.key === k ? { ...i, ...more } : i))); setMenu(null); };
    const open = (what, i, e) => { const r = e.currentTarget.getBoundingClientRect(); setText(''); setOpts(i.options || ''); setMenu({ what, key: i.key, left: Math.max(8, Math.min(window.innerWidth - 268, r.left)), top: r.bottom + 4, up: window.innerHeight - r.top + 4, flip: r.bottom + 300 > window.innerHeight }); };
    const pull = (e, label, kind) => {
      if (off) return;
      e.preventDefault();
      const fly = document.createElement('div'), size = { 짧은글: [120, 18], 날짜: [110, 18], 체크: [12, 12], 서명: [78, 24] }[kind.replace(' ', '')];
      fly.className = 'wk-ffly'; fly.textContent = label; document.body.append(fly);
      let last = null;
      const move = v => {
        fly.style.left = v.clientX + 12 + 'px'; fly.style.top = v.clientY + 10 + 'px'; last = null;
        const el = document.elementsFromPoint(v.clientX, v.clientY).map(x => x.closest('[data-fpage]')).find(Boolean);
        if (!el) { setGhost(null); return; }
        const n = Number(el.dataset.fpage), page = form.pages[n], [x, y] = spot(el, page, v); let s = page.geo && window.Snap.pick(page.geo, x, y);
        if (s && (s.sure || s.how === '빈자리') && !taken(items, n, s.boxes)) { const name = kind === '서명' && !/서명/.test(s.name) ? (s.name + ' 서명').trim() : s.name; s = { ...s, kind: s.kind === '고르기' && kind === '체크' ? '고르기' : kind, sure: 1, name }; }
        else s = { boxes: [[x - size[0] / 2, y - size[1] / 2, x + size[0] / 2, y + size[1] / 2]], name: kind === '짧은 글' ? T.item : kind, kind, how: '직접' };
        last = [n, s]; setGhost({ page: n, snaps: [s] });
      };
      const up = () => {
        window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); fly.remove(); setGhost(null);
        if (last && !taken(items, last[0], last[1].boxes)) { const next = fit([...items, ...itemsOf(last[1], last[0], form.pages[last[0]].geo, parent, items)], () => say(T.many)); if (next.length > items.length) set(next); }
      };
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up); move(e);
    };
    const now = menu && items.find(i => i.key === menu.key);
    return html`${form ? html`<div class="wk-fchips">${[['글', '짧은 글'], ['날짜', '날짜'], ['체크', '체크'], ['서명', '서명']].map(([label, kind]) => html`<span class=${'wk-fchip' + (off ? ' off' : '')} key=${kind} onPointerDown=${e => pull(e, label, kind)}>${label}</span>`)}</div>` : null}
      <div class="wk-bar wk-fhead"><b>${T.items}</b><span class="tt-sub">${items.length}</span></div>
      <ul class="wk-list wk-flist" ref=${list}>${!items.length ? html`<li class="tt-sub">${T.noItems}</li>` : items.map(i => html`<li key=${i.key} data-k=${i.key} class=${hot === i.key ? 'hot' : ''} onMouseEnter=${() => setHot(i.key)} onMouseLeave=${() => setHot(null)}>
        <button type="button" class="wk-fname wk-cut" title=${i.label} disabled=${off} onClick=${e => open('name', i, e)}>${i.label}</button>
        <button type="button" class="wk-fkind" disabled=${off || fixed(i)} onClick=${e => open('kind', i, e)}>${T.kinds[i.type]}</button>
        <button type="button" class="wk-x" aria-label=${i.label + ' ' + T.drop} title=${T.drop} disabled=${off || fixed(i)} onClick=${() => { setHot(null); set(items.filter(x => x !== i)); }}>✕</button></li>`)}</ul>
      ${now ? html`<div class="wk-fmenu" ref=${box} role="menu" style=${menu.flip ? { left: menu.left + 'px', bottom: menu.up + 'px' } : { left: menu.left + 'px', top: menu.top + 'px' }}>${menu.what === 'kind'
        ? (parent ? PARENT : TEACHER).filter(k => k === now.type || !['stNo', 'agree'].includes(k) || !items.some(i => i.type === k)).map(k => html`<button type="button" role="menuitem" key=${k} class=${k === now.type ? 'on' : ''} onClick=${() => put(now.key, { type: k })}>${T.kinds[k]}</button>`)
        : html`${[...new Set([now.label, ...(now.names || [])])].filter(Boolean).slice(0, 6).map(n => html`<button type="button" role="menuitem" key=${n} class=${n === now.label ? 'on' : ''} title=${n} onClick=${() => put(now.key, { label: n })}>${n}</button>`)}
          <input class="tt-input" maxlength="60" aria-label=${T.name} placeholder=${T.name} value=${text} onInput=${e => setText(e.target.value)} onKeyDown=${e => { if (e.key === 'Enter' && !e.isComposing && text.trim()) put(now.key, { label: text.trim() }); }} />
          ${now.type === 'pick' ? html`<input class="tt-input" maxlength="420" aria-label=${T.options} title=${T.options + ' (' + T.optionsLike + ')'} value=${opts} onInput=${e => { setOpts(e.target.value); set(items.map(i => (i.key === now.key ? { ...i, options: e.target.value } : i)), true); }} />` : null}`}</div>` : null}`;
  }

  // What the two parts share: which item is under the pointer, what is being pulled, and the steps back.
  // set(items, quiet): quiet is a step of a drag that is already remembered.
  function useMarking(items, setItems) {
    const [hot, setHot] = useState(null), [ghost, setGhost] = useState(null), back = useRef([]);
    const set = (next, quiet) => { if (!quiet) back.current = [...back.current.slice(-59), items]; setItems(next.length !== items.length && signsOf(next) !== signsOf(items) ? nameSigns(next) : next); };
    return { hot, setHot, ghost, setGhost, set, canUndo: back.current.length > 0, undo: () => { const was = back.current.pop(); if (was) setItems(was); } };
  }

  // The marking popup of a 자료집계: the form at the left, what is asked at the right. ok(items).
  function MarkPop({ p, form, items: first, ok, close }) {
    const [items, setItems] = useState(first), m = useMarking(items, setItems), props = { form, items, set: m.set, hot: m.hot, setHot: m.setHot, say: p.say }, [leave, question] = useGuard(m.canUndo, close);
    const find = () => { let over = false; const next = findAll(form, items, false, () => { over = true; }), n = next.length - items.length; if (n > 0) m.set(next); p.say(over ? T.many : n > 0 ? T.found(n) : T.none); };
    return html`<${Popup} title=${form.name} size="wide" onClose=${() => leave()} foot=${html`<${Btn} onClick=${() => leave()}>${T.cancel}<//><${Btn} primary disabled=${!items.length} onClick=${() => ok(items)}>${T.ok}<//>`}>
      <div class="wk-fmark"><div class="wk-fview"><${MarkSheet} ...${props} ghost=${m.ghost} /></div>
        <div class="wk-fside"><${ItemList} ...${props} setGhost=${m.setGhost} />
          <div class="wk-bar wk-ffoot"><${Btn} disabled=${!m.canUndo} onClick=${m.undo}>${T.undo}<//><${Btn} disabled=${!form.pages.some(x => x.geo)} onClick=${find}>${T.find}<//></div></div></div><//>${question}`;
  }

  /* ---------- filling a form in ---------- */
  // The form with the answers on it. set(id, value) writes a text, a 체크 or a 고르기 right on the form; focus(id): the field beside
  // it is where a date, a signature and a photo are given. pics: { item: address of a picture }.
  function FillSheet({ form, items, values, pics = {}, set, focus, off }) {
    return html`<div class="wk-fsheet">${form.pages.map((page, n) => html`<div class="wk-fpage" key=${n} style=${{ aspectRatio: page.w + ' / ' + page.h }}><img src=${page.url} alt=${form.name + ' ' + (n + 1) + '쪽'} draggable=${false} />
      ${items.filter(i => form.marks[i.id] && form.marks[i.id].page === n).flatMap(i => {
        const mark = form.marks[i.id], boxes = mark.how === 'list' ? mark.boxes.slice(0, 1) : mark.boxes, v = values[i.id];
        const size = (b, grow = 1) => Math.min(11.5, Math.max(6.5, (b[3] - b[1]) * .62)) * grow / page.w * 100 + 'cqw', style = b => ({ ...at(b, page), fontSize: size(b) });
        if (i.type === 'tick') return [html`<button type="button" key=${i.id} class=${'wk-fi sq' + (v ? ' on' : '')} style=${style(boxes[0])} aria-label=${i.label} aria-pressed=${v ? 'true' : 'false'} disabled=${off} onClick=${() => set(i.id, !v)}>${v ? '✓' : ''}</button>`];
        if (i.type === 'pick' && boxes.length > 1) return boxes.slice(0, i.options.length).map((b, k) => { const on = v === i.options[k]; return html`<button type="button" key=${i.id + k} class=${'wk-fi ' + (mark.how === 'ring' ? 'ring' : 'sq') + (on ? ' on' : '')} style=${style(b)} aria-label=${i.label + ' ' + i.options[k]} aria-pressed=${on ? 'true' : 'false'} disabled=${off} onClick=${() => set(i.id, i.options[k])}>${on && mark.how !== 'ring' ? '✓' : ''}</button>`; });
        if (i.type === 'sign' || i.type === 'photo') return [html`<button type="button" key=${i.id} class=${'wk-fi pic ' + i.type + (pics[i.id] ? ' done' : '')} style=${style(boxes[0])} aria-label=${i.label} disabled=${off} onClick=${() => focus(i.id)}>${pics[i.id] ? html`<img src=${pics[i.id]} alt="" />` : T.kinds[i.type]}</button>`];
        if (i.type === 'date' || i.type === 'pick') {
          const d = i.type === 'date' && v ? v.split('-') : null, words = i.type === 'pick' ? [v || ''] : !d ? boxes.map(() => '') : boxes.length === 1 ? [d[0] + '. ' + Number(d[1]) + '. ' + Number(d[2]) + '.'] : [mark.short ? d[0].slice(2) : d[0], String(Number(d[1])), String(Number(d[2]))].slice(3 - Math.min(3, boxes.length));
          return boxes.map((b, k) => html`<button type="button" key=${i.id + k} class="wk-fi c" style=${style(b)} aria-label=${i.label} disabled=${off} onClick=${() => focus(i.id)}>${words[k] || ''}</button>`);
        }
        const b = boxes[0], tag = i.type === 'long' || b[3] - b[1] > 46 && i.type === 'text';
        return [tag ? html`<textarea key=${i.id} class="wk-fi" maxlength=${i.type === 'long' ? 2000 : 200} style=${{ ...at(b, page), fontSize: 9.5 / page.w * 100 + 'cqw' }} aria-label=${i.label} disabled=${off} value=${v || ''} onInput=${e => set(i.id, i.type === 'long' ? e.target.value : e.target.value.replace(/\n/g, ' '))}></textarea>`
          : html`<input key=${i.id} class=${'wk-fi' + (b[2] - b[0] < 60 ? ' c' : '')} maxlength="200" style=${style(b)} aria-label=${i.label} title=${v || i.label} disabled=${off} value=${v || ''} onInput=${e => set(i.id, e.target.value)} />`];
      })}</div>`)}</div>`;
  }

  // A photo as the server takes it: a JPEG with its long side at most 1600 px, base64.
  async function photoOf(file) {
    const pic = await createImageBitmap(file, { imageOrientation: 'from-image' });
    for (const [side, q] of [[1600, .85], [1600, .7], [1100, .7]]) {
      const k = Math.min(1, side / Math.max(pic.width, pic.height)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(pic.width * k)); c.height = Math.max(1, Math.round(pic.height * k));
      c.getContext('2d').drawImage(pic, 0, 0, c.width, c.height);
      const data = c.toDataURL('image/jpeg', q).split(',')[1];
      if (data.length < 2.5 * 1024 * 1024) return data;
    }
    throw new Error('photo');
  }
  // 사진: value { file } (on the server) or { data } (chosen now); src: the address of the picture.
  function PhotoField({ label, src, set, disabled }) {
    const [note, setNote] = useState(''), input = useRef(null);
    const take = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { setNote(''); set({ data: await photoOf(f) }); } catch (_) { setNote(T.noPhoto); } };
    return html`<div class="wk-photo"><span class="wk-photobox">${src ? html`<img src=${src} alt=${label} />` : null}</span><input type="file" accept="image/*" hidden aria-label=${label} ref=${input} onChange=${take} />
      <${Btn} disabled=${disabled} onClick=${() => input.current.click()}>${T.photo}<//>${note ? html`<span class="wk-late">${note}</span>` : null}</div>`;
  }

  /* ---------- the finished forms ---------- */
  const plain = (text, max) => String(text).replace(/[^\p{L}\p{N}_ ()·-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, max).trim() || T.form;
  const picOf = data => S.picture(data.includes(',') ? data.split(',')[1] : data);
  // people: [{ name, values, me?, marks: { item: data URL }, photos: { item: ref } }]; form: with its places and pages of the server.
  async function savePdf(p, { action, id, title, form, items, people }) {
    let done = false, cancelled = false;
    try {
      const read = await loadForm(p, action, id, form); if (!read) { p.say(T.unread); return; }
      const backs = []; for (const x of read.pages) backs.push(await S.picture(x.png));
      const ready = [];
      for (const one of people) {
        const pics = {};
        for (const i of items) { const m = one.marks && one.marks[i.id], f = i.type === 'photo' && one.values[i.id] && one.values[i.id].file; if (m) pics[i.id] = await picOf(m); else if (f) { const raw = await readFile(p, action, id, f); if (raw) pics[i.id] = await S.picture(raw); } }
        ready.push({ name: one.name, values: one.values, me: one.me, pics });
      }
      const files = await S.finish(form, backs, items, ready), base = plain(title, 60), used = new Set();
      if (P.WEB) {
        const all = files.length === 1 ? files[0].data : S.pdf(files.flatMap(f => f.pages)), a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([all], { type: 'application/pdf' })); a.download = base + '.pdf'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); done = true;
      } else {
        const out = await p.opts.bridge('work_files_save', base, files.map(f => { const stem = f.name ? plain(base + ' ' + f.name, 90) : base; let name = stem, n = 1; while (used.has(name.toLowerCase())) name = stem + ' (' + (++n) + ')'; used.add(name.toLowerCase()); return { name: name + '.pdf', data: S.base64(f.data) }; }));
        done = !!(out && out.saved); cancelled = !!(out && out.cancelled);
      }
    } catch (error) { console.error('form pdf', error); done = false; }
    if (!cancelled) p.say(done ? T.saved : T.unsaved);
  }
  const isExcel = form => !!form && !!form.source && /^xls/.test(form.source.ext);
  // The teacher's own Excel form with a row for each person. text(item, person): what stands in a cell.
  async function saveExcel(p, { action, id, title, form, items, people, text }) {
    const marked = items.filter(i => form.marks[i.id]), source = await readFile(p, action, id, form.source.file);
    let out = null;
    if (source) try { out = await p.opts.bridge('work_form_excel', plain(title, 60).replace(/[()]/g, ' ').trim(), form.source.ext, source, marked.map(i => ({ page: form.marks[i.id].page, boxes: form.marks[i.id].boxes })), people.map(x => marked.map(i => String(text(i, x) ?? '')))); } catch (_) { out = null; }
    if (!out || !out.cancelled) p.say(out && out.saved ? T.saved : out && out.error === 'lists' ? T.noList : T.unsaved);
  }

  window.TMWorkFormFile = { T, key, optionList, openForm, readFile, loadForm, refsOf, storeForm, spent, named, findAll, nameSigns, MarkSheet, ItemList, useMarking, MOST, MarkPop, FillSheet, PhotoField, savePdf, saveExcel, isExcel, plain, PcTag, Pad, AGREE };
})();
