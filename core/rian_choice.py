"""Which LynkRian model answers (owner, 25 December 2026; catalog/rian-choice.v1.json): the smallest that can, on the customer's own machines
first; what counts, the meter, the owner's controls, the ceiling and the off switches; and the check of every figure before it is shown.

The Python reference; ts/src/rianchoice.ts must agree on every case of contract/vectors/rian-choice.v1.json (python3 tools/rian_choice_vectors.py)."""
import json, os, re

from core import rian

_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(_ROOT, "catalog", "rian-choice.v1.json"), encoding="utf-8") as _f:
    CHOICE = json.load(_f)
P = CHOICE["plans"]


# ---- off switches and the owner's controls ----
def switched_off(off, model, ask):
    """off: ["all", "model:volt", "lang:sw", "country:RW", "skill:document"]. Zap is never off."""
    if model == "zap":
        return False
    return any(x in off for x in ("all", f"model:{model}", f"lang:{ask['lang']}", f"country:{ask['country']}", f"skill:{ask['kind']}"))


def control_set(rules, plan, role, name, value):
    """The owner sets one control, only where the plan holds it. value: on is yes or no, person_day a whole number or None, the rest lists."""
    if role != "owner":
        return {"ok": False, "why": "role"}
    if name not in P["max"]["controls"]:
        return {"ok": False, "why": "unknown"}
    if name not in P[plan]["controls"]:
        return {"ok": False, "why": "plan"}
    fits = type(value) is bool if name == "on" else value is None or type(value) is int and value >= 0 if name == "person_day" else isinstance(value, list) and all(isinstance(v, str) for v in value)
    if not fits:
        return {"ok": False, "why": "value"}
    rules[name] = value
    return {"ok": True}


def controlled(rules, plan, person, kind):
    """Why the owner's controls refuse this person this subject, or None. A control the plan no longer holds does not apply."""
    r = {k: v for k, v in rules.items() if k in P[plan]["controls"]}
    if r.get("on") is False:
        return "off_by_owner"
    if person["role"] != "owner":
        if person["role"] in r.get("roles_off", []) or person["branch"] in r.get("branches_off", []):
            return "not_for_you"
        if kind in r.get("subjects_off", []):
            return "not_this_subject"
        if r.get("person_day") is not None and person["today"] >= r["person_day"]:
            return "your_day_is_used"
    return None


# ---- who answers ----
def choose(ask, now):
    """ask: {"zap": what Zap said, "kind", "pages", "lang", "country", "clear", "asked_back", "unsure": the models that were unsure already, "crux": asked for}
    now: {"plan", "off", "rules", "person", "only_here", "online", "flex": languages Flex is open in on this device, "volt": languages, "own":
    {place: [models]} of the customer's machines that answer now, "server": [models], "used": {"volt_day", "crux_month"}, "pack": extra Crux
    questions left, "ceiling": {"limit", "used"}}
    -> {"model", "place", "counts", "why", "do"}; do is "answer", "ask_back" or "stop"; on "stop" Zap's next steps are shown with why."""
    def out(do, model=None, place=None, counts=False, why=None):
        return {"do": do, "model": model, "place": place, "counts": counts, "why": why}
    if ask["zap"] == "sure" and not ask["crux"]:
        return out("answer", "zap", "device")
    plan, why = P[now["plan"]], controlled(now["rules"], now["plan"], now["person"], ask["kind"])
    if why:
        return out("stop", why=why)
    if ask["pages"] > plan["pages"]:
        return out("stop", why="too_long")
    if not ask["crux"] and CHOICE["kinds"][ask["kind"]] == "flex" and "flex" not in ask["unsure"] and ask["pages"] <= CHOICE["flex_pages_max"] and ask["lang"] in now["flex"] and not switched_off(now["off"], "flex", ask):
        return out("answer", "flex", "device")
    model = "crux" if ask["crux"] else "volt"
    if now["only_here"]:
        return out("stop", why="only_here")
    if switched_off(now["off"], model, ask):
        return out("stop", why="paused")
    if ask["lang"] not in now["volt"]:
        return out("stop", why="language")
    if model in ask["unsure"]:
        return out("stop", why="unsure")
    place = next((p for p in CHOICE["own_places"] if model in now["own"].get(p, []) and plan["own_computers"] != 0), None)
    if place:
        return out("answer", model, place)
    if not now["online"]:
        return out("stop", why="offline")
    if model not in now["server"]:
        return out("stop", why="busy")
    if model == "volt" and now["used"]["volt_day"] >= plan["volt_day"]:
        return out("stop", why="day_used")
    if model == "crux" and now["used"]["crux_month"] >= plan["crux_month"] and now["pack"] < 1:
        return out("stop", why="month_used" if plan["crux_month"] else "plan")
    if now["plan"] == "free" and (now["ceiling"]["limit"] is None or now["ceiling"]["used"] >= now["ceiling"]["limit"]):
        return out("stop", why="free_paused")
    if not ask["clear"] and not ask["asked_back"]:
        return out("ask_back", model, "lynkomni_server")
    return out("answer", model, "lynkomni_server", True)


# ---- the meter ----
def new_meter():
    return {"day": None, "volt_day": 0, "month": None, "crux_month": 0, "pack": 0, "seen": []}


def _roll(m, day):
    if m["day"] is None or day > m["day"]:
        m.update(day=day, volt_day=0)
    if m["month"] is None or day[:7] > m["month"]:
        m.update(month=day[:7], crux_month=0)


def count(m, plan, question_id, model, answered, day):
    """Counts one answered question on LynkOmni's server, once. Crux takes the plan's own first, then the extra ones. day: YYYY-MM-DD where the
    business is; a clock set back never gives a day again."""
    _roll(m, day)
    if not answered or question_id in m["seen"] or model not in ("volt", "crux"):
        return False
    m["seen"] = (m["seen"] + [question_id])[-CHOICE["meter"]["seen_max"]:]
    if model == "volt":
        m["volt_day"] += 1
    elif m["crux_month"] < P[plan]["crux_month"]:
        m["crux_month"] += 1
    else:
        m["pack"] = max(0, m["pack"] - 1)
    return True


def meter(m, plan, day):
    """What the screen shows: [{"what", "used", "limit", "left", "renews": "day" | "month" | None, "notice"}]."""
    _roll(m, day)
    rows = [("volt", m["volt_day"], P[plan]["volt_day"], "day")]
    if P[plan]["crux_month"]:
        rows.append(("crux", m["crux_month"], P[plan]["crux_month"], "month"))
    out = [{"what": w, "used": u, "limit": n, "left": max(0, n - u), "renews": r, "notice": u * 10000 >= n * CHOICE["meter"]["notice_bp"]} for w, u, n, r in rows]
    if m["pack"]:
        out.append({"what": "crux_extra", "used": None, "limit": None, "left": m["pack"], "renews": None, "notice": False})
    return out


# ---- every figure, before it is shown ----
_SUM = re.compile(r"\{\{([^{}]*)\}\}")
_QUOTE = re.compile(r'"([^"]{3,})"|“([^”]{3,})”|«([^»]{3,})»')


_WORD = re.compile(r"[^\W\d_]+")


_SIGNS = "[$\u00a2-\u00a5\u058f\u060b\u09f2\u09f3\u0e3f\u17db\u20a0-\u20cf]|(?:[\u0621-\u064a]\\.){1,2}[\u0621-\u064a]\\.?"   # the signs of money: €, $, د.ك.


def _sum_in(text, known, allowed, decimal):
    """(value, unit) of what a model wrote between the braces: a clean sum, or one with its thousands marks, its currency or its own result
    after "=" still in it ("186,500 RWF - 142,000 RWF = 44,500 RWF"), which is worked out again. (None, "") when it is no such sum."""
    text = rian.digits(text)
    thousands = decimal == "," and re.search(r"(?<![0-9.,])[1-9][0-9]{0,2}\.[0-9]{3}(?![0-9])", text) or rian.unsure(text, decimal)   # there 1.000 is a thousand, or nobody knows
    v = None if thousands else rian.work_out(text, known, allowed)
    if v is not None:
        return v, ""
    text = re.sub("[\u200e\u200f\u061c\u2066-\u2069]", "", text)
    signs = re.findall(_SIGNS, text.split("=")[0])
    text = re.sub(_SIGNS, " ", text)
    t = re.sub(r"(?<=[0-9\s)])[xX×](?=[0-9\s(])", "*", text.split("=")[0]).replace("÷", "/").replace("−", "-").replace("–", "-")
    names = [w for w in _WORD.findall(re.sub(r"F[0-9]+", " ", t)) if w not in ("up", "down")]
    names += [x.rstrip(".") for x in signs]
    if len(set(names)) > 1:                                                  # two sorts of money are never added
        return None, ""

    def plain(m):
        n = rian.number(m.group(), decimal)
        return "?" if rian.unclear(m.group(), decimal) else m.group() if n is None else rian._plain(n)
    t = rian._NUM.sub(plain, _WORD.sub(lambda m: m.group() if m.group() in ("up", "down", "F") else " ", t))
    v = rian.work_out(t.strip(), known, allowed)
    return (v, names[0] if names else "") if v is not None else (None, "")


_GROUPED = re.compile(r"(?<![0-9.,])[0-9]{1,3}([,.'\u2019\u00a0\u202f ])[0-9]{3}(?![0-9])")


def written(value, sources, decimal="."):
    """A worked-out figure written the way the sources write theirs: 1176000 as 1,176,000 beside 28,000. Plain when they show no such mark or
    group in another way (12,34,567)."""
    text = rian.shown(value)[0]
    whole, dot, part = text.partition(".")
    mark = next((m.group(1) for s in sources for m in _GROUPED.finditer(s["text"]) if m.group(1) != decimal), "")
    if mark and len(whole.lstrip("-")) > 3 and not any(re.search(r"[0-9]" + re.escape(mark) + r"[0-9]{2}" + re.escape(mark) + r"[0-9]{3}", s["text"]) for s in sources):
        whole = re.sub(r"(?<=[0-9])(?=(?:[0-9]{3})+$)", lambda m: mark, whole)
    return whole + (decimal + part if dot else "")


def percents(text, decimal="."):
    """What a percent standing in a text is as a factor: 10% is 0.1, 1.1 and 0.9. Good only inside a sum."""
    return [x for v in rian.percents_in(text, decimal, 1000) for x in (v / 100, 1 + v / 100, 1 - v / 100)]


def found_sum(value, amounts, asked):
    """The one simple sum of two figures that gives a figure the model worked out by itself: "186500 - 142000". None when there is none, when
    several do, or when chance alone could. amounts: every figure the answer stands on; asked: the figures of the person's own words."""
    F = CHOICE["check"]["found"]
    every = sorted(set(amounts))
    if value <= 0 or len(every) > F["figures_max"] or len(rian._plain(value).replace(".", "").strip("0")) < F["digits_min"]:
        return None
    big = [a for a in every if a > 0]
    out = [(a, "+", b) for i, a in enumerate(big) for b in big[i + 1:] if a + b == value] + [(a, "-", b) for a in big for b in big if a - b == value]
    for n in sorted({n for n in asked if n.denominator == 1 and 1 < n <= F["counts_max"]}):
        out += [(n, "*", a) for a in big if a != n and a * n == value] + [(a, "/", n) for a in big if a != n and a / n == value]
    return " ".join((rian._plain(out[0][0]), out[0][1], rian._plain(out[0][2]))) if len(out) == 1 else None


def check(text, sources, subject, known=None, decimal="."):
    """Works out the sums a model wrote between double braces and looks up every other figure and quote. sources: [{"name", "text"}] the answer
    stands on; known: {"F1": Fraction} checked figures its sums may name. {"show": the text or None, "state": "checked" | "not_checked" |
    "held", "yours": whether a figure stands only in the person's own words (the source "you") although there are records or files to look in,
    "figures": [{"value", "from": names or []}], "quotes": [...], "sums": [[what was worked out, its result]]}."""
    stands = [(s["name"], rian.numbers_in(s["text"], decimal)) for s in sources]
    allowed = [v for _, vs in stands for v in vs]
    parts = [v for s in sources for v in percents(s["text"], decimal)]
    bad, worked, sums = [False], [], []
    mine = [v for n, vs in stands if n == "you" for v in vs]
    theirs = [v for n, vs in stands if n != "you" for v in vs]
    look = any(s["name"] not in ("you", "earlier", "answer", "calendar") for s in sources)
    yours = lambda vs: look and any(v in mine and v not in theirs and v not in worked for v in vs)  # noqa: E731
    given, end = [False], [None]

    def work(m):
        step, end[0] = end[0] is not None and text[end[0]:m.start()].strip() == "=", m.end()
        v, unit = _sum_in(m.group(1), known or {}, allowed + worked + parts, decimal)   # a figure just worked out may be used again
        if step and worked:                                                  # the same sum written out once more, a step further ("= {{186500 - 18650}}")
            if v is None:
                v = _sum_in(m.group(1), known or {}, allowed + worked + parts + rian.numbers_in(m.group(1), decimal), decimal)[0]
                v = v if v == worked[-1] else None                           # good only when it comes to what was just worked out
            if v == worked[-1]:
                return "\0"
        how = " ".join(m.group(1).split("=")[0].split())
        alone = rian.numbers_in(how, decimal) if v is None and mine and not re.search(r"[^0-9.,'\u2019\u00a0\u202f ]", how) else []
        if len(alone) == 1:                                                  # only the result stands between the braces
            how = found_sum(alone[0], allowed, mine)
            v = alone[0] if how else None
        if v is None:
            bad[0] = True
            return ""
        given[0] = given[0] or yours(rian.numbers_in(how, "." if alone else decimal))
        worked.append(v)
        near = unit and (text[:m.start()].rstrip().endswith(unit) or text[m.end():].lstrip().startswith(unit))      # it stands beside the braces already
        said = written(v, sources, decimal) + (" " + unit if unit and not near else "")
        sums.append([how, rian.shown(v)[0]])
        return said
    left = _SUM.sub(" ", text)
    show = re.sub(r"\s*=\s*\0", "", _SUM.sub(work, text))
    left = re.sub(r"(?m)^\s*[0-9]{1,2}[.)]\s+", "", left)                     # the numbers of a list are not figures
    figures = [{"value": rian.shown(v)[0], "from": [n for n, vs in stands if v in vs] + (["sum"] if v in worked else [])} for v in rian.numbers_in(left, decimal)]
    # one that nobody can read for sure counts only when it stands there written the same way
    odd = {m.group() for m in rian._NUM.finditer(rian.digits(left)) if rian.unclear(m.group(), decimal)}
    written_so = [(s["name"], {m.group() for m in rian._NUM.finditer(rian.digits(s["text"]))}) for s in sources] if odd else []
    figures += [{"value": x, "from": [n for n, ws in written_so if x in ws]} for x in sorted(odd)]
    if mine and not bad[0]:                                                  # a right sum without its braces is looked for before the answer is held back
        for v, f in zip(rian.numbers_in(left, decimal), figures):
            how = None if f["from"] else found_sum(v, allowed, mine)
            if how:
                f["from"] = ["sum"]
                given[0] = given[0] or yours(rian.numbers_in(how, "."))
                worked.append(v)
                sums.append([how, f["value"]])
    flat = [(s["name"], rian._plain_marks(rian._SPACES.sub(" ", s["text"]))) for s in sources]
    quotes = []
    for m in _QUOTE.finditer(left):
        q = rian._plain_marks(rian._SPACES.sub(" ", next(g for g in m.groups() if g))).strip(" .,;:")
        quotes.append({"value": q, "from": [n for n, t in flat if q in t]})
    loose = [x for x in figures + quotes if not x["from"]]
    given[0] = given[0] or yours(rian.numbers_in(left, decimal))
    if bad[0] or loose and subject in CHOICE["check"]["strict"]:
        return {"show": None, "state": "held", "yours": given[0], "figures": figures, "quotes": quotes, "sums": sums}
    return {"show": show, "state": "not_checked" if loose else "checked", "yours": given[0], "figures": figures, "quotes": quotes, "sums": sums}
