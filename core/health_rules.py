"""What a country's law allows in health (MED-02; catalog/health-countries.v1.json, the answers in each country pack's "health").

Only an answer its health lawyer confirmed counts. Anything else has its safe setting, and nothing here ever guesses. A practice place has
every part (law = None), on invented people only. A device reads the same answers: LiveMed.allows in ts/src/medcare.ts."""
import datetime
import functools
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "health-countries.v1.json"), encoding="utf-8") as _f:
    REG = json.load(_f)
RULES = {r["id"]: r for r in REG["rules"]}
MUST = tuple(r["id"] for r in REG["rules"] if r["must"])
ALLOW = tuple(r["id"] for r in REG["rules"] if r["type"] == "yes_no" and not r["must"])
SAFE = {"copy_days": 30, "breach_hours": 72}
EMPTY = {"answers": {r["id"]: None for r in REG["rules"]}, "confirmed": False, "paper": None, "written_by": None, "read_by": None, "day": None,
         "note": "Answered only by this country's health lawyer (ledger item health_country_rules); unknown until then, and the safe setting of catalog/health-countries.v1.json applies."}


def fits(rule, v):
    """Whether an answer has the right kind; None means nobody has answered."""
    if v is None:
        return True
    if rule["type"] == "yes_no":
        return isinstance(v, bool)
    lo, hi = REG["types"][rule["type"]]
    return isinstance(v, int) and not isinstance(v, bool) and lo <= v <= hi


def problems(h):
    """What is wrong with one pack's health part."""
    out = [f"unknown question {k}" for k in h["answers"] if k not in RULES] + [f"no line for {k}" for k in RULES if k not in h["answers"]]
    out += [f"{k}: not a {RULES[k]['type']}" for k, v in h["answers"].items() if k in RULES and not fits(RULES[k], v)]
    if h["confirmed"]:
        if not h["paper"]:
            out.append("confirmed without the lawyer's paper")
        if not h["written_by"] or not h["read_by"] or h["written_by"] == h["read_by"]:
            out.append("two different people write and read the answers")
        try:
            datetime.date.fromisoformat(h["day"] or "")
        except ValueError:
            out.append("confirmed without its day")
    elif any(v is not None for v in h["answers"].values()):
        out.append("an answer that nobody confirmed")
    return out


def law(h):
    """The confirmed answers of a pack, and only those. A part that is not right counts as not answered."""
    return {} if not h or not h.get("confirmed") or problems(h) else {k: v for k, v in h["answers"].items() if v is not None}


@functools.lru_cache(maxsize=None)
def _pack(country):
    with open(os.path.join(ROOT, "contract", "country-packs", f"{country}.json"), encoding="utf-8") as f:
        return json.load(f)


def of_country(country):
    return law(_pack(country).get("health"))


def adult_age(country):
    a = (_pack(country).get("storefront") or {}).get("age_of_majority")
    return a if isinstance(a, int) and 18 <= a <= 30 else 18


def allows(x, what):
    """x is the country's confirmed answers, or None in a practice place."""
    if what not in ALLOW:
        raise KeyError(what)
    return x is None or x.get(what) is True


def number(x, what):
    return (x or {}).get(what, SAFE.get(what))


def missing(x):
    """The must questions that still wait for the lawyer."""
    return [k for k in MUST if k not in (x or {})]


def may_open(x, here):
    """Whether a real patient's record may be opened: None, or why not. here: LynkOmni stores health records inside this country."""
    if missing(x):
        return "not_confirmed"
    if not x["electronic_only"] or not x["electronic_signature"]:
        return "paper_needed"
    return "store_needed" if x["stays_in_country"] and not here else None


def _add_years(day, years):
    d = datetime.date.fromisoformat(day)
    try:
        return d.replace(year=d.year + years)
    except ValueError:                                                   # 29 February in a year without one: the day after
        return datetime.date(d.year + years, 3, 1)


def _born(b):
    """A birth day, or the last day of the year when only the year is known: the later one, so a record is never deleted too early."""
    b = str(b or "")
    try:
        return datetime.date.fromisoformat(b).isoformat() if len(b) == 10 else f"{int(b):04d}-12-31" if len(b) == 4 and b.isdecimal() and int(b) else None
    except ValueError:
        return None


def keep_until(x, last, born):
    """The first day a record may be deleted, or None while that is not known. last: the day of the newest entry (YYYY-MM-DD)."""
    years, age, b = (x or {}).get("record_keep_years"), (x or {}).get("child_keep_age"), _born(born)
    if years is None or age is None:
        return None
    adult = _add_years(last, years)
    if b is None:                                                        # nobody wrote a birth day: counted as born on the day of the last entry
        b = last
    return max(adult, _add_years(b, age)).isoformat()


def decides_alone(x, born, today, adult=18):
    """Whether a young person decides alone who sees their record. Without a birth day nobody else is given their place."""
    b = _born(born)
    return b is None or today >= _add_years(b, (x or {}).get("child_decides_age", adult)).isoformat()


def look_again(h, today):
    """The lawyer's answers are a year old: a person at LynkOmni is told. Nothing is switched off by it."""
    return bool(h and h.get("confirmed") and h.get("day")) and (datetime.date.fromisoformat(today) - datetime.date.fromisoformat(h["day"])).days >= REG["look_again_days"]
