"""LynkRian Zap on LynkOmni's own plans (owner's improvement 17 spirit: nothing typed, nothing guessed): "Does LynkPOS Free include
barcodes?", "What do I get with LynkCRM Pro?" and "Plus or Pro for LynkInv?" are answered on the device, offline and with no AI, from
services/billing.py FEATURES and the tested words of the plan pages (web/plans), so the answer always agrees with the price list.

A question counts only when it names exactly one product, and when nearly every telling word of it is a word of one of that product's
features, a plan, or a word people use to ask about plans (rn_plan_...); "write a post about LynkPOS barcodes" goes to the chat.
The Python reference; ts/src/rianplans.ts must agree on every case of contract/vectors/rian-plans.v1.json (python3 tools/rian_plans_vectors.py)."""
import re

from core import rian_zap as Z
from services import billing

KEYS_MAX, LINES_MAX, USUAL_HITS = 5, 10, 2                                                  # features shown for one question; lines of what a plan adds; a word common to many ready questions counts only when it is in this few features
WAYS = ("rn_plan_gives", "rn_plan_has", "rn_plan_which", "rn_plan_many")   # how people ask about a plan
# the everyday words people use for the most asked features (rn_ps_... in web/rian, in every finished language) and the features each one means
SAME = {"users": ("users", "staff_accounts"), "offline": ("offline", "offline_slips", "offline_keeper", "store_and_forward"), "repeat": ("recurring_invoices", "recurring_bills", "recurring", "repeating"),
        "pay": ("payroll", "payroll_lite", "payroll_payouts"), "quote": ("quotes", "pro_forma"), "logo": ("invoice_branding", "own_logo", "branded_page", "white_label"),
        "shops": ("outlets", "branches", "multi_location", "multi_branch"), "credit": ("customer_credit", "credit_ledger"), "parts": ("partial_payments", "instalment_plans", "deposits"),
        "vat": ("tax_summary", "tax_filing", "tax_return_prepared", "tax_presets"), "domain": ("custom_domain", "own_addresses"), "sign": ("esignatures_per_month", "signature_requests", "documents_signing")}
INVERTED = {"ads"}                                                           # "no ads": a plan gets the line when it is off, as on the plan pages


def features(family):
    """A product's plans as the plan pages have them: each tier's own additions, [[key, value]] in billing's order."""
    return [[[k, list(v) if isinstance(v, tuple) else v] for k, v in d.items()] for d in billing.FEATURES.get(family, ())]


def _tiers(list_):
    """Each tier with everything it has. A plan without a value of a feature that is said in words has none of it; without a count it has no limit."""
    said = {k for d in list_ for k, v in d if isinstance(v, (str, list))}
    out, held = [], {}
    for d in list_:
        held = {**held, **{k: False if v is None and k in said else v for k, v in d}}
        out.append(held)
    return out


def _shown(k, v):
    if k in INVERTED and isinstance(v, bool):
        return not v
    return False if v is None and ("_cents" in k or k.endswith("_usd")) else v


def added(list_, i):
    """What a plan adds over the one before it; for the first plan everything it has."""
    all_ = _tiers(list_)
    now, before = all_[i], all_[i - 1] if i else {}
    keys = list(dict.fromkeys(k for d in list_ for k, _ in d))
    nothing = lambda v: v is False or v == 0 and v is not None or v == []  # noqa: E731
    return [k for k in keys if k in now and not nothing(_shown(k, now[k])) and (i == 0 or k not in before or type(before[k]) is not type(now[k]) or _shown(k, now[k]) != _shown(k, before[k]))]


def differs(list_, a, b):
    """The features in which two plans differ."""
    all_ = _tiers(list_)
    gone = object()
    return [k for k in dict.fromkeys(k for d in list_ for k, _ in d) if repr(_shown(k, all_[a].get(k, gone)) if k in all_[a] else False) != repr(_shown(k, all_[b][k]) if k in all_[b] else False)]


def _like(a, b):
    """The same word with another ending; in Korean, whose small words are glued to short ones, from two signs on."""
    if Z._same(a, b):
        return True
    a, b = (a, b) if len(a) <= len(b) else (b, a)
    return len(a) >= 2 and "\uac00" <= a[0] <= "\ud7af" and len(b) - len(a) <= Z.Z["same_word_ending"] and b.startswith(a)


def _beside(said, known):
    """In writing without spaces a word is cut into pairs of signs: a pair that only laps over a known one says nothing of its own."""
    un = lambda x: len(x) == 2 and any(a <= ord(x[0]) <= b for a, b in Z._UNSPACED)  # noqa: E731
    return {x for i, x in enumerate(said) if un(x) and (i and said[i - 1] in known and said[i - 1][1:2] == x[0] or i + 1 < len(said) and said[i + 1] in known and said[i + 1][:1] == x[1])}


def _label(k, w):
    return w.get(f"pf_no_{k}" if k in INVERTED else f"pf_{k}", "")


def _said(k, list_, w):
    """What stands for a feature: its own words, everyday words for it, and the words of each value a plan has of it ("Stock at the till: Barcodes, variants and alerts")."""
    values = dict.fromkeys(x for d in list_ for q, v in d if q == k for x in (v if isinstance(v, list) else [v]) if isinstance(x, str) and x not in billing.FAMILIES)
    return [list(dict.fromkeys(Z.words(x))) for x in (_label(k, w), *(w.get(f"pv_{v}", "") for v in values), *(x for s, ks in SAME.items() if k in ks for x in w.get(f"rn_ps_{s}", "").split(", ")))]


def find(question, w, usual=()):
    """w: the words of web/plans and rn_plan_... in the reader's language; usual: core/rian_zap.py common() of the ready answers.
    {"family", "kind": "has" | "gives" | "compare", "tiers": [places], "keys"} or None when it is no question about one product's plans."""
    said = Z.words(question[:Z.Z["question_chars"]])
    there = set(said)
    named = [f for f, x in billing.FAMILIES.items() if f in billing.FEATURES and set(Z.words(x[1])) <= there]
    if len(named) != 1 or len({x for x in there if x.startswith("lynk") and x != "lynkomni"}) != 1:
        return None
    fam = named[0]
    tiers = [i for i, t in enumerate(billing.FAMILIES[fam][2]) if t.lower() in there]
    own = set(Z.words(billing.FAMILIES[fam][1])) | {t.lower() for t in billing.FAMILIES[fam][2]} | {"lynkomni"}
    asking = set(Z.words(re.sub(r"\{\w+\}", " ", " ".join(w.get(k, "") for k in WAYS))))
    plain = asking | set(usual)
    rest = list(dict.fromkeys(x for x in said if x not in own and x not in asking and len(x) > 1 and not Z._number(x)))
    list_ = features(fam)
    keys = list(dict.fromkeys(k for d in list_ for k, _ in d))
    labels = {k: _said(k, list_, w) for k in keys}
    hits = {x: [k for k in keys if any(_like(x, y) for one in labels[k] for y in one)] for x in rest}
    known = [x for x in rest if hits[x] and x not in usual] or [x for x in rest if hits[x] and len(hits[x]) <= USUAL_HITS]
    beside = _beside(said, set(known))
    verbs = set(Z.words(w.get("rn_plan_verbs", "")))                          # use, add, allow: beside a known feature they only ask
    stray = [x for x in rest if x not in known and x not in usual and x not in beside]
    if known:
        stray = [x for x in stray if x not in verbs]
        if len(stray) >= len(known) or stray and not tiers:                                         # one word that says something else needs at least two known ones beside it
            return None
        def score(k):
            best = 0
            for one in labels[k]:
                tell = [y for y in one if y not in plain or any(_like(x, y) for x in known)]
                got = [y for y in tell if any(_like(x, y) for x in known)]
                if got:
                    best = max(best, sum(1000 // len(hits[x]) for x in known if any(_like(x, y) for y in one)) * 100 * len(got) // len(tell))
            return best
        points = {k: score(k) for k in keys}
        top = max(points.values())
        best = [k for k in keys if points[k] and points[k] * 10 >= top * 7]
        return {"family": fam, "kind": "has", "tiers": tiers, "keys": best} if len(best) <= KEYS_MAX else None
    rest = stray or any(len(hits[x]) > USUAL_HITS for x in rest)               # a common word that also stands in many features: perhaps one of them is meant
    if rest or not tiers:
        return None
    if len(tiers) > 1:
        a, b = tiers[0], tiers[-1]
        return {"family": fam, "kind": "compare", "tiers": [a, b], "keys": differs(list_, a, b)}
    return {"family": fam, "kind": "gives", "tiers": tiers, "keys": added(list_, tiers[0])}
