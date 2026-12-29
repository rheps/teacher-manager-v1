/* 수업 시간표 관리, group 「시험감독」 (step 5): what 「고사 시간표」 (tt-exam-plan.js) and 「감독 배정」 (tt-exam-duty.js) share: the wire to the
   exam module (src/exam), how a date is written, and the popups with something to type or to choose.
   - The pages talk to addresses of their own (/v1/data/school-exam, …/read) through `p.ask`; the timetable's session is not
     touched. Every press is saved at once: there is no [저장] for a page and nothing is approved (examrules-27).
   - Every write carries the `rev` it saw. Writes wait for each other, so quick ticks are saved one after the other.
     409 `stale` (another window changed the exam): the page reads again; what is being typed stays.
   - A write without an answer is held with its request id. Nothing else is sent until [결과 확인], which sends the very same
     request: the server answers it once (C7). It is held for the whole window, so another page of the menu has it too. Presses
     that were already waiting behind it are sent after it, in their order, as they are when every answer comes. When it was refused the
     page or its popup says why.
   - The words are TT.Text.exams; the page object `p` is described in tt-mine.js. */
(function () {
  'use strict';
  const TT = window.TMTT = window.TMTT || {};
  const { useState, useEffect, useRef } = window.preactHooks;
  const X = TT.Text, T = X.exams, C = TT.Core, P = TT.Parts;
  const { html, Btn, Popup, HeadBand } = P;
  const ROUTE = '/v1/data/school-exam';
  const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, '0')).join('');
  const range = n => Array.from({ length: n }, (_, i) => i + 1);
  const flat = s => String(s || '').normalize('NFKC').toLowerCase().replace(/\s/g, '');
  // '12.15 (화)', as the column of a date is headed.
  const WEEK = '일월화수목금토';
  const dot = day => Number(day.slice(5, 7)) + '.' + Number(day.slice(8, 10)) + ' (' + WEEK[C.weekday(day)] + ')';
  const spanOf = r => (r.from ? dot(r.from) + (r.to !== r.from ? ' – ' + dot(r.to) : '') : '');
  const keyOf = (grade, period) => grade + '-' + period;
  // The first and the last date the calendar knows: last, this and next school year.
  const yearOf = day => Number(day.slice(0, 4)) - (day.slice(5, 7) < '03' ? 1 : 0);
  const dayLimits = today => ({ min: yearOf(today) - 1 + '-03-01', max: C.add(yearOf(today) + 2 + '-03-01', -1) });
  // The exam in view stays the same while the window lives, also on the other page.
  let kept = '';
  const keep = id => { kept = id; };
  // The write without an answer, by school and account: { request, late: [{ action, make, id }] }.
  const holds = new Map(), holdOf = scope => { if (!holds.has(scope)) holds.set(scope, { request: null, late: [] }); return holds.get(scope); };

  /* ---------- the wire: one line of writes ---------- */
  function useExams(p) {
    const held = useRef(null); if (!held.current) held.current = holdOf(String(p.v.scope));
    const [S, setS] = useState({ list: null, data: null, busy: true, trouble: held.current.request ? 'lost' : null, refused: '', saving: 0, reads: 0, today: p.v.today });
    const now = useRef(S), alive = useRef(true), line = useRef(Promise.resolve()), turn = useRef(0);
    // A read never hides that an answer is missing.
    const still = trouble => (held.current.request ? 'lost' : trouble);
    const put = change => { now.current = { ...now.current, ...change }; if (alive.current) setS(now.current); };
    const ask = async (action, payload = {}) => { try { return await p.ask(ROUTE + '/read', { action, payload }); } catch (_) { return null; } };

    async function read(id = kept) {
      const me = ++turn.current;
      put({ busy: true });
      const list = await ask('examList');
      if (!alive.current || me !== turn.current) return;
      if (list?.status === 403) { put({ busy: false, trouble: 'denied', list: null, data: null }); return; }
      if (list?.status !== 200) { put({ busy: false, trouble: still('read') }); return; }
      const rows = list.body.rows, today = list.body.today;
      // Without a choice: the exam that is on or comes next, else the newest.
      const one = rows.find(r => r.id === id) || rows.filter(r => r.to >= today).at(-1) || rows[0];
      if (!one) { kept = ''; put({ busy: false, trouble: still(null), list: rows, data: null, today }); return; }
      kept = one.id;
      const reply = await ask('examRead', { id: one.id });
      if (!alive.current || me !== turn.current) return;
      if (reply?.status !== 200) { put({ busy: false, trouble: still('read'), list: rows, today, data: now.current.data?.exam.id === one.id ? now.current.data : null }); return; }
      const had = now.current.data;
      // An answer that was on its way while something was saved is older than what the page has.
      const old = had && had.exam.id === one.id && had.exam.rev > reply.body.exam.rev;
      put({ busy: false, trouble: still(null), list: rows, today, data: old ? had : reply.body, reads: now.current.reads + 1 });
    }

    // One write. `make(exam)` gives the payload when its turn comes, from the exam as it is then; null: nothing to send.
    // → { ok, body } | { error: code | 'lost' }
    async function deliver(request) {
      let reply = null;
      try { reply = await p.ask(ROUTE, request); } catch (_) { reply = null; }
      if (!reply || reply.unknown || !reply.status || reply.status >= 500 || reply.status === 408 || reply.status === 429) { held.current.request = request; put({ trouble: 'lost' }); return { error: 'lost' }; }
      held.current.request = null;
      if (now.current.trouble === 'lost') put({ trouble: null });
      if (reply.status !== 200) return { error: reply.status === 403 ? 'denied' : (reply.body && reply.body.error) || 'failed' };
      return { ok: true, body: reply.body };
    }
    // It belongs to the exam that was shown when it was pressed (`id`), also when another one is shown by the time its turn comes.
    function write(action, make, id = now.current.data?.exam.id) {
      put({ saving: now.current.saving + 1, refused: '' });
      const job = line.current.then(async () => {
        if (held.current.request) { held.current.late.push({ action, make, id }); put({ trouble: 'lost' }); return { error: 'lost' }; }
        let exam = now.current.data?.exam;
        if (action !== 'examMake' && exam?.id !== id) { const other = await ask('examRead', { id }); if (other?.status !== 200) return { error: (other?.body && other.body.error) || 'failed' }; exam = other.body.exam; }
        const payload = make(exam);
        if (!payload) return { ok: true, body: {} };
        const done = await deliver({ action, requestId: newId(), payload: { ...(action === 'examMake' ? {} : { id: exam.id, rev: exam.rev }), ...payload } });
        if (done.ok && done.body.exam && now.current.data?.exam.id === done.body.exam.id) put({ data: { ...now.current.data, exam: done.body.exam } });
        // The page is behind: it reads again before the next write of the line goes.
        if (['stale', 'gone', 'denied'].includes(done.error)) await read();
        return done;
      }).finally(() => put({ saving: now.current.saving - 1 }));
      line.current = job.catch(() => {});
      return job;
    }
    // [결과 확인]: the held request once more, under its own id, then what waited behind it. `refused` is said by the popup that is open (Told).
    async function check() {
      const request = held.current.request;
      if (!request) return { ok: true };
      put({ saving: now.current.saving + 1 });
      const done = await deliver(request);
      put({ saving: now.current.saving - 1 });
      if (done.error === 'lost') return done;
      if (done.ok) kept = done.body.receipt?.id || kept;
      else put({ refused: done.error });
      const late = held.current.late.splice(0);
      await read();
      let bad = done.ok ? null : done;
      while (late.length && !['gone', 'denied'].includes(done.error)) {
        const { action, make, id } = late.shift(), out = await write(action, make, id);
        // Without an answer again: the rest goes on waiting behind it.
        if (out.error === 'lost') { held.current.late.push(...late); return out; }
        bad ||= out.error ? out : null;
      }
      if (bad) put({ refused: bad.error });
      return bad || done;
    }
    const clear = () => { if (now.current.refused) put({ refused: '' }); };
    useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
    // The first read, and again whenever the window has read the timetable again (↻, the focus, another page's command).
    useEffect(() => { if (!held.current.request || !now.current.list) read(); }, [p.v]);
    return { S, read, write, check, clear, lost: S.trouble === 'lost' };
  }

  // What a refusal means here. `taken` depends on what was put in.
  const why = (code, taken) => (code === 'taken' ? taken : T.error[code]) || (code === 'denied' ? X.error.denied : code === 'invalid' ? X.error.invalid : code === 'lost' ? X.band.lost : X.error.failed);

  /* ---------- a popup with something to type ---------- */
  // Closing asks once when something would be lost. [leave, question]
  function useLeave(dirty, close) {
    const [out, setOut] = useState(false);
    return [() => { if (dirty) setOut(true); else close(); },
      out && dirty ? html`<${Popup} key="leave" title=${T.leave} onClose=${() => setOut(false)}
        foot=${html`<${Btn} data-autofocus onClick=${() => setOut(false)}>${T.stay}<//><${Btn} primary onClick=${close}>${X.close}<//>`}><p class="tt-say">${T.leaveGone}</p><//>` : null];
  }
  // The line under the fields: why nothing was saved, or that no answer came. Its place is always there. After [결과 확인] it says why
  // that request was refused.
  function Told({ text, e, settle, taken }) {
    useEffect(() => { e.clear(); }, []);
    const said = text || (e.S.refused ? why(e.S.refused, taken) : '');
    return html`<div class="tt-xp-told" role="status">${e.lost
      ? html`<span class="tt-warnl tt-cut">${X.band.lost}</span><${Btn} disabled=${e.S.saving > 0} onClick=${settle}>${X.band.check}<//>` : said ? html`<span class="tt-warnl tt-cut" title=${said}>${said}</span>` : null}</div>`;
  }
  // [결과 확인] of a page. The popup with what was typed stays when the request was refused; without one a toast says it.
  // `clean(ok)`: what the page held for itself goes; `after(kind, body)`: what follows in place of closing the popup (true).
  function useSettle(e, p, popup, setPopup, clean, after) {
    const open = useRef(null); open.current = popup;
    return async () => {
      const out = await e.check(), was = open.current;
      if (out.error === 'lost') return;
      if (clean) clean(!!out.ok);
      if (!out.ok && was && !['gone', 'denied'].includes(out.error)) return;
      if (!(out.ok && after && after(was && was.kind, out.body || {}))) setPopup(null);
      p.say(out.ok ? X.done.result : why(out.error));
    };
  }

  // A name, a date, or both. send(values) → { ok } | { error }; done() after it was saved.
  function FieldPopup({ e, title, fields, button, send, done, taken, close, settle, today }) {
    const start = Object.fromEntries(fields.map(f => [f.key, f.value || '']));
    const [f, setF] = useState(start), [bad, setBad] = useState(''), [busy, setBusy] = useState(false);
    const [leave, question] = useLeave(!e.lost && fields.some(x => f[x.key] !== start[x.key]), close);
    const ready = fields.every(x => f[x.key].trim()) && fields.some(x => f[x.key] !== start[x.key]);
    const go = async () => {
      if (!ready || busy || e.lost) return;
      setBusy(true); setBad('');
      const out = await send(f);
      setBusy(false);
      if (out.ok) { close(); done(out); } else if (out.error !== 'lost') setBad(why(out.error, taken));
    };
    return html`<${Popup} title=${title} busy=${busy} onClose=${leave} foot=${html`<${Btn} disabled=${busy} onClick=${leave}>${X.close}<//><${Btn} primary disabled=${!ready || busy || e.lost} onClick=${go}>${button}<//>`}>
      ${fields.map((x, i) => html`<label class="tt-field">${x.label}<input class=${'tt-input' + (x.day ? ' tt-date' : '')} type=${x.day ? 'date' : 'text'} maxlength=${x.day ? null : x.max || 40} data-autofocus=${i === 0 ? true : null}
        ...${x.day ? dayLimits(today) : {}} disabled=${e.lost} value=${f[x.key]} onInput=${ev => { setF({ ...f, [x.key]: ev.currentTarget.value }); setBad(''); }} onKeyDown=${ev => { if (ev.key === 'Enter' && !ev.isComposing) go(); }} /></label>`)}
      <${Told} text=${bad} e=${e} settle=${settle} taken=${taken} />
    <//>${question}`;
  }
  // A question before something goes that cannot be brought back on this page.
  function AskPopup({ e, title, lines, send, done, close, settle }) {
    const [busy, setBusy] = useState(false), [bad, setBad] = useState('');
    const go = async () => { setBusy(true); const out = await send(); setBusy(false); if (out.ok) { close(); done(out); } else if (out.error !== 'lost') setBad(why(out.error)); };
    return html`<${Popup} title=${title} busy=${busy} onClose=${close} foot=${html`<${Btn} data-autofocus disabled=${busy} onClick=${close}>${X.close}<//><${Btn} primary disabled=${busy || e.lost || !!bad} onClick=${go}>${T.del}<//>`}>
      ${lines.map(l => html`<p class="tt-say">${l}</p>`)}<${Told} text=${bad} e=${e} settle=${settle} /><//>`;
  }

  /* ---------- lists with [추가] and, for the chosen lines, [삭제] ---------- */
  // cols: [{ label, cls }]; rows: [{ id, cells, label? }] (label: said before the cells, for a line whose first cell is empty). The box keeps its height whatever it holds.
  function PickTable({ label, cols, rows, chosen, setChosen }) {
    const flip = id => setChosen(chosen.includes(id) ? chosen.filter(x => x !== id) : [...chosen, id]);
    return html`<div class="tt-tl tt-xp-list"><table class="wk-table" aria-label=${label}><thead><tr>
        <th class="tt-xp-t"><label class="tt-hit"><input type="checkbox" aria-label=${label} disabled=${!rows.length} checked=${rows.length > 0 && rows.every(r => chosen.includes(r.id))}
          onChange=${ev => setChosen(ev.currentTarget.checked ? rows.map(r => r.id) : [])} /></label></th>${cols.map(c => html`<th class=${c.cls || ''}>${c.label}</th>`)}</tr></thead>
      <tbody>${rows.map(r => html`<tr key=${r.id} class=${chosen.includes(r.id) ? 'sel can' : 'can'} onClick=${ev => { if (ev.target.localName !== 'input') flip(r.id); }}>
        <td class="tt-xp-t"><input type="checkbox" aria-label=${[r.label, ...r.cells].filter(Boolean).join(' ')} checked=${chosen.includes(r.id)} onChange=${() => flip(r.id)} /></td>${r.cells.map(t => html`<td title=${t}>${t}</td>`)}</tr>`)}
        ${rows.length ? null : html`<tr><td colspan=${cols.length + 1} class="tt-sub">${X.none}</td></tr>`}</tbody></table></div>`;
  }
  // The state every list popup shares: what is chosen, one command at a time, its refusal. `field` (a ref): where the focus goes after it.
  function useList(e, p) {
    const [chosen, setChosen] = useState([]), [bad, setBad] = useState(''), [busy, setBusy] = useState(false), next = useRef(null);
    useEffect(() => { if (busy || !next.current) return; const el = next.current.current; next.current = null; if (el) el.focus(); }, [busy]);
    const run = async (action, payload, { taken, ok, field }) => {
      if (busy || e.lost) return false;
      next.current = field || null;
      setBusy(true); setBad('');
      const out = await e.write(action, () => payload);
      setBusy(false);
      if (out.ok) { p.say(also(ok, out.body)); return true; }
      if (out.error !== 'lost') setBad(why(out.error, taken));
      return false;
    };
    return { chosen, setChosen, bad, setBad, busy, run, off: busy || e.lost };
  }

  /* ---------- what a command did to the supervision ---------- */
  // Supervisors that went with their cell (the toast says how many), and those who overlap at the new place (the popup names them).
  const also = (text, body) => [text, body && body.gone ? T.goneToo(body.gone) : ''].filter(Boolean).join(' ');
  const roleOf = role => (role === 1 ? T.main : T.sub);
  const Clash = ({ rows }) => html`<p class="tt-say">${T.clash}</p>${rows.map(c => { const text = [dot(c.day), X.period(c.period), c.place, roleOf(c.role), c.name].join(' ') + ' · ' + T.busy[c.mark]; return html`<p class="tt-sub tt-cut" title=${text}>${text}</p>`; })}`;
  // The band of a page, in the title row of the window: no answer came, or it could not be read (`failed`: in the words of the page).
  // `more`: what the page reads beside the exam, { bad, again }.
  const Band = ({ e, settle, popup, failed, more }) => { const lost = e.lost && !popup, bad = e.S.trouble === 'read', text = lost ? X.band.lost : failed;
    return lost || bad || (more && more.bad && !e.lost) ? html`<${HeadBand}><div class="tt-xp-band" role=${lost ? 'alert' : 'status'}><span class="tt-warnl tt-cut" title=${text}>${text}</span>${lost ? html`<${Btn} disabled=${e.S.saving > 0} onClick=${settle}>${X.band.check}<//>`
      : html`<${Btn} disabled=${e.S.busy} onClick=${() => (bad ? e.read() : more.again())}>${X.band.again}<//>`}</div><//>` : null; };
  // The exam in view: a choice when there are several, else its name and dates.
  const Which = ({ e, open }) => { const { S } = e, exam = S.data && S.data.exam, line = exam && S.list.find(r => r.id === exam.id);
    return S.list.length > 1 ? html`<select class="tt-select tt-xp-pick" aria-label=${T.pick} disabled=${S.saving > 0 || e.lost} value=${exam ? exam.id : ''} onChange=${ev => open(ev.currentTarget.value)}>
        ${S.list.map(r => html`<option value=${r.id}>${r.name + (r.from ? ' (' + C.md(r.from) + (r.to !== r.from ? ' – ' + C.md(r.to) : '') + ')' : '')}</option>`)}</select>`
      : exam ? html`<b class="tt-xp-name tt-cut" title=${exam.name}>${exam.name}</b>${line ? html`<span class="tt-sub tt-cut">${spanOf(line)}</span>` : null}` : null; };

  TT.ExamKit = { useExams, keep, range, flat, dot, spanOf, keyOf, dayLimits, why, useLeave, useSettle, Told, FieldPopup, AskPopup, PickTable, useList, also, roleOf, Clash, Band, Which };
})();
