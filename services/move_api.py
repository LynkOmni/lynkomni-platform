"""LynkAPI for LynkTrace, LynkMotion, LynkGuard, LynkSentry, LynkSchool and LynkProperty (build section 11; catalog/apis.v1.json,
catalog/api-fields.v1.json): what each permission answers, from what the cloud itself knows, through the services that keep it
(move_automations, move_watch, location, property). The front door (services/developers.py) has already checked the key, the
business's yes, the plan and the speed.

What never leaves: a name, a contact, a driver, a worker's phone or their trips, a reason, a seal's code. A place is only of the
account's own unit, only for the account's own app, never while the unit is lent out, and each look is written down. A call for help
(SOS) is in no answer, because a silent one must never show. A safe stop, theft mode and recovery are never an API."""
import time
import uuid

from contract.tools.validate_contract import uuid7
from core import api_fields as F, developers as D
from services.api_routes import _ask, _epoch, _fit, _show
from services.improvements import Table

LAND, SEA, AIR = ("vehicle", "rail", "equipment", "animal", "thing"), ("vessel",), ("aircraft", "drone")
STEPS = ("picked_up", "at_hub", "on_the_way", "out_for_delivery", "at_pickup_point")
SEEN_S = 86400                                             # a place older than a day is not where it is


class Held:
    """What a service's own device or page keeps and the cloud does not, held here only so that an allowed app can read it. The service
    hands in the whole list each time (ts/src/apihold.ts); an older one never replaces a newer one. A row holds exactly the published
    fields of its permission, so a name, a learner, a tenant or a teacher cannot come in."""
    SCOPES = ("school:timetable.read", "school:marks.read", "property:properties.read", "property:units.read", "guard:rules.read")
    MOST, LONGEST, WIDEST = 20_000, 80, 2**53 - 1

    def __init__(s, platform):
        s.p, s.rows = platform, Table(platform.c.store.db, "api_held")

    def put(s, m, scope, at, rows):
        if scope not in s.SCOPES or type(at) is not int or not isinstance(rows, list) or len(rows) > s.MOST:
            raise ValueError("a list this service may hand in, with its time")
        want = F.F["gives"][scope]
        for r in rows:
            if not isinstance(r, dict) or set(r) != set(want):
                raise ValueError("a row has exactly the published fields")
            for k, kind in want.items():
                v = r[k]
                if v is None and kind.endswith("?"):
                    continue
                if not F.IS[kind.rstrip("?")](v) or (isinstance(v, str) and len(v) > s.LONGEST) or (type(v) is int and not -s.WIDEST <= v <= s.WIDEST):
                    raise ValueError(f"{k} is not as published")
        if len({r["id"] for r in rows}) != len(rows):
            raise ValueError("each record once")
        k, had = f"{m}|{scope}", s.rows.get(f"{m}|{scope}")
        if had is not None and had["at"] >= at:
            return False
        s.rows.put(k, {"at": at, "rows": rows})
        return True

    def get(s, m, scope):
        x = s.rows.get(f"{m}|{scope}")
        return list(x["rows"]) if x else []


def register(p):
    d, store, moves, watch, loc = p.developers, p.c.store, p.move_auto, p.move_watch, p.location

    def reads(scope, rows):
        def fn(m, method, path, body):
            if method != "GET":
                raise D.ApiError("wrong_method")
            one, q = _ask(path)
            return _show(rows(m), one, q)
        d.route(scope, fn)

    # ---- LynkTrace
    def step(x):
        """The step of the piece that is furthest behind: a shipment is only as far as its last box."""
        if x["done"]:
            return "delivered"
        if len(x["at"]) < x["pieces"]:
            return "created"
        return min(x["at"].values(), key=STEPS.index)

    def shipment(i, x):
        w = x["window"] or [None, None]
        late = not x["done"] and x["promised"] is not None and ((w[0] or 0) > x["promised"] or time.time() > x["promised"])
        return {"id": i, "order": x["order"], "pieces": x["pieces"], "scanned": len(x["at"]), "step": step(x), "made_at": x["made"], "changed_at": x["done"] or x["last"], "promised_at": x["promised"],
                "early": w[0], "late": w[1], "is_late": bool(late), "delivered_at": x["done"], "problems": x["bad"]}

    ships = lambda m: [(i, x) for i, x in moves.ships.items() if x["m"] == m]
    reads("trace:shipments.read", lambda m: [shipment(i, x) for i, x in ships(m)])

    def make(m, method, path, body):
        one, _ = _ask(path)
        if method != "POST" or one is not None:
            raise D.ApiError("wrong_method")
        _fit("trace:shipments.write", body)
        if not 1 <= body["pieces"] <= 9999:
            raise ValueError("from 1 to 9999 pieces")
        if body.get("order"):
            try:
                uuid.UUID(body["order"])
            except ValueError:
                raise ValueError("the order's own id") from None
        i = uuid7()
        p.cloud.event(m, "ShipmentCreated", {"shipment_id": i, "carrier": body["carrier"], "pieces": body["pieces"], **({"order_id": body["order"]} if body.get("order") else {})})
        if body.get("promised_at") is not None:
            moves.promise(m, i, body["promised_at"])
        return shipment(i, moves.ships[i])
    d.route("trace:shipments.write", make)

    def proofs(m):
        mine, out = dict(ships(m)), {}
        for e in store.of(m, "ShipmentHandedOver"):
            x = e["payload"]
            if x["shipment_id"] in mine:
                out.setdefault(x["shipment_id"], []).append({"giver": x["from_role"], "taker": x["to_role"], "how": x["method"], "at": _epoch(e["ts"]), "seal": x["seal"]})
        return [{"id": i, "delivered": bool(mine[i]["done"]), "hand_overs": h} for i, h in out.items()]
    reads("trace:proof.read", proofs)

    # ---- LynkMotion: units and trips of things, never of a worker's phone or a person
    def units(m, kinds):
        return [(u, k, int(a)) for u, k, a in loc.db.execute(f"select unit, kind, added from loc_units where merchant=? and subject='asset' and removed is null and kind in ({','.join('?' * len(kinds))}) order by rowid", (m, *kinds)).fetchall()]

    def lent(m):
        """Units that are with a renter: from the events of the log and what the service was told."""
        out = {}
        for e in store.of(m, "RentalStarted", "RentalEnded"):
            x = e["payload"]
            if e["type"] == "RentalStarted":
                out[x["rental_id"]] = x["asset_id"]
            else:
                out.pop(x["rental_id"], None)
        return set(out.values()) | {r["unit"] for _, r in moves.rentals.items() if r["m"] == m and not r["back"]}

    def trips(m):
        own, out = {u for u, _, _ in units(m, LAND + SEA + AIR)}, {}
        for e in store.of(m, "TripStarted", "TripEnded"):
            x = e["payload"]
            if x["unit_id"] not in own:
                continue
            t = out.setdefault(x["trip_id"], {"id": x["trip_id"], "unit": x["unit_id"], "started_at": None, "ended_at": None, "distance_m": None, "duration_s": None})
            if e["type"] == "TripStarted":
                t["started_at"] = _epoch(e["ts"])
            else:
                t.update(ended_at=_epoch(e["ts"]), distance_m=x["distance_m"], duration_s=x["duration_s"])
        return list(out.values())

    def fleet(kinds):
        def rows(m):
            away, on = lent(m), {t["unit"] for t in trips(m) if t["ended_at"] is None}
            out = []
            for u, k, at in units(m, kinds):
                v = moves.units.get(f"{m}|{u}")
                out.append({"id": u, "kind": k, "added_at": at, "on_trip": u in on, "lent_out": u in away, "service_due": bool(v and v["every_m"] and v["since_m"] >= v["every_m"])})
            return out
        return rows

    def land_trips(m):
        own = {u for u, _, _ in units(m, LAND)}
        return [t for t in trips(m) if t["unit"] in own]
    reads("motion-land:units.read", fleet(LAND))
    reads("motion-sea:units.read", fleet(SEA))
    reads("motion-air:units.read", fleet(AIR))
    reads("motion-land:trips.read", land_trips)

    def places(kinds):
        def fn(m, method, path, body):
            if method != "GET":
                raise D.ApiError("wrong_method")
            one, _ = _ask(path)
            if one is None:
                raise ValueError("name the unit: a place is asked for one unit at a time")
            if one not in {u for u, _, _ in units(m, kinds)}:
                raise KeyError("there is no such record")
            if one in lent(m):
                raise PermissionError("it is lent out now: a place would follow whoever has it")
            now = loc._now(None)
            seen = [x for x in loc.look(m, "api", "owner", one, now - SEEN_S, now) if x["state"] == "ok"]
            x = seen[-1] if seen else None
            return {"id": one, "latitude_udeg": x["lat"] if x else None, "longitude_udeg": x["lon"] if x else None, "accuracy_m": x["acc_m"] if x else None, "at": int(x["t"]) if x else None}
        return fn
    for api, kinds in (("motion-land", LAND), ("motion-sea", SEA), ("motion-air", AIR)):
        d.route(f"{api}:places.read", places(kinds))

    def plans(m, kind):
        out = {}
        for k, x in watch.items.items():
            who, what, i = k.split("|", 2)
            if who == m and what == kind:
                out[i] = {"state": x["state"] or "planned", "deadline": x["deadline"], "is_late": x["said"] > 0}
        return out

    def voyages(m):
        seen, out = plans(m, "voyage"), {}
        for e in store.of(m, "VoyageStarted", "VoyageEnded"):
            x = e["payload"]
            if e["type"] == "VoyageStarted":
                out[x["voyage_id"]] = {"id": x["voyage_id"], "unit": x["vessel_id"], "state": "left", "deadline": _epoch(x["deadline"]), "left_at": _epoch(e["ts"]), "ended_at": None, "is_late": False}
            elif x["voyage_id"] in out:
                out[x["voyage_id"]].update(state=x["how"], ended_at=_epoch(e["ts"]))
        for i, x in seen.items():
            if i in out:
                out[i]["is_late"] = x["is_late"] and out[i]["ended_at"] is None
                out[i]["deadline"] = x["deadline"] or out[i]["deadline"]
        return list(out.values())
    reads("motion-sea:voyages.read", voyages)

    def flights(m):
        seen, out = plans(m, "flight"), {}
        for e in store.of(m, "FlightPlanFiled"):
            x = e["payload"]
            s = seen.get(x["flight_id"], {"state": "planned", "deadline": None, "is_late": False})
            out[x["flight_id"]] = {"id": x["flight_id"], "unit": x["craft_id"], "kind": x["kind"], "state": s["state"], "deadline": _epoch(x["deadline"]), "is_late": s["is_late"], "filed_at": _epoch(e["ts"])}
        return list(out.values())
    reads("motion-air:flights.read", flights)

    # ---- LynkGuard and LynkSentry
    def assets(m):
        on = {}
        for e in store.of(m, "TheftModeOn"):
            on[e["payload"]["subject_id"]] = _epoch(e["ts"]) if e["payload"]["on"] else None
        away = lent(m)
        return [{"id": u, "kind": k, "lent_out": u in away, "stolen": on.get(u) is not None, "stolen_since": on.get(u)} for u, k, _ in units(m, LAND + SEA + AIR)]
    reads("guard:assets.read", assets)

    def alerts(m):
        out = {}
        for e in store.of(m, "ProtectionAlertRaised", "ProtectionAlertCleared"):
            x = e["payload"]
            if e["type"] == "ProtectionAlertRaised":
                if x["alert"] != "sos":
                    out[x["alert_id"]] = {"id": x["alert_id"], "alert": x["alert"], "level": x["level"], "at": _epoch(e["ts"]), "cleared_at": None}
            elif x["alert_id"] in out:
                out[x["alert_id"]]["cleared_at"] = _epoch(e["ts"])
        return list(out.values())
    reads("sentry:alerts.read", alerts)

    def incidents(m):
        out, quiet = {}, {e["payload"]["alert_id"] for e in store.of(m, "ProtectionAlertRaised") if e["payload"]["alert"] == "sos"}
        for e in store.of(m, "SentryIncidentOpened", "SentryIncidentClosed"):
            x = e["payload"]
            if e["type"] == "SentryIncidentOpened":
                if x["kind"] != "sos" and x.get("alert_id") not in quiet:
                    out[x["incident_id"]] = {"id": x["incident_id"], "kind": x["kind"], "alert": x.get("alert_id"), "opened_at": _epoch(e["ts"]), "closed_at": None, "outcome": None}
            elif x["incident_id"] in out:
                out[x["incident_id"]].update(closed_at=_epoch(e["ts"]), outcome=x["outcome"])
        return list(out.values())
    reads("sentry:incidents.read", incidents)

    def quiet(m, e):
        """What is never a notice: a call for help and whatever belongs to it, and the trips of a worker's phone."""
        t, x = e["type"], e["payload"]
        if t in ("TripStarted", "TripEnded"):
            r = loc.db.execute("select subject from loc_units where unit=? and merchant=?", (x["unit_id"], m)).fetchone()
            return r is None or r[0] != "asset"
        if t == "ProtectionAlertRaised":
            return x["alert"] == "sos"
        if t == "ProtectionAlertCleared":
            return x["alert_id"] not in {a["id"] for a in alerts(m)}
        return t in ("SentryIncidentOpened", "SentryIncidentClosed") and x["incident_id"] not in {i["id"] for i in incidents(m)}
    d.quiet.append(quiet)

    # ---- LynkSchool: counts of a class and what was billed, never a learner; only for the school's own app
    def registers(m):
        out = {}
        for e in store.of(m, "RegisterMarked"):
            x, day = e["payload"], e["ts"][:10]
            r = out.setdefault((day, x["class"]), {"all": None, "who": {}})
            if x.get("learner"):
                r["who"][x["learner"]] = x["mark"]
            else:
                r["all"] = x["mark"]
        return [{"id": f"{day}.{D.fingerprint('GET', cls, None)[:12]}", "group": cls, "day": day, **{k: sum(v == k for v in r["who"].values()) for k in ("present", "late", "absent", "excused")}, "everyone": r["all"]} for (day, cls), r in out.items()]
    reads("school:attendance.read", registers)

    def classes(m):
        out = {}
        for e in store.of(m, "ClassSynced"):
            x = e["payload"]
            out[x["class"]] = {"id": D.fingerprint("GET", x["class"], None)[:12], "name": x["class"], "learners": x["learners"], "changed_at": _epoch(e["ts"])}
        return list(out.values())
    reads("school:classes.read", classes)
    reads("school:fees.read", lambda m: [{"id": e["payload"]["invoice_id"], "amount_minor": e["payload"]["amount"], "currency": e["payload"]["currency"], "made_at": _epoch(e["ts"])} for e in store.of(m, "FeeInvoiced")])

    # ---- LynkProperty: repairs, and when rent is due; never who lives there
    def repair(k, x):
        return {"id": k.split("|", 1)[1], "place": x["place"], "kind": x["kind"], "haste": x["haste"], "state": x["state"], "made_at": x["made"]}
    reads("property:repairs.read", lambda m: [repair(k, x) for k, x in p.property.jobs.items() if x["m"] == m])

    def report(m, method, path, body):
        one, _ = _ask(path)
        if method != "POST" or one is not None:
            raise D.ApiError("wrong_method")
        _fit("property:repairs.write", body)
        if not body["place"].strip() or len(body["place"]) > 80:
            raise ValueError("the place's own id, up to 80 letters")
        i = uuid7()
        p.property.report(m, i, body["place"], body["kind"], body.get("haste") or "normal")
        return repair(f"{m}|{i}", p.property.jobs[f"{m}|{i}"])
    d.route("property:repairs.write", report)
    def rents(m):
        """Each agreement once for each day its rent is due. Only whether something is still open: LynkProperty's own books hold the figures."""
        return [{"id": D.fingerprint("GET", k, None)[:16], "lease": r["lease"], "due_day": r["due"], "open": r["open"]} for k, r in p.property.rents.items() if r["m"] == m]
    reads("property:leases.read", rents)

    # ---- what the services hand in themselves
    held = p.api_held = Held(p)
    for scope in Held.SCOPES:
        if scope != "guard:rules.read":
            reads(scope, lambda m, scope=scope: held.get(m, scope))
    reads("guard:rules.read", lambda m: [r for r in held.get(m, "guard:rules.read") if r["id"] in {u for u, _, _ in units(m, LAND + SEA + AIR)}])
