"""Suggested connections (owner, locked 2026-12-16; catalog/suggest.v1.json, master blueprint section 113).

While a person uses a service, the connected services that would make the same task easier are suggested at a
calm moment, never while they work. This module is the reference for the rules; ts/src/suggest.ts is the port and
contract/vectors/suggest.v1.json (tools/suggest_vectors.py) proves they agree.

Only real links of catalog/connections.v1.json are suggested, only towards products (billing families, never the
internal payment engines or platform parts), and only from counts of the person's own activity on that link.
"""
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REG = json.load(open(os.path.join(ROOT, "catalog", "suggest.v1.json"), encoding="utf-8"))
_CONN = json.load(open(os.path.join(ROOT, "catalog", "connections.v1.json"), encoding="utf-8"))
CAPS = REG["caps"]


def _products():
    from services import billing
    return set(billing.FAMILIES)


PRODUCTS = _products()
NEVER = set(REG.get("never_suggest", {}))
LINKS = [l for l in _CONN["links"] if l["from"] in PRODUCTS and l["to"] in PRODUCTS and l["from"] != l["to"] and not ({l["from"], l["to"]} & NEVER)]
_WS = json.load(open(os.path.join(ROOT, "catalog", "workspaces.v1.json"), encoding="utf-8"))["entities"]
KIND_SUGGESTED = {k: list(e["suggested"]) for e in _WS.values() for k in e["kinds"]}
ONLY_FOR = REG.get("only_for", {})
JOURNEY_LINKS = {}
for _j in _CONN["journeys"]:
    for _lid in _j["links"]:
        JOURNEY_LINKS.setdefault(_lid, _j["id"])


def links_for(service):
    """Every link from or to a product that leads to another product, with the other end."""
    out = []
    for l in LINKS:
        if l["from"] == service:
            out.append((l, l["to"]))
        elif l["to"] == service:
            out.append((l, l["from"]))
    return out


def fits(other, kind):
    """Whether a product is suggested to this kind of workspace (improvement 5); no kind means no limit."""
    return not kind or other not in ONLY_FOR or kind in ONLY_FOR[other]


def candidates(service, on, counts, in_plan=(), moment="after_save", kind=None):
    """Connected products not yet switched on, ranked: in the plan first, then the gain in the person's own
    numbers, then links that belong to a journey, then by link id. Outside first_open a link needs min_pattern; on a first
    open a product shows only when the person's work already points to it or their kind of workspace is pointed to it."""
    seen = {}
    for link, other in links_for(service):
        if other in on or not fits(other, kind):
            continue
        value = int(counts.get(link["id"], 0))
        if moment != "first_open" and value < CAPS["min_pattern"]:
            continue
        if moment == "first_open" and kind and value <= 0 and other not in KIND_SUGGESTED.get(kind, ()):
            continue
        card = {"link": link["id"], "from": service, "to": other, "value": value,
                "in_plan": other in in_plan, "journey": JOURNEY_LINKS.get(link["id"])}
        best = seen.get(other)
        if best is None or _key(card) < _key(best):
            seen[other] = card
    return sorted(seen.values(), key=_key)


def _key(c):
    return (0 if c["in_plan"] else 1, -c["value"], 0 if c["journey"] else 1, c["link"])


def may_show(ctx):
    """Whether any card may show in this context. Returns a reason word: 'yes', or why not."""
    if ctx.get("moment") not in REG["moments"]:
        return "moment"
    if ctx.get("screen") in REG["protected_screens"]:
        return "protected"
    if ctx.get("audience") in REG["never_audience"]:
        return "audience"
    if ctx.get("person_off") or ctx.get("owner_off"):
        return "off"
    role = ctx.get("role")
    if role in ctx.get("off_roles", ()):
        return "off"
    if role not in REG["who_sees"]:
        return "send_to_owner" if role in REG["who_sends_to_owner"] else "role"
    if ctx.get("moment") != "asked":
        if ctx.get("shown_today", 0) >= CAPS["per_day"] or ctx.get("shown_week", 0) >= CAPS["per_week"]:
            return "cap"
    return "yes"


def pick(service, ctx, on, counts, in_plan=(), state=None):
    """The one card to show now, or None, with the reason."""
    why = may_show(ctx)
    if why != "yes":
        return None, why
    state = state or {}
    if service in state.get("off_services", ()):
        return None, "off"
    today = int(ctx.get("today", 0))
    for c in candidates(service, on, counts, in_plan, ctx.get("moment"), ctx.get("kind")):
        other = c["to"]
        if other in state.get("never", ()) or other in state.get("off_services", ()):
            continue
        if state.get("declined", {}).get(other, 0) >= CAPS["decline_limit"] and ctx.get("moment") != "asked":
            continue
        if state.get("remind_until", {}).get(other, 0) > today:
            continue
        if ctx.get("moment") == "first_open" and other in state.get("asked_on_open", ()):
            continue
        card = dict(c, lite=bool(ctx.get("lite")))
        return card, "yes"
    return None, "none"


def choose(state, other, choice, today=0, days=None):
    """The person's choice on a card, as a new state (the old one is never changed)."""
    if choice not in REG["choices"]:
        raise ValueError(choice)
    s = {"declined": dict(state.get("declined", {})), "never": sorted(set(state.get("never", ()))),
         "remind_until": dict(state.get("remind_until", {})), "tried": sorted(set(state.get("tried", ()))),
         "off_services": sorted(set(state.get("off_services", ()))), "asked_on_open": sorted(set(state.get("asked_on_open", ())))}
    if choice == "not_now":
        s["declined"][other] = s["declined"].get(other, 0) + 1
    elif choice == "never":
        s["never"] = sorted(set(s["never"]) | {other})
    elif choice == "remind_later":
        d = max(1, min(int(days or 1), CAPS["remind_days_max"]))
        s["remind_until"][other] = int(today) + d
    elif choice == "try":
        s["tried"] = sorted(set(s["tried"]) | {other})
        s["declined"].pop(other, None)
    return s


def advise(service, other, on, counts):
    """LynkAssist's honest answer to "should I connect this?": already on, worth it from the person's own numbers, or not yet."""
    if other in on:
        return "on"
    best = max([int(counts.get(l["id"], 0)) for l, o in links_for(service) if o == other] or [0])
    return "yes" if best >= CAPS["min_pattern"] else "not_yet"


def report(rows):
    """Owner and staff totals: chosen counts by suggestion, groups under report_min_group hidden."""
    out = {}
    for r in rows:
        key = (r["link"], r["choice"])
        out[key] = out.get(key, 0) + 1
    return {f"{k[0]}:{k[1]}": v for k, v in sorted(out.items()) if v >= CAPS["report_min_group"]}
