"""LynkStation on a phone with no apps (USSD, text or a call; build section 9, blueprint 88.4): the owner's tank levels and today's sales,
an attendant's meter readings, and a customer's order and its state. Each person sees only what is theirs (ctx can). What belongs to the
station needs the PIN; a duress PIN shows the same page and the action carries duress. A reading that cannot be right is asked again,
never made up. The full price comes before the yes, and the hand-over code is shown once. Python reference; ts/src/stationphone.ts must
agree on contract/vectors/station-phone.v1.json (tools/station_phone_vectors.py). Words fu_ in web/station."""
from core.channels import MAIN_MENU, MORE

PER_PAGE = 4
ITEMS = ("tanks", "today", "meters", "order", "orders")
LOCKED = ("tanks", "today", "meters")                      # the station's own figures
COUNT_MAX = 99


def start(): return {"screen": "menu", "want": "", "off": 0, "at": 0, "read": [], "bad": False, "good": "", "qty": 0, "back": 0, "day": 0, "id": "", "duress": False}


def _more(s, rows): return [("ch_more", {"n": MORE})] if len(rows) > s["off"] + PER_PAGE else []


def _pick(s, rows): return [("ch_s_choice", {"n": i + 1, "name": x[1]}) for i, x in enumerate(rows[s["off"]:s["off"] + PER_PAGE])] + _more(s, rows)


def _lines(s, rows): return [("fu_b_line", {"name": x[0], "text": x[1]}) for x in rows[s["off"]:s["off"] + PER_PAGE]] + _more(s, rows)


def page(s, ctx):
    """ctx: place, can [items], names {each item, send, send_order, cancel}, tanks and today [(name, text)], total (today's sales), meters [(id, name, last)],
    goods [(id, name)], good(id) -> {gas, least, most}, days [(day, name)], quote(id, qty, back) -> {what, total, fee, deposit} or None,
    address (bool), code, orders [(id, name, state in words, may be cancelled)]."""
    scr, back = s["screen"], ("ch_back", {"n": 0})
    if scr == "menu": return [("fu_b_title", {"place": ctx["place"]})] + [("ch_s_choice", {"n": i + 1, "name": ctx["names"][k]}) for i, k in enumerate(ctx["can"])] + [("ch_end", {"n": 0})]
    if scr == "pin": return [("ppl_door_pin", {}), back]
    if scr == "tanks": return _lines(s, ctx["tanks"]) + [back]
    if scr == "today": return _lines(s, ctx["today"]) + [("fu_b_total", {"amount": ctx["total"]}), back]
    if scr == "read": m = ctx["meters"][s["at"]]; return ([("fu_w_reading", {})] if s["bad"] else []) + [("fu_b_read", {"name": m[1], "last": m[2]}), back]
    if scr == "check": return _lines(s, [(m[1], r[1]) for m, r in zip(ctx["meters"], s["read"])]) + [("ch_s_choice", {"n": 1, "name": ctx["names"]["send"]}), back]
    if scr == "saved": return [("fu_reading_saved", {})]
    if scr == "no_address": return [("fu_b_address", {}), back]
    if scr == "good": return [("fu_y_what", {})] + _pick(s, ctx["goods"]) + [back]
    if scr == "qty": g = ctx["good"](s["good"]); return ([("fu_w_amount", {})] if s["bad"] else []) + [("fu_y_count" if g["gas"] else "fu_y_how_much", {}), *([] if g["gas"] else [("fu_y_between", {"a": g["least"], "b": g["most"]})]), back]
    if scr == "empties": return [("fu_y_empties", {})]                 # 0 is an answer here, so there is no Back line
    if scr == "day": return [("fu_y_day", {})] + _pick(s, ctx["days"]) + [back]
    if scr == "sure":
        q = ctx["quote"](s["good"], s["qty"], s["back"]); gas = ctx["good"](s["good"])["gas"]
        if not q: return [("fu_w_amount", {}), back]
        return [("fu_b_line", {"name": q["what"], "text": q["total"]}), ("fu_b_fee", {"fee": q["fee"]}), *([("fu_deposit", {"amount": q["deposit"]})] if gas else [("fu_y_most", {})]), ("ch_s_choice", {"n": 1, "name": ctx["names"]["send_order"]}), back]
    if scr == "placed": return [("fu_o_placed", {}), ("fu_b_code", {"code": ctx["code"]}), ("fu_b_once", {}), ("fu_y_code_how", {})]
    if scr == "orders": return _pick(s, ctx["orders"]) + [back] if ctx["orders"] else [("fu_y_none", {}), back]
    if scr == "one":
        o = next((x for x in ctx["orders"] if x[0] == s["id"]), None)
        return [("fu_b_line", {"name": o[1], "text": o[2]}), *([("ch_s_choice", {"n": 1, "name": ctx["names"]["cancel"]})] if o[3] else []), back] if o else [("fu_y_none", {}), back]
    if scr == "cancelled": return [("fu_o_cancelled", {})]
    return [("ch_bye", {})]


BACK = {"tanks": "menu", "today": "menu", "no_address": "menu", "good": "menu", "qty": "good", "orders": "menu", "one": "orders"}


def step(s, text, ctx):
    """One reply: (new state, ends, action or None). Actions: {"readings": [[meter, whole number], ...]}, {"order": [good, amount, empties, day]},
    {"cancel": order}, {"duress": True} (alone, or beside readings). ctx also: pin_ok, pin_duress, reading(meter, typed) -> (whole number, in words) or None,
    amount(good, typed) -> whole number or None."""
    s, t = dict(s), (text or "").strip()
    scr = s["screen"]; n = int(t) if t.isascii() and t.isdigit() and len(t) < 3 else -1

    def go(to, action=None, ends=False, **k):
        s.update(screen=to, off=0, bad=False, **k); return s, ends, action

    if scr == "menu":
        if t == "0": return go("bye", ends=True)
        if not 1 <= n <= len(ctx["can"]): return s, False, None
        want = ctx["can"][n - 1]
        return go("pin", want=want) if want in LOCKED else go("orders") if want == "orders" else go("good" if ctx["address"] else "no_address")
    if t == MAIN_MENU and scr not in ("read", "qty", "empties"): return start(), False, None         # where a number is typed, 00 is a number
    if scr == "pin":
        if t == "0": return start(), False, None
        duress = ctx.get("pin_duress", lambda _t: False)(t)
        if not duress and not ctx["pin_ok"](t): return start(), False, None                          # a wrong PIN shows nothing
        s["duress"] = duress; act = {"duress": True} if duress else None
        return go(s["want"], act) if s["want"] != "meters" else go("read" if ctx["meters"] else "menu", act, at=0, read=[])
    rows = {"tanks": ctx["tanks"], "today": ctx["today"], "check": s["read"], "good": ctx["goods"], "day": ctx["days"], "orders": ctx["orders"]}.get(scr)
    if rows is not None:
        if t == MORE and len(rows) > s["off"] + PER_PAGE: s["off"] += PER_PAGE; return s, False, None
        if t == "0" and s["off"]: s["off"] -= PER_PAGE; return s, False, None
    if scr == "read":
        if t == "0" and s["at"]: s.update(at=s["at"] - 1, read=s["read"][:-1], bad=False); return s, False, None
        if t == "0": return start(), False, None
        r = ctx["reading"](ctx["meters"][s["at"]][0], t.replace("*", "."))
        if r is None: s["bad"] = True; return s, False, None
        s.update(read=[*s["read"], list(r)], at=s["at"] + 1, bad=False)
        return go("check") if s["at"] == len(ctx["meters"]) else (s, False, None)
    if scr == "check":
        if t == "0": return go("read", at=len(s["read"]) - 1, read=s["read"][:-1])
        if t == "1": return go("saved", {"readings": [[m[0], r[0]] for m, r in zip(ctx["meters"], s["read"])], **({"duress": True} if s["duress"] else {})}, True)
        return s, False, None
    if scr == "day" and t == "0": return go("empties" if ctx["good"](s["good"])["gas"] else "qty")
    if scr == "sure":
        if t == "0": return go("day")
        return go("placed", {"order": [s["good"], s["qty"], s["back"], s["day"]]}, True) if t == "1" and ctx["quote"](s["good"], s["qty"], s["back"]) else (s, False, None)
    if scr in ("qty", "empties") and t != "0" or scr == "empties":
        gas = ctx["good"](s["good"])["gas"]
        if scr == "empties": return go("day", back=n) if 0 <= n <= s["qty"] else (s, False, None)     # 0 is an answer here: none come back
        q = (n if 1 <= n <= COUNT_MAX else None) if gas else ctx["amount"](s["good"], t.replace("*", "."))
        if q is None: s["bad"] = True; return s, False, None
        return go("empties" if gas else "day", qty=q, back=0)
    if t == "0" and scr in BACK: return go(BACK[scr]) if BACK[scr] != "menu" else (start(), False, None)
    if scr in ("good", "day", "orders") and 1 <= n <= PER_PAGE and s["off"] + n <= len(rows):
        x = rows[s["off"] + n - 1][0]
        return go("qty", good=x) if scr == "good" else go("sure", day=x) if scr == "day" else go("one", id=x)
    if scr == "one" and t == "1" and any(x[0] == s["id"] and x[3] for x in ctx["orders"]): return go("cancelled", {"cancel": s["id"]}, True)
    return s, False, None
