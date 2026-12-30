"""LynkRewards for whoever runs it (rules in catalog/rewards.v1.json run): one member's page with every look written down, a level given by
hand, somebody left out, two memberships of one person joined, points from an older programme, shops that share one programme, the months,
the branches and what members spend beside others. It works on services/rewards.py and services/reward_offers.py and keeps no second balance."""
from core import reward_stand as C
from core import rewards as W
from core.secrethash import lookup_digest
from services.rewards import _day, _now

LEADS, Q = ("owner", "manager"), W.R["run"]


def card_of(text): return "".join(ch for ch in str(text).upper() if ch.isalnum())


class RewardRun:
    def __init__(s, platform):
        s.w, s.o = platform.rewards, platform.reward_offers
        s.two, s.old, s.quiet, s.wants = {}, {}, {}, {}      # member -> (who stays, who said yes); (shop, card digest) -> points; shop -> messages switched off; programme's shop -> shops that asked

    def _lead(s, role):
        if role not in LEADS: raise PermissionError("only the owner or a manager")
    def _x(s, m, member):
        x = s.w.members.get(member)
        if x is None or x["m"] != s.w.home(m): raise KeyError("not a member here")
        return x

    # ---- one member's page
    def look(s, m, role, staff, member, now=None):
        """Everything about one member's programme, for the owner or a manager. The look is written down first."""
        s._lead(role); x, day = s._x(m, member), _day(_now(now)); x.setdefault("looks", []).append({"by": staff, "day": day}); del x["looks"][:-Q["looks_most"]]; lv = s.w.programmes[x["m"]].get("levels", [])
        return {"points": W.balance(x["lots"], day), "level": W.level_now(x, lv, day), "log": list(reversed(x.get("log", []))), "looks": list(x["looks"]), "hand": x.get("hand"), "out": x.get("out"),
                "vouchers": [v["what"] for v in s.w.vouchers.values() if v["member"] == member and not v["used"] and v["until"] >= day]}

    def hand(s, m, role, staff, member, level, until, why, now=None):
        """A higher level until a day, with its reason. It brings no present, and the level somebody earned is never taken away."""
        s._lead(role); x, day = s._x(m, member), _day(_now(now)); lv = s.w.programmes[x["m"]].get("levels", [])
        if x["person"] == staff: raise PermissionError("nobody gives themselves a level")
        if level is None: x.pop("hand", None); return
        if not isinstance(level, int) or not 0 <= level < len(lv): raise ValueError("level")
        if not W.day_ok(until) or not day <= until <= W.add_days(day, Q["hand_days"]): raise ValueError("days")
        if not why or len(why) > Q["reason_most"]: raise ValueError("reason")
        x["hand"] = {"level": level, "until": until, "why": why, "by": staff}

    def leave_out(s, m, role, member, kind, now=None):
        """From now on this member earns nothing here. They are told with the reason; the points they have stay and can be used."""
        s._lead(role); x = s._x(m, member)
        if kind is None: x.pop("out", None); return
        if kind not in Q["out"]: raise ValueError("reason")
        x["out"] = {"kind": kind, "day": _day(_now(now))}

    # ---- two memberships of one person
    def ask_two(s, m, role, keep, gone):
        s._lead(role); s._x(m, keep), s._x(m, gone)
        if keep == gone: raise ValueError("to")
        s.two[gone] = (keep, set())
    def asked_two(s, member): return next(((k, g) for g, (k, _yes) in s.two.items() if member in (k, g)), None)
    def say_two(s, person, m, yes, now=None):
        """Each of the two says it for themselves; with both, everything goes to the one that stays."""
        x = s.w._of(person, m); q = s.asked_two(x["id"])
        if q is None: raise ValueError("state")
        if yes is not True: del s.two[q[1]]; return False
        s.two[q[1]][1].add(x["id"])
        if len(s.two[q[1]][1]) < 2: return False
        del s.two[q[1]]; s._merge(q[0], q[1], _day(_now(now))); return True

    def _merge(s, keep, gone, day):
        R, O = s.w, s.o; a, b = R.members[keep], R.members[gone]; h = a["m"]; R.leave_family(b["person"], h, _gone=gone); R.asks.pop(gone, None)
        a["lots"], a["stamps"], a["debt"], full = C.join_card(a, b, R.programmes[h], day)
        a["log"] = sorted([*a.get("log", []), *b.get("log", [])], key=lambda l: l["day"])[-W.R["log"]["most"]:]; a["reached"] = [*a.get("reached", []), *b.get("reached", [])]; a["looks"] = [*a.get("looks", []), *b.get("looks", [])][-Q["looks_most"]:]
        a["since"] = min(a["since"], b["since"]); a["birthday"] = a["birthday"] or b["birthday"]; a["hello"] = bool(a.get("hello") or b.get("hello"))
        a["level_gifts"] = {i: max(a.get("level_gifts", {}).get(i, ""), b.get("level_gifts", {}).get(i, "")) for i in {*a.get("level_gifts", {}), *b.get("level_gifts", {})}}
        a["stamped"] = {k: max(a["stamped"].get(k, 0), b["stamped"].get(k, 0)) for k in {*a["stamped"], *b["stamped"]}}
        if b["level"] > a["level"]: a["level"], a["level_until"] = b["level"], b["level_until"]
        if b["club"] and (not a["club"] or b["club"]["until"] > a["club"]["until"]): a["club"] = b["club"]
        for k in ("hand", "out"):
            if b.get(k) and not a.get(k): a[k] = b[k]
        for v in (*R.vouchers.values(), *R.sales.values(), *R.checks, *R.pays.values(), *O.sales, *O.care_log):
            if v.get("member") == gone: v["member"] = keep
        for (who, k), n in [q for q in O.used.items() if q[0][0] == gone]: O.used[(keep, k)] = O.used.get((keep, k), 0) + n; del O.used[(who, k)]
        for (who, k), d in [q for q in O.won.items() if q[0][0] == gone]: O.won.setdefault((keep, k), d); del O.won[(who, k)]
        for in_ in O.joined.values():
            if gone in in_: in_.discard(gone); in_.add(keep)
        for q in O.stock.values():
            if gone in q["had"]: q["had"][keep] = q["had"].get(keep, 0) + q["had"].pop(gone)
        O.friends.pop(gone, None)
        for f in O.friends.values():
            if f["by"] == gone: f["by"] = keep
        for what in full: R._voucher(a, what, "stamps", W.add_days(day, W.R["stamps"]["reward_days"]))
        del R.by[(h, b["person"])]; del R.members[gone]; s.two = {g: q for g, q in s.two.items() if gone not in (g, q[0])}

    # ---- points from an older programme
    def bring_old(s, m, role, rows):
        """A list of old cards and their points. It makes nobody a member and holds no names; a bad line refuses the whole list."""
        s._lead(role); h = s.w.home(m); had = {k: n for k, n in s.old.items() if k[0] == h}; new = {}
        for r in rows:
            c = card_of(r.get("card", "")); k = (h, lookup_digest(f"{h}|{c}"))
            if not c or k in new or k in had: raise ValueError("card")
            if not W.whole(r.get("points")) or not 0 < r["points"] <= Q["old_points_most"]: raise ValueError("points")
            new[k] = r["points"]
        if not new or len(new) + len(had) > Q["old_most"]: raise ValueError("most")
        s.old.update(new); return len(new)
    def take_old(s, m, staff, member, card, now=None):
        """The old card is handed in at the till: its points come once, count towards no level, and never go to the person serving."""
        x, t = s._x(m, member), _now(now); k = (x["m"], lookup_digest(f"{x['m']}|{card_of(card)}"))
        if x["person"] == staff: raise PermissionError("nobody serves themselves")
        if k not in s.old: raise ValueError("card")
        return s.w._lot(x, 0, s.old.pop(k), _day(t), "old")
    def old_waiting(s, m): v = [n for k, n in s.old.items() if k[0] == s.w.home(m)]; return {"cards": len(v), "points": sum(v)}

    # ---- shops that share one programme, and messages
    def ask_share(s, m, role, with_shop):
        s._lead(role)
        if with_shop == m or with_shop not in s.w.programmes: raise ValueError("shop")
        s.wants.setdefault(with_shop, set()).add(m)
    def answer_share(s, m, role, shop, yes):
        s._lead(role)
        if shop not in s.wants.get(m, ()): raise ValueError("state")
        s.wants[m].discard(shop)
        if yes is True: s.w.share(shop, m, True, True)
        return yes is True
    def stop_share(s, m, role, shop):
        """Either of the two ends it. Members and points stay with the shop whose programme it is."""
        s._lead(role)
        if s.w.shared.get(shop) is None or m not in (shop, s.w.shared[shop]): raise ValueError("state")
        del s.w.shared[shop]
    def set_messages(s, m, role, off):
        s._lead(role)
        if any(k not in Q["messages"] for k in off): raise ValueError("kind")
        s.quiet[m] = set(off)
    def may_tell(s, m, kind): return kind not in s.quiet.get(m, ())

    # ---- figures
    def _sales(s, m): h = s.w.home(m); return [v for v in s.o.sales if v["home"] == h and v["member"] in s.w.members]
    def months(s, m, role, now=None):
        """Month by month, newest first. A month in which fewer than five members came shows only that."""
        s._lead(role); h, day = s.w.home(m), _day(_now(now)); xs = [x for x in s.w.members.values() if x["m"] == h]; rows, out = s._sales(m), []
        for i in range(Q["months"]):
            y, mo = divmod(int(day[:4]) * 12 + int(day[5:7]) - 1 - i, 12); k = f"{y:04d}-{mo + 1:02d}"; here = [v for v in rows if v["day"][:7] == k]; came = {v["member"] for v in here}
            log = [l for x in xs for l in x.get("log", []) if l["day"][:7] == k]; joined = sum(1 for x in xs if x["since"][:7] == k)
            if not here and not log and not joined: continue
            if len(came) < Q["smallest_group"]: out.append({"month": k, "few": True}); continue
            top = {}
            for l in log:
                if l["what"] == "reward" and l["name"]: top[l["name"]] = top.get(l["name"], 0) + 1
            out.append({"month": k, "few": False, "joined": joined, "came": len(came), "again": sum(1 for q in came if any(v["member"] == q and v["day"][:7] < k for v in rows)), "given": sum(l["n"] for l in log if l["n"] > 0 and l["what"] != "gift"),
                        "used": -sum(l["n"] for l in log if l["what"] in ("reward", "cause")), "top": sorted(top.items(), key=lambda q: (-q[1], q[0]))[:3]})
        return out
    def branches(s, m, role, first, last):
        s._lead(role); out = {}
        for v in s._sales(m):
            if first <= v["day"] <= last: q = out.setdefault(v["place"], {"members": set(), "sales": 0, "total": 0}); q["members"].add(v["member"]); q["sales"] += 1; q["total"] += v["total"] - v["back"]
        return [{"place": k, "few": True} if len(q["members"]) < Q["smallest_group"] else {"place": k, "few": False, "members": len(q["members"]), "sales": q["sales"], "total": q["total"]} for k, q in sorted(out.items())]
    def beside(s, m, role, first, last, all_sales, all_total):
        """The average purchase of members beside everybody else's, from the till's own totals for the same days. A view, never proof."""
        s._lead(role); v = [q for q in s._sales(m) if first <= q["day"] <= last and q["total"] > q["back"]]; n, t = len(v), sum(q["total"] - q["back"] for q in v)
        if not W.whole(all_sales) or not W.whole(all_total) or all_sales < n or all_total < t: raise ValueError("number")
        if n < Q["smallest_group"] or all_sales - n < Q["smallest_group"]: return None
        return {"members": t // n, "others": (all_total - t) // (all_sales - n)}
