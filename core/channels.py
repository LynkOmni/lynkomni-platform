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
MENU = ("sell", "today", "stock", "help", "suggest", "sos")   # suggest: an idea for LynkOmni in a few words (FEEDBACK UPDATE 115.2)
IDEA_MIN, IDEA_MAX = 3, 160      # a new line goes at the end: a number never changes its meaning
SCREENS = ("menu", "product", "qty", "pin", "done", "today", "stock", "help", "suggest", "suggested", "sos", "sos_sent", "bye")
MAIN_MENU = "00"                                    # NAVIGATION UPDATE 102.3: 00 goes to the Main menu from every menu, 0 stays Back
SUB_MENUS = ("product", "today", "stock", "help", "suggest", "sos") # the menus that have a Back line; typing screens (quantity, PIN) never take 00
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
    if s == "suggest":
        return [("ch_sg_write", {}), ("ch_back", {"n": 0}), ("ch_main_menu", {"n": MAIN_MENU})]
    if s == "suggested":
        return [("ch_sg_saved", {})]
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
            s["screen"] = {"sell": "product", "today": "today", "stock": "stock", "help": "help", "suggest": "suggest", "sos": "sos"}[MENU[int(t) - 1]]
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
    if scr == "suggest":
        if t == "0": return start(), False, None
        i = idea(t)
        if i: s["screen"] = "suggested"; return s, True, {"suggest": i}
        return s, False, None                                    # a digit or an empty line is not an idea: the page asks again
    if scr in ("today", "stock", "help"):
        return (start(), False, None) if t == "0" else (s, False, None)
    return s, True, None


def idea(text):
    """The words of an idea as sent, at most IDEA_MAX characters, or None: it needs at least IDEA_MIN letters."""
    t = re.sub(r"\s+", " ", (text or "").strip())[:IDEA_MAX].strip()
    return t if sum(c.isalpha() for c in t) >= IDEA_MIN else None


def parse_sms(text):
    """A text-message command, the same numbers as the menu so it works in every language: "1 <product> <quantity> <PIN>" sells,
    "2" today's sales, "3" stock, "4" help, "5 <words>" an idea. None when the message is not a command."""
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
    if what == "suggest":
        i = idea(" ".join(parts[1:]))
        return {"command": "suggest", "text": i} if i else {"command": "suggest"}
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


# ---- LynkGate for a person with a basic phone (GATE UPDATE, blueprint 90): open my gate, my balance, a code for a visitor, pay by plate.
# Opening and making a code need the person's PIN every time (a duress PIN looks the same and the action carries duress); a charge is
# paid only when the mobile money provider says so, so the menu only asks the person to approve it on this phone.
GATE_MENU = ("open", "balance", "visitor", "plate")


def gate_start():
    return {"screen": "menu", "want": "", "plate": ""}


def gate_page(state, ctx):
    """ctx: place (text), balance (text or None), opened (bool), code (code, until) or None, owed(plate) -> text or None."""
    s = state["screen"]
    if s == "menu":
        return [("ga_b_title", {"place": ctx["place"]})] + [("ch_s_choice", {"n": i + 1, "name": ctx["names"][k]}) for i, k in enumerate(GATE_MENU)] + [("ch_end", {"n": 0})]
    if s == "pin": return [("ppl_door_pin", {})]
    if s == "open": return [("ga_opened", {})] if ctx.get("opened") else [("ga_b_not_open", {})]
    if s == "balance": return [("ga_p_balance", {"amount": ctx["balance"]}) if ctx.get("balance") is not None else ("ga_k_no_account", {}), ("ch_back", {"n": 0})]
    if s == "visitor": return [("ga_b_code", {"code": ctx["code"][0], "time": ctx["code"][1]})] if ctx.get("code") else [("ga_b_no_code", {})]
    if s == "plate": return [("ga_b_plate", {}), ("ch_back", {"n": 0})]
    if s == "owed":
        due = ctx["owed"](state["plate"])
        return [("ga_to_pay", {"amount": due}), ("ch_s_choice", {"n": 1, "name": ctx["names"]["pay"]}), ("ch_back", {"n": 0})] if due else [("ga_k_no_charge", {}), ("ch_back", {"n": 0})]
    if s == "asked": return [("ga_b_approve", {})]
    return [("ch_bye", {})]


def gate_step(state, text, ctx):
    """One reply. Returns (new state, ends, action or None). Actions: {"open": True}, {"visitor": True}, {"pay": plate}."""
    s, t = dict(state), (text or "").strip()
    scr = s["screen"]
    if scr == "menu":
        if t == "0": s["screen"] = "bye"; return s, True, None
        if t.isdigit() and 1 <= int(t) <= len(GATE_MENU):
            want = GATE_MENU[int(t) - 1]
            s.update(want=want, screen="pin" if want in ("open", "visitor") else want)
        return s, False, None
    if scr == "pin":
        duress = ctx.get("pin_duress", lambda _t: False)(t)
        if not duress and not ctx["pin_ok"](t): return gate_start(), False, None      # a wrong PIN opens nothing and goes back to the menu
        s["screen"] = s["want"]
        return s, True, dict({s["want"]: True}, **({"duress": True} if duress else {}))
    if scr == "plate":
        if t == "0": return gate_start(), False, None
        if t: s.update(plate=t[:20], screen="owed")
        return s, False, None
    if scr == "owed":
        if t == "0": return gate_start(), False, None
        if t == "1" and ctx["owed"](s["plate"]): s["screen"] = "asked"; return s, True, {"pay": s["plate"]}
        return s, False, None
    if scr == "balance": return (gate_start(), False, None) if t == "0" else (s, False, None)
    return s, True, None


# ---- LynkCCTV for an owner with a basic phone (CCTV UPDATE, blueprint 89): the alarms of the site, and open or closed. Going there takes one
# key; opening the site and calling an alarm nothing need the PIN every time (a duress PIN looks the same and the action carries duress).
# Closing the site only protects it more, so it needs none. No picture is ever sent to a basic phone.
CAM_MENU = ("alarms", "open", "closed")


def cam_start():
    return {"screen": "menu", "want": "", "id": "", "off": 0}


def cam_page(state, ctx):
    """ctx: place, mode ("open" or "closed"), names (alarms, open, closed, go, nothing), alarms [(id, text)]."""
    s, back = state["screen"], ("ch_back", {"n": 0})
    if s == "menu": return [("cv_b_title", {"place": ctx["place"]}), ("cv_b_now", {"mode": ctx["names"][ctx["mode"]]})] + [("ch_s_choice", {"n": i + 1, "name": ctx["names"][k]}) for i, k in enumerate(CAM_MENU)] + [("ch_end", {"n": 0})]
    if s == "alarms":
        rows = ctx["alarms"]
        if not rows: return [("ga_r_calm", {}), back]
        return [("ch_s_choice", {"n": i + 1, "name": x[1]}) for i, x in enumerate(rows[state["off"]:state["off"] + PER_PAGE])] + ([("ch_more", {"n": MORE})] if len(rows) > state["off"] + PER_PAGE else []) + [back]
    if s == "one":
        now = [x[1] for x in ctx["alarms"] if x[0] == state["id"]]
        return [("cv_b_alarm", {"text": now[0]}), ("ch_s_choice", {"n": 1, "name": ctx["names"]["go"]}), ("ch_s_choice", {"n": 2, "name": ctx["names"]["nothing"]}), back] if now else [("ga_r_calm", {}), back]
    if s == "pin": return [("ppl_door_pin", {}), back]
    if s in ("open", "closed"): return [("cv_b_now", {"mode": ctx["names"][s]})]
    return [("ch_bye", {})]


def cam_step(state, text, ctx):
    """One reply. Returns (new state, ends, action or None). Actions: {"mode": "open" or "closed"}, {"go": alarm}, {"nothing": alarm}."""
    s, t = dict(state), (text or "").strip()
    scr = s["screen"]
    if scr == "menu":
        if t == "0": s["screen"] = "bye"; return s, True, None
        want = CAM_MENU[int(t) - 1] if t in ("1", "2", "3") else ""
        if want == "closed": s["screen"] = "closed"; return s, True, {"mode": "closed"}
        if want: s.update(want=want, off=0, screen="pin" if want == "open" else "alarms")
        return s, False, None
    if scr == "pin":
        if t == "0": return cam_start(), False, None
        duress = ctx.get("pin_duress", lambda _t: False)(t)
        if not duress and not ctx["pin_ok"](t): return cam_start(), False, None      # a wrong PIN changes nothing and goes back to the menu
        s["screen"] = "open" if s["want"] == "open" else "bye"
        return s, True, dict({"mode": "open"} if s["want"] == "open" else {"nothing": s["id"]}, **({"duress": True} if duress else {}))
    if t == MAIN_MENU: return cam_start(), False, None
    if scr == "alarms":
        rows = ctx["alarms"]
        if t == "0":
            if s["off"]: s["off"] -= PER_PAGE; return s, False, None
            return cam_start(), False, None
        if t == MORE and len(rows) > s["off"] + PER_PAGE: s["off"] += PER_PAGE; return s, False, None
        if t.isdigit() and 1 <= int(t) <= PER_PAGE and s["off"] + int(t) <= len(rows): s.update(id=rows[s["off"] + int(t) - 1][0], screen="one")
        return s, False, None
    if scr == "one":
        if t == "0": s.update(screen="alarms", off=0); return s, False, None
        if not any(x[0] == s["id"] for x in ctx["alarms"]): return s, False, None
        if t == "1": s["screen"] = "bye"; return s, True, {"go": s["id"]}
        if t == "2": s.update(want="nothing", screen="pin")
        return s, False, None
    return s, True, None


# ---- LynkExchange for a person with a basic phone (EXCHANGE UPDATE, blueprint 65): today's rate, tell me when a rate is reached, my
# alerts. No money is sent from this menu. A rate always shows its time and says when it is old; an alert is told once and waits in the
# phone's own messages, so it costs nobody a text. A star is the point in a number, because a keypad has no other.
XC_MENU = ("rates", "tell", "alerts")


def xc_start():
    return {"screen": "menu", "want": "", "cur": "", "id": "", "off": 0}


def xc_page(state, ctx):
    """ctx: names (rates, tell, alerts, remove), home (code), curs [(code, name)], rate(code) -> {n, time, old} or None,
    alerts [(id, code, number)], full (bool), told (number) for the alert just made."""
    s, back = state["screen"], ("ch_back", {"n": 0})
    pick = lambda rows: [("ch_s_choice", {"n": i + 1, "name": x}) for i, x in enumerate(rows[state["off"]:state["off"] + PER_PAGE])] + ([("ch_more", {"n": MORE})] if len(rows) > state["off"] + PER_PAGE else []) + [back]
    if s == "menu": return [("xc_t_rates", {})] + [("ch_s_choice", {"n": i + 1, "name": ctx["names"][k]}) for i, k in enumerate(XC_MENU)] + [("ch_end", {"n": 0})]
    if s == "cur": return pick([n for _, n in ctx["curs"]])
    if s == "rate":
        r = ctx["rate"](state["cur"])
        return ([("xb_b_rate", {"a": state["cur"], "n": r["n"], "b": ctx["home"]}), ("xb_changed", {"time": r["time"]})] + ([("xc_old", {})] if r["old"] else []) if r else [("xc_none", {})]) + [back]
    if s == "type": return [("xc_alert", {"a": state["cur"], "b": ctx["home"]}), back]
    if s == "told": return [("xc_alert_on", {"a": state["cur"], "n": ctx["told"], "b": ctx["home"]}), ("xb_b_where", {})]
    if s == "full": return [("xc_full", {}), ("xc_full_how", {}), back]
    if s == "alerts": return pick([f"{c} 1 = {ctx['home']} {n}" for _, c, n in ctx["alerts"]]) if ctx["alerts"] else [("xb_b_none", {}), back]
    if s == "one": return [("xb_b_rate", {"a": c, "n": n, "b": ctx["home"]}) for i, c, n in ctx["alerts"] if i == state["id"]] + [("ch_s_choice", {"n": 1, "name": ctx["names"]["remove"]}), back]
    return [("ch_bye", {})]


def xc_step(state, text, ctx):
    """One reply. Returns (new state, ends, action or None). Actions: {"alert": [code, number typed]}, {"stop": alert id}."""
    s, t = dict(state), (text or "").strip()
    scr = s["screen"]
    if scr == "menu":
        if t == "0": s["screen"] = "bye"; return s, True, None
        if t.isdigit() and 1 <= int(t) <= len(XC_MENU):
            want = XC_MENU[int(t) - 1]
            s.update(want=want, off=0, screen="alerts" if want == "alerts" else "full" if want == "tell" and ctx["full"] else "cur")
        return s, False, None
    if t == MAIN_MENU and scr != "told": return xc_start(), False, None
    if scr in ("cur", "alerts"):
        rows = ctx["curs"] if scr == "cur" else ctx["alerts"]
        if t == "0":
            if s["off"]: s["off"] -= PER_PAGE; return s, False, None
            return xc_start(), False, None
        if t == MORE and len(rows) > s["off"] + PER_PAGE: s["off"] += PER_PAGE; return s, False, None
        if t.isdigit() and 1 <= int(t) <= PER_PAGE and s["off"] + int(t) <= len(rows):
            row = rows[s["off"] + int(t) - 1]
            s.update(cur=row[0], screen="type" if s["want"] == "tell" else "rate") if scr == "cur" else s.update(id=row[0], screen="one")
        return s, False, None
    if scr in ("rate", "full"): return (xc_start(), False, None) if t == "0" else (s, False, None)
    if scr == "type":
        if t == "0": s["screen"] = "cur"; return s, False, None
        n = t.replace("*", ".")
        if not ctx["number"](n): return s, False, None          # not a number above nothing: the same question again
        s["screen"] = "told"
        return s, True, {"alert": [s["cur"], n]}
    if scr == "one":
        if t == "1": s.update(screen="alerts", off=0); return s, False, {"stop": s["id"]}
        if t == "0": s.update(screen="alerts", off=0)
        return s, False, None
    return s, True, None


# LynkCheck by basic phone (CHECK UPDATE, blueprint 117; build section 7): the person types the code printed on a paper, a ticket or a
# product label and hears whether it is real. No account is needed, nobody's name is said and nothing is kept.
CHECK_HOW = ("replaced", "cancelled", "expired", "not_real", "not_found", "used", "scanned_too_often", "recalled")


def check_start():
    return {"screen": "ask", "code": ""}


def check_page(state, ctx):
    """ctx: find(text) -> {"native", "name", "day"} of the code, or None when no such code exists."""
    if state["screen"] == "ask": return [("kc_code", {}), ("ch_end", {"n": 0})]
    if state["screen"] == "said":
        x = ctx["find"](state["code"]) or {"native": "not_found"}; n = x["native"]
        return [(f"kc_r_{n}", {})] + ([(f"kc_h_{n}", {"name": x.get("name", "")})] if n in CHECK_HOW else []) + ([("kc_made", {"name": x["name"], "day": x["day"]})] if x.get("name") else []) + [("ch_back", {"n": 0})]
    return [("ch_bye", {})]


def check_step(state, text, ctx):
    """One reply. Returns (new state, ends). 0 goes back, and ends the call on the first page."""
    s, t = dict(state), (text or "").strip()
    if s["screen"] == "ask":
        if t == "0": s["screen"] = "bye"; return s, True
        if t: s.update(screen="said", code=t)
        return s, False
    if s["screen"] == "said":
        if t in ("0", MAIN_MENU): return check_start(), False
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


# Pay a provider by basic phone (blueprint 85; build section 9): a person buys airtime, a power token or pays a bill with number menus.
# The cloud asks the provider and the payment partner (services/essential_phone.py); the partner's own request comes to the phone and is
# answered there, so no PIN is ever typed here. The code is read again under My purchases, never sent by text message.
PV_LATEST = 5                                         # how many past purchases one page lists


def provider_start():
    return {"screen": "home", "off": 0, "service": None, "provider": None, "offer": None, "amount": None, "detail": "", "sign": 0, "one": None}


def _pv_list(items, off):
    return items[off:off + PER_PAGE], off + PER_PAGE < len(items)


def _pv_offers(s, ctx):
    """The offers as names, and one more line for typing an amount where the service takes any amount."""
    return [o[1] for o in ctx["offers"](s["service"], s["provider"])] + ([ctx["say"]("es_other_amount")] if ctx["kind"](s["service"]) == "open_or_offer" else [])


def _pv_rows(s, ctx):
    if s["screen"] == "service": return "es_first", [x[1] for x in ctx["services"]()]
    if s["screen"] == "provider": return "es_provider", [x[1] for x in ctx["providers"](s["service"])]
    return "es_choose", _pv_offers(s, ctx)


def provider_page(s, ctx):
    """ctx: say(word), services() and providers(service) and offers(service, provider) as (id, name) lists, kind(service) how its
    amount is set, detail(service) which number it needs, own the phone's own number, limits, minor(text) a typed amount in whole
    minor units or None, quote(state) the checked price, mine() the latest purchases."""
    scr, end = s["screen"], [("ch_back", {"n": 0}), ("ch_main_menu", {"n": MAIN_MENU})]
    line = lambda n, name: ("ch_s_choice", {"n": n, "name": name})
    if scr == "home": return [line(1, ctx["say"]("es_first")), line(2, ctx["say"]("es_mine")), ("ch_end", {"n": 0})]
    if scr in ("service", "provider", "offer"):
        title, rows = _pv_rows(s, ctx)
        if not rows: return [("coming_soon", {})] + end
        shown, more = _pv_list(rows, s["off"])
        return [(title, {})] + [line(i + 1, x) for i, x in enumerate(shown)] + ([("ch_more", {"n": MORE})] if more else []) + end
    if scr == "amount": return [("es_amount", {}), ("es_limits", ctx["limits"](s["service"], s["provider"]))] + end[:1]
    if scr == "detail":
        d = ctx["detail"](s["service"])
        return [(f"es_d_{d}", {})] + ([line(1, ctx["own"])] if d == "phone" else []) + end[:1]
    if scr in ("sign", "check"):
        q = ctx["quote"](s)
        if "refused" in q: return [(q["refused"], {})] + end
        if scr == "sign" and s["sign"] < len(q["signs"]): return [("es_look_again", {}), (f"es_c_{q['signs'][s['sign']]}", {}), ("ch_s_yes", {"n": 1})] + end[:1]
        val = lambda w, x: ("ch_stock_line", {"name": ctx["say"](w), "level": x})
        return [val("es_provider", q["provider"])] + ([val("es_holder", q["holder"])] if q.get("holder") else []) + [val("es_fee", q["fee"]), val("es_total", q["total"]), ("ch_s_yes", {"n": 1})] + end[:1]
    if scr == "asked": return [(f"es_t_{ctx['asked'](s)}", {})]
    if scr == "mine":
        rows = ctx["mine"]()[:PV_LATEST]
        return ([("es_mine", {})] + [line(i + 1, x["name"]) for i, x in enumerate(rows)] if rows else [("es_mine_none", {})]) + end[:1]
    if scr == "one":
        x = ctx["mine"]()[s["one"]]
        return [(f"es_t_{x['says']}", {})] + ([("ch_stock_line", {"name": ctx["say"]("es_code"), "level": x["code"]})] if x.get("code") else []) + end
    return [("ch_bye", {})]


def _pv_after_amount(s, ctx):
    s["screen"] = "sign" if ctx["detail"](s["service"]) == "none" else "detail"
    s["sign"] = 0
    return s


def _pv_after_provider(s, ctx):
    k = ctx["kind"](s["service"]); s["off"] = 0
    if k in ("due", "due_or_open"): return _pv_after_amount(s, ctx)
    s["screen"] = "offer" if k in ("offer", "open_or_offer") else "amount"
    return s


def _pv_back(s, ctx):
    """One step back; what was chosen before stays chosen."""
    scr = s["screen"]
    if scr in ("service", "provider", "offer") and s["off"] > 0: s["off"] = max(0, s["off"] - PER_PAGE); return s
    k = ctx["kind"](s["service"]) if s["service"] else ""
    before = "amount" if s["offer"] is None and k in ("open", "open_or_offer") else "provider" if k in ("due", "due_or_open") else "offer"
    s["screen"] = {"service": "home", "mine": "home", "one": "mine", "provider": "service", "offer": "provider", "amount": "offer" if k == "open_or_offer" else "provider",
                   "detail": before}.get(scr) or (before if ctx["detail"](s["service"]) == "none" else "detail")
    s["off"] = 0
    return s


def provider_step(state, text, ctx):
    """One reply. Returns (new state, ends, action or None); {"pay": True} is given only after Yes on the page with the full total,
    once every line to look at twice was answered Yes."""
    s, t = dict(state), (text or "").strip(); scr = s["screen"]
    if scr in ("asked", "bye"): return s, True, None
    if scr == "home":
        if t == "0": s["screen"] = "bye"; return s, True, None
        if t in ("1", "2"): s.update(screen="service" if t == "1" else "mine", off=0)
        return s, False, None
    if t == MAIN_MENU and scr not in ("amount", "detail"): return provider_start(), False, None
    if t == "0": return _pv_back(s, ctx), False, None
    n = int(t) if t.isascii() and t.isdigit() and len(t) < 4 else 0
    if scr in ("service", "provider", "offer"):
        rows = _pv_rows(s, ctx)[1]; shown, more = _pv_list(rows, s["off"])
        if t == MORE and more: s["off"] += PER_PAGE; return s, False, None
        if not 1 <= n <= len(shown): return s, False, None
        i = s["off"] + n - 1; s["off"] = 0
        if scr == "service":
            s.update(service=ctx["services"]()[i][0], offer=None, amount=None, detail="", screen="provider")
            return s, False, None
        if scr == "provider": s.update(provider=ctx["providers"](s["service"])[i][0], offer=None, amount=None); return _pv_after_provider(s, ctx), False, None
        offers = ctx["offers"](s["service"], s["provider"])
        if i >= len(offers): s.update(offer=None, screen="amount"); return s, False, None
        s.update(offer=offers[i][0], amount=None); return _pv_after_amount(s, ctx), False, None
    if scr == "amount":
        a = ctx["minor"](t)
        if a: s["amount"] = a; _pv_after_amount(s, ctx)
        return s, False, None
    if scr == "detail":
        if t: s.update(detail=ctx["own"] if t == "1" and ctx["detail"](s["service"]) == "phone" else t, screen="sign", sign=0)
        if t and not ctx["quote"](s).get("signs"): s["screen"] = "check"
        return s, False, None
    if scr in ("sign", "check"):
        q = ctx["quote"](s)
        if "refused" in q or t != "1": return s, False, None
        if scr == "sign" and s["sign"] < len(q["signs"]):
            s["sign"] += 1
            if s["sign"] >= len(q["signs"]): s["screen"] = "check"
            return s, False, None
        s["screen"] = "asked"
        return s, True, {"pay": True}
    if scr == "mine" and 1 <= n <= len(ctx["mine"]()[:PV_LATEST]): s.update(screen="one", one=n - 1)
    return s, False, None


# ---- A clinic's medicine plan by phone call, for a person with a button phone (MED-31): the clinic's own words are read aloud and the
# person answers with the number keys. Nothing about a medicine is said before the person says it is their call and, on a phone others
# use too, types the year they were born. The plan is read until they press back how many times a day; two wrong tries and a person calls.
P_AGAIN = "9"
P_TRIES = 2                                          # wrong tries before a person calls
P_SILENT = 3                                         # replies that are no reply: an answering machine hears nothing private


def plan_start(kind="plan"):
    """kind: plan (hear it and show it is understood) or dose (it is time)."""
    return {"screen": "hello", "kind": kind, "i": 0, "wrong": 0, "silent": 0}


def _plan_first(s):
    return {**s, "screen": "line" if s["kind"] == "plan" else "due", "i": 0, "wrong": 0, "silent": 0}


def plan_page(state, ctx):
    """ctx: place, asks_year, year(text) -> bool, plan [{id, name, how, times: [text]}], due [ids of the plan], can_wait, minutes."""
    s, by = state["screen"], {x["id"]: x for x in ctx["plan"]}
    if s == "hello":
        return [("ch_m_hello", {"place": ctx["place"]}), ("ch_m_me", {"n": 1}), ("ch_m_later", {"n": 2})]
    if s == "year":
        return ([("ch_m_try", {})] if state["wrong"] else []) + [("bp_birth_year", {})]
    if s == "line":
        x = ctx["plan"][state["i"]]
        return ([("ch_m_try", {})] if state["wrong"] else []) + [("ch_m_line", {"i": state["i"] + 1, "of": len(ctx["plan"]), "name": x["name"]}), ("ch_m_how", {"how": x["how"]}), ("ch_m_count", {"times": ", ".join(x["times"])}), ("ch_m_again", {"n": P_AGAIN})]
    if s == "due":
        x = by[ctx["due"][state["i"]]]
        return [("ch_m_due", {"name": x["name"]}), ("ch_m_how", {"how": x["how"]}), ("ch_m_taken", {"n": 1}), ("ch_m_not", {"n": 2}), ("ch_m_ill", {"n": 3})]
    if s == "ill":
        return [("ch_m_serious", {}), ("ch_m_person", {"place": ctx["place"]})]
    return {"know": [("ch_m_know", {})], "person": [("ch_m_person", {"place": ctx["place"]})], "later": [("ch_bye", {})], "wait": [("ch_m_wait", {"minutes": ctx["minutes"]})],
            "thanks": [("ch_bye", {})], "missed": [("ch_m_missed", {})]}.get(s, [("ch_bye", {})])


def plan_step(state, text, ctx):
    """One key press (or none: ""). Returns (new state, ends, action or None): later, no_answer, understood, person (year, plan or ill),
    taken, wait or not_taken with the id of the medicine."""
    s, t = dict(state), (text or "").strip()
    if s["screen"] in ("hello", "year", "line", "due") and not t.isdigit():
        s["silent"] += 1
        if s["silent"] >= P_SILENT:
            s["screen"] = "later"
            return s, True, {"no_answer": True}
        return s, False, None
    if s["screen"] == "hello":
        if t == "1":
            return ({**s, "screen": "year", "silent": 0} if ctx["asks_year"] else _plan_first(s)), False, None
        if t == "2":
            s["screen"] = "later"
            return s, True, {"later": True}
        return s, False, None
    if s["screen"] == "year":
        if ctx["year"](t):
            return _plan_first(s), False, None
        s["wrong"] += 1
        if s["wrong"] >= P_TRIES:
            s["screen"] = "person"
            return s, True, {"person": "year"}
        return s, False, None
    if s["screen"] == "line":
        if t == P_AGAIN:
            return s, False, None
        if int(t) == len(ctx["plan"][s["i"]]["times"]):
            s["wrong"] = 0
            if s["i"] + 1 < len(ctx["plan"]):
                s["i"] += 1
                return s, False, None
            s["screen"] = "know"
            return s, True, {"understood": True}
        s["wrong"] += 1
        if s["wrong"] >= P_TRIES:
            s["screen"] = "person"
            return s, True, {"person": "plan"}
        return s, False, None
    if s["screen"] == "due" and t in ("1", "2", "3"):
        x = ctx["due"][s["i"]]
        if t == "3":
            s["screen"] = "ill"
            return s, True, {"person": "ill"}
        act = {"taken": x} if t == "1" else {"wait": x} if ctx["can_wait"] else {"not_taken": x}
        s["wrong"] += t == "2"                                         # here: how many were not taken
        if s["i"] + 1 < len(ctx["due"]):
            s["i"] += 1
            return s, False, act
        s["screen"] = "thanks" if not s["wrong"] else "wait" if ctx["can_wait"] else "missed"
        return s, True, act
    return s, s["screen"] not in ("due",), None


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


# ---- Where is my vehicle? on a basic phone (LynkMotion and LynkGuard, build section 7B): nothing is said before the PIN. A place is given in
# words, how far from the owner's own nearest place, never as a map position. A duress PIN shows an empty list and the action carries duress.
# Theft mode asks once more; a vehicle is never stopped from here (catalog/protection.v1.json).
def own_start():
    return {"screen": "pin", "id": "", "off": 0, "quiet": False}


def own_page(state, ctx):
    """ctx: vehicles [(id, name)], where(id) -> {name, place, km, min, moving, theft} (place None: none of the owner's places is known;
    min None: no position yet), names {stolen, sure}, left (tries of the PIN)."""
    s, end, back = state["screen"], ("ch_end", {"n": 0}), [("ch_back", {"n": 0}), ("ch_main_menu", {"n": MAIN_MENU})]
    if s in ("pin", "wrong"): return ([("bp_wrong_pin", {"left": ctx["left"]})] if s == "wrong" else []) + [("ppl_door_pin", {}), end]
    if s == "locked": return [("bp_locked", {})]
    if s == "list":
        rows = [] if state["quiet"] else ctx["vehicles"]
        shown = rows[state["off"]:state["off"] + PER_PAGE]
        return [("ow_title" if rows else "ow_none", {})] + [("ch_s_choice", {"n": i + 1, "name": x[1]}) for i, x in enumerate(shown)] + ([("ch_more", {"n": MORE})] if len(rows) > state["off"] + PER_PAGE else []) + [("ch_back", {"n": 0}) if state["off"] else end]
    if s == "one":
        w = ctx["where"](state["id"])
        if w["min"] is None: said = [("ow_unknown", {"name": w["name"]})]
        else: said = [("ow_somewhere", {"name": w["name"]}) if w["place"] is None else ("ow_near", {"name": w["name"], "place": w["place"]}) if w["km"] < 1 else ("ow_far", {"name": w["name"], "n": w["km"], "place": w["place"]}), ("ow_moving" if w["moving"] else "ow_still", {"n": w["min"]})]
        return said + ([("ow_on", {})] if w["theft"] else [("ch_s_choice", {"n": 1, "name": ctx["names"]["stolen"]})]) + back
    if s == "sure": return [("ch_s_choice", {"n": 1, "name": ctx["names"]["sure"]})] + back
    if s == "on": return [("ow_on", {})]
    return [("ch_bye", {})]


def own_step(state, text, ctx):
    """One reply. Returns (new state, ends, action or None): {"duress": True} at sign-in, {"theft": id}. ctx also: pin(typed) -> ok, duress, wrong or locked."""
    s, t = dict(state), (text or "").strip()
    scr = s["screen"]
    if scr in ("pin", "wrong"):
        if t == "0": s["screen"] = "bye"; return s, True, None
        r = ctx["pin"](t)
        s.update(screen="list" if r in ("ok", "duress") else r, quiet=r == "duress")
        return s, r == "locked", {"duress": True} if r == "duress" else None
    if t == MAIN_MENU and scr in ("one", "sure"): s.update(screen="list", id="", off=0); return s, False, None
    if scr == "list":
        rows = [] if s["quiet"] else ctx["vehicles"]
        if t == "0":
            if s["off"]: s["off"] -= PER_PAGE; return s, False, None
            s["screen"] = "bye"; return s, True, None
        if t == MORE and len(rows) > s["off"] + PER_PAGE: s["off"] += PER_PAGE
        elif t.isdigit() and 1 <= int(t) <= PER_PAGE and s["off"] + int(t) <= len(rows): s.update(screen="one", id=rows[s["off"] + int(t) - 1][0])
        return s, False, None
    if scr == "one":
        if t == "0": s.update(screen="list", id="")
        elif t == "1" and not ctx["where"](s["id"])["theft"]: s["screen"] = "sure"
        return s, False, None
    if scr == "sure":
        if t == "0": s["screen"] = "one"; return s, False, None
        if t == "1": s["screen"] = "on"; return s, True, {"theft": s["id"]}
        return s, False, None
    return s, True, None


# ---- My family and my home on a basic phone (LynkSchool and LynkProperty, build section 9B): how a child's day went, the report card in one
# line, a school bill, the rent, and a repair reported by its number. Nothing is said before the PIN; a duress PIN shows an empty list.
# Paying only asks the licensed provider: this page never says that anything is paid. A repair is told by its kind, never by voice.
FAM_DAYS = ("present", "late", "absent", "open", "none")


def fam_start():
    return {"screen": "pin", "id": "", "off": 0, "quiet": False, "what": ""}


def fam_pages(text):
    """A piece of homework with its lesson, in pages of whole words: text or USSD shows them, and a voice call reads them aloud (blueprint 78.18)."""
    text = " ".join((text or "").split())
    size = 110 if all(ord(c) < 256 for c in text) else 60
    out, now = [], ""
    for word in text.split(" "):
        while len(word) > size:                                              # a script without spaces
            if now: out.append(now); now = ""
            out.append(word[:size]); word = word[size:]
        if len(now) + len(word) + (1 if now else 0) > size: out.append(now); now = word
        elif word: now = f"{now} {word}" if now else word
    return out + ([now] if now else [])


def fam_acts(kind, f):
    """What can be done with one line of the list, in this order: a number never changes while the page is open."""
    pay = ["pay"] if f["owed"] and f["pays"] else []             # pays: the licensed provider is signed there and no payment is on its way
    return (["card"] if f["card"] else []) + (["work"] if f["work"] else []) + pay if kind == "learner" else pay + ["report"] + (["repairs"] if f["repairs"] else [])


def fam_page(state, ctx):
    """ctx: things [(id, name, "learner" or "home")], facts(id) -> {day, card (percent or None), owed (money as said, or None), due, pays,
    repairs [(kind, state)],
    work [(title, its words)]}, kinds [(id, word)] danger first, names {card, work, pay, report, repairs, yes}, left (tries of the PIN)."""
    s, back = state["screen"], [("ch_back", {"n": 0}), ("ch_main_menu", {"n": MAIN_MENU})]
    if s in ("pin", "wrong"): return ([("bp_wrong_pin", {"left": ctx["left"]})] if s == "wrong" else []) + [("ppl_door_pin", {}), ("ch_end", {"n": 0})]
    if s == "locked": return [("bp_locked", {})]
    if s in ("asked", "sent"): return [("fp_asked" if s == "asked" else "fp_sent", {})]
    if s == "bye": return [("ch_bye", {})]
    if s in ("list", "kinds"):
        rows = ([] if state["quiet"] else [x[1] for x in ctx["things"]]) if s == "list" else [x[1] for x in ctx["kinds"]]
        shown, more = rows[state["off"]:state["off"] + PER_PAGE], len(rows) > state["off"] + PER_PAGE
        head = ("fp_what", {}) if s == "kinds" else ("fp_title", {}) if rows else ("fp_none", {})
        return [head] + [("ch_s_choice", {"n": i + 1, "name": x}) for i, x in enumerate(shown)] + ([("ch_more", {"n": MORE})] if more else []) + [("ch_back", {"n": 0}) if s == "kinds" or state["off"] else ("ch_end", {"n": 0})]
    name, kind = next((x[1], x[2]) for x in ctx["things"] if x[0] == state["id"])
    f = ctx["facts"](state["id"])
    if s == "one":
        said = [(f"fp_day_{f['day']}", {"name": name})] if kind == "learner" else [("fp_name", {"name": name})]
        money = [("fp_owed", {"amount": f["owed"], "day": f["due"]})] if f["owed"] else [("fp_nothing", {})]
        return said + money + [("ch_s_choice", {"n": i + 1, "name": ctx["names"][a]}) for i, a in enumerate(fam_acts(kind, f))] + back
    if s == "card": return [("fp_card", {"name": name, "n": f["card"]})] + back
    if s == "work":
        shown, more = f["work"][state["off"]:state["off"] + PER_PAGE], len(f["work"]) > state["off"] + PER_PAGE
        return [("ch_s_choice", {"n": i + 1, "name": x[0]}) for i, x in enumerate(shown)] + ([("ch_more", {"n": MORE})] if more else []) + back
    if s == "read":
        pages = fam_pages(f["work"][int(state["what"])][1])
        return [("fp_words", {"text": pages[state["off"]]})] + ([("ch_more", {"n": MORE})] if len(pages) > state["off"] + 1 else []) + back
    if s == "repairs": return [("ch_s_choice", {"n": i + 1, "name": f"{k}: {st}"}) for i, (k, st) in enumerate(f["repairs"][:PER_PAGE])] + back
    if s == "pay": return [("fp_pay", {"amount": f["owed"], "name": name}), ("ch_s_choice", {"n": 1, "name": ctx["names"]["yes"]})] + back
    word = next(w for k, w in ctx["kinds"] if k == state["what"])
    return [("fp_sure", {"what": word})] + ([("fp_danger", {})] if state["what"] in ctx["urgent"] else []) + [("ch_s_choice", {"n": 1, "name": ctx["names"]["yes"]}), ("ch_back", {"n": 0})]


def fam_step(state, text, ctx):
    """One reply. Returns (new state, ends, action or None): {"duress": True}, {"pay": id} or {"report": [id, kind]}. ctx also: pin(typed) and urgent (kinds)."""
    s, t = dict(state), (text or "").strip()
    scr = s["screen"]
    if scr in ("pin", "wrong"):
        if t == "0": s["screen"] = "bye"; return s, True, None
        r = ctx["pin"](t)
        s.update(screen="list" if r in ("ok", "duress") else r, quiet=r == "duress")
        return s, r == "locked", {"duress": True} if r == "duress" else None
    if t == MAIN_MENU and scr in ("one", "card", "work", "read", "repairs", "pay", "kinds", "sure"): s.update(screen="list", id="", off=0, what=""); return s, False, None
    n = int(t) if t.isdigit() else 0
    if scr in ("list", "kinds"):
        rows = ([] if s["quiet"] else ctx["things"]) if scr == "list" else ctx["kinds"]
        if t == "0":
            if s["off"]: s["off"] -= PER_PAGE; return s, False, None
            if scr == "kinds": s.update(screen="one", off=0); return s, False, None
            s["screen"] = "bye"; return s, True, None
        if t == MORE and len(rows) > s["off"] + PER_PAGE: s["off"] += PER_PAGE
        elif 1 <= n <= PER_PAGE and s["off"] + n <= len(rows):
            x = rows[s["off"] + n - 1][0]
            s.update(**({"screen": "one", "id": x, "off": 0} if scr == "list" else {"screen": "sure", "what": x}))
        return s, False, None
    if scr == "one":
        if t == "0": s.update(screen="list", id=""); return s, False, None
        acts = fam_acts(next(x[2] for x in ctx["things"] if x[0] == s["id"]), ctx["facts"](s["id"]))
        if 1 <= n <= len(acts): s.update(screen={"report": "kinds"}.get(acts[n - 1], acts[n - 1]), off=0)
        return s, False, None
    if scr == "work":
        rows = ctx["facts"](s["id"])["work"]
        if t == "0": s.update(**({"off": s["off"] - PER_PAGE} if s["off"] else {"screen": "one"}))
        elif t == MORE and len(rows) > s["off"] + PER_PAGE: s["off"] += PER_PAGE
        elif 1 <= n <= PER_PAGE and s["off"] + n <= len(rows): s.update(screen="read", what=str(s["off"] + n - 1), off=0)
        return s, False, None
    if scr == "read":
        if t == "0": s.update(**({"off": s["off"] - 1} if s["off"] else {"screen": "work", "what": ""}))
        elif t == MORE and len(fam_pages(ctx["facts"](s["id"])["work"][int(s["what"])][1])) > s["off"] + 1: s["off"] += 1
        return s, False, None
    if scr in ("card", "repairs", "pay") and t == "0": s["screen"] = "one"; return s, False, None
    if scr == "pay" and t == "1": s["screen"] = "asked"; return s, True, {"pay": s["id"]}
    if scr == "sure":
        if t == "0": s["screen"] = "kinds"
        elif t == "1": s["screen"] = "sent"; return s, True, {"report": [s["id"], s["what"]]}
        return s, False, None
    return s, scr in ("asked", "sent", "bye", "locked"), None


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
