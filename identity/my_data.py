"""What LynkOmni keeps about a person, in one place, and the privacy checkup (LynkID, build section 7; catalog/my-data.v1.json).

The person sees every kind, deletes a line, a kind, or lets it go by itself after a time they choose. A remembered line lives only in
the PII vault. Nothing here reaches into another service's records: each service that keeps something joins with its own list and delete.
An event names the kind and the count, never the words. A safety message stays until it was read; sign-ins and orders are shown with the
reason they are kept and are never offered for deletion."""
import hashlib, json, time

from core import assist_trust as AT, my_data as D


def _now(n): return time.time() if n is None else n


class MyData:
    def __init__(s, account):
        s.a, s.db, s.joined = account, account.db, {}
        s.db.executescript("""
        create table if not exists md_memory(id integer primary key autoincrement, person text, kind text, ref text, at real);
        create table if not exists md_settings(person text, key text, value text, primary key(person, key));
        create table if not exists md_looked(person text, step text, print text, at real, primary key(person, step));""")
        s.join("memory", s._memory, s._forget_line)
        s.join("messages", s._messages, s._drop_message)

    def join(s, kind, lines, delete):
        """A service that keeps this kind: lines(person) -> [{id, what, at}] newest first, delete(person, id) -> True when it is gone."""
        if kind not in D.KINDS: raise KeyError(kind)
        s.joined[kind] = (lines, delete)

    # ---- settings
    def _get(s, person, key, default=None):
        r = s.db.execute("select value from md_settings where person=? and key=?", (person, key)).fetchone(); return json.loads(r[0]) if r else default
    def _set(s, person, key, value): s.db.execute("insert or replace into md_settings values(?,?,?)", (person, key, json.dumps(value))); s.db.commit()
    def _emit(s, person, type_, now, **more): s.a.emit(person, type_, {"lynkid": s.a._lynkid(person), **more}, now)

    def days(s, person, kind): return s._get(person, f"days:{kind}", D.KINDS[kind]["default_days"])
    def keep_for(s, person, kind, days, now=None):
        """The time after which this kind deletes itself; what is already older goes at once."""
        bad = D.keep_problem(kind, days)
        if bad: raise ValueError(bad)
        s._set(person, f"days:{kind}", days); s._emit(person, "KeepTimeSet", now, kind=kind, days=days); return s._sweep(person, kind, now)

    # ---- what LynkAssist remembers
    def memory_on(s, person): return s._get(person, "memory", True)
    def set_memory(s, person, on, now=None):
        """Off means off: nothing new is kept, and what was kept stays only until the person deletes it; LynkAssist no longer uses it."""
        s._set(person, "memory", bool(on)); s._emit(person, "AssistMemorySet", now, on=bool(on))
    def remember(s, person, text, kind="remember_that", asked=False, sensitive=(), now=None):
        n = s.db.execute("select count(*) from md_memory where person=?", (person,)).fetchone()[0]
        d = AT.remember(kind, "person", text, "person", s.memory_on(person), asked, sensitive, n)
        if d["keep"]:
            s.db.execute("insert into md_memory(person,kind,ref,at) values(?,?,?,?)", (person, kind, s.a.p.vault.put(person, "note", text), _now(now))); s.db.commit()
        return d
    def recall(s, person): return [x["what"] for x in s._memory(person)] if s.memory_on(person) else []
    def _memory(s, person):
        return [{"id": str(i), "what": s.a.p.vault.get(ref), "at": at} for i, ref, at in s.db.execute("select id,ref,at from md_memory where person=? order by at desc, id desc", (person,))]
    def _forget_line(s, person, i):
        r = s.db.execute("select ref from md_memory where person=? and id=?", (person, i)).fetchone()
        if not r: return False
        s.db.execute("delete from pii_vault where ref=?", r); s.db.execute("delete from md_memory where id=?", (i,)); s.db.commit(); return True

    # ---- messages from LynkOmni: the person's own, never a business's
    def _own(s, person):
        n = getattr(s.a.p, "notifier", None); return {} if n is None else {i: l for i, l in n.lines.items() if l["person"] == person and l["business"] is None}
    def _messages(s, person): return sorted(({"id": i, "what": l["kind"], "at": l["at"], "stays": l["area"] in ("security", "safety") and not l["read"]} for i, l in s._own(person).items()), key=lambda x: -x["at"])
    def _drop_message(s, person, i):
        l = s._own(person).get(i)
        if l is None or (l["area"] in ("security", "safety") and not l["read"]): return False
        del s.a.p.notifier.lines[i]; return True

    # ---- the page
    def kept(s, person, now=None):
        """Every kind, whether or not there is anything in it: how many, how long, why it stays, and the lines the person may delete."""
        out = []
        for k in D.REG["kinds"]:
            i = k["id"]; lines = s.joined[i][0](person) if i in s.joined else []
            count = {"sign_ins": lambda: s.db.execute("select count(*) from acct_sessions where person=?", (person,)).fetchone()[0]}.get(i, lambda: len(lines))()
            if i == "checks" and hasattr(s.a.p, "check_cases"): count = len(s.a.p.check_cases.mine(person, now))
            if i == "votes" and hasattr(s.a.p, "vote_voter"): count = len(s.a.p.vote_voter.mine(person, now))
            out.append({"kind": i, "place": k["place"], "count": None if k["place"] == "device" or i == "orders" else count, "delete": k["delete"], "page": k.get("page"), "days": s.days(person, i), "choices": k["days"], "why": k["why"], "lines": lines if k["delete"] == "item" else []})
        return out

    def delete(s, person, kind, ids=None, now=None, by="self"):
        """Deletes these lines, or the whole kind. Says how many went and how many had to stay (a safety message not read yet)."""
        if not D.may_delete(kind, ids is not None) or kind not in s.joined: raise PermissionError("this is kept, and the page says why")
        lines, gone = s.joined[kind]; mine = {str(x["id"]) for x in lines(person)}; want = mine if ids is None else {str(i) for i in ids} & mine
        n = sum(bool(gone(person, i)) for i in sorted(want))
        if n: s._emit(person, "HistoryDeleted", now, kind=kind, count=n, by=by)
        return {"deleted": n, "stayed": len(want) - n}

    def _sweep(s, person, kind, now):
        days = s.days(person, kind)
        if days is None or kind not in s.joined: return {"deleted": 0, "stayed": 0}
        old = [x["id"] for x in s.joined[kind][0](person) if D.due(x["at"], days, _now(now))]
        return s.delete(person, kind, old, now, "auto") if old else {"deleted": 0, "stayed": 0}

    def tick(s, person, now=None):
        """The daily clean-up: what is older than the person chose, and sign-ins that ended more than a year ago."""
        n = sum(s._sweep(person, k, now)["deleted"] for k in D.KINDS if D.KINDS[k]["delete"] == "item")
        old = s.db.execute("delete from acct_sessions where person=? and revoked is not null and revoked<=?", (person, _now(now) - D.KINDS["sign_ins"]["days"][0] * D.DAY)).rowcount; s.db.commit()
        if old: s._emit(person, "HistoryDeleted", now, kind="sign_ins", count=old, by="auto")
        return n + old

    # ---- the privacy checkup
    def _state(s, person, now):
        a, vis = s.a, None
        for _, r in getattr(a.p, "images").pics.items() if hasattr(a.p, "images") else ():
            if r["owner"] == person and r["kind"] == "avatar" and not r.get("removed"): vis = r["visibility"]
        return {"sharing": {"consents": sorted([c["scope"], c["grantee"]] for c in a.consents(person, now)), "connected": a.outside.linked(person)},
                "name": sorted({(w["use"], w["receiver"]) for w in a.legal_name_went(person)}), "picture": vis,
                "places": sorted([x["with"], x["scope"]] for x in a.safe.shares(person, now)), "memory": {"on": s.memory_on(person), "count": len(s._memory(person))},
                "kept": {k: s.days(person, k) for k in D.KINDS if D.KINDS[k]["days"]}}
    @staticmethod
    def _marks(step, v):
        """One mark for each thing a step shows, so a new one brings the step back and one that ended does not."""
        flat = {"sharing": lambda: [["consent", *x] for x in v["consents"]] + [["connected", x] for x in v["connected"]], "name": lambda: v, "picture": lambda: [v], "places": lambda: v,
                "memory": lambda: [v["on"]], "kept": lambda: sorted(v.items())}[step]()
        return sorted(hashlib.sha256(json.dumps(x).encode()).hexdigest()[:24] for x in flat)

    def checkup(s, person, now=None):
        now, state = _now(now), s._state(person, now); seen = {r[0]: r[1:] for r in s.db.execute("select step,print,at from md_looked where person=?", (person,))}
        return [{"step": x, "shows": state[x], "state": D.step_state(seen.get(x, (None, None))[1], json.loads(seen[x][0]) if x in seen else None, s._marks(x, state[x]), now), "looked_at": seen.get(x, (None, None))[1]} for x in D.STEPS]
    def looked(s, person, step, now=None):
        """This is right: the step is quiet until something in it changes, or a year has passed."""
        if step not in D.STEPS: raise KeyError(step)
        s.db.execute("insert or replace into md_looked values(?,?,?,?)", (person, step, json.dumps(s._marks(step, s._state(person, _now(now))[step])), _now(now))); s.db.commit(); s._emit(person, "PrivacyStepLooked", now, step=step)

    def gone(s, person):
        """The account closed: the vault already dropped the words; the rest goes with it."""
        for t in ("md_memory", "md_settings", "md_looked"): s.db.execute(f"delete from {t} where person=?", (person,))
        s.db.commit()
