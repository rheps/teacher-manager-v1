"""TM6-RESIDUE-01: what a browser kept for the teacher who signed out does not stay for the next one.

Owner requirement (2026-12-21): 「로그아웃 및 계정 전환 시 이전 회원의 자료가 남지 않도록 한다」.

A teacher's saved Teacher Manager data lives in that account's own folder (account_sessions: another account gets
another folder and never reads this one), and this module does not touch it. What it clears is what browsers kept
while that teacher was signed in:

1. The Home window's WebView profile (<settings folder>/webview-profile). Its cookies are cleared at the sign-out
   itself (bridge._clear_webview_cookies). The rest of the profile is in use while the window is open, so a confirmed
   sign-out or change of account leaves a mark here, and the next start, before any WebView opens the folder, removes
   everything of the profile's default storage except "Local Storage": the HTTP cache, cookies (again, in case the
   first clearing failed), session storage, IndexedDB, service workers and their caches (the Google Docs pane keeps
   document data there). "Local Storage" stays: it holds this PC's 나이스 screen choices and the look-up tokens of
   timetable requests whose answer was lost (C7), which are named by the server's own scope for one account.
2. The 나이스 browser profiles (<settings folder>/neis-edge, neis-chrome): a browser of their own that holds nothing but
   the sign-in to the 업무포털 and 나이스. They are removed once that browser is closed.

Every step is best effort and never stops a sign-out or a start. Nothing outside the given folders is touched, and a
link (symlink or junction) is never followed.
"""
from __future__ import annotations

import os
import shutil
import stat
from pathlib import Path

RESET_MARK = "webview-profile-reset.pending"
KEPT_PROFILE_ENTRIES = frozenset({"local storage"})
NEIS_PROFILE_NAMES = ("neis-edge", "neis-chrome")


def _is_link(path: Path) -> bool:
    """A symlink or a junction (any reparse point). A path that is not there is not a link."""
    try:
        info = os.lstat(path)
    except FileNotFoundError:
        return False
    except OSError:
        return True
    flag = int(getattr(stat, "FILE_ATTRIBUTE_REPARSE_POINT", 0x400))
    return stat.S_ISLNK(info.st_mode) or bool(int(getattr(info, "st_file_attributes", 0) or 0) & flag)


def _remove(path: Path) -> bool:
    """Remove one file or folder that is not a link. True when it is gone afterwards."""
    try:
        if _is_link(path):
            return False
        if path.is_dir():
            shutil.rmtree(path, ignore_errors=True)
        elif path.exists():
            path.unlink()
    except OSError:
        pass
    try:
        return not path.exists()
    except OSError:
        return False


def mark_webview_reset(root) -> bool:
    """Ask the next start to clear the WebView profile (a confirmed sign-out or a change of account)."""
    try:
        root = Path(root)
        root.mkdir(parents=True, exist_ok=True)
        (root / RESET_MARK).write_text("1\n", encoding="utf-8")
        return True
    except OSError:
        return False


def reset_webview_profile_if_marked(root, profile) -> bool:
    """Before the WebView starts: clear the marked profile. True when a marked profile was cleared completely.

    The mark stays when something could not be removed, so the next start tries again.
    """
    try:
        mark = Path(root) / RESET_MARK
        if not mark.exists():
            return False
        storage = Path(profile) / "EBWebView" / "Default"
        clean = True
        if _is_link(Path(profile)) or _is_link(Path(profile) / "EBWebView") or _is_link(storage):
            clean = False
        elif storage.is_dir():
            for entry in list(storage.iterdir()):
                if entry.name.casefold() in KEPT_PROFILE_ENTRIES:
                    continue
                if not _remove(entry):
                    clean = False
        if clean:
            mark.unlink()
        return clean
    except Exception:  # noqa: BLE001 - clearing a browser profile never stops the start
        return False


def remove_neis_profiles(root) -> bool:
    """Remove the 나이스 browser profiles of this settings folder. Call after that browser is closed."""
    done = True
    for name in NEIS_PROFILE_NAMES:
        try:
            target = Path(root) / name
            if not target.exists() and not _is_link(target):
                continue
            if not _remove(target):
                done = False
        except Exception:  # noqa: BLE001
            done = False
    return done
