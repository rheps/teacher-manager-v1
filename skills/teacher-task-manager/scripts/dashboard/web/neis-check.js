/* NEIS-CHECK-01: does a day of the sheet fit what subject teachers marked in NEIS? Fixed rules, no AI: the same input gives
   the same answer. 2교시 지각 = not there up to 2교시, 2교시 조퇴 = not there from 2교시 on. An empty NEIS cell and 미마감 say
   nothing. What cannot be entered is only listed. Nothing is drawn here.
   What subject teachers marked is never changed (owner 2026-12-16 「이미 있는 나이스 내용 절대바꾸면 안돼」); the homeroom
   teacher's own entry follows TM (NEIS-HOMEROOM-FIX-01, check below).
   NEIS-RESULT-TABLE-01 (owner 2026-12-28 「자동입력이라는건 지금 tm을 기준으로 나이스를 바꾸라는거잖아」): month also gives one row
   for every student-day with something in TM or NEIS (rows, the result window's one table), and settle puts in what the
   entry really did. A blank reason in TM never erases a reason in NEIS.
   Owner 2026-12-16, the settings of the 나이스 자동 입력 screen (opt of check and month):
   both   'ask' (지각 and 조퇴 on one day are listed, as before) | 'late' | 'early': entered as that one kind, with the
          periods of both and both reasons (「감기, 병원 진료」); 구분 is the chosen record's.
   out    Set of 'n|name' left out by the teacher. They are neither entered nor listed; a day where one of them has
          something to enter or to check is marked left, and such a day is saved only, never closed.
   close  마감까지 하기. Only a day before opt.today is closed: today is entered and saved only.
   empty  출결 기록이 없는 날도 마감하기.
   A day is closed only when everything NEIS holds for the class that day is what TM says: nothing listed, nobody left out,
   and every entry already in NEIS equal to TM's record in 구분+종류, cells and reason.
   NEIS-KEEP-01 (owner 2026-12-28 「되돌리고 싶은 항목이 있을 수 있잖아 … 이미 더 잘 써있는게 있는데, tm에 없을수도 있잖아」, mockup
   prototype-2026-12-28-neis-keep-original.html 「이대로 만들기」): a row of the table also keeps, as values, what NEIS held
   before the entry (was) and what the entry left there (left, from settle). fit says whether NEIS's earlier content can
   stand in both places without a guess, and kept is the row once it does. */
(function () {
  'use strict';
  const stem = k => String(k || '').replace(/함$/, '');
  const num = c => String(c).replace('교시', '');
  const periods = a => { const n = a.filter(c => /교시$/.test(c)).map(num), o = a.filter(c => !/교시$/.test(c)); return o.concat(n.length ? [n.join('·') + '교시'] : []).join('·'); };
  // The sheet's rows of one student on one day → official records (several 결과 rows of one 구분 are one record).
  function records(rows) {
    const out = [];
    for (const r of rows) {
      const kind = stem(r.kind), same = kind === '결과' && out.find(x => x.kind === '결과' && x.cat === (r.cat || ''));
      const p = r.period ? [r.period] : [], why = String(r.reason || '').trim();
      if (same) { same.p.push(...p); if (!p.length) same.blank = true; if (why && !same.reasons.includes(why)) same.reasons.push(why); }
      else out.push({ cat: r.cat || '', kind, p, blank: !p.length, reasons: why ? [why] : [] });
    }
    return out;
  }
  // SHEET-NEIS-COL-01: the sheet's rows of one student on one day as one text, whatever their order. An entered item carries
  // it (src), and the sheet's 나이스 column says 「입력」 only while the rows of that student and day still give this text.
  const src = rows => JSON.stringify(records(rows).map(r => JSON.stringify([r.cat, r.kind, r.p.slice().sort(), r.blank, r.reasons.slice().sort()])).sort());
  const say = r => [r.cat + ' ' + r.kind, r.kind === '결석' ? '' : r.p.length ? periods(r.p) : '· 교시 빈칸'].filter(Boolean).join(' ');
  function away(r, cols) {
    if (r.kind === '결석') return cols.slice();
    const at = cols.indexOf(r.p[0]);
    return r.kind === '지각' ? cols.slice(0, at + 1) : r.kind === '조퇴' ? cols.slice(at) : cols.filter(c => r.p.includes(c));
  }
  const ro = w => { const c = String(w).charCodeAt(String(w).length - 1) - 0xAC00; return c >= 0 && c <= 11171 && c % 28 !== 0 && c % 28 !== 8 ? '으로' : '로'; };
  const uniq = a => a.filter((x, i) => a.indexOf(x) === i);
  // recs: records(); row: the student's NEIS row or null; cols: 조회, 1교시 … 종례 of that day ([] = no class).
  // → { state: 'none' | 'done' | 'enter' | 'list', code, text, plan, loose }
  //   done: the homeroom teacher's entry is already in NEIS and says what TM says (구분+종류 and the same cells).
  //   loose (with done): only the reason is written differently. Nothing is listed, but the day is not closed.
  function check(recs, row, cols, opt) {
    const both = (opt && opt.both) || 'ask';
    const list = (code, text) => ({ state: 'list', code, text });
    if (!cols.length) return recs.length ? list('NO_CLASS', '나이스 출결 표가 비어 있음') : { state: 'none' };
    if (!row) return recs.length ? list('NO_STUDENT', '나이스에서 이 학생을 찾지 못함') : { state: 'none' };
    const marked = cols.filter(c => row.marks[c]), one = recs.length === 1 ? recs[0] : null, held = row.close || '';
    if (!recs.length) {
      // NEIS-ROWS-01 (owner 2026-12-18 「교과출결은 돼 잇는데 내 tm 앱에서는 입력한게 없다. 이걸 알려줘야해」).
      if (held) return list('NOT_IN_TM', '나이스에만 ' + held + ro(held) + ' 들어 있음');
      return marked.length ? list('NOT_IN_TM', '나이스 ' + periods(marked) + '에 ' + (marked.every(c => /교시$/.test(c)) ? '교과 출결이' : '출결 표시가') + ' 있음') : { state: 'none' };
    }
    if (recs.some(r => !['결석', '지각', '조퇴', '결과'].includes(r.kind) || !['질병', '미인정', '기타', '출석인정'].includes(r.cat))) return list('NO_KIND', 'TM에 구분이나 종류가 없음');
    if (recs.some(r => r.kind !== '결석' && r.blank)) return list('NO_PERIOD', 'TM에 교시가 없어 대조하지 못함');
    const over = [...new Set(recs.flatMap(r => r.kind === '결석' ? [] : r.p).filter(c => !cols.includes(c)))];
    if (over.length) return list('OVER', '그날은 ' + num(cols.filter(c => /교시$/.test(c)).pop() || '0') + '교시까지 있음');
    const all = new Set(recs.flatMap(r => away(r, cols)));
    const late = recs.find(r => r.kind === '지각'), early = recs.find(r => r.kind === '조퇴'), pair = recs.length === 2 && !!late && !!early;
    // NEIS-RESULT-TABLE-01: a record of TM without a reason never erases the reason NEIS holds. It is kept when something
    // else is put right; when nothing else differs, nothing is entered (NO_REASON).
    const has = String(row.reason || '').trim(), mine = uniq(pair ? late.reasons.concat(early.reasons) : recs.flatMap(r => r.reasons)).join(', ');
    const keeps = !!has && has !== mine && recs.some(r => !r.reasons.length), reason = keeps ? has : mine;
    const extra = marked.filter(c => !all.has(c));
    if (held) {
      // NEIS-HOMEROOM-FIX-01 (owner 2026-12-21 「교과 출결을 입력한 내용을 변경시켜선 안된다는거야 … 내가 나중에 수정할 수 있지.
      // tm에서 월별출결현황을. 그거는 수정되어야지」): the homeroom entry (출결마감구분: 종류·구분·사유) follows TM. It is done
      // when it already says what TM says; otherwise it is entered again from TM. Period cells are never taken away: a day
      // whose NEIS cells go beyond TM's record is listed, as before.
      const fits = pair ? held === late.cat + '지각' || held === early.cat + '조퇴' : recs.some(r => held === r.cat + r.kind);
      if (fits && marked.length === all.size && !extra.length && has === reason) return keeps ? list('NO_REASON', '나이스 사유는 「' + has + '」, TM에는 사유가 없음') : { state: 'done' };
      if (extra.length) return list('OTHER_MARKS', '나이스에는 ' + periods(marked) + '로 들어 있음');
    } else {
      if (extra.length) return list('EXTRA', '나이스에는 ' + periods(extra) + '에도 출결 표시가 있음');
      const o = marked.filter(c => row.marks[c] !== '/');
      if (o.length && o.length < marked.length) return list('MIXED', '나이스 ' + periods(marked) + '에 결석(/)과 출석인정(Ø)이 섞임');
      if (o.length && !recs.every(r => r.cat === '출석인정')) return list('EXCUSED', '나이스 ' + periods(o) + '는 출석인정(Ø)');
    }
    if (!one) {
      // 지각 and 조퇴 on one day, and nothing else: NEIS takes one kind. Which one is the teacher's setting, never a guess.
      // The setting picks the 종류 only: two different 구분 are never put under one, and a day without a period between
      // the two (the student was never there) is not a 지각 or a 조퇴.
      if (!pair) return list('TWO', '나이스에는 하나로 정해서 마감해야 함');
      if (both !== 'late' && both !== 'early') return list('BOTH', '지각과 조퇴가 함께 있음');
      if (late.cat !== early.cat) return list('BOTH_CAT', '지각(' + late.cat + ')과 조퇴(' + early.cat + ')의 구분이 다름');
      if (cols.indexOf(late.p[0]) + 1 >= cols.indexOf(early.p[0])) return list('BOTH_NONE', '지각과 조퇴 사이에 출석한 교시가 없음');
      const as = both === 'late' ? late : early;
      return { state: 'enter', plan: { cat: as.cat, kind: as.kind, reason, marks: cols.filter(c => all.has(c)), both: true, was: held } };
    }
    return { state: 'enter', plan: { cat: one.cat, kind: one.kind, reason, marks: cols.filter(c => all.has(c)), was: held } };
  }
  /* NEIS-RESULT-TABLE-01: the row of the result window's table (mockup prototype-2026-12-28-neis-result-table.html).
       state  'fix' | 'new' (planned: settle decides) | 'same' | 'no' (the teacher has to look) | 'keep' (left out)
       a, b   what TM and NEIS hold: a string (grey), or lines of [text, 1 when this is what differs]
       say    the result in words; '' when the chip before it (neis-auto.js CHIPS) says all */
  const CLOSE = /^(질병|미인정|기타|출석인정)(결석|지각|조퇴|결과)$/;
  const split = c => { const m = CLOSE.exec(c || ''); return m ? { cat: m[1], kind: m[2] } : { cat: c || '', kind: '' }; };
  const words = s => String(s || '').split(',').map(x => x.trim()).filter(Boolean);
  // The marked cells as the sheet says them: 지각 up to its last period, 조퇴 from its first, the rest as spans.
  function span(kind, marks, cols) {
    if (!marks.length || (kind === '결석' && marks.length === cols.length)) return '';
    if (kind === '결과') return periods(marks);
    const g = [], end = cols.length - 1;
    cols.forEach((c, i) => { if (!marks.includes(c)) return; const l = g[g.length - 1]; if (l && l[1] === i - 1) l[1] = i; else g.push([i, i]); });
    return g.map(([x, y]) => (x === y ? cols[x] : kind === '지각' && !x && y < end ? cols[y] : kind === '조퇴' && x && y === end ? cols[x]
      : (/교시$/.test(cols[y]) ? num(cols[x]) : cols[x]) + '~' + cols[y])).join(', ');
  }
  // Pieces of one line: neighbours that both differ are one mark.
  const join = segs => segs.filter(x => x[0]).reduce((out, x) => { const l = out[out.length - 1]; if (l && !!l[1] === !!x[1]) l[0] += x[0]; else out.push(x[1] ? [x[0], 1] : [x[0]]); return out; }, []);
  const whySegs = (list, odd) => list.flatMap((w, i) => [[i ? ', ' : ' · '], [w, odd(w)]]);
  function face(recs, row, cols, res) {
    const code = res.code || '', same = res.state === 'done', none = !cols.length, h = row && row.close ? split(row.close) : null;
    const marked = row ? cols.filter(c => (row.marks || {})[c]) : [], has = row ? String(row.reason || '').trim() : '';
    const late = recs.find(r => r.kind === '지각'), early = recs.find(r => r.kind === '조퇴');
    const known = recs.every(r => r.kind === '결석' || (!r.blank && r.p.every(c => cols.includes(c))));
    const all = known ? new Set(recs.flatMap(r => away(r, cols))) : null, cmp = !!h && !same && recs.length > 0;
    // What differs. A reason that is kept because TM has none is not a difference of what was put right.
    const oddKind = cmp && !recs.some(r => r.kind === h.kind), oddCat = cmp && !recs.some(r => r.cat === h.cat);
    const oddCells = cmp && !!all && (marked.length !== all.size || marked.some(c => !all.has(c)));
    const mine = uniq(recs.flatMap(r => r.reasons)), tw = uniq(mine.flatMap(words)), nw = words(has);
    const oddWhy = cmp && mine.join(', ') !== has && !(res.plan && res.plan.reason === has);
    const every = oddWhy && tw.every(w => nw.includes(w)) && nw.every(w => tw.includes(w));   // only the order differs
    const tmLine = r => {
      const cat = code === 'BOTH_CAT' ? r === early : code === 'EXCUSED' ? r.cat !== '출석인정' : oddCat;
      const gone = r.kind !== '결석' && !r.p.length, p = r.kind === '결석' ? '' : gone ? '교시 없음' : periods(r.p);
      const oddP = gone || oddKind || oddCells || code === 'BOTH_NONE' || (code === 'OVER' && r.p.some(c => !cols.includes(c)));
      const list = r.reasons.flatMap(words);
      return join([[r.cat || '구분 없음', cat || !r.cat], [r.cat ? '' : ' '], [r.kind || '종류 없음', oddKind || !r.kind], [p ? ' ' : '', oddKind], [p, oddP]]
        .concat(list.length ? whySegs(list, w => oddWhy && (every || !nw.includes(w))) : oddWhy && has ? [[' · '], ['사유 없음', 1]] : []));
    };
    const a = recs.length ? recs.map(tmLine) : '없음';
    let b;
    if (none) b = '표가 비어 있음';
    else if (!row) b = [[['학생 없음', 1]]];
    else if (h) {
      const p = span(h.kind, marked, cols);
      b = [join([[h.cat, oddCat], [h.kind, oddKind], [p ? ' ' : '', oddKind], [p, oddKind || oddCells]]
        .concat(nw.length ? whySegs(nw, w => oddWhy && (every || !tw.includes(w))) : oddWhy ? [[' · '], ['사유 없음', 1]] : []))];
    } else if (marked.length) {
      const head = marked.every(c => /교시$/.test(c)) ? '교과 출결 ' : '출결 표시 ', signs = uniq(marked.map(c => (row.marks[c] === '/' ? '결석' : '출석인정')));
      if (signs.length > 1) b = [join([[head]].concat(signs.flatMap((s, i) => [[(i ? ', ' : '') + periods(marked.filter(c => (row.marks[c] === '/') === (s === '결석'))) + ' '], [s, code === 'MIXED']])))];
      else if (code === 'EXTRA') {
        // 1·[4교시]: the periods outside TM's record, in the order of the day.
        const odd = c => !all.has(c), last = marked.filter(c => /교시$/.test(c)).pop();
        b = [join([[head]].concat(marked.flatMap((c, i) => [[i ? '·' : '', i > 0 && odd(c) && odd(marked[i - 1])], [c === last || !/교시$/.test(c) ? c : num(c), odd(c)]])))];
      } else b = [join([[head + periods(marked)], [signs[0] === '출석인정' ? ' ' : ''], [signs[0] === '출석인정' ? signs[0] : '', code === 'EXCUSED']])];
    } else b = has ? [[['사유 ' + has]]] : code === 'OVER' ? num(cols.filter(c => /교시$/.test(c)).pop() || '0') + '교시까지 있는 날' : '없음';
    return { a, b, h, marked, has, all, oddKind };
  }
  // What changes from x to y, in the table's words: 종류, 구분, the cells, the reason. x, y: { cat, kind, reason, marks [cells] }.
  function turned(x, y, cols) {
    const cells = v => span(y.kind, v.marks, cols) || (v.marks.length ? '모든 교시' : '교시 없음'), out = [];
    if (x.kind !== y.kind) out.push(x.cat + x.kind + ' → ' + y.cat + y.kind);
    else {
      if (x.cat !== y.cat) out.push(x.cat + ' → ' + y.cat);
      if (x.marks.length !== y.marks.length || x.marks.some(c => !y.marks.includes(c))) out.push(cells(x) + ' → ' + cells(y));
    }
    if (x.reason !== y.reason) out.push((x.reason || '사유 없음') + ' → ' + (y.reason || '사유 없음'));
    return out.join(', ');
  }
  const NOT = held => (held ? '고치지 못함' : '입력하지 못함'), KEPT = '선생님이 뺀 학생', SHUT = '이미 마감한 날이라서 ';
  function told(recs, cols, res, f) {
    const no = NOT(!!f.h), plan = res.plan;
    if (res.state === 'done') return '';
    if (plan) {
      if (!f.h) return plan.both ? plan.kind + ro(plan.kind) + ' 입력' : '';
      return turned({ cat: f.h.cat, kind: f.h.kind, reason: f.has, marks: f.marked }, plan, cols);
    }
    const over = uniq(recs.flatMap(r => r.p).filter(c => !cols.includes(c))), extra = f.all ? f.marked.filter(c => !f.all.has(c)) : [];
    const lack = [recs.some(r => !r.cat) ? '구분' : '', recs.some(r => !r.kind) ? '종류' : ''].filter(Boolean).join('과 ') || '맞는 구분이나 종류';
    switch (res.code) {
      case 'NO_CLASS': return '나이스 출결 표가 비어 있어서 ' + no;
      case 'NO_STUDENT': return recs.length ? '나이스에 학생이 없어서 ' + no : '나이스에 학생이 없음';
      case 'NOT_IN_TM': return f.h && f.h.kind ? 'TM에 없음' : 'TM에 없음 · 종류 선택 필요';
      case 'NO_REASON': return 'TM에 사유가 없어서 고치지 않음';
      case 'NO_KIND': return 'TM에 ' + lack + (/분$/.test(lack) ? '이' : '가') + ' 없어서 ' + no;
      case 'NO_PERIOD': return 'TM에 교시가 없어서 ' + no;
      case 'OVER': return '그날 ' + periods(over) + '가 없어서 ' + no;
      case 'OTHER_MARKS': return f.oddKind && f.h.kind ? '나이스에 ' + f.h.kind + ro(f.h.kind) + ' 있어서 ' + no : '나이스 교시가 ' + (f.marked.length - extra.length === f.all.size ? '더 많아서 ' : '달라서 ') + no;
      case 'EXTRA': return periods(extra) + '에 ' + (extra.every(c => /교시$/.test(c)) ? '교과 출결이' : '출결 표시가') + ' 있어서 ' + no;
      case 'MIXED': return '교과 표시가 서로 달라서 ' + no;
      case 'EXCUSED': return '교과가 출석인정으로 표시해서 ' + no;
      case 'TWO': return '기록이 ' + recs.length + '개라서 ' + no;
      case 'BOTH': return '지각과 조퇴가 함께 있어서 ' + no;
      case 'BOTH_CAT': return '지각과 조퇴의 구분이 달라서 ' + no;
      case 'BOTH_NONE': return '출석한 교시가 없어서 ' + no;
      default: return res.text || no;
    }
  }
  // The planned rows after the entry. by: Map day → how the day came back (neis_auto enter), null when the program does not
  // know what the entry did. Only a day that came back saved or same was entered; the others are the teacher's to look at.
  const NOT_YET = { changed: '비교한 뒤 나이스가 바뀌어서 ', entering: '저장하기 전에 멈춰서 ', unknown: '[저장]은 눌렀지만 저장됐는지 확인하지 못함', none: '앞에서 멈춰서 시작하지 못함', lost: '입력했는지 확인하지 못함' };
  // left (NEIS-KEEP-01): 'date|n|name' → the student's row as it was read back after [저장] ({ close, reason, marks }).
  function settle(rows, by, left) {
    return rows.map(x => {
      if (x.state !== 'fix' && x.state !== 'new') return x;
      const st = by ? by.get(x.date) || 'none' : 'lost', now = left && left.get(x.date + '|' + x.n + '|' + x.name);
      if (st === 'saved' || st === 'same') return now ? Object.assign({}, x, { left: now }) : x;
      const t = NOT_YET[st] || NOT_YET.none, say = /서 $/.test(t) ? t + NOT(x.state === 'fix') : t;
      return Object.assign({}, x, { state: 'no', code: 'NOT_ENTERED', text: say, say });
    });
  }
  /* NEIS-KEEP-01: can what NEIS held before the entry stand again (수정: put back in NEIS, TM's rows edited in place) or be
     put into TM (나이스에만)? Nothing is guessed: a 결석 is one row; a 지각 is its last cell when the cells run unbroken
     from the first column, a 조퇴 its first when they run unbroken to the last; a 결과 is one row a marked cell.
     → { how: 'back' | 'put', rows [{ cat, kind, period, reason }], src } or { why }, the code of the words neis-auto.js has.
     back asks more, because NEIS is typed into: every cell NEIS had marked still has its very sign after our entry, so
     that only cells that were empty before are cleared; a 결석 draws every cell, so it can only go back when all were marked. */
  function toRows(w) {
    const on = w.cols.filter(c => w.marks[c]), reason = String(w.reason || '').trim(), row = period => ({ cat: w.cat, kind: w.kind, period, reason });
    if (!w.cat || !w.kind) return { why: 'KIND' };
    if (w.kind === '결석') return { rows: [row('')] };
    if (!on.length) return { why: 'CELLS' };
    if (w.kind === '결과') return { rows: on.map(row) };
    const at = w.cols.indexOf(w.kind === '지각' ? on[on.length - 1] : on[0]), run = w.kind === '지각' ? w.cols.slice(0, at + 1) : w.cols.slice(at);
    return run.length === on.length ? { rows: [row(w.cols[at])] } : { why: 'CELLS' };
  }
  function fit(x) {
    if (x.state === 'new') return { why: 'NEW' };
    if (x.state === 'same') return { why: 'SAME' };
    if (x.state === 'keep') return { why: 'LEFT_OUT' };
    if (x.state === 'kept') return { why: 'KEPT' };
    if (x.state !== 'fix' && x.code !== 'NOT_IN_TM') return { why: 'FAILED' };
    const w = x.was;
    if (!w) return { why: 'OLD' };
    const to = toRows(w);
    if (to.why) return to;
    if (x.state === 'fix') {
      if (!x.left) return { why: 'OLD' };
      const on = w.cols.filter(c => w.marks[c]), stand = on.every(c => x.left.marks[c] === w.marks[c]);
      if (w.kind === '결석' && on.length !== w.cols.length) return { why: 'EMPTY' };
      if (!stand && !(w.kind === '결석' && uniq(on.map(c => w.marks[c])).length === 1)) return { why: 'SIGN' };
    }
    return { how: x.state === 'fix' ? 'back' : 'put', rows: to.rows, src: src(to.rows) };
  }
  // The row once TM and NEIS both hold NEIS's earlier content: nothing differs, so nothing is marked.
  function kept(x) {
    const to = fit(x);
    if (to.why) return x;
    const b = Array.isArray(x.b) ? x.b.map(l => [[l.map(q => q[0]).join('')]]) : x.b, out = Object.assign({}, x, { state: 'kept', how: to.how, src: to.src, b, say: to.how === 'back' ? x.back || '' : '',
      a: records(to.rows).map(r => [[r.cat + r.kind + (r.p.length ? ' ' + periods(r.p) : '') + (r.reasons.length ? ' · ' + r.reasons.join(', ') : '')]]) });
    ['part', 'miss', 'bad', 'tip'].forEach(k => delete out[k]);
    return out;
  }
  // month: the sheet's live rows of the asked days [{ date, n, name, cat, kind, period, reason }]; days: neis_auto's answer.
  // → rows (NEIS-RESULT-TABLE-01, by day, then 번호), lines (what is only listed), enter (days to enter: { date, sig, items, left, close, open }), shut (days with nothing
  //   to enter that can be closed: { date, sig, items: [], close: true, why: 'done' | 'empty' }), done, closed, listedDays,
  //   loose (days before today that are not closed only because a reason in NEIS is written differently)
  //   open says why a day to enter is saved only when closing was asked: 'today' | 'left' | 'reason' ('' = it is closed).
  // NEIS-ROWS-01 (owner 2026-12-18): opt.students, the class's 재적 roster [{ n, name }]. On a day with a class, a student of the
  // roster who is not in the NEIS table is listed (NO_STUDENT) whether TM has a record or not, and a NEIS row whose 번호 or
  // 성명 was not read but that holds something is listed (NO_NAME): nobody is passed over without a line. On a day with a
  // line, the other students' records are still entered (NEIS-ENTER-ALWAYS-01) and are not listed; a record NEIS already
  // holds as TM says is not listed either (owner 2026-12-18 「이건 다 빼버려」).
  // ROSTER-LEFT-DATE-01 (owner 2026-12-18): opt.roster, every student [{ n, name, status, statusDate }], replaces opt.students
  // when given. A student who left (전출, 자퇴(퇴학)) on statusDate was in the class on the days before it; one without a date
  // is not in the roster on any day (as before).
  const held = (row, cols) => (row ? cols.filter(c => (row.marks || {})[c]) : []);
  const onRoll = (roster, date) => roster.filter(s => !s.status || s.status === '재적' || (!!s.statusDate && s.statusDate > date));
  function month(rows, days, opt) {
    opt = opt || {};
    const out = opt.out || new Set(), lines = [], enter = [], shut = [], loose = [], all = []; let done = 0, closed = 0;
    for (const d of days) {
      const mine = rows.filter(r => r.date === d.date), keys = new Map(), table = d.cols.length > 0 && d.rows.length > 0;
      const add = (n, name) => { const k = n + '|' + name; if (!keys.has(k)) keys.set(k, { n: String(n), name }); };
      mine.forEach(r => add(r.n, r.name)); d.rows.forEach(r => { if (r.n && r.name) add(r.n, r.name); });
      if (table) (opt.roster ? onRoll(opt.roster, d.date) : opt.students || []).forEach(s => add(s.n, s.name));
      // A row of the table. A row to look at is also a line of the sheet (attendance.js p.fix), as an entry of lines is.
      const put = (s, own, recs, row, res, state, words) => {
        const f = face(recs, row, d.cols, res), x = { date: d.date, n: s.n, name: s.name, state, a: f.a, b: f.b, say: words || told(recs, d.cols, res, f), src: src(own) };
        if (state === 'no') Object.assign(x, { code: res.code, text: res.text, tm: recs.map(say).join(' + ') || '입력한 기록 없음', marks: held(row, d.cols) });
        // NEIS-KEEP-01: what NEIS held, as values, sign for sign; back: what putting it back changes, in words.
        const on = held(row, d.cols);
        if (row && (row.close || row.reason || on.length)) {
          x.was = { cat: f.h && f.h.kind ? f.h.cat : '', kind: f.h ? f.h.kind : '', close: row.close || '', reason: row.reason || '', marks: Object.fromEntries(on.map(c => [c, row.marks[c]])), cols: d.cols.slice() };
          if (state === 'fix' && res.plan && f.h.kind) x.back = turned(res.plan, { cat: f.h.cat, kind: f.h.kind, reason: f.has, marks: on }, d.cols);
        }
        all.push(x);
      };
      if (d.closed) closed += 1;
      const items = [], listed = []; let left = false, differs = false, had = 0;
      for (const [k, s] of keys) {
        const own = mine.filter(r => String(r.n) === s.n && r.name === s.name), recs = records(own);
        const row = d.rows.find(r => r.n === s.n && r.name === s.name) || null;
        const res = row || !table ? check(recs, row, d.cols, opt) : { state: 'list', code: 'NO_STUDENT', text: '나이스 출결 표에서 이 학생을 찾지 못함' };
        // A student left out: nothing of theirs is entered, listed or counted. A day where they have a record in TM or
        // anything in NEIS was not looked at as a whole, so it is never closed.
        const some = !!row && !!(row.close || row.reason || held(row, d.cols).length);
        if (out.has(k)) { if (recs.length || some) put(s, own, recs, row, res, 'keep', KEPT); if (recs.length || res.state !== 'none') left = true; continue; }
        // A day NEIS has closed is never entered and gives no line; the table says how it stands.
        if (d.closed) {
          if (res.state === 'done') put(s, own, recs, row, res, 'same');
          else if (recs.length || res.code === 'NOT_IN_TM') {
            const as = ['NOT_IN_TM', 'NO_REASON', 'NO_STUDENT'].includes(res.code), t = SHUT + NOT(!!(row && row.close));
            put(s, own, recs, row, as ? res : Object.assign({}, res, { code: 'CLOSED', text: t }), 'no', as ? '' : t);
          }
          continue;
        }
        if (res.state === 'list') put(s, own, recs, row, res, 'no');
        else if (res.state === 'enter') put(s, own, recs, row, res, row && row.close ? 'fix' : 'new');
        else if (res.state === 'done') put(s, own, recs, row, res, 'same');
        const tm = recs.map(say).join(' + ') || '입력한 기록 없음';
        // NEIS-FIX-01: a line also says which NEIS columns hold a sign for the student that day (marks; [] without a row)
        // and what TM's rows of that student and day were (src), so that the result window can offer those periods and
        // tell when the rows were fixed. A kept comparison of an earlier version has neither.
        if (res.state === 'list') listed.push({ date: d.date, n: s.n, name: s.name, tm, code: res.code, text: res.text, marks: held(row, d.cols), src: src(own) });
        else if (res.state === 'enter') items.push(Object.assign({ n: s.n, name: s.name, src: src(own) }, res.plan));
        // A record NEIS already holds as TM says is not listed (owner 2026-12-18 「나이스와 맞음 … 이건 다 빼버려」).
        else if (res.state === 'done') { done += 1; had += 1; if (res.loose) differs = true; }
      }
      d.rows.filter(r => !(r.n && r.name) && (r.close || r.reason || Object.values(r.marks || {}).some(Boolean)))
        .forEach(r => {
          const line = { date: d.date, n: '', name: '', who: r.row + '행', tm: '', code: 'NO_NAME', text: '나이스 출결 표 ' + r.row + '행의 번호나 이름을 읽지 못함', marks: held(r, d.cols) }, b = face([], r, d.cols, {}).b;
          if (!d.closed) listed.push(line);
          all.push(Object.assign({}, line, { state: 'no', a: '누구인지 모름', b: Array.isArray(b) ? b.map(l => join(l.concat([[' (' + r.row + '행)']]))) : b, say: '나이스의 번호나 이름을 읽지 못함' }));
        });
      if (d.closed) continue;
      listed.sort((a, b) => a.n - b.n); items.sort((a, b) => a.n - b.n);
      // 마감: a day before today, with a class that day, nothing listed, nobody left out, and NEIS saying what TM says.
      // NEIS-ENTER-ALWAYS-01 (owner 2026-12-21 「무조건 입력이 되어야 하는데 … 작업은 안하고 보고만 했음」): what TM has and NEIS
      // does not have yet is always entered, also on a day where another student's line is only reported. Such a day is
      // saved, never closed (open 'listed').
      const past = !!opt.close && !!opt.today && d.date < opt.today && d.cols.length > 0, can = past && !left && !differs && !listed.length;
      const open = !opt.close || can ? '' : !(opt.today && d.date < opt.today) ? 'today' : left ? 'left' : listed.length ? 'listed' : differs ? 'reason' : '';
      if (listed.length) lines.push(...listed);
      if (items.length) enter.push({ date: d.date, sig: d.sig, items, left, close: can, open });
      else if (can && (had || opt.empty)) shut.push({ date: d.date, sig: d.sig, items: [], left: false, close: true, open: '', why: had ? 'done' : 'empty' });
      if (!listed.length && past && !left && differs) loose.push(d.date);
    }
    const no = x => (x.n === '' ? Infinity : Number(x.n));
    all.sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : no(x) === no(y) ? 0 : no(x) - no(y)));
    return { rows: all, lines, enter, shut, done, closed, loose, listedDays: new Set(lines.map(x => x.date)).size, wrong: lines.length };
  }
  const api = { records, check, month, settle, say, src, fit, kept };
  if (typeof window !== 'undefined') window.TMNeisCheck = api; else globalThis.TMNeisCheck = api;
})();
