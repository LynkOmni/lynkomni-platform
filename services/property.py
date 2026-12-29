"""LynkProperty in the cloud (build section 9B): a tenant's report reaches whoever looks after the place, the tenant follows it, and
rent is announced before it is due. The rules are in catalog/property.v1.json; the records stay in LynkProperty's own engines
(ts/src/propertylive.ts, ts/src/propertycare.ts) and only references come here: never a name, an address, an amount or anybody's words.

- property-repair-report-to-owner (inform): every owner or manager set for the place is told once, by the way they chose. Danger is
  never held for quiet hours. When nobody is set for a place, the business hears that instead, so no report is passed over in silence.
- property-rent-due-reminder (automatic): once for each due day, some days before, only while something is still open. Paying is always
  the tenant's own step, or their own instruction below.
- property-rent-standing (automatic): only under the tenant's own instruction, held by the licensed provider with the most they set. They
  are told the days ahead, one payment can be left out, and the provider is asked once for each due day. Above the most nothing is asked
  for and the tenant hears why. Without a provider nothing is asked for."""
import json
import os
import time

from merchant.cloud import SIGNALS
from services.improvements import Table
from services.tracking import epoch, own_ref

with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "property.v1.json"), encoding="utf-8") as _f:
    RULES = json.load(_f)
UPKEEP, REMIND, STANDING = RULES["upkeep"], RULES["rent"]["remind"], RULES["tenant"]["standing"]
WAYS = ("push", "email", "sms", "chat")
STATES = ("received", "given", "time_agreed", "done", "closed")
DAY = 86400


class PropertyCloud:
    def __init__(s, platform):
        s.p, db = platform, platform.c.store.db
        s.carers, s.jobs, s.rents = (Table(db, f"prop_{n}") for n in ("carers", "jobs", "rents"))
        s.orders, s.provider = Table(db, "prop_orders"), None                # the provider's own function, once one is signed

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
            if r["m"] != m or not r["open"] or r["told"] or s._order(m, r) or not -DAY < left <= REMIND["days_before"] * DAY:
                continue
            s._emit(f, m, "RentDue", {"lease": r["lease"], "tenant": r["tenant"], "due": r["due"], "channel": r["way"] or "bell", "lang": r["lang"],
                                      "held_until": s.p.tracking.quiet_until(now, s._zone(m))}, "property-rent-due-reminder", now)
            s.rents.put(k, {**dict(r), "told": True})
            n += 1
        return {"told": n, "why": f"rent is due within {REMIND['days_before']} days and is still open: each tenant is told once for that day"} if n else None

    # ---- rent paid under the tenant's own instruction
    def order(s, m, lease, tenant, ref, way=None, lang="en", on=True):
        """The instruction as the provider confirmed it: only its reference comes here, never the most or a card."""
        if way is not None and way not in WAYS or (on and not ref):
            raise ValueError("a way the tenant chose, and the provider's own reference")
        s.orders.put(f"{m}|{lease}|{tenant}", {"m": m, "ref": ref, "way": way, "lang": lang, "on": bool(on), "days": {}})

    def _order(s, m, r):
        k = f"{m}|{r['lease']}|{r['tenant']}"
        return dict(s.orders[k]) if k in s.orders and s.orders[k]["on"] else None

    def day_says(s, m, lease, tenant, due, what):
        """For one due day: 'over' (above the most, as the engine says) or 'left_out' (the tenant's own choice)."""
        k = f"{m}|{lease}|{tenant}"
        if what not in ("over", "left_out") or k not in s.orders:
            raise ValueError("over or left_out, for an instruction that is known")
        o = dict(s.orders[k])
        s.orders.put(k, {**o, "days": {**o["days"], due: {**o["days"].get(due, {}), what: True}}})

    def rent_standing(s, f, m, p, now):
        told = asked = 0
        for _, r in s.rents.items():
            o = s._order(m, r) if r["m"] == m and r["open"] else None
            left = epoch(f"{r['due']}T00:00:00Z") - now
            if not o or left > STANDING["told_days"] * DAY:
                continue
            k, d = f"{m}|{r['lease']}|{r['tenant']}", dict(o["days"].get(r["due"], {}))
            if "told" not in d:
                s._emit(f, m, "RentStandingTold", {"lease": r["lease"], "tenant": r["tenant"], "due": r["due"], "says": "held" if d.get("over") else "soon", "channel": o["way"] or "bell",
                                                   "lang": o["lang"], "held_until": s.p.tracking.quiet_until(now, s._zone(m))}, "property-rent-standing", now)
                d["told"], told = now, told + 1
            # never sooner than the days they were promised, even when the instruction began late
            elif not d.get("over") and not d.get("left_out") and not d.get("asked") and left <= 0 and now - d["told"] >= STANDING["told_days"] * DAY and s.provider:
                key = f"rent:{m}:{r['lease']}:{r['tenant']}:{r['due']}"
                s.provider(o["ref"], key)                                     # the same key is never collected twice; paid only when the provider says so
                s._emit(f, m, "RentStandingAsked", {"lease": r["lease"], "tenant": r["tenant"], "due": r["due"], "key": key}, "property-rent-standing", now)
                d["asked"], asked = now, asked + 1
            else:
                continue
            s.orders.put(k, {**dict(s.orders[k]), "days": {**s.orders[k]["days"], r["due"]: d}})
        return {"told": told, "asked": asked, "why": "the tenant's own instruction: told days before, asked for once on the day"} if told or asked else None


def register(flow, platform):
    pc = platform.property = PropertyCloud(platform)
    flow.handle("property-repair-report-to-owner", pc.repair_told)
    flow.handle("property-rent-due-reminder", pc.rent_due)
    flow.handle("property-rent-standing", pc.rent_standing)
    return pc
