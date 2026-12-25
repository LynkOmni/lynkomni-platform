"""Tracking passes of a business (MAP improvement 54; rules core/tracking_pass.py, catalog/tracking-pass.v1.json): goods keep one record from company to
company. The business starts a pass or takes one it was given, adds its own lines, signed with its own key, and gives the file on.

Rules kept here: a broken pass is never taken; two copies that tell different stories are never joined, a person decides; a name in a pass is only what
its writer says, so a line counts as a LynkOmni business's only when its key is that business's (who); the signing key is kept encrypted and never
given out; what another tracking system reported is marked so and signed by the business that brought it in."""
import hashlib, json, time

from core import checks as CK, secretbox, tracking_pass as T

SAYS = {**T.REG["says"], "handle": "choose the business's handle first: the pass says who wrote each line", "none": "the file says nothing about these goods that a pass can hold"}


def ref(id_): return hashlib.sha256(id_.encode()).hexdigest()[:24]


class TrackPasses:
    def __init__(s, p):
        s.p, s.db = p, p.c.store.db
        s.db.executescript("""create table if not exists tp_keys(owner text primary key, key text unique, secret blob);
        create table if not exists tp_pass(owner text, id text, doc text, made integer, changed integer, primary key(owner, id));""")

    def _me(s, owner):
        """This business's handle and signing key, made the first time it is needed."""
        h = s.db.execute("select username from biz where lynkoid=?", (owner,)).fetchone()
        if not h or not h[0]: raise ValueError("handle")
        if not s.db.execute("select 1 from tp_keys where owner=?", (owner,)).fetchone():
            k = T.new_key(); s.db.execute("insert into tp_keys values(?,?,?)", (owner, T.public(k), secretbox.seal(k))); s.db.commit()
        return "@" + h[0], secretbox.unseal(s.db.execute("select secret from tp_keys where owner=?", (owner,)).fetchone()[0])
    def key(s, owner): return T.public(s._me(owner)[1])
    def who(s, key):
        """The LynkOmni business behind a key, by its handle; None for a key LynkOmni does not know."""
        r = s.db.execute("select b.username from tp_keys k join biz b on b.lynkoid=k.owner where k.key=?", (key,)).fetchone(); return "@" + r[0] if r and r[0] else None

    def _keep(s, owner, p, t):
        s.db.execute("insert into tp_pass values(?,?,?,?,?) on conflict(owner,id) do update set doc=excluded.doc, changed=excluded.changed", (owner, ref(p["id"]), json.dumps(p, ensure_ascii=False), t, t)); s.db.commit(); return s.get(owner, ref(p["id"]))

    def start(s, owner, goods, now=None):
        """A new pass for goods that leave this business."""
        t = int(time.time() if now is None else now); name, key = s._me(owner)
        if not T.goods_ok(goods): raise ValueError("shape")
        from identity.arrive_safe import uuid7
        return s._keep(owner, T.add(T.start("https://shop.lynkomni.com/track/" + s.p.ids.assign("SHP", uuid7(t)), goods), key, name, "created", T.stamp(t)), t)

    def add(s, owner, id_, step, at=None, now=None, **more):
        t = int(time.time() if now is None else now); x = s.get(owner, id_)
        if not x: raise KeyError("there is no such record")
        name, key = s._me(owner); at = at or T.stamp(t)
        if T.when(at) is None: raise ValueError("line")
        if T.when(at) > t + T.LIM["ahead_s"]: raise ValueError("ahead")
        return s._keep(owner, T.add(x["record"], key, name, step, at, **more), t)

    def take(s, owner, p, now=None):
        """A pass another company gave: checked whole, joined with the copy this business has, and kept."""
        t = int(time.time() if now is None else now); r = T.check(p, t)
        if r["result"] == "broken": raise ValueError(r["why"][0][0])
        mine = s.get(owner, ref(p["id"])); return s._keep(owner, T.join(mine["record"], p) if mine else p, t)

    def bring_in(s, owner, id_, epcis, now=None):
        """What another tracking system reported about these goods, each line marked as reported; one already in the pass is not added again."""
        t = int(time.time() if now is None else now); x = s.get(owner, id_)
        if not x: raise KeyError("there is no such record")
        p = x["record"]; name, key = s._me(owner); new = [e for e in T.from_epcis(epcis)[0].get(p["id"], []) if e not in [[l["step"], l["at"]] for l in p["lines"]] and T.when(e[1]) <= t + T.LIM["ahead_s"]]
        if not new: raise ValueError("none")
        for step, at in new: p = T.add(p, key, name, step, at, source="epcis")
        return s._keep(owner, p, t)

    def _show(s, row, now):
        p = json.loads(row[0]); r = T.check(p, now); names = {l["by"]["key"] for l in p["lines"]} | {r["holder"]}
        return {"id": ref(p["id"]), "goods": p["id"], "state": r["state"], "check": CK.outcome("trace.pass", r["result"])["result"], "why": [{"line": n, "says": SAYS[w]} for w, n in r["why"]], "lines": r["lines"], "holder": s.who(r["holder"]), "known": [{"key": k, "handle": h} for k in sorted(names) if (h := s.who(k))], "record": p, "changed_at": row[1]}
    def of(s, owner, now=None): t = time.time() if now is None else now; return [s._show(r, t) for r in s.db.execute("select doc, changed from tp_pass where owner=? order by made, rowid", (owner,)).fetchall()]
    def get(s, owner, id_, now=None): r = s.db.execute("select doc, changed from tp_pass where owner=? and id=?", (owner, id_)).fetchone(); return s._show(r, time.time() if now is None else now) if r else None
