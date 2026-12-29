#!/usr/bin/env python3
"""LynkJobs' shared cases for the person's side (section 8B): walks core/jobseek.py through months of looking for work, steps chosen by a
fixed dice, and writes every step with its answer to contract/vectors/jobseek.v1.json. ts/test/jobseekvectors.test.ts takes the same steps.

    python3 tools/jobseek_vectors.py            writes the file
    python3 tools/jobseek_vectors.py --check    fails when it is stale"""
import json
import os
import random
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import jobs as J  # noqa: E402
from core import jobseek as K  # noqa: E402
from tools.jobs_vectors import CONTACT, STAFF, START, draft  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "jobseek.v1.json")
SKILLS = ["Baking", "baking", "TILL", "Food  Safety", "Driving"]


def walk(seed, steps):
    r, at, told = random.Random(seed), {"now": START}, []
    H = J.Jobs(STAFF, lambda: at["now"], plan=lambda org: {"openJobs": None, "contacts": 4 if org == "duo" else None}, told=lambda *a: told.append(list(a))); S = K.Seek(H, told=lambda *a: told.append(list(a)))
    log, people = [], [f"p{n}" for n in range(9)] + ["una-owner"]
    def do(name, *args):
        a = json.loads(json.dumps(args)); x = getattr(H, name[2:])(*a) if name.startswith("H.") else getattr(S, name)(*a); log.append({"at": at["now"], "do": name, "with": list(args), "is": x}); return x
    spot = lambda: r.choice([None, {"lat": 1_000_000 + r.randint(-90_000, 90_000), "lon": 30_000_000 + r.randint(-90_000, 90_000)}])  # noqa: E731
    for o in ("una", "duo", "solo"): do("H.add_org", {"id": o, "name": o.title(), "country": "RW"}); do("H.set_checked", o, o != "solo", [])
    def look():
        p = spot(); x = {"words": r.choice(["", "bak", "BÄCK", "una bread"]), "kinds": r.choice([[], ["full_time"]]), "remote": r.random() < .2}
        for k, v in (("country", "RW"), ("by", "2027-02-01"), ("hours", 30), ("pay", {"least": 4000, "currency": "USD", "per": "month"}), ("permit", True), ("access", ["ramp"]), ("today", True), ("where", ["on_site", "hybrid"]), ("fresh", 7), ("checked", True), ("org", "una"), ("easy", True)):
            if r.random() < .1: x[k] = v
        if r.random() < .4: x["sort"] = r.choice(["best", "near", "new", "pay"])
        if p: x["near"] = p; x["within"] = r.choice([5_000, 12_000])
        return x
    for _ in range(steps):
        k, who = r.random(), r.choice(people); org = r.choice(["una", "una", "duo", "solo"]); boss = r.choice([f"{org}-owner", f"{org}-recruiter"]) if org != "solo" else "solo"
        if k < .12:
            start = r.choice([None, "2027-01-20", "2026-12-29"]); x = do("H.write", f"{org}-recruiter" if org != "solo" else "solo", org, draft(r, free=True, spot=spot(), start=start, hours=r.choice([20, 40, None]), permit=r.random() < .5, access=r.choice([[], ["ramp"]]), featuredTo=r.choice([None, None, "2027-01-15"]), langs=r.choice([[], ["en"], ["fr"]])))
            if x["ok"]: do("H.open", f"{org}-owner" if org != "solo" else "solo", x["id"])
        elif k < .22:
            do("keep", {"person": who, "name": r.choice(["Ama", "Bo", " "]) if r.random() < .3 else "Ama", "school": r.choice(["", "Town"]), "skills": r.sample(SKILLS, r.randint(0, 3)), "langs": r.choice([["en"], ["en", "fr"]]), "note": r.choice(["Hello", r.choice(CONTACT)]), **({"past": [{"kind": r.choice(["work", "school"]), "what": "Baker", "where": "Town", "from": "2020-01-01", "to": r.choice([None, "2022-01-01", "2019-01-01"]), "words": ""}]} if r.random() < .3 else {}), **({"speak": {r.choice(["en", "fr"]): r.choice(["good", "first", "best"])}} if r.random() < .3 else {}), "country": r.choice(["RW", "KE", "rw"]), "spot": spot(), "far": r.choice([None, 9_000]),
                        "kinds": r.choice([[], ["full_time", "part_time"]]), "remote": r.random() < .5, "pay": r.choice([None, {"least": 3000, "currency": "USD", "per": "month"}]), "from": r.choice([None, "2027-01-10", "soon"]), "hours": r.choice([None, 30]), "permits": ["RW"], "access": r.choice([[], ["ramp"]]), "open": r.choice(J.JOBS["seeker"]["open_to"]), "hide": r.choice([[], ["una"]]), "worksAt": r.choice([None, "una"])})
        elif k < .3: do("find", look(), r.choice([None, who]))
        elif k < .38: do("fit", who, r.choice(H.jobs)["id"] if H.jobs else "zz"); do("for_me", who)
        elif k < .42: do("save_job", who, r.choice(H.jobs)["id"] if H.jobs else "zz", r.random() < .7)
        elif k < .44: do("hide", who, r.choice(H.jobs)["id"] if H.jobs else "zz", r.random() < .7); do("never", who, r.choice(["una", "duo", "zz"]), r.random() < .5)
        elif k < .49: do("alert", who, look(), r.choice(["day", "day", "week", "hour"]))
        elif k < .495 and S.alerts: a = r.choice(S.alerts); do("often", r.choice([a["person"], who]), a["id"], r.choice(["day", "week"]))
        elif k < .5 and S.alerts: a = r.choice(S.alerts); do("stop", r.choice([a["person"], who]), a["id"])
        elif k < .53: do("ring")
        elif r.random() < .05:
            who = r.choice([y["person"] for y in S.profiles] or [who])
            mine = [y["id"] for y in S.shown if y["person"] == who]; x = do("show", who, {"what": r.choice(["Bread for a wedding", "Bread for a wedding", " "]), "words": r.choice(["Forty loaves", "Forty loaves", "", "Call 0788 123 456"]), "link": r.choice(["", "", "https://bread.example/a", "https://bread.example/work?p=1", "http://bread.example", "https://a@bread.example", "https://bread.example/ä"])}, r.choice(mine + ["zz"]) if mine and r.random() < .4 else None)
            for n in range(r.choice([1, 1, 5])): do("show_pic", who, x.get("id") or r.choice(mine or ["zz"]), f"pic{n}", r.random() < .85)
            do("gives", who); do("unshow", r.choice(people), r.choice(S.shown)["id"]) if S.shown and r.random() < .3 else None
        elif k < .55:
            to = r.choice(people); x = do("ask_ref", who, to, r.choice(["Bo L.", ""]) if r.random() < .2 else "Bo L.", r.choice(["My first manager", "Call 0788 123 456"]))
            if x["ok"]: do("say_ref", r.choice([to, who]), x["id"], r.random() < .8, r.choice(["Always on time.", ""])); do("say_ref", to, x["id"], True, "Always on time."); do("gives", who); do("end_ref", r.choice([to, who, "zz"]), x["id"]) if r.random() < .3 else None
        elif k < .6: do("people", boss, org, {"skills": r.sample(SKILLS, r.randint(0, 1)), **({"country": "RW"} if r.random() < .3 else {})})
        elif k < .68: do("write", boss, org, r.choice(list(S.keys.values()) or ["zz"]), r.choice(["Come and bake with us", "Come and bake with us", " ", "Call 0788 123 456"]))
        elif k < .73 and S.notes: n = r.choice(S.notes); do("say", r.choice([n["person"], who]), n["id"], r.random() < .6); do("answered", boss, org)
        elif k < .83:
            fix = r.choice(S.lines)["id"] if S.lines and r.random() < .2 else None; do("confirm", {"person": who, "kind": r.choice(J.JOBS["passport"]["kinds"][:4] + ["job"]), "what": r.choice(["Baker", "Baking", " Till "]), "from": r.choice(["2025-01-01", "2026-03-01"]), "to": r.choice([None, "2026-06-01", "2024-01-01"]), "by": f"{org}-owner" if org != "solo" else "solo", "org": org, "proof": r.choice(["employer", "employer", "school"]), "fixes": fix})
        elif k < .86 and S.lines: l = r.choice(S.lines); do("wrong", l["person"], l["id"], r.choice(["It was longer", ""])); do("passport", l["person"])
        elif k < .9 and S.lines:
            l = r.choice(S.lines); x = do("share", r.choice([l["person"], who]), r.choice(["Bank", " "]) if r.random() < .3 else "Bank", [l["id"]], r.choice([7, 90, 91]))
            if x["ok"]: do("shared", x["id"], r.choice(["Bank", "Other"]))
            if r.random() < .3 and S.shares: y = r.choice(S.shares); do("unshare", y["person"], y["id"]); do("shared", y["id"], "Bank")
        elif k < .95: do("rate", who, org, r.randint(1, 6), r.choice(["", "Fair hours", "Good team"])); do("rating", org); do("reply", f"{org}-owner" if org != "solo" else "solo", org, r.choice(["Fair hours", "Good team"]), r.choice(["Thank you", ""]))
        elif k < .96: do("gives", who); do("forget", who) if r.random() < .3 else None
        else: at["now"] += r.randint(1, 30) * 43_200
    for w in people[:5]:
        for o in (None, "best", "near", "new", "pay"): do("find", {"sort": o, "near": {"lat": 1_000_000, "lon": 30_000_000}} if o else {}, w)
    for p in people: do("rate", p, "una", 4, "Fair hours")
    do("rating", "una"); do("reply", "una-owner", "una", "Fair hours", "Thank you"); do("rating", "una")
    return {"seed": seed, "steps": log, "told": told, "end": S.save()}


def main(argv):
    text = json.dumps({"version": 1, "staff": STAFF, "walks": [walk(n, 300) for n in range(1, 7)]}, ensure_ascii=False, separators=(",", ":")) + "\n"
    if "--check" in argv:
        with open(OUT, encoding="utf-8") as f: same = f.read() == text
        print("jobseek vectors: " + ("ok" if same else "stale, run python3 tools/jobseek_vectors.py")); return 0 if same else 1
    with open(OUT, "w", encoding="utf-8") as f: f.write(text)
    print(f"wrote {OUT} ({len(text) // 1024} KB)"); return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
