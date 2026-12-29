#!/usr/bin/env python3
"""The health answers in every country pack (MED-02; questions in catalog/health-countries.v1.json, rules in core/health_rules.py).
Nothing is invented: every answer starts empty and only that country's health lawyer fills it (ledger item health_country_rules).

  python3 tools/country_health.py              writes the field into every pack (an answer already there is never replaced)
  python3 tools/country_health.py --check      fails when a pack lacks it or holds a wrong answer (tests/test_health_rules.py)
  python3 tools/country_health.py --ask RW     prints the questions for that country's lawyer, with what applies until each is answered"""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import health_rules as HR  # noqa: E402

PACKS = os.path.join(ROOT, "contract", "country-packs")


def filled(h):
    h = json.loads(json.dumps(h or {}))
    for k, v in HR.EMPTY.items():
        h.setdefault(k, json.loads(json.dumps(v)))
    h["answers"] = {k: h["answers"].get(k) for k in HR.RULES}
    return h


def ask(code):
    with open(os.path.join(PACKS, f"{code}.json"), encoding="utf-8") as f:
        p = json.load(f)
    h = filled(p.get("health"))
    out = [f"Health questions for {p['name']}", "", "For the health lawyer. Please answer each one in writing, with the law it comes from.", ""]
    for part, want in (("Needed before the first real patient", True), ("Each part stays off until its answer is yes", False)):
        out += [part, ""]
        for n, r in enumerate((r for r in HR.REG["rules"] if r["must"] is want), 1):
            v = h["answers"][r["id"]]
            out.append(f"{n}. {r['ask']}\n   Until then: {r['until_known']}. Answer: {'' if v is None else 'yes' if v is True else 'no' if v is False else v}")
        out.append("")
    return "\n".join(out)


def main(argv):
    if "--ask" in argv:
        print(ask(argv[argv.index("--ask") + 1].upper())); return 0
    bad = 0
    names = sorted(n for n in os.listdir(PACKS) if n.endswith(".json"))
    for n in names:
        path = os.path.join(PACKS, n)
        with open(path, encoding="utf-8") as f:
            p = json.load(f)
        h = filled(p.get("health"))
        for x in HR.problems(h) + (["run python3 tools/country_health.py"] if "--check" in argv and h != p.get("health") else []):
            print(f"{n}: {x}"); bad += 1
        if "--check" not in argv and h != p.get("health"):
            p["health"] = h
            with open(path, "w", encoding="utf-8") as f:
                f.write(json.dumps(p, indent=1, ensure_ascii=False) + "\n")
    print(f"{bad} problems" if bad else f"{len(names)} packs have their health answers"); return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
