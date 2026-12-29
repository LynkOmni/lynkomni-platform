"""What other LynkOmni services tell a health place by themselves (MED, blueprint section 121; catalog/connections.v1.json booking-health,
hr-health and stock-health). It reads their events only, never their storage, and only where the owner switched the link on. Before
anything passes, the owner or the clinical lead says which of the health place's own things belongs to which of theirs: the place, a
member of staff, a medicine, a customer. What is not paired is left alone and never guessed. Nothing says why a person comes, why
somebody is absent or what a customer buys. A failure here never stops the other service: it is kept and tried again each minute."""
import json
import logging

LINK = {"BookingConfirmed": "booking-health", "BookingCancelled": "booking-health", "BookingCheckedIn": "booking-health", "BookingNoShow": "booking-health",
        "LeaveRequested": "hr-health", "LeaveAnswered": "hr-health", "LeaveCancelled": "hr-health", "StockReceived": "stock-health"}
KINDS = ("booking_place", "staff", "item", "customer")
KEEP = 7 * 86400                                              # a fact that cannot be read for a week is let go
MAY = {"customer": ("owner", "clinical_lead", "reception", "nurse", "doctor")}


class HealthLinks:
    def __init__(s, platform):
        s.p, s.db = platform, platform.c.store.db
        s.db.executescript("""
        create table if not exists hl_pairs(m text, kind text, theirs text, place text, ours text, primary key(m, kind, theirs));
        create table if not exists hl_leave(m text, request text, staff text, first text, last text, primary key(m, request));
        create table if not exists hl_in(n integer primary key autoincrement, m text, type text, payload text, at integer);""")
        platform.c.store.observers.append(s._observe)
        platform.flow.on_tick.append(lambda kind, subjects, now: (s.flush(), [])[1] if kind == "minutely" else [])

    @property
    def a(s):
        return s.p.health_auto

    def pair(s, place, by, kind, theirs, ours="", now=None):
        """`theirs` is the other service's own reference. One of theirs belongs to one place only; pairing it again moves it."""
        t = int(now if now is not None else s.p.health.now())
        if kind not in KINDS or not str(theirs).strip():
            raise ValueError("unknown kind")
        if s.p.health.role_at(place, by, t) not in MAY.get(kind, ("owner", "clinical_lead")):
            raise PermissionError("role")
        if kind == "staff" and s.p.health.role_at(place, ours, t) is None:
            raise KeyError("nobody with that name works here now")
        if kind == "customer" and not s.p.health._record(place, ours):
            raise KeyError("no such person here")
        if kind == "item" and not str(ours).strip():
            raise ValueError("which medicine")
        s.db.execute("insert or replace into hl_pairs values(?,?,?,?,?)", (s.a._merchant(place), kind, theirs, place, s.a._box(place, {"ours": ours})))
        s.db.commit()

    def unpair(s, place, by, kind, theirs, now=None):
        t = int(now if now is not None else s.p.health.now())
        if s.p.health.role_at(place, by, t) not in MAY.get(kind, ("owner", "clinical_lead")):
            raise PermissionError("role")
        s.db.execute("delete from hl_pairs where m=? and kind=? and theirs=? and place=?", (s.a._merchant(place), kind, theirs, place))
        s.db.commit()

    def _pair(s, m, kind, theirs):
        r = s.db.execute("select place, ours from hl_pairs where m=? and kind=? and theirs=?", (m, kind, theirs)).fetchone()
        return (r[0], s.a._unbox(r[0], r[1])["ours"]) if r else (None, None)

    # ---- the other services' log
    def _observe(s, m, type_, payload, ts):
        link = LINK.get(type_)
        if not link or not s.p.shared.link_on(m, link):
            return
        s.db.execute("insert into hl_in(m, type, payload, at) values(?,?,?,?)", (m, type_, json.dumps(payload), int(s.p.health.now())))
        s.db.commit()
        s.flush()

    def flush(s):
        waits = set()                                          # what happened to one booking or request stays in its order
        for n, m, type_, payload, at in s.db.execute("select n, m, type, payload, at from hl_in order by n").fetchall():
            d = json.loads(payload)
            of = (m, d.get("booking_id") or d.get("request_id") or d.get("stock_receipt_id"))
            if of in waits:
                continue
            try:
                if s.p.shared.link_on(m, LINK[type_]):         # switched off meanwhile: nothing more passes
                    getattr(s, "_" + LINK[type_].split("-")[0])(m, type_, d, at)
            except Exception:                                 # noqa: BLE001 - by number only; the other service goes on
                logging.getLogger("lynkomni.health").error("a fact from another service, number %s, is tried again", n)
                if s.p.health.now() - at < KEEP:
                    waits.add(of)
                    continue
            s.db.execute("delete from hl_in where n=?", (n,))
        s.db.commit()

    def reminds(s, m, booking_id):
        """LynkBooking asks before its own reminder, so one visit is never reminded twice: true once the health place does it."""
        for place in s.a.places(m):
            b = s.a._fact(place, "BookingMade", booking_id)
            if b and s.db.execute("select 1 from ha_ways where ref=?", (b["who"],)).fetchone():
                return True
        return False

    def _booking(s, m, type_, d, at):
        from datetime import datetime, timezone
        bid = d["booking_id"]
        if type_ == "BookingConfirmed":
            place, _ = s._pair(m, "booking_place", d["place_id"])
            if place is None or d["kind"] != "appointment":
                return
            mine, p = s._pair(m, "customer", d.get("customer_id"))
            who = s.a.ref(place, p) if mine == place else s.a.ref(place, "customer", d.get("customer_id") or bid)
            starts = int(datetime.strptime(d["starts_at"][:19], "%Y-%m-%dT%H:%M:%S").replace(tzinfo=timezone.utc).timestamp())
            s.a.fact(place, "BookingMade", bid, at, who=who, at=starts, important=any(x["who"] == who for x in s.a._facts(place, "DateDue")))
            return
        for place in s.a.places(m):
            b = s.a._fact(place, "BookingMade", bid)
            if b is None:
                continue
            if type_ == "BookingCancelled" and d["by"] == "customer":
                s.a.fact(place, "BookingCancelled", bid, at, at=b["at"])
            else:                                             # called off by the place itself: nobody is offered that hour
                s.a._drop(place, "BookingMade", bid)
            if type_ == "BookingNoShow":
                s.a.fact(place, "VisitMissed", bid, at, who=b["who"], important=bool(b.get("important")))

    def _hr(s, m, type_, d, at):
        if type_ == "LeaveRequested":                          # the kind of leave is never read: it may say that somebody is ill
            if s._pair(m, "staff", d["staff_id"])[0]:
                s.db.execute("insert or replace into hl_leave values(?,?,?,?,?)", (m, d["request_id"], d["staff_id"], d["first_day"], d["last_day"]))
            return
        r = s.db.execute("select staff, first, last from hl_leave where m=? and request=?", (m, d["request_id"])).fetchone()
        place, person = s._pair(m, "staff", r[0]) if r else (None, None)
        if place is None:
            return
        role = s.p.health.role_at(place, person, at)
        if type_ == "LeaveAnswered" and d["answer"] == "approved" and role:
            s.a.fact(place, "StaffAbsent", d["request_id"], at, role=role, day=r[1], last=r[2])
        else:
            s.a._drop(place, "StaffAbsent", d["request_id"])
            s.a._closed(place, "find_cover", d["request_id"], "leave")
            s.db.execute("delete from hl_leave where m=? and request=?", (m, d["request_id"]))

    def _stock(s, m, type_, d, at):
        by = {}
        for l in d["lines"]:
            place, item = s._pair(m, "item", l["product_id"])
            if place:
                by.setdefault(place, []).append((item, l["quantity_milli"]))
        for place, lines in by.items():
            whole = [{"item": i, "qty": q // 1000} for i, q in lines if q % 1000 == 0 and q > 0]
            s.a.fact(place, "DeliveryArrived", d["stock_receipt_id"], at, supplier="lynkstock", lines=whole, unclear=len(lines) - len(whole))
