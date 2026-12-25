"""Stories of own apps, run on core/studio.py and kept with every answer (contract/vectors/studio.v1.json). ts/test/studio_same.test.ts runs the same
steps on ts/src/studiolive.ts, so the cloud and a device never disagree. Run after a change to catalog/studio.v1.json or either engine."""
import copy, json, os, random, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from core.studio import Studio, feed, names, problems, value_bad

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "contract", "vectors", "studio.v1.json")
PEOPLE = [{"id": i, "name": i.title(), "role": r, "teams": t} for i, r, t in [("grace", "owner", []), ("ana", "manager", ["floor"]), ("kofi", "accountant", ["office"]), ("lin", "staff", ["floor"]), ("sam", "staff", [])]]
ALL, HANDS = {"owner": "all", "manager": "all", "accountant": "all", "staff": "all"}, ["owner", "manager", "staff"]
f = lambda i, kind, **x: {"id": i, "name": i.title(), "kind": kind, **x}
PLAN = {"tables": [
    {"id": "jobs", "name": "Jobs", "see": {**ALL, "staff": "own"}, "edit": HANDS, "steps": [{"id": "new", "name": "New", "to": ["check"], "who": HANDS, "needs": ["hours"]}, {"id": "check", "name": "Check", "to": ["done", "new"], "who": ["owner", "manager"], "approve": True}, {"id": "done", "name": "Done", "to": [], "who": []}],
     "fields": [f("what", "text", required=True, unique=True), f("customer", "link", to="customer"), f("hours", "number", places=1, min=0, max=400), f("rate", "money", hidden=["staff"]), f("labour", "formula", expr="{hours} * {rate}", money=True, hidden=["staff"]), f("parts", "rollup", **{"from": "parts", "via": "job", "sum": "cost"}),
                f("total", "formula", expr="({labour} + {parts}) * 1.18 - {hours} / 3", money=True, hidden=["staff"]), f("came", "date"), f("went", "date"), f("days", "formula", expr="days({came}, {went})"), f("share", "formula", expr="{parts} / {labour} * 100", places=2, hidden=["staff"]), f("fixer", "person"), f("kind", "choice", choices=["Pump", "Fan"]), f("urgent", "yes_no"), f("count", "rollup", **{"from": "parts", "via": "job"})]},
    {"id": "parts", "name": "Parts", "see": ALL, "edit": HANDS, "steps": [], "fields": [f("name", "text", required=True), f("job", "link", to="jobs", required=True), f("cost", "money", min=0), f("note", "long")]}]}
SUMS = ["({a}+2.5)*-{b}/days({c},{d})", "", "{a}+", "2 3", "{a", "a+1", "days({a})", "({a}", "{a};1", "{a}**2", "1e9", "{A}", " {a} ", "1234567890123456", "--{a}", "days({a},{b}) + 1", "{a}/0", "(" * 45 + "1" + ")" * 45, "1.5.2", "days"]
VALUES = [None, "", 0, -1, 7, 9007199254740992, True, False, "x", "a\nb", "Pump", "2026-02-28", "2026-02-29", "28/02/2026", "é" * 201]


def broken(r):
    """A plan with one or two things wrong, so both engines must name the same mistakes."""
    d = copy.deepcopy(PLAN); F = lambda i, t=0: next(x for x in d["tables"][t]["fields"] if x["id"] == i)
    ways = [lambda: F("labour").update(expr="{total}"), lambda: F("labour").update(expr="{what}*2"), lambda: F("total").pop("hidden"), lambda: F("rate").update(required=True), lambda: F("parts").update(via="name"), lambda: F("customer").update(to="moon"), lambda: d["tables"][0]["steps"][1].update(to=["new"]),
            lambda: F("kind").update(choices=["a", "a"]), lambda: d.update(tables=[]), lambda: d["tables"][1].update(id="jobs"), lambda: d["tables"][1].update(name=" jobs "), lambda: d["tables"][0].update(edit=[]), lambda: d["tables"][1]["see"].update(staff="none"), lambda: F("hours").update(min=9, max=1), lambda: F("hours").update(places=4),
            lambda: F("name", 1).update(name=" "), lambda: F("name", 1).update(id="1x"), lambda: F("days").update(unique=True), lambda: F("cost", 1).update(hidden=["staff"]), lambda: F("rate").update(hidden=["owner"]), lambda: d["tables"][0]["steps"][0].update(who=[]), lambda: d["tables"][0]["steps"][0].update(needs=["total"]), lambda: d["tables"][0]["steps"][0].update(to=["new"]), lambda: F("fixer").update(kind="map"), lambda: d["tables"][1].update(fields=[])]
    try: [w() for w in r.sample(ways, r.choice([1, 1, 2]))]
    except (StopIteration, IndexError): pass
    return d


def story(seed, steps):
    r = random.Random(seed); clock = [0]; heard = []
    def tick(): clock[0] += 1; return clock[0]
    X = Studio(lambda k, who: [{"id": "c1", "name": "Ama"}, *([] if who == "lin" else [{"id": "c2", "name": "Bo"}])] if k == "customer" else [], now=tick); X.people = copy.deepcopy(PEOPLE); X.digits = [0, 2, 3][seed % 3]; X.on = heard.append
    X.may = lambda role, x: role != "staff" or x != "lynkacc"; out = []
    def do(name, *a): out.append(copy.deepcopy([name, list(a), getattr(X, name)(*a)]))
    do("make", "ana", "Repairs", "ui-tool", PLAN); do("send", "a1", "ana"); do("try_out", "a1", "ana"); do("send", "a1", "ana"); do("approve", "a1", "ana"); do("approve", "a1", "grace")
    who = lambda: r.choice(["grace", "ana", "ana", "kofi", "lin", "lin", "sam"]); some = lambda l: r.choice(l) if l else "none"; jobs = lambda: [x["id"] for x in X.rows if x["table"] == "jobs"]
    def job():
        v = {"what": f"Job {r.randrange(60)}", "customer": r.choice(["c1", "c2", None]), "hours": r.choice([None, 25, 7, 401, 133]), "rate": r.choice([4333, 999, 0]), "came": "2026-02-27", "went": r.choice(["2026-03-02", None, "2026-13-01"]), "fixer": r.choice(["lin", "sam", "nobody"]), "kind": r.choice(["Pump", "Lamp"]), "urgent": r.choice([True, False])}
        return {k: v[k] for k in r.sample(sorted(v), r.randrange(1, 5))} | ({"what": v["what"]} if r.random() < .9 else {})
    for n in range(steps):
        k = r.random(); w = who(); i = some([x["id"] for x in X.rows][-14:])
        if k < .2: do("add", "a1", "jobs", w, job())
        elif k < .34: do("add", "a1", "parts", w, {"name": r.choice(["Seal", "Bolt", ""]), "job": some(jobs()[-8:]), "cost": r.choice([1250, 335, 7, -1])})
        elif k < .4: do("add_many", "a1", "jobs", w, [job() for _ in range(3)])
        elif k < .58: v = job() if r.random() < .8 else {"cost": 9}; do("change", i, w, v, r.choice([1, 1, 2, 3, 9]))
        elif k < .62 and jobs(): j = some(jobs()[-14:]); do("change", j, r.choice(["ana", "grace"]), {"hours": r.choice([25, 133, 90]), "kind": r.choice(["Pump", "Fan"])}, r.choice([1, 1, 2, 9])); do("settle", X.clashes[-1]["id"] if X.clashes else 0, r.choice(["ana", "grace"]), "mine")
        elif k < .74: j = some(jobs()[-14:]); do("move", j, w, r.choice(["check", "check", "done", "new"])); x = next((y for y in X.rows if y["id"] == j), None); do("move", j, r.choice(["ana", "grace"]), {"new": "check", "check": r.choice(["done", "new"])}.get(x and x["step"], "new"))
        elif k < .8: do("remove", i, w)
        elif k < .85: do("restore", some([x["id"] for x in X.rows if x["gone"]]), w)
        elif k < .9: do("settle", some([c["id"] for c in X.clashes]) if X.clashes else 0, w, r.choice(["mine", "theirs"]))
        elif k < .94:
            d = copy.deepcopy(PLAN); d["tables"][0]["fields"][2]["max"] = r.choice([400, 100, 20]); d["tables"][0]["see"]["staff"] = r.choice(["all", "own"])
            if r.random() < .2: d["tables"][0]["steps"] = d["tables"][0]["steps"][:2]; d["tables"][0]["steps"][1]["to"] = ["new"]
            do("edit", "a1", w, d); do("try_out", "a1", "ana"); do("send", "a1", "ana"); do(r.choice(["approve", "approve", "back"]), "a1", r.choice(["grace", "ana"]))
        elif k < .97: do("save_space", w, {"name": r.choice(["Floor", "Office", ""]), "items": [{"kind": "service", "id": "lynkacc"}, {"kind": r.choice(["own", "service"]), "id": "a1"}][:r.randrange(3)], "roles": r.choice([[], ["staff"]]), "teams": r.choice([[], ["floor"]]), "people": [], "note": ""} | ({"id": X.spaces[0]["id"]} if X.spaces and r.random() < .5 else {}))
        else: do("drop_space", w, some([x["id"] for x in X.spaces]))
        if n % 12 == 11:
            for p in ("grace", "lin", "kofi"): do("list", "a1", r.choice(["jobs", "parts"]), p, r.choice(["", "job 1", "pump"]), r.random() < .1); do("waiting", p); do("my_spaces", p)
            do("history", i, w)
    return {"digits": X.digits, "steps": out, "heard": heard}


def feeds():
    """What each person's device is told after every few steps, from the mark of the time before."""
    r = random.Random(3); clock = [0]
    def tick(): clock[0] += 1; return clock[0]
    X = Studio(lambda k, who: [{"id": "c1", "name": "Ama"}], now=tick); X.people = copy.deepcopy(PEOPLE); X.digits = 2; steps, out, marks = [], [], {}
    def do(name, *a): steps.append([name, copy.deepcopy(list(a))]); return getattr(X, name)(*a)
    do("make", "ana", "Repairs", "", PLAN); do("try_out", "a1", "ana"); do("send", "a1", "ana"); do("approve", "a1", "grace")
    for n in range(60):
        j = [x["id"] for x in X.rows if x["table"] == "jobs"]; k = r.random(); w = r.choice(["ana", "lin", "sam"])
        if k < .35 or not j: do("add", "a1", "jobs", w, {"what": f"J{n}", "hours": r.randrange(300), "customer": "c1", **({"rate": 500} if w == "ana" else {})})
        elif k < .6: do("add", "a1", "parts", w, {"name": "Seal", "job": r.choice(j), "cost": r.randrange(900)})
        elif k < .8: do("change", r.choice(j), "ana", {"hours": r.randrange(300)}, 99)
        elif k < .9: p = [x["id"] for x in X.rows if x["table"] == "parts"]; p and do("change", r.choice(p), "ana", {"job": r.choice(j)}, 99)
        else: do("remove", r.choice(j), "ana")
        if n % 6 == 5:
            for who in ("grace", "lin", "kofi"): f = feed(X, who, marks.get(who, "")); steps.append(["feed", []]); out.append({"who": who, "mark": marks.get(who, ""), "feed": copy.deepcopy(f)}); marks[who] = f["mark"]
    return {"feed_steps": steps, "feeds": out}


def data():
    r = random.Random(7); plans = [PLAN, *(broken(r) for _ in range(60))]; fields = [{**x, **e} for x in PLAN["tables"][0]["fields"] for e in ({}, {"required": True})]
    return {"$note": "Written by tools/studio_vectors.py from core/studio.py. Never edit by hand.", "people": PEOPLE, "sums": [[x, names(x)] for x in SUMS], "plans": [[p, problems(p)] for p in plans], "values": [[x, [value_bad(x, v) for v in VALUES]] for x in fields], "tried_values": VALUES, "stories": [story(i, 140) for i in range(4)], **feeds()}


if __name__ == "__main__":
    text = json.dumps(data(), ensure_ascii=False, separators=(",", ":")) + "\n"
    if "--check" in sys.argv: sys.exit(0 if open(OUT, encoding="utf-8").read() == text else "contract/vectors/studio.v1.json is out of date: run python3 tools/studio_vectors.py")
    open(OUT, "w", encoding="utf-8").write(text); print("wrote", OUT, len(text) // 1024, "KB")
