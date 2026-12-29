/* 학교 업무 › 식단 (work.js page 'meals'; duty-25, duty-26): the school meals of 이번 주 and 다음 주 from NEIS, for every teacher.
   Monday to Friday side by side, today marked; a dish a line; a dish with a food ticked in 「내 알레르기」 is red.

   Server: POST /v1/data/school-work/read { action: 'mealRead', payload: { monday } } (src/work/meals.js). `days` null: nothing
   could be read, which is not 「급식 없음」 (C6). The ticks are kept on this device only: bridge allergy_state / allergy_set (a file of
   the account folder on the PC, an account key of this browser on a tablet). They are in no request to the server and in no log. */
(function () {
  'use strict';
  const { useState, useEffect, useRef } = window.preactHooks;
  const P = window.TMTT.Parts, C = window.TMTT.Core;
  const { html, Btn, Popup } = P;
  const { T: WT, ask, useRead, useFrame } = window.TMWork;
  const T = { title: '식단', now: '이번 주', next: '다음 주', none: '급식 없음', failed: '식단을 받아 오지 못했어요', source: when => '나이스 · ' + when, allergy: '내 알레르기', close: '닫기',
    allergyFailed: '저장한 알레르기를 읽지 못했어요.', allergyKeep: '알레르기를 저장하지 못했어요.' };
  const FOODS = window.TMWorkFoods;   // shared/work-pad.js
  // 「이번 주」 of a Saturday or a Sunday is the coming week, as in 수업 시간표 관리.
  const thisMonday = () => { const day = C.dayOf(new Date().toISOString()), w = C.weekday(day); return w === 0 ? C.add(day, 1) : w === 6 ? C.add(day, 2) : C.monday(day); };

  function MealsPage(p) {
    const { opts, say } = p, first = thisMonday();
    const [week, setWeek] = useState(first), want = useRef(first);
    const [mine, setMine] = useState(null);           // the ticked numbers; null: not read yet, false: could not be read
    const [pop, setPop] = useState(false);
    // A press on the other week while a read runs: the newest week is what is asked for in the end.
    const R = useRead(async () => {
      for (;;) { const monday = want.current, reply = await ask(opts, 'mealRead', { monday }); if (monday === want.current) return reply; }
    }, body => typeof body.monday === 'string' && (body.days === null || Array.isArray(body.days)));
    useFrame(p, { busy: R.busy, readAt: R.readAt, reload: R.read });
    // What is ticked is known only after it was read: until then nothing can be ticked, so an unread list is never written over.
    const known = Array.isArray(mine), live = useRef(true);
    const readMine = () => { setMine(null); Promise.resolve(opts.bridge('allergy_state')).then(r => { if (live.current) setMine(r && Array.isArray(r.foods) ? r.foods : false); }, () => { if (live.current) setMine(false); }); };
    useEffect(() => { readMine(); return () => { live.current = false; }; }, []);
    const go = monday => { if (monday === want.current) return; want.current = monday; setWeek(monday); R.read(); };
    const flip = async n => {
      if (!known) return;
      const next = mine.includes(n) ? mine.filter(x => x !== n) : [...mine, n].sort((a, b) => a - b);
      setMine(next);
      let kept = null;
      try { kept = await opts.bridge('allergy_set', next); } catch (_) { kept = null; }
      if (!kept || !kept.saved) { setMine(mine); say(T.allergyKeep); }
    };
    const data = R.data && R.data.monday === week ? R.data : null, days = data && data.days;
    const failed = (data && !data.days) || (!data && !R.busy && R.trouble);
    const dish = (d, i) => { const hit = (mine || []).filter(n => d.foods.includes(n)); return html`<li key=${i} class=${hit.length ? 'hit' : ''} title=${d.name + (hit.length ? ' · ' + hit.map(n => FOODS[n - 1]).join(', ') : '')}>${d.name}</li>`; };
    return html`<section class="tt-card wk-card wk-meals">
      <div class="wk-bar"><b class="wk-total">${C.md(week) + ' – ' + C.md(C.add(week, 4))}</b>
        <${Btn} disabled=${week === first} onClick=${() => go(first)}>${T.now}<//><${Btn} disabled=${week !== first} onClick=${() => go(C.add(first, 7))}>${T.next}<//>
        ${mine === false ? html`<span class="wk-note" role="status">${T.allergyFailed}</span>` : null}
        <span class="tt-sp"></span><span class="tt-sub wk-cut">${data && data.readAt ? T.source(C.stamp(data.readAt)) : ''}</span>
        <${Btn} onClick=${() => setPop(true)}>${T.allergy}<//></div>
      ${failed ? html`<div class="wk-week wk-week-none"><p role="status">${T.failed}</p></div>`
        : html`<div class="wk-week">${[0, 1, 2, 3, 4].map(n => C.add(week, n)).map(day => {
          const d = days && days.find(x => x.day === day), today = data && data.today === day;
          return html`<div key=${day} class=${'wk-mday' + (today ? ' today' : '')} aria-current=${today ? 'date' : null}><h4>${C.mdw(day)}</h4>
            ${!d ? null : d.meals.length ? d.meals.map((m, i) => html`<div class="wk-meal" key=${i}>${d.meals.length > 1 ? html`<h5>${m.name}</h5>` : null}<ul>${m.dishes.map(dish)}</ul>${m.kcal ? html`<small>${m.kcal}</small>` : null}</div>`)
              : html`<p class=${'tt-sub wk-cut' + (d.off ? ' wk-off' : '')} title=${d.off || null}>${d.off || T.none}</p>`}</div>`; })}</div>`}
      ${pop ? html`<${Popup} title=${T.allergy} onClose=${() => setPop(false)} foot=${html`<span class="wk-left">${mine === false ? html`<span class="wk-note" role="status">${T.allergyFailed}</span><${Btn} onClick=${readMine}>${WT.again}<//>` : null}</span><${Btn} primary data-autofocus onClick=${() => setPop(false)}>${T.close}<//>`}>
        <div class="wk-foods">${FOODS.map((name, i) => html`<label class="wk-tick" key=${i}><input type="checkbox" disabled=${!known} checked=${known && mine.includes(i + 1)} onChange=${() => flip(i + 1)} /><span>${name}</span></label>`)}</div><//>` : null}
    </section>`;
  }
  // Every registered teacher has the row: 'requests' is what the server's list always holds.
  window.TMWork.page('meals', { title: T.title, icon: 'table', show: work => work.includes('requests'), component: MealsPage });
})();
