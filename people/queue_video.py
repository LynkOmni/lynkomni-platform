"""LynkQueue by video (build section 8, leader gap virtual_meetings): a person who waits with their phone is served from where they are.

It changes nothing in the line: the same ticket, the same place and the same Call next. When the ticket is called, a room opens for two,
the person and the counter. It is offered only where every counter of the section can do it, so nobody is called to a counter without a
camera. The person says yes first and may change their mind and come in at any time without losing their place. Nothing is recorded, kept
or written out: the partner's room has no recording, and here only the ticket and its state are kept. Links are for one person and one
call and end with it. It works where the live video partner is signed (providers/registry.v1.json live_video, service "queue_video")."""
import secrets
import time

from core.secrethash import lookup_digest
from services.improvements import Table

SERVICE, CALLED_WAIT_S = "queue_video", 180                   # a person has three minutes to come in before staff call again


class QueueVideo:
    def __init__(s, platform, partner):
        s.p, s.q, s.partner = platform, platform.queue, partner
        db = s.q.db
        s.counters, s.sections = Table(db, "qv_counters"), Table(db, "qv_sections")
        s.asked, s.rooms, s.links = Table(db, "qv_asked"), Table(db, "qv_rooms"), Table(db, "qv_links")

    # ---- the manager
    def set_counter(s, merchant, place, counter, on, by):
        s.q._need_manager(merchant, by)
        if counter not in {c["counter_id"] for c in s.q._counters(place)} or place not in s.q.places(merchant):
            raise KeyError("no such counter")
        s.counters.put(counter, {"on": bool(on)})

    def set_section(s, merchant, place, section, on, by):
        s.q._need_manager(merchant, by)
        if place not in s.q.places(merchant) or section not in {x["code"] for x in s.q._sections(place)}:
            raise KeyError("no such section")
        s.sections.put(f"{place}|{section}", {"on": bool(on)})
        return s.offered(place, section)

    def offered(s, place, section):
        """yes; or why not: off, coming_soon (no partner in this country yet) or counters (one of them has no camera)."""
        from providers import ready
        if not (s.sections.get(f"{place}|{section}") or {}).get("on"):
            return "off"
        if not ready(SERVICE, s.q._place(place)["country"])[0]:
            return "coming_soon"
        mine = [c["counter_id"] for c in s.q._counters(place) if section in c["sections"]]
        return "yes" if mine and all((s.counters.get(c) or {}).get("on") for c in mine) else "counters"

    # ---- the person, on their own phone
    def ask(s, ticket, agreed, now=None):
        """By video, please. Only for a ticket taken by phone, only while it waits, and only after the person read what happens."""
        t = s.q._tk(ticket)
        if t["state"] != "waiting":
            return {"state": "refused", "reason": "ticket_finished"}
        if not s._phone(ticket):
            return {"state": "refused", "reason": "not_by_phone"}
        why = s.offered(t["place"], t["section"])
        if why != "yes":
            return {"state": "refused", "reason": why}
        if agreed is not True:
            return {"state": "refused", "reason": "say_yes_first"}
        s.asked.put(ticket, {"on": True, "section": t["section"], "at": int(_now(now))})
        return {"state": "video", "place": s.q.ticket(ticket)["place"]}

    def come_in(s, ticket):
        """The person comes to the counter after all: the place in line stays."""
        if s.q._tk(ticket)["state"] in ("waiting", "called"):
            s._end(ticket)
            s.asked.put(ticket, {"on": False, "section": None, "at": None})
        return s.q.ticket(ticket)

    def _phone(s, ticket):
        return s.q.db.execute("select 1 from qu_joins where ticket=?", (ticket,)).fetchone() is not None

    def by_video(s, ticket):
        """Is this ticket served by video now? A ticket that was sent on to a section without video is not."""
        a, t = s.asked.get(ticket) or {}, s.q._tk(ticket)
        return bool(a.get("on")) and (a["section"] == t["section"] or s.offered(t["place"], t["section"]) == "yes")

    # ---- the call
    def _live(s, ticket):
        t = s.q.ticket(ticket)
        return t["counter_id"] if t["state"] == "called" and s.by_video(ticket) else None

    def link(s, ticket, side, now=None):
        """A one-time link into the room for the person ("person") or whoever serves ("counter"); a new one takes the old one's place."""
        if side not in ("person", "counter"):
            raise ValueError("person or counter")
        counter = s._live(ticket)
        if not counter:
            s._end(ticket)
            return None
        r = s.rooms.get(ticket)
        if not r or r["counter"] != counter:                                  # called again at another counter: another room
            s._end(ticket)
            r = {"room": s.partner.open_room(s.q._tk(ticket)["merchant"], 2), "counter": counter, "keys": {}, "in": {}}
        code = _code()
        if side in r["keys"]:
            s.links.pop(r["keys"][side])
        r["keys"][side] = lookup_digest(code)
        s.links.put(r["keys"][side], {"ticket": ticket, "side": side})
        s.rooms.put(ticket, r)
        return {"code": code, "until": int(_now(now)) + CALLED_WAIT_S}

    def enter(s, code, now=None):
        """Whoever holds the link comes in. It works while the ticket is being served, and never after."""
        x = s.links.get(lookup_digest(code)) if isinstance(code, str) and len(code) == 43 else None
        r = s.rooms.get(x["ticket"]) if x else None
        if not r or s._live(x["ticket"]) != r["counter"]:
            if x:
                s._end(x["ticket"])
            return {"ok": False, "reason": "ended"}
        got = s.partner.join(r["room"], x["side"])
        if got["ok"] and x["side"] not in r["in"]:
            r["in"][x["side"]] = int(_now(now))
            s.rooms.put(x["ticket"], r)
        return {**got, "ticket": s.q.ticket(x["ticket"])["number"], "both": len(r["in"]) == 2}

    def waiting_for(s, ticket):
        """What the counter's screen says: nobody, person (not in yet) or both."""
        r = s.rooms.get(ticket)
        return "nobody" if not r or s._live(ticket) != r["counter"] else "both" if len(r["in"]) == 2 else "counter" if "person" in r["in"] else "person"

    def _end(s, ticket):
        r = s.rooms.get(ticket)
        if r:
            for k in r["keys"].values():
                s.links.pop(k)
            s.partner.close_room(r["room"])
            s.rooms.pop(ticket)

    def tidy(s):
        """Every room whose ticket is served, missed, gone or sent on is closed, also when nobody asked for it again."""
        old = [k for k, r in s.rooms.items() if s._live(k) != r["counter"]]
        for k in old:
            s._end(k)
        return len(old)


def _now(n):
    return time.time() if n is None else n


def _code():
    return secrets.token_urlsafe(32)
