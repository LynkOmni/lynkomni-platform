#!/usr/bin/env python3
"""LynkJobs' shared cases for paid work (section 8B): walks core/jobwork.py through months of freelance work, shifts and agencies, steps chosen
by a fixed dice, and writes every step with its answer to contract/vectors/jobwork.v1.json. ts/test/jobworkvectors.test.ts takes the same steps.

    python3 tools/jobwork_vectors.py            writes the file
    python3 tools/jobwork_vectors.py --check    fails when it is stale"""
import json
import os
import random
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import jobs as J  # noqa: E402
from core import jobwork as K  # noqa: E402
from tools.jobs_vectors import CONTACT, STAFF, START, draft  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "jobwork.v1.json")
SHARE, HOUR, DAY = 500, 3600, 86_400


def walk(seed, steps):
    r, at, told, asked = random.Random(seed), {"now": START}, [], []
    H = J.Jobs(STAFF, lambda: at["now"], plan=lambda org: {"openJobs": None}); W = K.Work(H, SHARE, ask=lambda d: asked.append(dict(d)), told=lambda *a: told.append(list(a)))
    log, people = [], [f"p{n}" for n in range(6)]
    def do(name, *args):
        a = json.loads(json.dumps(args)); x = getattr(H, name[2:])(*a) if name.startswith("H.") else getattr(W, name)(*a); log.append({"at": at["now"], "do": name, "with": list(args), "is": x}); return x
    for o in ("una", "duo", "solo", "agy"): do("H.add_org", {"id": o, "name": o.title(), "country": "RW", "agency": o in ("agy", "duo")}); do("H.set_checked", o, o != "solo", ["RW"] if o in ("agy", "duo") else [])
    jobs = []
    for _ in range(3):
        x = do("H.write", "una-recruiter", "una", draft(r, title="Baker", words="You bake bread.", kind="full_time", pay={"min": 1000, "max": 2000, "currency": "USD", "per": "month"}, must=["Baking"], nice=[], free=True, asks=[], staffFirst=None)); do("H.open", "una-owner", x["id"]); jobs.append(x["id"])
    terms = lambda: {"what": r.choice(["Shop photos", "Shop photos", " "]) if r.random() < .2 else "Shop photos", "currency": r.choice(["USD"] * 9 + ["usd"]), "parts": [{"name": f"Part {n + 1}", "amount": r.choice([1, 333, 10_010, 99_999, 0 if r.random() < .1 else 5_000]), "due": r.choice([None, "2027-02-01"])} for n in range(r.randint(0 if r.random() < .1 else 1, 3))], "lookDays": r.choice([3, 7, 14, 30, 2])}  # noqa: E731
    who = lambda: r.choice(people + ["una-owner"])  # noqa: E731
    for _ in range(steps):
        k = r.random(); live = [y for y in W.works if y["state"] != "ended"]; w = r.choice(live or W.works) if W.works else None; m = r.randrange(len(w["miles"])) if w else 0
        if .11 <= k < .17 and len(live) > 5: k = .2 + r.random() * .5                       # a few agreements that go all the way, not many that never start
        if .3 <= k < .73 and r.random() < .8:                                               # mostly a part that this step is for
            fit = ("planned",) if k < .4 else ("held", "changes") if .52 <= k < .6 else ("delivered",) if .6 <= k < .67 else ("held", "delivered") if .67 <= k < .69 else ("argued",) if .69 <= k < .72 else ("held",)
            l = [(y, z) for y in live for z, x in enumerate(y["miles"]) if x["state"] in fit and not x["asked"] and (k >= .4 or y["state"] == "agreed")]
            if l: w, m = r.choice(l)
        if .73 <= k < .76: w = next((y for y in W.works if y["state"] == "ended" and len(y["ratings"]) < 2), w)
        i = w["id"] if w else "zz"; c, d = (w["client"], w["worker"]) if w else ("p0", "p1"); side = lambda a: a if r.random() < .9 else who()  # noqa: E731
        if k < .04: do("need", who(), {"what": r.choice(["Photos of bread", CONTACT[0], ""]), "currency": "USD", "last": r.choice(["2027-02-01", "2026-01-01"])})
        elif k < .09: do("bid", who(), r.choice(W.briefs)["id"] if W.briefs else "zz", r.choice([5000, 0]), r.choice(["Ten photos", CONTACT[1]]))
        elif k < .11 and W.bids: q = r.choice(W.bids); b = W._brief(q["brief"]); do("offers", who(), b["id"]); do("take_bid", side(b["client"]), q["id"])
        elif k < .17: a, b = who(), who(); do("agree", r.choice([a, b, who()]), a, b, terms())
        elif k < .27: do("yes", side(r.choice([c, d])), i, w["version"] if w and r.random() < .9 else 1)
        elif k < .3:
            t = terms()
            if w and r.random() < .7: t = {**w["terms"], "parts": w["terms"]["parts"] + [{"name": "Extra", "amount": 700, "due": None}]}
            do("alter", side(r.choice([c, d])), i, t)
        elif k < .4: do("hold", side(c), i, m)
        elif k < .52:
            q = next(((y, z) for y in W.works for z, x in enumerate(y["miles"]) if x["asked"]), None)
            if q: do("answer", q[0]["id"], q[1], q[0]["miles"][q[1]]["asked"] if r.random() < .95 else "hold", r.random() < .9)
        elif k < .6: do("deliver", side(d), i, m, r.choice(["The photos", "The photos", " "]))
        elif k < .64: do("accept", side(c), i, m)
        elif k < .67: do("changes", side(c), i, m, r.choice(["Brighter please", ""]))
        elif k < .69: do("argue", side(r.choice([c, d])), i, m, r.choice(["Not what we agreed", ""]))
        elif k < .72: do("settle", i, m, {"toWorker": r.choice([0, 1, 333, 200_000]), "client": r.random() < .8, "worker": r.random() < .8, "provider": r.choice([None, "Ann"])})
        elif k < .73: do("give_back", side(d), i, m)
        elif k < .76 and w: do("sums", i); do("rate", side(r.choice([c, d])), i, r.randint(1, 6), r.choice(["", "Good work"])); do("ratings", i)
        elif k < .8:
            f = (at["now"] // DAY + r.randint(0, 2)) * DAY + r.randint(0, 23) * HOUR; org = r.choice(["una", "una", "duo", "solo"]); boss = "solo" if org == "solo" else f"{org}-{r.choice(['owner', 'manager', 'recruiter'])}"
            do("add_shift", boss, org, {"what": r.choice(["Ovens", "Ovens", CONTACT[2]]), "from": f, "to": f + r.choice([4, 6, 8, 13]) * HOUR + r.choice([0, 1200]), "pay": r.choice([999, 1000, 0]) if r.random() < .3 else 1001, "per": r.choice(["hour", "shift"]), "currency": "USD", "way": r.choice(["cash", "provider"]), "places": r.randint(1, 2), **({"lateOff": r.choice([5000, 3333, 10_001])} if r.random() < .5 else {})})
        elif k < .87 and W.shifts: do("take", who(), r.choice(W.shifts[-6:])["id"])
        elif k < .96 and W.takes:
            y = r.choice(W.takes[-8:]); x = W.shift(y["shift"]); boss = f"{x['org']}-owner"; n = r.random()
            if n < .08: do("leave", y["person"], x["id"])
            elif n < .16: do("call_off", boss, x["id"])
            elif n < .7:
                if at["now"] < x["to"] and r.random() < .7: at["now"] = x["to"] + HOUR
                a = x["from"] + r.choice([0, 0, 0, 900]); do("worked", y["person"], x["id"], y["person"], a, x["to"]); do("worked", r.choice([boss, boss, boss, "p0"]), x["id"], y["person"], x["from"], x["to"] - r.choice([0, 1800]))
                if y["state"] == "argued" and r.random() < .6: n = K.minutes(y["mine"]); do("settle_time", boss, x["id"], y["person"], r.choice([n, n - 10, 5]), r.choice(["Both signed the sheet", "Both signed the sheet", ""]))
            elif n < .76: do("settle_time", boss, x["id"], y["person"], r.choice([200, 240, 345, 360]), r.choice(["Both signed the sheet", ""]))
            else: do("pay", boss, x["id"], y["person"]); do("came", r.choice([y["person"], "provider"]), x["id"], y["person"], r.random() < .9)
        elif k < .98: p, j = r.choice(people), r.choice(jobs); a, by = r.choice([("agy", "agy"), ("agy", "agy2"), ("duo", "duo-owner"), ("agy", "una-owner")]); do("say_yes", p, r.choice([a, a, "una"]), j); do("forward", by, a, j, r.choice([p, p, who()]), {"name": "Ama", "skills": ["Baking"], "proved": [], "langs": [], "note": ""}, {})
        else: at["now"] += r.randint(1, 8) * DAY; do("tick")
    return {"seed": seed, "steps": log, "told": told, "asked": asked, "end": W.save()}


def main(argv):
    text = json.dumps({"version": 1, "staff": STAFF, "share_bp": SHARE, "walks": [walk(n, 420) for n in range(1, 7)]}, ensure_ascii=False, separators=(",", ":")) + "\n"
    if "--check" in argv:
        with open(OUT, encoding="utf-8") as f: same = f.read() == text
        print("jobwork vectors: " + ("ok" if same else "stale, run python3 tools/jobwork_vectors.py")); return 0 if same else 1
    with open(OUT, "w", encoding="utf-8") as f: f.write(text)
    print(f"wrote {OUT} ({len(text) // 1024} KB)"); return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
