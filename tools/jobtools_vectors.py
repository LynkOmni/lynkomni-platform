#!/usr/bin/env python3
"""LynkJobs' shared cases for the hiring team's tools (section 8B): walks core/jobtools.py through weeks of hiring, steps chosen by a fixed dice, and
writes every step with its answer to contract/vectors/jobtools.v1.json. ts/test/jobtoolsvectors.test.ts takes the same steps.

    python3 tools/jobtools_vectors.py            writes the file
    python3 tools/jobtools_vectors.py --check    fails when it is stale"""
import json
import os
import random
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import jobs as J  # noqa: E402
from core import jobseek as K  # noqa: E402
from core import jobtools as T  # noqa: E402
from tools.jobs_vectors import CONTACT, STAFF, START, draft  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "jobtools.v1.json")
NAMES, SKILLS, LABELS = ["Áma Boateng", "Bo Lind", "Cara M.", "Dev"], ["Baking", "Till", "Driving"], ["Second shop", "second  Shop", "Good bread", "x" * 41, " "]


def walk(seed, steps):
    r, at, told = random.Random(seed), {"now": START}, []; tell = lambda *a: told.append(list(a))  # noqa: E731
    H = J.Jobs(STAFF, lambda: at["now"], plan=lambda org: {"openJobs": None}, told=tell); S = K.Seek(H, told=tell); W = T.Hire(H, S, told=tell)
    log, people = [], [f"p{n}" for n in range(6)] + ["una-interviewer"]
    def do(name, *args):
        on, call = (H, name[2:]) if name.startswith("H.") else (S, name[2:]) if name.startswith("S.") else (W, name)
        a = json.loads(json.dumps(args)); x = getattr(on, call)(*a); x = [y["id"] for y in x] if name in ("jobs_of", "people_of") else x; log.append({"at": at["now"], "do": name, "with": list(args), "is": x}); return x
    for o in ("una", "duo"): do("H.add_org", {"id": o, "name": o.title(), "country": "RW"}); do("H.set_checked", o, True, [])
    def job(title, **more):
        x = do("H.write", "una-recruiter", "una", draft(r, title=title, words="You bake bread.", town=r.choice(["Lakeside", "Riverside"]), pay={"min": 1000, "max": 2000, "currency": "USD", "per": "month"}, must=r.sample(SKILLS, r.randint(0, 2)), nice=[], free=True, asks=[], staffFirst=None, criteria=["Baking test"], last=J.add(H.today(), 60), **more)); do("H.open", "una-owner", x["id"]); return x["id"]
    jobs = [job(t) for t in ("Baker", "Night baker", "Étal helper")]
    team = [x["id"] for x in STAFF if x["org"] == "una"]
    who = lambda: r.choice(team + ["duo-owner"]) if r.random() < .5 else "una-recruiter"  # noqa: E731
    for _ in range(steps):
        k = r.random(); open_ = [a for a in H.apps if not a["gone"]]; a = r.choice(open_)["id"] if open_ else "zz"; j = r.choice(jobs)
        if k < .12: p = r.choice(people); do("H.apply", p, j, {"name": r.choice(NAMES), "skills": r.sample(SKILLS, r.randint(0, 2)), "proved": [], "langs": [], "note": "", **({"letter": "I bake at night"} if r.random() < .3 else {})}, {})
        elif k < .22: do("H.move", "una-recruiter", a, r.choice(["seen", "shortlisted", "interview"])); do("H.not_chosen", "una-owner", r.choice(open_)["id"], "not_reached", "") if open_ and r.random() < .3 else None
        elif k < .3: do("note", who(), a, r.choice(["Calm and clear", "Calm and clear", " "]), r.sample(team, r.choice([0, 0, 1, 2]))); do("notes_of", who(), a)
        elif k < .32 and W.notes: do("unnote", who(), r.choice(W.notes)["id"])
        elif k < .4: do("label", who(), a, r.choice(LABELS), r.random() < .8); do("labels_of", "una")
        elif k < .46: do("ready", who(), "una", {"name": r.choice(["Kind no", "Kind no", ""]), "use": r.choice(["not_chosen", "write", "other"]), "words": r.choice(["Thank you for coming", "Thank you for coming", CONTACT[0]])}, r.choice(W.readies)["id"] if W.readies and r.random() < .4 else None)
        elif k < .47 and W.readies: do("unready", who(), "una", r.choice(W.readies)["id"])
        elif k < .52: do("questions", who(), j, [{"text": r.choice(["How do you plan a night?", "How do you plan a night?", " "]), "who": r.choice([None, "una-interviewer", "duo-owner" if r.random() < .3 else "una-interviewer"])} for _ in range(r.choice([0, 1, 2, 3]))]); do("asks_for", who(), j)
        elif k < .56: x = do("template", who(), "una", r.choice(["Baker", " "]), H.job(j), r.choice(W.templates)["id"] if W.templates and r.random() < .3 else None); do("start_from", who(), "una", r.choice([{"job": j}, {"template": x.get("id", "zz")}]))
        elif k < .57 and W.templates: do("untemplate", who(), "una", r.choice(W.templates)["id"])
        elif k < .63: do("jobs_of", who(), "una", {"words": r.choice(["", "baker", "etal", "till", "lake"]), "state": r.choice(["", "", "open"]), "sort": r.choice(["newest", "last", "people", "title"])})
        elif k < .73: do("people_of", who(), "una", {"words": r.choice(["", "ama", "bo", "till", "night"]), "stage": r.choice(["", "", "sent", "shortlisted", "not_chosen"]), "label": r.choice(["", "", "Second shop"]), "job": r.choice(["", j]), "sort": r.choice(["waits", "newest", "name", "stage"])})
        elif k < .77: do("S.keep", {"person": r.choice(people), "name": "Ama", "school": "", "skills": r.sample(SKILLS, r.randint(1, 3)), "langs": [], "note": "", "country": "RW", "spot": None, "far": None, "kinds": [], "remote": False, "pay": None, "from": None, "hours": None, "permits": [], "access": [], "open": r.choice(["everyone", "everyone", "nobody"]), "hide": [], "worksAt": None})
        elif k < .8: do("keep_search", who(), "una", r.choice(["Bakers", ""]), r.sample(SKILLS, r.randint(0, 1)))
        elif k < .83 and W.searches: q = r.choice(W.searches); do("fresher", q["by"], q["id"]); do("open_search", r.choice([q["by"], who()]), q["id"]) if r.random() < .4 else None; do("end_search", who(), q["id"]) if r.random() < .15 else None
        elif k < .87: x = do("friend_link", who(), j); do("friend_came", x.get("id", "zz"), a); do("sent_by", a); do("H.apply", r.choice(people), x and j, {"name": "Dev", "skills": [], "proved": [], "langs": [], "note": ""}, {})
        elif k < .9: do("by_hand", who(), j, {"name": r.choice(NAMES + [" "]), "skills": ["Till", " "], "note": "", "way": r.choice(["walk_in", "email", "web"]), "yes": r.random() < .8}, {}); do("tell_them", H.apps[-1]["id"]) if H.apps else None
        elif k < .93 and open_: y = H.app(a); do("H.keep_me", y["person"], a, r.choice([90, 90, 0])); do("ask_kept", who(), a, r.choice(jobs))
        elif k < .95: do("part", r.choice(["una-owner", "una-manager", "una-recruiter"]), "una", {"id": r.choice(["zoe", "una-interviewer", "una-owner"]), "name": "Zoe"}, r.choice(["recruiter", "interviewer", None, "owner"]))
        elif k < .97 and open_: do("H.meet", "una-recruiter", a, [r.choice(team)], [{"from": at["now"] + 3600, "to": at["now"] + 7200}], r.choice([None, {"how": "video", "place": "ignored"}, {"how": "in_person", "place": r.choice(["Lake Road 4", " "])}, {"how": "letter", "place": ""}]))
        elif k < .98: at["now"] += r.randint(1, 9) * 86_400; do("daily")
        else: at["now"] += r.randint(1, 60) * 86_400 if r.random() < .3 else 86_400; do("H.tidy"); do("daily"); jobs.append(job("Baker"))
    return {"seed": seed, "steps": log, "told": told, "end": W.save()}


def main(argv):
    text = json.dumps({"version": 1, "staff": STAFF, "walks": [walk(n, 400) for n in range(1, 7)]}, ensure_ascii=False, separators=(",", ":")) + "\n"
    if "--check" in argv:
        with open(OUT, encoding="utf-8") as f: same = f.read() == text
        print("jobtools vectors: " + ("ok" if same else "stale, run python3 tools/jobtools_vectors.py")); return 0 if same else 1
    with open(OUT, "w", encoding="utf-8") as f: f.write(text)
    print(f"wrote {OUT} ({len(text) // 1024} KB)"); return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
