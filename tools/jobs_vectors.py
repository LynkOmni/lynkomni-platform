#!/usr/bin/env python3
"""LynkJobs' shared cases (section 8B): walks core/jobs.py through many days of hiring, steps chosen by a fixed dice, and writes every
step with its answer to contract/vectors/jobs.v1.json. ts/test/jobsvectors.test.ts takes the same steps on ts/src/jobslive.ts and must
get the same answers and the same records at the end.

    python3 tools/jobs_vectors.py            writes the file
    python3 tools/jobs_vectors.py --check    fails when it is stale"""
import json
import os
import random
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import jobs as J  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "jobs.v1.json")
START = 1_798_545_600   # 29 December 2026, 12:00 UTC
STAFF = [{"id": f"{o}-{r}", "name": r, "role": r, "org": o} for o in ("una", "duo") for r in J.JOBS["roles"]] + [{"id": "solo", "name": "solo", "role": "owner", "org": "solo"}, {"id": "agy", "name": "agy", "role": "manager", "org": "agy"}, {"id": "agy2", "name": "agy2", "role": "owner", "org": "agy"}]
SAYS = {k: "written down" for k in J.JOBS["abroad"]["must_say"]}
CONTACT = ["Call 0788 123 456", "me@bakery.example", "see www.shop.example", "Skilled in ASP.NET", "Pay 1 200 000 a year", "bakery.com", "Good.Bread", "১২৩৪৫৬৭৮৯০", "2024-2026", "+1 200 000 000", "a@b", "node.js", "x.io/jobs"]
KEYS = ["  Café  CRÈME ", "ÉCOLE", "İstanbul", "Straße", "ＦＵＬＬ", "किताब", "عَرَبِيّ"]


def draft(r, **more):
    d = {"title": r.choice(["Baker", "Bäcker", "Cook", "Driver"]), "words": "You bake bread.", "kind": r.choice(["full_time", "part_time", "volunteer"]), "where": r.choice(["on_site", "remote"]), "country": r.choice(["RW", "KE"]), "town": "Riverside", "spot": None,
         "pay": {"min": r.randint(1, 5) * 1000, "max": r.randint(3, 9) * 1000, "currency": "USD", "per": r.choice(["month", "hour"])}, "must": r.sample(["Baking", "Till", "Food safety"], r.randint(0, 2)), "nice": r.sample(["Driving", "baking"], r.randint(0, 1)), "langs": ["en"], "hours": 40, "start": None,
         "asks": r.choice([[], [{"id": "early", "kind": "yes_no", "text": "Can you start early?", "must": "yes"}, {"id": "years", "kind": "number", "text": "How many years?", "must": "2"}], [{"id": "why", "kind": "text", "text": "Why this job?"}], [{"id": "when", "kind": "choice", "text": "When?", "choices": ["day", "night"]}], [{"id": "age", "kind": "number", "text": "Your age?"}]]),
         "criteria": r.choice([[], ["Baking test", "Clean work"]]), "blind": r.random() < .3, "free": r.random() < .95, "places": r.randint(1, 2), "last": "2027-02-15", "staffFirst": r.choice([None, None, None, "2027-01-02"]), "client": None, "abroad": None, "permit": False, "access": []}
    if r.random() < .05: d["pay"] = {"min": 0, "max": 0, "currency": "", "per": "none"}
    if r.random() < .05: d["words"] = r.choice(CONTACT)
    return {**d, **more}


def walk(seed, steps):
    r, at, told = random.Random(seed), {"now": START}, []
    e = J.Jobs(STAFF, lambda: at["now"], plan=lambda org: {"openJobs": 3 if org == "duo" else None}, told=lambda *a: told.append(list(a)))
    log, people = [], [f"p{n}" for n in range(12)]
    def do(name, *args):
        x = getattr(e, name)(*json.loads(json.dumps(args))); log.append({"at": at["now"], "do": name, "with": list(args), "is": x}); return x
    for o in ("una", "duo", "solo", "agy"): do("add_org", {"id": o, "name": o.title(), "country": "RW", "agency": o == "agy", **({"answerDays": 7} if o == "una" else {})}); do("set_checked", o, o != "solo", ["RW", "KE"] if o == "agy" else [])
    some = lambda l, k="id": r.choice(l)[k] if l else "zz"  # noqa: E731
    who = lambda: r.choice(STAFF)["id"]  # noqa: E731
    def own(job):
        j = e.job(job); return r.choice([p["id"] for p in STAFF if j and p["org"] == j["org"]] or [who()]) if r.random() < .9 else who()
    note = "I have baked bread every single morning since I was young."
    for _ in range(steps):
        k = r.random()
        if k < .1:
            org = r.choice(["una", "una", "duo", "solo", "agy"]); more = {"client": r.choice(["Halden", None])} if org == "agy" else {}
            if org == "agy" and r.random() < .5: more["abroad"] = {"from": "KE", "says": SAYS, "lang": "en"}
            do("write", r.choice([p["id"] for p in STAFF if p["org"] == org]), org, draft(r, **more))
        elif k < .2: i = some(e.jobs); do("open", own(i), i)
        elif k < .22: i = some([j for j in e.jobs if j["state"] == "waiting"]); do("looked", i, "staff", r.random() < .8)
        elif k < .24: i = some(e.jobs); do("pause", own(i), i, r.random() < .5)
        elif k < .26: i = some(e.jobs); do("change", own(i), i, r.choice([{"places": 3}, {"last": "2027-03-01"}, {"words": "New words."}, {"last": "2029-01-01"}]))
        elif k < .28: i = some(e.jobs); do("close", own(i), i)
        elif k < .5:
            i = some([j for j in e.jobs if j["state"] == "open"]); j = e.job(i) or {"asks": []}; ans = {}
            for q in j["asks"]: ans[q["id"]] = r.choice({"yes_no": ["yes", "no"], "number": ["1", "3", "x"], "text": [note, "I like it"], "choice": ["day", "never"]}[q["kind"]])
            do("apply", r.choice(people + [""]), i, {"name": r.choice(["Ama", "Bo", " "]) if r.random() < .3 else "Ama", "school": "Town school", "skills": r.sample(["baking", "TILL", "Food  Safety"], r.randint(0, 3)), "proved": [], "langs": ["en"], "note": r.choice([note, "Hello"])}, ans, r.choice(J.APPLY["ways"][:3]), None, r.choice([None, "una"]), "en")
        elif k < .7:
            a = r.choice(e.apps) if e.apps else {"id": "zz", "job": "zz", "stage": "sent"}; S = J.APPLY["stages"]; do("move", own(a["job"]), a["id"], S[min(S.index(a["stage"]) + r.choice([1, 1, 1, 2]), 5)])
        elif k < .74: a = r.choice(e.apps) if e.apps else {"id": "zz", "job": "zz"}; do("not_chosen", own(a["job"]), a["id"], r.choice(J.APPLY["reasons"]), r.choice(["", "Thank you", "Call 0788 123 456"]))
        elif k < .76: a = r.choice([x for x in e.apps if x["end"] == "not_chosen"] or [{"id": "zz", "person": "p1", "job": "zz"}]); do("ask_second", a["person"], a["id"]); do("second_look", own(a["job"]), a["id"], r.random() < .5, r.choice(["Read again", ""]))
        elif k < .77: a = r.choice(e.apps) if e.apps else {"id": "zz", "person": "p1"}; do("withdraw", r.choice([a["person"], "p1"]), a["id"])
        elif k < .78: a = r.choice(e.apps) if e.apps else {"id": "zz", "person": "p1"}; do("keep_me", a["person"], a["id"], r.choice([0, 30, 400]))
        elif k < .84:
            a = r.choice([x for x in e.apps if x["stage"] == "interview" and not x["end"]] or [{"id": "zz", "job": "zz", "person": "p1"}]); t = at["now"] + r.randint(1, 60) * 1800
            x = do("meet", own(a["job"]), a["id"], sorted({own(a["job"]) for _ in range(2)}), [{"from": t, "to": t + r.choice([1800, 3600, 60])}, {"from": t + 7200, "to": t + 9000}])
            if x["ok"]: do("times", a["person"], x["id"]); do("pick", a["person"], x["id"], r.choice([0, 1, 2]))
        elif k < .9:
            m = r.choice([x for x in e.meets if x["picked"] is not None] or [{"app": "zz", "panel": ["solo"]}])
            for p in m["panel"]: do("mark", p, m["app"], [r.randint(1, 5), r.randint(1, 6)]) if r.random() < .9 else do("tie", p, m["app"])
        elif k < .95:
            a = r.choice([x for x in e.apps if x["stage"] == "offer" and not x["end"]] or [{"id": "zz", "job": "zz", "person": "p1"}]); x = do("offer", own(a["job"]), a["id"], r.randint(1, 10) * 1000, "2027-04-01")
            if x["ok"]: do("approve_offer", own(a["job"]), x["id"]); do("answer_offer", a["person"], x["id"], r.random() < .8, r.random() < .5)
        elif k < .952: do("remove", some(e.jobs), "safety")
        else: at["now"] += r.randint(1, 40) * 7200
        if r.random() < .05: do("tidy")
        if e.apps and r.random() < .1: a = r.choice(e.apps); do("view", own(a["job"]), a["id"]); do("misses", a["id"]); do("signs", a["id"]); do("score", a["id"])
    for o in ("una", "duo"): do("figures", f"{o}-owner", o); do("figures", f"{o}-interviewer", o); do("answer_rate", o)
    for t in ("Baker", "bäcker", "Cook"): do("pay_guide", t, "RW", "USD", "month")
    at["now"] += 400 * 86400; do("tidy")
    return {"seed": seed, "steps": log, "told": told, "end": {k: v for k, v in e.save().items() if k not in ("n", "staff")}}


def build():
    return {"version": 1, "staff": STAFF, "contact": [[x, J.contact(x)] for x in CONTACT], "keys": [[x, J.key(x)] for x in KEYS], "walks": [walk(n, 260) for n in range(1, 7)]}


def main(argv):
    text = json.dumps(build(), ensure_ascii=False, separators=(",", ":")) + "\n"
    if "--check" in argv:
        with open(OUT, encoding="utf-8") as f: same = f.read() == text
        print("jobs vectors: " + ("ok" if same else "stale, run python3 tools/jobs_vectors.py")); return 0 if same else 1
    with open(OUT, "w", encoding="utf-8") as f: f.write(text)
    print(f"wrote {OUT} ({len(text) // 1024} KB)"); return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
