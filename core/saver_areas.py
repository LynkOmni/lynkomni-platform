"""LynkSaver's automatic rule (SAVER part 14, owner 26 December 2026): what a service answered to the eight questions decides by itself
what LynkSaver does there (catalog/saver-areas.v1.json). A new service without answers stops the build; an answer that is not clear
stays off and joins the lawyer's list. It never changes a rate, switches a seller on or opens anything on the never-list."""
import json, os

from core import saver

with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "saver-areas.v1.json"), encoding="utf-8") as _f:
    REGISTER = json.load(_f)
WHEN, GROUPS, LAW = ("sale", "day", "visit", "month"), ("goods", "regular"), ("lawyer", "free")
STATES = ("none", "never", "own", "tool", "unclear")   # nobody buys several; forbidden; LynkOmni sells it; the business's own tool; off until answered
TOOL_ANSWERS = ("counts", "when", "group", "down", "price_of", "law")


def decide(a):
    """What one thing's answers mean: {"state", ...}. Anything missing or unknown is "unclear" and stays off."""
    if a.get("several") is False:
        return {"state": "none", "why": a["why"]} if a.get("why") else {"state": "unclear", "why": "say why nobody buys several"}
    if a.get("several") is not True:
        return {"state": "unclear", "why": "does somebody pay for more than one of it?"}
    if a.get("never"):
        return {"state": "never", "why": a["never"]}
    if a.get("sold_by") == "lynkomni":
        own = saver.REGISTER["own"].get(a.get("own", ""))
        return {"state": "own", "steps": own["steps"], "open": own["open"], **({} if own["open"] else {"waits": own["waits"]})} if own else \
               {"state": "own", "steps": REGISTER["default_own_steps"], "open": False, "waits": "the final cost check"}
    if a.get("sold_by") != "business":
        return {"state": "unclear", "why": "who sells it, LynkOmni or a business?"}
    missing = [k for k in TOOL_ANSWERS if not a.get(k)]
    if missing or a["when"] not in WHEN or a["group"] not in GROUPS or a["law"] not in LAW:
        return {"state": "unclear", "why": f"answer {', '.join(missing) or 'when, group and law from the list'}"}
    if a["price_of"] != "seller":
        return {"state": "never", "why": "the price is not the seller's own"}
    steps = a.get("steps") or REGISTER["default_tool_steps"]
    return {"state": "tool", "group": a["group"], "when": a["when"], "counts": a["counts"], "down": a["down"], "steps": steps, "on": False}


def areas(services=None):
    """Every answered thing: {"lynkpos.sale": decision}."""
    return {f"{s}.{x}": decide(a) for s, things in (services or REGISTER["services"]).items() for x, a in things.items()}


def missing(services, answered=None):
    """The services that have not answered: each one stops the build."""
    answered = REGISTER["services"] if answered is None else answered
    return sorted(s for s in services if not answered.get(s))


def open_in(area, country, checked=None):
    """May a business switch it on for real customers in this country? Only where the lawyer has checked it."""
    checked = REGISTER["law_checked"] if checked is None else checked
    s, _, x = area.partition(".")
    a = REGISTER["services"].get(s, {}).get(x)
    return bool(a) and decide(a)["state"] == "tool" and (a["law"] == "free" or area in checked.get(country, ()))


MARKET_GOODS = REGISTER["market_categories"]                                    # LynkMarket category -> the never-goods it may hold
NEVER_GOODS = {g["id"]: g["why"] for g in REGISTER["never_goods"]}
