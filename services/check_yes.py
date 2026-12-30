"""LynkCheck's yes or no questions (CHECK UPDATE, blueprint 117.19 improvement 9; section 7), on catalog/checks.v1.json yes_no.

- A business asks one question and gets a code; the person types it on My checks, sees who asks and what, and says yes or does not answer.
- The business learns only a yes. A person who cannot or will not answer is never told on: the question simply runs out.
- The yes comes only from a check the person passed, that is still good and, where the question names a country, was made for that country."""
import hashlib
import secrets
import time

from core import checkcases as K
from core import checkcodes as C
from core import checks as CK
from services.check_cases import _month, plan_told

Y = CK.REGISTER["yes_no"]


def _now(n): return int(time.time() if n is None else n)


class CheckYes:
    def __init__(s, platform): s.p = platform; s.rows, s.wrong = {}, {}

    @staticmethod
    def _key(code): return hashlib.sha256(f"lynkcheck-yes|{code}".encode()).hexdigest()                      # the code itself is kept nowhere

    def ask(s, m, role, question, country, now=None):
        """A code that works once and for a few minutes. One question counts as one check of the plan."""
        if role not in K.CASES["roles"]["ask"]: raise PermissionError("not for this role: ask")
        if question not in Y["questions"]: raise ValueError("unknown question")
        t, cases = _now(now), s.p.check_cases; most = s.p.billing.entitlement(m, "lynkcheck")["cases_per_month"]; k = (m, _month(t))
        if most is not None and cases.counted.get(k, 0) >= most: raise PermissionError("plan_limit")
        cases.counted[k] = cases.counted.get(k, 0) + 1; plan_told(s.p, m, "cases", cases.counted[k] - 1, cases.counted[k], most, t)
        code = C.format_code(secrets.randbelow(len(C.ALPHABET) ** 12)); s.rows[s._key(code)] = {"merchant": m, "question": question, "country": country, "until": t + Y["minutes"] * 60, "state": "waiting"}
        return {"code": code, "until": t + Y["minutes"] * 60, "id": s._key(code)[:16]}

    def mine(s, m, now=None):
        """The questions of one business, for its own system: never who answered."""
        t = _now(now); return [{"id": k[:16], "question": r["question"], "state": "yes" if r["state"] == "yes" else "waiting" if r["until"] > t else "over"} for k, r in s.rows.items() if r["merchant"] == m]

    def _open(s, person, code, t):
        w = [x for x in s.wrong.get(person, ()) if x > t - 3600]
        if len(w) >= 10: raise PermissionError("too many wrong codes, try again later")
        r = s.rows.get(s._key(C.tidy(code) or ""))
        if not r or r["state"] != "waiting" or r["until"] <= t: s.wrong[person] = [*w, t]; raise ValueError("this code is wrong or its time is over")
        return r

    def _can(s, person, r, t):
        g = s.p.check_cases._good(person, Y["questions"][r["question"]], t)
        return bool(g) and (r["question"] not in Y["by_country"] or g.get("country") == r["country"])

    def look(s, person, code, now=None):
        """What the person sees before anything is said: who asks, what, and whether they have a passed check for it. The business is not told."""
        t = _now(now); r = s._open(person, code, t); return {"asks": s.p.market.shop_name(r["merchant"]), "question": r["question"], "country": r["country"], "can": s._can(person, r, t)}

    def say_yes(s, person, code, now=None):
        t = _now(now); r = s._open(person, code, t)
        if not s._can(person, r, t): raise ValueError("there is no passed check for this")
        r["state"] = "yes"; s.p.cloud.write(r["merchant"], "CheckYesReceived", {"question": r["question"]}, now=t); return "yes"

    def result(s, m, code, now=None):
        """yes, waiting or over: never why, and never who."""
        r = s.rows.get(s._key(C.tidy(code) or ""))
        if not r or r["merchant"] != m: raise ValueError("unknown question")
        return "yes" if r["state"] == "yes" else "waiting" if r["until"] > _now(now) else "over"

    def tick(s, now=None):
        """Finished questions are forgotten after a day."""
        t = _now(now); s.rows = {k: r for k, r in s.rows.items() if r["until"] > t - 86400}
