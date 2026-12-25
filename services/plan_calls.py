"""A clinic's medicine plan by phone call, for a person with a button phone and no apps (MED-31; the menu is core/channels.py plan_*,
the numbers are catalog/health.v1.json plan_calls).

- A doctor or pharmacist writes the plan from the person's own prescriptions, with the times, after the person said yes. LynkMedix reads out
  the clinic's words and writes down the answers; it never chooses a medicine, an amount or a time.
- The person first shows they understood: they press how often a day for each medicine. Until then no reminder is made. After two wrong
  tries, a wrong birth year, "I feel ill" or two missed doses in a row, a person of the clinic is asked to call.
- One call holds everything that is due at that time. A missed dose is written down and never offered together with the next one.
- A medicine that was stopped is never read out again, and a changed plan is explained from the beginning.
- The phone number is only a vault reference, the plan is in the person's own encrypted record, and no event says who, what or why."""
import datetime
import json
import os
import zoneinfo

from core import channels as C
from core import health_cloud as H

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RULE = H.CARE["plan_calls"]


class PlanVoice:
    """A licensed voice partner: it rings the number, reads each page aloud and hands back the keys (ledger later item plan_call_voice)."""
    def ring(self, number_ref, call, lang):
        raise NotImplementedError


class SandboxPlanVoice(PlanVoice):
    """SANDBOX: no phone rings. It keeps the calls it was asked for, so that a test can answer them."""
    def __init__(self):
        self.rung = []

    def ring(self, number_ref, call, lang):
        if not str(number_ref).startswith("vault:"):
            return {"ok": False, "reason": "contact_must_be_a_vault_reference"}
        self.rung.append((number_ref, call, lang))
        return {"ok": True, "status": "sandbox"}


class PlanCalls:
    def __init__(s, health, voice=None, name=None):
        """name(place): the name the place gave itself, said at the start of each call."""
        s.h, s.db, s.voice, s.name = health, health.db, voice or SandboxPlanVoice(), name or (lambda place: "")
        s.db.executescript("""
        create table if not exists pc_plans(id text primary key, place text, p text, box blob, understood integer, tries integer, next integer, ended integer);
        create table if not exists pc_doses(plan text, line text, due integer, state text, tries integer, next integer, primary key(plan, line, due));
        create table if not exists pc_calls(id text primary key, plan text, due text, state text, ended integer);
        create table if not exists pc_back(id text primary key, plan text, why text, at integer, done text);""")

    # ---- the clinic's side
    def write(s, place, by, p, lines, number_ref, lang, shared, said_yes, now=None):
        """lines: [{"rx": the prescription's own id, "times": [minutes of the day]}]. A new plan takes the place of the old one."""
        t = s.h._t(now)
        s._staff(place, by, t, ("prescribe", "question"))
        s.h._need(place, "plan_calls")
        if said_yes is not True:
            raise PermissionError("needs_a_yes")
        if not str(number_ref).startswith("vault:"):
            raise ValueError("number")
        rx = s._medicines(place, p)
        if not lines or len(lines) > RULE["most_lines"] or len({x["rx"] for x in lines}) != len(lines) or any(x["rx"] not in rx for x in lines):
            raise ValueError("medicines")
        for x in lines:
            m = x["times"]
            if not m or len(m) > RULE["most_times"] or sorted(set(m)) != m or any(isinstance(v, bool) or not isinstance(v, int) or not 0 <= v < 1440 for v in m):
                raise ValueError("times")
            if not rx[x["rx"]]["how"]:
                raise ValueError("how")
        if shared and not s.h._born(place, p):
            raise ValueError("born")                                      # others use this phone, so the call must be able to ask who answers
        s._stop(place, p, t)
        pid = f"PC-{s.h._next('plan_call')}"
        d = {"plan": pid, "lines": [{"rx": x["rx"], "times": x["times"]} for x in lines], "lang": lang, "shared": bool(shared)}
        s.h._own(place, by, p, "call_plan", d, t)
        box = s.h._lock(s.h._owner(place, p), json.dumps({**d, "number": number_ref, "from": t}))
        s.db.execute("insert into pc_plans values(?,?,?,?,null,0,?,null)", (pid, place, p, box, t))
        s.db.commit()
        return pid

    def stop(s, place, by, p, now=None):
        """The clinic stops the calls, or the person does (by person:<their number in the record>)."""
        t = s.h._t(now)
        if by != f"person:{p}":
            s._staff(place, by, t, ("prescribe", "question"))
        if s._stop(place, p, t):
            s.h._own(place, by, p, "call_stop", {}, t)
        s.db.commit()

    def parted(s, place, p, t):
        """Two records joined by mistake became two again: the calls stop, and staff write each plan again for the right person."""
        s._stop(place, p, t)

    def to_call(s, place, by, now=None):
        """People somebody of the clinic must call now: who feels ill first, then the longest waiting."""
        s._staff(place, by, s.h._t(now), ("prescribe", "question", "signs"))
        s._answered(place)
        rows = s.db.execute("select b.id, p.p, b.why, b.at from pc_back b join pc_plans p on p.id=b.plan where p.place=? and b.done is null", (place,)).fetchall()
        return [{"id": i, "p": p, "why": w, "at": a} for i, p, w, a in sorted(rows, key=lambda r: (r[2] != "ill", r[3], r[0]))]

    def called(s, place, by, back, note, now=None):
        """A person called, and says what was done. Only that closes it."""
        t = s.h._t(now)
        s._staff(place, by, t, ("prescribe", "question", "signs"))
        r = s.db.execute("select p.p, b.why from pc_back b join pc_plans p on p.id=b.plan where b.id=? and p.place=? and b.done is null", (back, place)).fetchone()
        if not r:
            raise KeyError("unknown")
        if not str(note or "").strip():
            raise ValueError("note")
        s.db.execute("update pc_back set done=? where id=?", (by, back))
        s.h._own(place, by, r[0], "call_back_answered", {"back": back, "what": "done", "text": str(note).strip()}, t)
        s.db.commit()

    def _answered(s, place):
        """What staff finished on their own tablets (ts/src/medcalls.ts), also with no internet, closes the request here."""
        for back, p in s.db.execute("select b.id, p.p from pc_back b join pc_plans p on p.id=b.plan where p.place=? and b.done is null", (place,)).fetchall():
            for op in s.h._record(place, p):
                if op["kind"] == "call_back_answered" and op["d"].get("back") == back and op["d"].get("what") == "done":
                    s.db.execute("update pc_back set done=? where id=?", (op["by"], back))

    # ---- the clock
    def tick(s, now=None):
        """Makes the calls that are due. Run every minute; a second run in the same minute rings nobody twice."""
        t, n = s.h._t(now), 0
        for pid, place, p, understood, tries, nxt in s.db.execute("select id, place, p, understood, tries, next from pc_plans where ended is null order by rowid").fetchall():
            plan = s._plan(pid)
            if plan is None or not plan["now"]:
                s._stop(place, p, t)
                continue
            if not s.h.allows(place, "plan_calls"):
                continue
            minute = (lambda d: d.hour * 60 + d.minute)(s._local(place, t))
            if understood is None:
                if nxt is None or nxt > t or not RULE["plan_from"] <= minute < RULE["plan_to"]:
                    continue
                if tries >= RULE["plan_tries"]:
                    s.db.execute("update pc_plans set next=null where id=?", (pid,))
                    s._back(pid, "no_answer", t)
                    continue
                s.db.execute("update pc_plans set tries=tries+1, next=? where id=?", (t + 60 * RULE["window_minutes"], pid))
                n += s._ring(pid, plan, [], t)
                continue
            s._doses(pid, place, plan, understood, t)
            due = [r for r in s.db.execute("select line, due, tries from pc_doses where plan=? and state='waiting' and next<=? order by due, line", (pid, t)).fetchall()]
            due = [r for r in due if r[2] < RULE["tries"]]
            if due:
                for line, at, k in due:
                    s.db.execute("update pc_doses set tries=?, next=? where plan=? and line=? and due=?", (k + 1, t + 60 * RULE["again_minutes"], pid, line, at))
                n += s._ring(pid, plan, [[a, b] for a, b, _ in due], t)
        s.db.commit()
        return n

    def _doses(s, pid, place, plan, understood, t):
        """Writes down what became due since the plan was understood, and closes what is too late: missed, never doubled."""
        day0 = s._local(place, t).date()
        for d in (day0 - datetime.timedelta(days=1), day0):
            for x in plan["now"]:
                for m in x["times"]:
                    at = int(datetime.datetime(d.year, d.month, d.day, m // 60, m % 60, tzinfo=s._zone(place)).timestamp())
                    if understood < at <= t and (x["ends"] is None or at < x["ends"]):
                        s.db.execute("insert or ignore into pc_doses values(?,?,?,'waiting',0,?)", (pid, x["id"], at, at))
        for line, at in s.db.execute("select line, due from pc_doses where plan=? and state='waiting' order by due", (pid,)).fetchall():
            x = next((y for y in plan["now"] if y["id"] == line), None)
            later = [v for v, in s.db.execute("select due from pc_doses where plan=? and line=? and due>?", (pid, line, at))]
            if x is None:
                s.db.execute("update pc_doses set state='stopped' where plan=? and line=? and due=?", (pid, line, at))
            elif t >= at + 60 * RULE["window_minutes"] or later:
                s._said(pid, line, at, "missed", t)

    # ---- the call
    def page(s, call, words=None):
        r = s._call(call)
        lines = C.plan_page(r["state"], r["ctx"])
        return C.aloud(C.render(lines, words)) if words else lines

    def press(s, call, key, now=None):
        """One key from the person, or none. Returns whether the call is over."""
        t = s.h._t(now)
        r = s._call(call)
        if r["ended"]:
            return True
        st, ends, act = C.plan_step(r["state"], key, r["ctx"])
        for k, v in (act or {}).items():
            s._act(r, k, v, t)
        s.db.execute("update pc_calls set state=?, ended=? where id=?", (json.dumps(st), t if ends else None, call))
        s.db.commit()
        return ends

    def _act(s, r, k, v, t):
        pid = r["plan"]
        place, p = s.db.execute("select place, p from pc_plans where id=?", (pid,)).fetchone()
        if k == "understood":
            s.db.execute("update pc_plans set understood=?, next=null where id=?", (t, pid))
            s.h._own(place, "machine", p, "plan_heard", {"plan": pid, "medicines": len(r["ctx"]["plan"])}, t)
        elif k == "person":
            s.db.execute("update pc_plans set next=null where id=? and understood is null", (pid,))
            s._back(pid, v, t)
        elif k in ("taken", "not_taken"):
            s._said(pid, v, r["at"][v], "taken" if k == "taken" else "missed", t)
        elif k in ("later", "no_answer") and not r["at"]:
            s.db.execute("update pc_plans set next=? where id=? and understood is null", (t + 60 * RULE["window_minutes"], pid))

    def _said(s, pid, line, at, state, t):
        if not s.db.execute("update pc_doses set state=? where plan=? and line=? and due=? and state='waiting'", (state, pid, line, at)).rowcount:
            return                                                        # said twice counts once
        place, p = s.db.execute("select place, p from pc_plans where id=?", (pid,)).fetchone()
        s.h._own(place, "machine", p, "dose_said", {"rx": line, "due": at // 60, "taken": state == "taken"}, t)
        last = [x for x, in s.db.execute("select state from pc_doses where plan=? and line=? and state in ('taken','missed') order by due desc limit ?", (pid, line, RULE["missed_in_a_row"]))]
        if last == ["missed"] * RULE["missed_in_a_row"]:
            s._back(pid, "missed", t)

    def _back(s, pid, why, t):
        """Asks a person to call; one open request for each reason."""
        s._answered(s.db.execute("select place from pc_plans where id=?", (pid,)).fetchone()[0])
        if s.db.execute("select 1 from pc_back where plan=? and why=? and done is null", (pid, why)).fetchone():
            return
        place, p = s.db.execute("select place, p from pc_plans where id=?", (pid,)).fetchone()
        back = f"PB-{s.h._next('call_back')}"
        s.db.execute("insert into pc_back values(?,?,?,?,null)", (back, pid, why, t))
        s.h._own(place, "machine", p, "call_back", {"back": back, "why": why}, t)
        s.h._say(s.h._place(place)["merchant"], "call_back_asked", place=place, urgent=why == "ill")

    # ---- inside
    def _staff(s, place, by, t, acts):
        if not any(s.h.role_at(place, by, t) in H.CARE["can"][a] for a in acts):
            raise PermissionError("role")

    def _zone(s, place):
        c = s.h._place(place)["country"]
        with open(os.path.join(ROOT, "contract", "country-packs", f"{c}.json"), encoding="utf-8") as f:
            return zoneinfo.ZoneInfo(json.load(f)["tz"])

    def _local(s, place, t):
        return datetime.datetime.fromtimestamp(t, s._zone(place))

    def _medicines(s, place, p):
        """The person's prescriptions that still count: written, and not stopped."""
        out = {}
        for op in s.h._record(place, p):
            d = op["d"]
            if op["kind"] == "rx":
                out[op["id"]] = {"id": op["id"], "name": d["item"], "how": d.get("how"), "days": d.get("days")}
            elif op["kind"] == "rx_answer" and d.get("go") is not True:
                out.pop(d.get("rx"), None)
        return out

    def _plan(s, pid):
        place, p, box = s.db.execute("select place, p, box from pc_plans where id=?", (pid,)).fetchone()
        text = s.h._open(s.h._owner(place, p), box)
        if text is None:
            return None                                                   # the record was erased
        d, rx = json.loads(text), s._medicines(place, p)
        d["now"] = [{**rx[x["rx"]], "times": x["times"], "ends": d["from"] + 86_400 * rx[x["rx"]]["days"] if rx[x["rx"]]["days"] else None} for x in d["lines"] if x["rx"] in rx]
        d["born"] = str(s.h._born(place, p) or "")[:4]
        d["place"], d["p"] = place, p
        return d

    def _stop(s, place, p, t):
        n = s.db.execute("update pc_plans set ended=? where place=? and p=? and ended is null", (t, place, p)).rowcount
        s.db.execute("update pc_calls set ended=? where ended is null and plan in (select id from pc_plans where place=? and p=?)", (t, place, p))
        return n

    def _ring(s, pid, plan, due, t):
        call = f"CL-{s.h._next('call')}"
        s.db.execute("insert into pc_calls values(?,?,?,?,null)", (call, pid, json.dumps(due), json.dumps(C.plan_start("dose" if due else "plan"))))
        return int(bool(s.voice.ring(plan["number"], call, plan["lang"]).get("ok")))

    def _call(s, call):
        r = s.db.execute("select plan, due, state, ended from pc_calls where id=?", (call,)).fetchone()
        if not r:
            raise KeyError("unknown")
        d, due = s._plan(r[0]), json.loads(r[1])
        lines = [{"id": x["id"], "name": x["name"], "how": x["how"], "times": [f"{m // 60}:{m % 60:02d}" for m in x["times"]]} for x in (d["now"] if d else [])]
        tries = [s.db.execute("select tries from pc_doses where plan=? and line=? and due=?", (r[0], a, b)).fetchone()[0] for a, b in due]
        here = [a for a, _ in due if any(x["id"] == a for x in lines)]
        # a medicine stopped while the phone was ringing is not read out: the call says goodbye
        ended = r[3] or (0 if lines and (here or not due) else 1)
        ctx = {"place": s.name(d["place"]) if d else "", "asks_year": bool(d and d["shared"] and d["born"]), "year": lambda x: bool(d) and x == d["born"], "plan": lines,
               "due": [a for a, _ in due], "can_wait": all(k < RULE["tries"] for k in tries), "minutes": RULE["again_minutes"]}
        return {"plan": r[0], "ctx": ctx, "state": json.loads(r[2]) if not ended or r[3] else {"screen": "bye"}, "ended": ended, "at": dict(due)}
