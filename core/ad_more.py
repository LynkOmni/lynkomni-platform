"""What was still open in LynkAds' figures (ADS piece 13; improvements 26, 52, 102, 121, 131, 133, 142 and 153): the best mix of platforms for a sum of money, a fair
comparison with other shops, what a new customer stays worth, false clicks to ask back, the energy of an ad, and files of other tools. Python reference; ts/src/admore.ts
must agree on contract/vectors/ad-more.v1.json. Whole US cents. Nothing is guessed: too little to say gives None."""
import datetime, json, os, re
from fractions import Fraction as Fr

from core.ad_manage import cells
from core.enterprise import parse_amount, parse_date

R = json.load(open(os.path.join(os.path.dirname(__file__), "..", "catalog", "ad-more.v1.json"), encoding="utf-8"))


def _near(x): x = Fr(x); return (2 * x.numerator + x.denominator) // (2 * x.denominator)


def mix(known, total, least):
    """known: {platform: [spent, results, ...]} from the business's own last days (core/ad_learn.py base). {platform: cents} in all exactly total: a platform gets more the
    less one result costs there, never more than the most for one, never less than the least anybody can spend. None with fewer than two platforms that can be judged."""
    M = R["mix"]; ok = {p: Fr(v[1], v[0]) for p, v in known.items() if v[0] > 0 and v[1] >= M["least_results"]}
    if len(ok) < 2 or total < 2 * least: return None
    for n in range(len(ok), 1, -1):                                                  # the dearest leave until everybody left gets a useful part
        best = sorted(ok, key=lambda p: (-ok[p], p))[:n]; w = sum(ok[p] for p in best); most = max(total * M["most_pct"] // 100, -(-total // n)); out = {p: int(Fr(total) * ok[p] / w) for p in best}
        over = sum(max(0, out[p] - most) for p in best)
        if over: out[best[0]] = most; rest = sum(ok[p] for p in best[1:]); out.update({p: out[p] + int(Fr(over) * ok[p] / rest) for p in best[1:]})
        out[best[-1] if out[best[0]] >= most else best[0]] += total - sum(out.values())
        if min(out.values()) >= least: return out
    return None


def shops(mine, others):
    """What one result costs here beside other shops of the same kind and country. mine and others: [spent, results]. {better, worse, low, high, count}: how many are cheaper or
    dearer, and the middle half in cents; None under five others, or when one of them is so big that the figures would show it."""
    S = R["shops"]; ok = [x for x in others if x[0] > 0 and x[1] > 0]
    if len(ok) < S["least"] or mine[1] <= 0 or mine[0] <= 0 or max(x[0] for x in ok) * 100 > S["biggest_pct"] * sum(x[0] for x in ok): return None
    each = sorted(Fr(s, n) for s, n in ok); own = Fr(mine[0], mine[1]); k = len(each)
    return {"cheaper": sum(e < own for e in each), "dearer": sum(e > own for e in each), "low": _near(each[(k - 1) // 4]), "high": _near(each[k - 1 - (k - 1) // 4]), "count": k}


def worth(orders, today):
    """What a new customer who came by an ad has left the shop after so many days, all their later orders included: {ad: {days: [customers, left for each]}}. orders:
    [{by, who: the shop's own number of the customer, day, left, first}]; only customers whose days are over count, and never fewer than five."""
    out = {}; came = {o["who"]: o for o in sorted(orders, key=lambda o: (o["day"], o["who"])) if o["first"] and o["by"]}
    for n in R["worth"]["days"]:
        sums = {}
        for who, f in came.items():
            if f["day"] + n > today: continue
            s = sums.setdefault(f["by"], [0, 0]); s[0] += 1; s[1] += sum(o["left"] for o in orders if o["who"] == who and f["day"] <= o["day"] < f["day"] + n)
        for ad, (k, v) in sums.items():
            if k >= R["worth"]["least"]: out.setdefault(ad, {})[n] = [k, _near(Fr(v, k))]
    return out


def odd(clicks):
    """Clicks that count as false, by the business's own page: [{id, at: minute, from: a one-way mark of that visit}]. More than three from one mark within ten minutes: the
    first three stay, the others are asked back. Fewer than ten in all are not worth asking. Never anything about a person."""
    C, by, out = R["clicks"], {}, []
    for c in sorted(clicks, key=lambda c: (c["at"], c["id"])):
        seen = by.setdefault(c["from"], []); seen[:] = [m for m in seen if c["at"] - m < C["same_minutes"]]
        if len(seen) >= C["same_most"]: out.append(c["id"])
        else: seen.append(c["at"])
    return sorted(out) if len(out) >= C["least"] else []


def energy(size, seen):
    """About how much energy showing it took, in thousandths of a kWh; size in bytes. An estimate, never a measurement."""
    return _near(Fr(size * seen * R["energy"]["wh_per_gb"], 10 ** 9))


def kept(was, now):
    """An old report beside the same days today: [[platform, spent then, spent now, results then, results now]] for what changed; the old one itself never changes."""
    return [[p, *(was.get(p, [0, 0])[0:1]), now.get(p, [0, 0])[0], was.get(p, [0, 0])[1], now.get(p, [0, 0])[1]] for p in sorted({*was, *now}) if was.get(p, [0, 0]) != now.get(p, [0, 0])]


def _day(s):
    d = parse_date(s[:10].replace("/", "-")); return (datetime.date.fromisoformat(d) - datetime.date(1970, 1, 1)).days if d else None


def foreign(text, today):
    """A file of Google Ads Editor or Meta, by its own column names. [{row, name, words, head, link, total, first, last, wrong}] with one row for each campaign, or None when the
    first line is not such a file. A day's budget is multiplied by the days; without a last day it is said, never guessed."""
    lines = [x for x in text.replace("\r", "").split("\n")]; first_ = next((i for i, x in enumerate(lines) if x.strip()), None)
    if first_ is None: return None
    titles = [re.sub(r"[^a-z0-9]", "", x.lower()) for x in cells(lines[first_])]; col = {}
    for k, names in R["columns"].items():
        if k != "source": col[k] = [i for i, x in enumerate(titles) if x in names]
    if not col["campaign"] or not (col["daily"] or col["whole"] or col["head"]): return None
    out = {}
    for n, line in enumerate(lines[first_ + 1:], first_ + 2):
        if not line.strip(): continue
        x = cells(line); at = lambda k: next((x[i] for i in col[k] if i < len(x) and x[i]), ""); name = at("campaign")  # noqa: E731,B023
        if not name: continue
        r = out.setdefault(name, {"row": n, "name": name, "head": "", "words": "", "link": "", "daily": "", "whole": "", "first": "", "last": ""})
        for k in ("head", "words", "link", "daily", "whole", "first", "last"): r[k] = r[k] or at(k)
    rows = []
    for r in out.values():
        a, b = _day(r["first"]), _day(r["last"]); d, w = parse_amount(r["daily"], 2), parse_amount(r["whole"], 2); wrong = []
        if not r["words"] and not r["head"]: wrong.append("words")
        a = a if a is not None and a >= today else today                               # it runs there already: here it begins today
        if b is None: wrong.append("date")
        elif b < a: wrong.append("past")
        total = w if w else d * (b - a + 1) if d and b is not None and b >= a else None
        if not total or total < 1: wrong.append("least"); total = 0
        rows.append({"row": r["row"], "name": r["name"], "head": r["head"], "words": r["words"] or r["head"], "link": r["link"], "total": total, "first": a, "last": b if b is not None else a, "wrong": wrong})
    return rows
