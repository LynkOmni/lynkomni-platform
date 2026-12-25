"""LynkCheck's trust page and the list of checked issuers (CHECK UPDATE, blueprint 117.8 and 117.10; section 7), on catalog/checks.v1.json trust.

- The page shows only what the business chose, from its own checks that passed and are still good: what and until when, nothing else. A check that
  ends is gone from the page the same day, because the page is worked out when it is opened.
- An issuer is listed only while its registered business check is good and two different people at LynkOmni have looked at its proof.
- Opening either page leaves nothing about who opened it."""
import time

from core import checkcases as K
from core import checks as CK

T = CK.REGISTER["trust"]


def _now(n): return int(time.time() if n is None else n)


class CheckTrustPage:
    def __init__(s, platform): s.p = platform; s.shown, s.issuers = {}, {}

    @staticmethod
    def _set(role):
        if role not in K.CASES["roles"]["set"]: raise PermissionError("the owner or a manager chooses what the page shows")

    def mine(s, m, now=None):
        """The business's own checks that may be shown, with the day each is good until."""
        t = _now(now); return {x: g["until"] for x in T["may_show"] if (g := s.p.check_cases._good(m, x, t))}

    def choose(s, m, role, steps, now=None):
        s._set(role); have = s.mine(m, now)
        if set(steps) - set(T["may_show"]): raise ValueError("this check is never shown to others")
        if set(steps) - set(have): raise ValueError("only a check that passed and is still good can be shown")
        s.shown[m] = set(steps); s.p.cloud.signal(m, "CheckTrustChanged", {"shown": len(steps)}, now=_now(now)); return sorted(steps)

    def page(s, m, now=None):
        """What anyone sees: the marks chosen and still good, and whether it is a checked issuer."""
        t, have = _now(now), s.mine(m, now); i = s.issuers.get(m)
        return {"business": s.p.market.shop_name(m), "marks": [{"what": x, "checked": s.p.check_cases.good[(m, x)]["at"], "until": have[x]} for x in T["may_show"] if x in have and x in s.shown.get(m, ())],
                "issuer": {"kind": i["kind"], "since": i["since"]} if s._listed(m, t) else None}

    # ---- the list of checked issuers
    def _listed(s, m, t): i = s.issuers.get(m); return bool(i and i["state"] == "listed" and s.p.check_cases._good(m, T["issuers"]["needs"], t))

    def ask(s, m, role, kind, proof, now=None):
        """`proof`: the business's own file, by its reference in LynkFiles; it is only looked at, never shown."""
        s._set(role); t = _now(now)
        if kind not in T["issuers"]["kinds"] or not proof: raise ValueError("say what you issue and add the proof")
        if not s.p.check_cases._good(m, T["issuers"]["needs"], t): raise ValueError("the registered business check comes first")
        if s.issuers.get(m, {}).get("state") in ("asked", "listed"): raise ValueError("not_now")
        s.issuers[m] = {"kind": kind, "proof": proof, "state": "asked", "yes": [], "since": None, "why": None}

    def decide(s, staff, m, yes, why=None, now=None):
        """LynkOmni's own people only (staff.lynkomni.com): two different ones say yes; one no, with its reason, ends it."""
        i = s.issuers.get(m)
        if not i or i["state"] != "asked": raise ValueError("not_now")
        if not yes:
            if why not in T["issuers"]["refuse_reasons"]: raise ValueError("a no needs its reason")
            i.update(state="refused", why=why); return "refused"
        if staff in i["yes"]: raise PermissionError("the second yes comes from someone else")
        i["yes"].append(staff)
        if len(i["yes"]) >= T["issuers"]["staff_yes"]: i.update(state="listed", since=_now(now))
        return i["state"]

    def leave(s, m, role): s._set(role); s.issuers.pop(m, None)

    def directory(s, find="", kind=None, now=None):
        """The public list, by name. A name that is not on it says nothing bad about anyone."""
        t, q = _now(now), " ".join(find.split()).casefold()
        rows = [{"business": s.p.market.shop_name(m), "kind": i["kind"], "since": i["since"]} for m, i in s.issuers.items() if s._listed(m, t) and kind in (None, i["kind"])]
        return sorted((r for r in rows if q in r["business"].casefold()), key=lambda r: r["business"].casefold())
