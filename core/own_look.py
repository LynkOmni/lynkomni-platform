"""Your look, the page of a business's own help desk (SUPPORT, owner locked 2026-12-25; claude/lynkomni-support-chat-plans.md section 4):
the same rules as ts/src/ownlook.ts and the look of ts/src/supportplan.ts, proven by contract/vectors/own-look.v1.json
(tools/own_look_vectors.py). What each plan holds lives only in catalog/support-plans.v1.json, readable colours only in core/branding.py.
Records keep the app's field names, so a look saved here opens there. What an app sends is built again by `whole`, never trusted."""
import copy
import re
import unicodedata

from core import cart
from core.branding import palette, parse
from core.own_help import mark, real_day
from core.support_plan import PLANS, at_least, has, limit

LOOK = PLANS["look"]
P = LOOK["parts"]
TIERS = ("free", "plus", "pro", "max")
WHEN = tuple(P["welcome_when"])
PAST = 20                                                    # how many changes of one brand can be undone
SAME = {"0": "o", "1": "l", "3": "e", "4": "a", "5": "s", "$": "s", "!": "l", "|": "l"}
LINK = re.compile(r"https://(?=[^/?#:]*\.)[^\s/?#@\\:%\[\]]+(?::([0-9]{1,5}))?(?:[/?#]\S*)?", re.I)
PAGE = re.compile(r"/(?!/)[^\s*?#]*\*?")


def new_more():
    return {"ready": 0, "second": "", "message": "", "button": "", "words": {}, "welcomes": {}, "greets": [], "footer": {"preset": 0, "contact": "", "links": [], "social": [], "legal": "", "columns": 1, "shows": []},
            "chat": {"shape": 0, "side": "end", "words": {}, "size": "medium", "hello": {}}, "letters": 0, "sounds": 0, "layout": 0, "order": [], "questions": [], "rating": {"style": "stars", "ask": {}, "marks": {}}, "tone": "plain", "code": "standard", "dark": no_dark(), "feet": []}


def new_look(name, colour=None):
    return {"brand": "main", "name": name, "colour": colour or LOOK["ready_colours"][0], "welcome": {}, "footer": [], "address": "", "powered": True, "assistant": "", "team": ""}


# ---- what an app sends, built again with only what a look may hold
def whole(x):
    """The look and the rest, each part of the right kind and size; anything else is refused, and what is not known is left out."""
    def text(v, most=500):
        if not isinstance(v, str) or len(v) > most or any(unicodedata.category(c) == "Cc" and c not in "\n\t" for c in v): raise ValueError("this text cannot be kept")
        return v
    def one(v, of):
        if v not in of or isinstance(v, bool): raise ValueError("there is no such choice")
        return v
    def number(v):
        if not isinstance(v, int) or isinstance(v, bool) or not 0 <= v < 1000: raise ValueError("this is not one of the numbers")
        return v
    def yes(v):
        if not isinstance(v, bool): raise ValueError("say yes or no")
        return v
    def rows(v, most, f):
        if not isinstance(v, list) or len(v) > most: raise ValueError("this list is too long")
        return [f(y) for y in v]
    def words(v):
        if not isinstance(v, dict) or len(v) > 200 or any(not re.fullmatch(r"[a-z]{2,3}(-[A-Za-z]{2,8})?", k) for k in v): raise ValueError("there is no such language")
        return {k: text(y, 2000) for k, y in v.items()}
    try:
        l, m = x["look"], x["more"]
        look = {"brand": text(l["brand"], 12), "name": text(l["name"], 80), "colour": text(l["colour"], 12), "welcome": words(l["welcome"]), "footer": rows(l["footer"], 60, text), "address": text(l["address"], 253), "powered": yes(l["powered"]), "assistant": text(l["assistant"], 80), "team": text(l.get("team", ""), 40)}
        f, c, r = m["footer"], m["chat"], m["rating"]
        more = {"ready": number(m["ready"]), **{k: text(m[k], 12) for k in ("second", "message", "button")}, "words": {one(k, P["words"]): words(v) for k, v in m["words"].items()}, "welcomes": {one(k, WHEN): words(v) for k, v in m["welcomes"].items()},
                "greets": rows(m["greets"], P["greets"]["max"], lambda g: {"id": text(g["id"], 12), "page": text(g["page"], 300), "who": one(g["who"], ("", "new", "back")), "lang": text(g["lang"], 3), "open": one(g["open"], ("", "open", "closed")), "days": sorted(set(rows(g["days"], 7, lambda d: one(d, (1, 2, 3, 4, 5, 6, 7))))), "words": words(g["words"]), "second": words(g["second"])}),
                "footer": {"preset": number(f["preset"]), "contact": text(f["contact"]), "links": rows(f["links"], 60, lambda v: text(v, 2000)), "social": rows(f["social"], 60, lambda v: text(v, 2000)), "legal": text(f["legal"]), "columns": one(f.get("columns", 1), (1, 2)), "shows": rows(f.get("shows", []), P["foot_pictures"]["max"], lambda v: text(v, 120))},
                "chat": {"shape": number(c["shape"]), "side": one(c["side"], ("start", "end")), "words": words(c["words"]), "size": one(c["size"], P["button_sizes"]), "hello": words(c.get("hello", {})), **({"up": c["up"]} if c.get("up") in range(1, len(P["button_up"])) and not isinstance(c["up"], bool) else {})}, "letters": number(m["letters"]), "sounds": number(m["sounds"]), "order": order_of(m.get("order", [])), "layout": number(m.get("layout", 0)),
                "questions": rows(m["questions"], 100, lambda q: {"id": text(q["id"], 12), "ask": words(q["ask"]), "kind": one(q["kind"], tuple(P["question_kinds"])), "choices": rows(q["choices"], 100, text), "must": yes(q["must"]), **({"after": {"id": text(q["after"]["id"], 12), "is": text(q["after"]["is"])}} if q.get("after") else {}), **({"form": text(q["form"], 12)} if q.get("form") else {})}),
                **({"forms": rows(m["forms"], P["forms_max"], lambda f: {"id": text(f["id"], 12), "name": words(f["name"])})} if m.get("forms") else {}),
                "rating": {"style": one(r["style"], tuple(P["ratings"])), "ask": words(r["ask"]), "marks": words(r.get("marks", {}))}, "tone": one(m.get("tone", "plain"), tuple(P["tones"]["list"])), "code": one(m["code"], tuple(P["codes"])),
                "dark": {k: text(m.get("dark", {}).get(k, ""), 12) for k in no_dark()}, "feet": rows(m.get("feet", []), P["feet"]["max"], lambda v: {"page": text(v["page"], 300), "preset": number(v["preset"])})}
    except (KeyError, TypeError, AttributeError):
        raise ValueError("this is not a look") from None
    for k in ("greets", "questions", "forms"):
        if len({y["id"] for y in more.get(k, ())}) != len(more.get(k, ())): raise ValueError("two parts have the same number")
    return {"look": look, "more": more}


# ---- the name, the main colour and what comes with them
def _word(s):
    s = "".join(c for c in unicodedata.normalize("NFKD", s) if not "\u0300" <= c <= "\u036f").lower()
    return "".join(c for c in "".join(SAME.get(c, c) for c in s) if unicodedata.category(c)[0] in "LN").replace("i", "l")


def taken(name, proven=()):
    """LynkOmni's own names, look-alikes, and a name another business has proven is theirs."""
    n = _word(name); return any(_word(x) in n for x in LOOK["never_names"]) or any(_word(x) == n for x in proven)


def look_bad(tier, x, proven=()):
    bad = []; add = lambda w: w in bad or bad.append(w)
    if not x["name"].strip(): add("name_empty")
    elif taken(x["name"], proven): add("name_taken")
    if parse(x["colour"]) is None: add("colour")
    elif not has(tier, "any_colour") and x["colour"].upper() not in LOOK["ready_colours"]: add("colour_plan")
    if x["assistant"] and not has(tier, "assistant_name"): add("assistant_plan")
    if x["assistant"] and taken(x["assistant"], proven): add("name_taken")
    if x.get("team") and not has(tier, "own_team_name"): add("team_plan")
    if x.get("team") and taken(x["team"], proven): add("name_taken")
    if not x["powered"] and not has(tier, "remove_powered_by"): add("powered_plan")
    if x["address"] and not has(tier, "own_address"): add("address_plan")
    if any(not w.strip() for w in x["welcome"].values()): add("welcome_empty")
    most = limit(tier, "footer_links")
    if most is not None and len(x["footer"]) > most: add("footer_plan")
    return bad


# ---- the rest of the look
said = lambda w: bool(w) and any(x.strip() for x in w.values())


def say(w, lang):
    if not said(w): return ""
    return (w.get(lang) or "").strip() or (w.get("en") or "").strip() or next(x for x in w.values() if x.strip()).strip()


def many(tier, what):
    """How many of a numbered choice this plan may pick from."""
    every = {"ready": P["ready"], "footer": P["footers"], "chat": P["button_shapes"], "letters": P["letters"], "sounds": P["sounds"], "layout": P["layouts"]}[what]
    most = P["button_limit"][tier] if what == "chat" else limit(tier, {"ready": "ready_looks", "footer": "footer_presets", "letters": "fonts", "sounds": "sound_sets", "layout": "page_layouts"}[what])
    return len(every) if most is None else min(most, len(every))


def link(x):
    """A web address a customer may be sent to: https only, a real host, nothing hidden in it."""
    m = LINK.fullmatch(x.strip()); return bool(m) and int(m[1] or 0) <= 65535


def mail_address(x):
    """An address of the business's own domain, in small letters, or None: never LynkOmni's and never one of a free email service."""
    m = re.fullmatch(r"([a-z0-9](?:[a-z0-9._+-]{0,62}[a-z0-9])?)@([a-z0-9.-]+)", str(x or "").strip().lower()); host = cart.domain(m[2]) if m and ".." not in m[1] else None
    return f"{m[1]}@{host}" if host and host not in P["mail"]["free_mail"] else None


def marks_of(text):
    """The business's own marks for a rating, one on each line, from the worst to the best."""
    return list(dict.fromkeys(x.strip()[:20].strip() for x in text.split("\n") if x.strip()))
def mark_stars(n):
    """How many stars each of n marks counts for: the first 1, the last 5, the others evenly between."""
    return [(8 * i + n - 1) // (2 * (n - 1)) + 1 for i in range(n)]


def order_of(x):
    """The parts of the page in the business's own order: each part once, or nothing at all."""
    x = list(x) if isinstance(x, list) else []; return x if sorted(map(str, x)) == sorted(P["layouts"][0]["order"]) else []
def lay(more):
    """The layout as customers meet it: its head, and the parts in the business's own order when it has one."""
    one = P["layouts"][more.get("layout", 0)]; return {**one, "order": more.get("order") or one["order"]}


def page_part(x): return PAGE.fullmatch(x.strip()) is not None


def check(tier, m):
    """Every reason this look cannot be saved, each with the box to correct."""
    bad = []; no = lambda part, why, box: bad.append({"part": part, "why": why, "box": box}); may = lambda first: at_least(tier, first)
    if m["ready"] >= many(tier, "ready"): no("ready", "plan", "ready")
    for k in ("second", "message", "button"):
        if m[k]:
            if not may(P["colours_from"][k]): no("colours", "plan", k)
            elif parse(m[k]) is None: no("colours", "colour", k)
    for k in P["words"]:
        if said(m["words"].get(k)) and not may(P["words_from"][k]): no("words", "plan", k)
    for k in WHEN:
        if said(m["welcomes"].get(k)) and not may(P["welcome_when"][k]): no("words", "plan", k)
    G = P["greets"]
    if len(m["greets"]) > G["max"]: no("greets", "limit", "greets")
    for i, g in enumerate(m["greets"]):
        if not may(G["from"]) or (not may(G["more_from"]) and (g["lang"] or g["open"] or g["days"] or said(g["second"]))): no("greets", "plan", f"gwords{i}")
        if not said(g["words"]): no("greets", "empty", f"gwords{i}")
        if g["page"] and not page_part(g["page"]): no("greets", "page", f"gpage{i}")
        elif not (g["page"] or g["who"] or g["lang"] or g["open"] or g["days"]): no("greets", "when", f"gpage{i}")
    f, links = m["footer"], limit(tier, "footer_links")
    if f["preset"] >= many(tier, "footer"): no("footer", "plan", "preset")
    else:
        parts = P["footers"][f["preset"]]
        for k in ("contact", "legal"):
            if k in parts and not f[k].strip(): no("footer", "empty", k)
        for k in ("links", "social"):
            if k in parts:
                if not f[k]: no("footer", "empty", k)
                elif not all(map(link, f[k])): no("footer", "link", k)
        if links is not None and sum(len(f[k]) for k in ("links", "social") if k in parts) > links: no("footer", "limit", "links")
    for k in ("main", "second", "message", "button"):
        if m.get("dark", {}).get(k):
            if not may(P["dark"]["from"]): no("colours", "plan", f"dark_{k}")
            elif parse(m["dark"][k]) is None: no("colours", "colour", f"dark_{k}")
    if len(m.get("feet", [])) > P["feet"]["max"]: no("footer", "limit", "feet")
    for i, x in enumerate(m.get("feet", [])):
        if not may(P["feet"]["from"]) or x["preset"] >= len(P["footers"]): no("footer", "plan", f"fpage{i}"); continue
        parts = P["footers"][x["preset"]]
        if not page_part(x["page"]): no("footer", "page", f"fpage{i}")
        if any(k in parts and not f[k].strip() for k in ("contact", "legal")) or any(k in parts and not (f[k] and all(map(link, f[k]))) for k in ("links", "social")): no("footer", "foot", f"fpage{i}")
    if m["chat"]["shape"] >= many(tier, "chat"): no("chat", "plan", "shape")
    if said(m["chat"]["words"]) and not may(P["button_words_from"]): no("chat", "plan", "words")
    if m["chat"]["size"] != "medium" and not may(P["button_size_from"]): no("chat", "plan", "size")
    if said(m["chat"].get("hello")) and not may(P["hello_from"]): no("chat", "plan", "hello")
    if m["footer"].get("columns", 1) != 1 and not may(P["columns_from"]): no("footer", "plan", "columns")
    if m.get("order") and not may(P["order"]["from"]): no("layout", "plan", "order")
    for k in ("letters", "sounds", "layout"):
        if m.get(k, 0) >= many(tier, k): no(k, "plan", k)
    most, qs = limit(tier, "questions_before"), m["questions"]
    if most is not None and len(qs) > most: no("questions", "limit", "questions")
    for i, q in enumerate(qs):
        if not said(q["ask"]): no("questions", "empty", f"ask{i}")
        if q["kind"] in ("choice", "several") and len({c.strip() for c in q["choices"]} - {""}) < 2: no("questions", "choices", f"choices{i}")
        if "after" in q:
            if not may(P["question_after_from"]): no("questions", "plan", f"after{i}")
            else:
                b = next((j for j, y in enumerate(qs) if y["id"] == q["after"]["id"]), -1)
                if b < 0 or b >= i or qs[b]["kind"] != "choice" or q["after"]["is"] not in qs[b]["choices"]: no("questions", "after", f"after{i}")
    for i, f in enumerate(m.get("forms", ())):
        if not may(P["question_after_from"]): no("questions", "plan", f"form{i}")
        elif not said(f["name"]): no("questions", "empty", f"form{i}")
    if m.get("tone", "plain") != "plain" and not may(P["tones"]["from"]): no("assistant", "plan", "tone")
    if not may(P["ratings"][m["rating"]["style"]]): no("rating", "plan", "style")
    if m["rating"]["style"] == "own" and may(P["ratings"]["own"]) and (not said(m["rating"].get("marks")) or any(not P["own_marks"][0] <= len(marks_of(v)) <= P["own_marks"][1] for v in m["rating"]["marks"].values() if v.strip())): no("rating", "marks", "marks")
    if any(x.strip() for x in m["footer"].get("shows", [])) and not may(P["foot_pictures"]["from"]): no("footer", "plan", "shows0")
    if said(m["rating"]["ask"]) and not may(P["rating_question_from"]): no("rating", "plan", "ask")
    if not may(P["codes"][m["code"]]): no("code", "plan", "code")
    return bad


# ---- the first words
def _path(x):
    p = re.sub(r"[?#].*$", "", re.sub(r"^https?://[^/]*", "", x.strip(), flags=re.I), flags=re.S).lower()
    return (p.rstrip("/") or "/") if len(p) > 1 else p or "/"


def _fit(want, page):
    """A whole page before any with a star, a longer one before a shorter one; -1: not at all, 0: any page."""
    if not want: return 0
    w, p = want.strip().lower(), _path(page)
    if w.endswith("*"): return len(w) if p.startswith(w[:-1]) or p == _path(w[:-1]) else -1
    return 10_000 + len(w) if p == _path(w) else -1


def greet(m, lang, now):
    """The welcome made for this moment, and which of its versions this visitor meets. When closed, only one written for closed hours."""
    base, out = lang.split("-")[0], []
    for i, g in enumerate(m["greets"]):
        page = _fit(g["page"], now.get("page") or "/")
        if page < 0 or not said(g["words"]) or (g["open"] == ("open" if now["open"] else "closed") if g["open"] else now["open"]) is False: continue
        if (g["who"] and (g["who"] == "back") != now["back"]) or (g["lang"] and g["lang"] != base) or (g["days"] and now.get("day") not in g["days"]): continue
        out.append((-page, -sum(bool(g[k]) for k in ("who", "lang", "open", "days")), i))
    if not out: return None
    g = m["greets"][min(out)[2]]; b = said(g["second"]) and bool(now.get("visitor")) and int(mark(f"{g['id']}:{now['visitor']}")[-2:], 16) % 2 == 1
    return {"id": g["id"], "version": "b" if b else "a", "text": say(g["second"] if b else g["words"], lang)}


def welcome(look, m, lang, now):
    own = greet(m, lang, now)
    if own: return own["text"]
    for k in (("back" if now["back"] else "new", "open") if now["open"] else ("closed",)):
        x = say(m["welcomes"].get(k), lang)
        if x: return x
    return ("" if now["open"] else say(m["words"].get("away"), lang)) or say(look["welcome"], lang)


def better(t):
    """What a trial says so far, in whole numbers: too early, the better version, or no clear difference."""
    a, b, G = t["a"], t["b"], P["greets"]
    if a["saw"] < G["min_people"] or b["saw"] < G["min_people"]: return "early"
    asked, n, d = a["asked"] + b["asked"], a["saw"] + b["saw"], a["asked"] * b["saw"] - b["asked"] * a["saw"]
    if not asked or asked == n: return "same"
    return ("a" if d > 0 else "b") if d * d * n * 100 // (a["saw"] * b["saw"] * asked * (n - asked)) >= G["chi_x100"] else "same"


# ---- the questions and the foot
def ask(m, done):
    """The questions to ask now, given what was answered: one that depends on another answer waits for it."""
    out, ids = [], set()
    for q in m["questions"]:
        if q.get("form") and done.get("_form") != q["form"]: continue                                            # it belongs to a form the customer did not choose
        if "after" in q and not (q["after"]["id"] in ids and done.get(q["after"]["id"]) == q["after"]["is"]): continue
        out.append(q); ids.add(q["id"])
    return out


def answers(m, done):
    """What is still missing or wrong; an answer to a question that is no longer asked is never kept."""
    bad, kept = [], {}
    if m.get("forms") and all(f["id"] != done.get("_form") for f in m["forms"]): bad.append("_form")
    for q in ask(m, done):
        a = (done.get(q["id"]) or "").strip()
        if not a:
            if q["must"]: bad.append(q["id"])
        elif (a not in q["choices"]) if q["kind"] == "choice" else any(x not in q["choices"] for x in a.split("\n")) if q["kind"] == "several" else re.fullmatch(r"[0-9]{1,12}", a) is None if q["kind"] == "number" else not real_day(a) if q["kind"] == "day" else a not in ("yes", "no") if q["kind"] == "yes" else len(a) > 500: bad.append(q["id"])
        else: kept[q["id"]] = a
    return {"bad": bad, "kept": kept}


def foot(name, m, hours, page=""):
    """The foot in its order; from Max another one for the page it stands on, the closest match first."""
    fit = sorted(((-_fit(x["page"], page), i) for i, x in enumerate(m.get("feet", [])) if _fit(x["page"], page) >= 0)) if page else []
    f = {**m["footer"], "preset": m["feet"][fit[0][1]]["preset"]} if fit else m["footer"]; have = {"name": [name], "contact": [f["contact"]], "hours": [hours], "links": f["links"], "social": f["social"], "legal": [f["legal"]]}
    rows = [{"part": k, "text": [x.strip() for x in have[k] if x.strip()]} for k in P["footers"][f["preset"] if f["preset"] < len(P["footers"]) else 0]]
    return [r for r in rows if r["text"]]


def colours(look, m, mode):
    """Each colour of the page, moved until its text can be read; one that is not chosen follows the main one."""
    d, base = m.get("dark", {}) if mode == "dark" else {}, palette(look["colour"])
    if not base: return None
    main = (palette(d["main"]) if d.get("main") else None) or base
    def of(k):
        x = d.get(k) or ("" if k == "main" else m[k]); p = ((palette(x) if x else None) or main)[mode]; return {"fill": p["fill"], "on": p["on_fill"], "ink": p["ink"]}
    return {k: of(k) for k in ("main", "second", "message", "button")}


# ---- another plan
def down(tier, m):
    """The nearest look this plan holds; the old one is kept by whoever calls."""
    x = copy.deepcopy(m); may = lambda first: at_least(tier, first); near = lambda i, what: i if i < many(tier, what) else 0
    x.setdefault("layout", 0)
    if not may(P["order"]["from"]) or not x.get("order"): x["order"] = []
    for k in ("ready", "letters", "sounds", "layout"): x[k] = near(x[k], k)
    x["chat"]["shape"], x["footer"]["preset"] = near(x["chat"]["shape"], "chat"), near(x["footer"]["preset"], "footer")
    for k in ("second", "message", "button"):
        if not may(P["colours_from"][k]): x[k] = ""
    for k in P["words"]:
        if not may(P["words_from"][k]): x["words"].pop(k, None)
    for k in WHEN:
        if not may(P["welcome_when"][k]): x["welcomes"].pop(k, None)
    if not may(P["greets"]["from"]): x["greets"] = []
    elif not may(P["greets"]["more_from"]): x["greets"] = [{**g, "second": {}} for g in x["greets"] if not (g["lang"] or g["open"] or g["days"])]
    if not may(P["tones"]["from"]) or not x.get("tone"): x["tone"] = "plain"
    if not may(P["button_words_from"]): x["chat"]["words"] = {}
    if not may(P["button_size_from"]): x["chat"]["size"] = "medium"
    if not may(P["ratings"][x["rating"]["style"]]): x["rating"]["style"] = "stars"
    if not may(P["ratings"]["own"]) or not x["rating"].get("marks"): x["rating"]["marks"] = {}
    if not may(P["foot_pictures"]["from"]) or not x["footer"].get("shows"): x["footer"]["shows"] = []
    if not may(P["rating_question_from"]): x["rating"]["ask"] = {}
    if not may(P["codes"][x["code"]]): x["code"] = "standard"
    if not may(P["question_after_from"]): x["questions"] = [q for q in x["questions"] if "after" not in q and not q.get("form")]; x.pop("forms", None)
    if not may(P["hello_from"]) or not x["chat"].get("hello"): x["chat"]["hello"] = {}
    if not may(P["columns_from"]) or not x["footer"].get("columns"): x["footer"]["columns"] = 1
    if not may(P["dark"]["from"]) or "dark" not in x: x["dark"] = no_dark()
    if not may(P["feet"]["from"]) or "feet" not in x: x["feet"] = []
    most, links = limit(tier, "questions_before"), limit(tier, "footer_links")
    if most is not None: x["questions"] = x["questions"][:most]
    if links is not None: x["footer"]["links"] = x["footer"]["links"][:links]; x["footer"]["social"] = x["footer"]["social"][:max(0, links - len(x["footer"]["links"]))]
    if any(b["part"] == "footer" for b in check(tier, x)): x["footer"]["preset"] = 0
    return x


def no_dark(): return {"main": "", "second": "", "message": "", "button": ""}


def lower(tier, w):
    l = dict(w["look"])
    if not has(tier, "any_colour") and l["colour"].upper() not in LOOK["ready_colours"]: l["colour"] = LOOK["ready_colours"][0]
    if not has(tier, "remove_powered_by"): l["powered"] = True
    if not has(tier, "own_address"): l["address"] = ""
    if not has(tier, "assistant_name"): l["assistant"] = ""
    if not has(tier, "own_team_name"): l["team"] = ""
    return {"look": l, "more": down(tier, w["more"])}


def spoken(w):
    """All the words a customer reads in a look; an empty one counts as none."""
    m, l = w["more"], w["look"]; some = lambda x: sorted([k, v.strip()] for k, v in (x or {}).items() if v.strip())
    return [some(l["welcome"]), l["name"], l["assistant"], l.get("team") or "", *([k, some(m["words"].get(k))] for k in P["words"]), *([k, some(m["welcomes"].get(k))] for k in WHEN), [[some(g["words"]), some(g["second"])] for g in m["greets"]], some(m["chat"]["words"]), some(m["chat"].get("hello")), [[some(q["ask"]), [c.strip() for c in q["choices"]]] for q in m["questions"]], [some(f["name"]) for f in m.get("forms", ())], some(m["rating"]["ask"]), some(m["rating"].get("marks")), [x.strip() for x in m["footer"].get("shows", [])], m["footer"]["contact"].strip(), m["footer"]["legal"].strip()]


class Looks:
    """The looks of a business's brands: what customers see now, what is planned for a day, and what can be undone or taken back."""
    def __init__(s, tier, first, met=None):
        s.tier, s.n, s.gone, s.planned, s.past, s.kept, s.trials, s.own = tier, 0, set(), [], {}, {}, {}, []; s.second, s.asks = False, {}
        s.now = {x["look"]["brand"]: copy.deepcopy(x) for x in first}; s.met = set() if met is None else met

    def state(s): return copy.deepcopy({"tier": s.tier, "n": s.n, "gone": sorted(s.gone), "now": list(s.now.values()), "planned": s.planned, "past": s.past, "kept": s.kept, "trials": s.trials, "own": s.own, "second": s.second, "asks": s.asks})
    @classmethod
    def opened(cls, x, met=None):
        x = copy.deepcopy(x); s = cls(x["tier"], x["now"], met); s.n, s.gone, s.planned, s.past, s.kept, s.trials = x["n"], set(x["gone"]), x["planned"], x["past"], x["kept"], x["trials"]; s.own = x.get("own", []); s.second, s.asks = x.get("second", False), x.get("asks", {}); return s

    def _put(s, brand, w):
        if brand in s.now: s.past[brand] = (s.past.get(brand, []) + [s.now[brand]])[-PAST:]
        s.now[brand] = copy.deepcopy(w)
    def save(s, w):
        bad = check(s.tier, w["more"])
        if not bad: s._put(w["look"]["brand"], w)
        return bad

    def add_brand(s, from_, name):
        """Another brand with its own name, page and words, starting from the look of one that is there."""
        a, most, same = s.now.get(from_) or next(iter(s.now.values())), limit(s.tier, "brands"), lambda x: unicodedata.normalize("NFKC", x).strip().lower()
        if not name.strip(): return {"ok": False, "why": "empty"}
        if most is not None and len(s.now) >= most: return {"ok": False, "why": "limit", "limit": most}
        if any(same(w["look"]["name"]) == same(name) for w in s.now.values()): return {"ok": False, "why": "same"}
        i = 2
        while f"b{i}" in s.now or f"b{i}" in s.gone: i += 1
        w = copy.deepcopy(a); w["look"].update(brand=f"b{i}", name=name.strip(), address=""); s.now[f"b{i}"] = w; return {"ok": True, "id": f"b{i}"}
    def remove_brand(s, brand):
        """The last one stays. A number is never given out again."""
        if len(s.now) < 2 or brand not in s.now: return False
        del s.now[brand]; s.gone.add(brand); s.past.pop(brand, None); s.asks.pop(brand, None); s.planned[:] = [p for p in s.planned if p["brand"] != brand]; return True
    def undo(s, brand):
        if not s.past.get(brand): return False
        s.now[brand] = lower(s.tier, s.past[brand].pop()); return True
    def can_undo(s, brand): return bool(s.past.get(brand))

    def plan(s, w, at, now):
        """The look changes by itself at that moment; it is checked now, so nothing broken waits. On a lower plan by then, the nearest look comes."""
        if at <= now or at - now > P["plan_ahead_days"] * 1440: return {"ok": False, "why": "time"}
        if check(s.tier, w["more"]): return {"ok": False, "why": "look"}
        s.n += 1; s.planned.append({"id": f"l{s.n}", "brand": w["look"]["brand"], "at": at, "whole": copy.deepcopy(w)}); s.planned.sort(key=lambda p: p["at"]); return {"ok": True}
    def unplan(s, id_): s.planned[:] = [p for p in s.planned if p["id"] != id_]
    def tick(s, now):
        out = []
        while s.planned and s.planned[0]["at"] <= now:
            p = s.planned.pop(0)
            s._put(p["brand"], lower(s.tier, p["whole"])); out.append(p["brand"])
        return out

    def copy(s, from_, to):
        """The same look for another brand; its name, words and address stay its own."""
        return from_ in s.now and from_ != to and s._dress(s.now[from_], to)
    def _dress(s, a, to):
        """The looks of `a` on the words of `to`; a foot that needs something this brand has not written stays as it was."""
        b = s.now.get(to)
        if not b: return False
        m = copy.deepcopy(a["more"]); o = b["more"]; m["feet"] = o.get("feet", [])
        m.pop("forms", None); m.update({"forms": o["forms"]} if o.get("forms") else {})
        m["words"], m["welcomes"], m["greets"], m["questions"], m["footer"] = o["words"], o["welcomes"], o["greets"], o["questions"], {**o["footer"], "preset": m["footer"]["preset"], "columns": m["footer"].get("columns", 1)}
        m["chat"]["words"], m["chat"]["hello"], m["rating"]["ask"] = o["chat"]["words"], o["chat"].get("hello", {}), o["rating"]["ask"]; m["rating"]["marks"] = o["rating"].get("marks", {})
        if m["rating"]["style"] == "own" and not said(m["rating"]["marks"]): m["rating"]["style"] = o["rating"]["style"]
        if any(x["part"] == "footer" for x in check(s.tier, m)): m["footer"]["preset"] = o["footer"]["preset"]
        s._put(to, {"look": {**b["look"], "colour": a["look"]["colour"]}, "more": m}); return True

    # another person reads new words first (Max, when switched on)
    def set_second(s, on):
        if on and not at_least(s.tier, P["second"]["from"]): return False
        s.second = bool(on); return True
    def needs_second(s, w):
        a = s.now.get(w["look"]["brand"]); return bool(a) and s.second and at_least(s.tier, P["second"]["from"]) and spoken(a) != spoken(w)
    def ask_second(s, w, by, at=0):
        """The whole change waits, at most one for each brand. at: the minute it was planned for, or 0 for at once."""
        if check(s.tier, w["more"]): return False
        s.asks[w["look"]["brand"]] = {"by": by, "at": at, "whole": copy.deepcopy(w)}; return True
    def agree(s, brand, by, yes_, now):
        a = s.asks.get(brand)
        if not a or (yes_ and a["by"] == by): return False
        del s.asks[brand]
        if not yes_ or brand not in s.now: return True
        if a["at"] > now: return s.plan(a["whole"], a["at"], now)["ok"]
        s._put(brand, lower(s.tier, a["whole"])); return True

    # looks saved under a name: only how things look is kept, never words, contacts or links
    def own_for(s, brand): return [x for x in s.own if x["brand"] == brand or at_least(s.tier, P["own"]["shared_from"])] if at_least(s.tier, P["own"]["from"]) else []
    def keep_look(s, w, name):
        n, same = name.strip(), lambda x: unicodedata.normalize("NFKC", x).strip().lower()
        why = "plan" if not at_least(s.tier, P["own"]["from"]) else "empty" if not n or len(n) > P["own"]["name"] else "limit" if len(s.own) >= P["own"]["max"] else "same" if any(same(x["name"]) == same(n) for x in s.own) else "look" if check(s.tier, w["more"]) else None
        if why: return {"ok": False, "why": why}
        m, e = copy.deepcopy(w["more"]), new_more(); s.n += 1; brand = w["look"]["brand"]
        m.pop("forms", None); m.update(words={}, welcomes={}, greets=[], feet=[], questions=[], footer={**e["footer"], "preset": m["footer"]["preset"], "columns": m["footer"].get("columns", 1)}); m["chat"]["words"], m["chat"]["hello"] = {}, {}; m["rating"]["ask"], m["rating"]["marks"] = {}, {}; m["rating"]["style"] = "stars" if m["rating"]["style"] == "own" else m["rating"]["style"]
        s.own.append({"id": f"o{s.n}", "name": n, "brand": brand, "whole": {"look": {"brand": brand, "name": "", "colour": w["look"]["colour"], "welcome": {}, "footer": [], "address": "", "powered": True, "assistant": ""}, "more": m}}); return {"ok": True, "id": f"o{s.n}"}
    def use_look(s, id_, brand):
        x = next((y for y in s.own_for(brand) if y["id"] == id_), None); return bool(x) and s._dress(lower(s.tier, x["whole"]), brand)
    def drop_look(s, id_):
        had = len(s.own); s.own[:] = [x for x in s.own if x["id"] != id_]; return len(s.own) < had

    def saw(s, brand, g, visitor): s._count(brand, g, visitor, "saw")
    def asked(s, brand, g, visitor):
        if f"{brand}:{g['id']}:saw:{mark(visitor)}" in s.met: s._count(brand, g, visitor, "asked")
    def _count(s, brand, g, visitor, what):
        """Each visitor counts once; only totals are kept."""
        k = f"{brand}:{g['id']}:{what}:{mark(visitor)}"
        if k in s.met: return
        s.met.add(k); s.trials.setdefault(f"{brand}:{g['id']}", s.trial(brand, g["id"]))[g["version"]][what] += 1
    def trial(s, brand, id_): return copy.deepcopy(s.trials.get(f"{brand}:{id_}") or {"a": {"saw": 0, "asked": 0}, "b": {"saw": 0, "asked": 0}})
    def keep_version(s, brand, id_, version):
        """It becomes the welcome, and the trial starts again from nothing."""
        x = copy.deepcopy(s.now.get(brand)); g = next((y for y in x["more"]["greets"] if y["id"] == id_), None) if x else None
        if not g or not said(g["second"]): return False
        if version == "b": g["words"] = g["second"]
        g["second"] = {}; s._put(brand, x); s.trials.pop(f"{brand}:{id_}", None)
        for k in [k for k in s.met if k.startswith(f"{brand}:{id_}:")]: s.met.discard(k)
        return True

    def move(s, tier, now):
        """Another plan: at a lower one each brand takes the nearest look, and the old one waits for the months the plan promises."""
        lower_ = TIERS.index(tier) < TIERS.index(s.tier); s.tier = tier
        for brand, w in list(s.now.items()):
            if lower_:
                x = lower(tier, w)
                if x != w: s.kept.setdefault(brand, {"whole": w, "until": now + LOOK["kept_months"] * 30 * 1440}); s.now[brand] = x
            else:
                k = s.kept.get(brand)
                if k and now <= k["until"] and not check(tier, k["whole"]["more"]): s._put(brand, k["whole"]); del s.kept[brand]
