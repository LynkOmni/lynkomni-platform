"""LynkProperty in the cloud (build section 9B): a tenant's report reaches whoever looks after the place, the tenant follows it, and
rent is announced before it is due. The rules are in catalog/property.v1.json; the records stay in LynkProperty's own engines
(ts/src/propertylive.ts, ts/src/propertycare.ts) and only references come here: never a name, an address, an amount or anybody's words.

- property-repair-report-to-owner (inform): every owner or manager set for the place is told once, by the way they chose. Danger is
  never held for quiet hours. When nobody is set for a place, the business hears that instead, so no report is passed over in silence.
- property-rent-due-reminder (automatic): once for each due day, some days before, only while something is still open. Paying is always
  the tenant's own step."""
import json
import os
import time

from merchant.cloud import SIGNALS
from services.improvements import Table
from services.tracking import epoch, own_ref

with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "property.v1.json"), encoding="utf-8") as _f:
    RULES = json.load(_f)
UPKEEP, REMIND = RULES["upkeep"], RULES["rent"]["remind"]
WAYS = ("push", "email", "sms", "chat")
STATES = ("received", "given", "time_agreed", "done", "closed")
DAY = 86400


class PropertyCloud:
    def __init__(s, platform):
        s.p, db = platform, platform.c.store.db
        s.carers, s.jobs, s.rents = (Table(db, f"prop_{n}") for n in ("carers", "jobs", "rents"))

    def _zone(s, m):
        from merchant.automations import _tz
        return _tz(s.p.business, m)

    def _emit(s, f, m, type_, payload, automation, now):
        if set(payload) - set(SIGNALS[type_]["payload"]):
            raise ValueError(f"{type_} is not as written in merchant/events.v1.json")
        f.emit(m, type_, payload, automation, now)

    # ---- repairs
    def carer(s, m, place, person, way=None, lang="en", on=True):
        """An owner or manager who hears about one place. No way chosen: the bell only."""
        if way is not None and way not in WAYS:
            raise ValueError("a way the person chose")
        s.carers.put(f"{m}|{place}|{person}", {"m": m, "place": place, "person": person, "way": way, "lang": lang, "on": on})

    def report(s, m, job, place, kind, haste="normal", photos=0, now=None, by=None):
        """A tenant's report reached the cloud, at once or after days without internet. Sent again, it tells nobody twice.
        by: the person, only when they reported it on a basic phone, so that only they hear of it there."""
        if kind not in UPKEEP["kinds"] or haste not in UPKEEP["hours"]:
            raise ValueError("a kind and a haste of LynkProperty's register")
        now, k = int(time.time() if now is None else now), f"{m}|{job}"
        if k in s.jobs:
            return []
        haste = "urgent" if kind in UPKEEP["urgent"] else haste              # danger is urgent, whatever the device said
        s.jobs.put(k, {"m": m, "place": place, "state": None, "kind": kind, "haste": haste, "made": now, **({"by": by} if by else {})})
        s.move(m, job, "received")
        return s.p.flow.user_action(m, "repair_reported", {"job": job, "place": place, "kind": kind, "haste": haste, "photos": int(photos)}, now=now)

    def move(s, m, job, state):
        """The engine says where a report is now; the tenant's tracker follows. The same state again changes nothing."""
        k = f"{m}|{job}"
        if state not in STATES or k not in s.jobs:
            raise ValueError("a report that is known, and a state of this service")
        row = dict(s.jobs[k])
        if row["state"] == state or row["state"] == "closed":
            return False
        s.jobs.put(k, {**row, "state": state})
        s.p.c.store.append(m, "server", "home_repair.state", {"job_id": own_ref(m, "home_repair", job), "state": state})   # two businesses may both have a j1
        return True

    def repair_told(s, f, m, p, now):
        people = sorted((dict(c) for _, c in s.carers.items() if c["m"] == m and c["place"] == p["place"] and c["on"]), key=lambda c: c["person"])
        held = None if p["haste"] == "urgent" else s.p.tracking.quiet_until(now, s._zone(m))
        for c in people:
            s._emit(f, m, "HomeRepairTold", {**p, "to": c["person"], "channel": c["way"] or "bell", "lang": c["lang"], "held_until": held}, "property-repair-report-to-owner", now)
        if not people:
            f.emit(m, "AlertSent", {"kind": "home_repair_nobody_told", "ref": p["job"], "detail": {"place": p["place"], "haste": p["haste"]}}, "property-repair-report-to-owner", now)
        return {"told": len(people), "why": "a tenant reported a problem: everyone set for that place is told once, by the way they chose"}

    # ---- rent that is due soon
    def bill(s, m, lease, tenant, due, open_, way=None, lang="en"):
        """What is still open for one agreement and due day, as LynkProperty's engine says. Paid means nothing is open."""
        if way is not None and way not in WAYS:
            raise ValueError("a way the tenant chose")
        epoch(f"{due}T00:00:00Z")
        k = f"{m}|{lease}|{tenant}|{due}"
        s.rents.put(k, {"m": m, "lease": lease, "tenant": tenant, "due": due, "open": bool(open_), "way": way, "lang": lang, "told": k in s.rents and s.rents[k]["told"]})

    def rent_due(s, f, m, p, now):
        n = 0
        for k, r in s.rents.items():
            left = epoch(f"{r['due']}T00:00:00Z") - now
            if r["m"] != m or not r["open"] or r["told"] or not -DAY < left <= REMIND["days_before"] * DAY:
                continue
            s._emit(f, m, "RentDue", {"lease": r["lease"], "tenant": r["tenant"], "due": r["due"], "channel": r["way"] or "bell", "lang": r["lang"],
                                      "held_until": s.p.tracking.quiet_until(now, s._zone(m))}, "property-rent-due-reminder", now)
            s.rents.put(k, {**dict(r), "told": True})
            n += 1
        return {"told": n, "why": f"rent is due within {REMIND['days_before']} days and is still open: each tenant is told once for that day"} if n else None


def register(flow, platform):
    pc = platform.property = PropertyCloud(platform)
    flow.handle("property-repair-report-to-owner", pc.repair_told)
    flow.handle("property-rent-due-reminder", pc.rent_due)
    return pc
