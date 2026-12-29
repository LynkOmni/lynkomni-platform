"""The licence check behind Ask a professional (CONNECT UPDATE 71.6 and 71.9, section 7; catalog/professionals.v1.json and
catalog/checks.v1.json assist.professional_licence).

An accountant, tax adviser, lawyer, notary or financial adviser is shown in a country only once that country's official licence
register, or its licensed partner, confirmed the licence there (providers/registry.v1.json licence_register), and only until the
day it says. The professional asks and pays, after seeing the price; the check is online only and stays "Coming to your country
soon." until a register is signed; only the cloud writes the answer. A register can be late or wrong, so anything but a clear yes
is Please check and nobody is accused. The licence number and the name are vault references; no event carries them."""
import datetime
import json
import os
import time
import uuid

import providers
from core import checks as CK
from services.improvements import Table

KIND = "assist.professional_licence"
KNOWN = (True, False, None)
with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "professionals.v1.json"), encoding="utf-8") as _fh:
    RULES = json.load(_fh)
LICENSED = {p["id"]: p["licensed"] for p in RULES["professions"] if p["licensed"]}


class LicenceRegister:
    """An official register of professional licences, or a licensed partner of it. It answers whether this licence is valid in this
    country and until which day, never anything about complaints, clients or the person's life."""
    def ask(self, lover, country, profession, number_ref, name_ref):
        raise NotImplementedError


class SandboxLicenceRegister(LicenceRegister):
    """SANDBOX: accepts the question and answers "pending"; the register's answer is written by the cloud alone, never claimed here."""
    def ask(self, lover, country, profession, number_ref, name_ref):
        if not (lover and number_ref and name_ref and profession in LICENSED):
            return {"ok": False, "reason": "nothing_asked"}
        return {"ok": True, "lover": lover, "state": "pending", "status": "sandbox"}


class Professionals:
    def __init__(s, p, register=None, now=time.time, ready=None):
        s.p, s.now, s.register = p, now, register or SandboxLicenceRegister()
        s.rows = Table(p.c.store.db, "professional_licences")
        s.ready = ready or (lambda country: providers.ready("licence_register", country)[0])

    def _today(s, now=None):
        return datetime.datetime.fromtimestamp(s.now() if now is None else now, datetime.timezone.utc).date().isoformat()

    def offer(s, country):
        return {"open": True} if s.ready(country) else {"open": False, "message": "Coming to your country soon."}

    def ask(s, business, profession, country, number_ref, name_ref, role, price_seen, online=True, now=None):
        if role != "owner":
            raise PermissionError("the owner of the page asks")
        if profession not in LICENSED:
            raise ValueError("this profession needs no licence here")
        if not s.ready(country):
            raise LookupError("Coming to your country soon.")
        if not online:
            raise ConnectionError("this check needs the internet")
        if price_seen is not True:
            raise ValueError("the price is shown and agreed first")
        waiting = next((k for k, r in s.rows.items() if (r["business"], r["profession"], r["country"], r["state"]) == (business, profession, country, "sent")), None)
        if waiting:
            return {"lover": waiting, **CK.outcome(KIND, "sent")}                # asked once, paid once
        lover = s.p.ids.assign("VER", uuid.uuid4().hex)
        got = s.register.ask(lover, country, profession, number_ref, name_ref)
        if not got.get("ok"):
            raise ValueError(got.get("reason", "refused"))
        s.rows.put(lover, {"business": business, "profession": profession, "country": country, "state": "sent", "asked": int(s.now() if now is None else now), "day": None, "until": None})
        s.p.c.store.append(business, "server", "licence_check.asked", {"lover": lover, "profession": profession, "country": country})
        return {"lover": lover, **CK.outcome(KIND, "sent")}

    def answer(s, lover, valid, until=None, now=None):
        """Cloud only, from the register's own answer: yes with its last day, no, or None where it does not know."""
        r = s.rows.get(lover)
        if not r:
            raise KeyError("no such check")
        if valid not in KNOWN:
            raise ValueError("yes, no or not known")
        if r["state"] != "sent":
            return CK.outcome(KIND, r["state"])                                  # a repeated answer changes nothing
        today = s._today(now)
        if valid:
            until = datetime.date.fromisoformat(until or "").isoformat()         # no last day, no yes
        r["state"] = "not_known" if valid is None else "not_found" if not valid else "valid" if until >= today else "ended"
        r["day"], r["until"] = today, until if valid else None
        s.p.c.store.append(r["business"], "server", "licence_check.answered", {"lover": lover, "result": CK.result(KIND, r["state"])})
        return CK.outcome(KIND, r["state"])

    def shows(s, business, profession, country, now=None):
        """The day it was checked and its last day, or None: then the page does not show for this profession in this country."""
        if profession not in LICENSED:
            return {"checked": None, "until": None}
        mine = [r for _, r in s.rows.items() if (r["business"], r["profession"], r["country"]) == (business, profession, country) and r["state"] != "sent"]
        r = max(mine, key=lambda x: x["asked"], default=None)
        return {"checked": r["day"], "until": r["until"]} if r and r["state"] == "valid" and r["until"] >= s._today(now) else None

    def please_check(s, business):
        return [{"lover": k, "reason": r["state"], "check": "please_check"} for k, r in s.rows.items() if r["business"] == business and CK.result(KIND, r["state"]) == "please_check"]
