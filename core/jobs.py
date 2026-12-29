"""LynkJobs, the hiring side in the cloud (build section 8B; blueprint 69.8; rules in catalog/jobs.v1.json): the Python twin of
ts/src/jobslive.ts. The shared cases of contract/vectors/jobs.v1.json decide when the two disagree (tools/jobs_vectors.py). A named
person decides every step; nothing here refuses, ranks or hires anybody by itself. Whole minor units and whole days only."""
import copy
import datetime
import json
import os
import re
import unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "jobs.v1.json"), encoding="utf-8") as _f:
    JOBS = json.load(_f)
JOB, APPLY, MEET, OFFER = JOBS["job"], JOBS["apply"], JOBS["interview"], JOBS["offer"]
SAFE = 2 ** 53 - 1


def no(why, **more): return {"ok": False, "why": why, **more}
def yes(**more): return {"ok": True, **more}
def whole(n, least=0): return isinstance(n, int) and not isinstance(n, bool) and least <= n <= SAFE


def day_ok(d):
    if not isinstance(d, str) or not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", d):
        return False
    try:
        return datetime.date.fromisoformat(d).isoformat() == d
    except ValueError:
        return False


def add(d, n): return (datetime.date.fromisoformat(d) + datetime.timedelta(days=n)).isoformat()
def days(a, b): return (datetime.date.fromisoformat(b) - datetime.date.fromisoformat(a)).days


def key(s):
    """Skills are compared without capitals, accents or double spaces; what a person typed stays as typed."""
    t = "".join(c for c in unicodedata.normalize("NFKD", s) if not unicodedata.category(c).startswith("M"))
    return re.sub(r"\s+", " ", t.lower()).strip()


ENDINGS = "com|net|org|info|io|app|link|site|online|xyz|me|biz"


def contact(text):
    """A phone number, an email or a web address inside words that must hold none; the same as ts/src/contactin.ts."""
    if re.search(r"[^\s@]@[^\s@]+", text):
        return "email"
    t = re.sub(r"\b(asp|vb|ado)\.net\b", "", text, flags=re.I)
    if (re.search(r"https?:|www\.", t, re.I) or re.search(rf"(?:[^\W_]|-)\.({ENDINGS})(?![^\W_]|\.)", t, re.I)
            or re.search(r"(?:[^\W_]|-)\.[a-z]{2,}/\S", t, re.I)):
        return "address"
    for m in re.finditer(r"\d[\d\s().+\-]{6,}\d", text):
        if sum(c.isdecimal() for c in m[0]) < 9:
            continue
        if text[m.start() - 1:m.start()] == "+" or not re.fullmatch(r"\d{1,3}([.,]\d{3})+|\d{1,2}(\s\d{3}){1,3}", m[0]):
            return "phone"
    return None


def middle(l):
    if not l:
        return None
    s = sorted(l); m = len(s) >> 1
    return s[m] if len(s) % 2 else (s[m - 1] + s[m] + 1) // 2


def past_bad(l):
    """What is wrong with the work and school a person wrote down, or None."""
    if len(l) > APPLY["past_most"] or any(x["kind"] not in APPLY["past_kinds"] or not x["what"].strip() or not day_ok(x["from"]) or (x["to"] is not None and (not day_ok(x["to"]) or x["to"] < x["from"])) for x in l): return "past"
    return "contact" if any(contact(w) is not None for x in l for w in (x["what"], x["where"], x["words"])) else None


def cv_ok(f):
    """A CV file is one of the kinds in the register and no bigger than allowed."""
    name, cv = f["name"], APPLY["cv"]
    return "." in name and name.split(".")[-1].lower() in cv["types"] and whole(f["size"], 1) and f["size"] <= cv["mb"] * 1_048_576 and bool(f["ref"])


class Jobs:
    """staff: [{id, name, role, org}]. now(): seconds. plan(org): {"openJobs": n or None}. told(person, what, job) hands a line to the
    person's own way of hearing; hired(offer, app, job) is LynkHR's door, only with the person's yes."""
    KEPT = ("orgs", "jobs", "apps", "meets", "offers", "scored", "ties", "staff", "n")

    def __init__(s, staff, now, plan=lambda org: {"openJobs": None}, told=lambda *a: None, hired=lambda *a: None):
        s.staff, s.now, s.plan, s.told, s.hired = list(staff), now, plan, told, hired
        s.orgs, s.jobs, s.apps, s.meets, s.offers, s.scored, s.ties, s.n = [], [], [], [], [], [], [], 0

    def today(s): return datetime.datetime.fromtimestamp(s.now(), datetime.timezone.utc).date().isoformat()
    def next(s, p): s.n += 1; return f"{p}{s.n}"
    @staticmethod
    def _of(l, i): return next((x for x in l if x["id"] == i), None)
    def org(s, i): return s._of(s.orgs, i)
    def job(s, i): return s._of(s.jobs, i)
    def app(s, i): return s._of(s.apps, i)
    def may(s, by, org, roles):
        p = s._of(s.staff, by); return bool(p) and p["org"] == org and p["role"] in roles
    def _alone(s, org): return sum(p["org"] == org and p["role"] in JOB["write"] for p in s.staff) == 1

    # ---- businesses
    def add_org(s, o):
        if not o["name"].strip() or not re.fullmatch(r"[A-Z]{2}", o["country"]): return no("name")
        if s.org(o["id"]): return no("twice")
        d = o.get("answerDays") if o.get("answerDays") is not None else APPLY["answer_days"]
        if not whole(d, 1) or d > APPLY["answer_most"]: return no("days")
        s.orgs.append({"id": o["id"], "name": o["name"].strip(), "country": o["country"], "agency": o.get("agency") or False, "checked": False, "answerDays": d, "licences": []})
        return yes(id=o["id"])

    def set_checked(s, org, ok, licences=()):
        """Written only from the answer of LynkCheck or of the person at LynkOmni who checked it."""
        o = s.org(org)
        if o: o["checked"] = ok; o["licences"] = list(licences)

    # ---- jobs
    def problems(s, org, d):
        out, o, p = [], s.org(org), d["pay"]
        if not o: return ["business"]
        def bad(c, w):
            if c: out.append(w)
        bad(not d["title"].strip(), "title"); bad(not d["words"].strip(), "words"); bad(d["kind"] not in JOB["kinds"], "kind"); bad(d["where"] not in JOB["where"], "where")
        bad(not re.fullmatch(r"[A-Z]{2}", d["country"]) or (d["where"] != "remote" and not d["town"].strip()), "place")
        if p["per"] == "none": bad(d["kind"] != "volunteer", "pay")
        else: bad(not re.fullmatch(r"[A-Z]{3}", p["currency"]) or p["per"] not in JOB["pay_per"] or not whole(p["min"], 1) or not whole(p["max"], 1) or p["max"] < p["min"], "pay")
        bad(not d["free"], "free"); bad(not whole(d["places"], 1) or d["places"] > JOB["openings_most"], "places")
        t = s.today()
        bad(not day_ok(d["last"]) or d["last"] < t or days(t, d["last"]) > JOB["longest_days"], "last")
        bad(d["start"] is not None and not day_ok(d["start"]), "start"); bad(d["staffFirst"] is not None and (not day_ok(d["staffFirst"]) or d["staffFirst"] >= d["last"]), "staff_first")
        sk = d["must"] + d["nice"]; bad(len(sk) > JOB["skills_most"] or len({key(x) for x in sk}) != len(sk), "skills")
        q = d["asks"]
        bad(len(q) > JOB["questions_most"] or len({x["id"] for x in q}) != len(q) or any(not x["text"].strip() or x["kind"] not in JOB["question_kinds"] or (x["kind"] == "choice" and len(x.get("choices") or []) < 2) for x in q), "questions")
        bad(any(x["id"] in JOB["never_ask"] for x in q), "never_ask"); bad(len(d["criteria"]) > MEET["criteria_most"], "criteria"); bad(len(set(d["access"])) != len(d["access"]) or any(x not in JOB["access"] for x in d["access"]), "access")
        bad(any(contact(x) for x in [d["title"], d["words"], d["town"], *sk, *[x["text"] for x in q]]), "contact")
        if d["client"] is not None and not o["agency"]: out.append("client")
        if o["agency"] and not (d["client"] or "").strip(): out.append("client")
        if d["abroad"]:
            bad(d["country"] not in o["licences"] or d["abroad"]["from"] not in o["licences"], "licence")
            bad(any(not (d["abroad"]["says"].get(k) or "").strip() for k in JOBS["abroad"]["must_say"]), "abroad")
        return out

    def write(s, by, org, d, i=None):
        if not s.may(by, org, JOB["write"]): return no("not_allowed")
        bad = s.problems(org, d)
        if bad: return no(bad[0])
        d = copy.deepcopy(d)
        if i is not None:
            j = s.job(i)
            if not j or j["org"] != org or j["state"] not in ("draft", "waiting"): return no("open_already")
            j.update(d, by=by, ok=None, state="draft"); return yes(id=i)
        x = s.next("j"); s.jobs.append({**d, "id": x, "org": org, "by": by, "ok": None, "state": "draft", "opened": None, "ended": None, "looked": None}); return yes(id=x)

    def change(s, by, i, c):
        """After it is open only its words, its last day and more places may change."""
        j = s.job(i)
        if not j or not s.may(by, j["org"], JOB["approve"]): return no("not_allowed")
        if j["state"] not in ("open", "paused"): return no("not_open")
        c = {k: v for k, v in c.items() if k in ("words", "last", "places")}; d = {**j, **c}
        if d["places"] < j["places"]: return no("places")
        bad = s.problems(j["org"], d)
        if bad: return no(bad[0])
        j.update(c); return yes(id=i)

    def open_now(s, org): return sum(j["org"] == org and j["state"] in ("open", "paused", "waiting") for j in s.jobs)

    def open(s, by, i):
        j = s.job(i)
        if not j or not s.may(by, j["org"], JOB["approve"]): return no("not_allowed")
        if j["state"] != "draft": return no("not_draft")
        if j["by"] == by and not s._alone(j["org"]): return no("own_work")
        o, bad = s.org(j["org"]), s.problems(j["org"], j)
        if bad: return no(bad[0])
        most, held = s.plan(j["org"])["openJobs"], s.open_now(j["org"])
        if not o["checked"] and held >= JOB["unverified_open"]: return no("not_checked")
        if most is not None and held >= most: return no("plan")
        j["ok"] = by
        if not o["checked"]: j["state"] = "waiting"; return yes(id=i, n=0)
        j["state"] = "open"; j["opened"] = s.today(); return yes(id=i, n=1)

    def looked(s, i, who, ok):
        """The answer of a person at LynkOmni about a job of a business that is not checked yet."""
        j = s.job(i)
        if not j or j["state"] != "waiting": return no("not_waiting")
        j["looked"] = who; j["state"] = "open" if ok else "removed"; j["opened" if ok else "ended"] = s.today(); return yes(id=i)

    def pause(s, by, i, on):
        j = s.job(i)
        if not j or not s.may(by, j["org"], JOB["approve"]): return no("not_allowed")
        if j["state"] != ("open" if on else "paused"): return no("not_open")
        j["state"] = "paused" if on else "open"; return yes(id=i)

    def waiting(s, i): return [a for a in s.apps if a["job"] == i and not a["end"] and a["stage"] != "hired"]

    def close(s, by, i):
        """A job ends only when everybody has an answer."""
        j = s.job(i)
        if not j or not s.may(by, j["org"], JOB["approve"]): return no("not_allowed")
        if j["state"] not in ("open", "paused", "filled"): return no("not_open")
        n = len(s.waiting(i))
        if n: return no("answers", n=n)
        if j["state"] != "filled": j["state"] = "closed"
        j["ended"] = s.today(); return yes(id=i)

    def remove(s, i, who):
        """LynkSafety's decision: the job goes at once and everybody who applied is told it ended."""
        j = s.job(i)
        if not j or j["state"] == "removed": return no("not_open")
        for a in s.waiting(i): s._finish(a, who, "job_ended", None, "")
        j["state"] = "removed"; j["ended"] = s.today(); return yes(id=i)

    def tidy(s):
        """Once a day: jobs past their last day, offers past theirs, and old details that go."""
        t, ended, gone = s.today(), [], 0
        for o in s.offers:
            if o["state"] in ("made", "approved") and o["until"] < t: o["state"] = "expired"
        for j in s.jobs:
            if j["state"] in ("open", "paused") and j["last"] < t and not s.waiting(j["id"]): j["state"] = "closed"; j["ended"] = t; ended.append(j["id"])
        for a in s.apps:
            if not a["gone"] and a["end"] and not (a["pool"] and a["pool"] >= t) and days(a["log"][-1]["at"], t) >= APPLY["keep_days"]:
                a.update(gave={"name": "", "skills": [], "proved": [], "langs": [], "note": ""}, answers={}, words="")
                for l in a["log"]: l.pop("words", None)
                s.scored = [x for x in s.scored if x["app"] != a["id"]]; a["gone"] = True; gone += 1
        return {"ended": ended, "late": [a["id"] for a in s.apps if a["answered"] is None and not a["end"] and a["due"] < t], "gone": gone}

    # ---- applying
    def shut(s, person, i, staff_of=None):
        j, t = s.job(i), s.today()
        if not j or j["state"] != "open" or j["last"] < t: return "closed"
        if j["staffFirst"] and t <= j["staffFirst"] and staff_of != j["org"]: return "staff_first"
        return "twice" if any(a["job"] == i and a["person"] == person and a["end"] != "withdrawn" for a in s.apps) else None

    def apply(s, person, i, gave, answers, way="web", agency=None, staff_of=None, read_abroad=None):
        if not person: return no("sign_in")
        shut = s.shut(person, i, staff_of)
        if shut: return no(shut)
        j = s.job(i)
        if not gave["name"].strip(): return no("name")
        letter = gave.get("letter")
        if letter is not None and len(letter) > APPLY["letter_most"]: return no("long")
        if letter is not None and contact(letter) is not None: return no("contact")
        if gave.get("file") and not cv_ok(gave["file"]): return no("file")
        past = past_bad(gave.get("past") or [])
        if past: return no(past)
        if j["abroad"] and read_abroad != j["abroad"]["lang"]: return no("read_abroad")
        for q in j["asks"]:
            v, k = (answers.get(q["id"]) or "").strip(), q["kind"]
            if not v or (k == "yes_no" and v not in ("yes", "no")) or (k == "choice" and v not in q["choices"]) or (k == "number" and not re.fullmatch(r"[0-9]{1,9}", v)): return no("question")
        t, x = s.today(), s.next("a")
        s.apps.append({"id": x, "job": i, "person": person, "day": t, "way": way, "agency": agency, "gave": copy.deepcopy(gave), "answers": {q["id"]: answers[q["id"]].strip() for q in j["asks"]},
                       "stage": "sent", "end": None, "reason": None, "words": "", "log": [{"at": t, "by": person, "stage": "sent"}], "due": add(t, s.org(j["org"])["answerDays"]), "answered": None, "second": None, "pool": None, "gone": False, "shown": not j["blind"]})
        return yes(id=x)

    def view(s, by, i):
        """What the employer sees. With blind hiring the name, the picture, the school, a CV file and references wait; the person's id is never given."""
        a = s.app(i); j = a and s.job(a["job"])
        if not a or not s.may(by, j["org"], JOBS["roles"]): return None
        if s._of(s.staff, by)["role"] == "interviewer" and not any(m["app"] == i and not m["off"] and by in m["panel"] for m in s.meets): return None
        r = copy.deepcopy(a); person = r.pop("person")
        for l in r["log"]:
            if l["by"] == person: l["by"] = ""
        if not a["shown"]:
            for k in ("name", "photo", "school", "file", "refs", "shown"): r["gave"].pop(k, None)
            for x in r["gave"].get("past") or []:
                if x["kind"] == "school": x["where"] = ""
        r["before"] = sum(x["person"] == person and x["id"] != i and not x["gone"] and x["day"] <= a["day"] and s.job(x["job"])["org"] == j["org"] for x in s.apps)
        return r

    def misses(s, i):
        a = s.app(i); j = s.job(a["job"]); has = {key(x) for x in a["gave"]["skills"]}
        def off(q): v = a["answers"].get(q["id"], ""); return int(v or 0) < int(q["must"]) if q["kind"] == "number" else v != q["must"]
        return {"skills": [x for x in j["must"] if key(x) not in has], "asks": [q["id"] for q in j["asks"] if q.get("must") is not None and off(q)]}

    def signs(s, i):
        """Signs worth a look, never an accusation."""
        a = s.app(i); j = s.job(a["job"]); G, out = JOBS["signs"], []
        if a["gone"]: return out
        def typed(x): return key(" ".join(x["answers"].get(q["id"], "") for q in j["asks"] if q["kind"] == "text"))
        others, long = [x for x in s.apps if x["job"] == a["job"] and x["person"] != a["person"] and not x["gone"]], lambda t: len(t) >= G["same_least"]
        words, mine = key(a["gave"]["note"]), typed(a)
        if long(words) and any(key(x["gave"]["note"]) == words for x in others): out.append("same_words")
        if long(mine) and any(typed(x) == mine for x in others): out.append("same_answers")
        if sum(x["person"] == a["person"] and x["day"] == a["day"] and s.job(x["job"])["org"] == j["org"] for x in s.apps) >= G["many_a_day"]: out.append("many_here")
        return out

    def _finish(s, a, by, end, reason, words):
        t = s.today(); a.update(end=end, reason=reason, words=words.strip())
        if a["answered"] is None and end != "withdrawn": a["answered"] = t
        a["log"].append({"at": t, "by": by, "stage": end, **({"reason": reason} if reason else {}), **({"words": words.strip()} if words.strip() else {})})
        for m in s.meets:
            if m["app"] == a["id"] and not m["off"] and (m["picked"] is None or m["times"][m["picked"]]["from"] > s.now()): m["off"] = True
        for o in s.offers:
            if o["app"] == a["id"] and o["state"] in ("made", "approved"): o["state"] = "withdrawn"
        if end != "withdrawn": s.told(a["person"], end, a["job"])

    def withdraw(s, person, i):
        a = s.app(i)
        if not a or a["person"] != person: return no("not_yours")
        if a["end"] or a["stage"] == "hired": return no("ended")
        s._finish(a, person, "withdrawn", None, ""); return yes(id=i)

    def move(s, by, i, to):
        """One stage forward by a named person. Hired comes only from the person's yes."""
        a = s.app(i); j = a and s.job(a["job"])
        if not a or not s.may(by, j["org"], APPLY["decide"]): return no("not_allowed")
        if by == a["person"]: return no("own_work")
        if a["end"]: return no("ended")
        S = APPLY["stages"]; k = S.index(to) if to in S else -1
        if k != S.index(a["stage"]) + 1 and not (to == "shortlisted" and a["stage"] == "sent") and not (to == "offer" and a["stage"] == "shortlisted" and not j["criteria"]): return no("order")
        if to == "hired": return no("person_accepts")
        if to == "interview" and not j["criteria"]: return no("criteria")
        if to == "offer" and j["criteria"] and s.score(i) is None: return no("scores")
        a["stage"] = to; a["log"].append({"at": s.today(), "by": by, "stage": to})
        if to == "shortlisted":
            a["shown"] = True
            if a["answered"] is None: a["answered"] = s.today()
        s.told(a["person"], to, a["job"]); return yes(id=i)

    def not_chosen(s, by, i, reason, words=""):
        a = s.app(i); j = a and s.job(a["job"])
        if not a or not s.may(by, j["org"], APPLY["decide"]): return no("not_allowed")
        if a["end"] or a["stage"] == "hired": return no("ended")
        if reason not in APPLY["reasons"]: return no("reason")
        if (reason == "must_have_missing" and not s.misses(i)["skills"]) or (reason == "question_not_met" and not s.misses(i)["asks"]): return no("reason_wrong")
        if contact(words): return no("contact")
        s._finish(a, by, "not_chosen", reason, words); return yes(id=i)

    def ask_second(s, person, i):
        a = s.app(i)
        if not a or a["person"] != person: return no("not_yours")
        if a["end"] != "not_chosen": return no("not_ended")
        if a["second"]: return no("twice")
        if days(a["log"][-1]["at"], s.today()) > APPLY["second_look_days"]: return no("too_late")
        a["second"] = {"day": s.today(), "by": None, "kept": None}; return yes(id=i)

    def second_look(s, by, i, keep, words):
        a = s.app(i); j = a and s.job(a["job"])
        if not a or not a["second"] or a["second"]["kept"] is not None: return no("nothing_waiting")
        if not s.may(by, j["org"], APPLY["decide"]): return no("not_allowed")
        if any(l["stage"] == "not_chosen" and l["by"] == by for l in a["log"]): return no("own_work")
        if not words.strip(): return no("reason")
        if not keep and (j["state"] in ("closed", "removed") or s.left(j["id"]) == 0): return no("closed")
        a["second"].update(by=by, kept=keep)
        if not keep: a.update(end=None, reason=None); a["log"].append({"at": s.today(), "by": by, "stage": a["stage"], "words": words.strip()})
        s.told(a["person"], "second_same" if keep else "second_back", a["job"]); return yes(id=i)

    def keep_me(s, person, i, n):
        a = s.app(i)
        if not a or a["person"] != person or a["gone"]: return no("not_yours")
        if not whole(n) or n > APPLY["pool_days"]: return no("days")
        a["pool"] = add(s.today(), n) if n else None; return yes(id=i)

    def pool(s, by, org):
        """People who said yes to be kept for later jobs, each once, the newest application first."""
        if not s.may(by, org, APPLY["decide"]): return []
        t, seen, out = s.today(), set(), []
        for a in reversed(s.apps):
            if s.job(a["job"])["org"] == org and not a["gone"] and a["pool"] and a["pool"] >= t and a["person"] not in seen: seen.add(a["person"]); out.append(a)
        return out

    # ---- interviews and scores
    def meet(s, by, app, panel, times, d=None):
        a = s.app(app); j = a and s.job(a["job"])
        if not a or not s.may(by, j["org"], APPLY["decide"]): return no("not_allowed")
        if a["end"] or a["stage"] != "interview": return no("order")
        if not panel or len(panel) > MEET["panel_most"] or len(set(panel)) != len(panel) or any(not s.may(p, j["org"], JOBS["roles"]) for p in panel): return no("panel")
        if any(s.tied(app, p) for p in panel): return no("tie")
        if not times or len(times) > MEET["times_most"] or any(not whole(x["from"]) or not whole(x["to"]) or x["from"] <= s.now() or not MEET["shortest_minutes"] * 60 <= x["to"] - x["from"] <= MEET["longest_minutes"] * 60 for x in times): return no("times")
        if any(s._busy(p, x["from"], x["to"]) for x in times for p in panel): return no("busy")
        if d is not None and (d["how"] not in JOBS["team"]["meet_ways"] or len(d["place"]) > JOBS["team"]["place_long"] or (d["how"] == "in_person" and not d["place"].strip())): return no("where")
        for m in s.meets:
            if m["app"] == app and not m["off"] and (m["picked"] is None or ("asked" in m and m["times"][m["picked"]]["from"] > s.now())): m["off"] = True
        i = s.next("m"); s.meets.append({"id": i, "app": app, "panel": list(panel), "times": copy.deepcopy(times), "picked": None, "off": False, **({"how": d["how"], "place": d["place"].strip() if d["how"] == "in_person" else ""} if d else {})}); return yes(id=i)

    def _busy(s, who, a, b, but=""):
        return any(m["id"] != but and not m["off"] and m["picked"] is not None and who in m["panel"] and m["times"][m["picked"]]["from"] < b and a < m["times"][m["picked"]]["to"] for m in s.meets)

    def times(s, person, i):
        m = s._of(s.meets, i)
        if not m or m["off"] or (s.app(m["app"]) or {}).get("person") != person: return []
        return [{"i": k, **x} for k, x in enumerate(m["times"]) if x["from"] > s.now() and not any(s._busy(p, x["from"], x["to"], i) for p in m["panel"])]

    def pick(s, person, i, k):
        if not any(x["i"] == k for x in s.times(person, i)): return no("gone")
        s._of(s.meets, i)["picked"] = k; return yes(id=i)

    def ask_times(s, person, i, words):
        """Before the interview the person may ask once for other times; a time already picked stays until new ones come."""
        m = s._of(s.meets, i); a = m and s.app(m["app"])
        if not a or a["person"] != person: return no("not_yours")
        if m["off"] or a["end"] or (m["picked"] is not None and m["times"][m["picked"]]["from"] <= s.now()): return no("gone")
        if "asked" in m: return no("twice")
        if not words.strip(): return no("words")
        if len(words) > APPLY["ask_most"]: return no("long")
        if contact(words) is not None: return no("contact")
        m["asked"] = words.strip(); return yes(id=i)

    def tied(s, app, who): return {"app": app, "who": who} in s.ties

    def tie(s, who, app):
        a = s.app(app)
        if not a or not s.may(who, s.job(a["job"])["org"], JOBS["roles"]): return no("not_allowed")
        if not s.tied(app, who): s.ties.append({"app": app, "who": who})
        s.scored = [x for x in s.scored if not (x["app"] == app and x["who"] == who)]; return yes()

    def mark(s, who, app, marks):
        a = s.app(app)
        if not a or a["end"] or a["stage"] != "interview": return no("order")
        if s.tied(app, who): return no("tie")
        m = next((x for x in s.meets if x["app"] == app and not x["off"] and x["picked"] is not None and who in x["panel"]), None)
        if not m: return no("not_allowed")
        if m["times"][m["picked"]]["from"] > s.now(): return no("too_soon")
        if len(marks) != len(s.job(a["job"])["criteria"]) or any(not whole(n, 1) or n > MEET["score_max"] for n in marks): return no("marks")
        if s.score(app) is not None: return no("sealed")
        s.scored = [x for x in s.scored if not (x["app"] == app and x["who"] == who)] + [{"app": app, "who": who, "marks": list(marks)}]; return yes()

    def score(s, app):
        """Shown only once everybody on every panel without a tie has marked, in hundredths, rounded half up once."""
        who = {p for m in s.meets if m["app"] == app and not m["off"] and m["picked"] is not None for p in m["panel"] if not s.tied(app, p)}
        got = [x for x in s.scored if x["app"] == app and x["who"] in who]
        if not who or len(got) != len(who): return None
        def avg(l): return (sum(l) * 200 + len(l)) // (len(l) * 2)
        return {"each": [avg([g["marks"][k] for g in got]) for k in range(len(got[0]["marks"]))], "all": avg([n for g in got for n in g["marks"]]), "from": len(got)}

    # ---- offers
    def hired_in(s, job): return sum(a["job"] == job and a["stage"] == "hired" for a in s.apps)
    def left(s, job): return s.job(job)["places"] - s.hired_in(job) - sum(o["state"] in ("made", "approved") and s.app(o["app"])["job"] == job for o in s.offers)

    def offer(s, by, app, amount, start, n=OFFER["valid_days"]):
        a = s.app(app); j = a and s.job(a["job"])
        if not a or not s.may(by, j["org"], OFFER["make"]): return no("not_allowed")
        if a["end"] or a["stage"] != "offer": return no("order")
        free = j["pay"]["per"] == "none"
        if amount != 0 if free else not whole(amount, 1): return no("amount")
        if not free and amount < j["pay"]["min"]: return no("below_pay")
        if not day_ok(start) or start < s.today(): return no("start")
        if not whole(n, 1) or n > 60: return no("days")
        for o in s.offers:
            if o["app"] == app and o["state"] in ("made", "approved"): o["state"] = "withdrawn"
        if s.left(j["id"]) <= 0: return no("places")
        i = s.next("o"); s.offers.append({"id": i, "app": app, "amount": amount, "start": start, "by": by, "ok": None, "state": "made", "until": add(s.today(), n), "share": False}); return yes(id=i)

    def approve_offer(s, by, i):
        o = s._of(s.offers, i)
        if not o or o["state"] != "made": return no("nothing_waiting")
        a = s.app(o["app"]); j = s.job(a["job"])
        if not s.may(by, j["org"], ["owner"] if o["amount"] > j["pay"]["max"] and j["pay"]["per"] != "none" else OFFER["approve"]): return no("not_allowed")
        if o["by"] == by and not s._alone(j["org"]): return no("own_work")
        if o["until"] < s.today(): return no("expired")
        o.update(ok=by, state="approved"); s.told(a["person"], "offer_ready", j["id"]); return yes(id=i)

    def ask_offer(s, person, i, amount, start, words):
        """The person asks once to change an approved offer; it stays as it is until a new one is made."""
        o = s._of(s.offers, i); a = o and s.app(o["app"])
        if not a or a["person"] != person: return no("not_yours")
        j = s.job(a["job"])
        if o["state"] != "approved" or o["until"] < s.today(): return no("nothing_waiting")
        if o.get("asked"): return no("twice")
        if amount is not None and (j["pay"]["per"] == "none" or not whole(amount, 1)): return no("amount")
        if start is not None and (not day_ok(start) or start < s.today()): return no("start")
        if amount is None and start is None and not words.strip(): return no("words")
        if len(words) > APPLY["ask_most"]: return no("long")
        if contact(words) is not None: return no("contact")
        o["asked"] = {"amount": amount, "start": start, "words": words.strip(), "day": s.today(), "kept": False}; return yes(id=i)

    def keep_offer(s, by, i):
        """The business keeps the offer as it is; to change it somebody makes a new one and a second person says yes."""
        o = s._of(s.offers, i); a = o and s.app(o["app"]); j = a and s.job(a["job"])
        if not a or not s.may(by, j["org"], OFFER["make"]): return no("not_allowed")
        if o["state"] != "approved" or not o.get("asked") or o["asked"]["kept"]: return no("nothing_waiting")
        o["asked"]["kept"] = True; s.told(a["person"], "offer_same", j["id"]); return yes(id=i)

    def answer_offer(s, person, i, ok, share=False):
        """Only the person. share: their checked details may go to the employer's LynkHR."""
        o = s._of(s.offers, i); a = o and s.app(o["app"])
        if not a or a["person"] != person: return no("not_yours")
        if o["state"] != "approved": return no("nothing_waiting")
        if o["until"] < s.today(): o["state"] = "expired"; return no("expired")
        if not ok: o["state"] = "declined"; s._finish(a, person, "withdrawn", None, ""); return yes(id=i)
        j = s.job(a["job"]); o.update(state="accepted", share=share); a["stage"] = "hired"; a["log"].append({"at": s.today(), "by": person, "stage": "hired"})
        if s.hired_in(j["id"]) >= j["places"]: j["state"] = "filled"
        if share: s.hired(o, a, j)
        return yes(id=i)

    # ---- figures
    def answer_rate(s, org):
        t = s.today(); l = [a for a in s.apps if s.job(a["job"])["org"] == org and a["end"] != "withdrawn" and (a["answered"] is not None or a["due"] < t)]
        return sum(a["answered"] is not None and a["answered"] <= a["due"] for a in l) * 100 // len(l) if len(l) >= APPLY["rate_from"] else None

    def figures(s, by, org, job=None):
        """Totals for one job or the whole business. Small groups are hidden, and the next smallest with a single one."""
        if not s.may(by, org, ["owner", "manager", "recruiter"]): return None
        l, S, least, ways = [a for a in s.apps if s.job(a["job"])["org"] == org and job in (None, a["job"])], APPLY["stages"], JOBS["figures"]["group_from"], {}
        for a in l: ways[a["way"]] = ways.get(a["way"], 0) + 1
        small = [k for k in ways if ways[k] < least]
        if len(small) == 1:
            more = sorted((k for k in ways if k not in small), key=lambda k: (ways[k], k)); small += more[:1]
        for k in small: ways[k] = None
        def far(a): return max(S.index(x["stage"]) if x["stage"] in S else -1 for x in a["log"])
        took = [days(s.job(a["job"])["opened"], next(x["at"] for x in a["log"] if x["stage"] == "hired")) for a in l if a["stage"] == "hired"]
        return {"all": len(l), "from": ways, "reached": {st: sum(far(a) >= k for a in l) for k, st in enumerate(S)}, "daysToYes": middle(took)}

    def pay_guide(s, title, country, currency, per):
        """What people were paid in jobs like this one, from real jobs only: an estimate, or None when there are too few."""
        G, t, k = JOBS["pay_guide"], s.today(), key(title)
        l = [j for j in s.jobs if j["opened"] is not None and j["state"] != "removed" and days(j["opened"], t) <= G["days"] and j["country"] == country and j["pay"]["currency"] == currency and j["pay"]["per"] == per and key(j["title"]) == k]
        if len(l) < G["jobs_from"] or len({j["org"] for j in l}) < G["businesses_from"]: return None
        mid = sorted((j["pay"]["min"] + j["pay"]["max"] + 1) // 2 for j in l); return {"low": mid[0], "middle": middle(mid), "high": mid[-1], "jobs": len(l)}

    # ---- in the open (JOBS "public"; the same as ts/src/jobsopen.ts): every field is named one by one, never copied whole
    def page(s, i):
        j = s.job(i); o = j and s.org(j["org"]); t = s.today()
        if not j or not j["opened"] or j["state"] == "removed" or (j["staffFirst"] is not None and t <= j["staffFirst"]): return {"state": "none"}
        if j["state"] != "open" or j["last"] < t: return {"state": "paused" if j["state"] == "paused" and j["last"] >= t else "ended", "title": j["title"], "org": o["name"]}
        same = ("title", "words", "client", "kind", "where", "country", "town", "pay", "must", "nice", "langs", "hours", "start", "last", "opened", "places", "blind", "permit", "access", "abroad")
        return {"state": "open", "job": copy.deepcopy({**{k: j[k] for k in same}, "org": o["name"], "checked": o["checked"], "asks": [q["text"] for q in j["asks"]], "answerDays": o["answerDays"], "rate": s.answer_rate(j["org"])})}

    # ---- keeping
    def save(s): return copy.deepcopy({k: getattr(s, k) for k in s.KEPT})
    def load(s, x):
        for k in s.KEPT: setattr(s, k, copy.deepcopy(x[k]))
        return s
