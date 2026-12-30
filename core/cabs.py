"""Local rides and airport transfers for the cloud (section 8; blueprint 64.12.12; catalog/rides.v1.json): one price before the yes, the driver who is really there first, changes only with a new
yes, hours at the wheel, change that a driver could not give, and transfers that follow the flight. The twin of ts/src/cablive.ts and of the trips of ts/src/xferlive.ts; both must agree on
every case of contract/vectors/cabs.v1.json (python3 tools/cabs_vectors.py after a change). Ways come from the business's own table of places, joined where two known ways meet. Everything is
plain dicts, a person is only a reference and money is whole minor units."""
import json
import os

from core.bookings import SAFE, at, date_of, day_plus, no, share

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
R = json.load(open(os.path.join(ROOT, "catalog", "rides.v1.json"), encoding="utf-8"))
XF, KINDS, SMALL = R["transfer"], ("drivers", "rides", "xcars", "trips"), ("ways", "credits", "drops", "help")
INF, AFTER = float("inf"), R["after"]
RULES = {"currency": "", "fares": [], "law_most_bp": None, "own_most_bp": 0, "detour_most_bp": 0, "free_cancel_s": 120, "cancel_fee": 0, "kind_bp": {}, "share_bp": 0, "airports": [], "xfer": None}


def whole(n, least=0): return isinstance(n, int) and not isinstance(n, bool) and least <= n <= SAFE
def up(a, b): return -(-a // b)
def half(a, b): return (2 * a + b) // (2 * b)                                     # a / b, rounded once, half up


class Cabs:
    """touched names every record an act changed, as (kind, id)."""

    def __init__(s, people, now, code, state=None):
        s.people, s.now, s.code = people, now, code; s.s = state or {"n": 0, "rules": dict(RULES), **{k: {} for k in KINDS}, "ways": {}, "credits": {}, "drops": [], "help": []}
        s.made, s.touched, s.keys, s.far = [], set(), {}, {}
        for k in ("rides", "trips"):
            for r in s.s[k].values(): s.keys[r["key"]] = r["id"]

    # ---- small things
    def id(s, p):
        """A new name. A desk that worked without internet brings its own numbers, so one that is taken is passed over."""
        while True:
            s.s["n"] += 1; i = f"{p}{s.s['n']}"
            if all(i not in s.s[k] for k in KINDS): s.made.append(i); return i
    def may(s, who, what): return s.people.get(who) in R["roles"][what]
    def _t(s, kind, i): s.touched.add((kind, i))
    def ride(s, i): return s.s["rides"].get(i)
    def trip(s, i): return s.s["trips"].get(i)
    def _step(s, r, what, by): r["steps"].append({"t": s.now(), "what": what, "by": by}); s._t("rides", r["id"])

    # ---- places and the ways between them
    def set_way(s, a, b, m, sec, by):
        if not s.may(by, "set_up"): return no("not_allowed")
        a, b = str(a).strip()[:60], str(b).strip()[:60]
        if not a or not b or a == b or "|" in a + b or not whole(m, 1) or not whole(sec, 1) or m > 5_000_000: return no("no_way")
        s.s["ways"]["|".join(sorted((a, b)))] = {"m": m, "s": sec}; s.far = {}; return {"ok": True}
    def places(s): return sorted({p for k in s.s["ways"] for p in k.split("|")})
    def way(s, a, b):
        """The quickest way over the known ones, or None when no way is known."""
        if a == b: return {"m": 0, "s": 0}
        if (a, b) in s.far: return s.far[(a, b)]
        left, done, out = {a: (0, 0)}, set(), None
        while True:
            at = min((p for p in left if p not in done), key=lambda p: left[p][0], default=None)
            if at is None: break
            sec, m = left[at]
            if at == b: out = {"m": m, "s": sec}; break
            done.add(at)
            for k, w in s.s["ways"].items():
                p, _, q = k.partition("|"); to = q if p == at else p if q == at else None
                if to is not None and left.get(to, (INF,))[0] > sec + w["s"]: left[to] = (sec + w["s"], m + w["m"])
        s.far[(a, b)] = out; return out

    # ---- what the operator sets up
    def set_rules(s, x, by):
        """Rides that were asked for keep the price they were shown."""
        if not s.may(by, "set_up"): return no("not_allowed")
        f, xf = x["fares"], x.get("xfer")
        if (not f and not x.get("shuttle")) or any(not whole(y[k]) for y in f for k in ("from", "base", "km", "minute", "least")) or any(not whole(x[k]) for k in ("own_most_bp", "detour_most_bp", "free_cancel_s", "cancel_fee")) or (x["law_most_bp"] is not None and not whole(x["law_most_bp"])) or x["detour_most_bp"] > 10000: return no("not_whole")
        if any(k not in R["kinds"] or not whole(n, 1) for k, n in (x.get("kind_bp") or {}).items()) or not whole(x.get("share_bp") or 0) or (x.get("share_bp") or 0) > 10000 or (xf and any(not whole(xf[k]) for k in ("base", "big", "km", "step"))): return no("not_whole")
        for y in x.get("shuttle") or []:
            c = s.s["xcars"].get(y["car"])
            if not c or not c["own"] or not s.way(y["from"], y["to"]) or y["from"] == y["to"] or not y["times"] or len(set(y["times"])) != len(y["times"]) or len(y["times"]) > R["shuttle"]["times_most"] or any(not whole(t) or t > 1439 for t in y["times"]): return no("shuttle")
        if len(x.get("shuttle") or []) > R["shuttle"]["lines_most"]: return no("shuttle")
        s.s["rules"] = json.loads(json.dumps(x)); return {"ok": True}
    def add_driver(s, x, by):
        if not s.may(by, "set_up"): return no("not_allowed")
        i = s.id("d"); s.s["drivers"][i] = {"kind": "taxi", "seats": 4, "helmets": 0, "needs": [], "free_at": s.now(), "idle_since": s.now(), "papers": {}, "seen_by": None, "face": None, "work": [], "stopped": "", **x, "id": i}; s._t("drivers", i); return {"ok": True, "id": i}
    def paper(s, i, what, register):
        d = s.s["drivers"].get(i)
        if not d: return no("no_driver")
        d["papers"][what] = register; s._t("drivers", i); return {"ok": True}
    def looked(s, i, by, good):
        """A person of the business has the papers in the hand. Where no register answers yet, that is what counts; a paper the register called not real stays so."""
        d = s.s["drivers"].get(i)
        if not d or not s.may(by, "desk"): return no("not_allowed")
        d["seen_by"] = by if good else None; s._t("drivers", i)
        if not good: d["stopped"] = "papers"; return {"ok": True}
        for p in R["papers"]: d["papers"].setdefault(p, "seen")
        return {"ok": True}
    def face(s, i, same, zone):
        d = s.s["drivers"].get(i)
        if not d: return no("no_driver")
        d["face"] = {"day": date_of(s.now(), zone), "same": same}; s._t("drivers", i)
        if not same: d["stopped"] = "face"; return no("other_person")
        return {"ok": True}
    def back_on(s, i, by):
        """Somebody of the business looked again: the driver may go on."""
        d = s.s["drivers"].get(i)
        if not d or not s.may(by, "desk"): return no("not_allowed")
        d["stopped"] = ""; s._t("drivers", i); return {"ok": True}
    def move(s, i, at, by):
        """Where a driver waits now."""
        d = s.s["drivers"].get(i)
        if not d or not s.may(by, "see"): return no("not_allowed")
        if at not in s.places(): return no("no_way")
        d["at"] = at; s._t("drivers", i); return {"ok": True}
    def worked(s, i): now = s.now(); a = now - 86400; return sum(max(0, min(w["to"], now) - max(w["from"], a)) for w in s.s["drivers"][i]["work"]) // 60
    def can(s, i, minutes=0):
        d = s.s["drivers"].get(i)
        if not d: return no("no_driver")
        if d["stopped"]: return no(d["stopped"])
        if any(d["papers"].get(p) not in ("ok", "seen") for p in R["papers"]) or not d["seen_by"]: return no("papers")
        if not (d["face"] or {}).get("same"): return no("face")
        w = s.worked(i) + minutes
        return no("rest") if w > R["hours"]["most_min"] else {"ok": True, "rest_soon": w >= R["hours"]["ask_from_min"]}

    # ---- the price
    def fare_at(s, t): l = [f for f in s.s["rules"]["fares"] if f["from"] <= t]; return max(l, key=lambda f: f["from"]) if l else s.s["rules"]["fares"][0]
    def price(s, a, surge_bp=0, fare=None):
        """The whole way over every stop. The language, the phone and the country of the rider are not in it."""
        if not fare and not s.s["rules"]["fares"]: return None                    # a house with only its shuttle
        fare, X, l, m, sec = fare or s.fare_at(s.now()), s.s["rules"], [a["from"], *(a.get("stops") or []), a["to"]], 0, 0
        for p, q in zip(l, l[1:]):
            w = s.way(p, q)
            if not w: return None
            m += w["m"]; sec += w["s"]
        top = min(surge_bp, X["own_most_bp"], INF if X["law_most_bp"] is None else X["law_most_bp"]); raw = share(fare["base"] + half(fare["km"] * m, 1000) + half(fare["minute"] * sec, 60), (X.get("kind_bp") or {}).get(a.get("kind") or "taxi", 10000)); alone = max(fare["least"], raw); plain = share(alone, 10000 - (X.get("share_bp") or 0)) if a.get("shared") else alone
        return {"total": plain + share(plain, top), "m": m, "s": sec, "surge_bp": top, "fare": fare}

    # ---- who comes, and when
    def _fits(s, d, a): n, k = a.get("people") or 1, R["kinds"][d["kind"]]; return d["kind"] == (a.get("kind") or "taxi") and n <= min(d["seats"], k["seats_most"]) and (not k["helmet"] or d["helmets"] >= n) and all(x in d["needs"] for x in a.get("needs") or [])
    def best(s, a, but=()):
        """The first who can really be there: when they are free, and the way from there. A driver the rider asked for comes instead if they are there at most a little later."""
        out = want = None
        for d in s.s["drivers"].values():
            if d["id"] in but or not s._fits(d, a) or not s.can(d["id"])["ok"]: continue
            w = s.way(d["at"], a["from"])
            if not w: continue
            at = max(s.now(), d["free_at"]) + w["s"]
            if out is None or (at, d["idle_since"]) < out[:2]: out = (at, d["idle_since"], d["id"])
            if d["id"] == a.get("again"): want = (at, d["idle_since"], d["id"])
        if want and want[0] <= out[0] + R["again"]["wait_s"]: out = want
        return out and {"driver": out[2], "arrives": out[0]}
    def offer(s, a, surge_bp=0):
        if (a.get("people") or 1) > R["kinds"][a.get("kind") or "taxi"]["seats_most"]: return no("too_many")
        p = s.price(a, surge_bp)
        if not p: return no("no_way")
        b = s.best(a); return {"ok": True, "price": p, "wait_min": up(b["arrives"] - s.now(), 60)} if b else no("nobody")
    def ask(s, a, x):
        """pay_by: until when the place is kept for somebody who pays first; no driver is sent before."""
        if x["key"] in s.keys: return {"ok": True, "id": s.keys[x["key"]]}
        o = s.offer(a, x.get("surge_bp") or 0)
        if not o["ok"]: return o
        i = s.id("r"); s.s["rides"][i] = {"id": i, "key": x["key"], "customer": x["customer"], "ask": a, "price": o["price"], "asked": s.now(), "driver": None, "arrives": None, "state": "asked", "started": None, "ended": None, "next": None, "steps": [], "credit": 0, "watch": [], "source": x.get("source") or "lynkbooking", "hold": x.get("pay_by")}
        s.keys[x["key"]] = i; s._t("rides", i); return {"ok": True, "id": i, "wait_min": o["wait_min"]}
    def sweep(s):
        out = []
        for r in s.s["rides"].values():
            if r["state"] == "asked" and r["hold"] is not None and r["hold"] <= s.now(): r["state"] = "cancelled"; r["hold"] = None; s._give_credit(r); s._step(r, "not_paid", "cloud"); out.append(r["id"])
        return out
    def match(s):
        """Everybody who waits, in the order they asked: each gets the driver who is there first. Among equals the driver who waited longest goes."""
        s.sweep(); out = []
        for r in sorted((r for r in s.s["rides"].values() if r["state"] == "asked" and r["hold"] is None), key=lambda r: (r["asked"], len(r["id"]), r["id"])):
            but = {x["by"] for x in r["steps"] if x["what"] == "dropped"}; b = s.best(r["ask"], but); j = s._along(r, b, but)
            if j: s._join(r, j); out.append({"ride": r["id"], "driver": r["driver"], "wait_s": r["arrives"] - r["asked"]}); continue
            if b: s._give(r, b); out.append({"ride": r["id"], "driver": b["driver"], "wait_s": b["arrives"] - r["asked"]})
        return out
    # ---- one car, two riders who both said yes to sharing
    def _along(s, r, alone, but):
        """An accepted ride this one can go along with: that rider is picked up at the time they were told, and nobody comes later than one and a half times their own way."""
        if not r["ask"].get("shared") or r["next"] or r["ask"].get("stops"): return None
        out, late = None, lambda x: half(3 * x["price"]["s"], 2)
        for q in s.s["rides"].values():
            if q["state"] != "accepted" or not q["ask"].get("shared") or q.get("mate") or q["next"] or q["ask"].get("stops") or q["customer"] == r["customer"] or q["driver"] in but or any(x["what"] == "at_door" for x in q["steps"]) or q["arrives"] < s.now(): continue
            d = s.s["drivers"][q["driver"]]; n = (q["ask"].get("people") or 1) + (r["ask"].get("people") or 1)
            if s._tail(d["id"]) != q["id"] or not s._fits(d, {**r["ask"], "people": n}) or not s.can(d["id"])["ok"]: continue
            to, a, b = s.way(q["ask"]["from"], r["ask"]["from"]), q["ask"]["to"], r["ask"]["to"]; w = s.way(a, b)
            if not to or not w: continue
            pick = q["arrives"] + to["s"]; by_r = max(alone["arrives"] if alone else pick, s.now()) + late(r); by_q = q["arrives"] + late(q)
            for first, m1, m2 in ((q, a, b), (r, b, a)):
                x = s.way(r["ask"]["from"], m1); t1 = pick + x["s"] if x else INF; t2 = t1 + w["s"]; tq, tr = (t1, t2) if first is q else (t2, t1)
                if tq <= by_q and tr <= by_r and (out is None or t2 < out["end"]): out = {"q": q, "pick": pick, "tq": tq, "tr": tr, "end": t2, "at": m2}
        return out
    def _tail(s, driver):
        """The last thing a driver has promised: only onto that somebody else can come."""
        l = [r for r in s.s["rides"].values() if r["driver"] == driver and r["state"] in ("accepted", "on_way")]; return max(l, key=lambda r: (r["arrives"], int(r["id"][1:])))["id"] if l else None
    def _join(s, r, j):
        q, d = j["q"], s.s["drivers"][j["q"]["driver"]]; r["driver"], r["arrives"], r["state"], r["mate"], r["there"] = d["id"], j["pick"], "accepted", q["id"], j["tr"]; q["mate"], q["there"] = r["id"], j["tq"]
        d["free_at"] = d["idle_since"] = j["end"]; d["at"] = j["at"]; s._t("drivers", d["id"]); s._step(r, "accepted", d["id"]); s._step(q, "along", d["id"])
    def _alone(s, r):
        """One of two does not come: the other goes on as if alone, at the time they were told. True when somebody is left."""
        q = s.ride(r["mate"]) if r.get("mate") else None
        for x in (r, q):
            if x: x.pop("mate", None); x.pop("there", None); s._t("rides", x["id"])
        if not q or q["state"] not in ("accepted", "on_way"): return False
        d = s.s["drivers"][q["driver"]]; d["free_at"] = d["idle_since"] = (q["started"] or q["arrives"]) + q["price"]["s"]; d["at"] = q["ask"]["to"]; s._t("drivers", d["id"]); return True
    def _give(s, r, b): d = s.s["drivers"][b["driver"]]; r["driver"], r["arrives"], r["state"] = d["id"], b["arrives"], "accepted"; d["free_at"] = d["idle_since"] = b["arrives"] + r["price"]["s"]; d["at"] = r["ask"]["to"]; s._t("drivers", d["id"]); s._step(r, "accepted", d["id"])
    def drop(s, i, driver):
        """A driver gives a ride back. The rider gets the next one at once, and the pattern is written down."""
        r = s.ride(i)
        if not r or r["driver"] != driver or r["state"] != "accepted": return no("state")
        s.s["drops"] = [*s.s["drops"][-500:], {"driver": driver, "t": s.now(), "area": r["ask"].get("area") or "", "saw": True}]; (s._alone(r) if r.get("mate") else None) or s.s["drivers"][driver].update(free_at=s.now()); s._t("drivers", driver); r["driver"] = r["arrives"] = None; r["state"] = "asked"; s._step(r, "dropped", driver); b = s.best(r["ask"], {x["by"] for x in r["steps"] if x["what"] == "dropped"})
        if not b: return {"ok": True}
        s._give(r, b); return {"ok": True, "again": {"driver": b["driver"], "wait_min": up(b["arrives"] - s.now(), 60)}}

    def cancel_fee(s, i):
        """Free before a driver said yes, for a short time after it, and whenever the driver is later than told. Then the fee that was shown."""
        r = s.ride(i); yes = next((x["t"] for x in reversed(r["steps"]) if x["what"] == "accepted"), None); return 0 if r["state"] != "accepted" or yes is None or s.now() - yes <= s.s["rules"]["free_cancel_s"] or s.now() > r["arrives"] + R["late_s"] else min(s.s["rules"]["cancel_fee"], r["price"]["total"])
    def cancel(s, i, who):
        r = s.ride(i)
        if not r or who != r["customer"] or r["state"] not in ("asked", "accepted"): return no("state")
        fee = s.cancel_fee(i)
        if r["driver"] and not (r.get("mate") and s._alone(r)): d = s.s["drivers"][r["driver"]]; d["free_at"] = d["idle_since"] = s.now(); s._t("drivers", d["id"])
        r["state"], r["next"], r["hold"] = "cancelled", None, None; s._give_credit(r); s._step(r, "cancelled", who); return {"ok": True, "fee": fee}
    def _give_credit(s, r):
        if r["credit"]: s.s["credits"][r["customer"]] = s.s["credits"].get(r["customer"], 0) + r["credit"]; r["credit"] = 0

    # ---- the ride itself
    def at_door(s, i, driver):
        r = s.ride(i)
        if not r or r["driver"] != driver or r["state"] != "accepted" or any(x["what"] == "at_door" for x in r["steps"]): return no("state")
        s._step(r, "at_door", driver); return {"ok": True}
    def start(s, i, driver):
        r = s.ride(i)
        if not r or r["driver"] != driver or r["state"] != "accepted": return no("state")
        c = s.can(driver, up(r["price"]["s"], 60))
        if not c["ok"]: return c
        r["state"], r["started"] = "on_way", s.now(); s._step(r, "started", driver); return {"ok": True}
    def end(s, i, driver):
        r = s.ride(i)
        if not r or r["driver"] != driver or r["state"] != "on_way": return no("state")
        r["state"], r["ended"], r["next"] = "done", s.now(), None; d = s.s["drivers"][driver]; d["work"] = [w for w in d["work"] if w["to"] > s.now() - 86400] + [{"from": s._from(r), "to": r["ended"], "app": "lynkbooking"}]; s._t("drivers", driver); s._step(r, "ended", driver); return {"ok": True, "total": r["price"]["total"]}
    def _from(s, r):
        """When two ride together the hours at the wheel count once."""
        q = s.ride(r["mate"]) if r.get("mate") else None
        if not q or q["started"] is None: return r["started"]
        return max(r["started"], q["ended"]) if q["state"] == "done" else min(r["started"], q["started"])
    def closed_road(s, i, more_m, more_s):
        """A longer way because the road is closed. Only the rule that was shown may move the price."""
        r = s.ride(i)
        if not r or r["state"] != "on_way" or not whole(more_m) or not whole(more_s): return no("state")
        p = r["price"]; f = p["fare"]; more = min(half(f["km"] * more_m, 1000) + half(f["minute"] * more_s, 60), share(p["total"], s.s["rules"]["detour_most_bp"])); r["price"] = {**p, "total": p["total"] + more, "m": p["m"] + more_m, "s": p["s"] + more_s}; s._step(r, "closed_road", "cloud"); return {"ok": True, "more": more, "total": r["price"]["total"]}
    def change(s, i, x):
        """Elsewhere, or a stop on the way. The new price waits for the rider's yes; without it nothing changes."""
        r = s.ride(i)
        if not r or r["state"] not in ("asked", "accepted", "on_way") or r.get("mate"): return no("state")
        ask = {**r["ask"], **x}; p = s.price(ask, r["price"]["surge_bp"], r["price"]["fare"])
        if not p: return no("no_way")
        r["next"] = {"ask": ask, "price": p, "pays": p["total"] - r["price"]["total"]}; s._t("rides", i); return {"ok": True, "total": p["total"], "more": r["next"]["pays"]}
    def agree(s, i, who, yes):
        r = s.ride(i)
        if not r or not r["next"] or who != r["customer"]: return no("state")
        if yes:
            r["ask"], r["price"] = r["next"]["ask"], r["next"]["price"]
            if r["driver"] and r["state"] == "accepted": d = s.s["drivers"][r["driver"]]; d["free_at"], d["at"] = r["arrives"] + r["price"]["s"], r["ask"]["to"]; s._t("drivers", d["id"])
            s._step(r, "changed", who)
        r["next"] = None; s._t("rides", i); return {"ok": True}
    def quiet(s, i, who):
        """A quiet call for help. The safety desk hears it now; the driver's screen stays as it is."""
        r = s.ride(i)
        if not r or who != r["customer"] or r["state"] != "on_way": return no("state")
        s.s["help"] = [*s.s["help"][-200:], {"ride": i, "t": s.now()}]; return {"ok": True}
    def cash(s, i, given, back):
        """The note was too big. What was not given back is the rider's, and comes off the next ride."""
        r = s.ride(i)
        if not r or r["state"] != "done" or any(x["what"] == "cash" for x in r["steps"]): return no("state")
        if not whole(given) or not whole(back): return no("not_whole")
        due = r["price"]["total"] - r["credit"]; kept = given - due - back
        if given < due or kept < 0: return no("not_whole")
        if kept: s.s["credits"][r["customer"]] = s.s["credits"].get(r["customer"], 0) + kept
        s._step(r, "cash", r["driver"]); return {"ok": True, "kept": kept}
    # ---- after the ride: something left in the car, and something that was not right
    def _over(s, i, who): r = s.ride(i); return r if r and who == r["customer"] and r["state"] == "done" and s.now() - r["ended"] <= AFTER["days"] * 86400 else None
    def rate(s, i, who, stars):
        """Stars for the driver, once."""
        r = s._over(i, who)
        if not r or r.get("stars"): return no("state")
        if not whole(stars, 1) or stars > 5: return no("not_whole")
        r["stars"] = stars; r["steps"].append({"t": s.now(), "what": "rated", "by": who}); s._t("rides", i); return {"ok": True}
    def thanks(s, i, who, amount):
        """Something extra for the driver, only if the rider wants to, once; it counts once it is paid."""
        r = s._over(i, who)
        if not r or r.get("thanks"): return no("state")
        if not whole(amount, 1): return no("not_whole")
        r["thanks"] = amount; r["extra"] = r.get("extra", 0) + amount; s._t("rides", i); return {"ok": True}
    def liked(s, who):
        """Drivers this rider gave good stars, the newest first: only those can be asked for again."""
        out = []
        for r in sorted((r for r in s.s["rides"].values() if r["ended"]), key=lambda r: (r["ended"], len(r["id"]), r["id"]), reverse=True):
            if r["customer"] == who and r["driver"] and r.get("stars", 0) >= R["again"]["stars"] and r["driver"] not in out and r["driver"] in s.s["drivers"]: out.append(r["driver"])
        return out
    def split(s, i, who, n):
        """The fare in equal parts: the rider paid it all, each of the others pays a part later, and that goes back to the rider."""
        r = s.ride(i)
        if not r or who != r["customer"] or r["state"] not in ("accepted", "on_way", "done") or r.get("split") or (r["state"] == "done" and not s._over(i, who)): return no("state")
        each = (r["price"]["total"] - r["credit"]) // n if whole(n, 2) and n <= R["split"]["people_most"] else 0
        if each < 1: return no("not_whole")
        r["split"] = {"n": n, "each": each, "in": []}; s._t("rides", i); return {"ok": True, "each": each}
    def split_in(s, i, j):
        """The part of one of the others has come, on the provider's own answer."""
        x = (s.ride(i) or {}).get("split")
        if not x or not whole(j, 2) or j > x["n"] or j in x["in"]: return no("state")
        x["in"].append(j); s._t("rides", i); return {"ok": True}
    def lose(s, i, what, who):
        """Something stayed in the car. Bringing it back costs the way back at this ride's own prices; medicine costs nothing."""
        r = s._over(i, who)
        if what not in R["left_behind"]: return no("none")
        if not r or (r.get("lost") or {}).get("state") in ("asked", "found", "coming"): return no("state")
        w, f = s.way(r["ask"]["to"], r["ask"]["from"]) or r["price"], r["price"]["fare"]; pays = 0 if what == "medicine" else max(f["least"], f["base"] + half(f["km"] * w["m"], 1000) + half(f["minute"] * w["s"], 60))
        r["lost"] = {"what": what, "t": s.now(), "state": "asked", "pays": pays}; s._t("rides", i); return {"ok": True, "pays": pays}
    def lost_seen(s, i, found, by):
        r = s.ride(i)
        if not r or (r.get("lost") or {}).get("state") != "asked": return no("state")
        r["lost"]["state"] = "found" if found else "gone"; s._step(r, "lost_found" if found else "lost_gone", by); return {"ok": True}
    def bring(s, i, who):
        """The rider says yes to the price of bringing it back. Only then does anybody drive."""
        r = s.ride(i)
        if not r or who != r["customer"] or (r.get("lost") or {}).get("state") != "found": return no("state")
        r["lost"]["state"] = "coming"; r["extra"] = r.get("extra", 0) + r["lost"]["pays"]; s._t("rides", i); return {"ok": True, "pays": r["lost"]["pays"]}
    def lost_back(s, i, by):
        r = s.ride(i)
        if not r or (r.get("lost") or {}).get("state") != "coming": return no("state")
        r["lost"]["state"] = "back"; s._step(r, "lost_back", by); return {"ok": True}
    def say(s, i, what, who):
        """What was not right. What the ride itself can answer is answered at once; the rest is for a person at the business."""
        r = s._over(i, who)
        if what not in AFTER["says"]: return no("none")
        if not r or (r.get("said") or {}).get("state") == "open": return no("state")
        here = next((x["t"] for x in r["steps"] if x["what"] == "at_door"), None); n = max(0, here - r["arrives"]) if what == "came_late" and here is not None and r["arrives"] is not None else None
        if n is not None and n <= AFTER["late_over_s"]: return {"ok": True, "open": False, "late_min": half(n, 60)}
        r["said"] = {"what": what, "t": s.now(), "state": "open", "less": 0, "late_min": None if n is None else half(n, 60)}; s._t("rides", i); return {"ok": True, "open": True, "late_min": r["said"]["late_min"]}
    def answered(s, i, less, by):
        """A manager's answer, with money back when it was the business's fault: never more than the ride cost."""
        r = s.ride(i)
        if not s.may(by, "set_up"): return no("not_allowed")
        if not r or (r.get("said") or {}).get("state") != "open": return no("state")
        if not whole(less) or less > r["price"]["total"] - r["credit"] - r.get("less", 0): return no("not_whole")
        r["said"]["state"], r["said"]["less"], r["less"] = "answered", less, r.get("less", 0) + less; s._step(r, "answered", by); return {"ok": True}
    def use_credit(s, i): r = s.ride(i); have = s.s["credits"].get(r["customer"], 0); r["credit"] = min(have, r["price"]["total"]); s.s["credits"][r["customer"]] = have - r["credit"]; s._t("rides", i); return r["price"]["total"] - r["credit"]

    # ---- airport transfers: a vehicle, people and bags in it, and the flight it follows
    def add_xcar(s, x, by):
        if not s.may(by, "set_up"): return no("not_allowed")
        if x["at"] not in s.places(): return no("no_way")
        if x["id"] in s.s["xcars"]: return no("twice")
        s.s["n"] += 1; s.s["xcars"][x["id"]] = {"seats": 4, "bags": 4, "free_at": 0, "has": [], "papers": {"driver": [], "car": []}, "own": False, **x, "seq": s.s["n"]}; s._t("xcars", x["id"]); return {"ok": True, "id": x["id"]}
    def misfit(s, c, t): return "seats" if t["people"] > c["seats"] else "bags" if t["bags"] > c["bags"] else next((n for n in t["needs"] if n not in c["has"]), None)
    def _span(s, t): return t["at"], t["at"] + (s.way(t["from"], t["to"]) or {"s": 0})["s"]
    def _busy(s, car, t):
        a, b = s._span(t); far = lambda p, q: (s.way(p, q) or {"s": INF})["s"]
        for o in s.s["trips"].values():
            if o["car"] != car or o["id"] == t["id"] or o["state"] in ("off", "done") or (not o["paid"] and o["until"] < s.now()): continue
            c, d = s._span(o)
            if not (d + far(o["to"], t["from"]) <= a or b + far(t["to"], o["from"]) <= c): return True
        return False
    def _other(s, t): return next((c["id"] for c in s.s["xcars"].values() if not c["own"] and not s.misfit(c, t) and not s._busy(c["id"], t)), None)
    def x_price(s, frm, to, seats): x, w = s.s["rules"].get("xfer"), s.way(frm, to); return (x["big"] if seats > 4 else x["base"]) + half(x["km"] * w["m"], 1000) if x and w else None
    def x_offer(s, a, but=()):
        """What a guest reads before the yes: the least car that fits and is free, its price, when it comes, and why it leaves then."""
        X = s.s["rules"].get("xfer"); air, out = str(a["airport"]), a["way"] == "out"
        if not X or air not in s.s["rules"]["airports"]: return no("no_way")
        frm, to = (air, str(a["place"])) if out else (str(a["place"]), air); w = s.way(frm, to)
        if not w or frm == to: return no("no_way")
        leave = None if out else s.leave(frm, to, a["at"], a["bags"] > 0); at = a["at"] if out else leave["at"]
        if at < s.now(): return no("past")
        t = {"id": "?", "people": a["people"], "bags": a["bags"], "needs": a["needs"], "from": frm, "to": to, "at": at}; fit = [c for c in s.s["xcars"].values() if not c["own"] and c["id"] not in but and not s.misfit(c, t)]
        if not fit: return no(min((s.misfit(c, t) for c in s.s["xcars"].values() if not c["own"]), key=lambda x: {"seats": 2, "bags": 1}.get(x, 0), default="full"))
        c = next((c for c in sorted(fit, key=lambda c: c["seats"]) if not s._busy(c["id"], t)), None)
        return {"ok": True, "from": frm, "to": to, "at": at, "price": s.x_price(frm, to, c["seats"]), "car": c["id"], "seats": c["seats"], "bags": c["bags"], "parts": leave["parts"] if leave else []} if c else no("full")
    @staticmethod
    def loads(people, bags, n, room):
        """People and luggage in n cars: as evenly as they go, and otherwise the biggest cars full. room: seats and luggage of the operator's cars, the biggest first."""
        full, p, b = [], people, bags
        for j, (seats, most) in enumerate(room[:n]): x, y = min(seats, p - (n - 1 - j)), min(most, b); p, b = p - x, b - y; full.append({"people": x, "bags": y})
        return [[{"people": people // n + (j < people % n), "bags": bags // n + (j < bags % n)} for j in range(n)], *([full] if len(full) == n and p == b == 0 else [])]
    def x_group(s, a):
        """One car if one is enough; otherwise as few cars as it takes, all at the same time and on the same way. What somebody needs is in the first one."""
        one = s.x_offer(a)
        if one["ok"] or one["why"] not in ("seats", "bags", "full"): return one
        room = sorted(((c["seats"], c["bags"]) for c in s.s["xcars"].values() if not c["own"]), reverse=True)
        for way in (w for n in range(2, min(XF["cars_most"], a["people"]) + 1) for w in s.loads(a["people"], a["bags"], n, room)):
            l, but = [], set()
            for j, w in enumerate(way):
                o = s.x_offer({**a, **w, "needs": a["needs"] if j == 0 else []}, but)
                if not o["ok"]: break
                but.add(o["car"]); l.append((o, w))
            if len(l) == len(way): return {**min((o for o, _ in l), key=lambda o: o["at"]), **{k: sum(o[k] for o, _ in l) for k in ("price", "seats", "bags")}, "cars": [{"car": o["car"], "price": o["price"], **w} for o, w in l]}
        return one
    def leave(s, frm, airport, closes, bags):
        w = s.way(frm, airport); drive = up(w["s"], 60); parts = [{"what": "drive", "min": drive}, {"what": "traffic", "min": up(drive * XF["traffic_bp"], 10000)}, {"what": "margin", "min": XF["margin_min"]}, *([{"what": "bags", "min": XF["bag_drop_min"]}] if bags else [])]; return {"at": closes - sum(p["min"] for p in parts) * 60, "parts": parts}
    def x_book(s, x):
        """Seats, bags, and every need in one car, or no at once with the reason."""
        if x["key"] in s.keys: return {"ok": True, "id": s.keys[x["key"]]}
        t = {"people": 1, "bags": 1, "needs": [], "flight": None, "car": None, "state": "planned", "free_min": XF["free_wait_min"], "step_price": 0, "asks": None, "paid": True, "until": s.now() + XF["hold_min"] * 60, **x, "id": "?"}; why, seen = [], [c for c in s.s["xcars"].values() if (c["id"] == x["car"] if x.get("car") else not c["own"])]; got = None
        for c in seen:
            w = s.misfit(c, t)
            if w: why.append(w); continue
            if c["own"] or not s._busy(c["id"], t): got = c["id"]; break
        if got is None: return no("no_car_fits" if len(why) == (1 if x.get("car") else len(seen)) else "full", **({"missing": why[0]} if why else {}))
        t["id"], t["car"], t["code"] = s.id("x"), got, s.code(); s.s["trips"][t["id"]] = t; s.keys[x["key"]] = t["id"]; s._t("trips", t["id"]); return {"ok": True, "id": t["id"]}
    # ---- the house's own shuttle: free seats at fixed times
    def runs(s, zone):
        """What leaves from now on, with the seats that are left."""
        first, out = date_of(s.now(), zone), []
        for y in s.s["rules"].get("shuttle") or []:
            for n in range(R["shuttle"]["ahead_days"] + 1):
                for m in sorted(y["times"]):
                    t = at(day_plus(first, n), m, zone)
                    if t > s.now(): out.append({"car": y["car"], "from": y["from"], "to": y["to"], "at": t, "left": s.seats_left(y["car"], y["from"], t)})
        return sorted(out, key=lambda x: (x["at"], x["car"], x["from"]))
    def seats_left(s, car, frm, t): return s.s["xcars"][car]["seats"] - sum(o["people"] for o in s.s["trips"].values() if o.get("run") and o["car"] == car and o["from"] == frm and o["at"] == t and o["state"] != "off")
    def ride_along(s, x, zone):
        """A seat on one departure. Nobody has seats twice on the same one, and it is never over its seats."""
        if x["key"] in s.keys: return {"ok": True, "id": s.keys[x["key"]]}
        r = next((r for r in s.runs(zone) if (r["car"], r["from"], r["at"]) == (x["car"], x["from"], x["at"])), None)
        if not r: return no("past")
        if not whole(x["people"], 1): return no("not_whole")
        if any(o.get("run") and o["guest"] == x["guest"] and o["at"] == r["at"] and o["car"] == r["car"] and o["state"] != "off" for o in s.s["trips"].values()): return no("state")
        if x["people"] > r["left"]: return no("full")
        i = s.id("x"); s.s["trips"][i] = {"id": i, "guest": x["guest"], "from": r["from"], "to": r["to"], "at": r["at"], "price": 0, "people": x["people"], "bags": x["people"], "needs": [], "flight": None, "car": r["car"], "code": s.code(), "state": "planned", "free_min": 0, "step_price": 0, "asks": None, "paid": True, "until": s.now(), "key": x["key"], "source": x.get("source") or "front_desk", "run": True}
        s.keys[x["key"]] = i; s._t("trips", i); return {"ok": True, "id": i}
    def x_paid(s, i):
        t = s.trip(i)
        if not t or t["paid"] or t["state"] == "off": return no("state")
        s._t("trips", i)
        if t["until"] < s.now() and s._busy(t["car"], t):
            o = s._other(t)
            if not o: t["state"] = "off"; return no("full")
            t["car"] = o
        t["paid"] = True; return {"ok": True}
    def x_fee(s, i): t = s.trip(i); return 0 if not t["paid"] or s.now() <= t["at"] - XF["cancel_free_h"] * 3600 else share(t["price"], XF["late_fee_bp"])
    def x_cancel(s, i, who):
        t = s.trip(i)
        if not t or who != t["guest"] or t["state"] != "planned": return no("state")
        fee = s.x_fee(i); t["state"], t["asks"] = "off", None; s._t("trips", i); return {"ok": True, "fee": fee}
    def x_flight(s, i, lands, airport):
        """Later is free. Another airport costs what the longer way costs, and only after the guest's yes."""
        t = s.trip(i)
        if not t or t["state"] != "planned" or not whole(lands): return no("state")
        s._t("trips", i)
        if airport == t["from"]:
            t["at"] = lands
            if s._busy(t["car"], t): t["car"] = s._other(t)
            return {"ok": True, "more": 0} if t["car"] else no("full")
        w = s.way(airport, t["to"]); more = max(0, (half(t["price"] * w["m"], max(1, s.way(t["from"], t["to"])["m"])) if w else 0) - t["price"]); t["asks"] = {"to": airport, "at": lands, "more": more}; return {"ok": True, "more": more}
    def x_agree(s, i, who, yes):
        t = s.trip(i)
        if not t or not t["asks"] or who != t["guest"]: return no("state")
        s._t("trips", i); a, t["asks"] = t["asks"], None
        if not yes: t["state"] = "off"; return {"ok": True}
        t["from"], t["at"] = a["to"], a["at"]; t["price"] += a["more"]
        if s._busy(t["car"], t): t["car"] = s._other(t)
        return {"ok": True} if t["car"] else no("full")
    def x_go(s, i, what, by):
        """The driver: here, on the way, there."""
        t, step = s.trip(i), {"waiting": "planned", "on_way": "waiting", "done": "on_way"}
        if not s.may(by, "see"): return no("not_allowed")
        if not t or step.get(what) != t["state"] or not t["paid"]: return no("state")
        t["state"] = what; s._t("trips", i); return {"ok": True}
    def snow(s, opens, wait_most):
        """An airport is closed: three rules and no others."""
        out = []
        for t in s.s["trips"].values():
            if t["state"] not in ("waiting", "on_way", "planned") or t["at"] >= opens: continue
            s._t("trips", t["id"]); w = t["state"]
            if w == "planned": t["at"] += opens - s.now(); out.append({"id": t["id"], "rule": w, "at": t["at"], "driver_gets": 0, "guest_back": 0}); continue
            gets = wait_most if w == "waiting" else share(t["price"], 5000); t["state"] = "off"; out.append({"id": t["id"], "rule": w, "at": None, "driver_gets": gets, "guest_back": t["price"] - gets})
        return out
