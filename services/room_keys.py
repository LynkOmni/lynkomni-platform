"""The guest's phone opens the door of their own room (section 8; ledger entry door_locks): hotels, homes and every stay on LynkBooking.

- LynkOmni opens nothing by itself: the business's own lock system does, through its door here (`LockSystem`), and only its answer, written by the cloud alone (`answer`), says that a door is open.
- Only who checked in, only the rooms of their own stay, only until they leave, and only online: a tap is never kept for later. Leaving, cancelling and another room end it by themselves.
- A desk can stop a guest's key and give it back; an owner or manager says which lock belongs to which room. LynkAssist and the API never open a door.
- What is kept is which room was asked for, when, and what the lock said, for 30 days. No event carries any of it. The house always keeps another way in: a card, a key or the desk."""
import secrets

from core.bookings import DAY, no
from services.improvements import Table

KEPT, WAITS, EACH = 30 * DAY, 60, 3                                                # an answer that has not come after a minute is none; three tries for one door in that minute


class LockSystem:
    """The business's own lock system. The answer comes later, through RoomKeys.answer."""
    def open(self, ask, lock): raise NotImplementedError


class SandboxLockSystem(LockSystem):
    """SANDBOX: hears the question and answers "pending"; no door is opened here."""
    def open(self, ask, lock): return {"ok": bool(ask and lock), "state": "pending"}


class RoomKeys:
    def __init__(s, platform, system=None):
        db = platform.c.store.db; s.p, s.system, s.locks, s.asks, s.stops, s.by = platform, system or SandboxLockSystem(), Table(db, "rk_locks"), Table(db, "rk_asks"), Table(db, "rk_stops"), Table(db, "rk_by")

    def ready(s, m): from core.regions import enabled; return enabled(s.p.business.db.execute("select country from biz where lynkoid=?", (m,)).fetchone()[0], "door_locks")
    # ---- the business
    def set_lock(s, m, unit, lock):
        """The lock of one room, by its name in the lock system; empty for none. services/bookings.py has made sure who asks."""
        w = " ".join(str(lock).split())[:80]; k = f"{m}|{unit}"
        if w and any(r["lock"] == w and i != k and i.startswith(f"{m}|") for i, r in s.locks.items()): return no("taken")                # one lock opens one room
        s.locks.put(k, {"lock": w}) if w else s.locks.pop(k, None); return {"ok": True}
    def lock(s, m, unit): return (s.locks.get(f"{m}|{unit}") or {"lock": ""})["lock"]
    def stop(s, m, pub, on):
        """A desk stops the key of one booking, or gives it back."""
        s.stops.put(f"{m}|{pub}", {"on": True}) if on else s.stops.pop(f"{m}|{pub}", None); return {"ok": True}
    def stopped(s, m, pub): return bool(s.stops.get(f"{m}|{pub}"))
    def _of(s, m, pub): return [r for i in (s.by.get(f"{m}|{pub}") or {"l": []})["l"] if (r := s.asks.get(i))]
    def used(s, m, pub): return [{"unit": r["unit"], "t": r["t"], "state": s._state(r)} for r in s._of(m, pub)]

    # ---- the guest
    def _state(s, r): return "no" if r["state"] == "asked" and s.t - r["t"] >= WAITS else r["state"]
    def shown(s, m, pub, unit, t):
        """What the ticket says of one room: "" without a lock, soon, stopped, ready, or what came of the last tap in this minute."""
        s.t = t
        if not s.lock(m, unit): return ""
        if not s.ready(m): return "soon"
        if s.stopped(m, pub): return "stopped"
        l = [r for r in s._of(m, pub) if r["unit"] == unit and t - r["t"] < 2 * WAITS]; return s._state(l[-1]) if l else "ready"
    def open(s, m, b, unit, t):
        """`b`: the booking, already known to be this person's own."""
        s.t, pub = t, b["told"]["id"]
        if b["state"] != "checked_in" or t >= b["to"] or unit not in b["units"]: return no("state")
        lock = s.lock(m, unit)
        if not lock: return no("none")
        if not s.ready(m): return no("soon")
        if s.stopped(m, pub): return no("stopped")
        l = [r for r in s._of(m, pub) if r["unit"] == unit and t - r["t"] < WAITS]
        if any(r["state"] == "asked" for r in l): return {"ok": True}                    # the same tap twice asks the lock once
        if len(l) >= EACH: return no("too_many")
        i = f"rk_{secrets.token_hex(12)}"
        if not s.system.open(i, lock)["ok"]: return no("none")
        s.asks.put(i, {"m": m, "pub": pub, "unit": unit, "t": t, "state": "asked"}); s.by.put(f"{m}|{pub}", {"l": [*(s.by.get(f"{m}|{pub}") or {"l": []})["l"], i]}); return {"ok": True}

    def answer(s, i, opened):
        """The lock system's own answer, written by the cloud alone."""
        r = s.asks.get(i)
        if r is None: raise KeyError("no such door")
        if r["state"] == "asked": s.asks.put(i, {**r, "state": "open" if opened is True else "no"})
        return {"ok": True}
    def tick(s, now):
        for i, r in list(s.asks.items()):
            if now - r["t"] >= KEPT:
                s.asks.pop(i, None); k = f"{r['m']}|{r['pub']}"; l = [x for x in (s.by.get(k) or {"l": []})["l"] if x != i]; s.by.put(k, {"l": l}) if l else s.by.pop(k, None)
