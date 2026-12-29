"""What other LynkOmni services tell a health place by themselves (MED, blueprint section 121; catalog/connections.v1.json booking-health,
hr-health and stock-health). It reads their events only, never their storage, and only where the owner switched the link on. Before
anything passes, the owner or the clinical lead says which of the health place's own things belongs to which of theirs: the place, a
member of staff, a medicine, a customer. What is not paired is left alone and never guessed. Nothing says why a person comes, why
somebody is absent or what a customer buys. A failure here never stops the other service: it is kept and tried again each minute."""
import json
import logging
from datetime import datetime, timezone

LINK = {"BookingConfirmed": "booking-health", "BookingCancelled": "booking-health", "BookingCheckedIn": "booking-health", "BookingNoShow": "booking-health",
        "LeaveRequested": "hr-health", "LeaveAnswered": "hr-health", "LeaveCancelled": "hr-health", "StockReceived": "stock-health"}
KINDS = ("booking_place", "staff", "item", "customer")
KEEP = 7 * 86400                                              # a fact that cannot be read for a week is let go
MAY = {"customer": ("owner", "clinical_lead", "reception", "nurse", "doctor"), "item": ("owner", "clinical_lead", "pharmacist")}
LEAD = ("owner", "clinical_lead")
WAITS = 30 * 86400                                            # what waits to be matched is let go after this
LINKS = tuple(dict.fromkeys(LINK.values()))


def _seconds(text):
    return int(datetime.strptime(text[:19], "%Y-%m-%dT%H:%M:%S").replace(tzinfo=timezone.utc).timestamp())


def _day(t):
    return datetime.fromtimestamp(t, timezone.utc).strftime("%Y-%m-%d")


class HealthLinks:
    def __init__(s, platform):
        s.p, s.db = platform, platform.c.store.db
        s.db.executescript("""
        create table if not exists hl_pairs(m text, kind text, theirs text, place text, ours text, primary key(m, kind, theirs));
        create table if not exists hl_not(m text, place text, kind text, theirs text, primary key(m, place, kind, theirs));
        create table if not exists hl_later(n integer primary key autoincrement, m text, kind text, theirs text, place text, type text, payload text, at integer);
        create table if not exists hl_leave(m text, request text, staff text, first text, last text, primary key(m, request));
        create table if not exists hl_in(n integer primary key autoincrement, m text, type text, payload text, at integer);""")
        platform.c.store.observers.append(s._observe)
        platform.health.on_erase.append(s._erased)
        platform.flow.on_tick.append(lambda kind, subjects, now: (s.flush(), [])[1] if kind == "minutely" else [])

    @property
    def a(s):
        return s.p.health_auto

    def pair(s, place, by, kind, theirs, ours="", now=None):
        """`theirs` is the other service's own reference. One of theirs belongs to one place only; pairing it again moves it."""
        t = int(now if now is not None else s.p.health.now())
        if kind not in KINDS or not str(theirs).strip():
            raise ValueError("unknown kind")
        if s.p.health.role_at(place, by, t) not in MAY.get(kind, LEAD):
            raise PermissionError("role")
        if kind == "staff" and s.p.health.role_at(place, ours, t) is None:
            raise KeyError("nobody with that name works here now")
        if kind == "customer" and not s.p.health._record(place, ours):
            raise KeyError("no such person here")
        if kind == "item" and not str(ours).strip():
            raise ValueError("which medicine")
        s.db.execute("insert or replace into hl_pairs values(?,?,?,?,?)", (s.a._merchant(place), kind, theirs, place, s.a._box(place, {"ours": ours})))
        s.db.execute("delete from hl_not where m=? and place=? and kind=? and theirs=?", (s.a._merchant(place), place, kind, theirs))
        # what waited for this match comes in now, in the order it happened
        m = s.a._merchant(place)
        s.db.execute("insert into hl_in(m, type, payload, at) select m, type, payload, ? from hl_later where m=? and kind=? and theirs=? order by n", (t, m, kind, theirs))
        s.db.execute("delete from hl_later where m=? and kind=? and theirs=?", (m, kind, theirs))
        s.db.commit()
        s.flush()

    def not_ours(s, place, by, kind, theirs, now=None):
        """It has nothing to do with this health place: it is asked about no more, until somebody takes that back."""
        t, m = int(now if now is not None else s.p.health.now()), s.a._merchant(place)
        if kind not in KINDS or kind == "customer":           # an appointment here always has a person
            raise ValueError("unknown kind")
        if s.p.health.role_at(place, by, t) not in MAY.get(kind, LEAD):
            raise PermissionError("role")
        s.db.execute("insert or ignore into hl_not values(?,?,?,?)", (m, place, kind, theirs))
        if set(s.a.places(m)) <= {x for x, in s.db.execute("select place from hl_not where m=? and kind=? and theirs=?", (m, kind, theirs))}:
            s.db.execute("delete from hl_later where m=? and kind=? and theirs=?", (m, kind, theirs))
        s.db.commit()

    def switch(s, place, by, link, on, now=None):
        """The owner's consent, the same switch as on the owner's own page of consents."""
        if s.p.health.role_at(place, by, int(now if now is not None else s.p.health.now())) != "owner":
            raise PermissionError("role")
        if link not in LINKS:
            raise ValueError("not a link of a health place")
        return s.p.shared.set_link(s.a._merchant(place), link, bool(on), by)

    def overview(s, place, by, now=None):
        """The page of connections: what is on, what waits to be matched and what is matched, each only for the roles that may match it."""
        t, m = int(now if now is not None else s.p.health.now()), s.a._merchant(place)
        role = s.p.health.role_at(place, by, t)
        kinds = [k for k in KINDS if role in MAY.get(k, LEAD)]
        if not kinds:
            raise PermissionError("role")
        nots = set(s.db.execute("select kind, theirs from hl_not where m=? and place=?", (m, place)).fetchall())
        wait = {}
        for kind, theirs, at_place, type_, payload, at in s.db.execute("select kind, theirs, place, type, payload, at from hl_later where m=? order by n", (m,)):
            if kind in kinds and (kind, theirs) not in nots and at_place in (None, place):
                x = wait.setdefault((kind, theirs), {"kind": kind, "theirs": theirs, "name": s._name(m, kind, theirs), "seen": at, "n": 0, "starts": None})
                x["n"] += 1
                if kind == "customer" and x["starts"] is None:
                    x["starts"] = _seconds(json.loads(payload)["starts_at"])
        done = [{"kind": k, "theirs": r, "name": s._name(m, k, r), "ours": s.a._unbox(place, o)["ours"]}
                for k, r, o in s.db.execute("select kind, theirs, ours from hl_pairs where m=? and place=? order by rowid", (m, place)) if k in kinds]
        done += [{"kind": k, "theirs": r, "name": s._name(m, k, r), "ours": None} for k, r in sorted(nots) if k in kinds]
        return {"links": [{"id": x, "on": s.p.shared.link_on(m, x)} for x in LINKS], "may_switch": role == "owner", "open": list(wait.values()), "done": done}

    def _name(s, m, kind, theirs):
        """How the other service calls it, asked from that service itself; None where it gives no name."""
        if kind == "staff":
            return s.p.hr.name_of(m, theirs)
        if kind == "item":
            name = None
            for e in s.p.c.store.of(m, "ProductCreated", "ProductUpdated"):
                x = e["payload"]
                if x["product_id"] == theirs:
                    name = x.get("name") or (x.get("changes") or {}).get("name") or name
            return name
        return None

    def _wait(s, m, kind, theirs, place, type_, d, at):
        if set(s.a.places(m)) <= {x for x, in s.db.execute("select place from hl_not where m=? and kind=? and theirs=?", (m, kind, theirs))}:
            return                                             # every health place said it is not theirs
        s.db.execute("insert into hl_later(m, kind, theirs, place, type, payload, at) values(?,?,?,?,?,?,?)", (m, kind, theirs, place, type_, json.dumps(d), at))

    def _forget(s, m, key, ref):
        for n, payload in s.db.execute("select n, payload from hl_later where m=?", (m,)).fetchall():
            if json.loads(payload).get(key) == ref:
                s.db.execute("delete from hl_later where n=?", (n,))

    def _erased(s, place, people):
        """A record was erased: nothing says any more which customer it was."""
        for kind, theirs, ours in s.db.execute("select kind, theirs, ours from hl_pairs where place=? and kind='customer'", (place,)).fetchall():
            if s.a._unbox(place, ours)["ours"] in people:
                s.db.execute("delete from hl_pairs where place=? and kind=? and theirs=?", (place, kind, theirs))

    def unpair(s, place, by, kind, theirs, now=None):
        t = int(now if now is not None else s.p.health.now())
        if s.p.health.role_at(place, by, t) not in MAY.get(kind, LEAD):
            raise PermissionError("role")
        s.db.execute("delete from hl_not where m=? and place=? and kind=? and theirs=?", (s.a._merchant(place), place, kind, theirs))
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
        payload = {k: v for k, v in payload.items() if type_ != "LeaveRequested" or k != "kind"}   # why somebody is away is never kept, not for a moment
        s.db.execute("insert into hl_in(m, type, payload, at) values(?,?,?,?)", (m, type_, json.dumps(payload), int(s.p.health.now())))
        s.db.commit()
        s.flush()

    def flush(s):
        s.db.execute("delete from hl_later where at<?", (int(s.p.health.now()) - WAITS,))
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
        bid = d["booking_id"]
        if type_ == "BookingConfirmed":
            place, _ = s._pair(m, "booking_place", d["place_id"])
            starts = _seconds(d["starts_at"])
            if d["kind"] != "appointment" or starts < s.p.health.now():
                return
            if place is None:
                s._wait(m, "booking_place", d["place_id"], None, type_, d, at)
                return
            mine, p = s._pair(m, "customer", d.get("customer_id"))
            who = s.a.ref(place, p) if mine == place else s.a.ref(place, "customer", d.get("customer_id") or bid)
            if d.get("customer_id") and mine != place:
                s._wait(m, "customer", d["customer_id"], place, type_, d, at)
            s.a.fact(place, "BookingMade", bid, at, who=who, at=starts, important=any(x["who"] == who for x in s.a._facts(place, "DateDue")))
            return
        s._forget(m, "booking_id", bid)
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
            s.db.execute("insert or replace into hl_leave values(?,?,?,?,?)", (m, d["request_id"], d["staff_id"], d["first_day"], d["last_day"]))
            return
        r = s.db.execute("select staff, first, last from hl_leave where m=? and request=?", (m, d["request_id"])).fetchone()
        if not r:
            return
        place, person = s._pair(m, "staff", r[0])
        yes = type_ == "LeaveAnswered" and d["answer"] == "approved"
        if not yes:
            s._forget(m, "request_id", d["request_id"])
            s.db.execute("delete from hl_leave where m=? and request=?", (m, d["request_id"]))
        if place is None:
            if yes:
                s._wait(m, "staff", r[0], None, type_, {"request_id": d["request_id"], "answer": "approved"}, at)
            return
        role = s.p.health.role_at(place, person, at)
        if yes and role and _day(at) <= r[2]:
            s.a.fact(place, "StaffAbsent", d["request_id"], at, role=role, day=r[1], last=r[2])
        else:
            s.a._drop(place, "StaffAbsent", d["request_id"])
            s.a._closed(place, "find_cover", d["request_id"], "leave")

    def _stock(s, m, type_, d, at):
        by = {}
        for l in d["lines"]:
            place, item = s._pair(m, "item", l["product_id"])
            if place is None:
                s._wait(m, "item", l["product_id"], None, type_, {"stock_receipt_id": f"{d['stock_receipt_id'][-12:]}:{l['product_id'][-12:]}", "lines": [l]}, at)
            else:
                by.setdefault(place, []).append((item, l["quantity_milli"]))
        for place, lines in by.items():
            whole = [{"item": i, "qty": q // 1000} for i, q in lines if q % 1000 == 0 and q > 0]
            s.a.fact(place, "DeliveryArrived", d["stock_receipt_id"], at, supplier="lynkstock", lines=whole, unclear=len(lines) - len(whole))
