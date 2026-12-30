"""LynkBooking's automations of build section 8 (blueprint 64.11, 64.12, 63.4 and 67.9), registered in catalog/automations.v1.json and
run by LynkFlow (services/flow.py):

- booking-reminder: the day before, a guest is reminded; a text reply of YES says I am coming.
- act-alert: a person is told once when somebody they follow is on stage somewhere new.
- price-alert: a person is told once when a stay or a trip they follow reaches the price they set (LynkBooking Pass Plus and up).
- disruption-rebook: a cancelled or late part finds the person's own bookings it breaks and drafts other times or the money back. The
  person chooses; nothing is moved, cancelled or paid by itself. What was paid and will not be given is refund_due.
- queue-appointments: a booked time is on the queue keeper's list for that day, so the guest is called at that time.
- survey-after-stay: one short question when the visit is over, only to a guest who came and only as often as the survey allows.
- hold-capture: when the service was given, the charge of the held amount is prepared; a person confirms it and only the provider's
  answer makes it charged.

It follows the booking events of the log and keeps only references: a customer is their LynkCRM record or their account, never a name
or a contact, and no event written here carries one. LynkOmni never holds the money."""
import calendar, json, os, time

from services.improvements import Table

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "booking-find.v1.json"), encoding="utf-8") as f:
    FIND = json.load(f)
RULES = FIND["automation"]
_TS = "%Y-%m-%dT%H:%M:%SZ"
OPEN = ("confirmed",)


def _at(text): return calendar.timegm(time.strptime(text, _TS))
def _whole(n): return isinstance(n, int) and not isinstance(n, bool)


class BookingAutomations:
    def __init__(s, flow, platform):
        s.f, s.p, db = flow, platform, platform.c.store.db
        s.bk, s.alerts, s.trips = Table(db, "ba_bookings"), Table(db, "ba_alerts"), Table(db, "ba_trips")
        s.links, s.holds, s.n = Table(db, "ba_queue_links"), Table(db, "ba_holds"), Table(db, "ba_counts")
        s.quote = lambda listing, ask: None                # LynkBooking's own price for a followed place: {"total", "currency"} or None when nothing is free
        s.options = lambda merchant, booking, free_from: []   # LynkBooking's own other times: [{"id", "starts_at", "more"}]
        s.fee = lambda merchant, booking: 0                # what moving this booking costs now, by the rule shown when it was booked
        s.mover = None                                     # LynkBooking moves it: fn(merchant, booking, option_id) -> True
        s.capture = None                                   # the licensed payment provider: fn(hold) -> None; its answer comes through capture_answer
        platform.c.store.observers.append(s._follow)
        platform.message_desk.on_yes["booking_reminder"] = s._yes
        for aid, fn in {"booking-reminder": s._remind, "price-alert": s._price, "act-alert": s._acts, "disruption-rebook": s._disrupted, "queue-appointments": s._queue,
                        "survey-after-stay": s._survey, "hold-capture": s._capture_draft}.items():
            flow.handle(aid, fn)
        flow.on_tick.append(s._completed)

    # ---- the bookings, from the log
    def _follow(s, m, type_, p, at):
        if not type_.startswith("Booking") or not p.get("booking_id"):
            return
        key = f"{m}|{p['booking_id']}"; r = s.bk.get(key)
        if type_ == "BookingConfirmed":
            starts = _at(p["starts_at"])
            s.bk.put(key, {"m": m, "id": p["booking_id"], "kind": p["kind"], "place": p["place_id"], "from": starts, "to": starts + p["minutes"] * 60, "record": p.get("customer_id"),
                           "person": (r or {}).get("person"), "total": p["total"], "currency": p["currency"], "paid": 0, "state": "confirmed", "coming": False, "reminded": False, "over": False})
            s._fire(m, "BookingConfirmed", {"booking_id": p["booking_id"]}, at)
        elif r is None:
            return
        elif type_ == "BookingPaid": r["paid"] = r["paid"] + p["amount"]
        elif type_ == "BookingRefunded": r["paid"] = r["paid"] - p["amount"]
        elif type_ == "BookingCheckedIn": r["state"] = "checked_in"
        elif type_ == "BookingNoShow": r["state"] = "no_show"
        elif type_ == "BookingCancelled":
            r["state"] = "cancelled"
            if p["by"] == "business" and r["person"]:
                s._fire(r["person"], "BookingDisrupted", {"merchant": m, "booking_id": r["id"], "why": "part_gone", "ends": None}, at)

    def _fire(s, subject, trigger, payload, at):
        return s.f.on_event(subject, {"id": f"ba:{trigger}:{payload.get('merchant', subject)}:{payload['booking_id']}:{payload.get('ends')}", "type": trigger, "payload": payload})

    def bind(s, person, merchant, booking):
        """The person booked with their own LynkOmni account, so their bookings with different businesses make one journey."""
        r = s.bk.get(f"{merchant}|{booking}")
        if r is None: raise KeyError("no such booking")
        if r["person"] not in (None, person): raise PermissionError("another person's booking")
        r["person"] = person

    def _who(s, r): return r["person"] or r["record"]

    # ---- the reminder and YES
    def _remind(s, f, m, p, now):
        due = [r for k, r in s.bk.items() if k.startswith(m + "|") and r["state"] == "confirmed" and not r["reminded"] and s._who(r)
               and 0 < r["from"] - now <= RULES["remind_before_h"] * 3600]
        for r in due:
            r["reminded"] = True
            s.p.notifier.notify("booking_reminder", s._who(r), f"remind:{m}:{r['id']}", now, business=m, record=r["id"])
        return {"reminded": len(due), "why": "these bookings are within a day; a reply of YES tells the business the guest is coming"} if due else None

    def _yes(s, person, business, record):
        r = s.bk.get(f"{business}|{record}")
        if r is None or s._who(r) != person or r["state"] != "confirmed": return "not_open"
        r["coming"] = True; return "coming"

    # ---- price alerts
    def follow(s, person, listing, ask, under, currency, now=None):
        if not s.p.billing.entitlement(person, "lynkbooking").get("price_alerts"): raise PermissionError("price alerts come with LynkBooking Pass Plus")
        if not _whole(under) or under < 1: raise ValueError("a price is a whole amount in the currency's smallest unit")
        mine = [a for k, a in s.alerts.items() if a["person"] == person and a["state"] == "on"]
        same = next((a for a in mine if a["listing"] == listing and a["ask"] == ask), None)
        if same: same["under"] = under; return same["id"]
        if len(mine) >= FIND["alerts"]["most"]: raise ValueError("the most price alerts at one time is reached")
        q = s.quote(listing, ask)
        if q and q["currency"] == currency and q["total"] <= under: raise ValueError("it already costs that or less")
        i = f"{person}|{s._next('alert')}"; s.alerts.put(i, {"id": i, "person": person, "listing": listing, "ask": ask, "under": under, "currency": currency, "state": "on"}); return i

    def stop_following(s, person, alert):
        a = s.alerts.get(alert)
        if a is None or a["person"] != person: raise KeyError("no such alert")
        a["state"] = "stopped"

    def _next(s, what):
        r = s.n.get(what); n = (r["n"] if r else 0) + 1; s.n.put(what, {"n": n}); return n

    def _price(s, f, person, p, now):
        day, told = time.strftime("%Y-%m-%d", time.gmtime(now)), 0
        for k, a in s.alerts.items():
            if a["person"] != person or a["state"] != "on": continue
            if a["ask"]["date"] < day: a["state"] = "over"; continue
            q = s.quote(a["listing"], {**a["ask"], "now": now})
            if not q or q["currency"] != a["currency"] or q["total"] > a["under"]: continue          # another currency is never converted
            a["state"], a["at_price"] = "told", q["total"]; told += 1
            s.p.notifier.notify("booking_price_fell", person, f"price:{a['id']}", now, record=a["id"], facts={"amount_minor": q["total"], "currency": q["currency"]})
        return {"told": told, "why": "a price this person follows reached the amount they set; they are told once and nothing is booked"} if told else None

    def _acts(s, f, person, p, now):
        new = s.p.booking_person.new_acts(person, now)
        for i in new: s.p.notifier.notify("booking_act_on", person, f"act:{i}", now, record=i)
        return {"told": len(new), "why": "somebody this person follows is on sale again; told once for each event and nothing is booked"} if new else None

    # ---- a part of a journey is late or gone
    def late(s, person, merchant, booking, minutes, now=None):
        r = s.bk.get(f"{merchant}|{booking}")
        if r is None or r["person"] != person: raise KeyError("no such booking")
        if not _whole(minutes) or not 0 < minutes <= 2880: raise ValueError("minutes late is a whole number, at most two days")
        return s.f.on_event(person, {"id": f"ba:late:{merchant}:{booking}:{minutes}", "type": "BookingDisrupted", "payload": {"merchant": merchant, "booking_id": booking, "why": "too_close", "ends": r["to"] + minutes * 60}}, now=now)

    def _disrupted(s, f, person, p, now):
        hit = s.bk.get(f"{p['merchant']}|{p['booking_id']}")
        if hit is None or hit["person"] != person: return None
        gone, gap = p["ends"] is None, FIND["trip"]["gap_min"] * 60
        free, parts = hit["to"] if gone else p["ends"] + gap, []
        for r in sorted((r for _, r in s.bk.items() if r["person"] == person and r["state"] in OPEN), key=lambda r: r["from"]):
            stay = r["kind"] == "stay"
            if (r["m"], r["id"]) == (hit["m"], hit["id"]) or r["from"] < hit["from"] or r["from"] - hit["to"] > RULES["journey_h"] * 3600: continue
            if (stay if gone else (r["to"] >= free if stay else r["from"] >= free)): continue          # a room is kept for a late guest
            fee = s.fee(r["m"], r["id"])
            parts.append({"merchant": r["m"], "booking": r["id"], "why": p["why"], "short_min": 0 if gone else -(-(free - r["from"]) // 60), "fee_minor": fee, "currency": r["currency"],
                          "options": [] if fee else s.options(r["m"], r["id"], free)[: FIND["trip"]["options"]]})
        owed = hit["paid"] if gone else 0
        if not parts and not gone: return None                 # only late, and it breaks nothing; one that is cancelled is always told
        i = f"{person}|{s._next('trip')}"
        s.trips.put(i, {"id": i, "person": person, "merchant": hit["m"], "booking": hit["id"], "parts": parts, "refund_due": owed, "currency": hit["currency"], "answers": {}, "at": now})
        s.p.notifier.notify("booking_trip_changed", person, f"trip:{i}", now, record=i, facts={"parts": len(parts)})
        return {"trip": i, "parts": len(parts), "refund_due": owed, "why": "a part of this journey is late or cancelled; these are the bookings it breaks and the other times that are free. The person chooses"}

    def trip(s, person, trip):
        t = s.trips.get(trip)
        if t is None or t["person"] != person: raise KeyError("no such trip")
        return dict(t)

    def choose(s, person, trip, booking, option):
        """The person's own choice for one broken part: another time, or leave it as it is. Only LynkBooking moves it."""
        t = s.trips.get(trip)
        if t is None or t["person"] != person: raise KeyError("no such trip")
        part = next((x for x in t["parts"] if x["booking"] == booking), None)
        if part is None: raise KeyError("not a part of this trip")
        if booking in t["answers"]: return t["answers"][booking]
        if option != "keep" and option not in [o["id"] for o in part["options"]]: raise ValueError("not one of the times offered")
        done = "kept" if option == "keep" else "moved" if s.mover and s.mover(part["merchant"], booking, option) else "full"
        if done != "full": t["answers"] = {**t["answers"], booking: done}
        return done

    # ---- LynkQueue on the day
    def link_queue(s, merchant, by, place, queue_place, section):
        """A manager joins a booking place to one section of LynkQueue; until then no appointment goes there."""
        if by not in s.p.queue._managers(merchant): raise PermissionError("a manager links the queue")
        if section not in [x["code"] for x in s.p.queue._sections(queue_place)]: raise ValueError("no such section")
        s.links.put(f"{merchant}|{place}", {"queue_place": queue_place, "section": section})

    def _queue(s, f, m, p, now):
        r = s.bk.get(f"{m}|{p['booking_id']}"); link = r and s.links.get(f"{m}|{r['place']}")
        if not link or r["kind"] not in RULES["queue_kinds"] or not s.p.billing.entitlement(m, "lynkqueue").get("appointments"): return None
        r["queue"] = link["queue_place"]; r["section"] = link["section"]
        return {"booking": r["id"], "section": link["section"], "why": "this booked time is on the queue's list for its day; at check-in the guest gets a ticket for that time"}

    def appointments(s, queue_place, day_start, day_end):
        """What the queue keeper holds for one day: the booking, its section and its start. Never a customer. A cancelled one is gone."""
        return sorted(({"booking": r["id"], "section": r["section"], "starts": r["from"]} for _, r in s.bk.items()
                       if r.get("queue") == queue_place and r["state"] == "confirmed" and day_start <= r["from"] < day_end), key=lambda x: (x["starts"], x["booking"]))

    # ---- the visit is over
    def _completed(s, kind, subjects, now):
        out = []
        if kind != "hourly": return out
        for _, r in list(s.bk.items()):
            if r["m"] in subjects and r["state"] == "checked_in" and not r["over"] and r["to"] <= now:
                r["over"] = True
                out += s.f.on_event(r["m"], {"id": f"ba:over:{r['id']}", "type": "BookingCompleted", "payload": {"booking_id": r["id"]}}, now=now)
        return out

    def _survey(s, f, m, p, now):
        r = s.bk.get(f"{m}|{p['booking_id']}"); who = r and s._who(r)
        asked = who and s.p.survey.ask_after(m, "booking", person=who, now=now)
        return {"asked": 1, "why": "the visit is over; one short question, never more often than the survey's rest time allows"} if asked else None

    # ---- money the provider holds until the service is given
    def held(s, merchant, reference, amount, currency, until):
        """Written by the cloud on the provider's own answer: the provider holds this amount on the customer's card or wallet."""
        if not _whole(amount) or amount < 1: raise ValueError("a held amount is a whole amount in the smallest unit")
        k = f"{merchant}|{reference}"
        if k not in s.holds: s.holds.put(k, {"m": merchant, "ref": reference, "amount": amount, "currency": currency, "until": until, "state": "held", "charge": 0})
        return dict(s.holds.get(k))

    def service_given(s, merchant, reference, amount, now=None):
        h = s.holds.get(f"{merchant}|{reference}")
        if h is None: raise KeyError("no such hold")
        if not _whole(amount) or not 0 < amount <= h["amount"]: raise ValueError("never more than the amount held")
        return s.f.on_event(merchant, {"id": f"ba:given:{reference}", "type": "ServiceGiven", "payload": {"reference": reference, "amount": amount}}, now=now)

    def _capture_draft(s, f, m, p, now):
        h = s.holds.get(f"{m}|{p['reference']}")
        if h is None or h["state"] != "held" or now >= h["until"]: return None
        h["state"], h["charge"] = "drafted", p["amount"]
        return {"reference": h["ref"], "charge_minor": h["charge"], "back_minor": h["amount"] - h["charge"], "currency": h["currency"], "why": "the service was given; this charges the held amount once a person confirms, and the rest goes free"}

    def confirm_charge(s, merchant, draft, person, role, now=None):
        d = next((x for x in s.f.drafts(merchant) if x["id"] == draft and x["automation"] == "hold-capture"), None)
        if d is None: raise KeyError("no waiting draft")
        h = s.holds.get(f"{merchant}|{d['did']['reference']}")
        if (time.time() if now is None else now) >= h["until"]: h["state"] = "expired"; return "expired"      # the provider let it go: nothing is charged
        if s.capture is None: raise PermissionError("the payment provider is not connected in this country yet")
        if s.f.approve_draft(merchant, draft, person, role) != "approved": return "waiting"
        h["state"] = "sent"; s.capture(dict(h)); return "sent"

    def capture_answer(s, merchant, reference, ok):
        """The provider's own answer; a repeat changes nothing."""
        h = s.holds.get(f"{merchant}|{reference}")
        if h["state"] == "sent": h["state"] = "charged" if ok else "failed"
        return h["state"]


def register(flow, platform):
    platform.booking_auto = BookingAutomations(flow, platform)
    return platform.booking_auto
