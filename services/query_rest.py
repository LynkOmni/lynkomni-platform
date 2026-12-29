"""LynkQuery while its switch stands on look only or off (SWITCHES, owner 29 December 2026; core/switches.py decides, this only follows).

Nothing is lost and no customer's website is harmed:
- a visit that comes in meanwhile is held in memory and counted afterwards on its own day;
- the search box and approved titles on customers' websites go on with what was given last;
- the robot visits nobody; an automation waits and then runs once, on what is true by then;
- a device keeps its work until its change is taken (ts/src/querylink.ts); a server sends its log again; an app gets the time to try again.

When the service itself stood still (a restart, a breakdown), those days are marked, so a gap in the count is never told as a fall in visits."""
import collections
import datetime as dt
import json

from services import query as Q

SERVICE = "lynkquery"
R = Q.REG["rest"]


class QueryRest:
    def __init__(s, q):
        s.q, s.db = q, q.db
        s.page = lambda country, minute: None              # core/switches.py Switches.page for LynkQuery: set by services/query_join.py
        s.country = lambda owner: ""                       # the business's own country
        s.held, s.jobs, s.given, s.full = collections.deque(), collections.OrderedDict(), collections.OrderedDict(), set()
        s.db.executescript("""
        create table if not exists qy_alive(one integer primary key, at integer);
        create table if not exists qy_unsure(day text primary key);""")

    def at(s, owner=None, now=None):
        """What stands in the way now, or None. Without a business: only what holds for the whole world."""
        t = Q._now(now); x = s.page(s.country(owner) if owner else "", t // 60)
        return None if not x or x["position"] == "on" else {"position": x["position"], "why": x["why"], "back_at": None if x["back_at"] is None else x["back_at"] * 60, "late": x["late"], "try_again_s": x["try_again_s"]}

    def off(s, owner=None, now=None): x = s.at(owner, now); return bool(x) and x["position"] == "off"

    # ---- what comes in from customers' websites
    def hold(s, what, args, now=None):
        """what: count, found or speed. args: key, origin, agent, body, as they came. At most a little, so nobody can fill the memory."""
        t = Q._now(now)
        if len(s.held) >= R["held_most"] or sum(len(x) for x in args) > R["held_bytes"]: s.full.add(_day(t)); return False
        s.held.append((what, args, t)); return True

    def give(s, path, answer, off):
        """The last good answer of an address, for a customer's website while LynkQuery is off."""
        if off: return s.given.get(path)
        if answer[0] == 200:
            s.given[path] = answer; s.given.move_to_end(path)
            while len(s.given) > R["given_most"]: s.given.popitem(last=False)
        return answer

    # ---- automations
    def wait(s, aid, m, payload, fn, now=None):
        """True while it has to wait. The same work asked for twice runs once."""
        if s.at(m, now) is None: return False
        s.jobs[(aid, m, json.dumps(payload or {}, sort_keys=True, default=str) if aid in R["each"] else "")] = (fn, payload); return True

    def wake(s, now=None):
        """Every minute: counts what was held and runs what waited, a part at a time, oldest first."""
        t = Q._now(now)
        if s.at(None, t): return
        was = s.db.execute("select at from qy_alive").fetchone(); mine, s.slept = getattr(s, "slept", False), False
        if was and t - was[0] > R["gap_s"] and not mine: s._unsure(was[0], t)
        for d in sorted(s.full): s.db.execute("insert or ignore into qy_unsure values(?)", (d,))
        s.full.clear(); s.db.execute("insert or replace into qy_alive values(1,?)", (t,)); s.db.commit()
        for _ in range(min(len(s.held), R["held_a_minute"])):
            what, args, at = s.held.popleft(); owner = s._owner(args[0])
            if owner and s.at(owner, t): s.held.append((what, args, at)); continue          # this business's country still rests
            {"count": s.q.count, "found": s.q.found, "speed": s.q.site.speed}[what](*args, at)
        for k in list(s.jobs)[:R["jobs_a_minute"]]:
            fn, payload = s.jobs[k]
            if s.at(k[1], t) is None: del s.jobs[k]; fn(k[1], payload, t)

    def sleep(s):
        """Called every minute while everything rests: this very process still holds what came in."""
        s.slept = True

    def _owner(s, key): r = s.db.execute("select owner from qy_key where site_key=?", (key,)).fetchone(); return r and r[0]

    def _unsure(s, a, b):
        d, e = dt.date.fromisoformat(_day(a)), dt.date.fromisoformat(_day(b)); d = max(d, e - dt.timedelta(days=R["unsure_days"]))
        while d <= e: s.db.execute("insert or ignore into qy_unsure values(?)", (d.isoformat(),)); d += dt.timedelta(days=1)

    def unsure(s, a, b): return [d for d, in s.db.execute("select day from qy_unsure where day between ? and ? order by day", (a, b))]
    def tidy(s, now=None): s.db.execute("delete from qy_unsure where day<?", (_day(Q._now(now) - R["unsure_days"] * Q.DAY),)); s.db.commit()


def _day(t): return dt.datetime.fromtimestamp(t, dt.timezone.utc).date().isoformat()
