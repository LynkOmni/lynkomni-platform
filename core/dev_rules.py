"""An app's own automations (build section 11, LynkDev; catalog/developers.v1.json rules; automation app-automations). Pure rules, the same
as ts/src/devauto.ts (shared cases: contract/vectors/developers.v1.json rules). An automation starts from one event, does one thing, never
touches money, cards, votes, identity or a person's work, and can never start itself, also not through another one of the same app."""
import re
from core import api_fields as F, developers as D, practice as P

R = D.REG["rules"]
MARK = re.compile(r"\{([^{}]*)\}")
def kinds_of(event): return [k for k, v in P.P["kinds"].items() if event in (v.get("new"), v.get("change"))]
def makes(rule): return P.event_of(P.kind_of(rule["do"]) or "", "made" if rule["how"] == "make" else "changed")
def may_do(scope): return D.known_scope(scope) and D.is_write(scope) and scope not in R["never"] and P.kind_of(scope) is not None


def loops(rule, others):
    """What this automation makes, followed through the app's other automations: does any of it start this one again?"""
    seen, todo = set(), [makes(rule)]
    while todo:
        e = todo.pop()
        if e is None or e in seen: continue
        if e == rule["when"]: return True
        seen.add(e); todo += [makes(o) for o in others if o["when"] == e]
    return False


def problem(rule, scopes, others=()):
    """Why this automation may not be made, in one word of a fixed list, or None. `scopes` is what its key holds."""
    if not isinstance(rule.get("name"), str) or not 1 <= len(rule["name"].strip()) <= 50: return "rule_name"
    e = D.EVENTS.get(rule.get("when"))
    if not e or D.full(e["api"], e["scope"]) not in scopes: return "events"
    if rule.get("do") in R["never"]: return "rule_never"
    if rule.get("do") not in scopes or not may_do(rule["do"]): return "scopes"
    if rule.get("how") not in ("make", "change"): return "rule_same"
    kind = P.kind_of(rule["do"])
    if rule["how"] == "change" and (kind not in kinds_of(rule["when"]) or P.P["kinds"].get(kind, {}).get("fixed")): return "rule_same"
    f = rule.get("fields")
    if P.fields_problem(f) or any(m not in ("record", "event") for v in P.words_in(f) for m in MARK.findall(v)): return "rule_fields"
    if P.fields_problem(f) or F.wrong(rule["do"], f, rule["how"] == "change"): return "rule_fields"      # an automation whose request would always be refused is never made
    return "rule_loop" if loops(rule, others) else None


def body(fields, record, event):
    """The fields it sends: {record} becomes the number of the record that started it, {event} the number of what happened."""
    put = lambda v: MARK.sub(lambda m: {"record": record, "event": event}[m.group(1)], v) if isinstance(v, str) else [put(x) for x in v] if isinstance(v, list) else {k: put(x) for k, x in v.items()} if isinstance(v, dict) else v
    return put(fields)
def path_of(rule, record):
    api, _, name = rule["do"].partition(":"); return f"/v1/{api}/{name.rsplit('.', 1)[0]}" + (f"/{record}" if rule["how"] == "change" else "")
def next_wait(tries): return R["waits_s"][tries - 1] if tries <= len(R["waits_s"]) else None
