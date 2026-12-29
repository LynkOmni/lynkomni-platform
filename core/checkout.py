"""LynkCart's rules (SERVICES UPDATE, blueprint 67.10) and LynkRecover's Fix my payment (67.9), read from
catalog/checkout.v1.json. Pure functions: whole minor units only, nothing here asks a provider. services/checkout.py runs them."""
import json
import os

_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(_ROOT, "catalog", "checkout.v1.json"), encoding="utf-8") as _f:
    RULES = json.load(_f)

DAY, HOUR = 86400, 3600


def whole(n, least=1):
    """A whole number of minor units (never a float, never a bool), at least `least`."""
    if isinstance(n, bool) or not isinstance(n, int): raise ValueError("an amount is a whole number of minor units")
    if n < least: raise ValueError("the amount is too small")
    return n


def link_days(days=None):
    L = RULES["link"]
    if days is None: return L["default_days"]
    if isinstance(days, bool) or not isinstance(days, int) or not 1 <= days <= L["longest_days"]: raise ValueError(f"a link lasts 1 to {L['longest_days']} days")
    return days


def basket_total(items):
    """[{price (minor units for one), qty (thousandths)}] -> total minor units; each line is rounded half up once."""
    if not items: raise ValueError("a basket needs at least one item")
    total = 0
    for it in items:
        price, qty = whole(it["price"], 0), whole(it["qty"])
        total += (price * qty + 500) // 1000
    return whole(total)


def equal_shares(total, members):
    """Equal shares in whole minor units that add up exactly: what does not divide goes one unit each to the first members."""
    C = RULES["collect"]; n = len(members)
    if len(set(members)) != n or not C["least_members"] <= n <= C["most_members"]: raise ValueError(f"a collection has {C['least_members']} to {C['most_members']} different members")
    base, left = divmod(whole(total), n)
    return {m: base + (1 if i < left else 0) for i, m in enumerate(members)}


def own_shares(total, shares):
    """Shares the organiser set: each a whole amount above zero, adding up to the total exactly."""
    C = RULES["collect"]
    if not C["least_members"] <= len(shares) <= C["most_members"]: raise ValueError(f"a collection has {C['least_members']} to {C['most_members']} different members")
    for v in shares.values(): whole(v)
    if sum(shares.values()) != whole(total): raise ValueError("the shares must add up to the total")
    return dict(shares)


def state(kind, total, paid, ends_at, stopped, now, full=False):
    """A link's state. Money already confirmed is never lost by an ending: a fully paid link stays paid. `full`: it was paid as often as
    the seller allowed (core/checkout_link.py)."""
    if total is not None and paid >= total: return "paid"
    if stopped: return "stopped"
    if now >= ends_at: return "ended"
    if full: return "full"
    return "part_paid" if paid > 0 and RULES["kinds"][kind]["parts"] else "open"


def may_ask(kind, link_state, amount, due):
    """Why a payment may not be asked, or None. `due` is what is still owed (None for an open amount)."""
    if link_state in ("paid", "full", "ended", "stopped"): return link_state
    if due is not None and due <= 0: return "nothing_due"
    try: whole(amount)
    except ValueError: return "bad_amount"
    if due is None: return None
    if amount > due: return "more_than_due"
    if amount < due and not RULES["kinds"][kind]["parts"]: return "parts_not_allowed"
    return None


def reminder_due(kind, made_at, reminded, has_consent, now):
    """Is one reminder due? Only after the wait, only `times` times, and for opt_in kinds only with the person's yes."""
    r = RULES["reminders"].get(kind)
    if r is None or reminded >= r["times"]: return False
    if r["consent"] == "opt_in" and not has_consent: return False
    return now - made_at >= r["after_hours"] * HOUR


def fix_advice(reason):
    """The plain reason, what to do and whether trying again is offered; an unknown provider reason is shown as unknown."""
    R = RULES["fix"]["reasons"]; key = reason if reason in R else "unknown"
    return {"reason": key, **R[key]}


def fix_open(made_at, tries, reason, now):
    """open, ended or no_more_tries for a Fix my payment link."""
    F = RULES["fix"]
    if now >= made_at + F["hours"] * HOUR: return "ended"
    if tries >= F["most_tries"] or not fix_advice(reason)["retry"]: return "no_more_tries"
    return "open"


def receipt_kind(pack):
    """donor_receipt only where the country's pack says its rule is confirmed; otherwise a plain payment receipt."""
    return "donor_receipt" if ((pack or {}).get("checkout") or {}).get("donor_receipts") == "confirmed" else "payment_receipt"


def download_state(granted_at, used, now):
    D = RULES["digital"]
    if now >= granted_at + D["download_days"] * DAY: return "ended"
    return "used_up" if used >= D["most_downloads"] else "open"
