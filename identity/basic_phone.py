"""Sign-up, sign-in, help and notifications on phones with no apps (MASTER UPDATE, master blueprint sections 54, 55 and 62;
build section 3). The account side of the USSD, text and voice channels: core/channels.py sells, this file opens the account,
signs in, answers from the help menu and reads the bell.

One engine, three channels: a USSD session shows each page; by text message every reply moves the same session on (the
gateway keeps the session per number); a voice call reads each page aloud and takes key presses. The engine is pure: pages are
word keys with values, so every channel speaks the person's language; ts/src/basicphone.ts is the TypeScript port and
contract/vectors/basicphone.v1.json proves they agree.

Rules:
- the number the network gives is one proof, the PIN is the second: a number alone never opens an account (numbers are reused);
- sign-up starts with the neutral age gate (owner 2026-11-26): year, month and day of birth, one page each, without saying the
  age needed, then "Is this right?" once; the engine works out adult or not (core.ways_in.age_check, 18 or the country's higher
  age) and forgets the date at once; the answer is never retyped; someone under age is told only that an account cannot be made
  on this number and that a LynkOmni shop or agent point can check their age with an ID; the action age_refused blocks that
  number in the cloud (identity/account.py age_refused) and ctx age_blocked sends a new try straight there; then a username by the one
  format, a PIN twice, and the terms; the account is created in the cloud only, and the recovery code is shown once;
- wrong PINs wait and then lock, never wipe; recovery is online, never on this menu;
- a duress PIN signs in to a home that looks the same but lists no messages, while the action carries duress so the cloud
  raises the silent alert (owner rule 2026-11-24);
- help articles are read here too (LynkFAQ, build section 6): the public ones, two titles a page, each with its short answer in the
  person's language, and the full answer sent as a link; nobody signs in to read them;
- sign-up also asks the legal name (it goes to the vault with the request and is never shown again) and what others should see
  (REAL NAME UPDATE, blueprint 103.9); "Me" on the home menu shows and changes what others see, fixes a typing mistake in the
  legal name in its first days, lists the leave days left at work, and pays an invoice held on paper: rent, school fees or a
  bill (blueprint 69.14), by the 12 digits printed on it, with the PIN again and only on the provider's confirmation;
- the help menu is numbered; fixes that need a smartphone are sent as a link or passed to a person, with a case number;
- the bell is read here too: unread lines, newest and most urgent first; reading one marks it read on every device;
- no secret ever appears on a page: no PIN, code or card number (only the recovery code, once, on the screen of the person
  who just created the account);
- the channel stays off for real users until a gateway is signed in the country (providers ussd_gateway), shown as
  "Coming to your country soon." by the screens."""
from identity.offline import pin_problem
from core.ways_in import age_check, display_name_problem, display_name_start, display_name_tidy, legal_name_problem
from core import channels

SCREENS = ("welcome", "pin", "locked", "age", "age_month", "age_day", "age_confirm", "too_young", "username", "new_pin", "pin_again", "terms", "created", "home",
           "messages", "read", "help", "states", "state", "pin_help", "pin_reset", "pin_reset_sent", "pin_reset_shop", "link_sent", "handed", "articles", "article", "app", "app_pin", "app_done",
           "legal", "show_name", "me", "names", "name_new", "name_saved", "legal_fix", "name_code", "name_ask", "name_ask_pin", "name_kept", "leave", "bill_number", "bill", "bill_pin", "bill_sent", "bye")
ME = ("names", "leave", "bill_number")
WELCOME = ("sign_in", "create", "help")
HOME = ("messages", "help")
HELP = ("states", "pin_help", "pin_reset", "link", "person", "articles")       # section 4C point 5: Reset my PIN by menu number
STATES = ("queued", "sent", "accepted", "confirmed", "failed")
MENUS = ("terms", "messages", "read", "help", "states", "state", "pin_help", "pin_reset", "articles", "article", "app", "me", "names", "name_code", "name_ask", "leave", "bill")   # the menus with a Back line take 00 too
MAX_LINES = 5                                   # messages listed on one page (a USSD screen holds about 182 characters)

ARTICLES_SHOWN = 2                              # help article titles on one page; 9 shows more


def start():
    return {"screen": "welcome", "signed_in": False, "limited": False, "username": None, "pin": None, "note": None, "pick": None, "back": "welcome", "birth": None, "at": 0, "app": None, "legal": None, "shown": None, "bill": None, "code": None}


def page(state, ctx):
    """The page for a state: [(word key, values)]. ctx: age (country's age of majority, never shown), today [y, m, d], age_blocked
    (this number came out under age and no ID check has cleared it), lines [(nid, title)] unread newest first,
    articles [(id, title, short answer)] the public help articles in the person's language,
    signins [(id, app, screen, the facts it needs in the person's language, [numbers])] apps on other screens that wait for a yes, newest first,
    names {"shown", "username", "fix" (the days for a typing mistake are not over), "often" (changed too often), "asked" None or [id, "shown" or "legal", the new name, where]}, leave [(what, days left)] at work,
    recovery (shown once after sign-up), case (a support case reference after a hand-over), security_unread (an unread security
    alert waits: LynkOmni never texts its own alerts, so it is shown first on the home page)."""
    s, note = state["screen"], ([(state["note"][0], state["note"][1])] if state.get("note") else [])
    back = [("ch_back", {"n": 0}), ("ch_main_menu", {"n": channels.MAIN_MENU})]   # NAVIGATION UPDATE 102.3: 0 Back, 00 Main menu
    if state.get("limited"):                                   # the duress home: the same pages, no messages
        ctx = dict(ctx, lines=[], signins=[], leave=[])
    if s == "welcome":
        return [("bp_title", {})] + [(f"bp_{k}", {"n": i + 1}) for i, k in enumerate(WELCOME)] + [("ch_end", {"n": 0})]
    if s == "pin":
        return note + [("bp_enter_pin", {})]
    if s == "locked":
        return [("bp_locked", {})]
    if s == "age":
        return note + [("bp_birth_forget", {}), ("bp_birth_year", {})]
    if s == "age_month":
        return note + [("bp_birth_month", {})]
    if s == "age_day":
        return note + [("bp_birth_day", {})]
    if s == "age_confirm":
        y, m, d = state["birth"]
        return [("bp_birth_confirm", {"d": d, "m": m, "y": y}), ("bp_yes", {"n": 1}), ("bp_change", {"n": 2})]
    if s == "too_young":
        return [("bp_too_young", {})]
    if s == "username":
        return note + [("bp_username", {})]
    if s == "legal":
        return note + [("bp_legal", {})]
    if s == "show_name":
        return note + [("bp_show", {"name": display_name_start(state["legal"])})]
    if s == "new_pin":
        return note + [("bp_new_pin", {})]
    if s == "pin_again":
        return [("bp_pin_again", {})]
    if s == "terms":
        return [("bp_terms", {}), ("bp_agree", {"n": 1})] + back
    if s == "created":
        return [("bp_created", {"username": state["username"]}), ("bp_recovery", {"code": ctx.get("recovery", "")}), ("bp_limits", {})]
    if s == "home":
        alert = [("bp_alert", {})] if ctx.get("security_unread") else []   # LynkOmni never texts: an unread security alert waits here
        return alert + [("bp_home", {}), ("bp_messages", {"n": 1, "count": len(ctx["lines"])}), ("bp_help", {"n": 2})] + ([("bp_app_line", {"n": 3, "count": len(ctx["signins"])})] if ctx.get("signins") else []) + [("bp_me", {"n": 4})] + [("ch_end", {"n": 0})]
    if s == "app":                                             # Continue with LynkOmni on another screen: who asks, what it gets, and the number that stands there
        _, app, screen, facts, numbers = state["app"]
        return [("bp_app_asks", {"app": app})] + ([("bp_msg_read", {"title": screen})] if screen else []) + ([("bp_app_gets", {"facts": facts})] if facts else []) + [("bp_app_number", {"numbers": " ".join(numbers)}), ("bp_app_no", {"n": 1})] + back
    if s == "app_pin":
        return note + [("bp_enter_pin", {})]
    if s == "app_done":
        return [("bp_app_done", {})]
    if s == "me":
        return [(f"bp_me_{k}", {"n": i + 1}) for i, k in enumerate(ME)] + back
    if s == "names":
        n = ctx.get("names") or {"shown": "", "username": ""}
        if note: return note + back                              # a USSD screen is small: the refusal alone
        return [("bp_names_now", {"name": n["shown"], "username": n["username"]}), ("bp_names_change", {"n": 1}), ("bp_names_fix", {"n": 2}) if n.get("fix") else ("bp_names_shop", {"n": 2})] + back
    if s == "name_code":                                       # given to the staff of a shop or agent point with the ID document (services/name_help.py)
        return [("bp_nc_code", {"code": state["code"]}), ("bp_nc_how", {})] + back
    if s == "name_ask":                                        # the new name the staff typed waits for this person's own word
        _, kind, name, where = (ctx.get("names") or {})["asked"]
        return [(f"bp_na_{kind}", {"where": where, "name": name}), ("bp_yes", {"n": 1}), ("bp_na_no", {"n": 2})] + back
    if s == "name_ask_pin":
        return note + [("bp_enter_pin", {})]
    if s == "name_kept":
        return [("bp_na_kept", {})]
    if s == "name_new":
        return note + [("bp_name_type", {})]
    if s == "legal_fix":
        return note + [("bp_legal", {})]
    if s == "name_saved":
        return [("bp_name_saved", {})]
    if s == "leave":
        return ([("bp_leave_line", {"title": t, "days": d}) for t, d in ctx.get("leave", [])[:MAX_LINES]] or [("bp_leave_none", {})]) + back
    if s == "bill_number":
        return note + [("bp_bill_type", {})]
    if s == "bill":
        _, who, amount, until, payable = state["bill"]
        return [("bp_bill_who", {"who": who, "amount": amount})] + ([("bp_bill_due", {"date": until}), ("bp_bill_pay", {"n": 1})] if payable else [("bp_bill_closed", {})]) + back
    if s == "bill_pin":
        return note + [("bp_enter_pin", {})]
    if s == "bill_sent":
        return [("bp_bill_sent", {})]
    if s == "messages":
        lines = ctx["lines"][:MAX_LINES]
        return ([("bp_msg_line", {"n": i + 1, "title": t}) for i, (_nid, t) in enumerate(lines)] or [("bp_no_messages", {})]) + back
    if s == "read":
        return [("bp_msg_read", {"title": ctx["lines"][state["pick"]][1]})] + back if state["pick"] is not None and state["pick"] < len(ctx["lines"]) else back
    if s == "help":
        return [("bp_help_title", {})] + [(f"bp_help_{k}", {"n": i + 1}) for i, k in enumerate(HELP)] + back
    if s == "articles":
        arts, at = ctx.get("articles", []), state["at"]
        return [("bp_msg_line", {"n": i + 1, "title": a[1]}) for i, a in enumerate(arts[at:at + ARTICLES_SHOWN])] + ([("ch_more", {"n": channels.MORE})] if len(arts) > ARTICLES_SHOWN else []) + back
    if s == "article":
        return [("bp_msg_read", {"title": ctx["articles"][state["pick"]][2]}), ("bp_help_link", {"n": 1})] + back
    if s == "states":
        return [("bp_states_title", {})] + [(f"bp_state_{k}", {"n": i + 1}) for i, k in enumerate(STATES)] + back
    if s == "state":
        return [(f"kp_state_{STATES[state['pick']]}", {})] + back
    if s == "pin_help":
        return [("bp_pin_help", {})] + back
    if s == "pin_reset":                                       # by menu: a code to this phone, then 24 hours; or at once in person
        return [("bp_pin_reset", {}), ("bp_pin_reset_menu", {"n": 1}), ("bp_pin_reset_shop", {"n": 2})] + back
    if s == "pin_reset_sent":
        return [("bp_pin_reset_sent", {})]
    if s == "pin_reset_shop":
        return [("bp_pin_reset_at_shop", {})]
    if s == "link_sent":
        return [("bp_link_sent", {})]
    if s == "handed":
        return [("bp_handed", {"case": ctx.get("case", "")})]
    return [("ch_bye", {})]


def _to(s, screen, note=None):
    s = dict(s)
    s["screen"], s["note"] = screen, note
    return s


def _quiet(s, action):
    """In the quiet view after a duress PIN the words stay the same and the action says so: the cloud then changes and pays nothing."""
    return dict(action, duress=True) if s.get("limited") else action


def step(state, text, ctx):
    """One reply. Returns (state, ends, action or None). Actions: {"sign_in": True}, {"wrong_pin": n_left},
    {"create": {"username", "pin", "legal", "shown"}} (the cloud hashes the PIN and never stores it, and puts the legal name in the vault),
    {"show_name": name}, {"fix_legal": name}, {"name_answer": {"id", "yes", "pin"}} (the person's word on a name typed at a shop or agent point), {"pay_bill": id, "pin": pin} (the cloud asks the provider; with duress it changes and pays nothing), {"read": nid}, {"send_link": "help" or an article's id},
    {"app_answer": {"id", "number", "yes", "pin"}} (identity/elsewhere_phone.py answer; with duress the cloud signs nothing in), {"hand_over": "help"}, {"pin_reset": "menu"} (identity/recover.py basic_pin_reset: a code to the phone, then 24 hours). ctx: pin_check(pin) -> "ok" | "duress" | ("wrong", left) | "locked"; username_check(u) -> None or a reason
    word key; taken(u) -> bool;
    name_code(quiet) -> the one-time code for a shop or agent point (services/name_help.py; after a duress PIN one that opens nothing);
    bill(digits) -> [id, who asks, amount, pay by, payable] in the person's own way of writing, None for a number that shows nothing, or the
    minutes to wait after too many wrong ones (services/short_pay.py)."""
    s, t = dict(state), (text or "").strip()
    scr = s["screen"]
    if t == channels.MAIN_MENU and scr in MENUS: return (_to(s, "home") if s.get("signed_in") else start()), False, None   # before sign-in nothing half typed is kept
    num = t.isdigit()
    if scr == "welcome":
        if t == "0": return _to(s, "bye"), True, None
        pick = WELCOME[int(t) - 1] if num and 1 <= int(t) <= len(WELCOME) else None
        if pick == "sign_in": return _to(s, "pin"), False, None
        if pick == "create": return (_to(s, "too_young"), True, None) if ctx.get("age_blocked") else (_to(s, "age"), False, None)
        if pick == "help": s["back"] = "welcome"; return _to(s, "help"), False, None
        return s, False, None
    if scr == "pin":
        r = ctx["pin_check"](t)
        if r == "ok":
            s["signed_in"] = True
            return _to(s, "home"), False, {"sign_in": True}
        if r == "duress":
            s["signed_in"] = True; s["limited"] = True
            return _to(s, "home"), False, {"sign_in": True, "duress": True}
        if r == "locked":
            return _to(s, "locked"), True, None
        return _to(s, "pin", ("bp_wrong_pin", {"left": r[1]})), False, {"wrong_pin": r[1]}
    again = ("bp_birth_invalid", {})
    if scr == "age":
        if num and len(t) == 4: s["birth"] = [int(t)]; return _to(s, "age_month"), False, None
        return _to(s, "age", again), False, None
    if scr == "age_month":
        if num and 1 <= int(t) <= 12: s["birth"] = s["birth"] + [int(t)]; return _to(s, "age_day"), False, None
        return _to(s, "age_month", again), False, None
    if scr == "age_day":
        if not (num and 1 <= int(t) <= 31): return _to(s, "age_day", again), False, None
        y, m = s["birth"]
        if age_check(y, m, int(t), tuple(ctx["today"]), ctx["age"]) == "no_such_date":
            s["birth"] = None; return _to(s, "age", again), False, None
        s["birth"] = [y, m, int(t)]
        return _to(s, "age_confirm"), False, None
    if scr == "age_confirm":
        if t == "2": s["birth"] = None; return _to(s, "age"), False, None
        if t != "1": return s, False, None
        y, m, d = s["birth"]; s["birth"] = None              # confirmed once, then forgotten; only adult or not is used
        if age_check(y, m, d, tuple(ctx["today"]), ctx["age"]) == "under": return _to(s, "too_young"), True, {"age_refused": True}
        return _to(s, "username"), False, None
    if scr in ("legal", "legal_fix"):
        if scr == "legal_fix" and t == "0": return _to(s, "names"), False, None
        if legal_name_problem(t): return _to(s, scr, ("bp_name_bad", {})), False, None
        name = " ".join(t.split())
        if scr == "legal_fix": return _to(s, "name_saved"), True, _quiet(s, {"fix_legal": name})
        s["legal"] = name; return _to(s, "show_name"), False, None
    if scr in ("show_name", "name_new"):
        if scr == "name_new" and t == "0": return _to(s, "names"), False, None
        name = display_name_start(s["legal"]) if scr == "show_name" and t == "1" else display_name_tidy(t)
        if display_name_problem(name): return _to(s, scr, ("bp_name_bad", {})), False, None
        if scr == "name_new": return _to(s, "name_saved"), True, _quiet(s, {"show_name": name})
        s["shown"] = name; return _to(s, "new_pin"), False, None
    if scr == "username":
        u = t.lower().lstrip("@")
        why = ctx["username_check"](u)
        if why: return _to(s, "username", (f"username_{why}", {})), False, None
        if ctx["taken"](u): return _to(s, "username", ("username_taken", {})), False, None
        s["username"] = u
        return _to(s, "legal"), False, None
    if scr == "new_pin":
        why = pin_problem(t)
        if why: return _to(s, "new_pin", ("bp_pin_rule", {})), False, None
        s["pin"] = t
        return _to(s, "pin_again"), False, None
    if scr == "pin_again":
        if t != s["pin"]:
            s["pin"] = None
            return _to(s, "new_pin", ("bp_pin_mismatch", {})), False, None
        return _to(s, "terms"), False, None
    if scr == "terms":
        if t == "0": return start(), False, None
        if t == "1":
            action = {"create": {"username": s["username"], "pin": s["pin"], "legal": s["legal"], "shown": s["shown"]}}
            s["pin"] = s["legal"] = s["shown"] = None                                  # the PIN and the legal name leave the session with the request and are not kept
            return _to(s, "created"), True, action
        return s, False, None
    if scr == "home":
        if t == "0": return _to(s, "bye"), True, None
        if t == "1": return _to(s, "messages"), False, None
        if t == "2": s["back"] = "home"; return _to(s, "help"), False, None
        if t == "3" and ctx.get("signins") and not s.get("limited"): s["app"] = list(ctx["signins"][0]); return _to(s, "app"), False, None
        if t == "4": return _to(s, "me"), False, None
        return s, False, None
    if scr == "me":
        if t == "0": return _to(s, "home"), False, None
        if t == "1" and (ctx.get("names") or {}).get("asked") and not s.get("limited"): return _to(s, "name_ask"), False, None
        return (_to(s, ME[int(t) - 1]), False, None) if num and 1 <= int(t) <= len(ME) else (s, False, None)
    if scr == "names":
        n = ctx.get("names") or {}
        if t == "0": return _to(s, "me"), False, None
        if t == "1": return _to(s, "names", ("bp_name_often", {})) if n.get("often") else _to(s, "name_new"), False, None
        if t == "2" and n.get("fix"): return _to(s, "legal_fix"), False, None
        if t == "2": s["code"] = ctx["name_code"](bool(s.get("limited"))); return _to(s, "name_code"), False, None
        return s, False, None
    if scr == "name_code":
        return (_to(s, "names"), False, None) if t == "0" else (s, False, None)
    if scr == "name_ask":
        i = ctx["names"]["asked"][0]
        if t == "0": return _to(s, "me"), False, None
        if t == "1": return _to(s, "name_ask_pin"), False, None
        return (_to(s, "name_kept"), True, {"name_answer": {"id": i, "yes": False}}) if t == "2" else (s, False, None)
    if scr == "name_ask_pin":                                  # the PIN again: a phone left open changes no name
        r = ctx["pin_check"](t)
        if r == "locked": return _to(s, "locked"), True, None
        if r not in ("ok", "duress"): return _to(s, scr, ("bp_wrong_pin", {"left": r[1]})), False, {"wrong_pin": r[1]}
        a = {"name_answer": {"id": ctx["names"]["asked"][0], "yes": True, "pin": t}}
        return _to(s, "name_saved"), True, dict(a, duress=True) if r == "duress" else a
    if scr == "leave":
        return (_to(s, "me"), False, None) if t == "0" else (s, False, None)
    if scr == "bill_number":                                   # the 12 digits after LOINV- on the paper, with or without the dashes
        if t == "0": return _to(s, "me"), False, None
        got = ctx["bill"](t.replace("-", "").replace(" ", ""))
        if got is None: return _to(s, scr, ("bp_bill_none", {})), False, None
        if isinstance(got, int): return _to(s, scr, ("bp_bill_wait", {"n": got})), False, None
        s["bill"] = list(got); return _to(s, "bill"), False, None
    if scr == "bill":
        if t == "0": s["bill"] = None; return _to(s, "me"), False, None
        return (_to(s, "bill_pin"), False, None) if t == "1" and s["bill"][4] else (s, False, None)
    if scr == "bill_pin":                                      # the PIN again: a phone left open pays nothing
        r = ctx["pin_check"](t)
        if r == "locked": return _to(s, "locked"), True, None
        if r not in ("ok", "duress"): return _to(s, scr, ("bp_wrong_pin", {"left": r[1]})), False, {"wrong_pin": r[1]}
        a = {"pay_bill": s["bill"][0], "pin": t}
        if r == "duress": a["duress"] = True
        return _to(s, "bill_sent"), True, _quiet(s, a)
    if scr == "app":
        i, numbers = s["app"][0], s["app"][4]
        if t == "0": return _to(s, "home"), False, None
        if t == "1": return _to(s, "app_done"), True, {"app_answer": {"id": i, "yes": False}}
        if t in numbers: s["pick"] = numbers.index(t); return _to(s, "app_pin"), False, None
        return s, False, None
    if scr == "app_pin":                                       # the PIN again: a phone left open signs nobody in
        r = ctx["pin_check"](t)
        if r == "locked": return _to(s, "locked"), True, None
        if r not in ("ok", "duress"): return _to(s, "app_pin", ("bp_wrong_pin", {"left": r[1]})), False, {"wrong_pin": r[1]}
        a = {"app_answer": {"id": s["app"][0], "number": s["app"][4][s["pick"]], "yes": True, "pin": t}}
        if r == "duress": a["duress"] = True
        return _to(s, "app_done"), True, a                     # the same words for every end: the other screen shows the rest
    if scr == "messages":
        if t == "0": return _to(s, "home"), False, None
        lines = ctx["lines"][:MAX_LINES]
        if num and 1 <= int(t) <= len(lines):
            s["pick"] = int(t) - 1
            return _to(s, "read"), False, {"read": lines[int(t) - 1][0]}
        return s, False, None
    if scr == "read":
        return (_to(s, "messages"), False, None) if t == "0" else (s, False, None)
    if scr == "help":
        if t == "0": return _to(s, s.get("back") or "welcome"), False, None
        pick = HELP[int(t) - 1] if num and 1 <= int(t) <= len(HELP) else None
        if pick == "states": return _to(s, "states"), False, None
        if pick == "pin_help": return _to(s, "pin_help"), False, None
        if pick == "pin_reset": return _to(s, "pin_reset"), False, None
        if pick == "link": return _to(s, "link_sent"), True, {"send_link": "help"}
        if pick == "person": return _to(s, "handed"), True, {"hand_over": "help"}
        if pick == "articles" and ctx.get("articles"): s["at"] = 0; return _to(s, "articles"), False, None
        return s, False, None
    if scr == "articles":
        arts = ctx["articles"]
        if t == "0": return _to(s, "help"), False, None
        if t == channels.MORE and len(arts) > ARTICLES_SHOWN:      # after the last page, the first again
            s["at"] = s["at"] + ARTICLES_SHOWN if s["at"] + ARTICLES_SHOWN < len(arts) else 0
            return s, False, None
        if num and 1 <= int(t) <= len(arts[s["at"]:s["at"] + ARTICLES_SHOWN]): s["pick"] = s["at"] + int(t) - 1; return _to(s, "article"), False, None
        return s, False, None
    if scr == "article":
        if t == "0": return _to(s, "articles"), False, None
        if t == "1": return _to(s, "link_sent"), True, {"send_link": ctx["articles"][s["pick"]][0]}
        return s, False, None
    if scr == "states":
        if t == "0": return _to(s, "help"), False, None
        if num and 1 <= int(t) <= len(STATES):
            s["pick"] = int(t) - 1
            return _to(s, "state"), False, None
        return s, False, None
    if scr == "pin_reset":
        if t == "0": return _to(s, "help"), False, None
        if t == "1": return _to(s, "pin_reset_sent"), True, {"pin_reset": "menu"}
        if t == "2": return _to(s, "pin_reset_shop"), True, None
        return s, False, None
    if scr in ("state", "pin_help"):
        return (_to(s, "states" if scr == "state" else "help"), False, None) if t == "0" else (s, False, None)
    return s, True, None


def text_notification(title, record=None, words=None):
    """One notification as a text message for a basic phone: the title, the record number if any, and how to read the rest
    on the menu. Never a secret, a link to anywhere but lynkomni.com, or advertising (services/messages.py checks content)."""
    w = words or {}
    parts = [title]
    if record:
        parts.append(w.get("msg_record", "Record number:") + " " + record)
    parts.append(w.get("bp_read_more", "Dial the LynkOmni menu and choose Messages to read more."))
    return " ".join(parts)
