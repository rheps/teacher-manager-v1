"""The local search index of the 도우미 board (NOTE-SEARCH-01, owner 2026-12-28).

Owner: 「우리가 정리한 쪽지 내용들을 색인으로 데이터 작업해서 초스피드로 검색이 가능한 그런 검색 강화된 검색기능을 넣어야 돼.」

One SQLite file in the account's bridge state folder, on this PC only. For each note of the board it keeps
  - the board row as the saved files decide it (so a sort or a search opens no note file), and
  - the note's text by place: title, people, body (원문), summary (요약정리), file names, attachment text,
    registered item titles.
Nothing here calls a server or an AI, and no note text goes to a log or an error report (R17).

What this module does not know: how a note is read. capture_view hands it `build(group)`, which reads one note
under the note's own lock and the account check, and the folders whose files decide a row. This module only
keeps, refreshes and searches what build() returned.

Freshness (C6, C8), two checks:
  - The rows of the page that is answered are compared with their own files on every answer (ensure: the modified
    time and size of each of the note's files, read now). A changed one is built again before it is drawn, and so
    is one whose status time alone can change. What the teacher sees never waits for the listing below.
  - Every note is compared by one directory listing per folder (look), at once when the board's rows changed and
    otherwise no more often than the listing's own cost allows (SCAN_EVERY, SCAN_SHARE). A changed note is built
    again in the background; the order and the search over the other pages use it then.
A note being written keeps its last entry and is asked again. A note that is gone is deleted. A note that could
not be read is counted (`unread`) and never taken for "not found". While notes are still being read the answer
says so (`building`, `left`).

The search (measured 2026-12-28, 5,000 notes of 5 KB): the normalized text of every note is held in memory and
each word is looked for with Python's substring search: 3 to 33 ms, for any length from one letter. FTS5 trigram
was faster for words of three letters or more but cannot find two-letter words (most Korean nouns), so it would
have been a second path beside this one; it is not used. Normalized: NFKC, casefold, all white space removed, so
「현장체험」 finds 「현장 체험」 and 「ABC」 finds 「ａｂｃ」. Several words: every one of them, anywhere in the note.
"""
from __future__ import annotations

import json
import os
import re
import sqlite3
import threading
import time
import unicodedata
from pathlib import Path

FILE = "note-index.sqlite3"
SCHEMA = 1                       # what is stored and how it is built: a change drops the file's rows
FIELDS = ("title", "people", "body", "summary", "files", "attach", "items")
SHOWN_IN_ROW = ("title", "people")   # the row's own cells show these: a find there needs no piece of text
PIECE_ORDER = ("body", "summary", "files", "attach", "items")
MAX_TERMS = 8
SCAN_EVERY = 1.0                 # seconds: a look() inside this time of the last listing does not list again
SCAN_SHARE = 25                  # ... nor inside this many times what the last listing took (5,000 notes: about 2 s)
VOLATILE_AFTER = 20.0            # a status that time alone can change is worked out again after this
UNREAD_AFTER = 30.0              # a note that could not be read is tried again after this
TEXT_IDLE = 600.0                # the texts leave memory when nothing was searched for this long
FAILED_AFTER = 60.0              # an index file that could not be used is tried again after this
_HASH_NAME = re.compile(r"^[0-9a-f]{64}\.json$")
_SPACE = re.compile(r"\s+")
_FILE_HEAD = re.compile(r"^\[첨부파일: (.+)\]$", re.MULTILINE)

_INDEXES: dict[str, "_Index"] = {}
_INDEXES_LOCK = threading.Lock()


def norm(text) -> str:
    """The form a text is searched in: NFKC, casefold, no white space."""
    return _SPACE.sub("", unicodedata.normalize("NFKC", str(text or "")).casefold())


def terms(query) -> list[str]:
    """The words of a search, each in the searched form; the longest first (it rules a note out soonest)."""
    found = []
    for word in str(query or "").split():
        word = norm(word)
        if word and word not in found:
            found.append(word)
    return sorted(found[:MAX_TERMS], key=len, reverse=True)


def matches(text: str, wanted: list[str]) -> bool:
    return all(word in text for word in wanted)


def _joined(texts: dict) -> str:
    return "\n".join(norm(texts.get(field)) for field in FIELDS)


class Entry:
    __slots__ = ("stamp", "state", "row", "head", "volatile", "checked", "norm", "keys", "direct")

    def __init__(self, stamp, state, row, head, volatile, checked=0.0, text=None):
        self.stamp, self.state, self.row, self.head = stamp, state, row, head
        self.volatile, self.checked, self.norm = bool(volatile), checked, text
        self.keys = {}           # sort values worked out from row, by column (capture_view fills it)
        self.direct = None       # what the note's own files were when ensure built this (None: the worker did)


class Look:
    """What one board read may use: the entries as they are now, and how complete they are."""

    def __init__(self, index, account, state, left, unread):
        self._index, self._account = index, account
        self.state, self.left, self.unread = state, left, unread

    def get(self, source_hash) -> Entry | None:
        return self._index.entries.get(source_hash) if self._index is not None else None

    def ensure(self, groups, build) -> None:
        """The rows about to be answered are current: a missing, changed or time-dependent one is built now."""
        if self._index is not None:
            self._index.ensure(self._account, groups, build)

    def pieces(self, hashes, wanted) -> dict:
        """{source_hash: piece} for the notes whose find is not in the row's own cells (see piece_of)."""
        if self._index is None or not wanted:
            return {}
        return self._index.pieces(self._account, hashes, wanted)

    def view(self) -> dict:
        return {"state": self.state, "left": self.left, "unread": self.unread}


class _Index:
    def __init__(self, state_dir: Path):
        self.state_dir = Path(state_dir)
        self.path = self.state_dir / FILE
        self.lock = threading.RLock()        # the connection, the entries and the queue
        self.db = None
        self.account = None                  # whose entries are in memory
        self.entries: dict[str, Entry] = {}
        self.groups: dict[str, dict] = {}    # the board's notes of the last look, by hash
        self.stamps: dict[str, str] = {}
        self.listed: dict[str, str] = {}     # each note's files as the last listing saw them (see _direct)
        self.queue: dict[str, None] = {}     # notes to build in the background, in order
        self.text_wanted = 0.0               # when a search last needed the texts (0: never)
        self.text_due = False                # the worker has texts to bring into memory
        self.text_all = False                # every entry that can have its text in memory has it
        self.worker = None
        self.build = None
        self.idle = threading.Event()
        self.idle.set()
        self.scanned_at = 0.0
        self.scan_took = 0.0
        self.scan_mark = None
        self.dirs = []
        self.failed_at = 0.0

    # ---- the file ----

    def _open(self):
        if self.db is not None:
            return self.db
        self.state_dir.mkdir(parents=True, exist_ok=True)
        db = sqlite3.connect(str(self.path), timeout=2.0, check_same_thread=False)
        try:
            db.execute("PRAGMA journal_mode=WAL")
            db.execute("PRAGMA synchronous=NORMAL")
            if db.execute("PRAGMA user_version").fetchone()[0] != SCHEMA:
                db.execute("DROP TABLE IF EXISTS notes")
                db.execute(f"PRAGMA user_version={SCHEMA}")
            db.execute(
                "CREATE TABLE IF NOT EXISTS notes (account TEXT NOT NULL, source_hash TEXT NOT NULL, stamp TEXT NOT NULL,"
                " state TEXT NOT NULL, volatile INTEGER NOT NULL, row TEXT NOT NULL, head TEXT NOT NULL, "
                + ", ".join(f"{field} TEXT NOT NULL" for field in FIELDS) + ", PRIMARY KEY (account, source_hash))")
            db.commit()
        except BaseException:
            db.close()
            raise
        self.db = db
        return db

    def _drop_file(self) -> None:
        """A file that cannot be used is removed; the next look builds it again from the notes."""
        if self.db is not None:
            try:
                self.db.close()
            except sqlite3.Error:
                pass
            self.db = None
        for suffix in ("", "-wal", "-shm", "-journal"):
            try:
                os.remove(str(self.path) + suffix)
            except OSError:
                pass
        self.account, self.entries, self.queue, self.text_all = None, {}, {}, False

    def _load(self, account: str) -> None:
        if self.account == account:
            return
        entries = {}
        for source_hash, stamp, state, volatile, row, head in self._open().execute(
                "SELECT source_hash, stamp, state, volatile, row, head FROM notes WHERE account = ?", (account,)):
            row, head = json.loads(row), json.loads(head)
            if not isinstance(row, dict) or not isinstance(head, dict):
                raise sqlite3.DatabaseError("note index row")
            entries[source_hash] = Entry(stamp, state, row, head, volatile)
        self.entries, self.account, self.queue, self.text_all = entries, account, {}, False

    def _write(self, account: str, items) -> None:
        """items: [(source_hash, Entry, texts or None)]. texts None keeps the stored texts."""
        db = self._open()
        for source_hash, entry, texts in items:
            fixed = (entry.stamp, entry.state, int(entry.volatile), json.dumps(entry.row, ensure_ascii=False),
                     json.dumps(entry.head, ensure_ascii=False))
            if texts is None:
                done = db.execute("UPDATE notes SET stamp = ?, state = ?, volatile = ?, row = ?, head = ? WHERE account = ? AND source_hash = ?",
                                  (*fixed, account, source_hash)).rowcount
                if done:
                    continue
                texts = {}
            db.execute("INSERT OR REPLACE INTO notes (stamp, state, volatile, row, head, account, source_hash, " + ", ".join(FIELDS)
                       + ") VALUES (" + ", ".join("?" * (7 + len(FIELDS))) + ")",
                       (*fixed, account, source_hash, *(str(texts.get(field) or "") for field in FIELDS)))
        db.commit()

    # ---- what changed ----

    @staticmethod
    def _listing(folder) -> dict[str, str]:
        found = {}
        try:
            with os.scandir(folder) as rows:
                for row in rows:
                    if _HASH_NAME.match(row.name):
                        at = row.stat()
                        found[row.name[:64]] = f"{at.st_mtime_ns}:{at.st_size}"
        except FileNotFoundError:
            pass
        return found

    def _direct(self, key: str) -> str:
        """The note's own files as they are now (ensure): the same facts a listing gives, read file by file."""
        parts = []
        for folder in self.dirs:
            try:
                at = os.stat(os.path.join(folder, key + ".json"))
                parts.append(f"{at.st_mtime_ns}:{at.st_size}")
            except OSError:
                parts.append("")
        return "|".join(parts)

    def _scan(self, account: str, groups: dict, sigs: dict, dirs) -> None:
        began = time.monotonic()
        self.dirs = [str(folder) for folder in dirs]
        listings = [self._listing(folder) for folder in dirs]
        stamps = {key: "|".join([sigs[key], *(listing.get(key, "") for listing in listings)]) for key in groups}
        now = time.monotonic()
        gone = [key for key in self.entries if key not in groups]
        if gone:
            db = self._open()
            db.executemany("DELETE FROM notes WHERE account = ? AND source_hash = ?", [(account, key) for key in gone])
            db.commit()
            for key in gone:
                self.entries.pop(key, None)
                self.queue.pop(key, None)
        self.groups, self.stamps = groups, stamps
        self.listed = {key: "|".join(listing.get(key, "") for listing in listings) for key in groups}
        for key in groups:
            if self._stale(key, now):
                self.queue.setdefault(key)
        for key in [key for key in self.queue if key not in groups]:
            self.queue.pop(key, None)
        if self.text_wanted and now - self.text_wanted > TEXT_IDLE:
            self.text_wanted, self.text_all = 0.0, False
            for entry in self.entries.values():
                entry.norm = None
        self.scanned_at = time.monotonic()
        self.scan_took = self.scanned_at - began

    def _stale(self, key: str, now: float) -> bool:
        entry = self.entries.get(key)
        if entry is None:
            return True
        if entry.state == "unread":   # a note that could not be read: tried again when its files change, or after a while
            return entry.stamp != self.stamps.get(key) or now - entry.checked > UNREAD_AFTER
        if entry.stamp != self.stamps.get(key):
            return True
        return entry.volatile and now - entry.checked > VOLATILE_AFTER

    # ---- building ----

    def _built(self, key: str, build, fail: bool = False):
        """One note, read now. -> (Entry, texts or None) or None when it is gone from the board meanwhile."""
        group, stamp = self.groups.get(key), self.stamps.get(key)
        if group is None or stamp is None:
            return None
        old = self.entries.get(key)
        try:
            made = build(group, old.head if old is not None else None)
        except Exception:  # noqa: BLE001 - one note that cannot be read: counted, never an empty answer
            if fail:
                raise
            entry = Entry(stamp, "unread", old.row if old is not None else {}, old.head if old is not None else {},
                          False, time.monotonic(), old.norm if old is not None else None)
            return entry, None
        texts = made.get("texts")
        busy = texts is None
        entry = Entry(stamp + ("|busy" if busy else ""), "busy" if busy and old is None else "ok", made["row"], made["head"],
                      made.get("volatile"), time.monotonic(), old.norm if busy and old is not None else None)
        if not busy and self.text_wanted:
            entry.norm = _joined(texts)
        elif entry.norm is None:
            self.text_all = False
        return entry, texts

    def _keep(self, account: str, made) -> None:
        with self.lock:
            if self.account != account:
                return
            fresh = [(key, entry, texts) for key, entry, texts in made if key in self.groups]
            self._write(account, fresh)
            for key, entry, _texts in fresh:
                self.entries[key] = entry
                self.queue.pop(key, None)

    def ensure(self, account: str, groups, build) -> None:
        """The notes of the page that is answered, compared with their own files now."""
        now = time.monotonic()
        todo = []
        with self.lock:
            if self.account != account:
                return
            for key in groups:
                if key not in self.groups:
                    continue
                entry, direct = self.entries.get(key), self._direct(key)
                # Current: built from what the last listing saw, and the files are still that (or this very
                # state of the files was built here since the listing).
                if (entry is None or entry.state != "ok" or entry.stamp != self.stamps.get(key) or entry.volatile
                        or not entry.row or (direct != self.listed.get(key) and direct != entry.direct)):
                    todo.append((key, direct))
        made = []
        for key, direct in todo:
            found = self._built(key, build, fail=True)
            if found is not None:
                if not found[0].stamp.endswith("|busy"):
                    found[0].direct = direct
                made.append((key, *found))
        if made:
            self._guarded(lambda: self._keep(account, made))

    def _run(self, account: str) -> None:
        try:
            while True:
                with self.lock:
                    if self.account != account:
                        return
                    wanted = []
                    if self.text_due:   # the texts first: they are quick, and a search is waiting for them
                        wanted = [k for k, entry in self.entries.items() if entry.norm is None and entry.state == "ok"][:200]
                        self.text_due = bool(wanted)
                        self.text_all = not wanted and bool(self.text_wanted)
                    key = None if wanted else next(iter(self.queue), None)
                    if key is None and not wanted:
                        return
                    build = self.build
                if wanted:
                    self._texts(account, wanted)
                else:
                    found = self._built(key, build)
                    with self.lock:
                        self.queue.pop(key, None)
                    if found is not None:
                        self._keep(account, [(key, *found)])
        except sqlite3.Error:
            with self.lock:
                self._drop_file()
                self.failed_at = time.monotonic()
        except Exception:  # noqa: BLE001 - the board answers without the index; the next look starts it again
            with self.lock:
                self.failed_at = time.monotonic()
        finally:
            with self.lock:
                self.worker = None
                self.idle.set()

    def _texts(self, account: str, keys) -> None:
        with self.lock:
            if self.account != account:
                return
            rows = self._open().execute(
                "SELECT source_hash, " + ", ".join(FIELDS) + " FROM notes WHERE account = ? AND source_hash IN ("
                + ", ".join("?" * len(keys)) + ")", (account, *keys)).fetchall()
        made = {row[0]: _joined(dict(zip(FIELDS, row[1:]))) for row in rows}
        with self.lock:
            if self.account != account:
                return
            for key in keys:
                entry = self.entries.get(key)
                if entry is not None and entry.norm is None:
                    entry.norm = made.get(key, "")

    def _kick(self, account: str) -> None:
        if self.worker is None and (self.queue or self.text_due):
            self.idle.clear()
            self.worker = threading.Thread(target=self._run, args=(account,), name="note-index", daemon=True)
            self.worker.start()

    def _guarded(self, work):
        """Runs work(); an index file that cannot be used is dropped and the work tried once more on a new one."""
        try:
            return work()
        except sqlite3.Error:
            with self.lock:
                self._drop_file()
            return work()

    # ---- one look ----

    def look(self, account: str, groups: dict, sigs: dict, dirs, build, mark, text: bool, wait: float) -> Look:
        now = time.monotonic()
        with self.lock:
            if self.failed_at and now - self.failed_at < FAILED_AFTER:
                return Look(None, account, "failed", 0, 0)
            self.failed_at = 0.0
            self.build = build

            def refresh():
                self._load(account)
                if (mark != self.scan_mark or groups.keys() != self.groups.keys()
                        or now - self.scanned_at > max(SCAN_EVERY, SCAN_SHARE * self.scan_took)):
                    self._scan(account, groups, sigs, dirs)
                    self.scan_mark = mark

            try:
                self._guarded(refresh)
            except (sqlite3.Error, OSError, ValueError):
                self._drop_file()
                self.failed_at = now
                return Look(None, account, "failed", 0, 0)
            if text:
                self.text_wanted = now
                self.text_due = self.text_due or not self.text_all
            self._kick(account)
            idle = self.idle
        if wait > 0:
            idle.wait(wait)
        with self.lock:
            if self.failed_at:
                return Look(None, account, "failed", 0, 0)
            left = len(self.queue) + (sum(1 for entry in self.entries.values() if entry.norm is None and entry.state == "ok")
                                      if text and not self.text_all else 0)
            # Counted for a search only (nothing else says it): the notes whose text could not be used.
            unread = sum(1 for key in groups if key not in self.queue
                         and (self.entries.get(key) is None or self.entries[key].state != "ok")) if text else 0
            return Look(self, account, "building" if left else "ready", left, unread)

    def pieces(self, account: str, hashes, wanted) -> dict:
        keys = [key for key in hashes if key in self.entries]
        if not keys:
            return {}
        try:
            with self.lock:
                if self.account != account:
                    return {}
                rows = self._open().execute(
                    "SELECT source_hash, " + ", ".join(FIELDS) + " FROM notes WHERE account = ? AND source_hash IN ("
                    + ", ".join("?" * len(keys)) + ")", (account, *keys)).fetchall()
        except sqlite3.Error:
            return {}   # the rows are still drawn; only the piece of text is missing
        found = {}
        for row in rows:
            piece = piece_of(dict(zip(FIELDS, row[1:])), wanted)
            if piece:
                found[row[0]] = piece
        return found


def _index(state_dir: Path) -> _Index:
    key = str(Path(state_dir))
    with _INDEXES_LOCK:
        if key not in _INDEXES:
            _INDEXES[key] = _Index(Path(state_dir))
        return _INDEXES[key]


def look(state_dir, account, groups, sigs, dirs, build, mark=None, *, text=False, wait=0.0) -> Look:
    """The index of this folder's notes for `account`, brought up to what the files say now.

    groups: {source_hash: the board's group} of every note on the board; sigs: {source_hash: what of its capture
    rows decides the row}; dirs: the folders whose `<hash>.json` files decide a row or its text; build(group,
    last_head) -> {"row", "head", "volatile", "texts"} (texts None: the note is being written, keep the last
    texts), raising when the note cannot be read; mark: anything that changes when the board's rows change (a look
    with a new mark lists the folders even inside SCAN_EVERY); text: this look searches, so the texts are brought
    into memory; wait: seconds to wait for work that is going.
    account None (accounts are not managed here) is its own index.
    """
    key = "-" if account is None else "a:" + str(account)
    return _index(Path(state_dir)).look(key, groups, sigs, dirs, build, mark, text, wait)


# ---- the piece of text around a find ----

PIECE_BEFORE, PIECE_AFTER = 5, 70        # letters shown before and after the find in the row: few before, so the
                                         # found letters stay in sight in a narrow title cell (the cell cuts the rest)
WHOLE_BEFORE, WHOLE_AFTER = 60, 220      # the same for the tooltip


def _tidy(text: str) -> str:
    return _SPACE.sub(" ", text)


def _span(raw: str, word: str):
    """(start, end) in raw of the first place whose searched form is word, or None."""
    found = re.search(r"\s*".join(re.escape(letter) for letter in word), raw, re.IGNORECASE)
    if found:
        return found.start(), found.end()
    # Letters whose searched form differs from themselves (full-width letters, ㈜, ß …): one letter at a time.
    letters, places = [], []
    for index, letter in enumerate(raw):
        for part in unicodedata.normalize("NFKC", letter).casefold():
            if not part.isspace():
                letters.append(part)
                places.append(index)
    at = "".join(letters).find(word)
    return (places[at], places[at + len(word) - 1] + 1) if at >= 0 else None


def piece_of(texts: dict, wanted: list[str]) -> dict | None:
    """The text around the first find that the row itself does not show: {"where", "file", "before", "hit", "after",
    "whole"}; None when every word is in the title or the people cells (or nowhere: the texts changed meanwhile).
    The words are taken in the order given; the places in PIECE_ORDER."""
    shown = "\n".join(norm(texts.get(field)) for field in SHOWN_IN_ROW)
    for word in wanted:
        if word in shown:
            continue
        for field in PIECE_ORDER:
            raw = str(texts.get(field) or "")
            if word not in norm(raw):
                continue
            span = _span(raw, word)
            if span is None:
                return {"where": field, "file": "", "before": "", "hit": "", "after": _tidy(raw[:PIECE_AFTER]).strip(),
                        "whole": _tidy(raw[:WHOLE_AFTER]).strip()}
            start, end = span
            return {
                "where": field,
                # The attachment whose text holds the find (attach: "[첨부파일: name]" stands before each file's text).
                "file": (_FILE_HEAD.findall(raw, 0, start) or [""])[-1] if field == "attach" else "",
                "before": ("…" if start > PIECE_BEFORE else "") + _tidy(raw[max(0, start - PIECE_BEFORE):start]).lstrip(),
                "hit": _tidy(raw[start:end]),
                "after": _tidy(raw[end:end + PIECE_AFTER]).rstrip() + ("…" if len(raw) > end + PIECE_AFTER else ""),
                "whole": ("…" if start > WHOLE_BEFORE else "") + _tidy(raw[max(0, start - WHOLE_BEFORE):end + WHOLE_AFTER]).strip()
                         + ("…" if len(raw) > end + WHOLE_AFTER else ""),
            }
    return None
