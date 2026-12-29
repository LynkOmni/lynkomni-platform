"""Being served by video in LynkQueue, in the cloud (core/queue_video.py has the rules; platform.queue_video).

- It follows the queue and never calls, moves or ends a ticket: the counter does that as for everyone else.
- The room is made by the video partner signed for the country (ledger live_video, service queue_video); until then "coming_soon".
- Two codes, one for the ticket holder's phone and one for the counter, kept only as lookup digests and over with the visit. No name, no
  contact, no word and no picture is kept: only whole minutes for the business's own report, hidden below five visits."""
import secrets, time

from core import queue_video as V, secrethash
from providers import ready

LEAST_SHOWN = 5


class QueueVideo:
    def __init__(s, platform, partner=None):
        if partner is None:
            from services.storefront_partners import SandboxLiveVideo
            partner = SandboxLiveVideo()
        s.p, s.db, s.partner, s.places = platform, platform.c.store.db, partner, {}
        s.db.executescript("""
        create table if not exists qv_sections(place text, section text, primary key(place, section));
        create table if not exists qv_asked(ticket text primary key, place text);
        create table if not exists qv_visits(ticket text primary key, merchant text, place text, minutes int, at real);""")

    def _place(s, place):
        if place not in s.places:
            v = V.Video(); v.sections = {r[0] for r in s.db.execute("select section from qv_sections where place=?", (place,))}; v.asked = {r[0] for r in s.db.execute("select ticket from qv_asked where place=?", (place,))}; s.places[place] = v
        return s.places[place]
    def ready(s, place): return ready("queue_video", s.p.queue._place(place)["country"])[0]

    def switch(s, merchant, place, section, on, by):
        q = s.p.queue; q._need_manager(merchant, by)
        if q._place(place)["merchant"] != merchant or section not in [x["code"] for x in q._sections(place)]: raise ValueError("no such section")
        s._place(place).switch(section, bool(on))
        s.db.execute("insert or ignore into qv_sections values(?,?)" if on else "delete from qv_sections where place=? and section=?", (place, section)); s.db.commit()

    def ask(s, ticket, on=True):
        """From the ticket holder's own page, which already proved it holds the ticket."""
        t = s.p.queue._tk(ticket)
        if on and not s.ready(t["place"]): return "coming_soon"
        got = s._place(t["place"]).ask(ticket, t["section"], t["via"], t["state"], on); s._keep(ticket, t["place"]); return got
    def _keep(s, ticket, place):
        s.db.execute("insert or replace into qv_asked values(?,?)" if ticket in s._place(place).asked else "delete from qv_asked where ticket=? and place=?", (ticket, place)); s.db.commit()

    def look(s, ticket, now=None):
        """Follows the queue: opens the room at the call, closes it when the ticket moves on. Gives the state both sides show."""
        n = time.time() if now is None else now; t = s.p.queue._tk(ticket); v = s._place(t["place"]); r = v.rooms.get(ticket)
        if t["state"] == "waiting":
            if (r is not None and r.over is None) or (ticket in v.asked and t["section"] not in v.sections):
                got = v.sent_on(ticket, t["section"], n); s._keep(ticket, t["place"]); return {"state": got}
            return {"state": "video" if ticket in v.asked else "in_person"}
        if t["state"] != "called":
            if r is not None and r.over is None: s._end(t, ticket, v, n)
            return {"state": "over"}
        return {"state": r.says(n)} if r is not None and r.over is None else {"state": "video" if ticket in v.asked else "in_person"}

    def room(s, ticket, now=None):
        """At the call: the two codes, each given once to its own side and kept only scrambled. None when this ticket is not by video."""
        n = time.time() if now is None else now; t = s.p.queue._tk(ticket); v = s._place(t["place"])
        if t["state"] != "called" or not s.ready(t["place"]): return None
        old = v.rooms.get(ticket)
        if old is not None and old.over is None: v.called(ticket, t["section"], {}, n); return None       # called again: the codes in hand still work
        codes = {side: secrets.token_urlsafe(24) for side in V.SIDES}
        r = v.called(ticket, t["section"], {secrethash.lookup_digest(c): side for side, c in codes.items()}, n)
        if r is None: return None
        r.partner = s.partner.open_room(t["merchant"], 2); return codes

    def enter(s, ticket, code, device, now=None):
        n = time.time() if now is None else now; t = s.p.queue._tk(ticket); r = s._place(t["place"]).rooms.get(ticket); s.look(ticket, n)
        if r is None: return "no"
        got = r.enter(secrethash.lookup_digest(code), device, n)
        if got == "in": s.partner.join(r.partner, r.codes[secrethash.lookup_digest(code)])
        return got
    def drop(s, ticket, side, now=None):
        r = s._place(s.p.queue._tk(ticket)["place"]).rooms.get(ticket); return bool(r and r.drop(side, time.time() if now is None else now))

    def _end(s, t, ticket, v, n):
        m = v.done(ticket, n); s._keep(ticket, t["place"])
        if m: s.db.execute("insert or replace into qv_visits values(?,?,?,?,?)", (ticket, t["merchant"], t["place"], m, n)); s.db.commit()

    def report(s, merchant, place, by):
        """How many were served by video and how long, never who, and nothing below five."""
        s.p.queue._need_manager(merchant, by); n, m = s.db.execute("select count(*), coalesce(sum(minutes), 0) from qv_visits where merchant=? and place=?", (merchant, place)).fetchone()
        return {"visits": n, "minutes_each": (2 * m + n) // (2 * n)} if n >= LEAST_SHOWN else {"visits": None, "minutes_each": None}
