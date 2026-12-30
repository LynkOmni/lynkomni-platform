#!/usr/bin/env python3
"""Tries LynkRian Crux on a real open model running on this computer, with the hard questions of tools/assist/crux_tasks.v1.json, and
writes a report. A plain ask of the same model (no checks) runs beside it, to show what Crux adds.
  python3 tools/assist/crux_try.py PORT MODEL REPORT.json [SET] [SECOND_PORT]   (SECOND_PORT: another maker's model, for the careful tries)"""
import json, os, sys, time
from fractions import Fraction

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, ROOT)
from core import rian as R  # noqa: E402
from services.rian_runner import LocalModel, Pair  # noqa: E402


def same(want, got):
    """A percent may come as 35 or as 0.35: both are the same share."""
    return got == want or got == want / 100


def judge(task, ans):
    """right: every expected thing found; wrong: an answered figure that is not expected; else unsure."""
    figures = [Fraction(e) for e in task["expect"] if e and e.replace(".", "").isdigit()]
    words = [e for e in task["expect"] if e and not e.replace(".", "").isdigit()]
    if task["expect"] == [None]:
        return "wrong" if any(a["outcome"] == "answered" for a in ans["asks"]) else "right"
    if len(ans["asks"]) == len(task["expect"]) > 1:                          # one entry for each thing asked, in the same order
        each = [judge({"expect": [e], "decimal": task.get("decimal", ".")}, {"asks": [a]}) for e, a in zip(task["expect"], ans["asks"])]
        return "wrong" if "wrong" in each else "unsure" if "unsure" in each else "right"
    found = set()
    for a in ans["asks"]:
        if a["outcome"] != "answered":
            continue
        if "value" in a:
            hit = [f for f in figures if same(f, a["exact"])]
            if not hit:
                return "wrong"
            found.update(hit)
        else:
            found.update(w for w in words if w in a["quote"])
            found.update(f for f in figures if f in R.numbers_in(a["quote"], task.get("decimal", ".")))
    return "right" if len(found) == len(set(figures) | set(words)) else "unsure"


def plain(model, task):
    docs = "\n\n".join(d["text"] for d in task["docs"])
    return model({"kind": "plain", "try": 0, "system": "Answer the question from the documents.", "user":
                  f"{docs}\n\nQuestion: {task['question']}\n\nReply as JSON: {{\"answer\":\"only the final answer; a number without unit; or not in the documents\"}}"})


def plain_right(task, text):
    v = R.number(str(R._json(text).get("answer", "")).rstrip("% "), ".")
    figures = [Fraction(e) for e in task["expect"] if e and e.replace(".", "").isdigit()]
    if len(task["expect"]) > 1 or task["expect"] != [None] and not figures:
        return None                                                          # two answers or one in words: read by a person
    return ("not in" in text.lower()) if task["expect"] == [None] else v is not None and same(figures[0], v)


def main(port, name, path, only=None, second=None, effort=None, brief=0):
    with open(os.path.join(ROOT, "tools", "assist", "crux_tasks.v1.json"), encoding="utf-8") as f:
        name_of, _, share = (only or "").partition("-")                          # ninth-1of2: the first half of a set, for a machine that stops early
        tasks = [t for t in json.load(f)["tasks"] if not only or t["set"] == name_of]
        if share:
            k, n = map(int, share.split("of"))
            tasks = tasks[k - 1::n]
    rows = []
    for t in tasks:
        model = first = LocalModel(int(port), effort=effort, brief=int(brief))   # effort and brief: how a model may think before it answers
        if second:
            model = Pair(first, LocalModel(int(second), brief=int(brief)))
        job = R.start(t["question"], t["docs"], "free_test_machine", decimal=t.get("decimal"), testing=True, home=R.home_decimal(t.get("lang", "en")))
        said, bare = [], model
        def model(p):  # the sums and what changes hands, for whoever reads the log
            r = bare(p)
            if p["kind"] in ("sum", "side", "side_shop", "rest", "choose", "back"):
                j = R._json(r)
                said.append(f"{p['kind']}: " + (str(j.get("sum") or j.get("missing") or r[-120:]) if p["kind"] in ("sum", "rest", "choose") else str(j.get("right")) + " " + str(j.get("why"))[:200] if p["kind"] == "back" else f"{j.get('gives')} > {j.get('gets')}"))
            return r
        t0 = time.time()
        R.run(job, model)
        ans = R.answer(job)
        for a in ans["asks"]:
            if "value" in a:
                best = [x["key"] for x in next(x for x in job["asks"] if x["ask"] == a["ask"])["tries"] if x.get("sum") == a["sum"]][0]
                a["exact"] = Fraction(best)
        verdict = judge(t, ans)
        for a in ans["asks"]:
            a.pop("exact", None)
        secs, tok = round(time.time() - t0), dict(bare.tokens)
        p = plain(first, t)
        rows.append({"id": t["id"], "verdict": verdict, "seconds": secs, "tokens": tok, "answer": ans, "facts": job["facts"], "plain": p, "plain_right": plain_right(t, p), "tries": [[x["key"] for x in a["tries"]] for a in job["asks"]]})
        print(t["id"], verdict, secs, "s", tok, "| plain:", plain_right(t, p), p[:100].replace("\n", " "), flush=True)
        for a in ans["asks"]:
            print("   ", {k: a.get(k) for k in ("ask", "outcome", "value", "unit", "sum", "quote", "agreed", "tries")}, flush=True)
        print("    figures:", [(f["value"], f["name"], f["passage"]) for f in job["facts"]], "tries:", rows[-1]["tries"], flush=True)
        print("    said:", said, flush=True)
    for part in sorted({t["set"] for t in tasks}):
        ids = {t["id"] for t in tasks if t["set"] == part}
        print("SET", part, {v: sum(r["verdict"] == v for r in rows if r["id"] in ids) for v in ("right", "unsure", "wrong")}, "plain right", sum(bool(r["plain_right"]) for r in rows if r["id"] in ids))
    total = {v: sum(r["verdict"] == v for r in rows) for v in ("right", "unsure", "wrong")}
    with open(path, "w", encoding="utf-8") as f:
        json.dump({"model": name, "total": total, "rows": rows}, f, ensure_ascii=False, indent=1)
    print("TOTAL", total, "plain right", sum(bool(r["plain_right"]) for r in rows), "of", sum(r["plain_right"] is not None for r in rows))


if __name__ == "__main__":
    if len(sys.argv) not in (4, 5, 6):
        sys.exit(__doc__)
    main(*sys.argv[1:])
