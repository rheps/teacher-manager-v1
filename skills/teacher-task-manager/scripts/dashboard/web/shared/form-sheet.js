/* A form with the answers on it (step 4, part 6): drawn in the browser, on the PC, the tablet, the phone and in the 학생·학부모 앱
   (services/central-chat-sender/public/…/form-sheet.js is a copy). Plain functions, no page of its own.

     TMFormSheet.bytes(base64) / base64(bytes)
     TMFormSheet.picture(base64)                 a drawable picture (ImageBitmap) of a PNG or a JPEG
     TMFormSheet.draw(ctx, scale, { form, items, page, person, row })
         the answers of one person on one page; the page's own picture is drawn by the caller. person: { values, pics, me }
           values   { item: answer }: text, long, date 'yyyy-mm-dd', tick, pick, agree (true | false), sign and photo (true | {…})
           pics     { item: picture }: signatures and photos
           me       { grade, group, number, name }: 학년 · 반 · 번호 and 학생 이름 of a parent's form
         row        the row of a list ('list' items) this person has
     TMFormSheet.finish(form, backs, items, people)   the filled forms: [{ name, data: Uint8Array of a PDF }], one a person; a form
         that is only a list gives one for everybody, with as many copies of the pages as the people need
     TMFormSheet.pdf(pages)                      a PDF of pictures: [{ jpeg, px, py, w, h }], w and h in points
   form: { pages: [{ w, h }], marks: { item: { page, boxes, how, short } } } (src/work/forms.js). */
(function () {
  'use strict';
  var FONT = '"Pretendard Variable", Pretendard, -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif', DPI = 150 / 72;

  function bytes(base64) { var s = atob(base64), out = new Uint8Array(s.length); for (var i = 0; i < s.length; i += 1) out[i] = s.charCodeAt(i); return out; }
  function base64(data) { var s = ''; for (var i = 0; i < data.length; i += 32768) s += String.fromCharCode.apply(null, data.subarray(i, i + 32768)); return btoa(s); }
  function picture(text) { var b = bytes(text); return createImageBitmap(new Blob([b], { type: b[0] === 0xFF ? 'image/jpeg' : 'image/png' })); }
  function ink() { var s = getComputedStyle(document.documentElement); return s.getPropertyValue('--tm-ink').trim() || s.getPropertyValue('--ink').trim() || 'black'; }

  function wrap(ctx, text, width) {
    var out = [];
    text.split('\n').forEach(function (para) {
      var line = '';
      Array.from(para).forEach(function (c) {
        if (line && ctx.measureText(line + c).width > width) {
          var cut = c === ' ' ? -1 : line.lastIndexOf(' ');
          if (cut > 0) { out.push(line.slice(0, cut)); line = line.slice(cut + 1) + c; } else { out.push(line); line = c === ' ' ? '' : c; }
        } else line += c;
      });
      out.push(line);
    });
    return out;
  }
  // A line of text in the middle of its place, smaller when the place is small; more lines when the place is high.
  function write(ctx, text, b, center) {
    text = String(text);
    if (!text) return;
    var w = b[2] - b[0], h = b[3] - b[1], size = Math.min(11, Math.max(6, h * 0.66)), set = function (n) { ctx.font = '500 ' + n + 'px ' + FONT; }, i;
    set(size);
    ctx.textBaseline = 'middle'; ctx.textAlign = center ? 'center' : 'left';
    var pad = center ? 0 : 2, room = w - pad * 2;
    if (text.indexOf('\n') < 0 && (ctx.measureText(text).width <= room || h < 24)) {
      while (size > 4 && ctx.measureText(text).width > room) { size -= 0.25; set(size); }
      ctx.fillText(text, center ? (b[0] + b[2]) / 2 : b[0] + pad, (b[1] + b[3]) / 2);
      return;
    }
    size = Math.min(10, size); set(size);
    var lines = wrap(ctx, text, room);
    while (size > 4 && lines.length * size * 1.35 > h) { size -= 0.25; set(size); lines = wrap(ctx, text, room); }
    var y = h > 60 ? b[1] + 3 + size * 0.675 : (b[1] + b[3]) / 2 - (lines.length - 1) * size * 0.675;
    ctx.textAlign = 'left';
    for (i = 0; i < lines.length; i += 1) ctx.fillText(lines[i], b[0] + 2, y + i * size * 1.35);
  }
  function tick(ctx, b) {
    var w = b[2] - b[0], h = b[3] - b[1], s = Math.min(Math.max(Math.min(w, h), 8), 14), x = (b[0] + b[2]) / 2 - s / 2, y = (b[1] + b[3]) / 2 - s / 2;
    ctx.lineWidth = Math.max(1.1, s / 8); ctx.lineCap = ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(x + s * 0.1, y + s * 0.5); ctx.lineTo(x + s * 0.4, y + s * 0.82); ctx.lineTo(x + s * 0.95, y + s * 0.08); ctx.stroke();
  }
  function ring(ctx, b) { ctx.lineWidth = 1.3; ctx.beginPath(); ctx.ellipse((b[0] + b[2]) / 2, (b[1] + b[3]) / 2, (b[2] - b[0]) / 2 + 1.5, (b[3] - b[1]) / 2 + 1, 0, 0, 7); ctx.stroke(); }
  function place(ctx, pic, b, grow) {
    var w = b[2] - b[0], h = b[3] - b[1], k = Math.min(w * (grow || 1) / pic.width, h * (grow || 1) / pic.height), pw = pic.width * k, ph = pic.height * k;
    ctx.drawImage(pic, (b[0] + b[2]) / 2 - pw / 2, (b[1] + b[3]) / 2 - ph / 2, pw, ph);
  }
  // The words in the places of a date or of 학년 · 반 · 번호: three, two or one place.
  function parts(all, n, one) { return n === 1 ? [one] : all.slice(all.length - Math.min(n, all.length)); }
  function draw(ctx, scale, what) {
    var form = what.form, person = what.person, values = person.values || {}, pics = person.pics || {}, me = person.me;
    ctx.save(); ctx.scale(scale, scale);
    ctx.fillStyle = ctx.strokeStyle = ink();
    what.items.forEach(function (item) {
      var mark = form.marks[item.id], v = values[item.id], boxes, words;
      if (!mark || mark.page !== what.page) return;
      boxes = mark.how === 'list' ? mark.boxes.slice(what.row || 0, (what.row || 0) + 1) : mark.boxes;
      if (!boxes.length) return;
      if (item.type === 'stNo') { if (me) { words = parts([me.grade, me.group, me.number], boxes.length, me.grade + '-' + me.group + ' ' + me.number + '번'); words.forEach(function (t, i) { write(ctx, t, boxes[i], true); }); } return; }
      if (item.type === 'stName') { if (me) write(ctx, me.name, boxes[0], true); return; }
      if (item.type === 'agree') { if (v === true || v === false) { var at = boxes[v ? 0 : 1]; if (at) (mark.how === 'ring' ? ring : tick)(ctx, at); } return; }
      if (item.type === 'pick') { var n = item.options.indexOf(v); if (n < 0) return; if (boxes.length === 1 && item.options.length > 1) write(ctx, v, boxes[0], true); else if (boxes[n]) (mark.how === 'ring' ? ring : tick)(ctx, boxes[n]); return; }
      if (item.type === 'tick') { if (v === true) tick(ctx, boxes[0]); return; }
      if (item.type === 'sign') { if (pics[item.id]) place(ctx, pics[item.id], boxes[0], 1.9); return; }
      if (item.type === 'photo') { if (pics[item.id]) place(ctx, pics[item.id], boxes[0]); return; }
      if (v === undefined || v === null || v === '') return;
      if (item.type === 'date') {
        var d = String(v).split('-');
        words = parts([mark.short ? d[0].slice(2) : d[0], String(Number(d[1])), String(Number(d[2]))], boxes.length, d[0] + '. ' + Number(d[1]) + '. ' + Number(d[2]) + '.');
        words.forEach(function (t, i) { write(ctx, t, boxes[i], true); });
        return;
      }
      write(ctx, v, boxes[0], boxes[0][2] - boxes[0][0] < 60);
    });
    ctx.restore();
  }

  function pdf(pages) {
    var enc = new TextEncoder(), out = [], size = 0, at = [], put = function (x) { var b = typeof x === 'string' ? enc.encode(x) : x; out.push(b); size += b.length; };
    var object = function (n, head, data) { at[n] = size; put(n + ' 0 obj\n' + head); if (data) { put('\nstream\n'); put(data); put('\nendstream'); } put('\nendobj\n'); };
    put('%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n');
    object(1, '<< /Type /Catalog /Pages 2 0 R >>');
    object(2, '<< /Type /Pages /Count ' + pages.length + ' /Kids [' + pages.map(function (_, i) { return (3 + i * 3) + ' 0 R'; }).join(' ') + '] >>');
    pages.forEach(function (p, i) {
      var n = 3 + i * 3, say = enc.encode('q ' + p.w.toFixed(2) + ' 0 0 ' + p.h.toFixed(2) + ' 0 0 cm /P Do Q');
      object(n, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + p.w.toFixed(2) + ' ' + p.h.toFixed(2) + '] /Resources << /XObject << /P ' + (n + 2) + ' 0 R >> >> /Contents ' + (n + 1) + ' 0 R >>');
      object(n + 1, '<< /Length ' + say.length + ' >>', say);
      object(n + 2, '<< /Type /XObject /Subtype /Image /Width ' + p.px + ' /Height ' + p.py + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + p.jpeg.length + ' >>', p.jpeg);
    });
    var start = size, last = 3 + pages.length * 3, i, all;
    put('xref\n0 ' + last + '\n0000000000 65535 f \n');
    for (i = 1; i < last; i += 1) put(String(at[i]).padStart(10, '0') + ' 00000 n \n');
    put('trailer\n<< /Size ' + last + ' /Root 1 0 R >>\nstartxref\n' + start + '\n%%EOF\n');
    all = new Uint8Array(size); size = 0;
    out.forEach(function (b) { all.set(b, size); size += b.length; });
    return all;
  }
  async function sheet(form, backs, items, page, people) {
    var p = form.pages[page], c = document.createElement('canvas'), ctx = c.getContext('2d');
    c.width = Math.round(p.w * DPI); c.height = Math.round(p.h * DPI);
    ctx.fillStyle = 'white'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(backs[page], 0, 0, c.width, c.height);
    people.forEach(function (person, row) { draw(ctx, DPI, { form: form, items: items, page: page, person: person, row: row }); });
    var blob = await new Promise(function (done) { c.toBlob(done, 'image/jpeg', 0.85); });
    return { jpeg: new Uint8Array(await blob.arrayBuffer()), px: c.width, py: c.height, w: p.w, h: p.h };
  }
  // The rows of a list form, or 0 for a form a person.
  function rowsOf(form, items) {
    var marks = items.map(function (i) { return form.marks[i.id]; }).filter(Boolean);
    return marks.length && marks.every(function (m) { return m.how === 'list'; }) ? Math.min.apply(null, marks.map(function (m) { return m.boxes.length; })) : 0;
  }
  async function finish(form, backs, items, people) {
    var rows = rowsOf(form, items), out = [], i, n, pages;
    if (rows) {
      pages = [];
      for (i = 0; i < people.length; i += rows) for (n = 0; n < form.pages.length; n += 1) pages.push(await sheet(form, backs, items, n, people.slice(i, i + rows)));
      return [{ name: '', data: pdf(pages) }];
    }
    for (i = 0; i < people.length; i += 1) {
      pages = [];
      for (n = 0; n < form.pages.length; n += 1) pages.push(await sheet(form, backs, items, n, [people[i]]));
      out.push({ name: people[i].name, data: pdf(pages), pages: pages });
    }
    return out;
  }
  window.TMFormSheet = { bytes: bytes, base64: base64, picture: picture, draw: draw, finish: finish, pdf: pdf, rowsOf: rowsOf };
})();
