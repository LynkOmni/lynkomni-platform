"""The differences of core/rian_compare.py said again in plain words (improvement 29; catalog/rian-explain.v1.json). The Python reference;
ts/src/rianexplain.ts must agree on every case of contract/vectors/rian-explain.v1.json."""
import json, os, re

from core import rian, rian_digest

_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(_ROOT, "catalog", "rian-explain.v1.json"), encoding="utf-8") as _f:
    EXPLAIN = json.load(_f)


def may(lang):
    return lang in EXPLAIN["open"]


def start(rows, lang_name, lang="en"):
    """rows: those of compare(). A moved sentence says the same as before, one that tries to give orders is never shown to the model, and a very
    long one is left to itself."""
    take = [i for i, r in enumerate(rows) if r["kind"] != "moved" and not any(rian.orders_in(r.get(k, "")) for k in ("was", "now")) and len(r.get("was", "") + r.get("now", "")) <= EXPLAIN["row_chars_max"]]
    asked = take[:EXPLAIN["rows_max"]]
    return {"state": "asking" if asked else "done", "lang": lang_name, "code": lang, "rows": [{"row": i, "was": rows[i].get("was", ""), "now": rows[i].get("now", "")} for i in asked],
            "was_dec": rian.own_decimal([r.get("was", "") for r in rows]), "now_dec": rian.own_decimal([r.get("now", "") for r in rows]), "at": 0, "tried": 0, "said": {}}


def _part(job):
    return job["rows"][job["at"]:job["at"] + EXPLAIN["at_once"]]


def ask_model(job):
    if job["state"] != "asking":
        return None
    side = lambda x: json.dumps(x, ensure_ascii=False) if x else "(nothing)"  # noqa: E731
    fill = {"changes": "\n".join(f"{n + 1}. first version: {side(r['was'])}\n   second version: {side(r['now'])}" for n, r in enumerate(_part(job))), "lang": job["lang"]}
    return {"system": EXPLAIN["prompt"]["system"], "user": re.sub(r"\{\{(\w+)\}\}", lambda m: fill[m.group(1)], EXPLAIN["prompt"]["part"])}


def _side(job, said, own, other, dec, other_dec):
    """One side's sentence when it is right, "" when that side holds nothing, None when it must not be shown."""
    if not own:
        return ""
    s = rian._SPACES.sub(" ", said).strip() if isinstance(said, str) else ""
    if not s or len(s) > EXPLAIN["side_chars"] or rian_digest.other_language(s, job["code"]) or rian.orders_in(s):
        return None
    there, told, across = rian.numbers_in(own, dec), rian.numbers_in(s, dec), rian.numbers_in(other, other_dec)
    if any(v not in there for v in told) or any(v not in told for v in there if v not in across) or rian.strange(s, own, dec) or any(x not in rian.digits(s + "\n" + other) for x in rian.unsure(own, dec)):
        return None
    if rian_digest.strange_day(own, s):
        return None
    return s


def take(job, reply):
    if job["state"] != "asking":
        return job
    r = rian._json(reply)
    got = r.get("changes")
    job["tried"] += 1
    if not isinstance(got, list) and job["tried"] < EXPLAIN["tries"]:
        return job
    for n, row in enumerate(_part(job)):
        x = next((x for x in got if isinstance(x, dict) and type(x.get("n")) is int and x["n"] == n + 1), None) if isinstance(got, list) else None
        if x is None:
            continue
        was, now = _side(job, x.get("was"), row["was"], row["now"], job["was_dec"], job["now_dec"]), _side(job, x.get("now"), row["now"], row["was"], job["now_dec"], job["was_dec"])
        if was is not None and now is not None and was != now:                # the same words for both sides explain nothing
            job["said"][str(row["row"])] = {"was": was, "now": now}
    job.update(at=job["at"] + EXPLAIN["at_once"], tried=0)
    if job["at"] >= len(job["rows"]):
        job["state"] = "done"
    return job


def stop(job):
    if job["state"] == "asking":
        job["state"] = "stopped"
    return job
