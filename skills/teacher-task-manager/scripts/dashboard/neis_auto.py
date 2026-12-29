"""NEIS-AUTO-01: what the 월별 출결 나이스 자동 입력 screen asks for. One browser and one job at a time, in memory only.

open    the program's own Edge (or Chrome) on the portal; the teacher signs in there
read    the table of each asked day, for the comparison the screen works out (neis-check.js, no AI)
enter   the days without a mismatch: enter, [저장], then read the day again. Before [저장] every value that was in the
        table at the comparison must still be there, sign for sign, and nobody else's row may differ: what NEIS already
        holds is never changed (owner 2026-12-16), so a page that changed such a value is not saved. A day the screen
        marked `close` (the teacher chose 「마감까지 하기」, owner 2026-12-16) is then closed with [출결마감] and read once
        more; only a day before today, and only when the rest of the class's table is as it was compared. 마감취소 is
        never pressed.
restore NEIS-KEEP-01: rows this program entered go back to what NEIS held before that entry. The day is read again first:
        only when it is open and each row is still exactly what our entry left, sign for sign, is anything typed. Before
        [저장] each row must equal its earlier state, sign for sign, with 구분, 종류 and 사유, and nobody else's row may differ;
        after [저장] the day is read and compared the same way.
show    NEIS-FIX-01: put the page on one day with one student's row in view, for the result window. It types the date and
        presses 조회 as read does and turns the table with the mouse wheel; it never presses 저장, a cell or a window's
        button, and never brings the browser to the front. It does not leave a day whose table holds something the
        teacher has not saved (UNSAVED), nor a day the program has not read (ELSEWHERE), unless the teacher confirmed
        (force). read with guard looks at the page the same way before its first date is typed.
The first thing that is not as expected stops the job; the answer says which days are done. Nothing is sent again by itself.
"""
from __future__ import annotations

import datetime
import hashlib
import json
import os
import re
import threading
import time
from pathlib import Path

from dashboard import neis_browser
from dashboard.neis_browser import NeisError

# Until the owner opens the feature to everyone. NEIS-ON-ACCOUNT-01 (owner 2026-12-29 「학교 노트북으로는 나이스 자동 입력이
# 안돼 … 저번에도 똑같은 문제」): the switch used to be a file put on each PC by hand, so every new PC started without the
# feature. It now goes with the account: a sign-in the server names as the head administrator writes ACCOUNT_SWITCH into
# that account's folder (switch_on), and the feature is there on every PC that account uses. SWITCH in the program's
# data folder still switches it on for the whole PC. Two names, because a PC's first account uses the data folder itself.
SWITCH = "neis-auto.on"
ACCOUNT_SWITCH = "neis-auto-account.on"
ENTERED = "neis-entered.json"   # SHEET-NEIS-COL-01: in the signed-in account's own folder on this PC
_FILE = threading.Lock()
CHECKS = "neis-checks"      # NEIS-LOG-01: one file per comparison, in the signed-in account's own folder on this PC
KEEP_CHECKS = 60
_CHECK_ID = re.compile(r"^\d{8}-\d{6}-\d{3}$")


def available(root, folder) -> bool:
    return os.environ.get("TM_NEIS_AUTO") == "1" or (Path(root) / SWITCH).is_file() or (Path(folder) / ACCOUNT_SWITCH).is_file()


def switch_on(folder) -> None:
    """Kept as a file, so the feature stays while the server cannot be asked. Never stops the sign-in it is part of."""
    try:
        path = Path(folder) / ACCOUNT_SWITCH
        if path.parent.is_dir() and not path.exists():
            path.touch()
    except OSError:
        pass   # tried again at the next status read


def entered(folder) -> dict:
    """SHEET-NEIS-COL-01: {"date|n|name": {"src", "at"}} of the student-days this program entered in NEIS and read back
    equal after [저장]. No file yet = nothing entered; a file that cannot be read raises (it is never taken for empty)."""
    path = Path(folder) / ENTERED
    if not path.exists():
        return {}
    rows = json.loads(path.read_text(encoding="utf-8")).get("rows")
    if not isinstance(rows, dict):
        raise ValueError("neis-entered")
    return rows


def record(folder, date: str, items: list[dict]) -> None:
    """SHEET-NEIS-COL-01: called when a day was read back equal after [저장] (state saved), never before. src is the text
    of the sheet's rows the item was made from (neis-check.js src); an item without one is not recorded."""
    with _FILE:
        rows = entered(folder)
        at = datetime.datetime.now().astimezone().isoformat(timespec="seconds")
        for item in items:
            if isinstance(item.get("src"), str) and item["src"]:
                rows[f"{date}|{item['n']}|{item['name']}"] = {"src": item["src"], "at": at}
        path = Path(folder) / ENTERED
        part = path.with_name(path.name + ".part")
        part.write_text(json.dumps({"v": 1, "rows": rows}, ensure_ascii=False), encoding="utf-8")
        os.replace(part, path)


def _check_path(folder, cid) -> Path:
    if not isinstance(cid, str) or not _CHECK_ID.match(cid):
        raise ValueError("neis-check-id")
    return Path(folder) / CHECKS / f"{cid}.json"


def keep_check(folder, log: dict) -> dict:
    """NEIS-LOG-01 (owner 2026-12-18: a comparison must stay, kept by the date and time it ran, so the screen can be left
    and the work picked up again): the screen's record of one comparison, written whole each time it changes (the days
    read, then what was entered). Its id is the time the comparison started (20261218-143205-123). The oldest go past
    KEEP_CHECKS."""
    if not isinstance(log, dict):
        raise ValueError("neis-check")
    path = _check_path(folder, log.get("id"))
    text = json.dumps(log, ensure_ascii=False)
    if len(text) > 8_000_000:
        raise ValueError("neis-check-size")
    with _FILE:
        path.parent.mkdir(parents=True, exist_ok=True)
        part = path.with_name(path.name + ".part")
        part.write_text(text, encoding="utf-8")
        os.replace(part, path)
        for old in sorted(path.parent.glob("*.json"))[:-KEEP_CHECKS]:
            old.unlink(missing_ok=True)
    return {"id": log["id"]}


def checks(folder) -> list[dict]:
    """NEIS-LOG-01: the kept comparisons, newest first, each without its rows (head only). A file that cannot be read is
    listed as such, never left out."""
    out = []
    for path in sorted((Path(folder) / CHECKS).glob("*.json"), reverse=True):
        cid = path.stem
        if not _CHECK_ID.match(cid):
            continue
        try:
            log = json.loads(path.read_text(encoding="utf-8"))
            out.append({"id": cid, **(log.get("head") if isinstance(log.get("head"), dict) else {})})
        except (OSError, ValueError):
            out.append({"id": cid, "broken": True})
    return out


def check(folder, cid) -> dict:
    return json.loads(_check_path(folder, cid).read_text(encoding="utf-8"))


def signature(state: dict) -> str:
    """The class's table as it was compared. A day whose table changed since is not entered."""
    rows = [[r.get("n"), r.get("name"), r.get("close"), r.get("reason"), sorted(r["marks"].items())] for r in state["rows"]]
    return hashlib.sha256(json.dumps([state["cols"], rows], ensure_ascii=False).encode()).hexdigest()[:24]


class NeisAuto:
    def __init__(self, portal: str = neis_browser.PORTAL, neis: str = neis_browser.NEIS_HOST):
        self._portal, self._neis = portal, neis
        self._lock = threading.RLock()
        self._browser = None
        self._job: dict = {}
        self._stop = threading.Event()
        self._thread = None
        self._no = 0        # NEIS-FIX-01: every job has a number, counted for as long as the program runs
        # NEIS-FIX-01: per browser, {ISO day: {row number: row}}: the table of each day as the program last read it whole.
        self._known: dict = {}
        # {ISO day: the page's count of the teacher's own saves (WATCH_JS n) when a difference was last found there}
        self._found: dict = {}

    # ---- the browser

    def open(self, profile_root, choice: str = "") -> dict:
        """choice: Edge or Chrome, as the teacher picked it; without one Edge first, then Chrome."""
        with self._lock:
            if self._browser and not self._browser.dead:
                self._front()
                return self.state()
            found = [b for b in neis_browser.browsers() if not choice or b[0] == choice]
            if not found:
                raise NeisError("NO_BROWSER")
            error = None
            for name, exe in found:
                try:
                    browser = neis_browser.Browser(name, exe, Path(profile_root) / f"neis-{name.lower()}", self._portal)
                    browser.call("Browser.getVersion", timeout=20)
                except NeisError as caught:
                    error = caught
                    continue
                self._browser, self._job, self._known, self._found = browser, {}, {}, {}
                return self.state()
            raise error or NeisError("BROWSER_START")

    def _front(self):
        page = next(iter(self._neis_pages() or self._browser.pages()), None)
        if page:
            self._browser.call("Target.activateTarget", {"targetId": page["targetId"]})

    def _neis_pages(self) -> list[dict]:
        return [p for p in self._browser.pages() if self._is_neis(p.get("url", ""))]

    def _is_neis(self, url: str) -> bool:
        """NEIS-URL-01 (owner 2026-12-18: teachers usually reach NEIS as goe.neis.go.kr, without /jsp/main.jsp): the NEIS
        first screen is either .../jsp/main.jsp or the host's own address. The host alone counts only where the portal is
        another host (the practice NEIS serves its portal at its root). Whether the page is ready is still decided by
        open_attendance (NEIS-SLOW-01)."""
        if not url.startswith(self._neis):
            return False
        rest = url[len(self._neis):].split("#", 1)[0].split("?", 1)[0]
        return "main.jsp" in url or (rest in ("", "index.jsp") and self._neis != self._portal)

    # NEIS-PORTAL-PRESS-01 (owner 2026-12-21 「업무포털 들어오면 바로 나이스 버튼 너가 인식해서 그걸 누르는것부터 시작해야할거같아.
    # 로그인만 마치면 바로 자동으로 처리해준다는 인식」): once the teacher is signed in to the portal (its page shows a
    # 로그아웃 or Logout of its own), the program presses the portal's own 「나이스」 menu once for this browser, with a real
    # mouse event, so NEIS opens without a press of the teacher. Nothing else on the portal is pressed. Looked at no more than
    # every 2 s; a page where it is not found is left alone.
    PORTAL_JS = r"""(() => {
      const shown = e => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
      const text = e => (e.textContent || '').replace(/\s+/g, '').trim();
      const all = [...document.querySelectorAll('a,button,[role=link],[role=button],[role=menuitem]')].filter(shown);
      const out = all.some(e => /^(로그아웃|Logout)$/i.test(text(e)) || /^(로그아웃|Logout)$/i.test((e.getAttribute('aria-label') || '').trim()));
      if (!out) return { signed: false };
      const neis = all.filter(e => text(e) === '나이스');
      if (neis.length !== 1) return { signed: true, found: neis.length };
      neis[0].scrollIntoView({ block: 'nearest' });
      const r = neis[0].getBoundingClientRect();
      return { signed: true, found: 1, x: r.left + r.width / 2, y: r.top + r.height / 2 };
    })()"""

    def _portal_press(self):
        browser = self._browser
        if getattr(browser, "_neis_pressed", False) or time.monotonic() < getattr(browser, "_portal_look", 0):
            return
        browser._portal_look = time.monotonic() + 2
        page = next((p for p in browser.pages() if p.get("url", "").startswith(self._portal) and not self._is_neis(p.get("url", ""))), None)
        if not page or self._job.get("status") == "running":
            return
        session = browser.attach(page["targetId"])
        try:
            out = browser.call("Runtime.evaluate", {"expression": self.PORTAL_JS, "returnByValue": True}, session)
            spot = (out.get("result") or {}).get("value") or {}
            if spot.get("found") != 1 or "x" not in spot:
                return
            browser._neis_pressed = True
            for kind in ("mousePressed", "mouseReleased"):
                browser.call("Input.dispatchMouseEvent",
                             {"type": kind, "x": spot["x"], "y": spot["y"], "button": "left", "clickCount": 1}, session)
        finally:
            try:
                browser.call("Target.detachFromTarget", {"sessionId": session}, timeout=5)
            except NeisError:
                pass

    def state(self, stands: bool = False) -> dict:
        """stands (NEIS-FIX-01): the answer also says where NEIS stands right now (_where), so that the result window
        never names a day NEIS has left. None while a job runs: looked at before and after the read, because a job may
        have started meanwhile."""
        browser = self._browser
        phase, name = "closed", ""
        if browser and not browser.dead:
            name = browser.name
            try:
                phase = "ready" if self._neis_pages() else "signin"
                if phase == "signin":
                    self._portal_press()
            except NeisError:
                phase = "closed"
        job = dict(self._job)
        out = {"phase": phase, "browser": name, "browsers": [b[0] for b in neis_browser.browsers()], "job": job}
        if stands:
            where = None
            if phase == "ready" and job.get("status") != "running":
                where = self._where(browser)
                if self._job.get("status") == "running":
                    where = None
            out["stands"] = where
        return out

    def _where(self, browser):
        """NEIS-FIX-01 (C6): {"day", "clean"} of the page as it is now, or None when it cannot be told (loading, a
        window open, no answer, any error, a table without a readable heading). day: the day of the table's heading;
        of an empty table the date field's (NEIS keeps the old heading over a day without classes); "" when the page on
        screen is not the attendance page. clean: False when a drawn row is neither as the program last read it nor as
        it stood at the teacher's own last [저장] (the comparison of _guard, on the rows drawn only: the table is never
        turned here); True when none differs and either the rows drawn are the whole table, or the teacher has pressed
        [저장] on this table since a difference was last found on that day (_found: NEIS draws only the rows in view, so
        the row that was put right may be out of sight); None otherwise. The look itself presses, types and turns
        nothing (neis_browser.look)."""
        try:
            pages = self._neis_pages()
            if not pages:
                return None
            seen = neis_browser.look(browser, pages[0]["targetId"])
            state, known, found, own = seen["state"], self._known, self._found, seen["own"]
            if state["loading"] or state["dialog"]:
                return None
            if not state["attendance"]:
                return {"day": "", "clean": None}
            head = (state.get("head") or {}).get("date") or ""
            if not state["rows"]:
                head = state["date"]
            if not re.match(r"^\d{4}\.\d{2}\.\d{2}\.$", head):
                return None
            day = head.rstrip(".").replace(".", "-")
            if not state["rows"] or day not in known:
                return {"day": day, "clean": None}
            saved = day in found and own["day"] == head and own["n"] > found[day]
            # After such a save, a row that was not drawn at that press has no note of it (an older note of the row may
            # be from before it was changed): it was saved with the rest, and whether it was touched again cannot be
            # told from here (None, never False; _guard stays strict).
            noted = {r["row"] for r in own["rows"] if r.get("at") == own["n"]}
            if self._unsaved([r for r in state["rows"] if not saved or r["row"] in noted], known[day], own, head):
                found[day] = own["n"]
                return {"day": day, "clean": False}
            if saved and self._unsaved(state["rows"], known[day], own, head):
                return {"day": day, "clean": None}
            drawn = {r["row"] for r in state["rows"]}
            whole = drawn == set(known[day]) and (not state.get("total") or len(drawn) == state["total"])
            return {"day": day, "clean": True if whole or saved else None}
        except Exception:       # asked every 2 s: whatever went wrong, the answer is "cannot tell"
            return None

    def close(self):
        self._stop.set()
        with self._lock:
            browser, self._browser = self._browser, None
            self._job, self._known, self._found = {}, {}, {}
        if browser and not browser.dead:
            browser.close()

    # ---- jobs

    def _start(self, kind: str, total: int, work, whole_days: bool = False, opened: bool = True, at: str = "") -> dict:
        """whole_days: [멈추기] is looked at between two days only, so a day is never left half entered or with a save
        or a closing whose result was not read. opened=False: the work gets to the attendance page itself.
        NEIS-FIX-01: a running show gives way to whatever is asked next: it is told to stop (CANCELLED) and the new job
        starts at once, its own thread waiting for the old one to end before it touches the page (a move that has begun
        is done whole, however slow NEIS is), so two jobs never work on the page at once and the newest wish is never
        lost. A job that was itself stopped while it waited ends as CANCELLED without having touched the page. A
        running read or enter never gives way (BUSY). job["no"] tells the screen which job an answer is about."""
        with self._lock:
            if self._job.get("status") == "running" and self._job.get("kind") != "show":
                raise NeisError("BUSY")
            if not self._browser or self._browser.dead:
                raise NeisError("BROWSER_CLOSED")
            pages = self._neis_pages()
            if not pages:
                raise NeisError("SIGN_IN")
            old = None
            if self._job.get("status") == "running":
                self._stop.set()
                old = self._thread
            self._stop = stop = threading.Event()
            self._no += 1
            job = self._job = {"no": self._no, "kind": kind, "status": "running", "done": 0, "total": total, "at": at,
                               "result": [], "error": None}
            browser = self._browser

            def run():
                if old:
                    old.join()
                try:
                    if stop.is_set():
                        raise NeisError("CANCELLED")
                    session = browser.attach(pages[0]["targetId"])
                    page = neis_browser.NeisPage(browser, session, (lambda: False) if whole_days else stop.is_set)
                    page.stop_asked = stop.is_set
                    try:
                        if opened:
                            page.open_attendance()
                        work(page, job)
                    finally:
                        try:
                            browser.call("Target.detachFromTarget", {"sessionId": session}, timeout=5)
                        except NeisError:
                            pass
                    job["status"] = "done"
                except NeisError as error:
                    job.update(status="stopped", error={"code": error.code, "detail": error.detail[:200]})
                except Exception as error:  # a bug must end the job, never leave it running
                    job.update(status="stopped", error={"code": "PROGRAM", "detail": type(error).__name__})

            self._thread = threading.Thread(target=run, name="neis-job", daemon=True)
            self._thread.start()
            return self.state()

    def cancel(self) -> dict:
        self._stop.set()
        return self.state()

    @staticmethod
    def _class(state: dict, grade: str, cls: str):
        # NEIS-SLOW-01 (owner 2026-12-18): NEIS that has not filled in its grade or class after the wait in
        # open_attendance did not answer; that is not another class.
        if grade and cls and not (state["grade"] and state["cls"]):
            raise NeisError("LOADING")
        if not grade or not cls or state["grade"] != str(grade) or state["cls"] != str(cls):
            raise NeisError("OTHER_CLASS", f"{state['grade']}-{state['cls']}")

    # ---- NEIS-FIX-01: what the teacher did by hand in NEIS and has not saved is never lost

    @staticmethod
    def _key(row: dict) -> list:
        return [row.get("n"), row.get("name"), row.get("close") or "", row.get("reason") or "",
                sorted((c, v) for c, v in row["marks"].items() if v)]

    def _table(self, state: dict) -> dict:
        return {r["row"]: self._key(r) for r in state["rows"]}

    @staticmethod
    def _stands(state: dict, iso: str) -> bool:
        """The table of that day is what the page shows. The table's day is the one of its heading, not the date field
        (the field may hold a date somebody typed and did not ask for)."""
        return bool(state["rows"]) and not state["loading"] and not state["dialog"] \
            and (state.get("head") or {}).get("date") == iso.replace("-", ".") + "."

    def _unsaved(self, rows: list, read: dict, own: dict, head: str) -> bool:
        """A row among `rows` that is neither as the program last read it on that day (read) nor as it stood at the
        teacher's own last press on [저장] (own, when it is about the table of the heading `head`)."""
        mine = {r["row"]: self._key(r) for r in own["rows"]} if own["day"] == head else {}
        return any(self._key(row) not in (read.get(row["row"]), mine.get(row["row"])) for row in rows)

    def _guard(self, page, known: dict, found: dict):
        """Before the program asks NEIS for a day (which throws away what is in the table): UNSAVED when the table on
        screen is neither what the program last read on that day nor what stood there at the teacher's own last press on
        [저장] (WATCH_JS); ELSEWHERE when it is a day the program has not read in this browser, so it cannot tell. The
        detail is the ISO day on screen. An empty table and a day closed in NEIS ([저장] cannot be pressed) hold nothing to
        lose. The rows drawn are looked at first; the table is turned (whole) only when they are all as remembered."""
        state = page.until(lambda: (now := page.state()) and not now["loading"] and now, "LOADING", neis_browser.SLOW_DAY)
        if state["dialog"]:
            raise NeisError("DIALOG", state["dialog"].get("says") or state["dialog"]["text"])
        if not state["rows"] or not state["canSave"]:
            return
        head = (state.get("head") or {}).get("date") or ""
        on = head.rstrip(".").replace(".", "-")
        if on not in known:
            raise NeisError("ELSEWHERE", on)
        own = page.own()
        if self._unsaved(state["rows"], known[on], own, head) or self._unsaved(page.whole(on, state)["rows"], known[on], own, head):
            found[on] = own["n"]
            raise NeisError("UNSAVED", on)

    def show(self, day: str, n: str, name: str, grade: str, cls: str, force: bool = False) -> dict:
        """NEIS-FIX-01 (owner 2026-12-24 「팝업에서 월별출결 시트도 추가로 띄워주면서 나이스도 해당 날짜로 이동하면 좋겠는데」):
        the page on `day` with the row of student n, name in view. job: done 1 once NEIS stands on the day.
        A window that is open on the attendance page stops it at once (DIALOG with the window's words): the teacher is
        in the middle of something. The asked day already on screen: nothing is typed or asked for, the table is only
        turned. Otherwise the guard (not with force: the teacher confirmed), then the date and 조회 as read does. A table
        that could not be read whole once the day is on screen (TABLE_PART) does not fail the move; that day is then not
        remembered. A student who is not in the table does not fail it either."""
        if not re.match(r"^\d{4}-\d{2}-\d{2}$", day):
            raise NeisError("DATE")
        known, found = self._known, self._found

        def work(page, job):
            try:
                state = page.state()
            except NeisError as error:      # right after the sign-in the page may not answer yet
                if error.code not in ("PAGE_GONE", "PAGE_CHANGED"):
                    raise
                state = {"attendance": False}
            if state["attendance"] and state["dialog"]:
                raise NeisError("DIALOG", state["dialog"].get("says") or state["dialog"]["text"])
            if not (state["attendance"] and self._stands(state, day)):
                page.open_attendance()
                state = page.state()
            self._class(state, grade, cls)
            if not self._stands(state, day):
                if not force:
                    self._guard(page, known, found)
                found.pop(day, None)
                try:
                    # A stop (giving way, [취소]) is not looked at inside the move itself.
                    known[day] = self._table(page.through(lambda: page.go(day, fresh=True)))
                except NeisError as error:
                    if error.code != "TABLE_PART" or not self._stands(page.state(), day):
                        raise
                    known.pop(day, None)
            job["done"] = 1
            page.watch()
            if n and name:
                try:
                    page.show_row(n, name)
                except NeisError as error:
                    if error.code not in ("STUDENT", "TABLE_PART"):
                        raise

        return self._start("show", 1, work, opened=False, at=day)

    def read(self, days: list[str], grade: str, cls: str, guard: bool = False) -> dict:
        """guard (NEIS-FIX-01, the result window's 「… 다시 자동 입력」): before the first date is typed the page is looked
        at as show does (_guard); UNSAVED or ELSEWHERE stops the job with nothing pressed."""
        days = sorted({str(d) for d in days})
        known, found = self._known, self._found

        def work(page, job):
            self._class(page.state(), grade, cls)
            if guard:
                self._guard(page, known, found)
            for day in days:
                job["at"] = day
                state = page.go(day, fresh=True)
                known[day] = self._table(state)
                found.pop(day, None)
                job["result"].append({"date": day, "cols": state["cols"] if state["rows"] else [], "rows": state["rows"],
                                      "closed": bool(state["rows"]) and not state["canSave"], "sig": signature(state)})
                job["done"] += 1
            # NEIS-EMPTY-01: several days asked for and not one student read on any of them: the page was not read.
            if len(days) > 1 and not any(d["rows"] for d in job["result"]):
                raise NeisError("TABLE_PART", days[0])

        return self._start("read", len(days), work)

    @staticmethod
    def _others(state: dict, items: list[dict]) -> list:
        """The rows of everybody this run does not enter, as they are compared before a closing."""
        mine = {(i["n"], i["name"]) for i in items}
        return [[r.get("n"), r.get("name"), r.get("close"), r.get("reason"), sorted(r["marks"].items())]
                for r in state["rows"] if (r.get("n"), r.get("name")) not in mine]

    @staticmethod
    def _signs(page, before: dict, now: dict, items: list[dict], day: str, code: str):
        """In the rows this run enters, every cell that had a sign at the comparison (a subject teacher's 「/」 or 「Ø」)
        still has that very sign. What NEIS already holds is never changed (owner 2026-12-16)."""
        for item in items:
            was, row = page.row(before, item["n"], item["name"]), page.row(now, item["n"], item["name"])
            if item.get("was"):
                # NEIS-HOMEROOM-FIX-01: a homeroom entry TM puts right again draws its own sign in its cells; no marked
                # cell may become empty.
                if any(sign and not row["marks"].get(col) for col, sign in was["marks"].items()):
                    raise NeisError(code, f"{day} {item['n']}")
                continue
            if any(sign and row["marks"].get(col) != sign for col, sign in was["marks"].items()):
                raise NeisError(code, f"{day} {item['n']}")

    def enter(self, days: list[dict], grade: str, cls: str, saved=None) -> dict:
        """saved(date, items): told once for each day that was read back equal after [저장] (SHEET-NEIS-COL-01). A failure
        there never stops the job: the day is saved in NEIS all the same, and the sheet just shows no 「입력」 for it.
        days: [{date, sig, items, close}]. A day's answer: state changed | entering (stopped before [저장] was
        pressed) | unknown ([저장] was pressed and the day was not read again) | saved | same (nothing to enter), and
        close "" | unknown ([출결마감] was pressed and the day was not read again) | closed | changed (the table was not
        as compared, so it was left open)."""
        days = sorted(days, key=lambda d: d["date"])
        today = datetime.date.today().isoformat()
        known, found = self._known, self._found

        def work(page, job):
            self._class(page.state(), grade, cls)
            for day in days:
                if page.stop_asked():
                    raise NeisError("CANCELLED")
                job["at"] = day["date"]
                items = list(day.get("items") or [])
                out = {"date": day["date"], "state": "entering", "count": len(items), "close": ""}
                job["result"].append(out)
                state = page.go(day["date"], fresh=True)
                # NEIS-FIX-01: remembered as read, before anything is typed and again after the read-back: a day left
                # half typed, or saved with a result nobody read, differs from this on purpose (UNSAVED).
                known[day["date"]] = self._table(state)
                found.pop(day["date"], None)
                if signature(state) != day["sig"] or not state["canSave"]:
                    out["state"] = "changed"      # somebody marked or closed it since the comparison
                    job["done"] += 1
                    continue
                again = state
                if items:
                    for item in items:
                        page.enter(item)
                    # Before [저장]: nobody else's row differs from the comparison, and no sign that was there changed.
                    ready = page.whole(day["date"])
                    if self._others(ready, items) != self._others(state, items):
                        raise NeisError("NOT_AS_ENTERED", day["date"])
                    self._signs(page, state, ready, items, day["date"], "NOT_AS_ENTERED")
                    out["state"] = "unknown"          # from the press on [저장] until the day is read again
                    try:
                        page.save()
                    except NeisError as error:
                        if error.code == "SAVE":      # [저장] could not be pressed at all
                            out["state"] = "entering"
                        raise
                    again = page.go(day["date"], fresh=True)
                    known[day["date"]] = self._table(again)
                    for item in items:
                        row = page.row(again, item["n"], item["name"])
                        if (row.get("close") != item["cat"] + item["kind"] or (row.get("reason") or "") != item["reason"]
                                or {c for c, v in row["marks"].items() if v} != set(item["marks"])):
                            raise NeisError("NOT_SAVED", f"{day['date']} {item['n']}")
                    self._signs(page, state, again, items, day["date"], "NOT_SAVED")
                    out["state"] = "saved"
                    # NEIS-KEEP-01: the rows as our entry left them, sign for sign. restore types only over exactly this.
                    out["left"] = [{"n": i["n"], "name": i["name"], **self._holds(page.row(again, i["n"], i["name"]))} for i in items]
                    if saved:
                        try:
                            saved(day["date"], items)
                        except Exception:
                            pass
                else:
                    out["state"] = "same"
                # NEIS-NO-CLOSE-01 (owner 2026-12-21): 출결마감 is the homeroom teacher's own. TM saves only and never
                # presses [출결마감], whatever a day asks for.
                job["done"] += 1

        return self._start("enter", len(days), work, whole_days=True)

    @staticmethod
    def _holds(row: dict) -> dict:
        """What a student's row holds: the closing (구분+종류), the reason and every marked cell with its sign."""
        return {"close": row.get("close") or "", "reason": row.get("reason") or "", "marks": {c: v for c, v in row["marks"].items() if v}}

    def restore(self, days: list[dict], grade: str, cls: str, guard: bool = False, saved=None) -> dict:
        """NEIS-KEEP-01 (owner 2026-12-28 「되돌리고 싶은 항목이 있을 수 있잖아」, 「이대로 만들기」). days: [{date, items: [{n, name,
        was {cat, kind, reason, marks {cell: sign}, cols}, left {close, reason, marks}, src}]}]: was is what the row goes back to,
        left what our entry was read back as. A day's answer is one of enter's: changed (it is closed, or a row is not
        exactly `left`: nothing was typed) | entering (stopped before [저장]) | unknown ([저장] was pressed and the day was not
        read back equal) | saved. guard and saved as in read and enter. [출결마감] and [마감취소] are never pressed."""
        days = sorted(days, key=lambda d: d["date"])
        for day in days:
            if not re.match(r"^\d{4}-\d{2}-\d{2}$", str(day["date"])) or not day.get("items"):
                raise NeisError("PLAN", str(day["date"]))
            for item in day["items"]:
                was, left = item.get("was") or {}, item.get("left") or {}
                if not (was.get("cat") and was.get("kind") and was.get("marks") and left.get("close") and set(was["marks"]) <= set(left.get("marks") or {})):
                    raise NeisError("PLAN", f"{day['date']} {item.get('n')}")
        known, found = self._known, self._found

        def rows(state, items):
            """The asked students' rows, None when one is not in the table once."""
            try:
                return [self._holds(neis_browser.NeisPage.row(state, i["n"], i["name"])) for i in items]
            except NeisError:
                return None

        def back(item):
            was = item["was"]
            return {"close": was["cat"] + was["kind"], "reason": was["reason"], "marks": was["marks"]}

        def work(page, job):
            self._class(page.state(), grade, cls)
            if guard:
                self._guard(page, known, found)
            for day in days:
                if page.stop_asked():
                    raise NeisError("CANCELLED")
                iso, items = day["date"], day["items"]
                job["at"] = iso
                out = {"date": iso, "state": "entering", "count": len(items), "close": ""}
                job["result"].append(out)
                state = page.go(iso, fresh=True)
                known[iso] = self._table(state)
                found.pop(iso, None)
                if not state["rows"] or not state["canSave"] or any(state["cols"] != i["was"].get("cols") for i in items) or rows(state, items) != [{k: i["left"][k] for k in ("close", "reason", "marks")} for i in items]:
                    out["state"] = "changed"
                    job["done"] += 1
                    continue
                want = [back(i) for i in items]
                for item in items:
                    page.restore(item)
                ready = page.whole(iso)
                if self._others(ready, items) != self._others(state, items) or rows(ready, items) != want:
                    raise NeisError("NOT_AS_ENTERED", iso)
                out["state"] = "unknown"          # from the press on [저장] until the day is read again
                try:
                    page.save()
                except NeisError as error:
                    if error.code == "SAVE":      # [저장] could not be pressed at all
                        out["state"] = "entering"
                    raise
                again = page.go(iso, fresh=True)
                known[iso] = self._table(again)
                if self._others(again, items) != self._others(state, items) or rows(again, items) != want:
                    raise NeisError("NOT_SAVED", iso)
                out["state"] = "saved"
                if saved:
                    try:
                        saved(iso, items)
                    except Exception:
                        pass
                job["done"] += 1

        return self._start("restore", len(days), work, whole_days=True)
