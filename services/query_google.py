"""The business's own Google search figures, end to end: the owner agrees on Google's own page, the platform keeps the key, and each day that
became final is read once, the newest first (catalog/query.v1.json google). They serve this business alone and leave with the connection."""
import datetime as dt
import urllib.parse

from services import query as Q
from services.query_keep import _today, fault

R = Q.REG["google"]


def fits(names, site, front):
    """The account's own name for this website: the whole domain first, then the very address; None when it may not read it."""
    if f"sc-domain:{site}" in names: return f"sc-domain:{site}"
    host = urllib.parse.urlsplit(front).hostname
    return next((n for n in (f"https://{host}/", f"https://www.{site}/", f"https://{site}/", f"http://{host}/", f"http://www.{site}/", f"http://{site}/") if n in names), None)


class QueryGoogle:
    TABLES = ("qy_google", "qy_gday")

    def __init__(s, cloud, source=None):
        s.q, s.db, s.source = cloud, cloud.db, source                # source: query_partners.GoogleConsole once Google has approved LynkOmni
        s.db.executescript("""create table if not exists qy_google(owner text, site text, name text, state text, last text, primary key(owner, site));
        create table if not exists qy_gday(owner text, site text, day text, primary key(owner, site, day));""")

    def connect(s, owner, role, site, consent, ref):
        """After Google's own page. Refused without a door, without the owner, without consent, for an unproven website, or when the account may not read it."""
        if not s.source: raise LookupError("no_door")
        s.q.check_google(owner, site, role, consent, ref)
        a = s.source.sites(ref); name = fits(a["sites"], site, s.q._site(owner, site)["front"]) if a["ok"] else None
        if not name: raise LookupError("not_shared" if a["ok"] else "again")
        s.q.connect_google(owner, site, role, consent, ref)
        s.db.execute("insert into qy_google values(?,?,?,'on',null) on conflict do update set name=excluded.name, state='on'", (owner, site, name)); s.db.commit()

    def state(s, owner, site):
        r = s.db.execute("select state from qy_google where owner=? and site=?", (owner, site)).fetchone()
        return r[0] if r else "off" if s.source else "soon"

    def end(s, owner, site):
        for t in s.TABLES: s.db.execute(f"delete from {t} where owner=? and site=?", (owner, site))

    def step(s, owner, now=None):
        """The next days of each connected website. {website: days read}; a refused key stops that website, a busy answer waits for the next hour."""
        t, out, stopped = Q._now(now), {}, []
        for site, name, ref in s.db.execute("select g.site, g.name, w.google_ref from qy_google g join qy_site w on w.owner=g.owner and w.site=g.site where g.owner=? and g.state='on' and w.google_ref is not null order by g.site", (owner,)).fetchall() if s.source else ():
            if site not in s.q.within(owner): continue
            a = s.source.last(ref, name, _today(t)); n = 0
            if a["ok"] and a["day"]:
                for day in s._days(owner, site, a["day"]):
                    a = s._day(owner, site, ref, name, day)
                    if not a["ok"]: break
                    n += 1
            if n: s.q.keep.anew(owner, site); s.db.commit(); out[site] = n
            if not a["ok"] and a["why"] in ("key", "access"): s.db.execute("update qy_google set state='key' where owner=? and site=?", (owner, site)); s.db.commit(); stopped.append(site)
        return out, stopped

    def _days(s, owner, site, last):
        have = {d for d, in s.db.execute("select day from qy_gday where owner=? and site=?", (owner, site))}; d = dt.date.fromisoformat(last)
        return [x for x in ((d - dt.timedelta(days=i)).isoformat() for i in range(R["history_days"])) if x not in have][:R["days_a_run"]]

    def _day(s, owner, site, ref, name, day):
        """One day, whole or not at all: what was read of it before is replaced, never added to."""
        got = {}
        for by in ("word", "page"):
            rows, start = [], 0
            while len(rows) < R["rows_a_day"]:
                a = s.source.rows(ref, name, day, by, start)
                if not a["ok"]: return a
                rows += a["rows"]; start += R["page_rows"]
                if len(a["rows"]) < R["page_rows"]: break
            got[by] = [r for r in rows if fault(r[0] if by == "word" else r[1]) is None][:R["rows_a_day"]]
        for t in ("qy_place", "qy_shown"): s.db.execute(f"delete from {t} where owner=? and site=? and day=?", (owner, site, day))
        s.q.keep._places(owner, site, [(w, dev, day, x10, shows, clicks) for w, dev, shows, clicks, x10 in got["word"]])
        s.q.desk._shown(owner, site, [(p, w, day, shows, clicks) for p, w, shows, clicks in got["page"]])
        s.db.execute("insert or replace into qy_gday values(?,?,?)", (owner, site, day)); s.db.execute("update qy_google set last=max(coalesce(last,''),?) where owner=? and site=?", (day, owner, site)); s.db.commit()
        return {"ok": True}

    def until(s, owner, site, today):
        """The day after the last one read, for comparing whole days only; today when nothing is connected, None when too long nothing came or days between are still being read."""
        r = s.db.execute("select last from qy_google where owner=? and site=?", (owner, site)).fetchone()
        if not r or not r[0]: return today
        d = dt.date.fromisoformat(r[0]) + dt.timedelta(days=1); since = (d - dt.timedelta(days=28)).isoformat()
        got, older = s.db.execute("select sum(day>=?), sum(day<?) from qy_gday where owner=? and site=?", (since, since, owner, site)).fetchone()
        if older and got < 28: return None
        return None if (dt.date.fromisoformat(today) - d).days > R["quiet_days"] else min(today, d.isoformat())
