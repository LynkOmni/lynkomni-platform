"""LynkRian Crux's line of jobs on a business's own computer (improvements 24 and 25; claude/lynkomni-assist-own-ai.md section 20): questions wait in
line, run in the hours the owner chose (for example while the shop is closed) or at once when the person asks for that, and go on from the
last finished step after a power cut. Several accepted computers of one business share the line: a computer holds a job only while it keeps
working on it, so one switched off loses nothing. Each person sees only their own questions and answers. The line lives in the encrypted
device database (core/devicedb.py); nothing leaves the business."""
import functools, json, threading, uuid

from core import rian as R

HOLD_S = 1800            # a computer that has saved no step for this long has lost its hold


def _alone(f):
    """One thing at a time on the line's database: the computer works through the line while its devices ask for theirs."""
    @functools.wraps(f)
    def g(self, *a, **k):
        with self.lock:
            return f(self, *a, **k)
    return g


def minutes(text):
    h, m = text.split(":")
    v = int(h) * 60 + int(m)
    if not (0 <= int(h) < 24 and 0 <= int(m) < 60):
        raise ValueError("a time of day such as 19:30")
    return v


def open_now(hours, minute):
    """Whether a minute of the day lies in the owner's hours ("19:00", "07:00"), also across midnight. No hours: always; the same time twice: all day."""
    if hours is None:
        return True
    a, b = minutes(hours[0]), minutes(hours[1])
    return a == b or (a <= minute < b if a < b else minute >= a or minute < b)


class Line:
    def __init__(self, db):
        self.db, self.lock = db, threading.RLock()                            # services/rian_host.py gives its own lock, as both use one database
        db.execute("create table if not exists rian_line(id text primary key, person text not null, added integer not null, urgent integer not null, state text not null, holder text, held integer, job text not null)")
        db.execute("create table if not exists rian_set(k text primary key, v text not null)")
        db.commit()

    # ---- the owner ----
    def set_hours(self, role, start=None, end=None):
        if role != "owner":
            raise PermissionError("the owner sets the hours")
        if start is not None:
            minutes(start), minutes(end)
        self._put("hours", None if start is None else [start, end])

    def hours(self):
        return self._get("hours")

    @_alone
    def accept(self, role, computer):
        if role != "owner":
            raise PermissionError("the owner accepts a computer")
        self._put("computers", sorted(set(self._get("computers", [])) | {computer}))

    @_alone
    def remove(self, role, computer):
        if role != "owner":
            raise PermissionError("the owner removes a computer")
        self._put("computers", [c for c in self._get("computers", []) if c != computer])
        self.db.execute("update rian_line set holder=null, held=null where holder=?", (computer,))
        self.db.commit()

    @_alone
    def _get(self, k, default=None):
        r = self.db.execute("select v from rian_set where k=?", (k,)).fetchone()
        return json.loads(r[0]) if r else default

    @_alone
    def _put(self, k, v):
        self.db.execute("insert or replace into rian_set values(?,?)", (k, json.dumps(v)))
        self.db.commit()

    # ---- the person ----
    @_alone
    def add(self, person, question, docs, now, urgent=False, **more):
        """Puts a question in line: {"ok", "id"} or {"ok": False, "why"}. urgent: run it now, not in the owner's hours."""
        job = R.start(question, docs, "business_computer", **more)
        if not job["ok"]:
            return job
        i = uuid.uuid4().hex
        self.db.execute("insert into rian_line values(?,?,?,?,?,?,?,?)", (i, person, now, int(urgent), "waiting", None, None, json.dumps(job)))
        self.db.commit()
        return {"ok": True, "id": i}

    @_alone
    def mine(self, person):
        """The person's own questions, oldest first, with the place in line of those still waiting."""
        order = [r[0] for r in self.db.execute("select id from rian_line where state='waiting' order by urgent desc, added, rowid")]
        return [{"id": i, "state": s, "place": order.index(i) + 1 if s == "waiting" else None, "question": json.loads(j)["question"], "answer": R.answer(json.loads(j)) if s in ("done", "stopped") else None}
                for i, s, j in self.db.execute("select id, state, job from rian_line where person=? order by added, rowid", (person,))]

    @_alone
    def stop(self, person, i):
        with self.db:
            r = self.db.execute("select job from rian_line where id=? and person=? and state='waiting'", (i, person)).fetchone()
            if r is None:
                return False
            self.db.execute("update rian_line set state='stopped', holder=null, held=null, job=? where id=?", (json.dumps(R.stop(json.loads(r[0]))), i))
        return True

    @_alone
    def forget(self, person, i):
        """Deletes the person's own question, its documents and its answer."""
        n = self.db.execute("delete from rian_line where id=? and person=?", (i, person)).rowcount
        self.db.commit()
        return n == 1

    # ---- a computer ----
    @_alone
    def take(self, computer, now, minute):
        """The next job for an accepted computer, or None: its own unfinished one first, then the urgent, then the oldest."""
        if computer not in self._get("computers", []):
            raise PermissionError("this computer is not accepted")
        opened = open_now(self._get("hours"), minute)
        self.db.execute("begin immediate")                                   # two computers never take the same job
        try:
            r = self.db.execute("""select id, job from rian_line where state='waiting' and (urgent=1 or ?) and (holder is null or holder=? or held<=?)
                                   order by (holder=?) desc, urgent desc, added, rowid limit 1""", (opened, computer, now - HOLD_S, computer)).fetchone()
            if r:
                self.db.execute("update rian_line set holder=?, held=? where id=?", (computer, now, r[0]))
            self.db.commit()
        except BaseException:
            self.db.rollback()
            raise
        return (r[0], json.loads(r[1])) if r else None

    @_alone
    def waiting(self, minute):
        """Whether a question may run at this minute."""
        return self.db.execute("select 1 from rian_line where state='waiting' and (urgent=1 or ?) limit 1", (open_now(self._get("hours"), minute),)).fetchone() is not None

    @_alone
    def save(self, computer, i, job, now):
        """Keeps a finished step. False when the job was stopped, deleted or taken over: the computer then leaves it."""
        done = job["state"] == "done"
        n = self.db.execute("update rian_line set job=?, held=?, state=?, holder=? where id=? and holder=? and state='waiting'",
                            (json.dumps(job), None if done else now, "done" if done else "waiting", None if done else computer, i, computer)).rowcount
        self.db.commit()
        return n == 1

    @_alone
    def may_go_on(self, i, minute):
        """Whether a job may keep running at this minute: in the owner's hours, or when the person asked for it now."""
        r = self.db.execute("select urgent from rian_line where id=?", (i,)).fetchone()
        return bool(r and r[0]) or open_now(self._get("hours"), minute)

    @_alone
    def let_go(self, computer, i):
        """The computer gives an unfinished job back at once, so another need not wait for its hold to end."""
        self.db.execute("update rian_line set holder=null, held=null where id=? and holder=? and state='waiting'", (i, computer))
        self.db.commit()

    @_alone
    def same_question(self, i, job):
        """What another computer sends back is still this very question about these very documents."""
        r = self.db.execute("select job from rian_line where id=?", (i,)).fetchone()
        old = json.loads(r[0]) if r else {}
        return bool(old) and isinstance(job, dict) and job.get("state") in ("reading", "working", "done") and all(job.get(k) == old[k] for k in ("question", "passages", "left_out", "decimal", "place"))

    def work(self, computer, model, clock, minute):
        """Works through the line until nothing may run now. clock() gives seconds, minute() the minute of the day. Returns how many jobs it finished."""
        finished = 0
        while (got := self.take(computer, clock(), minute())) is not None:
            i, job = got
            while job["state"] != "done":
                if not self.may_go_on(i, minute()):
                    return finished                                          # the shop opens: the rest waits for tonight
                R.take(job, model(R.ask_model(job)))
                if not self.save(computer, i, job, clock()):
                    break
            finished += job["state"] == "done"
        return finished
