"""LynkJobs in LynkAPI (build section 8B; catalog/apis.v1.json jobs): what the four permissions answer, through services/jobs.py and its rules only.
An app may write a job and make an offer; a person of the business opens the one and approves the other. An application shows its steps and days:
never who applied, what they wrote or what anybody thought of them, and never a figure that ranks a person."""
from core import jobs as J
from services.jobs import _now

APP = {"id": "api", "name": "", "role": "recruiter"}                      # what an app may do is what a recruiter may, and never more
SAYS = {"title": "a job has a title", "words": "a job says what it is about", "kind": "kind is not known", "where": "where is not known", "place": "a job that is not from home names its town", "pay": "the pay needs a lowest and a highest amount, a currency and how often", "free": "free_for_people must be true: nobody pays to get a job",
        "places": "places is 1 or more", "last": "last_day is in the future and not too far", "start": "start_day is a day", "skills": "a skill is named once, and not too many", "contact": "no phone number, email or web address in a job", "never_ask": "that may never be asked", "plan": "the plan has no more open jobs", "licence": "the business may not hire in that country",
        "order": "an offer comes after the interview", "amount": "the amount is not one this job may offer", "below_pay": "an offer is never below the pay the job shows", "days": "an offer stays open for 1 day or more", "closed": "the job is no longer open", "ended": "the application has ended", "sealed": "the interviewers have not all scored yet"}


def register(p, d, reads, writes):
    jobs = p.jobs
    def engine(m):
        e = jobs._engine(m, _now(None))
        if not e: raise ValueError("LynkJobs is not started in this business")
        e.staff = [*e.staff, {**APP, "org": m}]; return e
    def said(r):
        if not r["ok"]: raise ValueError(SAYS.get(r["why"], "this step is not possible now"))
        return r
    def job(e, j): pay = j["pay"]; return {"id": j["id"], "title": j["title"], "kind": j["kind"], "where": j["where"], "country": j["country"], "town": j["town"], "pay_min_minor": pay["min"], "pay_max_minor": pay["max"], "currency": pay["currency"], "per": pay["per"], "places": j["places"], "places_left": max(0, e.left(j["id"])), "state": j["state"], "last_day": j["last"], "opened_day": j["opened"], "applied": sum(a["job"] == j["id"] for a in e.apps)}
    def application(a): return {"id": a["id"], "job": a["job"], "stage": a["stage"], "ended": a["end"], "reason": a["reason"], "way": a["way"], "sent_day": a["day"], "answer_by": a["due"], "changed_day": a["log"][-1]["at"]}
    def offer(o): return {"id": o["id"], "application": o["app"], "state": "awaiting_approval" if o["state"] == "made" else o["state"], "start_day": o["start"]}
    def write(m, b):
        e = engine(m); o = e.org(m); per = b["per"]
        r = said(e.write(APP["id"], m, {"title": b["title"], "words": b["words"], "kind": b["kind"], "where": b["where"], "country": b.get("country") or o["country"], "town": b.get("town") or "", "spot": None, "pay": {"min": b.get("pay_min_minor") or 0, "max": b.get("pay_max_minor") or 0, "currency": b.get("currency") or "", "per": per},
                                         "must": b.get("must") or [], "nice": b.get("nice") or [], "langs": b.get("languages") or [], "hours": b.get("hours_week"), "start": b.get("start_day"), "asks": [], "criteria": b.get("criteria") or [], "blind": bool(b.get("hide_names")), "free": b["free_for_people"], "places": b.get("places") or 1, "last": b["last_day"], "staffFirst": None, "client": None, "abroad": None, "permit": False, "access": []}))
        jobs._keep(m, e); return job(e, e.job(r["id"]))
    def make_offer(m, b):
        e = engine(m)
        if not e.app(b["application"]): raise KeyError("there is no such record")
        r = said(e.offer(APP["id"], b["application"], b["amount_minor"], b["start_day"], *([b["open_days"]] if b.get("open_days") is not None else []))); jobs._keep(m, e); return offer(e._of(e.offers, r["id"]))
    def rows(m, what):
        e = jobs._engine(m, _now(None)); return what(e) if e else []
    reads("jobs:jobs.read", lambda m, q: rows(m, lambda e: [job(e, j) for j in e.jobs if q.get("state") in (None, j["state"])]))
    reads("jobs:applications.read", lambda m, q: rows(m, lambda e: [application(a) for a in e.apps if q.get("job") in (None, a["job"])]))
    writes("jobs:jobs.write", write); writes("jobs:offers.write", make_offer)
