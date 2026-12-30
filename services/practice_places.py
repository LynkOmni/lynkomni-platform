"""Practice places in the cloud (build section 11): several small made-up businesses for one app, each on its own, on core/practice.py.
A test key may belong to one place; then what it makes stays there, what it reads comes from there, and the app's test endpoints are told
of it like of a real one. A place never touches a real business, and no real record is ever copied into one."""
import json, secrets, time, uuid
from urllib.parse import parse_qs, urlsplit
from core import api_fields as F, developers as D, practice as P
from services.hub_copy import is_copy

DAY = 86400


class PracticePlaces:
    def __init__(s, dev): s.dev = dev
    @property
    def db(s): return s.dev.db
    def _place(s, place):
        r = s.db.execute("select app,name,doc,used from dv_places where place=?", (place,)).fetchone()
        if not r: raise D.ApiError("place_gone")
        return {"place": place, "app": r[0], "doc": json.loads(r[2]), "used": r[3]}
    def _mine(s, place, by, what="build"):
        x = s._place(place); s.dev._need(x["app"], by, what)
        if is_copy(place): raise D.ApiError("place_gone")                       # a business's own copy: the developer reaches it only through the API
        return x
    def _keep(s, place, doc, t):
        s.db.execute("update dv_places set doc=?, name=?, used=? where place=?", (json.dumps(doc, ensure_ascii=False), doc["name"], t, place)); s.db.commit()

    def make(s, app, by, name, sample="shop", copy_of=None, now=None, currency=None):
        """A new place, empty, filled with a sample, or a copy of another place of the same app."""
        s.dev._need(app, by, "build"); t = time.time() if now is None else now; name = (name or "").strip()
        if not 1 <= len(name) <= 50: raise ValueError("a practice place's name has 1 to 50 characters")
        rows = s.db.execute("select name from dv_places where app=? and place not like 'bt~_%' escape '~'", (app,)).fetchall()
        if len(rows) >= P.P["per_app"]: raise ValueError(f"an app has at most {P.P['per_app']} practice places: delete one first")
        if name.casefold() in {r[0].casefold() for r in rows}: raise ValueError("another practice place has this name")
        if copy_of:
            old = s._place(copy_of)
            if old["app"] != app: raise D.ApiError("place_gone")
            doc = {**old["doc"], "name": name}
        else:
            doc = P.new(name, t)
            if P.reset(doc, sample, "sample", int(t), currency): raise ValueError("no such sample")
        place = "pp_" + secrets.token_hex(6)
        s.db.execute("insert into dv_places values(?,?,?,?,?,?)", (place, app, name, json.dumps(doc, ensure_ascii=False), t, t)); s.db.commit()
        s.dev._fact("dev.place.made", now, app_id=app, place=place); return place
    def of(s, app, by):
        s.dev._need(app, by, "read")
        return [{"place": r[0], "name": r[1], "records": len(json.loads(r[2])["records"]), "ahead": json.loads(r[2])["ahead"]} for r in s.db.execute("select place,name,doc from dv_places where app=? and place not like 'bt~_%' escape '~' order by at, rowid", (app,))]
    def fill(s, place, by, rows, now=None):
        """Records from a file: all or none, with every problem by its row. Nothing is told to the app's server: it is where the place starts from."""
        x = s._mine(place, by); t = time.time() if now is None else now; bad, n = P.fill(x["doc"], rows, "person", int(t))
        if not bad: s._keep(place, x["doc"], t)
        return {"added": n, "problems": bad}
    def reset(s, place, by, sample="empty", now=None, currency=None):
        """Back to the start: records, clock, waiting notices and used repeat keys of this place alone."""
        x = s._mine(place, by); t = time.time() if now is None else now
        if P.reset(x["doc"], sample, "sample", int(t), currency): raise ValueError("no such sample")
        s._forget(place, x["app"]); s._keep(place, x["doc"], t)
    def _forget(s, place, app):
        s.db.execute("delete from dv_repeat where app=? and env=?", (app, f"test|{place}")); s.db.execute("delete from dv_sends where business=?", (place,))
    def delete(s, place, by, now=None):
        """The place and all it held are gone, and its keys stop."""
        x = s._mine(place, by); s._forget(place, x["app"]); s.db.execute("update dv_keys set stopped=coalesce(stopped,?) where place=?", (time.time() if now is None else now, place))
        s.db.execute("delete from dv_places where place=?", (place,)); s.db.commit(); s.dev._fact("dev.place.deleted", now, app_id=x["app"], place=place)
    def forward(s, place, by, seconds, now=None):
        """The place's clock goes forward, and with it the next turn of its waiting notices."""
        x = s._mine(place, by); t = time.time() if now is None else now
        if P.forward(x["doc"], seconds): raise ValueError(f"1 second to {P.P['longest_step_days']} days, and only forward")
        s.db.execute("update dv_sends set next_at=next_at-?, first_at=first_at-? where business=? and state in ('queued','sent')", (seconds, seconds, place)); s._keep(place, x["doc"], t)

    def answer(s, place, app, scope, method, path, body, by, t, seen):
        """What the front door gives a test key of this place."""
        x = s._place(place); doc, kind = x["doc"], P.kind_of(scope); (want, id_) = P.asked(scope, method, path)
        s.db.execute("update dv_places set used=? where place=?", (t, place))
        if kind is None: return {"practice": True, "api": scope.split(":")[0], "path": path}
        if want is None: raise D.ApiError("wrong_method")
        seen["record"] = id_[:80] if id_ else None
        now = P.time_of(doc, int(t)); look = lambda r: F.shown(doc, r, now) or P.shown(r)      # as a real business answers, or as it was kept when no list of fields is published yet
        if want in ("list", "one"):
            if id_:
                r = P.find(doc, id_)
                if not r or r["kind"] != kind: raise D.ApiError("not_found")
                return look(r)
            q = {k: v[0] for k, v in parse_qs(urlsplit(path).query).items()}; day = lambda r: time.strftime("%Y-%m-%d", time.gmtime(r["at"]))
            keep = lambda r: all(look(r).get(k) == q[k] for k in ("state", "project", "app", "table", "step") if k in q and k in F.F["gives"].get(F.reads(kind), {})) and (kind != "pos.sales" or q.get("from", "") <= day(r) <= q.get("to", "9"))
            why, out = P.page(doc, kind, q.get("after"), look, keep)
            if why: raise D.ApiError(why)
            return out
        bad = F.wrong(scope, body, bool(id_))                                      # refused for the same reasons and in the same words as by a real business
        if id_ and scope in F.F["takes"] and bad is None: raise D.ApiError("never_changes" if P.P["kinds"].get(kind, {}).get("fixed") else "wrong_method")
        if P.fields_problem({k: v for k, v in body.items() if k != "data"} or {"data": ""} if isinstance(body, dict) and scope == "documents:files.write" else body or {}) == "practice_only": raise D.ApiError("practice_only")
        if bad: raise D.ApiError("wrong_fields", detail=bad)
        if bad is not None:
            if id_ and (P.find(doc, id_) or {}).get("kind") != kind: raise D.ApiError("not_found")
            no = F.refused(doc, scope, body, id_)
            if no: raise (KeyError if no[0] == 404 else ValueError)(no[1])
            body = F.kept(scope, body, P.find(doc, id_) if id_ else None)
        if id_:
            why, r, names = P.change(doc, id_, kind, body or {}, by, int(t)); did = "changed"
            if why: raise D.ApiError(why)
            seen["record"] = id_
            if not names: return F.answer(doc, scope, r, now) or P.shown(r)
        else:
            why, r = P.make(doc, kind, body or {}, by, int(t)); did = "made"
            if why: raise D.ApiError(why)
            seen["record"] = r["id"]
        s._keep(place, doc, t); s._tell(x, kind, r, did, t); return F.answer(doc, scope, r, now) or P.shown(r)
    def happen(s, place, by, kind, fields, now=None):
        """Something happens in the practice business itself, as if at its till: the app hears of it like of a real sale."""
        x = s._mine(place, by); t = time.time() if now is None else now
        if not P.known_kind(kind): raise D.ApiError("unknown_scope")
        why, r = P.make(x["doc"], kind, fields, "person", int(t))
        if why: raise D.ApiError(why)
        s._keep(place, x["doc"], t); s._tell(x, kind, r, "made", t); return r["id"]
    def _tell(s, x, kind, r, did, t):
        type_ = P.event_of(kind, did); a = s.dev._app(x["app"])
        if not type_ or a["state"] != "on" or D.full(D.EVENTS[type_]["api"], D.EVENTS[type_]["scope"]) not in a["scopes"]: return
        at = P.time_of(x["doc"], int(t))
        e = {"id": uuid.uuid4().hex, "type": type_, "ts": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(at)), "payload": {D.EVENTS[type_]["record"]: r["id"]}}
        for (h,) in s.db.execute("select hook from dv_hooks where app=? and env=? and state in ('on','stopped')", (x["app"], "live" if is_copy(x["place"]) else "test")).fetchall():
            h = {**s.dev._hook(h), "env": "test"}                                # the notice itself says that nothing in it is real
            if type_ in h["events"]: s.dev._line_up(h, x["place"], e, t)
        s.dev.rules.heard(x["app"], x["place"], e, t, False)
        s.db.commit()

    def record(s, place, by, id_):
        """Everything about one practice record: what it says, who changed what and when, what it belongs with, the requests that made,
        read or changed it, and what the app's server was told."""
        x = s._mine(place, by, "read"); r = P.find(x["doc"], id_)
        if not r: raise D.ApiError("not_found")
        told = []
        for send, type_, seq, state, tries, body in s.db.execute("select n.send,n.type,n.seq,n.state,n.tries,n.body from dv_sends n join dv_hooks h on h.hook=n.hook where h.app=? and n.business=? order by n.first_at, n.seq", (x["app"], place)):
            if json.loads(body)["record"]["id"] == id_: told.append({"send": send, "type": type_, "sequence": seq, "state": state, "tries": tries})
        asked = [dict(zip(("request_id", "key_id", "method", "scope", "status", "at"), q)) for q in s.db.execute("select request_id,key_id,method,scope,status,at from dv_log where app=? and place=? and record=? order by at, rowid", (x["app"], place, id_))]
        return {"id": id_, "kind": r["kind"], "fields": r["fields"], "history": r["history"], "related": P.related(x["doc"], id_), "requests": asked, "notices": told}
    def tidy(s, t):
        """A place nobody used for a long time is deleted with its keys."""
        for place, app in s.db.execute("select place,app from dv_places where used<?", (t - P.P["unused_days"] * DAY,)).fetchall():
            s._forget(place, app); s.db.execute("update dv_keys set stopped=coalesce(stopped,?) where place=?", (t, place)); s.db.execute("delete from dv_places where place=?", (place,))
