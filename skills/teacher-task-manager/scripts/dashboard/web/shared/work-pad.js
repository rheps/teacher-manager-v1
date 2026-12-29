/* The signing box of 학교 업무 (step 4: the 서명 item of a 자료집계, 연수 서명, later the parents' page). One file for the PC, the
   tablet and the phone (services/central-chat-sender/public/teacher/shared/).

     window.TMWorkPad.Qr, useOpening   the QR code of [현장 서명] and its life, below
     window.TMWorkPad.Pad({ label, clear, btn, value, disabled, onChange })
       label     what the box is for (its accessible name)
       clear     the word on the button that empties it; btn: the page's own button class
       value     a signature given before (data URL): it is shown until the button is pressed
       onChange  (value | null) after every stroke: the signature as a PNG data URL of 800 x 280, transparent, cropped to
                 what was drawn and put in the middle; null while nothing is there
   One pointer draws at a time (a palm or a second finger is left alone). A tap is a dot. The page never sends an empty
   box: it has the null. The line to sign on is drawn by the page's style sheet (.wkp-box), not into the picture. */
(function () {
  'use strict';
  const { h } = window.preact;
  const { useRef, useState, useEffect, useMemo } = window.preactHooks;
  const html = window.htm.bind(h);
  const W = 800, H = 280, INK = 200;   // fewer drawn dots than this are a slip, not a signature

  // What is drawn on the box, cropped and set in the middle of a fresh picture; null when there is too little.
  function pictureOf(canvas) {
    const data = canvas.getContext('2d').getImageData(0, 0, W, H).data;
    let n = 0, x0 = W, y0 = H, x1 = 0, y1 = 0;
    for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
      if (!data[(y * W + x) * 4 + 3]) continue;
      n += 1;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    if (n <= INK) return null;
    const w = x1 - x0 + 1, high = y1 - y0 + 1, scale = Math.min((W - 40) / w, (H - 40) / high, 1.5), out = document.createElement('canvas');
    out.width = W; out.height = H;
    out.getContext('2d').drawImage(canvas, x0, y0, w, high, (W - w * scale) / 2, (H - high * scale) / 2, w * scale, high * scale);
    return out.toDataURL('image/png');
  }

  function Pad({ label, clear, btn, value, disabled, onChange }) {
    const canvas = useRef(null), pen = useRef(null), [kept, setKept] = useState(value || '');
    const at = e => { const r = canvas.current.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]; };
    const down = e => {
      if (disabled || pen.current || (e.pointerType === 'mouse' && e.button !== 0)) return;
      e.preventDefault();
      const c = canvas.current.getContext('2d'), [x, y] = at(e);
      canvas.current.setPointerCapture(e.pointerId);
      pen.current = { id: e.pointerId, x, y };
      c.strokeStyle = c.fillStyle = getComputedStyle(canvas.current).color;
      c.lineWidth = 6; c.lineCap = c.lineJoin = 'round';
      c.beginPath(); c.arc(x, y, 4, 0, 7); c.fill();
    };
    const move = e => {
      const p = pen.current;
      if (!p || p.id !== e.pointerId) return;
      e.preventDefault();
      const c = canvas.current.getContext('2d');
      for (const step of (e.getCoalescedEvents && e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e])) {
        const [x, y] = at(step);
        c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(x, y); c.stroke();
        p.x = x; p.y = y;
      }
    };
    const up = e => { if (!pen.current || pen.current.id !== e.pointerId) return; pen.current = null; onChange(pictureOf(canvas.current)); };
    const wipe = () => {
      if (canvas.current) canvas.current.getContext('2d').clearRect(0, 0, W, H);
      pen.current = null; setKept(''); onChange(null);
    };
    return html`<div class="wkp">
      ${kept ? html`<img class="wkp-box" src=${kept} alt=${label} />`
        : html`<canvas class="wkp-box" width=${W} height=${H} role="img" aria-label=${label} ref=${canvas} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up}></canvas>`}
      <button type="button" class=${btn || ''} disabled=${disabled} onClick=${wipe}>${clear}</button></div>`;
  }

  /* ---------- 현장 서명 of a 연수 (work/sign.js) ---------- */
  // The QR code of an address (shared/att-core.js qrEncode); off: it does not work now.
  function Qr({ text, off, label }) {
    const mod = useMemo(() => { try { return window.TMAttCore.qrEncode(text); } catch (_) { return null; } }, [text]);
    if (!mod) return null;
    const size = mod.length + 8; let d = '';
    mod.forEach((line, y) => line.forEach((on, x) => { if (on) d += 'M' + (x + 4) + ' ' + (y + 4) + 'h1v1h-1z'; }));
    return html`<svg class=${'wk-qr' + (off ? ' off' : '')} viewBox=${'0 0 ' + size + ' ' + size} role="img" aria-label=${label} shape-rendering="crispEdges"><rect width=${size} height=${size} /><path d=${d} /></svg>`;
  }
  // One opening, from the moment the popup is there until it is gone. io: { send(action, payload), read(action, payload) } -> { status, body }.
  // Answers { state: 'wait' | 'on' | 'cut' | 'over' | 'failed', url, got, of }.
  function useOpening(io, id) {
    const [S, setS] = useState({ state: 'wait', url: '', got: null, of: null });
    useEffect(() => {
      let live = true, opening = '', timers = [], awake = null;
      // A phone whose screen goes dark stops the beats: the screen stays on while the code is shown, where a browser can do that.
      if (navigator.wakeLock) navigator.wakeLock.request('screen').then(w => { if (live) awake = w; else w.release(); }, () => {});
      const put = more => { if (live) setS(s => ({ ...s, ...more })); };
      const beat = async () => {
        const r = await io.send('signBeat', { id, opening });
        if (r && r.status === 200) put({ state: 'on' });
        else if (r && r.status >= 400 && r.status < 500 && r.status !== 401 && r.status !== 429) { timers.forEach(clearInterval); put({ state: 'over' }); } else put({ state: 'cut' });
      };
      const count = async () => { const r = await io.read('reqRead', { id }); if (r && r.status === 200) put({ got: r.body.got, of: r.body.of }); };
      io.send('signOpen', { id }).then(r => {
        const b = r && r.status === 200 && r.body;
        if (!b || !b.url) { put({ state: 'failed' }); return; }
        opening = b.opening;
        if (!live) { io.send('signShut', { id, opening }); return; }
        put({ state: 'on', url: b.url, got: b.got, of: b.of });
        timers = [setInterval(beat, 20000), setInterval(count, 5000)];
      });
      return () => { live = false; timers.forEach(clearInterval); if (awake) awake.release(); if (opening) io.send('signShut', { id, opening }); };
    }, []);
    return S;
  }
  // The nineteen foods NEIS numbers behind a dish (식단 of the PC, the tablet and the phone).
  window.TMWorkFoods = ['난류', '우유', '메밀', '땅콩', '대두', '밀', '고등어', '게', '새우', '돼지고기', '복숭아', '토마토', '아황산류', '호두', '닭고기', '쇠고기', '오징어', '조개류', '잣'];
  window.TMWorkPad = { Pad, Qr, useOpening, WIDTH: W, HEIGHT: H };
})();
