"""A person's controls over a business in LynkChat, in the cloud (rules: core/person_chats.py, catalog/person-chats.v1.json).

Mute is the person's own sound choice. Stop ends the business's optional messages through the message engine. Block also keeps its
chat messages away. A report goes to the security or safety desk with a reason from the list. The business is never told any of it."""
import json
import os

from core import person_chats as P
from services.support import Safety

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "chat.v1.json"), encoding="utf-8") as f:
    MUTE_FOR = json.load(f)["sounds"]["mute_for"]
MUTE_S = {"hour": 3600, "day": 86400, "always": None}


def _safety_desk(reason):
    """The desk of a reason of the one report form, when it can be said about a message (catalog/safety.v1.json)."""
    with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "safety.v1.json"), encoding="utf-8") as f: r = json.load(f)["reasons"].get(reason)
    return r["desk"] if r and "message" in r.get("only", ["message"]) and "message" not in r.get("not", []) else None


class PersonChats:
    def __init__(s, platform):
        s.p, s.db = platform, platform.c.store.db
        s.safety = Safety(platform.c, platform.ids, platform.support)
        s.db.execute("create table if not exists person_chat(person text, business text, mute text, muted_at real, stopped int default 0, blocked int default 0, primary key(person, business))")
        s.db.commit()

    def _row(s, person, business):
        s.db.execute("insert or ignore into person_chat(person, business) values(?,?)", (person, business))
        return dict(zip(("mute", "muted_at", "stopped", "blocked"), s.db.execute("select mute, muted_at, stopped, blocked from person_chat where person=? and business=?", (person, business)).fetchone()))

    def state(s, person, business, now):
        r = s._row(person, business)
        live = r["mute"] and (MUTE_S[r["mute"]] is None or now < r["muted_at"] + MUTE_S[r["mute"]])
        return {"muted": r["mute"] if live else None, "stopped": bool(r["stopped"]), "blocked": bool(r["blocked"])}

    def mute(s, person, business, how, now):
        """how: hour, day, always, or None to unmute. Only the person's own sounds change."""
        if how is not None and how not in MUTE_FOR: raise ValueError("mute for an hour, a day or always")
        s._row(person, business)
        s.db.execute("update person_chat set mute=?, muted_at=? where person=? and business=?", (how, now, person, business)); s.db.commit()

    def _support(s, business):
        if business == "lynksupport": raise PermissionError("LynkSupport can be muted, never stopped, blocked or reported here")

    def stop(s, person, business, on=True):
        s._support(business); s._row(person, business)
        s.db.execute("update person_chat set stopped=? where person=? and business=?", (int(on), person, business)); s.db.commit()
        (s.p.notifier.stop if on else s.p.notifier.opt_in_again)(person, business)

    def block(s, person, business, on=True, now=None):
        s._support(business)
        was = s._row(person, business)["blocked"]
        s.db.execute("update person_chat set blocked=? where person=? and business=?", (int(on), person, business)); s.db.commit()
        if bool(was) != bool(on):
            s.p.account.emit(person, "BusinessBlocked" if on else "BusinessUnblocked", {"lynkid": s.p.account._lynkid(person), "business": business}, now)

    def report(s, person, business, reason, now=None):
        """Sends the report to its desk and, by the register, blocks the business. Returns the report's public id."""
        s._support(business)
        desk = P.desk(reason) or _safety_desk(reason)
        if not desk: raise ValueError("choose a reason from the list")
        lynkid = s.p.account._lynkid(person)
        rid = s.safety.report(lynkid, desk, {"about": business, "reason": reason, "from": "chat"})
        s.p.account.emit(person, "BusinessReported", {"lynkid": lynkid, "business": business, "reason": reason, "report": rid, "desk": desk}, now)
        if P.RULES["report_blocks"]: s.block(person, business, True, now)
        return rid

    def delivers(s, person, business, kind):
        """Whether a message of this kind from this business reaches the person (asked by whoever sends it; the answer is never shown to the business)."""
        r = s._row(person, business)
        return P.delivers(kind, bool(r["stopped"]), bool(r["blocked"]))

    def blocked(s, person):
        return sorted(b for (b,) in s.db.execute("select business from person_chat where person=? and blocked=1", (person,)))
