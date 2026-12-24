"""LynkCheck's re-checks, yearly rounds, registry changes, updates told once, next steps and software helpers in the cloud (CHECK UPDATE,
blueprint 117.4, 117.6, 117.9 and 117.11; section 7), on the "watch" block of catalog/checks.v1.json.

- A re-check is only prepared here: a person of the business starts it, and everyone checked gives their own yes again.
- A registry change is written by the cloud alone, from the registry partner's answer; it never decides anything about the business.
- A person tells a change once and chooses who hears of it. A proof of the old detail is worth nothing from then on.
- A helper (software that acts for someone) does only what its owner wrote down, until its day and up to its number a day.
- No event says who a check is about."""
import hmac
import secrets
import time
import uuid

from core import checks as CK
from core.secrethash import lookup_digest

W = CK.REGISTER["watch"]
D = 86400


def _now(n): return int(time.time() if n is None else n)


class CheckWatch:
    def __init__(s, platform):
        s.p = platform
        s.rows, s.drafts, s.seen = {}, {}, set()             # what is watched; prepared re-checks; registry changes already told
        s.next, s.did, s.doors = {}, set(), {}                # flow -> what a pass starts; cases already followed; other services' own steps
        s.updates, s.helpers = {}, {}

    def _signal(s, m, type_, payload, t): return s.p.cloud.signal(m, type_, payload, now=t)
    def _set(s, role):
        if role not in ("owner", "manager"): raise PermissionError("the owner or a manager decides this")

    # ---- watched people and businesses
    def watch(s, m, actor, role, subject, flow, country, purpose, every_months=12, lang="en", now=None):
        s._set(role); f = s.p.check_cases.flows.get(flow)
        if not f or f["merchant"] != m: raise ValueError("unknown flow")
        if every_months not in W["every_months"]: raise ValueError("unknown time between checks")
        old = next((i for i, x in s.rows.items() if x["merchant"] == m and x["subject"] == subject and x["flow"] == flow), None)
        if old is None and sum(x["merchant"] == m for x in s.rows.values()) >= s.p.billing.entitlement(m, "lynkcheck")["watched"]: raise PermissionError("plan_limit")
        i = old or uuid.uuid4().hex; s.rows[i] = {"merchant": m, "subject": subject, "flow": flow, "country": country, "purpose": purpose, "every": every_months, "lang": lang, "by": actor, "next": _now(now) + every_months * W["month_days"] * D}; return i

    def unwatch(s, m, role, wid):
        s._set(role)
        if s.rows.get(wid, {}).get("merchant") != m: raise ValueError("unknown")
        del s.rows[wid]

    def due(s, m, now=None): t = _now(now); return [i for i, x in s.rows.items() if x["merchant"] == m and x["next"] <= t and not s._open(i)]
    def _open(s, wid): return any(wid in d["watch"] and d["state"] == "prepared" for d in s.drafts.values())

    def prepare(s, m, wids, reason, now=None):
        """A re-check ready to start, or None when each of these already waits in another one."""
        if reason not in W["reasons"]: raise ValueError("unknown reason")
        new = [i for i in dict.fromkeys(wids) if s.rows.get(i, {}).get("merchant") == m and not s._open(i)]
        if not new: return None
        d = uuid.uuid4().hex; s.drafts[d] = {"merchant": m, "watch": new, "reason": reason, "state": "prepared", "at": _now(now), "asked": [], "chased": set(), "reported": False}; return d

    def serious(s, m, actor, role, subject, now=None):
        """A person at the business took a serious report about someone they watch: a re-check is prepared, nothing more."""
        s._set(role); return s.prepare(m, [i for i, x in s.rows.items() if x["merchant"] == m and x["subject"] == subject], "serious_report", now)

    def start(s, m, actor, role, draft, now=None):
        """A person of the business starts what was prepared. Who cannot be asked now is named with why, and stays watched."""
        s._set(role); d, t = s.drafts.get(draft), _now(now)
        if not d or d["merchant"] != m or d["state"] != "prepared": raise ValueError("not_now")
        left = []
        for i in d["watch"]:
            x = s.rows.get(i)
            if not x: continue
            try: r = s.p.check_cases.ask(m, actor, role, x["flow"], x["subject"], x["country"], x["purpose"], key=f"{draft}:{i}", lang=x["lang"], now=t)
            except PermissionError as e: r = {"refused": str(e)}
            if "refused" in r: left.append({"watch": i, "why": r["refused"]}); continue
            d["asked"].append(r["check"]); x["next"] = t + x["every"] * W["month_days"] * D
        d["state"], d["at"] = "started", t; return {"asked": len(d["asked"]), "left": left}

    def drop(s, m, role, draft):
        s._set(role); d = s.drafts.get(draft)
        if not d or d["merchant"] != m or d["state"] != "prepared": raise ValueError("not_now")
        d["state"] = "dropped"

    def progress(s, draft):
        """Counts only: how many were asked and where they stand."""
        d = s.drafts[draft]; st = [s.p.check_cases.cases[c]["state"] if c in s.p.check_cases.cases else "closed" for c in d["asked"]]
        return {"asked": len(st), **{k: st.count(k) for k in sorted(set(st))}}

    def chase(s, m, now=None):
        """A round under way: whom to remind again (still not answered after so many days), and the rounds that are over."""
        t, remind, over = _now(now), [], []
        for i, d in s.drafts.items():
            if d["merchant"] != m or d["state"] != "started" or d["reported"]: continue
            mark = max((x for x in W["chase_days"] if t - d["at"] >= x * D), default=None); K = s.p.check_cases.cases
            if mark and mark not in d["chased"]: d["chased"] |= {x for x in W["chase_days"] if x <= mark}; remind += [c for c in d["asked"] if c in K and K[c]["state"] == "asked"]
            if all(c not in K or K[c]["state"] not in ("asked", "running", "review") for c in d["asked"]): d["reported"] = True; over.append({"round": i, "reason": d["reason"], **s.progress(i)})
        return remind, over

    # ---- a registry says something changed (cloud only)
    def changed(s, subject, what, ref, now=None):
        """`ref`: the partner's own number for this change, so the same news twice tells nobody twice."""
        if what not in W["registry"]: raise ValueError("unknown change")
        if (subject, ref) in s.seen: return 0
        s.seen.add((subject, ref)); t = _now(now); got = [(i, x["merchant"]) for i, x in s.rows.items() if x["subject"] == subject]
        for i, m in got: s._signal(m, "CheckRegistryChanged", {"watch": i, "what": what}, t)
        return len(got)

    # ---- tell a change once
    def update(s, person, detail, now=None):
        """The person's own detail changed: their old proof of it ends, and they are shown who still holds a check that used it."""
        if detail not in W["details"]: raise ValueError("unknown detail")
        t, K, steps = _now(now), s.p.check_cases, W["details"][detail]
        for x in steps: K.good.pop((person, x), None)
        who = {i: c["merchant"] for i, c in K.cases.items() if c["subject"] == person and c["state"] == "passed" and c["consent"] and any(x in c["steps"] for x in steps)}
        u = uuid.uuid4().hex; s.updates[u] = {"person": person, "detail": detail, "steps": steps, "cases": who, "state": "prepared", "at": t}
        s._signal(person, "CheckDetailUpdated", {"update": u, "detail": detail}, t); return {"update": u, "who": s.told_who(u)}

    def told_who(s, u): return sorted({(m, s.p.market.shop_name(m)) for m in s.updates[u]["cases"].values()}, key=lambda x: x[1])

    def share(s, person, u, businesses, now=None):
        """The person's own list: only these hear that the detail changed, never the detail itself; each may ask for a new check."""
        x, t = s.updates.get(u), _now(now)
        if not x or x["person"] != person or x["state"] != "prepared": raise ValueError("not_now")
        if set(businesses) - set(x["cases"].values()): raise ValueError("this business holds no check of yours")
        x["state"], n = "shared", 0
        for c, m in x["cases"].items():
            case = s.p.check_cases.cases.get(c)
            if m not in businesses or not case or case["state"] != "passed": continue
            for st in x["steps"]:
                if st in case["steps"]: case["steps"][st]["until"] = t
            s._signal(m, "CheckDetailShared", {"check": c, "detail": x["detail"]}, t); n += 1
        return n

    # ---- what a pass starts
    def next_steps(s, m, role, flow, rows):
        """[{do: badge, kind} | {do: group, group} | {do: access, what, manager} | {do: door, door, with}]: set by the business before anyone is checked."""
        s._set(role); f = s.p.check_cases.flows.get(flow)
        if not f or f["merchant"] != m: raise ValueError("unknown flow")
        for r in rows:
            if r.get("do") not in W["next"] or set(W["next"][r["do"]]) - set(r) or (r["do"] == "door" and r["door"] not in s.doors): raise ValueError("unknown next step")
        s.next[flow] = [dict(r) for r in rows]

    def follow(s, m, cid):
        """Once for a case that passed, and only what was set; a step this plan or business cannot do is named, never forced."""
        c = s.p.check_cases.cases.get(cid)
        if not c or c["merchant"] != m or c["state"] != "passed" or cid in s.did or not s.next.get(c["flow"]): return None
        s.did.add(cid); P, done, left = s.p.check_papers, [], []
        for r in s.next[c["flow"]]:
            try:
                if r["do"] == "badge": P.badge(m, "owner", c["subject"], r["kind"])
                elif r["do"] == "group": P.join(m, c["subject"], r["group"])
                elif r["do"] == "access": P.grant(m, "owner", c["subject"], r["what"], r["manager"])
                else: s.doors[r["door"]](m, c["subject"], r["with"])
                done.append(r["do"])
            except (PermissionError, ValueError): left.append(r["do"])
        return {"done": done, "left": left}

    # ---- software helpers
    def helper(s, m, role, name, may, until, a_day, now=None):
        """A helper's proof: its key is shown once and kept only as a digest."""
        s._set(role); t = _now(now); most = s.p.billing.entitlement(m, "lynkcheck")["helper_proofs"]
        if not may or set(may) - set(W["helper"]["may"]): raise ValueError("unknown permission")
        if not t < until <= t + W["helper"]["most_days"] * D or not isinstance(a_day, int) or isinstance(a_day, bool) or a_day < 1: raise ValueError("say until when and how many times a day")
        if most is not None and sum(h["merchant"] == m and h["on"] and h["until"] > t for h in s.helpers.values()) >= most: raise PermissionError("plan_limit")
        i, key = uuid.uuid4().hex[:12], secrets.token_urlsafe(32); s.helpers[i] = {"merchant": m, "name": name, "may": set(may), "until": until, "a_day": a_day, "key": lookup_digest(key), "on": True, "used": {}}; return i, key

    def stop_helper(s, m, role, i):
        s._set(role)
        if s.helpers.get(i, {}).get("merchant") != m: raise ValueError("unknown")
        s.helpers[i]["on"] = False

    def helper_may(s, i, key, action, now=None):
        """Asked before every single act. A refusal is told to the helper's owner; a wrong key says nothing about whose helper it is."""
        t, h = _now(now), s.helpers.get(i)
        if not h or not hmac.compare_digest(h["key"], lookup_digest(str(key))): return CK.outcome("helper.permission", "unknown")
        day = t // D; why = "stopped" if not h["on"] else "ended" if h["until"] <= t else "not_allowed" if action not in h["may"] else "over_limit" if h["used"].get(day, 0) >= h["a_day"] else None
        if why: s._signal(h["merchant"], "CheckHelperRefused", {"helper": i, "why": why}, t); return CK.outcome("helper.permission", why)
        h["used"] = {day: h["used"].get(day, 0) + 1}; return CK.outcome("helper.permission", "allowed")
