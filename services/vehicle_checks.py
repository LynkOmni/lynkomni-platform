"""LynkCheck's vehicle ownership check for LynkMotion (CHECK UPDATE, blueprint 117; section 7B; catalog/checks.v1.json
motion.vehicle_register).

An owner or a manager asks, after seeing the price, whether one of their vehicles is in the business's name and not reported
stolen. Only an official register or its licensed partner knows (providers/registry.v1.json vehicle_register), so it is online
only, stays "Coming to your country soon." until one is signed there, and only the cloud writes the answer. Anything but a clear
yes is Please check: a register can be late or wrong, so a person looks, nobody is accused, and nothing stops by itself. The
vehicle's and the business's numbers are vault references; no name, plate or number is kept here or put in an event."""
import time
import uuid

import providers
from core import checks as CK
from services.improvements import Table
from services.movement_partners import SandboxVehicleRegister

KIND = "motion.vehicle_register"
ASK = ("owner", "manager")
KNOWN = (True, False, None)


class VehicleChecks:
    def __init__(s, p, register=None, now=time.time, ready=None):
        s.p, s.now, s.register = p, now, register or SandboxVehicleRegister()
        s.rows = Table(p.c.store.db, "vehicle_checks")
        s.prices, s.heard = {}, []                                              # what the partner charges, by country, as {"amount", "currency"}; who else wants to hear an answer
        s.ready = ready or (lambda country: providers.ready("vehicle_register", country)[0])

    def offer(s, country):
        """What the screen shows before asking."""
        return {"open": True, **({"price": s.prices[country]} if country in s.prices else {})} if s.ready(country) else {"open": False, "message": "Coming to your country soon."}

    def ask(s, m, unit, country, vehicle_ref, holder_ref, role, price_seen, online=True, now=None):
        if role not in ASK:
            raise PermissionError("the owner or a manager asks")
        if not s.ready(country):
            raise LookupError("Coming to your country soon.")
        if not online:
            raise ConnectionError("this check needs the internet")
        if price_seen is not True:
            raise ValueError("the price is shown and agreed first")
        waiting = next((k for k, r in s.rows.items() if (r["merchant"], r["unit"], r["state"]) == (m, unit, "sent")), None)
        if waiting:
            return {"lover": waiting, **CK.outcome(KIND, "sent")}                # asked once, paid once
        lover = s.p.ids.assign("VER", uuid.uuid4().hex)
        got = s.register.ask(lover, country, vehicle_ref, holder_ref)
        if not got.get("ok"):
            raise ValueError(got.get("reason", "refused"))
        s.rows.put(lover, {"merchant": m, "unit": unit, "state": "sent", "asked": int(s.now() if now is None else now), "answered": None, "looked": None})
        s.p.c.store.append(m, "server", "vehicle_check.asked", {"lover": lover, "unit": unit})
        return {"lover": lover, **CK.outcome(KIND, "sent")}

    def answer(s, lover, in_its_name, stolen, now=None):
        """Cloud only, from the register's own answer: yes, no, or None where it does not know."""
        r = s.rows.get(lover)
        if not r:
            raise KeyError("no such check")
        if in_its_name not in KNOWN or stolen not in KNOWN:
            raise ValueError("yes, no or not known")
        if r["state"] != "sent":
            return CK.outcome(KIND, r["state"])                                  # a repeated answer changes nothing
        state = "reported_stolen" if stolen else "differs" if in_its_name is False else "matches" if in_its_name and stolen is False else "not_known"
        r["state"], r["answered"] = state, int(s.now() if now is None else now)
        s.p.c.store.append(r["merchant"], "server", "vehicle_check.answered", {"lover": lover, "unit": r["unit"], "result": CK.result(KIND, state)})
        for f in s.heard: f(r["merchant"], r["unit"], state, r["answered"])
        return CK.outcome(KIND, state)

    def look(s, m, lover, by, role, note, now=None):
        """A person looked at a Please check and wrote what they found. The register's answer stays as it was."""
        r = s.rows.get(lover)
        if not r or r["merchant"] != m:
            raise KeyError("no such check")
        if role not in ASK:
            raise PermissionError("the owner or a manager looks")
        if CK.result(KIND, r["state"]) != "please_check":
            raise ValueError("nothing to look at")
        if not note.strip():
            raise ValueError("write what you found")
        r["looked"] = {"by": by, "at": int(s.now() if now is None else now), "note": note.strip()}
        return dict(r["looked"])

    def of_unit(s, m, unit):
        """The newest answer about one vehicle, or None when nobody asked."""
        mine = [(k, r) for k, r in s.rows.items() if r["merchant"] == m and r["unit"] == unit]
        if not mine:
            return None
        lover, r = max(mine, key=lambda x: x[1]["asked"])
        return {"lover": lover, "asked": r["asked"], "answered": r["answered"], "looked": bool(r["looked"]), **CK.outcome(KIND, r["state"])}

    def please_check(s, m):
        return [{"lover": k, "unit": r["unit"], "reason": r["state"], "check": "please_check"} for k, r in s.rows.items()
                if r["merchant"] == m and CK.result(KIND, r["state"]) == "please_check" and not r["looked"]]
