#!/usr/bin/env python3
"""Writes ts/src/adsales.generated.ts from catalog/ad-sales.v1.json and billing's ad price list, and the shared cases
contract/vectors/ad-sales.v1.json from core/ad_sales.py: prices, what is wrong, costs, odd clicks, looks and invoices.
  python3 tools/ad_sales_vectors.py [--check]"""
import copy, json, os, random, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import ad_prepaid as AP, ad_media as AM, ad_sales as A  # noqa: E402

TEAMS = {"una": "acme", "ben": "acme", "kai": "zeta", "nia": "staff", "ola": "staff"}
C = {"RW": {"index": 100, "blocked": ["food"], "allowed": [], "on": True}, "KE": {"index": 37, "blocked": [], "allowed": ["alcohol"], "on": True}, "FR": {"index": 125, "blocked": [], "allowed": [], "on": False}}
AT = 29_900_000
TODAY = AT // A.DAY
WORDS = [{"en": "Fresh bread every morning"}, {"en": "CALL NOW!!", "fr": "Appelez +250 788 000 000"}, {"en": "Guaranteed win at www.x.com"}, {"en": "x" * 91}, {"en": " "}, {}, {"am": "ዳቦ", "en": "Bread 100%"}]


def ad(r, good=False):
    st = r.choice(list(A.S)); how = r.choice(A.S[st]["how"]); cs = ["KE"] if good or r.random() < 0.6 else r.choice([["RW", "KE"], ["RW"], ["FR"], ["ZZ"], []])
    low = A.floor(st, how, [C[c]["index"] for c in cs if c in C])
    a = {"name": "Bread" if good or r.random() < 0.95 else " ", "stream": st, "how": how, "places": r.sample(A.S[st]["places"], 1) if good or r.random() < 0.9 else ["till"], "countries": cs, "category": "travel" if good else r.choice(["travel", "travel", "food", "alcohol", "lending", "gambling", "special", ""]),
         "licensed": r.choice([[], ["KE"]]), "price": low if good or how == "share" else low + r.choice([0, 0, 5, -1]), "day": 0 if how == "month" else r.choice([100, 250]) if good else r.choice([100, 250, 99]), "total": 0, "start": TODAY + (0 if good else r.choice([0, 1, -1])), "end": 0,
         "words": dict(WORDS[0] if good else r.choice(WORDS)), "managed": r.random() < 0.3, "advertiser": r.choice(["acme", "zeta"])}
    a["end"] = a["start"] + r.choice([0, 3, 29, 30, 65] if good else [0, 3, 30, 364, 365, -1])
    a["total"] = A.sponsor_cents(a) if how == "month" else a["day"] * r.choice([1, 2, 10]) - (0 if good else r.choice([0, 0, 1]))
    return a


def file(r, good, video=False, square=False):
    w, h = r.choice([(1920, 1920), (1600, 1600)]) if good else r.choice([(1920, 1920), (1920, 1080), (1080, 1920), (900, 700), (600, 600), (2400, 800), (500, 900), (2400, 599), (6001, 3000)])
    f = {"type": r.choice(["mp4", "webm"]) if video else r.choice(["jpeg", "png", "webp"]), "w": w, "h": h, "bytes": 400_000 if good else r.choice([400_000, 400_000, 8_388_609, 20_971_521]), "alt": "A loaf of bread" if good else r.choice(["A loaf", "A loaf", " ", "x" * 121, "é" * 120]),
         "crop": {} if r.random() < 0.6 else {r.choice(list(AM.M["shapes"])): [r.choice([0, 50, 100]), r.choice([0, 30, 100]), r.choice([100, 140, 400])]}}
    if video: f.update(ms=r.choice([12_000, 15_000, 31_250] if good else [4_999, 5_000, 15_001]), codec="h264" if good else r.choice(["h264", "vp9", "h265"]), sound=r.random() < 0.5)
    if not good and r.random() < 0.1: f["type"] = "gif"
    if r.random() < 0.1: f["asked"] = True
    return f


def media(r, stream, good=False):
    k = r.choice(AM.M["streams"][stream]["formats"] or ["photo"]) if good or r.random() < 0.7 else r.choice(["video", *AM.FORMATS])
    m = {"format": k, "files": [], "cover": None, "cut": [0, 0], "quiet": False, "captions": [], "products": []}
    if k == "cards": m["files"] = [{**file(r, good), "words": "Bread" if good else r.choice(["Bread", "Bread", "", "x" * 41]), "to": r.choice(["", "p1", "p2", "p3"])} for _ in range(r.choice([2, 3, 10] if good else [1, 2, 10, 11]))]
    else: m["files"] = [file(r, good, k == "video") for _ in range(1 if good else r.choice([1] * 9 + [0, 2]))]
    if k == "collection": m["products"] = r.choice([["p1", "p2", "p3"], ["p1", "p2", "p3", "p4"]] if good else [["p1", "p2", "p3"], ["p1", "p2"], ["p1", "p1", "p2"], ["p1", "p2", "p3", "p4", "p5"]])
    if k == "video" and m["files"]:
        ms = m["files"][0].get("ms", 0)
        m.update(cover=file(r, good) if good or r.random() < 0.8 else None, cut=[0, min(ms, 12_000)] if good else r.choice([[0, ms], [1000, ms], [0, 15_000], [-1, 6000], [3000, 3000]]), quiet=r.random() < 0.4)
        m["captions"] = ["Fresh from six", "At the corner"] if good else r.choice([[], [], ["Fresh"], ["x" * 61], ["a"] * 7, [" "]])
        if m["cover"] and r.random() < 0.5: m["cover"]["alt"] = ""
    return m


def run(seed):
    r = random.Random(seed); s, steps, at, so = A.Sales(dict(TEAMS)), [], AT, {}
    for k in range(170):
        at += r.choice([1, 30, 200, 700]); i, who = f"a{r.randrange(4)}", r.choice(list(TEAMS)); x = s.ads.get(i)
        so[i] = so.get(i, 0) + r.choice([0, 0, 40_123, 90_500]) if x and x["state"] in ("approved", "paused") else so.get(i, 0)
        do = r.choice(["draft", "send", "send", "words", "look", "look", "look", "pause", "end" if r.random() < 0.3 else "pause", "budget", "tell", "close_month", "paid", "held", "running", "waiting"])
        if x and x["state"] in ("checking", "draft") and r.random() < 0.6: do = "look" if x["state"] == "checking" else "send"
        if x and r.random() < 0.5: who = {"look": "nia"}.get(do, "una" if x["advertiser"] == "acme" else "kai")
        g = ad(r, True)
        if r.random() < 0.5 and AM.M["streams"][g["stream"]]["formats"]: g["media"] = media(r, g["stream"], True)
        more = [{"now": r.choice([None, media(r, x["stream"], r.random() < 0.7)])}] if x and r.random() < 0.5 else []
        g["start"], g["end"] = g["start"] + at // A.DAY - TODAY, g["end"] + at // A.DAY - TODAY
        w = {"draft": [who, i, g], "send": [who, i, C, x["start"] * A.DAY if x and r.random() < 0.9 else at], "words": [who, i, dict(r.choice(WORDS)), at, *more], "look": [who, i, r.choice(["approved", "approved", "change", "refused", "maybe"]), r.choice(["scam", "untrue", ""]), r.choice(["Say who sells it", " "]), at],
             "pause": [who, i, r.random() < 0.5], "end": [who, i], "budget": [who, i, r.choice([100, 300, 50]), r.choice([100, 900, 5000]), so.get(i, 0)], "tell": [i, at // A.DAY, so.get(i, 0)],
             "close_month": [r.choice(["acme", "zeta"]), f"m{k // 30}", {k2: max(0, v // 1000 - (r.choice([0, 60]) if r.random() < 0.3 else 0)) for k2, v in so.items()}, at], "paid": [r.randrange(1, 6), at], "held": [r.choice(["acme", "zeta"]), at], "running": [i, at, r.choice([0, 0, 90_000]), so.get(i, 0)], "waiting": []}[do]
        if do in ("tell", "running") and i not in s.ads: continue
        steps.append({"do": do, "with": copy.deepcopy(w), "out": copy.deepcopy(getattr(s, do)(*w))})
        if do == "draft" and steps[-1]["out"] == "": so[i] = so.get(i, 0)
    return {"steps": steps, "ads": list(s.ads.values()), "docs": s.docs}


def cases():
    r = random.Random(7); ads = [ad(r) for _ in range(160)]
    files, costs = [], []; r_there = random.Random(5)
    for _ in range(320):
        st = r.choice([s for s in A.S if AM.M["streams"][s]["formats"]] + ["receipts"]); m = media(r, st, r.random() < 0.3); stock = {p: r.choice([0, 0, 3]) for p in r.sample(["p1", "p2", "p3", "p4"], 2)}
        long = m["cut"][1] - m["cut"][0]
        files.append({"stream": st, "media": m, "problems": AM.problems(st, m), "fits": AM.fits(st, m), "signs": A.signs({"en": "Bread"}, m), "stock": stock, "shown": AM.shown(m, stock, False), "lite": AM.shown(m, stock, True),
                      "captions": [[at, AM.caption(m, at)] for at in (0, 4_999, 6_000, long - 1, long)] if m["captions"] and long > 0 else []})
    for _ in range(60):
        a = ad(r, True); days = {str(TODAY + d): [r.randrange(0, 4000), r.randrange(0, 90_000)] for d in range(r.randrange(1, 4))}; m = A.spent(a, days)
        t = r.choice([0, m // 2, a["day"] * 1000]); at = (a["start"] + r.choice([-1, 0, 0, 1])) * A.DAY + r.choice([0, 300, 719, 1439])
        there = at // A.DAY + r_there.randrange(-1, 2)
        costs.append({"local": there, "there": A.may_show(a, at, t, m, there), "ad": a, "days": days, "spent": m, "at": at, "today": t, "show": A.may_show(a, at, t, m), "alert": A.alert(a, at // A.DAY, m)})
    odd = []
    for _ in range(14):
        cl = [[f"c{k}", r.choice("ab"), r.choice(["d1", "d2"]), AT + r.randrange(r.choice([12, 60, 400]))] for k in range(r.choice([4, 9, 30, 60]))]; v = {"a": r.choice([10, 70, 500]), "b": 30}
        odd.append({"clicks": cl, "views": v, "out": A.odd(cl, v)})
    cuts = [{"a": [s, w, h, c], "box": AM.cut(s, w, h, c)[0], "ok": AM.cut(s, w, h, c)[1]} for s in AM.M["shapes"] for w, h in ((1920, 1080), (1080, 1920), (1081, 1351), (601, 601)) for c in (None, [0, 100, 100], [33, 71, 250], [50, 50, 999])]
    return {"cuts": cuts, "teams": TEAMS, "countries": C, "today": TODAY, "floors": [{"a": [s, h, ix], "out": A.floor(s, h, ix)} for s in A.S for h in A.S[s]["how"] for ix in ([100], [37], [35, 125], [1], [])],
            "problems": [{"ad": a, "out": A.problems(a, C, TODAY)} for a in ads], "signs": [{"words": w, "out": A.signs(w)} for w in WORDS], "files": files, "costs": costs, "odd": odd, "runs": [run(s) for s in range(10)]}


def purses(seed):
    r = random.Random(seed); p, steps, used = AP.Purse(), [], {}
    for n in range(70):
        do, i, k = r.choice(["ask", "answer", "step", "step", "step", "done", "back", "back_answer", "disputed", "won"]), r.choice("abc"), f"k{r.randrange(12)}"; most = {"a": 900, "b": 4000, "c": 100_000}[i]
        if do == "step": used[i] = min(p.held.get(i, 0) + r.choice([0, 0, 700]), used.get(i, 0) + r.randrange(400), most); a = [i, most, used[i]]
        elif do == "done": a = [i, min(used.get(i, 0), p.held.get(i, 0))]
        else: a = {"ask": [k, r.choice([499, 500, 5_000, 20_000])], "answer": [k, r.random() < 0.8], "back": [k, r.choice([0, 100, 3_000, 99_999])], "back_answer": [k, r.random() < 0.7], "disputed": [k, {x: min(v, p.held.get(x, 0)) for x, v in used.items()}], "won": [k]}[do]
        out = getattr(p, do)(*a); u = {x: min(v, p.held.get(x, 0)) for x, v in used.items()}
        steps.append({"do": do, "a": a, "out": out, "held": dict(p.held), "free": p.free(), "used": u, "left": p.left(u), "low": p.low(u), "owed": p.owed(u)})
    return steps


def files():
    keep = {k: ({a: b for a, b in v.items() if a != "rule"} if isinstance(v, dict) else v) for k, v in A.R.items() if k not in ("version", "agreed", "rule", "note", "about_note")}
    keep.update(prices=A.P, categories={k: A.CATS[k] for k in ("blocked", "age_sensitive", "regulated")}, rules=A.RULES)
    return {os.path.join("ts", "src", "adsales.generated.ts"): "// GENERATED by tools/ad_sales_vectors.py from catalog/ad-sales.v1.json and services/billing.py AD_PRICES. Do not edit by hand.\nexport const AD_SALES = " + json.dumps(keep) + " as const;\n",
            os.path.join("contract", "vectors", "ad-prepaid.v1.json"): json.dumps({"runs": [purses(s) for s in range(12)], "fee": [[c, AP.gross(c, True), AP.net(c, True)] for c in (0, 1, 99, 100, 114, 115, 9_999, 1_000_001)]}, separators=(",", ":")) + "\n",
            os.path.join("contract", "vectors", "ad-sales.v1.json"): json.dumps(cases(), ensure_ascii=False, separators=(",", ":")) + "\n"}


if __name__ == "__main__":
    for path, text in files().items():
        full = os.path.join(ROOT, path)
        if "--check" in sys.argv:
            if not os.path.exists(full) or open(full, encoding="utf-8").read() != text: print(path, "is out of date: run python3 tools/ad_sales_vectors.py"); sys.exit(1)
        else:
            open(full, "w", encoding="utf-8").write(text)
