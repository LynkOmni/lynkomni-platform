"""Events and cinema for the cloud (section 8; blueprint 64.12.12; catalog/shows.v1.json): a place is sold once and at the price that was seen, one limit for each person, wheelchair places apart,
a ticket passed on for no more than was paid, a choice when an event moves or falls away, gates that work without a network, and a house that is never over its number. The twin of
ts/src/showlive.ts and of the places of ts/src/eventlive.ts; both must agree on every case of contract/vectors/shows.v1.json (python3 tools/shows_vectors.py after a change). Everything is plain
dicts, a person is only a reference, a code is kept only as a digest and money is whole minor units. An order is what somebody pays for; its tickets may later belong to somebody else."""
import re
import json
import os

from core.bookings import SAFE, no, share

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
R = json.load(open(os.path.join(ROOT, "catalog", "shows.v1.json"), encoding="utf-8"))
O = json.load(open(os.path.join(ROOT, "catalog", "offers.v1.json"), encoding="utf-8"))
PAGE = R["event"]["page"]
SAID = ("cat", "about", "area", "doors", "from_age", "facts", "film", "with")
KINDS, SMALL, P = ("events", "orders", "tickets", "gives", "plans", "passes"), ("house",), R["event"]["pass"]
HOLD, CHOOSE, SOLD = R["hold_s"], R["event"]["choose_h"] * 3600, ("sold", "in", "out")


def whole(n, least=0): return isinstance(n, int) and not isinstance(n, bool) and least <= n <= SAFE
def home(i, gates):
    """The gate a ticket belongs to: a gate without a network takes only its own, so a copy never gets in twice."""
    h = 2166136261
    for c in i: h = ((h ^ ord(c)) * 16777619) & 0xFFFFFFFF
    h ^= h >> 13; h = (h * 1540483477) & 0xFFFFFFFF; return (h ^ (h >> 15)) % gates


def film(x):
    """The address of a trailer outside LynkOmni: a safe web address. It opens after the leaving notice."""
    return isinstance(x, str) and len(x) <= 300 and bool(re.fullmatch(r"https://[^\s/.]+(\.[^\s/.]+)+(/\S*)?", x))


def acts(l):
    """Who is on stage: at most twenty names, each once."""
    return list(dict.fromkeys(y for x in (l or [])[:20] if (y := " ".join(str(x).split())[:80])))



def page(kind, x):
    """What customers read about an event, checked; or the word of what is wrong. What is empty is left out."""
    out, words = {}, lambda v, most: str(v or "").strip()[:most]
    if x.get("film"):
        if not film(x["film"]): return "link"
        out["film"] = x["film"]
    if acts(x.get("with")): out["with"] = acts(x["with"])
    if x.get("cat"):
        if x["cat"] not in O["cats"][kind]: return "cat"
        out["cat"] = x["cat"]
    for k in ("about", "area"):
        if words(x.get(k), PAGE[k]): out[k] = words(x[k], PAGE[k])
    for k, most in (("doors", PAGE["doors_most"]), ("from_age", PAGE["age_most"])):
        if x.get(k):
            if not whole(x[k]) or x[k] > most: return "number"
            out[k] = x[k]
    if x.get("facts"):
        if set(x["facts"]) - set(O["facts"][kind]): return "facts"
        out["facts"] = [f for f in O["facts"][kind] if f in x["facts"]]
    return out


class Shows:
    """touched names every record an act changed, as (kind, id)."""

    def __init__(s, people, now, code, digest, state=None):
        s.people, s.now, s._code, s._digest = people, now, code, digest; s.s = state or {"n": 0, **{k: {} for k in KINDS}, **s.empty()}
        s.made, s.touched, s.keys, s.codes, s.open, s.at, s.n, s.mine, s.used, s.wait = [], set(), {}, {}, [], {}, {}, {}, {}, []
        for o in s.s["orders"].values():
            s.keys[o["key"]] = o["id"]
            if o["state"] == "held": s.open.append(o["id"])
        for p in s.s["passes"].values():
            s.keys[p["key"]] = p["id"]
            if p["state"] == "held": s.wait.append(p["id"])
        for t in s.s["tickets"].values():
            if t["digest"]: s.codes[t["digest"]] = t["id"]
            if t["state"] != "gone": s._count(t, 1)
    @staticmethod
    def empty(): return {"house": {"most": 0, "in": 0, "gates": 1, "off": [], "snacks": []}}

    # ---- small things
    def id(s, p):
        while True:
            s.s["n"] += 1; i = f"{p}{s.s['n']}"
            if all(i not in s.s[k] for k in KINDS): s.made.append(i); return i
    def may(s, who, what): return s.people.get(who) in R["roles"][what]
    def _t(s, kind, i): s.touched.add((kind, i))
    def event(s, i): return s.s["events"].get(i)
    def order(s, i): return s.s["orders"].get(i)
    def ticket(s, i): return s.s["tickets"].get(i)
    def section(s, e, i): return next((x for x in (s.event(e) or {"sections": []})["sections"] if x["id"] == i), None)
    @staticmethod
    def size(x): return x["room"] if x["kind"] == "stand" else sum(r["seats"] - len(r.get("not") or []) for r in x["rows"])
    @staticmethod
    def is_seat(x, seat): return any(seat.startswith(r["id"]) and (n := seat[len(r["id"]):]).isascii() and n.isdigit() and 1 <= int(n) <= r["seats"] and int(n) not in (r.get("not") or []) for r in x["rows"])
    def _count(s, t, d):
        """Who has which place, how many of each phase are gone, and how many one person has over a whole tour."""
        k = (s.event(t["event"])["tour"], t["owner"]); p = s.n.setdefault((t["event"], t["section"]), {}); p[t["phase"]] = p.get(t["phase"], 0) + d
        if not t.get("season"): s.mine[k] = s.mine.get(k, 0) + d
        if t.get("pass"): s.used[t["pass"]] = s.used.get(t["pass"], 0) + d
        if t["seat"]:
            if d > 0: s.at[(t["event"], t["seat"])] = t["id"]
            else: s.at.pop((t["event"], t["seat"]), None)
    def _put(s, t, **x):
        """A ticket changes, and every count with it."""
        if t["state"] != "gone": s._count(t, -1)
        t.update(x); s._t("tickets", t["id"]); s._t("passes", t["pass"]) if t.get("pass") else None
        if t["state"] != "gone": s._count(t, 1)

    # ---- events
    @staticmethod
    def _good(l):
        ids, seats = [x["id"] for x in l], [r["id"] for x in l for r in x["rows"]]
        return bool(l) and len(l) <= 80 and len(set(ids)) == len(ids) and len(set(seats)) == len(seats) and all(x["kind"] in R["event"]["sections"] and x["side"] in R["event"]["sides"] and 0 < Shows.size(x) <= 200_000 and x["phases"] and all(whole(p["price"]) and whole(p["n"]) for p in x["phases"]) and not (x["kind"] == "stand" and x["rows"]) and all(whole(r["seats"], 1) and r["seats"] <= 500 for r in x["rows"]) for x in l)
    def add_event(s, x, by):
        if not s.may(by, "set_up"): return no("not_allowed")
        name = str(x["name"]).strip()[:100]
        if not name: return no("name")
        if not whole(x["at"]) or x["at"] <= s.now(): return no("time")
        if not s._good(x["sections"]) or not whole(x.get("limit", 6), 1) or not whole(x.get("back_h") or 0): return no("sections")
        less = x.get("less") or {}
        if set(less) - set(R["event"]["groups"]) or any(not whole(b) or b > 10000 for b in less.values()): return no("less")
        kind = "cinema" if x.get("kind") == "cinema" else "event"; say = page(kind, x)
        if isinstance(say, str): return no(say)
        i = s.id("v"); s.s["events"][i] = {"id": i, "tour": str(x.get("tour") or i), "name": name, "kind": "cinema" if x.get("kind") == "cinema" else "event", "at": x["at"], "opens": x.get("opens", 0), "minutes": x.get("minutes") or 120, "adult": x.get("adult") is True, "limit": x.get("limit", 6), "back_h": x.get("back_h"), "sections": x["sections"], "stopped": False, "moved": 0, **({"plan": x["plan"]} if x.get("plan") else {}), **({"less": less} if less else {}), **({"line": True} if x.get("line") is True else {}), **say}
        s._t("events", i); return {"ok": True, "id": i}
    def layout(s, e, sections, by, plan=None):
        """Another layout of the house for an event on sale: everybody keeps their place by its name, at what they paid. Would one be gone, nothing changes and they are named."""
        if not s.may(by, "set_up"): return no("not_allowed")
        v = s.event(e)
        if not v or v["stopped"]: return no("no_event")
        if not s._good(sections): return no("sections")
        s.sweep(); to, room, lose = [], {}, []
        for t in s.s["tickets"].values():
            if t["event"] != e or t["state"] == "gone": continue
            was = s.section(e, t["section"])
            x = next((x for x in sections if x["kind"] == was["kind"] and ((x["id"] == was["id"] and room.get(x["id"], 0) < x["room"]) if was["kind"] == "stand" else s.is_seat(x, t["seat"]))), None)
            if x: to.append((t, x)); room[x["id"]] = room.get(x["id"], 0) + 1
            else: lose.append(t["id"])
        if lose: return {"ok": False, "why": "lose", "lose": lose}
        for t, _ in to: s._count(t, -1)
        v["sections"] = sections; s._t("events", e); v.pop("plan", None); v.update({"plan": plan} if plan else {})
        for t, x in to: t["section"], t["phase"] = x["id"], min(t["phase"], len(x["phases"]) - 1); s._count(t, 1); s._t("tickets", t["id"])
        return {"ok": True}
    def taken(s, e, x): return sum(s.n.get((e, x), {}).values())
    def free(s, e, x): return s.size(s.section(e, x)) - s.taken(e, x)
    def seats(s, e): return sorted(k[1] for k in s.at if k[0] == e)
    def phase(s, e, x, i=0):
        """The phase the next place of a section is sold in, when i more are already meant."""
        n, l = s.n.get((e, x["id"]), {}), x["phases"]; left = i
        for j, p in enumerate(l[:-1]):
            room = p["n"] - n.get(j, 0)
            if left < room: return j
            left -= max(0, room)
        return len(l) - 1
    def price(s, e, x, n): return sum(x["phases"][s.phase(e, x, i)]["price"] for i in range(n))
    @staticmethod
    def groups(v, n, a):
        """Who sits on each of n places, adults first, or None when the event has no such price. What each group pays is a share of the place's price."""
        g = [k for k in R["event"]["groups"] for _ in range(a.get(k) or 0) if whole(a.get(k) or 0)]; return None if any(not whole(a.get(k) or 0) for k in R["event"]["groups"]) or len(g) > n or any(k not in (v.get("less") or {}) for k in g) else [""] * (n - len(g)) + g
    def together(s, e, x, n):
        for r in x["rows"]:
            run = []
            for i in range(1, r["seats"] + 1):
                seat = f"{r['id']}{i}"; run = [] if i in (r.get("not") or []) or (e, seat) in s.at else [*run, seat]
                if len(run) == n: return run
        return None

    # ---- snacks that are paid with the tickets
    def add_snack(s, name, price, by):
        name, l = str(name).strip()[:60], s.s["house"].setdefault("snacks", [])
        if not s.may(by, "set_up"): return no("not_allowed")
        if not name: return no("name")
        if not whole(price, 1) or len(l) >= R["event"]["snacks"]["most"]: return no("not_whole")
        had = next((x for x in l if x["name"].casefold() == name.casefold()), None)
        if had: had["price"] = price; return {"ok": True, "id": had["id"]}
        i = s.id("x"); l.append({"id": i, "name": name, "price": price}); return {"ok": True, "id": i}
    def end_snack(s, i, by):
        l = s.s["house"].setdefault("snacks", [])
        if not s.may(by, "set_up"): return no("not_allowed")
        if all(x["id"] != i for x in l): return no("state")
        s.s["house"]["snacks"] = [x for x in l if x["id"] != i]; return {"ok": True}
    def snack_list(s, want):
        """What was asked for, at the prices of this moment; None when something of it is not there."""
        l = {x["id"]: x for x in s.s["house"].get("snacks") or []}
        return None if any(k not in l or not whole(n, 1) or n > R["event"]["snacks"]["each"] for k, n in want.items()) else [{"name": x["name"], "price": x["price"], "n": want[k]} for k, x in l.items() if k in want]
    def hand(s, digest, by):
        """A ticket shown at the counter: what was ordered with it is handed over, once."""
        if not s.may(by, "see"): return no("not_allowed")
        k = s.codes.get(digest)
        if not k or s._given(k): return no("not_valid")
        o = s.order(s.ticket(k)["order"])
        if not o.get("snacks"): return no("no_snacks")
        if o.get("handed"): return no("used")
        o["handed"] = True; s._t("orders", o["id"]); return {"ok": True, "snacks": o["snacks"]}

    # ---- a sale
    def sweep(s):
        """Who did not pay in time keeps nothing; whoever passed a ticket on has it back to pass on again."""
        out = []
        for i in list(s.open):
            o = s.order(i)
            if o["state"] == "held" and o["until"] > s.now(): continue
            s.open.remove(i)
            if o["state"] == "held": s._drop(o); out.append(i)
        for i in list(s.wait):
            p = s.s["passes"][i]
            if p["state"] == "held" and p["until"] > s.now(): continue
            s.wait.remove(i)
            if p["state"] == "held": p["state"] = "off"; s._t("passes", i); out.append(i)
        return out
    def _drop(s, o):
        o["state"] = "off"; s._t("orders", o["id"])
        if o["give"]: g = s.s["gives"][o["give"]]; g["taker"] = None; s._t("gives", g["id"])
        else: [s._put(s.ticket(i), state="gone") for i in o["tickets"]]
    def hold(s, e, x, who, a):
        """Ten minutes at the price of this moment. a: n or seats, key, and what the person said: needs_chair, adult, club, source."""
        s.sweep(); had = s.keys.get(a["key"])
        if had: o = s.order(had); return {"ok": True, "id": had, "total": o["total"]}
        v, c, club = s.event(e), s.section(e, x), a.get("club")
        if not v or not c or v["stopped"] or s.now() >= v["at"] + v["minutes"] * 60: return no("no_event")
        if s.now() < v["opens"]: return no("not_open")
        if v["adult"] and not a.get("adult"): return no("adult")
        if c["kind"] == "chair" and not a.get("needs_chair"): return no("chair_only")
        if c["side"] != "any" and club and club != "any" and club != c["side"]: return no("other_side")
        want = a.get("seats") or None; n = len(want) if want else a.get("n", 1)
        if not whole(n, 1) or s.mine.get((v["tour"], who), 0) + n > v["limit"]: return no("limit")
        if s.free(e, x) < n: return no("full")
        g = s.groups(v, n, a)
        if g is None: return no("less")
        if a.get("pass") and (w := s._pass_ok(a["pass"], v, c, who, n, any(g))): return no(w)
        extra = s.snack_list(a.get("snacks") or {})
        if extra is None: return no("no_snacks")
        seats = [""] * n if c["kind"] == "stand" else [str(q) for q in want] if want else s.together(e, c, n)
        if not seats: return no("apart")
        if c["kind"] != "stand" and (len(set(seats)) < n or any((e, q) in s.at or not s.is_seat(c, q) for q in seats)): return no("taken")
        i = s.id("o"); o = s.s["orders"][i] = {"id": i, "customer": who, "event": e, "tickets": [], "key": a["key"], "made": s.now(), "until": s.now() + HOLD, "state": "held", "total": sum(x["price"] * x["n"] for x in extra), "source": a.get("source") or "front_desk", "ask": None, "give": None, **({"pass": a["pass"]} if a.get("pass") else {}), **({"snacks": extra} if extra else {})}; s.keys[a["key"]] = i; s.open.append(i); s._t("orders", i)
        for seat, who_for in zip(seats, g):
            j = s.phase(e, c); k = s.id("t"); t = s.s["tickets"][k] = {"id": k, "event": e, "section": x, "seat": seat, "price": 0 if a.get("pass") else share(c["phases"][j]["price"], v["less"][who_for]) if who_for else c["phases"][j]["price"], "phase": j, "owner": who, "order": i, "digest": "", "state": "held", **({"group": who_for} if who_for else {}), **({"pass": a["pass"]} if a.get("pass") else {})}; s._count(t, 1); s._t("tickets", k); o["tickets"].append(k); o["total"] += t["price"]
        return {"ok": True, "id": i, "total": o["total"]}
    def book(s, i):
        """Paid in full, or for nothing: each ticket is its owner's now. A ticket that was passed on has a new code and leaves the order it came from."""
        o = s.order(i)
        if o["state"] == "booked": return {"ok": True}
        if o["state"] != "held" or o["until"] <= s.now(): return no("time_over")
        o["state"] = "booked"; s._t("orders", i)
        if o["give"]:
            g = s.s["gives"][o["give"]]; old = s.order(g["order"]); g["state"] = "taken"; s._t("gives", g["id"]); old["total"] -= o["total"]; old["tickets"] = [t for t in old["tickets"] if t not in g["tickets"]]; s._t("orders", old["id"])
            for k in g["tickets"]: t = s.ticket(k); s.codes.pop(t["digest"], None); s._put(t, owner=o["customer"], order=i, digest="", price=o["total"] // len(g["tickets"]))
        else: [s._put(s.ticket(k), state="sold") for k in o["tickets"]]
        return {"ok": True}
    def codes_of(s, i, ready=None):
        """New codes for the phone or the paper of this moment; the ones before stop. ready: digests a desk already gave out."""
        o = s.order(i); out = {}
        if o["state"] != "booked": return no("state")
        for j, k in enumerate(o["tickets"]):
            t = s.ticket(k)
            if t["state"] not in SOLD or s._given(k): continue
            s.codes.pop(t["digest"], None); c = None if ready else s._code(); t["digest"] = ready[j] if ready else s._digest(c); s.codes[t["digest"]] = k; s._t("tickets", k); out[k] = c
        return {"ok": True, "codes": out}
    def split(s, i, who):
        """Friends who sit together and pay each for themselves: every place but the first is an order of its own, with a link. Who does not pay in time loses only their own place."""
        o = s.order(i)
        if not o or o["customer"] != who or o["state"] != "held" or o["until"] <= s.now() or o["give"] or o.get("pass") or o.get("with") or len(o["tickets"]) < 2: return no("state")
        rest, out = o["tickets"][1:], {}; o["tickets"] = o["tickets"][:1]; s._t("orders", i)
        for k in rest:
            t, c, j = s.ticket(k), s._code(), s.id("o"); s.s["orders"][j] = {"id": j, "customer": who, "event": o["event"], "tickets": [k], "key": f"{o['key']}|{k}", "made": s.now(), "until": o["until"], "state": "held", "total": t["price"], "source": o["source"], "ask": None, "give": None, "with": i, "friend": s._digest(c)}
            s.keys[f"{o['key']}|{k}"] = j; s.open.append(j); s._t("orders", j); t["order"] = j; s._t("tickets", k); o["total"] -= t["price"]; out[j] = c
        return {"ok": True, "codes": out}
    def friend(s, code): d = s._digest(code); return next((o for i in s.open if (o := s.order(i)).get("friend") == d and o["state"] == "held" and o["until"] > s.now()), None)
    def join(s, code, who, a):
        """A friend opens the link: the place beside the others is held for them now, at the price that was seen."""
        s.sweep(); o = s.friend(code)
        if not o or o["customer"] == who: return no("state")
        v = s.event(o["event"])
        if v["adult"] and not a.get("adult"): return no("adult")
        if s.mine.get((v["tour"], who), 0) + 1 > v["limit"]: return no("limit")
        o["customer"], o["friend"] = who, ""; s._t("orders", o["id"]); s._put(s.ticket(o["tickets"][0]), owner=who); return {"ok": True, "id": o["id"], "total": o["total"]}
    def let_go(s, i):
        o = s.order(i)
        if o["state"] != "held": return no("state")
        s._drop(o); return {"ok": True}
    # ---- passes: so many visits for one price, or one place at every event of a season
    def plan(s, i): return s.s["plans"].get(i)
    def add_plan(s, x, by):
        """What the house sells: visits and days for films or events, or the events of a season with the section the place is in."""
        if not s.may(by, "set_up"): return no("not_allowed")
        name, l, kind = str(x["name"]).strip()[:100], list(x.get("events") or []), "cinema" if x.get("kind") == "cinema" else "event"
        if not name: return no("name")
        if not whole(x["price"], 1) or not whole(x.get("most") or 0) or not whole(x.get("back_days") or 0): return no("not_whole")
        if l:
            if len(l) < 2 or len(l) > P["events_most"] or len(set(l)) < len(l) or any(not (v := s.event(e)) or v["stopped"] or v["at"] <= s.now() or not s.section(e, x.get("section") or "") for e in l): return no("no_event")
        elif not whole(x.get("visits"), 1) or x["visits"] > P["visits_most"] or not whole(x.get("days"), 1) or x["days"] > P["days_most"]: return no("not_whole")
        i = s.id("f"); s.s["plans"][i] = {"id": i, "name": name, "kind": s.event(l[0])["kind"] if l else kind, "price": x["price"], "visits": len(l) or x["visits"], "days": 0 if l else x["days"], "most": x.get("most") or 0, "events": l, "section": x["section"] if l else "", "back_days": x.get("back_days") or 0, "on": True}; s._t("plans", i); return {"ok": True, "id": i}
    def end_plan(s, i, by):
        """Nobody buys it any more; every pass that was sold stays good."""
        if not s.may(by, "set_up"): return no("not_allowed")
        p = s.plan(i)
        if not p or not p["on"]: return no("state")
        p["on"] = False; s._t("plans", i); return {"ok": True}
    def plan_open(s, p): return p["on"] and all(not s.event(e)["stopped"] and s.now() < s.event(e)["at"] for e in p["events"])
    def season_seat(s, i):
        """A place that is free at every event of the season: a seat by its name, "" where people stand, None when there is none."""
        p = s.plan(i); c = [s.section(e, p["section"]) for e in p["events"]]
        if any(x is None for x in c) or any(s.free(e, p["section"]) < 1 for e in p["events"]): return None
        if c[0]["kind"] == "stand": return "" if all(x["kind"] == "stand" for x in c) else None
        return next((q for r in c[0]["rows"] for k in range(1, r["seats"] + 1) for q in [f"{r['id']}{k}"] if s._season_free(p, q)), None)
    def _season_free(s, p, q): return all((c := s.section(e, p["section"])) and c["kind"] != "stand" and s.is_seat(c, q) and (e, q) not in s.at for e in p["events"])
    def buy(s, i, who, a):
        """A pass is somebody's once it is paid. The places of a season are held meanwhile, one at each event."""
        s.sweep(); had = s.keys.get(a["key"])
        if had: return {"ok": True, "id": had, "total": s.s["passes"][had]["total"]}
        p = s.plan(i)
        if not p or not s.plan_open(p): return no("no_event")
        if any(s.event(e)["adult"] for e in p["events"]) and not a.get("adult"): return no("adult")
        if p["events"] and s.section(p["events"][0], p["section"])["kind"] == "chair" and not a.get("needs_chair"): return no("chair_only")
        q = ""
        if p["events"]:
            q = str(a["seat"]) if a.get("seat") else s.season_seat(i)
            if q is None: return no("full")
            if a.get("seat") and not s._season_free(p, q): return no("taken")
        k = s.id("w"); until = s.now() + HOLD; s.s["passes"][k] = {"id": k, "plan": i, "name": p["name"], "kind": p["kind"], "customer": who, "key": a["key"], "made": s.now(), "until": until, "state": "held", "price": p["price"], "total": p["price"], "visits": p["visits"], "most": p["most"], "events": list(p["events"]), "seat": q, "section": p["section"], "ends": max(s.event(e)["at"] for e in p["events"]) if p["events"] else s.now() + p["days"] * 86400, "back_days": p["back_days"], "lost": 0, "source": a.get("source") or "front_desk"}
        s.keys[a["key"]] = k; s.wait.append(k); s._t("passes", k)
        for e in p["events"]:
            j = s.id("o"); t = s.id("t"); s.s["orders"][j] = {"id": j, "customer": who, "event": e, "tickets": [t], "key": f"{a['key']}|{e}", "made": s.now(), "until": until, "state": "held", "total": 0, "source": a.get("source") or "front_desk", "ask": None, "give": None, "pass": k}; s.keys[f"{a['key']}|{e}"] = j; s.open.append(j); s._t("orders", j)
            x = s.s["tickets"][t] = {"id": t, "event": e, "section": p["section"], "seat": q, "price": 0, "phase": s.phase(e, s.section(e, p["section"])), "owner": who, "order": j, "digest": "", "state": "held", "pass": k, "season": True}; s._count(x, 1); s._t("tickets", t)
        return {"ok": True, "id": k, "total": p["price"]}
    def _of(s, k, *st): return [o for o in s.s["orders"].values() if o.get("pass") == k and o["state"] in st]
    def book_pass(s, k):
        p = s.s["passes"][k]
        if p["state"] == "booked": return {"ok": True}
        if p["state"] != "held" or p["until"] <= s.now(): return no("time_over")
        p["state"] = "booked"; s._t("passes", k); [s.book(o["id"]) for o in s._of(k, "held")]; return {"ok": True}
    def left(s, k): p = s.s["passes"][k]; return 0 if p["events"] or p["state"] != "booked" or p["ends"] <= s.now() else p["visits"] - s.used.get(k, 0)
    def _pass_ok(s, k, v, c, who, n, groups):
        """Why this pass does not open these places, or None."""
        p = s.s["passes"].get(k)
        if not p or p["customer"] != who or p["state"] != "booked" or p["events"] or p["kind"] != v["kind"] or groups: return "pass"
        if v["at"] > p["ends"]: return "pass_over"
        if n > s.left(k): return "pass_used"
        return "pass_most" if p["most"] and any(c["phases"][s.phase(v["id"], c, i)]["price"] > p["most"] for i in range(n)) else None
    def pass_back_until(s, p):
        """Until when the buyer may simply give a pass back, as they saw it; None when they cannot."""
        return None if not p["back_days"] else min([p["made"] + p["back_days"] * 86400, *(s.event(e)["at"] for e in p["events"])])
    def cancel_pass(s, k, who):
        """A pass nobody has used yet goes back in full: by its owner in time, by the house at any time."""
        p = s.s["passes"][k]; u = s.pass_back_until(p)
        if p["state"] == "held" and who == p["customer"]: p["state"] = "off"; s._t("passes", k); [s._drop(o) for o in s._of(k, "held")]; return {"ok": True}
        if p["state"] != "booked": return no("state")
        l = s._of(k, "booked")
        if (l and not p["events"]) or p["lost"] or any(s.ticket(t)["state"] in ("in", "out") or s.ticket(t)["owner"] != p["customer"] for o in l for t in o["tickets"]) or any(not o["tickets"] for o in l): return no("used")
        if who == p["customer"] and not s.may(who, "desk"):
            if u is None or s.now() > u: return no("too_late")
        elif not s.may(who, "desk"): return no("not_allowed")
        p["state"] = "off"; s._t("passes", k); [s._over(o) for o in l]; return {"ok": True}
    def _fell(s, o):
        """An event of a season that did not take place, or moved to a day its buyer cannot come: its share of the price goes back. A visit of a pass comes back by itself, with time to use it."""
        p = s.s["passes"].get(o.get("pass") or "")
        if not p or p["state"] != "booked": return
        if p["events"]: p["lost"] += 1; p["total"] = p["price"] * (p["visits"] - p["lost"]) // p["visits"]
        else: p["ends"] = max(p["ends"], s.now() + P["longer_days"] * 86400)
        s._t("passes", p["id"])

    def _over(s, o): o["state"] = "off"; o["ask"] = None; s._t("orders", o["id"]); [s._put(s.ticket(k), state="gone") for k in o["tickets"]]; [s._stop(g) for g in s.s["gives"].values() if g["order"] == o["id"] and g["state"] == "open"]
    def _stop(s, g):
        g["state"] = "over"; s._t("gives", g["id"])
        for o in s.s["orders"].values():
            if o["give"] == g["id"] and o["state"] == "held": o["state"] = "off"; s._t("orders", o["id"])
    def back_until(s, o):
        """Until when tickets can simply be given back, by the rule the buyer saw; None when they cannot."""
        v = s.event(o["event"]); p = s.s["passes"].get(o.get("pass") or ""); return None if v["back_h"] is None or (p and p["events"]) else v["at"] - v["back_h"] * 3600
    def cancel(s, i, who):
        """The buyer in time, or the business at any time: all of it goes back."""
        o = s.order(i); u = s.back_until(o)
        if o["state"] == "held" and who == o["customer"]: return s.let_go(i)
        if o["state"] != "booked" or not o["tickets"] or o.get("handed") or any(s.ticket(k)["state"] in ("in", "out") for k in o["tickets"]): return no("state")
        if who == o["customer"] and not s.may(who, "desk"):
            if u is None or s.now() > u: return no("too_late")
        elif not s.may(who, "desk"): return no("not_allowed")
        elif o.get("pass"): s._fell(o)
        s._over(o); return {"ok": True}

    def give_up(s, i, who):
        """The buyer cannot come and an insurer pays: the places are free again, and the price stays with the house."""
        o = s.order(i)
        if o["customer"] != who or o["state"] != "booked" or not o["tickets"] or o.get("handed") or o.get("pass") or any(s.ticket(k)["state"] in ("in", "out") or s._given(k) for k in o["tickets"]) or s.now() >= s.event(o["event"])["at"]: return no("state")
        o["kept"] = o["total"]; s._over(o); return {"ok": True}

    # ---- an event that moves or falls away
    def off(s, e, by):
        """It does not take place: every buyer has all of it back."""
        if not s.may(by, "set_up"): return no("not_allowed")
        v = s.event(e)
        if not v or v["stopped"]: return no("state")
        v["stopped"] = True; s._t("events", e); l = [o for o in s.s["orders"].values() if o["event"] == e and o["state"] in ("held", "booked")]
        for o in l:
            if o["state"] == "booked": s._fell(o); s._over(o)
            elif not o["give"]: s._drop(o)
        return {"ok": True, "told": len({o["customer"] for o in l})}
    def say(s, l, x, by):
        """What customers read, the same for all these showings of it."""
        if not s.may(by, "set_up"): return no("not_allowed")
        l = [s.event(str(e)) for e in l[:400]]
        if not l or not all(l) or len({v["kind"] for v in l}) > 1: return no("no_event")
        p = page(l[0]["kind"], x)
        if isinstance(p, str): return no(p)
        for w in l:
            for k in SAID: w.pop(k, None)
            w.update(json.loads(json.dumps(p))); s._t("events", w["id"])
        return {"ok": True}
    def move(s, e, at, by):
        """Another day: the tickets stay good, and each buyer may have the money back instead, for two days or until the new hour."""
        if not s.may(by, "set_up"): return no("not_allowed")
        v = s.event(e)
        if not v or v["stopped"] or not whole(at) or at <= s.now() or at == v["at"]: return no("time")
        was = v["at"]; v["at"] = at; v["moved"] += 1; s._t("events", e); who = set()
        for o in s.s["orders"].values():
            if o["event"] == e and o["state"] == "booked": o["ask"] = {"was": was, "until": min(at, s.now() + CHOOSE)}; s._t("orders", o["id"]); who.add(o["customer"])
        return {"ok": True, "told": len(who)}
    def choose(s, i, who, what):
        o = s.order(i)
        if o["customer"] != who or o["state"] != "booked" or not o["ask"] or s.now() >= o["ask"]["until"]: return no("state")
        if what == "money":
            if o.get("handed") or any(s.ticket(k)["state"] in ("in", "out") for k in o["tickets"]): return no("state")
            s._fell(o); s._over(o)
        else: o["ask"] = None; s._t("orders", i)
        return {"ok": True}

    # ---- a ticket for somebody else
    def _given(s, k): return any(k in g["tickets"] and g["state"] == "open" for g in s.s["gives"].values())
    def give(s, i, who, tickets, price):
        """A link for somebody else: never for more than was paid. Until they have it, the tickets stay here and their codes rest."""
        o, l = s.order(i), list(dict.fromkeys(tickets))
        if o["customer"] != who or o["state"] != "booked" or not l or any(k not in o["tickets"] or s.ticket(k)["state"] != "sold" or s._given(k) for k in l) or s.now() >= s.event(o["event"])["at"]: return no("state")
        if not whole(price) or price > sum(s.ticket(k)["price"] for k in l): return no("too_much")
        c = s._code(); g = s.id("g"); s.s["gives"][g] = {"id": g, "order": i, "event": o["event"], "tickets": l, "price": price, "digest": s._digest(c), "state": "open", "taker": None}; s._t("gives", g); return {"ok": True, "id": g, "code": c}
    def ungive(s, g, who):
        x = s.s["gives"].get(g)
        if not x or s.order(x["order"])["customer"] != who or x["state"] != "open": return no("state")
        s._stop(x); return {"ok": True}
    def link(s, code): d = s._digest(code); return next((g for g in s.s["gives"].values() if g["digest"] == d and g["state"] == "open"), None)
    def take(s, code, who, a):
        s.sweep(); had = s.keys.get(a["key"])
        if had: return {"ok": True, "id": had, "total": s.order(had)["total"]}
        g = s.link(code)
        if not g or g["taker"] or s.order(g["order"])["customer"] == who: return no("state")
        v = s.event(g["event"])
        if v["stopped"] or s.now() >= v["at"]: return no("no_event")
        if v["adult"] and not a.get("adult"): return no("adult")
        if s.mine.get((v["tour"], who), 0) + len(g["tickets"]) > v["limit"]: return no("limit")
        i = s.id("o"); s.s["orders"][i] = {"id": i, "customer": who, "event": g["event"], "tickets": list(g["tickets"]), "key": a["key"], "made": s.now(), "until": s.now() + HOLD, "state": "held", "total": g["price"], "source": "own_link", "ask": None, "give": g["id"]}; s.keys[a["key"]] = i; s.open.append(i); g["taker"] = i; s._t("orders", i); s._t("gives", g["id"])
        return {"ok": True, "id": i, "total": g["price"]}

    # ---- the doors
    def scan(s, digest, e, by, way="in", gate=0):
        """In once, out, and in again. While a gate has no network, its own tickets go only to it."""
        if not s.may(by, "see"): return no("not_allowed")
        k = s.codes.get(digest)
        if not k: return no("not_valid")
        t, H = s.ticket(k), s.s["house"]
        if t["event"] != e: return no("elsewhere")
        if s._given(k): return no("given")
        if way == "out":
            if t["state"] != "in": return no("not_in")
            s._put(t, state="out"); return {"ok": True, "ticket": k}
        h = home(k, H["gates"])
        if h != gate and (gate in H["off"] or h in H["off"]): return {"ok": False, "why": "other_gate", "go": h}
        if t["state"] not in ("sold", "out"): return no("used")
        s._put(t, state="in"); s._t("orders", t["order"]); return {"ok": True, "ticket": k}
    def gates(s, n, by):
        if not s.may(by, "set_up"): return no("not_allowed")
        if not whole(n, 1) or n > 200: return no("not_whole")
        H = s.s["house"]; H["gates"] = n; H["off"] = [x for x in H["off"] if x < n]; return {"ok": True}
    def gate_net(s, gate, on, by):
        H = s.s["house"]
        if not s.may(by, "desk"): return no("not_allowed")
        if not whole(gate) or gate >= H["gates"]: return no("not_whole")
        H["off"] = sorted({*H["off"]} - {gate} if on else {*H["off"], gate}); return {"ok": True}
    def most(s, n, by):
        if not s.may(by, "set_up"): return no("not_allowed")
        if not whole(n, 1) or n < s.s["house"]["in"]: return no("not_whole")
        s.s["house"]["most"] = n; return {"ok": True}
    def people_in(s, n, by):
        """n people come in, or go out when it is below nothing. The number of the house is never passed."""
        H = s.s["house"]
        if not s.may(by, "see"): return no("not_allowed")
        if isinstance(n, bool) or not isinstance(n, int) or not n or H["in"] + n < 0: return no("not_whole")
        if n > 0 and H["in"] + n > H["most"]: return no("full")
        H["in"] += n; return {"ok": True}
