"""A software helper's proof (LynkCheck, build section 11; catalog/checks.v1.json helper_proof and kind helper.proof): who it acts for, what it
may do, its limits and its end. The device's twin is ts/src/helperproof.ts; shared cases in contract/vectors/helper-proof.v1.json.

The proof is `body.signature`, signed by LynkOmni. When the helper uses it, it adds `~use.signature`, signed with its own key over the number the
other side chose, who that is, what it wants to do and the amount. A copy without the helper's key proves nothing."""
import json
import re

from core import checkcodes as C
from core import checks as CK

HP = CK.REGISTER["helper_proof"]
PROOF, USE = b"lynkcheck-helper|", b"lynkcheck-helper-use|"


def _whole(v, lo, hi): return isinstance(v, int) and not isinstance(v, bool) and lo <= v <= hi


def problem(p):
    """What is wrong with a proof before it is signed, or None."""
    if p.get("v") != 1 or not re.fullmatch(r"[0-9a-f]{12}", str(p.get("id"))): return "id"
    if not re.fullmatch(r"[a-z0-9._]{3,30}", str(p.get("for"))): return "for"
    if not isinstance(p.get("does"), list) or not p["does"] or len(set(p["does"])) != len(p["does"]) or set(p["does"]) - set(HP["does"]): return "does"
    if not _whole(p.get("since"), 1, 2 ** 53 - 1) or not _whole(p.get("until"), p["since"] + 1, p["since"] + HP["most_days"] * 86400): return "until"
    if not _whole(p.get("a_day"), 1, HP["most_a_day"]): return "a_day"
    m = p.get("most")
    if m is not None and (not isinstance(m, dict) or set(m) != {"minor", "currency"} or not _whole(m["minor"], 0, 2 ** 53 - 1) or not re.fullmatch(r"[A-Z]{3}", str(m["currency"]))): return "most"
    try: ok = len(C.unb64(str(p.get("pub")))) == 65
    except ValueError: ok = False
    return None if ok else "pub"


def proof(root, p):
    why = problem(p)
    if why: raise ValueError(why)
    body = C.canonical({k: v for k, v in {**p, "k": C.hint(C.public(root))}.items() if v is not None}); return f"{C.b64(body)}.{C._sign(root, PROOF + body)}"


def use(key, proof_text, nonce, to, act, at, minor=None, currency=None):
    """The helper's own side: the proof with what it wants now, signed with its key."""
    body = C.canonical({k: v for k, v in {"nonce": nonce, "to": to, "act": act, "at": at, "minor": minor, "currency": currency}.items() if v is not None})
    return f"{proof_text}~{C.b64(body)}.{C._sign(key, USE + body)}"


def _signed(text, pubs, head):
    b, sig = text.split("."); raw = C.unb64(b)
    if not any(C._good(k, head + raw, sig) for k in pubs): return None
    d = json.loads(raw); return d if isinstance(d, dict) else None


def read(text, roots):
    """(proof, use) of a shown proof; (None, None) when LynkOmni did not sign it, (proof, None) when the helper's own part is missing or false."""
    try:
        a, _, b = str(text or "").strip().partition("~"); p = _signed(a, roots, PROOF)
        if not p or problem({k: v for k, v in p.items() if k != "k"}): return None, None
    except (ValueError, KeyError, TypeError, AttributeError, UnicodeDecodeError): return None, None
    try: return p, _signed(b, [p["pub"]], USE)
    except (ValueError, KeyError, TypeError, AttributeError, UnicodeDecodeError): return p, None


def unknown_key(text, roots): return C.unknown_key(str(text or "").partition("~")[0], roots)


def word(p, u, asked, now, news=None, heard=None):
    """The outcome word. asked: {nonce, to, act, minor, currency} as the checker itself wants it. news: {"stopped", "today"} from LynkOmni;
    heard: when this device last heard it (None: just now). What the checker asked for decides, never what the helper says it asked for."""
    if p is None: return "unknown"
    n = news or {}
    if u is None or len(str(asked.get("nonce") or "")) < HP["nonce_least"] or u.get("nonce") != asked["nonce"] or u.get("to") != asked["to"] or u.get("act") != asked["act"] or u.get("minor") != asked.get("minor") or u.get("currency") != asked.get("currency"): return "not_the_holder"
    if not _whole(u.get("at"), 1, 2 ** 53 - 1) or abs(now - u["at"]) > HP["fresh_seconds"]: return "too_old"
    if not p["since"] <= now < p["until"]: return "ended"
    if n.get("stopped"): return "stopped"
    if asked["act"] not in p["does"]: return "not_allowed"
    if asked.get("minor") is not None:
        m = p.get("most")
        if asked["act"] not in HP["with_money"] or not _whole(asked["minor"], 0, 2 ** 53 - 1): return "not_allowed"
        if not m or m["currency"] != asked.get("currency") or asked["minor"] > m["minor"]: return "over_limit"
    if n.get("today", 0) >= p["a_day"]: return "over_limit"
    if news is None or heard is not None and now - heard > HP["news_hours"] * 3600: return "not_heard"
    return "acts_for"
