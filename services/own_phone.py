"""Where is my vehicle? on a basic phone, the cloud's side (LynkMotion and LynkGuard, section 7B; the menu is core/channels.py own_*).

Only the owner or a manager asks, after their own PIN. The answer is in words: the owner's own nearest place and how far away it is, never
a map position and never another business's place. It reads positions only through services/location.py look, so every question is
written down like any other look. A vehicle is asked for by the name its owner gave it here, which is kept in the PII vault. Theft mode
goes on as its own event; nothing here stops a vehicle, and LynkOmni never calls the police by itself."""
import time

from core import location as L
from services.improvements import Table

ROLES = ("owner", "manager")
NAME_MAX, BACK_S, MOVING_S = 20, 7 * 86_400, 600


class OwnPhone:
    def __init__(s, platform):
        s.p = platform
        s.names = Table(platform.c.store.db, "own_phone")            # business|unit -> {"ref"}

    def _may(s, role):
        if role not in ROLES:
            raise PermissionError("the owner or a manager asks")

    def name(s, m, role, unit, text):
        """The short name the phone says. An empty one takes the vehicle off the list."""
        s._may(role)
        if s.p.location._unit(m, unit)["subject"] != "asset":
            raise PermissionError("only the organisation's own things")
        text, k = " ".join((text or "").split()), f"{m}|{unit}"
        if len(text) > NAME_MAX:
            raise ValueError("name")
        s.names.put(k, {"ref": s.p.vault.put(m, "own_phone", text) if text else None})

    def vehicles(s, m, role):
        s._may(role)
        rows = s.p.location.db.execute("select unit from loc_units where merchant=? and subject='asset' and removed is null order by rowid", (m,)).fetchall()
        kept = [(u, (s.names.get(f"{m}|{u}") or {}).get("ref")) for (u,) in rows]
        return sorted(((u, s.p.vault.get(ref)) for u, ref in kept if ref), key=lambda x: x[1].lower())

    def where(s, m, person, role, unit, now=None):
        """What is said of one vehicle, for own_page."""
        s._may(role)
        n = int(time.time() if now is None else now)
        out = {"name": dict(s.vehicles(m, role))[unit], "place": None, "km": None, "min": None, "moving": False, "theft": s.theft(m, unit)}
        ok = [x for x in s.p.location.look(m, person, role, unit, n - BACK_S, n, now=n) if x["state"] == "ok"]
        if not ok:
            return out
        last, at = ok[-1], (ok[-1]["lat"], ok[-1]["lon"])
        near = min(((L.distance_m(at, tuple(p["at"])), p["name"]) for p in s.p.map_cloud.places(m)), default=None)
        before = [x for x in ok[:-1] if last["t"] - x["t"] <= MOVING_S]
        go = L.KINDS[s.p.location._unit(m, unit)["kind"]]["move_mms"]
        moving = bool(before) and n - last["t"] <= MOVING_S and L.distance_m((before[-1]["lat"], before[-1]["lon"]), at) * 1000 >= go * max(1, last["t"] - before[-1]["t"])
        return {**out, "place": near and near[1], "km": near and (near[0] + 500) // 1000 if near and near[0] >= 1000 else near and 0, "min": max(0, (n - last["t"]) // 60), "moving": moving}

    def theft(s, m, unit):
        on = [e["payload"]["on"] for e in s.p.c.store.of(m, "TheftModeOn") if e["payload"]["subject_id"] == unit]
        return bool(on) and on[-1]

    def context(s, m, person, role, names, pin, left=3, now=None):
        """What core/channels.py own_page and own_step ask for. pin(typed) comes from the account's own PIN (identity/basic_phone.py)."""
        seen = {}

        def where(unit):                                              # one session asks once for each vehicle: one line in who looked
            if unit not in seen:
                seen[unit] = s.where(m, person, role, unit, now)
            return seen[unit]
        return {"vehicles": s.vehicles(m, role), "where": where, "names": names, "left": left, "pin": pin}

    def act(s, m, role, action, now=None):
        """What a session asked for. Theft mode once, however often it is asked; duress goes back to the sign-in, which raises it silently."""
        s._may(role)
        if "theft" not in action:
            return action
        unit = action["theft"]
        s.p.location._unit(m, unit)
        if not s.theft(m, unit):
            s.p.cloud.write(m, "TheftModeOn", {"subject_id": unit, "on": True}, now=now)
        return {"theft": unit}
