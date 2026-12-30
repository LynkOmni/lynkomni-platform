"""LynkBooking in the cloud (section 8; BOOKING UPDATE, master blueprint 64): every business's own bookings, kept and answered by the engine of
core/bookings.py, which gives the same answers as the page (ts/src/booklive.ts).

- One place decides: a phone, the front desk, LynkAssist and a business's own website all ask here, so no place is ever sold twice.
- Outside this file a booking is only its own long id; the engine's short ids stay inside. A customer is a reference; no event, answer or
  message carries a name or a contact.
- Booked is written to the log only when the engine says so. Money counts only on the provider's own answer (`paid`, `refunded`: the cloud
  alone calls them, never a page), and what is owed back is named until the provider gave it back.
- The rest of LynkBooking hangs on it: reminders, price alerts and broken journeys (services/booking_automations.py), several people paying
  one booking (services/booking_links.py), LynkAssist, the books and LynkCRM, all through the log or the hooks set in `__init__`.

Every answer is {"ok": True, ...} or {"ok": False, "why": a short reason}; ts/src/bookcloud.ts is the page's side."""
import hashlib
import secrets
import time

from contract.tools.validate_contract import uuid4, uuid7
from core import bookings as B
from core import market as MK
from core.stay_rules import HOMES, StayRules
from core.bookings_plus import Plus
from core.regions import countries_list
from merchant.cloud import REGISTRY
from services.booking_automations import FIND
from services.booking_houses import S as HOUSE
from services.booking_houses import BookingHouses
from services.booking_money import BookingMoney
from services.booking_orders import KINDS, BookingOrders
from services.booking_stay import BookingStay
from services.booking_wishes import BookingWishes
from services.improvements import Table

HL = HOUSE["later"]["before_s"]
ROLES = {"owner": "owner", "manager": "manager", "staff": "desk", "accountant": "staff", "auditor": "staff"}         # a booking role for every base role (catalog/shared.v1.json)
ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"
CART = "cart:"                                                       # paid through LynkCart by several people: services/booking_links.py writes those parts
SETUP = ("n", "places", "units", "services", "sessions", "busy", "old")
LOOK_DAYS = 120                                                      # how far ahead a page is told what is taken; the cloud itself looks as far as asked
BACK_DAYS = 7                                                        # how long an act of a desk without internet may wait
SHELF_MOST = 200                                                              # offers in one answer to a page that finds; the page then says there are more
INNER = ("pass:", "gift:", "back:")                                  # a pass or a gift was paid before: using it brings no new money
CASH = "cash:"                                                       # taken in person: the device's own PaymentRecorded is its record
PLUS_ACTS = ("deposit_rule", "room_way", "room_lock", "key_stop", "pass_kind", "pass_sell", "pass_cash", "use_pass", "gift_sell", "gift_cash", "use_gift", "gift_back", "rules", "last", "form", "answer_for", "reply")
GIFT_DAYS = 365                                                      # how long a gift that is bought online lasts
GIVEN = "\0"                                                         # a ticket's digest made on a desk: only an act carries one, never a typed code
FIND_DAYS = 3                                                        # how far ahead another time is looked for


def _ts(t): return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(t))


class People:
    """Who somebody is for this business, asked anew each time: a role that was taken away stops at once."""
    def __init__(s, p, m): s.p, s.m = p, m
    def get(s, who, d=None): return "owner" if who == s.m else ROLES.get(s.p.shared.role(s.m, who), d)


class LiveBookings:
    def __init__(s, platform):
        s.p, db = platform, platform.c.store.db
        s.setup, s.rows, s.waits, s.pub = Table(db, "bk_setup"), Table(db, "bk_rows"), Table(db, "bk_waits"), Table(db, "bk_public")
        s.live, s.t = {}, 0
        s.name = lambda person: (platform.account.display_name(person) or {}).get("name") or person                            # the name a person chose to be shown by
        s.code = lambda: "".join(secrets.choice(ALPHABET) for _ in range(10))
        a, l = platform.booking_auto, platform.booking_links
        a.quote, a.options, a.fee, a.mover, l.paid_in_full = s._price_of, s._options, s._fee, s._move, s._all_paid
        platform.message_desk.on_yes["booking_reminder"] = s._yes
        s.ops = {"look": s._look, "find": s._find, "price": s._price, "hold": s._hold, "book": s._book, "mine": s._mine, "cancel": s._cancel, "change": s._change, "times": s._times, "coming": s._coming, "self_in": s._self_in, "wait": s._wait, "leave_wait": s._leave_wait, "waits": s._waits, "dispute": s._dispute,
                 "pass_on": s._pass_on, "pay": s._pay, "share": s._share, "day": s._day, "door": s._door, "answer": s._answer, "no_show": s._no_show, "settle": s._settle, "clash": s._clash, "back": s._back, "join": s._join, "units": s._units, "setup": s._setup, "place": s._place, "unit": s._unit, "service": s._service, "session": s._session, "block": s._block, "offer": s._offer, "desk": s._desk, "acts": s._acts}
        s.done, s.more = Table(db, "bk_acts"), Table(db, "bk_plus")
        s.plus = {"deposit_rule": s._deposit_rule, "room_way": s._room_way, "room_lock": s._room_lock, "key_stop": s._key_stop, "rules": s._rules, "last": s._last, "form": s._form, "pass_sell": s._pass_sell, "pass_cash": s._pass_cash, "gift_sell": s._gift_sell, "gift_cash": s._gift_cash, "pass_kind": s._pass_kind, "reply": s._reply,                      # the business
                  "use_pass": s._use_pass, "use_gift": s._use_gift, "gift_back": s._gift_back, "answers": s._answers, "review": s._review, "pass_buy": s._pass_buy, "gift_buy": s._gift_buy, "repeat": s._repeat, "calendar": s._calendar}                                                              # the customer
        s.ops |= {**s.plus, "said": s._said, "answer_ask": s._answer_ask, "deposit_ask": s._deposit_ask, "open_room": s._open_room, "talk": s._talk, "talk_read": s._talk_read, "said_bad": s._said_bad, "passes": s._passes, "reviews": s._reviews, "prices": s._prices}
        s.money = BookingMoney(s.p); s.orders, s.houses, s.stays, s.wishes = BookingOrders(s), BookingHouses(s), BookingStay(s), BookingWishes(s); s.ops |= s.orders.ops | s.houses.ops | s.stays.ops | s.wishes.ops
        s.does = {"add_place": s._a_place, "add_unit": lambda e, m, by, a: e.add_unit(a["place"], a["name"], a["kind"], by, a.get("fits", 1), a.get("hours")), "add_service": lambda e, m, by, a: e.add_service(by, **a), "add_session": lambda e, m, by, a: e.add_session(by, a["service"], a["from"], a.get("minutes"), a.get("room", 0), a.get("seats")),
                  "block": lambda e, m, by, a: e.block(by, a["unit"], a["from"], a["to"], a.get("why") or "", a.get("outside")), "sell": s._a_sell, "book": lambda e, m, by, a: e.book(a["id"]), "cash": lambda e, m, by, a: e.paid(a["id"], a["amount"], CASH + a["ref"]), "cash_back": lambda e, m, by, a: e.refunded(a["id"], a["amount"], CASH + a["ref"]),
                  "answer": s._a_answer, "price_kept": lambda e, m, by, a: e.price_kept(a["id"], a["quote"], by), "cancel": lambda e, m, by, a: e.cancel(a["id"], "business", by), "call_off": lambda e, m, by, a: e.call_off(a["session"], by), "change": lambda e, m, by, a: e.change(a["id"], a["ask"], by), "no_show": lambda e, m, by, a: e.no_show(a["id"], by), "settle": lambda e, m, by, a: e.settle(a["id"], a["keep"], by), "clash": lambda e, m, by, a: e.settle_clash(a["id"], a["how"], by),
                  "units": lambda e, m, by, a: e.to_units(a["id"], a["units"], by), "ends_at": lambda e, m, by, a: e.ends_at(a["id"], a["to"], a["quote"], by), "less": lambda e, m, by, a: e.less(a["id"], a["amount"], a["tag"], by), "wait": lambda e, m, by, a: e.wait(a["service"], s._ask(a), s._named(e, m, a["customer"])), "leave_wait": lambda e, m, by, a: e.leave_wait(a["id"], e.s["waits"][a["id"]]["customer"]),
                  "in": lambda e, m, by, a: e.self_in(a["id"], e.get(a["id"])["customer"]), "door": s._a_door, "pass_kind": s._pass_kind, "pass_sell": lambda e, m, by, a: s._pass_sell(e, m, by, a), "pass_cash": s._pass_cash, "use_pass": lambda e, m, by, a: e.plus.use_pass(a["id"], a["pass"], s._shown(e.get(a["id"])["customer"]) == s._shown(e.s["plus"]["passes"][a["pass"]]["customer"])),
                  "gift_sell": lambda e, m, by, a: e.plus.gift(a["amount"], a["currency"], a["days"], GIVEN + str(a["code"])), "gift_cash": s._gift_cash, "use_gift": lambda e, m, by, a: e.plus.use_gift(a["id"], GIVEN + str(a["code"]), GIVEN + str(a["rest"]) if a.get("rest") else None), "gift_back": lambda e, m, by, a: e.plus.gift_back(a["id"], GIVEN + str(a["code"])),
                  "talk": lambda e, m, by, a: s.p.booking_talk.write(m, e.get(a["id"]), "desk", a["words"], a["key"], s.t, a.get("lang") or "en"), "talk_read": lambda e, m, by, a: s.p.booking_talk.read(m, e.get(a["id"])["told"]["id"], "desk", s.t),
                  "house": lambda e, m, by, a: s.houses._set(e, m, by, a), "adds": lambda e, m, by, a: e.set_adds(a["service"], a["adds"], by), "page": s.orders._page, "answer_first": s.orders._answer, "wrong_answer": s.stays._at_desk, "group_offer": s.stays._offer, "group_no": s.stays._no, "wish_yes": s.wishes._yes, "wish_no": s.wishes._no, "deposit_rule": s._deposit_rule, "room_way": s._room_way, "room_lock": s._room_lock, "key_stop": lambda e, m, by, a: s.p.room_keys.stop(m, e.get(a["id"])["told"]["id"], a["on"] is True), "rules": s._rules, "last": s._last, "calendar": s._calendar, "form": s._form, "answer_for": lambda e, m, by, a: e.plus.answer(a["id"], a["n"], s._keep(m, "booking_answer", str(a["words"])), by), "reply": lambda e, m, by, a: e.plus.reply(a["id"], s._keep(m, "booking_reply", str(a["words"])), by), "offer": lambda e, m, by, a: s._offer(e, m, by, a)}

    # ---- kept and written
    def engine(s, m):
        e = s.live.get(m)
        if e is None:
            x = s.setup.get(m); state = {"n": 0, "places": {}, "units": {}, "services": {}, "sessions": {}, "busy": [], "bookings": {}, "waits": {}, "old": [], **(dict(x) if x else {}), "plus": dict(s.more.get(m) or {})}
            key = lambda r: int(r["id"][2:])
            state["bookings"] = {r["id"]: r for r in sorted((dict(r) for k, r in s.rows.items() if k.startswith(m + "|")), key=key)}
            state["waits"] = {r["id"]: r for r in sorted((dict(r) for k, r in s.waits.items() if k.startswith(m + "|")), key=key)}
            e = s.live[m] = B.Bookings(People(s.p, m), lambda: s.t, s.code, lambda c: c[1:] if c.startswith(GIVEN) else hashlib.sha256(f"{m}|{c}".encode()).hexdigest(), state); e.plus = Plus(e)
            StayRules(e, lambda app, c: s.p.desk_records.all(m, app, c)); s.houses.hook(m, e); s.stays.hook(m, e)                  # a hotel's taxes and agents' rooms, a home's closed days and long stays
        return e

    def _done(s, m, e, news=()):
        """What an act changed is kept, then told to the log: booked first, then its money, then how it ended."""
        for i in sorted(e.touched, key=lambda i: int(i[2:])):
            if i.startswith("wt"): s.waits.put(f"{m}|{i}", e.s["waits"][i]); continue
            b = e.get(i); told = b.setdefault("told", {"id": uuid7(), "state": "", "paid": 0, "back": 0, "start": None})
            if not b["told"].get("known"): s.pub.put(b["told"]["id"], {"m": m, "id": i}); told["known"] = True
            s._tell(m, e, b, told); s.rows.put(f"{m}|{i}", b)
        s._books(m, e, {e.get(i)["pass"] for i in e.touched if i.startswith("bk")} - {None}); e.touched.clear(); s.setup.put(m, {k: e.s[k] for k in SETUP})
        for o in [*news, *e.offers()]:
            s.p.notifier.notify("booking_place_free", o["customer"], f"free:{m}:{o['wait']}:{o['until']}", s.t, business=m, record=e.get(o["booking"])["told"]["id"])

    def _books(s, m, e, passes=()):
        """What passes and gifts bring into the books (services/booking_office.py): the money once, when it was taken; a pass is income visit by visit, and what was never used when it ends."""
        x, O, kept, box = e.s["plus"], s.p.booking_office, False, lambda ref: "1000" if ref.startswith(CASH) else "1010"
        for g in x["gifts"].values():
            if g["paid"] and not g.get("posted") and not g["paid"].startswith(INNER): O.gift_sold(m, g["amount"], box(g["paid"])); g["posted"] = kept = True
        for i, p in x["passes"].items():
            if not p["paid"] or (p.get("posted") and i not in passes and s.t < p["paid"]["t"] + p["days"] * B.DAY) or p.get("over"): continue
            if not p.get("posted"): O.pass_money(m, sold=p["price"], account=box(p["paid"]["ref"])); p["posted"], p["earned"], kept = True, 0, True
            n = sum(1 for b in e.s["bookings"].values() if b["pass"] == i and (b["state"] == "checked_in" or (b["state"] in ("cancelled", "no_show") and b["fee"] > 0)))
            p["over"] = s.t >= p["paid"]["t"] + p["days"] * B.DAY and not any(b["pass"] == i and b["state"] in ("held", "asked", "confirmed") for b in e.s["bookings"].values()); now = p["price"] if p["over"] else p["price"] * n // p["uses"]
            if now != p["earned"]: O.pass_money(m, earned=now - p["earned"]); p["earned"] = now
            kept = True
        if kept: s.more.put(m, x)

    def _tell(s, m, e, b, told):
        v, q, pub, ev = e.service(b["service"]), b["quote"], told["id"], lambda type_, **x: s.p.cloud.event(m, type_, {"booking_id": told["id"], **x}, now=s.t)
        if b["state"] in ("confirmed", "checked_in") and not told["state"] and not b["clash"]:
            told.update(state="confirmed", start=b["from"])
            ev("BookingConfirmed", kind=v["kind"], place_id=e.s["places"][v["place"]]["public"], starts_at=_ts(b["from"]), minutes=max(1, (b["to"] - b["from"]) // 60), guests=b["guests"], source=b["source"], total=q["total"], currency=q["currency"], **({"customer_id": b["record"]} if b.get("record") else {}))
            if not b["log"][0]["what"].startswith("offline:") and not e.may(b["customer"], "see") and not b.get("record"): s.p.booking_auto.bind(b["customer"], m, pub)
            s.p.notifier.notify("booking_confirmed", b["customer"], f"booked:{pub}", s.t, business=m, record=pub)
        if not told["state"]: return                                 # nothing was booked: what was paid is owed back in full, and the books never knew a booking
        for x in b["paid"][told["paid"]:]:
            told["paid"] += 1; had = sum(p["amount"] for p in b["paid"][:told["paid"]])
            if x["ref"].startswith((CASH, "gift:")): s.p.booking_office.taken(m, pub, x["amount"], "1000" if x["ref"].startswith(CASH) else "2200")
            if not x["ref"].startswith((CART, CASH, *INNER)): ev("BookingPaid", part="full" if had >= q["total"] and told["paid"] == 1 else "balance" if had >= q["total"] else "deposit", amount=x["amount"], currency=q["currency"], provider_reference=x["ref"])
        if told["start"] != b["from"] and b["state"] == "confirmed":
            told["start"] = b["from"]
            if "BookingRescheduled" in REGISTRY["events"]: ev("BookingRescheduled", starts_at=_ts(b["from"]), minutes=max(1, (b["to"] - b["from"]) // 60), by="customer" if b["log"][-1]["by"] == b["customer"] else "business")
        if b["state"] != told["state"]:
            if b["state"] == "checked_in": ev("BookingCheckedIn")
            elif b["state"] == "no_show": ev("BookingNoShow", fee=b["fee"], currency=q["currency"])
            elif b["state"] in ("cancelled", "released"): ev("BookingCancelled", by="customer" if b["log"][-1]["by"] == b["customer"] else "business", fee=b["fee"], currency=q["currency"])
            told["state"] = b["state"]
            if b["state"] == "cancelled" and b["log"][-1]["by"] != b["customer"] and (i := s.orders._last(e, m, b["customer"], {"booking": pub})): s.money.off("order", m, i)
        for x in b["back"][told["back"]:]:
            told["back"] += 1
            if x["ref"].startswith((CASH, "back:")): s.p.booking_office.back(m, pub, x["amount"], "1000" if x["ref"].startswith(CASH) else "2200")
            if not x["ref"].startswith((CASH, *INNER)): ev("BookingRefunded", amount=x["amount"], currency=q["currency"], provider_reference=x["ref"])

    # ---- the ways in
    def call(s, person, m, op, a=None, now=None):
        """person: from the signed-in session, never from the page. m: the business the booking is with."""
        s.t = int(time.time() if now is None else now); f = s.ops.get(op)
        if op == "shelf" and person and isinstance(a or {}, dict): rows = s.shelf((a or {}).get("svc") or None, s.t); return {"ok": True, "rows": rows[:SHELF_MOST], "more": len(rows) > SHELF_MOST}      # of no single business
        if op not in s.ops and (r := s.p.booking_person.call(person, op, a or {}, s.t)) is not None: return r                             # saved things and followed prices lie with the person
        if op in s.p.booking_photos.ops and person and isinstance(a or {}, dict): return s.p.booking_photos.call(person, m, op, a or {}, s.engine(m).may(person, "set_up"))
        if f is None or not isinstance(a or {}, dict) or not person: return B.no("none")
        e = s.engine(m)
        try: r = f(e, m, person, a or {})
        except (KeyError, TypeError, ValueError, AttributeError, IndexError): s.live.pop(m, None); return B.no("none")          # nothing is half done: what was kept before counts
        if op in s.plus or op in ("order_gift", "gift_return"): s.more.put(m, e.s["plus"])
        s._done(m, e); return r

    def paid(s, booking, amount, reference, now=None):
        """The provider's own answer, written by the cloud alone; the same answer twice changes nothing."""
        return s._cloud(booking, now, lambda e, i, b: e.paid(i, amount, reference))

    def pass_paid(s, m, i, amount, reference, now=None): return s._cloud_more(m, now, lambda e: e.plus.pass_paid(i, amount, reference))
    def gift_paid(s, m, i, amount, reference, now=None): return s._cloud_more(m, now, lambda e: e.plus.gift_paid(i, amount, reference))
    def _cloud_more(s, m, now, f): s.t = int(time.time() if now is None else now); e = s.engine(m); r = f(e); s.more.put(m, e.s["plus"]); s._done(m, e); return r

    def refunded(s, booking, amount, reference, now=None): return s._cloud(booking, now, lambda e, i, b: e.refunded(i, amount, reference))

    def _cloud(s, booking, now, f):
        r = s.pub.get(booking)
        if r is None: return B.no("no_booking")
        s.t = int(time.time() if now is None else now); e = s.engine(r["m"]); out = f(e, r["id"], e.get(r["id"])); s._done(r["m"], e); return s._out(e, out)

    def tick(s, now=None):
        """The clock: holds that ran out, places nobody confirmed, and the waiting list."""
        out = []
        for m, _ in list(s.setup.items()):
            s.t = int(time.time() if now is None else now); e = s.engine(m); r = e.tick(); s.stays.tick(m, e, s.t); s.wishes.tick(m, s.t); s._done(m, e, r["offers"])
            for k in ("passes", "gifts"):                               # asked for online and not paid within a day: it never was
                old = [i for i, x in e.s["plus"][k].items() if not x["paid"] and x.get("asked") and x["asked"] + B.DAY <= s.t]
                for i in old: e.s["plus"][k].pop(i)
                if old: s.more.put(m, e.s["plus"])
            if r["released"]: out.append({"business": m, "released": [e.get(i)["told"]["id"] for i in r["released"]]})
        s.orders.tick(s.t); s.money.tick(s.t)
        return out

    def owed(s, m): return [{"booking": b["told"]["id"], "amount": b["owed_back"], "currency": b["quote"]["currency"]} for b in s.engine(m).s["bookings"].values() if b["owed_back"]]

    # ---- what goes out: a booking's own long id, never a short one, a digest or somebody else's name
    def _out(s, e, r):
        b = e.get(r["id"]) if r.get("ok") and r.get("id") and r["id"].startswith("bk") else None
        return r if b is None else {**r, "id": b.setdefault("told", {"id": uuid7(), "state": "", "paid": 0, "back": 0, "start": None})["id"], "state": b["state"], "until": b["until"]}

    def _own(s, e, m, a):
        r = s.pub.get(a["booking"])
        if r is None or r["m"] != m: raise KeyError("no such booking")
        return r["id"]

    def _card(s, m, e, b):
        """The person's own booking, as the page's engine keeps one (ts/src/booklive.ts Bk). The ticket's code is never here: it was given once."""
        keep = ("service", "units", "session", "seats", "from", "to", "guests", "source", "quote", "state", "until", "made", "owed_back", "cash", "asked", "coming", "fee", "first", "dispute", "clash", "ask", "pass")
        money = lambda l: [{"amount": x["amount"], "ref": f"{n}", "t": x["t"]} for n, x in enumerate(l)]
        return {"id": b["told"]["id"], **{k: b[k] for k in keep}, "paid": money(b["paid"]), "back": money(b["back"]), **({"who": w} if (w := s.stays.shown_who(b)) else {}), **({"later": b["quote"]["free_until"] - HL} if b.get("later") and b["quote"]["free_until"] else {}), "log": [{"t": x["t"], "what": x["what"], "by": ""} for x in b["log"]], "shared": s._parts(m, b["told"]["id"]) if b["state"] == "held" else [], "reviewed": b["id"] in s.engine(m).s["plus"]["reviews"], "answered": sorted(int(n) for n in s.engine(m).s["plus"]["answers"].get(b["id"], {})), "talk": {**s.p.booking_talk.shown(m, b["told"]["id"], "guest"), "open": s.p.booking_talk.open(b, s.t)}, "rooms": [{"name": e.s["units"][u]["name"], "way": s.engine(m).s["plus"].get("ways", {}).get(u, ""), "id": u, "key": s.p.room_keys.shown(m, b["told"]["id"], u, s.t)} for u in b["units"] if e.s["units"][u]["kind"] == "room"] if b["state"] == "checked_in" else [], **({"deposit": {"amount": b["keep_free"], "ready": s.p.deposits.ready(m), "now": s.p.deposits.shown(m, b["told"]["id"])}} if b.get("keep_free") else {})}

    def public(s, m, now=None):
        """What anybody may see of a business that takes bookings, also without an account."""
        s.t = int(time.time() if now is None else now); return s._look(s.engine(m), m, "", {})

    def _look(s, e, m, who, a):
        """Everything a page needs to show free times and full prices by itself, with the same rules: what there is, and which times are taken. Never by whom, never how many bookings, and
        no discount code. The person's own bookings are left out: they come with "mine"."""
        U, end, busy, theirs = e.s["units"], s.t + LOOK_DAYS * B.DAY, {}, [b for b in e.s["bookings"].values() if e.live(b) and not b["clash"] and not (who and b["customer"] == who)]
        for b in theirs:
            v = e.service(b["service"])
            for u in b["units"]: busy.setdefault(u, []).append((b["from"] - v["before"] * 60, b["to"] + v["after"] * 60))
        for x in e.s["busy"]: busy.setdefault(x["unit"], []).append((x["from"], x["to"]))
        out = []
        for u, l in busy.items():
            last = None
            for x, y in sorted(l):
                if y <= s.t or x >= end: continue
                if last and x <= last["to"]: last["to"] = max(last["to"], y)
                else: last = {"unit": u, "from": x, "to": y}; out.append(last)
        sessions = []
        for x in e.s["sessions"].values():
            if x["from"] <= s.t or x["from"] >= end: continue
            on = [b for b in theirs if b["session"] == x["id"]]; sessions.append({**{k: x[k] for k in ("id", "service", "from", "to", "room", "seats", "stopped")}, "taken": sum(b["guests"] for b in on), "gone": sorted(y for b in on for y in b["seats"])})
        return {"ok": True, "places": [{k: p[k] for k in ("id", "name", "zone")} for p in e.s["places"].values()], "units": [{**u, "name": u["name"] if u["kind"] == "person" else ""} for u in U.values()], "services": [{k: x for k, x in {**v, "codes": {}}.items() if k != "listed"} for v in e.s["services"].values()], "sessions": sessions, "busy": out, "now": s.t,
                "more": {k: e.s["plus"][k] for k in ("rules", "last", "forms")} | {"stars": {v: e.plus.stars(v) for v in e.s["services"]}, "photos": s.p.booking_photos.shown(m), "passes": list(e.s["plus"].get("kinds", {}).values()), "deposits": {v: n for v in e.s["services"] if (n := s.p.deposits.rule(m, v))}, **s._stay_rules(m, e, who)}}

    def _stay_rules(s, m, e, who=""):
        """The taxes of each place and the price of a week or a month, so that a page's first price is already the whole one. Nothing for a business without places to sleep."""
        if not any(v["way"] == "nights" for v in e.s["services"].values()): return {}
        get = s.p.desk_records.all; return {"taxes": {p: l for p, l in get(m, "hotel", "taxes").items() if p in e.s["places"]}, "long": {v: l for v, l in get(m, "homes", "long").items() if v in e.s["services"]}, "nights": {k: HOMES["long"][k] for k in ("week_nights", "month_nights")}, "houses": (hs := {p: h for p in e.s["places"] if (h := s.houses.of(m, p))}), "scores": s._part_scores(e, hs), "again": [p for p, h in hs.items() if h.get("regular_bp") and s.stays.again(e, who, p)]}

    # ---- the customer
    @staticmethod
    def _ask(a): return {k: a["ask"][k] for k in ("start", "date", "nights", "minutes", "session", "seats", "guests", "groups", "prefer", "code", "young", "adds") if a["ask"].get(k) is not None}

    def _find(s, e, m, who, a):
        """What this business offers: everything a page needs to show it and nothing of who booked."""
        keep = ("id", "name", "way", "kind", "per", "price", "currency", "minutes", "rule", "cash", "approve", "groups", "per_person", "step")
        return {"ok": True, "services": [{**{k: v[k] for k in keep}, "place": e.s["places"][v["place"]]["name"], "zone": e.zone(v), "sessions": [{"id": x["id"], "from": x["from"], "to": x["to"], **e.left(x["id"])} for x in e.s["sessions"].values() if x["service"] == v["id"] and x["from"] > s.t and not x["stopped"]]} for v in e.s["services"].values()]}

    def _ask_of(s, e, who, a):
        """The same, and whether this person slept in the house before: only the cloud says that."""
        x, v = s._ask(a), e.service(a["service"]); return {**x, "again": True} if v and v["way"] == "nights" and s.stays.again(e, who, v["place"]) else x
    def _price(s, e, m, who, a): x = s._ask_of(e, who, a); q = e.quote(a["service"], x); return B.no(q) if isinstance(q, str) else {"ok": True, "quote": q, "why_not": e.can(a["service"], x, who)}
    def _times(s, e, m, who, a): return {"ok": True, "times": e.free(a["service"], a["date"], a["guests"], a.get("minutes"), a.get("prefer") or "")}

    def _hold(s, e, m, who, a):
        """key: the page's own word for this try, so that a press sent twice after a bad connection holds one place."""
        key = str(a.get("key") or "")[:60]; had = next((b for b in e.s["bookings"].values() if key and b.get("key") == key and b["customer"] == who), None)
        if had is not None: return s._out(e, {"ok": True, "id": had["id"], "quote": had["quote"]})
        desk = e.may(who, "desk"); customer = s._named(e, m, str(a["customer"])) if desk and a.get("customer") else who
        r = e.hold(a["service"], s._ask(a) if desk else s._ask_of(e, who, a), customer, a.get("source") if a.get("source") in ("own_link", "qr", "lynkbooking") else "front_desk" if desk else "lynkbooking", False, a.get("for_s"))
        if r["ok"]:
            b = e.get(r["id"]); b["key"] = key
            if s.p.deposits.rule(m, a["service"]): b["keep_free"] = s.p.deposits.rule(m, a["service"])          # what the guest saw when they booked
            if desk and a.get("record"): b["record"] = str(a["record"])
        return s._out(e, r)

    def _mine_only(s, e, m, who, a):
        i = s._own(e, m, a)
        if e.get(i)["customer"] != who and not e.may(who, "desk"): raise KeyError("another person's booking")
        return i

    def _book(s, e, m, who, a): return s._out(e, e.book(s._mine_only(e, m, who, a)))
    def _mine(s, e, m, who, a): return {"ok": True, "bookings": [s._card(m, e, b) for b in e.s["bookings"].values() if b["customer"] == who and b.get("told") and not b.get("group") and (b["state"] != "released" or b["owed_back"])], "groups": s.stays._groups(e, m, who, {})["groups"], "wrongs": s.stays._wrongs(e, m, who, {})["wrongs"], "wishes": s.wishes._list(e, m, who, {})["wishes"], "orders": s.orders.orders_of(m, who), "waits": s._waits(e, m, who, a)["waits"], "passes": [x for x in s._passes(e, m, who, a)["passes"] if not e.may(who, "desk") and x["left"] and x["until"] > s.t], "asks": s.p.desk_records.asks(m, {b["told"]["id"] for b in e.s["bookings"].values() if b["customer"] == who and b.get("told")})}

    def _room_way(s, e, m, who, a):
        """How to reach a room, in words, so that also a guest who cannot see finds it alone (HTL-12). Only who checked in hears it, on their own ticket."""
        w, u = " ".join(str(a["way"]).split())[:400], a["unit"]
        if not e.may(who, "set_up") or u not in e.s["units"]: return B.no("not_allowed")
        l = e.s["plus"].setdefault("ways", {}); l.pop(u, None); l.update({u: w} if w else {}); return {"ok": True}
    def _room_lock(s, e, m, who, a):
        """Which lock of the business's own lock system belongs to a room."""
        u = e.s["units"].get(a["unit"]); return s.p.room_keys.set_lock(m, a["unit"], a["lock"]) if e.may(who, "set_up") and u and u["kind"] == "room" else B.no("not_allowed")
    def _key_stop(s, e, m, who, a):
        """A desk stops a guest's key, or gives it back."""
        return s.p.room_keys.stop(m, e.get(s._own(e, m, a))["told"]["id"], a["on"] is True) if e.may(who, "desk") else B.no("not_allowed")
    def _talk(s, e, m, who, a):
        """The guest writes to the business about this booking. A desk writes only through its own acts."""
        b = e.get(s._own(e, m, a)); return s.p.booking_talk.write(m, b, "guest", a["words"], a["key"], s.t, a.get("lang") or "en") if b["customer"] == who else B.no("not_allowed")
    def _talk_read(s, e, m, who, a):
        b = e.get(s._own(e, m, a)); return s.p.booking_talk.read(m, b["told"]["id"], "guest", s.t) if b["customer"] == who else B.no("not_allowed")
    def _open_room(s, e, m, who, a):
        """The guest stands at the door of their own room. A desk never opens it from afar for somebody else."""
        b = e.get(s._own(e, m, a)); return s.p.room_keys.open(m, b, str(a["unit"]), s.t) if b["customer"] == who else B.no("not_allowed")
    def _deposit_rule(s, e, m, who, a):
        """What a guest sets aside on their card for a stay in this service, 0 for nothing."""
        return s.p.deposits.set_rule(m, a["service"], a["amount"]) if e.may(who, "set_up") and e.service(a["service"]) else B.no("not_allowed")
    def _deposit_ask(s, e, m, who, a):
        """The guest sets it aside themselves, on the payment partner's own page, from the booking until they leave."""
        b = e.get(s._own(e, m, a))
        if b["customer"] != who or not b.get("keep_free"): return B.no("not_allowed")
        if b["state"] not in ("confirmed", "checked_in") or s.t >= b["to"]: return B.no("state")
        return s.p.deposits.ask(m, b["told"]["id"], "stay", who, b["keep_free"], b["quote"]["currency"], s.t)

    def _answer_ask(s, e, m, who, a):
        """A guest answers what the business wrote down: a damage, or an outage at the place. By nobody else, and once."""
        i, kind, how = s._own(e, m, a), str(a["kind"]), str(a["how"]); b, pub = e.get(i), str(a["booking"])
        if b["customer"] != who: return B.no("not_allowed")
        q = next((x for x in s.p.desk_records.asks(m, {pub}) if (x["kind"], x["id"]) == (kind, str(a["id"]))), None)
        if q is None or q["state"] != "asked": return B.no("already")
        if kind == "outage":
            if how == "leave" and q["here"]: return B.no("state")
            r = e.cancel(i, "business", m) if how == "leave" else e.less(i, q["amount"], "outage", m) if how == "stay" and q["amount"] else {"ok": how == "stay", "why": "none"}
            if not r["ok"]: return r
        return s.p.desk_records.answer(m, pub, kind, q["id"], how)

    def _cancel(s, e, m, who, a):
        i = s._mine_only(e, m, who, a); return e.cancel(i, "customer" if e.get(i)["customer"] == who else "business", who)

    def _change(s, e, m, who, a): return s._out(e, e.change(s._mine_only(e, m, who, a), s._ask(a), who))
    def _coming(s, e, m, who, a): return e.coming(s._own(e, m, a), who)
    def _self_in(s, e, m, who, a): return s._out(e, e.self_in(s._own(e, m, a), who))
    def _dispute(s, e, m, who, a): return e.dispute(s._own(e, m, a), who)
    def _pass_on(s, e, m, who, a): return s._out(e, e.pass_on(s._own(e, m, a), who, str(a["to"]), a["price"]))
    def _wait(s, e, m, who, a): return e.wait(a["service"], s._ask(a), who)
    def _leave_wait(s, e, m, who, a): return e.leave_wait(a["wait"], who)
    def _waits(s, e, m, who, a): return {"ok": True, "waits": [{"id": w["id"], "service": w["service"], "ask": w["ask"], "ended": w["ended"], "offer": {"booking": e.get(w["offer"]["booking"])["told"]["id"], "until": w["offer"]["until"]} if w["offer"] else None} for w in e.s["waits"].values() if w["customer"] == who]}

    def _pay(s, e, m, who, a):
        """What is due now, paid on LynkCart's own page; the code stands behind the # of its address. Only the provider's answer books the place."""
        i = s._own(e, m, a); b = e.get(i); q, v = b["quote"], e.service(b["service"])
        if b["customer"] != who: raise KeyError("another person's booking")
        if b["state"] not in ("held", "confirmed") or (b["state"] == "held" and not e._held(b)): return B.no("hold_over")
        due = (q["deposit"] if a.get("deposit") is True and v["cash"] and b["state"] == "held" and not e.paid_in(b) else q["total"]) - e.paid_in(b)
        return s._link(m, b, due, None, b["until"] or b["from"], who) if due > 0 else B.no("nothing_due")

    def _share(s, e, m, who, a):
        """Several people each pay their part, or one other person pays it all; the place is kept as long as the business allows."""
        i, n = s._own(e, m, a), a["n"]; b = e.get(i)
        if not B.whole(n) or not 1 <= n <= B.R["plus"]["share_max"]: return B.no("guests")
        if b["paid"]: return B.no("state")
        k = e.keep(i, who); return k if not k["ok"] else s._link(m, b, b["quote"]["total"], [str(x + 1) for x in range(n)] if n > 1 else None, k["until"], who)

    def _link(s, m, b, amount, people, until, who):
        L = s.p.booking_links; pub = b["told"]["id"]
        if not L.drop(m, pub, who, s.t): return B.no("state")
        try: got = L.make(m, pub, amount, until, who, people=people, now=s.t)
        except (ValueError, KeyError): return B.no("cannot_pay")
        return {"ok": True, "id": pub, "code": None, "pay": got["code"], "until": until, "parts": s._parts(m, pub)}

    def _parts(s, m, pub):
        x = s.p.booking_links.state(m, pub); c = x and s.p.checkout.links.get(x["link"])
        if not c or x["over"]: return []
        return [{"who": k, "amount": n, "paid": c["paid_by"].get(k, 0) >= n} for k, n in c["shares"].items()] if c["kind"] == "collect" else [{"who": "1", "amount": x["amount"], "paid": x["paid"] >= x["amount"]}]

    # ---- passes, gifts, questions and reviews (core/bookings_plus.py)
    def _use_pass(s, e, m, who, a): return s._out(e, e.plus.use_pass(s._mine_only(e, m, who, a), a["pass"]))

    def _use_gift(s, e, m, who, a):
        """What is over comes back on a new code, given once."""
        rest = s.code(); r = s._out(e, e.plus.use_gift(s._mine_only(e, m, who, a), s._typed(a["code"]), rest)); return {**r, "gift": rest} if r.get("rest") else r

    def _gift_back(s, e, m, who, a): c = s.code(); r = e.plus.gift_back(s._mine_only(e, m, who, a), c); return {"ok": True, "gift": c} if r["ok"] else r
    @staticmethod
    def _typed(code): return "".join(ch for ch in str(code).upper() if ch.isalnum())[:40]
    def _keep(s, m, kind, words): return s.p.vault.put(f"booking|{m}", kind, words.strip()[:1000])

    def _answers(s, e, m, who, a):
        """What the business asks before the visit. The words go to the vault; the booking keeps a reference."""
        i = s._mine_only(e, m, who, a)
        for n, words in a["list"]:
            r = e.plus.answer(i, n, s._keep(m, "booking_answer", str(words)) if str(words).strip() else "", who)
            if not r["ok"]: return r
        return {"ok": True, "missing": e.plus.missing(i)}

    def _review(s, e, m, who, a):
        """Stars for a visit. The words are for the business alone, unless the guest said that everybody may read them."""
        i, words = s._own(e, m, a), str(a.get("words") or "").strip(); shown = a.get("open") is True and bool(words)
        if shown and MK.review_problem(5, words): return B.no("contact_details")
        parts, came, night = a.get("parts") or {}, a.get("as") or "", e.service(e.get(i)["service"])["way"] == "nights"          # a place to sleep: stars for each part, and with whom
        if not isinstance(parts, dict) or set(parts) - set(HOUSE["scores"]) or any(not B.whole(n) or not 1 <= n <= 5 for n in parts.values()) or came not in ("", *HOUSE["said_as"]) or ((parts or came) and not night): return B.no("parts")
        r = e.plus.review(i, a["stars"], None, who)
        if r["ok"] and (parts or came): e.s["plus"]["reviews"][i].update({**({"parts": dict(parts)} if parts else {}), **({"as": came} if came else {})})
        if r["ok"] and words: e.s["plus"]["reviews"][i].update({"words": s._keep(m, "booking_review", words)} | ({"open": True} if shown else {}))
        return r

    # ---- what guests say, for whoever looks for a place: never by whom
    @staticmethod
    def _said_key(m, i): return hashlib.sha256(f"said|{m}|{i}".encode()).hexdigest()[:24]
    def _open_words(s, e, m):
        """Words a guest gave to everybody and that no person at LynkOmni took away. A visit to a health service is nobody's to read about."""
        for i, r in e.s["plus"]["reviews"].items():
            v = e.service(e.get(i)["service"])
            if r.get("open") and not r.get("hidden") and (v.get("listed") or {}).get("svc") != "appointment": yield s._said_key(m, i), i, r, v
    @staticmethod
    def _part_scores(e, places):
        """What guests give each part of a place, out of a hundred. Nothing is shown from fewer than five of them."""
        out = {}
        for i, r in e.s["plus"]["reviews"].items():
            p = e.service(e.get(i)["service"])["place"]
            if p in places: [out.setdefault(p, {}).setdefault(k, []).append(n) for k, n in r.get("parts", {}).items()]
        return {p: x for p, l in out.items() if (x := {k: (sum(n) * 40 + len(n)) // (2 * len(n)) for k, n in sorted(l.items()) if len(n) >= HOUSE["score_min"]})}
    def _said(s, e, m, who, a):
        l = sorted(((r["t"], k, r) for k, _, r, v in s._open_words(e, m) if v["id"] == a["service"]), key=lambda x: (-x[0], x[1]))[:20]
        return {"ok": True, "said": [{"key": k, "stars": r["stars"], "words": s.p.vault.get(r["words"]), "reply": s.p.vault.get(r["reply"]) if r["reply"] else None, "t": t, **({"as": r["as"]} if r.get("as") else {})} for t, k, r in l]}
    def _said_bad(s, e, m, who, a):
        """Somebody says that words are not right. They stay until a person at LynkOmni decided; the business is not told who said it, and one person counts once."""
        r = next((r for k, _, r, _ in s._open_words(e, m) if k == a["key"]), None)
        if r is None: return B.no("none")
        by = hashlib.sha256(f"{a['key']}|{who}".encode()).hexdigest()[:24]
        if by not in r.setdefault("asked", []): r["asked"].append(by); r["report"] = r.get("report") or s.p.safety.report(by, "safety", {"about": m, "thing": "review", "ref": a["key"], "from": "booking"})
        return {"ok": True}
    def said_decided(s, m, key, hide, agent, now=None):
        """LynkOmni's own staff alone: the words go away, or stay. No business can take away what a guest said."""
        if not s.p.support.can(agent, "report.handle"): raise PermissionError("restricted: safety and security staff only")
        s.t = int(time.time() if now is None else now); e = s.engine(m); i, r = next(((i, r) for k, i, r, _ in s._open_words(e, m) if k == key), (None, None))
        if r is None:                                                    # said about a rental or a journey
            if not any(d.said_decided(m, key, hide, s.t) for d in (s.p.rentals, s.p.lines)): raise KeyError("no such words")
            return
        r["hidden"] = bool(hide); r["asked"] = []; r.pop("report", None); s.more.put(m, e.s["plus"])

    def _spot(s, m, e, v, svc):
        """Where this place is, when the business showed it on LynkMap. A home is shown only roughly: the exact door is for whoever booked."""
        l = s.p.map_cloud.shown(m); name = e.s["places"][v["place"]]["name"].casefold(); hit = next((p for p in l if p["name"].casefold() == name), l[0] if len(l) == 1 else None)
        if hit is None: return {}
        return {"at": [round(x, -4) for x in hit["at"]], "rough": True} if svc == "accommodation" else {"at": list(hit["at"])}

    def _passes(s, e, m, who, a):
        """The person's own passes; at the desk every pass, with the name it was sold to."""
        desk = e.may(who, "desk"); return {"ok": True, "passes": [{**{k: p[k] for k in ("id", "name", "services", "uses", "price", "currency")}, "left": e.plus.uses_left(p["id"]), "until": p["paid"]["t"] + p["days"] * B.DAY if p["paid"] else None, **({"customer": s._shown(p["customer"])} if desk else {})} for p in e.s["plus"]["passes"].values() if desk or p["customer"] == who]}

    def _calendar(s, e, m, who, a):
        """Another site's calendar file for one unit: what is taken there is taken here."""
        r = e.plus.read_calendar(a["unit"], str(a["site"])[:80], str(a["text"])[:2_000_000], who); return {**r, "clash": [e.get(i)["told"]["id"] for i in r["clash"]]} if r.get("clash") else r

    def _pass_kind(s, e, m, who, a):
        """What a manager sells online, or stops selling; passes already sold go on."""
        if not e.may(who, "set_up"): return B.no("not_allowed")
        K = e.s["plus"].setdefault("kinds", {})
        if a.get("off"): K.pop(a["off"], None); return {"ok": True}
        cur = a.get("currency") or s._home(m)[1]
        if not str(a["name"]).strip(): return B.no("name")
        if not a["services"] or any((e.service(x) or {}).get("currency") != cur for x in a["services"]): return B.no("no_service")
        if not (B.whole(a["uses"]) and 1 <= a["uses"] <= B.R["plus"]["uses_max"] and B.whole(a["days"]) and 1 <= a["days"] <= B.R["plus"]["gift_days_max"] and B.whole(a["price"]) and a["price"] >= 1): return B.no("not_whole")
        i = e.plus._id("pk"); K[i] = {"id": i, "name": str(a["name"]).strip()[:80], "services": list(a["services"]), "uses": a["uses"], "days": a["days"], "price": a["price"], "currency": cur}; return {"ok": True, "id": i}

    def _pass_buy(s, e, m, who, a):
        """A person buys a pass: it is theirs, and worth something, only once the provider confirmed the payment on LynkCart's page."""
        k = e.s["plus"].get("kinds", {}).get(a["kind"])
        if not k: return B.no("no_pass")
        i = e.plus._id("ps"); e.s["plus"]["passes"][i] = {**{x: k[x] for x in ("name", "services", "uses", "days", "price", "currency")}, "id": i, "customer": who, "paid": None, "asked": s.t}; return s._buy(e, m, "passes", i, k["price"], who)

    def _gift_buy(s, e, m, who, a):
        """A gift for somebody: its code is given now and is worth nothing before the provider confirmed the payment."""
        c = s.code(); r = e.plus.gift(a["amount"], s._home(m)[1], GIFT_DAYS, c)
        if not r["ok"]: return r
        e.s["plus"]["gifts"][r["id"]]["asked"] = s.t; x = s._buy(e, m, "gifts", r["id"], a["amount"], who); return {**x, "gift_code": c} if x["ok"] else x

    def _buy(s, e, m, what, i, amount, who):
        try: got = s.p.booking_links.make(m, f"{what}:{i}", amount, s.t + B.DAY, who, now=s.t)
        except (ValueError, KeyError): e.s["plus"][what].pop(i); return B.no("cannot_pay")
        return {"ok": True, "pay": got["code"], "until": s.t + B.DAY}

    def _prices(s, e, m, who, a): return {"ok": True, **e.plus.prices(a["service"], a["date"], a["days"], a["nights"], a["guests"])}

    def _repeat(s, e, m, who, a):
        r = e.plus.repeat(a["service"], s._ask(a), a["every"], a["times"], who, "lynkbooking", a.get("all") is True); long = lambda l: [e.get(i).setdefault("told", {"id": uuid7(), "state": "", "paid": 0, "back": 0, "start": None})["id"] for i in l]
        return {**r, "made": long(r["made"])} if r.get("made") else r

    def _reviews(s, e, m, who, a):
        if not e.may(who, "desk"): return B.no("not_allowed")
        shown = lambda x: s.p.vault.get(x) if x else None
        return {"ok": True, "reviews": [{"booking": e.get(r["booking"])["told"]["id"], "service": e.get(r["booking"])["service"], "stars": r["stars"], "words": shown(r["words"]), "reply": shown(r["reply"]), "t": r["t"]} for r in e.s["plus"]["reviews"].values()]}

    def _reply(s, e, m, who, a): return e.plus.reply(s._own(e, m, a), s._keep(m, "booking_reply", str(a["words"])) if str(a["words"]).strip() and e.may(who, "desk") else " ", who)
    def _rules(s, e, m, who, a): return e.plus.set_rules(a["service"], a["rules"], who)
    def _last(s, e, m, who, a): return e.plus.set_last(a["service"], a["within_s"], a["bp"], who)
    def _form(s, e, m, who, a): return e.plus.set_form(a["service"], [{"q": str(f["q"])[:200], "must": f["must"] is True} for f in a["form"]], who)

    def _pass_sell(s, e, m, who, a):
        if not e.may(who, "desk"): return B.no("not_allowed")
        return e.plus.sell_pass(str(a["name"])[:80], a["services"], a["uses"], a["days"], a["price"], a.get("currency") or s._home(m)[1], s._named(e, m, a["customer"]), who)

    def _pass_cash(s, e, m, who, a): return e.plus.pass_paid(a["pass"], a["amount"], CASH + str(a["ref"])[:60]) if e.may(who, "desk") else B.no("not_allowed")
    def _gift_cash(s, e, m, who, a): return e.plus.gift_paid(a["gift"], a["amount"], CASH + str(a["ref"])[:60]) if e.may(who, "desk") else B.no("not_allowed")

    def _gift_sell(s, e, m, who, a):
        """The code is given once, to who sells it; it is worth nothing before the gift is paid."""
        if not e.may(who, "desk"): return B.no("not_allowed")
        c = s.code(); r = e.plus.gift(a["amount"], a.get("currency") or s._home(m)[1], a["days"], c); return {**r, "gift_code": c} if r["ok"] else r

    # ---- the business
    def _day(s, e, m, who, a):
        l = e.day(a["place"], a["date"], who)
        return B.no("not_allowed") if l is None else {"ok": True, "day": [{**x, "booking": e.get(x["booking"])["told"]["id"], "name": e.service(x["service"])["name"]} for x in l if e.get(x["booking"]).get("told")]}

    def _door(s, e, m, who, a):
        r = e.door("".join(ch for ch in str(a["code"]).upper() if ch.isalnum()), a["place"], who); return {"ok": r["answer"] == "ok", **r, **({"booking": e.get(r["booking"])["told"]["id"]} if r.get("booking") else {})}

    def _answer(s, e, m, who, a): return s._out(e, e.answer(s._own(e, m, a), a["yes"] is True, who))
    def _no_show(s, e, m, who, a): return e.no_show(s._own(e, m, a), who)
    def _settle(s, e, m, who, a): return e.settle(s._own(e, m, a), a["keep"] is True, who)
    def _clash(s, e, m, who, a): return e.settle_clash(s._own(e, m, a), {"move": s._ask(a)} if a.get("ask") else "cancel", who)
    def _units(s, e, m, who, a): return s._out(e, e.to_units(s._own(e, m, a), a["units"], who))
    def _back(s, e, m, who, a): return {"ok": True, "owed": s.owed(m)} if e.may(who, "set_up") else B.no("not_allowed")

    def _join(s, e, m, who, a):
        if not e.may(who, "desk"): return B.no("not_allowed")
        r = e.join([{"key": str(x["key"])[:60], "service": x["service"], "ask": s._ask(x), "customer": str(x["customer"]), "source": "front_desk", "t": min(int(x["t"]), s.t), "digest": str(x["digest"])} for x in a["list"][:500]]); s._done(m, e)
        return {"ok": True, **r, "added": [e.get(i)["told"]["id"] for i in r["added"]], "clashes": [e.get(i)["told"]["id"] for i in r["clashes"]]}

    def _setup(s, e, m, who, a): return {"ok": True, **{k: list(e.s[k].values()) for k in ("places", "units", "services", "sessions")}} if e.may(who, "see") else B.no("not_allowed")

    def _home(s, m):
        """The business's own country and currency."""
        r = s.p.business.db.execute("select country, currency from biz where lynkoid=?", (m,)).fetchone(); x = s.p.c.profile(m); return (r[0], r[1]) if r else (x.get("country"), x["currency"])

    def _place(s, e, m, who, a):
        zones = (countries_list().get(s._home(m)[0] or "") or {}).get("tz") or []          # a country with one clock needs no question; with several, the person says which
        r = e.add_place(str(a["name"]), a.get("zone") or (zones[0] if len(zones) == 1 else ""), who)
        if r["ok"]: e.s["places"][r["id"]]["public"] = uuid4()
        return r

    def _unit(s, e, m, who, a): return e.add_unit(a["place"], str(a["name"]), a["kind"], who, a.get("fits", 1), a.get("hours"))
    def _service(s, e, m, who, a): return e.add_service(who, a["place"], str(a["name"]), a["way"], a["kind"], a["price"], a.get("currency") or s._home(m)[1], **(a.get("more") or {}))
    def _session(s, e, m, who, a): return e.add_session(who, a["service"], a["from"], a.get("minutes"), a.get("room", 0), a.get("seats"))

    def _block(s, e, m, who, a):
        r = e.block(who, a["unit"], a["from"], a["to"], str(a.get("why") or ""), a.get("outside")); return {**r, "clash": [e.get(i)["told"]["id"] for i in r["clash"]]} if r.get("clash") else r

    # ---- a desk of the business: the same engine runs on the device, also without internet (ts/src/deskcloud.ts)
    def _at_desk(s, m, e):
        """The bookings a desk holds: from yesterday on; a hotel's stays of the last weeks for its bills and days, and a home's of the last year for its months and the nights its town allows."""
        homes = s.p.desk_records.all(m, "homes", "homes"); back = lambda b: 400 if b["service"] in homes else 35 if e.service(b["service"])["way"] == "nights" else 1
        return [b for b in e.s["bookings"].values() if b.get("told") and (b["to"] > s.t - back(b) * B.DAY or b["owed_back"] or b["clash"]) and (b["state"] != "released" or b["owed_back"])]

    def at_desk(s, m): return {b["told"]["id"] for b in s._at_desk(m, s.engine(m))}
    def by_public(s, m, i):
        """A booking of this business by the long id its desks know, or None."""
        r = s.pub.get(str(i)); return s.engine(m).get(r["id"]) if r and r["m"] == m else None

    def _desk(s, e, m, who, a):
        """All a desk needs to go on by itself: what there is, the bookings of yesterday and later, and the digests of their tickets. A customer is only the reference the business knows."""
        if not e.may(who, "desk"): return B.no("not_allowed")
        keep = s._at_desk(m, e)
        bare = lambda b: {k: v for k, v in b.items() if k not in ("told", "key", "record")} | {"id": b["told"]["id"], "customer": s._shown(b["customer"]), **({"who": s.stays.shown_who(b)} if b.get("who") else {}), "log": [{**x, "by": "" if x["by"] == b["customer"] else x["by"]} for x in b["log"]]}
        ids = {b["id"] for b in keep}; w = [{**x, "customer": s._shown(x["customer"]), "offer": {**x["offer"], "booking": e.get(x["offer"]["booking"])["told"]["id"]} if x["offer"] and x["offer"]["booking"] in ids else None} for x in e.s["waits"].values() if not x["ended"]]
        return {"ok": True, "n": e.s["n"], "now": s.t, "checked": s.p.account.identity_confirmed(m), "places": list(e.s["places"].values()), "units": list(e.s["units"].values()), "services": list(e.s["services"].values()), "sessions": [x for x in e.s["sessions"].values() if x["to"] > s.t - B.DAY],
                "busy": [x for x in e.s["busy"] if x["to"] > s.t - B.DAY], "bookings": [bare(b) for b in keep], "waits": w, "old": e.s["old"][-5000:], "plus": s._desk_plus(e, {b["id"]: b["told"]["id"] for b in keep})}

    def _desk_plus(s, e, long):
        """Passes, gifts, questions and reviews for a desk: a gift is only its digest, and nothing points at a booking the desk does not have."""
        x, ref = e.s["plus"], lambda r: f"back:{long.get(r[5:], '')}" if r and r.startswith("back:") else r; words = lambda r: s.p.vault.get(r) if r else None
        return {"photos": s.p.booking_photos._list("", e.people.m, {})["photos"], "wishes": s.wishes._list(e, e.people.m, e.people.m, {"desk": True})["wishes"], "wrongs": s.stays._wrongs(e, e.people.m, e.people.m, {"desk": True})["wrongs"], "groups": s.stays._groups(e, e.people.m, e.people.m, {"desk": True})["groups"], "houses": {p: h for p in e.s["places"] if (h := s.houses.of(e.people.m, p))}, "pages": {v: g for v in e.s["services"] if (g := s.orders.page_of(e.people.m, v))}, "asks": s.orders.waiting(e.people.m), "deposits": {v: n for v in e.s["services"] if (n := s.p.deposits.rule(e.people.m, v))}, "ways": x.get("ways", {}), "locks": {u: w for u in e.s["units"] if (w := s.p.room_keys.lock(e.people.m, u))}, "stops": [p for p in long.values() if s.p.room_keys.stopped(e.people.m, p)], "whos": {p: w for p in long.values() if (w := s.p.booking_people.at_desk(e.people.m, p))}, "talks": {p: said for p in long.values() if (said := s.p.booking_talk.shown(e.people.m, p, "desk"))["list"]}, "n": x["n"], "kinds": list(x.get("kinds", {}).values()), **{k: x[k] for k in ("rules", "last", "forms")}, "passes": [{**{k: v for k, v in p.items() if k not in ("posted", "earned", "over", "asked")}, "customer": s._shown(p["customer"]), "left": e.plus.uses_left(p["id"])} for p in x["passes"].values()], "gifts": [{**{k: v for k, v in g.items() if k not in ("posted", "asked")}, "paid": ref(g["paid"]), "used": long.get(g["used"], "") if g["used"] else None} for g in x["gifts"].values()],
                "answers": {long[i]: {n: words(r) for n, r in a.items()} for i, a in x["answers"].items() if i in long}, "stars": {v: e.plus.stars(v) for v in e.s["services"]},
                "reviews": [{**r, "booking": e.get(r["booking"])["told"]["id"], "words": words(r["words"]), "reply": words(r["reply"]), "service": e.get(r["booking"])["service"], "customer": s._shown(e.get(r["booking"])["customer"])} for r in list(x["reviews"].values())[-200:]]}

    def _acts(s, e, m, who, a):
        """What a desk did, perhaps without internet, in its order and at its own times. Each act counts once, however often it is sent; the role of the person who did it is asked here
        again. What cannot stand any more is refused with its reason, and a sale that met another one is kept and waits for a manager."""
        if not e.may(who, "desk"): return B.no("not_allowed")
        out, now = [], s.t
        for x in a["list"][:200]:
            key = f"{m}|{str(x['key'])[:60]}"; had = s.done.get(key)
            if had is None:
                s.t = max(now - BACK_DAYS * B.DAY, min(now, int(x["t"]))); given = str(x.get("digest") or ""); was = e._code
                if len(given) == 64: e._code = lambda: GIVEN + given
                try: r = s.does[x["op"]](e, m, str(x["by"]), {**s._real(e, m, x["a"]), **({"key": str(x["key"])[:60]} if x["op"] == "sell" else {})}) if e.may(str(x["by"]), "desk") else B.no("not_allowed")
                except (KeyError, TypeError, ValueError, AttributeError, IndexError): r = B.no("none")
                finally: e._code = was
                if x["op"] in PLUS_ACTS: s.more.put(m, e.s["plus"])
                s._done(m, e); i = r.get("id") if r.get("ok") else None; b = e.get(i) if i else None
                had = {"ok": r.get("ok") is True, "why": r.get("why") or r.get("answer"), "id": i, "out": b["told"]["id"] if b else i, "clash": bool(b and b["clash"])}; s.done.put(key, had)
            out.append({"key": x["key"], **{k: had[k] for k in ("ok", "why", "clash")}, "id": had["out"]})
        s.t = now; return {"ok": True, "done": out}

    def _real(s, e, m, a):
        """Ids as the engine knows them: a booking's long id, or "key:" and the act that made the thing while the desk had no internet."""
        if isinstance(a, dict): return {k: v if k == "words" else s._real(e, m, v) for k, v in a.items()}          # what somebody typed is never an id
        if isinstance(a, list): return [s._real(e, m, v) for v in a]
        if isinstance(a, str) and a.startswith("key:"):
            r = s.done.get(f"{m}|{a[4:]}")
            if not r or not r["id"]: raise KeyError("what this belongs to was refused")
            return r["id"]
        if isinstance(a, str) and len(a) == 36:
            r = s.pub.get(a)
            if r is not None and r["m"] == m: return r["id"]
        return a

    def _named(s, e, m, name):
        """A name typed at the desk goes to the vault; the booking keeps only its reference. Somebody who booked here before with an account stays that person."""
        name = str(name).strip()
        if not name or any(b["customer"] == name for b in e.s["bookings"].values()): return name
        return s.p.vault.put(f"booking|{m}", "customer_name", name[:120])

    def _shown(s, ref): return s.p.vault.get(ref) or "" if ref.startswith("pii_") else s.name(ref)

    def _a_answer(s, e, m, by, a):
        b = e.get(a["id"])                                           # sold at the desk: booked already, so yes changes nothing and no takes it back
        if b and b["state"] == "confirmed" and e.may(by, "desk"): return {"ok": True, "id": b["id"]} if a["yes"] else e.cancel(b["id"], "business", by)
        return e.answer(a["id"], a["yes"], by)

    def _a_place(s, e, m, by, a):
        r = e.add_place(a["name"], a["zone"], by)
        if r["ok"]: e.s["places"][r["id"]]["public"] = uuid4()
        return r

    def _a_sell(s, e, m, by, a):
        if not e.may(by, "desk"): return B.no("not_allowed")
        d = e._digest(e._code()); r = e.join([{"key": a["key"], "service": a["service"], "ask": {**s._ask(a), **({"agent": str(a["ask"]["agent"])[:80]} if a["ask"].get("agent") else {})}, "customer": s._named(e, m, a["customer"]), "source": "front_desk", "t": s.t, "digest": d}]); i = [*r["added"], *r["clashes"]]
        return {"ok": True, "id": i[0]} if i else B.no("no_service")

    def _a_door(s, e, m, by, a): r = e.door(GIVEN + str(a["digest"]), a["place"], by); return {**r, "ok": r["answer"] == "ok", "id": r.get("booking")}

    def _offer(s, e, m, who, a):
        """A manager puts a service on LynkBooking, under the kind people look for, or takes it off again."""
        if not e.may(who, "set_up"): return B.no("not_allowed")
        v, k = e.service(a["service"]), next((x for x in FIND["services"] if x["id"] == a.get("svc")), None)
        if v is None: return B.no("no_service")
        if a.get("on") is False: v.pop("listed", None); return {"ok": True}
        if k is None or k["way"] != v["way"] or set(a.get("needs") or []) - set(FIND["needs"]): return B.no("kind")
        v["listed"] = {"svc": k["id"], "needs": list(a.get("needs") or [])}; return {"ok": True, "shown": s._checked(m, v)}

    def _checked(s, m, v):
        """A paid offer is shown to customers only after the owner's identity check, which only the licensed partner can confirm; a free one needs none."""
        return v["price"] == 0 or s.p.account.identity_confirmed(m)

    def shelf(s, svc=None, now=None):
        """Everything businesses put on LynkBooking, for a page that finds: the business's own name and handle, and never what it pays or sells. The order is nobody's favour: by name."""
        s.t = int(time.time() if now is None else now); out = []
        for m, _ in s.setup.items():
            e, b = s.engine(m), s.p.business.db.execute("select name, username, practice from biz where lynkoid=?", (m,)).fetchone()
            if b and b[2]: continue                                                              # a practice copy is never shown to a customer
            for v in e.s["services"].values():
                x = v.get("listed")
                if x and svc in (None, x["svc"]) and s._checked(m, v): out.append({"listing": f"{m}/{v['id']}", "business": m, "service": v["id"], "svc": x["svc"], "needs": x["needs"], "name": b[0] if b else "", "handle": (b[1] or "") if b else "", "what": v["name"], "stars": e.plus.stars(v["id"]), **({"page": g} if (g := s.orders.page_of(m, v["id"])) else {}), **s._spot(m, e, v, x["svc"])})
        return sorted(out, key=lambda x: (x["name"].casefold(), x["listing"]))

    # ---- LynkAssist's desk (services/assist_booking.py): what is free and what it costs, from here alone
    def find(s, svc, ask):
        rows = []
        for x in s.shelf(svc, ask.get("now") or s.t or None):
            if set(ask["needs"]) - set(x["needs"]): continue
            q = s._price_of(x["listing"], ask)
            if q: rows.append({"listing": x["listing"], "name": x["name"], "date": ask["date"], **q})
        if svc == "car": rows += s.p.rentals.find(ask, ask.get("now") or s.t or None)                       # vehicles are the rental desks' own
        if svc in ("event", "cinema"): rows += s.p.shows.find(svc, ask, ask.get("now") or s.t or None)       # houses with their own seats
        return sorted(rows, key=lambda r: (r["currency"], r["total"], r["name"].casefold()))          # two currencies are never compared

    def between(s, svc, start, to, ask):
        if svc == "local": return s.p.rides.find(svc, start, to, ask)
        return s.p.lines.find(svc, start, to, ask["date"], ask["guests"], ask.get("now") or s.t or None)
    def stops(s, svc): return s.p.rides.stops(svc) if svc == "local" else s.p.lines.stops(svc, s.t or None)

    def plan(s, parts, ask): return [l[0] for l in (s.find(x, ask) for x in parts) if l]

    def cancel(s, m, booking, person):
        L = next((x for x in (s.p.lines, s.p.rentals, s.p.rides, s.p.shows) if x.pub.get(booking)), None); r = L.call(person, m, "cancel", {"order": booking}, L.t or None) if L else s.call(person, m, "cancel", {"booking": booking}, s.t or None)      # tickets on a line and rented vehicles are their own desks'
        if not r["ok"]: raise ValueError(r["why"])
        return {"back_minor": r["owed_back"]}

    # ---- what the automations ask
    def _price_of(s, listing, ask):
        """listing: "business/service". The price now, or None when nothing is free that day."""
        m, _, sv = listing.partition("/"); s.t = max(s.t, int(ask.get("now") or 0)); e = s.engine(m); v = e.service(sv)
        if not v: return None
        more = {k: ask[k] for k in ("groups", "minutes") if ask.get(k)}
        asks = [{k: ask[k] for k in ("date", "nights", "guests")}] if v["way"] == "nights" else [{**more, "session": x["id"], "guests": ask["guests"]} for x in e.s["sessions"].values() if x["service"] == sv and B.date_of(x["from"], e.zone(v)) == ask["date"] and x["from"] > s.t and e.left(x["id"])["room"] >= ask["guests"]] if v["way"] in ("seats", "tickets", "class") else [{**more, "start": t, "guests": ask["guests"]} for t in e.free(sv, ask["date"], ask["guests"], ask.get("minutes"))]
        l = [q for q in (e.quote(sv, a) for a in asks if v["way"] != "nights" or e.can(sv, a) is None) if not isinstance(q, str)]
        return None if not l else {"total": min(q["total"] for q in l), "currency": v["currency"]}

    def _at(s, m, booking): r = s.pub.get(booking); e = s.engine(m); return (e, e.get(r["id"])) if r and r["m"] == m else (e, None)
    def _fee(s, m, booking): e, b = s._at(m, booking); return e.fee_now(b) if b else 0

    def _options(s, m, booking, free_from):
        """Other times for the same thing, soonest first; "more" is what it costs more, or less."""
        e, b = s._at(m, booking)
        if b is None: return []
        v, out, most = e.service(b["service"]), [], s.p.booking_auto_most
        def add(i, start, ask):
            q = e.quote(b["service"], {**b["ask"], **ask})
            if len(out) < most and not isinstance(q, str): out.append({"id": i, "starts_at": start, "more": q["total"] - b["quote"]["total"]})
        if v["way"] in ("time", "table", "thing"):
            day = B.date_of(max(free_from, s.t), e.zone(v))
            for n in range(FIND_DAYS):
                for t in e.free(b["service"], B.day_plus(day, n), b["guests"], b["ask"].get("minutes")):
                    if t >= free_from: add(f"t:{t}", t, {"start": t})
        elif v["way"] in ("tickets", "class"):
            for x in sorted(e.s["sessions"].values(), key=lambda x: x["from"]):
                if x["service"] == v["id"] and x["id"] != b["session"] and x["from"] >= max(free_from, s.t) and not x["seats"] and e.left(x["id"])["room"] >= b["guests"]: add(f"s:{x['id']}", x["from"], {"session": x["id"]})
        elif v["way"] == "nights":
            for n in range(1, FIND_DAYS + 1):
                d = B.day_plus(b["ask"]["date"], n); ask = {**b["ask"], "date": d}
                if B.at(d, v["enter"], e.zone(v)) >= free_from and not isinstance(e._fit(v, ask, b["customer"], b["id"]), str): add(f"d:{d}", B.at(d, v["enter"], e.zone(v)), {"date": d})
        return out

    def _move(s, m, booking, option):
        e, b = s._at(m, booking); k, _, v = option.partition(":")
        if b is None: return False
        r = e.change(b["id"], {"t": lambda: {"start": int(v)}, "s": lambda: {"session": v}, "d": lambda: {"date": v}}[k](), b["customer"]); s._done(m, e); return r["ok"]

    def _yes(s, person, business, record):
        """YES to the reminder: the same answer for the automation and for the place itself."""
        got = s.p.booking_auto._yes(person, business, record); e, b = s._at(business, record)
        if got == "coming" and b: e.coming(b["id"], b["customer"]); s._done(business, e)
        return got

    def _all_paid(s, m, booking):
        """Several people paid one booking through LynkCart, each on the provider's own answer: the place is booked now."""
        x = s.p.booking_links.state(m, booking); what, _, i = booking.partition(":")
        if what in KINDS and i: return s.orders.paid(m, what, i)
        if what == "cars": return s.p.rides.cars_in(m, i)            # several cars of one group, paid in one go
        if what == "fare": return s.p.rides.fare_in(m, i)            # one part of a taxi fare that friends share
        if i: (s.pass_paid if what == "passes" else s.gift_paid)(m, i, x["amount"], CART + x["link"], s.t or None); return                 # a pass or a gift bought online
        e, b = s._at(m, booking)
        if b: e.paid(b["id"], x["amount"] if x else b["quote"]["total"] - e.paid_in(b), f"{CART}{x['link'] if x else booking}"); s._done(m, e)
