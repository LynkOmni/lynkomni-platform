"""The jobs people finish inside a LynkChat conversation, as the cloud judges them (CHAT, locked 25 December 2026; catalog/chat-world.v1.json
shared, deal, team and look). The reference for ts/src/chatgroup.ts, chatdeal.ts (baskets, requests, refunds), chatteam.ts (side
threads, chat paths) and chatlook.ts; the shared cases are contract/vectors/chat-world.v1.json.

Every class works on a plain dictionary, so services/chat_world.py can seal the whole of it in the vault. Each step answers '' when it
was done, or the reason it was not. Money is whole minor units; times are whole minutes since 1970 (UTC)."""
import hashlib
import json
import re
import unicodedata

from core import branding as B
from core.chat_world import DAY, DEAL, LOOK, RULES
from core.usernames import skeleton

SHARED, TEAM = RULES["shared"], RULES["team"]


def whole(x, low=0):
    return isinstance(x, int) and not isinstance(x, bool) and x >= low


# ---- shared chats about one thing ---------------------------------------------------------------------------------------------------
class Shared:
    """Up to 20 people around one order, booking, trip, repair, school trip or bill."""
    def __init__(s, d): s.d = d

    @classmethod
    def open(cls, about, record, by, name, staff, currency, at):
        if about not in SHARED["about"]: return None, "about"
        if not record.strip(): return None, "record"
        x = cls({"about": about, "record": record, "opener": by, "people": [], "lines": [], "link": None, "refs": [], "items": [], "currency": currency, "votes": [], "brings": [], "paid": {}, "frozen": None, "ended": None})
        x._enter(by, name, staff, at)
        return x, ""

    def _here(s, who): return next((p for p in s.d["people"] if p["id"] == who and p["left"] is None), None)
    def _now(s): return [p for p in s.d["people"] if p["left"] is None]
    def _open(s, who): return s.d["ended"] is None and s._here(who) is not None

    def _say(s, by, kind, text, at):
        s.d["lines"].append({"by": by, "kind": kind, "text": text, "at": at}); return len(s.d["lines"]) - 1

    def _enter(s, who, name, staff, at):
        n = s._say(who, "joined", "", at); s.d["people"].append({"id": who, "name": name, "staff": bool(staff), "from": n, "until": None, "left": None})

    def invite(s, by, digest, at):
        """digest is the code's fingerprint: the code itself is shown once and never kept. A new link ends the old one."""
        if not s._open(by): return "chat"
        s.d["link"] = {"digest": digest, "ends": at + SHARED["invite_days"] * DAY}; return ""

    def stop_link(s, by):
        if not s._here(by): return "chat"
        s.d["link"] = None; return ""

    def link_works(s, digest, at):
        k = s.d["link"]; return s.d["ended"] is None and k is not None and k["digest"] == digest and at < k["ends"]

    def join(s, digest, who, name, staff, yes, at):
        if not s.link_works(digest, at): return "link"
        if not yes: return "yes"
        if s._here(who): return ""
        now = s._now()
        if len(now) >= SHARED["max_people"]: return "full"
        if staff and all(p["staff"] for p in now): return "staff_only"
        s._enter(who, name, staff, at); return ""

    def leave(s, who, at):
        p = s._here(who)
        if not p: return "chat"
        p["until"] = s._say(who, "left", "", at); p["left"] = at
        if s.d["frozen"] is None: s.d["items"] = [i for i in s.d["items"] if i["by"] != who]
        for b in s.d["brings"]:
            if b["who"] == who: b["who"] = None
        return ""

    def write(s, by, text, at):
        if not s._here(by): return "chat"
        if s.d["ended"] is not None: return "ended"
        if not text.strip(): return "empty"
        if all(p["staff"] for p in s._now()): return "staff_only"
        s._say(by, "text", text, at); return ""

    def view(s, who, at):
        """From when they joined until they left; a stranger sees the same nothing as for a chat that never was."""
        if s.d["ended"] is not None and at - s.d["ended"] > SHARED["ended_read_days"] * DAY: return []
        mine = [p for p in s.d["people"] if p["id"] == who]
        return [l for n, l in enumerate(s.d["lines"]) if any(n >= p["from"] and (p["until"] is None or n <= p["until"]) for p in mine)]

    def order(s, by, sku, quantity, price):
        if not s._open(by): return "chat"
        if s.d["frozen"] is not None: return "agreed"
        if not whole(quantity) or not whole(price): return "number"
        s.d["items"] = [i for i in s.d["items"] if not (i["by"] == by and i["sku"] == sku)]
        if quantity: s.d["items"].append({"by": by, "sku": sku, "quantity": quantity, "price": price})
        return ""

    def basket(s):
        out = {}
        for i in s.d["items"]:
            x = out.setdefault(i["sku"], {"sku": i["sku"], "quantity": 0, "total": 0}); x["quantity"] += i["quantity"]; x["total"] += i["quantity"] * i["price"]
        return [out[k] for k in sorted(out)]

    def owe(s, shared=0):
        if s.d["frozen"] is not None: return s.d["frozen"]
        ps = [p["id"] for p in s._now() if not p["staff"]]
        base, over = divmod(shared, len(ps)) if ps else (0, 0)
        return [{"person": p, "owes": sum(i["quantity"] * i["price"] for i in s.d["items"] if i["by"] == p) + base + (1 if n < over else 0)} for n, p in enumerate(ps)]

    def agree(s, by, shared=0):
        if s.d["opener"] != by or s.d["frozen"] is not None or s.d["ended"] is not None: return "chat"
        if not whole(shared): return "number"
        o = s.owe(shared)
        if not any(x["owes"] for x in o): return "empty"
        s.d["frozen"] = o; return ""

    def paid(s, person, amount, ref):
        """Only the payment partner's own confirmation counts, once for each of its references."""
        if s.d["frozen"] is None: return "chat"
        if ref in s.d["refs"]: return ""
        if not whole(amount, 1): return "number"
        if not any(x["person"] == person for x in s.d["frozen"]): return "person"
        s.d["refs"].append(ref); s.d["paid"][person] = s.d["paid"].get(person, 0) + amount; return ""

    def still_owed(s):
        return [{"person": x["person"], "owes": x["owes"] - s.d["paid"].get(x["person"], 0)} for x in s.d["frozen"] or [] if x["owes"] != s.d["paid"].get(x["person"], 0)]

    def ask(s, by, question, options, at):
        if not s._open(by): return "chat"
        os_ = [o.strip() for o in options if o.strip()]
        if not question.strip() or not 2 <= len(os_) <= SHARED["options_max"] or len(set(os_)) != len(os_): return "options"
        s.d["votes"].append({"question": question.strip(), "options": os_, "votes": {}, "by": by, "closed": False}); s._say(by, "vote", question.strip(), at); return ""

    def vote(s, n, who, option):
        if not 0 <= n < len(s.d["votes"]) or s.d["votes"][n].get("closed") or s.d["ended"] is not None or not s._here(who): return "chat"
        if not 0 <= option < len(s.d["votes"][n]["options"]): return "options"
        s.d["votes"][n]["votes"][who] = option; return ""

    def close_vote(s, n, by):
        """The person who asked ends the vote; the answers stay as they are."""
        if not 0 <= n < len(s.d["votes"]) or s.d["votes"][n].get("closed") or s.d["votes"][n].get("by") != by or not s._here(by): return "chat"
        s.d["votes"][n]["closed"] = True; return ""

    def result(s, n):
        v = s.d["votes"][n]; counts = [0] * len(v["options"])
        for who, o in v["votes"].items():
            if s._here(who): counts[o] += 1
        top = max(counts); return {"counts": counts, "winner": counts.index(top) if top > 0 and counts.count(top) == 1 else None}

    def bring(s, what, who):
        if s.d["ended"] is not None or (who and not s._here(who)): return "chat"
        b = next((x for x in s.d["brings"] if x["what"] == what), None)
        if b is None: s.d["brings"].append({"what": what, "who": who}); return ""
        if b["who"] and who and b["who"] != who: return "taken"
        b["who"] = who; return ""

    def end(s, by, at):
        """Money still owed is never forgotten by ending."""
        if s.d["opener"] != by or s.d["ended"] is not None: return "chat"
        if s.still_owed(): return "money"
        s.d["link"] = None; s._say(by, "ended", "", at); s.d["ended"] = at; return ""

    def summary(s):
        won = [(v, s.result(n)["winner"]) for n, v in enumerate(s.d["votes"])]
        return {"about": s.d["about"], "people": len(s._now()), "basket": s.basket(), "votes": [{"question": v["question"], "chosen": None if w is None else v["options"][w]} for v, w in won],
                "missing": [b["what"] for b in s.d["brings"] if not b["who"]], "owed": s.still_owed()}


# ---- one basket, two hands ----------------------------------------------------------------------------------------------------------
class Basket:
    """stock: price(sku) -> whole minor units or None; free(sku); take(key, lines) all or nothing, once for each key; give(key)."""
    def __init__(s, d=None): s.d = d or {"lines": {}, "rev": 0, "refs": [], "changed": {}, "state": "open"}

    def change(s, by, ref, stock, sku, add=None, set_=None, rev=None):
        d = s.d
        if d["state"] != "open": return "closed"
        if ref in d["refs"]: return ""
        if stock.price(sku) is None: return "item"
        if set_ is not None and rev is not None and rev != d["rev"] and d["changed"].get(sku, 0) > rev: return "changed"
        q = set_ if set_ is not None else d["lines"].get(sku, {"quantity": 0})["quantity"] + (add or 0)
        if not whole(q): return "number"
        d["refs"].append(ref); d["rev"] += 1; d["changed"][sku] = d["rev"]
        if q: d["lines"][sku] = {"quantity": q, "by": by}
        else: d["lines"].pop(sku, None)
        return ""

    def see(s, stock):
        lines = []
        for sku in sorted(s.d["lines"]):
            q, p = s.d["lines"][sku]["quantity"], stock.price(sku) or 0
            lines.append({"sku": sku, "quantity": q, "price": p, "total": p * q, "short": 0 if s.d["state"] == "agreed" else max(0, q - stock.free(sku))})
        return {"lines": lines, "total": sum(x["total"] for x in lines), "rev": s.d["rev"]}

    def agree(s, key, rev, stock):
        """Both said yes to this very basket: every piece is taken at once or none is. Returns (why, the lines that are short)."""
        if s.d["state"] != "open": return "closed", []
        if rev != s.d["rev"]: return "changed", []
        if not s.d["lines"]: return "empty", []
        lines = [{"sku": k, "quantity": v["quantity"]} for k, v in sorted(s.d["lines"].items())]
        if not stock.take(key, lines): return "short", [x["sku"] for x in lines if stock.free(x["sku"]) < x["quantity"]]
        s.d["state"] = "agreed"; return "", []

    def cancel(s, key, stock):
        if s.d["state"] == "agreed": stock.give(key)
        s.d["state"] = "ended"


# ---- one request to several shops ---------------------------------------------------------------------------------------------------
class Request:
    """Each shop sees only the request and its own offer: not who asks, not who else was asked, not how many."""
    def __init__(s, d): s.d = d

    @classmethod
    def ask(cls, by, items, shops, currency, at, minutes=None):
        sh = list(dict.fromkeys(shops))
        if not sh or len(sh) > DEAL["ask_shops_max"] or by in sh: return None, "shops"
        if not items or any(not whole(i["quantity"], 1) for i in items) or len({i["sku"] for i in items}) != len(items): return None, "items"
        return cls({"by": by, "currency": currency, "items": [dict(i) for i in items], "shops": sh, "offers": {}, "ends": at + (DEAL["ask_minutes"] if minutes is None else minutes), "chosen": None}), ""

    def offer(s, shop, lines, at):
        d = s.d; want = {i["sku"]: i["quantity"] for i in d["items"]}
        if shop not in d["shops"]: return "missing"
        if d["chosen"] is not None or at >= d["ends"]: return "late"
        if not lines or any(not whole(x["quantity"], 1) or x["quantity"] > want.get(x["sku"], 0) or not whole(x["price"]) for x in lines) or len({x["sku"] for x in lines}) != len(lines): return "items"
        d["offers"][shop] = [{"sku": x["sku"], "price": x["price"], "quantity": x["quantity"]} for x in lines]; return ""

    def shop_view(s, shop, at):
        d = s.d
        if shop not in d["shops"]: return None
        state = "chosen" if d["chosen"] == shop else "ended" if d["chosen"] is not None or at >= d["ends"] else "open"
        return {"items": d["items"], "ends": d["ends"], "mine": d["offers"].get(shop, []), "state": state, "person": d["by"] if state == "chosen" else None}

    def compare(s, who):
        d = s.d
        if d["by"] != who: return None
        offers = []
        for shop, lines in d["offers"].items():
            has = {x["sku"]: x["quantity"] for x in lines}
            missing = [{"sku": i["sku"], "quantity": i["quantity"] - has.get(i["sku"], 0)} for i in d["items"] if i["quantity"] > has.get(i["sku"], 0)]
            offers.append({"shop": shop, "total": sum(x["price"] * x["quantity"] for x in lines), "whole": not missing, "missing": missing})
        offers.sort(key=lambda o: (not o["whole"], len(o["missing"]), o["total"], o["shop"]))
        best = []
        for i in d["items"]:
            full = sorted((x["price"], shop) for shop, lines in d["offers"].items() for x in lines if x["sku"] == i["sku"] and x["quantity"] == i["quantity"])
            best.append({"sku": i["sku"], "shop": full[0][1] if full else None, "price": full[0][0] if full else None})
        return {"offers": offers, "best": best, "cheapestWhole": next((o["shop"] for o in offers if o["whole"]), None)}

    def choose(s, who, shop):
        if s.d["by"] != who: return "missing"
        if s.d["chosen"] is not None: return "chosen"
        if shop not in s.d["offers"]: return "offer"
        s.d["chosen"] = shop; return ""


# ---- the refund's real steps --------------------------------------------------------------------------------------------------------
class Refund:
    """A mirror of the payment partner's record: a step shows only when the partner says so, once for each notice."""
    def __init__(s, d): s.d = d

    @classmethod
    def ask(cls, amount, currency, at):
        if not whole(amount, 1): return None, "number"
        return cls({"asked": amount, "currency": currency, "steps": [{"step": "asked", "at": at, "amount": amount}], "returned": 0, "refused": 0, "seen": []}), ""

    def partner(s, ref, step, amount, at):
        d = s.d
        if step not in DEAL["refund_steps"][1:]: return "step"
        if ref in d["seen"]: return ""
        if not whole(amount) or (step in ("returned", "refused") and d["returned"] + d["refused"] + amount > d["asked"]): return "amount"   # a person looks at it
        d["seen"].append(ref); d["steps"].append({"step": step, "at": at, "amount": amount}); d["steps"].sort(key=lambda x: (x["at"], DEAL["refund_steps"].index(x["step"])))
        if step in ("returned", "refused"): d[step] += amount
        return ""

    def state(s):
        d = s.d
        if d["returned"] == d["asked"]: return "returned"
        if d["refused"] == d["asked"]: return "refused"
        return "part_returned" if d["returned"] else "with_partner" if len(d["steps"]) > 1 else "asked"

    def may_say_returned(s, amount): return 0 < amount <= s.d["returned"]


# ---- chat paths without code --------------------------------------------------------------------------------------------------------
def _goes(x):
    return [c["to"] for c in x.get("choices") or []] if x["kind"] == "choose" else [x.get("next") or ""] if x["kind"] in ("say", "ask") else []


def path_print(start, steps):
    return hashlib.sha256(json.dumps([start, steps], ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def path_problems(start, steps):
    """A step that leads nowhere, one nobody reaches, a circle no choice leaves, and no way to a person: [step, why]."""
    out, by = [], {x["id"]: x for x in steps}
    if len(by) != len(steps): out.append(["", "double"])
    if start not in by: return out + [[start, "missing"]]
    for x in steps:
        if x["kind"] not in ("end", "person") and not x["text"].strip(): out.append([x["id"], "empty"])
        if x["kind"] == "choose" and len(x.get("choices") or []) < 2: out.append([x["id"], "empty"])
        out += [[x["id"], "missing"] for g in _goes(x) if g not in by]
    seen, todo = [], [start]
    while todo:
        i = todo.pop()
        if i in seen or i not in by: continue
        seen.append(i); todo += _goes(by[i])
    out += [[x["id"], "unreached"] for x in steps if x["id"] not in seen]
    ends = {x["id"] for x in steps if x["kind"] in ("end", "person")}
    while more := {x["id"] for x in steps if x["id"] not in ends and ends & set(_goes(x))}: ends |= more
    out += [[i, "circle"] for i in seen if i not in ends]
    if not any(by[i]["kind"] == "person" for i in seen): out.append(["", "no_person"])
    return out


def path_walk(start, steps, answers):
    """"person" typed anywhere always reaches a person."""
    by, went, at, n = {x["id"]: x for x in steps}, [], start, 0
    for _ in range(1000):
        x = by.get(at)
        if not x: return {"steps": went, "ends": "person"}
        went.append(at)
        if x["kind"] in ("end", "person"): return {"steps": went, "ends": x["kind"]}
        if x["kind"] == "say": at = x.get("next") or ""; continue
        if n >= len(answers): return {"steps": went, "ends": "waiting"}
        a = answers[n]; n += 1
        if a == "person": return {"steps": went, "ends": "person"}
        at = (x.get("next") or "") if x["kind"] == "ask" else next((c["to"] for c in x["choices"] if c["label"] == a), at)
    return {"steps": went, "ends": "person"}


# ---- the business's own look --------------------------------------------------------------------------------------------------------
READY = ("#1D4ED8", "#0F766E", "#15803D", "#A16207", "#C2410C", "#B91C1C", "#BE185D", "#7E22CE", "#4338CA", "#0E7490", "#374151", "#78350F")
FOOT = ("contact", "links", "columns", "free")
WHITE, BLACK = (255, 255, 255), (0, 0, 0)


def readable(hex_):
    """A colour that words can stand on; a colour in between is moved until white or black words read at 4.5 to 1."""
    c = B.parse(hex_)
    if not c: return None
    start = B.hexs(c)
    for _ in range(40):
        for w, name in ((WHITE, "#FFFFFF"), (BLACK, "#000000")):
            if B.contrast_x100(w, c) >= LOOK["text_contrast_x100"]: return {"fill": B.hexs(c), "words": name, "moved": B.hexs(c) != start}
        c = B.mix(c, BLACK, 5)
    return None


def _bare(x): return skeleton(re.sub(r"[\s._\-·|]", "", unicodedata.normalize("NFKC", x)))


def name_may(name, known, business):
    """(why not or '', the name it copies). known: names LynkOmni protects or has checked, {name, business}."""
    if not name.strip(): return "empty", None
    n = _bare(name)
    if any(_bare(r) in n for r in LOOK["reserved"]): return "reserved", None
    for k in known:
        o = _bare(k["name"])
        if k["business"] != business and (o == n or (len(o) >= 6 and o in n)): return "copies", k["name"]
    return "", None


def check_look(x, limits, known, business):
    """Every reason at once, each with its part. Colours are put right instead of refused, and the owner is told (moved)."""
    out, moved, words, colours = [], [], {}, {k: v for k, v in x["colours"].items() if v}

    def over(n, most): return most is not None and n > most

    def plan(part): out.append({"part": part, "why": "plan"})
    why, like = name_may(x["name"], known, business)
    if why: out.append({"part": "name", "why": why, **({"like": like} if like else {})})
    if over(len(colours), limits["colours"]): plan("colours")
    if not limits["any_colour"] and x["colours"]["main"].upper() not in READY: plan("colours")
    look = {**x, "colours": dict(x["colours"])}
    for k, v in colours.items():
        r = readable(v)
        if not r: out.append({"part": k, "why": "colour"}); continue
        look["colours"][k], words[k] = r["fill"], r["words"]
        if r["moved"]: moved.append(k)
    if over(x["ready"] + 1, limits["ready"]): plan("ready")
    if over(x["button"] + 1, limits["buttons"]): plan("button")
    if over(len(x["welcome"]), limits["welcome"]): plan("welcome")
    if FOOT.index(x["footer"]["kind"]) > FOOT.index(limits["own_footer"]): plan("footer")
    if not x["poweredBy"] and limits["powered_by"] == "required": plan("powered_by")
    if over(len(x["before"]), limits["before"]): plan("before")
    if x["address"] and limits["own_addresses"] == 0: plan("address")
    return {"problems": out, "look": look, "moved": moved, "words": words}


def nearest_look(x, limits):
    """A smaller plan deletes nothing: the nearest look it allows shows, and the full one is kept, ready to come back."""
    def cut(l, most): return list(l) if most is None else list(l)[:most]
    main = B.parse(x["colours"]["main"])

    def far(h): return sum((a - b) ** 2 for a, b in zip(B.parse(h), main)) if main else 0
    return {"name": x["name"], "colours": dict(x["colours"]) if limits["colours"] != 1 else {"main": x["colours"]["main"] if limits["any_colour"] else min(READY, key=far)},
            "ready": 0 if limits["ready"] is not None and x["ready"] >= limits["ready"] else x["ready"], "welcome": cut(x["welcome"], limits["welcome"]),
            "footer": {"kind": limits["own_footer"], "text": x["name"]} if FOOT.index(x["footer"]["kind"]) > FOOT.index(limits["own_footer"]) else dict(x["footer"]),
            "poweredBy": x["poweredBy"] or limits["powered_by"] == "required", "button": 0 if limits["buttons"] is not None and x["button"] >= limits["buttons"] else x["button"],
            "before": cut(x["before"], limits["before"]), "address": None if limits["own_addresses"] == 0 else x["address"]}


# ---- paid advice (improvement 61) ---------------------------------------------------------------------------------------------------
ADVICE = RULES["advice"]


def advice_offer(o, paid_plan, may=lambda kind, adviser: False):
    """Why an offer of advice cannot stand, or ''. may: is this licensed kind open in the country and the adviser's licence checked?"""
    if not paid_plan: return "plan"
    if not o["adviser"] or not o["what"].strip(): return "empty"
    if not whole(o["price"], 1) or not re.fullmatch(r"[A-Z]{3}", o["currency"]): return "money"
    if o["by"] == "time":
        if not whole(o["minutes"]) or not ADVICE["minutes"][0] <= o["minutes"] <= ADVICE["minutes"][1]: return "time"
    elif o["by"] != "question" or not whole(o["hours"], 1) or o["hours"] > ADVICE["answer_hours_max"]: return "time"
    if o["licensed"] and (o["licensed"] not in ADVICE["licensed"] or not may(o["licensed"], o["adviser"])): return "licence"
    return ""


class Advice:
    """One sale of advice, by time or by question. Nothing starts before the payment partner confirmed; the clock counts only while both are
    there; what was not given is owed back and counts as given back only when the partner says so (ts/src/chatadvice.ts)."""
    def __init__(s, d): s.d = d

    @classmethod
    def buy(cls, o, customer, yes, at, start=None, question="", child=False):
        """The time itself is held by who keeps the calendar, after this said ''."""
        if child: return None, "child"
        if yes is not True: return None, "yes"
        if not customer or customer == o["adviser"]: return None, "own"
        q = question.strip()
        if o["by"] == "question":
            if not q or len(q) > ADVICE["question_chars"]: return None, "empty"
        elif not whole(start) or start <= at: return None, "time"
        return cls({"adviser": o["adviser"], "customer": customer, "price": o["price"], "currency": o["currency"], "by": o["by"], "minutes": o["minutes"] if o["by"] == "time" else 0, "hours": o["hours"] if o["by"] == "question" else 0,
                    "start": start if o["by"] == "time" else None, "due": None, "question": q, "answer": None, "cleared": 0, "state": "paying", "paid": None, "here": [], "came": [], "runs": None, "used": 0, "owed": 0, "back": 0, "why": "", "seen": []}), ""

    def _end(s, state, why): s.d.update(state=state, why=why, runs=None)

    def _run(s, at):
        d = s.d
        if d["runs"] is not None: d["used"] = min(d["minutes"], d["used"] + at - d["runs"]); d["runs"] = None

    def _rest(s): d = s.d; return -(-d["price"] * (d["minutes"] - d["used"]) // d["minutes"])

    def left(s, at): d = s.d; return max(0, d["minutes"] - d["used"] - (0 if d["runs"] is None else max(0, at - d["runs"])))

    def partner(s, ref, paid, amount, at, kept=True):
        """Only the payment partner's own answer. kept: is the time still held? The same answer twice changes nothing."""
        d = s.d
        if not ref: return "missing"
        if ref in d["seen"]: return ""
        if paid and amount != d["price"]: return "amount"
        d["seen"].append(ref)
        if d["state"] != "paying":
            if paid and not d["paid"]: d.update(paid=ref, owed=d["price"])
            return ""
        if not paid: s._end("stopped", "not_paid"); return ""
        d["paid"] = ref
        if d["by"] == "question": d.update(state="waiting_answer", due=at + d["hours"] * 60)
        elif not kept: d["owed"] = d["price"]; s._end("stopped", "taken")
        elif d["start"] + ADVICE["absent_minutes"] <= at: d["owed"] = d["price"]; s._end("stopped", "too_late")
        else: d["state"] = "ready"
        return ""

    def arrive(s, who, at):
        d = s.d; side = "adviser" if who == d["adviser"] else "customer" if who == d["customer"] else None
        if not side: return "missing"
        s.tick(at)
        if d["state"] not in ("ready", "talking") or at < d["start"] - ADVICE["absent_minutes"]: return "time"
        for k in ("here", "came"): d[k] = sorted({*d[k], side})
        if len(d["here"]) == 2 and d["runs"] is None: d.update(state="talking", runs=max(at, d["start"]))
        return ""

    def away(s, who, at):
        d = s.d
        if d["state"] not in ("ready", "talking"): return ""
        s._run(at if d["runs"] is None else max(at, d["runs"])); d["here"] = [x for x in d["here"] if who != d[x]]
        if d["used"] >= d["minutes"]: s._end("done", "")
        return ""

    def finish(s, who, at):
        d = s.d; s.tick(at)
        if d["state"] != "talking" or who not in (d["adviser"], d["customer"]): return "missing"
        s._run(at if d["runs"] is None else max(at, d["runs"]))
        if who == d["adviser"]: d["owed"] = s._rest()
        s._end("done", "left_early" if d["owed"] else ""); return ""

    def answer(s, who, text, at):
        d = s.d; s.tick(at)
        if who != d["adviser"]: return "missing"
        if d["state"] != "waiting_answer": return "late"
        if not text.strip(): return "empty"
        d["answer"] = text.strip() if d["answer"] is None else d["answer"] + "\n\n" + text.strip(); s._end("done", ""); return ""

    def clear_up(s, who, text, at):
        d = s.d
        if who != d["customer"] or d["state"] != "done" or d["by"] != "question" or d["answer"] is None: return "missing"
        if d["cleared"] >= ADVICE["clearing_up"]: return "once"
        if not text.strip() or len(text) > ADVICE["question_chars"]: return "empty"
        d.update(cleared=d["cleared"] + 1, question=d["question"] + "\n\n" + text.strip(), state="waiting_answer", due=at + d["hours"] * 60); return ""

    def cancel(s, who, at):
        d = s.d; s.tick(at)
        if who != d["customer"] or d["state"] not in ("paying", "ready") or (d["start"] is not None and at >= d["start"]): return "time"
        d["owed"] = d["price"] if d["paid"] else 0; s._end("stopped", "cancelled"); return ""

    def tick(s, at):
        """The clock: a talk that is used up ends, whoever did not come decides what is owed, and a question past its time is owed back."""
        d = s.d
        if d["state"] == "talking" and s.left(at) == 0: s._run(at); s._end("done", "")
        elif d["state"] == "ready" and at >= d["start"] + ADVICE["absent_minutes"] and len(d["came"]) < 2:
            if "adviser" not in d["came"]: d["owed"] = d["price"]; s._end("stopped", "adviser_absent")
            else: s._end("stopped", "customer_absent")
        elif d["state"] in ("ready", "talking") and d["runs"] is None and at >= d["start"] + d["minutes"] + TEAM["call_break_minutes"]:
            if "adviser" not in d["here"]: d["owed"] = s._rest()
            s._end("done", "left_early" if d["owed"] else "")
        elif d["state"] == "waiting_answer" and at >= d["due"]:
            if d["answer"] is None: d["owed"] = d["price"]; s._end("stopped", "not_answered")
            else: s._end("done", "")
        return ""

    def returned(s, ref, amount):
        d = s.d
        if not ref: return "missing"
        if ref in d["seen"]: return ""
        if not whole(amount, 1) or d["back"] + amount > d["owed"]: return "amount"
        d["seen"].append(ref); d["back"] += amount; return ""

    def view(s, who):
        """What one side may read: the adviser sees a question only once it is paid; nobody else sees anything."""
        d = s.d
        if who not in (d["adviser"], d["customer"]): return None
        return {k: d[k] for k in ("price", "currency", "by", "minutes", "start", "due", "answer", "state", "used", "owed", "back", "why")} | {"question": d["question"] if who == d["customer"] or d["paid"] else None}


# ---- small apps inside the chat (improvement 10) -------------------------------------------------------------------------------------
APPS = RULES["apps"]
_LINK = re.compile(r"https?:|www\.|\b[\w-]+\.(?:com|net|org|io|app|co|info|xyz|me|link|shop|site|online)\b", re.I)


def _text(v, most): return isinstance(v, str) and 0 < len(v.strip()) and len(v) <= most


def small_screen(x, lang="en"):
    """Why a screen an outside app sent may not be shown, or None (ts/src/chatapps.ts smallScreen). It is plain data drawn from LynkChat's
    own parts; anything not on the list is refused. A word for a PIN, password or code, in the reader's
    language or in English, stops it."""
    from core.chat import has_word, mask
    from core.inbox import WORDS
    if not isinstance(x, dict) or not _text(x.get("title"), APPS["label_max"]) or not isinstance(x.get("parts"), list) or not 0 < len(x["parts"]) <= APPS["parts_max"]: return "shape"
    words, ids, pays, secret = [x["title"]], set(), 0, [*WORDS.get(lang, WORDS.get(lang.split("-")[0], [])), *WORDS["en"]]
    for p in x["parts"]:
        if not isinstance(p, dict) or p.get("kind") not in APPS["parts"]: return "part"
        k = p["kind"]
        if k in ("text", "done"):
            if not _text(p.get("text"), APPS["text_max"]): return "part"
            words.append(p["text"]); continue
        if not _text(p.get("label"), APPS["label_max"]) or not isinstance(p.get("id"), str) or not re.fullmatch(r"[a-z][a-z0-9_]{0,19}", p["id"]) or p["id"] in ids: return "part"
        ids.add(p["id"]); words.append(p["label"])
        if k == "choice":
            o = p.get("options")
            if not isinstance(o, list) or not 2 <= len(o) <= APPS["choices_max"] or not all(_text(y, APPS["label_max"]) for y in o) or len(set(o)) != len(o): return "part"
            words += o
        if k == "share" and p.get("what") not in APPS["share"]: return "part"
        if k == "pay":
            pays += 1
            if pays > 1 or not whole(p.get("price"), 1) or not isinstance(p.get("currency"), str) or not re.fullmatch(r"[A-Z]{3}", p["currency"]): return "part"
    if any(_LINK.search(w) for w in words): return "link"
    if any(mask(w)["found"] or any(has_word(w, c) for c in secret) for w in words): return "secret"
    return "name" if skeleton("lynkomni") in skeleton(x["title"]) else None
