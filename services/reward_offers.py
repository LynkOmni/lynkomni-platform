"""LynkRewards for the shop that wants more (section 14; core/reward_offers.py, catalog/rewards.v1.json): it follows the same sales, members
and points as services/rewards.py and never keeps a second balance. No event carries a name or a contact."""
import secrets, uuid

from core import reward_offers as O
from core import rewards as W
from core.secrethash import lookup_digest
from merchant.automations import _tz
from services.rewards import _day, _now

LEADS = ("owner", "manager")
DAY = 86400


def _hour(t, zone="UTC"):
    """The shop's own clock: quiet hours are its hours, not the cloud's."""
    from datetime import datetime
    from zoneinfo import ZoneInfo
    return datetime.fromtimestamp(t, ZoneInfo(zone)).hour


class RewardOffers:
    def __init__(s, platform):
        s.p, s.w = platform, platform.rewards
        s.offers, s.challenges, s.referral, s.actions, s.causes, s.worths, s.drafts = {}, {}, {}, {}, {}, {}, {}
        s.sales, s.given, s.used, s.joined, s.won, s.did, s.codes, s.friends, s.open, s.claims, s.care_log, s.waiting, s.nudged, s.gave = [], {}, {}, {}, {}, set(), {}, {}, {}, {}, [], {}, {}, {}
        s.spent, s.stock = {}, {}

    def _lead(s, role):
        if role not in LEADS: raise PermissionError("only the owner or a manager")

    def _zone(s, m):
        b = getattr(s.p, "business", None); return _tz(b, m) if b else "UTC"
    def _member(s, person, m): return s.w._of(person, m)
    def _points(s, x, n, day, source): return s.w._lot(x, 0, n, day, source)          # never counts towards a level: only buying does

    # ---- bonus offers
    def set_offer(s, m, role, offer):
        s._lead(role); bad = O.offer_problem(offer); mine = s.offers.setdefault(m, {})
        if bad: raise ValueError(bad)
        if offer["id"] not in mine and len(mine) >= W.R["offers"]["most"]: raise ValueError("most")
        if s.given.get((m, offer["id"])): raise ValueError("an offer that gave points is ended, not changed")
        mine[offer["id"]] = dict(offer)
    def end_offer(s, m, role, offer): s._lead(role); s.offers[m][offer]["ended"] = True

    def sale(s, m, sale, person, total, items=None, place=None, now=None, served_by=None, parts=None):
        """The till's sale: the programme's own points first, then the one best offer. The same sale never gives twice."""
        had = next((x for x in s.sales if x["m"] == m and x["id"] == sale), None)
        if had: return had["gave"]
        t = _now(now); day, h = _day(t), s.w.home(m); x = s._member(person, m); first = not any(v["member"] == x["id"] for v in s.w.sales.values())
        gave = dict(s.w.sale(m, sale, person, total, served_by=served_by, now=t, items=items, parts=parts, place=place)); base = s.w.sales[(m, sale)]["base"]
        row = {"m": m, "home": h, "id": sale, "member": x["id"], "day": day, "hour": _hour(t, s._zone(m)), "total": total, "items": dict(items or {}), "place": place or m, "back": 0, "offer": None, "extra": 0}
        mine = {k[1]: v for k, v in s.used.items() if k[0] == x["id"]}; pots = {k[1]: v for k, v in s.given.items() if k[0] == h}
        row["parts"] = dict(parts or {}); best = None if not s.w.gives(x, day, place) else O.best_offer(list(s.offers.get(h, {}).values()), row, x["id"], W.level_now(x, s.w.programmes[h].get("levels", []), day), base, mine, pots, first)
        if best:
            o, n = best; s.used[(x["id"], o["id"])] = mine.get(o["id"], 0) + 1; s.given[(h, o["id"])] = pots.get(o["id"], 0) + (n or 1); row["offer"], row["extra"] = o["id"], n
            if n: s._points(x, n, day, f"offer:{sale}"); gave["points"] += n
            else: gave["vouchers"] = [*gave["vouchers"], s.w._voucher(x, o["reward"], "offer", W.add_days(day, W.R["rewards"]["voucher_days"]))]
            gave["offer"] = o["name"]
        row["gave"] = gave; s.sales.append(row)
        if s.w.gives(x, day, place): s._challenges(x, day)
        s._first_buy(x, row); return gave

    def refund(s, m, sale, amount, now=None):
        """The offer's points go back in the same share as the sale's own; the pot gets them back too."""
        row = next((x for x in s.sales if x["m"] == m and x["id"] == sale), None); due = s.w.refund(m, sale, amount, now)
        if row is None: return due
        row["back"] = min(row["total"], row["back"] + amount); back = row["extra"] * row["back"] // row["total"] - row.get("taken", 0); row["taken"] = row.get("taken", 0) + back
        x, day = s.w.members.get(row["member"]), _day(_now(now))
        if back: s.given[(row["home"], row["offer"])] -= back
        if x is None: return due                                                              # they left: nothing of theirs is kept
        if back: s._take_back(x, back, day)
        for cid, c in s.challenges.get(x["m"], {}).items():                                   # a challenge won with goods that came back is not won
            if c["kind"] == "weeks": continue
            at = row["day"] if c.get("monthly") else day; have = O.progress(c, s._net(x), min(day, O.window(c, at)[1]))
            for i, st in enumerate(O.steps_of(c)):
                k = (x["id"], O.step_key(c, i, at))
                if k not in s.won or have >= st["need"]: continue
                del s.won[k]; s.w._unreach(x, k[1]); v = next((v for v in s.w.vouchers.values() if v["member"] == x["id"] and v["source"] == "challenge" and v["what"] == st.get("reward")), None)
                if st.get("points"): s._take_back(x, st["points"], day); back += st["points"]
                elif v and not v["used"]: del s.w.vouchers[v["id"]]
                elif v: s.w._check(m, x, "used_then_refunded", sale)
        f = s.friends.get(x["id"])                                                             # a friend's present goes with the purchase it came with
        if f and f.get("present") and f["sale"] == (m, sale) and row["total"] - row["back"] < max(1, s.referral[f["m"]]["least"]):
            v = s.w.vouchers.get(f.pop("present"))
            if v and not v["used"] and v["member"] == x["id"]: del s.w.vouchers[v["id"]]
        return due + back
    def _take_back(s, x, n, day):
        have = min(n, W.balance(x["lots"], day))
        if have: W.take(x["lots"], have, day)
        x["debt"] += n - have; s.w._log(x, -n, "refund", day)

    # ---- challenges and streaks
    def set_challenge(s, m, role, c):
        s._lead(role); bad = O.challenge_problem(c); mine = s.challenges.setdefault(m, {})
        if bad: raise ValueError(bad)
        if any(k[1] == c["id"] for k in s.joined if k[0] == m): raise ValueError("a member already joined it")
        if len(mine) >= W.R["challenges"]["most"]: raise ValueError("most")
        mine[c["id"]] = dict(c)
    def join_challenge(s, person, m, cid, now=None):
        x, h, day = s._member(person, m), s.w.home(m), _day(_now(now)); c = s.challenges[h][cid]
        if day > c["to"]: raise ValueError("over")
        s.joined.setdefault((h, cid), set()).add(x["id"]); s._challenges(x, day); return s.standing(person, m, now)
    def _net(s, x): return [{**r, "total": r["total"] - r["back"]} for r in s.sales if r["member"] == x["id"] and r["back"] < r["total"]]
    def _challenges(s, x, day):
        for cid, c in s.challenges.get(x["m"], {}).items():
            if x["id"] not in s.joined.get((x["m"], cid), ()) or not c["from"] <= day: continue
            have = O.progress(c, s._net(x), day)
            for i, st in enumerate(O.steps_of(c)):
                k = (x["id"], O.step_key(c, i, day))
                if k in s.won or have < st["need"]: continue
                s.won[k] = day; s.w._reach(x, "challenge", c["name"], day, k[1], st["need"])
                if st.get("points"): s._points(x, st["points"], day, f"challenge:{cid}")
                else: s.w._voucher(x, st["reward"], "challenge", W.add_days(day, W.R["rewards"]["voucher_days"]))
    def standing(s, person, m, now=None):
        x, day = s._member(person, m), _day(_now(now)); return [{"id": k, "name": c["name"], "have": min(c["need"], O.progress(c, s._net(x), day)), "need": c["need"], "to": c["to"], "won": (x["id"], O.step_key(c, len(c.get("steps", [])), day)) in s.won, "steps": [{**st, "won": (x["id"], O.step_key(c, i, day)) in s.won} for i, st in enumerate(c.get("steps", []))], "in": x["id"] in s.joined.get((x["m"], k), ())} for k, c in s.challenges.get(x["m"], {}).items() if day <= c["to"]]

    # ---- bringing a friend
    def set_referral(s, m, role, mine, friend, least=0, present=None):
        """The friend gets points once their purchase was kept, or a present with that purchase; never both."""
        s._lead(role)
        if not all(W.whole(n) for n in (mine, friend, least)) or not (mine or friend or present) or (friend and present): raise ValueError("points")
        s.referral[m] = {"mine": mine, "friend": friend, "least": least, "present": present}
    def invite(s, person, m, now=None):
        x, t = s._member(person, m), _now(now)
        if x["m"] not in s.referral: raise ValueError("no referral here")
        code = "".join(secrets.choice("23456789ABCDEFGHJKMNPQRSTVWXYZ") for _ in range(8)); s.codes[lookup_digest(code)] = {"by": x["id"], "m": x["m"], "until": t + W.R["referral"]["code_days"] * DAY}; return code
    def brought(s, person, m, code, yes, now=None):
        """The friend joins with their own yes. A code for themselves, for a member or for somebody brought before is refused."""
        t, h = _now(now), s.w.home(m); c = s.codes.get(lookup_digest("".join(ch for ch in str(code).upper() if ch.isalnum())))
        if c is None or c["m"] != h or t >= c["until"]: raise ValueError("code")
        if (h, person) in s.w.by or (h, person) in s.gave: raise ValueError("member_already")
        i = s.w.join(person, m, yes, now=t); s.friends[i] = {"by": c["by"], "m": h, "since": t, "sale": None, "state": "joined"}; s.gave[(h, person)] = True; return i
    def _first_buy(s, x, row):
        f = s.friends.get(x["id"])
        if f and f["sale"] is None and row["total"] >= s.referral[f["m"]]["least"]: 
            f["sale"], f["day"], f["state"] = (row["m"], row["id"]), row["day"], "waiting"; p = s.referral[f["m"]].get("present")
            if p: f["present"] = s.w._voucher(x, p, "friend", W.add_days(row["day"], W.R["rewards"]["voucher_days"]))
    def referrals_due(s, m, now=None):
        """Once a day: both get their points when the friend's purchase is past its days and was kept."""
        day, out, q = _day(_now(now)), [], W.R["referral"]
        for i, f in s.friends.items():
            if f["m"] != m or f["state"] != "waiting" or day < W.add_days(f["day"], q["wait_days"]): continue
            row = next(r for r in s.sales if (r["m"], r["id"]) == f["sale"]); r = s.referral[m]; a, b = s.w.members.get(f["by"]), s.w.members.get(i)
            if row["total"] - row["back"] < max(1, r["least"]) or a is None or b is None: f["state"], f["sale"] = "joined", None; continue
            month = day[:7]
            if sum(1 for g in s.friends.values() if g["by"] == f["by"] and g.get("paid", "")[:7] == month) >= q["most_a_month"]: f["state"] = "please_check"; s.w._check(m, a, "many_friends", row["id"]); continue
            f["state"], f["paid"] = "given", day
            if r["mine"]: s._points(a, r["mine"], day, "referral")
            if r["friend"]: s._points(b, r["friend"], day, "referral")
            out.append({"by": a["id"], "friend": b["id"]})
        return out

    # ---- points for something other than buying, a forgotten purchase, and causes
    def set_actions(s, m, role, points):
        s._lead(role)
        if any(k not in W.R["actions"]["kinds"] or not W.whole(n) or not n for k, n in points.items()): raise ValueError("points")
        s.actions[m] = dict(points)
    def happened(s, m, person, kind, ref, source, now=None):
        """Called by the service that owns the review, survey, visit, profile or event; never from what a person says they did."""
        day, h = _day(_now(now)), s.w.home(m); n = s.actions.get(h, {}).get(kind)
        if source not in ("market", "survey", "booking", "attend", "vote", "account") or not n or (h, person) not in s.w.by: return 0
        x = s._member(person, m); k = (x["id"], kind, ref)
        if k in s.did or sum(1 for d in s.did if d[0] == x["id"] and d[-1] == day) >= W.R["actions"]["most_a_day"]: return 0
        s.did.add(k); s.did.add((x["id"], "day", ref, day)); s._points(x, n, day, f"{kind}:{ref}"); return n
    def receipt(s, m, sale, code, total, now=None, items=None): s.open[(s.w.home(m), lookup_digest(code))] = {"m": m, "sale": sale, "total": total, "t": _now(now), "items": items, "used": False}
    def claim(s, person, m, code, now=None):
        x, t, q = s._member(person, m), _now(now), W.R["claim"]; r = s.open.get((x["m"], lookup_digest(code))); month = (x["id"], _day(t)[:7])
        if s.claims.get(month, 0) >= q["most_a_month"]: raise PermissionError("enough claims for this month")
        if r is None or r["used"] or (r["m"], r["sale"]) in s.w.sales: raise ValueError("code")
        if t >= r["t"] + q["days"] * DAY: raise ValueError("over")
        r["used"] = True; s.claims[month] = s.claims.get(month, 0) + 1; return s.sale(r["m"], r["sale"], person, r["total"], items=r["items"], now=r["t"])
    def set_cause(s, m, role, cause, name, per_100):
        s._lead(role); mine = s.causes.setdefault(m, {})
        if not name or not W.whole(per_100) or not per_100 or (cause not in mine and len(mine) >= W.R["causes"]["most"]): raise ValueError("cause")
        mine[cause] = {"name": name, "per_100": per_100, "points": mine.get(cause, {}).get("points", 0), "paid": mine.get(cause, {}).get("paid", 0)}
    def give_to_cause(s, person, m, cause, n, now=None):
        x = s._member(person, m); c = s.causes[x["m"]][cause]
        if W.take(x["lots"], n, _day(_now(now))) is None: raise ValueError("not enough points")
        s.w._log(x, -n, "cause", _day(_now(now)), c["name"])
        c["points"] += n; s._used(x["m"], n); return O.worth(c["points"], c["per_100"]) - c["paid"]                       # what the shop now owes the cause

    # ---- rewards with a stock, for a level
    def set_stock(s, m, role, reward, left=None, level=None, each=None): s._lead(role); s.stock[(m, reward)] = {"left": left, "level": level, "each": each, "had": {}}
    def _used(s, h, n): s.spent[h] = s.spent.get(h, 0) + n
    def redeem(s, person, m, reward, now=None):
        x = s._member(person, m); q = s.stock.get((x["m"], reward))
        if q:
            if q["left"] is not None and q["left"] <= 0: raise ValueError("none_left")
            if q["level"] is not None and W.level_now(x, s.w.programmes[x["m"]].get("levels", []), _day(_now(now))) < q["level"]: raise PermissionError("level")
            if q["each"] is not None and q["had"].get(x["id"], 0) >= q["each"]: raise PermissionError("each")
        v = s.w.redeem(person, m, reward, now); s._used(x["m"], next(r["cost"] for r in s.w.programmes[x["m"]]["rewards"] if r["id"] == reward))
        if q: q["left"] = None if q["left"] is None else q["left"] - 1; q["had"][x["id"]] = q["had"].get(x["id"], 0) + 1
        return v

    # ---- staff who put something right
    def care(s, m, staff, role, member, n, reason, now=None):
        x, q = s.w.members[member], W.R["care"]
        if role not in (*LEADS, "cashier", "support"): raise PermissionError("role")
        if x["m"] != s.w.home(m) or not isinstance(n, int) or isinstance(n, bool) or not n or reason not in q["reasons"]: raise ValueError("care")
        if x["person"] == staff: raise PermissionError("nobody changes their own membership")
        i = str(uuid.uuid4()); row = {"id": i, "m": x["m"], "member": member, "points": n, "reason": reason, "by": staff, "second": None, "day": _day(_now(now)), "state": "waiting"}; s.care_log.append(row)
        if abs(n) <= q["alone"]: s._care(row, now)
        return dict(row)
    def care_yes(s, m, cid, staff, role, now=None):
        s._lead(role); row = next(r for r in s.care_log if r["id"] == cid)
        if row["state"] != "waiting": return dict(row)
        if staff == row["by"] or s.w.members[row["member"]]["person"] == staff: raise PermissionError("a second person who did not ask")
        row["second"] = staff; s._care(row, now); return dict(row)
    def _care(s, row, now):
        x, day = s.w.members[row["member"]], _day(_now(now)); n = row["points"]
        if n > 0: s._points(x, n, day, f"care:{row['id']}")
        else:
            have = min(-n, W.balance(x["lots"], day))
            if have: W.take(x["lots"], have, day)
            s.w._log(x, -have, "care", day); row["points"] = -have                                                             # never below nothing, and never a debt made by staff
        row["state"] = "done"

    # ---- what it costs and whether it works
    def set_worth(s, m, role, per_100): s._lead(role); assert W.whole(per_100) and per_100; s.worths[m] = per_100
    def liability(s, m, now=None):
        day = _day(_now(now)); xs = [x for x in s.w.members.values() if x["m"] == m]; left = sum(W.balance(x["lots"], day) for x in xs); gone = sum(l["left"] for x in xs for l in x["lots"] if l["until"] is not None and l["until"] < day)
        return O.liability(left, s.spent.get(m, 0), gone, s.worths[m])
    def draft(s, m, role, by, now=None):
        """For LynkAcc: the change since the last draft, from sales to what is owed in points. A second person posts it."""
        s._lead(role); d = s.liability(m, now); more = d["expected"] - s.drafts.get(m, 0)
        if not more: return None
        lines = [["4000", more, 0], ["2520", 0, more]] if more > 0 else [["2520", -more, 0], ["4000", 0, -more]]
        j = s.p.books.prepare_journal(m, "manual", lines, by); s.drafts[m] = d["expected"]; return {"journal": j, "change": more, "owed": d["expected"]}
    def trial(s, m, role, programme, days=90, now=None):
        s._lead(role); bad = W.programme_problem(programme)
        if bad: raise ValueError(bad)
        if not 1 <= days <= W.R["trial"]["most_days"]: raise ValueError("days")
        since = W.add_days(_day(_now(now)), -days); return O.trial(s.w.programmes[m], programme, [r for r in s.sales if r["home"] == m and r["day"] > since], s.worths[m])
    def proof(s, m, role, offer):
        s._lead(role); o = s.offers[m][offer]; spent = {x["id"]: 0 for x in s.w.members.values() if x["m"] == m and x["since"] <= o["from"]}
        for r in s.sales:
            if r["home"] == m and o["from"] <= r["day"] <= o["to"] and r["member"] in spent: spent[r["member"]] += r["total"] - r["back"]
        return O.proof(o, spent)

    def close_by(s, m, now=None):
        """Members really close to a level, a reward or the end of a challenge, each at most once in thirty days."""
        t, out, q = _now(now), [], W.R["nudges"]; day, p = _day(t), s.w.programmes[m]
        for x in s.w.members.values():
            if x["m"] != m or t < s.nudged.get(x["id"], 0): continue
            e, have, best = W.earned_in(x["lots"], day), W.balance(x["lots"], day), None
            up = next((l for l in p.get("levels", []) if l["from"] > e), None)
            if up and e * W.FULL >= up["from"] * q["near_bp"]: best = {"what": "level", "name": up["name"], "left": up["from"] - e}
            for r in sorted(p.get("rewards", []), key=lambda r: r["cost"]):
                if best is None and r["cost"] > have and have * W.FULL >= r["cost"] * q["near_bp"]: best = {"what": "reward", "name": r["name"], "left": r["cost"] - have}
            for c in s.standing(x["person"], m, t):
                if best is None and c["in"] and not c["won"] and c["have"] < c["need"] and c["have"] * W.FULL >= c["need"] * q["near_bp"]: best = {"what": "challenge", "name": c["name"], "left": c["need"] - c["have"]}
            if best: s.nudged[x["id"]] = t + q["again_days"] * DAY; out.append({"member": x["id"], **best})
        return out
