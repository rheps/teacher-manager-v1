"""TASK-CATEGORIES-01 (owner 2026-12-22 「카테고리 명, 카테고리 구분을 자유롭게 생성하게 한다면 … 카테고리에 맞게 ai가 나누도록」):
the teacher's own 할 일 카테고리 on this PC.

The list lives on the server with the 할 일 (app-tasks.js): the four the 역할 gives until the teacher changes them, then
the teacher's own, in the order of the screen. The analysis of a note has to tell the AI which 카테고리 there are, so
this PC keeps the last list the server gave in the account's folder:

  refresh(config_dir)   one read of the server, before an analysis. An answer replaces the kept list. Without an
                        answer the kept list stands (a read that failed is not "no 카테고리", C6).
  read(config_dir)      the kept list, or None when none was ever kept or the file cannot be read.
  apply(profile, rows)  the profile the analysis and the check use, with the list in place of the 역할's groups:
                        task_groups (the names the AI may answer, "<id>_tasks"), task_categories (name and id) and
                        calendars["<id>_tasks_id" | "<id>_tasks_name"]. With rows None the profile is returned as it is:
                        the 역할's groups of parse_settings.py stand.

An id is one of relay · admin · class · subject, or `c` and eight hex digits for a 카테고리 the teacher made. Nothing
of a 할 일 is kept here, only names of 카테고리.
"""
from __future__ import annotations

import json
import os
import re
import time
from pathlib import Path

ROUTE = "/v1/data/app-tasks/categories/read"
FILE = "task-categories.json"
READ_SECONDS = 8.0
BUILTIN = ("relay", "admin", "class", "subject")
NAME_MAX = 20
LIST_MAX = 12
_ID = re.compile(r"(?:relay|admin|class|subject|c[0-9a-f]{8})\Z")
_TARGET = re.compile(r"(?:relay|admin|class|subject|c[0-9a-f]{8})_tasks\Z")
_CONTROL = re.compile(r"[\x00-\x1f\x7f]")


def target_of(category_id: str) -> str:
    return f"{category_id}_tasks"


def is_target(target) -> bool:
    """Whether a name is shaped like a 할 일 카테고리 the analysis may answer."""
    return isinstance(target, str) and bool(_TARGET.match(target))


def clean(rows) -> list[dict] | None:
    """The list as [{id, name}], or None when it is not one this program can use."""
    if not isinstance(rows, list) or not 1 <= len(rows) <= LIST_MAX:
        return None
    out, seen = [], set()
    for row in rows:
        if not isinstance(row, dict):
            return None
        ident, name = row.get("id"), row.get("name")
        if not isinstance(ident, str) or not _ID.match(ident) or ident in seen:
            return None
        if not isinstance(name, str) or not name.strip() or len(name) > NAME_MAX or _CONTROL.search(name):
            return None
        seen.add(ident)
        out.append({"id": ident, "name": name.strip()})
    return out


def _path(config_dir) -> Path:
    return Path(config_dir) / FILE


def read(config_dir) -> list[dict] | None:
    try:
        kept = json.loads(_path(config_dir).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    return clean(kept.get("categories")) if isinstance(kept, dict) else None


def _keep(config_dir, rows: list[dict]) -> None:
    path = _path(config_dir)
    part = path.with_name(path.name + ".part")
    part.write_text(json.dumps({"v": 1, "categories": rows}, ensure_ascii=False), encoding="utf-8")
    os.replace(part, path)


def refresh(config_dir, client=None) -> list[dict] | None:
    """One read of the server's list. Returns the list to use now: the answer, else the kept one."""
    try:
        if client is None:
            from brity_bridge import pipeline

            client = pipeline.outbox_helper_for_folder(Path(config_dir))
        if client is None:
            return read(config_dir)
        answer = client.data_call(ROUTE, {}, deadline=time.monotonic() + READ_SECONDS)
        rows = clean((getattr(answer, "body", None) or {}).get("categories")) if getattr(answer, "status", 0) == 200 else None
        if rows is None:
            return read(config_dir)
        if rows != read(config_dir):
            _keep(config_dir, rows)
        return rows
    except Exception:  # noqa: BLE001 - the analysis goes on with the kept list
        return read(config_dir)


def apply(profile, rows):
    if not isinstance(profile, dict) or not rows:
        return profile
    out = dict(profile)
    calendars = dict(profile.get("calendars") or {})
    for group in BUILTIN:   # a group of the 역할 that the teacher's list does not hold any more has no place
        calendars[f"{group}_tasks_id"] = ""
        calendars[f"{group}_tasks_name"] = ""
    for row in rows:
        calendars[f"{row['id']}_tasks_id"] = row["id"]
        calendars[f"{row['id']}_tasks_name"] = row["name"]
    out["calendars"] = calendars
    out["task_groups"] = [target_of(row["id"]) for row in rows]
    out["task_categories"] = [dict(row) for row in rows]
    return out
