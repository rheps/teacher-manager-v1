"""NOTE-EVIDENCE-01 (LAB-TO-V6-01): does the note itself say what the analysis proposes?

From the lab's tm5_registration.py (branch 5). The analysis quotes, for each calendar item, the words of the note
the item rests on (`when_text`). This module looks the quote up in the note and compares the item's days and
clock times with what the quote says. A date the AI worked out, today's date or a time the note never wrote is
not evidence.

Watch only for now (ENFORCE is False): `review` drops nothing and changes nothing but the removal of `when_text`,
which no later step knows. It answers counts by reason for one log line, so the rules can be judged on real notes
before they may take an item away. No title, quote or note text leaves this module.
"""
from __future__ import annotations

import re
from datetime import date, datetime, timedelta

ENFORCE = False

QUOTE_MAX = 300
REASONS = ("no-quote", "date", "clock", "deadline-word", "timed-is-deadline", "timed-is-task")

# After compacting 「3. 12월 9일」 the list number stands next to the month: 「3.12」 must not eat the real date.
STATED_DATE = re.compile(r"(?<!\d)(?:(\d{4})[년./-])?(\d{1,2})[월./-](\d{1,2})(?!\d|월)")
DEADLINE = re.compile(r"까지|기한|마감|시한|이내|제출일|회신일|신청일|완료일|제출기일|(?:제출|신청|접수|입력|회신)기간")
_WEEKDAYS = "월화수목금토일"
_WEEK_END = re.compile(r"(이번주|다음주)(?:까지|중|내|안)")
_TASK_END = re.compile(r"(?:제출|회신|신청|준비|수합|검토|작성|입력)\s*(?:하기)?$")
_DUE_TITLE = re.compile(r"마감|(?:제출|회신|신청)\s*기한")
_DUE_WORDS = re.compile(r"(?:제출|회신|신청)(?:기한|마감)|까지(?:제출|회신|신청)")


def compact(text) -> str:
    """The text without spaces, keeping the one between a date and a time (「12/21 15:30」)."""
    return re.sub(r"(?<!\d)\s+|\s+(?!\d)", "", re.sub(r"\s+", " ", str(text or "").strip()))


def stated_date(day: date, words: str, sent: datetime | None, first: date | None = None) -> bool:
    """True when `words` (compacted) name `day`: written out, as the end of a range that began on `first`,
    or as 오늘·내일·모레·금일·명일·이번 주/다음 주 X요일 counted from the day the note was sent."""
    for match in STATED_DATE.finditer(words):
        year, month, dom = match.groups()
        if (int(month), int(dom)) != (day.month, day.day):
            continue
        if year and int(year) != day.year:
            continue
        if not year and (not sent or (day.year != sent.year and not (day.year == sent.year + 1 and day.month < sent.month))):
            continue
        # A written weekday is a cross-check, never a reason to move the date.
        named = re.match(r"(?:일?\.?)(?:\(([월화수목금토일])(?:요일)?\)|([월화수목금토일])요일)", words[match.end():])
        if not named or _WEEKDAYS[day.weekday()] == (named[1] or named[2]):
            return True
    if first and (first.year, first.month) == (day.year, day.month) and re.search(rf"(?:[~∼～–—-]|부터)0?{day.day}일", words):
        return True
    if not sent:
        return False
    delta = (day - sent.date()).days
    if 0 <= delta <= 2 and ("오늘", "내일", "모레")[delta] in words:
        return True
    if (not delta and "금일" in words) or (delta == 1 and "명일" in words):
        return True
    week = (delta + sent.weekday()) // 7
    if week not in (0, 1):
        return False
    if ("이번주", "다음주")[week] + _WEEKDAYS[day.weekday()] + "요일" in words:
        return True
    # TM6's own rule (0_registration.md): 「이번 주까지」 is that week's Friday.
    return day.weekday() == 4 and any(m[1] == ("이번주", "다음주")[week] for m in _WEEK_END.finditer(words))


def clocks(words: str):
    """Every clock time the words write, as HH:MM. 「3시」 without 오전·오후 is not a time of day anyone can be sure of."""
    for am_pm, hour, minute, korean in re.findall(
            r"(?<!\d)(오전|오후)?(\d{1,2})(?:[:：]([0-5]\d)(?!\d)|시(?!간)(반|[0-5]?\d분)?)", words):
        h = int(hour)
        if h > 23 or (am_pm and not 1 <= h <= 12) or (not am_pm and not minute and 1 <= h < 12):
            continue
        if am_pm:
            h = h % 12 + (12 if am_pm == "오후" else 0)
        mins = 30 if korean == "반" else int(minute or korean.removesuffix("분") or 0)
        yield f"{h:02d}:{mins:02d}"


def _bells(words: str, profile: dict, part: str) -> set:
    """The bell times of the periods (and 조회·종례) the words name."""
    periods = profile.get("period_times") or {}
    found = {(periods.get(p) or {}).get(part) for p in re.findall(r"(\d{1,2})(?=교시|[~∼-]\d{1,2}교시)", words)}
    if "종례" in words or "조회" in words or "조례" in words:
        for row in (profile.get("afternoon_homeroom_times") or {}).values():
            if isinstance(row, dict):
                found.add(row.get(part))
        school = profile.get("school") or {}
        found.add(school.get("morning_homeroom_start"))
    return {value for value in found if value}


def _day(stamp) -> date | None:
    try:
        return date.fromisoformat(str(stamp)[:10])
    except ValueError:
        return None


def event_reasons(event: dict, source: str, sent: datetime | None, profile: dict) -> list[str]:
    """Why the note does not carry this calendar item ([] when it does). `source` is the compacted note."""
    words = compact(event.get("when_text"))
    if not 1 <= len(words) <= QUOTE_MAX or words not in source:
        return ["no-quote"]
    reasons: list[str] = []
    target, all_day = event.get("target"), event.get("all_day") is True
    first, last = _day(event.get("start")), _day(event.get("end")) or _day(event.get("start"))
    if first is None or not stated_date(first, words, sent) or (last != first and not stated_date(last, words, sent, first)):
        reasons.append("date")
    summary = str(event.get("summary") or "")
    if target == "deadline":
        if not DEADLINE.search(words):
            reasons.append("deadline-word")
        if not all_day and str(event.get("start"))[11:16] not in set(clocks(words)) | _bells(words, profile, "end"):
            reasons.append("clock")
    elif target == "timed" and not all_day:
        said = set(clocks(words))
        start, end = str(event.get("start"))[11:16], str(event.get("end"))[11:16]
        hour_later = ""
        try:
            hour_later = (datetime.fromisoformat(str(event.get("start"))) + timedelta(hours=1)).strftime("%H:%M")
        except ValueError:
            pass
        # A start the note wrote; an end it wrote, or the program's own one hour when it wrote none.
        if start not in said | _bells(words, profile, "start") or (end not in said | _bells(words, profile, "end") and end != hour_later):
            reasons.append("clock")
        if _DUE_TITLE.search(summary) or _DUE_WORDS.search(words):
            reasons.append("timed-is-deadline")
        if _TASK_END.search(summary.strip()):
            reasons.append("timed-is-task")
    return reasons


def review(proposal: dict, record, profile: dict, sent: datetime | None) -> tuple[dict, dict]:
    """(the proposal without `when_text`, counts). Counts: {"events", "held", <reason>: n}. Nothing is dropped
    while ENFORCE is False; with it, an item with a reason is left out (the 요약정리 still has its sentence)."""
    source = compact(getattr(record, "plain_text", ""))
    counts = {"events": 0, "held": 0}
    events = []
    for event in proposal.get("calendar_events") or []:
        if not isinstance(event, dict):
            events.append(event)
            continue
        counts["events"] += 1
        reasons = event_reasons(event, source, sent, profile)
        for reason in reasons:
            counts[reason] = counts.get(reason, 0) + 1
        counts["held"] += bool(reasons)
        if not (ENFORCE and reasons):
            events.append({key: value for key, value in event.items() if key != "when_text"})
    return {**proposal, "calendar_events": events}, counts


def log_text(counts: dict) -> str:
    """One log line of numbers only."""
    parts = [f"events={counts.get('events', 0)}", f"held={counts.get('held', 0)}"]
    parts += [f"{reason}={counts[reason]}" for reason in REASONS if counts.get(reason)]
    return "note-evidence " + ("on " if ENFORCE else "watch ") + " ".join(parts)
