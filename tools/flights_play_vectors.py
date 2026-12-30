#!/usr/bin/env python3
"""Travellers against the cloud's flights: services/flight_trips.py is asked in an order made by chance (always the same one) and every question and answer is written to
contract/vectors/flights-play.v1.json. ts/test/johnny_flightcloud.test.ts asks the practice cloud of ts/src/flightpractice.ts the same and must hear the same.

    python3 tools/flights_play_vectors.py            writes the vectors
    python3 tools/flights_play_vectors.py --check    fails when they are out of date"""
import hashlib
import json
import os
import random
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from services.platform import Platform  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "flights-play.v1.json")
T0, DAY, STEPS = 1_796_115_600, 86_400, 700                                # 1 December 2026, 09:00 UTC
Z = {"NBO": ("Africa/Nairobi", "KE"), "DLA": ("Africa/Douala", "CM"), "LHR": ("Europe/London", "GB")}
SEATS = {"across": 6, "walks": [3], "rows": [{"from": 1, "to": 3, "price": 3_000, "kind": "front"}, {"from": 4, "to": 9, "price": 1_001, "kind": "usual"}], "taken": ["1A", "5C"]}
CODES = {"LESS": {"off": 2_501, "ref": "XA-L"}, "GIFT": {"card": "gc", "left": 30_000, "until": T0 + 200 * DAY}}
LOANS = [{"id": "l3", "lender": "Sample Lender", "n": 3, "each": 1, "total": 3}]
MADE = [("Ama", "Sample", "1990-05-05"), ("Kofi", "Sample", "1988-02-01"), ("Esi", "Sample", "2018-03-01"), ("Abena", "Sample", "2026-03-01")]


def leg(n, a, b, dep, hours, airline="XA"): f = lambda c: {"code": c, "zone": Z[c][0], "country": Z[c][1]}; return {"airline": airline, "number": n, "from": f(a), "to": f(b), "dep": dep, "arr": dep + hours * 3600}
def offer(i, days, base, cancel, change, **x):
    part = lambda l, n: {"legs": l, "fare": {"adult": {"base": n, "tax": 4_003}, "child": {"base": n * 3 // 4, "tax": 4_003}, "infant": {"base": n // 10, "tax": 0}}}; out, back = T0 + days * DAY, T0 + (days + 9) * DAY
    return {"id": i, "supplier": "S", "slices": [part([leg("204", "NBO", "DLA", out, 4), leg("88", "DLA", "LHR", out + 6 * 3600, 6)] if i == "f3" else [leg("204", "NBO", "LHR", out, 9)], base), part([leg("205", "LHR", "NBO", back, 9)], base - 1_999)], "currency": "USD",
            "terms": {"cancel": cancel, "cancel_fee": 9_000, "change": change, "change_fee": 4_001, "free_s": DAY, "moved_min": 180, "refund_days": 7, "back_order": "credit_first" if i == "f2" else "card_first"}, "bags": 1, "bag_price": 2_999,
            "hold": {"until": T0 + 400 * DAY, "price_kept": i == "f4"}, "ends": T0 + 400 * DAY, "card": True, "alone_age": None, "brand": "standard", "cabin": "economy", "adds": [{"kind": "bag", "price": 2_500}, {"kind": "meal", "price": 901}, {"kind": "wifi", "price": 700}], "covers": [{"kind": "cancel", "price": 1_503, "most": 100_000, "insurer": "Sample Cover"}], **x}


OFFERS = [offer("f1", 20, 20_000, "fee", "fee"), offer("f2", 21, 23_333, "all", "free"), offer("f3", 22, 18_001, "taxes", "no"), offer("f4", 24, 26_500, "fee", "fee")]
MOVES = [{"id": "XA210", "dep": 5 * 3600, "arr": 5 * 3600, "seats": 900}]


class World:
    def __init__(s):
        s.p = Platform(); s.x, s.T = s.p.flight_trips, s.p.travel; s.n, s.t, s.ids, s.offers = 0, T0, {}, {o["id"]: o for o in OFFERS}; s.asked = []
        s.T.offer = s.offers.get; s.T.fee = lambda o: 475; s.x.seats = lambda o, i, j: SEATS; s.x.fraud = lambda r: "approved"; s.x.seek = lambda q: list(s.offers.values()); s.x.code = lambda text, o, n: CODES.get(text); s.x.loans = lambda n, c: LOANS
        s.x.points = lambda airline, number: {"left": 5_555, "until": T0 + 300 * DAY} if number == "SA1" else None; s.x.ask = lambda what, trip, **k: s.asked.append(what)

    def run(s, q):
        """One question: ["call", op, args], ["wait", seconds] or [what a partner says, ...]. Trips are named o0, o1 ...; a traveller by their place."""
        what, *a = q; real = {v: k for k, v in s.ids.items()}; i = real.get(a[0]) if a and isinstance(a[0], str) else None; s.asked = []
        if what == "wait": s.t += a[0]; s.x.tick(s.t); out = None
        elif what == "call":
            op, x = a[0], dict(a[1]); people = [s.x._tag(p) for p in s.T._get(real[x["order"]])["people"]] if x.get("order") in real else []
            for k in ("order", "swap", "id"):
                if x.get(k) in real: x[k] = real[x[k]]
            if op in ("split",): x["who"] = [people[k] if k < len(people) else "nobody" for k in x["who"]]
            elif "who" in x: x["who"] = people[x["who"]] if x["who"] < len(people) else "nobody"
            out = s.x.call("ama", op, x, s.t)
        elif what == "moved":
            l = s.T._get(i)["offer"]["slices"][a[1]]["legs"][a[2]]; new = None if a[3] is None else {"dep": l["dep"] + a[3], "arr": l["arr"] + a[3]}
            opts = [{**o, "dep": l["dep"] + o["dep"], "arr": l["arr"] + o["arr"]} for o in MOVES] if a[2] == 0 and len(s.T._get(i)["offer"]["slices"][a[1]]["legs"]) == 1 else []; s.T.flight_changed(l["airline"], l["number"], l["dep"], new, opts, s.t); out = None
        elif what == "help_answer": r = s.T._get(i); out = s.x.help_answer(i, r["people"][a[1]], *a[2:], now=s.t) if a[1] < len(r["people"]) else None
        elif what == "ticketed": n = len(s.T._get(i)["people"]); s.x.ticketed(i, a[1], [f"{a[1]}-{k}" for k in range(n)] if a[2] else None, s.t); out = None
        elif what == "refunded":
            o = s.T._get(i)["owed"]; n = o["credit"] if a[1] == "credit" else o["amount"] - o["credit"]; s.x.refunded(i, n, a[2], a[1], s.t); out = None
        elif what == "group_answer": s.x.group_answer(f"ama|{i}", {**a[1], "offer": s.offers["f1"]}, s.t); out = None
        else: out = getattr(s.x, what)(i, *a[1:], now=s.t); out = bool(out) if what != "answered" else None
        now = s.x.call("ama", "mine", {}, s.t)
        for r in now["trips"]: s.ids.setdefault(r["order"]["id"], f"o{sum(1 for v in s.ids.values() if v[0] == 'o')}")
        for g in now["groups"]: s.ids.setdefault(g["id"], f"g{sum(1 for v in s.ids.values() if v[0] == 'g')}")
        for l in now["alerts"]: s.ids.setdefault(l["id"], f"a{sum(1 for v in s.ids.values() if v[0] == 'a')}")
        return {"out": s.plain(out), "now": s.plain(now), "asked": s.asked}

    def plain(s, x):
        text = json.dumps(x)
        for k, v in s.ids.items(): text = text.replace(k, v)
        x = json.loads(text); [s._trip(r) for r in ([x] if isinstance(x, dict) and "order" in x else []) + (x.get("trips") or [] if isinstance(x, dict) else [])]
        if isinstance(x, dict): [o.pop("seats") for o in x.get("others") or []]; x.pop("key", None); x.pop("saved", None)
        if isinstance(x, dict) and "trips" in x: x["trips"].sort(key=lambda r: r["order"]["id"])
        if isinstance(x, dict) and "groups" in x: x["groups"].sort(key=lambda g: g["id"]); x["alerts"].sort(key=lambda g: g["id"])
        if isinstance(x, dict) and "credits" in x: x["credits"] = sorted(x["credits"], key=lambda c: c["id"])
        return x
    def _trip(s, r):
        o = r["order"]; at = {p: i for i, p in enumerate(o["people"])}; o["people"] = len(o["people"]); o["offer"] = o["offer"]["id"]; o["tickets"] = sorted([at[t["who"]], t["number"]] for t in o["tickets"]); r["helps"] = sorted([at[h["who"]], h["kind"], h["slice"], h["leg"], h["state"]] for h in r["helps"])
        if o["next"]: o["price"] = o["price"]["total"]


def chance(w, r):
    """What a traveller or a partner may do now, right or wrong."""
    now = w.plain(w.x.call("ama", "mine", {}, w.t)); trips = now["trips"]; new = lambda: ["call", "start", start(r)]
    if not trips or r.random() < 0.09: return new()
    if r.random() < 0.04: return ["wait", r.choice([60, 3_600, 90_000] + [d - w.t for t in trips for d in [K_dep(w, t) - 36_000] if t["order"]["state"] == "ticketed" and d > w.t and w.n > STEPS - 200][:1])]
    if r.random() < 0.06 and len(now["alerts"]) < 2: return ["call", "follow", {"from": "NBO", "to": "LHR", "out": "2026-12-21", "back": "2026-12-30", "under": r.choice([0, 40_000]), "currency": "USD"}]
    if r.random() < 0.02 and now["alerts"]: return ["call", "unfollow", {"id": now["alerts"][0]["id"]}]
    live = [t for t in trips if t["order"]["state"] not in ("refunded", "ended")][-4:]
    if not live: return new()
    x = r.choice(live); o = x["order"]; i, n, st = o["id"], o["people"], o["state"]; total = o["price"] if isinstance(o["price"], int) else o["price"]["total"]; pick = lambda *l: r.choice(l); l = o["later"]; call = lambda op, **a: ["call", op, {"order": i, **a}]
    out = []
    if st in ("held", "ready"): out += [call("pay")] * 4 + [call("share", n=pick(1, 2, 3)), call("lend", plan="l3", yes=pick(3, 4))] + [["paid", i, p["amount"], f"{i}:{p['who']}:{w.t}", p["who"]] for p in o["parts"] if not p["ref"]] * 3
    if st == "asks_yes": out += [call("yes", total=o["next"]["total"])] * 3 + [call("yes", total=1)]
    if st == "paying": out += [["paid", i, total - sum(p["amount"] for p in o["paid"]), f"{i}:p{w.t}:{len(o['paid'])}"]] * 3 + [["not_paid", i, f"{i}:no{w.n}"], ["paid", i, 1, "wrong"]] if not o.get("lender") else [["lent", i, pick(True, True, False), f"{i}:l{w.t}"]] * 3
    if st == "ticketing": out += [["ticketed", i, f"R{i}", r.random() < 0.9]] * 5
    if st == "refund_due": out += [["refunded", i, k, f"{i}:b{k}"] for k in ("card", "credit") if o["owed"][k]] * 2
    if st == "ticketed":
        c = w.x.call("ama", "cost", {"order": next(k for k, v in w.ids.items() if v == i)}, w.t); who = r.randrange(n)
        out += [call("more", picks=picks(r, n, True)), call("move", offer=pick("f1", "f2", "f4"), route=False), call("cancel", back=c["cost"]["back"] if r.random() < 0.3 else 1), call("name", who=who, given=pick("Amma", "Koffi", "Zuri"), family="Sample"), call("passport", who=who, no=pick("ab 12345", "1"), **{"from": "KE"}, until=pick("2030-01-01", "2026-12-24")),
                *[call("help", who=who, kind=pick("wheelchair", "blind", "no"))] * (r.random() < 0.3), *[call("split", who=[r.randrange(n)])] * (2 * n - 1), call("check_in"), ["moved", i, pick(0, 1), 0, pick(None, 14_400, 600, 0)], call("keep"), call("other", id="XA210"), call("others", slice=0), call("cost")]
        if c["credit"]: out += [call("keep_credit", amount=c["credit"]["amount"])]
        if x["asked"]: out += [["answered", i, r.random() < 0.8]] * 5
        out += [["help_answer", i, h[0], h[1], h[2], h[3], r.random() < 0.7] for h in x["helps"] if h[4] == "sent"][:2]
    if l and l["state"] in ("asks", "paying"): out += [call("later_pay", ask=pick(l["ask"], l["ask"], 1)), call("later_drop")] + ([["paid", i, l["ask"], f"{i}:m{w.t}"]] * 3 if l["state"] == "paying" else [])
    if l and l["state"] == "sent": out += [["later_answer", i, r.random() < 0.7]] * 4
    if l and l["state"] == "owed": out += [["later_back", i, l["ask"]]] * 2
    for g in now["groups"]:
        if g["state"] == "asked": out += [["group_answer", g["id"], {"each": 30_001, "until": w.t + DAY, "names_by": w.t + 9 * DAY}]] * 2
        if g["state"] == "offered": out += [["call", "group_yes", {"id": g["id"], "total": g["total"]}]] * 2
        if g["state"] == "kept": out += [["call", "group_names", {"id": g["id"], "names": [f"Per{chr(97 + k)} Sample" for k in range(pick(g["n"], g["n"], 3))]}]]
    if len(now["groups"]) < 3: out += [["call", "group", {"from": "NBO", "to": pick("LHR", "NBO"), "out": "2026-12-21", "back": "2026-12-30", "n": pick(9, 10, 12)}]] * (r.random() < 0.2)
    if not out: return new()
    return r.choice(out)


def K_dep(w, t): return w.offers[t["order"]["offer"].split("#")[0]]["slices"][0]["legs"][0]["dep"]


def picks(r, n, later=False):
    out = []
    for _ in range(r.randrange(1 if later else 0, 4)):
        k = r.choice(["seat", "seat", "bag", "meal", "wifi", "pet"]); out.append({"kind": k, "who": r.randrange(n), "slice": r.randrange(2), "leg": 0, **({"label": f"{r.randrange(1, 11)}{r.choice('ABCF')}"} if k == "seat" else {"label": r.choice(["vegan", "halal"])} if k == "meal" else {})})
    return out


def start(r):
    people = r.sample(MADE, r.choice([1, 1, 2, 2, 3, 4])); i, codes, use = r.choice(["f1", "f1", "f2", "f3", "f4", "zz"]), r.choice([[], [], [], ["LESS"], ["GIFT"], ["LESS", "GIFT"], ["NO"]]), r.choice([[], [], ["airline"], ["airline", "gift", "points"]])
    return {"key": f"k{r.random()}", "offer": i, "people": [{"given": g, "family": f, "born": b, "ff": r.choice(["", "SA1"]), **({"pass": {"no": "AB123456", "from": "KE", "until": "2031-01-01"}} if r.random() < 0.7 else {})} for g, f, b in people], "bags": r.choice([0, 0, 2, 5]), "picks": picks(r, len(people)), "covers": r.choice([[], [], [], ["cancel"]]), "codes": codes, "use": use, "total": 0}


def mark(x): return hashlib.sha256(json.dumps(x, sort_keys=True, separators=(",", ":")).encode()).hexdigest()[:12]
def short(x): return {"ok": x["ok"], **({"why": x["why"]} if x.get("why") else {}), "all": mark(x)} if isinstance(x, dict) else x


SHOW = int(sys.argv[sys.argv.index("--show") + 1]) if "--show" in sys.argv else -1       # one step in full, to look at


def build():
    w, r, steps = World(), random.Random(int(os.environ.get("PLAY_SEED", "20261230"))), []
    for n_ in range(STEPS):
        w.n = n_; q = chance(w, r)
        if q[0] == "call" and q[1] == "start" and r.random() < 0.95:                       # the page shows the whole price; found here by asking with it
            for n in totals(w, q[2]): q[2]["total"] = n
        if r.random() < 0.02:
            i = r.choice(["f1", "f2", "f3", "f4"]); q = ["price", i, r.choice([-700, 300, 900])]
        if q[0] == "price":
            o = w.offers[q[1]]; w.offers[q[1]] = json.loads(json.dumps(o)); w.offers[q[1]]["slices"][0]["fare"]["adult"]["base"] += q[2]; steps.append({"q": q}); continue
        x = w.run(json.loads(json.dumps(q))); steps.append({"q": q, "asked": x["asked"], "said": short(x["out"]), "now": mark(x["now"])} if n_ != SHOW else {"q": q, **x})
    return {"note": "Written by tools/flights_play_vectors.py. Do not edit by hand.", "t0": T0, "fee": 475, "offers": OFFERS, "seats": SEATS, "codes": CODES, "loans": LOANS, "moves": MOVES, "steps": steps}


def totals(w, a):
    from core import flights as F
    from core import travel as K
    o = w.offers.get(a["offer"])
    if not o or F.can(o, [{"ref": str(i), "born": p["born"]} for i, p in enumerate(a["people"])], a["bags"], w.t, True): return []
    kinds = K.ages(o, [p["born"] for p in a["people"]]); x = F.adds(o, kinds, a["picks"], lambda *_: SEATS)
    if isinstance(x, str): return []
    return [K.price({**o, "off": {"ref": "XA-L", "amount": 2_501}} if "LESS" in a["codes"] else o, kinds, a["bags"], 475, x, F.covers(o, len(a["people"]), a["covers"]))["total"]]


def main():
    v = build()
    text = json.dumps(v, ensure_ascii=False, sort_keys=True, separators=(",", ":")) + "\n"
    if "--check" in sys.argv:
        with open(OUT, encoding="utf-8") as f: ok = f.read() == text
        print("flights play agrees" if ok else "contract/vectors/flights-play.v1.json is stale: run python3 tools/flights_play_vectors.py"); return 0 if ok else 1
    if SHOW >= 0: print(json.dumps(v["steps"][SHOW], sort_keys=True)); return 0
    with open(OUT, "w", encoding="utf-8") as f: f.write(text)
    ops = {}
    for s in v["steps"]:
        k = s["q"][1] if s["q"][0] == "call" else s["q"][0]; ok = (s.get("said") or {}).get("ok", True) if isinstance(s.get("said"), dict) or s.get("said") is None else s["said"]; ops.setdefault(k, [0, 0])[0 if ok else 1] += 1
    print(ops); return 0


if __name__ == "__main__": sys.exit(main())
