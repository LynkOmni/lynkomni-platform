"""A long document summed up, each point tied to its page (task AST-25; catalog/rian-digest.v1.json). The Python reference; ts/src/riandigest.ts
must agree on every case of contract/vectors/rian-digest.v1.json."""
import json, os, re

from core import rian, rian_chat

_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(_ROOT, "catalog", "rian-digest.v1.json"), encoding="utf-8") as _f:
    DIGEST = json.load(_f)

_DAYS = {w: i for i, words in enumerate(DIGEST["day_words"]) for w in words}
_DAY = re.compile("|".join(rian._start(w) + ("" if rian._UNSPACED.search(w) else r"(?!\w)") for w in sorted(_DAYS, key=lambda w: (-len(w), w))))


def named(text):
    """The days of the week (0 to 6) and the months (7 to 18) a text names, in any finished language."""
    low = "".join(c.lower() if len(c.lower()) == 1 else c for c in text)
    months = [m for m in rian._MONTH.finditer(low) if not (m.group() in rian.D["month_capital"] and text[m.start()].islower())]
    return {_DAYS[m.group()] for m in _DAY.finditer(low)}, {7 + rian._MONTHS[m.group()] for m in months}


def strange_day(own, said):
    """Whether what is said names a day or a month its own text does not: Monday is never Sunday. Only where both name one LynkOmni knows."""
    return any(a and b and not b <= a for a, b in zip(named(own), named(said)))


def start(pages, lang_name, lang="en"):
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
    return {"ok": True, "state": "reading", "lang": lang_name, "own": lang in DIGEST["own_words_langs"], "code": lang, "decimal": decimal, "passages": ps, "at": 0, "tried": 0, "points": [], "dropped": 0, "left_out": held} if ps else {"ok": False, "why": "empty"}


def _part(job):
    return job["passages"][job["at"]:job["at"] + DIGEST["part_passages"]]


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
    job["at"] += DIGEST["part_passages"]
    job["tried"] = 0
    if job["at"] >= len(job["passages"]):
        job["state"] = "done"
    return job


def other_language(text, lang):
    """Whether a sentence holds clearly more small words (the, and, of) of another language than of its own. A language without a list is never judged."""
    small = DIGEST["small_words"]
    said = re.findall(r"[^\W\d_]+", rian._plain_marks(text).lower())
    count = {k: sum(w in ws for w in said) for k, ws in small.items()}
    return lang in small and any(n > count[lang] + 1 for n in count.values())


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
    if any(v not in stands for v in rian.numbers_in(point, job["decimal"])) or rian.strange(point, p["text"], job["decimal"]):
        return None
    whole = rian._SPACES.sub(" ", p["text"])
    at = rian._plain_marks(whole).index(rian._plain_marks(q))
    figures = rian.numbers_in(point, job["decimal"])
    if not job["own"] or other_language(point, job["code"]) or any(v not in figures for v in rian.numbers_in(q, job["decimal"])) or rian.strange(q, point, job["decimal"]) or strange_day(p["text"], point):
        point = ""                                                           # 12 months said as "two years" holds no wrong figure, only a missing one: the document speaks for itself
    return {"point": point, "page": p["page"], "quote": whole[at:at + len(q)], "passage": p["n"]}


def stop(job):
    if job["state"] == "reading":
        job["state"] = "stopped"
    return job


def _unsaid(job, p, quotes):
    """The sentences of a passage that hold a figure and share no word with a quote taken from it."""
    out = []
    for line in p["text"].split("\n"):
        for s in rian_chat.sentences(line, True)[0]:
            s = rian._SPACES.sub(" ", s).strip()
            close = re.search("[\u0e00-\u0eff\u3040-\u30ff\u3400-\u9fff]", s)
            if (rian.numbers_in(s, job["decimal"]) or rian.unsure(s, job["decimal"])) and (close or len(s.split(" ")) >= DIGEST["unsaid_words_min"]) and not any(q in s or s.strip(" .,;:!?\u3002\u061f\u0964") in q for q in quotes):
                out.append({"page": p["page"], "text": s})
    return out


def result(job):
    """The points in the document's order, and what a reader must know about the summary itself: "unsaid" are the sentences read that hold a figure
    and that no point quotes."""
    read = [p for p in job["passages"] if p["n"] <= job["at"]]
    unsaid = [x for p in read for x in _unsaid(job, p, [q["quote"] for q in job["points"] if q["passage"] == p["n"]])]
    return {"state": job["state"], "points": sorted(job["points"], key=lambda p: p["passage"]), "dropped": job["dropped"], "left_out": job["left_out"], "unsaid": unsaid, "read": len(read), "of": len(job["passages"])}
