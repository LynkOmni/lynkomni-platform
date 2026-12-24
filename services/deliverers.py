"""Who may deliver for LynkOmni's shops (MARKETPLACE UPDATE, blueprint 104.8; CHECK UPDATE 117; section 7B; rules in
catalog/deliverers.v1.json).

A rider, a company and each rider of a company is checked in full before the first order. A partner check passes only on the
licensed partner's own answer, which the cloud alone writes; a paper is read by a person at LynkOmni and has a last day; two
different people then say yes. merchant/delivery.py asks may_deliver() before every booking and may_ride() before a parcel is
picked up, so an ended paper stops new orders by itself and nothing else. The partner is reached through the Verifier door; its
sandbox never answers yes by itself. What people wrote, their numbers and their papers are vault references only."""
import json
import os
import time
import uuid

from core import checks as CK
from services.improvements import Table

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "deliverers.v1.json"), encoding="utf-8") as f:
    REG = json.load(f)
DAY = 86_400


class Verifier:
    """The licensed identity, address, company register and account checks (ledger delivery_partners; the same partners as LynkCheck's)."""
    def ask(self, ref, check, country, vault_ref):
        raise NotImplementedError


class SandboxVerifier(Verifier):
    """SANDBOX: takes the question and answers "pending"; the partner's answer comes only through Deliverers.partner_answer."""
    def ask(self, ref, check, country, vault_ref):
        return {"ok": bool(ref and vault_ref), "state": "pending", "status": "sandbox"}


def _whole(n):
    return isinstance(n, int) and not isinstance(n, bool) and n >= 0


class Deliverers:
    def __init__(s, p, verifier=None, now=time.time, countries=None):
        s.p, s.now, s.verifier = p, now, verifier or SandboxVerifier()
        s.countries = REG["countries"] if countries is None else countries
        s.rows = Table(p.c.store.db, "deliverers")

    def _t(s, now):
        return int(s.now() if now is None else now)

    def _row(s, did):
        r = s.rows.get(did)
        if not r:
            raise KeyError("no such deliverer")
        return r

    def _tell(s, did, r, what):
        s.p.c.store.append(did, "server", "deliverer.changed", {"deliverer": did, "kind": r["kind"], "what": what})

    # ---- signing up
    def offer(s, country):
        """What a person or a company may sign up as in this country today."""
        law = s.countries.get(country, {})
        return {"company": True, "rider": law.get("individuals") is True, "record_check": law.get("record_check") is True, "confirmed": country in s.countries}

    def needs(s, r):
        law = s.countries.get(r["country"], {})
        return [c for c in REG["kinds"][r["kind"]] if "only_where" not in REG["checks"][c] or law.get(REG["checks"][c]["only_where"]) is True]

    def sign_up(s, kind, country, who_ref, consent, company=None, did=None, now=None):
        if kind not in REG["kinds"]:
            raise ValueError("unknown kind")
        if consent is not True:
            raise PermissionError("the person says yes to the checks first")
        if not who_ref:
            raise ValueError("who signs up is missing")
        if kind == "rider" and not s.offer(country)["rider"]:
            raise LookupError("Coming to your country soon.")
        if kind == "company_rider":
            c = s.rows.get(company)
            if not c or c["kind"] != "company":
                raise KeyError("no such company")
            country = c["country"]
        did = did or str(uuid.uuid4())
        if did in s.rows:
            raise ValueError("already signed up")
        s.rows.put(did, {"kind": kind, "country": country, "who": who_ref, "company": company if kind == "company_rider" else None, "since": s._t(now),
                         "checks": {}, "approved": [], "removed": None, "ever": False})
        s._tell(did, s._row(did), "signed_up")
        return did

    # ---- the checks
    def ask(s, did, check, vault_ref, now=None):
        """Sends a partner check. The answer comes later, from the partner."""
        r, c = s._row(did), REG["checks"].get(check)
        if not c or check not in s.needs(r) or c["how"] != "partner":
            raise ValueError("not a partner check of this kind")
        if r["checks"].get(check, {}).get("state") == "sent":
            return r["checks"][check]["ref"]                                       # asked once
        ref = uuid.uuid4().hex
        if not s.verifier.ask(ref, check, r["country"], vault_ref).get("ok"):
            raise ValueError("refused")
        s._set(did, r, check, {"state": "sent", "ref": ref, "at": s._t(now), "until": None, "by": None})
        return ref

    def _set(s, did, r, check, value):
        """A check that changed: whoever said yes before saw something else, so both say yes again."""
        checks = dict(r["checks"])
        checks[check] = value
        r["checks"] = checks
        r["approved"] = []

    def partner_answer(s, did, check, ref, answer, now=None):
        """Cloud only. A late answer to an older question and a repeated answer change nothing."""
        r = s._row(did)
        c = r["checks"].get(check)
        if answer not in REG["answers"]["partner"]:
            raise ValueError("yes, no or not sure")
        if not c or c.get("ref") != ref or c["state"] != "sent":
            return s.state(did, now)["state"]
        t = s._t(now)
        s._set(did, r, check, {**c, "state": answer, "at": t, "until": t + REG["recheck_days"] * DAY if answer == "yes" else None, "by": "partner"})
        s._tell(did, r, f"{check}.{answer}")
        return s.state(did, now)["state"]

    def own(s, did, check, now=None):
        """LynkOmni's own steps: the phone's code was typed right, the course was finished."""
        r = s._row(did)
        if check not in s.needs(r) or REG["checks"][check]["how"] not in ("code", "own"):
            raise ValueError("not one of our own checks")
        t = s._t(now)
        s._set(did, r, check, {"state": "yes", "ref": None, "at": t, "until": t + REG["recheck_days"] * DAY, "by": "lynkomni"})

    def paper(s, did, check, vault_ref, last_day, by, role, good, now=None):
        """A person at LynkOmni read a paper. last_day: the end of its last day, UTC seconds; never guessed."""
        r, t = s._row(did), s._t(now)
        if check not in s.needs(r) or REG["checks"][check]["how"] != "paper":
            raise ValueError("not a paper of this kind")
        if role not in REG["approvers"]:
            raise PermissionError("a verifier reads the papers")
        if not vault_ref or not _whole(last_day):
            raise ValueError("the paper and its last day are needed")
        ok = good is True and last_day > t
        s._set(did, r, check, {"state": "yes" if ok else "no", "ref": vault_ref, "at": t, "until": min(last_day, t + REG["recheck_days"] * DAY) if ok else None, "by": by})

    def check(s, did, check, now=None):
        c = s._row(did)["checks"].get(check)
        if not c:
            return "missing"
        return "ended" if c["state"] == "yes" and c["until"] <= s._t(now) else c["state"]

    # ---- the two people
    def approve(s, did, by, role, now=None):
        r = s._row(did)
        if role not in REG["approvers"]:
            raise PermissionError("a verifier says yes")
        if r["removed"] or any(s.check(did, c, now) != "yes" for c in s.needs(r)):
            raise ValueError("not every check is done")
        if by in r["approved"]:
            raise PermissionError("a second, different person says yes")
        r["approved"] = [*r["approved"], by]
        if len(r["approved"]) >= REG["approvals"]:
            r["ever"] = True
            s._tell(did, r, "verified")
        return s.state(did, now)["state"]

    def recheck(s, did, why, by, role, now=None):
        """A person opens a new check after the owners changed or a serious report. Nothing opens one by itself."""
        r = s._row(did)
        if role not in REG["approvers"]:
            raise PermissionError("a verifier opens it")
        if why not in REG["recheck_why"]:
            raise ValueError("say why")
        again = REG["owners_changed"] if why == "owners_changed" else list(r["checks"])
        r["checks"] = {k: v for k, v in r["checks"].items() if k not in again}
        r["approved"] = []
        s._tell(did, r, f"recheck.{why}")

    def remove(s, did, by, role, why, now=None):
        r = s._row(did)
        if role not in REG["approvers"]:
            raise PermissionError("a verifier removes it")
        if not (why or "").strip():
            raise ValueError("say why")
        r["removed"] = {"by": by, "at": s._t(now)}
        s._tell(did, r, "removed")

    # ---- what the others ask
    def state(s, did, now=None):
        """removed, verified, paused (it was verified and something ended or is checked again), please_check, or waiting."""
        r = s._row(did)
        each = {c: s.check(did, c, now) for c in s.needs(r)}
        left = [c for c, v in each.items() if v != "yes"]
        st = ("removed" if r["removed"] else "verified" if not left and len(r["approved"]) >= REG["approvals"] else
              "please_check" if any(each[c] in ("no", "not_sure") for c in left) else "paused" if r["ever"] else "waiting")
        kind = "delivery.company" if r["kind"] == "company" else "delivery.rider"
        return {"state": st, "checks": each, "left": left, "approvals": len(r["approved"]), "mark": st == "verified", **CK.outcome(kind, st)}

    def may_deliver(s, did, now=None):
        """May a shop's order go to this partner now? A rider on their own, or a company; a company's rider only through it."""
        r = s.rows.get(did)
        return bool(r) and r["kind"] != "company_rider" and s.state(did, now)["mark"]

    def offers(s, offers, now=None):
        """A shop page's delivery offers with `verified` said by these checks, whatever the caller wrote there."""
        return [{**o, "verified": s.may_deliver(o.get("id"), now)} for o in offers]

    def may_ride(s, partner, rider, now=None):
        """May this rider carry an order given to this partner?"""
        r = s.rows.get(rider)
        if not r or not s.state(rider, now)["mark"]:
            return False
        return rider == partner if r["kind"] == "rider" else r["company"] == partner

    def ending(s, now=None):
        """Checks that end soon, once on each of the register's days before: who is told, and how many days are left."""
        t, out = s._t(now), []
        for did, r in s.rows.items():
            for c in ([] if r["removed"] else s.needs(r)):
                x = r["checks"].get(c)
                if x and x["state"] == "yes" and x["until"] > t:
                    days = -(-(x["until"] - t) // DAY)
                    if days in REG["warn_days"]:
                        out.append({"deliverer": did, "check": c, "days": days})
        return out


def verify_in_sandbox(d, did, kind="company", country="RW", now=None):
    """SANDBOX: walks one sample deliverer through every check, for tests and the sample screens. Never used for a real one."""
    t = d._t(now)
    d.sign_up(kind, country, "vault:sample", True, did=did, now=t)
    for c in d.needs(d._row(did)):
        how = REG["checks"][c]["how"]
        if how == "partner":
            d.partner_answer(did, c, d.ask(did, c, "vault:sample", now=t), "yes", now=t)
        elif how == "paper":
            d.paper(did, c, "vault:paper", t + 300 * DAY, "v1", "verifier", True, now=t)
        else:
            d.own(did, c, now=t)
    d.approve(did, "v1", "verifier", now=t)
    d.approve(did, "v2", "verifier", now=t)
    return did
