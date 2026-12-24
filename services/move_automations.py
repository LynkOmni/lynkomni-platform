"""The automations of LynkMotion, LynkTrace, LynkGuard, LynkSentry and their two from LynkAttend (section 7B; NEW UPDATE 1, blueprint
49 D and 63.4; LOCATION UPDATE 91.3), registered in catalog/automations.v1.json and run by LynkFlow on core/move_automations.py.

It follows the log: shipments, trips, zones, payments and incidents are read from their own events, and only what no event says (who
follows a parcel, whose zone it is, when a rental ends) is told to it by the service that knows. A receiver is told only by the way
they chose. No event here carries a position, a name, a contact, a code or a plate; none moves money, starts theft mode, stops a
vehicle or calls the police."""
import time
import uuid

from contract.tools.validate_contract import uuid7
from core import move_automations as R
from merchant.cloud import SIGNALS
from services.flow import REGISTER
from services.improvements import Table

RULES, DAY, TIERS = R.RULES, 86400, ("free", "plus", "pro", "max")


class MoveAutomations:
    def __init__(s, flow, platform):
        s.f, s.p, db = flow, platform, platform.c.store.db
        s.ships, s.units, s.zones, s.rentals, s.riders = (Table(db, f"mv_{n}") for n in ("ships", "units", "zones", "rentals", "riders"))
        s.pays, s.jobs, s.told, s.own = (Table(db, f"mv_{n}") for n in ("pays", "jobs", "told", "own"))
        platform.c.store.observers.append(s._follow)
        for aid, fn in s.handlers().items():
            flow.handle(aid, fn)
        flow.on_tick.append(s._clock)

    # ---- plumbing ----------------------------------------------------------------------------------------------------------------
    def _plan(s, m, aid):
        a = REGISTER[aid]
        return TIERS.index(s.p.billing.tier(m, a["family"])) >= TIERS.index(a["min_tier"])

    def _once(s, *key):
        k = "|".join(map(str, key))
        if k in s.told:
            return False
        s.told.put(k, {})
        return True

    def _signal(s, m, type_, payload, aid, now):
        if type_ not in SIGNALS or set(payload) - set(SIGNALS[type_]["payload"]):
            raise ValueError(f"{type_} is not a Business app signal as written")
        return s.f.emit(m, type_, payload, aid, now)

    def _alert(s, m, kind, ref, detail, aid, now):
        s._signal(m, "AlertSent", {"kind": kind, "ref": ref, "detail": detail}, aid, now)

    def _tell(s, m, sub, what, record, aid, now, **more):
        """By the way the person chose, in their language, held in quiet hours; False when they chose none."""
        if not sub:
            return False
        from merchant.automations import _tz
        s._signal(m, "MoveTold", {"what": what, "record": record, "channel": sub["channel"], "lang": sub["lang"],
                                  "held_until": s.p.tracking.quiet_until(now, _tz(s.p.business, m)), **more}, aid, now)
        return True

    @staticmethod
    def _way(channel, lang):
        if channel not in ("push", "email", "sms", "chat"):
            raise ValueError("a way the person chose: push, email, sms or chat")
        return {"channel": channel, "lang": lang}

    def _ship(s, m, sid):
        x = s.ships.get(sid)
        if x is None or x["m"] != m:
            raise ValueError("no shipment with that id")
        return x

    # ---- what no event says ------------------------------------------------------------------------------------------------------
    def follow(s, m, sid, channel, lang="en"):
        """The receiver chose to hear about this parcel."""
        s._ship(m, sid)["sub"] = s._way(channel, lang)

    def follows(s, sid):
        x = s.ships.get(sid)
        return x is not None and bool(x["sub"])

    def promise(s, m, sid, at):
        s._ship(m, sid)["promised"] = int(at)

    def bill(s, m, sid, invoice):
        if s.p.invoicing.inv[invoice]["merchant"] != m:
            raise ValueError("no invoice with that id")
        s._ship(m, sid)["invoice"] = invoice

    def pay_on_delivery(s, m, sid, payment):
        """This parcel is paid when it is handed over: cash in the hand, or the provider's own confirmation of this payment."""
        s._ship(m, sid)["payment"] = payment

    def may_hand_over(s, m, sid):
        pay = s._ship(m, sid)["payment"]
        return pay is None or bool((s.pays.get(f"{m}|{pay}") or {}).get("paid"))

    def estimate(s, m, sid, early, late, sure, now=None):
        """LynkTrace's own arrival estimate, whenever it is worked out again."""
        now = int(time.time() if now is None else now)
        x = s._ship(m, sid)
        if not all(isinstance(v, int) and not isinstance(v, bool) for v in (early, late)) or early > late:
            raise ValueError("whole seconds, the earlier one first")
        x["window"] = [early, late]
        if x["done"] or not R.window_told(early, late, now, x["windows"]):
            return []
        return [s.p.cloud.signal(m, "ArrivalWindowChanged", {"shipment_id": sid, "early": early, "late": late, "sure": sure}, now=now)]

    def zone(s, m, zone, purpose, subject=None):
        """What a zone is for: a customer's place, the depot, or the area one unit stays in."""
        if purpose not in ("customer", "depot", "keep_in") or (purpose == "keep_in") != (subject is not None):
            raise ValueError("a customer's place, the depot, or the area of one unit")
        s.zones.put(zone, {"m": m, "purpose": purpose, "subject": subject})

    def load(s, m, trip, shipments):
        """Which parcels travel on a trip or with a unit."""
        for sid in shipments:
            s._ship(m, sid)["on"] = trip

    def rent(s, m, unit, ends, channel, lang="en"):
        rid = uuid7()
        s.rentals.put(rid, {"m": m, "unit": unit, "ends": int(ends), "sub": s._way(channel, lang), "told": [], "back": False})
        return rid

    def returned(s, m, rental):
        r = s.rentals[rental]
        if r["m"] != m:
            raise ValueError("no rental with that id")
        r["back"] = True

    def service_every(s, m, unit, metres):
        if metres <= 0:
            raise ValueError("a distance above zero")
        u = s._unit(m, unit); u["every_m"], u["since_m"] = int(metres), 0

    def own_rule(s, m, what, value, source):
        """The organisation's own figure with where it comes from: the driving limit of a day, or carbon per kilometre."""
        if what not in ("drive_day_s", "carbon_g_km") or not isinstance(value, int) or value <= 0 or not source.strip():
            raise ValueError("a whole figure above zero, with its source")
        s.own.put(f"{m}|{what}", {"value": value, "source": source.strip()})

    def cost(s, m, sid, amount, currency):
        x = s._ship(m, sid); c = dict(x["costs"]); c[currency] = c.get(currency, 0) + int(amount); x["costs"] = c

    def rider(s, m, rider, free=True, room=1 << 30, skills=(), away_m=None, now=None):
        """How a rider stands now. The distance is a figure the rider's own shift gives, never a place."""
        if rider not in s.p.deliveries.riders(m):
            raise ValueError("not one of this shop's riders")
        k = f"{m}|{rider}"; had = s.riders.get(k)
        s.riders.put(k, {"id": rider, "free": free, "items": had["items"] if had else 0, "room": room, "skills": sorted(skills), "away_m": away_m,
                         "free_since": int(time.time() if now is None else now)})

    def rider_rule(s, m, order):
        if sorted(order) != sorted(set(order)) or not order or set(order) - set(RULES["assign"]["order"]):
            raise ValueError("an order made of the register's own words")
        s.own.put(f"{m}|assign", {"order": list(order)})

    def field_worker(s, m, member, unit):
        """Which LynkMotion unit is this worker's own phone."""
        s.p.location._of(m, unit, "worker")
        s.own.put(f"{m}|field|{member}", {"unit": unit})

    # ---- following the log -------------------------------------------------------------------------------------------------------
    def _unit(s, m, unit):
        k = f"{m}|{unit}"
        if k not in s.units:
            s.units.put(k, {"id": unit, "rest_from": None, "rests": [], "said": False, "every_m": None, "since_m": 0, "days": {}})
        return s.units[k]

    def _follow(s, m, type_, p, ts):
        from services.tracking import epoch
        fn = getattr(s, f"_on_{type_}", None)
        if fn:
            fn(m, p, int(epoch(ts)))

    def _on_ShipmentCreated(s, m, p, t):
        if p["shipment_id"] not in s.ships:
            s.ships.put(p["shipment_id"], {"m": m, "order": p.get("order_id"), "pieces": p.get("pieces") or 1, "made": t, "at": {}, "last": t, "gaps": [], "sub": None,
                                          "promised": None, "window": None, "windows": [], "invoice": None, "payment": None, "on": None, "transit": False, "done": None, "bad": 0, "costs": {}, "metres": 0})

    def _on_ShipmentScanned(s, m, p, t):
        x = s.ships.get(p["shipment_id"])
        if x is None or x["m"] != m:
            return
        if t > x["last"]:
            g = s.own.get(f"{m}|gaps") or {"v": []}
            s.own.put(f"{m}|gaps", {"v": (g["v"] + [t - x["last"]])[-50:]})
        at = dict(x["at"]); k = str(p.get("piece") or 1)
        if t >= x["last"] or k not in at:                                             # a late scan never takes a piece back
            at[k] = p["step"]
        x["at"], x["last"] = at, max(t, x["last"])

    def _on_ShipmentHandedOver(s, m, p, t):
        x = s.ships.get(p["shipment_id"])
        if x is not None and x["m"] == m and p["to_role"] == "receiver":
            x["done"] = t

    def _on_ShipmentExceptionRaised(s, m, p, t):
        x = s.ships.get(p["shipment_id"])
        if x is not None and x["m"] == m:
            x["bad"] = x["bad"] + 1

    def _on_TripStarted(s, m, p, t):
        u = s._unit(m, p["unit_id"])
        if u["rest_from"] is not None and t > u["rest_from"]:
            u["rests"] = (u["rests"] + [t - u["rest_from"]])[-50:]
        u["rest_from"], u["said"] = None, False

    def _on_TripEnded(s, m, p, t):
        u = s._unit(m, p["unit_id"])
        u["rest_from"], u["said"] = t, False
        u["since_m"] = u["since_m"] + (p.get("distance_m") or 0)
        d = p.get("duration_s") or 0
        for (who,) in s.p.location.db.execute("select who from loc_spans where unit=? and what='driver' and start<=? and (ends is null or ends>?)", (p["unit_id"], t, t - d)):
            k = f"{m}|drive|{who}|{t // DAY}"
            s.jobs.put(k, {"m": m, "who": who, "day": t // DAY, "s": (s.jobs.get(k) or {"s": 0})["s"] + d})
        for _, x in s.ships.items():
            if x["m"] == m and x["on"] in (p["trip_id"], p["unit_id"]) and not x["done"]:
                x["metres"] = x["metres"] + (p.get("distance_m") or 0)

    def _on_PaymentRecorded(s, m, p, t):
        s.pays.put(f"{m}|{p['payment_id']}", {"paid": p.get("status") == "cash_received"})

    def _on_PaymentStatusChanged(s, m, p, t):
        if p.get("source") == "provider_callback":                                    # only the provider's own answer counts
            s.pays.put(f"{m}|{p['payment_id']}", {"paid": p.get("to_status") == "confirmed"})

    def _on_ZoneLeft(s, m, p, t):
        z = s.zones.get(p["zone_id"])
        if z is not None and z["m"] == m and z["purpose"] == "depot":                  # leaving the depot is the other half of zone-arrive-leave
            s.f.on_event(m, {"id": f"mv:left:{p['zone_id']}:{p['subject_id']}:{t}", "type": "ZoneEntered", "payload": {**p, "left": True}}, now=t)

    # ---- time passing ------------------------------------------------------------------------------------------------------------
    def _clock(s, kind, subjects, now):
        """People's own shares: the person is the subject, not a business."""
        if kind != "hourly":
            return []
        out, a = [], REGISTER["location-share-ending"]
        safe = s.p.account.safe
        for person, share, ends in safe.db.execute("select person, share_id, ends from safe_shares where ended is null and ends>? and ends<=?", (now, now + RULES["share"]["remind_before_s"])).fetchall():
            out += s.f._run(a, person, {"share": share, "ends": ends}, trigger_event=f"share:{share}", now=now)
        return out

    def tag_seen(s, person, tag, seen, now=None):
        """The person's own phone asks once it worked out that a tag travels with them; `tag` is a scrambled number."""
        now = int(time.time() if now is None else now)
        r = R.tag_follows(seen)
        if r is None or not s._once("tag", person, tag, now // DAY):
            return []
        s.p.cloud.signal(person, "UnknownTrackerSeen", {"tag": tag, **r}, now=now)
        return [r]

    # ---- the handlers ------------------------------------------------------------------------------------------------------------
    def handlers(s):
        mine = {"arrival-window-update": s.window, "shipment-exception-alert": s.exception, "redelivery-offer": s.redelivery, "pickup-point-ready": s.ready,
                "zone-arrive-leave": s.zone_moves, "standing-too-long": s.still, "promise-at-risk": s.risk, "proof-onto-invoice": s.proof,
                "cash-on-delivery-check": s.unpaid, "theft-tamper-alert": s.theft, "curfew-zone-breach": s.breach, "rental-ending": s.rental,
                "maintenance-and-driver-hours": s.daily, "control-tower-summary": s.summary, "attend-field-shift": s.field_shift,
                "attend-fire-list-incident": s.fire_list, "tracking-assign-by-rule": s.assign, "tracking-replan-failed": s.replan}

        def within(aid, fn):
            return lambda f, m, p, now: fn(m, p, int(now)) if s._plan(m, aid) else None
        return {**{a: within(a, fn) for a, fn in mine.items()}, "unknown-tracker-nearby": s.tag, "location-share-ending": s.share_ending}

    def window(s, m, p, now):
        x = s._ship(m, p["shipment_id"])
        if not s._tell(m, x["sub"], "arrival_window", p["shipment_id"], "arrival-window-update", now, early=p["early"], late=p["late"], sure=p["sure"]):
            return None
        x["windows"] = x["windows"] + [{"at": now, "early": p["early"], "late": p["late"]}]
        return {"told": 1, "why": "the arrival estimate moved by a quarter of an hour or more; the receiver is told the new window, always as an estimate"}

    def exception(s, m, p, now):
        aid, sid = "shipment-exception-alert", p["shipment_id"]
        x = s.ships.get(sid)
        steps = [p["next_step"]] if p.get("next_step") else []
        s._alert(m, "shipment_problem", sid, {"problem": p["exception"], "next_step": p.get("next_step")}, aid, now)
        # a missed visit is offered a new time by redelivery-offer, so the receiver is not told twice
        told = x is not None and not (p["exception"] == "nobody_home" and s._plan(m, "redelivery-offer")) and s._tell(m, x["sub"], "shipment_problem", sid, aid, now, next_steps=steps)
        return {"sender": 1, "receiver": int(told), "why": "something went wrong with a parcel: both sides hear what it is and what can be done next"}

    def redelivery(s, m, p, now):
        if p["outcome"] != "missed":
            return None
        return {"shipment": p["shipment_id"], "offer": RULES["offers"], "attempt": p["attempt"], "why": "nobody was there; a new time or a pickup point is offered once a person confirms it, and the receiver chooses"}

    def ready(s, m, p, now):
        x = s.ships.get(p["shipment_id"])
        if p["step"] != "at_pickup_point" or x is None or sum(1 for v in x["at"].values() if v == "at_pickup_point") < x["pieces"] or not x["sub"] or not s._once("ready", p["shipment_id"]):
            return None
        s._tell(m, x["sub"], "ready_to_collect", p["shipment_id"], "pickup-point-ready", now, next_steps=[] if s.may_hand_over(m, p["shipment_id"]) else ["pay_first"])
        return {"told": 1, "why": "every piece is at the pickup point; the code to collect it is on the receiver's own tracker and ends once it is collected"}

    def zone_moves(s, m, p, now):
        z = s.zones.get(p["zone_id"])
        on = [(k, x) for k, x in s.ships.items() if x["m"] == m and x["on"] == p["subject_id"] and not x["done"]]
        if z is None or z["m"] != m or not on:
            return None
        if p.get("left"):
            moved = [k for k, x in on if not x["transit"]]
            for k in moved:
                s.ships[k]["transit"] = True
                s._signal(m, "StockInTransit", {"shipment_id": k, "on": True}, "zone-arrive-leave", now)
            return {"in_transit": moved, "undo": "undo_transit", "why": "the vehicle left the depot, so the stock on it is on the way; it can be undone"} if moved else None
        told = sum(1 for k, x in on if z["purpose"] == "customer" and s._once("near", k) and s._tell(m, x["sub"], "almost_there", k, "zone-arrive-leave", now))
        return {"told": told, "why": "the delivery reached the area agreed for this customer; they are told it is almost there, never where it is"} if told else None

    def undo_transit(s, m, sid, now=None):
        x = s._ship(m, sid)
        if not x["transit"] or x["done"]:
            raise ValueError("nothing to undo")
        x["transit"] = False
        s.p.cloud.signal(m, "StockInTransit", {"shipment_id": sid, "on": False}, now=now)

    def still(s, m, p, now):
        out, st = [], RULES["still"]
        for _, u in s.units.items():
            if not _.startswith(f"{m}|") or u["rest_from"] is None or u["said"]:
                continue
            r = R.still_too_long(now - u["rest_from"], u["rests"], st["unit_floor_s"])
            if r:
                u["said"] = True; out.append({"what": "unit", "ref": u["id"], **r})
        gaps = (s.own.get(f"{m}|gaps") or {"v": []})["v"]
        for k, x in s.ships.items():
            if x["m"] == m and not x["done"] and "at_pickup_point" not in x["at"].values():   # waiting to be collected is not standing still
                r = R.still_too_long(now - x["last"], gaps, st["parcel_floor_s"])
                if r and s._once("still", k, x["last"]):
                    out.append({"what": "parcel", "ref": k, **r})
        for o in out:
            s._alert(m, "standing_too_long", o["ref"], {k: v for k, v in o.items() if k != "ref"}, "standing-too-long", now)
        return {"found": len(out), "why": "it has stood still longer than usual for it; worth a look, nothing more"} if out else None

    def risk(s, m, p, now):
        out = 0
        for k, x in s.ships.items():
            if x["m"] != m or x["done"] or x["promised"] is None:
                continue
            r = R.at_risk(x["promised"], x["window"][1] if x["window"] else None, now)
            if r and s._once("risk", k, x["promised"], r):
                s._alert(m, "promise_at_risk", k, {"state": r, "promised": x["promised"], "window": x["window"]}, "promise-at-risk", now); out += 1
        return {"found": out, "why": "a delivery promise is about to be missed or has been; the business hears it before the customer has to ask"} if out else None

    def proof(s, m, p, now):
        x = s.ships.get(p["shipment_id"])
        if p["to_role"] != "receiver" or x is None or x["m"] != m or not x["invoice"] or not s._once("proof", p["handover_id"]):
            return None
        from services.tracking import iso
        text = f"Proof of delivery\nshipment: {p['shipment_id']}\nhanded over: {iso(now)}\nmethod: {p['method']}\nseal: {p.get('seal', '')}\n"
        try:
            doc = s.p.files.store(m, "lynkflow", "invoice", x["invoice"], "receipt", text.encode())
        except (PermissionError, ValueError):
            s._alert(m, "proof_not_filed", x["invoice"], {"shipment": p["shipment_id"]}, "proof-onto-invoice", now)
            return {"filed": False, "why": "the proof of delivery could not be filed with the invoice (storage is full or not in the plan); it stays with the shipment"}
        return {"filed": True, "invoice": x["invoice"], "document": doc, "why": "the parcel was handed over; its sealed proof (time, method, seal) is kept with the order's invoice"}

    def unpaid(s, m, p, now):
        x = s.ships.get(p["shipment_id"])
        if p["to_role"] != "receiver" or x is None or x["m"] != m or s.may_hand_over(m, p["shipment_id"]):
            return None
        s._alert(m, "handed_over_unpaid", p["shipment_id"], {}, "cash-on-delivery-check", now)
        return {"flagged": 1, "why": "a parcel to be paid on delivery was handed over before its payment was confirmed; a person looks at it, and nobody is accused"}

    def theft(s, m, p, now):
        if p["alert"] not in RULES["theft"] or p["level"] != "urgent":                # a crash or a call for help has its own way in LynkSentry
            return None
        owner = s.own.get(f"{m}|owner")
        contacts = s.p.account.safe.trusted(owner["person"]) if owner else []
        s._alert(m, "protection_alert", p["alert_id"], {"alert": p["alert"], "contacts": len(contacts)}, "theft-tamper-alert", now)
        for c in contacts:
            s._signal(c, "MoveTold", {"what": "protection_alert", "record": p["alert_id"], "channel": "push", "lang": None, "held_until": None}, "theft-tamper-alert", now)
        return {"owner": 1, "contacts": len(contacts), "why": "an urgent alarm on something protected: the owner and the contacts they chose hear the facts; LynkOmni never calls the police"}

    def alert_contacts_of(s, m, person):
        """The owner's own trusted contacts (they accepted an invitation) hear an urgent alarm too."""
        s.own.put(f"{m}|owner", {"person": person})

    def breach(s, m, p, now):
        z = s.zones.get(p["zone_id"])
        if z is None or z["m"] != m or z["purpose"] != "keep_in" or z["subject"] != p["subject_id"]:
            return None
        s._alert(m, "left_its_area", p["subject_id"], {"zone": p["zone_id"]}, "curfew-zone-breach", now)
        return {"told": 1, "why": "a vehicle left the area it was lent or kept in; late or outside is never called stolen"}

    def rental(s, m, p, now):
        out = 0
        for k, r in s.rentals.items():
            due = None if r["m"] != m or r["back"] else R.reminder(r["ends"], now, RULES["rental"]["remind_before_s"], r["told"])
            if due is None:
                continue
            r["told"] = r["told"] + [due]; out += 1
            s._tell(m, r["sub"], "rental_ending", k, "rental-ending", now, late=r["ends"], next_steps=["note_mileage", "note_fuel"])
            s._alert(m, "rental_ending", k, {"unit": r["unit"], "ends": r["ends"]}, "rental-ending", now)
        return {"reminded": out, "why": "a rental is about to end; both sides are reminded, and the mileage and fuel are noted when it comes back"} if out else None

    def tag(s, f, person, p, now):
        s._signal(person, "MoveTold", {"what": "unknown_tag", "record": p["tag"], "channel": "push", "lang": None, "held_until": None, "next_steps": ["find_it", "report_it", "get_help"]}, "unknown-tracker-nearby", now)
        return {"told": 1, "why": "a tag that is not yours has travelled with you; here is how to find it and report it"}

    def share_ending(s, f, person, p, now):
        if "share" not in p:                                                             # the hour itself; each share is its own run from _clock
            return None
        s._signal(person, "MoveTold", {"what": "share_ending", "record": p["share"], "channel": "push", "lang": None, "held_until": None, "late": int(p["ends"])}, "location-share-ending", now)
        return {"told": 1, "why": "a location share you started ends soon, by itself; nothing is needed from you"}

    def daily(s, m, p, now):
        aid, out = "maintenance-and-driver-hours", {"service": 0, "drivers": 0}
        for k, u in s.units.items():
            if not k.startswith(f"{m}|") or not u["every_m"]:
                continue
            st = R.near_limit(u["since_m"], u["every_m"], RULES["service"]["soon_bp"])
            if st and s._once("service", k, u["every_m"], st, ""):
                s._alert(m, "service_due", u["id"], {"state": st, "driven_m": u["since_m"], "every_m": u["every_m"]}, aid, now); out["service"] += 1
                s.p.move_watch.state(m, "unit_service", s.service_id(m, u["id"]), "due", now=now)
        rule = s.own.get(f"{m}|drive_day_s")
        for _, j in s.jobs.items() if rule else []:
            if j["m"] == m and j["day"] >= int(now) // DAY - 1:
                st = R.near_limit(j["s"], rule["value"], RULES["hours"]["near_bp"])
                if st and s._once("hours", m, j["who"], j["day"], st):
                    s._alert(m, "driving_hours", j["who"], {"state": st, "driven_s": j["s"], "limit_s": rule["value"], "source": rule["source"]}, aid, now); out["drivers"] += 1
        return {**out, "why": "worked out from the distance driven and from the organisation's own driving limit, so that a service and a rest come in time"} if any(out.values()) else None

    def service_id(s, m, unit):
        """The service a unit is waiting for: a new one after each service done."""
        return str(uuid.uuid5(uuid.NAMESPACE_URL, f"{m}|{unit}|{(s.own.get(f'{m}|services|{unit}') or {'v': 0})['v']}"))

    def serviced(s, m, unit):
        u = s._unit(m, unit); u["since_m"] = 0
        n = s.own.get(f"{m}|services|{unit}") or {"v": 0}
        s.p.move_watch.state(m, "unit_service", s.service_id(m, unit), "done")
        s.own.put(f"{m}|services|{unit}", {"v": n["v"] + 1})
        for st in ("near", "over"):
            s.told.pop(f"service|{m}|{unit}|{u['every_m']}|{st}|")

    def summary(s, m, p, now):
        day = [x for _, x in s.ships.items() if x["m"] == m and x["done"] and now - DAY < x["done"] <= now]
        promised = [x for x in day if x["promised"] is not None]
        open_ = [x for _, x in s.ships.items() if x["m"] == m and not x["done"]]
        if not day and not open_:
            return None
        costs, own = {}, s.own.get(f"{m}|carbon_g_km")
        for x in day:
            for cur, v in x["costs"].items():
                costs[cur] = costs.get(cur, 0) + v
        late = sum(1 for x in promised if x["done"] > x["promised"])
        fig = {"delivered": len(day), "on_time": len(promised) - late, "late": late, "no_promise": len(day) - len(promised), "open": len(open_), "problems": sum(x["bad"] for x in day + open_), "costs": costs}
        if own:
            fig["carbon"] = {"grams": sum(x["metres"] for x in day) * own["value"] // 1000, "estimate": True, "source": own["source"]}
        s._alert(m, "delivery_day", time.strftime("%Y-%m-%d", time.gmtime(now)), fig, "control-tower-summary", now)
        return {**fig, "why": "the last day's deliveries from their own records; costs stay in their own currency and carbon is an estimate"}

    def field_shift(s, m, p, now):
        w = s.own.get(f"{m}|field|{p['member_id']}")
        return {"ask": p["member_id"], "unit": w["unit"], "why": "a field worker started a shift; they are asked to share their position for this shift only, and only their own yes starts it"} if w else None

    def _on_CheckedOut(s, m, p, t):
        w = s.own.get(f"{m}|field|{p.get('member_id')}")
        if w:
            s.p.location.shift(m, w["unit"], False, now=t)                             # the shift is over: nothing more is kept, whoever forgot

    def start_field_shift(s, m, member, by, now=None):
        """The worker's own yes to the question."""
        unit = s.own[f"{m}|field|{member}"]["unit"]
        s.p.location.consent(m, unit, by, now=now)
        s.p.location.shift(m, unit, True, now=now)

    def fire_list(s, m, p, now):
        inside = s.p.attendance.inside(m, p["place_id"])
        n = len(inside) if not isinstance(inside, dict) else sum(len(v) for v in inside.values() if isinstance(v, (list, tuple)))
        incident = uuid7()
        s._signal(m, "FireListFiled", {"incident": incident, "place_id": p["place_id"], "inside": n}, "attend-fire-list-incident", now)
        return {"incident": incident, "inside": n, "why": "a fire list was opened; the number of people inside joins an incident, and who they are stays on the list itself"}

    def assign(s, m, p, now):
        if p["kind"] != "delivery" or p["step"] != "requested":
            return None
        did = p["record"]
        d = s.p.deliveries.db.execute("select own_rider from dl where delivery_id=? and merchant=?", (did, m)).fetchone()
        if (d is not None and not d[0]) or did in s.jobs:
            return None
        if d is None:                                                                   # the request joins the log first: its own words say who delivers
            req = next((e["payload"] for e in s.p.c.store.of(m, "DeliveryRequested") if e["payload"]["delivery_id"] == did), None)
            if not req or not req["own_rider"]:
                return None
        rule = s.own.get(f"{m}|assign")
        who = R.next_rider([dict(r) for k, r in s.riders.items() if k.startswith(f"{m}|")], order=rule["order"] if rule else None)
        if who is None:
            return None
        s._give(m, did, who)
        return {"record": did, "rider": who, "undo": "undo_assign", "why": "the next free rider by the owner's own order; the owner can change it or undo it"}

    def _give(s, m, did, who):
        s.jobs.put(did, {"m": m, "who": who, "day": -1, "s": 0})
        r = s.riders[f"{m}|{who}"]; r["items"] = r["items"] + 1

    def undo_assign(s, m, did):
        j = s.jobs.get(did)
        if j is None or j["m"] != m or s.p.tracking.t._current("delivery", s.p.tracking.t.recs[("delivery", did)]) not in ("requested", "assigned"):
            raise ValueError("nothing to undo")
        r = s.riders[f"{m}|{j['who']}"]; r["items"] = max(0, r["items"] - 1)
        s.jobs.pop(did)

    def replan(s, m, p, now):
        if p["kind"] != "delivery" or p["step"] != "failed":
            return None
        d = s.p.deliveries.db.execute("select partner, own_rider, price from dl where delivery_id=? and merchant=?", (p["record"], m)).fetchone()
        others = [q["partner_id"] for q in s.p.deliveries.quotes(m, {"price": d[2]}) if q["partner_id"] != d[0]] if d and not d[1] else []
        return {"record": p["record"], "offer": RULES["offers"], "other_partners": others, "why": "a delivery failed; a new time, a pickup point or another delivery company is offered once a person confirms it, and the customer chooses"}


def register(flow, platform):
    platform.move_auto = MoveAutomations(flow, platform)
    return platform.move_auto
