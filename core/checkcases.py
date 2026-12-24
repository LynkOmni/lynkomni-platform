"""LynkCheck's flows and cases (CHECK UPDATE, blueprint 117.4 and 117.5; catalog/checks.v1.json cases): the rules alone, with whole numbers and
exact fractions. The cloud service is services/check_cases.py.

A level, a pattern or a share never passes or fails anyone: it only says what to ask and what a person looks at."""
from fractions import Fraction

from core import checks as CK

CASES = CK.REGISTER["cases"]
STEPS = {x["id"]: x for x in CASES["steps"]}
MONTH = 2_629_746                                  # a twelfth of a year of 365.2425 days, in seconds


def flow_problem(flow):
    """What is wrong with a flow, or None. {name, steps, more: {level: [steps]}, countries: {CC: [steps]}, keep_months, payer, promise_hours}"""
    lists = [flow.get("steps") or [], *(flow.get("more") or {}).values(), *(flow.get("countries") or {}).values()]
    if not str(flow.get("name") or "").strip(): return "name"
    if not flow.get("steps"): return "steps"
    if any(x not in STEPS for l in lists for x in l) or any(len(set(l)) != len(l) for l in lists): return "steps"
    if set(flow.get("more") or {}) - set(CASES["levels"][1:]): return "level"
    if any(len(c) != 2 or not c.isupper() for c in flow.get("countries") or {}): return "country"
    k = flow.get("keep_months")
    if not isinstance(k, int) or isinstance(k, bool) or k < 1: return "keep"
    q, lim = flow.get("quiet_days"), CASES["quiet_days"]
    if q is not None and (not isinstance(q, int) or isinstance(q, bool) or not lim["least"] <= q <= lim["most"]): return "quiet"
    return None if flow.get("payer") in ("business", "person") else "payer"


def level(signs):
    """low, medium or high from the signs seen; an unknown sign is refused, never guessed."""
    if set(signs) - set(CASES["signs"]): raise ValueError("unknown sign")
    return CASES["levels"][min(len(set(signs)), 2)]


def steps_for(flow, country, lvl="low"):
    """The steps to ask here, each once and in order: the country's own list when the business wrote one, then what the level adds."""
    out = list((flow.get("countries") or {}).get(country) or flow["steps"])
    for l in CASES["levels"][1:CASES["levels"].index(lvl) + 1]: out += (flow.get("more") or {}).get(l) or []
    return list(dict.fromkeys(out))


def may_move(a, b): return b in CASES["states"].get(a, [])


def result_of(results):
    """The case's own answer from its steps: waiting while one is open; not passed outranks please check only when nothing needs a person."""
    if any(r == "waiting" for r in results): return "waiting"
    if any(r == "please_check" for r in results): return "please_check"
    return "not_passed" if any(r == "not_passed" for r in results) else "passed"


PRACTICE = ("clear", "unclear", "wrong")


def practice(flow, country, signs, person):
    """What a sample person would meet: the steps asked here and the answer, with nobody asked and nothing paid. An unclear or wrong paper is
    the first step's; a sensitive one always goes to a person, never straight to not passed."""
    if flow_problem(flow): raise ValueError(flow_problem(flow))
    if person not in PRACTICE: raise ValueError("unknown sample person")
    lvl = level(signs); out = [{"step": x, "result": "passed"} for x in steps_for(flow, country, lvl)]
    if person != "clear": out[0]["result"] = "please_check" if person == "unclear" or STEPS[out[0]["step"]].get("sensitive") else "not_passed"
    return {"level": lvl, "steps": out, "law": [x["step"] for x in out if STEPS[x["step"]].get("law")], "result": result_of([x["result"] for x in out])}


def fee(price_cents, share_bps):
    """(the partner's price, LynkOmni's share rounded half up, what the payer pays)."""
    if not isinstance(price_cents, int) or isinstance(price_cents, bool) or price_cents < 0: raise ValueError("a price is whole cents")
    share = (price_cents * share_bps + 5000) // 10_000; return price_cents, share, price_cents + share


def in_control(top, holdings, least_bp=None):
    """Everyone in control of `top`: [{who, share_bp, why}]. `holdings`: {company: [(holder, basis points)]}; a holder that has no holdings of its
    own is a person. Shares are multiplied through every layer and added over every way; more than half at every step is control too. A circle
    is never walked twice, and a layer that names more than 100% is refused."""
    least = CASES["control"]["least_bp"] if least_bp is None else least_bp; got, half = {}, set()
    for c, hs in holdings.items():
        if sum(b for _, b in hs) > 10_000 or any(not isinstance(b, int) or b <= 0 for _, b in hs): raise ValueError(f"the shares of {c} do not add up")
    def walk(c, part, rules, path):
        for who, bp in holdings.get(c, ()):
            if who in path: continue
            p, r = part * Fraction(bp, 10_000), rules and bp > 5000
            if who in holdings: walk(who, p, r, path | {who})
            else:
                got[who] = got.get(who, 0) + p
                if r: half.add(who)
    walk(top, Fraction(1), True, {top})
    out = [{"who": w, "share_bp": int(p * 10_000), "why": "share" if p * 10_000 >= least else "control"} for w, p in got.items() if p * 10_000 >= least or w in half]
    return sorted(out, key=lambda x: (-x["share_bp"], x["who"]))


def together(cases):
    """Cases of one business that share a device, number or face: [{cases, shared}] from the least number on. `cases`: {id: {sign kind: digest}}."""
    parent = {c: c for c in cases}
    def top(c):
        while parent[c] != c: parent[c] = parent[parent[c]]; c = parent[c]
        return c
    by = {}
    for c, marks in cases.items():
        for k, v in marks.items(): by.setdefault((k, v), []).append(c)
    for ids in by.values():
        for x in ids[1:]: parent[top(x)] = top(ids[0])
    groups = {}
    for c in cases: groups.setdefault(top(c), []).append(c)
    return sorted(({"cases": sorted(g), "shared": sorted({k for (k, _), ids in by.items() if len(ids) > 1 and ids[0] in g})} for g in groups.values() if len(g) >= CASES["pattern"]["least"]), key=lambda x: (-len(x["cases"]), x["cases"][0]))


FIGURES_LEAST = 5                                  # a flow's own figures show only from this many finished checks


def figures(rows, least=FIGURES_LEAST):
    """Counts only, never a person. `rows`: [{flow, state, at, moved, agreed, waiting: [steps with no answer yet], fee}]. Where people stop is before
    their yes, or the first step still open when they left. The usual time is the middle one (the lower of two), in whole minutes."""
    def part(xs):
        ok = [x for x in xs if x["state"] == "passed"]; done = len(ok) + sum(x["state"] == "not_passed" for x in xs); mins = sorted((x["moved"] - x["at"]) // 60 for x in ok)
        return done, {"passed_bp": len(ok) * 10_000 // done if done else None, "minutes": mins[(len(mins) - 1) // 2] if mins else None}
    states = {st: sum(x["state"] == st for x in rows) for st in CASES["states"]}; before, steps, flows = 0, {}, {}
    for x in rows:
        if x["state"] in ("refused", "stopped", "withdrawn", "closed"):
            if not x["agreed"]: before += 1
            elif x["waiting"]: steps[x["waiting"][0]] = steps.get(x["waiting"][0], 0) + 1
        flows.setdefault(x["flow"], []).append(x)
    by = []
    for f, xs in flows.items():
        done, got = part(xs); by.append({"flow": f, "cases": len(xs), **(got if done >= least else {"passed_bp": None, "minutes": None}), "shown": done >= least})
    return {"cases": len(rows), "states": states, **part(rows)[1], "before_yes": before, "stops": dict(sorted(steps.items(), key=lambda x: (-x[1], x[0]))), "fee_cents": sum(x["fee"] for x in rows), "flows": sorted(by, key=lambda x: (-x["cases"], x["flow"]))}


HELPER = CK.REGISTER["helper"]


def explain(steps, signs, disputed=False, have=0):
    """What a reviewer may be told about a check: what is clear, what is open and why, where to look, and how many people must agree.
    steps is [(step, result)]. Never a yes or a no, a score or a guess about the person."""
    if any(x not in STEPS or r not in CK.RESULTS + (CK.WAITING,) for x, r in steps): raise ValueError("unknown step or result")
    lvl = level(signs); sensitive = lambda x: bool(STEPS[x].get("sensitive"))
    why = lambda x, r: "waiting" if r == CK.WAITING else "said_no" if r == "not_passed" else "sensitive" if sensitive(x) else "unclear"
    two = any(sensitive(x) and (r == "please_check" or disputed) for x, r in steps)
    need = CASES["review"]["sensitive_people"] if two else 1
    return {"clear": [x for x, r in steps if r == "passed"], "open": [{"step": x, "why": why(x, r), "look": HELPER["look"][x]} for x, r in steps if r != "passed"],
            "signs": [x for x in CASES["signs"] if x in signs], "level": lvl, "disputed": bool(disputed), "people": need, "left": max(need - have, 0)}


def draft_flow(template, needs=(), levels=False):
    """A flow for a person to look at: the template's steps, then what each ticked need adds, each with its reason. Kept nowhere until saved."""
    if template not in CASES["templates"] or set(needs) - set(HELPER["needs"]) or (needs and template not in HELPER["needs_for"]): raise ValueError("unknown choice")
    steps, high, why = list(CASES["templates"][template]), [], {}
    for n in HELPER["needs"]:
        if n not in needs: continue
        for x in HELPER["needs"][n]["steps"]:
            if x not in steps: steps.append(x); why[x] = n
        if levels:
            for x in HELPER["needs"][n]["high"]:
                if x not in steps + high: high.append(x); why[x] = n
    return {"steps": steps, **({"more": {"high": high}} if high else {}), "why": why, "law": [x for x in steps + high if STEPS[x].get("law")]}
