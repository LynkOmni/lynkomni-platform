#!/usr/bin/env python3
"""What a page may keep on a device, in every country pack (COOKIE UPDATE, owner 2026-11-29, master blueprint 99; section 5).
Rule 0.5: a country adds only data. Nothing is invented: every value starts unknown and unconfirmed until a local lawyer checks it
(REMINDER item 9). While a value is unknown the strict default of catalog/storage.v1.json applies: essential items only without
asking, your own choices kept on the device, nothing optional until Yes, Global Privacy Control counted as No.

  storage.notice_wording        the words the law asks the Cookies page to use, if any (unknown: the register's own words)
  storage.consent_needed_for    kinds of item that need a Yes in this country (unknown: optional only)
  storage.ask_again_months      how often a choice may be asked again (unknown: 12)
  storage.regulator             the authority for cookies and device storage, as text (unknown)

  python3 tools/country_storage.py          writes the field into every pack (keeps values already set)
  python3 tools/country_storage.py --check  fails when a pack lacks it (tests/test_storage.py)"""
import json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PACKS = os.path.join(ROOT, "contract", "country-packs")
DEFAULT = {"notice_wording": None, "consent_needed_for": None, "ask_again_months": None, "regulator": None, "confirmed": False,
           "note": "Set per country after the lawyer's check (REMINDER item 9); unknown until then, and the strict default of catalog/storage.v1.json applies."}


def _fill(have):
    for k, v in DEFAULT.items():
        if k not in have:
            have[k] = json.loads(json.dumps(v))
    return have


def main(argv):
    names = sorted(n for n in os.listdir(PACKS) if n.endswith(".json"))
    if "--check" in argv:
        bad = []
        for n in names:
            with open(os.path.join(PACKS, n), encoding="utf-8") as f:
                have = json.load(f).get("storage")
            if have is None or have != _fill(dict(have)):
                bad.append(n)
        if bad:
            print(f"{len(bad)} packs lack storage settings (run python3 tools/country_storage.py)"); return 1
        print("every pack has its storage settings"); return 0
    for n in names:
        path = os.path.join(PACKS, n)
        with open(path, encoding="utf-8") as f:
            p = json.load(f)
        p["storage"] = _fill(p.get("storage") or {})
        with open(path, "w", encoding="utf-8") as f:
            f.write(json.dumps(p, indent=1, ensure_ascii=False) + "\n")
    print(f"wrote storage settings into {len(names)} packs"); return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
