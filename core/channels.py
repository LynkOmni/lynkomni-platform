"""Text, USSD and voice channels for phones with no apps (BIZZ & DEVICE 48.17: the basic-phone device, interface phone.text).
One menu engine serves all three: a USSD session (the phone shows the pages the network sends), text messages (one command
per message) and a voice-call menu (the same pages read aloud, digits pressed). The engine is pure: it returns the page as word
keys with values, so every channel shows it in the person's language; the TypeScript port is ts/src/channels.ts and
contract/vectors/channels.v1.json proves they agree. The network side (USSD code, short code, voice number) belongs to a
licensed gateway per country (providers/registry.v1.json ussd_gateway), so the channel stays off until one is signed.

Rules: a sale is recorded only after the person's PIN (a duress PIN records it the same way and the page looks the same, while the
action carries duress so the cloud raises the silent alert; owner rule 2026-11-24); quantities are integer thousandths; a page fits one USSD screen
(USSD_MAX characters in English); agent, collection and partner requests are never offered here (online-only, enrolled devices).
"""
import re

USSD_MAX = 182
MENU = ("sell", "today", "stock", "help", "sos")      # a new line goes at the end: a number never changes its meaning
SCREENS = ("menu", "product", "qty", "pin", "done", "today", "stock", "help", "sos", "sos_sent", "bye")
MAIN_MENU = "00"                                    # NAVIGATION UPDATE 102.3: 00 goes to the Main menu from every menu, 0 stays Back
SUB_MENUS = ("product", "today", "stock", "help", "sos") # the menus that have a Back line; typing screens (quantity, PIN) never take 00
SOS_WORD = "sos"                                      # LynkSentry (catalog/protection.v1.json sos): the same word everywhere, typed or said, from any page
VOICE_BACK = "back"                                  # the voice gateway's word for back (its recogniser gives the meaning, not the language)
# MENU ORDER (owner 2026-12-18, catalog/navigation.v1.json menu_order basic_phone): a numbered menu keeps its numbers in every
# language; a long list shows PER_PAGE lines and "9 More" for the next page (0 goes back a page, then to the menu).
PER_PAGE = 8
MORE = "9"


def _fold(s):
    import unicodedata
    return "".join(c for c in unicodedata.normalize("NFD", str(s).strip().lower()) if not unicodedata.category(c).startswith("M"))


def heard(text, names=()):
    """A spoken reply from the voice menu as the digits the menus take: the word back is 0, like the key; on a list, saying an
    item's name (as shown on that page, case and accents ignored) is the same as pressing its number."""
    t = (text or "").strip()
    if t.lower() == VOICE_BACK:
        return "0"
    if names and not t.isdigit():
        for i, n in enumerate(names):
            if _fold(n) == _fold(t):
                return str(i + 1)
    return t


def asks_sos(text):
    """The word SOS, in any case, with or without full stops, spaces or wide letters; never a longer word."""
    import unicodedata
    return "".join(c for c in unicodedata.normalize("NFKC", str(text or "")).lower() if unicodedata.category(c).startswith("L")) == SOS_WORD and not any(c.isdigit() for c in str(text))


def start():
    return {"screen": "menu", "prod": None, "qty": None, "off": 0}


def _window(state, items):
    off = state.get("off", 0)
    return items[off:off + PER_PAGE], off + PER_PAGE < len(items)


def shown_names(state, ctx):
    """The names on the page the person is on, in order, for heard()."""
    if state["screen"] in ("product", "stock"):
        return [p[0] for p in _window(state, ctx["products"])[0]]
    return []


def page(state, ctx):
    """The page for a state: a list of (word key, values) lines. ctx: products [(name_key, price_text, level_text)], today (count, total_text)."""
    s = state["screen"]
    if s == "menu":
        return [("ch_title", {})] + [(f"ch_menu_{k}", {"n": i + 1}) for i, k in enumerate(MENU)] + [("ch_end", {"n": 0})]
    if s == "product":
        shown, more = _window(state, ctx["products"])
        return [("ch_pick_product", {})] + [("ch_product_line", {"n": i + 1, "name": p[0], "price": p[1]}) for i, p in enumerate(shown)] + ([("ch_more", {"n": MORE})] if more else []) + [("ch_back", {"n": 0}), ("ch_main_menu", {"n": MAIN_MENU})]
    if s == "qty":
        return [("ch_qty", {"name": ctx["products"][state["prod"]][0]})]
    if s == "pin":
        return [("ch_pin", {"qty": state["qty"], "name": ctx["products"][state["prod"]][0]})]
    if s == "done":
        return [("ch_sale_saved", {"receipt": ctx.get("receipt", "")})]
    if s == "today":
        return [("ch_today", {"count": ctx["today"][0], "total": ctx["today"][1]}), ("ch_back", {"n": 0}), ("ch_main_menu", {"n": MAIN_MENU})]
    if s == "stock":
        shown, more = _window(state, ctx["products"])
        return [("ch_stock_line", {"name": p[0], "level": p[2]}) for p in shown] + ([("ch_more", {"n": MORE})] if more else []) + [("ch_back", {"n": 0}), ("ch_main_menu", {"n": MAIN_MENU})]
    if s == "help":
        return [("ch_help", {}), ("ch_back", {"n": 0}), ("ch_main_menu", {"n": MAIN_MENU})]
    if s == "sos":
        return [("ch_sos", {}), ("ch_sos_yes", {"n": 1}), ("ch_back", {"n": 0}), ("ch_main_menu", {"n": MAIN_MENU})]
    if s == "sos_sent":
        return [("ch_sos_sent", {})]
    return [("ch_bye", {})]


def step(state, text, ctx):
    """One reply from the person. Returns (new state, ends, action or None). The action {"sale": prod, "qty_milli": n} is
    returned only after a correct PIN (ctx["pin_ok"](text))."""
    s, t = dict(state), (text or "").strip()
    scr = s["screen"]
    if asks_sos(t) and scr not in ("bye", "done"):               # help is never behind a menu or a PIN
        s["screen"] = "sos_sent"
        return s, True, {"sos": True}
    if t == MAIN_MENU and scr in SUB_MENUS: return start(), False, None
    if scr == "menu":
        if t == "0": s["screen"] = "bye"; return s, True, None
        if t.isdigit() and 1 <= int(t) <= len(MENU):
            s["screen"] = {"sell": "product", "today": "today", "stock": "stock", "help": "help", "sos": "sos"}[MENU[int(t) - 1]]
        return s, False, None
    if scr in ("product", "stock") and t == MORE and _window(s, ctx["products"])[1]:
        s["off"] = s.get("off", 0) + PER_PAGE
        return s, False, None
    if scr in ("product", "stock") and t == "0" and s.get("off", 0) > 0:
        s["off"] = max(0, s["off"] - PER_PAGE)
        return s, False, None
    if scr == "product":
        if t == "0": return start(), False, None
        shown = _window(s, ctx["products"])[0]
        if t.isdigit() and 1 <= int(t) <= len(shown): s["prod"] = s.get("off", 0) + int(t) - 1; s["screen"] = "qty"
        return s, False, None
    if scr == "qty":
        if t.isdigit() and 1 <= int(t) <= 999: s["qty"] = int(t); s["screen"] = "pin"
        return s, False, None
    if scr == "pin":
        if ctx["pin_ok"](t):
            s["screen"] = "done"
            return s, True, {"sale": s["prod"], "qty_milli": s["qty"] * 1000}
        if ctx.get("pin_duress", lambda _t: False)(t):           # the same page; the cloud raises DuressSignalled silently
            s["screen"] = "done"
            return s, True, {"sale": s["prod"], "qty_milli": s["qty"] * 1000, "duress": True}
        return start(), False, None                               # a wrong PIN records nothing and goes back to the menu
    if scr == "sos":
        if t == "1":
            s["screen"] = "sos_sent"
            return s, True, {"sos": True}
        return (start(), False, None) if t == "0" else (s, False, None)
    if scr in ("today", "stock", "help"):
        return (start(), False, None) if t == "0" else (s, False, None)
    return s, True, None


def parse_sms(text):
    """A text-message command, the same numbers as the menu so it works in every language: "1 <product> <quantity> <PIN>" sells,
    "2" today's sales, "3" stock, "4" help, "5" asks whether to send an SOS and "5 1" sends it, like the word SOS. None when the message is not a command."""
    if asks_sos(text):
        return {"command": "sos_sent"}
    parts = re.split(r"\s+", (text or "").strip())
    if not parts or not parts[0].isdigit() or not 1 <= int(parts[0]) <= len(MENU):
        return None
    what = MENU[int(parts[0]) - 1]
    if what == "sell":
        if len(parts) != 4 or not all(x.isdigit() for x in parts[1:]) or int(parts[1]) < 1 or not 1 <= int(parts[2]) <= 999:
            return {"command": "help"}
        return {"command": "sell", "product": int(parts[1]) - 1, "qty_milli": int(parts[2]) * 1000, "pin": parts[3]}
    if what == "sos" and parts[1:] == ["1"]:
        return {"command": "sos_sent"}
    return {"command": what}


# ---- LynkQueue for a person with a basic phone (NEW UPDATE 4, LynkQ; build section 3B): the place's short code or number.
# The same number menu by USSD, by text message and read aloud on a voice call. No account and no name; the phone number is
# kept only for that ticket's messages. The queue keeper alone gives the ticket number: the menu only asks.
Q_LATE, Q_LEAVE = 8, 9             # by text message: 8 is Running late, 9 is Leave queue (so a place can offer up to 7 sections by text)


def queue_start(has_ticket=False):
    return {"screen": "ticket" if has_ticket else "sections"}


def queue_page(state, ctx):
    """ctx: place (text), sections [[name, waiting, about_minutes, open]], ticket None or {"number", "place", "minutes", "state", "late_used"}."""
    s = state["screen"]
    if s == "sections":
        return [("ch_q_title", {"place": ctx["place"]})] + [("ch_q_section" if sec[3] else "ch_q_section_closed", {"n": i + 1, "name": sec[0], "waiting": sec[1], "minutes": sec[2]})
                                                              for i, sec in enumerate(ctx["sections"])] + [("ch_end", {"n": 0})]
    if s == "ticket":
        tk = ctx["ticket"]
        if tk["state"] != "waiting":
            return [("ch_q_called" if tk["state"] == "called" else "ch_q_over", {"number": tk["number"], "counter": tk.get("counter", "")})]
        return [("ch_q_ticket", {"number": tk["number"], "place": tk["place"], "minutes": tk["minutes"]})] + ([] if tk["late_used"] else [("ch_q_late", {"n": 1})]) + [("ch_q_leave", {"n": 2}), ("ch_end", {"n": 0})]
    if s == "left":
        return [("ch_q_left", {})]
    return [("ch_bye", {})]


def queue_step(state, text, ctx):
    """One reply. Returns (new state, ends, action or None). Actions: {"join": section index}, {"running_late": True}, {"leave": True},
    {"ask": intent} (a question in words on the ticket page, when ctx carries "ask" phrasings: the caller reads out
    core.queue_tickets.ask_answer; Running late and Leave still need their number); the caller asks the cloud, which passes it to
    the place's queue keeper."""
    s, t = dict(state), (text or "").strip()
    if s["screen"] == "sections":
        if t == "0": s["screen"] = "bye"; return s, True, None
        if t.isdigit() and 1 <= int(t) <= len(ctx["sections"]) and ctx["sections"][int(t) - 1][3]:
            s["screen"] = "ticket"; return s, False, {"join": int(t) - 1}
        return s, False, None
    if s["screen"] == "ticket":
        tk = ctx["ticket"]
        if t == "0" or tk["state"] != "waiting": s["screen"] = "bye"; return s, True, None
        if t == "1" and not tk["late_used"]: return s, False, {"running_late": True}
        if t == "2": s["screen"] = "left"; return s, True, {"leave": True}
        if t and not t.isdigit() and ctx.get("ask"):          # a question in the person's own words, said or typed (section 6)
            from core import queue_tickets as QT
            intent = QT.ask_intent(t, ctx["ask"])
            return s, False, {"ask": intent or "unknown"}
        return s, False, None
    return s, True, None


def parse_queue_sms(text, sections):
    """A text message to the place's number: the section's number joins, 8 is Running late, 9 is Leave queue. None when it is not a command."""
    t = (text or "").strip()
    if not t.isdigit(): return None
    n = int(t)
    if n == Q_LATE: return {"command": "running_late"}
    if n == Q_LEAVE: return {"command": "leave"}
    if 1 <= n <= min(sections, Q_LATE - 1): return {"command": "join", "section": n - 1}
    return None


# ---- LynkSurvey for a person with a basic phone (NEW UPDATE 4, LynkS; build section 3B): the organisation's short code or number.
# The same number menu by USSD, by text message and read aloud on a voice call; one question a page; no account needed. Only the
# question types that fit a number reply are asked here (a 1 to 5 rating with words, a 0 to 10 score, yes or no, one choice);
# written answers are left to the other ways. The answers go to the cloud, which checks them like every other answer.
S_TYPES = ("rating", "stars", "score", "yes_no", "choice")


def survey_start():
    return {"screen": "intro", "i": 0, "answers": []}


def _asked(ctx):
    return [q for q in ctx["questions"] if q["type"] in S_TYPES]


def survey_page(state, ctx):
    """ctx: org (text), minutes, anonymous (bool), questions [{"id", "type", "text", "choices"?}] in the person's language."""
    s, qs = state["screen"], _asked(ctx)
    if s == "intro":
        return [("ch_s_intro", {"org": ctx["org"], "count": len(qs), "minutes": ctx["minutes"]})] + ([("ch_s_anon", {})] if ctx["anonymous"] else []) + [("ch_s_start", {"n": 1}), ("ch_end", {"n": 0})]
    if s == "question":
        q = qs[state["i"]]
        head = [("ch_s_q", {"i": state["i"] + 1, "of": len(qs), "text": q["text"]})]
        if q["type"] in ("rating", "stars"): return head + [("ch_s_rate", {})]
        if q["type"] == "score": return head + [("ch_s_score", {})]
        if q["type"] == "yes_no": return head + [("ch_s_yes", {"n": 1}), ("ch_s_no", {"n": 2})]
        return head + [("ch_s_choice", {"n": i + 1, "name": c}) for i, c in enumerate(q["choices"])]
    if s == "done":
        return [("ch_s_done", {})]
    return [("ch_bye", {})]


def _reply(q, t):
    """The answer a reply gives, or None when the reply does not fit the question."""
    if not t.isdigit(): return None
    n = int(t)
    if q["type"] in ("rating", "stars") and 1 <= n <= 5: return {"q": q["id"], "number": n}
    if q["type"] == "score" and 0 <= n <= 10: return {"q": q["id"], "number": n}
    if q["type"] == "yes_no" and n in (1, 2): return {"q": q["id"], "choice": "yes" if n == 1 else "no"}
    if q["type"] == "choice" and 1 <= n <= len(q["choices"]): return {"q": q["id"], "choice": q["choices"][n - 1]}
    return None


def survey_step(state, text, ctx):
    """One reply. Returns (new state, ends, action or None); the action {"answers": [...]} comes once, when the last question is answered."""
    s, t, qs = {**state, "answers": list(state["answers"])}, (text or "").strip(), _asked(ctx)
    if s["screen"] == "intro":
        if t == "0" or not qs: s["screen"] = "bye"; return s, True, None
        if t == "1": s["screen"] = "question"; return s, False, None
        return s, False, None
    if s["screen"] == "question":
        a = _reply(qs[s["i"]], t)
        if a is None: return s, False, None
        s["answers"].append(a)
        if s["i"] + 1 < len(qs): s["i"] += 1; return s, False, None
        s["screen"] = "done"; return s, True, {"answers": s["answers"]}
    return s, True, None


# ---- LynkMap for a person with a basic phone (MAP 20 and 49): no device location is ever used or asked for. The person types where they are
# (a town, a street or a place code), picks what they need, and gets the nearest ones, the open ones first.
MAP_NEEDS = ("clinic", "pharmacy", "fuel")
MAP_PAGE = 3


def map_start():
    return {"screen": "where", "place": "", "need": "", "off": 0}


def map_page(state, ctx):
    """ctx: place(text) -> the place's name or None; find(place, need) -> the lines already written in the person's language."""
    s = state["screen"]
    if s in ("where", "lost"):
        return ([("mp_nothing", {})] if s == "lost" else []) + [("mp_f_where", {}), ("ch_end", {"n": 0})]
    if s == "need":
        return [("mp_f_need", {"place": state["place"]})] + [("ch_s_choice", {"n": i + 1, "name": ctx["names"][k]}) for i, k in enumerate(MAP_NEEDS)] + [("ch_back", {"n": 0})]
    if s == "near":
        rows = ctx["find"](state["place"], state["need"]); shown = rows[state["off"]:state["off"] + MAP_PAGE]
        return ([("ch_s_choice", {"n": state["off"] + i + 1, "name": x}) for i, x in enumerate(shown)] or [("mp_nothing", {})]) + ([("ch_more", {"n": MORE})] if state["off"] + MAP_PAGE < len(rows) else []) + [("ch_back", {"n": 0}), ("ch_main_menu", {"n": MAIN_MENU})]
    return [("ch_bye", {})]


def map_step(state, text, ctx):
    """One reply. Returns (new state, ends). Nothing is kept: not the place, not the number."""
    s, t = dict(state), (text or "").strip()
    if s["screen"] in ("where", "lost"):
        if t == "0": s["screen"] = "bye"; return s, True
        name = ctx["place"](t) if t else None
        s.update(screen="need", place=name) if name else s.update(screen="lost")
        return s, False
    if s["screen"] == "need":
        if t == "0": return map_start(), False
        if t.isdigit() and 1 <= int(t) <= len(MAP_NEEDS): s.update(screen="near", need=MAP_NEEDS[int(t) - 1], off=0)
        return s, False
    if s["screen"] == "near":
        if t == MAIN_MENU: return map_start(), False
        if t == "0": s["screen"] = "need"
        elif t == str(MORE) and s["off"] + MAP_PAGE < len(ctx["find"](s["place"], s["need"])): s["off"] += MAP_PAGE
        return s, False
    return s, True


# ---- LynkLayout for a person with a basic phone (SEAT, build section 8): the same choice by USSD and read aloud on a call. A section, how many,
# and the free places together that the layout offers. The menu only asks: places are booked when the payment provider confirms.
SEATS_MAX = 6


def seats_start():
    return {"screen": "sections", "section": -1, "n": 0, "off": 0}


def seats_page(state, ctx):
    """ctx: name (text), sections [[name, price, free]], offers(section, n) -> [[places, total]], both already written for the person."""
    s, back = state["screen"], [("ch_back", {"n": 0}), ("ch_main_menu", {"n": MAIN_MENU})]
    if s == "sections":
        return [("ch_b_title", {"name": ctx["name"]})] + [("ch_b_section" if c[2] else "ch_b_full", {"n": i + 1, "name": c[0], "price": c[1], "left": c[2]}) for i, c in enumerate(ctx["sections"])] + [("ch_end", {"n": 0})]
    if s == "many":
        return [("ch_b_many", {"max": SEATS_MAX}), *back]
    if s == "offer":
        l = ctx["offers"](state["section"], state["n"]); o = l[state["off"]] if state["off"] < len(l) else None
        return ([("ch_b_offer", {"places": o[0], "total": o[1]}), ("ch_b_take", {"n": 1})] + ([("ch_b_other", {"n": 2})] if state["off"] + 1 < len(l) else []) if o else [("ch_b_none", {})]) + back
    if s == "asked":
        return [("ch_b_asked", {"places": ctx["offers"](state["section"], state["n"])[state["off"]][0]})]
    return [("ch_bye", {})]


def seats_step(state, text, ctx):
    """One reply. Returns (new state, ends, action or None); the action {"ask": [section, n, which offer]} goes to the cloud, which holds the places only
    while the payment is asked for."""
    s, t = dict(state), (text or "").strip(); at = s["screen"]
    if at == "sections":
        if t == "0": s["screen"] = "bye"; return s, True, None
        if t.isdigit() and 1 <= int(t) <= len(ctx["sections"]) and ctx["sections"][int(t) - 1][2]: s.update(screen="many", section=int(t) - 1)
        return s, False, None
    if at in ("many", "offer") and t == MAIN_MENU: return seats_start(), False, None
    if at == "many":
        if t == "0": return seats_start(), False, None
        if t.isdigit() and 1 <= int(t) <= SEATS_MAX: s.update(screen="offer", n=int(t), off=0)
        return s, False, None
    if at == "offer":
        l = ctx["offers"](s["section"], s["n"])
        if t == "0": s.update(screen="many", off=0)
        elif t == "1" and s["off"] < len(l): s["screen"] = "asked"; return s, True, {"ask": [s["section"], s["n"], s["off"]]}
        elif t == "2" and s["off"] + 1 < len(l): s["off"] += 1
        return s, False, None
    return s, True, None


# ---- requests from a layout for a seller with a basic phone (LL piece 11, build section 8): what, when, where and how many, and the seller's own figures;
# its yes needs the PIN, and is written by the cloud. Nobody's name is in it.
HIRE_PAGE = 6


def hire_start():
    return {"screen": "list", "i": -1, "yes": False}


def hire_page(state, ctx):
    """ctx: requests [{what, day, area, people, price, share, gets}], already written for the person; pin_ok(text)."""
    s, l = state["screen"], ctx["requests"][:HIRE_PAGE]
    if s == "list":
        return ([("ch_h_title", {"n": len(ctx["requests"])})] + [("ch_h_one", {"n": i + 1, "what": x["what"], "day": x["day"], "people": x["people"]}) for i, x in enumerate(l)] if l else [("ch_h_none", {})]) + [("ch_end", {"n": 0})]
    if s == "one":
        x = l[state["i"]]
        return [("ch_h_ask", {k: x[k] for k in ("what", "day", "area", "people")}), ("ch_h_money", {k: x[k] for k in ("price", "share", "gets")}), ("ch_h_yes", {"n": 1}), ("ch_h_no", {"n": 2}), ("ch_back", {"n": 0}), ("ch_main_menu", {"n": MAIN_MENU})]
    if s == "pin":
        return [("ch_h_pin", {}), ("ch_back", {"n": 0}), ("ch_main_menu", {"n": MAIN_MENU})]
    if s == "said":
        return [("ch_h_said_yes" if state["yes"] else "ch_h_said_no", {})]
    return [("ch_bye", {})]


def hire_step(state, text, ctx):
    """One reply. Returns (new state, ends, action or None); the action {"reply": [which, yes]} goes to the cloud with the share that was read out."""
    s, t = dict(state), (text or "").strip(); at = s["screen"]
    if at == "list":
        if t == "0": s["screen"] = "bye"; return s, True, None
        if t.isdigit() and 1 <= int(t) <= len(ctx["requests"][:HIRE_PAGE]): s.update(screen="one", i=int(t) - 1)
        return s, False, None
    if at in ("one", "pin") and t == MAIN_MENU: return hire_start(), False, None
    if at == "one":
        if t == "0": return hire_start(), False, None
        if t in ("1", "2"): s.update(screen="pin", yes=t == "1")
        return s, False, None
    if at == "pin":
        if t == "0": s["screen"] = "one"; return s, False, None
        if ctx["pin_ok"](t): s["screen"] = "said"; return s, True, {"reply": [s["i"], s["yes"]]}
        return s, False, None
    return s, True, None


# ---- a village's shares for a family with a basic phone (section 8, task HOM-28): its own nights, meals and part, and the whole to check it by. The number that calls is the family;
# no other family is ever named. "This is not right" is written by the cloud as a question for the desk.
def share_start():
    return {"screen": "month", "i": 0}


def share_page(state, ctx):
    """ctx: name, months [{month, nights, meals, amount, income, fund}], already written for the person; no months when the number is on no list."""
    s = state["screen"]
    if not ctx.get("months"): return [("ch_v_none", {})]
    if s == "said": return [("ch_v_said", {})]
    if s == "bye": return [("ch_bye", {})]
    x = ctx["months"][state["i"]]
    return [("ch_v_month", {"name": ctx["name"], "month": x["month"], "nights": x["nights"], "meals": x["meals"]}), ("ch_v_part", {"amount": x["amount"]}), ("ch_v_all", {"income": x["income"], "fund": x["fund"]})] \
        + ([("ch_v_last", {"n": 1})] if state["i"] == 0 and len(ctx["months"]) > 1 else []) + [("ch_v_wrong", {"n": 2}), ("ch_back" if state["i"] else "ch_end", {"n": 0})] + ([("ch_main_menu", {"n": MAIN_MENU})] if state["i"] else [])


def share_step(state, text, ctx):
    """One reply. Returns (new state, ends, action or None); the action {"doubt": which month} goes to the cloud."""
    s, t = dict(state), (text or "").strip()
    if not ctx.get("months") or s["screen"] != "month": return s, True, None
    if t == MAIN_MENU: return share_start(), False, None
    if t == "0":
        if s["i"]: return share_start(), False, None
        s["screen"] = "bye"; return s, True, None
    if t == "1" and s["i"] == 0 and len(ctx["months"]) > 1: s["i"] = 1; return s, False, None
    if t == "2": s["screen"] = "said"; return s, True, {"doubt": s["i"]}
    return s, False, None


def render(lines, words):
    """English (or any language) text of a page; words maps keys to templates with {name} values."""
    out = []
    for key, vals in lines:
        w = words[key]
        out.append(re.sub(r"\{(\w+)\}", lambda m: str(vals.get(m.group(1), m.group(0))), w))
    return "\n".join(out)


class ChannelGateway:
    """A licensed gateway per country that gives LynkOmni a USSD code, a text-message short code and a voice-menu number, and
    passes each session to the engine above (providers/registry.v1.json ussd_gateway)."""
    def numbers(self, country):
        raise NotImplementedError


class SandboxChannelGateway(ChannelGateway):
    """SANDBOX: no real code or number exists until a gateway is signed, so it returns none and says so; screens show the
    channel's when_off state ("Coming to your country soon.") to real users and a labelled sample in the emulators."""
    def numbers(self, country):
        return {"country": country, "ussd": None, "sms": None, "voice": None, "status": "sandbox"}


def aloud(text):
    """A page read aloud on a voice call says each Lynk name the way people say it ("Link P O S"), from the names register."""
    from core import names
    return names.speakable(text)
