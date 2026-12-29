"""LynkSupport on a phone with buttons only (SUPPORT: help on every device is on every plan; USSD, a text message, or the same pages read aloud on a call):
ask for help, see your support tickets, hear the answer, answer it, or say that it is not solved. The same menu serves LynkOmni's own support and a business's
own help desk; only the name and the list of subjects differ. Python reference; ts/src/supportphone.ts must agree on contract/vectors/support-phone.v1.json.

Rules: asking needs no PIN, reading a ticket does, because a phone may be in someone else's hand (a duress PIN shows no ticket and looks the same, while the action
raises the silent alert); an urgent subject is never asked how much it stops the person; words are never required, so a caller who cannot write is still
helped; nobody's voice is recorded; the answer waits in this menu, so nothing is sent by text message (free ways first); a PIN is asked for only on the page that says so, never in a message."""
from core.channels import MAIN_MENU, MORE

PER_PAGE = 4                                       # subjects are whole sentences, and a page holds about 182 letters
SAID = 75                                          # letters of an answer on one page
WORDS_MIN, WORDS_MAX = 3, 160
# The order on a basic phone never changes, so a number keeps its meaning (MENU ORDER): what stops people most often first. A new subject goes at the end.
TOPICS = ("technical", "payments", "orders", "general", "access", "security", "fraud", "safety", "billing", "account", "privacy", "complaint", "ads")


def start(): return {"screen": "menu", "off": 0, "topic": "", "stops": "", "id": "", "in": False}


def words(text):
    """The words as they are kept, or None when they are too few or too many."""
    t = " ".join((text or "").split())
    return t if WORDS_MIN <= len(t) <= WORDS_MAX else None


def pages(text):
    """An answer in pieces that fit the phone, cut between words when it can be."""
    out, rest = [], " ".join((text or "").split())
    while len(rest) > SAID:
        cut = rest.rfind(" ", 1, SAID + 1); cut = cut if cut > SAID // 2 else SAID
        out.append(rest[:cut].strip()); rest = rest[cut:].strip()
    return out + [rest] if rest else out


def _rows(s, rows): return [("ch_s_choice", {"n": i + 1, "name": x[1]}) for i, x in enumerate(rows[s["off"]:s["off"] + PER_PAGE])] + ([("ch_more", {"n": MORE})] if len(rows) > s["off"] + PER_PAGE else [])
def _one(s, ctx): return next((x for x in ctx["tickets"]() if x["id"] == s["id"]), None)


def page(s, ctx):
    """ctx: name (LynkSupport or the business), topics and stops [(id, text)], fast [ids], tickets() [{id, number, about, step, by, who, said, may}] with may "answer",
    "again" or "", sent {number, by}, left (tries of the PIN). Returns [(word key, values)]."""
    scr = s["screen"]; back = ("ch_back", {"n": 0})
    if scr == "menu": return [("spc_title", {"name": ctx["name"]}), ("spc_ask", {"n": 1}), ("spc_mine", {"n": 2}), ("ch_end", {"n": 0})]
    if scr == "topic": return [("sup_topic", {}), *_rows(s, ctx["topics"]), back]
    if scr == "stops": return [("sup_stops", {}), *[("ch_s_choice", {"n": i + 1, "name": x[1]}) for i, x in enumerate(ctx["stops"])], back]
    if scr in ("write", "short"): return ([("spc_short", {})] if scr == "short" else []) + [("spc_write", {}), ("spc_skip", {"n": 1}), back]
    if scr == "sent": return [("spc_sent", {"number": ctx["sent"]["number"]}), ("spc_by", {"when": ctx["sent"]["by"]}), ("spc_text", {})]
    if scr in ("pin", "wrong"): return ([("bp_wrong_pin", {"left": ctx["left"]})] if scr == "wrong" else []) + [("bp_enter_pin", {}), back]
    if scr == "locked": return [("bp_locked", {})]
    if scr == "none": return [("spc_none", {}), back]
    if scr == "list": return [("spc_yours", {}), *_rows(s, [(x["id"], f"{x['about']}: {x['step']}") for x in ctx["tickets"]()]), back]
    if scr == "one":
        x = _one(s, ctx)
        if not x: return [("spc_none", {}), back]
        said = pages(x["said"]); out = [] if s["off"] else [("spc_ticket", {"number": x["number"], "step": x["step"]})]
        if said: out.append(("spc_said", {"name": x["who"], "text": said[s["off"]]}))
        elif x["by"]: out.append(("spc_by", {"when": x["by"]}))
        if s["off"] + 1 < len(said): out.append(("ch_more", {"n": MORE}))
        return out + ([("spc_answer", {"n": 1})] if x["may"] == "answer" else [("spc_again", {"n": 1})] if x["may"] == "again" else []) + [back]
    if scr in ("answer", "answer_short"): return ([("spc_short", {})] if scr == "answer_short" else []) + [("spc_write_answer", {}), back]
    if scr == "saved": return [("spc_saved", {}), ("spc_text", {})]
    return [("ch_bye", {})]


UP = {"topic": "menu", "stops": "topic", "write": "stops", "short": "stops", "pin": "menu", "wrong": "menu", "none": "menu", "list": "menu", "one": "list", "answer": "one", "answer_short": "one"}


def step(s, text, ctx):
    """One reply. (new state, ends, action or None). Actions: {"ask": {topic, stops, text}}, {"say": id, "text": words}, {"again": id}, {"duress": True}.
    ctx also: pin(typed) -> ok, duress, wrong or locked."""
    s, t = dict(s), (text or "").strip(); scr = s["screen"]; n = int(t) if t.isascii() and t.isdigit() and len(t) < 3 else -1
    def go(to, **k): s.update(screen=to, **k); return s, False, None
    def ends(to, action=None): s["screen"] = to; return s, True, action
    if scr == "menu":
        if t == "0": return ends("bye")
        return go("topic", off=0) if n == 1 else go("list" if s["in"] and ctx["tickets"]() else "none" if s["in"] else "pin", off=0) if n == 2 else (s, False, None)
    if scr not in UP: return s, True, None
    if t == MAIN_MENU: return {**start(), "in": s["in"]}, False, None
    if t == "0":
        if scr in ("topic", "list") and s["off"]: return go(scr, off=s["off"] - PER_PAGE)
        if scr == "one" and s["off"]: return go(scr, off=s["off"] - 1)
        return go("topic" if scr in ("write", "short") and s["topic"] in ctx["fast"] else UP[scr], off=0)
    if scr in ("topic", "list"):
        rows = ctx["topics"] if scr == "topic" else [(x["id"],) for x in ctx["tickets"]()]
        if t == MORE and len(rows) > s["off"] + PER_PAGE: return go(scr, off=s["off"] + PER_PAGE)
        if not (1 <= n <= PER_PAGE and s["off"] + n <= len(rows)): return s, False, None
        x = rows[s["off"] + n - 1][0]
        return go("one", id=x, off=0) if scr == "list" else go("write" if x in ctx["fast"] or not ctx["stops"] else "stops", topic=x, stops="", off=0)
    if scr == "stops": return go("write", stops=ctx["stops"][n - 1][0]) if 1 <= n <= len(ctx["stops"]) else (s, False, None)
    if scr in ("write", "short"):
        w = "" if t == "1" else words(t)
        return go("short") if w is None else ends("sent", {"ask": {"topic": s["topic"], "stops": s["stops"], "text": w}})
    if scr in ("pin", "wrong"):
        r = ctx["pin"](t)
        if r == "locked": return ends("locked")
        if r == "duress": s["screen"] = "none"; return s, False, {"duress": True}
        return go("list" if ctx["tickets"]() else "none", **{"in": True}, off=0) if r == "ok" else go("wrong")
    if scr == "one":
        x = _one(s, ctx)
        if x and t == MORE and s["off"] + 1 < len(pages(x["said"])): return go("one", off=s["off"] + 1)
        if x and n == 1 and x["may"] == "answer": return go("answer")
        if x and n == 1 and x["may"] == "again": return ends("saved", {"again": x["id"]})
        return s, False, None
    if scr in ("answer", "answer_short"):
        w = words(t); return go("answer_short") if w is None else ends("saved", {"say": s["id"], "text": w})
    return s, False, None


def parse_sms(text):
    """One text message: "1 words" asks for help, "2" says where the newest ticket stands (never its words), "2 words" answers it. Anything else is None."""
    t = " ".join((text or "").split()); head, _, rest = t.partition(" ")
    if head == "1": w = words(rest); return {"ask": w} if w else None
    if head == "2": w = words(rest); return {"where": True} if not rest else {"say": w} if w else None
    return None
