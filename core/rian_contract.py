"""LynkRian reads the terms of a contract for LynkFiles (catalog/rian-contract.v1.json): the model points at words, LynkOmni finds them in the
document and reads the day, the amount or the number in them itself. The result has the shape LynkAssist's own door takes (ts/src/readlive.ts
RdRead), so the same rules follow: shown with its words, unsure ones agreed by a person, nothing kept before a yes."""
import datetime, json, os, re
from fractions import Fraction

from core import money, rian

_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(_ROOT, "catalog", "rian-contract.v1.json"), encoding="utf-8") as _f:
    RULES = json.load(_f)
_CODE = re.compile(r"(?<![A-Z])(%s)(?![A-Z])" % "|".join(sorted(money.CURRENCIES)))
_STOP = re.compile(r"(?<!\s[0-9])(?<!\s[0-9]{2})(?<!^[0-9])(?<!^[0-9]{2})" "[.!?\u061f\u0964](?= )|[\u3002\uff01\uff1f]")                      # "1. The" and "1.250" end no sentence, "2027. The" does
_SIGNS = {"\u20ac": "EUR"}                                                    # $ and the rest stand for several currencies: never guessed
# A longer unit word may carry a case ending of up to two letters (Tag, Tagen).
_UNIT = {u: re.compile("|".join(rian._start(w) + ("" if rian._UNSPACED.search(w) else r"\w{0,2}(?!\w)" if len(w) > 2 else r"(?!\w)") for w in sorted(ws, key=lambda w: (-len(w), w)))) for u, ws in RULES["units"].items()}


_NEAR = {t: re.compile("|".join(rian._start(rian._plain_marks(w.lower())) for w in ws)) for t, ws in RULES["seek"]["words"].items()}

_PAYS = re.compile("|".join(rian._start(rian._plain_marks(w.lower())) for w in RULES["pays"]["words"]))


def _sentences(text):
    return [s.strip() for s in re.split(r"(?<=[.!?\u061f\u0964])\s+|(?<=[\u3002\uff01\uff1f])|\n", text) if s.strip()]


def pays(sentence):
    """Whether a sentence speaks of paying: "within 14 days" is then no notice."""
    return bool(_PAYS.search(rian._plain_marks(sentence.lower())))


def near(term, text):
    """The sentences of a text that hold a word people use for this term, in any finished language."""
    if term not in _NEAR:
        return []
    return [s for s in _sentences(text) if _NEAR[term].search(rian._plain_marks(s.lower()))]


def _day(y, m, d):
    try:
        return datetime.date(y, m, d).isoformat()
    except ValueError:
        return None


def _nearest(month, day, today):
    """A day written without its year is the one nearest to today."""
    here = datetime.date.fromisoformat(today)
    days = [d for d in (_day(here.year + k, month, day) for k in (1, 0, -1)) if d]
    return min(days, key=lambda d: abs((datetime.date.fromisoformat(d) - here).days), default=None)


def says_days(text):
    """Whether a text speaks of days ("how many days"), in any finished language."""
    return bool(_UNIT["day"].search(rian.digits(text).lower()))


def days_in(text, today=None):
    """Every calendar day written in a text: 1 March 2027, March 1, 2027, 2027-03-01, 1.3.2027 or 2027年3月1日. 03/04/2027 can be two days, so it is none.
    With today, also days without a year: 3 January is then the one nearest to today."""
    t = rian.digits(text)
    low = "".join(c.lower() if len(c.lower()) == 1 else c for c in t)
    out = []
    for m in re.finditer(r"(?<![0-9])([0-9]{4})\s*[-/.\u5e74\ub144]\s*([0-9]{1,2})\s*[-/.\u6708\uc6d4]\s*([0-9]{1,2})(?![0-9])", t):
        out.append(_day(int(m[1]), int(m[2]), int(m[3])))
    for m in re.finditer(r"(?<![0-9.,/-])([0-9]{1,2})\s*([-/.])\s*([0-9]{1,2})\s*\2\s*([0-9]{4})(?![0-9])", t):
        a, b, y = int(m[1]), int(m[3]), int(m[4])
        out.append(_day(y, b, a) if a > 12 or a == b or m[2] == "." else _day(y, a, b) if b > 12 else None)
    for m in rian._MONTH.finditer(low):
        if low[m.start()].isdigit():
            continue                                                          # 3月 stands in the first form
        month = rian._MONTHS[m.group()] + 1
        before, after = re.search(r"(?<![0-9])([0-9]{1,2})(?:er|re|st|nd|rd|th|\u00ba|\u00aa|\u06cc)?[.\s,-]*(?:[^\W\d_]{1,3}\s+)?$", low[max(0, m.start() - 12):m.start()]), low[m.end():m.end() + 24]
        first, x = re.search(r"(?<![0-9])([0-9]{4})\s+$", low[max(0, m.start() - 12):m.start()]), re.match(r"\s+([0-9]{1,2})(?![0-9]|[.,][0-9])", after)
        if first and x:                                                       # "2026 Ukuboza 28", as Kinyarwanda, Pashto and Sindhi write it
            out.append(_day(int(first[1]), month, int(x[1])))
            continue
        y = re.match(r"\w{0,6}[.,\s]*(?:\w{1,3}\s+)?([0-9]{4})(?![0-9])", after)
        if before and y:
            out.append(_day(int(y[1]), month, int(before[1])))
            continue
        x = re.match(r"\w{0,6}[.\s]*([0-9]{1,2})(?:st|nd|rd|th)?[.,\s]+([0-9]{4})(?![0-9])", after)
        if x:
            out.append(_day(int(x[2]), month, int(x[1])))
            continue
        x = today and (before or re.match(r"\w{0,6}[.\s]*([0-9]{1,2})(?:st|nd|rd|th)?\s*(?=$|[.,;:!?)])", after))
        if x:
            out.append(_nearest(month, int(x[1]), today))
    for m in re.finditer(r"(?<![0-9\u5e74\ub144])(?<![\u5e74\ub144]\s)([0-9]{1,2})\s*[\u6708\uc6d4]\s*([0-9]{1,2})\s*[\u65e5\uc77c]", t) if today else ():
        out.append(_nearest(int(m[1]), int(m[2]), today))
    return list(dict.fromkeys(d for d in out if d))


def _with_unit(text, unit, decimal):
    """The whole numbers of a text that stand beside a unit, in either order ("90 days", "siku 90")."""
    t, out = rian.digits(text).lower(), []
    for m in rian._NUM.finditer(t):
        v = rian.number(m.group().rstrip(".,'\u2019"), decimal)
        if v is None or v.denominator != 1:
            continue
        near = _UNIT[unit].match(t[m.end():].lstrip(" \u00a0\u202f-)")) or re.search(r"(?:%s)\s*$" % _UNIT[unit].pattern, t[:m.start()])
        if near:
            out.append(int(v))
    return list(dict.fromkeys(out))


def value_of(term, quote, said, decimal):
    """What LynkOmni itself reads in the words the model pointed at, or None. said only chooses when the words hold several."""
    if term in ("start", "end"):
        found = days_in(quote)
        return found[0] if len(found) == 1 else str(said) if str(said) in found else None
    if term == "notice_days":
        found = _with_unit(quote, "day", decimal)
    elif term == "term_months":
        found = _with_unit(quote, "month", decimal) + [12 * y for y in _with_unit(quote, "year", decimal)]
    elif term == "value":
        codes = set(_CODE.findall(quote)) | {c for s, c in _SIGNS.items() if s in quote}
        v = rian._one_number(str(said), decimal)
        there = rian.numbers_in(quote, decimal)
        if len(codes) != 1 or v is None or v not in there or v <= 0:
            return None
        code = codes.pop()
        minor = v * 10 ** money.CURRENCIES[code]
        return (int(minor), code) if minor.denominator == 1 and minor < 2 ** 53 else None
    elif term == "renewal":
        if said == "manual" and not near(term, quote) and (_with_unit(quote, "day", decimal) or _with_unit(quote, "month", decimal)):
            return None                                                      # days or months with no word of renewal speak of notice, or of looking again
        return said if said in ("auto", "manual") else None
    else:
        return None
    n = rian._one_number(str(said), decimal)
    return found[0] if len(found) == 1 else int(n) if n is not None and n in map(Fraction, found) else None


def start(text, title, us):
    """us: the business's own name, so the other side is the party. Passages that try to give orders are never shown to the model."""
    ps = rian.passages([{"name": "", "text": text}])
    if not ps:
        return {"ok": False, "why": "empty"}
    if len(ps) > rian.D["passages_max"]:
        return {"ok": False, "why": "too_long"}
    shown = [p for p in ps if not rian.orders_in(p["text"])]
    return {"ok": True, "state": "reading" if shown else "done", "text": text, "title": title.strip()[:RULES["title_chars_max"]], "us": us, "decimal": rian.own_decimal([p["text"] for p in ps]),
            "passages": shown, "reading": 0, "at": 0, "found": [], "party": [], "asked": [], "checked": 0, "doubt": [], "seek": []}


def _part(job):
    return job["passages"][job["at"]:job["at"] + RULES["part_passages"]]


def _sentence(text, quote):
    """The whole sentence of a passage that holds the quote: what stands beside a number says what it is."""
    whole = rian._SPACES.sub(" ", text)
    at = whole.index(quote)
    a = max((m.end() for m in _STOP.finditer(whole, 0, at)), default=0)
    b = next((m.start() + 1 for m in _STOP.finditer(whole, max(at, at + len(quote) - 1))), len(whole))
    return whole[a:b].strip()


def _to_check(job):
    """The terms both readings agree on, each with its sentences."""
    out = []
    for term in RULES["check"]["asks"]:
        found = [f for f in job["found"] if f["term"] == term]
        if _agreed(found):
            out.append({"term": term, "words": " / ".join(dict.fromkeys(f["sentence"] for f in found))})
    return out


def _agreed(found):
    return len({json.dumps(f["value"]) for f in found}) == 1 and {f["reading"] for f in found} == set(range(RULES["readings"]))


def ask_model(job):
    if job["state"] == "checking":
        x = job["asked"][job["checked"]]                                     # one term at a time: a small model loses its way in a list
        fill = {"words": json.dumps(x["words"], ensure_ascii=False), "ask": RULES["check"]["asks"][x["term"]]}
        return {"system": RULES["prompt"]["system"], "user": re.sub(r"\{\{(\w+)\}\}", lambda m: fill[m.group(1)], RULES["check"]["prompt"])}
    if job["state"] == "seeking":
        fill = {"passages": "\n".join(f"[{p['n']}] {' '.join(near(job['seek'][0], p['text'])) or p['text']}" for p in _part(job)), "ask": RULES["seek"]["asks"][job["seek"][0]], "term": job["seek"][0]}
        return {"system": RULES["prompt"]["system"], "user": re.sub(r"\{\{(\w+)\}\}", lambda m: fill[m.group(1)], RULES["seek"]["prompt"])}
    if job["state"] != "reading":
        return None
    ps = _part(job) if not job["reading"] else _part(job)[::-1]              # the second reading meets the passages in another order
    fill = {"passages": "\n".join(f"[{p['n']}] {p['text']}" for p in ps), "us": job["us"]}
    return {"system": RULES["prompt"]["system"], "user": re.sub(r"\{\{(\w+)\}\}", lambda m: fill[m.group(1)], RULES["prompt"]["part"])}


def take(job, reply):
    if job["state"] == "checking":
        r, x = rian._json(reply), job["asked"][job["checked"]]
        said = rian._plain_marks(rian._SPACES.sub(" ", r["from"])).strip(" .,;:\"'") if isinstance(r.get("from"), str) else ""
        if r.get("answer") != "yes" or not said or said not in rian._plain_marks(x["words"]):   # a yes counts only with words that stand there
            job["doubt"].append(x["term"])
        job["checked"] += 1
        if job["checked"] >= len(job["asked"]):
            job["state"] = "done"
        return job
    if job["state"] not in ("reading", "seeking"):
        return job
    got = rian._json(reply).get("terms")
    for x in got if isinstance(got, list) else []:
        if not isinstance(x, dict) or not isinstance(x.get("quote"), str) or not isinstance(x.get("term"), str) or job["state"] == "seeking" and x["term"] != job["seek"][0]:
            continue
        q = rian._SPACES.sub(" ", x["quote"]).strip(" \"'\u201c\u201d")
        p = rian._named(_part(job), x.get("passage"), lambda p: rian._plain_marks(q) in rian._plain_marks(rian._SPACES.sub(" ", p["text"]))) if q and len(q) <= RULES["quote_chars_max"] else None  # noqa: B023  used at once
        if p is None:
            continue
        whole = rian._SPACES.sub(" ", p["text"])
        at = rian._plain_marks(whole).index(rian._plain_marks(q))
        q = whole[at:at + len(q)]
        if x["term"] == "party":
            name = rian._SPACES.sub(" ", str(x.get("value", ""))).strip()
            if name and len(name) <= RULES["party_chars_max"] and name in q and name.lower() != job["us"].lower():
                job["party"].append(name)
        elif x["term"] in RULES["fields"]:
            v = value_of(x["term"], q, x.get("value"), job["decimal"])
            said = _sentence(p["text"], q)
            if v is not None and not (x["term"] == "notice_days" and pays(said)):
                job["found"].append({"reading": job["reading"], "term": x["term"], "value": list(v) if isinstance(v, tuple) else v, "quote": q, "sentence": said})
    job["at"] += RULES["part_passages"]
    if job["at"] >= len(job["passages"]):
        job["at"] = 0
        if job["state"] == "seeking":
            job["seek"].pop(0)
        else:
            job["reading"] += 1
    if job["reading"] >= RULES["readings"] and job["state"] == "reading":
        job["seek"] = [t for t in RULES["seek"]["asks"] if not any(f["term"] == t for f in job["found"])]   # left out by both: asked for once more, alone
        job["state"] = "seeking"
    if job["state"] == "seeking" and not job["seek"]:
        job["asked"] = _to_check(job)
        job["state"] = "checking" if job["asked"] else "done"
    return job


def result(job):
    """The shape of ts/src/readlive.ts RdRead. A term two readings found once and the same is sure; every other one waits for a person."""
    fields = {}
    for term in RULES["fields"]:
        found = [f for f in job["found"] if f["term"] == term]
        if not found:
            continue
        values = [json.dumps(f["value"]) for f in found]
        best = max(dict.fromkeys(values), key=values.count)
        one = next(f for f in found if json.dumps(f["value"]) == best)
        sure = _agreed(found) and term not in RULES["always_a_person"] and term not in job["doubt"]
        bp = RULES["sure_bp"] if sure else RULES["unsure_bp"]
        if term == "value":
            fields["value"], fields["currency"] = ({"value": v, "sure": bp, "quote": one["quote"]} for v in one["value"])
        else:
            fields[term] = {"value": one["value"], "sure": bp, "quote": one["quote"]}
    names = job["party"]
    if "start" in fields and "end" in fields and fields["end"]["value"] <= fields["start"]["value"]:
        if fields["end"]["value"] == fields["start"]["value"] or fields["start"]["sure"] >= RULES["sure_bp"] > fields["end"]["sure"]:
            del fields["end"]                                                # one day read as both is the first; or the first day is checked: a day before it is the day of signing or of another contract
        else:
            fields["start"]["sure"] = fields["end"]["sure"] = RULES["unsure_bp"]   # one of the two is another day of the contract
    if "start" not in fields and "end" not in fields:                         # neither day was read: a sentence with two days in it probably names both, and the person says so
        two = next((s for p in job["passages"] for s in _sentences(p["text"]) if len(days_in(s)) == 2), "")
        for term, day in zip(("start", "end"), sorted(days_in(two))):
            fields[term] = {"value": day, "sure": RULES["unsure_bp"], "quote": two[:RULES["quote_chars_max"]]}
    out = {"text": job["text"], "title": job["title"], "party": max(dict.fromkeys(names), key=names.count) if names else "", "fields": fields}
    left = {t: s for t in _NEAR if t not in fields for s in [next((s for p in job["passages"] for s in near(t, p["text"])), "")] if s}
    return {**out, "near": {t: s[:RULES["quote_chars_max"]] for t, s in left.items()}} if left else out   # nobody read it, but a sentence speaks of it: the person sees it


def read(text, title, us, model):
    """model(system, user) -> text, on the business's own computer or LynkOmni's server. An RdRead, or None when nothing can be read."""
    job = start(text, title, us)
    while job["ok"] and (p := ask_model(job)) is not None:
        take(job, model(p["system"], p["user"]))
    return result(job) if job["ok"] else None
