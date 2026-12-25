"""Who may do what with adverts, a second person for big money, and a business's own rules (LynkAds; build section 12), on the control block of
catalog/ad-formats.v1.json. Python reference; ts/src/adcontrol.ts must agree on contract/vectors/ad-control.v1.json. Whole US cents."""
from core.ad_formats import R
from core.ad_results import at

C = R["control"]
SAFE = ("pause", "stop")                                                             # never costs money
SPEND = ("start", "budget", "resume", "approve", "undo", "rule", "end", "choose")


def may(role, act):
    """"yes", "ask" (a second person must say yes: a maker prepares and asks) or "no"."""
    if role not in C["roles"] or role == "reader": return "no"
    if act in SAFE or act == "draft": return "yes"
    if role == "maker": return "ask" if act in ("start", "budget") else "no"
    if act == "settings": return "yes" if role == "owner" else "no"
    return "yes"


def needs(role, more, line):
    """Does this spending need a second person? more: cents more than before; line: the business's own, None for never."""
    return more > 0 and (may(role, "budget") == "ask" or (line is not None and more > line))


def may_decide(role, asker, who): return who != asker and role in ("owner", "manager")


def rule_wrong(r):
    out = []
    if r.get("if") not in C["if"]: out.append("if")
    if r.get("then") not in C["then"]: out.append("then")
    if not isinstance(r.get("over"), int) or r["over"] < 1: out.append("over")
    if not isinstance(r.get("days"), int) or not C["days"][0] <= r["days"] <= C["days"][1]: out.append("days")
    return out


def hits(rule, days, first, today):
    """Does the rule speak? It looks at its last full days, today not among them, and stays silent until there are that many since the start.
    cost: one result costs more than over (without a result: more than over is gone). day: more than over a day. none: over is gone and nothing came."""
    a = today - rule["days"]
    if a < first: return False
    s = n = 0
    for k in {k for v in days.values() for k in v}: x, y = at(days, k, today - 1), at(days, k, a - 1); s += x[0] - y[0]; n += x[1] - y[1]
    if rule["if"] == "cost": return s > rule["over"] * max(1, n)
    if rule["if"] == "day": return s > rule["over"] * rule["days"]
    return n <= 0 and s >= rule["over"]


def lowered(total, spent, least):
    """The budget after "lower": a fifth less of what is not spent; None when so little is left that it can only pause."""
    left = (total - spent) * (100 - C["lower_pct"]) // 100
    return None if left < least or spent + left >= total else spent + left
