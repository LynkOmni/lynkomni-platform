"""LynkJobs for the person in the cloud, and its links to the rest of LynkOmni (build section 8B; blueprint 69.8), on core/jobseek.py.

- What a person keeps here (profile, saved jobs, alerts, passport) lies in one box of their own, encrypted, found only by their account.
- Every other service is asked through its own functions, and each link works only when that side is there: LynkJobs is whole without them.
- LynkHR gets a new colleague's details only with the person's yes, and only once an owner or a manager adds them.
- A check on a person starts only after an offer, is asked for by LynkCheck itself and needs the person's yes there; LynkJobs keeps its number only.
- An offer letter is a file in LynkFiles and signed there. Another job site shows a job only through the signed partner, and only its answer counts."""
import json
import secrets
import time

from core import calendar_file
from core import jobs as J
from core import jobseek as K
from core import regions
from core import secretbox
from services import six_partners
from services.jobs import _now, _who

LINKS = J.JOBS["links"]
MINE = ("profiles", "saved", "hidden", "alerts", "lines", "shares", "notes", "refs", "shown")


class Board:
    """All open jobs of every business and one or more people's own applications, in the shape core/jobseek.py reads. A job's number is business/number."""
    def __init__(s, cloud, t, people=()):
        s.c, s.t, s.jobs, s.orgs, s.apps, s.staff = cloud, t, [], [], [], []; wanted = set(people)
        for (m,) in cloud.db.execute("select m from jobs_business order by m").fetchall():
            e = cloud._engine(m, t); s.orgs += e.orgs; s.staff += e.staff
            s.jobs += [{**j, "id": f"{m}/{j['id']}"} for j in e.jobs if j["state"] == "open"]
            s.apps += [{**a, "id": f"{m}/{a['id']}", "job": f"{m}/{a['job']}"} for a in e.apps if a["person"] in wanted]
    def now(s): return s.t
    def today(s): return J.Jobs([], s.now).today()
    def next(s, p): return p + secrets.token_hex(8)
    def org(s, i): return next((o for o in s.orgs if o["id"] == i), None)
    def job(s, i): return next((j for j in s.jobs if j["id"] == i), None)
    def may(s, by, org, roles): return any(p["id"] == by and p["org"] == org and p["role"] in roles for p in s.staff)
    def plan(s, org): return {"contacts": s.c.p.billing.entitlement(org, "lynkjobs").get("profile_contacts", 0)}          # off until the plans say how many
    def withdraw(s, person, ref): return s.c.mine_do(person, ref, "withdraw", now=s.t)


class JobLinks:
    def __init__(s, platform, listings=None, services=None):
        s.p, s.jobs, s.db = platform, platform.jobs, platform.c.store.db
        s.listings, s.services = listings or six_partners.SandboxJobListings(), services or six_partners.SandboxEmploymentServices()
        s.db.executescript("""create table if not exists jobs_seek(who text primary key, box blob not null);
            create table if not exists jobs_rated(m text primary key, box blob not null);
            create table if not exists jobs_link(kind text not null, m text not null, ref text not null, box blob not null, primary key(kind, m, ref));""")
        platform.flow.on_tick.append(lambda kind, subjects, now: s.daily(now) if kind == "daily" else [])

    # ---- keeping
    def _seek(s, t, who=None, org=None, told=None):
        """who: one person's box; None: everybody's, for a business that looks for people and for the daily alerts."""
        rows = s.db.execute("select box from jobs_seek" + (" where who=?" if who else " order by who"), (_who(who),) if who else ()).fetchall()
        boxes = [json.loads(secretbox.unseal(r[0])) for r in rows]; e = K.Seek(Board(s.jobs, t, [who] if who else [b["person"] for b in boxes]), told=(lambda *a: told.append(a)) if told is not None else lambda *a: None)
        for b in boxes:
            for k in MINE: getattr(e, k).extend(b.get(k, []))
            if b["key"]: e.keys[b["person"]] = b["key"]
        for r in s.db.execute("select box from jobs_rated where m=?", (org,)) if org else (): e.rated = json.loads(secretbox.unseal(r[0]))
        return e, {b["person"] for b in boxes}

    def _keep(s, e, *people):
        for x in people:
            box = {"person": x, "key": e.keys.get(x), **{k: [y for y in getattr(e, k) if y["person"] == x] for k in MINE}}
            if any(box[k] for k in MINE): s.db.execute("insert or replace into jobs_seek values(?,?)", (_who(x), secretbox.seal(json.dumps(box, ensure_ascii=False))))
            else: s.db.execute("delete from jobs_seek where who=?", (_who(x),))
        s.db.commit()

    def _mine(s, person, step, *a, now=None):
        e, _ = s._seek(_now(now), person); r = getattr(e, step)(*a)
        if not isinstance(r, dict) or r.get("ok", True): s._keep(e, person)
        return r

    # ---- the person
    def keep(s, person, profile, now=None):
        """worksAt opens a business's jobs to its own staff first, so it counts only when that business really has them."""
        at = profile.get("worksAt"); return s._mine(person, "keep", {**profile, "person": person, "worksAt": at if at and s.p.shared.held(at, person) else None}, now=now)
    def profile(s, person, now=None): return s._seek(_now(now), person)[0].profile(person)
    def find(s, look, person=None, now=None): return s._seek(_now(now), person or "")[0].find(look, person) if person else K.Seek(Board(s.jobs, _now(now))).find(look)
    def fit(s, person, ref, now=None): return s._seek(_now(now), person)[0].fit(person, ref)
    def for_me(s, person, now=None): return s._seek(_now(now), person)[0].for_me(person)
    def save_job(s, person, ref, on=True, now=None): return s._mine(person, "save_job", person, ref, on, now=now)
    def hide(s, person, ref, on=True, now=None): return s._mine(person, "hide", person, ref, on, now=now)
    def never(s, person, m, on=True, now=None): return s._mine(person, "never", person, m, on, now=now)
    def alert(s, person, look, every="day", now=None): return s._mine(person, "alert", person, look, every, now=now)
    def often(s, person, i, every, now=None): return s._mine(person, "often", person, i, every, now=now)
    def stop(s, person, i, now=None): return s._mine(person, "stop", person, i, now=now)
    def passport(s, person, now=None): return s._seek(_now(now), person)[0].passport(person)
    def wrong(s, person, i, words, now=None): return s._mine(person, "wrong", person, i, words, now=now)
    def share(s, person, to, lines, days, now=None): return s._mine(person, "share", person, to, lines, days, now=now)
    def unshare(s, person, i, now=None): return s._mine(person, "unshare", person, i, now=now)
    def say(s, person, i, ok, now=None): return s._mine(person, "say", person, i, ok, now=now)
    def notes(s, person, now=None):
        e, _ = s._seek(_now(now), person); return [{"id": n["id"], "business": e.H.org(n["org"])["name"], "day": n["day"], "words": n["words"], "state": n["state"]} for n in e.notes]

    def apply(s, person, ref, answers, now=None, letter="", **more):
        """With the saved profile and the skills somebody proved; what goes is exactly what the person's page showed."""
        gave = s._seek(_now(now), person)[0].gives(person)
        if gave and gave.get("shown"): gave["shown"] = s._seen(gave["shown"])
        return s.jobs.apply(person, ref, {**gave, **({"letter": letter.strip()} if letter.strip() else {})}, answers, now=now, **more) if gave else J.no("name")

    # ---- showing own work: words, one secure address and pictures; every picture passes the picture rules and the safety scan first
    def show(s, person, d, i=None, now=None): return s._mine(person, "show", person, d, i, now=now)
    def unshow(s, person, i, now=None):
        r = s._mine(person, "unshow", person, i, now=now)
        if r["ok"]: [s.p.images.remove(person, k) for k in s._pics(person, i)]
        return r
    def add_work_picture(s, person, i, data, ask_for_check=False, now=None):
        """A picture that breaks a rule raises images.PictureRefused with every reason; one held for a person at LynkOmni is not shown until then."""
        x = next((y for y in s._seek(_now(now), person)[0].shown if y["id"] == i), None)
        if not x: return J.no("not_yours")
        if len(x["pics"]) >= K.SEEK["shown_pictures"]: return J.no("too_many")
        got = s.p.images.add(person, "work_photo", data, for_id=i, ask_for_check=ask_for_check); s._mine(person, "show_pic", person, i, got["picture_id"], True, now=now); return J.yes(picture=got["picture_id"], held=got["state"] != "confirmed")
    def remove_work_picture(s, person, i, pic, now=None):
        if pic not in s._pics(person, i): return J.no("not_yours")
        s.p.images.remove(person, pic); return s._mine(person, "show_pic", person, i, pic, False, now=now)
    def _pics(s, person, i): return [k for k, r in s.p.images.pics.items() if r["owner"] == person and r["kind"] == "work_photo" and r.get("for_id") == i and not r.get("removed")]
    def _seen(s, l):
        """Only pictures whose check is clean."""
        def ok(k): r = s.p.images.pics.get(k) or {}; return r.get("state") == "confirmed" and not r.get("removed")
        return [{**x, "pics": [k for k in x["pics"] if ok(k)]} for x in l]
    def showing(s, person, now=None): return s._seen(s._seek(_now(now), person)[0].showing(person))

    # ---- references: the person named writes them, or says no
    def ask_ref(s, person, handle, how, now=None):
        """handle: the @username of the person named. An unknown one is said to be so; nothing is ever sent to somebody without an account."""
        t = _now(now); r = s.p.account.db.execute("select person from acct_people where username=? and status='active'", (handle.lstrip("@").lower(),)).fetchone()
        if not r: return J.no("nobody")
        x = s._mine(person, "ask_ref", person, r[0], s.p.account.shown_as(r[0], t)["name"], how, now=t)
        if x["ok"]: s._put("ref", _who(r[0]), x["id"], {"person": person}); s.p.notifier.notify("job_reference", r[0], f"reference|{x['id']}|asked", t, record=x["id"], facts={"step": "asked"})
        return x

    def asked_of(s, person, now=None):
        """Who asks this person for a reference: their name and what they wrote, and nothing else of their profile."""
        t, out = _now(now), []
        for _, i, b in s._all("ref", _who(person)):
            e, _ = s._seek(t, b["person"]); x = next((y for y in e.refs if y["id"] == i and y["to"] == person), None)
            if x and x["state"] in ("asked", "yes"): out.append({"id": i, "name": (e.profile(b["person"]) or {"name": ""})["name"], "how": x["how"], "state": x["state"], "words": x["words"]})
        return out

    def say_ref(s, person, i, ok, words="", now=None):
        b = s._get("ref", _who(person), i)
        if not b: return J.no("not_yours")
        r = s._mine(b["person"], "say_ref", person, i, ok, words, now=now)
        if r["ok"]: s.p.notifier.notify("job_reference", b["person"], f"reference|{i}|answered", _now(now), record=i, facts={"step": "answered"})
        return r
    def end_ref(s, person, i, now=None):
        b = s._get("ref", _who(person), i); return s._mine(b["person"] if b else person, "end_ref", person, i, now=now)

    def forget(s, person, now=None):
        for _, i, b in s._all("ref", _who(person)): s._mine(b["person"], "end_ref", person, i, now=now)
        [s.p.images.remove(person, k) for x in s._seek(_now(now), person)[0].shown for k in s._pics(person, x["id"])]
        e, _ = s._seek(_now(now), person); e.forget(person); e.keys.pop(person, None); s._keep(e, person)

    def held(s, person, now=None):
        """For the person's own copy of their data."""
        e, _ = s._seek(_now(now), person); return {k: [{a: b for a, b in x.items() if a != "by"} for x in getattr(e, k)] for k in MINE}

    def calendar(s, person, now=None):
        """The person's own interviews as a calendar file, at their exact hour; the same interview keeps its number, so a newer file changes it."""
        t = _now(now); got = [{"ref": f"interview-{x['ref'].replace('/', '-')}-{y['id']}", "title": f"{x['title']}, {x['business']}", "from": y["picked"]["from"], "to": y["picked"]["to"]} for x in s.jobs.mine(person, t) if not x["end"] for y in x["interviews"] if y["picked"]]
        return calendar_file.write(got, t)

    # ---- a business looks for people; it sees a number and skills, never who, until the person says yes
    def people(s, m, by, want, now=None):
        e, who = s._seek(_now(now)); had = set(e.keys); out = e.people(by, m, want); s._keep(e, *(x for x in who if x in e.keys and x not in had)); return out
    def write(s, m, by, key, words, now=None):
        t, told = _now(now), []; e, _ = s._seek(t, told=told); r = e.write(by, m, key, words)
        if r["ok"]: s._keep(e, next(p for p, k in e.keys.items() if k == key))
        return r
    def answered(s, m, by, now=None): return s._seek(_now(now))[0].answered(by, m)

    # ---- the work passport: only who confirms a line writes it
    def confirm(s, m, by, app, kind, what, start, end=None, fixes=None, now=None):
        """The business about its own work. It names the application, so it never learns the person's account."""
        t = _now(now); e = s.jobs._engine(m, t); a = e and e.app(app)
        if not a or a["stage"] != "hired": return J.no("not_worked")
        return s._line(a["person"], {"kind": kind, "what": what, "from": start, "to": end, "by": by, "org": m, "proof": "employer", "fixes": fixes}, t)
    def course_done(s, person, course, day, school, agreed, proof="school", now=None):
        """LynkAcademy's door (link academy-jobs), and LynkCheck's for a proved qualification: one line for one certificate, only with the person's yes."""
        if not agreed: return J.no("no_yes")
        if proof not in ("school", "partner", "test"): return J.no("what")
        t = _now(now)
        if any(l["kind"] == "certificate" and l["what"] == course.strip() and l["from"] == day and l["org"] == school for l in s.passport(person, t)): return J.no("twice")
        return s._line(person, {"kind": "certificate", "what": course, "from": day, "to": None, "by": school, "org": school, "proof": proof, "fixes": None}, t)
    def _line(s, person, d, t):
        e, _ = s._seek(t, person); r = e.confirm({"person": person, **d})
        if r["ok"]: s._keep(e, person)
        return r

    def rate(s, person, m, stars, words="", now=None):
        e, _ = s._seek(_now(now), person, org=m); return s._rated(m, e, e.rate(person, m, stars, words))
    def reply(s, m, by, words, answer, now=None):
        e, _ = s._seek(_now(now), "", org=m); return s._rated(m, e, e.reply(by, m, words, answer))
    def rating(s, m, now=None): return s._seek(_now(now), "", org=m)[0].rating(m)
    def _rated(s, m, e, r):
        if r["ok"]: s.db.execute("insert or replace into jobs_rated values(?,?)", (m, secretbox.seal(json.dumps(e.rated, ensure_ascii=False)))); s.db.commit()
        return r

    # ---- what a link keeps
    def _get(s, kind, m, ref):
        r = s.db.execute("select box from jobs_link where kind=? and m=? and ref=?", (kind, m, ref)).fetchone(); return r and json.loads(secretbox.unseal(r[0]))
    def _put(s, kind, m, ref, x): s.db.execute("insert or replace into jobs_link values(?,?,?,?)", (kind, m, ref, secretbox.seal(json.dumps(x, ensure_ascii=False)))); s.db.commit(); return x
    def _all(s, kind, m=None):
        q = "select m, ref, box from jobs_link where kind=?" + (" and m=?" if m else "") + " order by rowid"
        return [(a, b, json.loads(secretbox.unseal(c))) for a, b, c in s.db.execute(q, (kind, m) if m else (kind,)).fetchall()]
    def _lead(s, m, by): return s.p.shared.role(m, by) in ("owner", "manager")
    def _offer(s, m, i, t):
        e = s.jobs._engine(m, t); o = e and e._of(e.offers, i); a = o and e.app(o["app"]); return (o, a, e.job(a["job"])) if a else (None, None, None)

    # ---- LynkHR (jobs-hr): the accepted offer waits there as a draft until an owner or a manager adds the person
    def starters(s, m, by, now=None):
        if not s._lead(m, by): return []
        out, t = [], _now(now); e = s.jobs._engine(m, t)
        for o in e.offers if e else ():
            if o["state"] == "accepted" and o.get("share") and not s._get("staff", m, o["id"]):
                a = e.app(o["app"]); j = e.job(a["job"])
                if a["gave"]: out.append({"offer": o["id"], "name": a["gave"]["name"], "job": j["title"], "start": o["start"], "amount": o["amount"], "currency": j["pay"]["currency"], "per": j["pay"]["per"], "worker": LINKS["hr_worker"][j["kind"]]})
        return out
    def add_to_staff(s, m, by, offer, worker=None, now=None):
        x = next((x for x in s.starters(m, by, now) if x["offer"] == offer), None)
        if not x: return J.no("not_allowed")
        pay = {"salary": x["amount"]} if x["per"] == "month" else {"hourly_minor": x["amount"]} if x["per"] == "hour" else {}                  # a day's, a week's or a year's pay is never turned into another; the person at LynkHR writes it
        sid = s.p.hr.add(m, by, worker or x["worker"], x["start"], x["name"], **pay); s._put("staff", m, offer, {"staff": sid}); return J.yes(staff=sid, pay_written=bool(pay))

    # ---- LynkCheck (check-jobs)
    def check(s, m, by, app, flow_id, purpose, now=None):
        """Only once an offer is on the table, for everybody the same; LynkCheck asks the person and the person decides."""
        t = _now(now); e = s.jobs._engine(m, t); a = e and e.app(app)
        if not a or not s._lead(m, by): return J.no("not_allowed")
        if a["end"] or a["stage"] not in LINKS["check_after"]: return J.no("order")
        got = s.p.check_cases.ask(m, by, s.p.shared.role(m, by), flow_id, a["person"], e.job(a["job"])["country"], purpose, key=f"job|{app}|{flow_id}", now=t)
        if "check" not in got: return J.no(got["refused"], steps=got["steps"])
        s._put("check", m, f"{app}|{flow_id}", {"check": got["check"]}); return J.yes(check=got["check"], steps=got["steps"], left_out=got["left_out"])
    def checks(s, m, by, app, now=None):
        """Results only, as LynkCheck shows them to this role; a result never moves the application, a person does."""
        role = s.p.shared.role(m, by); return [s.p.check_cases.see(m, by, role, x["check"], now=_now(now)) for _, r, x in s._all("check", m) if r.startswith(f"{app}|")] if s._lead(m, by) else []

    # ---- LynkFiles: the offer letter, signed by the person
    def letter(s, m, by, offer, data, now=None):
        t = _now(now); o, a, _ = s._offer(m, offer, t)
        if not o or not s._lead(m, by): return J.no("not_allowed")
        if o["state"] not in ("approved", "accepted"): return J.no("order")
        old = s._get("letter", m, offer)
        if old and s.p.files.state(old["request"]) == "completed": return J.no("ended")
        doc = s.p.files.store(m, by, "other", offer, "contract", data) if not old else (s.p.files.add_version(m, old["doc"], by, data), old["doc"])[1]                      # a new version takes back the request to sign the old one
        rid, (token,) = s.p.files.request_signatures(m, doc, by, [a["gave"]["name"]]); s._put("letter", m, offer, {"doc": doc, "request": rid, "token": token}); return J.yes(document=doc, request=rid)
    def letter_state(s, m, by, offer): x = s._get("letter", m, offer); return s.p.files.state(x["request"]) if x and s._lead(m, by) else None
    def my_letters(s, person, now=None):
        """The way to the letter, for the person alone."""
        out = []
        for x in s.jobs.mine(person, now):
            m = x["ref"].partition("/")[0]
            out += [{"offer": f"{m}/{o['id']}", "sign": l["token"], "state": s.p.files.state(l["request"])} for o in x["offers"] if (l := s._get("letter", m, o["id"]))]
        return out

    # ---- other job sites and the public employment service: off until the partner is signed in the job's country
    def publish(s, m, by, job, sites, now=None):
        t = _now(now); e = s.jobs._engine(m, t); j = e and e.job(job)
        if not j or not e.may(by, m, J.JOB["approve"]): return J.no("not_allowed")
        if j["state"] != "open" or (j["staffFirst"] and e.today() <= j["staffFirst"]): return J.no("closed")
        sites = list(dict.fromkeys(sites)); service = "employment_services" if sites == ["public"] else "job_listings"
        if not sites or ("public" in sites and len(sites) > 1): return J.no("what")
        if not regions.enabled(j["country"], service): return J.no("coming_soon")
        x = s._get("site", m, job) or {}; fresh = [k for k in sites if x.get(k, {}).get("state") not in ("asked", "shown")]
        if fresh: (s.services.share_job(f"{m}/{job}", j["country"]) if service == "employment_services" else s.listings.publish(f"{m}/{job}", fresh)); x.update({k: {"state": "asked", "day": e.today()} for k in fresh}); s._put("site", m, job, x)
        return J.yes(sites={k: x[k]["state"] for k in sites})
    def site_answer(s, m, job, site, ok, now=None):
        """The cloud's alone: what the partner said. A repeat, or an answer to something nobody asked, changes nothing."""
        x = s._get("site", m, job)
        if not x or x.get(site, {}).get("state") not in ("asked", "ending"): return J.no("nothing_waiting")
        x[site]["state"] = ("ended" if ok else "ending") if x[site]["state"] == "ending" else ("shown" if ok else "refused"); s._put("site", m, job, x); return J.yes()
    def sites(s, m, job): return {k: v["state"] for k, v in (s._get("site", m, job) or {}).items()}

    # ---- LynkAds (ads-jobs)
    def ad_words(s, m, by, job, now=None):
        """What an ad for this job starts from: only what its page already says. LynkAds asks for the rest and a person sends it."""
        e = s.jobs._engine(m, _now(now)); j = e and e.job(job)
        if not j or not e.may(by, m, J.JOB["approve"]) or j["state"] != "open": return None
        return {"about": "jobs", "headline": j["title"], "text": j["words"], "town": j["town"], "country": j["country"], "job": f"{m}/{job}"}
    def advertise(s, m, by, job, campaign, now=None):
        """Ties a campaign of LynkAds to the job, so it stops when the job is filled, closed or taken away. A job ad is for everybody: LynkAds itself must know it is about a job."""
        if not s.ad_words(m, by, job, now): return J.no("not_allowed")
        try: c = s.p.ad_outside._mine(by, campaign)
        except PermissionError: return J.no("not_yours")
        if c.get("about") != "jobs": return J.no("what")
        s._put("ad", m, f"{job}|{campaign}", {"by": by, "on": True}); return J.yes()
    def from_ads(s, m, by, job, now=None):
        """How many came through an ad, as a total, and never below five."""
        e = s.jobs._engine(m, _now(now)); n = sum(a["job"] == job and a["way"] == "ad" for a in e.apps) if e and e.may(by, m, J.APPLY["decide"]) else 0; return n if n >= LINKS["ad_from"] else None

    # ---- once a day
    def daily(s, now=None):
        t = _now(now); told = []; e, who = s._seek(t, told=told); e.ring(); s._keep(e, *who)
        for person, _, ref in told: s.p.notifier.notify("job_alert", person, f"job|{ref}", t, record=ref, consent=True)
        for m, ref, x in s._all("ad"):
            if x["on"] and not s._open(m, ref.partition("|")[0], t): s.p.ad_outside.stop(x["by"], ref.partition("|")[2], now=t); s._put("ad", m, ref, {**x, "on": False})
        for m, job, x in s._all("site"):
            if any(v["state"] in ("asked", "shown", "ending") for v in x.values()) and not s._open(m, job, t):
                gone = [k for k, v in x.items() if v["state"] in ("asked", "shown", "ending")]; s.listings.end(f"{m}/{job}", gone)
                for k in gone: x[k]["state"] = "ending"
                s._put("site", m, job, x)
        for m, offer, x in s._all("letter"):
            o, _, _ = s._offer(m, offer, t)
            if (not o or o["state"] in ("declined", "expired")) and s.p.files.state(x["request"]) in ("sent", "partly_signed"): s.p.files.cancel_request(m, x["request"], "lynkjobs")
        return []
    def _open(s, m, job, t): e = s.jobs._engine(m, t); j = e and e.job(job); return bool(j) and j["state"] == "open" and j["last"] >= e.today()
