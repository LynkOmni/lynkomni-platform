"""LynkRian Zap on a business's own records: "How much is rice?", "Is A-1 still in stock?", "What does Contoso owe?" and "INV-1007" are
answered on the device, offline and with no AI, with the figure that stands in the records at that moment.

A question counts only when it names an item, a customer or an invoice of this business, and when every other word of it only asks: for a
price, what is in stock or what is still owed (rn_rq_... in web/rian). One word that says something else ("last week", "sold", "supplier"),
or a question about what the business itself owes, goes to the chat. For a person at home it is what they wait for: "Where is my order?". What the person may not read is never handed in.
The Python reference; ts/src/rianrecords.ts must agree on every case of contract/vectors/rian-records.v1.json (python3 tools/rian_records_vectors.py)."""
import datetime, re, unicodedata

from core import rian, rian_digest, rian_plans as P, rian_zap as Z

LINES_MAX, NAME_TAIL = 5, 3                                                  # answers shown at once; signs of a Korean ending glued to a name
KINDS = ("price", "stock", "owes", "where")
OF = {"item": ("price", "stock"), "customer": ("owes",), "invoice": ("owes",), "track": ("where",)}   # what each kind of record can say


def _un(c):
    return any(a <= ord(c) <= b for a, b in Z._UNSPACED)


def _free(near, edge):
    """Whether a name may end here: at a space, a mark, another script, or in writing without spaces."""
    word = lambda c: unicodedata.category(c)[0] in "LMN"  # noqa: E731
    return not near or not word(near) or _un(near) or _un(edge) or (ord(near) < 0x250) != (ord(edge) < 0x250)


def _cut(text, name):
    """The question without this name, or None when the whole name does not stand in it."""
    i = text.find(name)
    while i >= 0:
        j = i + len(name)
        tail = re.match("[\uac00-\ud7af]*", text[j:]).group() if "\uac00" <= name[-1] <= "\ud7af" or name[-1] < "\u0250" else ""
        if _free(text[i - 1:i], name[0]) and (_free(text[j:j + 1], name[-1]) or tail) and len(tail) <= NAME_TAIL:
            return text[:i] + " " + text[j + len(tail):]
        i = text.find(name, i + 1)
    return None


def _run(said, phrase):
    """Whether these words stand side by side, in any order ("I owe", "skylder jeg")."""
    n = len(phrase)
    return n and any(sorted(said[i:i + n]) == sorted(phrase) for i in range(len(said) - n + 1))


def find(question, w, records):
    """records: [[kind, id, name]] the person may read; w: the words rn_rq_... and rn_rx_... in the reader's language.
    [[what, id]] at most LINES_MAX of them, or None when it is no such question."""
    text = " ".join(unicodedata.normalize("NFC", question[:Z.Z["question_chars"]]).lower().split())
    said = Z.words(text)
    if not said or any(_run(said, Z.words(x)) for x in w["rn_rq_not"].split(", ")):
        return None
    small = set(Z.words(w["rn_rq_small"]))
    asks = {k: set(Z.words(w[f"rn_rq_{k}"])) - small for k in KINDS}
    of = lambda *ks: {x for k in ks for x in Z.words(unicodedata.normalize("NFC", w[f"rn_rq_{k}"]))} - small  # noqa: E731
    state = of("late", "paid", "due") - asks["price"] - asks["stock"]           # "Is INV-1007 overdue?", "Is it paid?", "When is it due?": answered with what is open and the day it is due
    asks["owes"] |= state
    bills = of("all")                                                         # "invoice": it asks nothing by itself
    known = small.union(*asks.values(), Z.words(" ".join(w[f"rn_rx_{k}"].replace("{name}", " ") for k in KINDS if k != "where")))

    def rest(t):
        """The words that neither name nor ask, and what is asked for."""
        ws = Z.words(t)
        here = known | bills if any(P._like(x, y) for x in ws if x not in small for y in state) else known
        ok = {x for x in ws if any(P._like(x, y) for y in here)}
        beside = P._beside(ws, ok)
        left = [x for x in ws if x not in ok and x not in beside and (len(x) > 1 or Z._number(x))]
        return left, [k for k in KINDS if any(P._like(x, y) for x in ws if x not in small for y in asks[k])]
    whole = []
    for r in records:
        name = " ".join(unicodedata.normalize("NFC", r[2]).lower().split())
        cut = _cut(text, name) if name and Z.words(name) else None
        if cut is not None:
            whole.append((len(name), r, cut))
    if whole:
        top = max(x[0] for x in whole)
        named = [x for x in whole if x[0] == top]
        left, what = rest(named[0][2])
        if left or len({x[2] for x in named}) > 1:                             # something else is said, or two names of one length stand in it
            return None
        found = [x[1] for x in named]
    else:
        left, what = rest(text)
        if not any(not Z._number(x) for x in left):
            return None
        found = [r for r in records if r[0] != "invoice" and all(any(P._like(x, y) for y in Z.words(unicodedata.normalize("NFC", r[2]))) for x in left)]
    out = [[k, r[1]] for r in found for k in (what or KINDS) if k in OF[r[0]]]
    return out if 0 < len(out) <= LINES_MAX else None


_TIMES = ("yesterday", "today", "this_week", "last_week", "this_month", "last_month")


def _span(when, today):
    """The first and the last day of a time that was asked for; what is not over yet ends today. A week starts on Monday; the days always stand beside the answer."""
    now, one = datetime.date.fromisoformat(today), datetime.timedelta(days=1)
    if isinstance(when, tuple):
        kind, n = when
        if kind == "day":                                                    # the last one before today
            day = now - ((now.weekday() - n - 1) % 7 + 1) * one
            return day, day
        first = datetime.date(now.year - (n + 1 > now.month), n + 1, 1)      # a month by its name: the one that is running, or the last one
        return first, min(now, (first + 31 * one).replace(day=1) - one)
    week, month = now - now.weekday() * one, now.replace(day=1)
    return {"yesterday": (now - one, now - one), "today": (now, now), "this_week": (week, now), "last_week": (week - 7 * one, week - one), "this_month": (month, now),
            "last_month": ((month - one).replace(day=1), month - one)}[when]


def _asked(question, w, today):
    """"How much did we sell yesterday?", "sales on Monday", "costs last month", "sales in November": {"what": "sales" | "costs", "from", "to", "left": the words that say something else}, or
    None."""
    text = " ".join(unicodedata.normalize("NFC", question[:Z.Z["question_chars"]]).lower().split())
    said, small = Z.words(text), set(Z.words(w["rn_rq_small"] + " " + w["rn_rq_did"]))
    sold, spent = ({x for x in Z.words(w[k]) if x not in small} for k in ("rn_rq_sold", "rn_rq_costs"))
    times = [(k, p, Z.words(p)) for k in _TIMES for p in w["rn_rq_" + k].split(", ")]
    times = [x for x in times if x[2] and all(y in said for y in x[2])]
    most = max((len(x[2]) for x in times), default=0)
    times = [x for x in times if len(x[2]) == most]                           # the longest one: "kunan" alone is no "kunan punchaw"
    if len({x[0] for x in times}) > 1:
        return None
    if times:
        when, phrase, ws = times[0]
        day, bare = set(ws), text.replace(phrase, " ") if phrase in text else " ".join(x for x in said if x not in ws)   # the word for week is Sunday elsewhere
        if any(rian_digest.named(bare)):
            return None
    else:
        days, months = map(sorted, rian_digest.named(text))
        if len(days) + len(months) != 1:
            return None
        when = ("day", days[0]) if days else ("month", months[0] - 7)
        names = rian_digest.DIGEST["day_words"][days[0]] if days else rian.D["month_words"][months[0] - 7]
        day = {x for x in said if any(x in Z.words(d) for d in names)}
    like = lambda x, ys: any(P._like(x, y) for y in ys)  # noqa: E731
    rest = [x for x in said if x not in day]                                  # a phrase ("tau o le faʻatau") counts only whole
    what = [k for k, ps in (("sales", w["rn_rq_sold"]), ("costs", w["rn_rq_costs"])) if any(p and all(like(x, rest) for x in p) for p in ([x for x in Z.words(p) if x not in small] for p in ps.split(", ")))]
    ok = {x for x in said if x in day or like(x, small | sold | spent)}
    beside = P._beside(said, ok)
    if len(what) > 1:
        return None
    first, last = _span(when, today)
    return {"when": when, "what": what[0] if what else None, "from": first.isoformat(), "to": last.isoformat(), "left": [x for x in said if x not in ok and x not in beside and (len(x) > 1 or Z._number(x))]}


def day_asked(question, w, today):
    """"How much did we sell yesterday?", "sales in November": {"what", "from", "to"}, or None when anything else is said."""
    r = _asked(question, w, today)
    return {k: r[k] for k in ("what", "from", "to")} if r and r["what"] and not r["left"] else None


def _plain(question):
    text = " ".join(unicodedata.normalize("NFC", question[:Z.Z["question_chars"]]).lower().split())
    return text, Z.words(text)


def owed_asked(question, w):
    """"How much does everyone owe us together?", "Which invoices are late?": True, or False. Nothing about one customer, and nothing about what the business itself owes."""
    said = _plain(question)[1]
    if any(_run(said, Z.words(x)) for x in w["rn_rq_not"].split(", ")):
        return False
    of = lambda k: Z.words(unicodedata.normalize("NFC", w[f"rn_rq_{k}"]))  # noqa: E731
    small = of("small") + of("did")
    tell = [y for y in of("owes") + of("late") if y not in small]
    like = lambda x, ys: any(P._like(x, y) for y in ys)  # noqa: E731
    ok = {x for x in said if like(x, small + tell + of("all"))}
    beside = P._beside(said, ok)
    return any(like(x, tell) for x in said) and any(like(x, [y for y in of("all") if y not in small]) for x in said) and all(x in ok or x in beside or len(x) < 2 and not Z._number(x) for x in said)


def gain_asked(question, w, today):
    """"What profit did we make last week?", "How much did we earn yesterday?": {"from", "to"}, or None. The sales, the costs and what is left then stand side by side, because
    people mean one or the other."""
    r = _asked(question, w, today)
    if not r:
        return None
    said = _plain(question)[1]
    gain, made = (Z.words(unicodedata.normalize("NFC", w[k])) for k in ("rn_rq_gain", "rn_rq_made"))
    like = lambda ys: {x for x in said if any(P._like(x, y) for y in ys)}  # noqa: E731
    asks, ok = like(gain) | like(made), like(gain + made)
    beside = P._beside(said, ok)
    return {"from": r["from"], "to": r["to"]} if asks and all(x in ok or x in beside for x in r["left"]) else None


def _ahead(r, today):
    """The days of a question about what is due: a week and a month whole, a day or a month by its name the next one."""
    now, one, first, last = datetime.date.fromisoformat(today), datetime.timedelta(days=1), datetime.date.fromisoformat(r["from"]), datetime.date.fromisoformat(r["to"])
    if isinstance(r["when"], tuple):
        kind, n = r["when"]
        first = now + ((n - now.weekday()) % 7) * one if kind == "day" else datetime.date(now.year + (n + 1 < now.month), n + 1, 1)
        last = first
    if r["when"] == "this_week":
        last = first + 6 * one
    elif r["when"] == "this_month" or isinstance(r["when"], tuple) and r["when"][0] == "month":
        last = (first + 31 * one).replace(day=1) - one
    return {"from": first.isoformat(), "to": last.isoformat()}


def due_asked(question, w, today):
    """"What is due this week?", "Which invoices are due in January?", "due on Friday": {"from", "to"}, or None. A week and a month count whole here, and a day or
    a month by its name is the next one, because what is due mostly lies ahead."""
    r = _asked(question, w, today)
    said = _plain(question)[1]
    if not r or r["what"] or any(_run(said, Z.words(x)) for x in w["rn_rq_not"].split(", ")):
        return None
    of = lambda *ks: Z.words(" ".join(unicodedata.normalize("NFC", w[f"rn_rq_{k}"]) for k in ks))  # noqa: E731
    small = of("small", "did")
    like = lambda x, ys: any(P._like(x, y) for y in ys)  # noqa: E731
    due = [y for y in of("due") if y not in small]
    ok = {x for x in said if like(x, due + of("late", "owes", "all"))}
    beside = P._beside(said, ok)
    if not any(like(x, due) for x in said) or not all(x in ok or x in beside for x in r["left"]):
        return None
    return _ahead(r, today)


def bills_asked(question, w, today, names=()):
    """What the business itself owes: "What do we owe Kivu Paper?", "Which bills are due this week?", "How much do we owe our suppliers?". names: the suppliers it has.
    {"who": those the question names, "from", "to": the time it asks for or None, "late": only what is late}, or None. "We owe" or a word for suppliers or their bills must
    stand in it: in many languages a bill and an invoice are the same word, and then it is what customers owe. "What do the suppliers owe us?" is no such question."""
    text = " ".join(unicodedata.normalize("NFC", question[:Z.Z["question_chars"]]).lower().split())
    mine = [y for x in w["rn_rq_not"].split(", ") if _run(Z.words(text), Z.words(x)) for y in Z.words(x)]
    of = lambda *ks: Z.words(" ".join(unicodedata.normalize("NFC", w[f"rn_rq_{k}"]) for k in ks))  # noqa: E731
    like = lambda x, ys: any(P._like(x, y) for y in ys)  # noqa: E731
    small, due = of("small", "did"), of("due")
    bills = [y for y in of("bills") if not like(y, small + of("all"))]
    owes = [y for y in of("owes") if y not in small]
    late = [y for y in of("late") if not like(y, small + due + owes + mine)]   # "past due" also holds the word due
    cuts = [(len(n), n, _cut(text, n)) for n in dict.fromkeys(" ".join(unicodedata.normalize("NFC", x).lower().split()) for x in names) if n and Z.words(n)]
    cuts = sorted((x for x in cuts if x[2] is not None), key=lambda x: (-x[0], x[1]))
    rest = cuts[0][2] if cuts else text
    said = Z.words(rest)
    if not mine and (any(like(x, owes) for x in said) or not any(like(x, bills) for x in said)):
        return None
    ok = {x for x in said if like(x, small + due + bills + owes + mine + of("late", "all"))}
    r, dated = _asked(rest, w, today), any(like(x, due) for x in said)
    if r and (r["what"] or not dated and r["when"] in ("yesterday", "last_week", "last_month")) or not mine and not dated and not any(like(x, late) for x in said):
        return None                                                          # what was owed at another time is not known here, and a supplier's name alone asks nothing
    beside = P._beside(said, ok)
    left = [x for x in (r["left"] if r else said) if x not in ok and x not in beside and (len(x) > 1 or Z._number(x))]
    who = [n for n in names if cuts and " ".join(unicodedata.normalize("NFC", n).lower().split()) == cuts[0][1]]
    if left:
        who = [] if cuts else [n for n in names if all(any(P._like(x, y) for y in Z.words(unicodedata.normalize("NFC", n))) for x in left)]
        if not 0 < len(who) <= LINES_MAX:
            return None
    span = _ahead(r, today) if r else {"from": None, "to": None}
    return {"who": who, "from": span["from"], "to": span["to"], "late": any(like(x, late) for x in said)}


def away_asked(question, w, today):
    """"Who is on leave today?", "Is anyone off on Friday?", "staff on holiday this week": {"from", "to"}, today when no time is said, or None. Never why somebody is away, and
    nothing about one person by name: that goes to the chat."""
    said = _plain(question)[1]
    of = lambda *ks: Z.words(" ".join(unicodedata.normalize("NFC", w[f"rn_rq_{k}"]) for k in ks))  # noqa: E731
    like = lambda x, ys: any(P._like(x, y) for y in ys)  # noqa: E731
    small = of("small", "did")
    away, team = [y for y in of("away") if y not in small], of("team")
    r = _asked(question, w, today)
    ok = {x for x in said if like(x, small + away + team + Z.words(unicodedata.normalize("NFC", w["rn_ow_away"])))}
    beside = P._beside(said, ok)
    if r and r["what"] or not any(like(x, away) for x in said) or not (any(like(x, team) for x in said) or any(_un(x[0]) and x in _plain(question)[0] for x in w["rn_rq_team"].split(", "))) or not all(x in ok or x in beside or len(x) < 2 and not Z._number(x) for x in (r["left"] if r else said)):
        return None
    return _ahead(r, today) if r else {"from": today, "to": today}


def booked_asked(question, w, today):
    """"What bookings do we have today?", "appointments on Friday", "bookings this week": {"from", "to"}, or None. A time must stand in it, and nothing else may: never for whom."""
    r = _asked(question, w, today)
    if not r or r["what"]:
        return None
    said = _plain(question)[1]
    of = lambda *ks: Z.words(" ".join(unicodedata.normalize("NFC", w[f"rn_rq_{k}"]) for k in ks))  # noqa: E731
    like = lambda x, ys: any(P._like(x, y) for y in ys)  # noqa: E731
    small = of("small", "did")
    booked = [y for y in of("booked") if y not in small]
    ok = {x for x in said if like(x, small + booked + of("all"))}
    beside = P._beside(said, ok)
    money = [y for y in of("cash", "owes", "late") if y not in small and not like(y, booked)]
    return _ahead(r, today) if any(like(x, booked) for x in said) and not any(like(x, money) for x in said) and all(x in ok or x in beside for x in r["left"]) else None


def cash_asked(question, w, today):
    """"How much money do we have?", "What is in the bank today?", "bank balance": True, or False. Only the present: what stood there at another time goes to the chat, and any
    word that says something else ("sales", "customers", "we owe")."""
    said = _plain(question)[1]
    of = lambda *ks: Z.words(" ".join(unicodedata.normalize("NFC", w[f"rn_rq_{k}"]) for k in ks))  # noqa: E731
    like = lambda x, ys: any(P._like(x, y) for y in ys)  # noqa: E731
    if any(_run(said, Z.words(x)) for x in w["rn_rq_not"].split(", ")):
        return False
    small = of("small", "did")
    cash = [y for y in of("cash") if y not in small]
    ok = {x for x in said if like(x, small + cash)}
    r = _asked(question, w, today)
    if r and (r["what"] or r["when"] != "today"):
        return False
    beside = P._beside(said, ok)
    return any(like(x, cash) for x in said) and all(x in ok or x in beside or len(x) < 2 and not Z._number(x) for x in (r["left"] if r else said))


_UNITS = {"yesterday": "day", "today": "day", "this_week": "week", "last_week": "week", "this_month": "month", "last_month": "month"}


def than_asked(question, w, today):
    """"Did we sell more than last month?", "costs this week compared to last week": {"what", "spans": [[from, to] three times, the newest first]}, or None. Whatever the two times were, the
    present one, the one before and the one before that stand there with their days, so the person compares what was meant; LynkOmni says no yes or no."""
    text, said = _plain(question)
    than = [Z.words(unicodedata.normalize("NFC", p)) for p in w["rn_rq_than"].split(", ")]
    than = [p for p in than if p and any(said[i:i + len(p)] == p for i in range(len(said)))]
    if not than:
        return None
    times = sorted(((k, Z.words(p)) for k in _TIMES for p in w["rn_rq_" + k].split(", ")), key=lambda x: -len(x[1]))
    used, units = set(), set()
    for k, ws in times:                                                       # the longer phrase first: a shorter one inside it says nothing more
        if ws and all(x in said for x in ws) and not set(ws) <= used:
            used |= set(ws)
            units.add(_UNITS[k])
    if len(units) != 1:
        return None
    unit, small = units.pop(), Z.words(w["rn_rq_small"] + " " + w["rn_rq_did"])
    own = {k: [x for x in Z.words(w[f"rn_rq_{n}"]) if x not in small] for k, n in (("sales", "sold"), ("costs", "costs"))}
    rest = [x for x in said if x not in used and x not in {y for p in than for y in p}]
    what = [k for k in ("sales", "costs") if any(P._like(x, y) for x in rest for y in own[k])]
    ok = used | {y for p in than for y in p} | {x for x in rest if any(P._like(x, y) for y in small + own["sales"] + own["costs"])}
    beside = P._beside(said, ok)
    if len(what) != 1 or any(x not in ok and x not in beside and (len(x) > 1 or Z._number(x)) for x in rest):
        return None
    now, one = datetime.date.fromisoformat(today), datetime.timedelta(days=1)
    if unit == "day":
        spans = [(now - n * one,) * 2 for n in range(3)]
    elif unit == "week":
        week = now - now.weekday() * one
        spans = [(week, now)] + [(week - 7 * n * one, week - (7 * n - 6) * one) for n in (1, 2)]
    else:
        spans = [(now.replace(day=1), now)]
        for _ in range(2):
            end = spans[-1][0] - one
            spans.append((end.replace(day=1), end))
    return {"what": what[0], "spans": [[a.isoformat(), b.isoformat()] for a, b in spans]}


def top_asked(question, w, today):
    """"What did we sell most last week?", "best selling products this month": {"from", "to"}, or None. A word such as most must stand there, and nothing but words for goods beside it."""
    r = _asked(question, w, today)
    if not r or r["what"] == "costs" or not r["left"]:
        return None
    top, goods = ([y for y in Z.words(unicodedata.normalize("NFC", w[k]))] for k in ("rn_rq_top", "rn_rq_goods"))
    is_top = {x for x in Z.words(" ".join(unicodedata.normalize("NFC", question[:Z.Z["question_chars"]]).lower().split())) if any(P._like(x, y) for y in top)}
    named = {x for x in r["left"] if any(P._like(x, y) for y in goods)}      # "top items" says what is meant without the word sales
    ok = is_top | named
    beside = P._beside(Z.words(" ".join(unicodedata.normalize("NFC", question[:Z.Z["question_chars"]]).lower().split())), ok)
    return {"from": r["from"], "to": r["to"]} if is_top and (r["what"] or named) and all(x in ok or x in beside for x in r["left"]) else None


def sold_asked(question, w, today, items):
    """"How much rice did we sell last week?": {"items": [id] at most LINES_MAX, "from", "to"}, or None. items: [[id, name]]. A name counts whole first; otherwise every word that is
    left over must stand in it."""
    text = " ".join(unicodedata.normalize("NFC", question[:Z.Z["question_chars"]]).lower().split())
    whole = []
    for i, n in items:
        name = " ".join(unicodedata.normalize("NFC", n).lower().split())
        cut = _cut(text, name) if name and Z.words(name) else None
        if cut is not None:
            whole.append((len(name), i, cut))
    top = max((x[0] for x in whole), default=0)
    named = [x for x in whole if x[0] == top]
    if len({x[2] for x in named}) > 1:
        return None
    r = _asked(named[0][2] if named else question, w, today)
    if not r or r["what"] != "sales" or bool(r["left"]) == bool(named) or all(Z._number(x) for x in r["left"]) and not named:
        return None
    found = [x[1] for x in named] or [i for i, n in items if all(any(P._like(x, y) for y in Z.words(unicodedata.normalize("NFC", n))) for x in r["left"])]
    return {"items": found, "from": r["from"], "to": r["to"]} if 0 < len(found) <= LINES_MAX else None
