"""The fifty automations of the health service (MED, blueprint section 121; the locked plan of 24 December 2026), registered in
catalog/automations.v1.json and run by LynkFlow on core/health_automations.py.

It follows the record (services/health.py) and the letters between organisations by itself; what no record says (a booking, an absent
nurse, a warm fridge) is told to it by the service that knows, as one of the facts of catalog/health-automations.v1.json. Nothing here
diagnoses, prescribes, refuses care or moves money. What a person must do is a task that stays until somebody says it was done. An
event never holds a name, an illness, a medicine or a result: only a record's own tracking word. The details of a task are kept
encrypted beside it, for the staff of that place only."""
import json
import re
import secrets
from datetime import datetime, timedelta, timezone

from core import health_cloud as H
from core import health_automations as R
from merchant.cloud import SIGNALS

RULES, T, DAY = R.RULES, R.T, 86400
WORD = re.compile(r"^[\w.:|-]{1,64}$")
LEAD = ("owner", "clinical_lead")
WAYS = {"push": "push", "chat": "push", "email": "email", "sms": "text"}   # a health message in LynkChat is only the app's own notice


class HealthAutomations:
    def __init__(s, flow, platform):
        s.f, s.p = flow, platform
        s.db = platform.c.store.db
        s.db.executescript("""
        create table if not exists ha_refs(k text primary key, ref text unique);
        create table if not exists ha_ways(ref text primary key, channel text, lang text, survey integer);
        create table if not exists ha_facts(place text, kind text, ref text, at integer, box blob, primary key(place, kind, ref));
        create table if not exists ha_tasks(id text primary key, place text, kind text, role text, ref text, due integer, made integer, ring integer, next integer, calls integer, box blob, done text, unique(place, kind, ref));
        create table if not exists ha_out(id text primary key, m text, person text, what text, channel text, lang text, due integer, at integer);
        create table if not exists ha_once(k text primary key);""")
        s._memo = None
        platform.health.followers.append(s._follow)
        platform.health.on_erase.append(s._erased)
        for aid, fn in s.handlers().items():
            flow.handle(aid, fn)
        flow.on_tick.append(s._clock)

    # ---- plumbing
    @property
    def h(s):
        return s.p.health

    def _once(s, *key):
        k = "|".join(map(str, key))
        if s.db.execute("select 1 from ha_once where k=?", (k,)).fetchone():
            return False
        s.db.execute("insert into ha_once values(?)", (k,))
        return True

    def ref(s, *key):
        """A record's own tracking word: random, so that nobody can work back to the person."""
        k = "|".join(map(str, key))
        r = s.db.execute("select ref from ha_refs where k=?", (k,)).fetchone()
        if not r:
            r = (f"R{secrets.token_hex(6)}",)
            s.db.execute("insert into ha_refs values(?,?)", (k, r[0]))
        return r[0]

    def _of(s, place, ref):
        """The whole record behind a tracking word, in the order it was written."""
        r = s.db.execute("select k from ha_refs where ref=?", (ref,)).fetchone()
        return s.h._record(place, r[0].split("|", 1)[1]) if r else []

    def _rows(s, place, now):
        """Every entry of a place, read once for all the daily ones of the same moment."""
        if not s._memo or s._memo[:2] != (place, now):
            s._memo = (place, now, [o for _, o in s.h._rows(place)])
        return s._memo[2]

    def _erased(s, place, people):
        """A record was erased: its tasks, its way to be told and its tracking word go too."""
        for p in people:
            ref = s.ref(place, p)
            for i, f, b in s.db.execute("select id, ref, box from ha_tasks where place=?", (place,)).fetchall():
                d = s._unbox(place, b)
                if f == ref or d.get("p") == p:
                    s.db.execute("delete from ha_tasks where id=?", (i,))
                elif p in (d.get("people") or []):
                    s.db.execute("update ha_tasks set box=? where id=?", (s._box(place, {**d, "people": [x for x in d["people"] if x != p]}), i))
            s.db.execute("delete from ha_ways where ref=?", (ref,))
            s.db.execute("delete from ha_out where person=?", (ref,))
            s.db.execute("delete from ha_refs where ref=?", (ref,))
        s._memo = None

    def _box(s, place, d):
        return s.h._lock(f"auto/{place}", json.dumps(d, sort_keys=True))

    def _unbox(s, place, b):
        return json.loads(s.h._open(f"auto/{place}", b) or "{}")

    def places(s, m):
        return [p for p, in s.db.execute("select place from hc_places where merchant=? order by rowid", (m,))]

    def _merchant(s, place):
        r = s.db.execute("select merchant from hc_places where place=?", (place,)).fetchone()
        return r[0] if r else place                            # an insurer or a supplier is its own subject

    def _local(s, m, t):
        from zoneinfo import ZoneInfo
        from merchant.automations import _tz
        try:
            z = ZoneInfo(_tz(s.p.business, m))
        except Exception:
            z = timezone.utc
        return datetime.fromtimestamp(t, z)

    def _signal(s, m, type_, payload, aid, now):
        if set(payload) - set(SIGNALS[type_]["payload"]):
            raise ValueError(f"{type_} is not a signal as written")
        return s.f.emit(m, type_, payload, aid, now)

    def hears(s, ref, channel, lang="en", survey=False):
        """The way a person chose. Without one nothing is sent."""
        if channel not in ("push", "email", "sms", "chat"):
            raise ValueError("a way the person chose: push, email, sms or chat")
        s.db.execute("insert or replace into ha_ways values(?,?,?,?)", (ref, channel, lang, int(survey)))

    def _tell(s, m, who, what, aid, now, **more):
        from merchant.automations import _tz
        if what not in RULES["says"]:
            raise ValueError("only the neutral words of the register")
        w = s.db.execute("select channel, lang from ha_ways where ref=?", (who,)).fetchone()
        return s._put(m, m, who, what, aid, now, w[0], w[1], s.p.tracking.quiet_until(now, _tz(s.p.business, m)), **more) if w else 0

    def _put(s, subject, business, who, what, aid, now, channel, lang, held, **more):
        """The fact goes into the log, and the message waits in its own table until quiet hours end, also when the server stops meanwhile."""
        s._signal(subject, "HealthTold", {"what": what, "record": who, "channel": channel, "lang": lang, "held_until": held, **more}, aid, now)
        s.db.execute("insert into ha_out values(?,?,?,?,?,?,?,?)", (secrets.token_hex(8), business, who, what, channel, lang, held or now, more.get("late") or more.get("at")))
        s._send(now)
        return 1

    def _send(s, now):
        """Through the one message engine, by the way the person chose and no other. What is past by then is not sent any more."""
        for i, m, who, what, channel, lang, at in s.db.execute("select id, m, person, what, channel, lang, at from ha_out where due<=? order by due, rowid", (now,)).fetchall():
            s.db.execute("delete from ha_out where id=?", (i,))
            if at is not None and at <= now and what in RULES["past"]:
                continue
            s.p.notifier.notify(f"health_{what}", who, f"health:{i}", now, lang=lang or "en", business=m, consent=what == "survey", contacts=("bell", WAYS[channel]))

    # ---- tasks: what a person must do stays until somebody says it was done
    def task(s, place, kind, role, ref, aid, now, due=None, ring=None, **detail):
        old = s.db.execute("select id, done from ha_tasks where place=? and kind=? and ref=?", (place, kind, ref)).fetchone()
        if old and old[1] is None:
            return old[0]
        i = f"HT-{secrets.token_hex(6)}"
        s.db.execute("delete from ha_tasks where place=? and kind=? and ref=?", (place, kind, ref))
        s.db.execute("insert into ha_tasks values(?,?,?,?,?,?,?,?,?,?,?,null)", (i, place, kind, role, ref, due, now, ring, now + ring if ring else None, 1 if ring else 0, s._box(place, detail)))
        s._signal(s._merchant(place), "HealthTask", {"task": i, "kind": kind, "role": role, "record": ref, "due": due, "calls": 1 if ring else 0}, aid, now)
        return i

    def _role(s, place, by, now):
        return s.h.role_at(place, by, now) or (("insurer") if s.db.execute("select 1 from hc_orgs where org=?", (place,)).fetchone() else None)

    def tasks(s, place, by, now):
        """What waits for this person: their own role's, and everything for the owner and the clinical lead."""
        role = s._role(place, by, now)
        if role is None:
            raise PermissionError("role")
        out = [{"id": i, "kind": k, "role": r, "record": f, "due": d, "made": a, "calls": c, **s._person(place, f), **s._unbox(place, b)} for i, k, r, f, d, a, c, b in
               s.db.execute("select id, kind, role, ref, due, made, calls, box from ha_tasks where place=? and done is null order by ring is null, coalesce(due, made), made", (place,)) if r == role or role in LEAD]
        return [x for x in out if x.get("by") != by]           # a question about somebody is never shown to that person

    def _person(s, place, ref):
        """The person of this place behind a tracking word, for the place's own staff; the name itself stays on their devices."""
        r = s.db.execute("select k from ha_refs where ref=?", (ref,)).fetchone()
        p = r[0].split("|", 1)[1] if r and r[0].startswith(f"{place}|") else ""
        return {"p": p} if p and "|" not in p else {}

    def finish(s, place, by, task, note, now):
        if not str(note or "").strip():
            raise ValueError("note")
        x = next((t for t in s.tasks(place, by, now) if t["id"] == task), None)
        if x is None:
            raise KeyError("unknown")
        if x["kind"] == "critical_result":
            raise PermissionError("answer")                    # only a clinician's answer in the record ends these calls
        s.db.execute("update ha_tasks set done=?, next=null, box=? where id=?", (by, s._box(place, {**{k: v for k, v in x.items() if k not in ("id", "kind", "role", "record", "due", "made", "calls", "p")}, "note": str(note).strip()}), task))
        s.p.cloud.signal(s._merchant(place), "HealthTaskDone", {"task": task, "kind": x["kind"]}, now=now)
        s.db.commit()

    def waits(s, place, kind, ref):
        return s.db.execute("select 1 from ha_tasks where place=? and kind=? and ref=? and done is null", (place, kind, ref)).fetchone() is not None

    def closed(s, place, kind, ref, by):
        s.db.execute("update ha_tasks set done=?, next=null where place=? and kind=? and ref=? and done is null", (by, place, kind, ref))

    # ---- what no record says
    def fact(s, place, kind, ref, now, **d):
        """One fact from the service that knows. Only the register's own fields, and never free words."""
        fields = RULES["facts"].get(kind)
        if fields is None or set(d) - set(fields) or not WORD.match(str(ref)):
            raise ValueError("not a fact of the register")
        for k, v in d.items():
            if k not in ("batches", "lines", "works") and not (v is None or isinstance(v, (bool, int)) or (isinstance(v, str) and WORD.match(v))):
                raise ValueError(f"{k}: a whole number or one plain word")
        if not s.db.execute("select 1 from hc_places where place=?", (place,)).fetchone():
            raise KeyError("no place with that id")
        s.db.execute("insert or replace into ha_facts values(?,?,?,?,?)", (place, kind, ref, now, s._box(place, d)))
        s.db.commit()
        if kind == "BookingCancelled":                         # nobody is reminded of a visit that was called off
            s._drop(place, "BookingMade", ref)
        if kind == "HomeVisitStarted":
            s._drop(place, "HomeVisitOnWay", ref)
        return s._event(place, f"Health{kind}", f"{kind}:{ref}:{now}", now, ref=ref)

    def _facts(s, place, kind):
        return [{"ref": r, "said": a, **s._unbox(place, b)} for r, a, b in s.db.execute("select ref, at, box from ha_facts where place=? and kind=? order by at, ref", (place, kind)).fetchall()]

    def _fact(s, place, kind, ref):
        return next((f for f in s._facts(place, kind) if f["ref"] == ref), None)

    def _drop(s, place, kind, ref):
        s.db.execute("delete from ha_facts where place=? and kind=? and ref=?", (place, kind, ref))

    def _event(s, place, type_, key, now, **payload):
        return s.f.on_event(s._merchant(place), {"id": f"health:{place}:{key}", "type": type_, "payload": {"place": place, **payload}}, now=now)

    # ---- following the record and the letters
    def _follow(s, what, *x, now):
        (s._entry if what == "entry" else s._letter)(*x, now)

    def _entry(s, place, op, now):
        k, d = op["kind"], op["d"]
        who = s.ref(place, op["p"]) if op["p"] else None
        go = lambda type_, **more: s._event(place, type_, op["id"], now, record=who, entry=op["id"], **more)
        if (k == "signs" and d.get("colour") == "red") or (k == "home_check" and d.get("danger")):
            go("HealthDangerSign")
        elif k == "result":
            go("HealthCriticalResult" if d.get("critical") else "HealthResultReleased", order=d.get("order"))
        elif k == "answered" and d.get("what") == "going":     # somebody is on the way: silence for as long as the shared rule allows
            s.db.execute("update ha_tasks set next=? where place=? and kind='critical_result' and ref=? and done is null", (now + 60 * s._quiet(), place, str(d.get("order"))))
        elif k == "answered" and d.get("what") == "done":
            s.closed(place, "critical_result", str(d.get("order")), op["by"])
            go("HealthResultReleased", order=d.get("order"))
        elif k == "hold":
            go("HealthBatchHeld")
        elif k == "bed_clean":
            go("HealthBedClean")
        elif k == "ward_may_leave":
            go("HealthMayLeave")
        elif k == "seen":
            go("HealthVisitClosed")
        elif k == "discharged":
            go("HealthDischarged")
        elif k in ("appt", "appt_off"):
            s._appointment(place, op, who, now)
        s.db.commit()

    def _appointment(s, place, op, who, now):
        """The place's own calendar: a time that stands is reminded of like any booking; one that moved or was called off is not."""
        d = op["d"]
        one = op["id"] if op["kind"] == "appt" else str(d.get("appt"))
        here = s.h._record(place, op["p"]) if op["p"] else []
        if op["kind"] == "appt":
            if type(d.get("at")) is not int or d["at"] * 60 <= now:
                return
            if d.get("moves"):
                s._drop(place, "BookingMade", str(d["moves"]))
            if any((o["kind"] == "appt_off" and o["d"].get("appt") == one) or (o["kind"] == "appt" and o["d"].get("moves") == one) for o in here):
                return                                         # another tablet already called it off or moved it
            s.fact(place, "BookingMade", one, now, who=who, at=d["at"] * 60, important=any(x["who"] == who for x in s._facts(place, "DateDue")))
            return
        b = s._fact(place, "BookingMade", one)
        if b is None:
            return
        if d.get("why") == "person":
            s.fact(place, "BookingCancelled", one, now, at=b["at"])
            return
        s._drop(place, "BookingMade", one)
        if d.get("why") == "missed":
            s.fact(place, "VisitMissed", one, now, who=b["who"], important=bool(b.get("important")))
        elif b["at"] > now:                                    # called off by the place: the person hears it, and nobody is offered that hour
            s._tell(s._merchant(place), b["who"], "appointment_off", "health-booking-made", now)

    @staticmethod
    def _quiet():
        from core.health_cloud import CARE
        return CARE["chase"]["quiet_minutes"]

    def _letter(s, kind, lid, place, other, state, x, now):
        if kind == "claim":
            key = f"claim:{lid}:{len(x['history'])}"
            name = {"refused": "HealthClaimRefused", "asked": "HealthClaimAsked"}.get(state)
            if name:
                s._event(place, name, key, now, claim=lid, insurer=other)
            if state in ("approved", "part_approved", "refused"):
                s._event(place, "HealthClaimDecided", f"d{key}", now, claim=lid, insurer=other)
        s.db.commit()

    # ---- time passing
    def _clock(s, kind, subjects, now):
        now = int(now)
        if kind == "minutely":
            s.h.flush(now)
            s._ring(now)
            s._send(now)
        if kind == "hourly":
            for m in subjects:
                for place in s.places(m):
                    s._missed_long(m, place, now)
        s.db.commit()
        return []

    def _ring(s, now):
        """A call for somebody's safety goes on until a person says what was done, one role higher after each two calls."""
        for i, place, kind, role, ref, ring, calls in s.db.execute("select id, place, kind, role, ref, ring, calls from ha_tasks where done is null and next is not null and next<=?", (now,)).fetchall():
            calls += 1
            if calls > T["critical_up_after"] and role != "clinical_lead":
                role = "clinical_lead"
            s.db.execute("update ha_tasks set calls=?, next=? where id=?", (calls, now + ring, i))   # the first role keeps it on their list too
            aid = "health-critical-result" if kind == "critical_result" else "health-fridge-alarm"
            s._signal(s._merchant(place), "HealthTask", {"task": i, "kind": kind, "role": role, "record": ref, "due": None, "calls": calls}, aid, now)

    def _missed_long(s, m, place, now):
        for f in s._facts(place, "VisitMissed"):
            if f.get("important") and now - f["said"] >= T["missed_task_after_s"]:
                if not any(b["who"] == f["who"] and b["at"] > now for b in s._facts(place, "BookingMade")):
                    s.task(place, "missed_visit", "nurse", f["who"], "health-missed-visit", now)
                s._drop(place, "VisitMissed", f["ref"])

    # ---- the handlers: each answers None when there is nothing to do
    def handlers(s):
        from services.flow import REGISTER
        out = {}
        for aid, a in REGISTER.items():
            if a["area"] == "Health":
                fn = getattr(s, a["implemented_by"].split(" ")[1])
                each = a["trigger"].startswith("schedule:")
                out[aid] = (lambda fn, each: lambda f, m, p, now: s._all(fn, m, int(now)) if each else fn(m, p, int(now)))(fn, each)
        return out

    def _all(s, fn, m, now):
        """A scheduled one looks at every place of this organisation, or at the insurer itself."""
        did, why = {}, None
        for place in s.places(m) + ([m] if s.db.execute("select 1 from hc_orgs where org=?", (m,)).fetchone() else []):
            r = fn(m, place, now)
            if r:
                why = r.pop("why")
                for k, v in r.items():
                    did[k] = did.get(k, 0) + v if isinstance(v, int) else did.get(k, []) + v
        return {**did, "why": why} if why else None

    # people and their visits
    def reminders(s, m, place, now):
        told, offered = 0, 0
        for b in s._facts(place, "BookingMade"):
            step = R.step_due(b["at"], now, T["booking_before_s"], [x for x in T["booking_before_s"] if s.db.execute("select 1 from ha_once where k=?", (f"book|{place}|{b['ref']}|{b['at']}|{x}",)).fetchone()])
            if step and s._once("book", place, b["ref"], b["at"], step):
                told += s._tell(m, b["who"], "appointment", "health-booking-reminder", now, at=b["at"], ticket=b.get("ticket"))
        for c in s._facts(place, "BookingCancelled"):
            wait = sorted(s._facts(place, "WaitingForPlace"), key=lambda w: (w["since"], w["ref"]))
            if c["at"] > now and wait and s._tell(m, wait[0]["who"], "place_offered", "health-booking-reminder", now, at=c["at"]):
                offered += 1
                s._drop(place, "WaitingForPlace", wait[0]["ref"])
            if c["at"] <= now or wait:
                s._drop(place, "BookingCancelled", c["ref"])
        return {"told": told, "offered": offered, "why": "an appointment is a day or two hours away, or a place became free and is offered to who has waited longest"} if told or offered else None

    def missed(s, m, p, now):
        f = s._fact(p["place"], "VisitMissed", p["ref"])
        return {"told": s._tell(m, f["who"], "appointment_missed", "health-missed-visit", now), "why": "a visit was missed; one gentle word now, and a task for staff after a day when the care is important"}

    def dates(s, m, place, now):
        told = tasks = 0
        for f in s._facts(place, "DateDue"):
            days = [x * DAY for x in T["due_before_days"]]
            step = R.step_due(f["at"], now, days, [x for x in days if s.db.execute("select 1 from ha_once where k=?", (f"due|{place}|{f['ref']}|{x}",)).fetchone()])
            if step and s._once("due", place, f["ref"], step):
                told += s._tell(m, f["who"], "visit_due", "health-date-due", now, at=f["at"])
            if now >= f["at"] + T["due_task_after_days"] * DAY and s._once("duetask", place, f["ref"]):
                s.task(place, "date_passed", "community", f["who"], "health-date-due", now)
                tasks += 1
        return {"told": told, "tasks": tasks, "why": "a date for mother or child is near, or passed a week ago without a visit"} if told or tasks else None

    def danger(s, m, p, now):
        return {"task": s.task(p["place"], "danger_sign", "nurse", p["record"], "health-danger-sign", now), "why": "a danger sign was written down; the person stands first in the line and the nurse in charge is told"}

    def critical(s, m, p, now):
        from core.health_cloud import not_told
        if p["order"] not in not_told(s._of(p["place"], p["record"])):
            return None                                        # a tablet that was offline brings the result and the answer together
        return {"task": s.task(p["place"], "critical_result", "doctor", str(p["order"]), "health-critical-result", now, ring=T["critical_again_s"]), "why": "a result is past the laboratory lead's limits; it calls until a person says what was done"}

    def released(s, m, p, now):
        return {"told": s._tell(m, p["record"], "message_waiting", "health-result-released", now), "why": "something is ready to read on the person's own page; a message never says what"}

    def survey(s, m, place, now):
        n, rows = 0, s._rows(place, now)
        from core.health_cloud import locked
        gone = {f["ref"] for f in s._facts(place, "Died")}
        for o in rows:
            who = s.ref(place, o["p"]) if o["kind"] == "seen" else None
            if not who or not T["survey_after_s"] <= now - o["at"] * 60 < 3 * T["survey_after_s"] or who in gone:
                continue
            day = o["at"] // 1440
            if any(x["p"] == o["p"] and x["at"] // 1440 == day and locked(x) for x in rows):
                continue
            w = s.db.execute("select survey from ha_ways where ref=?", (who,)).fetchone()
            if w and w[0] and s._once("survey", place, o["id"]):
                n += s._tell(m, who, "survey", "health-visit-survey", now)
        return {"told": n, "why": "the visit was a day ago and the person said yes to being asked"} if n else None

    def booked(s, m, p, now):
        f = s._fact(p["place"], "BookingMade", p["ref"])
        return {"told": s._tell(m, f["who"], "appointment", "health-booking-made", now, at=f["at"], ticket=f.get("ticket")), "why": "a booking was made: the ticket, the way there and how to prepare are on the person's own page"}

    def late(s, m, p, now):
        f = s._fact(p["place"], "ClinicLate", p["ref"])
        if f["minutes"] < T["late_min"]:
            return None
        n = sum(s._tell(m, b["who"], "appointment_time", "health-clinic-late", now, at=b["at"] + f["minutes"] * 60, ticket=b.get("ticket"))
                for b in s._facts(p["place"], "BookingMade") if b["at"] > now and s._local(m, b["at"]).strftime("%Y-%m-%d") == f["day"])
        return {"told": n, "why": "the clinic runs a quarter of an hour late or more; everybody who still comes today hears their new time"}

    def on_way(s, m, p, now):
        f = s._fact(p["place"], "HomeVisitOnWay", p["ref"])
        return {"told": s._tell(m, f["who"], "on_the_way", "health-home-visit-way", now, early=f["early"], late=f["late"]), "why": "the health worker is on the way; the time is shared until the visit starts, never where they are"}

    def arrival(s, place, ref):
        """The arrival time a person may still see; nothing once the visit started."""
        f = s._fact(place, "HomeVisitOnWay", ref)
        return f and {"early": f["early"], "late": f["late"]}

    def order(s, m, p, now):
        f = s._fact(p["place"], "OrderReady", p["ref"])
        return {"told": s._tell(m, f["who"], "order_delivered" if f.get("way") == "delivered" else "order_ready", "health-order-ready", now), "why": "an order can be collected or was handed over; the message never names it, and the code is on the person's own page"}

    def accepted(s, m, p, now):
        f = s._fact(p["place"], "ReferralAccepted", p["ref"])
        return {"told": s._tell(m, f["who"], "referral_date", "health-referral-accepted", now, at=f["at"]), "why": "the other place gave a date; what to bring is on the person's own page"}

    def follow(s, m, p, now):
        yes = s._fact(p["place"], "FamilyYes", p["record"])
        family = s._tell(m, yes["who"], "follow_up", "health-discharge-follow", now) if yes else 0
        return {"task": s.task(p["place"], "book_follow_up", "reception", p["record"], "health-discharge-follow", now), "family": family, "why": "somebody went home: the follow-up is prepared for a person to book, and the family hears only with the person's yes"}

    def school(s, m, p, now):
        f = s._fact(p["place"], "SchoolDay", p["ref"])
        return {"task": s.task(p["place"], "school_consent", "nurse", p["ref"], "health-school-day", now, due=f["at"]), "children": f["children"], "why": "a vaccine day is planned; the letters to the guardians wait for a person's yes"}

    def school_ask(s, place, by, ref, guardians, now):
        """After a nurse said yes to the draft. Asked again, only those who have not answered hear a reminder."""
        if s.h.role_at(place, by, now) not in ("nurse", "doctor", "clinical_lead"):
            raise PermissionError("role")
        answered = {a["ref"] for a in s._facts(place, "SchoolAnswer")}
        return sum(s._tell(s._merchant(place), g, "consent_asked", "health-school-day", now, at=s._fact(place, "SchoolDay", ref)["at"]) for g in guardians if f"{ref}|{g}" not in answered)

    def school_counts(s, place, ref):
        """What goes back to the school: counts only."""
        a = [x for x in s._facts(place, "SchoolAnswer") if x["ref"].startswith(f"{ref}|")]
        done = s._fact(place, "SchoolDone", ref)
        return {"yes": sum(bool(x["yes"]) for x in a), "no": sum(not x["yes"] for x in a), "given": done["given"] if done else 0}

    def share_ends(s, m, place, now):
        n = 0
        for account, ends in s.db.execute("select account, ends from hc_shares where place=? and ends>? and ends<=?", (place, now, now + T["share_before_days"] * DAY)).fetchall():
            if s._once("share", place, account, ends):
                s._put(account.split("#")[0], None, account.split("#")[0], "share_ending", "health-share-ending", now, "push", None, None, at=ends)
                n += 1
        return {"told": n, "why": "a place's access to a record ends soon, by itself; the person renews it or lets it stop"} if n else None

    def contact(s, m, p, now):
        """Asked by the person. Nothing goes out before they confirm the list of places."""
        to = [x for x, in s.db.execute("select place from hc_shares where account=? and ends>? order by place", (p["account"], now))]
        return {"places": len(to), "why": "you changed how to reach you; these places still have your yes and hear it once you confirm"} if to else None

    def contact_send(s, account, places, now):
        """The person confirmed. Only a place that still has their yes is asked to look; the new contact itself is read from their account."""
        ok = {x for x, in s.db.execute("select place from hc_shares where account=? and ends>?", (account, now))}
        for x in sorted(ok & set(places)):
            s.task(x, "contact_changed", "reception", s.ref("account", account), "health-contact-changed", now)
        return len(ok & set(places))

    # medicines and stock
    def _stock(s, place, now):
        """What may be used of each medicine, without held batches or those past their day, and the level the pharmacist set."""
        batch, held, level = {}, set(), {}
        for o in s._rows(place, now):
            k, d = o["kind"], o["d"]
            b = batch.get(d.get("batch"))
            if k == "batch":
                b = batch.setdefault(d["batch"], {"item": d["item"], "expiry": d["expiry"], "left": 0})
                b["left"] += d["qty"]
            elif k == "level":
                level[d["item"]] = d
            elif k == "hold":
                held.add(d["batch"])
            elif k == "let_go":
                held.discard(d["batch"])
            elif b:
                b["left"] += {"dispensed": -1, "vaccine": -1, "written_off": -1, "unpacked": 1}.get(k, 0) * d.get("qty", 0) + (d.get("diff", 0) if k == "counted" else 0)
        return batch, held, level

    def refill(s, m, place, now):
        rx, given, stopped = {}, {}, set()
        for o in s._rows(place, now):
            if o["kind"] == "rx":
                rx[o["id"]] = o
            elif o["kind"] == "dispensed":
                given[o["d"]["rx"]] = max(o["at"] * 60, given.get(o["d"]["rx"], 0))
            elif o["kind"] == "rx_answer" and o["d"].get("go") is not True:
                stopped.add(o["d"].get("rx"))
        out = 0
        for i, o in rx.items():
            again = any(x["p"] == o["p"] and x["d"]["item"] == o["d"]["item"] and x["at"] > o["at"] for x in rx.values())
            if i in given and i not in stopped and not again and R.runs_out(given[i], o["d"].get("days"), now) and s._once("refill", place, i):
                s.task(place, "refill", "pharmacist", i, "health-refill-soon", now, item=o["d"]["item"], p=o["p"])
                out += 1
        return {"drafts": out, "why": "a medicine taken every day ends in a few days; the pharmacist looks, and only a doctor prescribes"} if out else None

    def blocked(s, m, p, now):
        rows = [o for _, o in s.h._rows(p["place"])]
        batch = next(o["d"]["batch"] for o in rows if o["id"] == p["entry"])
        got = {}
        for o in rows:
            if o["d"].get("batch") == batch and o["kind"] in ("dispensed", "vaccine", "unpacked"):
                got[o["p"]] = got.get(o["p"], 0) + (-1 if o["kind"] == "unpacked" else 1) * o["d"]["qty"]
        people = sorted(q for q, n in got.items() if n > 0)
        return {"task": s.task(p["place"], "reach_people", "pharmacist", p["entry"], "health-medicine-blocked", now, batch=batch, people=people), "people": len(people), "why": "a batch is held: nothing of it leaves, and everybody who received it is listed for a person to reach"}

    def stock(s, m, place, now):
        batch, held, level = s._stock(place, now)
        lines = []
        for item, l in sorted(level.items()):
            have = sum(b["left"] for k, b in batch.items() if b["item"] == item and k not in held and b["expiry"] * 60 > now)
            if have < l["min"]:
                lines.append({"item": item, "qty": l["up_to"] - have})
        if not lines:
            s.closed(place, "order_stock", place, "stock")
            return None
        old = s.db.execute("select 1 from ha_tasks where place=? and kind='order_stock' and done is null", (place,)).fetchone()
        t = s.task(place, "order_stock", "pharmacist", place, "health-stock-low", now, lines=lines)
        return None if old else {"tasks": [t], "lines": len(lines), "why": "what may be used is under the level the pharmacist set; an order is prepared for a person to approve"}

    def delivery(s, m, p, now):
        f = s._fact(p["place"], "DeliveryArrived", p["ref"])
        return {"task": s.task(p["place"], "receive_stock", "pharmacist", p["ref"], "health-delivery-arrives", now, supplier=f["supplier"], lines=f["lines"], **({"unclear": f["unclear"]} if f.get("unclear") else {})), "lines": len(f["lines"]), "why": "a delivery is here: count it, and its batches and days are already written; the supplier's bill waits for a person"}

    def fridge(s, m, p, now):
        f = s._fact(p["place"], "FridgeAlarm", p["ref"])
        return {"task": s.task(p["place"], "fridge_alarm", "pharmacist", p["ref"], "health-fridge-alarm", now, ring=T["fridge_again_s"], batches=f["batches"]), "doses": len(f["batches"]), "why": "a medicine fridge left its range: it calls until somebody answers, and nothing in it may be used before a pharmacist has looked"}

    # beds, staff and the building
    def bed(s, m, p, now):
        wait = sorted(s._facts(p["place"], "BedWanted"), key=lambda w: (w["since"], w["ref"]))[:T["bed_offer_most"]]
        return {"task": s.task(p["place"], "give_bed", "nurse", wait[0]["ref"], "health-bed-free", now), "why": "a bed is clean and free; who has waited longest is suggested, and a person decides"} if wait else None

    def discharge(s, m, p, now):
        mine = s._of(p["place"], p["record"])
        left = {o["id"] for o in mine if o["kind"] == "rx"} - {o["d"]["rx"] for o in mine if o["kind"] == "dispensed"}
        open_ = {o["id"] for o in mine if o["kind"] == "order"} - {o["d"]["order"] for o in mine if o["kind"] == "result"}
        owed = sum(max(0, H.bill_left(mine, o["id"]) or 0) for o in mine if o["kind"] == "bill")
        return {"task": s.task(p["place"], "going_home", "nurse", p["record"], "health-discharge-bundle", now, medicines=len(left), tests=len(open_), owed_cents=owed), "why": "somebody may go home: papers, medicines, bill and follow-up are together on one list"}

    def staff_new(s, m, p, now):
        f = s._fact(p["place"], "StaffNew", p["ref"])
        lack = [k for k in ("licence_ok", "training_ok") if f.get(k) is not True]
        if lack:
            s.task(p["place"], "staff_incomplete", "owner", p["ref"], "health-staff-new", now, lack=lack)
            return None
        s.closed(p["place"], "staff_incomplete", p["ref"], "both done")
        return {"task": s.task(p["place"], "give_access", "owner", p["ref"], "health-staff-new", now, as_role=f["role"]), "why": "the licence was checked and the training is done; the owner gives access, nobody else"}

    def give_access(s, place, by, ref, now):
        """The owner confirms the draft; without both facts there is no access."""
        f = s._fact(place, "StaffNew", ref)
        if not f or f.get("licence_ok") is not True or f.get("training_ok") is not True:
            raise PermissionError("licence and training first")
        s.h.add_staff(place, ref, f["role"], by, now=now)
        s.closed(place, "give_access", ref, by)

    def absent(s, m, p, now):
        f = s._fact(p["place"], "StaffAbsent", p["ref"])
        free = [x["ref"] for x in s._facts(p["place"], "StaffFree") if x["role"] == f["role"] and x["day"] == f["day"]]
        return {"task": s.task(p["place"], "find_cover", "owner", p["ref"], "health-staff-absent", now, free=free, **({"bookings": f["bookings"]} if f.get("bookings") else {})), "free": len(free), "why": "somebody is absent; who has the same role and is free that day is suggested, and a person decides"}

    def _ending(s, place, kind, now, aid, name, role):
        n = 0
        for f in s._facts(place, kind):
            end = f.get("ends") or f.get("at")
            steps = [x * DAY for x in T["expiry_warn_days"]]
            step = R.step_due(end, now, steps, [x for x in steps if s.db.execute("select 1 from ha_once where k=?", (f"{kind}|{place}|{f['ref']}|{end}|{x}",)).fetchone()])
            if step and s._once(kind, place, f["ref"], end, step):
                s.task(place, name, role, f["ref"], aid, now, due=end)
                n += 1
        return n

    def expires(s, m, place, now):
        n = s._ending(place, "Expires", now, "health-licence-expires", "expires_soon", "owner")
        for f in s._facts(place, "Expires"):
            if now >= f["ends"] and s._once("stopped", place, f["ref"], f["ends"]):
                s.task(place, "stopped", "owner", f["ref"], "health-licence-expires", now, stops=f["stops"])
                n += 1
        return {"tasks": n, "why": "a licence or an equipment check ends soon or has ended; only the task that needs it stops"} if n else None

    def may(s, place, ref, task, now):
        """False while the licence or check behind this one task has ended. Everything else the person does goes on."""
        return not any(f["ref"] == ref and f["stops"] == task and now >= f["ends"] for f in s._facts(place, "Expires"))

    def service(s, m, p, now):
        f = s._fact(p["place"], "EquipmentDue", p["ref"])
        return {"task": s.task(p["place"], "engineer_visit", "owner", p["ref"], "health-equipment-service", now, due=f["at"], spare=f.get("spare")), "why": "equipment is due for its service; a visit and a spare are proposed"}

    def inspection(s, m, place, now):
        n = s._ending(place, "InspectionDue", now, "health-inspection-due", "book_inspection", "owner")
        return {"drafts": n, "why": "a building or fire inspection is due; its booking is prepared"} if n else None

    def queue(s, m, p, now):
        return {"task": s.task(p["place"], "open_desk", "owner", p["place"], "health-queue-over", now, waiting=p["waiting"], limit=p["limit"]), "why": "more people wait than the place's own limit; would another desk help?"} if p["waiting"] > p["limit"] else None

    def incident(s, m, p, now):
        f = s._fact(p["place"], "SafetyIncident", p["ref"])
        return {"task": s.task(p["place"], "safety_incident", "clinical_lead", p["ref"], "health-safety-incident", now, due=now + T["incident_days"] * DAY, owner=f["owner"], evidence=["what_happened", "who_was_told", "what_changes"]), "why": "a safety incident has an owner, a deadline and its evidence list; it asks what happened, never who is to blame"}

    def offline(s, m, p, now):
        f = s._fact(p["place"], "SiteOffline", p["ref"])
        return {"task": s.task(p["place"], "site_offline", "owner", p["ref"], "health-site-offline", now, keeper=f["keeper"], works=f["works"]), "why": "the internet or the power is lost; one device keeps the place running, and staff see what still works"}

    # watching, reports and recall lists
    def rise(s, m, place, now):
        by, today, n = {}, now // DAY, 0
        for f in s._facts(place, "DiseaseCount"):
            by.setdefault(f["code"], {})[f["day"]] = f["n"]
        for code, days in sorted(by.items()):
            r = R.rise(days, today)
            if r and s._once("rise", place, code, today // 7):
                s.task(place, "unusual_rise", "clinical_lead", s.ref(place, "rise", code, today // 7), "health-unusual-rise", now, code=code, this_week=r["now"], usual=r["usual"])
                n += 1
        return {"questions": n, "why": "more people than usual in seven days; a public health lead looks, and no person is named"} if n else None

    def _month(s, m, now, *key):
        """The month that ended, once, from its first day on; None on other days."""
        d = s._local(m, now)
        if not s._once("month", *key, d.strftime("%Y-%m")):
            return None
        end = d.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
        start = (end - timedelta(days=1)).replace(day=1)
        return int(start.timestamp()), int(end.timestamp()), start.strftime("%Y-%m")

    def _first_day(s, m, now):
        return s._local(m, now).day == 1

    def _counts(s, place, a, b, now):
        all_ = s._rows(place, now)
        wrong = {o["d"].get("bill") for o in all_ if o["kind"] == "bill_off"}
        rows = [o for o in all_ if a <= o["at"] * 60 < b]
        n = lambda *k: sum(o["kind"] in k for o in rows)
        return {"visits": n("arrived"), "vaccines": n("vaccine"), "red": sum(o["kind"] == "signs" and o["d"].get("colour") == "red" for o in rows),
                "billed_cents": sum(o["d"]["cents"] for o in rows if o["kind"] == "bill" and o["id"] not in wrong),
                "cash_cents": sum(o["d"]["cents"] * (1 if o["kind"] == "cash" else -1) for o in rows if o["kind"] in ("cash", "back"))}

    def ministry(s, m, place, now):
        w = s._month(m, now, "ministry", place) if s._first_day(m, now) else None
        if not w:
            return None
        c = s._counts(place, w[0], w[1], now)
        return {"tasks": [s.task(place, "ministry_return", "clinical_lead", w[2], "health-ministry-return", now, **{k: c[k] for k in ("visits", "vaccines", "red")})], "why": "the month ended; the return is worked out from the visits, as counts, for a person to read and sign"}

    def month_end(s, m, place, now):
        w = s._month(m, now, "owner", place) if s._first_day(m, now) else None
        if not w:
            return None
        risks = s.db.execute("select count(*) from ha_tasks where place=? and done is null", (place,)).fetchone()[0]
        batch, held, level = s._stock(place, now)
        low = sum(sum(b["left"] for k, b in batch.items() if b["item"] == i and k not in held and b["expiry"] * 60 > now) < l["min"] for i, l in level.items())
        staff = s.db.execute("select count(distinct person) from hc_staff where place=? and starts<=? and (ends is null or ends>?)", (place, now, now)).fetchone()[0]
        return {"tasks": [s.task(place, "month_summary", "owner", w[2], "health-month-end", now, **s._counts(place, w[0], w[1], now), low_stock=low, staff=staff, open_tasks=risks)], "why": "the month ended: one page for the owner, as counts and money, with nobody's name"}

    def sponsor(s, m, place, now):
        w = s._month(m, now, "sponsor", place) if s._first_day(m, now) else None
        by = {}
        for f in s._facts(place, "Sponsored") if w else []:
            by[f["sponsor"]] = by.get(f["sponsor"], 0) + f["visits"]
        for k, v in sorted(by.items()):
            s.task(place, "sponsor_report", "owner", f"{k}|{w[2]}", "health-sponsor-month", now, visits=R.share(v))
        return {"reports": len(by), "why": "the month ended: what a sponsor supported, as counts; a group under five is not shown"} if by else None

    def odd(s, m, place, now):
        day = now // DAY - 1
        rows = [o for o in s._rows(place, now) if o["at"] // 1440 == day]
        tie = {(o["by"], o["p"]) for o in rows if o["kind"] != "look"}
        by = {}
        for o in rows:
            if o["kind"] == "look" and not o["d"].get("glass") and (o["by"], o["p"]) not in tie:
                by.setdefault(o["by"], set()).add(o["p"])
        out = [w for w, ps in sorted(by.items()) if len(ps) >= RULES["limits"]["odd_looks"]]
        for w in out:
            s.task(place, "please_check_looks", "privacy", f"{w}|{day}", "health-odd-looks", now, by=w, records=len(by[w]))
        return {"questions": len(out), "why": "records were opened with no care tie that day; the privacy lead asks, and it is never an accusation"} if out else None

    def referrals(s, m, place, now):
        rows, n = s._rows(place, now), 0
        closed = {o["d"].get("id") for o in rows if o["kind"] == "referral_closed"}
        for o in rows:
            if o["kind"] == "referral" and o["id"] not in closed and now - o["at"] * 60 >= T["referral_days"] * DAY and s._once("ref", place, o["id"]):
                s.task(place, "referral_waits", "doctor", o["id"], "health-referral-waits", now, p=o["p"])
                if s.db.execute("select 1 from hc_places where place=?", (o["d"].get("to"),)).fetchone():
                    s.task(o["d"]["to"], "referral_waits", "reception", o["id"], "health-referral-waits", now)
                n += 1
        return {"tasks": n, "why": "a referral has had no answer for two weeks; both sides are reminded"} if n else None

    def not_seen(s, m, place, now):
        ill, last = set(), {}
        for o in s._rows(place, now):
            if o["kind"] == "field" and o["d"]["field"] == "conditions":
                (ill.add if o["d"].get("value") else ill.discard)(o["p"])
            if o["kind"] == "arrived":
                last[o["p"]] = max(o["at"], last.get(o["p"], 0))
        gone = {f["ref"] for f in s._facts(place, "Died")}
        out = [q for q in sorted(ill) if q in last and now - last[q] * 60 >= T["not_seen_days"] * DAY and s.ref(place, q) not in gone and s._once("recall", place, q, last[q])]
        for q in out:
            s.task(place, "recall_list", "nurse", s.ref(place, q), "health-not-seen", now, p=q)
        return {"people": len(out), "why": "people with a long illness have not come for half a year; they are on the recall list for a person to call"} if out else None

    # cover: the insurer decides, issues and pays
    def _claim(s, p):
        return s.h._letter("claim", p["claim"], p["place"], p["insurer"])

    def refused(s, m, p, now):
        x = s._claim(p)
        return {"task": s.task(p["place"], "claim_refused", "billing", p["claim"], "health-claim-refused", now, why=x["history"][-1]["d"].get("why")), "why": "the insurer refused a claim and said why; a named person mends it or asks them to look again"}

    def paper(s, m, p, now):
        x = s._claim(p)
        return {"task": s.task(p["place"], "claim_needs", "billing", p["claim"], "health-claim-paper", now, needs=x["history"][-1]["d"].get("why")), "why": "the insurer needs one more thing; it is named, so that nobody has to guess"}

    def decided(s, m, p, now):
        x = s._claim(p)
        last = x["history"][-1]
        if x["state"] != "refused":
            s.task(p["place"], "books_line", "billing", p["claim"], "health-claim-decided", now, cents=last["d"].get("pays"))
        return {"told": s._tell(m, s.ref(p["insurer"], "member", x["body"]["member"]), "message_waiting", "health-claim-decided", now), "why": "the insurer decided; the clinic and the member hear that there is an answer, and the books get their line once, for a person to post"}

    def notice(s, m, p, now):
        f = s._fact(p["place"], "PaymentNotice", p["ref"])
        r = s.db.execute("select cents from hc_runs where ref=? and place=?", (p["ref"], p["place"])).fetchone()
        diff = f["cents"] - (r[0] if r else 0)
        if r and diff == 0:
            return {"matched": 1, "why": "the payment agrees to the cent with the claims in it"}
        return {"matched": 0, "task": s.task(p["place"], "payment_differs", "billing", p["ref"], "health-payment-notice", now, difference_cents=diff, known=bool(r)), "why": "the payment does not agree with its claims; a person looks, and nothing is posted before"}

    def visit_bill(s, m, p, now):
        mine = s._of(p["place"], p["record"])
        came = max((o["at"] for o in mine if o["kind"] == "arrived"), default=0)
        if any(o["kind"] == "bill" and o["at"] >= came for o in mine) or not s._once("bill", p["place"], p["record"], came):
            return None
        return {"task": s.task(p["place"], "visit_bill", "billing", p["record"], "health-visit-bill", now), "why": "a visit is closed and has no bill; it is prepared with a care code only, never why the person came"}

    def contribution(s, m, place, now):
        n = 0
        for f in s._facts(place, "Contribution"):
            st = R.cover_state(f["due"], f["grace_days"], now // DAY)
            if st and (st[0] != "late" or st[1] in (f["grace_days"] - 1, 1)) and s._once("contr", place, f["ref"], f["due"], *st):
                n += s._tell(m, f["who"], "cover_due" if st[0] == "due" else "cover_late", "health-cover-contribution", now, at=f["due"] * DAY)
        return {"told": n, "why": "a contribution is due or late, by the insurer's own dates; the insurer decides what happens, never LynkOmni"} if n else None

    def limit(s, m, p, now):
        f = s._fact(p["place"], "CoverLimit", p["ref"])
        if f["limit"] <= 0 or f["used"] * 10_000 < f["limit"] * RULES["limits"]["cover_bp"] or not s._once("limit", p["place"], p["ref"], f["limit"]):
            return None
        return {"told": s._tell(m, f["who"], "cover_limit", "health-cover-limit", now), "why": "four fifths of the year's limit are used, by the insurer's figures; the member knows before the next visit"}

    def renewal(s, m, place, now):
        n = 0
        for f in s._facts(place, "CoverRenewal"):
            if 0 < f["ends"] - now <= T["renewal_before_days"] * DAY and s._once("renew", place, f["ref"], f["ends"]):
                n += s._tell(m, f["who"], "cover_renewal", "health-cover-renewal", now, at=f["ends"])
        return {"told": n, "why": "cover ends in a month; the insurer's new price and changes are on the member's own page"} if n else None

    def network(s, m, place, now):
        n = 0
        for f in s._facts(place, "NetworkLicence"):
            steps = [x * DAY for x in T["expiry_warn_days"]]
            step = R.step_due(f["ends"], now, steps, [x for x in steps if s.db.execute("select 1 from ha_once where k=?", (f"net|{place}|{f['ref']}|{f['ends']}|{x}",)).fetchone()])
            if step and s._once("net", place, f["ref"], f["ends"], step):
                s.task(place, "network_licence", "owner", f["ref"], "health-network-licence", now, due=f["ends"])
                s.task(f["insurer"], "network_licence", "insurer", s.ref(place, "licence", f["ref"]), "health-network-licence", now, due=f["ends"])
                n += 1
        return {"tasks": n, "why": "a clinic's licence ends soon; both sides know, and the insurer decides what happens"} if n else None

    def _letters(s, org, kind):
        return [(a, i, state, json.loads(s.h._open(f"letter/{a}", b))) for a, i, state, b in s.db.execute("select sender, id, state, box from hc_letters where kind=? and receiver=? order by changed", (kind, org)).fetchall()]

    def approvals(s, m, place, now):
        n = 0
        for a, i, state, x in s._letters(place, "approval"):
            if state == "asked" and now - x["history"][-1]["at"] >= T["approval_wait_s"] and s._once("appr", place, a, i, (now - x["history"][-1]["at"]) // T["approval_wait_s"]):
                s.task(place, "approval_waits", "insurer", f"{i}|{a}"[:64], "health-approval-waits", now, emergency=bool(x["body"].get("emergency")))
                n += 1
        return {"tasks": n, "why": "a clinic has waited a day for an approval; the next person at the insurer is reminded"} if n else None

    def twice(s, m, place, now):
        claims = [{"ref": f"{i}|{a}", **x["body"]} for a, i, state, x in s._letters(place, "claim")]
        out = [g for g in R.same_treatment(claims) if s._once("twice", place, *g)]
        for g in out:
            s.task(place, "same_treatment", "insurer", s.ref(place, "twice", *g), "health-same-treatment", now, claims=list(g))
        return {"questions": len(out), "why": "one treatment on one day was claimed under two numbers; a person at the insurer looks, and nothing is refused by itself"} if out else None

    def employer(s, m, p, now):
        f = s._fact(p["place"], "EmployerChange", p["ref"])
        return {"task": s.task(f["insurer"], "employer_change", "insurer", p["ref"], "health-employer-change", now, change=f["change"]), "why": "an employer adds or removes somebody; the insurer decides, and the employer never sees who was ill or why"}


def register(flow, platform):
    platform.health_auto = HealthAutomations(flow, platform)
    return platform.health_auto
