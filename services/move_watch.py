"""The cloud's watch over flights and voyages, and the state LynkMotion reports for its trackers (section 7B; LOCATION UPDATE 91.3,
TRACKING UPDATE 72.2). An aircraft or a vessel that goes silent cannot raise its own alarm, so the deadline of its plan is watched
here: each late step is written once, told to the desk, then to the contacts named in the plan, and the last one says that a
person must call the rescue service. LynkOmni never calls one by itself.

A flight counts as late whether or not its take-off was ever heard: a plan that is neither landed nor cancelled by its deadline is
raised. No event here carries a position, a name or a contact: contacts are references into the PII vault."""
import json, os, time, uuid

from services.improvements import Table
from services.tracking import epoch, register as tracking_register

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def _load(name):
    with open(os.path.join(ROOT, "catalog", name), encoding="utf-8") as f:
        return json.load(f)


FLIGHT, VOYAGE = _load("flights.v1.json")["flight"], _load("voyages.v1.json")["voyage"]
LATE = {"flight": (FLIGHT["late_steps_s"], FLIGHT["late_tells"]), "voyage": (VOYAGE["late_steps_s"], VOYAGE["late_tells"])}
KINDS = {k["id"]: k for k in tracking_register()["kinds"] if k["id"] in ("voyage", "flight", "unit_service", "unit_document", "theft_recovery")}
STATES = {i: [r["state"] for st in k["steps"] for r in st["on"] if "state" in r] for i, k in KINDS.items()}
ENDS = {i: {r["state"] for st in k["steps"] if st.get("terminal") for r in st["on"] if "state" in r} for i, k in KINDS.items()}
MAX_CONTACTS = 5


class MoveWatch:
    def __init__(s, flow, platform):
        s.f, s.p = flow, platform
        s.items = Table(platform.c.store.db, "mv_watch")           # business|kind|record -> {"deadline", "state", "said", "desk", "contacts"}
        platform.c.store.observers.append(s._follow)
        flow.handle("flight-late-told", s.told_flight)
        flow.handle("voyage-late-told", s.told_voyage)
        flow.on_tick.append(s._clock)

    @staticmethod
    def _new():
        return {"deadline": None, "state": None, "said": 0, "desk": [], "contacts": []}

    def _item(s, m, kind, record):
        k = f"{m}|{kind}|{record}"
        if k not in s.items:
            s.items.put(k, s._new())
        return s.items[k]

    def _follow(s, m, type_, p, ts):
        if type_ == "FlightPlanFiled":                            # the same flight filed again is a new deadline: the watch starts over
            x = s._item(m, "flight", p["flight_id"]); due = int(epoch(p["deadline"]))
            if x["deadline"] != due:
                x["deadline"], x["said"] = due, 0
        elif type_ == "TheftModeOn":                              # each time theft mode is switched on is one recovery, ended by switching it off
            k = f"{m}|theft|{p['subject_id']}"; n = (s.items.get(k) or {"n": 0})["n"]
            rec = lambda i: str(uuid.uuid5(uuid.NAMESPACE_URL, f"{k}|{i}"))
            if p["on"] and s._item(m, "theft_recovery", rec(n))["state"] != "on":
                s.state(m, "theft_recovery", rec(n), "on")
            elif not p["on"] and (s.items.get(f"{m}|theft_recovery|{rec(n)}") or {}).get("state") == "on":
                s.state(m, "theft_recovery", rec(n), "off")
                s.items.put(k, {**s._new(), "n": n + 1})

    # ---- what LynkMotion reports -----------------------------------------------------------------------------------------------------
    def state(s, m, kind, record, state, deadline=None, now=None):
        """A voyage, flight, service or paper changed state. An ended one never moves again; only the watch says 'overdue'."""
        if kind not in KINDS or state not in STATES[kind] or state == "overdue":
            raise ValueError("not a state this kind has")
        r = s.p.tracking.t.recs.get((kind, record))
        if r and r["owner"] != m:
            raise ValueError("no such record at this business")         # another business's tracker is never moved
        x = s._item(m, kind, record)
        if x["state"] in ENDS[kind]:
            return False
        if deadline is not None:
            if kind not in LATE or type(deadline) is not int:
                raise ValueError("a deadline in whole seconds, for a flight or a voyage")
            if x["deadline"] != deadline:
                x["deadline"], x["said"] = deadline, 0
        if x["state"] == state:
            return False
        x["state"] = state
        s._say(m, kind, record, state, now)
        return True

    def _say(s, m, kind, record, state, now=None):
        s.p.c.store.append(m, "server", f"{kind}.state", {KINDS[kind]["key"]: record, "state": state}, ts=int(time.time() if now is None else now))

    def tell(s, m, kind, record, desk=(), contacts=()):
        """Who is told when it is late: people of the business, and the adults named in the plan (vault references, never a contact)."""
        if kind not in LATE or len(contacts) > MAX_CONTACTS:
            raise ValueError(f"a flight or a voyage, with at most {MAX_CONTACTS} contacts")
        x = s._item(m, kind, record); x["desk"], x["contacts"] = list(desk), list(contacts)

    # ---- time passing ----------------------------------------------------------------------------------------------------------------
    def _clock(s, kind, subjects, now):
        if kind == "minutely":
            for m in subjects:
                s.watch(m, now)
        return []

    def watch(s, m, now):
        """Writes each late step once, even for one that was never heard from again. Several steps missed at once are all written."""
        now, out = int(now), []
        for k, x in list(s.items.items()):
            who, kind, record = k.split("|", 2)
            if who != m or kind not in LATE or x["deadline"] is None or x["state"] in ENDS[kind]:
                continue
            steps, tells = LATE[kind]
            late = now - x["deadline"]
            while x["said"] < len(steps) and late >= steps[x["said"]]:
                step = tells[x["said"]]; x["said"] = x["said"] + 1
                if kind == "flight":
                    s.p.cloud.event(m, "FlightOverdue", {"flight_id": record, "step": step, "late_s": late}, now=now)
                else:
                    s._say(m, "voyage", record, "overdue", now)
                    s.p.cloud.signal(m, "VoyageLate", {"voyage_id": record, "step": step, "late_s": late}, now=now)
                out.append({"kind": kind, "record": record, "step": step, "late_s": late})
        return out

    def _told(s, m, kind, record, p, aid, now):
        x, step = s._item(m, kind, record), p["step"]
        people = x["contacts"] if step == "contacts" else x["desk"]
        s.f.emit(m, "AlertSent", {"kind": f"{kind}_late", "ref": record, "detail": {"step": step, "late_s": p["late_s"]}}, aid, now)
        for who in people:
            s.p.notifier.notify("craft_late", who, f"{kind}:{record}:{x['deadline']}:{step}", now, business=m, record=record)
        return {"step": step, "told": len(people), "why": "the deadline of the plan passed with no arrival; the desk is told first, then the contacts in the plan, and the last step says that a person must call the rescue service"}

    def told_flight(s, f, m, p, now):
        return s._told(m, "flight", p["flight_id"], p, "flight-late-told", int(now))

    def told_voyage(s, f, m, p, now):
        return s._told(m, "voyage", p["voyage_id"], p, "voyage-late-told", int(now))


def register(flow, platform):
    platform.move_watch = MoveWatch(flow, platform)
    return platform.move_watch
