"""Events and cinema in the cloud and on the page: contract/vectors/shows.v1.json. core/shows.py plays days of an organiser with chance acts; ts/test/showsvectors.test.ts plays the same acts on
ts/src/showlive.ts and must get the same answers, orders, tickets and links. Run after a change to either; --check only compares."""
import json
import os
import random
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core.shows import Shows  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "shows.v1.json")
T, H = 1796720400, 3600                                                          # Tuesday 8 December 2026, 09:00 UTC
PEOPLE = {"o": "owner", "m": "manager", "d": "desk", "c": "staff"}


def rows(l, n, no=()): return [{"id": x, "seats": n, **({"not": list(no)} if no else {})} for x in l]
def sec(i, kind, price, room=0, r=(), phases=None, side="any"): return {"id": i, "level": 1, "kind": kind, "side": side, "rows": list(r), "room": room, "phases": phases or [{"n": 0, "price": price}]}


def day(seed):
    rnd = random.Random(seed); w = {"t": T, "c": 0}; steps = []
    def code(): w["c"] += 1; return f"K{w['c']}"
    e = Shows(PEOPLE, lambda: w["t"], code, lambda c: f"#{c}")
    def act(op, *a):
        a = json.loads(json.dumps(a)); r = getattr(e, op)(*json.loads(json.dumps(a))); steps.append({"t": w["t"], "op": op, "a": a, "out": json.loads(json.dumps(r))}); return r
    hall = [sec("A", "seat", 0, 0, rows("AB", 6, [3]), [{"n": 4, "price": 2500}, {"n": 3, "price": 2900}, {"n": 0, "price": 3301}]), sec("S", "stand", 1800, 14), sec("W", "chair", 1200, 0, rows("W", 3)), sec("H", "seat", 900, 0, rows("CD", 5), None, "home")]
    act("add_event", {"name": "x", "at": T + 9 * H, "sections": hall}, "d"); act("add_event", {"name": " ", "at": T + 9 * H, "sections": hall}, "o"); act("add_event", {"name": "x", "at": T, "sections": hall}, "o"); act("add_event", {"name": "x", "at": T + 9 * H, "sections": [*hall, hall[0]]}, "o"); act("add_event", {"name": "x", "at": T + 9 * H, "sections": []}, "o")
    act("add_event", {"name": "x", "at": T + 9 * H, "sections": hall, "less": {"dogs": 1}}, "o"); act("add_event", {"name": "x", "at": T + 9 * H, "sections": hall, "less": {"kids": 10001}}, "o")
    evs = [act("add_event", {"name": n, "at": T + h * H, "sections": json.loads(json.dumps(s)), **x}, "o")["id"] for n, h, s, x in (("Cup", 60, hall, {"limit": 5, "tour": "cup", "back_h": 1, "less": {"kids": 5000, "seniors": 7550}}), ("Cup 2", 80, hall, {"limit": 5, "tour": "cup"}), ("Late", 30, [sec("A", "seat", 1500, 0, rows("ABC", 4))], {"adult": True, "opens": T + 2 * H, "back_h": 24}), ("Film", 26, [sec("H", "seat", 700, 0, rows("ABCDEF", 6))], {"kind": "cinema", "minutes": 104, "limit": 8, "back_h": 1}), ("Free", 40, [sec("S", "stand", 0, 30)], {}))]
    act("most", 40, "d"); act("most", 40, "m"); act("gates", 3, "o"); O, orders, links, codes, n = e.s["orders"], [], [], {}, 0
    act("add_plan", {"name": "x", "price": 100, "visits": 3, "days": 9}, "d"); act("add_plan", {"name": " ", "price": 100, "visits": 3, "days": 9}, "o"); act("add_plan", {"name": "x", "price": 0, "visits": 3, "days": 9}, "o"); act("add_plan", {"name": "x", "price": 1, "visits": 0, "days": 9}, "o"); act("add_plan", {"name": "x", "price": 1, "visits": 3, "days": 2000}, "o"); act("add_plan", {"name": "x", "price": 1, "events": evs[:1], "section": "A"}, "o"); act("add_plan", {"name": "x", "price": 1, "events": evs[:2], "section": "Z"}, "o")
    plans = [act("add_plan", x, "m")["id"] for x in ({"name": "Four", "price": 6001, "visits": 4, "days": 3, "back_days": 1}, {"name": "Cheap", "price": 3000, "visits": 6, "days": 1, "most": 1800}, {"name": "Films", "kind": "cinema", "price": 2500, "visits": 5, "days": 9, "most": 1000}, {"name": "Season", "price": 5555, "events": evs[:2], "section": "A", "back_days": 1}, {"name": "Stand", "price": 3001, "events": evs[:2], "section": "S"}, {"name": "Chair", "price": 2000, "events": evs[:2], "section": "W"})]; W, packs = e.s["passes"], []
    act("add_snack", "Popcorn", 900, "d"); act("add_snack", " ", 900, "o"); act("add_snack", "Popcorn", 0, "o"); food = [act("add_snack", n, p, "o")["id"] for n, p in (("Popcorn", 900), ("Water", 500), ("popcorn", 950))]; act("end_snack", "x0", "o")
    new = lambda: rnd.choice(["AB", "ABC", "BC"])
    for n in range(420):
        w["t"] += rnd.choice([20, 60, 200, 400, 700]); k = rnd.random(); v = rnd.choice(evs); some = lambda *st: rnd.choice([i for i in orders if O[i]["state"] in st][-8:] or orders[-1:] or [None])
        if k < .34 or not orders:
            x = rnd.choice(e.event(v)["sections"]); a = {"key": f"k{n - (rnd.random() < .05)}", "adult": rnd.random() < .8, "needs_chair": rnd.random() < .5, "club": rnd.choice(["any", "home", "away"]), "source": rnd.choice(["lynkbooking", "own_link"])}
            if rnd.random() < .4 and x["rows"]: r = rnd.choice(x["rows"]); a["seats"] = [f"{r['id']}{rnd.randint(1, r['seats'] + 1)}" for _ in range(rnd.choice([1, 2]))]
            else: a["n"] = rnd.choice([1, 1, 2, 3, 4, 7])
            mine = [i for i in packs if W[i]["state"] == "booked" and not W[i]["events"]]
            if mine and rnd.random() < .5: a["pass"] = rnd.choice(mine[-4:] + ["w0"][: rnd.random() < .05])
            if rnd.random() < (.05 if "pass" in a else .3): a["kids"] = rnd.choice([1, 1, 2, -1])
            if rnd.random() < .15: a["seniors"] = 1
            if rnd.random() < .25: a["snacks"] = {rnd.choice(food): rnd.choice([1, 2, 21]) for _ in "ab"}
            r = act("hold", v, x["id"] if rnd.random() < .98 else "Z", W[a["pass"]]["customer"] if a.get("pass") in W and rnd.random() < .97 else f"p{n % 11}", a)
            if r["ok"] and r["id"] not in orders: orders.append(r["id"])
            if r["ok"] and rnd.random() < .3:
                i = r["id"]; r = act("split", i, O[i]["customer"] if rnd.random() < .95 else "x")
                if r["ok"]:
                    orders.extend(r["codes"])
                    for c in r["codes"].values(): act("join", c, f"p{rnd.randint(0, 11)}", {"adult": rnd.random() < .8}) if rnd.random() < .8 else None
        elif k < .40:
            r = act("buy", rnd.choice(plans), f"p{rnd.randint(0, 10)}", {"key": f"w{n - (rnd.random() < .05)}", "adult": rnd.random() < .9, "needs_chair": rnd.random() < .5, **({"seat": rnd.choice(["A1", "A5", "B2", "Q1"])} if rnd.random() < .4 else {})})
            if r["ok"] and r["id"] in W:
                packs.append(r["id"]) if r["id"] not in packs else None; act("book_pass", r["id"]) if rnd.random() < .8 else None; orders.extend(o["id"] for o in O.values() if o.get("pass") == r["id"] and o["id"] not in orders)
        elif k < .42 and packs: i = rnd.choice(packs[-6:]); act("cancel_pass", i, rnd.choice([W[i]["customer"], W[i]["customer"], "d", "x"])); act("left", i)
        elif k < .54: i = some("held"); act("book", i)
        elif k < .57: act("let_go", some("held"))
        elif k < .64:
            r = act("codes_of", some("booked"))
            if r["ok"]: codes.update(r["codes"])
        elif k < .69: i = some("booked", "held"); act("cancel", i, rnd.choice([O[i]["customer"], O[i]["customer"], "d", "x"]))
        elif k < .77:
            i = some("booked"); l = O[i]["tickets"][: rnd.choice([1, 2, 9])]; r = act("give", i, O[i]["customer"] if rnd.random() < .95 else "x", l, rnd.choice([0, 500, 700, 9999]))
            if r["ok"]: links.append((r["id"], r["code"]))
        elif k < .84 and links:
            g, c = rnd.choice(links[-4:]); r = act("take", c, f"p{rnd.randint(0, 11)}", {"key": f"g{n}", "adult": rnd.random() < .8})
            if r["ok"]: orders.append(r["id"]); act("book", r["id"]) if rnd.random() < .7 else None
        elif k < .86 and links: g, c = rnd.choice(links[-4:]); act("ungive", g, O[e.s["gives"][g]["order"]]["customer"] if rnd.random() < .8 else "x")
        elif k < .94 and codes: t = rnd.choice(list(codes)[-12:]); d = f"#{codes[t]}" if rnd.random() < .95 else "#no"; at = e.ticket(t)["event"] if rnd.random() < .95 else v; g = rnd.choice([0, 1, 2]); [act("scan", d, at, "c", y, g) for y in rnd.choice([("in",), ("in", "in"), ("out",), ("in", "out", "in")])]
        elif k < .95 and codes: act("hand", f"#{codes[rnd.choice(list(codes)[-20:])]}", "c")
        elif k < .96: act("gate_net", rnd.choice([0, 1, 2, 7]), rnd.random() < .5, "d"); act("people_in", rnd.choice([1, 5, 30, -2, -50]), "c")
        elif k < .98: act("layout", v, [sec("A", "seat", 0, 0, rows(new(), 6), [{"n": 4, "price": 2500}, {"n": 0, "price": 3000}]), sec("S", "stand", 1800, rnd.choice([1, 14, 20])), sec("W", "chair", 1200, 0, rows("W", 4))], rnd.choice("oc"))
        elif k < .99: act("move", v, w["t"] + rnd.choice([5, 60, 90]) * H, rnd.choice("oomc")); [act("choose", i, O[i]["customer"], rnd.choice(["day", "money"])) for i in [i for i in orders if O[i]["ask"]][-6:]]
        elif n > 250: act("off", v, "o")
        if n % 40 == 0: act("sweep"); [act("season_seat", p) for p in plans[3:]]; act("end_plan", plans[1], "o") if n == 360 else None; [act(q, y, x["id"]) for q in ("taken", "free") for y in evs for x in e.event(y)["sections"]]
    act("sweep"); return {"steps": steps, "end": {"orders": [[o["id"], o["state"], o["total"], o["customer"], o["tickets"], o["ask"], o["give"]] for o in O.values()], "tickets": [[t["id"], t["seat"], t["section"], t["phase"], t["price"], t["owner"], t["order"], t["state"], t["digest"]] for t in e.s["tickets"].values()], "gives": [[g["id"], g["state"], g["taker"]] for g in e.s["gives"].values()], "passes": [[p["id"], p["state"], p["total"], p["customer"], p["seat"], p["ends"], p["lost"]] for p in W.values()], "events": [[v["id"], v["at"], v["stopped"], v["moved"]] for v in e.s["events"].values()], "house": e.s["house"]}}


def build(): return {"people": PEOPLE, "days": [day(i) for i in range(4)]}


if __name__ == "__main__":
    text = json.dumps(build(), ensure_ascii=False, separators=(",", ":")) + "\n"
    if "--check" in sys.argv: sys.exit(0 if open(OUT, encoding="utf-8").read() == text else "contract/vectors/shows.v1.json is out of date: python3 tools/shows_vectors.py")
    open(OUT, "w", encoding="utf-8").write(text); d, seen = json.loads(text)["days"], {}
    for x in d:
        for y in x["steps"]: k = (y["op"], (y["out"].get("why") or "ok") if isinstance(y["out"], dict) else "n"); seen[k] = seen.get(k, 0) + 1
    if "-v" in sys.argv: print(seen)
    print("shows:", sum(len(x["steps"]) for x in d), "steps")
