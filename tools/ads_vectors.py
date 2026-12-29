#!/usr/bin/env python3
"""Shared vectors for the device-side ad rules (ADS UPDATE, master blueprint 79; section 4 row 79.10): services/ads.py may_show and
counts are the reference and ts/src/ads.ts must agree. Also writes ts/src/ads.generated.ts with the register's places and rules.
  python3 tools/ads_vectors.py          writes contract/vectors/ads.v1.json and ts/src/ads.generated.ts
  python3 tools/ads_vectors.py --check  fails when either file is out of date (tests/test_ads_screens.py)"""
import json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core.ad_desk import AdDesk  # noqa: E402
from services import ads as A  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "ads.v1.json")
DESK = os.path.join(ROOT, "contract", "vectors", "ad-desk.v1.json")
TS = os.path.join(ROOT, "ts", "src", "ads.generated.ts")


def _try(f, **kw):
    try:
        return {"value": f(**kw)}
    except ValueError:
        return {"error": True}


def build():
    cases = []
    for place in ("pos_idle", "pos_after_sale", "receipt_footer", "dashboard_card", "nowhere"):
        for screen in (None, "payment", "settings", "receipt"):
            for kw in ({}, {"country_on": True}, {"country_on": True, "hosting": True}, {"country_on": True, "ad_free": True},
                       {"country_on": True, "lite": True}, {"country_on": True, "workspace": "household"}, {"country_on": True, "workspace": "school"},
                       {"country_on": True, "audience": "child", "hosting": True}):
                a = {"place": place, "screen": screen, **kw}
                cases.append({"a": a, "expect": _try(A.may_show, **a)})
    for left, at in ((1, 100), (0, 99), (5, 101), (5, 100)):                       # a screen without internet and what it was lent until minute 100
        a = {"place": "pos_idle", "screen": None, "country_on": True, "held": {"left": left, "until": 100}, "at": at}; cases.append({"a": a, "expect": _try(A.may_show, **a)})
    seen = [(50, 1000), (49, 5000), (100, 999), (None, None), (75, 1200)]
    return {"version": 1, "description": "Device-side ad rules (ADS UPDATE 79). services/ads.py is the reference.",
            "may_show": cases, "counts": [{"a": list(v), "expect": A.counts(*v)} for v in seen]}


def desk():
    """The Report this ad desk, step by step: what each step answers and what everyone reads after it (core/ad_desk.py is the reference)."""
    H, D = 60, 1440
    runs = [
        [["add", "a", "acme", "nia"], ["report", "a", "s1", "untrue", 0], ["report", "a", "s1", "scam", 1], ["report", "a", "s2", "nonsense", 1], ["report", "a", "s2", "scam", 10 * H], ["report", "a", "s3", "harm", 11 * H], ["decide", "nia", "a", "stop", "scam", "x", 12 * H],
         ["decide", "ana", "a", "stop", "", "x", 12 * H], ["decide", "ana", "a", "stop", "scam", " ", 12 * H], ["decide", "ana", "a", "nonsense", "scam", "x", 12 * H], ["decide", "ana", "a", "stop", "scam", " Promises money ", 12 * H], ["report", "a", "s4", "scam", 13 * H],
         ["appeal", "a", 12 * H + 183 * D], ["appeal", "a", 12 * H + 183 * D - 1], ["appeal", "a", 14 * H], ["answer", "ana", "a", "restored", "y", 15 * H], ["answer", "nia", "a", "restored", "y", 15 * H], ["answer", "lea", "a", "restored", "It has a licence", 15 * H], ["report", "a", "s1", "untrue", 16 * H]],
        [["add", "b", "acme", "nia"], ["add", "c", "acme", "nia"], ["report", "b", "s1", "unsuitable", 0], ["report", "c", "s1", "harm", 60 * H], ["decide", "ana", "b", "change", "unsuitable", "Move it", H], ["resend", "c", H], ["resend", "b", 2 * H], ["report", "b", "s9", "untrue", 3 * H],
         ["decide", "ana", "b", "back", "", "Fixed", 4 * H], ["decide", "ana", "b", "back", "", "Fixed", 4 * H], ["appeal", "b", 5 * H], ["decide", "ana", "c", "stop", "harm", "Unsafe", 61 * H], ["appeal", "c", 62 * H], ["answer", "lea", "c", "kept", "Still unsafe", 63 * H], ["appeal", "c", 64 * H], ["decide", "ana", "zzz", "stop", "harm", "x", 1]],
        [["add", x, "acme", "nia"] for x in "xyz"] + [[k, *v] for i, x in enumerate("xyz") for k, v in (("report", [x, "s1", "scam", i * D]), ("decide", ["ana", x, "stop", "scam", "Bad", i * D + 1]))] + [["look", "acme", 365 * D], ["look", "acme", 365 * D + 1], ["look", "other", D]]]
    out = []
    for steps in runs:
        d, rows = AdDesk(), []
        for st in steps:
            k, a = st[0], st[1:]
            r = d.add(*a) if k == "add" else [d.stopped_lately(*a), d.look_at(*a)] if k == "look" else getattr(d, k)(*a)
            rows.append({"do": st, "answer": r if k == "look" else r or "", "waiting": d.waiting(), "due": {i: x["due"] for i, x in d.ads.items()}, "advertiser": {i: d.told_advertiser(i) for i in d.ads}, "shop": {i: d.told_shop(i, "s1") for i in d.ads}})
        out.append(rows)
    return {"version": 1, "description": "The Report this ad desk (ADS UPDATE 79.10). core/ad_desk.py is the reference.", "runs": out}


def ts_source():
    R = A.REGISTER
    data = {"places": sorted(A.SURFACES), "never": R["never"], "never_audiences": R["never_audiences"], "hosted_by_choice": sorted(A.HOSTED_BY_CHOICE),
            "min_visible_pct": R["viewability"]["min_visible_pct"], "min_visible_ms": R["viewability"]["min_visible_ms"],
            "reports_before_pause": R["caps"]["reports_before_pause"], "per_device_per_hour": R["caps"]["per_device_per_hour"], "review": {k: v for k, v in R["review"].items() if k not in ("agreed", "rule")},
            "share_bps": {k: p["share_bps"] for k, p in sorted(A.PLACES.items())}}
    return ("// GENERATED by tools/ads_vectors.py from catalog/ads.v1.json. Do not edit by hand.\n"
            f"export const ADS = {json.dumps(data)} as const;\n")


def main():
    vec = json.dumps(build(), ensure_ascii=False, separators=(",", ":")) + "\n"
    ts = ts_source()
    dsk = json.dumps(desk(), ensure_ascii=False, separators=(",", ":")) + "\n"
    if "--check" in sys.argv:
        stale = [p for p, want in ((OUT, vec), (DESK, dsk), (TS, ts)) if not os.path.exists(p) or open(p, encoding="utf-8").read() != want]
        if stale:
            print("out of date:", ", ".join(os.path.relpath(p, ROOT) for p in stale), "- run python3 tools/ads_vectors.py")
            sys.exit(1)
        return
    for p, text in ((OUT, vec), (DESK, dsk), (TS, ts)):
        with open(p, "w", encoding="utf-8") as f:
            f.write(text)
    print("wrote", os.path.relpath(OUT, ROOT), "and", os.path.relpath(TS, ROOT))


if __name__ == "__main__":
    main()
