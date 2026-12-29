"""What a hiring team works with every day, in the cloud (build section 8B; rules in catalog/jobs.v1.json team): the Python twin of ts/src/jobtools.ts on
core/jobs.py. contract/vectors/jobtools.v1.json decides when the two disagree (tools/jobtools_vectors.py). Nothing here moves, hides or ranks anybody."""
import copy

from core.jobs import APPLY, JOB, JOBS, add, contact, key, no, yes

TEAM, ROLES = JOBS["team"], JOBS["roles"]


def tidy_label(s): return " ".join(s.split())


class Hire:
    """H: core.jobs.Jobs. S: whoever can look for people (core/jobseek.py). told(person, what, about) hands a line to the person's own way of hearing."""
    KEPT = ("notes", "labels", "readies", "asks", "templates", "searches", "friends", "asked")

    def __init__(s, H, S, told=lambda *a: None):
        s.H, s.S, s.told = H, S, told
        for k in s.KEPT: setattr(s, k, [])
    def _org(s, app): a = s.H.app(app); j = a and s.H.job(a["job"]); return j["org"] if j else ""
    def _sees(s, by, app): return s.H.view(by, app) is not None
    def _decides(s, by, app): return s.H.may(by, s._org(app), APPLY["decide"])

    # ---- about one person
    def note(s, by, app, words, names=()):
        if not s._sees(by, app): return no("not_allowed")
        if s.H.app(app)["gone"]: return no("gone")
        if not words.strip(): return no("words")
        if len(words) > TEAM["note_most"]: return no("long")
        if by in names or len(set(names)) != len(names) or any(not s._sees(n, app) for n in names): return no("names")
        i = s.H.next("n"); s.notes.append({"id": i, "app": app, "by": by, "at": s.H.now(), "words": words.strip(), "names": list(names)})
        for n in names: s.told(n, "note", app)
        return yes(id=i)
    def unnote(s, by, i):
        if not any(x["id"] == i and x["by"] == by for x in s.notes): return no("not_yours")
        s.notes = [x for x in s.notes if x["id"] != i]; return yes()
    def notes_of(s, by, app): return [copy.deepcopy(x) for x in s.notes if x["app"] == app] if s._sees(by, app) else []
    def label(s, by, app, text, on):
        if not s._decides(by, app): return no("not_allowed")
        t = tidy_label(text); k = key(t); mine = [x for x in s.labels if x["app"] == app]
        if not t or len(t) > TEAM["label_long"]: return no("words")
        if not on: s.labels = [x for x in s.labels if not (x["app"] == app and key(x["text"]) == k)]; return yes()
        if s.H.app(app)["gone"]: return no("gone")
        if any(key(x["text"]) == k for x in mine): return yes()
        every = s.labels_of(s._org(app)); had = next((x for x in every if key(x) == k), None)
        if len(mine) >= TEAM["labels_each"] or (had is None and len(every) >= TEAM["labels_most"]): return no("too_many")
        s.labels.append({"app": app, "text": had if had is not None else t}); return yes()
    def labels_of(s, org): return list(dict.fromkeys(x["text"] for x in s.labels if s._org(x["app"]) == org))

    # ---- ready messages
    def ready(s, by, org, d, i=None):
        if not s.H.may(by, org, APPLY["decide"]): return no("not_allowed")
        had = next((x for x in s.readies if x["id"] == i and x["org"] == org), None) if i is not None else None
        if i is not None and not had: return no("not_yours")
        if not d["name"].strip() or not d["words"].strip() or d["use"] not in TEAM["ready_for"]: return no("words")
        if len(d["words"]) > APPLY["letter_most"]: return no("long")
        if contact(f"{d['name']} {d['words']}") is not None: return no("contact")
        if not had and sum(x["org"] == org for x in s.readies) >= TEAM["ready_most"]: return no("too_many")
        x = {"name": d["name"].strip(), "use": d["use"], "words": d["words"].strip()}
        if had: had.update(x); return yes(id=had["id"])
        n = s.H.next("g"); s.readies.append({"id": n, "org": org, **x}); return yes(id=n)
    def unready(s, by, org, i):
        if not s.H.may(by, org, APPLY["decide"]): return no("not_allowed")
        s.readies = [x for x in s.readies if not (x["id"] == i and x["org"] == org)]; return yes()

    # ---- the questions of an interview
    def questions(s, by, job, l):
        """who: the interviewer who asks it; None: everybody. Never changed once somebody was marked."""
        j = s.H.job(job)
        if not j or not s.H.may(by, j["org"], JOB["write"]): return no("not_allowed")
        if any((s.H.app(x["app"]) or {}).get("job") == job for x in s.H.scored): return no("sealed")
        if len(l) > TEAM["questions_most"]: return no("too_many")
        if any(not q["text"].strip() or len(q["text"]) > TEAM["question_long"] for q in l): return no("words")
        if any(q["who"] is not None and not s.H.may(q["who"], j["org"], ROLES) for q in l): return no("names")
        s.asks = [x for x in s.asks if x["job"] != job] + ([{"job": job, "list": [{"text": q["text"].strip(), "who": q["who"]} for q in l]}] if l else []); return yes()
    def asks_for(s, who, job):
        j = s.H.job(job)
        if not j or not s.H.may(who, j["org"], ROLES): return []
        every = s.H.may(who, j["org"], APPLY["decide"]); x = next((x for x in s.asks if x["job"] == job), None)
        return [dict(q) for q in (x["list"] if x else []) if every or q["who"] in (None, who)]

    # ---- a job from an earlier or a ready one
    def template(s, by, org, name, draft, i=None):
        if not s.H.may(by, org, JOB["write"]): return no("not_allowed")
        had = next((x for x in s.templates if x["id"] == i and x["org"] == org), None) if i is not None else None
        if i is not None and not had: return no("not_yours")
        if not name.strip(): return no("words")
        if not had and sum(x["org"] == org for x in s.templates) >= TEAM["templates_most"]: return no("too_many")
        if had: had.update(name=name.strip(), draft=s._fresh(draft)); return yes(id=had["id"])
        n = s.H.next("t"); s.templates.append({"id": n, "org": org, "name": name.strip(), "draft": s._fresh(draft)}); return yes(id=n)
    def untemplate(s, by, org, i):
        if not s.H.may(by, org, JOB["write"]): return no("not_allowed")
        s.templates = [x for x in s.templates if not (x["id"] == i and x["org"] == org)]; return yes()
    def _fresh(s, d):
        """Its words, pay, skills and questions, with new days; nothing seen by staff first and no paid place."""
        x = {k: copy.deepcopy(v) for k, v in d.items() if k not in ("id", "org", "by", "ok", "state", "opened", "ended", "looked", "featuredTo")}
        return {**x, "start": None, "staffFirst": None, "last": add(s.H.today(), TEAM["template_days"])}
    def start_from(s, by, org, frm):
        if not s.H.may(by, org, JOB["write"]): return None
        j = s.H.job(frm["job"]) if frm.get("job") else None
        d = j if j and j["org"] == org else next((x["draft"] for x in s.templates if x["id"] == frm.get("template") and x["org"] == org), None)
        return s._fresh(d) if d else None

    # ---- finding and sorting
    def jobs_of(s, by, org, d=None):
        d = d or {}
        if not s.H.may(by, org, APPLY["decide"]): return []
        want = key(d.get("words") or "").split(); how = d.get("sort") or "newest"
        l = [j for j in s.H.jobs if j["org"] == org and (not d.get("state") or j["state"] == d["state"]) and all(w in key(" ".join([j["title"], j["town"], j["client"] or "", *j["must"]])) for w in want)][::-1]      # the newest written first, then by what was chosen
        if how == "last": return sorted(l, key=lambda j: j["last"])
        if how == "people": return sorted(l, key=lambda j: -sum(a["job"] == j["id"] and a["end"] != "withdrawn" for a in s.H.apps))
        if how == "title": return sorted(l, key=lambda j: key(j["title"]))
        return sorted(l, key=lambda j: j["opened"] or "9999", reverse=True)
    def people_of(s, by, org, d=None):
        """Only in what this person may see: with hidden names a name finds nobody. Never sorted by how good anybody is."""
        d = d or {}; want = key(d.get("words") or "").split(); how, out = d.get("sort") or "waits", []
        for a in s.H.apps:
            j = s.H.job(a["job"])
            if j["org"] != org or a["gone"] or (d.get("job") and a["job"] != d["job"]) or (d.get("stage") and (a["end"] or a["stage"]) != d["stage"]) or (d.get("label") and not any(x["app"] == a["id"] and x["text"] == d["label"] for x in s.labels)): continue
            v = s.H.view(by, a["id"])
            if not v: continue
            g = v["gave"]; text = key(" ".join([g.get("name", ""), j["title"], *g.get("skills", []), *(f"{x['what']} {x['where']}" for x in g.get("past", [])), g.get("letter", "")]))
            if all(w in text for w in want): out.append((a, key(g.get("name", ""))))
        if how == "newest": out.sort(key=lambda x: x[0]["day"], reverse=True)
        elif how == "name": out.sort(key=lambda x: (not x[1], x[1]))
        elif how == "stage": out.sort(key=lambda x: -APPLY["stages"].index(x[0]["stage"]))
        else: out.sort(key=lambda x: (bool(x[0]["end"]) or x[0]["answered"] is not None, x[0]["due"]))
        return [a for a, _ in out]

    # ---- a kept search for people
    def _fits(s, q): return [p["key"] for p in s.S.people(q["by"], q["org"], {"skills": q["skills"]})]
    def keep_search(s, by, org, name, skills):
        if not s.H.may(by, org, APPLY["decide"]): return no("not_allowed")
        l = [x.strip() for x in skills if x.strip()]
        if not name.strip() or not l: return no("words")
        if sum(x["org"] == org and x["by"] == by for x in s.searches) >= TEAM["searches_most"]: return no("too_many")
        q = {"id": s.H.next("s"), "org": org, "by": by, "name": name.strip(), "skills": l, "seen": [], "told": s.H.today()}; q["seen"] = s._fits(q); s.searches.append(q); return yes(id=q["id"])
    def _search(s, by, i): return next((x for x in s.searches if x["id"] == i and x["by"] == by), None)
    def fresher(s, by, i): q = s._search(by, i); return sum(k not in q["seen"] for k in s._fits(q)) if q else 0
    def open_search(s, by, i):
        q = s._search(by, i)
        if not q: return None
        q["seen"] = s._fits(q); return list(q["skills"])
    def end_search(s, by, i):
        if not s._search(by, i): return no("not_yours")
        s.searches = [x for x in s.searches if x["id"] != i]; return yes()

    # ---- friends of the staff
    def friend_link(s, by, job):
        """One link for each person of the business and job; it only says who sent somebody."""
        j = s.H.job(job)
        if not j or not s.H.may(by, j["org"], ROLES): return no("not_allowed")
        if j["state"] != "open": return no("not_open")
        had = next((x for x in s.friends if x["by"] == by and x["job"] == job and x["app"] is None), None)
        if had: return yes(id=had["code"])
        c = s.H.next("k"); s.friends.append({"code": c, "job": job, "by": by, "app": None}); return yes(id=c)
    def friend_came(s, code, app):
        """Written when an application came through such a link. The colleague has a tie to the person from then on and never marks them."""
        f = next((x for x in s.friends if x["code"] == code and x["app"] is None), None); a = s.H.app(app)
        if not f or not a or a["job"] != f["job"]: return no("gone")
        if a["person"] == f["by"]: return no("own_work")
        if any(x["app"] == app for x in s.friends): return no("twice")
        s.friends.append({**f, "app": app}); s.H.tie(f["by"], app); return yes()
    def sent_by(s, app): return next((x["by"] for x in s.friends if x["app"] == app), None)

    # ---- people without LynkOmni, and people kept for later
    def by_hand(s, by, job, d, answers):
        """Somebody at the counter or by email, only with their yes; the team tells them every answer."""
        j = s.H.job(job)
        if not j or not s.H.may(by, j["org"], APPLY["decide"]): return no("not_allowed")
        if not d["yes"]: return no("no_yes")
        if d["way"] not in TEAM["by_hand"]: return no("words")
        if j["abroad"]: return no("read_abroad")
        gave = {"name": d["name"].strip(), "skills": [x.strip() for x in d["skills"] if x.strip()], "proved": [], "langs": [], "note": d["note"].strip()}
        return s.H.apply(f"hand:{s.H.next('w')}", job, gave, answers, way=d["way"], staff_of=j["org"])
    def tell_them(s, app): a = s.H.app(app); return bool(a) and a["person"].startswith("hand:")
    def ask_kept(s, by, app, job):
        """Asks somebody kept for later whether this job suits them, once for each job."""
        a, j = s.H.app(app), s.H.job(job)
        if not a or not j or j["org"] != s._org(app) or not any(x["id"] == app for x in s.H.pool(by, j["org"])): return no("not_allowed")
        if s.tell_them(app): return no("tell_them")
        shut = s.H.shut(a["person"], job)
        if shut: return no(shut)
        if any(x["job"] == job and (s.H.app(x["app"]) or {}).get("person") == a["person"] for x in s.asked): return no("twice")
        s.asked.append({"app": app, "job": job, "day": s.H.today()}); s.told(a["person"], "kept_job", job); return yes()

    # ---- the parts of the team
    def part(s, by, org, who, part):
        """An owner or a manager gives somebody of the business a part, or takes it away; never their own, never an owner's or a manager's."""
        if not s.H.may(by, org, TEAM["give"]) or by == who["id"]: return no("not_allowed")
        had = next((x for x in s.H.staff if x["id"] == who["id"]), None)
        if had and (had["org"] != org or had["role"] not in TEAM["parts"]): return no("not_allowed")
        if part is not None and part not in TEAM["parts"]: return no("words")
        if part is None and any(not m["off"] and who["id"] in m["panel"] and (m["picked"] is None or m["times"][m["picked"]]["from"] > s.H.now()) for m in s.H.meets): return no("busy")
        s.H.staff = [x for x in s.H.staff if x["id"] != who["id"]] + ([{"id": who["id"], "name": who["name"], "role": part, "org": org}] if part else []); return yes()

    def daily(s):
        """Once a day: what the team wrote about somebody goes with that person's details, and a kept search says when somebody new fits."""
        def gone(app): a = s.H.app(app); return a["gone"] if a else True
        s.notes = [x for x in s.notes if not gone(x["app"])]; s.labels = [x for x in s.labels if not gone(x["app"])]; s.friends = [x for x in s.friends if x["app"] is None or not gone(x["app"])]; s.asked = [x for x in s.asked if not gone(x["app"])]
        n, t = 0, s.H.today()
        for q in s.searches:
            if q["told"] < t and s.fresher(q["by"], q["id"]): q["told"] = t; n += 1; s.told(q["by"], "people_new", q["id"])
        return n

    def save(s): return copy.deepcopy({k: getattr(s, k) for k in s.KEPT})
    def load(s, x):
        for k in s.KEPT: setattr(s, k, copy.deepcopy(x.get(k, [])))
