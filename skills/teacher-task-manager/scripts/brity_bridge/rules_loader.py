from __future__ import annotations

from pathlib import Path

# REG-KINDS-01 (owner 2026-12-22): the analysis is given one rule file, references/0_registration.md (학사일정 · 제출 마감 ·
# 시각이 정해진 일정 · 할 일 묶음). The rules of before placed work into free periods (SKILL.md's workflow section and
# references 1 to 3); they stay in the skill for its own use and are no longer part of the request.
RULE_REFERENCES = ("0_registration.md",)
_CACHE: dict[str, str] = {}


def load_analysis_rules(skill_root: Path) -> str:
    """references의 등록 규칙 파일을 분석 프롬프트용 규칙 텍스트로 읽는다.

    Gemini API는 파일을 스스로 읽지 못하므로 Python이 읽어 프롬프트에 넣는다.
    파일은 프로세스당 1회만 읽는다(도우미는 상주 프로그램이라 매 호출 재독이 낭비).
    """
    root = Path(skill_root).resolve()
    key = str(root)
    cached = _CACHE.get(key)
    if cached is not None:
        return cached
    parts = []
    for name in RULE_REFERENCES:
        parts.append(f"\n\n<!-- references/{name} -->\n")
        parts.append((root / "references" / name).read_text(encoding="utf-8"))
    rules = "".join(parts)
    _CACHE[key] = rules
    return rules
