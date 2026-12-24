#!/usr/bin/env python3
"""Emergency numbers in every country pack (build section 6, LynkSafety; leaders register entry safety, gap urgent_first).

  safety.emergency   the numbers a person calls when someone is in danger, the main one first; [] while none is confirmed
  safety.confirmed   true only when an official source of that country (or of the European Union for its members) was read
  safety.source      that source's address
  safety.read        the day it was read

A wrong emergency number can cost a life, so nothing is guessed: a country with no official source read keeps [] and the screen says
to contact the local emergency services, with no number. A country joins by adding one line here.
  python3 tools/country_safety.py          writes the block into every pack
  python3 tools/country_safety.py --check  fails when a pack's block is missing or differs (tests/test_country_safety.py)"""
import json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PACKS = os.path.join(ROOT, "contract", "country-packs")
READ = "2026-12-23"
_EU = "https://digital-strategy.ec.europa.eu/en/policies/112"
OFFICIAL = {
    **{c: (["112"], _EU) for c in ("AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE CH").split()},
    "RW": (["112"], "https://www.gov.rw/emergency"),
    "GB": (["999", "112"], "https://www.gov.uk/guidance/999-and-112-the-uks-national-emergency-numbers"),
    "AU": (["000"], "https://www.infrastructure.gov.au/triple-zero"),
    "US": (["911"], "https://www.fcc.gov/node/25869"),
    "NZ": (["111"], "https://www.police.govt.nz/contact-us/calling-emergency-111"),
}


def block(code):
    if code not in OFFICIAL: return {"emergency": [], "confirmed": False, "source": "", "read": ""}
    numbers, source = OFFICIAL[code]
    return {"emergency": numbers, "confirmed": True, "source": source, "read": READ}


def main(argv):
    bad, names = [], sorted(n for n in os.listdir(PACKS) if n.endswith(".json"))
    for n in names:
        path = os.path.join(PACKS, n)
        with open(path, encoding="utf-8") as f: p = json.load(f)
        want = block(p["code"])
        if "--check" in argv:
            if p.get("safety") != want: bad.append(n)
            continue
        p["safety"] = want
        with open(path, "w", encoding="utf-8") as f: f.write(json.dumps(p, indent=1, ensure_ascii=False) + "\n")
    if bad: print(f"{len(bad)} packs differ (run python3 tools/country_safety.py)"); return 1
    print("every pack has its emergency numbers" if "--check" in argv else f"wrote emergency numbers into {len(names)} packs"); return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
