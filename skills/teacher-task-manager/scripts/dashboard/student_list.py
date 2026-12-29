"""전교생 명단 (학교 업무 window): reading student lists from files and writing the list as xlsx.

Reading. Nobody has one NEIS file of the whole school (owner 2026-12-25), so any Excel table may come: one class, a few
classes, a table of the person's own. Nothing is assumed about fixed cells. A table is found by the words of its header
row: 성명 (이름, 학생명) with 번호 (번, 출석번호) or a 5-digit 학번, and 학년, 반 (학급) when they are there; a 반 cell may say
「3」, 「2-3」 or 「2학년 3반」. Without such columns the class comes from a title 「n학년 n반」 above the table (the nearest
one over the table's own columns, for tables laid side by side), then from the sheet's name, then from the file's name.
Other columns are never read into the answer.

What `read` answers:
  {"rows": [{grade, group, number, name}], "loose": [{number, name, group?}], "grid": None}
      `loose` are students whose grade or class is written nowhere: the screen asks for them, nothing is guessed.
  {"rows": [], "loose": [], "grid": [[cell, ...], ...]}
      no header was recognised: the screen shows the first rows and the person says which column is what (`place`).
Unreadable is raised only when the file cannot be opened at all.

.xlsx is read directly, .xls by brity_bridge.xls_text, .csv and pasted text (.tsv) as text (UTF-8, then CP949). No name is logged.
"""
from __future__ import annotations

import csv
import io
import os
import re
import tempfile
import zipfile
from pathlib import Path
from xml.etree import ElementTree
from xml.sax.saxutils import escape

import parse_settings

MAX_BYTES = 20 * 1024 * 1024
MAX_STUDENTS = 4000
SUFFIXES = (".xlsx", ".xlsm", ".xls", ".csv", ".tsv")
GRID_ROWS, GRID_COLUMNS = 5000, 30

_ROLES = {
    "number": {"번호", "번", "출석번호", "학생번호"},
    "name": {"성명", "이름", "학생명", "학생성명", "학생이름"},
    "grade": {"학년"},
    "klass": {"반", "학급", "학년반", "학년/반", "학년-반", "학반"},
    "id": {"학번"},
}
_TITLE = re.compile(r"(\d{1,2})\s*학년\s*(\d{1,2})\s*반")
_GRADE_ONLY = re.compile(r"(\d{1,2})\s*학년")
_MORE_GRADES = re.compile(r"\d\s*(?:학년)?\s*[,·~&-]\s*\d{1,2}\s*학년")
_PAIR = re.compile(r"(?<!\d)([1-6])\s*-\s*(\d{1,2})(?!\d)")


class Unreadable(Exception):
    """The file cannot be opened. Nothing was changed."""


def _key(cell: str) -> str:
    return re.sub(r"\s+", "", str(cell or ""))


def _whole(cell: str, low: int, high: int):
    match = re.fullmatch(r"(\d{1,4})(?:\.0+)?(?:학년|반|번)?", _key(cell))
    if not match:
        return None
    value = int(match.group(1))
    return value if low <= value <= high else None


def _class_cell(cell: str):
    """A 반 cell: (grade or None, class), or None when it says neither."""
    key = _key(cell)
    match = re.fullmatch(r"([1-6])학년(\d{1,2})반?", key) or re.fullmatch(r"([1-6])-(\d{1,2})반?", key)
    if match and 1 <= int(match.group(2)) <= 99:
        return int(match.group(1)), int(match.group(2))
    only = _whole(key, 1, 99)
    return (None, only) if only is not None else None


def _id_cell(cell: str):
    """A 5-digit 학번 (20315: 2학년 3반 15번) -> (grade, class, number), or None."""
    match = re.fullmatch(r"([1-6])(\d{2})(\d{2})(?:\.0+)?", _key(cell))
    if not match or int(match.group(2)) < 1 or int(match.group(3)) < 1:
        return None
    return int(match.group(1)), int(match.group(2)), int(match.group(3))


def _named_class(text: str):
    """(grade, class) said by a sheet's or a file's name, else (grade, None) or (None, None)."""
    match = _TITLE.search(text or "") or _PAIR.search(text or "")
    if match:
        return int(match.group(1)), int(match.group(2))
    only = _GRADE_ONLY.search(text or "")
    return (int(only.group(1)), None) if only else (None, None)


def _titles(row: list[str]) -> list[tuple[int, int, int]]:
    found = []
    for column, cell in enumerate(row):
        match = _TITLE.search(str(cell or ""))
        if match:
            found.append((column, int(match.group(1)), int(match.group(2))))
    return found


def _blocks(row: list[str]):
    """The tables that start in this header row, by column: [{name, number?, id?, grade?, klass?, first, last}].
    A word that the table in hand already has starts the next table (tables laid side by side)."""
    blocks, current = [], {}

    def close():
        if "name" in current and ("number" in current or "id" in current):
            blocks.append(dict(current))

    for column, cell in enumerate(row):
        key = _key(cell)
        role = next((role for role, words in _ROLES.items() if key in words), None)
        if role is None:
            continue
        if role in current:
            close()
            current.clear()
        if not current:
            current["first"] = column
        current[role] = column
    close()
    for index, block in enumerate(blocks):
        if index == 0:
            block["first"] = 0
        block["last"] = blocks[index + 1]["first"] - 1 if index + 1 < len(blocks) else len(row) + 50
    return blocks


def _context(grid, at: int, block, names):
    """(grade, class) written above the table, else in the sheet's or the file's name; None for what is not told."""
    for back in range(1, 9):
        if at - back < 0:
            break
        row = grid[at - back]
        if _blocks(row):
            break
        titles = _titles(row)
        own = [title for title in titles if block["first"] <= title[0] <= block["last"]]
        if own:
            return own[0][1], own[0][2]
        if len(titles) == 1:
            return titles[0][1], titles[0][2]
        if titles:
            # Several classes named in one line, none of them over this table: not told.
            return None, None
    for name in names:
        grade, klass = _named_class(name)
        if grade is not None and klass is not None:
            return grade, klass
    for back in range(1, 9):
        if at - back < 0:
            break
        for cell in grid[at - back]:
            only = _GRADE_ONLY.search(str(cell or ""))
            if only:
                return int(only.group(1)), None
    for name in names:
        grade, _ = _named_class(name)
        if grade is not None:
            return grade, None
    return None, None


def _student(found, loose, grade, klass, number, name):
    if not name or len(name) > 40 or number is None:
        return
    if grade is not None and klass is not None:
        found.append({"grade": grade, "group": klass, "number": number, "name": name})
    else:
        loose.append({"number": number, "name": name, **({"group": klass} if klass is not None else {})})
    if len(found) + len(loose) > MAX_STUDENTS:
        raise Unreadable("size")


def _clean(grid):
    return [[str(cell if cell is not None else "").strip() for cell in row] for row in grid]


def _own_grade(rows, stem: str) -> list[dict]:
    """A file named after one grade (선택과목 명렬표_1학년) is that grade's list. A row of another grade comes from a sheet
    that was left in the workbook when it was copied from another year, so it is not taken."""
    named = {int(match) for match in _GRADE_ONLY.findall(stem)}
    if len(named) != 1 or _MORE_GRADES.search(stem):
        return rows
    own = [row for row in rows if row.get("grade") in named]
    return own if len(own) * 2 > len(rows) else rows


def students(sheets, file_name: str = "") -> dict:
    """sheets: [(name, [[cell, ...], ...])] -> the answer of `read`."""
    found: list[dict] = []
    loose: list[dict] = []
    tables = 0
    stem = Path(str(file_name or "")).stem
    sheets = [(name, _clean(grid)) for name, grid in sheets]
    for sheet_name, grid in sheets:
        heads = [(index, _blocks(row)) for index, row in enumerate(grid)]
        heads = [(index, blocks) for index, blocks in heads if blocks]
        for position, (at, blocks) in enumerate(heads):
            end = heads[position + 1][0] if position + 1 < len(heads) else len(grid)
            for block in blocks:
                tables += 1
                grade, klass = _context(grid, at, block, (sheet_name, stem))
                # A 학년 or 반 cell merged over several rows holds its value in the first of them only.
                above_grade, above_class = None, (None, None)
                for line in grid[at + 1:end]:
                    cell = lambda role: line[block[role]] if role in block and block[role] < len(line) else ""  # noqa: E731
                    # A new title under the table: the classes are written one under the other with one header.
                    number = _whole(cell("number"), 1, 999)
                    name = re.sub(r"\s+", " ", cell("name")).strip()
                    own = [title for title in _titles(line) if block["first"] <= title[0] <= block["last"]]
                    if own and (not name or (number is None and "id" not in block)):
                        grade, klass = own[0][1], own[0][2]
                        continue
                    row_grade, row_class = grade, klass
                    if "grade" in block:
                        above_grade = _whole(cell("grade"), 1, 6) if cell("grade") else above_grade
                        row_grade = above_grade
                    if "klass" in block:
                        above_class = (_class_cell(cell("klass")) or (None, None)) if cell("klass") else above_class
                        row_class = above_class[1]
                        if above_class[0] is not None:
                            row_grade = above_class[0]
                    if "id" in block:
                        whole = _id_cell(cell("id"))
                        if whole is None:
                            continue
                        row_grade, row_class = whole[0], whole[1]
                        number = whole[2] if "number" not in block else number
                    _student(found, loose, row_grade, row_class, number, name)
    if not tables or not (found or loose):
        grid = next((grid for _, grid in sheets if any(any(row) for row in grid)), None)
        if grid is None:
            raise Unreadable("empty")
        return {"rows": [], "loose": [], "grid": [row[:GRID_COLUMNS] for row in grid[:GRID_ROWS] if any(row)]}
    return {"rows": _own_grade(found, stem), "loose": loose, "grid": None}


PLACE_ROLES = ("", "class", "number", "name")


def place(grid, columns) -> dict:
    """The person said which column is what (「반」, 「번호」, 「이름」, 「쓰지 않음」): the students of that grid.
    A line without a number or a name (a title, a header, a total) is no student."""
    if (not isinstance(grid, list) or not isinstance(columns, list) or len(grid) > GRID_ROWS
            or any(role not in PLACE_ROLES for role in columns)
            or columns.count("number") != 1 or columns.count("name") != 1 or columns.count("class") > 1):
        raise Unreadable("columns")
    at = {role: columns.index(role) for role in ("class", "number", "name") if role in columns}
    found: list[dict] = []
    loose: list[dict] = []
    above = (None, None)
    for line in _clean(row if isinstance(row, list) else [] for row in grid):
        cell = lambda role: line[at[role]] if role in at and at[role] < len(line) else ""  # noqa: E731
        if "class" in at and cell("class"):
            above = _class_cell(cell("class")) or (None, None)
        _student(found, loose, above[0], above[1], _whole(cell("number"), 1, 999), re.sub(r"\s+", " ", cell("name")).strip())
    return {"rows": found, "loose": loose, "grid": None}


# ---------- files ----------

def _xlsx_sheets(data: bytes):
    namespace = {"s": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
    rel = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id"
    with zipfile.ZipFile(io.BytesIO(data)) as workbook:
        if sum(item.file_size for item in workbook.infolist()) > 200 * 1024 * 1024:
            raise Unreadable("size")
        shared = parse_settings._read_shared_strings(workbook, namespace)
        book = ElementTree.fromstring(workbook.read("xl/workbook.xml"))
        targets = {}
        if "xl/_rels/workbook.xml.rels" in workbook.namelist():
            for item in ElementTree.fromstring(workbook.read("xl/_rels/workbook.xml.rels")):
                targets[item.get("Id")] = item.get("Target", "")
        sheets = []
        for index, sheet in enumerate(book.findall(".//s:sheets/s:sheet", namespace), 1):
            target = targets.get(sheet.get(rel), f"worksheets/sheet{index}.xml").lstrip("/")
            part = target if target.startswith("xl/") else "xl/" + target
            if part not in workbook.namelist():
                continue
            root = ElementTree.fromstring(workbook.read(part))
            grid = []
            for row in root.findall(".//s:sheetData/s:row", namespace):
                values = {}
                for cell in row.findall("s:c", namespace):
                    column = parse_settings._column_index(cell.get("r", ""))
                    if column is not None and column <= 400:
                        values[column] = parse_settings._xlsx_cell_text(cell, shared, namespace)
                grid.append([values.get(column, "") for column in range(1, max(values) + 1)] if values else [])
            sheets.append((sheet.get("name", ""), grid))
    return sheets


def _text_sheets(text: str):
    """The text of brity_bridge.xls_text / office_read: a 「[시트: 이름]」 line, then rows of tab-separated cells."""
    sheets, name, grid = [], "", []
    for line in text.splitlines():
        match = re.fullmatch(r"\[시트: (.*)\]", line.strip())
        if match:
            if grid:
                sheets.append((name, grid))
            name, grid = match.group(1), []
        else:
            grid.append(line.split("\t"))
    if grid:
        sheets.append((name, grid))
    return sheets


def _xls_sheets(data: bytes):
    from brity_bridge import xls_text

    folder = tempfile.mkdtemp(prefix="tm-students-")
    path = Path(folder) / "list.xls"
    try:
        path.write_bytes(data)
        try:
            text = xls_text.extract_xls_text(path)
        except xls_text.XlsReadError:
            # Never opened in Excel or 한셀: a program started for us could run the macros of a file from outside.
            text = ""
        if not text.strip():
            raise Unreadable("file")
        return _text_sheets(text)
    finally:
        for item in Path(folder).glob("*"):
            item.unlink(missing_ok=True)
        os.rmdir(folder)


def _csv_sheets(data: bytes, tabs: bool = False):
    for encoding in ("utf-8-sig", "cp949"):
        try:
            text = data.decode(encoding)
            break
        except UnicodeDecodeError:
            continue
    else:
        raise Unreadable("file")
    return [("", [row for row in csv.reader(io.StringIO(text), delimiter="\t" if tabs else ",")])]


def _open(name: str, data: bytes):
    suffix = Path(str(name or "")).suffix.lower()
    if suffix not in SUFFIXES or not data or len(data) > MAX_BYTES:
        raise Unreadable("file")
    try:
        if suffix in (".xlsx", ".xlsm"):
            # A workbook with a password is an OLE file that only holds the locked workbook.
            if data[:4] == b"\xd0\xcf\x11\xe0" and "EncryptedPackage".encode("utf-16-le") in data:
                raise Unreadable("locked")
            return _xlsx_sheets(data), suffix
        if suffix == ".xls":
            return _xls_sheets(data), suffix
        return _csv_sheets(data, suffix == ".tsv"), suffix
    except Unreadable:
        raise
    except Exception as error:  # noqa: BLE001 - a broken or foreign file is one answer: not opened
        raise Unreadable("file") from error


def read(name: str, data: bytes) -> dict:
    """What one file (or pasted text, named *.tsv) holds: see the top of this file. Raises Unreadable when it cannot be opened."""
    sheets, suffix = _open(name, data)
    return students(sheets, "" if suffix == ".tsv" else name)


GRID_SHEETS, GRID_ROWS, GRID_COLUMNS, GRID_CELL = 12, 3000, 200, 80


def grids(name: str, data: bytes) -> dict:
    """The cells of one spreadsheet file as text, sheet by sheet, for 수업 시간표 관리 › 교사별시수표 불러오기 (the page
    finds the rows and the server judges them). Opened the same way as a student list: never in Excel or 한셀. Row n
    of a grid is row n of the sheet, so the page can name a cell by its 행 and 열. Raises Unreadable."""
    sheets, _ = _open(name, data)
    out = []
    for title, grid in sheets[:GRID_SHEETS]:
        rows = [[cell[:GRID_CELL] for cell in row[:GRID_COLUMNS]] for row in _clean(grid[:GRID_ROWS])]
        while rows and not any(rows[-1]):
            rows.pop()
        if rows:
            out.append({"name": str(title or "")[:60], "grid": rows})
    if not out:
        raise Unreadable("file")
    return {"sheets": out}


# ---------- writing ----------

def write_xlsx(path: Path, title: str, rows: list[list[str | int]]) -> None:
    """One sheet of text cells (never a formula); a whole number is a number cell. Written beside the target and moved over it when complete."""
    for row in rows:
        for value in row:
            if type(value) is int:
                continue
            if len(value) > 32767 or re.search(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", value):
                raise ValueError("cell")
    ns = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
    workbook = (f'<workbook xmlns="{ns}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
                f'<sheets><sheet name="{escape(title[:31])}" sheetId="1" r:id="rId1"/></sheets></workbook>')
    rels = ('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>'
            '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>')
    lines = []
    for row_no, values in enumerate(rows, 1):
        cells = "".join(f'<c r="{parse_settings._column_name(column)}{row_no}"><v>{value}</v></c>' if type(value) is int else
                        f'<c r="{parse_settings._column_name(column)}{row_no}" t="inlineStr"><is><t xml:space="preserve">{escape(value)}</t></is></c>'
                        for column, value in enumerate(values, 1))
        lines.append(f'<row r="{row_no}">{cells}</row>')
    sheet = f'<worksheet xmlns="{ns}"><sheetData>{"".join(lines)}</sheetData></worksheet>'
    with tempfile.NamedTemporaryFile(dir=path.parent, suffix=".xlsx", delete=False) as temporary:
        temp_path = Path(temporary.name)
    try:
        with zipfile.ZipFile(temp_path, "w", compression=zipfile.ZIP_DEFLATED) as target:
            target.writestr("[Content_Types].xml", parse_settings._xlsx_content_types())
            target.writestr("_rels/.rels", parse_settings._xlsx_root_rels())
            target.writestr("xl/workbook.xml", workbook)
            target.writestr("xl/_rels/workbook.xml.rels", rels)
            target.writestr("xl/styles.xml", parse_settings._xlsx_styles())
            target.writestr("xl/worksheets/sheet1.xml", sheet)
        os.replace(temp_path, path)
    finally:
        temp_path.unlink(missing_ok=True)
