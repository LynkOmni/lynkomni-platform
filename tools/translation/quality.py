#!/usr/bin/env python3
"""Full translation testing (owner 2026-12-10; catalog/translation-quality.v1.json, core/translation_quality.py).

    python3 tools/translation/quality.py report [<lang>...]
        For each language: fully tested or not, its due build section, and what the recorded checks still have to cover
        (texts, crucial texts, texts with counts) per word pack.

    python3 tools/translation/quality.py record <lang> <pack> <retranslated> [--voice TEXT] [--glossary FILE.json]
        Keeps the record of the recorded checks (meaning by back-translation, two independent passes, glossary, counts, voice,
        crucial texts) for one pack of one language, after they have been done on exactly the texts now in the pack and every
        text that failed has been translated again through tools/translation/claude_packs.py. Refused while an automatic
        check fails. <retranslated> is how many texts were translated again."""
import json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, ROOT)
from core import translation_quality as q  # noqa: E402


def report(langs):
    for lang in langs or q.languages():
        if q.tested(lang):
            print(f"{lang}: fully tested")
            continue
        work = q.work(lang)
        texts = sum(w["texts"] for w in work.values())
        crucial = sum(w["crucial"] for w in work.values())
        counted = sum(w["counted"] for w in work.values())
        print(f"{lang}: not fully tested, due in section {q.due_section(lang)}: {len(work)} packs, {texts} texts "
              f"({crucial} crucial, {counted} with counts) still to check")
    return 0


def record(lang, pid, retranslated, *rest):
    voice, glossary = None, None
    args = list(rest)
    while args:
        flag = args.pop(0)
        if flag == "--voice":
            voice = args.pop(0)
        elif flag == "--glossary":
            glossary = json.load(open(args.pop(0), encoding="utf-8"))
        else:
            sys.exit(f"unknown option {flag}")
    q.write_record(lang, pid, int(retranslated), voice=voice, glossary=glossary)
    print(f"{lang}/{pid}: recorded")
    return 0


if __name__ == "__main__":
    if len(sys.argv) < 2 or sys.argv[1] not in ("report", "record"):
        sys.exit(__doc__)
    sys.exit(report(sys.argv[2:]) if sys.argv[1] == "report" else record(*sys.argv[2:]))
