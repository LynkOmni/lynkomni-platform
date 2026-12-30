"""LynkRewards in the cloud, the member's side (section 7; rules in catalog/rewards.v1.json and core/rewards.py).

A person joins a shop's programme with their own yes and is known there by a number of that programme only: events carry that number,
never the person. A sale earns once; a refund takes its points back; an offline sale earns when it arrives, on the day it was made.
Store credit goes through LynkAcc's checked journals (StoreCreditIssued). A paid club counts only from the provider's confirmation."""
import secrets, time, uuid
from datetime import datetime, timezone

from core import rewards as W
from core.secrethash import lookup_digest

WHY = ("hello", "gift", "offer", "challenge", "referral", "care", "card", "old", *W.R["actions"]["kinds"])


def _now(n): return time.time() if n is None else n
def _day(t): return datetime.fromtimestamp(t, timezone.utc).date().isoformat()


class Rewards:
    def __init__(s, platform):
        s.p = platform; s.programmes, s.members, s.by, s.shared = {}, {}, {}, {}        # shop -> programme; member -> row; (programme's shop, person) -> member; shop -> the shop whose programme it shares
        s.sales, s.vouchers, s.families, s.asks, s.checks, s.told, s.pays, s.paused, s.codes, s.passes = {}, {}, {}, {}, [], set(), {}, {}, {}, {}

    def _sig(s, m, type_, payload, t): s.p.cloud.signal(m, type_, payload, now=t)

    # ---- the shop's programme
    def set_programme(s, m, role, programme):
        if role not in ("owner", "manager"): raise PermissionError("only the owner or a manager sets the programme")
        bad = W.programme_problem(programme)
        if bad: raise ValueError(bad)
        s.programmes[m] = programme

    def pause(s, m, role, on, now=None):
        """In a pause nothing is given and nothing runs out. Whatever ends is put off by the longest pause at once; what was not needed goes when it is over."""
        if role not in ("owner", "manager"): raise PermissionError("only the owner or a manager")
        day, most, was = _day(_now(now)), W.R["pause"]["most_days"], s.paused.get(m)
        if bool(on) == (was is not None): return
        if on: s.paused[m] = day; s._put_off(m, most); return
        gone = min(most, W.days_between(was, day)); del s.paused[m]; s._put_off(m, gone - most)
    def _put_off(s, m, n):
        for x in s.members.values():
            if x["m"] != m: continue
            for l in x["lots"]: l["until"] = l["until"] and W.add_days(l["until"], n)
            x["level_until"] = x["level_until"] and W.add_days(x["level_until"], n)
        for v in s.vouchers.values():
            if v["m"] == m: v["until"] = W.add_days(v["until"], n)
    def _later(s, m, until): return W.add_days(until, W.R["pause"]["most_days"]) if until and m in s.paused else until
    def closed(s, h, day): return h in s.paused or day < (s.programmes[h].get("start") or "")

    def gives(s, x, day, place=None): return not s.closed(x["m"], day) and not x.get("out") and W.takes_part(s.programmes[x["m"]], place)

    def share(s, m, with_shop, yes_here, yes_there):
        """Two shops of one group use one programme, only when both say yes."""
        if not (yes_here and yes_there): raise PermissionError("each shop says yes")
        if with_shop not in s.programmes or with_shop in s.shared or m == with_shop or any(k[0] == m for k in s.by): raise ValueError("this shop cannot join that programme")
        if sum(1 for x in s.shared.values() if x == with_shop) + 2 > W.R["shared"]["most_shops"]: raise ValueError("too many shops")
        s.shared[m] = with_shop

    def home(s, m): return s.shared.get(m, m)

    # ---- joining and leaving
    def join(s, person, m, yes, lang="en", now=None):
        if yes is not True: raise PermissionError("joining needs the person's own yes")
        h = s.home(m)
        if h not in s.programmes: raise ValueError("this shop has no programme")
        if (h, person) in s.by: return s.by[(h, person)]
        most = s.p.billing.entitlement(h, "lynkrewards").get("members")
        if most is not None and sum(1 for x in s.members.values() if x["m"] == h) >= most: raise PermissionError("the plan's members are full")
        i = str(uuid.uuid4()); s.by[(h, person)] = i
        s.members[i] = {"id": i, "m": h, "person": person, "lang": lang, "since": _day(_now(now)), "lots": [], "debt": 0, "level": -1, "level_until": None, "stamps": {}, "stamped": {}, "birthday": None, "gave": {}, "family": None, "club": None}
        return i

    def leave(s, person, m):
        i = s.by.pop((s.home(m), person), None)
        if i is None: return False
        s.leave_family(person, m, _gone=i); s.vouchers = {k: v for k, v in s.vouchers.items() if v["member"] != i}; s.sales = {k: v for k, v in s.sales.items() if v["member"] != i}; del s.members[i]; return True

    def gone(s, person):
        for (h, who) in [k for k in s.by if k[1] == person]: s.leave(person, h)

    def _of(s, person, m):
        i = s.by.get((s.home(m), person))
        if i is None: raise KeyError("not a member here")
        return s.members[i]

    def _lot(s, x, base, extra, day, source, until="programme"):
        p = s.programmes[x["m"]]; n = base + extra; pay = min(x["debt"], n); x["debt"] -= pay; why = source.split(":")[0]; s._log(x, n, why if why in WHY else "sale", day)
        x["lots"].append({"id": uuid.uuid4().hex, "day": day, "base": base, "left": n - pay, "until": s._later(x["m"], W.until(day, (p.get("points") or {}).get("months"))) if until == "programme" else until, "source": source}); return n

    def _log(s, x, n, what, day, name=""):
        """One line of what a member earned or used, for their own account; a name only for a reward."""
        if n: x.setdefault("log", []).append({"day": day, "n": n, "what": what, "name": name}); del x["log"][:-W.R["log"]["most"]]
    def _reach(s, x, what, name, day, key="", need=0): x.setdefault("reached", []).append({"what": what, "name": name, "day": day, "key": key, "need": need})
    def _unreach(s, x, key): x["reached"] = [r for r in x.get("reached", []) if r["key"] != key]

    # ---- buying
    def sale(s, m, sale, person, total, served_by=None, now=None, items=None, parts=None, place=None):
        """What a paid sale gives: points with the level's bonus, stamps, store credit and the present for joining. The same sale never gives
        twice. items is {goods: pieces} and parts {goods: amount}, needed only for goods with points of their own or none."""
        if (m, sale) in s.sales: return s.sales[(m, sale)]["gave"]
        if not W.whole(total): raise ValueError("an amount is whole minor units")
        x, t = s._of(person, m), _now(now); day, p = _day(t), s.programmes[x["m"]]; lv = p.get("levels", []); s._level(x, day, t)
        if not s.gives(x, day, place): s.sales[(m, sale)] = {"member": x["id"], "day": day, "total": total, "base": 0, "points": 0, "gave": {"points": 0, "vouchers": [], "store_credit": 0}}; return s.sales[(m, sale)]["gave"]
        mine = [v for v in s.sales.values() if v["member"] == x["id"]]; at = W.level_now(x, lv, day)
        base = W.base_points(p, total, items, parts, not any(v["day"] == day for v in mine)); n = s._lot(x, base, W.bonus(base, lv[at]["bonus_bp"]) if at >= 0 else 0, day, sale) if base else 0
        full = []
        for c in p.get("stamps", []):
            k = (c["id"], day)
            if total < c["least"] or x["stamped"].get(k, 0) >= W.R["stamps"]["most_a_day"]: continue
            x["stamped"][k] = x["stamped"].get(k, 0) + 1; x["stamps"][c["id"]] = x["stamps"].get(c["id"], 0) + 1
            if x["stamps"][c["id"]] == c["need"]: x["stamps"][c["id"]] = 0; full.append(s._voucher(x, c["reward"], "stamps", W.add_days(day, W.R["stamps"]["reward_days"])))
        back = total * p.get("cashback_bp", 0) // W.FULL
        if back: s.p.cloud.event(m, "StoreCreditIssued", {"credit_id": str(uuid.uuid4()), "customer_id": x["id"], "amount": back, "currency": s.p.c.profile(m)["currency"], "reason": "cashback"}, now=t)
        hello = p.get("hello")
        if hello and not x.get("hello") and total >= max(1, p.get("least", 0)):
            x["hello"] = True
            if hello.get("points"): n += s._lot(x, 0, hello["points"], day, "hello")
            else: full.append(s._voucher(x, hello["reward"], "hello", W.add_days(day, W.R["rewards"]["voucher_days"])))
        if (p.get("points") or {}).get("stay"):
            end = W.until(day, p["points"]["months"])
            for l in W.usable(x["lots"], day): l["until"] = max(l["until"] or end, end)
        gave = {"points": n, "vouchers": full, "store_credit": back}; s.sales[(m, sale)] = {"member": x["id"], "day": day, "total": total, "base": base, "points": n, "gave": gave}
        same = sum(1 for v in s.sales.values() if v["member"] == x["id"] and v["day"] == day)
        if served_by == person: s._check(m, x, "own_sale", sale)
        elif same == W.R["watch"]["sales_a_day"] + 1: s._check(m, x, "many_sales", sale)
        s._level(x, day, t); return gave

    def _check(s, m, x, why, sale): s.checks.append({"m": m, "member": x["id"], "why": why, "sale": sale, "state": "please_check"})

    def refund(s, m, sale, amount, now=None):
        """A refund takes back the same share of the sale's points; what was spent already comes off the next points."""
        v = s.sales.get((m, sale))
        if v is None or not W.whole(amount) or not amount: return 0
        v["back"] = min(v["total"], v.get("back", 0) + amount); due = v["points"] * v["back"] // v["total"] - v.get("taken", 0); v["taken"] = v.get("taken", 0) + due
        x, day = s.members[v["member"]], _day(_now(now)); lot = next((l for l in x["lots"] if l["source"] == sale), None)
        if lot: lot["base"] = v["base"] - v["base"] * v["back"] // v["total"]
        first = min(due, lot["left"]) if lot else 0
        if first: lot["left"] -= first
        more = min(due - first, W.balance(x["lots"], day))
        if more: W.take(x["lots"], more, day)
        x["debt"] += due - first - more; s._log(x, -due, "refund", day); return due

    # ---- levels
    def _level(s, x, day, t):
        lv = s.programmes[x["m"]].get("levels", []); now_at = W.level_of(lv, W.earned_in(x["lots"], day)); was = x["level"]
        if now_at >= was and now_at >= 0: x["level_until"] = W.add_days(day, W.R["levels"]["window_days"])
        elif x["level_until"] and day <= x["level_until"] and was < len(lv): return
        if now_at > was:
            for i in range(was + 1, now_at + 1):
                s._reach(x, "level", lv[i]["name"], day); g, had = lv[i].get("gift"), x.setdefault("level_gifts", {})
                if g and (i not in had or day >= W.add_days(had[i], W.R["levels"]["gift_days"])): had[i] = day; s._voucher(x, g, "level", W.add_days(day, W.R["rewards"]["voucher_days"]))
        if now_at != was: x["level"] = now_at; s._sig(x["m"], "RewardLevelChanged", {"member": x["id"], "level": now_at, "up": now_at > was}, t)

    # ---- spending
    def _pool(s, x): return [s.members[i] for i in s.families[x["family"]]["members"]] if x["family"] else [x]
    def balance(s, person, m, now=None): return sum(W.balance(y["lots"], _day(_now(now))) for y in s._pool(s._of(person, m)))

    def _voucher(s, x, what, source, until, terms=None):
        i = uuid.uuid4().hex; s.vouchers[i] = {"id": i, "m": x["m"], "member": x["id"], "what": what, "source": source, "until": s._later(x["m"], until), "used": None, **(terms or {})}; return i

    def redeem(s, person, m, reward, now=None):
        x, day = s._of(person, m), _day(_now(now)); r = next((r for r in s.programmes[x["m"]].get("rewards", []) if r["id"] == reward), None)
        if r is None: raise KeyError("no such reward")
        if (r.get("from") and day < r["from"]) or (r.get("to") and day > r["to"]): raise ValueError("not today")
        if s.balance(person, m, now) < r["cost"]: raise ValueError("not enough points")
        need = r["cost"]
        for y in sorted(s._pool(x), key=lambda y: y["id"] != x["id"]):                       # their own points go first
            k = min(need, W.balance(y["lots"], day))
            if k: W.take(y["lots"], k, day); need -= k; s._log(y, -k, "reward", day, r["name"])
        return s._voucher(x, r["name"], "points", W.add_days(day, r.get("days", W.R["rewards"]["voucher_days"])), W.terms_of(r))

    def off(s, m, voucher, total):
        """What it takes off this bill, asked before it is used (core/rewards.py off_bill)."""
        v = s.vouchers.get(voucher); return W.off_bill(v, total) if v and v["m"] == s.home(m) else None
    def use(s, m, voucher, sale, now=None, total=None):
        """At the till, once. The same voucher for the same sale is the same answer; for another sale it is refused, and so is a bill too small for it."""
        v = s.vouchers.get(voucher)
        if v is None or v["m"] != s.home(m): return "unknown"
        if v["used"]: return "used" if v["used"] == sale else "already_used"
        if v["until"] < _day(_now(now)): return "over"
        if v.get("basket") and (total is None or total < v["basket"]): return "basket"
        v["used"] = sale; return "used"

    # ---- a voucher for somebody else
    def pass_on(s, person, m, voucher, now=None):
        """The voucher gets a new code for whoever holds it; the old one stops working. Returns the code, shown once."""
        x, day = s._of(person, m), _day(_now(now)); v = s.vouchers.get(voucher); k = (x["id"], day[:7])
        if v is None or v["member"] != x["id"] or v["used"] or v["until"] < day or v.get("passed"): raise ValueError("this voucher cannot be given away")
        if s.passes.get(k, 0) >= W.R["rewards"]["pass_most_a_month"]: raise PermissionError("enough for this month")
        code = "".join(secrets.choice("ABCDEFGHJKMNPQRSTVWXYZ23456789") for _ in range(W.R["rewards"]["code_letters"])); i = uuid.uuid4().hex
        s.passes[k] = s.passes.get(k, 0) + 1; del s.vouchers[voucher]; s.vouchers[i] = {**v, "id": i, "member": None, "passed": True}; s.codes[lookup_digest(code)] = i; return "-".join(code[a:a + 4] for a in range(0, len(code), 4))
    def by_code(s, code): return s.codes.get(lookup_digest("".join(ch for ch in str(code).upper() if ch.isalnum())))
    def take_in(s, person, code, yes, now=None):
        """Whoever got the code puts the voucher into their own account; that joins the shop's programme with their own yes."""
        v = s.vouchers.get(s.by_code(code))
        if v is None or v["used"] or v["member"] is not None: raise ValueError("code")
        v["member"] = s.join(person, v["m"], yes, now=now); s.codes = {k: i for k, i in s.codes.items() if i != v["id"]}; return v["id"]

    # ---- giving, family, birthday, club
    def give(s, person, m, to, n, now=None):
        x, day = s._of(person, m), _day(_now(now)); y = s.members.get(to)
        if y is None or y["m"] != x["m"] or y is x: raise ValueError("choose another member of this programme")
        if x["gave"].get(day, 0) >= W.R["give"]["most_a_day"]: raise PermissionError("enough gifts for today")
        until = {l["id"]: l["until"] for l in x["lots"]}; took = W.take(x["lots"], n, day)
        if took is None: raise ValueError("not enough points")
        x["gave"] = {day: x["gave"].get(day, 0) + 1}; s._log(x, -n, "gift", day)
        for lot, k in took: s._lot(y, 0, k, day, "gift", until[lot])
        return n

    def start_family(s, person, m):
        x = s._of(person, m)
        if x["family"]: raise ValueError("already in a family")
        f = uuid.uuid4().hex; s.families[f] = {"m": x["m"], "by": x["id"], "members": [x["id"]]}; x["family"] = f; return f
    def ask_family(s, person, m, member):
        x, y = s._of(person, m), s.members.get(member); f = s.families.get(x["family"])
        if f is None or f["by"] != x["id"] or y is None or y["m"] != x["m"] or y["family"]: raise ValueError("this member cannot be asked")
        s.asks[member] = x["family"]
    def join_family(s, person, m, yes):
        x = s._of(person, m); f = s.asks.pop(x["id"], None)
        if f is None or yes is not True or f not in s.families: return False
        if len(s.families[f]["members"]) >= W.R["family"]["most"]: raise ValueError("the family is full")
        s.families[f]["members"].append(x["id"]); x["family"] = f; return True
    def leave_family(s, person, m, _gone=None):
        x = s.members[_gone] if _gone else s._of(person, m); f = s.families.get(x["family"])
        if f is None: return False
        f["members"].remove(x["id"]); x["family"] = None
        if f["by"] == x["id"] or not f["members"]:                                             # the one who started it left: the family ends, everybody keeps their own
            for i in f["members"]: s.members[i]["family"] = None
            s.families = {k: v for k, v in s.families.items() if v is not f}
        return True

    def set_birthday(s, person, m, md, yes, now=None):
        x, day = s._of(person, m), _day(_now(now)); had = x["birthday"]
        if yes is not True: x["birthday"] = had and {**had, "on": False}; return
        if not W.birthday_ok(md): raise ValueError("a day and a month")
        if had and had["md"] != md and day < W.add_days(had["set"], W.R["birthday"]["change_after_days"]): raise PermissionError("a birthday is changed once a year")
        x["birthday"] = {"md": md, "set": had["set"] if had and had["md"] == md else day, "on": True, "given": had["given"] if had else None}

    def birthdays(s, m, now=None):
        day, out, gift = _day(_now(now)), [], s.programmes.get(m, {}).get("birthday_reward")
        for x in s.members.values() if gift else ():
            b = x["birthday"]
            if x["m"] != m or not b or not b["on"] or not W.is_birthday(b["md"], day) or day < W.add_days(b["set"], W.R["birthday"]["wait_days"]) or (b["given"] and day < W.add_days(b["given"], 360)): continue
            b["given"] = day; out.append({"member": x["id"], "voucher": s._voucher(x, gift, "birthday", W.add_days(day, W.R["birthday"]["voucher_days"]))})
        return out

    def ask_club(s, person, m, period):
        x = s._of(person, m); c = s.programmes[x["m"]].get("club")
        if not c or period not in W.R["club"]["periods"] or not c.get(period): raise ValueError("no such club")
        i = str(uuid.uuid4()); s.pays[i] = {"member": x["id"], "period": period, "amount": c[period], "state": "sent"}; return {"payment": i, "amount": c[period]}
    def provider_answer(s, payment, confirmed, now=None):
        """Only the licensed provider's answer, written by the cloud, starts or extends a club. A repeated answer changes nothing."""
        a = s.pays[payment]
        if a["state"] != "sent": return a["state"]
        a["state"] = "confirmed" if confirmed else "failed"
        x = s.members.get(a["member"])
        if confirmed and x: day = _day(_now(now)); start = max(day, x["club"]["until"]) if x["club"] else day; x["club"] = {"until": W.add_months(start, 1 if a["period"] == "month" else 12), "renews": True}
        elif confirmed: a["state"] = "refund_due"                                              # they left before the answer came: owed back in full
        return a["state"]
    def stop_club(s, person, m):
        x = s._of(person, m)
        if x["club"]: x["club"]["renews"] = False
    def in_club(s, person, m, now=None): c = s._of(person, m)["club"]; return bool(c) and _day(_now(now)) < c["until"]

    # ---- told ahead, and what a person sees
    def expiring(s, m, now=None):
        """Members whose points run out soon, each told once for each day points run out."""
        day, out = _day(_now(now)), []
        for x in s.members.values():
            for d, n in W.expiring(x["lots"], day).items() if x["m"] == m else ():
                if (x["id"], d) not in s.told: s.told.add((x["id"], d)); out.append({"member": x["id"], "day": d, "points": n})
        return out

    def daily_levels(s, m, now=None):
        t = _now(now); [s._level(x, _day(t), t) for x in list(s.members.values()) if x["m"] == m]

    def mine(s, person, now=None):
        """Every programme this person is in, for their own account only."""
        day, out = _day(_now(now)), []
        for (h, who), i in s.by.items():
            if who != person: continue
            x, p = s.members[i], s.programmes[h]; lv = p.get("levels", []); e = W.earned_in(x["lots"], day); nxt = next((l for l in lv if l["from"] > e), None)
            out.append({"business": h, "points": s.balance(person, h, now), "own_points": W.balance(x["lots"], day), "running_out": W.expiring(x["lots"], day), "level": lv[W.level_now(x, lv, day)]["name"] if W.level_now(x, lv, day) >= 0 else None, "out": (x.get("out") or {}).get("kind"), "looked": sorted({q["day"] for q in x.get("looks", [])}, reverse=True), "places": p.get("places", []),
                        "to_next": nxt and nxt["from"] - e, "stamps": [{"id": c["id"], "have": x["stamps"].get(c["id"], 0), "need": c["need"], "reward": c["reward"]} for c in p.get("stamps", [])],
                        "vouchers": [{k: v[k] for k in ("id", "what", "until", "kind", "off", "bp", "most", "basket", "how") if k in v} for v in s.vouchers.values() if v["member"] == i and not v["used"] and v["until"] >= day],
                        "word": p.get("word"), "terms": p.get("terms"), "none": p.get("none", []), "paused": h in s.paused, "start": p.get("start"), "log": list(reversed(x.get("log", []))), "reached": list(x.get("reached", [])),
                        "club_until": x["club"] and x["club"]["until"], "family": len(s._pool(x)) if x["family"] else 0})
        return out

    def figures(s, m):
        """For the owner: totals only, and nothing about fewer than five members."""
        xs = [x for x in s.members.values() if x["m"] == s.home(m)]
        return {"members": len(xs) if len(xs) >= 5 else None, "please_check": [dict(c) for c in s.checks if c["m"] == m and c["state"] == "please_check"]}
