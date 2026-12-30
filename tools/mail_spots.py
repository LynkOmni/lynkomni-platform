#!/usr/bin/env python3
"""Which numbers of LynkOmni an email can open, and where (mail/src/spots.generated.ts), from the registers: a tracker first, because everybody
may open it, then the record's own address, then the page of its service (catalog/mail-links.v1.json "pages"). Nothing is typed in the mail.

    python3 tools/mail_spots.py [--check]"""
import json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "mail", "src", "spots.generated.ts")


def read(*p):
    with open(os.path.join(ROOT, *p), encoding="utf-8") as f:
        return json.load(f)


PRIVATE = ("MEM", "ATT", "VIS")                               # who somebody is and when they came: never something to press in an email


def spots():
    a, kinds, out = read("catalog", "addresses.v1.json"), {t["code"] for t in read("contract", "identifier-registry.v1.json")["types"]}, {}
    app = a["app_paths"]
    for p in a["shop_paths"]:
        m = re.fullmatch(r"/track/\{LO([A-Z]+)\}", p)
        if m:
            out[m[1]] = {"at": "https://shop.lynkomni.com/track/", "own": True, "e": False}
    for p in app:
        m = re.fullmatch(r"(/(?!e/)[a-z/-]+/)\{LO([A-Z]+)\}", p)
        if m and m[2] not in out:
            out[m[2]] = {"at": "https://app.lynkomni.com" + m[1], "own": True, "e": "/e" + p in app}
    for p in a["pay_paths"]:
        m = re.fullmatch(r"(/[a-z/-]+/)\{LO([A-Z]+)\}", p)
        if m and m[2] not in out:
            out[m[2]] = {"at": "https://pay.lynkomni.com" + m[1], "own": True, "e": False}
    for code, page in read("catalog", "mail-links.v1.json")["pages"].items():
        if code == "why":
            continue
        assert page in app, page
        out.setdefault(code, {"at": "https://app.lynkomni.com" + page, "own": False, "e": "/e" + page in app})
    for k in PRIVATE:
        out.pop(k, None)
    assert set(out) <= kinds, set(out) - kinds
    return {k: out[k] for k in sorted(out)}


def text():
    rows = ", ".join(f'{k}: {{ at: "{v["at"]}", own: {str(v["own"]).lower()}, e: {str(v["e"]).lower()} }}' for k, v in spots().items())
    return f"/** Written by tools/mail_spots.py from the registers; never edited by hand. `own`: the number has a page of its own there; `e`: the same page stands on the other side too. */\nexport const SPOTS: Readonly<Record<string, {{ at: string; own: boolean; e: boolean }}>> = {{ {rows} }};\n"


if __name__ == "__main__":
    if "--check" in sys.argv:
        with open(OUT, encoding="utf-8") as f:
            sys.exit(0 if f.read() == text() else "mail/src/spots.generated.ts is stale: run python3 tools/mail_spots.py")
    with open(OUT, "w", encoding="utf-8") as f:
        f.write(text())
    print("wrote mail/src/spots.generated.ts", len(spots()))
