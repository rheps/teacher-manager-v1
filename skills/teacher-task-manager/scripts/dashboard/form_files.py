"""A teacher's own form file on this PC (step 4, part 6; collection-04).

``open_form(path)``     the form as pictures of its pages and what stands on them (form_page.py). Its own program makes a PDF of
                        it (한글, Excel or Word; a PDF needs none), and Windows draws the pages (Windows.Data.Pdf).
``excel_lists(...)``    the lists of an Excel form that the marked places stand in.
``excel_fill(...)``     the answers written into a copy of an Excel form.

Every program is started hidden in a PowerShell of its own, as in brity_bridge/office_read.py. The teacher's file is only ever
copied. The precautions of the Excel part are those of docs/design/merged-parts/form-marks/excel-return.md.
Refusals are FormError with a code: type | size | program | locked | pages | broken | slow.
"""
import base64
import json
import re
import subprocess
import tempfile
import time
import zipfile
from pathlib import Path

from brity_bridge import office_read
from dashboard import form_page

PROGRAMS = {".hwp": "hwp", ".hwpx": "hwp", ".xls": "excel", ".xlsx": "excel", ".xlsm": "excel", ".doc": "word", ".docx": "word", ".pdf": ""}
MAX_BYTES = 8 * 1024 * 1024
MAX_PICTURE = 3 * 1024 * 1024
WAIT_SECONDS = 80.0
_COM = {"hwp": ("HWPFrame.HwpObject", "Hwp.exe"), "excel": ("Excel.Application", "EXCEL.EXE"), "word": ("Word.Application", "WINWORD.EXE")}


class FormError(Exception):
    def __init__(self, code):
        super().__init__(code)
        self.code = code


_HEAD = r"""
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$give = [System.IO.File]::ReadAllText([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('__GIVE__'))) | ConvertFrom-Json
$app = $null; $document = $null
"""
_EXCEL_OPEN = r"""
  $app = New-Object -ComObject Excel.Application
  $app.Visible = $false; $app.DisplayAlerts = $false; $app.AutomationSecurity = 3
  try { $app.EnableEvents = $false; $app.ScreenUpdating = $false; $app.AskToUpdateLinks = $false } catch {}
  $document = $app.Workbooks.Open($give.path, 0, $false, 5, 'x', 'x', $true)
"""
# One page wide, as many pages long as needed: the same for the picture of the form and for the search of its cells.
_EXCEL_PDF = r"""
  foreach ($sheet in $document.Worksheets) { try { $p = $sheet.PageSetup; $p.Zoom = $false; $p.FitToPagesWide = 1; $p.FitToPagesTall = $false } catch {} }
  $document.ExportAsFixedFormat(0, $give.out)
"""
_TO_PDF = {
    "excel": _EXCEL_OPEN + _EXCEL_PDF,
    "word": r"""
  $app = New-Object -ComObject Word.Application
  $app.Visible = $false; $app.DisplayAlerts = 0; $app.AutomationSecurity = 3
  $document = $app.Documents.Open($give.path, $false, $true, $false, 'x')
  $document.ExportAsFixedFormat($give.out, 17)
""",
    "hwp": r"""
  $app = New-Object -ComObject HWPFrame.HwpObject
  try { $app.XHwpWindows.Item(0).Visible = $false } catch {}
  try { [void]$app.RegisterModule('FilePathCheckDLL', 'TeacherManager') } catch {}
  if (-not $app.Open($give.path, '', 'forceopen:true;suspendpassword:true;versionwarning:false')) { exit 6 }
  if (-not $app.SaveAs($give.out, 'PDF', '')) { exit 5 }
""",
}
_END = {
    "excel": "if ($null -ne $document) { try { $document.Close($false) } catch {} }\nif ($null -ne $app) { $app.Quit() }",
    "word": "if ($null -ne $document) { try { $document.Close($false) } catch {} }\nif ($null -ne $app) { $app.Quit() }",
    "hwp": "if ($null -ne $app) { try { $app.Clear(1) } catch {}; $app.Quit() }",
    "": "",
}
_PICTURES = r"""
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  [void][Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
  [void][Windows.Data.Pdf.PdfDocument, Windows.Data.Pdf, ContentType = WindowsRuntime]
  [void][Windows.Storage.Streams.InMemoryRandomAccessStream, Windows.Storage.Streams, ContentType = WindowsRuntime]
  $ways = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 }
  $some = ($ways | Where-Object { $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
  $none = ($ways | Where-Object { $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncAction' })[0]
  function Get-Answer($work, $type) { $task = $some.MakeGenericMethod($type).Invoke($null, @($work)); [void]$task.Wait(-1); $task.Result }
  $file = Get-Answer ([Windows.Storage.StorageFile]::GetFileFromPathAsync($give.pdf)) ([Windows.Storage.StorageFile])
  $pdf = Get-Answer ([Windows.Data.Pdf.PdfDocument]::LoadFromFileAsync($file)) ([Windows.Data.Pdf.PdfDocument])
  for ($n = 0; $n -lt $pdf.PageCount; $n++) {
    $page = $pdf.GetPage($n)
    $how = New-Object Windows.Data.Pdf.PdfPageRenderOptions
    $how.DestinationWidth = [uint32]$give.widths[$n]
    $memory = New-Object Windows.Storage.Streams.InMemoryRandomAccessStream
    [void]$none.Invoke($null, @($page.RenderToStreamAsync($memory, $how))).Wait(-1)
    $from = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($memory.GetInputStreamAt(0))
    $to = [System.IO.File]::Create((Join-Path $give.folder ("$n.png")))
    $from.CopyTo($to); $to.Close(); $page.Dispose()
  }
"""


def _run(program, body, give, folder, wait=WAIT_SECONDS):
    """One hidden PowerShell with one program. ``give`` goes in a file: a command line is too short for a list of people.
    Answers the lines it wrote."""
    plan = Path(folder) / "give.json"
    plan.write_text(json.dumps(give, ensure_ascii=False), encoding="utf-8")
    head = _HEAD.replace("__GIVE__", base64.b64encode(str(plan).encode("utf-8")).decode("ascii"))
    script = Path(folder) / "run.ps1"
    script.write_text(f"{head}try {{\n{body}\n  exit 0\n}} catch [System.Runtime.InteropServices.COMException] {{ exit 4 }} catch {{ exit 5 }} finally {{\n{_END[program]}\n}}\n", encoding="utf-8-sig")
    began = time.time()
    try:
        code, output = office_read._default_runner("& '" + str(script).replace("'", "''") + "'; exit $LASTEXITCODE", wait)
    except subprocess.TimeoutExpired:
        if program:
            office_read._stop_left_reader(_COM[program][1], began)
        raise FormError("slow") from None
    except (OSError, subprocess.SubprocessError, ValueError):
        raise FormError("broken") from None
    if code != 0:
        raise FormError("locked" if code == 6 else "broken")
    return (output or "").strip().splitlines()


def _need(program):
    if program and office_read._com_registered(_COM[program][0]) is False:
        raise FormError("program")


def open_form(path):
    """{name, ext, source: bytes, pages: [{png: bytes, geo}]}"""
    path = Path(path)
    ext = path.suffix.lower()
    if ext not in PROGRAMS:
        raise FormError("type")
    try:
        source = path.read_bytes()
    except OSError:
        raise FormError("broken") from None
    if not 0 < len(source) <= MAX_BYTES:
        raise FormError("size")
    program = PROGRAMS[ext]
    _need(program)
    with tempfile.TemporaryDirectory(prefix="tm-form-", ignore_cleanup_errors=True) as folder:
        copy, pdf = Path(folder) / ("form" + ext), Path(folder) / "pages.pdf"
        copy.write_bytes(source)
        if program:
            _run(program, _TO_PDF[program], {"path": str(copy), "out": str(pdf)}, folder)
        else:
            pdf = copy
        try:
            pages = form_page.read(pdf)
        except ValueError as error:
            raise FormError(str(error) if str(error) in ("pages", "locked") else "broken") from None
        except Exception:
            raise FormError("broken") from None
        for scale in (2.5, 1.7, 1.2):                         # 180 points an inch; less when a page is a large photo
            _run("", _PICTURES, {"pdf": str(pdf), "folder": folder, "widths": [round(p["w"] * scale) for p in pages]}, folder)
            pictures = [(Path(folder) / f"{n}.png").read_bytes() for n in range(len(pages))]
            if all(len(p) <= MAX_PICTURE for p in pictures):
                break
        else:
            raise FormError("size")
    return {"name": path.name, "ext": ext, "source": source, "pages": [{"png": p, "geo": g} for p, g in zip(pictures, pages)]}


# ---- Excel: which cell stands under a marked box ----
# Every printed cell (or merged area) of a copy gets a fill colour of its own; the PDF then shows where each stands. What is
# printed: the print area, else up to the last visible row and column with a value or a look. One line a cell:
#   colour|sheet|row|column|value ('' when empty; at most 60 letters)
_PAINT = _EXCEL_OPEN + r"""
  function Test-Blank($r, $skip) {
    if ($app.WorksheetFunction.CountA($r) -gt 0 -or $r.Interior.ColorIndex -ne -4142) { return $false }
    foreach ($k in 7..12) { if ($k -ne $skip) { try { if ($r.Borders.Item($k).LineStyle -ne -4142) { return $false } } catch {} } }
    return $true
  }
  function Get-Area($ws) {
    if ($ws.PageSetup.PrintArea) { foreach ($r in $ws.Range($ws.PageSetup.PrintArea).Areas) { , @($r.Row, $r.Column, ($r.Row + $r.Rows.Count - 1), ($r.Column + $r.Columns.Count - 1)) }; return }
    $u = $ws.UsedRange; $r0 = $u.Row; $c0 = $u.Column; $r1 = $r0 + $u.Rows.Count - 1; $c1 = $c0 + $u.Columns.Count - 1
    $lo = $r0 - 1; $hi = $r1
    while ($lo -lt $hi) { $m = [int][math]::Floor(($lo + $hi) / 2); if (Test-Blank $ws.Range($ws.Cells.Item($m + 1, $c0), $ws.Cells.Item($r1, $c1)) 8) { $hi = $m } else { $lo = $m + 1 } }
    while ($hi -ge $r0 -and ($ws.Rows.Item($hi).Hidden -or (Test-Blank $ws.Range($ws.Cells.Item($hi, $c0), $ws.Cells.Item($hi, $c1)) 8))) { $hi-- }
    $last = $hi; $down = [math]::Max($last, $r0); $lo = $c0 - 1; $hi = $c1
    while ($lo -lt $hi) { $m = [int][math]::Floor(($lo + $hi) / 2); if (Test-Blank $ws.Range($ws.Cells.Item($r0, $m + 1), $ws.Cells.Item($down, $c1)) 7) { $hi = $m } else { $lo = $m + 1 } }
    while ($hi -ge $c0 -and ($ws.Columns.Item($hi).Hidden -or (Test-Blank $ws.Range($ws.Cells.Item($r0, $hi), $ws.Cells.Item($down, $hi)) 7))) { $hi-- }
    if ($last -ge $r0 -and $hi -ge $c0) { , @(1, 1, $last, $hi) }
  }
  $n = 0; $s = 0
  $lines = New-Object System.Collections.Generic.List[string]
  foreach ($ws in $document.Worksheets) {
    $s++
    if ($ws.Visible -ne -1) { continue }
    if ($ws.ProtectContents) { exit 6 }
    try { [void]$ws.Cells.FormatConditions.Delete() } catch {}
    foreach ($a in @(Get-Area $ws)) {
      if (($a[2] - $a[0] + 1) * ($a[3] - $a[1] + 1) -gt 6000) { exit 5 }
      $done = New-Object 'System.Collections.Generic.HashSet[string]'
      $values = $ws.Range($ws.Cells.Item($a[0], $a[1]), $ws.Cells.Item($a[2], $a[3])).Value2
      for ($r = $a[0]; $r -le $a[2]; $r++) {
        $mixed = $ws.Range($ws.Cells.Item($r, $a[1]), $ws.Cells.Item($r, $a[3])).MergeCells
        for ($c = $a[1]; $c -le $a[3]; $c++) {
          if ($done.Contains("$r,$c")) { continue }
          $q = $ws.Cells.Item($r, $c)
          if ($mixed -isnot [bool] -or $mixed) { if ($q.MergeCells) {
            $q = $q.MergeArea; $x = $q.Row + $q.Rows.Count - 1; $y = $q.Column + $q.Columns.Count - 1
            for ($i = $q.Row; $i -le $x; $i++) { for ($j = $q.Column; $j -le $y; $j++) { [void]$done.Add("$i,$j") } }
          } }
          $n++
          $red = ($n % 51) * 5; $green = ([math]::Floor($n / 51) % 51) * 5; $blue = ([math]::Floor($n / 2601) % 51) * 5
          $q.Interior.Pattern = 1; $q.Interior.Color = [int]($red + $green * 256 + $blue * 65536)
          $v = if ($values -is [array]) { $values[($r - $a[0] + 1), ($c - $a[1] + 1)] } else { $values }
          $v = ([string]$v) -replace '[\r\n|]', ' '
          if ($v.Length -gt 60) { $v = $v.Substring(0, 60) }
          $lines.Add("$red,$green,$blue|$s|$r|$c|$v")
        }
      }
    }
  }
""" + _EXCEL_PDF + r"""
  $lines | ForEach-Object { [Console]::WriteLine($_) }
"""


def _cells(ext, source, items):
    """The cell under every box. ``items``: [{page, boxes}]. Answers {(sheet, row, column): value} and [[(sheet, row, column)]]"""
    with tempfile.TemporaryDirectory(prefix="tm-form-", ignore_cleanup_errors=True) as folder:
        copy, pdf = Path(folder) / ("cells" + ext), Path(folder) / "cells.pdf"
        copy.write_bytes(source)
        key, values = {}, {}
        for line in _run("excel", _PAINT, {"path": str(copy), "out": str(pdf)}, folder):
            colour, sheet, row, column, value = line.split("|", 4)
            key[colour] = (int(sheet), int(row), int(column))
            values[key[colour]] = value.strip()
        pages = [[(key[c], area) for c, area in page.items() if c in key] for page in form_page.fills(pdf)]

    def tie(page, box):
        def both(area):
            return max(0, min(box[2], area[2]) - max(box[0], area[0])) * max(0, min(box[3], area[3]) - max(box[1], area[1]))
        best = max(pages[page] if page < len(pages) else [], key=lambda q: both(q[1]), default=None)
        return best[0] if best and both(best[1]) > 0 else None
    return values, [[cell for cell in (tie(item["page"], box) for box in item["boxes"]) if cell] for item in items]


def excel_lists(ext, source, items):
    """The lists of a form in which each person has a row: [{sheet, first, last, columns: {item: column}, number}].

    ``first``: the first row, from the highest marked box down, in which 4 of 5 marked columns are empty (example rows are not).
    ``number``: the column left of the marked ones that counts 1, 2, 3 …, or None. Lists that stand one below another on a
    sheet stay apart."""
    values, found = _cells(ext, source, items)
    lists = []
    for n, cells in enumerate(found):
        if not cells:
            continue
        sheet, column = cells[0][0], cells[0][2]
        top, end = min(c[1] for c in cells), max(c[1] for c in cells)
        for one in lists:
            if one["sheet"] == sheet and top <= one["last"] and end >= one["top"]:
                one["top"], one["last"], one["columns"][n] = min(one["top"], top), max(one["last"], end), column
                break
        else:
            lists.append({"sheet": sheet, "top": top, "last": end, "columns": {n: column}})
    out = []
    for one in lists:
        columns = list(one["columns"].values())
        first = next((r for r in range(one["top"], one["last"] + 1)
                      if sum(not values.get((one["sheet"], r, c)) for c in columns) >= .8 * len(columns)), one["top"])
        number = None
        for c in range(1, min(columns)):
            here, below = values.get((one["sheet"], first, c), ""), values.get((one["sheet"], first + 1, c), "")
            if here.isdigit() and below.isdigit() and int(below) == int(here) + 1:
                number = c
        out.append({"sheet": one["sheet"], "first": first, "last": one["last"], "columns": one["columns"], "number": number})
    return sorted(out, key=lambda q: (q["sheet"], q["first"]))


# ---- a dummy merged area keeps the look of the first one, which Excel's save strips in some files ----
def _sheets(archive):
    book, links = archive.read("xl/workbook.xml").decode("utf8"), archive.read("xl/_rels/workbook.xml.rels").decode("utf8")
    target = {}
    for tag in re.findall(r"<(?:\w+:)?Relationship [^>]*>", links):
        about = dict(re.findall(r'(\w+)="([^"]*)"', tag))
        target[about["Id"]] = about["Target"].lstrip("/")
    names = [target[re.search(r'r:id="([^"]+)"', tag).group(1)] for tag in re.findall(r"<(?:\w+:)?sheet [^>]*>", book)]
    return [name if name.startswith("xl/") else "xl/" + name for name in names]


def _guard(path):
    """Puts the dummy first in the copy; answers (sheet, row) for its removal, or None (no merged area, or an .xls)."""
    with open(path, "rb") as file:
        if file.read(2) != b"PK":                             # not zipfile.is_zipfile: an .xls can hold a small zip file
            return None
    with zipfile.ZipFile(path) as archive:
        sheets, entries = _sheets(archive), archive.infolist()
        parts = {e.filename: archive.read(e.filename) for e in entries}
    for n, name in enumerate(sheets, 1):
        text = parts[name].decode("utf8")
        if not re.search(r"<(?:x:)?mergeCell ", text):
            continue
        x = "x:" if "<x:worksheet" in text else ""
        rows = {int(v) for v in re.findall(r'<(?:x:)?row [^>]*?\br="(\d+)"', text)}
        row = max(rows, default=1) + 30
        if row > 1000000:                                     # the sheet has rows down to the end
            row = max(int(v) for v in re.findall(r'<(?:x:)?mergeCell ref="[A-Z]+\d+:[A-Z]+(\d+)"', text)) + 30
            while row in rows:
                row += 1
        styles = sorted({int(v) for v in re.findall(r'<(?:x:)?c [^>]*?\bs="(\d+)"', text)}) or [0]
        text = re.sub(r"(<(?:x:)?mergeCells\b[^>]*>)",
                      lambda m: re.sub(r'count="(\d+)"', lambda q: f'count="{int(q.group(1)) + 1}"', m.group(1)) + f'<{x}mergeCell ref="A{row}:B{row}"/>', text, count=1)
        new = f'<{x}row r="{row}"><{x}c r="A{row}" s="{styles[0]}"/><{x}c r="B{row}" s="{styles[-1]}"/></{x}row>'
        at = next((m.start() for m in re.finditer(r'<(?:x:)?row [^>]*?\br="(\d+)"', text) if int(m.group(1)) > row), None)
        if at is None:
            at = re.search(r"</(?:x:)?sheetData>", text).start()
        text = re.sub(r"<(?:x:)?dimension [^>]*/>", "", text[:at] + new + text[at:], count=1)
        parts[name] = text.encode("utf8")
        with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as archive:
            for e in entries:
                archive.writestr(e.filename, parts[e.filename])
        return n, row
    return None


# Whole rows are put in ABOVE the last row of a list, so that sums under it grow with it. A number is written as a number;
# text gets an apostrophe before it, or Excel makes a date of 2-3 and drops the 0 of a phone number.
_FILL = _EXCEL_OPEN + r"""
  $moved = @{}
  foreach ($one in $give.lists) {
    $ws = $document.Worksheets.Item([int]$one.sheet); $by = [int]$moved[[int]$one.sheet]
    $first = [int]$one.first + $by; $last = [int]$one.last + $by; $people = @($one.people); $columns = @($one.columns)
    $start = if ($one.number) { $ws.Cells.Item($first, [int]$one.number).Value2 } else { $null }
    $more = [math]::Max(0, $people.Count - ($last - $first + 1))
    if ($more) {
      [void]$ws.Range("${last}:$($last + $more - 1)").Insert(-4121, 0)
      $pattern = if ($last -gt $first) { $last - 1 } else { $last + $more }
      [void]$ws.Rows.Item($pattern).Copy($ws.Range("${last}:$($last + $more - 1)"))
    }
    if ($one.number) { for ($k = 0; $k -le $last + $more - $first; $k++) { $ws.Cells.Item($first + $k, [int]$one.number).Value2 = [double]$(if ($start -is [double]) { $start + $k } else { $k + 1 }) } }
    for ($k = 0; $k -lt $people.Count; $k++) {
      $row = @($people[$k].row)
      for ($i = 0; $i -lt $row.Count; $i++) {
        if ($null -eq $row[$i] -or $row[$i] -is [string] -and $row[$i] -eq '') { continue }
        if ($row[$i] -is [string]) { $ws.Cells.Item($first + $k, [int]$columns[$i]).Value2 = [string]("'" + $row[$i]) }
        else { $ws.Cells.Item($first + $k, [int]$columns[$i]).Value2 = [double]$row[$i] }
      }
    }
    $moved[[int]$one.sheet] = $by + $more
  }
  if ($give.guard) {
    $r = $document.Worksheets.Item([int]$give.guard[0]).Rows.Item([int]$give.guard[1] + [int]$moved[[int]$give.guard[0]])
    [void]$r.UnMerge(); [void]$r.Clear(); [void]$r.Delete()
  }
  $document.Save()
"""
_NUMBER = re.compile(r"-?(?:0|[1-9]\d{0,14})(?:\.\d{1,10})?")


def excel_fill(ext, source, lists):
    """The form with a row for each person: the bytes of the filled copy.

    ``lists``: [{sheet, first, last, columns: [column], number, people: [[answer]]}], the answers in the order of the columns."""
    def value(v):
        text = "" if v is None else str(v)
        return (float(text) if "." in text else int(text)) if _NUMBER.fullmatch(text) else text
    with tempfile.TemporaryDirectory(prefix="tm-form-", ignore_cleanup_errors=True) as folder:
        copy = Path(folder) / ("filled" + ext)
        copy.write_bytes(source)
        try:
            guard = _guard(copy)
        except (KeyError, AttributeError, zipfile.BadZipFile, UnicodeDecodeError):
            raise FormError("broken") from None
        give = {"path": str(copy), "guard": guard, "lists": [
            {**{k: one[k] for k in ("sheet", "first", "last", "columns", "number")}, "people": [{"row": [value(v) for v in row]} for row in one["people"]]}
            for one in sorted(lists, key=lambda q: (q["sheet"], q["first"]))]}
        _run("excel", _FILL, give, folder, WAIT_SECONDS * 2)
        return copy.read_bytes()
