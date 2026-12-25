"""A long document summed up, each point tied to its page (task AST-25; catalog/rian-digest.v1.json). The Python reference; ts/src/riandigest.ts
must agree on every case of contract/vectors/rian-digest.v1.json."""
import json, os, re

from core import rian

_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(_ROOT, "catalog", "rian-digest.v1.json"), encoding="utf-8") as _f:
    DIGEST = json.load(_f)


def start(pages, lang_name):
    """pages: the text of each page, or of each part where a file has no pages. Passages that try to give orders are left out."""
    ps, held, texts = [], 0, []
    for n, text in enumerate(pages):
        for p in rian.passages([{"name": "", "text": text}]):
            texts.append(p["text"])
            if rian.orders_in(p["text"]):
                held += 1
            else:
                ps.append({"n": len(ps) + 1, "page": n + 1, "text": p["text"]})
    decimal = rian.own_decimal(texts)
    if len(ps) > rian.D["passages_max"]:
        return {"ok": False, "why": "too_long"}
    return {"ok": True, "state": "reading", "lang": lang_name, "decimal": decimal, "passages": ps, "at": 0, "tried": 0, "points": [], "dropped": 0, "left_out": held} if ps else {"ok": False, "why": "empty"}


def _part(job):
    return job["passages"][job["at"]:job["at"] + rian.D["chunk_passages"]]


def ask_model(job):
    """The next prompt, or None when the document is read or stopped."""
    if job["state"] != "reading":
        return None
    fill = {"passages": "\n".join(f"[{p['n']}] {p['text']}" for p in _part(job)), "lang": job["lang"], "most": str(DIGEST["points_per_part"])}
    return {"system": DIGEST["prompt"]["system"], "user": re.sub(r"\{\{(\w+)\}\}", lambda m: fill[m.group(1)], DIGEST["prompt"]["part"])}


def take(job, reply):
    """The points of one part, after looking each up. A reply that is no list at all is asked for once more."""
    if job["state"] != "reading":
        return job
    r = rian._json(reply)
    job["tried"] += 1
    if not isinstance(r.get("points"), list) and job["tried"] < DIGEST["tries"]:
        return job
    part = _part(job)
    for x in (r.get("points") if isinstance(r.get("points"), list) else [])[:DIGEST["points_per_part"]]:
        p = _checked(job, part, x) if isinstance(x, dict) else None
        if p is None:
            job["dropped"] += 1
        elif len(job["points"]) < DIGEST["points_max"] and all(q["quote"] != p["quote"] for q in job["points"]):
            job["points"].append(p)
    job["at"] += rian.D["chunk_passages"]
    job["tried"] = 0
    if job["at"] >= len(job["passages"]):
        job["state"] = "done"
    return job


def _checked(job, part, x):
    if not isinstance(x.get("point"), str) or not isinstance(x.get("quote"), str):
        return None
    point = rian._SPACES.sub(" ", x["point"]).strip()
    q = rian._SPACES.sub(" ", x["quote"]).strip(" .,;:…\"'“”‘’")
    close = re.search("[\u0e00-\u0eff\u3040-\u30ff\u3400-\u9fff]", q)            # writing without spaces has no words to count
    short = len(q) < 6 if close else len(q.split(" ")) < DIGEST["quote_words_min"]
    if not point or short or len(point) > DIGEST["point_chars"] or len(q) > DIGEST["quote_chars_max"]:
        return None
    p = rian._named(part, x.get("passage"), lambda p: rian._plain_marks(q) in rian._plain_marks(rian._SPACES.sub(" ", p["text"])))
    if p is None:
        return None
    stands = rian.numbers_in(p["text"], job["decimal"])
    if any(v not in stands for v in rian.numbers_in(point, job["decimal"])):
        return None
    whole = rian._SPACES.sub(" ", p["text"])
    at = rian._plain_marks(whole).index(rian._plain_marks(q))
    return {"point": point, "page": p["page"], "quote": whole[at:at + len(q)], "passage": p["n"]}


def stop(job):
    if job["state"] == "reading":
        job["state"] = "stopped"
    return job


def result(job):
    """The points in the document's order, and what a reader must know about the summary itself: "unsaid" are the pages read that hold figures and
    have no point."""
    read = [p for p in job["passages"] if p["n"] <= job["at"]]
    said = {p["page"] for p in job["points"]}
    pages = sorted({p["page"] for p in read if rian.numbers_in(p["text"], job["decimal"])} - said)
    return {"state": job["state"], "points": sorted(job["points"], key=lambda p: p["passage"]), "dropped": job["dropped"], "left_out": job["left_out"], "unsaid": pages, "read": len(read), "of": len(job["passages"])}
