"""Write ts/src/rewards.generated.ts (catalog/rewards.v1.json) and contract/vectors/rewards.v1.json (core/rewards.py and services/rewards.py);
ts/test/rewards.test.ts proves the port on devices agrees. Run after any change to catalog/rewards.v1.json; --check fails when a copy is stale."""
import json
import os
import random
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import rewards as W, reward_stand as RS  # noqa: E402
from services import billing  # noqa: E402
from services.rewards import Rewards  # noqa: E402
from core import reward_offers as O  # noqa: E402
from services.reward_offers import RewardOffers  # noqa: E402
from services.reward_run import RewardRun  # noqa: E402

DAY, T0 = 86400, 1_799_582_400                                                              # 10 January 2027, noon UTC
PROG = {"points": {"every": 100, "give": 2, "months": 12}, "levels": [{"name": "Silver", "from": 100, "bonus_bp": 1000}, {"name": "Gold", "from": 500, "bonus_bp": 5000}],
        "stamps": [{"id": "coffee", "need": 3, "least": 300, "reward": "Free coffee"}], "rewards": [{"id": "mug", "name": "Mug", "cost": 150}], "cashback_bp": 100, "birthday_reward": "Cake", "club": {"month": 500, "year": 5000}}
WHO = ("ann", "ben", "cat")


class _Quiet:
    """The parts of the platform the engine calls, without a store: the vectors prove sums, not events."""
    cloud = billing = c = None
    def signal(s, *a, **k): pass
    def event(s, *a, **k): pass
    def entitlement(s, *a): return {}
    def profile(s, m): return {"currency": "USD"}


def _engine(p):
    q = _Quiet(); q.cloud = q.billing = q.c = q; w = Rewards(q); w.set_programme("m", "owner", p); return w


def _tried(fn):
    try: return True, fn()
    except (ValueError, PermissionError, KeyError): return False, None


def story(seed, steps):
    """One random year of three members. Each step says what was done and how everybody stands afterwards."""
    r, w, out, pays = random.Random(seed), _engine(PROG), [], []
    ids = {p: w.join(p, "m", True, now=T0) for p in WHO}; t, n, asked = T0, 0, None
    for _ in range(steps):
        t += r.choice((0, 0, 0, 1, 1, 5, 20)) * DAY; who = r.choice(WHO); to = r.choice(WHO)
        do = r.choice(("sale",) * 6 + ("refund", "refund", "redeem", "redeem", "use", "give", "family", "ask", "yes", "leave", "birthday", "birthdays", "club", "answer"))
        if asked and r.random() < .7: do, who = "yes", asked
        asked = None; a, got = [], None
        if do == "sale": n += 1; a = [f"s{n if r.random() > .1 else max(1, n - 1)}", who, r.choice((99, 299, 300, 4999, 20000)), r.choice((None, who, None))]; ok, x = _tried(lambda: w.sale("m", *a, now=t)); got = [x["points"], len(x["vouchers"]), x["store_credit"]]
        elif do == "refund": a = [f"s{r.randint(1, max(1, n))}", r.choice((0, 100, 2500, 99999))]; ok, got = _tried(lambda: w.refund("m", *a, now=t))
        elif do == "redeem": a = [who, "mug"]; ok, _ = _tried(lambda: w.redeem(who, "m", "mug", now=t))
        elif do == "use": a = [r.randint(0, max(0, len(w.vouchers) - 1)), r.choice(("till-1", "till-2"))]; v = list(w.vouchers); ok, got = _tried(lambda: w.use("m", v[a[0]] if v else "none", a[1], now=t))
        elif do == "give": a = [who, to, r.choice((1, 30, 500))]; ok, _ = _tried(lambda: w.give(who, "m", ids[to], a[2], now=t))
        elif do == "family": a = [who]; ok, _ = _tried(lambda: w.start_family(who, "m"))
        elif do == "ask": a = [who, to]; ok, _ = _tried(lambda: w.ask_family(who, "m", ids[to])); asked = to if ok else None
        elif do == "yes": a = [who]; ok, x = _tried(lambda: w.join_family(who, "m", True)); ok = bool(ok and x)
        elif do == "leave": a = [who]; ok, x = _tried(lambda: w.leave_family(who, "m")); ok = bool(ok and x)
        elif do == "birthday": a = [who, r.choice(("02-29", "06-15", "13-01")), r.random() > .2]; ok, _ = _tried(lambda: w.set_birthday(who, "m", a[1], a[2], now=t))
        elif do == "birthdays": ok, x = _tried(lambda: w.birthdays("m", now=t)); got = len(x)
        elif do == "club": a = [who, r.choice(("month", "year", "week"))]; ok, x = _tried(lambda: w.ask_club(who, "m", a[1])); pays += [x["payment"]] if ok else []
        else:
            if not pays: continue
            a = [r.randint(0, len(pays) - 1), r.random() > .3]; ok, got = _tried(lambda: w.provider_answer(pays[a[0]], a[1], now=t))
        day = W.add_days("2027-01-10", (t - T0) // DAY)
        out.append({"day": day, "do": do, "in": a, "ok": ok, "got": got, "stand": [[w.balance(p, "m", t), w._of(p, "m")["debt"], w._of(p, "m")["level"], w._of(p, "m")["stamps"].get("coffee", 0), bool(w._of(p, "m")["family"]), w.in_club(p, "m", t)] for p in WHO], "vouchers": len(w.vouchers), "checks": len(w.checks)})
    return {"who": list(WHO), "steps": out}



PLUS = {**PROG, "points": {"every": 100, "give": 1, "months": 6, "stay": True}, "visit": 5, "own": {"tea": 3}, "none": ["stamps"], "least": 200, "hello": {"points": 40}, "word": "Beans", "start": "2027-01-14", "levels": [{"name": "Silver", "from": 60, "bonus_bp": 1000, "gift": "Cake", "perk": "First in the queue"}, {"name": "Gold", "from": 200, "bonus_bp": 5000, "gift": "Tart"}],
        "rewards": [{"id": "mug", "name": "Mug", "cost": 50, "days": 30}, {"id": "five", "name": "Five off", "cost": 60, "kind": "amount", "off": 500, "basket": 1000}, {"id": "ten", "name": "Ten percent", "cost": 40, "kind": "percent", "bp": 1000, "most": 300, "from": "2027-02-01", "to": "2027-12-31", "days": 60}]}


def earn_story(seed, steps):
    """What earns beside the amount, the present for joining and for a level, rewards that take money off, and pauses."""
    r, w, out, held = random.Random(seed), _engine(PLUS), [], False
    for p in WHO: w.join(p, "m", True, now=T0)
    t, n = T0, 0
    for _ in range(steps):
        t += r.choice((0, 0, 1, 1, 3, 12)) * DAY; who = r.choice(WHO); do = r.choice(("sale",) * 6 + ("refund", "redeem", "redeem", "off", "use", "use", "pause")); a, got, ok = [], None, True
        if do == "sale": n += 1; a = [f"s{n}", who, r.choice((150, 200, 1250, 9900)), r.choice(({}, {"tea": 2}, {"bun": 1})), r.choice(({}, {}, {"stamps": 120}, {"stamps": 9999}))]; x = w.sale("m", a[0], a[1], a[2], now=t, items=a[3], parts=a[4]); got = [x["points"], len(x["vouchers"]), x["store_credit"]]
        elif do == "refund": a = [f"s{r.randint(1, max(1, n))}", r.choice((100, 2500))]; got = w.refund("m", *a, now=t)
        elif do == "redeem": a = [who, r.choice(("mug", "five", "ten"))]; ok, _x = _tried(lambda: w.redeem(who, "m", a[1], now=t))
        elif do in ("off", "use"):
            if not w.vouchers: continue
            a = [r.randint(0, len(w.vouchers) - 1), r.choice((400, 1000, 2550, 9999))]; v = list(w.vouchers)[a[0]]; got = w.off("m", v, a[1]) if do == "off" else w.use("m", v, "till", now=t, total=a[1])
        else: held = not held; a = [held]; w.pause("m", "owner", held, now=t)
        day = W.add_days("2027-01-10", (t - T0) // DAY)
        out.append({"day": day, "do": do, "in": a, "ok": ok, "got": got, "stand": [[w.balance(p, "m", t), w._of(p, "m")["debt"], w._of(p, "m")["level"], sum(1 for v in w.vouchers.values() if v["member"] == w._of(p, "m")["id"] and not v["used"] and v["until"] >= day), min((l["until"] for l in W.usable(w._of(p, "m")["lots"], day)), default=None)] for p in WHO]})
    return {"who": list(WHO), "steps": out}


OFFERS = [{"id": "tues", "name": "Tuesday", "kind": "times", "value": 3, "from": "2027-01-10", "to": "2027-12-31", "weekdays": [1, 2, 3], "pot": 600}, {"id": "tea", "name": "Tea", "kind": "extra", "value": 25, "from": "2027-01-10", "to": "2027-06-30", "items": ["tea"], "pot": 200, "each": 3},
          {"id": "first", "name": "Welcome", "kind": "voucher", "reward": "Cake", "from": "2027-01-10", "to": "2027-12-31", "first": True}, {"id": "early", "name": "Early", "kind": "extra", "value": 40, "from": "2027-01-10", "to": "2027-12-31", "hours": [6, 9], "least": 300, "levels": [0, 1], "pot": 400}]
CHALLENGES = [{"id": "month", "name": "Every month", "kind": "sales", "need": 4, "steps": [{"need": 2, "points": 7}, {"need": 3, "reward": "Biscuit"}], "monthly": True, "from": "2027-01-10", "to": "2027-12-31", "least": 200, "points": 11},
              {"id": "five", "name": "Five visits", "kind": "sales", "need": 5, "from": "2027-01-10", "to": "2027-12-31", "least": 200, "points": 50}, {"id": "tens", "name": "Ten teas", "kind": "items", "need": 10, "items": ["tea"], "from": "2027-01-10", "to": "2027-12-31", "reward": "Free tea"},
              {"id": "weeks", "name": "Three weeks", "kind": "weeks", "need": 3, "from": "2027-01-10", "to": "2027-12-31", "points": 30}, {"id": "spend", "name": "Big spender", "kind": "spend", "need": 90000, "from": "2027-01-10", "to": "2027-12-31", "points": 100}, {"id": "round", "name": "Round the shops", "kind": "places", "need": 2, "from": "2027-01-10", "to": "2027-12-31", "points": 20}]


def offers_story(seed, steps):
    """The shop's own side: offers, challenges, friends, actions, claims, causes, stock and care, with how everybody stands after each step."""
    r, w, out = random.Random(seed), _engine(PROG), []; o = RewardOffers(type("P", (), {"rewards": w, "books": None})())
    for x in OFFERS: o.set_offer("m", "owner", x)
    for x in CHALLENGES: o.set_challenge("m", "manager", x)
    o.set_referral("m", "owner", 40, 0 if seed % 2 else 20, 300, "Scone" if seed % 2 else None); o.set_actions("m", "owner", {"review": 5, "survey": 10}); o.set_cause("m", "owner", "trees", "Trees", 100); o.set_stock("m", "owner", "mug", 4, None, 2); o.set_worth("m", "owner", 50)
    people = ["ann", "ben", "cat"]; ids = {p: w.join(p, "m", True, now=T0) for p in people}; t, n, care, codes, cards = T0, 0, [], [], []
    for _ in range(steps):
        t += r.choice((0, 0, 1, 1, 2, 6)) * DAY + r.choice((-5, 0, 0)) * 0; who = r.choice(people); now = t + r.choice((-5, 0, 6)) * 3600; a, got, ok = [], None, True
        do = r.choice(("sale",) * 7 + ("refund", "refund", "joinch", "joinch", "invite", "brought", "due", "happened", "receipt", "claim", "claim", "cause", "redeem", "redeem", "care", "care", "careyes", "close"))
        if do == "sale": n += 1; a = [f"s{n}", who, r.choice((99, 250, 300, 4999, 20000)), r.choice(({}, {"tea": 1}, {"tea": 3, "bun": 1})), r.choice(("m", "m", "east"))]; ok, x = _tried(lambda: o.sale("m", a[0], a[1], a[2], items=a[3], place=a[4], now=now)); got = [x["points"], len(x["vouchers"]), x.get("offer")]
        elif do == "refund": a = [f"s{r.randint(1, max(1, n))}", r.choice((100, 2500, 99999))]; ok, got = _tried(lambda: o.refund("m", *a, now=now))
        elif do == "joinch": a = [who, r.choice(CHALLENGES)["id"]]; ok, _x = _tried(lambda: o.join_challenge(who, "m", a[1], now=now))
        elif do == "invite": a = [who, f"CODE{len(codes)}XYZ"[:8]]; o.codes[lookup(a[1])] = {"by": ids[who], "m": "m", "until": now + W.R["referral"]["code_days"] * DAY}; codes.append(a[1])
        elif do == "brought":
            if not codes or len(people) > 7: continue
            a = [f"p{len(people)}", r.choice(codes)]; ok, x = _tried(lambda: o.brought(a[0], "m", a[1], True, now=now))
            if ok: people.append(a[0]); ids[a[0]] = x
        elif do == "due": got = len(o.referrals_due("m", now=now))
        elif do == "happened": a = [who, r.choice(("review", "survey", "visit")), f"r{r.randint(1, 6)}"]; got = o.happened("m", who, a[1], a[2], "market", now=now)
        elif do == "receipt": n += 1; a = [f"s{n}", f"RC{n:04d}", r.choice((300, 4999))]; o.receipt("m", *a, now=now, items={"tea": 1}); cards.append(a[1])
        elif do == "claim": a = [who, r.choice(cards or ["NONE"])]; ok, x = _tried(lambda: o.claim(who, "m", a[1], now=now)); got = x["points"] if ok else None
        elif do == "cause": a = [who, r.choice((5, 40, 900))]; ok, _x = _tried(lambda: o.give_to_cause(who, "m", "trees", a[1], now=now))
        elif do == "redeem": a = [who, "mug"]; ok, _x = _tried(lambda: o.redeem(who, "m", "mug", now=now))
        elif do == "care": a = [r.choice(("eve", "ann")), r.choice(("cashier", "manager", "rider")), who, r.choice((20, -30, W.R["care"]["alone"] + 1)), W.R["care"]["reasons"][0]]; ok, x = _tried(lambda: o.care("m", a[0], a[1], ids[who], a[3], a[4], now=now)); care += [x["id"]] if ok else []
        elif do == "careyes":
            if not care: continue
            a = [r.randint(0, len(care) - 1), r.choice(("eve", "fay")), "manager"]; ok, _x = _tried(lambda: o.care_yes("m", care[a[0]], a[1], a[2], now=now))
        else: x = o.close_by("m", now=now); back = {v: k for k, v in ids.items()}; got = [[back[c["member"]], c["what"], c["name"], c["left"]] for c in x]
        from datetime import datetime, timezone
        day = datetime.fromtimestamp(now, timezone.utc); d = day.date().isoformat()
        out.append({"day": d, "hour": day.hour, "do": do, "in": a, "ok": ok, "got": got, "stand": [[W.balance(w._of(p, "m")["lots"], d), w._of(p, "m")["debt"], w._of(p, "m")["level"], [[c["id"], c["have"], c["won"], c["in"], [x["won"] for x in c["steps"]]] for c in o.standing(p, "m", now)], len(w._of(p, "m").get("reached", [])), sum(x["n"] for x in w._of(p, "m").get("log", []))] for p in people],
                    "given": [o.given.get(("m", x["id"]), 0) for x in OFFERS], "vouchers": len(w.vouchers), "checks": len(w.checks), "liability": o.liability("m", now)})
    trial = o.trial("m", "owner", {**PROG, "points": {"every": 100, "give": 1, "months": 12}}, 365, now=t); return {"steps": out, "trial": {"day": W.add_days("2027-01-10", (t - T0) // DAY), "out": trial}}


def run_story(seed, steps):
    """Running it: levels by hand, somebody left out, branches that take part, two memberships joined, old cards, and the figures at the end."""
    r, w, out = random.Random(seed), _engine({**PROG, "places": ["main", "east"]}), []; P = type("P", (), {"rewards": w, "books": None}); o = P.reward_offers = RewardOffers(P); u = RewardRun(P)
    for x in OFFERS: o.set_offer("m", "owner", x)
    for x in CHALLENGES: o.set_challenge("m", "manager", x)
    people = [f"p{i}" for i in range(9)]; ids = {p: w.join(p, "m", True, now=T0) for p in people}; back = {v: k for k, v in ids.items()}; t, n = T0, 0; u.bring_old("m", "owner", [{"card": f"old {i}", "points": 10 * i} for i in range(1, 9)]); at = lambda q: W.add_days("2027-01-10", (q - T0) // DAY)
    for _ in range(steps):
        t += r.choice((0, 0, 0, 1, 2, 9)) * DAY; who, to = r.choice(people), r.choice(people); a, got, ok = [], None, True
        do = r.choice(("sale",) * 14 + ("refund", "joinch", "redeem", "redeem", "hand", "hand", "out", "in", "two", "say", "say", "say", "old"))
        if do == "sale": n += 1; a = [f"s{n}", who, r.choice((99, 250, 4999, 20000)), r.choice(("main", "main", "east", "west"))]; ok, x = _tried(lambda: o.sale("m", a[0], a[1], a[2], place=a[3], now=t)); got = [x["points"], len(x["vouchers"]), x.get("offer")] if ok else None
        elif do == "refund": a = [f"s{r.randint(1, max(1, n))}", r.choice((100, 2500, 99999))]; got = o.refund("m", *a, now=t)
        elif do == "joinch": a = [who, r.choice(CHALLENGES)["id"]]; ok, _x = _tried(lambda: o.join_challenge(who, "m", a[1], now=t))
        elif do == "redeem": a = [who]; ok, _x = _tried(lambda: o.redeem(who, "m", "mug", now=t))
        elif do == "hand": a = [who, r.choice((0, 1, 2, None)), W.add_days(at(t), r.choice((-1, 20, 366))), r.choice(("sorry", "sorry", ""))]; ok, _x = _tried(lambda: u.hand("m", "owner", "p0", ids[who], a[1], a[2], a[3], now=t))
        elif do in ("out", "in"): a = [who, None if do == "in" else r.choice(("staff", "nobody"))]; ok, _x = _tried(lambda: u.leave_out("m", "owner", ids[who], a[1], now=t))
        elif do == "two": a = [who, to]; ok, _x = _tried(lambda: u.ask_two("m", "owner", ids[who], ids[to]))
        elif do == "say": who = next((back[x] for q in u.two.items() for x in (q[0], q[1][0]) if x not in q[1][1]), who); a = [who, r.random() > .1]; ok, got = _tried(lambda: u.say_two(who, "m", a[1], now=t))
        else: a = ["p1", who, f"OLD-{r.randint(1, 9)}"]; ok, got = _tried(lambda: u.take_old("m", "p1", ids[who], a[2], now=t))
        people = [p for p in people if ids[p] in w.members]
        out.append({"day": at(t), "do": do, "in": a, "ok": ok, "got": got, "stand": [[p, w.balance(p, "m", t), x["debt"], W.level_now(x, PROG["levels"], at(t)), x["stamps"].get("coffee", 0), sum(1 for v in w.vouchers.values() if v["member"] == x["id"] and not v["used"]), sum(l["n"] for l in x.get("log", [])), [c["have"] for c in o.standing(p, "m", t)]] for p in people for x in [w._of(p, "m")]]})
    days = ("2027-01-10", at(t)); al = u.branches("m", "owner", *days); s_all = sum(1 for v in o.sales if v["total"] > v["back"]) + 40
    return {"steps": out, "day": at(t), "months": u.months("m", "owner", now=t), "branches": al, "beside": {"in": [*days, s_all, 10 ** 7], "out": u.beside("m", "owner", *days, s_all, 10 ** 7)}}


def offers_vectors():
    r = random.Random(7); L = lambda x, f: [{"in": i, "out": f(i)} for i in x]
    hold = {**OFFERS[1], "hold_bp": 2000}; spent = {f"M{i:04d}": r.choice((0, 500, 1200, 9000)) for i in range(1, 60)}; o0, c0 = OFFERS[0], CHALLENGES[0]
    return {"offers": OFFERS, "challenges": CHALLENGES,
            "offer_problem": L([o0, hold, {**o0, "value": 1}, {**o0, "kind": "x"}, {**o0, "to": "2026-01-01"}, {**o0, "from": "2027-02-30"}, {**o0, "weekdays": [7]}, {**o0, "hours": [9, 9]}, {**o0, "pot": 0}, {**o0, "hold_bp": 9999}, {**o0, "each": 0}, {**OFFERS[2], "reward": ""}, {**o0, "least": 1.5}], O.offer_problem),
            "challenge_problem": L([*CHALLENGES, {**c0, "need": 0}, {**c0, "need": 10 ** 6}, {**c0, "reward": "x"}, {**c0, "points": 0}, {**c0, "to": "2026-01-01"}, {**c0, "kind": "weeks", "to": "2027-01-20"}, {**c0, "name": ""}, {**c0, "steps": [{"need": 5, "points": 1}]}, {**c0, "steps": [{"need": 2}]}, {**c0, "steps": [{"need": 2, "points": 1}, {"need": 2, "points": 1}]}, {**c0, "steps": [{"need": i + 1, "points": 1} for i in range(6)], "need": 50}, {**CHALLENGES[3], "monthly": True}], O.challenge_problem),
            "held": {"offer": hold, "out": [[k, O.held_back(hold, k)] for k in spent]}, "proof": [{"offer": x, "spent": s, "out": O.proof(x, s)} for x, s in ((hold, spent), (hold, dict(list(spent.items())[:9])), (o0, spent))],
            "liability": L([[1000, 0, 0, 50], [1000, 800, 200, 50], [12345, 700, 5000, 33], [7, 9 ** 6, 3, 1]], lambda i: O.liability(*i)), "stories": [offers_story(s, 110) for s in range(1, 5)], "run_stories": [run_story(s, 160) for s in range(1, 6)]}


def lookup(code):
    from core.secrethash import lookup_digest
    return lookup_digest(code)


def stand():
    """The stand on the counter: codes, cards, and a card put into an account."""
    lot = lambda i, day, left, until: {"id": i, "day": day, "base": left, "left": left, "until": until, "source": "s"}
    has = lambda lots, n, debt: {"lots": lots, "stamps": {PROG["stamps"][0]["id"]: n} if n else {}, "debt": debt}
    need = PROG["stamps"][0]["need"]; a, b = lot("a", "2027-01-02", 40, "2027-12-31"), lot("b", "2027-02-02", 25, None); old = lot("c", "2026-01-02", 9, "2026-06-30")
    pairs = [(has([a], 2, 0), has([b], 1, 0)), (has([], need - 1, 0), has([b], need - 1, 0)), (has([a], 0, 50), has([b], 0, 0)), (has([a], 0, 80), has([old], 0, 5)), (has([], 0, 0), has([], 0, 0))]
    out = lambda t, c: dict(zip(("lots", "stamps", "debt", "full"), RS.join_card(t, c, PROG, "2027-03-01")))
    n = RS.S["code_seconds"]; m = RS.S["wrong_minutes"] * 60
    return {"clean": [{"in": x, "out": RS.clean(x)} for x in ("ABCD-EFGH-JKMN", "abcd efgh jkmn", "ABCD-EFGH-JKM", "ABCD-EFGH-JKMO", "")], "open": [{"in": [0, u, t], "out": RS.code_open(0, u, t)} for u in (False, True) for t in (-1, 0, n - 1, n)],
            "locked": [{"in": [w, 1000 + m], "out": RS.locked(w, 1000 + m)} for w in ([1001] * 4, [1001] * 5, [1000] * 5, [1000] + [1001] * 4)], "join": [{"to": t, "card": c, "out": out(t, c)} for t, c in pairs]}


def files():
    bad = [None, {"points": {"every": 0, "give": 1}}, {"points": {"every": 100, "give": 1001}}, {"points": {"every": 100, "give": 1, "months": 3}}, {"levels": [{"name": "A", "from": 5, "bonus_bp": 0}, {"name": "B", "from": 5, "bonus_bp": 1}]},
           {"levels": [{"name": "", "from": 5, "bonus_bp": 0}]}, {"levels": [{"name": "A", "from": 5, "bonus_bp": 20001}]}, {"stamps": [{"id": "a", "need": 2, "least": 0, "reward": "x"}]}, {"stamps": [{"id": "a", "need": 3, "least": 0, "reward": "x"}] * 2},
           {"rewards": [{"id": "a", "name": "x", "cost": 0}]}, {"cashback_bp": 2001}, {"cashback_bp": 1.5}, {}, PROG,
           PLUS, {"visit": 5}, *({**PLUS, **x} for x in ({"visit": 1001}, {"least": -1}, {"own": {"tea": 0}}, {"own": {"stamps": 2}}, {"none": ["a", "a"]}, {"hello": {}}, {"hello": {"points": 5, "reward": "x"}}, {"word": "b" * 21}, {"terms": "b" * 1001}, {"start": "2027-02-30"}, {"points": {"every": 100, "give": 1, "stay": True}}, {"points": {"every": 100, "give": 0}})), {"points": {"every": 100, "give": 0}},
           *({**PROG, "rewards": [{"id": "a", "name": "x", "cost": 5, **x}]} for x in ({"kind": "gift"}, {"kind": "amount"}, {"kind": "percent", "bp": 1000}, {"kind": "percent", "bp": 10001, "most": 5}, {"basket": -1}, {"days": 29}, {"days": 366}, {"from": "2027-02-01", "to": "2027-01-01"}, {"from": "x"}, {"about": "b" * 301})), {"levels": [{"name": "A", "from": 5, "bonus_bp": 0, "perk": "b" * 201}]}, {**PROG, "places": ["a", "a"]}, {**PROG, "places": [""]}, {**PROG, "places": ["a", "b"]}]
    days = ("2027-02-27", "2027-02-28", "2027-03-01", "2028-02-28", "2028-02-29", "2027-06-15")
    rules = {k: v for k, v in W.R.items() if k not in ("version", "agreed", "rule")}
    return {
        os.path.join("ts", "src", "rewards.generated.ts"): "// GENERATED by tools/rewards_vectors.py from catalog/rewards.v1.json. Do not edit by hand.\n"
        f"export const REWARDS_RULES = {json.dumps(rules, ensure_ascii=False)} as const;\n"
        "/** Members a plan holds (services/billing.py FEATURES); null is no limit. */\n"
        f"export const REWARDS_MOST: Record<string, number | null> = {json.dumps({t: f['members'] for t, f in zip(billing.MT, billing.FEATURES['lynkrewards'])})};\n",
        os.path.join("contract", "vectors", "reward-offers.v1.json"): json.dumps({"register": "catalog/rewards.v1.json", "programme": PROG, **offers_vectors()}, ensure_ascii=False, separators=(",", ":")) + "\n",
        os.path.join("contract", "vectors", "rewards.v1.json"): json.dumps({
            "register": "catalog/rewards.v1.json", "programme": PROG, "problem": [{"in": p or {}, "out": W.programme_problem(p or {})} for p in bad],
            "months": [{"in": [d, n], "out": W.add_months(d, n)} for d in ("2027-01-31", "2027-11-30", "2028-02-29") for n in (1, 6, 12, 18)],
            "birthday_ok": [{"in": x, "out": W.birthday_ok(x)} for x in ("02-29", "02-30", "13-01", "6-15", "06-15", "")],
            "is_birthday": [{"in": [m, d], "out": W.is_birthday(m, d)} for m in ("02-29", "02-28", "06-15") for d in days],
            "plus": PLUS, "earn_stories": [earn_story(s, 120) for s in range(1, 7)], "stand": stand(), "stories": [story(s, 120) for s in range(1, 9)]}, ensure_ascii=False, separators=(",", ":")) + "\n"}


def main():
    for p, want in files().items():
        path = os.path.join(ROOT, p)
        if "--check" in sys.argv:
            with open(path, encoding="utf-8") as f:
                if f.read() != want: sys.exit(f"{p} is stale: run python3 tools/rewards_vectors.py")
        else:
            with open(path, "w", encoding="utf-8") as f: f.write(want)
    print("LynkRewards: rules and vectors agree")


if __name__ == "__main__": main()
