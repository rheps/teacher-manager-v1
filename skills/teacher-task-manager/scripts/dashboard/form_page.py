"""Words and lines of the pages of a form, read from its PDF with pypdf (step 4, part 6; collection-04).

The marking page (web/shared/form-snap.js) decides from them where a blank is. The answer is the one of the trial's reader
(docs/design/merged-parts/form-marks/geom.py), which used a library that this app may not carry:

  {"w", "h", "m": [x0, y0, x1, y1], "words": [[text, x0, y0, x1, y1, colour]], "V": [[x, y0, y1]], "H": [[y, x0, x1]]}

in points, the origin at the top left; m is the part of the page with something on it. ``fills`` gives the coloured fields of a
page instead (form_excel.py finds the cells of a sheet by them).
"""
import re

from pypdf import PdfReader
from pypdf.generic import ContentStream

MAX_PAGES = 10
_TICK = "□☐▢◻❑❏"
_ONE = (1.0, 0.0, 0.0, 1.0, 0.0, 0.0)


def _mul(a, b):
    """a, then b"""
    return (a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3],
            a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5])


def _at(m, x, y):
    return m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]


def _rgb(values):
    """0 to 1 a part: grey, RGB or CMYK; None for a pattern or a colour space that is not known"""
    try:
        v = [min(1.0, max(0.0, float(x))) for x in values]
    except (TypeError, ValueError):
        return None
    if len(v) == 1:
        return (v[0],) * 3
    if len(v) == 3:
        return tuple(v)
    if len(v) == 4:
        return tuple((1 - c) * (1 - v[3]) for c in v[:3])
    return None


def _white(colour):
    return colour is not None and min(colour) > .93


class _Font:
    """code -> (text, width in thousandths) of one font of the page"""

    def __init__(self, resource):
        from pypdf._cmap import get_encoding
        self.wide = resource.get("/Subtype") == "/Type0"
        encoding, self.map = get_encoding(resource)
        self.codes = encoding if isinstance(encoding, dict) else {}
        self.codec = encoding if isinstance(encoding, str) else None
        self.identity = str(resource.get("/Encoding", "")).startswith("/Identity")
        self.widths, self.default = {}, 1000.0 if self.wide else 500.0
        inner = resource["/DescendantFonts"].get_object()[0].get_object() if self.wide else resource
        about = inner.get("/FontDescriptor")
        about = about.get_object() if about is not None else {}
        if self.wide:
            self.default = float(inner.get("/DW", 1000))
            row = [x.get_object() for x in inner.get("/W", [])] if "/W" in inner else []
            i = 0
            while i < len(row) - 1:
                first, second = int(row[i]), row[i + 1]
                if isinstance(second, list):
                    for k, width in enumerate(second[:65536]):
                        self.widths[first + k] = float(width)
                    i += 2
                else:
                    for code in range(first, min(int(second), first + 65535) + 1):
                        self.widths[code] = float(row[i + 2])
                    i += 3
        else:
            start = int(inner.get("/FirstChar", 0))
            for k, width in enumerate(inner["/Widths"].get_object() if "/Widths" in inner else []):
                self.widths[start + k] = float(width.get_object())
            self.default = float(about.get("/MissingWidth", 0) or 500)
        up, down = float(about.get("/Ascent", 0) or 0), float(about.get("/Descent", 0) or 0)
        if not 500 <= up <= 1300 or not -500 <= down <= 0 or up - down < 800:
            up, down = 880.0, -120.0
        self.up, self.down = up / 1000, down / 1000
        matrix = resource.get("/FontMatrix")
        self.scale = float(matrix[0]) if resource.get("/Subtype") == "/Type3" and matrix else .001

    def read(self, raw):
        """[(text, width of the character at size 1, whether it is a single-byte space)]"""
        out, step = [], 2 if self.wide else 1
        for i in range(0, len(raw) - step + 1, step):
            code = int.from_bytes(raw[i:i + step], "big")
            text = self.map.get(chr(code)) if code < 0xD800 or code > 0xDFFF else None
            if text is None and self.codes:
                text = self.codes.get(code, "")
            if text is None and self.codec and not self.identity:
                text = raw[i:i + step].decode(self.codec, "ignore")
            out.append((text or "", self.widths.get(code, self.default) * self.scale, step == 1 and code == 32))
        return out


class _Page:
    """what stands on one page: letters [(letter, x0, y0, x1, y1, colour)] and shapes, both in points from the top left"""

    def __init__(self, page, reader):
        box = page.cropbox
        x0, y0, x1, y1 = float(box.left), float(box.bottom), float(box.right), float(box.top)
        turn = int(page.get("/Rotate", 0) or 0) % 360
        self.w, self.h = (y1 - y0, x1 - x0) if turn in (90, 270) else (x1 - x0, y1 - y0)
        self.base = {0: (1, 0, 0, -1, -x0, y1), 90: (0, 1, 1, 0, -y0, -x0), 180: (-1, 0, 0, 1, x1, -y0), 270: (0, -1, -1, 0, y1, x1)}.get(turn, (1, 0, 0, -1, -x0, y1))
        self.letters, self.shapes, self.fonts, self.reader = [], [], {}, reader
        content = page.get_contents()
        if content is not None:
            self._run(ContentStream(content, reader), page.get("/Resources"), self.base, 0)

    def _font(self, resources, name):
        try:
            font = resources.get_object()["/Font"].get_object()[name]
            key = getattr(font, "idnum", None) or id(font)
            if key not in self.fonts:
                self.fonts[key] = _Font(font.get_object())
            return self.fonts[key]
        except Exception:                                     # a font that cannot be read gives no words, the lines stay
            return None

    def _run(self, stream, resources, matrix, depth):
        state = {"m": matrix, "fill": (0.0,) * 3, "stroke": (0.0,) * 3, "font": None, "size": 0.0, "tc": 0.0, "tw": 0.0, "tz": 1.0, "tl": 0.0, "rise": 0.0, "mode": 0,
                 "clip": None}
        stack, path, now, cut = [], [], None, False
        line = word = _ONE
        for operands, op in stream.operations:
            op = op.decode("latin-1") if isinstance(op, bytes) else op
            try:
                if op == "q":
                    stack.append(dict(state))
                elif op == "Q":
                    if stack:
                        state = stack.pop()
                elif op == "cm":
                    state["m"] = _mul(tuple(map(float, operands)), state["m"])
                elif op in ("g", "rg", "k", "sc", "scn"):
                    state["fill"] = _rgb(operands)
                elif op in ("G", "RG", "K", "SC", "SCN"):
                    state["stroke"] = _rgb(operands)
                elif op == "cs":
                    state["fill"] = (0.0,) * 3
                elif op == "CS":
                    state["stroke"] = (0.0,) * 3
                elif op == "m":
                    now = [_at(state["m"], float(operands[0]), float(operands[1]))]
                    path.append([now, False])
                elif op == "l" and now is not None:
                    now.append(_at(state["m"], float(operands[0]), float(operands[1])))
                elif op in ("c", "v", "y") and now is not None:
                    path[-1][1] = "curve"
                    now.append(_at(state["m"], float(operands[-2]), float(operands[-1])))
                elif op == "h" and now:
                    path[-1][1] = path[-1][1] or True
                elif op == "re":
                    x, y, w, h = map(float, operands)
                    path.append([[_at(state["m"], *p) for p in ((x, y), (x + w, y), (x + w, y + h), (x, y + h))], True])
                    now = path[-1][0]
                elif op in ("W", "W*"):
                    cut = True
                elif op in ("S", "s", "f", "F", "f*", "B", "B*", "b", "b*", "n"):
                    if op != "n":
                        fill = state["fill"] if op in ("f", "F", "f*", "B", "B*", "b", "b*") else None
                        stroke = state["stroke"] if op in ("S", "s", "B", "B*", "b", "b*") else None
                        for points, closed in path:
                            self.shapes.append((points, closed or op in ("s", "b", "b*"), fill, stroke))
                    if cut and path:                          # what is written outside the clipped area is not on the page
                        xs, ys = [q[0] for p in path for q in p[0]], [q[1] for p in path for q in p[0]]
                        new, old = (min(xs), min(ys), max(xs), max(ys)), state["clip"]
                        state["clip"] = new if old is None else (max(old[0], new[0]), max(old[1], new[1]), min(old[2], new[2]), min(old[3], new[3]))
                    path, now, cut = [], None, False
                elif op == "BT":
                    line = word = _ONE
                elif op == "Tf":
                    state["font"], state["size"] = self._font(resources, operands[0]), float(operands[1])
                elif op == "Tc":
                    state["tc"] = float(operands[0])
                elif op == "Tw":
                    state["tw"] = float(operands[0])
                elif op == "Tz":
                    state["tz"] = float(operands[0]) / 100
                elif op == "TL":
                    state["tl"] = float(operands[0])
                elif op == "Ts":
                    state["rise"] = float(operands[0])
                elif op == "Tr":
                    state["mode"] = int(operands[0])
                elif op in ("Td", "TD"):
                    if op == "TD":
                        state["tl"] = -float(operands[1])
                    line = word = _mul((1, 0, 0, 1, float(operands[0]), float(operands[1])), line)
                elif op == "Tm":
                    line = word = tuple(map(float, operands))
                elif op == "T*":
                    line = word = _mul((1, 0, 0, 1, 0, -state["tl"]), line)
                elif op in ("Tj", "'", '"', "TJ"):
                    if op in ("'", '"'):
                        if op == '"':
                            state["tw"], state["tc"] = float(operands[0]), float(operands[1])
                        line = word = _mul((1, 0, 0, 1, 0, -state["tl"]), line)
                    for part in operands[0] if op == "TJ" else [operands[-1]]:
                        if isinstance(part, (int, float)):
                            word = _mul((1, 0, 0, 1, -float(part) / 1000 * state["size"] * state["tz"], 0), word)
                        else:
                            word = self._text(state, word, getattr(part, "original_bytes", part))
                elif op == "Do" and depth < 6:
                    thing = resources.get_object()["/XObject"].get_object()[operands[0]].get_object()
                    if thing.get("/Subtype") == "/Form":
                        inner = _mul(tuple(map(float, thing.get("/Matrix", _ONE))), state["m"])
                        self._run(ContentStream(thing, self.reader), thing.get("/Resources", resources), inner, depth + 1)
            except (KeyError, IndexError, TypeError, ValueError, AttributeError):
                continue                                      # one operator that cannot be read; the rest of the page stays

    def _text(self, state, word, raw):
        font, size = state["font"], state["size"]
        if font is None or not isinstance(raw, (bytes, bytearray)):
            return word
        for text, width, space in font.read(raw):
            ahead = (width * size + state["tc"] + (state["tw"] if space else 0)) * state["tz"]
            if text and state["mode"] != 3:
                m = _mul((size * state["tz"], 0, 0, size, 0, state["rise"]), _mul(word, state["m"]))
                if abs(m[1]) <= abs(m[0]):                    # words that stand on their side are left out
                    corners = [_at(m, x, y) for x in (0, width) for y in (font.down, font.up)]
                    xs, ys = [c[0] for c in corners], [c[1] for c in corners]
                    cx, cy, clip = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2, state["clip"]
                    if clip is None or clip[0] - 1 <= cx <= clip[2] + 1 and clip[1] - 1 <= cy <= clip[3] + 1:
                        self.letters.append((text, min(xs), min(ys), max(xs), max(ys), state["fill"]))
            word = _mul((1, 0, 0, 1, ahead, 0), word)
        return word


def _number(colour):
    return 0 if colour is None else sum(round(v * 255) << s for v, s in zip(colour, (16, 8, 0)))


def _words(letters):
    """Letters that follow one another closely on one line in one colour are a word. A space ends it, and a tick box is a word
    of its own."""
    words, last = [], None
    for text, x0, y0, x1, y1, colour in letters:
        if not text.strip():
            last = None
            continue
        colour = _number(colour)
        if (last and abs(last[2] - y0) < .5 * (y1 - y0) and last[1] - 1 <= x0 and x0 - last[3] <= .6 * (y1 - y0) and last[5] == colour
                and text[0] not in _TICK and not (len(last[0]) == 1 and last[0] in _TICK)):
            last[0] += text
            last[2], last[3], last[4] = min(last[2], y0), max(last[3], x1), max(last[4], y1)
        else:
            last = [text, x0, y0, x1, y1, colour]
            words.append(last)
    return words


def _lines(shapes):
    upright, level = [], []

    def v(x, a, b):
        upright.append((x, min(a, b), max(a, b)))

    def h(y, a, b):
        level.append((y, min(a, b), max(a, b)))

    for points, closed, fill, stroke in shapes:
        drawn, filled = stroke is not None and not _white(stroke), fill is not None and not _white(fill)
        if not drawn and not filled or not points:
            continue
        xs, ys = [p[0] for p in points], [p[1] for p in points]
        x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
        box = closed is True and len(points) in (4, 5) and all((abs(x - x0) < .3 or abs(x - x1) < .3) and (abs(y - y0) < .3 or abs(y - y1) < .3) for x, y in points)
        if box or filled and closed != "curve" and (x1 - x0 < 2.6 or y1 - y0 < 2.6):
            w, t = x1 - x0, y1 - y0
            if w < 2.6 and t < 2.6:
                h((y0 + y1) / 2, x0, x1)
                v((x0 + x1) / 2, y0, y1)
            elif w < 2.6:
                v((x0 + x1) / 2, y0, y1)
            elif t < 2.6:
                h((y0 + y1) / 2, x0, x1)
            else:
                v(x0, y0, y1)
                v(x1, y0, y1)
                h(y0, x0, x1)
                h(y1, x0, x1)
            continue
        if not drawn or closed == "curve":
            continue
        for (ax, ay), (bx, by) in zip(points, points[1:] + (points[:1] if closed else [])):
            dx, dy = abs(ax - bx), abs(ay - by)
            if dx < .7 and dy < .7:                           # one dot of a dotted line
                v((ax + bx) / 2, min(ay, by) - .3, max(ay, by) + .3)
                h((ay + by) / 2, min(ax, bx) - .3, max(ax, bx) + .3)
            elif dx < .7:
                v((ax + bx) / 2, ay, by)
            elif dy < .7:
                h((ay + by) / 2, ax, bx)
    return _merge(upright), _merge(level)


def _merge(lines):
    """pieces of one line become the line; what is shorter than 5 points is none"""
    rows = []
    for at, a, b in sorted(lines):
        for q in reversed(rows[-60:]):
            if abs(q[0] - at) < 1.3 and a <= q[2] + 3 and b >= q[1] - 3:
                q[1], q[2] = min(q[1], a), max(q[2], b)
                break
        else:
            rows.append([at, a, b])
    changed = True
    while changed:
        changed, out = False, []
        for q in sorted(rows, key=lambda s: (round(s[0]), s[1])):
            for r in out[-40:]:
                if abs(q[0] - r[0]) < 1.3 and q[1] <= r[2] + 3 and q[2] >= r[1] - 3:
                    r[1], r[2] = min(r[1], q[1]), max(r[2], q[2])
                    changed = True
                    break
            else:
                out.append(q)
        rows = out
    return [[round(x, 1) for x in q] for q in rows if q[2] - q[1] > 5]


def geometry(page):
    words = _words(page.letters)
    upright, level = _lines(page.shapes)
    xs = [w[i] for w in words for i in (1, 3)] + [v[0] for v in upright] + [c for q in level for c in q[1:]]
    ys = [w[i] for w in words for i in (2, 4)] + [q[0] for q in level] + [c for v in upright for c in v[1:]]
    around = [max(0, min(xs) - 2), max(0, min(ys) - 2), min(page.w, max(xs) + 2), min(page.h, max(ys) + 2)] if xs else [0, 0, page.w, page.h]
    return {"w": round(page.w, 1), "h": round(page.h, 1), "m": [round(v, 1) for v in around],
            "words": [[w[0], *(round(v, 1) for v in w[1:5]), w[5]] for w in words], "V": upright, "H": level}


def read(path):
    """The geometry of every page of a PDF (MAX_PAGES at most; ValueError for more or for one with a password)."""
    reader = PdfReader(str(path))
    if reader.is_encrypted and not reader.decrypt(""):
        raise ValueError("locked")
    if not 1 <= len(reader.pages) <= MAX_PAGES:
        raise ValueError("pages")
    return [geometry(_Page(p, reader)) for p in reader.pages]


def fills(path):
    """For each page {"r,g,b": [x0, y0, x1, y1]}: the area each fill colour covers."""
    reader, out = PdfReader(str(path)), []
    for p in reader.pages:
        areas = {}
        for points, _closed, fill, _stroke in _Page(p, reader).shapes:
            if fill is None or not points:
                continue
            key = ",".join(str(round(v * 255)) for v in fill)
            xs, ys = [q[0] for q in points], [q[1] for q in points]
            old = areas.get(key)
            new = [min(xs), min(ys), max(xs), max(ys)]
            areas[key] = [min(old[0], new[0]), min(old[1], new[1]), max(old[2], new[2]), max(old[3], new[3])] if old else new
        out.append(areas)
    return out
