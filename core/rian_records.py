"""LynkRian Zap on a business's own records: "How much is rice?", "Is A-1 still in stock?", "What does Contoso owe?" and "INV-1007" are
answered on the device, offline and with no AI, with the figure that stands in the records at that moment.

A question counts only when it names an item, a customer or an invoice of this business, and when every other word of it only asks: for a
price, what is in stock or what is still owed (rn_rq_... in web/rian). One word that says something else ("last week", "sold", "supplier"),
or a question about what the business itself owes, goes to the chat. For a person at home it is what they wait for: "Where is my order?". What the person may not read is never handed in.
The Python reference; ts/src/rianrecords.ts must agree on every case of contract/vectors/rian-records.v1.json (python3 tools/rian_records_vectors.py)."""
import datetime, re, unicodedata

from core import rian_digest, rian_plans as P, rian_zap as Z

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
    known = small.union(*asks.values(), Z.words(" ".join(w[f"rn_rx_{k}"].replace("{name}", " ") for k in KINDS if k != "where")))

    def rest(t):
        """The words that neither name nor ask, and what is asked for."""
        ws = Z.words(t)
        ok = {x for x in ws if any(P._like(x, y) for y in known)}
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


def day_asked(question, w, today):
    """"How much did we sell yesterday?", "sales on Monday": {"what": "sales" | "costs", "day"}, or None when anything else is said. A day of the week is the last one
    before today; today itself is not over yet, so it goes to the chat."""
    text = " ".join(unicodedata.normalize("NFC", question[:Z.Z["question_chars"]]).lower().split())
    said, small = Z.words(text), set(Z.words(w["rn_rq_small"] + " " + w["rn_rq_did"]))
    sold, spent = ({x for x in Z.words(w[k]) if x not in small} for k in ("rn_rq_sold", "rn_rq_costs"))
    before = [p for p in map(Z.words, w["rn_rq_yesterday"].split(", ")) if p and all(x in said for x in p)]
    named = sorted(rian_digest.named(text)[0])
    if len(named) + bool(before) != 1:
        return None
    day = set(before[0]) if before else {x for x in said if any(x in Z.words(d) for d in rian_digest.DIGEST["day_words"][named[0]])}
    like = lambda x, ys: any(P._like(x, y) for y in ys)  # noqa: E731
    rest = [x for x in said if x not in day]                                  # a phrase ("tau o le faʻatau") counts only whole
    what = [k for k, ps in (("sales", w["rn_rq_sold"]), ("costs", w["rn_rq_costs"])) if any(p and all(like(x, rest) for x in p) for p in ([x for x in Z.words(p) if x not in small] for p in ps.split(", ")))]
    ok = {x for x in said if x in day or like(x, small | sold | spent)}
    beside = P._beside(said, ok)
    if len(what) != 1 or any(x not in ok and x not in beside and (len(x) > 1 or Z._number(x)) for x in said):
        return None
    now = datetime.date.fromisoformat(today)
    back = 1 if before else (now.weekday() - named[0] - 1) % 7 + 1
    return {"what": what[0], "day": (now - datetime.timedelta(days=back)).isoformat()}
