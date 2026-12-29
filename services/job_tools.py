"""LynkJobs' hiring team's tools in the cloud (build section 8B), on core/jobtools.py: notes that name a colleague, labels, ready messages, the questions
of an interview, jobs from an old one, finding and sorting, kept searches, friends of the staff, people who came by themselves and people kept for later.

- What the team writes about somebody is kept encrypted, goes when that person's details go, and is part of what the business shows the person when they
  ask for their data (about()). It is never in an event, a message or an answer to anybody outside the team.
- Messages say only that something waits: never a note, a name or who it is about."""
import json

from core import jobs as J
from core import jobtools as T
from core import secretbox
from services.jobs import _now

STEPS = {"note", "unnote", "label", "ready", "unready", "questions", "template", "untemplate", "keep_search", "end_search", "friend_link", "by_hand", "ask_kept"}
READS = {"notes_of", "labels_of", "asks_for", "start_from", "jobs_of", "people_of", "fresher", "sent_by", "tell_them"}
OWN = {"ready", "unready", "template", "untemplate", "keep_search", "start_from", "jobs_of", "people_of"}                         # these name the business right after who asks


class Looker:
    """Looking for people goes through services/job_links.py, so a business sees the same numbers there and here."""
    def __init__(s, links, t): s.l, s.t = links, t
    def people(s, by, org, want): return s.l.people(org, by, want, now=s.t)


class JobTools:
    def __init__(s, platform):
        s.p, s.jobs, s.db = platform, platform.jobs, platform.c.store.db
        s.db.execute("create table if not exists jobs_tools(m text primary key, box blob not null)")
        platform.flow.on_tick.append(lambda kind, subjects, now: s.daily(now) if kind == "daily" else [])

    def _open(s, m, t, told):
        e = s.jobs._engine(m, t); w = T.Hire(e, Looker(s.p.job_links, t), told=lambda *a: told.append(a)) if e else None
        r = s.db.execute("select box from jobs_tools where m=?", (m,)).fetchone()
        if w and r: w.load(json.loads(secretbox.unseal(r[0])))
        return w
    def _keep(s, m, w):
        s.db.execute("insert or replace into jobs_tools values(?,?)", (m, secretbox.seal(json.dumps(w.save(), ensure_ascii=False)))); s.db.commit()
    def _tell(s, m, told, t):
        for to, what, about in told:
            kind = {"note": "job_team_note", "people_new": "job_people_new", "kept_job": "job_kept"}.get(what)
            if kind: s.p.notifier.notify(kind, to, f"{kind}|{m}|{about}|{int(t)}", t, business=m, record=f"{m}/{about}")

    def act(s, m, by, step, *a, now=None):
        """A step of somebody of the business; core/jobtools.py decides who may."""
        if step not in STEPS: raise ValueError(f"{step} is not one of the team's tools")
        t, told = _now(now), []; w = s._open(m, t, told)
        if not w: return J.no("not_allowed")
        r = getattr(w, step)(by, *((m,) if step in OWN else ()), *a)
        if r["ok"]:
            s._keep(m, w)
            if step == "by_hand": s.jobs._keep(m, w.H); s.p.flow.user_action(m, "application_sent", {"application": r["id"], "job": a[0]}, now=t)
            s._tell(m, told, t)
        return r
    def read(s, m, by, what, *a, now=None):
        if what not in READS: raise ValueError(f"{what} is not something the team reads here")
        t = _now(now); w = s._open(m, t, [])
        if not w or not w.H.may(by, m, J.JOBS["roles"]): return None
        if what in ("labels_of", "sent_by", "tell_them"): return w.labels_of(m) if what == "labels_of" else getattr(w, what)(*a) if w._sees(by, a[0]) else None
        r = getattr(w, what)(by, *((m,) if what in OWN else ()), *a)
        return [w.H.view(by, x["id"]) for x in r] if what == "people_of" else r                                  # never the person's account
    def open_search(s, m, by, i, now=None):
        t = _now(now); w = s._open(m, t, []); r = w.open_search(by, i) if w else None
        if r is not None: s._keep(m, w)
        return r

    def came_through(s, m, code, app, now=None):
        """The application page's alone: somebody applied through a colleague's link. The colleague never marks them."""
        t = _now(now); w = s._open(m, t, []); r = w.friend_came(code, app) if w else J.no("gone")
        if r["ok"]: s._keep(m, w); s.jobs._keep(m, w.H)
        return r

    def about(s, person, now=None):
        """For the person's own copy of their data: what each team wrote about them, without who wrote it."""
        t, out = _now(now), []
        for (m,) in s.db.execute("select m from jobs_tools").fetchall():
            w = s._open(m, t, []); mine = {a["id"] for a in w.H.apps if a["person"] == person} if w else set()
            x = {"notes": [n["words"] for n in w.notes if n["app"] in mine], "labels": [y["text"] for y in w.labels if y["app"] in mine]} if mine else {}
            if any(x.values()): out.append({"business": w.H.org(m)["name"], **x})
        return out

    def daily(s, now=None):
        t = _now(now)
        for (m,) in s.db.execute("select m from jobs_tools").fetchall():
            told = []; w = s._open(m, t, told)
            if w: w.daily(); s._keep(m, w); s._tell(m, told, t)
        return []
