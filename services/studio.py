"""Own apps and spaces in the cloud (build section 11; rules core/studio.py and catalog/studio.v1.json): each business's own small apps and their
records, the same on every device and through the API, kept after a restart.

Rules kept here: a person acts only as themselves, with the role the business gave them (services/shared.py); work done offline comes in once, in its
own order, however often it is sent; an event says only that a record of an app was added, changed, moved, removed or brought back, never what is
written in it; an outside app has the rights of a member of staff."""
import json, time

from core import studio as S

DOES = {"make": ("name", "icon", "plan"), "edit": ("app", "plan"), "try_out": ("app",), "send": ("app",), "back": ("app",), "approve": ("app",), "add": ("app", "table", "values"), "add_many": ("app", "table", "rows"), "change": ("record", "values", "version"),
        "settle": ("clash", "take"), "move": ("record", "to"), "remove": ("record",), "restore": ("record",), "save_space": ("space",), "drop_space": ("space_id",)}
OPTIONAL, MOST = ("icon", "plan"), 500
_plain = lambda v: v is None or isinstance(v, (str, bool)) or S.whole(v)
_values = lambda v: isinstance(v, dict) and all(_plain(x) for x in v.values())
_texts = lambda v: isinstance(v, list) and all(isinstance(x, str) for x in v)
def _space(v):
    return isinstance(v, dict) and set(v) - {"id"} == {"name", "items", "roles", "teams", "people", "note"} and all(isinstance(v[k], str) for k in ("name", "note", "id") if k in v) and all(_texts(v[k]) for k in ("roles", "teams", "people")) \
        and set(v["roles"]) <= set(S.ROLES) and isinstance(v["items"], list) and all(isinstance(x, dict) and set(x) == {"kind", "id"} and x["kind"] in ("service", "own") and isinstance(x["id"], str) for x in v["items"])
FITS = {"plan": lambda v: S.shaped(v) or v == {"tables": []}, "values": _values, "rows": lambda v: isinstance(v, list) and all(_values(x) for x in v), "version": S.whole, "clash": S.whole, "take": lambda v: v in ("mine", "theirs"), "space": _space}
_text = lambda v: isinstance(v, str) and len(v) <= S.L["text"]


class OwnApps:
    def __init__(s, p):
        s.p, s.db, s.all = p, p.c.store.db, {}
        s.db.execute("create table if not exists ow_kept(business text, kind text, id text, n integer, body text, primary key(business, kind, id))")
        s.db.execute("create table if not exists ow_sent(business text, person text, k text, answer text, at integer, primary key(business, person, k))")

    # ---- what is kept
    def of(s, m):
        """The business's apps, read once and then kept, with the people and roles as they are now."""
        if m not in s.all:
            from identity.arrive_safe import uuid7
            x = s.all[m] = S.Studio(lambda kind, who, m=m: s._links(m, kind), lambda p: uuid7()); x.heard = []; x.on = x.heard.append
            for k, l in (("app", x.apps), ("row", x.rows), ("note", x.notes), ("clash", x.clashes), ("space", x.spaces)): l += [json.loads(b) for (b,) in s.db.execute("select body from ow_kept where business=? and kind=? order by n", (m, k))]
            x.seq = max([0, *(c["id"] for c in x.clashes)]); x.digits = s._digits(m)
        x = s.all[m]; x.people = [{"id": k.split("|", 1)[1], "name": k.split("|", 1)[1], "role": v["role"], "teams": []} for k, v in s.p.shared.roles.items() if k.startswith(m + "|") and v["role"] in S.ROLES]
        return S.as_app(x)
    def _digits(s, m):
        from core.money import CURRENCIES
        return CURRENCIES[s.p.c.profile(m)["currency"]]
    def _keep(s, m, kind, rows):
        s.db.executemany("insert into ow_kept values(?,?,?,?,?) on conflict(business, kind, id) do update set body=excluded.body", [(m, kind, str(i), n, json.dumps(b, ensure_ascii=False)) for i, n, b in rows])
    def _links(s, m, kind):
        """The records of LynkOmni's services a field may point to: their ids, read from the service that owns them. Never a customer's name."""
        p = s.p; mine = lambda t: [{"id": k, "name": k} for k, v in t.items() if v["merchant"] == m]
        if kind == "customer": return [x for x in mine(p.crm.recs) if not p.crm.recs[x["id"]].get("merged_into")]
        if kind == "invoice": return mine(p.invoicing.inv)
        if kind == "project": return mine(p.projects.projects)
        gone = {e["payload"]["product_id"] for e in p.c.store.of(m, "ProductArchived")}; return [{"id": e["payload"]["product_id"], "name": e["payload"]["name"]} for e in p.c.store.of(m, "ProductCreated") if e["payload"]["product_id"] not in gone]

    # ---- what people do
    def do(s, m, who, name, args, now=None):
        """One thing a person does. The answer is the engine's own; a request that is no request at all is refused whole."""
        want = DOES.get(name)
        if not want or not isinstance(args, dict) or set(args) - set(want) or any(k not in args for k in want if k not in OPTIONAL) or any(not FITS.get(k, _text)(v) for k, v in args.items()): raise ValueError("this is not something own apps can do")
        x = s.of(m)
        if who == S.APP or not x.person(who): raise PermissionError("no role in this business")
        return s._run(m, x, lambda: getattr(x, name)(*s._order(name, who, args)), now)
    @staticmethod
    def _order(name, who, a):
        if name == "make": return who, a["name"], a.get("icon", ""), a.get("plan")
        if name == "save_space": return who, a["space"]
        if name == "drop_space": return who, a["space_id"]
        if name in ("add", "add_many"): return a["app"], a["table"], who, a["values" if name == "add" else "rows"]
        return (a[DOES[name][0]], who, *(a[k] for k in DOES[name][1:]))
    def _run(s, m, x, fn, now=None):
        """Runs one step on the engine, keeps what it changed, then tells it: the record's place and what happened, never its words."""
        t = int(time.time() if now is None else now); x.now = lambda: t; n, c, x.heard[:] = len(x.notes), len(x.clashes), []
        was = [json.dumps(a, ensure_ascii=False) for a in x.apps]; sp = json.dumps(x.spaces); empty = [r for r in x.rows if not r["step"]]; settled = [k for k, y in enumerate(x.clashes) if not y["settled"]]; r = fn()
        touched = dict.fromkeys(y["row"] for y in x.notes[n:]); rows = {y["id"]: (k, y) for k, y in enumerate(x.rows) if y["id"] in touched or y in empty and y["step"]}
        s._keep(m, "row", [(i, k, y) for i, (k, y) in rows.items()]); s._keep(m, "note", [(n + k, n + k, y) for k, y in enumerate(x.notes[n:])])
        s._keep(m, "app", [(a["id"], k, a) for k, a in enumerate(x.apps) if k >= len(was) or was[k] != json.dumps(a, ensure_ascii=False)])
        s._keep(m, "clash", [(y["id"], k, y) for k, y in enumerate(x.clashes) if k >= c or k in settled and y["settled"]])
        if sp != json.dumps(x.spaces): s.db.execute("delete from ow_kept where business=? and kind='space'", (m,)); s._keep(m, "space", [(y["id"], k, y) for k, y in enumerate(x.spaces)])
        s.db.commit(); live = {(a["id"], v["n"]) for a in x.apps for v in a["versions"] if v["state"] == "live"} - {(a["id"], v["n"]) for a in map(json.loads, was) for v in a["versions"] if v["state"] == "live"}
        for a, v in sorted(live): s.p.cloud.signal(m, "OwnAppWentLive", {"app_id": a, "version": v}, now=t)
        for e in x.heard: s.p.cloud.signal(m, "OwnRecordChanged", {"record_id": e["row"], "app_id": e["app"], "table": e["table"], "change": e["what"], "step": e["step"] or None}, now=t)
        return r
    def take(s, m, who, items, now=None):
        """Work done on a device, perhaps offline: each step once by its own key, in its order. A record added there is named by its key ("$key") in the
        steps after it. One step refused does not stop the others; its reason comes back beside its key."""
        if not isinstance(items, list) or not 1 <= len(items) <= MOST: raise ValueError(f"1 to {MOST} steps at a time")
        out, t = [], int(time.time() if now is None else now)
        for x in items:
            k = x.get("key") if isinstance(x, dict) else None
            if not isinstance(k, str) or not 1 <= len(k) <= 80: raise ValueError("each step has its own key")
            old = s.db.execute("select answer from ow_sent where business=? and person=? and k=?", (m, who, k)).fetchone()
            if old: out.append({"key": k, "again": True, **json.loads(old[0])}); continue
            try: a = {"answer": s.do(m, who, x.get("do"), s._named(m, who, x.get("args")), t)}
            except (ValueError, PermissionError) as e: a = {"answer": {"ok": False, "why": "refused", "note": str(e.args[0])}}
            s.db.execute("insert into ow_sent values(?,?,?,?,?)", (m, who, k, json.dumps(a, ensure_ascii=False), t)); s.db.commit(); out.append({"key": k, "again": False, **json.loads(json.dumps(a))})
        return out
    def _named(s, m, who, v):
        if isinstance(v, dict): return {k: s._named(m, who, x) for k, x in v.items()}
        if isinstance(v, list): return [s._named(m, who, x) for x in v]
        if not isinstance(v, str) or not v.startswith("$"): return v
        r = s.db.execute("select answer from ow_sent where business=? and person=? and k=?", (m, who, v[1:])).fetchone(); a = json.loads(r[0])["answer"] if r else {}; return next((a[k]["id"] for k in ("row", "app", "space") if isinstance(a, dict) and k in a), v)

    def exchange(s, m, who, items=(), mark="", now=None):
        """One round of a person's device: its waiting work goes in, and what changed for this person comes back."""
        if not isinstance(mark, str): raise ValueError("a mark is what the last round gave")
        done = s.take(m, who, items, now) if items else []; x = s.of(m)
        if who == S.APP or not x.person(who): raise PermissionError("no role in this business")
        return {"done": done, **S.feed(x, who, mark), "people": [p for p in x.people if p["id"] != S.APP]}

    # ---- what the API shows and does
    def _times(s, x):
        out = {}
        for n in x.notes: out[n["row"]] = n["at"]
        return out
    def _row(s, x, r, times): return {**S.row_shown(x, r), "made_at": r["at"], "changed_at": times.get(r["id"], r["at"])}
    def apps(s, m): x = s.of(m); return [{"id": a["id"], **S.app_shown(x, a)} for a in x.apps if x.live(a) and x.opens(a, S.APP)]
    def records(s, m, app=None, table=None, step=None):
        x = s.of(m); t = s._times(x); rows = [r for r in x.rows if not r["gone"] and app in (None, r["app"]) and table in (None, r["table"]) and step in (None, r["step"])]
        return [s._row(x, r, t) for r in rows if (d := x.table_of(r)) and x.sees(d, r, S.APP)]
    def write(s, m, body, i=None, now=None):
        x = s.of(m); r = s._run(m, x, lambda: S.app_writes(x, body, i), now); return s._row(x, r, s._times(x))
