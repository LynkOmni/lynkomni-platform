"""LynkAssist helps a person with LynkBooking (blueprint 64.11 and 54; section 8): finding, planning a whole trip, moving and
cancelling, through the same decisions, history and Undo as every account action (services/assist_account.py).

What is free and what it costs comes only from LynkBooking's own engine, handed in as `desk` (ts/src/bookfind.ts and booklive.ts in
production): it is never remembered, guessed or worked out here. A plan is a suggestion and holds nothing. Moving and cancelling wait
for the person's yes, and what it costs is shown with the question. What was asked is kept nowhere: the history says only what was
done and how many places it showed."""
import time

from services.assist_account import AccountAssist
from services.booking_automations import FIND

BOOKING_ACTIONS = ("booking_find", "booking_plan", "booking_move", "booking_cancel")
SERVICES = {x["id"] for x in FIND["services"]}


STOPS_SHOWN = 40
LINES = {"bus", "train", "ferry", "local"}                                             # between two stops: LynkAssist asks where from and where to


class BookingAssist(AccountAssist):
    def __init__(self, account, auto, desk, billing=None):
        """desk: find(service, ask) -> rows and plan(parts, ask) -> rows, each {"listing", "name", "total", "currency", "date"};
        cancel(merchant, booking, person) -> {"back_minor"}; auto: services/booking_automations.py (whose booking it is, times, fee)."""
        super().__init__(account, billing)
        self.auto, self.desk = auto, desk
        self.handlers.update({"booking_find": self._find, "booking_plan": self._plan, "booking_move": self._move, "booking_cancel": self._cancel})

    def do(self, person, action_id, confirmed=False, stepup_token=None, now=None, **args):
        if action_id in ("booking_move", "booking_cancel"):
            r = self._own(person, args["merchant"], args["booking"])            # never someone else's, and never a closed one
        out = super().do(person, action_id, confirmed=confirmed, stepup_token=stepup_token, now=now, **args)
        if action_id in ("booking_move", "booking_cancel") and not out["run"]:
            fee = self.auto.fee(r["m"], r["id"])
            out["preview"] = {"fee_minor": fee, "currency": r["currency"], **({"back_minor": max(r["paid"] - fee, 0)} if action_id == "booking_cancel" else {})}
        if action_id in ("booking_find", "booking_plan") and out["run"]:
            entry = next(e for e in self.history[person] if e["id"] == out["entry"])
            entry["result"] = {"places": len(out["result"]["places"])}
        return out

    def _own(self, person, merchant, booking):
        r = self.auto.bk.get(f"{merchant}|{booking}")
        if r is None or r["person"] != person: raise ValueError("not your booking")
        if r["state"] != "confirmed": raise ValueError("this booking is over or cancelled")
        return r

    def _ask(self, date, guests, nights, needs, now):
        if date < time.strftime("%Y-%m-%d", time.gmtime((time.time() if now is None else now) - 86400)): raise ValueError("that day is over")
        if not 1 <= guests <= FIND["find"]["guests_max"] or not 1 <= nights <= FIND["find"]["nights_max"]: raise ValueError("too many people or nights")
        if set(needs) - set(FIND["needs"]): raise ValueError("unknown need")
        return {"date": date, "guests": guests, "nights": nights, "needs": list(needs), "now": int(time.time() if now is None else now)}

    @staticmethod
    def _rows(rows): return [{k: x[k] for k in ("listing", "name", "total", "currency", "date")} for x in rows]

    def _find(self, person, service, date, guests=1, nights=1, needs=(), start="", to="", now=None):
        if service not in SERVICES: raise ValueError("unknown service")
        if service in LINES:
            ask = self._ask(date, guests, nights, needs, now)
            if not str(start).strip() or not str(to).strip(): return {"label": "suggestion", "booked": False, "ask": ["start", "to"], "stops": self.desk.stops(service)[:STOPS_SHOWN], "places": []}
            rows = self.desk.between(service, str(start)[:80], str(to)[:80], ask); keep = ("listing", "name", "what", "from", "to", "leaves", "arrives", "total", "currency", "date")
            out = {"label": "suggestion", "booked": False, "source": "LynkBooking, free at this moment", "places": [{k: x[k] for k in keep} for x in rows]}
            return out if rows else {**out, "stops": self.desk.stops(service)[:STOPS_SHOWN]}          # maybe the stop has another name: these are the ones there are
        return {"label": "suggestion", "booked": False, "source": "LynkBooking, free at this moment", "places": self._rows(self.desk.find(service, self._ask(date, guests, nights, needs, now)))}

    def _plan(self, person, parts, date, guests=1, nights=1, needs=(), most=None, currency=None, now=None):
        parts = list(dict.fromkeys(parts))
        if not parts or len(parts) > FIND["plan"]["parts_max"] or set(parts) - SERVICES: raise ValueError("choose up to six services")
        rows, totals = self._rows(self.desk.plan(parts, self._ask(date, guests, nights, needs, now))), {}
        for x in rows: totals[x["currency"]] = totals.get(x["currency"], 0) + x["total"]          # two currencies are never added together
        inside = most is None or (set(totals) <= {currency} and totals.get(currency, 0) <= most)
        return {"label": "suggestion", "booked": False, "places": rows, "totals": totals, "inside": inside, "source": "LynkBooking, free at this moment"}

    def _move(self, person, merchant, booking, option, now=None):
        r = self._own(person, merchant, booking)
        if self.auto.fee(merchant, booking): raise ValueError("its free time to change is over: the business decides")
        if option not in [o["id"] for o in self.auto.options(merchant, booking, r["from"])]: raise ValueError("not one of the free times")
        if not self.auto.mover or not self.auto.mover(merchant, booking, option): return {"moved": False, "why": "someone just took it"}
        return {"moved": True, "booking": booking}

    def _cancel(self, person, merchant, booking, now=None):
        self._own(person, merchant, booking)
        return {"cancelled": True, "booking": booking, "back_minor": self.desk.cancel(merchant, booking, person)["back_minor"], "paid_back_by": "the payment provider, once it confirms"}
