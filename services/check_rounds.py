"""LynkCheck's rounds that confirm everyone on a list, in the cloud (CHECK UPDATE, blueprint 117.18 rows 71 to 73, 97 and 99; section 9), on
core/checkrounds.py and catalog/checks.v1.json confirm.

- LynkOmni never gets the list: a person is a number, and only the organisation knows who it is. A phone number is kept as 8 bytes that say nothing.
- Nothing is ever stopped by itself. Whoever did not answer, and whatever looks unusual, goes to a person who did not confirm it themselves.
- An agent or a trusted person over their limit is never refused at the counter: the person is held for a look and served.
- Vouching is offered only where a lawyer reviewed the country's rule, and names who vouched.
- The records stay where the organisation chose; an inspector only reads, for a time, and every look is written down, refused ones too.

SANDBOX: `stores` is where LynkOmni can keep records today; the real list comes with the hosting contract of each country (ledger later item)."""
import hashlib
import secrets
import time
import uuid
from array import array

from core import checkrounds as Q
from core import enterprise as E
from core.regions import country as pack_of

R, S = Q.R, Q.STATES
DAY = 86400


def _now(n): return int(time.time() if n is None else n)
def _sha(x): return hashlib.sha256(x.encode()).hexdigest()


class CheckRounds:
    def __init__(s, platform):
        s.p, s.rounds, s.agents, s.vouchers, s.inspectors, s.looks = platform, {}, {}, {}, {}, []
        s.stores = {f"region:{x}" for x in E.ENT["data_region"]["regions"]}

    def _signal(s, m, type_, payload, t): s.p.cloud.write(m, type_, payload, now=t)
    @staticmethod
    def _role(role, what):
        if role not in R["roles"][what]: raise PermissionError(f"not for this role: {what}")

    def _round(s, m, r):
        x = s.rounds.get(r)
        if not x or x["merchant"] != m: raise ValueError("unknown round")
        return x

    # ---- the round
    def keep_in(s, country, choice):
        """Where the records stay: the country's own rule wins over the choice; "country" means inside the country itself."""
        try: pack = pack_of(country)
        except KeyError: pack = None
        forced = E.data_region(None, pack); place = f"country:{country}" if "country" in (choice, forced) else f"region:{forced or choice}"
        if place not in s.stores: raise PermissionError("no_store_there")
        return place

    def start(s, m, role, by, name, country, people, areas, ways, open_days, keep, share_bp=R["in_person_share_bp"]["start"], now=None):
        """A round is ready. Its letters are made once, in blocks, by letters()."""
        s._role(role, "run"); t = _now(now)
        if not s.p.billing.entitlement(m, "lynkcheck")[R["plan"]]: raise PermissionError("a higher plan has rounds for large organisations")
        why = Q.round_problem({"people": people, "areas": areas, "ways": ways, "open_days": open_days, "share_bp": share_bp})
        if why or not str(name).strip(): raise ValueError(why or "name")
        if "vouched" in ways and not (s.p.check_cases.rules.get((country, "vouched")) or {}).get("allowed"): raise PermissionError("law_not_reviewed")
        place = s.keep_in(country, keep); r = uuid.uuid4().hex
        s.rounds[r] = {"merchant": m, "name": str(name).strip(), "country": country, "by": by, "people": people, "areas": Q.Areas(areas), "ways": list(ways), "share": share_bp, "kept": place, "key": secrets.token_bytes(32), "state": bytearray(people), "day": array("H", bytes(2 * people)),
                       "who": array("I", bytes(4 * people)), "lines": None, "opened": t, "closes": t + open_days * DAY, "closed": False, "names": [None], "vouched": {}, "why": {}, "wrong": {}, "told": set(), "decided": {}}
        s._signal(m, "ConfirmRoundOpened", {"round": r, "people": people, "closes_day": s.rounds[r]["closes"] // DAY, "kept": place}, t); return r

    def lines(s, m, role, r, phones):
        """The phones on record, in the order of the numbers ("" for none). Only marks are kept."""
        s._role(role, "run"); x = s._round(m, r); a = array("Q", (Q.line_mark(x["key"], p) if p else 0 for p in phones))
        if len(a) != x["people"]: raise ValueError("one line for each person")
        x["lines"] = a

    def letters(s, m, role, r, first, last):
        """Number and code for the letters of a block, for the organisation's own printer."""
        s._role(role, "run"); x = s._round(m, r)
        if not 1 <= first <= last <= x["people"]: raise ValueError("numbers")
        return [(n, Q.code(x["key"], n)) for n in range(first, last + 1)]

    def _who(s, x, label):
        if label not in x["names"]: x["names"].append(label)
        return x["names"].index(label)

    def _set(s, x, n, state, who, t): i = n - 1; x["state"][i], x["day"][i], x["who"][i] = S[state], max(0, t - x["opened"]) // DAY, who

    def _hold(s, x, r, n, why, who, t):
        """A person of the list needs a look; they were served and nothing stopped."""
        s._set(x, n, "please_check", who, t); x["why"][n] = why
        if why not in x["told"]: x["told"].add(why); s._signal(x["merchant"], "ConfirmHeld", {"round": r, "why": why, "count": sum(v == why for v in x["why"].values())}, t)
        return "held"

    @staticmethod
    def _open(x, n, t):
        if x["closed"] or t >= x["closes"]: return "closed"
        return None if 1 <= n <= x["people"] else "code"

    # ---- the ways to confirm
    def by_phone(s, r, line, n, code, now=None):
        """A number menu, a text or a call from the phone on record: confirmed; in_person for those asked to come; code; closed."""
        x, t = s.rounds.get(r), _now(now)
        if not x or "phone" not in x["ways"]: return "closed"
        why = s._open(x, n, t)
        if why == "closed": return why
        mark = Q.line_mark(x["key"], line); k = (mark, t // DAY)
        if x["wrong"].get(k, 0) >= R["wrong_codes_a_day"]: return "code"
        if why or code != Q.code(x["key"], n): x["wrong"][k] = x["wrong"].get(k, 0) + 1; return "code"
        now_ = x["state"][n - 1]
        if now_ in Q.DONE: return "confirmed"
        if now_ != S["waiting"]: return "held"
        if not x["lines"] or x["lines"][n - 1] != mark or Q.in_person(x["key"], n, x["share"]): return "in_person"
        s._set(x, n, "phone", 0, t); return "confirmed"

    def add_agent(s, m, role, by, r, name, kind="agent", day_limit=R["agent"]["day_limit"]["start"]):
        """An agent point or a home visitor of this round, with a limit for each day."""
        s._role(role, "run"); x, lim = s._round(m, r), R["agent"]["day_limit"]
        if kind not in ("agent", "home") or kind not in x["ways"]: raise ValueError("kind")
        if not str(name).strip() or not isinstance(day_limit, int) or not lim["least"] <= day_limit <= lim["most"]: raise ValueError("limit")
        a = uuid.uuid4().hex; s.agents[a] = {"round": r, "name": str(name).strip(), "kind": kind, "limit": day_limit, "on": True, "days": {}, "by": by, "who": s._who(x, a)}; return a

    def in_person(s, agent, n, code, paper, now=None):
        """The person stands in front of the agent or the visitor with the letter and a paper."""
        a, t = s.agents.get(agent), _now(now)
        if not a or not a["on"]: raise PermissionError("not an agent of this round")
        if paper not in R["agent"]["papers"]: raise ValueError("paper")
        x = s.rounds[a["round"]]; why = s._open(x, n, t)
        if why: return why
        if code != Q.code(x["key"], n): return "code"
        now_ = x["state"][n - 1]
        if now_ in (S["agent"], S["home"]) and x["who"][n - 1] != a["who"]: return s._hold(x, a["round"], n, "two_places", a["who"], t)
        if now_ == S["please_check"]: return "held"
        if now_ in Q.DONE: return "confirmed"
        d = t // DAY; a["days"][d] = a["days"].get(d, 0) + 1
        if a["days"][d] > a["limit"]: return s._hold(x, a["round"], n, "over_limit", a["who"], t)
        s._set(x, n, a["kind"], a["who"], t); return "confirmed"

    # ---- trusted people who vouch
    def add_voucher(s, m, role, by, name, kind, person, r, own=None, year_limit=R["vouch"]["year_limit"]["start"], now=None):
        """Asked for by one, trusted after another says yes. `person`: their account, which must hold a passed ID check of its own."""
        s._role(role, "run"); x, t, lim = s._round(m, r), _now(now), R["vouch"]["year_limit"]
        if kind not in R["vouch"]["kinds"] or not str(name).strip(): raise ValueError("kind")
        if not isinstance(year_limit, int) or not lim["least"] <= year_limit <= lim["most"]: raise ValueError("limit")
        if not s.p.check_cases._good(person, "identity", t): raise PermissionError("identity_first")
        v = uuid.uuid4().hex; s.vouchers[v] = {"id": v, "round": r, "name": str(name).strip(), "kind": kind, "person": own, "limit": year_limit, "state": "asked", "by": by, "for": [], "who": s._who(x, v)}; return v

    def trust(s, m, role, by, v):
        s._role(role, "run"); x = s.vouchers[v]; s._round(m, x["round"])
        if by == x["by"]: raise PermissionError("two_people")
        x["state"] = "trusted"

    def vouch(s, v, n, code, knows, now=None):
        """One trusted person says they know person n. The second one confirms it."""
        x_, t = s.vouchers.get(v), _now(now)
        if not x_: raise PermissionError("not_trusted")
        x = s.rounds[x_["round"]]; why = s._open(x, n, t)
        if why: return why
        if code != Q.code(x["key"], n): return "code"
        if knows is not True: raise ValueError("only for someone they know")
        if x["state"][n - 1] == S["please_check"]: return "held"
        if x["state"][n - 1] in Q.DONE: return "confirmed"
        row = x["vouched"].get(n, []); mine = x["vouched"].get(x_["person"], []) if x_["person"] else []
        bad = Q.vouch_problem(row, x_, len(x_["for"]), x_["limit"], n, {s.vouchers[o]["person"] for o in mine} - {None})
        if bad: raise PermissionError(bad)
        x["vouched"][n] = row = row + [v]; x_["for"].append(n)
        if len(row) < R["vouch"]["needed"]: return "one_more"
        s._set(x, n, "vouched", x_["who"], t); return "vouched"

    def stop(s, m, role, who, now=None):
        """An agent or a trusted person is not trusted any more: everyone they confirmed gets a look; nobody loses anything by itself."""
        s._role(role, "run"); t = _now(now); a, v = s.agents.get(who), s.vouchers.get(who)
        if not a and not v: raise ValueError("unknown")
        r = (a or v)["round"]; x = s._round(m, r); held = 0
        if a: a["on"] = False; mine = [i + 1 for i, w in enumerate(x["who"]) if w == a["who"] and x["state"][i] in Q.DONE]
        else: v["state"] = "stopped"; mine = [n for n in v["for"] if x["state"][n - 1] == S["vouched"]]
        for n in mine: s._set(x, n, "please_check", x["who"][n - 1], t); x["why"][n] = "agent_stopped" if a else "voucher_stopped"; held += 1
        if held: s._signal(m, "ConfirmHeld", {"round": r, "why": "agent_stopped" if a else "voucher_stopped", "count": held}, t)
        return held

    # ---- the office
    def held(s, m, role, r, most=100):
        s._role(role, "see"); x = s._round(m, r); return [{"number": n, "why": w} for n, w in sorted(x["why"].items()) if x["state"][n - 1] == S["please_check"]][:most]

    def decide(s, m, role, by, r, n, answer, reason, now=None):
        """A person's answer for one who is held or, after closing, did not answer. Not by whoever confirmed them."""
        s._role(role, "decide"); x, t = s._round(m, r), _now(now)
        if answer not in R["decide"] or not str(reason).strip(): raise ValueError("say why")
        st = x["state"][n - 1]
        if not (st == S["please_check"] or (x["closed"] and st == S["waiting"])): raise ValueError("not_now")
        w = x["names"][x["who"][n - 1]] if x["who"][n - 1] else None
        if w and by == (s.agents.get(w) or s.vouchers.get(w))["name"]: raise PermissionError("not_your_own")
        s._set(x, n, "agent" if answer == "confirmed" else "not_confirmed", 0, t); x["decided"][n] = {"by": by, "answer": answer, "reason": str(reason).strip(), "at": t}; return answer

    def figures(s, m, role, r):
        s._role(role, "see"); x = s._round(m, r); c = Q.counts(x["state"]); return {"people": x["people"], **c, **Q.by_area(x["state"], x["areas"]), "kept": x["kept"], "closes_day": x["closes"] // DAY}

    def count_day(s, m, r, now=None):
        x, t = s._round(m, r), _now(now); c = Q.counts(x["state"]); s._signal(m, "ConfirmRoundCounted", {"round": r, "day": (t - x["opened"]) // DAY, **{k: c[k] for k in ("phone", "agent", "home", "vouched", "please_check", "waiting")}}, t); return c

    def due(s, now=None):
        """Rounds that reached a reminder, each told once: (merchant, round, days left, how many still open). The organisation writes to its own people; LynkOmni has no names."""
        t, out = _now(now), []
        for r, x in s.rounds.items():
            left = (x["closes"] - t) // DAY; hit = [d for d in R["remind_days"] if left <= d < (x["closes"] - x["opened"]) // DAY and d not in x["told"]]
            if x["closed"] or left < 0 or not hit: continue
            x["told"].update(hit); out.append((x["merchant"], r, left, x["state"].count(S["waiting"])))
        return out

    def still_open(s, m, role, r, first=1, most=10_000):
        """The numbers that have not answered, in blocks, so the organisation can write or visit."""
        s._role(role, "see"); x = s._round(m, r); out, i = [], first - 1
        while len(out) < most:
            i = x["state"].find(S["waiting"], i)
            if i < 0: break
            i += 1; out.append(i)
        return out

    def close(s, m, r, now=None):
        """On its day. Nobody is refused: those who did not answer wait for a person."""
        x, t = s._round(m, r), _now(now)
        if x["closed"] or t < x["closes"]: raise ValueError("not_now")
        x["closed"] = True; c = Q.counts(x["state"]); done = sum(c[w] for w in R["ways"]); s._signal(m, "ConfirmRoundClosed", {"round": r, "confirmed": done, "please_check": c["please_check"], "waiting": c["waiting"]}, t)
        return {"confirmed": done, "please_check": c["please_check"], "waiting": c["waiting"]}

    # ---- the inspector
    def give_inspector(s, m, role, by, r, name, days, now=None):
        """A key that only reads and ends by itself. The key is shown once; only its digest is kept."""
        s._role(role, "run"); s._round(m, r); t = _now(now)
        if not str(name).strip() or not isinstance(days, int) or not 1 <= days <= R["inspector"]["most_days"]: raise ValueError("days")
        key = secrets.token_urlsafe(24); s.inspectors[_sha(key)] = {"merchant": m, "round": r, "name": str(name).strip(), "until": t + days * DAY, "by": by, "on": True}
        s._signal(m, "ConfirmInspectorGiven", {"round": r, "until_day": (t + days * DAY) // DAY}, t); return key

    def end_inspector(s, m, role, key):
        s._role(role, "run"); i = s.inspectors[_sha(key)]; s._round(m, i["round"]); i["on"] = False

    def _inspector(s, key, what, t):
        i = s.inspectors.get(_sha(key)); ok = bool(i and i["on"] and t < i["until"])
        if i: s.looks.append({"round": i["round"], "name": i["name"], "what": what, "at": t, "seen": ok})
        if not ok: raise PermissionError("ended")
        return i, s.rounds[i["round"]]

    def inspect(s, key, now=None):
        t = _now(now); i, x = s._inspector(key, "counts", t); per = {}
        for a in s.agents.values():
            if a["round"] == i["round"]: per[a["name"]] = sum(a["days"].values())
        return {"name": x["name"], "people": x["people"], **Q.counts(x["state"]), **Q.by_area(x["state"], x["areas"]), "agents": per, "vouchers": sum(v["round"] == i["round"] for v in s.vouchers.values()), "kept": x["kept"], "looks": sum(l["round"] == i["round"] for l in s.looks)}

    def export(s, key, place, now=None):
        """The whole round as lines without a name, only to a place where the records may be: number, answer, day and who confirmed it. (header, lines, digest)."""
        t = _now(now); i, x = s._inspector(key, "export", t)
        if place != x["kept"]: s.looks[-1]["seen"] = False; raise PermissionError("stays_there")
        head, h, names = "number,answer,day,by", hashlib.sha256(), {0: ""}
        for k in range(1, len(x["names"])): w = x["names"][k]; names[k] = (s.agents.get(w) or s.vouchers.get(w))["name"].replace(",", " ")
        st = R["states"]; body = [f"{n + 1},{st[v]},{x['day'][n] if v else ''},{names[x['who'][n]]}" for n, v in enumerate(x["state"])]
        h.update((head + "\n" + "\n".join(body) + "\n").encode()); return head, body, h.hexdigest()
