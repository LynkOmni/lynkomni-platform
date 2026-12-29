"""LynkAds on a phone with buttons only (USSD or text; ADS-38; build section 12): start an ad for one of the shop's own products, see it, stop it. Commands are
menu numbers. The most it can cost is said before the yes, and the yes is the PIN. Python reference; ts/src/adphone.ts
must agree on contract/vectors/ad-phone.v1.json. Words adp_ph_ and those of Your ads."""
from core.channels import MAIN_MENU, MORE

PER_PAGE, DAYS, A_DAY = 4, (3, 7, 14), (100, 200, 500)                                 # US cents a day; shown in the shop's own money


def start(): return {"screen": "menu", "off": 0, "item": "", "cents": 0, "days": 0, "id": ""}


def page(s, ctx):
    """ctx: names (new, mine, stop), items [(id, name)], ads [(id, name)], money(cents) -> words, one(id) -> {spent, most, state: on or off}, left (tries of the PIN). [(word key, values)]."""
    scr = s["screen"]; back, row = ("ch_back", {"n": 0}), lambda rows: [("ch_s_choice", {"n": n + 1, "name": x[1]}) for n, x in enumerate(rows[s["off"]:s["off"] + PER_PAGE])] + ([("ch_more", {"n": MORE})] if len(rows) > s["off"] + PER_PAGE else [])       # noqa: E731
    if scr == "menu": return [("adp_title", {}), *[("ch_s_choice", {"n": n + 1, "name": ctx["names"][k]}) for n, k in enumerate(("new", "mine"))], ("ch_end", {"n": 0})]
    if scr == "item": return [("adp_ph_which", {}), *row(ctx["items"]), back]
    if scr == "cents": return [("adp_ph_day", {}), *[("ch_s_choice", {"n": n + 1, "name": ctx["money"](c)}) for n, c in enumerate(A_DAY)], back]
    if scr == "days": return [("adp_ph_days", {}), *[("ch_s_choice", {"n": n + 1, "name": str(d)}) for n, d in enumerate(DAYS)], back]
    if scr in ("sure", "wrong"): return ([("bp_wrong_pin", {"left": ctx["left"]})] if scr == "wrong" else []) + [("adp_ph_most", {"n": ctx["money"](s["cents"] * s["days"]), "d": s["days"]}), ("bp_enter_pin", {}), back]
    if scr == "ads": return row(ctx["ads"]) + [back] if ctx["ads"] else [("adp_none", {}), back]
    if scr == "one": x = ctx["one"](s["id"]); return [("adp_s_approved" if x["state"] == "on" else "adp_o_stopped", {}), ("adp_ph_spent", {"n": ctx["money"](x["spent"]), "m": ctx["money"](x["most"])}), *([("ch_s_choice", {"n": 1, "name": ctx["names"]["stop"]})] if x["state"] == "on" else []), back]
    return [({"sent": "adp_o_sent", "stopping": "adp_b_stopping", "locked": "bp_locked"}.get(scr, "ch_bye"), {})]


def step(s, text, ctx):
    """One reply. (new state, ends, action or None): {"start": [item, cents a day, days]}, {"stop": id}. ctx also: pin(typed) -> ok, wrong or locked."""
    s, t = dict(s), (text or "").strip(); scr = s["screen"]; n = int(t) if t.isascii() and t.isdigit() and len(t) < 3 else -1; go = lambda to, **k: (s.update(screen=to, **k), (s, False, None))[1]      # noqa: E731
    if scr == "menu": return ({**s, "screen": "bye"}, True, None) if t == "0" else go("item", off=0) if n == 1 else go("ads", off=0) if n == 2 else (s, False, None)
    if t == MAIN_MENU: return start(), False, None
    if t == "0": return go({"item": "menu", "ads": "menu", "cents": "item", "days": "cents", "sure": "days", "wrong": "days", "one": "ads"}[scr], off=0)
    if scr in ("item", "ads"):
        rows = ctx["items" if scr == "item" else "ads"]
        if t == MORE and len(rows) > s["off"] + PER_PAGE: s["off"] += PER_PAGE
        elif 1 <= n <= PER_PAGE and s["off"] + n <= len(rows): x = rows[s["off"] + n - 1][0]; return go("cents", item=x) if scr == "item" else go("one", id=x)
        return s, False, None
    if scr == "cents": return go("days", cents=A_DAY[n - 1]) if 1 <= n <= len(A_DAY) else (s, False, None)
    if scr == "days": return go("sure", days=DAYS[n - 1]) if 1 <= n <= len(DAYS) else (s, False, None)
    if scr in ("sure", "wrong"):
        r = ctx["pin"](t)
        return ({**s, "screen": "sent"}, True, {"start": [s["item"], s["cents"], s["days"]]}) if r == "ok" else ({**s, "screen": "locked"}, True, None) if r == "locked" else go("wrong")
    if scr == "one" and n == 1 and ctx["one"](s["id"])["state"] == "on": return {**s, "screen": "stopping"}, True, {"stop": s["id"]}
    return s, False, None
