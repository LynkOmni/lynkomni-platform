"""LynkSaver on LynkOmni's own other prices (SAVER everywhere, part 3): ad places in one campaign, LynkOmni APIs one app uses in a month,
extra units above a plan, featured jobs. The steps live in catalog/saver.v1.json `own`; each kind stays closed ("open": false) until its final
price check, and while it is closed the normal price is what is paid. practice=True shows what it would do, for that check only."""
from core import saver

OWN = saver.REGISTER["own"]


def is_open(kind): return bool(OWN[kind]["open"])


def several(kind, things, coin=1, practice=False):
    """Several of LynkOmni's own things together. Each: id, price, and where they apply own (False: a partner's or an outside platform's money,
    paid in full and never counted), floor (never sold below it) and deal (a bigger discount it already has, which then wins)."""
    if OWN[kind]["kind"] != "steps" or kind == "plans": raise ValueError("this kind is not sold by the number of different things")
    items = [{"id": x["id"], "price": x["price"], "counts": x.get("own", True), "min": min(x["price"], x.get("floor", 0)), "deal": x.get("deal", 0)} for x in things]
    return {**saver.price(items, OWN[kind]["steps"] if practice or is_open(kind) else [], coin=coin), "open": is_open(kind)}


def extra_units(n, each, ahead=None, coin=1, practice=False):
    """Units of one kind above the plan. ahead: what the next plan would cost more, these units included; the discount never makes staying
    cheaper than that, so the next plan always stays the better deal."""
    r = saver.units(n, each, OWN["extra_units"]["steps"] if practice or is_open("extra_units") else [], coin)
    if ahead is not None and ahead <= r["normal"]: r["pay"] = max(r["pay"], ahead); r["saved"] = r["normal"] - r["pay"]
    return {**r, "open": is_open("extra_units")}
