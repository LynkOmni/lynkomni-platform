"""What people say after a rental or a journey, in words that everybody may read (LynkBooking section 8; blueprint 64.12.12). Bookings keep their own (services/bookings.py); both follow the
same rules: only with the person's own yes, never by whom, never with an address or a number in it, and nobody but a person at LynkOmni takes words away."""
import hashlib

from core import market as MK

MOST = 20


def key(m, i): return hashlib.sha256(f"said|{m}|{i}".encode()).hexdigest()[:24]


def rows(e, kind):
    """(the record's own name, what was said) for every word given to everybody and not taken away."""
    return [(i, r) for i, r in e.s[kind].items() if (r.get("review") or {}).get("open") and r["review"].get("words") and not r["review"].get("hidden")]


def given(a, words):
    """(may everybody read it, why not): the person's own yes, and no way to reach anybody in the words."""
    shown = a.get("open") is True and bool(words); return shown, MK.review_problem(5, words) if shown else None


def shown(p, m, l):
    """The newest first, without a name."""
    look = lambda k: p.vault.get(k) if k else ""
    return [{"key": key(m, i), "stars": x["stars"], "words": look(x["words"]), "reply": look(x["reply"]), "t": x["t"]} for i, x in sorted(((i, r["review"]) for i, r in l), key=lambda y: (-y[1]["t"], y[0]))[:MOST]]


def bad(p, m, l, k, who):
    """Somebody says that words are not right. They stay until a person at LynkOmni decided; the business is not told who said it, and one person counts once."""
    i, r = next(((i, r) for i, r in l if key(m, i) == k), (None, None))
    if r is None: return None
    x, by = r["review"], hashlib.sha256(f"{k}|{who}".encode()).hexdigest()[:24]
    if by not in x.setdefault("asked", []): x["asked"].append(by); x["report"] = x.get("report") or p.safety.report(by, "safety", {"about": m, "thing": "review", "ref": k, "from": "booking"})
    return i


def decided(m, l, k, hide):
    i, r = next(((i, r) for i, r in l if key(m, i) == k), (None, None))
    if r is not None: r["review"] = {**{n: v for n, v in r["review"].items() if n not in ("asked", "report")}, "hidden": bool(hide)}
    return i
