"""LynkSentry's "are you safe?" in the cloud (LOCATION UPDATE, master blueprint section 91, build section 7B; rules in
catalog/protection.v1.json safe_check; the control room's side is ts/src/sentryplans.ts).

- Everyone in a place is asked at once through the message register (kind safe_check), and asked again until they answer, a few
  times only. LynkAttend can say who is inside; otherwise the business names the people. No position is read, kept or sent.
- Only the person answers for themself; someone at the desk who spoke to them may write it down under their own name.
- Needing help tells the desk at once. No answer is always shown as no answer, never as safe.
- Free on every plan. The names and answers are deleted 30 days after the check ends; the numbers stay."""
import json
import os
import time
import uuid

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "protection.v1.json"), encoding="utf-8") as _f:
    SAFE = json.load(_f)["safe_check"]


class SafeChecks:
    def __init__(s, p, now=time.time):
        s.p, s.db, s.now = p, p.c.store.db, now
        s.db.executescript("""
        create table if not exists safe_checks(id text primary key, merchant text, place text, by_who text, opened integer, ended integer, desk text, kept text, stopped integer default 0);
        create table if not exists safe_people(check_id text, person text, nid text, answer text, t integer, by_who text, primary key(check_id, person));""")

    def _now(s, now):
        return int(s.now() if now is None else now)

    def _check(s, m, cid):
        r = s.db.execute("select place, by_who, opened, ended, desk, kept, stopped from safe_checks where id=? and merchant=?", (cid, m)).fetchone()
        if not r:
            raise KeyError("no such check in this business")
        c = dict(zip(("place", "by", "opened", "ended", "desk", "kept", "stopped"), r))
        c["desk"], c["kept"] = json.loads(c["desk"]), json.loads(c["kept"]) if c["kept"] else None
        return c

    def people_inside(s, m, place):
        """Who LynkAttend has checked in at this place now: names only, never where in it they are."""
        return [x["member_id"] for x in s.p.attendance.inside(m, place)["staff"]]

    def ask(s, m, place, people, by, role, desk, langs=None, country=None, now=None):
        """`desk`: who is told when someone needs help (at least one person)."""
        if role not in SAFE["ask"]:
            raise PermissionError("the owner, a manager or an operator asks")
        people, desk, n = list(dict.fromkeys(people)), list(dict.fromkeys(desk)), s._now(now)
        if not str(place).strip() or not people or not desk:
            raise ValueError("a place, the people in it, and who is told")
        if s.db.execute("select 1 from safe_checks where merchant=? and place=? and ended is null", (m, place)).fetchone():
            raise ValueError("this place is being asked already")
        cid = uuid.uuid4().hex
        s.db.execute("insert into safe_checks(id, merchant, place, by_who, opened, desk) values(?,?,?,?,?,?)", (cid, m, place, by, n, json.dumps(desk)))
        for who in people:
            r = s.p.notifier.notify("safe_check", who, cid, n, record=cid, business=m, country=country, lang=(langs or {}).get(who, "en"))
            s.db.execute("insert into safe_people(check_id, person, nid) values(?,?,?)", (cid, who, r.get("nid")))
        s.db.commit()
        return cid

    def _quiet(s, nid):
        line = s.p.notifier.lines.get(nid)
        if line:                                              # only this person's own line: a colleague's stays open
            line.update(acked=True, read=True, seen=True)

    def _put(s, m, cid, who, answer, by, n):
        c = s._check(m, cid)
        r = s.db.execute("select nid, answer from safe_people where check_id=? and person=?", (cid, who)).fetchone()
        if not r or c["kept"]:
            raise KeyError("this person was not asked")
        if answer not in SAFE["answers"]:
            raise ValueError("safe or need_help")
        if r[1] == answer:
            return False
        s.db.execute("update safe_people set answer=?, t=?, by_who=? where check_id=? and person=?", (answer, n, by, cid, who))
        s.db.commit()
        s._quiet(r[0])
        if answer == "need_help":
            for d in c["desk"]:
                s.p.notifier.notify("protection_alert", d, f"{cid}:{who}:{n}", n, record=f"{cid}:{who}", business=m)
        return True

    def answer(s, m, cid, who, answer, now=None):
        """`who` is the person signed in: nobody answers for someone else here. A later answer replaces an earlier one, also
        after the check has ended, because someone may need help then too."""
        return s._put(m, cid, who, answer, who, s._now(now))

    def spoke(s, m, cid, who, answer, by, role, now=None):
        if role not in SAFE["ask"]:
            raise PermissionError("someone at the desk writes this down")
        return s._put(m, cid, who, answer, by, s._now(now))

    def count(s, m, cid):
        c = s._check(m, cid)
        if c["kept"]:
            return c["kept"]
        a = [r[0] for r in s.db.execute("select answer from safe_people where check_id=?", (cid,))]
        return {"asked": len(a), "safe": a.count("safe"), "need_help": a.count("need_help"), "no_answer": a.count(None)}

    def silent(s, m, cid):
        s._check(m, cid)
        return [r[0] for r in s.db.execute("select person from safe_people where check_id=? and answer is null order by rowid", (cid,))]

    def for_person(s, who):
        """What this person's own phone shows: the open checks they were asked in, and their answer so far."""
        rows = s.db.execute("select c.id, c.merchant, c.place, p.answer from safe_people p join safe_checks c on c.id=p.check_id where p.person=? and c.ended is null order by c.opened", (who,))
        return [dict(zip(("id", "merchant", "place", "answer"), r)) for r in rows]

    def end(s, m, cid, role, now=None):
        c = s._check(m, cid)
        if role not in SAFE["ask"] or (s.silent(m, cid) and role == "operator"):
            raise PermissionError("while someone has not answered, only the owner or a manager ends the check")
        if c["ended"] is not None:
            return False
        for (nid,) in s.db.execute("select nid from safe_people where check_id=?", (cid,)).fetchall():
            s._quiet(nid)
        s.db.execute("update safe_checks set ended=? where id=?", (s._now(now), cid))
        s.db.commit()
        return True

    def tick(s, now=None):
        """The message engine asks again every five minutes; after the last round it stops asking and the desk is told who is silent."""
        n, out = s._now(now), []
        for cid, m in s.db.execute("select id, merchant from safe_checks where ended is null and stopped=0 and opened<=?", (n - SAFE["ask_again_s"] * SAFE["rounds_max"],)).fetchall():
            c, left = s._check(m, cid), s.silent(m, cid)
            for (nid,) in s.db.execute("select nid from safe_people where check_id=? and answer is null", (cid,)).fetchall():
                s._quiet(nid)
            s.db.execute("update safe_checks set stopped=1 where id=?", (cid,))
            if left:
                for d in c["desk"]:
                    s.p.notifier.notify("protection_alert", d, f"{cid}:silent", n, record=cid, business=m)
                out.append((cid, left))
        for cid, m in s.db.execute("select id, merchant from safe_checks where kept is null and ended<=?", (n - SAFE["keep_days"] * 86400,)).fetchall():
            s.db.execute("update safe_checks set kept=? where id=?", (json.dumps(s.count(m, cid)), cid))
            s.db.execute("delete from safe_people where check_id=?", (cid,))
        s.db.commit()
        return out
