"""An app tried on a practice copy of a business (LynkHub, build section 11). The app keeps its own live key and calls with the copy's number
instead of the business's, so it works as it would for real, also where it changes things; but every request is answered by a practice place
(services/practice_places.py): made-up records, nobody is written to, no money moves, and nothing of the real business is ever in it. The
business sees what the app asked for and what it did. It ends by itself. No event names a person."""
import json, secrets, time
from core import developers as D, hub as U, practice as P, regions as R

DAY, H = 86400, U.H
PRE = "bt_"
def is_copy(place): return isinstance(place, str) and place.startswith(PRE)


class HubCopy:
    def __init__(s, h):
        s.h, s.dev, s.db = h, h.dev, h.db
        s.db.executescript("""create table if not exists hb_copies(copy text primary key, app text, business text, by text, at real, ends real);
        create table if not exists hb_terms(app text, business text, version integer, address text, by text, at real, primary key(app, business, version));""")

    def start(s, business, app, by, scopes, now=None):
        """The owner or a manager ticks the permissions exactly as for joining; the copy opens at once and costs nothing."""
        s.h._runs(business, by); t = time.time() if now is None else now; why = s.h.may_join(business, app); C = H["copy"]
        if why: raise PermissionError(why)
        page = s.h._row(app)["live"]; scopes = D.check_scopes(scopes)
        if not set(scopes) <= set(page["permissions"]): raise D.ApiError("scope_missing")
        need = {x for x, v in page["permissions"].items() if v["needed"]} - set(scopes)
        if need or not scopes: raise ValueError("needed: " + ", ".join(sorted(need)))
        here = s.db.execute("select app from hb_copies where business=? and ends>?", (business, t)).fetchall()
        if (app,) in here: raise ValueError("this app is on a practice copy already")
        if len(here) >= C["at_once"]: raise ValueError(f"at most {C['at_once']} practice copies at once: end one first")
        copy, name = PRE + secrets.token_hex(6), page["name"]; doc = P.new(name, t); P.reset(doc, "shop", "sample", int(t), R.business_currency(None, (s.h.p.c.profile(business) or {}).get("country")))
        s.db.execute("insert into dv_places values(?,?,?,?,?,?)", (copy, app, name, json.dumps(doc, ensure_ascii=False), t, t))
        s.db.execute("insert into hb_copies values(?,?,?,?,?,?)", (copy, app, business, by, t, t + C["days"] * DAY))
        s.db.executemany("insert into dv_allowed values(?,?,?,?,?)", [(app, copy, x, by, t) for x in scopes]); s.db.commit()
        s.dev._fact("hub.copy.opened", now, app_id=app, scopes=scopes); return {"copy": copy, "ends": t + C["days"] * DAY}
    def may(s, copy, app, t):
        """What this app may ask of this copy now; nothing once it ended."""
        return s.dev.allowed(copy, app) if s.db.execute("select 1 from hb_copies where copy=? and app=? and ends>?", (copy, app, t)).fetchone() else set()
    def _gone(s, copy, app, now):
        s.dev.places._forget(copy, app); s.db.execute("delete from dv_places where place=?", (copy,)); s.db.execute("delete from dv_allowed where business=?", (copy,)); s.db.execute("delete from hb_copies where copy=?", (copy,)); s.db.commit(); s.dev._fact("hub.copy.ended", now, app_id=app)
    def end(s, business, app, by, now=None):
        s.h._runs(business, by); r = s.db.execute("select copy from hb_copies where app=? and business=?", (app, business)).fetchone()
        if not r: raise ValueError("this app is not on a practice copy")
        s._gone(r[0], app, now)
    def of(s, business, now=None):
        """What the business sees: each app on a copy, what it asked for how often, and every record it made or changed."""
        t = time.time() if now is None else now; out = []
        for copy, app, ends in s.db.execute("select copy,app,ends from hb_copies where business=? and ends>? order by at", (business, t)).fetchall():
            doc = s.dev.places._place(copy)["doc"]
            did = [{"id": r["id"], "kind": r["kind"], "did": x["did"], "at": x["at"], "fields": {k: r["fields"].get(k) for k in x["fields"]}} for r in doc["records"] for x in r["history"] if x["by"] != "sample"]
            asked = [{"scope": q, "times": n, "refused": bad} for q, n, bad in s.db.execute("select scope,count(*),sum(status>=400) from dv_log where app=? and place=? group by scope order by scope", (app, copy)).fetchall()]
            out.append({"app": app, "name": s.h._row(app)["live"]["name"], "ends": ends, "asked": asked, "did": sorted(did, key=lambda x: x["at"])})
        return out
    def inside(s, app, by, now=None):
        """What the developer sees: the numbers to call with. Which business it is stays unsaid until it joins."""
        s.dev._need(app, by, "read"); t = time.time() if now is None else now
        return [{"copy": c, "since": a, "ends": e} for c, a, e in s.db.execute("select copy,at,ends from hb_copies where app=? and ends>? order by at", (app, t)).fetchall()]
    def close(s, app, now=None):
        for (c,) in s.db.execute("select copy from hb_copies where app=?", (app,)).fetchall(): s._gone(c, app, now)
    def tidy(s, t):
        for c, app in s.db.execute("select copy,app from hb_copies where ends<=?", (t,)).fetchall(): s._gone(c, app, t)

    # ---- the developer's terms
    def terms(s, business, app, by, page, version, said, t):
        """An app with terms is joined only with a yes to exactly the address shown; what was agreed, by whom and when is kept."""
        address = (page.get("more") or {}).get("terms") or ""
        if not address: return
        if said != address: raise ValueError("say yes to the app's terms as they are shown")
        s.db.execute("insert or replace into hb_terms values(?,?,?,?,?,?)", (app, business, version, address, by, t))
    def agreed(s, business, app): return [dict(zip(("version", "address", "by", "at"), r)) for r in s.db.execute("select version,address,by,at from hb_terms where app=? and business=? order by version", (app, business)).fetchall()]
