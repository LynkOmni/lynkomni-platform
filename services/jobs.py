"""LynkJobs in the cloud (build section 8B; blueprint 69.8), on the rules of core/jobs.py.

- Each business has its own records, kept encrypted (core/secretbox.py): they hold people's names, letters and answers. What anybody may
  read of an open job is kept beside them, made only by Jobs.page.
- A person's list of applications is found by their account and never by the business; a business never learns the account.
- Events and messages carry only the numbers of a job and an application and the step, never a name, a letter or an answer.
- A named person decides every step. The owner and the managers come from the business's own roles; recruiters and interviewers are given
  that part here, and it never opens anything outside LynkJobs.
- Whether a business is checked, and whether a first job may open, is written only by LynkOmni's side (business_checked, looked)."""
import json
import time

from core import jobs as J
from core import secretbox
from core.secrethash import lookup_digest

PARTS = ("recruiter", "interviewer")
BY_BUSINESS = {"write", "change", "open", "pause", "close", "move", "not_chosen", "second_look", "meet", "mark", "tie", "offer", "approve_offer", "keep_offer"}
BY_PERSON = {"withdraw", "ask_second", "keep_me", "pick", "ask_times", "ask_offer", "answer_offer"}


class JobsCloud:
    def __init__(s, platform):
        s.p, s.db, s.hired = platform, platform.c.store.db, []
        s.db.executescript("""create table if not exists jobs_business(m text primary key, box blob not null);
            create table if not exists jobs_open(ref text primary key, m text not null, day text not null, page text not null);
            create table if not exists jobs_mine(person text not null, m text not null, app text not null, primary key(person, m, app));
            create table if not exists jobs_team(m text not null, person text not null, part text not null, primary key(m, person));""")
        platform.flow.on_tick.append(lambda kind, subjects, now: s.tidy(now) if kind == "daily" else [])

    # ---- keeping
    def _team(s, m):
        base = [(k.split("|", 1)[1], r["role"]) for k, r in s.p.shared.roles.items() if k.startswith(f"{m}|") and r["role"] in ("owner", "manager")]
        have = {p for p, _ in base}
        more = [(p, part) for p, part in s.db.execute("select person, part from jobs_team where m=? order by person", (m,)) if p not in have and s.p.shared.held(m, p)]
        return [{"id": p, "name": "", "role": r, "org": m} for p, r in sorted(base) + more]

    def _engine(s, m, now, told=None):
        r = s.db.execute("select box from jobs_business where m=?", (m,)).fetchone()
        if not r: return None
        e = J.Jobs([], lambda: now, plan=lambda org: {"openJobs": s.p.billing.entitlement(m, "lynkjobs").get("open_jobs")}, told=(lambda *a: told.append(a)) if told is not None else lambda *a: None,
                   hired=lambda o, a, j: s.hired.append({"merchant": m, "offer": o["id"], "application": a["id"], "job": j["id"]}))
        e.load(json.loads(secretbox.unseal(r[0]))); e.staff = s._team(m)                # who may do what is read fresh each time, never from the saved copy
        return e

    def _keep(s, m, e):
        s.db.execute("insert or replace into jobs_business values(?,?)", (m, secretbox.seal(json.dumps(e.save(), ensure_ascii=False))))
        s.db.execute("delete from jobs_open where m=?", (m,))
        for j in e.jobs:
            x = e.page(j["id"])
            if x["state"] == "open": s.db.execute("insert into jobs_open values(?,?,?,?)", (f"{m}/{j['id']}", m, j["opened"], json.dumps(x["job"], ensure_ascii=False)))
        s.db.commit()

    # ---- the business
    def start(s, m, by, name, country, agency=False, answer_days=None, now=None):
        if s.p.shared.role(m, by) != "owner": raise PermissionError("only the owner starts LynkJobs for the business")
        if s.db.execute("select 1 from jobs_business where m=?", (m,)).fetchone(): return J.no("twice")
        e = J.Jobs(s._team(m), lambda: _now(now)); r = e.add_org({"id": m, "name": name, "country": country, "agency": agency, "answerDays": answer_days})
        if r["ok"]: s._keep(m, e)
        return r

    def set_part(s, m, by, person, part):
        """Gives somebody of the team the recruiter's or the interviewer's part, or takes it away (None). Nobody gives one to themselves."""
        if s.p.shared.role(m, by) not in ("owner", "manager") or by == person: raise PermissionError("an owner or a manager gives parts, never to themselves")
        if part is not None and part not in PARTS: raise ValueError("the part is recruiter or interviewer")
        if part is not None and not s.p.shared.held(m, person): raise PermissionError("only somebody of the business")
        s.db.execute("delete from jobs_team where m=? and person=?", (m, person))
        if part: s.db.execute("insert into jobs_team values(?,?,?)", (m, person, part))
        s.db.commit()

    def business_checked(s, m, ok, licences=(), now=None):
        """The cloud's alone: LynkCheck's answer, or that of the person at LynkOmni who checked the business."""
        e = s._engine(m, _now(now)); e.set_checked(m, ok, licences); s._keep(m, e)

    def looked(s, m, job, staff, ok, now=None):
        """The cloud's alone: a person at LynkOmni read the first job of a business that is not checked yet."""
        e = s._engine(m, _now(now)); r = e.looked(job, staff, ok); s._keep(m, e); return r

    def removed(s, m, job, staff, now=None):
        """The cloud's alone: LynkSafety took a job away; everybody who applied is told it ended."""
        return s._do(m, "remove", (job, staff), now)

    def act(s, m, by, step, *args, now=None):
        """A step of somebody of the business; who may do it is decided by core/jobs.py."""
        if step not in BY_BUSINESS: raise ValueError(f"{step} is not a step of the business")
        if step == "write":                                                              # a business only ever writes its own jobs
            args = (m, *args)
        return s._do(m, step, (by, *args), now)

    def look(s, m, by, app, now=None):
        """An application as the team may see it, with what is missing and what is worth a look; opening it the first time says it was seen."""
        t = _now(now); e = s._engine(m, t); x = e and e.view(by, app)
        if not x: return None
        if x["stage"] == "sent" and not x["end"] and e.may(by, m, J.APPLY["decide"]):
            s._do(m, "move", (by, app, "seen"), t); e = s._engine(m, t); x = e.view(by, app)
        return {**x, "misses": e.misses(app), "signs": e.signs(app), "score": e.score(app)}

    def cv(s, m, by, app, now=None):
        """The CV file somebody sent, for who may read this application; with blind hiring only once its name shows."""
        e = s._engine(m, _now(now)); x = e and e.view(by, app); f = x and x["gave"].get("file")
        return {"name": f["name"], **s.p.files.open(m, f["ref"], by)} if f else None

    def applications(s, m, by, job, now=None):
        e = s._engine(m, _now(now)); return [x for a in e.apps if a["job"] == job and (x := e.view(by, a["id"]))] if e else []

    def figures(s, m, by, job=None, now=None):
        e = s._engine(m, _now(now)); return e and e.figures(by, m, job)

    def team(s, m, *roles): return [p["id"] for p in s._team(m) if p["role"] in roles]

    # ---- anybody
    def page(s, ref, now=None):
        m, _, job = ref.partition("/"); e = s._engine(m, _now(now)); return e.page(job) if e else {"state": "none"}

    def open_jobs(s, words="", country=None, remote=False, limit=50, now=None):
        """Open jobs, the newest first, without an account. A job past its last day is not shown, even before the day's tidying."""
        out, want, today = [], J.key(words), J.Jobs([], lambda: _now(now)).today()
        for ref, page in s.db.execute("select ref, page from jobs_open order by day desc, ref"):
            j = json.loads(page)
            if j["last"] < today or (want and want not in J.key(" ".join([j["title"], j["words"], j["town"], *j["must"], *j["nice"]]))) or (country and j["country"] != country) or (remote and j["where"] != "remote"): continue
            out.append({"ref": ref, **j})
            if len(out) == limit: break
        return out

    # ---- the person
    def apply(s, person, ref, gave, answers, now=None, way="web", read_abroad=None, cv=None):
        """cv: (name, bytes) of a file the person sends with it. LynkFiles looks at it before anything is kept, and only its number stays here."""
        t = _now(now); m, _, job = ref.partition("/"); e = s._engine(m, t); gave = {k: v for k, v in gave.items() if k != "file"}
        if not e: return J.no("closed")
        if cv:
            try: s.p.files._check_bytes(m, cv[1])
            except (ValueError, PermissionError): return J.no("file")
            gave["file"] = {"name": cv[0], "size": len(cv[1]), "ref": "new"}
        r = e.apply(person, job, gave, answers, way=way, staff_of=m if s.p.shared.held(m, person or "") else None, read_abroad=read_abroad)
        if r["ok"]:
            if cv: e.app(r["id"])["gave"]["file"]["ref"] = s.p.files.store(m, "applicant", "other", r["id"], "other", cv[1])     # never the account, only that somebody applied
            s._keep(m, e); s.db.execute("insert into jobs_mine values(?,?,?)", (_who(person), m, r["id"])); s.db.commit()
            s.p.flow.user_action(m, "application_sent", {"application": r["id"], "job": job}, now=t)
        return r

    def mine(s, person, now=None):
        """The person's own applications: every step, its day and its reason, and never who in the business took it."""
        out = []
        for m, app in s.db.execute("select m, app from jobs_mine where person=? order by rowid", (_who(person),)).fetchall():
            e = s._engine(m, _now(now)); a = e.app(app); j = e.job(a["job"])
            out.append({"ref": f"{m}/{app}", "job": f"{m}/{j['id']}", "title": j["title"], "business": e.org(m)["name"], "stage": a["stage"], "end": a["end"], "reason": a["reason"], "words": a["words"], "due": a["due"], "kept_until": a["pool"],
                        "steps": [{k: l[k] for k in ("at", "stage", "reason", "words") if k in l} for l in a["log"]], "gave": a["gave"], "answers": a["answers"], "second": a["second"] and {"day": a["second"]["day"], "kept": a["second"]["kept"]},
                        "interviews": [{"id": x["id"], "picked": x["times"][x["picked"]] if x["picked"] is not None else None, "times": e.times(person, x["id"]), "asked": x.get("asked"), "how": x.get("how"), "place": x.get("place")} for x in e.meets if x["app"] == app and not x["off"]],
                        "offers": [{k: o[k] for k in ("id", "amount", "start", "until", "state", "asked") if k in o} for o in e.offers if o["app"] == app and o["ok"]]})
        return out

    def mine_do(s, person, ref, step, *args, now=None):
        """A step only the person takes; ref is the application, the interview or the offer: business/number."""
        if step not in BY_PERSON: raise ValueError(f"{step} is not a step of the person")
        m, _, i = ref.partition("/"); return s._do(m, step, (person, i, *args), now)

    def person_of(s, m, app, now=None):
        """For the message about an application, inside the cloud only."""
        e = s._engine(m, _now(now)); a = e and e.app(app); return a and a["person"]

    # ---- a basic phone (core/channels.py jobs_page and jobs_step): what the menu shows, and what the person chose there
    def phone(s, person, name, say, money, day, now=None, country=None):
        """(ctx for the menu without its pin_ok, refs for phone_did). say(key, **values), money(minor, currency) and day(date or seconds) write in the
        person's own words. A job that asks for written answers or is in another country cannot be answered with number keys: the menu says where."""
        t = _now(now); mine = s.mine(person, t); sent = {x["job"] for x in mine if x["end"] != "withdrawn"}; jobs = s.open_jobs(country=country, limit=20, now=t); at = {}
        def pay(p): return say("ch_j_x_none") if p["per"] == "none" else say(f"ch_j_x_{p['per']}", pay=money(p["min"], p["currency"]) if p["min"] == p["max"] else f"{money(p['min'], p['currency'])} – {money(p['max'], p['currency'])}")
        def asks(j):
            m, _, i = j["ref"].partition("/"); e = at.setdefault(m, s._engine(m, t)); return e.job(i)["asks"]
        out = [{"what": j["title"], "org": j["org"], "pay": pay(j["pay"]), "place": j["town"] or say("ch_j_x_home"), "last": day(j["last"]), "asks": [{k: q[k] for k in ("kind", "text", "choices") if k in q} for q in asks(j)], "web": bool(j["abroad"]) or any(q["kind"] == "text" for q in asks(j)), "sent": j["ref"] in sent} for j in jobs]
        rows = []
        for x in mine:
            meet = next((y for y in x["interviews"] if y["picked"] is None and y["times"]), None); o = next((y for y in x["offers"] if y["state"] == "approved"), None); step = x["end"] or x["stage"]
            rows.append({"what": x["title"], "step": say(f"ch_j_x_{step}"), "note": say("ch_j_x_by", day=day(x["due"])) if not x["end"] and x["stage"] in ("sent", "seen") else "", "times": [day(y["from"]) for y in meet["times"]] if meet else [], "offer": f"{money(o['amount'], pay_of(s, x, t)['currency'])}, {day(o['start'])}" if o else ""})
            m = x["ref"].partition("/")[0]; x["_do"] = {"meet": meet and f"{m}/{meet['id']}", "slots": [y["i"] for y in meet["times"]] if meet else [], "offer": o and f"{m}/{o['id']}"}
        return {"name": name, "jobs": out, "mine": rows}, {"jobs": [j["ref"] for j in jobs], "asks": [[q["id"] for q in asks(j)] for j in jobs], "mine": [x["_do"] for x in mine]}

    def phone_did(s, person, name, refs, did, now=None):
        if "apply" in did:
            i, said = did["apply"]; return s.apply(person, refs["jobs"][i], {"name": name, "skills": [], "proved": [], "langs": [], "note": ""}, dict(zip(refs["asks"][i], said)), now=now, way="phone")
        if "pick" in did:
            i, k = did["pick"]; r = refs["mine"][i]; return s.mine_do(person, r["meet"], "pick", r["slots"][k], now=now) if r["meet"] else J.no("gone")
        i, ok = did["answer"]; r = refs["mine"][i]; return s.mine_do(person, r["offer"], "answer_offer", ok, now=now) if r["offer"] else J.no("nothing_waiting")

    # ---- plumbing
    def _do(s, m, step, args, now):
        t, told = _now(now), []; e = s._engine(m, t, told)
        if not e: return J.no("not_allowed")
        before = {a["id"]: (a["stage"], a["end"], json.dumps(a["second"]), [(o["id"], bool((o.get("asked") or {}).get("kept"))) for o in e.offers if o["app"] == a["id"] and o["state"] == "approved"]) for a in e.apps}
        r = getattr(e, step)(*args)
        if not r["ok"]:
            if r["why"] == "expired": s._keep(m, e)                                      # an offer past its day is written down as such
            return r
        s._keep(m, e)
        for person, what, job in told:
            a = next(a for a in e.apps if a["person"] == person and a["job"] == job and before.get(a["id"]) != (a["stage"], a["end"], json.dumps(a["second"]), [(o["id"], bool((o.get("asked") or {}).get("kept"))) for o in e.offers if o["app"] == a["id"] and o["state"] == "approved"]))
            before[a["id"]] = (a["stage"], a["end"], json.dumps(a["second"]), [(o["id"], bool((o.get("asked") or {}).get("kept"))) for o in e.offers if o["app"] == a["id"] and o["state"] == "approved"])
            s.p.cloud.signal(m, "ApplicationStateChanged", {"application": a["id"], "job": job, "step": what}, now=t)
        return r

    def tidy(s, now=None):
        """Once a day: jobs and offers past their day end, and what was given for a job goes when it is no longer needed."""
        t = _now(now)
        for (m,) in s.db.execute("select m from jobs_business").fetchall():
            e = s._engine(m, t); had = {a["id"]: a["gave"]["file"]["ref"] for a in e.apps if a["gave"].get("file")}; e.tidy(); s._keep(m, e)
            for a in e.apps:
                if a["id"] in had and a["gone"]: s.p.files.delete(m, had[a["id"]], "lynkjobs", "kept_long_enough")
        return []


def pay_of(s, x, t):
    m, _, i = x["job"].partition("/"); return s._engine(m, t).job(i)["pay"]
def _now(n): return time.time() if n is None else n
def _who(person): return lookup_digest(f"lynkjobs|{person}")


def register(flow, platform):
    """LynkJobs' two automations (catalog/automations.v1.json, section 8B). They only tell; a person decides every step."""
    jobs = platform.jobs

    def new_application(f, m, p, now):
        got = [w for w in jobs.team(m, *J.APPLY["decide"]) if platform.notifier.notify("application_new", w, f"application|{m}|{p['application']}", now, business=m, record=f"{m}/{p['job']}")["state"] not in ("refused", "suppressed", "duplicate")]
        return {"told": len(got), "why": "somebody applied; the hiring team decides, never LynkAssist"}

    def moved(f, m, p, now):
        person = jobs.person_of(m, p["application"], now)
        if not person or person.startswith("hand:"): return None                 # somebody put in by hand hears it from the team itself
        r = platform.notifier.notify("application_update", person, f"application|{m}|{p['application']}|{p['step']}|{int(now)}", now, business=m, record=f"{m}/{p['application']}", facts={"step": p["step"]})
        return {"told": r["state"] not in ("refused", "suppressed", "duplicate"), "why": "a person at the business decided a step of this application"}

    flow.handle("jobs-new-application-to-employer", new_application); flow.handle("jobs-application-update", moved)
