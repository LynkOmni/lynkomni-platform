"""A business's own help desk (SUPPORT, owner locked 2026-12-25; claude/lynkomni-support-chat-plans.md): the same engine as ts/src/ownhelp.ts,
proven by contract/vectors/own-help.v1.json (tools/own_help_vectors.py). The rules live only in catalog/support-plans.v1.json, who gets a
ticket and the order of the line only in core/support_route.py, open hours only in core/bizcal.py. Records keep the same field names as the
app's, so a desk saved here opens there. Every step takes the time it happens at, in whole minutes since 1970, and nothing is ever raised:
a step that may not happen answers ok False and says why."""
import copy
import datetime as dt
import ipaddress
import re
import unicodedata

from core import bizcal, mail_in, support_route
from core.support_plan import PLANS, at_least, has, limit

R = PLANS["desk"]
OPEN = ("waiting", "with_helper", "for_customer")
SEEN = ("safe", "warned")                         # a file the other side may see and open


LINK = re.compile(r"https://[^\s<>\"'\\/]+\.[^\s<>\"'\\]+")


def plain(s):
    """Lower case, no marks, words apart by one space, with a space at both ends."""
    s = "".join(c for c in unicodedata.normalize("NFKD", s) if not unicodedata.category(c).startswith("M")).lower()
    return f" {' '.join(''.join(c if unicodedata.category(c)[0] in 'LN' else ' ' for c in s).split())} "


def spoken(text, words):
    x = plain(text)
    return sum(1 for w in words if w.strip() and plain(w) in x)


def way(tier, how, signed=()):
    """May this plan use this way in? A way that needs a partner also needs one signed."""
    if not at_least(tier, R["ways"][how]):
        return "plan"
    return "partner" if how in R["ways_from_a_partner"] and how not in signed else None


def no_signs(text):
    """Words without the signs for bold, headings and links, for an email in plain words and a phone with buttons only."""
    return re.sub(r"\[([^\]\n]+)\]\((https?://[^\s)]+)\)", lambda m: m[1] if m[1] in m[2] and "." in m[1] and " " not in m[1] else f"{m[1]}: {m[2]}", re.sub(r"^#{1,3} +", "", re.sub(r"\*\*([^*\n]+)\*\*", r"\1", text), flags=re.M))
def real_day(x):
    try:
        return re.fullmatch(r"\d{4}-\d\d-\d\d", x) is not None and dt.date.fromisoformat(x) is not None
    except ValueError:
        return False


def opens(cal):
    """Hours that open at least once a week; a team with no hours could promise nothing."""
    whole = lambda v: isinstance(v, int) and not isinstance(v, bool)
    d = cal["days"]
    return bool(d) and all(whole(x) and 1 <= x <= 7 for x in d) and len(set(d)) == len(d) and whole(cal["open"]) and whole(cal["close"]) and 0 <= cal["open"] < cal["close"] <= 1440 and all(real_day(x) for x in cal["holidays"])


def no(why, **more):
    return {"ok": False, "why": why, **more}


def yes(id_=None, **more):
    return {"ok": True, **({"id": id_} if id_ is not None else {}), **more}


HIDE = re.compile(r"((?<!\d)(?:19|20)[0-9]{2}-[0-9]{2}-[0-9]{2}(?!\d))|\d(?:[ ().\u00a0-]?\d){7,}")
def hide(text):
    """Long numbers (accounts, phones, papers) hidden; a date stays."""
    return HIDE.sub(lambda m: m[0] if m[1] else "••••", text)


def mark(text):
    """A short mark of a text, so the same one sent twice joins once; the words themselves are never in it."""
    b, h = text.encode("utf-16-le", "surrogatepass"), 0x811C9DC5
    for i in range(0, len(b), 2): h = ((h ^ (b[i] | b[i + 1] << 8)) * 0x01000193) & 0xFFFFFFFF
    return f"{h:08x}"


def strict_rules(x=None):
    """The stricter rules, all off unless said."""
    x = x or {}; return {**{k: bool(x.get(k)) for k in R["strict"]["switches"]}, "keep_days": x.get("keep_days") or 0}


words_of = lambda ws: [w.strip() for w in ws if w.strip()]
any_word = lambda r: any(v.strip() for v in r.values())
every_word = lambda r: all(v.strip() for v in r.values())


def net_of(x):
    """A network as the business writes it, "203.0.113.0/24" or one address; None when it is not one."""
    if not re.fullmatch(r"([0-9]{1,3}(\.[0-9]{1,3}){3}|[0-9a-f:]{2,39})(/[0-9]{1,3})?", x): return None
    try: return ipaddress.ip_network(x, strict=False)
    except ValueError: return None
def in_net(address, x):
    try: a = ipaddress.ip_address(address)
    except ValueError: return False
    n = net_of(x); return bool(n) and a.version == n.version and a in n


def fits(f, v):
    """Is this an answer to that field? A real day, a whole number or one with a point, one of its choices, yes or no."""
    k = f["kind"]; return k == "text" or (bool(re.fullmatch(r"-?[0-9]{1,15}(\.[0-9]{1,6})?", v)) if k == "number" else real_day(v) if k == "day" else v in f["choices"] if k == "choice" else v in ("yes", "no"))


def answer_for(text, lang, country):
    """One customer's own words out of an answer to many: their language and country ("fr@CM"), then their language."""
    base = lang.split("-")[0]
    return next((text[k].strip() for k in (f"{base}@{country}", lang, base) if text.get(k, "").strip()), "")


def shown(rows, said):
    """The questions that are asked now: those without a condition, and those whose earlier question was asked and answered so."""
    out = []
    for f in rows:
        a = f.get("after")
        if not a or (any(x["id"] == a["id"] for x in out) and said.get(a["id"]) == a["is"]): out.append(f)
    return out


BASICS = {"open_days": 14, "signed_in": False, "words": [], "nets": [], "undo": 0, "files": "all", "thanks": []}


class OwnHelp:
    LISTS = ("hours", "teams", "people", "kinds", "ready", "articles", "rules", "guides", "tickets", "log", "told", "reports", "hushed", "roles", "waits", "times", "views", "partners", "labels", "fields", "sections", "breaks", "whys", "marks", "starts", "known", "sorts", "things", "blocks", "links", "pages", "binned", "quicks")

    def __init__(s, tier, owner, first, clean=lambda x: x, new_ref=None):
        """clean hides card numbers and codes before a text is kept; new_ref gives a ticket's public number (LOCASE-)."""
        s.tier, s.mask, s.new_ref, s.n, s.signin, s.strict, s.practice, s.before = tier, clean, new_ref or (lambda: ""), 0, None, strict_rules(), None, None
        for k in s.LISTS: setattr(s, k, [])
        s.left, s.seen, s.idle, s.basics = {}, set(), 0, copy.deepcopy(BASICS)
        f = R["first"]
        s.hours.append({"id": "h1", "name": first["hours"], "cal": {"id": "h1", "offset": first["offset"], "days": list(f["days"]), "open": f["open"], "close": f["close"], "holidays": []}})
        s.teams.append({"id": "t1", "name": first["team"], "hours": "h1", "answer": f["answer_minutes"], "solve": f["solve_minutes"]})
        s.people.append({**owner, "role": "owner", "teams": ["t1"], "online": True, "last": 0})

    # ---- kept and opened again
    def state(s): return copy.deepcopy({"tier": s.tier, "n": s.n, "left": s.left, "seen": sorted(s.seen), "idle": s.idle, "basics": s.basics, "signin": s.signin, "strict": s.strict, "practice": s.practice, "before": s.before, **{k: getattr(s, k) for k in s.LISTS}})

    def set_up(s):
        """Everything but the tickets, which are kept one by one."""
        return {"tier": s.tier, "n": s.n, "left": s.left, "idle": s.idle, "basics": s.basics, "signin": s.signin, "strict": s.strict, "practice": s.practice, "before": s.before, **{k: getattr(s, k) for k in s.LISTS if k != "tickets"}}

    @classmethod
    def opened(cls, x, clean=lambda t: t, new_ref=None):
        s = cls.__new__(cls); s.mask, s.new_ref = clean, new_ref or (lambda: ""); x = copy.deepcopy(x)
        s.tier, s.n, s.left, s.seen = x["tier"], x["n"], x["left"], set(x["seen"]); s.idle = x.get("idle", 0); s.basics = {**copy.deepcopy(BASICS), **x.get("basics", {})}; s.signin, s.strict = x.get("signin"), x.get("strict") or strict_rules(); s.practice, s.before = x.get("practice"), x.get("before")
        for k in s.LISTS: setattr(s, k, x.get(k, []))
        return s

    # ---- who may do what, and what the plan holds
    @staticmethod
    def _in(rows, id_): return next((x for x in rows if x["id"] == id_), None)
    def person(s, id_): return s._in(s.people, id_)
    def clean(s, text): x = s.mask(text); return hide(x) if s.strict["hide_numbers"] else x
    def may(s, id_, right): return right in s.rights_of(id_)
    def rights_of(s, id_):
        """Their own role's rights, or the standard role's; nothing while the company has stopped them."""
        p = s.person(id_)
        return [] if not p or p.get("off") else (s._in(s.roles, p["own"]) or {"rights": []})["rights"] if p.get("own") else R["roles"][p["role"]]
    def _is_role(s, role): return role in R["roles"] or s._in(s.roles, role) is not None
    def _full(s, what, have): m = limit(s.tier, what); return no("limit", limit=m) if m is not None and have >= m else None
    def _did(s, by, what, id_, at): s.log.append({"at": at, "by": by, "what": what, "id": id_})
    def _id(s, p): s.n += 1; return f"{p}{s.n + 1}"
    def _drop(s, rows, x, by, what, at): rows.remove(x); s._did(by, what, x["id"], at); return yes(x["id"])
    def _put(s, rows, p, x, by, what, at): id_ = s._id(p); rows.append({"id": id_, **x}); s._did(by, what, id_, at); return yes(id_)
    def actions(s, by):
        if not s.may(by, "reports") or not has(s.tier, "action_log"): return None
        apart = {t["id"] for t in s.tickets if by in t.get("notFor", ())}; return [x for x in s.log if x["id"] not in apart]

    # ---- setting up
    def add_hours(s, by, name, cal, at):
        if not s.may(by, "set_up"): return no("rights")
        if not name.strip(): return no("empty")
        if not opens(cal): return no("hours")
        f = s._full("calendars", len(s.hours))
        if f: return f
        id_ = s._id("h"); s.hours.append({"id": id_, "name": name.strip(), "cal": {**cal, "id": id_}}); s._did(by, "hours_added", id_, at); return yes(id_)

    def set_hours(s, by, id_, cal, at, name=""):
        """New hours never move a promise already given later."""
        h = s._in(s.hours, id_)
        if not h: return no("not_found")
        if not s.may(by, "set_up"): return no("rights")
        if not opens(cal): return no("hours")
        h["cal"] = {**cal, "id": id_}
        if name.strip(): h["name"] = name.strip()
        s._did(by, "hours_changed", id_, at); return yes(id_)

    def add_team(s, by, x, at):
        if not s.may(by, "set_up"): return no("rights")
        if not x["name"].strip(): return no("empty")
        if any(plain(t["name"]) == plain(x["name"]) for t in s.teams): return no("same")
        f = s._full("teams", len(s.teams))
        if f: return f
        hours = x.get("hours") or s.hours[0]["id"]
        if not s._in(s.hours, hours): return no("not_found")
        one = s.teams[0]; r = s._put(s.teams, "t", {"name": x["name"].strip(), "hours": hours, "answer": one["answer"], "solve": one["solve"]}, by, "team_added", at)
        if x.get("answer") is None and x.get("solve") is None: return r
        return s.set_times(by, r["id"], one["answer"] if x.get("answer") is None else x["answer"], one["solve"] if x.get("solve") is None else x["solve"], at)

    def remove_hours(s, by, id_, at):
        if not s.may(by, "set_up"): return no("rights")
        h = s._in(s.hours, id_)
        if not h: return no("not_found")
        t = next((x for x in s.teams + s.times if x.get("hours") == id_), None)
        return no("in_use", by=t["name"]) if t else s._drop(s.hours, h, by, "hours_removed", at)

    def set_team(s, by, id_, x, at):
        if not s.may(by, "set_up"): return no("rights")
        t = s._in(s.teams, id_)
        if not t or not s._in(s.hours, x["hours"]): return no("not_found")
        if not x["name"].strip(): return no("empty")
        if any(y is not t and plain(y["name"]) == plain(x["name"]) for y in s.teams): return no("same")
        t["name"], t["hours"] = x["name"].strip(), x["hours"]; s._did(by, "team_changed", id_, at); return yes(id_)

    def remove_team(s, by, id_, at):
        if not s.may(by, "set_up"): return no("rights")
        t = s._in(s.teams, id_)
        if not t: return no("not_found")
        used = next((k["name"] for k in s.kinds if k["team"] == id_), None)
        if used is None: used = next((p["name"] for p in s.people if p["teams"] == [id_]), None)
        if used is None: used = next((x["ref"] for x in s.tickets if s._is_open(x) and (x["team"] == id_ or any(a["team"] == id_ and not a["answer"] for a in x["asks"]))), None)
        if used is not None: return no("in_use", by=used)
        if s._in_quick("pass", id_): return s._in_quick("pass", id_)
        if any((r["value"] if r["then"] == "team" else s._ask_of(r["value"])[0] if r["then"] == "ask_team" else "") == id_ for r in s.rules): return no("in_use")
        for p in s.people: p["teams"] = [x for x in p["teams"] if x != id_]
        return s._drop(s.teams, t, by, "team_removed", at)

    def set_times(s, by, team, answer, solve, at):
        """The answer time and the solving time in open minutes. One pair for everyone on Free; each team its own from Plus."""
        t = s._in(s.teams, team); whole = lambda v: isinstance(v, int) and not isinstance(v, bool)
        if not t: return no("not_found")
        if not s.may(by, "set_up"): return no("rights")
        if not whole(answer) or not whole(solve) or answer < 1 or solve < answer: return no("hours")
        for x in [t] if has(s.tier, "answer_times_by_team") else s.teams: x["answer"], x["solve"] = answer, solve
        s._did(by, "times_changed", team, at); return yes(team)
    def set_time(s, by, id_, x, at):
        """Answer times of their own for one customer or one country; days from and to and own opening hours make it a contract."""
        if not s.may(by, "set_up"): return no("rights")
        old = s._in(s.times, id_) if id_ else None; whole = lambda v: isinstance(v, int) and not isinstance(v, bool); who = x["who"].strip(); bond = {k: x.get(k) or "" for k in ("from", "to", "hours")}; most = x.get("most") or 0
        if id_ and not old: return no("not_found")
        if not has(s.tier, "answer_times_by_customer") or ((any(bond.values()) or most) and not has(s.tier, "customer_contracts")): return no("plan")
        if not who or not x["name"].strip(): return no("empty")
        if x["what"] not in ("customer", "country") or (x["what"] == "country" and (not re.fullmatch("[A-Z]{2}", who) or any(bond.values()) or most)) or (bond["hours"] and not s._in(s.hours, bond["hours"])): return no("not_found")
        if not whole(x["answer"]) or not whole(x["solve"]) or x["answer"] < 1 or x["solve"] < x["answer"]: return no("hours")
        if not whole(most) or not 0 <= most <= R["times"]["most_max"]: return no("limit", limit=R["times"]["most_max"])
        if any(bond[k] and not real_day(bond[k]) for k in ("from", "to")) or (bond["from"] and bond["to"] and bond["to"] < bond["from"]): return no("date")
        if any(y is not old and (y["what"], y["who"]) == (x["what"], who) for y in s.times): return no("same")
        if not old and len(s.times) >= R["times"]["max"]: return no("limit", limit=R["times"]["max"])
        row = {"what": x["what"], "who": who, "name": x["name"].strip(), "answer": x["answer"], "solve": x["solve"], **bond, **({"most": most} if most else {})}
        if not old: return s._put(s.times, "m", row, by, "time_added", at)
        old.pop("most", None); old.update(row); s._did(by, "time_changed", id_, at); return yes(id_)
    def remove_time(s, by, id_, at): return s._remove(s.times, by, id_, "time_removed", at)
    def used_of(s, y, at):
        """How many tickets of a contract were asked before this moment, within its days; one put together with another counts once."""
        day = lambda m: (dt.date(1970, 1, 1) + dt.timedelta(days=s._local(m) // 1440)).isoformat()
        return sum(t["customer"] == y["who"] and t["asked"] < at and not t.get("merged") and y["from"] <= day(t["asked"]) and (not y["to"] or day(t["asked"]) <= y["to"]) for t in s.tickets)
    def _own_time(s, customer, country, at):
        """The customer's own time, else their country's, while the plan has them; a contract counts only on its days."""
        if not has(s.tier, "answer_times_by_customer"): return None
        day = (dt.date(1970, 1, 1) + dt.timedelta(days=s._local(at) // 1440)).isoformat(); fits = lambda y: not (y["from"] or y["to"] or y["hours"] or y.get("most")) or (has(s.tier, "customer_contracts") and y["from"] <= day and (not y["to"] or day <= y["to"]) and (not y.get("most") or s.used_of(y, at) < y["most"]))
        return next((y for what, who in (("customer", customer), ("country", country)) for y in s.times if who and y["what"] == what and y["who"] == who and fits(y)), None)
    def _terms(s, team, customer, country, at):
        """The times and the opening hours that count for a ticket of this team, asked then."""
        m = s._team(team); y = s._own_time(customer, country, at); h = s._in(s.hours, y["hours"]) if y and y["hours"] else None; return y or m, h["cal"] if h else s._cal(m["id"])
    def _of(s, t): return s._terms(t["team"], t["customer"], t.get("country", ""), t["asked"])

    def add_person(s, by, x, at, yes_to_pay=False):
        """Helpers above those in the plan are for the owner to add, at the price of one more; Free has no more."""
        if not s.may(by, "people"): return no("rights")
        if not x["name"].strip() or not x["teams"]: return no("empty")
        if s.person(x["id"]): return no("same")
        if any(not s._in(s.teams, t) for t in x["teams"]) or not s._is_role(x["role"]): return no("not_found")
        f = s._full("helpers", len(s.people))
        if f and (s.tier == "free" or not yes_to_pay): return f
        own = s._in(s.roles, x["role"]) is not None
        s.people.append({**x, **({"role": "helper", "own": x["role"]} if own else {}), "online": False, "last": at}); s._did(by, "person_added", x["id"], at); return yes(x["id"])

    def set_person(s, by, id_, x, at):
        """Open tickets of a team they leave go back to their old place in the line."""
        if not s.may(by, "people"): return no("rights")
        p = s.person(id_)
        if not p or any(not s._in(s.teams, t) for t in x["teams"]): return no("not_found")
        if not x["name"].strip() or not x["teams"]: return no("empty")
        p["name"], p["teams"], p["langs"] = x["name"].strip(), list(x["teams"]), list(x["langs"])
        if x.get("brands"): p["brands"] = list(x["brands"])
        else: p.pop("brands", None)
        for t in s.tickets:
            if t["helper"] == id_ and s._is_open(t) and not t["kept"] and (t["team"] not in p["teams"] or (p.get("brands") and t["brand"] not in p["brands"])): s._free(t, at, "helper_left")
        s._did(by, "person_changed", id_, at); return yes(id_)

    def set_role(s, by, id_, role, at):
        p = s.person(id_)
        if not p: return no("not_found")
        if not s.may(by, "people") or by == id_: return no("rights")
        if not s._is_role(role): return no("not_found")
        if s._in(s.roles, role): p["role"], p["own"] = "helper", role
        else: p["role"] = role; p.pop("own", None)
        if not s.may(id_, "answer"): s._stop(p, at)
        s._did(by, "role_changed", id_, at); return yes(id_)

    def remove_person(s, by, id_, at):
        """Whoever leaves gives back their open tickets, at their old place in the line. The last owner cannot leave."""
        p = s.person(id_)
        if not p: return no("not_found")
        if not s.may(by, "people"): return no("rights")
        if p["role"] == "owner" and sum(x["role"] == "owner" for x in s.people) == 1: return no("last_owner")
        s._goes(p, by, at); return yes(id_)
    def _goes(s, p, by, at):
        for r in s.rules:
            if r["then"] == "helper" and r["value"] == p["id"]: r["on"] = False
        s._stop(p, at); s.views[:] = [v for v in s.views if v["team"] or v["by"] != p["id"]]; s.ready[:] = [a for a in s.ready if a.get("own") != p["id"]]; s._unfollow(p["id"]); s.left[p["id"]] = p["name"]; s._drop(s.people, p, by, "person_removed", at)
    def _stop(s, p, at):
        """Their open tickets go back to the line and nothing new reaches them."""
        p["online"] = False
        for t in s.tickets:
            if t["helper"] == p["id"] and s._is_open(t): s._free(t, at, "helper_left")
            for a in t["asks"]:
                if a.get("person") == p["id"] and not a["answer"]: a["team"] = t["team"]; del a["person"]          # what they were asked goes to the ticket's team

    def set_online(s, id_, on, at):
        p = s.person(id_)
        if not p: return no("not_found")
        if on and not s.may(id_, "answer"): return no("rights")
        p["online"] = on; p.pop("lost", None)
        p.pop("break", None)
        if on: p["last"] = at; p.pop("out", None)
        return yes(id_)
    def take_break(s, id_, name, at):
        """Away for a short time, under a name of the business; coming back ends it."""
        p = s.person(id_)
        if not p or not s._in(s.breaks, name): return no("not_found")
        r = s.set_online(id_, False, at); p["break"] = name; return r
    def set_idle(s, by, minutes, at):
        """After so many minutes without a touch a helper goes off shift by themself; 0: never."""
        if not s.may(by, "set_up"): return no("rights")
        if minutes not in R["idle"]["minutes"] or isinstance(minutes, bool): return no("time")
        s.idle = minutes; s._did(by, "idle_changed", "", at); return yes()
    def gone_quiet(s, id_, at):
        """Their own device saw no touch for the business's time. Nothing of it is kept."""
        p = s.person(id_)
        if not p: return no("not_found")
        return s.set_online(id_, False, at) if s.idle and p["online"] else no("step")
    def set_start(s, by, id_, x, at):
        """A ready form for a ticket a helper writes down for somebody."""
        if s.may(by, "set_up") and x["kind"] and not s._in(s.kinds, x["kind"]): return no("not_found")
        return s._named(s.starts, "o", by, id_, " ".join(x["name"].split()), R["starts"]["max"], "start", at, {"text": x["text"].strip()[:R["starts"]["text_max"]], "kind": x["kind"], "urgent": bool(x["urgent"])})
    def remove_start(s, by, id_, at): return s._remove(s.starts, by, id_, "start_removed", at)
    def set_break(s, by, id_, name, at): return s._named(s.breaks, "z", by, id_, " ".join(name.split()), R["breaks"]["max"], "break", at)
    def remove_break(s, by, id_, at):
        for p in s.people if s.may(by, "set_up") else ():
            if p.get("break") == id_: del p["break"]
        return s._remove(s.breaks, by, id_, "break_removed", at)
    def set_why(s, by, id_, name, at): return s._named(s.whys, "w", by, id_, " ".join(name.split()), R["whys"]["max"], "why", at)
    def remove_why(s, by, id_, at): return s._remove(s.whys, by, id_, "why_removed", at)
    def set_mark(s, by, id_, name, at): return s._named(s.marks, "y", by, id_, " ".join(name.split()), R["marks"]["max"], "mark", at)
    def remove_mark(s, by, id_, at):
        if s.may(by, "set_up") and s._in_quick("mark", id_): return s._in_quick("mark", id_)
        for t in s.tickets if s.may(by, "set_up") else ():
            if t.get("mark") == id_: del t["mark"]
        return s._remove(s.marks, by, id_, "mark_removed", at)
    def dropped(s, id_, at):
        """Their connection is gone; for the length of the grace nothing moves, and nothing new reaches them."""
        p = s.person(id_)
        if not p: return no("not_found")
        if not p["online"] or "lost" in p: return no("step")
        p["lost"] = at; return yes(id_)
    def back(s, id_):
        """Back inside the grace: every ticket is still theirs."""
        p = s.person(id_)
        if not p: return no("not_found")
        if "lost" not in p: return no("step")
        del p["lost"]; return yes(id_)
    def away(s, by, id_, at):
        """Somebody falls ill: a lead, or they themself, hands on what waits for an answer."""
        p = s.person(id_)
        if not p: return no("not_found")
        if by != id_ and not s.may(by, "review"): return no("rights")
        s._hand_on(p, at, "helper_away"); s._did(by, "helper_away", id_, at); return yes(id_)
    def _hand_on(s, p, at, why):
        p["online"], p["out"] = False, True; p.pop("lost", None)
        for t in s.tickets:
            if t["helper"] == p["id"] and t["step"] == "with_helper": s._free(t, at, why)
    def give_word(s, by, id_, until, at):
        """A helper's own promise: "I will answer you by 15:00". One at a time; the next answer keeps it."""
        t = s.sees(by, id_)
        if not t: return no("not_found")
        if t["helper"] != by: return no("not_yours")
        if t["step"] != "with_helper" or t.get("word"): return no("step")
        if not isinstance(until, int) or isinstance(until, bool) or not 0 < until - at <= R["away"]["word_days"] * 1440: return no("time")
        t["word"] = {"by": by, "until": until}; t["steps"].append({"at": at, "by": by, "what": "word"}); return yes(id_)
    def keep_from(s, by, id_, who, at):
        """A lead keeps a ticket from the people it is about, never from an owner; if one of them has it, it goes to somebody else."""
        t = s.sees(by, id_)
        if not t: return no("not_found")
        if not s.may(by, "review") or by in who or any((s.person(x) or {}).get("role") == "owner" for x in who): return no("rights")
        if any(not s.person(x) for x in who): return no("not_found")
        if who: t["notFor"] = list(who)
        else: t.pop("notFor", None)
        if t["helper"] in who and s._is_open(t): s._free(t, at, "kept_apart")
        for a in t["asks"]:
            if a.get("person") in who and not a["answer"]: a["team"] = t["team"]; del a["person"]
        s._did(by, "kept_from", id_, at); return yes(id_)

    def _kind_bad(s, x, me=None):
        if not x["name"].strip(): return no("empty")
        if not s._in(s.teams, x["team"]): return no("not_found")
        return no("same") if any(k is not me and plain(k["name"]) == plain(x["name"]) for k in s.kinds) else None

    @staticmethod
    def _plan_of(x):
        P = R["kind_plan"]; rows = [" ".join(y.split())[:P["text_max"]] for y in x.get("plan") or () if y.strip()][:P["max"]]; return {"plan": rows} if rows else {}
    def plan(s, t):
        """The steps for the helper on this ticket: the ones it began with, or those of its kind."""
        return t.get("plan") or [{"text": x, "done": False} for x in (s._in(s.kinds, t["kind"]) or {}).get("plan", ())]
    def step_done(s, by, id_, n, at):
        """One step done, or not after all; only that is kept."""
        t, bad = s._hand(by, id_)
        if bad: return bad
        rows = copy.deepcopy(s.plan(t))
        if not isinstance(n, int) or isinstance(n, bool) or not 0 <= n < len(rows): return no("not_found")
        rows[n]["done"] = not rows[n]["done"]; t["plan"] = rows; return yes(id_)

    def add_kind(s, by, x, at):
        if not s.may(by, "set_up"): return no("rights")
        return s._kind_bad(x) or s._put(s.kinds, "k", {"name": x["name"].strip(), "team": x["team"], "words": words_of(x["words"]), **s._plan_of(x)}, by, "kind_added", at)

    def set_kind(s, by, id_, x, at):
        if not s.may(by, "set_up"): return no("rights")
        k = s._in(s.kinds, id_)
        if not k or not s._in(s.teams, x["team"]): return no("not_found")
        bad = s._kind_bad(x, k)
        if bad: return bad
        k.update(name=x["name"].strip(), team=x["team"], words=words_of(x["words"])); k.pop("plan", None); k.update(s._plan_of(x)); s._did(by, "kind_changed", id_, at); return yes(id_)

    def remove_kind(s, by, id_, at):
        """Tickets of a removed kind stay with their team and helper."""
        if not s.may(by, "set_up"): return no("rights")
        k = s._in(s.kinds, id_)
        if not k: return no("not_found")
        g = next((x for x in s.guides if x["kind"] == id_), None)
        if g: return no("in_use", by=g["name"])
        if s._in_quick("kind", id_): return s._in_quick("kind", id_)
        for p in s.people:
            if "knows" in p:
                p["knows"] = [x for x in p["knows"] if x != id_]
                if not p["knows"]: del p["knows"]
        for t in s.tickets:
            if t["kind"] == id_: t["kind"] = ""
        for x in [*s.fields, *s.ready]:
            if id_ in x.get("kinds", ()):
                x["kinds"].remove(id_)
                if not x["kinds"]: del x["kinds"]
        for x in s.starts:
            if x["kind"] == id_: x["kind"] = ""
        return s._drop(s.kinds, k, by, "kind_removed", at)

    def add_ready(s, by, x, at):
        """From Max a new ready answer waits for the yes of someone who did not write it."""
        own = bool(x.get("own")); mine = sum(a.get("own") == by for a in s.ready)
        if not s.may(by, "answer" if own else "set_up"): return no("rights")
        if not x["title"].strip() or not any_word(x["text"]): return no("empty")
        f = (no("limit", limit=R["own_ready"]["max"]) if mine >= R["own_ready"]["max"] else None) if own else s._full("ready_answers", sum("own" not in a for a in s.ready))
        return f or s._put(s.ready, "a", {"title": x["title"].strip(), "text": dict(x["text"]), "approved": not has(s.tier, "answer_approval"), "by": by, "used": 0, **({"own": by} if own else {})}, by, "ready_added", at)

    def set_ready(s, by, id_, x, at):
        """Changed words wait for a yes again on the plan that asks for one; the other languages stay as they were."""
        a = s._in(s.ready, id_); bad = s._ready_bad(by, a)
        if bad: return bad
        if not x["title"].strip() or not every_word(x["text"]): return no("empty")
        a.update(title=x["title"].strip(), text={**a["text"], **x["text"]}, by=by, approved=not has(s.tier, "answer_approval")); s._did(by, "ready_changed", id_, at); return yes(id_)

    def _ready_bad(s, by, a):
        """One's own is changed only by oneself; nobody else learns that it is there."""
        if a and a.get("own") == by: return None
        return no("rights") if not s.may(by, "set_up") else no("not_found") if not a or "own" in a else None
    def ready_of(s, by):
        """The desk's and one's own; one of a colleague only while it waits for the yes of somebody who may give it."""
        return [a for a in s.ready if a.get("own", by) == by or (not a["approved"] and s.may(by, "review"))]
    def _in_quick(s, then, id_): q = next((q for q in s.quicks if any(d["then"] == then and d["value"] == id_ for d in q["does"])), None); return no("in_use", by=q["name"]) if q else None
    def remove_ready(s, by, id_, at):
        a = s._in(s.ready, id_); bad = s._ready_bad(by, a)
        if bad: return bad
        return no("in_use") if any(r["then"] == "ready_answer" and r["value"] == id_ for r in s.rules) else s._drop(s.ready, a, by, "ready_removed", at)

    def approve_ready(s, by, id_, at):
        a = s._in(s.ready, id_)
        if not a: return no("not_found")
        if not s.may(by, "review") or a["by"] == by: return no("rights")
        a["approved"] = True; s._did(by, "ready_approved", id_, at); return yes(id_)

    def ready_for(s, id_, ticket):
        """The words of a ready answer for this customer, in their language or the first one it has; nothing is sent by itself."""
        a, t = s._in(s.ready, id_), s.find(ticket)
        if not a or not t or not a["approved"]: return None
        return a["text"].get(t["lang"], next(iter(a["text"].values()), "")).replace("{name}", t["name"]).replace("{number}", t["ref"])

    def add_article(s, by, x, at):
        if not s.may(by, "set_up"): return no("rights")
        if not any_word(x["title"]) or not any_word(x["text"]): return no("empty")
        wait = has(s.tier, "answer_approval")
        return s._full("articles", len(s.articles)) or s._put(s.articles, "p", {"title": dict(x["title"]), "text": dict(x["text"]), "live": x["live"] and not wait, "by": by, "yes": 0, "no": 0, "at": at, **({"wait": True} if wait else {})}, by, "article_added", at)

    def set_article(s, by, id_, x, at):
        if not s.may(by, "set_up"): return no("rights")
        a = s._in(s.articles, id_)
        if not a: return no("not_found")
        if not every_word(x["title"]) or not every_word(x["text"]): return no("empty")
        now = a.get("next") or a; new = {"title": {**now["title"], **x["title"]}, "text": {**now["text"], **x["text"]}}
        if has(s.tier, "answer_approval") and a["live"]: a["next"] = {**new, "by": by}                        # customers read the old words until somebody else says yes
        else:
            s._keep_old(a, at); a.update(new, by=by); s._fresh(a, at)
            if has(s.tier, "answer_approval"): a["wait"] = True
        s._did(by, "article_changed", id_, at); return yes(id_)
    def _keep_old(s, a, at): a["was"] = [{"title": dict(a["title"]), "text": dict(a["text"]), "by": a["by"], "at": a.get("at", 0)}, *a.get("was", [])][:R["articles"]["old_max"]]; a["at"] = at
    def approve_article(s, by, id_, at):
        """Somebody who did not write it says yes: the new words take the place of the old ones, which are kept."""
        a = s._in(s.articles, id_)
        if not a or not (a.get("wait") or a.get("next")): return no("not_found")
        if not s.may(by, "review") or (a.get("next") or a)["by"] == by: return no("rights")
        if a.get("next"): new = a.pop("next"); s._keep_old(a, at); a.update(new); s._fresh(a, at)
        a.pop("wait", None); s._did(by, "article_approved", id_, at); return yes(id_)
    def put_back(s, by, id_, n, at):
        """An older text again, as a change like any other: the one it replaces is kept too."""
        a = s._in(s.articles, id_)
        if not a: return no("not_found")
        if not s.may(by, "set_up"): return no("rights")
        if not isinstance(n, int) or isinstance(n, bool) or not 0 <= n < len(a.get("was", [])): return no("not_found")
        old = a["was"][n]; a.pop("next", None); return s.set_article(by, id_, {"title": dict(old["title"]), "text": dict(old["text"])}, at)
    # ---- who reads an article, whether it is still right, and pieces of text used in many
    @staticmethod
    def may_open(a, who):
        """Opened by its own address: also an article only for people who have the link, which no list and no search shows."""
        return OwnHelp.may_read(a, who) or (a["live"] and a.get("for") == "link")
    @staticmethod
    def may_read(a, who): return a["live"] and (a.get("for", "") == "" or (a["for"] == "signed" and who != "") or who == "team")
    @staticmethod
    def _fresh(a, at):
        a.pop("flags", None)
        if "check" in a: a["right"] = at
        if a["yes"] + a["no"]: a["judged"] = [a["yes"], a["no"]]
    @staticmethod
    def poor(a):
        """Enough readers judged it since somebody last looked at it, and most said no."""
        y, n = a.get("judged", (0, 0)); return a["yes"] - y + a["no"] - n >= R["library"]["poor_from"] and a["no"] - n > a["yes"] - y
    def _art(s, by, id_, right="set_up"):
        a = s._in(s.articles, id_); return (None, no("not_found")) if not a else (None, no("rights")) if not s.may(by, right) else (a, None)
    def set_readers(s, by, id_, who, at):
        a, bad = s._art(by, id_)
        if bad: return bad
        if who not in R["library"]["for"]: return no("not_found")
        a.pop("for", None)
        if who: a["for"] = who
        s._did(by, "article_changed", id_, at); return yes(id_)
    def set_quiet(s, by, id_, quiet, at):
        """Kept away from search engines: people with the address still read it."""
        a, bad = s._art(by, id_)
        if bad: return bad
        a.pop("quiet", None)
        if quiet: a["quiet"] = True
        s._did(by, "article_changed", id_, at); return yes(id_)
    def near(s, id_, lang, who=""):
        """Other articles about the same thing, for below this one."""
        a = s._in(s.articles, id_)
        if not a or not s.may_open(a, who): return []
        own = lambda r: r.get(lang, next(iter(r.values()), "")); L = R["library"]; ws = list(dict.fromkeys(w for w in plain(own(a["title"])).split() if len(w) >= R["touches"]["word_least"]))
        hit = [(spoken(own(x["title"]), ws) * 3 + spoken(own(x["text"]), ws) + (1 if a.get("section") and x.get("section") == a["section"] else 0), x) for x in s.articles if x is not a and s.may_read(x, who)]
        return [x["id"] for n, x in sorted((y for y in hit if y[0] > 0), key=lambda y: (-y[0], -y[1]["yes"], y[1]["id"]))][:L["near_max"]]
    def set_check(s, by, id_, months, at):
        a, bad = s._art(by, id_)
        if bad: return bad
        if isinstance(months, bool) or months not in R["library"]["check_months"]: return no("time")
        for k in ("check", "right"): a.pop(k, None)
        if months: a["check"], a["right"] = months, at
        return yes(id_)
    def still_right(s, by, id_, at):
        a, bad = s._art(by, id_)
        if bad: return bad
        s._fresh(a, at); s._did(by, "article_right", id_, at); return yes(id_)
    def to_check(s, at):
        """Shown articles whose months have passed, or that a helper says are wrong; the longest waiting first."""
        due = lambda a: a["right"] + a["check"] * R["library"]["month_days"] * 1440 if "check" in a else None
        x = [(min(y for y in (a["flags"][0]["at"] if a.get("flags") else None, due(a), at if s.poor(a) else None) if y is not None), i, a["id"]) for i, a in enumerate(s.articles) if a["live"] and (a.get("flags") or s.poor(a) or ("check" in a and at >= due(a)))]
        return [i for _, _, i in sorted(x)]
    def flag(s, by, id_, text, at):
        L = R["library"]; a, bad = s._art(by, id_, "answer")
        if bad: return bad
        if not text.strip(): return no("empty")
        have = a.get("flags", [])
        if len(have) >= L["flags_max"]: return no("limit", limit=L["flags_max"])
        a["flags"] = [*have, {"by": by, "text": s.clean(text.strip()[:L["flag_max"]]), "at": at}]; return yes(id_)
    def set_block(s, by, id_, name, text, at):
        """A piece of text used in many articles as {{name}}. Another name changes it in every article."""
        old = s._in(s.blocks, id_) if id_ else None; was = old["name"] if old else ""; n = re.sub(r"[{}]", "", " ".join(name.split()))
        if s.may(by, "set_up") and (not text or not every_word(text)): return no("empty")
        r = s._named(s.blocks, "b", by, id_, n, R["library"]["blocks_max"], "block", at, {"text": {**(old["text"] if old else {}), **{k: v.strip() for k, v in text.items()}}})
        if r["ok"] and old and was != old["name"]:
            for a in s.articles:
                for y in (a, a.get("next"), *a.get("was", ())):
                    if y: y["text"] = {k: v.replace("{{" + was + "}}", "{{" + old["name"] + "}}") for k, v in y["text"].items()}
        return r
    def remove_block(s, by, id_, at):
        if not s.may(by, "set_up"): return no("rights")
        x = s._in(s.blocks, id_)
        if not x: return no("not_found")
        sign = "{{" + x["name"] + "}}"
        return no("in_use") if any(sign in v for a in s.articles for y in (a, a.get("next")) if y for v in y["text"].values()) else s._drop(s.blocks, x, by, "block_removed", at)
    def whole(s, text, lang):
        """An article's words with its pieces in their place, in the reader's language or the first one a piece has. A piece that is gone leaves nothing."""
        def piece(m):
            b = next((x for x in s.blocks if x["name"] == m[1]), None); return "" if not b else b["text"].get(lang) or b["text"].get(lang.split("-")[0]) or next(iter(b["text"].values()))
        return re.sub(r"\{\{([^{}]+)\}\}", piece, text)
    def add_article_file(s, by, id_, file, name, size, at):
        a, bad = s._art(by, id_); most = R["library"]["files_max"]
        if bad: return bad
        if not name.strip(): return no("empty")
        if len(a.get("files", [])) >= most: return no("limit", limit=most)
        a["files"] = [*a.get("files", []), {"id": file, "name": name.strip(), "size": size, "state": "checking"}]; return yes(id_)
    def article_file_checked(s, id_, file, state):
        """Written by the cloud alone, after the check."""
        a = s._in(s.articles, id_); f = s._in(a.get("files", []), file) if a else None
        if not f or f["state"] != "checking" or state not in ("safe", "warned", "held", "refused"): return no("not_found")
        f["state"] = state; return yes(id_)
    def drop_article_file(s, by, id_, file, at):
        a, bad = s._art(by, id_)
        if bad: return bad
        if not s._in(a.get("files", []), file): return no("not_found")
        a["files"] = [f for f in a["files"] if f["id"] != file]
        if not a["files"]: del a["files"]
        return yes(id_, files=[file])
    def plan_article(s, by, id_, day, at):
        """The day it shows by itself; 0 takes the plan away."""
        a = s._in(s.articles, id_)
        if not a: return no("not_found")
        if not s.may(by, "set_up"): return no("rights")
        if day == 0: a.pop("from", None); return yes(id_)
        if a["live"]: return no("step")
        if not isinstance(day, int) or isinstance(day, bool) or not at < day <= at + R["articles"]["plan_days"] * 1440: return no("time")
        a["from"] = day; s._did(by, "article_planned", id_, at); return yes(id_)
    def set_news(s, by, id_, on, at):
        """An article that is news stands at the top of the help page for some days, counted from when customers can read it."""
        a = s._in(s.articles, id_)
        if not a: return no("not_found")
        if not s.may(by, "set_up"): return no("rights")
        if on: a.setdefault("news", at)
        else: a.pop("news", None)
        return yes(id_)
    def news_now(s, at, who=""):
        x = [(a["news"], i, a["id"]) for i, a in enumerate(s.articles) if s.may_read(a, who) and "news" in a and at < a["news"] + R["articles"]["news_days"] * 1440]
        return [i for _, _, i in sorted(x, reverse=True)[:R["articles"]["news_max"]]]
    def file_article(s, by, id_, section, at):
        """Which section of the help page it stands in; "" for none."""
        a = s._in(s.articles, id_)
        if not a or (section and not s._in(s.sections, section)): return no("not_found")
        if not s.may(by, "set_up"): return no("rights")
        a.pop("section", None)
        if section: a["section"] = section
        return yes(id_)
    def add_picture(s, by, id_, picture, shows, at):
        """A picture inside an article; its words place it with [[number]]. shows: what it shows, for who cannot see it."""
        a = s._in(s.articles, id_)
        if not a: return no("not_found")
        if not s.may(by, "set_up"): return no("rights")
        if not every_word(shows) or not shows: return no("empty")
        have = a.get("pics", [])
        if len(have) >= R["articles"]["pictures_max"]: return no("limit", limit=R["articles"]["pictures_max"])
        n = a.get("pics_n", 0) + 1; a["pics_n"] = n; a["pics"] = [*have, {"n": n, "id": picture, "shows": dict(shows)}]; s._did(by, "article_changed", id_, at); return yes(id_, n=n)
    def drop_picture(s, by, id_, n, at):
        a = s._in(s.articles, id_)
        if not a or not any(x["n"] == n for x in a.get("pics", [])): return no("not_found")
        if not s.may(by, "set_up"): return no("rights")
        a["pics"] = [x for x in a["pics"] if x["n"] != n]; s._did(by, "article_changed", id_, at); return yes(id_)
    def set_section(s, by, id_, name, at): return s._named(s.sections, "c", by, id_, {k: v.strip() for k, v in name.items() if v.strip()}, R["articles"]["sections_max"], "section", at)
    def remove_section(s, by, id_, at):
        """Its articles stay on the page, outside every section."""
        if not s.may(by, "set_up"): return no("rights")
        x = s._in(s.sections, id_)
        if not x: return no("not_found")
        for a in s.articles:
            if a.get("section") == id_: del a["section"]
            s._also(a, [x for x in a.get("also", ()) if x != id_])
        for y in s.sections:
            if y.get("in") == id_:
                del y["in"]
                if x.get("in"): y["in"] = x["in"]
        return s._drop(s.sections, x, by, "section_removed", at)
    def _named(s, rows, p, by, id_, name, most, what, at, more=None):
        """A row that is only its name: added, or given another one."""
        if not s.may(by, "set_up"): return no("rights")
        x = s._in(rows, id_) if id_ else None; one = (lambda n: [plain(v) for v in n.values()]) if isinstance(name, dict) else (lambda n: [plain(n)])
        if id_ and not x: return no("not_found")
        if not name: return no("empty")
        if any(y is not x and set(one(y["name"])) & set(one(name)) for y in rows): return no("same")
        if not x: return no("limit", limit=most) if len(rows) >= most else s._put(rows, p, {"name": name, **(more or {})}, by, f"{what}_added", at)
        x.update({"name": {**x["name"], **name} if isinstance(name, dict) else name, **(more or {})}); s._did(by, f"{what}_changed", id_, at); return yes(id_)
    def article_from(s, by, ticket):
        """A solved ticket as the start of a help article: only the helper's words, without the customer's name and without long numbers. A person writes the rest."""
        t = s.sees(by, ticket)
        if not t or t["solved"] is None or not s.may(by, "set_up") or t["customer"].startswith("kept:"): return None
        words = "\n\n".join(m["text"] for m in t["messages"] if m["from"] == "helper" and m["text"]); words = hide(words)
        for n in sorted({t["name"], *t["name"].split()}, key=lambda x: (-len(x), x)):
            if len(n) > 1: words = words.replace(n, "…")
        return {"title": (s._in(s.kinds, t["kind"]) or {"name": ""})["name"], "text": words, "lang": t["lang"].split("-")[0]}
    def missing(s, by, at):
        """What customers ask about and no shown article speaks of, by kind of question, in the last days; only from a few tickets on, and never whose."""
        if not s.may(by, "reports"): return None
        A = R["articles"]; rows = {}
        for t in s.tickets:
            if not at - A["missing_days"] * 1440 < t["asked"] <= at or t["customer"].startswith("kept:") or t.get("merged"): continue
            r = rows.setdefault(s._first(t), {"of": 0, "none": 0}); r["of"] += 1; r["none"] += not s.search(t["text"], t["lang"].split("-")[0], "customer")
        return [{"kind": k, **v} for k, v in sorted(rows.items(), key=lambda x: (-x[1]["none"], x[0])) if v["none"] >= A["missing_from"]]

    def remove_article(s, by, id_, at): return s._remove(s.articles, by, id_, "article_removed", at)
    def remove_rule(s, by, id_, at): return s._remove(s.rules, by, id_, "rule_removed", at)
    def _remove(s, rows, by, id_, what, at):
        if not s.may(by, "set_up"): return no("rights")
        x = s._in(rows, id_); return s._drop(rows, x, by, what, at) if x else no("not_found")

    def show_article(s, by, id_, live, at):
        a = s._in(s.articles, id_)
        if not a: return no("not_found")
        if not s.may(by, "set_up"): return no("rights")
        if live and a.get("wait"): return no("not_approved")
        a.pop("from", None)
        if live and not a["live"] and "news" in a: a["news"] = at
        a["live"] = live; s._did(by, "article_shown" if live else "article_hidden", id_, at); return yes(id_)

    def _above(s, id_):
        """The sections a section stands in, the nearest first."""
        out = []; x = s._in(s.sections, id_)
        while x and x.get("in") and x["in"] not in out: out.append(x["in"]); x = s._in(s.sections, x["in"])
        return out
    def set_about(s, by, id_, about, in_, at):
        """A few words about a section, and the section it stands in; "" for the top."""
        A = R["articles"]; x = s._in(s.sections, id_); about = {k: v.strip() for k, v in about.items()}
        if not s.may(by, "set_up"): return no("rights")
        if not x or (in_ and not s._in(s.sections, in_)): return no("not_found")
        if any(len(v) > A["about_max"] for v in about.values()): return no("limit", limit=A["about_max"])
        below = max([s._above(y["id"]).index(id_) + 1 for y in s.sections if id_ in s._above(y["id"])], default=0)
        if in_ and (in_ == id_ or id_ in s._above(in_) or len(s._above(in_)) + 2 + below > A["levels"]): return no("step")
        x.pop("in", None); new = {k: v for k, v in {**x.pop("about", {}), **about}.items() if v}
        if new: x["about"] = new
        if in_: x["in"] = in_
        s._did(by, "section_changed", id_, at); return yes(id_)
    @staticmethod
    def old_path(x):
        """The part of an address after the site, without what follows ? or #; None when it is not one."""
        m = re.fullmatch(r"(?:https?://[^/\s]+)?(/[^\s?#]{1,300}?)/?(?:[?#]\S*)?", x.strip(), re.I); return m[1].lower() if m else None
    @staticmethod
    def _also(a, list_):
        a.pop("also", None)
        if list_: a["also"] = list_
    def set_also(s, by, id_, list_, at):
        """Other sections the article stands in too."""
        a, bad = s._art(by, id_)
        if bad: return bad
        new = [x for x in dict.fromkeys(list_) if x != a.get("section")]
        if any(not s._in(s.sections, x) for x in new): return no("not_found")
        if len(new) > R["articles"]["also_max"]: return no("limit", limit=R["articles"]["also_max"])
        s._also(a, new); s._did(by, "article_changed", id_, at); return yes(id_)
    def set_top(s, by, id_, on, at):
        """Stands first on the help page."""
        a, bad = s._art(by, id_)
        if bad: return bad
        if on and not a.get("top") and sum(bool(x.get("top")) for x in s.articles) >= R["articles"]["top_max"]: return no("limit", limit=R["articles"]["top_max"])
        a.pop("top", None)
        if on: a["top"] = True
        s._did(by, "article_changed", id_, at); return yes(id_)
    def set_olds(s, by, id_, list_, at):
        """Addresses this article had on another help desk, one for each line."""
        a, bad = s._art(by, id_)
        if bad: return bad
        want = [x for x in list_ if x.strip()]; new = [s.old_path(x) for x in want]
        if None in new: return no("link", by=want[new.index(None)].strip())
        new = list(dict.fromkeys(new))
        if len(new) > R["articles"]["olds_max"]: return no("limit", limit=R["articles"]["olds_max"])
        o = next((o for o in s.articles if o is not a and set(o.get("olds", ())) & set(new)), None)
        if o: return no("in_use", by=o["id"])
        a.pop("olds", None)
        if new: a["olds"] = new
        s._did(by, "article_changed", id_, at); return yes(id_)
    def moved_to(s, path, who=""):
        """The article an old address leads to, only one this reader may read."""
        p = s.old_path(path); return next((a["id"] for a in s.articles if p and p in a.get("olds", ()) and s.may_open(a, who)), None)
    def opened_article(s, id_, who=""):
        """Only a number: nobody's name and no moment is kept."""
        a = s._in(s.articles, id_)
        if a and s.may_open(a, who): a["opens"] = a.get("opens", 0) + 1
    def move_rule(s, by, id_, up, at):
        """Rules run in this order."""
        if not s.may(by, "set_up"): return no("rights")
        r = s._in(s.rules, id_)
        if not r: return no("not_found")
        i = s.rules.index(r); j = i - 1 if up else i + 1
        if not 0 <= j < len(s.rules): return no("step")
        s.rules[i], s.rules[j] = s.rules[j], r; s._did(by, "rule_moved", id_, at); return yes(id_)
    def helped(s, id_, good):
        a = s._in(s.articles, id_)
        if a and a["live"]: a["yes" if good else "no"] += 1

    def search(s, text, lang, who=""):
        """Articles on the business's help page that speak of the same thing, best first; only shown ones this reader may read, at most three. who: "", "customer" or "team"."""
        ws = list(dict.fromkeys(w for w in plain(text).split() if len(w) > 2)); own = lambda r: r.get(lang, next(iter(r.values()), ""))
        hit = [(spoken(own(a["title"]), ws) * 3 + spoken(own(a["text"]), ws), a) for a in s.articles if s.may_read(a, who)]
        return [a for n, a in sorted((x for x in hit if x[0] > 0), key=lambda x: (-x[0], -x[1]["yes"], x[1]["id"]))][:3]

    def _rule_only(s, x): return {k: v for k, v in (x.get("only") or {}).items() if k in R["rules"]["only"] and v not in ("", 0, None)}
    @staticmethod
    def _ask_of(value):
        """A question of a rule: the team, then the words."""
        team, _, text = value.partition("\n"); return team.strip(), text.strip()
    def _rule_bad(s, x):
        U, o, then, value, whole = R["rules"], s._rule_only(x), x["then"], x["value"], lambda n, top: isinstance(n, int) and not isinstance(n, bool) and 1 <= n <= top
        if len(words_of(x["words"])) > R["rules"]["words_max"]: return no("limit", limit=R["rules"]["words_max"])
        if (x["then"] == "team" and not s._in(s.teams, x["value"])) or (x["then"] == "ready_answer" and (s._in(s.ready, x["value"]) or {"own": ""}).get("own") is not None): return no("not_found")
        if (then == "helper" and not s.person(value)) or (then == "label" and not s._in(s.labels, value)) or (o.get("kind") and not s._in(s.kinds, o["kind"])) or (o.get("label") and not s._in(s.labels, o["label"])): return no("not_found")
        if then == "ask_team":
            team, ask = s._ask_of(value)
            if not has(s.tier, "side_tasks"): return no("plan")
            if not s._in(s.teams, team): return no("not_found")
            if not ask: return no("empty")
            if len(ask) > U["note_max"]: return no("limit", limit=U["note_max"])
        if then == "aside" and value.strip() not in [str(n) for n in U["aside_days"]]: return no("time")
        if then == "note" and not value.strip(): return no("empty")
        if then == "note" and len(value) > U["note_max"]: return no("limit", limit=U["note_max"])
        if o.get("time") not in (None, "open", "closed") or (x["when"] == "quiet") != ("hours" in o) or ("stars" in o and (x["when"] != "rated" or not whole(o["stars"], R["stars"][1]))): return no("step")
        if "hours" in o and not whole(o["hours"], U["quiet_hours_max"]): return no("limit", limit=U["quiet_hours_max"])
        return no("step") if (x["when"] != "opened" and then in ("team", "urgent", "helper")) or (x["when"] == "rated" and then == "ready_answer") or (then in ("solve", "aside") and x["when"] != "quiet") or (then == "ask_team" and x["when"] not in ("opened", "passed")) else None
    def _rule_fits(s, r, t, at):
        """Everything the rule asks for is true of this ticket now."""
        o = r.get("only") or {}
        if o.get("any"):
            x = [bool(spoken(t["text"], r["words"]))] if r["words"] else []
            x += [(t.get(k) or "") == o[k] for k in ("kind", "way", "country", "brand") if o.get(k)]
            if o.get("lang"): x.append(t["lang"].split("-")[0] == o["lang"].split("-")[0])
            if o.get("label"): x.append(o["label"] in t.get("labels", ()))
            if o.get("own_time"): x.append(bool(s._own_time(t["customer"], t.get("country", ""), at)))
            if o.get("time"): x.append((bizcal.minutes(s._terms(t["team"], t["customer"], t.get("country", ""), at)[1], at, at + 1) > 0) == (o["time"] == "open"))
            if x and not any(x): return False
            if o.get("stars") and (t["stars"] is None or t["stars"] > o["stars"]): return False
            return not o.get("hours") or (t["paused"] is not None and at - t["paused"] >= o["hours"] * 60 and r["id"] not in t.get("quiet", ()))
        if r["words"] and not spoken(t["text"], r["words"]): return False
        if any(o.get(k) and (t.get(k) or "") != o[k] for k in ("kind", "way", "country", "brand")): return False
        if o.get("lang") and t["lang"].split("-")[0] != o["lang"].split("-")[0]: return False
        if o.get("label") and o["label"] not in t.get("labels", ()): return False
        if o.get("own_time") and not s._own_time(t["customer"], t.get("country", ""), at): return False
        if o.get("time") and (bizcal.minutes(s._terms(t["team"], t["customer"], t.get("country", ""), at)[1], at, at + 1) > 0) != (o["time"] == "open"): return False
        if o.get("stars") and (t["stars"] is None or t["stars"] > o["stars"]): return False
        return not o.get("hours") or (t["paused"] is not None and at - t["paused"] >= o["hours"] * 60 and r["id"] not in t.get("quiet", ()))

    def add_rule(s, by, x, at):
        if not s.may(by, "set_up"): return no("rights")
        return s._rule_bad(x) or s._full("rules", len(s.rules) + len(s.guides)) or s._put(s.rules, "r", {"when": x["when"], "words": words_of(x["words"]), "then": x["then"], "value": x["value"].strip(), "on": True, "runs": 0, **({"only": s._rule_only(x)} if s._rule_only(x) else {})}, by, "rule_added", at)

    def set_rule(s, by, id_, x, at):
        if not s.may(by, "set_up"): return no("rights")
        r = s._in(s.rules, id_)
        if not r: return no("not_found")
        bad = s._rule_bad(x)
        if bad: return bad
        same = ("when", "words", "then", "value", "only"); old = {k: copy.deepcopy(r[k]) for k in same if k in r}
        r.update(when=x["when"], words=words_of(x["words"]), then=x["then"], value=x["value"].strip()); r.pop("only", None); o = s._rule_only(x); r.update({"only": o} if o else {})
        if old != {k: r[k] for k in same if k in r}: r["was"] = [{**old, "by": by, "at": at}, *r.get("was", [])][:R["rules"]["old_max"]]
        s._did(by, "rule_changed", id_, at); return yes(id_)

    def rule_back(s, by, id_, n, at):
        """An earlier version of a rule again, as a change like any other. by and at: who changed it, and when."""
        if not s.may(by, "set_up"): return no("rights")
        r = s._in(s.rules, id_)
        if not r or not isinstance(n, int) or isinstance(n, bool) or not 0 <= n < len(r.get("was", [])): return no("not_found")
        return s.set_rule(by, id_, {k: copy.deepcopy(v) for k, v in r["was"][n].items() if k not in ("by", "at")}, at)
    def switch_rule(s, by, id_, on, at):
        r = s._in(s.rules, id_)
        if not r: return no("not_found")
        if not s.may(by, "set_up"): return no("rights")
        r["on"] = on; s._did(by, "rule_on" if on else "rule_off", id_, at); return yes(id_)

    def try_rule(s, words, only=None):
        """Which past tickets a rule would have met; it writes and sends nothing."""
        r = {"id": "", "words": words, "only": {k: v for k, v in (only or {}).items() if k != "hours"}}; hit = [t for t in s.tickets if s._rule_fits(r, t, t["asked"])]
        return {"met": len(hit), "of": len(s.tickets), "refs": [t["ref"] for t in hit[-5:]]}

    def _run(s, t, when, at):
        for r in s.rules:
            if not r["on"] or r["when"] != when or not s._rule_fits(r, t, at) or (r["then"] == "solve" and not s._ends(t)) or (r["then"] == "ask_team" and (s._ask_of(r["value"])[0] == t["team"] or not has(s.tier, "side_tasks"))): continue
            r["runs"] += 1
            if when == "quiet": t.setdefault("quiet", []).append(r["id"])
            if r["then"] == "team":
                t["team"] = r["value"]
                if not any(k["id"] == t["kind"] and k["team"] == r["value"] for k in s.kinds): t["kind"] = ""
            elif r["then"] == "urgent": t["urgent"] = True
            elif r["then"] == "helper":
                p = s.person(r["value"])
                if t["step"] == "waiting" and p and p in s._who(t) and p["online"] and "lost" not in p: s._give(t, p["id"], at)
            elif r["then"] == "label":
                have = t.setdefault("labels", [])
                if r["value"] not in have and len(have) < R["labels"]["each_max"]: have.append(r["value"])
            elif r["then"] == "note": t["messages"].append({"from": "note", "who": "rule", "text": s.clean(r["value"]), "at": at, "origin": f"{r['id']}:{t['id']}:{when}:{at}"})
            elif r["then"] == "solve": t["steps"].append({"at": at, "by": "rule", "what": "rule_solve", "to": r["id"]}); s._end(t, "rule", at); return
            elif r["then"] == "aside": t["aside"] = at + int(r["value"]) * 1440
            elif r["then"] == "ask_team": team, text = s._ask_of(r["value"]); t["asks"].append({"id": s._id("s"), "team": team, "by": "rule", "text": s.clean(text), "answer": ""})
            elif r["then"] == "tell_lead": s.told.append({"id": t["id"], "why": when}); t["toldLead"] = True
            else:
                said = s.ready_for(r["value"], t["id"])
                if said:
                    t["messages"].append({"from": "assistant", "who": "rule", "text": said, "at": at, "origin": f"{r['id']}:{t['id']}:{when}" + (f":{at}" if when in ("written", "quiet", "passed") else "")}); s._in(s.ready, r["value"])["used"] += 1
            t["steps"].append({"at": at, "by": "rule", "what": f"rule_{r['then']}", "to": r["id"]})

    # ---- step-by-step help: t["guide"] = {"id", "name", "did", "of", "last", "why", "at"}; why "" while it goes on
    def _guide_bad(s, x):
        G = R["guides"]; words = words_of(x["words"])
        if not x["name"].strip() or not x["steps"] or any(not any_word(y["text"]) for y in x["steps"]): return no("empty")
        if len(x["steps"]) > G["steps_max"]: return no("limit", limit=G["steps_max"])
        z = len(x["steps"]); ahead = lambda to, i, most: to is None or (isinstance(to, int) and not isinstance(to, bool) and i < to <= most)
        if any(not ahead(y.get("no"), i, z - 1) or not ahead(y.get("next"), i, z) or (y.get("no") is not None and not y["ask"]) for i, y in enumerate(x["steps"])): return no("step")
        if x["kind"] and not s._in(s.kinds, x["kind"]): return no("not_found")
        if len(words) > G["words_max"]: return no("limit", limit=G["words_max"])
        return None if x["kind"] or words else no("empty")
    def set_guide(s, by, id_, x, at):
        """id_ "": a new one. A change ends the ones that are going on: their customers go to a person."""
        if not s.may(by, "set_up"): return no("rights")
        g = s._in(s.guides, id_)
        if id_ and not g: return no("not_found")
        bad = s._guide_bad(x) or (None if g else s._full("rules", len(s.rules) + len(s.guides)))
        if bad: return bad
        y = {"name": x["name"].strip(), "kind": x["kind"], "words": words_of(x["words"]), "steps": [{"text": dict(z["text"]), "ask": z["ask"], **({"no": z["no"]} if z.get("no") is not None else {}), **({"next": z["next"]} if z.get("next") not in (None, i + 1) else {})} for i, z in enumerate(x["steps"])], "stops": [0] * len(x["steps"])}
        if not g: return s._put(s.guides, "g", {"on": True, "runs": 0, "solved": 0, **y}, by, "guide_added", at)
        s._guide_ends(id_, at); g.update(y); s._did(by, "guide_changed", id_, at); return yes(id_)
    def switch_guide(s, by, id_, on, at):
        g = s._in(s.guides, id_)
        if not g: return no("not_found")
        if not s.may(by, "set_up"): return no("rights")
        g["on"] = on
        if not on: s._guide_ends(id_, at)
        s._did(by, "guide_on" if on else "guide_off", id_, at); return yes(id_)
    def remove_guide(s, by, id_, at):
        if not s.may(by, "set_up"): return no("rights")
        g = s._in(s.guides, id_)
        if not g: return no("not_found")
        s._guide_ends(id_, at); return s._drop(s.guides, g, by, "guide_removed", at)
    def _guide_ends(s, id_, at):
        for t in s.tickets:
            if s._guided(t) and t["guide"]["id"] == id_: s._guide_end(t, "changed", at)
    @staticmethod
    def _guided(t):
        """The assistant is helping step by step: the ticket is not in the line, and its promise still counts."""
        return t["step"] == "waiting" and "guide" in t and t["guide"]["why"] == ""
    @staticmethod
    def _guide_at(t): return t["guide"].get("on", len(t["guide"]["did"]))
    def _guide_step(s, t): x = (s._in(s.guides, t["guide"]["id"]) or {"steps": []})["steps"]; n = s._guide_at(t); return x[n] if n < len(x) else None
    @staticmethod
    def _guide_text(x, lang): return x["text"].get(lang, x["text"].get(lang.split("-")[0], "")).strip()
    def _guide_start(s, t, at):
        if t["urgent"] or s.strict["no_assistant"] or t["way"] not in R["guides"]["ways"]: return
        fit = [(spoken(t["text"], g["words"]) * 2 + (1 if g["kind"] and g["kind"] == t["kind"] else 0), g) for g in s.guides if g["on"] and all(s._guide_text(x, t["lang"]) for x in g["steps"])]
        n, g = max(fit, key=lambda x: x[0], default=(0, None))
        if not n: return
        g["runs"] += 1; t["guide"] = {"id": g["id"], "name": g["name"], "did": [], "of": len(g["steps"]), "last": at, "why": "", "at": ""}; t["steps"].append({"at": at, "by": "assistant", "what": "guide_started", "to": g["id"]})
    def _guide_end(s, t, why, at):
        """It ends and a person goes on, at the ticket's old place in the line."""
        G, g, x = t["guide"], s._in(s.guides, t["guide"]["id"]), s._guide_step(t); G["why"], G["at"] = why, s._guide_text(x, t["lang"]) if x else ""
        if g and x: g["stops"][s._guide_at(t)] += 1
        t["steps"].append({"at": at, "by": "assistant", "what": "guide_ended", "why": why})
    def _theirs(s, customer, id_): t = s.find(id_); return t if t and t["customer"] == customer else None
    def guide_answer(s, customer, id_, yes_, n, at):
        """The customer's own answer to the step in front of them: yes goes on, a no goes where its step says or to a person. n: how many were done before, so one press never counts twice."""
        t = s._theirs(customer, id_)
        if not t: return no("not_found")
        if not s._guided(t) or len(t["guide"]["did"]) != n: return no("step")
        x, G = s._guide_step(t), t["guide"]; to = None if not x else x.get("next", s._guide_at(t) + 1) if yes_ is True else x.get("no")
        if yes_ is not True and to is None: s._guide_end(t, "said_no", at); return yes(id_)
        if not x: s._in(s.guides, t["guide"]["id"])["solved"] += 1; t["guide"]["why"] = "solved"; t["byAssistant"] = True; s._end(t, "assistant", at); return yes(id_)
        if yes_ is not True: G["noes"] = [*G.get("noes", ()), len(G["did"])]
        G["did"].append(s._guide_text(x, t["lang"]))
        if "on" in G or to != len(G["did"]): G["on"] = to
        G["last"] = at; return yes(id_)
    def guide_person(s, customer, id_, at):
        """A person, please: at any step."""
        t = s._theirs(customer, id_)
        if not t: return no("not_found")
        if not s._guided(t): return no("step")
        s._guide_end(t, "asked_person", at); return yes(id_)
    def _guide_watch(s, at):
        for t in s.tickets:
            if not s._guided(t): continue
            why = "changed" if s.strict["no_assistant"] else "idle" if at - t["guide"]["last"] >= R["guides"]["idle_minutes"] else "late" if s._clock_of(t, at, "answer")["state"] in ("at_risk", "missed") else ""
            if why: s._guide_end(t, why, at)

    # ---- tickets
    def find(s, id_): return s._in(s.tickets, id_)
    @staticmethod
    def _is_open(t): return t["step"] in OPEN
    def _team(s, id_): return s._in(s.teams, id_) or s.teams[0]
    def _cal(s, team): return (s._in(s.hours, s._team(team)["hours"]) or s.hours[0])["cal"]

    def kind_of(s, text):
        """The kind of question the customer's own words speak of most clearly; none when two are equal."""
        n = sorted(((spoken(text, [k["name"], *k["words"]]), k["id"]) for k in s.kinds), key=lambda x: -x[0])
        return n[0][1] if n and n[0][0] > (n[1][0] if len(n) > 1 else 0) else ""

    def promise_for(s, team, at, customer="", country=""): m, cal = s._terms(team, customer, country, at); return bizcal.add(cal, at, m["answer"])

    def open(s, customer, name, way, text, lang, at, brand=None, kind=None, origin=None, after=None, country=None):
        """A customer asks. Never refused for a plan: the month's limit only tells the owner. The same message twice joins once."""
        if not text.strip(): return no("empty")
        origin = origin if origin is not None else f"{customer}:{at}:{mark(text)}"
        old = next((t for t in s.tickets if t["messages"][0]["origin"] == origin), None) if origin in s.seen else None
        if old: return yes(old["id"])
        s.seen.add(origin); text = s.clean(text.strip()); kind = kind if s._in(s.kinds, kind) else s.kind_of(text)
        team = (s._in(s.kinds, kind) or {"team": s.teams[0]["id"]})["team"]; id_ = s._id("q")
        t = {"id": id_, "ref": s.new_ref(), "customer": customer, "name": name, "way": way, "brand": brand or "main", "lang": lang, "text": text, "kind": kind, "team": team, "urgent": False, "step": "waiting", "helper": None, "kept": False, "passed": 0,
             "messages": [{"from": "customer", "who": customer, "text": text, "at": at, "origin": origin}], "asked": at, "answered": None, "promise": 0, "solved": None, "paused": None, "pausedFor": 0, "stars": None, "said": "",
             "main": None, "after": after, "byAssistant": False, "toldLead": False, "review": None, "asks": [], "steps": [{"at": at, "by": customer, "what": "opened"}], **({"country": country} if country else {})}
        s.tickets.append(t); s._run(t, "opened", at); t["promise"] = s.promise_for(t["team"], at, customer, country or ""); s._guide_start(t, at); return yes(id_)

    # ---- a time the customer chose (SUPPORT 14.5): t["time"] = {"who", "at", "minutes"}; after giving it back who is "" and at is that minute, from which the promise counts
    @staticmethod
    def _later(t, at): return t["step"] == "waiting" and bool(t.get("time")) and t["time"]["who"] != "" and at < t["time"]["at"]
    def _talks(s, but=""): return [{"who": t["time"]["who"], "at": t["time"]["at"]} for t in s.tickets if t.get("time") and t["time"]["who"] and t["step"] == "waiting" and t["id"] != but]
    def _can_talk(s, t):
        """Who can solve it and is here these days; those who speak the language, when anybody does."""
        can = [p for p in s._who(t) if not p.get("off") and not p.get("out")]; same = [p for p in can if t["lang"].split("-")[0] in [x.split("-")[0] for x in p["langs"]]]
        return [p["id"] for p in same or can]
    def free_times(s, customer, id_, at, busy=()):
        t = s.find(id_)
        return support_route.free_times(s._of(t)[1], at, s._can_talk(t), s._talks(id_), busy) if t and t["customer"] == customer and t["step"] == "waiting" and not s._guided(t) else []
    def choose_time(s, customer, id_, start, at, busy=()):
        """The customer's own choice: the ticket waits for that minute, not in the line."""
        t = s.find(id_)
        if not t or t["customer"] != customer: return no("not_found")
        if t["step"] != "waiting": return no("step")
        if start not in s.free_times(customer, id_, at, busy): return no("time")
        talks = s._talks(id_); who = min((w for w in s._can_talk(t) if support_route.free_at(w, start, talks, busy)), key=lambda w: (not s.person(w)["online"], sum(x["who"] == w for x in talks))); n = support_route.R["choose_time"]["minutes"]
        t["time"] = {"who": who, "at": start, "minutes": n}; t["promise"] = start + n; t["steps"].append({"at": at, "by": customer, "what": "time_chosen"}); return yes(id_)
    def give_back_time(s, customer, id_, at):
        """Back in the line at the old place; the promise counts from now."""
        t = s.find(id_)
        if not t or t["customer"] != customer: return no("not_found")
        if not s._later(t, at): return no("step")
        m = s._of(t)[0]["answer"]; t["time"] = {"who": "", "at": at, "minutes": m}; t["promise"] = s.promise_for(t["team"], at, customer, t.get("country", "")); t["steps"].append({"at": at, "by": customer, "what": "time_given_back"}); return yes(id_)

    def _load(s, id_): return sum(t["helper"] == id_ and t["step"] in ("with_helper", "for_customer") for t in s.tickets)
    def _who(s, t):
        return [p for p in s.people if s.may(p["id"], "answer") and (s.may(p["id"], "review") if t["kept"] else t["team"] in p["teams"]) and p["id"] != t["customer"] and p["id"] not in t.get("notFor", ()) and ("brands" not in p or t["brand"] in p["brands"]) and ("knows" not in p or not t["kind"] or t["kind"] in p["knows"])]

    def line(s, team, at):
        """The line of a team, first to be helped first: urgent, a promise about to be missed, then who asked first."""
        key = lambda x: support_route.order_key({"fast": x[1]["urgent"], "risk": s._clock_of(x[1], at, "answer")["state"] in ("at_risk", "missed") or s._word_near(x[1], at), "promise": min(x[1]["word"]["until"], x[1]["promise"] if x[1]["answered"] is None else x[1]["word"]["until"]) if x[1].get("word") else x[1]["promise"], "level": "help", "asked": x[1]["asked"], "n": x[0]})
        return [t for _, t in sorted(((i, t) for i, t in enumerate(s.tickets) if t["step"] == "waiting" and t["team"] == team and not s._later(t, at) and not s._guided(t)), key=key)]

    def _first_time(s, t):
        """Solved by the first person, never passed on, never opened again."""
        return t["passed"] == 0 and not any(x["what"] in ("opened_again", "back_in_line") for x in t["steps"])
    def _best(s, at):
        """Who solves a kind of question alone most often, and who had how many tickets today, so the best one never gets everything."""
        b, day, won, gave = R["best"], s._local(at) // 1440, {}, {}
        for t in s.tickets:
            for x in t["steps"]:
                if x["what"] == "given" and x.get("to") and s._local(x["at"]) // 1440 == day: gave[x["to"]] = gave.get(x["to"], 0) + 1
            if t["solved"] is None or not t["helper"] or t["byAssistant"] or t["solved"] < at - b["days"] * 1440: continue
            w = won.setdefault((t["helper"], t["kind"]), [0, 0]); w[0] += 1; w[1] += s._first_time(t)
        def wins(id_, team, kind):
            w = won.get((id_, kind))
            if not w or w[0] < b["min_solved"]: return 0
            on = [p["id"] for p in s.people if p["online"] and "lost" not in p and team in p["teams"]]; all_ = sum(gave.get(i, 0) for i in on)
            return w[1] * 10_000 // w[0] if gave.get(id_, 0) * len(on) * 10_000 <= (all_ + len(on)) * b["share_bp"] else 0
        return wins, gave
    def assign(s, at):
        """Gives waiting tickets to people who can solve them: the helper of the last three days, then the language, then the least busy."""
        s._guide_watch(at); out, load, theirs = [], {}, {}
        for x in s.tickets:
            if x["helper"] and x["step"] in ("with_helper", "for_customer"): load[x["helper"]] = load.get(x["helper"], 0) + 1
            theirs.setdefault(x["customer"], []).append(x)
        wins, gave = s._best(at)
        for t in s.tickets:                                                        # a chosen time has come: its helper first, whatever else they have
            x = t.get("time")
            if t["step"] != "waiting" or not x or not x["who"] or at < x["at"]: continue
            p = s.person(x["who"])
            if p and p in s._who(t) and p["online"] and "lost" not in p: s._give(t, p["id"], at); gave[p["id"]] = gave.get(p["id"], 0) + 1; load[p["id"]] = load.get(p["id"], 0) + 1; out.append({"ticket": t["id"], "helper": p["id"]})
        for m in s.teams:
            for t in s.line(m["id"], at):
                free = [p for p in s._who(t) if p["online"] and "lost" not in p and load.get(p["id"], 0) < p.get("most", R["max_open"])]
                if not free: continue
                bad = {x["helper"] for x in theirs[t["customer"]] if x["stars"] is not None and x["stars"] <= 2}; free = [p for p in free if p["id"] not in bad] or free        # not again whom they rated badly, when somebody else can
                before = [x["helper"] for x in theirs[t["customer"]] if x is not t and x["helper"] and x["helper"] not in bad and at - (x["asked"] if x["solved"] is None else x["solved"]) <= R["same_helper_minutes"]]
                got, _ = support_route.choose({"account": t["customer"], "desk": m["id"], "skill": m["id"], "right": None, "country": "", "region": None, "lang": t["lang"], "before": before[-1] if before else None},
                                              [{"id": p["id"], "desk": m["id"], "langs": p["langs"], "load": load.get(p["id"], 0), "last": p["last"], "wins_bp": wins(p["id"], t["team"], t["kind"])} for p in free])
                if got: s._give(t, got, at); gave[got] = gave.get(got, 0) + 1; load[got] = load.get(got, 0) + 1; out.append({"ticket": t["id"], "helper": got})
        return out

    def _give(s, t, who, at):
        t["helper"], t["step"] = who, "with_helper"; t.pop("mark", None); p = s.person(who)
        if t.get("guide") and t["guide"]["why"] == "": t["guide"]["why"] = "joined"
        if t.get("time"): t["time"]["who"] = ""                                   # kept: from when the clock counts
        if p: p["last"] = at
        t["steps"].append({"at": at, "by": "desk", "what": "given", "to": who})
    def _resume(s, t, at):
        if t["paused"] is not None: t["pausedFor"] += bizcal.minutes(s._of(t)[1], t["paused"], at); t["paused"] = None
    def _free(s, t, at, why): s._resume(t, at); t["helper"], t["step"] = None, "waiting"; t.pop("mark", None); t["steps"].append({"at": at, "by": "desk", "what": "back_in_line", "why": why})

    def take(s, by, at):
        """A free helper takes the first ticket of the line they can solve, never one they choose."""
        p = s.person(by)
        if not p or not s.may(by, "answer"): return no("rights")
        for m in p["teams"]:
            for t in s.line(m, at):
                if p in s._who(t): s._give(t, by, at); return yes(t["id"])
        return no("not_found")

    def sees(s, by, id_):
        """The ticket as this helper may see it: their teams and brands; nobody ever reads their own as staff."""
        t, p = s.find(id_), s.person(by)
        if not t or not p or t["customer"] == by or any(w["who"] == by and w["yes"] for w in t.get("with", ())) or by in t.get("notFor", ()) or not (s.may(by, "answer") or s.may(by, "review")) or ("brands" in p and t["brand"] not in p["brands"]): return None
        return t if s.may(by, "review") or t["team"] in p["teams"] or t["helper"] == by or any(a["team"] in p["teams"] or a.get("person") == by for a in t["asks"]) else None

    def say(s, by, id_, text, at, read, origin=None, lang=""):
        """An answer. read: how many messages the writer had seen; one answered since is held until they read it. lang: the language it is written in, when it is not the
        customer's; the customer reads it in theirs (services/own_help.py read)."""
        origin = origin if origin is not None else f"{by}:{id_}:{at}:{mark(text)}"; t = s.sees(by, id_)
        if not t: mine = s.find(id_); return no("own_ticket" if mine and mine["customer"] == by else "not_found")
        if origin in s.seen: return yes(id_)
        if not text.strip(): return no("empty")
        if t["helper"] != by: return no("not_yours")
        if not s._is_open(t): return no("step")
        if any(m["from"] == "customer" or (m["from"] == "helper" and m["who"] != by) for m in t["messages"][read:]): return no("answered_since")
        s.seen.add(origin); t["messages"].append({"from": "helper", "who": by, "text": s.clean(text.strip()), "at": at, "origin": origin, **({"lang": lang} if lang and lang.split("-")[0] != t["lang"].split("-")[0] else {})})
        if t["answered"] is None: t["answered"] = at
        t.pop("word", None); t.get("mail", {}).pop("back", None); t.pop("due", None)
        if t["step"] == "with_helper": s._again(t, "every", at)
        s._news(t, by); return yes(id_)

    def attach(s, by, id_, file, at):
        """A file from the customer or the ticket's helper. Its size and kind were judged on the device; the cloud's check decides."""
        t = s.find(id_); mine = s._with_them(t, by)
        if not t or (not mine and not s.sees(by, id_)): return no("not_found")
        if any(m.get("file", {}).get("id") == file["id"] for m in t["messages"]): return yes(file["id"])
        if not mine and t["helper"] != by: return no("not_yours")
        if not s._is_open(t): return no("step")
        if mine and not s.may_send(by): return no("no_files")
        if not file["name"].strip() or file["size"] <= 0: return no("empty")
        if mine and s._guided(t): s._guide_end(t, "wrote", at)
        if mine and t["step"] == "for_customer": s._resume(t, at); t["step"] = "with_helper"; t.pop("mark", None)
        t["messages"].append({"from": "customer" if mine else "helper", "who": by, "text": "", "at": at, "origin": f"file:{file['id']}", "file": {"id": file["id"], "name": s.clean(file["name"].strip()), "size": file["size"], "state": "checking"}}); return yes(file["id"])

    def checked(s, id_, file, state, at):
        """What the check, or a lead who looked at a held file, said. A helper's file is an answer only once the customer can see it."""
        t = s.find(id_); m = next((m for m in t["messages"] if m.get("file", {}).get("id") == file), None) if t else None
        if not m: return no("not_found")
        if m["file"]["state"] not in ("checking", "held"): return no("step")
        m["file"]["state"] = state
        if state in SEEN and m["from"] == "helper" and t["answered"] is None: t["answered"] = at
        return yes(file)

    def can_name(s, by, id_):
        """The colleagues who may see this ticket and can be named in a note on it."""
        return [p["id"] for p in s.people if p["id"] != by and not p.get("off") and s.sees(p["id"], id_)] if s.sees(by, id_) else []
    def named(s, by):
        """Tickets this person was named on and has not opened since."""
        return [t["id"] for t in s.tickets if by in t.get("named", ()) and s.sees(by, t["id"])]
    def read_named(s, by, id_):
        t = s.find(id_)
        if not t or by not in t.get("named", ()): return no("not_found")
        t["named"].remove(by); return yes(id_)
    def hide(s, by, id_, n, words, at):
        """Words somebody should not have written are taken out of a message for good, by its helper or a lead."""
        t = s.sees(by, id_); words = words.strip()
        if not t or not isinstance(n, int) or isinstance(n, bool) or not 0 <= n < len(t["messages"]): return no("not_found")
        if t["helper"] != by and not s.may(by, "review"): return no("not_yours")
        if not words: return no("empty")
        if words not in t["messages"][n]["text"]: return no("not_found")
        t["messages"][n]["text"] = t["messages"][n]["text"].replace(words, "•••")
        if words in t["text"]: t["text"] = t["text"].replace(words, "•••")
        t["steps"].append({"at": at, "by": by, "what": "words_hidden"}); return yes(id_)
    def note(s, by, id_, text, at, to=()):
        """Only the team reads a note; a colleague named in it is told."""
        t = s.sees(by, id_)
        if not t: return no("not_found")
        if not text.strip(): return no("empty")
        to = list(dict.fromkeys(to))
        if len(to) > R["named"]["max"]: return no("limit", limit=R["named"]["max"])
        if any(x not in s.can_name(by, id_) for x in to): return no("not_found")
        if to: t["named"] = t.get("named", []) + [x for x in to if x not in t.get("named", ())]
        t["messages"].append({"from": "note", "who": by, "text": s.clean(text.strip()), "at": at, "origin": f"{by}:{at}:note"}); s._news(t, by); return yes(id_)

    def edit_note(s, by, id_, n, text, at):
        """Only one's own note; it says that it was changed."""
        t = s.sees(by, id_); m = t["messages"][n] if t and isinstance(n, int) and 0 <= n < len(t["messages"]) else None
        if not m or m["from"] != "note": return no("not_found")
        if m["who"] != by: return no("not_yours")
        if not text.strip(): return no("empty")
        w = s.clean(text.strip())
        if w != m["text"]: m["text"], m["edited"] = w, at
        return yes(id_)
    def pin(s, by, id_, n, on, at):
        """Only the team sees a pin."""
        t = s.sees(by, id_); m = t["messages"][n] if t and isinstance(n, int) and 0 <= n < len(t["messages"]) else None
        if not m: return no("not_found")
        if on and not m.get("pin") and sum(1 for x in t["messages"] if x.get("pin")) >= R["touches"]["pins_max"]: return no("limit", limit=R["touches"]["pins_max"])
        if on: m["pin"] = True
        else: m.pop("pin", None)
        return yes(id_)
    def like(s, by, id_, at):
        """Solved tickets like this one, best first: only those this person may see without saying why."""
        t = s.sees(by, id_)
        if not t: return []
        H = R["touches"]; base = t["lang"].split("-")[0]; ws = list(dict.fromkeys(w for w in plain(t["text"]).split() if len(w) >= H["word_least"]))
        hit = [(spoken(x["text"], ws), x) for x in s.tickets if x is not t and x["step"] == "solved" and x["kind"] == t["kind"] and x["lang"].split("-")[0] == base and s.sees(by, x["id"]) and not s.needs_why(by, x["id"], at)]
        return [x["id"] for n, x in sorted((y for y in hit if y[0] > 0), key=lambda y: (-y[0], -(y[1]["solved"] or 0), y[1]["id"]))][:H["like_max"]]
    def sent_on(s, by, id_):
        """Who wrote the email a colleague sent on, {name, address}; None when it was not sent on, or somebody answered already."""
        t = s.sees(by, id_)
        if not t or "mail" not in t or t["answered"] is not None or not s._is_open(t): return None
        return mail_in.sent_on(next((m["text"] for m in t["messages"] if m["from"] == "customer" and m["text"]), ""))
    def for_writer(s, by, id_, customer, name, at):
        """An email a colleague sent on: the ticket becomes the one of the person who wrote it. Only before the first answer."""
        t = s.sees(by, id_)
        if not t or "mail" not in t or not customer: return no("not_found")
        if not s._is_open(t) or t["answered"] is not None or t["customer"] == customer: return no("step")
        old, t["customer"], t["name"], t["mail"] = t["customer"], customer, " ".join(name.split())[:80], {"sure": False}
        for m in t["messages"]:
            if m["from"] == "customer" and m["who"] == old: m["who"] = customer
        s._did(by, "ticket_for_writer", id_, at); return yes(id_)
    def mail_mark(s, id_, sure):
        """This ticket is answered by email. Only the cloud says it."""
        t = s.find(id_)
        if not t: return no("not_found")
        t.setdefault("mail", {"sure": sure}); return yes(id_)
    def mail_back(s, id_, at):
        """The delivery partner says that the last email of this ticket did not arrive. Only the cloud says it."""
        t = s.find(id_)
        if not t or "mail" not in t: return no("not_found")
        t["mail"]["back"] = at; return yes(id_)
    # ---- links to the business's other programs
    def set_link(s, by, id_, name, url, at):
        G = R["links"]; u = url.strip()
        if s.may(by, "set_up"):
            if not u: return no("empty")
            if len(u) > G["url_max"] or not LINK.fullmatch(u) or re.search(r"[{}]", u.replace(G["number"], "")): return no("link")
            if len(" ".join(name.split())) > G["name_max"]: return no("limit", limit=G["name_max"])
        return s._named(s.links, "l", by, id_, " ".join(name.split()), G["max"], "link", at, {"url": u})
    def set_page(s, by, id_, name, url, about, at):
        """A page of the business's own website, with words people may look for."""
        G = R["pages"]; u, n, a = url.strip(), " ".join(name.split()), " ".join(about.split())
        if s.may(by, "set_up"):
            if not u: return no("empty")
            if len(u) > G["url_max"] or not LINK.fullmatch(u) or re.search(r"[{}]", u): return no("link")
            if len(n) > G["name_max"]: return no("limit", limit=G["name_max"])
            if len(a) > G["about_max"]: return no("limit", limit=G["about_max"])
        return s._named(s.pages, "w", by, id_, n, G["max"], "page", at, {"url": u, "about": a})
    def remove_page(s, by, id_, at):
        x = s._in(s.pages, id_); return no("rights") if not s.may(by, "set_up") else no("not_found") if not x else s._drop(s.pages, x, by, "page_removed", at)
    def pages_for(s, text):
        """Pages the search finds, the best first."""
        w = list(dict.fromkeys(x for x in plain(text).strip().split(" ") if len(x) > 2)); hit = [(-(spoken(p["name"], w) * 3 + spoken(p["about"], w)), i) for i, p in enumerate(s.pages)]
        return [s.pages[i] for n, i in sorted(hit) if n < 0][:R["pages"]["found"]]
    def set_short(s, by, id_, text, at):
        """Where a long ticket stands, in a few words for the team. No words take it away."""
        t, x = s.sees(by, id_), s.clean(text.strip())
        if not t: return no("not_found")
        if len(x) > R["short"]["max"]: return no("limit", limit=R["short"]["max"])
        if not x and "short" not in t: return no("empty")
        if x: t["short"] = {"text": x, "by": by, "at": at}
        else: del t["short"]
        return yes(id_)
    def remove_link(s, by, id_, at):
        x = s._in(s.links, id_); return no("rights") if not s.may(by, "set_up") else no("not_found") if not x else s._drop(s.links, x, by, "link_removed", at)
    def links_for(s, by, id_):
        t = s.sees(by, id_); return [{"name": x["name"], "url": x["url"].replace(R["links"]["number"], t["ref"])} for x in s.links] if t else []

    # ---- after the first answer, following, several steps with one press
    def set_again(s, by, team, next_, every, at):
        """How soon a customer who writes again hears something, and how often while a helper works on it; 0 for none."""
        t = s._in(s.teams, team); good = lambda v: isinstance(v, int) and not isinstance(v, bool) and 0 <= v <= R["again"]["most"]
        if not t: return no("not_found")
        if not s.may(by, "set_up"): return no("rights")
        if not good(next_) or not good(every): return no("hours")
        for x in [t] if has(s.tier, "answer_times_by_team") else s.teams:
            for k, v in (("next", next_), ("every", every)):
                x.pop(k, None)
                if v: x[k] = v
        s._did(by, "times_changed", team, at); return yes(team)
    def _again(s, t, what, at):
        """The next time the customer hears something; the earlier one stays."""
        n = (s._in(s.teams, t["team"]) or s.teams[0]).get(what)
        if n and "due" not in t: t["due"] = {"at": bizcal.add(s._of(t)[1], at, n), "why": what}
    def only_thanks(s, text):
        x = plain(text); have = sorted((plain(w) for w in s.basics.get("thanks", ())), key=lambda w: -len(w)); hit = False
        if "?" in text or "\u061f" in text or "\uff1f" in text: return False
        for w in have:
            while w.strip() and w in x: x = x.replace(w, " ", 1); hit = True
        return hit and not x.strip()
    def follow(s, by, id_, on, at):
        t = s.sees(by, id_)
        if not t: return no("not_found")
        have = [x for x in t.get("follow", ()) if x != by]
        if on and by not in t.get("follow", ()) and len(s.followed(by)) >= R["follow"]["max"]: return no("limit", limit=R["follow"]["max"])
        if on: have.append(by)
        t.pop("follow", None); t.update({"follow": have} if have else {})
        if not on: s._seen_news(t, by)
        return yes(id_)
    def followed(s, by): return [t["id"] for t in s.tickets if by in t.get("follow", ()) and s.sees(by, t["id"])]
    def news(s, by): return [t["id"] for t in s.tickets if by in t.get("news", ()) and s.sees(by, t["id"])]
    def read_news(s, by, id_):
        t = s.find(id_)
        if not t or by not in t.get("news", ()): return no("not_found")
        s._seen_news(t, by); return yes(id_)
    @staticmethod
    def _seen_news(t, who):
        left = [x for x in t.pop("news", ()) if x != who]
        if left: t["news"] = left
    @staticmethod
    def _news(t, who):
        new = [x for x in t.get("follow", ()) if x != who and x not in t.get("news", ())]
        if new: t["news"] = t.get("news", []) + new
    def _unfollow(s, who):
        for t in s.tickets:
            s._seen_news(t, who); left = [x for x in t.pop("follow", ()) if x != who]
            if left: t["follow"] = left
    def set_quick(s, by, id_, x, at):
        """Several steps under one name; each kind of step once, and passing on or waiting comes last."""
        Q = R["quicks"]; name = " ".join(x["name"].split()); does = [{"then": d["then"], "value": str(d["value"]).strip()} for d in x["does"]]; kinds = [d["then"] for d in does]
        if s.may(by, "set_up"):
            if not does: return no("empty")
            if any(k not in Q["then"] for k in kinds) or len(set(kinds)) < len(kinds) or {"wait", "pass"} <= set(kinds): return no("step")
            if len(name) > Q["name_max"]: return no("limit", limit=Q["name_max"])
            rows = {"label": s.labels, "kind": s.kinds, "mark": s.marks, "pass": s.teams}
            for d in does:
                if d["then"] in rows and not s._in(rows[d["then"]], d["value"]): return no("not_found")
                if d["then"] == "note" and not d["value"]: return no("empty")
                if d["then"] == "note" and len(d["value"]) > Q["note_max"]: return no("limit", limit=Q["note_max"])
        does.sort(key=lambda d: Q["then"].index(d["then"]) if d["then"] in Q["then"] else 0)
        return s._named(s.quicks, "q", by, id_, name, Q["max"], "quick", at, {"does": does})
    def remove_quick(s, by, id_, at): return s._remove(s.quicks, by, id_, "quick_removed", at)
    def do_quick(s, by, id_, quick, at):
        """Every step by its own rule; what could not be done says so."""
        t, bad = s._hand(by, id_); q = s._in(s.quicks, quick)
        if bad: return bad
        if not q: return no("not_found")
        done, left = [], []
        for d in q["does"]:
            k, v = d["then"], d["value"]
            r = s.label(by, id_, v, True, at) if k == "label" else s.set_urgent(by, id_, True, at) if k == "urgent" else s.change(by, id_, {"kind": v}, at) if k == "kind" else s.mark(by, id_, v, at) if k == "mark" else s.note(by, id_, v, at) if k == "note" else s.wait_for(by, id_, at) if k == "wait" else s.pass_on(by, id_, v, q["name"], at)
            done.append(k) if r["ok"] else left.append({"id": k, "why": r["why"]})
        return {"ok": bool(done), "done": done, "left": left, **({} if done else {"why": left[0]["why"]})}

    def _mine(s, by, id_):
        t = s.sees(by, id_)
        return (None, no("not_found")) if not t else (None, no("not_yours")) if t["helper"] != by else (t, None)

    def wait_for(s, by, id_, at):
        t, bad = s._mine(by, id_)
        if bad: return bad
        if t["step"] != "with_helper" or t["answered"] is None: return no("step")
        t["step"], t["paused"] = "for_customer", at; t.pop("mark", None); t.pop("due", None); t["steps"].append({"at": at, "by": by, "what": "for_customer"}); return yes(id_)

    # ---- somebody the customer lets in: t["with"] = [{"as": the username they were asked by, "who", "name", "yes"}]; left: they wrote and went, so their lines keep a name
    @staticmethod
    def _with_them(t, who): return bool(t) and (t["customer"] == who or any(w["who"] == who and w["yes"] for w in t.get("with", ())))
    def ask_in(s, customer, id_, as_, who, at):
        """The customer asks somebody with an account to look with them; who: "" when nobody has that username, which is never said. Nothing is seen before that person says yes."""
        t, as_ = s.find(id_), as_.strip().lstrip("@").lower()
        if not t or t["customer"] != customer or t.get("merged"): return no("not_found")
        if s.strict["look_reason"]: return no("strict")
        if t["step"] == "closed": return no("step")
        if not as_ or who == customer: return no("empty")
        have = t.setdefault("with", []); w = next((w for w in have if w["as"] == as_), None)
        if w and not w.get("left"): return yes(id_)
        if sum(not w.get("left") for w in have) >= R["with_you"]["max"]: return no("limit", limit=R["with_you"]["max"])
        if w: w.pop("left")
        else: have.append({"as": as_, "who": who, "name": "", "yes": False})
        t["steps"].append({"at": at, "by": customer, "what": "asked_in"}); return yes(id_)
    def come_in(s, who, id_, ok, name, at):
        """That person says yes, and is seen by name from then on; a no leaves nothing behind."""
        t = s.find(id_); w = next((w for w in t.get("with", ()) if who and w["who"] == who and not w["yes"] and not w.get("left")), None) if t else None
        if not w: return no("not_found")
        if not ok: s._gone(t, w); return yes(id_)
        if not name.strip(): return no("empty")
        w["yes"], w["name"] = True, name.strip(); t["steps"].append({"at": at, "by": who, "what": "came_in"}); return yes(id_)
    @staticmethod
    def _gone(t, w):
        if any(m["from"] == "customer" and m["who"] == w["who"] for m in t["messages"]): w["yes"], w["left"] = False, True
        else: t["with"].remove(w)
    def leave(s, by, id_, as_, at):
        """The customer ends it for anybody, and everybody for themself: at once."""
        t = s.find(id_); w = next((w for w in t.get("with", ()) if w["as"] == as_ and not w.get("left")), None) if t else None
        if not w or by not in (t["customer"], w["who"]): return no("not_found")
        s._gone(t, w); t["steps"].append({"at": at, "by": by, "what": "left"}); return yes(id_)
    def asked_in(s, who): return [t["id"] for t in s.tickets if who and any(w["who"] == who and not w["yes"] and not w.get("left") for w in t.get("with", ()))]
    def forget_with(s, who):
        """Somebody who was let in asks to be forgotten: their name and their words leave the tickets of others."""
        n = 0
        for t in s.tickets:
            for w in [w for w in t.get("with", ()) if who and w["who"] == who]:
                t["with"].remove(w); n += 1
                for m in t["messages"]:
                    if m["from"] == "customer" and m["who"] == who: m["who"], m["text"] = "", "" if m.get("file") else "…"
        return n
    @staticmethod
    def opens_till(t): return t["solved"] + t.get("opens", R["reopen_minutes"])
    def shut(s, t, at): return t["step"] == "closed" or (t["solved"] is not None and at > s.opens_till(t))
    def write(s, customer, id_, text, at, origin=None):
        """The customer writes again: it goes on with the same helper; a solved ticket opens again within fourteen days, later a new one is tied to it."""
        origin = origin if origin is not None else f"{customer}:{id_}:{at}:{mark(text)}"; t = s.find(id_)
        if not s._with_them(t, customer): return no("not_found")
        if t.get("merged"): return s.write(customer, t["merged"], text, at, origin)
        if origin in s.seen: return yes(id_)
        if not text.strip(): return no("empty")
        if s.shut(t, at) and t["customer"] != customer: return no("step")
        if s.shut(t, at):
            return s.open(customer, t["name"], t["way"], text, t["lang"], at, brand=t["brand"], kind=t["kind"], origin=origin, after=t["id"])
        s.seen.add(origin); t["messages"].append({"from": "customer", "who": customer, "text": s.clean(text.strip()), "at": at, "origin": origin})
        if t["step"] == "solved" and s.only_thanks(text): t["steps"].append({"at": at, "by": customer, "what": "thanked"}); s._news(t, customer); return yes(id_)
        t.pop("aside", None); t.pop("quiet", None)
        if s._guided(t): s._guide_end(t, "wrote", at)
        if t["step"] == "for_customer":
            s._resume(t, at); t["step"] = "with_helper"; t.pop("mark", None)
            if (s.person(t["helper"]) or {}).get("out"): s._free(t, at, "helper_away")
        if t["step"] == "solved":
            t["pausedFor"] += bizcal.minutes(s._of(t)[1], t["solved"], at); t["solved"], t["byAssistant"] = None, False
            if not s._in(s.teams, t["team"]): t["team"] = s.teams[0]["id"]
            t["steps"].append({"at": at, "by": customer, "what": "opened_again"}); h = s.person(t["helper"]) if t["helper"] else None
            if h and h["online"]: t["step"] = "with_helper"; t.pop("mark", None)
            else: t["helper"], t["step"] = None, "waiting"; t.pop("mark", None)
        if t["answered"] is not None: s._again(t, "next", at)
        s._news(t, customer); s._run(t, "written", at); return yes(id_)

    def _ends(s, t): return s._is_open(t) and t["answered"] is not None and all(a["answer"] for a in t["asks"]) and not s.lacks(t)
    def solve(s, by, id_, at):
        t, bad = s._mine(by, id_)
        if bad: return bad
        if not s._is_open(t) or t["answered"] is None or any(not a["answer"] for a in t["asks"]): return no("step")
        f = s.lacks(t)
        if f: return no("field", by=f["name"])
        s._end(t, by, at); return yes(id_)

    def _end(s, t, by, at): s._resume(t, at); s._news(t, by); t.pop("due", None); t.pop("word", None); t.pop("aside", None); t["step"], t["solved"], t["keep"] = "solved", at, limit(s.tier, "history_months"); t["opens"] = s.basics["open_days"] * 1440; s.known[:] = [k for k in s.known if k["main"] != t["id"]]; t.pop("mark", None); t.pop("goes", None); t["steps"].append({"at": at, "by": by, "what": "solved"}); s._run(t, "solved", at)

    def assistant_solved(s, customer, id_, answer, at):
        """Solved by the business's assistant, only when the customer says it is; anything else goes to a person."""
        t = s.find(id_)
        if not t or t["customer"] != customer: return no("not_found")
        if s.strict["no_assistant"]: return no("strict")
        if t["step"] != "waiting": return no("step")
        t["messages"].append({"from": "assistant", "who": "assistant", "text": answer, "at": at, "origin": f"assistant:{id_}"}); t["byAssistant"] = True; s._end(t, "assistant", at); return yes(id_)

    def pass_on(s, by, id_, team, why, at):
        """To the team that solves it, once, with a reason and everything already written. The next time the lead keeps it to the end."""
        t, bad = s._mine(by, id_)
        if bad: return bad
        if not why.strip(): return no("no_reason")
        if not s._is_open(t) or t["kept"]: return no("step")
        lead = t["passed"] >= R["passes"]
        if not lead and (not s._in(s.teams, team) or team == t["team"]): return no("not_found")
        was = ""; s._resume(t, at); t["passed"] += 1; t["helper"], t["step"] = None, "waiting"; t.pop("mark", None)
        if lead: t["kept"] = True
        else:
            t["team"] = team
            if t["kind"] and not any(k["id"] == t["kind"] and k["team"] == team for k in s.kinds): was, t["kind"] = t["kind"], ""
            t["promise"] = min(t["promise"], s.promise_for(team, at, t["customer"], t.get("country", "")))
        t["steps"].append({"at": at, "by": by, "what": "to_lead" if lead else "passed", "to": "" if lead else team, "why": why.strip(), **({"was": was} if was else {})}); s._run(t, "passed", at); s._news(t, by); return yes(id_, lead=lead)

    def ask(s, by, id_, team, text, at):
        """One thing asked of another team while the helper keeps the ticket and the customer."""
        if not s.sees(by, id_): return no("not_found")
        if not has(s.tier, "side_tasks"): return no("plan")
        t, bad = s._mine(by, id_)
        if bad: return bad
        if not text.strip(): return no("empty")
        if not s._in(s.teams, team) or team == t["team"]: return no("not_found")
        a = s._id("s"); t["asks"].append({"id": a, "team": team, "by": by, "text": s.clean(text.strip()), "answer": ""}); t["steps"].append({"at": at, "by": by, "what": "asked_team", "to": team}); return yes(a)

    def experts(s, by, id_):
        """Who may be asked for advice: first those who know this kind of question, then those of the team it belongs to, then the rest."""
        t = s.sees(by, id_); home = (s._in(s.kinds, t["kind"]) or {"team": t["team"]})["team"] if t else ""
        rows = [p for p in s.people if p["id"] not in (by, t["customer"], *t.get("notFor", ())) and s.rights_of(p["id"]) and ("brands" not in p or t["brand"] in p["brands"])] if t else []
        return [p["id"] for p in sorted(rows, key=lambda p: (not (t["kind"] and t["kind"] in p.get("knows", [])), home not in p["teams"], not p["online"]))] + ([p["id"] for p in s.partners if p["id"] != t["customer"]] if t and has(s.tier, "outside_experts") else [])
    def ask_expert(s, by, id_, person, text, at, show=False):
        """One thing asked of one colleague who knows it, or of a partner outside the business; the helper keeps the ticket and the customer. show: the partner may read the conversation."""
        if not s.sees(by, id_): return no("not_found")
        if not has(s.tier, "ask_an_expert"): return no("plan")
        t, bad = s._mine(by, id_)
        if bad: return bad
        if not text.strip(): return no("empty")
        if person not in s.experts(by, id_): return no("not_found")
        a = s._id("s"); t["asks"].append({"id": a, "team": "", "person": person, "by": by, "text": s.clean(text.strip()), "answer": "", **({"outside": True, "show": bool(show)} if s._in(s.partners, person) else {})}); t["steps"].append({"at": at, "by": by, "what": "asked_person", "to": person}); return yes(a)

    # partners outside the business (Max): no person of the desk, so nothing of it opens for them but what they are asked
    def add_partner(s, by, x, at):
        if not s.may(by, "people"): return no("rights")
        if not has(s.tier, "outside_experts"): return no("plan")
        if not x["name"].strip() or not x["firm"].strip(): return no("empty")
        if s.person(x["id"]) or s._in(s.partners, x["id"]): return no("same")
        if len(s.partners) >= R["outside"]["max"]: return no("limit", limit=R["outside"]["max"])
        s.partners.append({"id": x["id"], "name": x["name"].strip(), "firm": x["firm"].strip()}); s._did(by, "partner_added", x["id"], at); return yes(x["id"])
    def remove_partner(s, by, id_, at):
        """What they were asked and did not answer goes to the ticket's own team."""
        p = s._in(s.partners, id_)
        if not s.may(by, "people"): return no("rights")
        if not p: return no("not_found")
        for t in s.tickets:
            for a in t["asks"]:
                if a.get("person") == id_ and a.get("outside") and not a["answer"]: a["team"] = t["team"]; del a["person"], a["outside"], a["show"]
        s.left[id_] = f"{p['name']} · {p['firm']}"; return s._drop(s.partners, p, by, "partner_removed", at)
    def _outside(s, who): return [(t, a) for t in s.tickets if s._is_open(t) for a in t["asks"] if a.get("outside") and a.get("person") == who and not a["answer"]] if has(s.tier, "outside_experts") and s._in(s.partners, who) else []
    def for_partner(s, who):
        """All a partner ever sees: what they are asked now, never whose question it is."""
        def cover(t, x):
            for n in sorted({t["name"], *t["name"].split()}, key=lambda n: (-len(n), n)):
                if len(n) > 1: x = x.replace(n, "•••")
            return hide(x)
        return [{"ask": a["id"], "number": t["ref"], "kind": (s._in(s.kinds, t["kind"]) or {"name": ""})["name"], "lang": t["lang"], "text": cover(t, a["text"]),
                 "words": [{"from": "customer" if m["from"] == "customer" else "business", "text": cover(t, m["text"])} for m in t["messages"] if m["from"] in ("customer", "helper", "assistant") and "file" not in m] if a["show"] else []} for t, a in s._outside(who)]
    def answer_outside(s, who, ask, text, at):
        got = next(((t, a) for t, a in s._outside(who) if a["id"] == ask), None)
        if not got: return no("not_found")
        if not text.strip(): return no("empty")
        got[1]["answer"] = s.clean(text.strip()); got[0]["steps"].append({"at": at, "by": who, "what": "team_answered", "to": who}); return yes(ask)

    def ask_yes(s, by, id_, person, text, at):
        """A yes is asked of one colleague before something is done. The ticket is not solved while it is open, and nobody says yes to their own question."""
        if not s.sees(by, id_): return no("not_found")
        if not has(s.tier, "side_tasks"): return no("plan")
        t, bad = s._mine(by, id_)
        if bad: return bad
        if not s._is_open(t): return no("step")
        if not text.strip(): return no("empty")
        if not s.person(person) or person not in s.experts(by, id_): return no("not_found")
        a = s._id("s"); t["asks"].append({"id": a, "team": "", "person": person, "by": by, "text": s.clean(text.strip()), "answer": "", "yes": True}); t["steps"].append({"at": at, "by": by, "what": "asked_yes", "to": person}); return yes(a)

    def say_yes(s, by, id_, ask, ok, text, at):
        """Yes, or no with the reason; by the one asked, or by whoever leads."""
        t, p = s.find(id_), s.person(by); a = s._in(t["asks"], ask) if t else None
        if not a or not a.get("yes") or not p or t["customer"] == by or by in t.get("notFor", ()): return no("not_found")
        if a["by"] == by: return no("own_ticket")
        if a["team"] not in p["teams"] and a.get("person") != by and not s.may(by, "review"): return no("rights")
        if a["answer"] or not s._is_open(t): return no("step")
        if not ok and not text.strip(): return no("no_reason")
        a["said"], a["answer"] = ok, s.clean(text.strip()) or "-"; t["steps"].append({"at": at, "by": by, "what": "said_yes" if ok else "said_no", "to": a.get("person") or a["team"]}); return yes(ask)

    def drop_ask(s, by, id_, ask, at):
        """What was asked and has no answer yet is taken back by the one who asked or has the ticket now."""
        t = s.sees(by, id_); a = s._in(t["asks"], ask) if t else None
        if not a: return no("not_found")
        if a["by"] != by and t["helper"] != by: return no("not_yours")
        if a["answer"]: return no("step")
        t["asks"].remove(a); t["steps"].append({"at": at, "by": by, "what": "ask_dropped", "to": a.get("person") or a["team"]}); return yes(ask)

    def answer_ask(s, by, ticket, ask, text, at):
        t, p = s.find(ticket), s.person(by); a = s._in(t["asks"], ask) if t else None
        if not a or a.get("yes") or not p or t["customer"] == by or by in t.get("notFor", ()): return no("not_found")
        if a["team"] not in p["teams"] and a.get("person") != by and not s.may(by, "review"): return no("rights")
        if not text.strip(): return no("empty")
        if a["answer"]: return no("step")
        a["answer"] = s.clean(text.strip()); t["steps"].append({"at": at, "by": by, "what": "team_answered", "to": a.get("person") or a["team"]}); return yes(ask)

    def asked_of(s, by):
        """What other teams asked of this person's teams and nobody answered yet, oldest first."""
        p = s.person(by)
        return [(t, a) for t in s.tickets if t["customer"] != by and by not in t.get("notFor", ()) and s._is_open(t) for a in t["asks"] if not a["answer"] and a["by"] != by and (a["team"] in p["teams"] or a.get("person") == by)] if p else []

    def split(s, by, id_, text, kind, at):
        """Another problem in the same conversation becomes a ticket of its own, counted from when the customer first asked."""
        t = s.sees(by, id_)
        if not has(s.tier, "linked_tickets"): return no("plan")
        if not t: return no("not_found")
        if t["helper"] != by: return no("not_yours")
        if not s._is_open(t): return no("step")
        if not text.strip(): return no("empty")
        n = sum(x.get("split") == id_ for x in s.tickets)
        if n >= R["split"]["max"]: return no("limit", limit=R["split"]["max"])
        x = s.find(s.open(t["customer"], t["name"], t["way"], text, t["lang"], t["asked"], t["brand"], kind, f"{id_}:split:{n}", None, t.get("country"))["id"]); x["split"] = id_
        if "notFor" in t: x["notFor"] = [*t["notFor"]]
        x["steps"][0] = {"at": at, "by": by, "what": "split", "to": id_}; t["steps"].append({"at": at, "by": by, "what": "split_off", "to": x["id"]})
        if any(p["id"] == by for p in s._who(x)): s._give(x, by, at)
        return yes(x["id"])
    # ---- what a helper does by hand with a ticket, and with several at once
    def _hand(s, by, id_):
        """An open ticket this person has, or any they see when they lead."""
        t = s.sees(by, id_)
        return (None, no("not_found")) if not t else (None, no("not_yours")) if t["helper"] != by and not s.may(by, "review") else (None, no("step")) if not s._is_open(t) else (t, None)
    def set_urgent(s, by, id_, on, at):
        t, bad = s._hand(by, id_)
        if bad: return bad
        if t["urgent"] != bool(on): t["urgent"] = bool(on); t["steps"].append({"at": at, "by": by, "what": "urgent" if on else "not_urgent"})
        return yes(id_)
    def change(s, by, id_, x, at):
        """Its kind, its language or its brand, when it came in as the wrong one. Whoever does not work for the new brand gives it back to the line."""
        t, bad = s._hand(by, id_)
        if bad: return bad
        x = {k: str(x[k]).strip() for k in ("kind", "lang", "brand") if k in x}
        if (x.get("kind") and not s._in(s.kinds, x["kind"])) or x.get("lang") == "" or x.get("brand") == "": return no("not_found")
        new = [k for k in x if x[k] != t[k]]
        if "brand" in new and "brands" in s.person(by) and x["brand"] not in s.person(by)["brands"]: return no("rights")
        if not new: return yes(id_)
        t.update({k: x[k] for k in new}); t.pop("plan", None) if "kind" in new else None; t["steps"].append({"at": at, "by": by, "what": "changed", "to": ",".join(new)}); p = s.person(t["helper"]) if t["helper"] else None
        if p and "brands" in p and t["brand"] not in p["brands"]: s._free(t, at, "other_brand")
        return yes(id_)
    def set_label(s, by, id_, name, at): return s._named(s.labels, "l", by, id_, " ".join(name.split()), R["labels"]["max"], "label", at)
    def remove_label(s, by, id_, at):
        if not s.may(by, "set_up"): return no("rights")
        x = s._in(s.labels, id_)
        if not x: return no("not_found")
        if any((r["then"] == "label" and r["value"] == id_) or (r.get("only") or {}).get("label") == id_ for r in s.rules): return no("in_use")
        if s._in_quick("label", id_): return s._in_quick("label", id_)
        for t in s.tickets:
            if id_ in t.get("labels", ()): t["labels"].remove(id_)
        return s._drop(s.labels, x, by, "label_removed", at)
    def mark(s, by, id_, mark, at):
        """The business's own status of a ticket by hand, for the team only; "" for none. It goes when the ticket moves on."""
        t, bad = s._hand(by, id_)
        if bad: return bad
        if mark and not s._in(s.marks, mark): return no("not_found")
        if t.get("mark", "") == mark: return yes(id_)
        if mark: t["mark"] = mark
        else: t.pop("mark", None)
        t["steps"].append({"at": at, "by": by, "what": "marked", "to": mark}); return yes(id_)
    def label(s, by, id_, label, on, at):
        """A label of the business on a ticket, or off it; for the team only, also on a solved one."""
        t = s.sees(by, id_)
        if not t or not s._in(s.labels, label): return no("not_found")
        if t["helper"] != by and not s.may(by, "review"): return no("not_yours")
        have = t.setdefault("labels", [])
        if on and label not in have:
            if len(have) >= R["labels"]["each_max"]: return no("limit", limit=R["labels"]["each_max"])
            have.append(label)
        elif not on and label in have: have.remove(label)
        return yes(id_)
    def set_field(s, by, id_, x, at):
        """A field the team fills in on a ticket; customers never see it. must: before a helper marks the ticket solved."""
        F = R["fields"]; name = " ".join(x["name"].split()); choices = list(dict.fromkeys(c.strip() for c in x["choices"] if c.strip())) if x["kind"] == "choice" else []; old = s._in(s.fields, id_) if id_ else None
        if s.may(by, "set_up"):
            if x["kind"] not in F["kinds"] or (old and old["kind"] != x["kind"]): return no("not_found")
            if x["kind"] == "choice" and not 2 <= len(choices) <= F["choices_max"]: return no("empty")
            if x.get("after"):
                before = s.fields[:s.fields.index(old)] if old else s.fields; f = s._in(before, x["after"]["id"])
                if not f or x["after"]["is"] not in (f["choices"] if f["kind"] == "choice" else ("yes", "no") if f["kind"] == "yes" else ()): return no("not_found")
        r = s._named(s.fields, "f", by, id_, name, F["max"], "field", at, {"kind": x["kind"], "choices": choices, "must": bool(x["must"])})
        if r["ok"]:
            f = s._in(s.fields, r["id"]); f.pop("after", None)
            if x.get("after"): f["after"] = {"id": x["after"]["id"], "is": x["after"]["is"]}
            for y in s.fields:
                if y.get("after", {}).get("id") == f["id"] and f["kind"] == "choice" and y["after"]["is"] not in f["choices"]: del y["after"]
        return r
    def remove_field(s, by, id_, at):
        if not s.may(by, "set_up"): return no("rights")
        x = s._in(s.fields, id_)
        if not x: return no("not_found")
        for t in s.tickets: t.get("fields", {}).pop(id_, None)
        for y in s.fields:
            if y.get("after", {}).get("id") == id_: del y["after"]
        return s._drop(s.fields, x, by, "field_removed", at)
    def fill(s, by, id_, field, value, at):
        """"" empties it. A day is a real day, a number a whole one or one with a point, a choice one of its choices."""
        t, f = s.sees(by, id_), s._in(s.fields, field)
        if not t or not f: return no("not_found")
        if t["helper"] != by and not s.may(by, "review"): return no("not_yours")
        if f not in s.fields_for(t): return no("step")
        v = value.strip(); k = f["kind"]
        if v and ((k == "number" and not re.fullmatch(r"-?[0-9]{1,15}(\.[0-9]{1,6})?", v)) or (k == "day" and not real_day(v)) or (k == "choice" and v not in f["choices"]) or (k == "yes" and v not in ("yes", "no"))): return no("date" if k == "day" else "step")
        have = t.setdefault("fields", {}); have.pop(field, None)
        if v: have[field] = s.clean(v[:R["fields"]["text_max"]]) if k == "text" else v
        now = {f["id"] for f in shown(s.fields, have)}
        for x in [x for x in have if x not in now]: del have[x]
        return yes(id_)
    def fields_for(s, t):
        """The fields that show on this ticket now: of its kind, and after the answers they wait for."""
        return [f for f in shown(s.fields, t.get("fields", {})) if s._for_kind(f, t)]
    @staticmethod
    def _for_kind(x, t): return not x.get("kinds") or t["kind"] in x["kinds"]
    def ready_on(s, t, by=""):
        """The ready answers a helper chooses from on this ticket: the desk's and their own."""
        return [a for a in s.ready if a["approved"] and a.get("own", by) == by and s._for_kind(a, t)]
    def for_kinds(s, by, what, id_, kinds, at):
        """A field or a ready answer for certain kinds of question only; none: for all."""
        if not s.may(by, "set_up"): return no("rights")
        x = s._in({"field": s.fields, "ready": s.ready}.get(what, ()), id_)
        if not x or any(not s._in(s.kinds, k) for k in kinds): return no("not_found")
        x.pop("kinds", None)
        if kinds: x["kinds"] = [k["id"] for k in s.kinds if k["id"] in kinds]
        s._did(by, f"{what}_changed", id_, at); return yes(id_)
    def lacks(s, t):
        """The first field that must be filled in before a helper marks it solved."""
        return next((f for f in s.fields_for(t) if f["must"] and not t.get("fields", {}).get(f["id"])), None)
    def set_most(s, by, person, n, at):
        """How many tickets this helper gets at once; 0: as many as everybody."""
        p = s.person(person)
        if not p: return no("not_found")
        if not s.may(by, "people"): return no("rights")
        if not isinstance(n, int) or isinstance(n, bool) or not 0 <= n <= R["most_open"]: return no("limit", limit=R["most_open"])
        p.pop("most", None)
        if n: p["most"] = n
        s._did(by, "person_changed", person, at); return yes(person)
    def no_rating(s, by, id_, on, at):
        """No rating is asked for on this ticket, for example after a mistake of the business's own. One already given stays."""
        t = s.sees(by, id_)
        if not t: return no("not_found")
        if t["helper"] != by and not s.may(by, "review"): return no("not_yours")
        if not s._is_open(t) or bool(t.get("norate")) == bool(on): return no("step")
        if on: t["norate"] = True
        else: del t["norate"]
        t["steps"].append({"at": at, "by": by, "what": "no_rating" if on else "rating_again"}); return yes(id_)
    def set_aside(s, by, id_, until, at):
        """Out of the helper's own list until a day. Its promise still counts, and it comes back at once when the customer writes. until 0: back now."""
        t, bad = s._mine(by, id_)
        if bad: return bad
        if until == 0:
            if t.pop("aside", None) is None: return no("step")
            t["steps"].append({"at": at, "by": by, "what": "aside_over"}); return yes(id_)
        if not s._is_open(t) or t["answered"] is None: return no("step")
        if not isinstance(until, int) or isinstance(until, bool) or until <= at or until - at > R["by_hand"]["aside_days"] * 1440: return no("time")
        t["aside"] = until; t["steps"].append({"at": at, "by": by, "what": "aside"}); return yes(id_)
    def merge(s, by, main, id_, at):
        """Two tickets of the same customer about the same thing become one: what was written goes into the main one in its order, and the other closes and points to it.
        Files stay where they were sent. It cannot be undone."""
        m, bad = s._hand(by, main)
        if bad: return bad
        t = s.sees(by, id_)
        if not t or t is m or t["customer"] != m["customer"] or t["brand"] != m["brand"]: return no("not_found")
        if t["helper"] not in (None, by) and not s.may(by, "review"): return no("not_yours")
        if not s._is_open(t) or t["main"] or any(x["main"] == id_ for x in s.tickets) or any(not a["answer"] for a in t["asks"]) or any(m_.get("file", {}).get("state") == "checking" for m_ in t["messages"]): return no("step")
        if s._guided(t): s._guide_end(t, "joined", at)
        if s._guided(m): s._guide_end(m, "joined", at)
        came = [{**{k: v for k, v in x.items() if k != "file"}, "origin": f"merged:{x['origin']}"} for x in t["messages"] if "file" not in x]; mail = m.get("mail"); had = m["messages"]
        if mail and "upto" in mail: first = had[mail["upto"]]["at"] if mail["upto"] < len(had) else None; mail["upto"] += sum(first is None or x["at"] < first for x in came)
        m["messages"] = sorted([*had, *came], key=lambda x: x["at"]); s.seen.update(x["origin"] for x in came)
        if m["answered"] is None or t["answered"] is None: m["answered"] = m["answered"] if t["answered"] is None else t["answered"]
        m["asked"], m["promise"], m["urgent"] = min(m["asked"], t["asked"]), min(m["promise"], t["promise"]), m["urgent"] or t["urgent"]
        if "due" in t: d = t.pop("due"); m["due"] = min(m.get("due", d), d, key=lambda x: x["at"])
        s._resume(t, at); t.pop("word", None); t.pop("aside", None); t["step"], t["merged"] = "closed", main; t.pop("mark", None)
        if t.get("time"): t["time"]["who"] = ""
        t["steps"].append({"at": at, "by": by, "what": "merged", "to": main}); m["steps"].append({"at": at, "by": by, "what": "merged_in", "to": id_}); return yes(main)
    def many(s, by, ids, what, value, why, at):
        """The same step on several tickets, each by its own rule: what could not be done says so and stays as it was."""
        H = R["by_hand"]
        if what not in H["many"]: return no("not_found")
        ids = list(dict.fromkeys(ids))
        if not ids: return no("empty")
        if len(ids) > H["many_max"]: return no("limit", limit=H["many_max"])
        go = {"solve": lambda i: s.solve(by, i, at), "wait": lambda i: s.wait_for(by, i, at), "urgent": lambda i: s.set_urgent(by, i, True, at), "not_urgent": lambda i: s.set_urgent(by, i, False, at),
              "kind": lambda i: s.change(by, i, {"kind": value}, at), "label": lambda i: s.label(by, i, value, True, at), "pass": lambda i: s.pass_on(by, i, value, why, at)}[what]
        done, left = [], []
        for i in ids: r = go(i); done.append(i) if r["ok"] else left.append({"id": i, "why": r["why"]})
        return {"ok": bool(done), "done": done, "left": left, **({} if done else {"why": left[0]["why"]})}
    def open_for(s, by, x, at):
        """Somebody asked at the counter or on the way: the helper writes it down for them, and has it at once when they may solve it."""
        if not s.may(by, "answer"): return no("rights")
        if not x["customer"] or not x["name"].strip(): return no("empty")
        if x["customer"] == by: return no("own_ticket")
        o = s._in(s.starts, x["start"]) if x.get("start") else None
        if x.get("start") and not o: return no("not_found")
        r = s.open(x["customer"], x["name"].strip(), x["way"], x["text"], x["lang"], at, x.get("brand"), x.get("kind") or (o["kind"] or None if o else None), f"for:{by}:{at}:{mark(x['text'])}")
        if not r["ok"]: return r
        t = s.find(r["id"])
        if "by" in t: return r
        t["by"] = by; t["steps"].append({"at": at, "by": by, "what": "written_down"})
        if o and o["urgent"] and not t["urgent"]: t["urgent"] = True; t["steps"].append({"at": at, "by": by, "what": "urgent"})
        if s._guided(t): s._guide_end(t, "joined", at)
        if t["step"] == "waiting" and any(p["id"] == by for p in s._who(t)): s._give(t, by, at)
        return r
    def customer_solved(s, customer, id_, at):
        """The customer says themself that it is solved."""
        t = s.find(id_)
        if not t or t["customer"] != customer: return no("not_found")
        if not s._is_open(t): return no("step")
        if s._guided(t): t["guide"]["why"] = "solved"
        if t.get("time"): t["time"]["who"] = ""
        s._end(t, customer, at); return yes(id_)
    def set_macro(s, by, id_, x, at):
        """What a ready answer also does once it is sent: the ticket waits for the customer or is solved, and gets a kind."""
        if not s.may(by, "set_up"): return no("rights")
        a = s._in(s.ready, id_)
        if not a or x["then"] not in R["by_hand"]["macro_then"] or (x["kind"] and not s._in(s.kinds, x["kind"])): return no("not_found")
        does = {"then": x["then"], "kind": x["kind"]}
        if does == a.get("does", {"then": "", "kind": ""}): return yes(id_)
        a.pop("does", None)
        if does["then"] or does["kind"]: a["does"] = does
        a["by"], a["approved"] = by, not has(s.tier, "answer_approval"); s._did(by, "ready_changed", id_, at); return yes(id_)
    # ---- a small form inside a ticket: t["form"] = {"name", "asks", "by", "at", "done"?}; its answers come as the customer's own words
    def send_form(s, by, id_, x, at, read):
        """The questions of one form go to the customer as an answer, and the ticket waits for them. One at a time."""
        F = R["ticket_form"]; t, bad = s._mine(by, id_)
        if bad: return bad
        if not s._is_open(t) or ("form" in t and "done" not in t["form"]): return no("step")
        if not x["name"].strip() or not x["asks"] or any(not a["ask"].strip() or a["kind"] not in F["kinds"] or (a["kind"] in ("choice", "several") and not a["choices"]) for a in x["asks"]): return no("empty")
        if len(x["asks"]) > F["asks_max"]: return no("limit", limit=F["asks_max"])
        r = s.say(by, id_, x["name"], at, read, f"form:{id_}:{at}")
        if not r["ok"]: return r
        t["form"] = {"name": x["name"].strip(), "asks": [{"id": a["id"], "ask": a["ask"].strip(), "kind": a["kind"], "choices": list(a["choices"]), "must": bool(a["must"]), **({"after": {"id": a["after"]["id"], "is": a["after"]["is"]}} if a.get("after") else {})} for a in x["asks"]], "by": by, "at": at}
        s.wait_for(by, id_, at); return yes(id_)
    def answer_form(s, customer, id_, said, words, at):
        """words: yes and no in the customer's language. A wrong or missing answer names its question."""
        t = s._theirs(customer, id_); f = t.get("form") if t else None
        if not f: return no("not_found")
        if "done" in f or not s._is_open(t): return no("step")
        lines = []
        for a in shown(f["asks"], said):
            v, k = (said.get(a["id"]) or "").strip(), a["kind"]
            if not v:
                if a["must"]: return no("empty", by=a["id"])
                continue
            if (k == "number" and not re.fullmatch(r"[0-9]{1,12}", v)) or (k == "day" and not real_day(v)) or (k == "choice" and v not in a["choices"]) or (k == "several" and any(c not in a["choices"] for c in v.split("\n"))) or (k == "yes" and v not in ("yes", "no")): return no("date" if k == "day" else "field", by=a["id"])
            lines.append(f"{a['ask']}: {words[v] if k == 'yes' else ', '.join(v.split(chr(10)))[:R['ticket_form']['text_max']]}")
        r = s.write(customer, id_, "\n".join(lines) or "-", at, f"form:{id_}:{f['at']}:done")
        if r["ok"]: f["done"] = at
        return r
    def drop_form(s, by, id_, at):
        """Taken back before it was answered."""
        t, bad = s._mine(by, id_)
        if bad: return bad
        if "form" not in t or "done" in t["form"]: return no("step")
        del t["form"]; t["steps"].append({"at": at, "by": by, "what": "form_dropped"}); return yes(id_)

    def say_ready(s, by, id_, ready, text, at, read, origin=None):
        """An answer that began as a ready one. After it is kept, the ready answer's own steps follow, once."""
        a = s._in(s.ready, ready)
        if not a or not a["approved"]: return no("not_found")
        t = s.sees(by, id_); n = len(t["messages"]) if t else 0; r = s.say(by, id_, text, at, read, origin)
        if not r["ok"] or len(t["messages"]) == n: return r
        a["used"] += 1; d = a.get("does") or {}
        if d.get("kind") and s._in(s.kinds, d["kind"]): s.change(by, id_, {"kind": d["kind"]}, at)
        if d.get("then") == "for_customer": s.wait_for(by, id_, at)
        elif d.get("then") == "solve": s.solve(by, id_, at)
        return r
    def article_for(s, id_, ticket):
        """A help article as words for this customer's answer."""
        a, t = s._in(s.articles, id_), s.find(ticket)
        if not a or not t or not s.may_open(a, "customer"): return None
        own = lambda r: r.get(t["lang"]) or r.get(t["lang"].split("-")[0]) or next(iter(r.values()), ""); return f"{own(a['title'])}\n{s.whole(own(a['text']), t['lang'])}"

    def tie(s, by, main, ids, at):
        """One problem behind many tickets: they are tied to the main one by a person, and one answer reaches each customer once."""
        m = s.sees(by, main)
        if not has(s.tier, "linked_tickets"): return no("plan")
        if not m or m["main"]: return no("not_found")
        for id_ in ids:
            t = s.sees(by, id_)
            if t and id_ != main and s._is_open(t) and not any(x["main"] == id_ for x in s.tickets): t["main"] = main; t["steps"].append({"at": at, "by": by, "what": "tied", "to": main})
        return yes(main)

    def untie(s, by, id_, at):
        t = s.sees(by, id_)
        if not t or not t["main"]: return no("not_found")
        main, t["main"] = t["main"], None; t["steps"].append({"at": at, "by": by, "what": "untied", "to": main}); return yes(id_)

    def answer_all(s, by, main, text, agreed, at):
        """The answer to all of them, in each customer's language where the business wrote it; agreed: a person read it and said yes."""
        m = s.sees(by, main)
        if not m: return no("not_found")
        if m["helper"] != by and not s.may(by, "review"): return no("not_yours")
        if not agreed: return no("not_approved")
        first = next((v for v in text.values() if v.strip()), None)
        if first is None: return no("empty")
        if sum(1 for v in text.values() if v.strip()) > 1 and not has(s.tier, "tell_by_place"): return no("plan")
        every = [t for t in [m, *(x for x in s.tickets if x["main"] == main)] if s._is_open(t)]
        for t in every:
            t["messages"].append({"from": "helper", "who": by, "text": s.clean(answer_for(text, t["lang"], t.get("country") or "") or first.strip()), "at": at, "origin": f"all:{main}:{t['id']}"})
            if t["answered"] is None: t["answered"] = at
            s._end(t, by, at)
        return yes(main, told=len(every))

    def close(s, at):
        n = [t for t in s.tickets if t["step"] == "solved" and s.shut(t, at)]
        for t in n: t["step"] = "closed"; t.pop("mark", None)
        return len(n)

    def clock(s, id_, at, what="answer"):
        """First the answer, then the solution; only open minutes count, and none while the customer's word is awaited."""
        t = s.find(id_)
        return s._clock_of(t, at, what) if t else None
    @staticmethod
    def _word_near(t, at): return bool(t.get("word")) and at >= t["word"]["until"] - R["away"]["word_warn_minutes"]
    def _clock_of(s, t, at, what):
        m, cal = s._of(t); of, end = m[what], t["answered"] if what == "answer" else t["solved"]
        upto = end if end is not None else t["paused"] if t["paused"] is not None else at
        used = bizcal.minutes(cal, t["asked"], upto) - (t["pausedFor"] if what == "solve" else 0); x = t.get("time")
        if x: of = bizcal.minutes(cal, t["asked"], x["at"]) + (x["minutes"] if what == "answer" else of)              # a time the customer chose, or gave back, is where the clock counts from
        done = end is not None; stop = not done and t["paused"] is not None
        late = (at > t["promise"] or used > of) if what == "answer" and not done else used > of
        due = None if done or stop else t["promise"] if what == "answer" else None if used > of else bizcal.add(cal, at, of - used)
        return {"used": max(0, used), "of": of, "due": due, "state": "missed" if late else "met" if done else "paused" if stop else "at_risk" if used * 10_000 >= of * R["at_risk_bp"] and not s._later(t, at) else "running"}

    def tick(s, at):
        """Every minute: tickets nearly late are handed to the "late" rules once, and a lead always hears of them."""
        out = []
        def gone(t):
            if t["step"] == "with_helper" and t["helper"] and not (s.person(t["helper"]) or {}).get("online"): s._free(t, at, "helper_away")
        for p in s.people:
            if "lost" in p and at - p["lost"] > R["away"]["grace_minutes"]: s._hand_on(p, at, "helper_lost")
        for a in s.articles:
            if "from" in a and at >= a["from"] and not a.get("wait"): del a["from"]; a["live"] = True; a.update({"news": at} if "news" in a else {}); s._did("desk", "article_shown", a["id"], at)
        for t in s.tickets:
            if "aside" in t and at >= t["aside"]: del t["aside"]; t["steps"].append({"at": at, "by": "desk", "what": "aside_over"})
        for t in s.tickets:
            if t["step"] == "for_customer": s._run(t, "quiet", at)
        for t in s.tickets:
            if t.get("word") and not t["word"].get("told") and s._is_open(t) and s._word_near(t, at): t["word"]["told"] = True; s.told.append({"id": t["id"], "why": "late"}); gone(t); out.append(t["id"])
        for t in s.tickets:
            if "due" in t and not t["due"].get("told") and s._is_open(t) and at >= t["due"]["at"]: t["due"]["told"] = True; t["steps"].append({"at": at, "by": "desk", "what": "again_late"}); s.told.append({"id": t["id"], "why": "late"}); gone(t); out.append(t["id"])
        for t in s.tickets:
            if s._is_open(t) and t["answered"] is None and not any(x["what"] == "nearly_late" for x in t["steps"]) and s._clock_of(t, at, "answer")["state"] in ("at_risk", "missed"):
                gone(t)
                t["steps"].append({"at": at, "by": "desk", "what": "nearly_late"}); s.told.append({"id": t["id"], "why": "late"}); s._run(t, "late", at); out.append(t["id"])
        return out

    # ---- after the answer
    def rate(s, customer, id_, stars, said="", why=""):
        """One rating, from the customer, never asked twice and never forced; they may change it until the ticket is closed."""
        t = s.find(id_)
        if not t or t["customer"] != customer: return no("not_found")
        if t["solved"] is None or (t.get("norate") and t["stars"] is None) or (t["stars"] is not None and t["step"] != "solved"): return no("step")
        if not isinstance(stars, int) or isinstance(stars, bool) or not R["stars"][0] <= stars <= R["stars"][1]: return no("stars")
        new = t["stars"] != stars; t["stars"], t["said"] = stars, s.clean(said.strip()); t.pop("why", None)
        if why and stars <= R["whys"]["stars_max"] and s._in(s.whys, why): t["why"] = why
        if new: s._run(t, "rated", t["solved"])
        return yes(id_)

    # ---- what happens now, and the days behind it, for a lead
    def live(s, by, at):
        """The desk at this minute: how many wait, the longest wait, what is late, and who is here with how many tickets. Nothing of it is kept."""
        if not s.may(by, "reports"): return None
        open_ = [t for t in s.tickets if s._is_open(t)]; wait = [t for t in open_ if t["step"] == "waiting" and not s._later(t, at)]
        return {"waiting": len(wait), "longest": max((at - t["asked"] for t in wait), default=0), "late": sum(t["answered"] is None and t["promise"] < at for t in open_), "with_helper": sum(t["step"] == "with_helper" for t in open_), "for_customer": sum(t["step"] == "for_customer" for t in open_),
                "teams": [{"id": m["id"], "waiting": sum(t["team"] == m["id"] for t in wait), "open": sum(t["team"] == m["id"] for t in open_)} for m in s.teams],
                "here": [{"id": p["id"], "open": s._load(p["id"]), "most": p.get("most", R["max_open"])} for p in s.people if p["online"] and "lost" not in p],
                "away": [{"id": p["id"], "break": p["break"]} for p in s.people if p.get("break") and not p["online"]]}
    def _some(s, only):
        """The tickets of one team, brand or channel; of all without a choice."""
        return [t for t in s.tickets if not t.get("merged") and all(not (only or {}).get(k) or t[k] == only[k] for k in R["reports"]["only"])]
    def usual(s, brand, at):
        """The minutes in which three of four customers had their first answer, rounded up; None when there are too few answers or it takes longer than the longest step."""
        U = R["reports"]["usual"]; near = [t for t in s._some({"brand": brand}) if not t["byAssistant"] and at - U["days"] * 1440 <= t["asked"] <= at]; got = sorted(t["answered"] - t["asked"] for t in near if t["answered"] is not None)
        if len(got) < U["from"]: return None
        got += [float("inf")] * sum(t["answered"] is None and s._is_open(t) and t["promise"] < at for t in near)          # whoever waits past the promise counts too, so the time never flatters
        return next((n for n in U["steps"] if n >= got[-(-3 * len(got) // 4) - 1]), None)
    def by_day(s, by, days, at, only=None):
        """Each of the last days: how many asked, how many were solved and how many of those that day were answered in time; and at which hour they ask; open: those not solved at the end of that day."""
        if not s.may(by, "reports"): return None
        last = s._local(at) // 1440; day = lambda m: s._local(m) // 1440; rows = {d: {"day": d, "asked": 0, "solved": 0, "in_time": 0, "answered": 0, "open": 0} for d in range(last - days + 1, last + 1)}; hours = [0] * 24
        for t in s._some(only):
            for d, x in rows.items(): x["open"] += day(t["asked"]) <= d and (t["solved"] is None or day(t["solved"]) > d)
            r = rows.get(day(t["asked"]))
            if r:
                r["asked"] += 1; hours[s._local(t["asked"]) % 1440 // 60] += 1
                if t["answered"] is not None: r["answered"] += 1; r["in_time"] += t["answered"] <= t["promise"]
            if t["solved"] is not None and day(t["solved"]) in rows: rows[day(t["solved"])]["solved"] += 1
        return {"days": list(rows.values()), "hours": hours}

    def to_review(s, by):
        """Solved tickets for a lead to read: every low rating and one in twenty of the rest, never the lead's own. On Max also every one that went wrong
        on the way: answered late, passed on or opened again; the ones with most against them come first."""
        if not s.may(by, "review") or not has(s.tier, "reviews"): return []
        some = [t for t in s.tickets if t["solved"] is not None and not t["byAssistant"] and t["review"] is None and t["helper"] != by and s.sees(by, t["id"])]
        low = lambda t: t["stars"] is not None and t["stars"] <= 2
        if not has(s.tier, "reviews_by_risk"): return [t for i, t in enumerate(some) if low(t) or i % R["review_one_in"] == 0]
        risk = lambda t: 2 * low(t) + (t["answered"] is not None and t["answered"] > t["promise"]) + (t["passed"] > 0) + any(x["what"] == "opened_again" for x in t["steps"])
        return sorted((t for i, t in enumerate(some) if risk(t) or i % R["review_one_in"] == 0), key=lambda t: -risk(t))

    def review(s, by, id_, good, text):
        t = s.find(id_)
        if not t or t not in s.to_review(by): return no("not_found")
        if not good and not text.strip(): return no("no_reason")
        t["review"] = {"by": by, "good": good, "text": s.clean(text.strip())}; return yes(id_)
    def to_learn(s, by):
        """What a lead wrote about this helper's own solved tickets and they have not read yet."""
        return [t["id"] for t in s.tickets if t["helper"] == by and t["review"] and t["review"]["text"] and not t["review"].get("read")] if s.person(by) else []
    def learned(s, by, id_):
        if id_ not in s.to_learn(by): return no("not_found")
        s.find(id_)["review"]["read"] = True; return yes(id_)

    # ---- finding tickets, and views that are kept
    def matches(s, by, find, at):
        """The tickets this person may see that fit: open ones first by their promised time, then the solved ones, the newest first."""
        words = plain(find.get("words") or "").split()
        def says(t):
            """Every word that was typed: the number, the name, or something written; of a ticket this person has to give a reason to open, only the number."""
            x = plain(" ".join([t["ref"]] if s.needs_why(by, t["id"], at) else [t["ref"], t["name"], *(m["text"] for m in t["messages"])])); return all(w in x for w in words)
        def fits(t):
            if (words and not says(t)) or (find.get("label") and find["label"] not in t.get("labels", ())) or (find.get("mark") and t.get("mark") != find["mark"]): return False
            open_ = s._is_open(t); step, helper = find.get("step") or "", find.get("helper") or ""
            return (not step or (open_ if step == "open" else not open_ if step == "solved" else t["step"] == step)) and all(not find.get(k) or t.get(k, "") == find[k] for k in ("team", "kind", "brand", "way", "country")) and (not find.get("lang") or t["lang"].split("-")[0] == find["lang"]) \
                and (not helper or t["helper"] == (by if helper == "me" else helper)) and (not find.get("urgent") or t["urgent"]) and (not find.get("late") or (open_ and "due" in t and at >= t["due"]["at"]) or (open_ and s.clock(t["id"], at, "answer" if t["answered"] is None else "solve")["state"] in ("at_risk", "missed")))
        rows = [t for t in s.tickets if s.sees(by, t["id"]) and fits(t)]
        by_ = {"new": lambda t: -t["asked"], "old": lambda t: t["asked"], "name": lambda t: plain(t["name"])}.get(find.get("sort") or "", lambda t: (not s._is_open(t), t["promise"] if s._is_open(t) else -(t["solved"] or 0)))
        return [t["id"] for t in sorted(rows, key=by_)]
    def set_view(s, by, id_, x, at):
        """A view under a name. One's own from Plus; one for the whole team, and what each row shows, from Pro and only by who may set the desk up."""
        if not s.person(by) or not (s.may(by, "answer") or s.may(by, "review")): return no("rights")
        V = R["views"]; old = s._in(s.views, id_) if id_ else None; team, show, find = bool(x["team"]), [k for k in V["shows"] if k in x["show"]], {k: v for k in V["finds"] if (v := x["find"].get(k))}
        if id_ and (not old or (not old["team"] and old["by"] != by)): return no("not_found")
        if not has(s.tier, "saved_views") or ((team or show) and not has(s.tier, "team_views")): return no("plan")
        if (team or (old and old["team"])) and not s.may(by, "set_up"): return no("rights")
        if not x["name"].strip() or not set(find) - {"sort", "group"}: return no("empty")
        if find.get("step", "open") not in V["steps"] or find.get("sort", "new") not in V["sorts"] or find.get("group", "team") not in V["groups"] or any(find.get(k) and not s._in(getattr(s, rows), find[k]) for k, rows in (("team", "teams"), ("kind", "kinds"))) or (find.get("helper", "me") != "me" and not s.person(find["helper"])): return no("not_found")
        near = [y for y in s.views if y is not old and y["team"] == team and (team or y["by"] == by)]
        if any(plain(y["name"]) == plain(x["name"]) for y in near): return no("same")
        if len(near) >= V["max"]: return no("limit", limit=V["max"])
        row = {"name": x["name"].strip(), "by": old["by"] if old else by, "team": team, "find": find, "show": show}
        if not old: return s._put(s.views, "v", row, by, "view_added", at)
        old.update(row); s._did(by, "view_changed", id_, at); return yes(id_)
    def remove_view(s, by, id_, at):
        v = s._in(s.views, id_)
        if not v or (not v["team"] and v["by"] != by): return no("not_found")
        return no("rights") if v["team"] and not s.may(by, "set_up") else s._drop(s.views, v, by, "view_removed", at)
    def views_of(s, by):
        """The views of this person: the team's first, then their own."""
        return sorted((v for v in s.views if v["team"] or v["by"] == by), key=lambda v: not v["team"]) if s.person(by) else []

    def report(s, by, start, to, only=None):
        """The figures of a time. Free looks back seven days, Plus a year; nobody else's tickets are ever in them."""
        if not s.may(by, "reports"): return no("rights")
        days = R["report_days"][s.tier]
        if days is not None and to - start > days * 1440: return no("plan", limit=days)
        every = [t for t in s._some(only) if start <= t["asked"] < to]; done = [t for t in every if t["solved"] is not None]; own = [t for t in done if not t["byAssistant"]]; people = [t for t in own if t["helper"]]; said = [t for t in every if t["answered"] is not None]
        did = lambda t, *what: any(x["what"] in what for x in t["steps"])
        def count(f):
            n = {}
            for t in every: k = s._first(t) if f == "kind" else t[f]; n[k] = n.get(k, 0) + 1
            return [{"id": k, "n": v} for k, v in sorted(n.items(), key=lambda x: (-x[1], x[0]))]
        return {"from": start, "to": to, "tickets": len(every), "solved": len(done), "byAssistant": len(done) - len(own), "firstPerson": sum(t["passed"] == 0 and not did(t, "opened_again", "back_in_line") for t in people),
                "answeredCount": len(said), "inTime": sum(t["answered"] <= t["promise"] for t in said), "again": sum(did(t, "opened_again") for t in every),
                "once": sum(sum(m["from"] == "helper" and "file" not in m for m in t["messages"]) == 1 and not did(t, "opened_again") for t in people), "speed": [sum(lo < t["answered"] - t["asked"] <= hi or (lo == 0 and t["answered"] == t["asked"]) for t in said) for lo, hi in zip([0, *R["reports"]["speed"]], [*R["reports"]["speed"], float("inf")])],
                "stars": {"count": sum(t["stars"] is not None for t in every), "sum": sum(t["stars"] or 0 for t in every)}, "kinds": count("kind"), "teams": count("team"),
                "whys": [{"id": w["id"], "n": n} for w in s.whys if (n := sum(t.get("why") == w["id"] for t in every))]}

    # ---- own roles, the company's sign-in and stricter rules
    def set_own_role(s, by, id_, x, at):
        """Add a role (id empty) or change one. Whoever loses the right to answer gives back their open tickets."""
        r, had = R["own_roles"], s._in(s.roles, id_)
        if not s.may(by, "people"): return no("rights")
        if not has(s.tier, "custom_roles"): return no("plan")
        if id_ and not had: return no("not_found")
        rights = [y for y in r["rights"] if y in x["rights"]]
        if not x["name"].strip() or not rights: return no("empty")
        if any(y is not had and plain(y["name"]) == plain(x["name"]) for y in s.roles): return no("same")
        if not had and len(s.roles) >= r["max"]: return no("limit", limit=r["max"])
        if not had: return s._put(s.roles, "o", {"name": x["name"].strip(), "rights": rights}, by, "role_added", at)
        had.update(name=x["name"].strip(), rights=rights)
        if "answer" not in rights:
            for p in s.people:
                if p.get("own") == id_: s._stop(p, at)
        s._did(by, "own_role_changed", id_, at); return yes(id_)

    def remove_own_role(s, by, id_, at):
        if not s.may(by, "people"): return no("rights")
        r = s._in(s.roles, id_)
        if not r: return no("not_found")
        p = next((y for y in s.people if y.get("own") == id_), None)
        return no("in_use", by=p["name"]) if p else s._drop(s.roles, r, by, "role_removed", at)

    def set_sign_in(s, by, x, at):
        """Ask for the company's own sign-in, or change its choices; a new address is asked again."""
        if not s.may(by, "people"): return no("rights")
        if not has(s.tier, "company_sign_in"): return no("plan")
        domain = x["domain"].strip().lower()
        if not re.fullmatch(r"([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}", domain): return no("domain")
        if not s._in(s.teams, x["team"]): return no("not_found")
        s.signin = {"domain": domain, "state": "live" if s.signin and s.signin["domain"] == domain and s.signin["state"] == "live" else "asked", "only": x["only"], "team": x["team"]}; s._did(by, "sign_in_changed", "", at); return yes()

    def remove_sign_in(s, by, at):
        if not s.may(by, "people"): return no("rights")
        if not s.signin: return no("not_found")
        s.signin = None
        for p in s.people: p.pop("off", None)
        s._did(by, "sign_in_removed", "", at); return yes()

    def sign_in_answer(s, ok, at):
        """The directory's answer; written only by the cloud."""
        if not s.signin: return no("not_found")
        s.signin["state"] = "live" if ok else "refused"; s._did("company", "sign_in_live" if ok else "sign_in_refused", "", at); return yes()

    def let_in(s, id_, company):
        """May this person come in this way? An owner always may, so the desk is never locked."""
        p = s.person(id_); return bool(p) and not p.get("off") and (p["role"] == "owner" or company or not (s.signin is not None and s.signin["state"] == "live" and s.signin["only"]))

    def from_company(s, c, at):
        """What the company's directory says about one person; written only by the cloud. It never touches an owner."""
        if not s.signin or s.signin["state"] != "live": return no("not_found")
        p, name = s.person(c["user"]), (c.get("name") or "").strip()
        if c["change"] == "add" and not p:
            f = s._full("helpers", len(s.people))
            if f: s.told.append({"id": c["user"], "why": "no_room"}); return f
            if not name: return no("empty")
            team = s.signin["team"] if s._in(s.teams, s.signin["team"]) else s.teams[0]["id"]
            s.people.append({"id": c["user"], "name": name, "role": "helper", "teams": [team], "langs": list(c.get("langs") or ["en"]), "online": False, "last": at}); s._did("company", "person_added", c["user"], at); return yes(c["user"])
        if not p: return no("not_found")
        if p["role"] == "owner": return no("last_owner")
        if c["change"] == "remove": s._goes(p, "company", at); return yes(c["user"])
        if c["change"] == "suspend": s._stop(p, at); p["off"] = True
        else:
            p.pop("off", None)
            if name: p["name"] = name
        s._did("company", "person_stopped" if c["change"] == "suspend" else "person_changed", c["user"], at); return yes(c["user"])

    def _others(s, by): return [p for p in s.people if p["id"] != by and s.may(p["id"], "review")]

    def set_strict(s, by, x, at):
        """Choose the stricter rules. Making one weaker waits for a second person while that rule is on; it never needs a plan."""
        S, to, was = R["strict"], strict_rules(x), s.strict; days = lambda n: n or float("inf")
        more = any(to[k] and not was[k] for k in S["switches"]) or days(to["keep_days"]) < days(was["keep_days"]); less = any(was[k] and not to[k] for k in S["switches"]) or days(to["keep_days"]) > days(was["keep_days"])
        if not s.may(by, "people"): return no("rights")
        if to["keep_days"] not in S["keep_days"]: return no("not_found")
        if more and not has(s.tier, "stricter_rules"): return no("plan")
        if to["second_person"] and not was["second_person"] and not s._others(by): return no("alone")
        if less and was["second_person"]: return s._wait(by, "strict", to, at)
        s.strict = to; s._did(by, "rules_changed", "", at); return yes()

    def _wait(s, by, what, x, at):
        s.waits[:] = [w for w in s.waits if not (w["what"] == what and w["by"] == by)]; id_ = s._id("w")
        s.waits.append({"id": id_, "what": what, "by": by, "at": at, "x": x, "yes": "", "till": 0}); s._did(by, "asked_second", id_, at); return yes(id_, waits=True)

    def ask_data(s, by, at):
        """Ask a second person before all data is taken away."""
        if not s.may(by, "take_data"): return no("rights")
        return s._wait(by, "take_data", None, at) if s.strict["second_person"] else no("step")

    def agree(s, by, id_, ok, at):
        """The second person's yes or no. The one who asked can never answer, unless nobody else is there and the longer time has passed."""
        w = s._in(s.waits, id_); S = R["strict"]
        if not w or w["yes"]: return no("not_found")
        if (ok and (bool(s._others(by)) or at - w["at"] < S["alone_minutes"])) if by == w["by"] else not s.may(by, "review"): return no("rights")
        if ok and w["what"] == "take_data": w["yes"], w["till"] = by, at + S["agreed_minutes"]
        else:
            s.waits.remove(w)
            if ok and w["what"] == "forget": s._did(by, "second_yes", id_, at); return yes(id_, files=s._forget(w["x"], w["by"], at))
            if ok: s.strict = w["x"]
        s._did(by, "second_yes" if ok else "second_no", id_, at); return yes(id_)

    def needs_why(s, by, id_, at):
        """Must this person say why before reading this ticket? Never for their own."""
        t = s.sees(by, id_); return bool(t) and s.strict["look_reason"] and t["helper"] != by and not any(x["what"] == "looked" and x["by"] == by and x["id"] == id_ and at - x["at"] <= R["strict"]["look_minutes"] for x in s.log)

    def look(s, by, id_, why, at):
        if not s.sees(by, id_): return no("not_found")
        if not s.needs_why(by, id_, at): return yes(id_)
        if not why.strip(): return no("no_reason")
        s.log.append({"at": at, "by": by, "what": "looked", "id": id_, "why": s.clean(why.strip())}); return yes(id_)

    def blank(s, t, gone):
        """Names and words of a ticket go; the figures stay. Gives the files that must be deleted too."""
        files, who = [m["file"]["id"] for m in t["messages"] if "file" in m], {t["customer"], *(w["who"] for w in t.pop("with", ()))}
        for i, m in enumerate(t["messages"]): s.seen.discard(m["origin"]); m.pop("file", None); m.update(who=gone if m["from"] == "customer" else m["who"], text="", origin=f"{gone}:{i}")
        t.pop("short", None)
        for a in t["asks"]: a["text"], a["answer"] = "", a["answer"] and "-"
        for x in t["steps"]: x["by"] = gone if x["by"] in who else x["by"]; x.pop("why", None)
        if t["review"]: t["review"]["text"] = ""
        t.update(customer=gone, name="", text="", said=""); t.pop("fields", None); t.pop("form", None); t.pop("plan", None); t.pop("goes", None); return files

    def forget(s, by, customer, at):
        """At the customer's own request: everything that names them goes, the figures stay."""
        if not s.may(by, "people"): return no("rights")
        mine = [t for t in s.tickets if customer and t["customer"] == customer]
        if any(s._is_open(t) for t in mine): return no("step")
        if not customer or customer.startswith("kept:") or not (mine or any(x["ticket"]["customer"] == customer for x in s.binned) or any(y["what"] == "customer" and y["who"] == customer for y in s.times) or any(w["who"] == customer for t in s.tickets for w in t.get("with", ()))): return no("not_found")
        if s.strict["second_person"]: return s._wait(by, "forget", customer, at)
        return yes("", files=s._forget(customer, by, at))
    def _forget(s, customer, by, at):
        out = s.unbin(lambda x: x["ticket"]["customer"] == customer); files = [f for t in s.tickets if t["customer"] == customer and not s._is_open(t) for f in s.blank(t, f"kept:{t['id']}")]
        s.forget_with(customer); s.times[:] = [y for y in s.times if not (y["what"] == "customer" and y["who"] == customer)]; s._did(by, "customer_forgotten", "", at); return [*files, *(f for x in out for f in x["files"])]

    # ---- what the business sets once for its whole desk
    def set_basic(s, by, what, value, at):
        B = R["basics"]
        if not s.may(by, "set_up"): return no("rights")
        if what == "open_days":
            if isinstance(value, bool) or value not in B["open_days"]: return no("time")
        elif what in ("undo", "files"):
            if isinstance(value, (bool, list)) or value not in B[what]: return no("time" if what == "undo" else "not_found")
        elif what == "signed_in":
            if not isinstance(value, bool): return no("not_found")
        elif what in ("words", "thanks"):
            value = list(dict.fromkeys(y for y in (" ".join(x.split()) for x in value) if y))
            if len(value) > B[f"{what}_max"]: return no("limit", limit=B[f"{what}_max"])
            if any(len(x) > B["word_max"] for x in value): return no("limit", limit=B["word_max"])
        elif what == "nets":
            value = [y for y in (x.strip().lower() for x in value) if y]
            if s.person(by)["role"] != "owner": return no("rights")
            if value and not has(s.tier, B["nets_from"]): return no("plan")
            if len(value) > B["nets_max"]: return no("limit", limit=B["nets_max"])
            if any(not net_of(x) for x in value): return no("net")
        else: return no("not_found")
        if s.basics[what] == value: return yes("")
        s.basics[what] = value; s._did(by, "basics_changed", what, at); return yes("")
    def may_send(s, who):
        """May this customer send a file? Somebody known only by an email address has not signed in."""
        f = s.basics["files"]; return f == "all" or (f == "signed" and who != "" and not who.startswith("mail-"))
    def from_here(s, address): return not s.basics["nets"] or not has(s.tier, R["basics"]["nets_from"]) or any(in_net(address, x) for x in s.basics["nets"])

    # ---- records of the business's own, such as a machine or a car
    def set_sort(s, by, id_, x, at):
        """x: name and fields, each {name, kind, choices}. A field that stays keeps its number, so what was filled in stays too."""
        G = R["things"]
        if not s.may(by, "set_up"): return no("rights")
        old = s._in(s.sorts, id_) if id_ else None; name = " ".join(x["name"].split()); rows = []
        if id_ and not old: return no("not_found")
        if not name: return no("empty")
        if any(y is not old and plain(y["name"]) == plain(name) for y in s.sorts): return no("same")
        if len(x["fields"]) > G["fields_max"]: return no("limit", limit=G["fields_max"])
        for f in x["fields"]:
            n = " ".join(f["name"].split()); c = list(dict.fromkeys(y.strip() for y in f.get("choices") or () if y.strip())) if f["kind"] == "choice" else []
            if f["kind"] not in G["kinds"]: return no("not_found")
            if not n or (f["kind"] == "choice" and len(c) < 2): return no("empty")
            if any(plain(y["name"]) == plain(n) for y in rows): return no("same")
            was = next((y for y in (old or {"fields": []})["fields"] if plain(y["name"]) == plain(n) and y["kind"] == f["kind"]), None); rows.append({"id": was["id"] if was else s._id("d"), "name": n, "kind": f["kind"], "choices": c})
        if not old: return no("limit", limit=G["sorts_max"]) if len(s.sorts) >= G["sorts_max"] else s._put(s.sorts, "r", {"name": name, "fields": rows}, by, "sort_added", at)
        old.update(name=name, fields=rows); keep = {f["id"]: f for f in rows}
        for y in s.things:
            if y["sort"] == id_: y["said"] = {k: v for k, v in y["said"].items() if k in keep and (keep[k]["kind"] != "choice" or v in keep[k]["choices"])}
        s._did(by, "sort_changed", id_, at); return yes(id_)
    def remove_sort(s, by, id_, at):
        if not s.may(by, "set_up"): return no("rights")
        x = s._in(s.sorts, id_)
        if not x: return no("not_found")
        return no("in_use") if any(y["sort"] == id_ for y in s.things) else s._drop(s.sorts, x, by, "sort_removed", at)
    def set_thing(s, by, id_, x, at):
        """x: sort, name and said, by the field's number. Whoever answers tickets may keep them."""
        G = R["things"]
        if not s.may(by, "answer"): return no("rights")
        old = s._in(s.things, id_) if id_ else None; sort = s._in(s.sorts, old["sort"] if old else x["sort"]); name = " ".join(x["name"].split()); said = {}
        if (id_ and not old) or not sort: return no("not_found")
        if not name: return no("empty")
        if any(y is not old and y["sort"] == sort["id"] and plain(y["name"]) == plain(name) for y in s.things): return no("same")
        for f in sort["fields"]:
            v = str(x["said"].get(f["id"], "")).strip()
            if not v: continue
            if not fits(f, v): return no("date" if f["kind"] == "day" else "field", by=f["id"])
            said[f["id"]] = s.clean(v[:G["text_max"]]) if f["kind"] == "text" else v
        if not old: return no("limit", limit=G["max"]) if len(s.things) >= G["max"] else s._put(s.things, "e", {"sort": sort["id"], "name": s.clean(name), "said": said}, by, "thing_added", at)
        old.update(name=s.clean(name), said=said); s._did(by, "thing_changed", id_, at); return yes(id_)
    def remove_thing(s, by, id_, at):
        """Tickets about it stay as they are, only without it."""
        if not s.may(by, "set_up"): return no("rights")
        x = s._in(s.things, id_)
        if not x: return no("not_found")
        for t in s.tickets:
            if t.get("thing") == id_: del t["thing"]
        return s._drop(s.things, x, by, "thing_removed", at)
    def about(s, by, id_, thing, at):
        """What a ticket is about; "" for nothing. For the team only."""
        t, bad = s._hand(by, id_)
        if bad: return bad
        if thing and not s._in(s.things, thing): return no("not_found")
        if t.get("thing", "") == thing: return yes(id_)
        if thing: t["thing"] = thing
        else: del t["thing"]
        t["steps"].append({"at": at, "by": by, "what": "about", "to": thing}); return yes(id_)
    def same_thing(s, by, id_):
        """The other tickets about the same record that this person may see, the newest first."""
        t = s.sees(by, id_)
        return [x["id"] for x in reversed(s.tickets) if x["id"] != id_ and x.get("thing") == t["thing"] and s.sees(by, x["id"])] if t and t.get("thing") else []

    # ---- a question that belongs to another business
    def offer(s, by, id_, to, name, at):
        """to: the other desk; name: how the customer knows that business. Nothing leaves before their yes."""
        t, bad = s._hand(by, id_)
        if bad: return bad
        if not has(s.tier, R["hand_over"]["from"]): return no("plan")
        if not to or not name.strip(): return no("empty")
        if t.get("goes") or t["main"] or any(x["main"] == id_ for x in s.tickets): return no("step")
        t["goes"] = {"to": to, "name": name.strip(), "by": by, "at": at}; t["steps"].append({"at": at, "by": by, "what": "offered"}); return yes(id_)
    def take_offer(s, by, id_, at):
        t, bad = s._hand(by, id_)
        if bad: return bad
        if not t.get("goes"): return no("step")
        del t["goes"]; t["steps"].append({"at": at, "by": by, "what": "offer_back"}); return yes(id_)
    def answer_offer(s, customer, id_, ok, at):
        """A yes gives what the other desk opens with, and solves this ticket; a no leaves everything here."""
        t = s.find(id_)
        if not t or t["customer"] != customer or not t.get("goes") or not s._is_open(t): return no("not_found")
        g = t.pop("goes"); t["steps"].append({"at": at, "by": customer, "what": "goes_yes" if ok else "goes_no"})
        if not ok: return yes(id_)
        if s._guided(t): t["guide"]["why"] = "solved"
        s._end(t, customer, at); return yes(id_, goes={"to": g["to"], "text": t["text"], "lang": t["lang"]})

    # ---- a problem the business knows about
    def set_known(s, by, id_, x, at):
        K = R["known"]; main = x.get("main") or ""; m = s.sees(by, main) if main else None
        if not s.may(by, "review"): return no("rights")
        if id_ and not s._in(s.known, id_): return no("not_found")
        text = {k: v.strip()[:K["text_max"]] for k, v in x["text"].items() if v.strip()}
        if not text: return no("empty")
        if main and (not m or m["main"] or not s._is_open(m)): return no("not_found")
        if main and not has(s.tier, "linked_tickets"): return no("plan")
        row = {"text": text, "main": main, "brand": x.get("brand") or ""}
        if not id_: return no("limit", limit=K["max"]) if len(s.known) >= K["max"] else s._put(s.known, "n", {**row, "at": at}, by, "known_added", at)
        s._in(s.known, id_).update(row); s._did(by, "known_changed", id_, at); return yes(id_)
    def drop_known(s, by, id_, at):
        if not s.may(by, "review"): return no("rights")
        x = s._in(s.known, id_); return s._drop(s.known, x, by, "known_removed", at) if x else no("not_found")
    def known_on(s, brand, lang):
        """For the top of the help page of one brand, in the customer's language."""
        return [{"id": k["id"], "text": answer_for(k["text"], lang, "") or next(iter(k["text"].values())), "at": k["at"]} for k in s.known if not k["brand"] or k["brand"] == brand]
    def me_too(s, customer, name, lang, known, at, brand=None, country=None):
        """The customer has it too: one ticket, tied to the main one, so the one answer reaches them as well."""
        k = s._in(s.known, known)
        if not k: return no("not_found")
        r = s.open(customer, name, "help_page", answer_for(k["text"], lang, "") or next(iter(k["text"].values())), lang, at, brand=brand, origin=f"known:{known}:{customer}", country=country); t = s.find(r["id"]) if r["ok"] else None
        if not t: return r
        if s._guided(t): s._guide_end(t, "joined", at)
        if k["main"] and not t["main"] and s._is_open(t) and t["customer"] == customer: t["main"] = k["main"]; t["steps"].append({"at": at, "by": customer, "what": "tied", "to": k["main"]})
        return r

    def clear(s, at):
        """Every day: solved tickets older than the business keeps, or than its plan holds, lose their names and words. A ticket keeps the time of the plan it was solved on,
        so moving down takes nothing away, and moving up gives more."""
        own, now = s.strict["keep_days"], limit(s.tier, "history_months")
        def days(t): was = t.get("keep", now); return min([x for x in (own, 0 if was is None or now is None else max(was, now) * 31) if x], default=0)
        def end(t): return s.find(t["merged"]) if t.get("merged") else t                                       # one put together with another goes when that one goes
        old = [t for t in s.tickets if not s._is_open(t) and (e := end(t))["solved"] is not None and not s._is_open(e) and days(e) and at - e["solved"] > days(e) * 1440 and not t["customer"].startswith("kept:")]
        return [{"id": t["id"], "files": s.blank(t, f"kept:{t['id']}")} for t in old] + s.unbin(lambda x: at - x["at"] > R["bin"]["days"] * 1440)
    # ---- not a real question: out of the lists, back again for some days
    def may_bin(s, by, id_):
        """Only before anybody answered, never one that others hang on."""
        t = s.sees(by, id_); return bool(t and s.may(by, "review") and s._is_open(t) and t["answered"] is None and not t["main"] and not t.get("merged") and not t["asks"] and not any(x["main"] == id_ or x.get("merged") == id_ for x in s.tickets))
    def bin_ticket(s, by, id_, at):
        t = s.sees(by, id_)
        if not t: return no("not_found")
        if not s.may(by, "review"): return no("rights")
        if not s.may_bin(by, id_): return no("step")
        s.tickets.remove(t); s.binned.append({"id": id_, "at": at, "by": by, "ticket": t}); s._did(by, "ticket_removed", t["ref"], at); return yes(id_)
    def put_ticket_back(s, by, id_, at):
        """Back in its place, with everybody free to take it again."""
        if not s.may(by, "review"): return no("rights")
        x = s._in(s.binned, id_)
        if not x: return no("not_found")
        s.binned.remove(x); t = x["ticket"]; s.tickets.insert(next((j for j, y in enumerate(s.tickets) if y["asked"] > t["asked"]), len(s.tickets)), t); s._did(by, "ticket_put_back", t["ref"], at); return yes(id_)
    def unbin(s, gone):
        out = [x for x in s.binned if gone(x)]; s.binned[:] = [x for x in s.binned if x not in out]; return [{"id": x["id"], "files": s.blank(x["ticket"], f"kept:{x['id']}")} for x in out]

    # ---- a business's own reports, the days to come and advice
    def _local(s, at): return at + s.hours[0]["cal"]["offset"]
    def _split(s, t, by):
        m = s._local(t["asked"])
        return t["helper"] or "" if by == "helper" else str(m % 1440 // 60) if by == "hour" else str((m // 1440 + 3) % 7 + 1) if by == "weekday" else t["lang"].split("-")[0] if by == "lang" else s._first(t) if by == "kind" else t[by]
    @staticmethod
    def _first(t): return next((x["was"] for x in t["steps"] if x.get("was")), t["kind"])     # what the customer asked about, also after it was passed on

    def set_report(s, by, id_, x, at):
        """Add a report (id empty) or change one."""
        r = R["reports"]
        if not s.may(by, "reports"): return no("rights")
        if not has(s.tier, "own_reports") or (x["every"] and not has(s.tier, "planned_reports")): return no("plan")
        had = s._in(s.reports, id_)
        if id_ and not had: return no("not_found")
        figures, to = [f for f in r["figures"] if f in x["figures"]], list(dict.fromkeys(x["to"]))
        if not x["name"].strip() or not figures or (x["every"] and not to): return no("empty")
        if x["split"] not in r["splits"] or x["every"] not in r["every"] or any(not s.may(p, "reports") for p in to): return no("not_found")
        if any(y is not had and plain(y["name"]) == plain(x["name"]) for y in s.reports): return no("same")
        if not had and len(s.reports) >= r["max"]: return no("limit", limit=r["max"])
        every = x["every"]; new = {"name": x["name"].strip(), "split": x["split"], "figures": figures, "every": every, "to": to if every else [], "sent": (had["sent"] if had and had["every"] == every else s._ended(every, at)[1]) if every else 0}
        if had: had.update(new); s._did(by, "report_changed", id_, at); return yes(id_)
        return s._put(s.reports, "r", new, by, "report_added", at)

    def remove_report(s, by, id_, at):
        if not s.may(by, "reports"): return no("rights")
        r = s._in(s.reports, id_); return s._drop(s.reports, r, by, "report_removed", at) if r else no("not_found")

    def rows(s, by, split, start, to):
        """The rows of a time split one way, the most tickets first; hours and weekdays in their own order."""
        if not s.may(by, "reports") or not has(s.tier, "own_reports"): return None
        m = {}
        for t in s.tickets:
            if not start <= t["asked"] < to: continue
            id_ = s._split(t, split); r = m.setdefault(id_, {"id": id_, **{k: 0 for k in ("tickets", "solved", "people", "first", "answered", "inTime", "again", "rated", "stars")}}); did = {x["what"] for x in t["steps"]}; back = "opened_again" in did
            r["tickets"] += 1; r["again"] += back
            if t["answered"] is not None: r["answered"] += 1; r["inTime"] += t["answered"] <= t["promise"]
            if t["stars"] is not None: r["rated"] += 1; r["stars"] += t["stars"]
            if t["solved"] is not None:
                r["solved"] += 1
                if not t["byAssistant"] and t["helper"]: r["people"] += 1; r["first"] += t["passed"] == 0 and not back and "back_in_line" not in did
        if split == "helper":
            for r in m.values():
                if r["rated"] < R["reports"]["smallest_group"]: r["stars"] = None
        return sorted(m.values(), key=(lambda r: int(r["id"])) if split in ("hour", "weekday") else lambda r: (-r["tickets"], r["id"]))

    def _ended(s, every, at):
        """The last full week (Monday first) or month before now, as local days."""
        d = s._local(at) // 1440
        if every == "week": e = d - (d + 3) % 7; return e - 7, e
        zero = dt.date(1970, 1, 1); this = (zero + dt.timedelta(d)).replace(day=1); return ((this - dt.timedelta(1)).replace(day=1) - zero).days, (this - zero).days

    def due_reports(s, at):
        """Planned reports whose time has ended and whose morning has come; each is given once, and not when there was nothing in it."""
        out, cal = [], s.hours[0]["cal"]
        if not has(s.tier, "planned_reports"): return out
        for r in s.reports:
            if not r["every"]: continue
            a, b = s._ended(r["every"], at)
            if b <= r["sent"] or s._local(at) < b * 1440 + cal["open"]: continue
            r["sent"] = b; start, till = a * 1440 - cal["offset"], b * 1440 - cal["offset"]; to = [p for p in r["to"] if s.may(p, "reports")]
            if to and any(start <= t["asked"] < till for t in s.tickets): out.append({"id": r["id"], "name": r["name"], "from": start, "till": till, "to": to})
        return out

    def forecast(s, by, at):
        """The next days, from the same weekday of the last weeks. None: not this person, not this plan, or too few weeks yet."""
        f = R["forecast"]
        if not s.may(by, "reports") or not has(s.tier, "forecast") or not s.tickets: return None
        off, today, n, hours = s.hours[0]["cal"]["offset"], s._local(at) // 1440, {}, [0] * 24; first = today
        for t in s.tickets:
            m = s._local(t["asked"]); d = m // 1440
            if d < today:
                first = min(first, d); n[d] = n.get(d, 0) + 1
                if d >= today - f["weeks"] * 7: hours[m % 1440 // 60] += 1
        weeks = min(f["weeks"], (today - first) // 7)
        if weeks < f["min_weeks"]: return None
        shut = lambda d: all((dt.date(1970, 1, 1) + dt.timedelta(d)).isoformat() in h["cal"]["holidays"] for h in s.hours); days = []
        for i in range(f["days"]):
            day = today + i; skip = i // 7; past = [n.get(d, 0) for d in (day - 7 * (skip + j) for j in range(1, weeks + 1)) if not shut(d)]
            expected = -(-sum(past) // len(past)) if past else 0; open_ = max(bizcal.minutes(h["cal"], day * 1440 - off, (day + 1) * 1440 - off) for h in s.hours)
            days.append({"day": day, "expected": expected, "low": min(past, default=0), "high": max(past, default=0), "people": -(-expected * f["minutes_each"] * 10_000 // (open_ * f["full_bp"])) if open_ else 0, "open": open_ > 0})
        return {"weeks": weeks, "days": days, "hour": hours.index(max(hours)), "have": len(s.people)}

    def advice(s, by, at):
        """What the last tickets say about the set-up, each with its figures; never about how well a person works."""
        a = R["advice"]
        if not s.may(by, "reports") or not has(s.tier, "routing_advice"): return None
        out, every = [], [t for t in s.tickets if at - a["days"] * 1440 <= t["asked"] <= at]; first = s._first
        add = lambda what, n, of, id_="", team="": out.append({"key": f"{what}:{id_}:{team}", "what": what, "n": n, "of": of, "id": id_, "team": team})
        for k in s.kinds:
            solved = [t for t in every if t["solved"] is not None and not t["byAssistant"] and first(t) == k["id"]]
            for m in s.teams:
                n = sum(t["team"] == m["id"] for t in solved)
                if m["id"] != k["team"] and n >= a["min"] and n * 10_000 >= len(solved) * a["team_bp"]: add("team", n, len(solved), k["id"], m["id"])
        general = sum(first(t) == "" for t in every)
        if general >= a["min"] and general * 10_000 >= len(every) * a["general_bp"]: add("general", general, len(every))
        for m in s.teams:
            own = [t for t in every if t["team"] == m["id"]]; cal = s._in(s.hours, m["hours"])["cal"]; n = sum(bizcal.minutes(cal, t["asked"], t["asked"] + 1) == 0 for t in own)
            if n >= a["min"] and n * 10_000 >= len(own) * a["outside_bp"]: add("hours", n, len(own), "", m["id"])
        speak, said = {x.split("-")[0] for p in s.people for x in p["langs"]}, {}
        for t in every:
            x = t["lang"].split("-")[0]
            if x not in speak: said[x] = said.get(x, 0) + 1
        for x, n in said.items():
            if n >= a["min"]: add("lang", n, len(every), x)
        for r in s.ready:
            if r["used"] >= a["ready_used"] and not any(plain(x) == plain(r["title"]) for p in s.articles for x in p["title"].values()): add("article", r["used"], 0, r["id"])
        f = a["first_time"]; late = [t for t in s.tickets if t["solved"] is not None and not t["byAssistant"] and at - f["days"] * 1440 < t["solved"] <= at]
        for by_ in ("country", "lang"):
            m = {}
            for t in late:
                k = t["lang"].split("-")[0] if by_ == "lang" else t.get("country") or ""
                if k: m.setdefault(k, []).append(t)
            for k, l in m.items():
                bad = [t for t in l if not s._first_time(t)]
                if len(l) < f["min_solved"] or f["goal_bp"] - (len(l) - len(bad)) * 10_000 // len(l) <= f["fall_bp"]: continue
                n = {}
                for t in bad: n[first(t)] = n.get(first(t), 0) + 1
                add("first", len(bad), len(l), f"{by_}:{k}", min(n, key=lambda y: (-n[y], y)))
        return sorted((x for x in out if not any(h["key"] == x["key"] and h["until"] > at for h in s.hushed)), key=lambda x: (-x["n"], x["key"]))

    def use_advice(s, by, key, at):
        """Yes to advice about a team: that kind of question goes there from now on. The other advice is done by hand."""
        x = next((y for y in s.advice(by, at) or [] if y["key"] == key and y["what"] == "team"), None)
        if not x: return no("not_found")
        k = s._in(s.kinds, x["id"]); return s.set_kind(by, k["id"], {"name": k["name"], "team": x["team"], "words": k["words"]}, at)

    def hush(s, by, key, at):
        """No: not said again for a while."""
        if not any(x["key"] == key for x in s.advice(by, at) or []): return no("not_found")
        s.hushed[:] = [h for h in s.hushed if h["key"] != key] + [{"key": key, "until": at + R["advice"]["hush_days"] * 1440}]; return yes()

    # ---- trying changes on a practice copy
    TRY = {re.sub(r"[A-Z]", lambda m: "_" + m[0].lower(), k): k for k in R["practice"]["steps"]}
    def _parts(s):
        """The set-up that decides where a ticket goes: what a practice copy holds."""
        return copy.deepcopy({**{k: getattr(s, k) for k in ("hours", "teams", "kinds", "rules")}, "people": [{"id": p["id"], "teams": p["teams"], "langs": p["langs"], "brands": p.get("brands"), "knows": p.get("knows")} for p in s.people]})
    def _give_parts(s, x, only=None):
        """These parts become the set-up; a rule keeps how often it ran, and one whose ready answer is gone is switched off."""
        x, runs = copy.deepcopy(x), {r["id"]: r["runs"] for r in s.rules}
        for r in x["rules"]:
            r["runs"] = runs.get(r["id"], r["runs"])
            if (r["then"] == "ready_answer" and not s._in(s.ready, r["value"])) or (r["then"] == "label" and not s._in(s.labels, r["value"])): r["on"] = False
        for k in ("hours", "teams", "kinds", "rules"): getattr(s, k)[:] = x[k]
        for y in x["people"]:
            p = s.person(y["id"])
            if not p or (only is not None and y["id"] not in only): continue
            p["teams"], p["langs"] = y["teams"], y["langs"]
            for k in ("brands", "knows"):
                if y[k]: p[k] = y[k]
                else: p.pop(k, None)
    def _try_desk(s):
        """A desk with the changed set-up and no ticket in it."""
        d = s.opened({"tier": s.tier, "n": s.practice["n"], "left": {}, "seen": [], "strict": s.strict, "people": s.people, "roles": s.roles, "ready": s.ready, "times": s.times}, s.mask); d._give_parts(s.practice["set"]); return d
    def _no_try(s, by): return no("rights") if not s.may(by, "set_up") else no("plan") if not has(s.tier, "try_changes") else None

    def try_start(s, by, at):
        """A new copy of the set-up as it is now; an older copy is left."""
        bad = s._no_try(by)
        if bad: return bad
        x = s._parts(); s.practice = {"by": by, "at": at, "tried": False, "base": x, "set": copy.deepcopy(x), "n": s.n}; s._did(by, "try_started", "", at); return yes()
    def try_step(s, by, step, args, at):
        """One change on the copy, under the same rules as on the desk itself. The time comes last; set_hours may name the hours too."""
        args = list(args)
        bad = s._no_try(by)
        if bad: return bad
        if not s.practice or step not in s.TRY: return no("step")
        d = s._try_desk(); r = getattr(d, step)(by, *(args[:2] + [at] + args[2:3] if step == "set_hours" else args + [at]))
        if r["ok"]: s.practice.update(set=d._parts(), n=d.n, tried=False)
        return r
    def try_stop(s, by, at):
        if not s.may(by, "set_up"): return no("rights")
        if not s.practice: return no("not_found")
        s.practice = None; s._did(by, "try_left", "", at); return yes()
    def try_changes(s):
        """What is different on the copy: which part, which one of it, and how."""
        out = []
        for part in ("people", "teams", "hours", "kinds", "rules") if s.practice else ():
            was, now = ([{k: v for k, v in x.items() if k != "runs"} for x in s.practice[w][part]] for w in ("base", "set"))
            for x in now:
                old = s._in(was, x["id"])
                if old != x: out.append({"part": part, "id": x["id"], "how": "changed" if old else "added"})
            out += [{"part": part, "id": x["id"], "how": "removed"} for x in was if not s._in(now, x["id"])]
        return out

    def _would(s, t):
        """Where this past ticket would go with this set-up, and what the customer would be told."""
        kind = s.kind_of(t["text"]); team = (s._in(s.kinds, kind) or {"team": s.teams[0]["id"]})["team"]; urgent = False
        for r in s.rules:
            if not r["on"] or r["when"] != "opened" or not s._rule_fits(r, {**t, "kind": kind, "team": team}, t["asked"]): continue
            if r["then"] == "team":
                team = r["value"]
                if (s._in(s.kinds, kind) or {"team": ""})["team"] != team: kind = ""
            elif r["then"] == "urgent": urgent = True
        promise = s.promise_for(team, t["asked"], t["customer"], t.get("country", "")); p = s.person(t["helper"]) if t["helper"] else None
        return {"team": team, "urgent": urgent, "wait": promise - t["asked"], "nobody": not s._who({**t, "team": team, "kind": kind, "kept": False}), "kept": t["answered"] is not None and t["answered"] <= promise,
                "right": t["solved"] is not None and p is not None and (team == t["team"] if s._in(s.teams, t["team"]) else team in p["teams"])}
    def try_run(s, by, at):
        """The past tickets of the desk through the set-up of now and through the copy. Writes nothing to any ticket."""
        bad = s._no_try(by); q = R["practice"]
        if bad or not s.practice: return bad or no("step")
        all_ = [t for t in s.tickets if t["text"] and at - q["days"] * 1440 <= t["asked"] <= at][-q["max"]:]; d = s._try_desk(); pairs = [(t, s._would(t), d._would(t)) for t in all_]; n = len(all_)
        def sums(i):
            f = lambda k: sum(p[i][k] for p in pairs); return {**{k: f(k) for k in ("right", "kept", "nobody", "urgent")}, "wait": (2 * f("wait") + n) // (2 * n) if n else 0}
        good = lambda x: (not x["nobody"], x["right"], x["kept"]); better = [t["id"] for t, a, b in pairs if good(b) > good(a)]; worse = [t["id"] for t, a, b in pairs if good(b) < good(a)]; s.practice["tried"] = True; s.practice["nobody"] = any(b["nobody"] and not a["nobody"] for _, a, b in pairs)
        return {"of": n, "solved": sum(t["solved"] is not None and s.person(t["helper"]) is not None for t in all_), "answered": sum(t["answered"] is not None for t in all_), "moved": sum(a["team"] != b["team"] for _, a, b in pairs), "now": sums(1), "then": sums(2), "better": len(better), "worse": len(worse), "good": better[-q["show"]:], "bad": worse[-q["show"]:]}

    def _swap(s, was, to, at):
        """From one set-up to another, only while the desk still is what the first one says; what somebody changed meanwhile is never lost."""
        now, bare = s._parts(), lambda x: {**{k: x[k] for k in ("hours", "teams", "kinds")}, "rules": [{k: v for k, v in r.items() if k != "runs"} for r in x["rules"]]}
        moved = [y["id"] for y in to["people"] if s._in(was["people"], y["id"]) != y]
        if bare(now) != bare(was) or any(s.person(i) and s._in(now["people"], i) != s._in(was["people"], i) for i in moved): return no("changed_since")
        s._give_parts(to, moved); s._settle(at); return None
    def _settle(s, at):
        """People and tickets never point at a team or a kind that is gone. An open ticket goes to the team its question belongs to now."""
        has_ = lambda rows, i: s._in(rows, i) is not None
        for p in s.people:
            p["teams"] = [x for x in p["teams"] if has_(s.teams, x)] or [s.teams[0]["id"]]
            if "knows" in p:
                p["knows"] = [x for x in p["knows"] if has_(s.kinds, x)]
                if not p["knows"]: del p["knows"]
        for t in s.tickets:
            if t["kind"] and not has_(s.kinds, t["kind"]): t["kind"] = ""
            if not s._is_open(t): continue
            if not has_(s.teams, t["team"]): t["team"] = (s._in(s.kinds, t["kind"]) or {"team": s.teams[0]["id"]})["team"]; t["steps"].append({"at": at, "by": "desk", "what": "moved", "to": t["team"]})
            for a in t["asks"]:
                if not a["answer"] and "person" not in a and not has_(s.teams, a["team"]): a["team"] = t["team"]
            p = s.person(t["helper"]) if t["helper"] else None
            if p and not t["kept"] and (t["team"] not in p["teams"] or ("brands" in p and t["brand"] not in p["brands"])): s._free(t, at, "helper_left")
    def go_live(s, by, at):
        """The copy becomes the set-up, after it was tried. What was there before is kept, so it can come back."""
        bad = s._no_try(by)
        if bad: return bad
        if not s.practice: return no("step")
        if not s.try_changes(): return no("empty")
        if not s.practice["tried"]: return no("not_tried")
        if s.practice.get("nobody"): return no("nobody")
        old = s._parts(); bad = s._swap(s.practice["base"], s.practice["set"], at)
        if bad: return bad
        s.n = max(s.n, s.practice["n"]); s.practice, s.before = None, {"by": by, "at": at, "old": old, "went": s._parts()}; s._did(by, "went_live", "", at); return yes()
    def take_back(s, by, at):
        if not s.may(by, "set_up"): return no("rights")
        if not s.before: return no("not_found")
        bad = s._swap(s.before["went"], s.before["old"], at)
        if bad: return bad
        s.before = None; s._did(by, "taken_back", "", at); return yes()

    def used(s, at, month_start):
        """What the month used, for the plan page and the owner's notice."""
        m = [t for t in s.tickets if month_start <= t["asked"] <= at]
        return {"helpers": len(s.people), "tickets_a_month": len(m), "assistant_solves_a_month": sum(t["byAssistant"] for t in m), "teams": len(s.teams), "calendars": len(s.hours), "ready_answers": len(s.ready), "articles": len(s.articles), "rules": len(s.rules) + len(s.guides), "brands": len({t["brand"] for t in s.tickets})}

    def take_data(s, by, at):
        """Everything the business wrote and received, for the owner, on every plan."""
        if not s.may(by, "take_data"): return None
        if s.strict["second_person"]:
            w = next((w for w in s.waits if w["what"] == "take_data" and w["by"] == by and w["yes"] and w["till"] >= at), None)
            if not w: return None
            s.waits.remove(w)
        s._did(by, "data_taken", "", at); return copy.deepcopy({"made": at, **{k: getattr(s, k) for k in ("basics", "known", "sorts", "things", "blocks", "links", "pages", "binned", "quicks", "hours", "teams", "people", "kinds", "ready", "articles", "rules", "guides", "tickets", "reports", "times", "views", "partners", "labels", "fields", "sections", "breaks", "whys", "marks", "starts")}})

    def finding(s, id_, at):
        """How the search for a person stands for this ticket, for the ring round the business's logo (chat register, identity.finding). "": nothing is
        being looked for and nobody is there now, so the page says only the promised time. Never says somebody is there who is not."""
        t = s.find(id_)
        if not t: return {"state": ""}
        if not s._is_open(t): return {"state": "solved"}
        if s._later(t, at) or s._guided(t): return {"state": ""}
        cal = s._of(t)[1]; p = s.person(t["helper"]) if t["helper"] else None; free = lambda x: x["online"] and "lost" not in x
        nobody = lambda: {"state": "closed", "opens": bizcal.add(cal, at, 1) - 1} if bizcal.minutes(cal, at, at + 1) == 0 else {"state": ""}
        if p:
            if "lost" in p: return {"state": "back", "name": p["name"]}
            if not p["online"]: return nobody()
            said = any(m["from"] == "helper" and m["who"] == p["id"] for m in t["messages"]); return {"state": "reading" if not said else "supervisor" if t["kept"] else "online", "name": p["name"]}
        if not any(free(x) for x in s._who(t)): return nobody()
        last = t["steps"][-1]
        if last["what"] == "back_in_line" and last.get("why") == "helper_lost":
            g = [x["to"] for x in t["steps"] if x["what"] == "given" and x.get("to")]; h = s.person(g[-1]) if g else None
            if h and h["name"]: return {"state": "lost", "name": h["name"]}
        if last["what"] == "passed": return {"state": "team", "team": (s._in(s.teams, t["team"]) or {"name": ""})["name"]}
        return {"state": "next" if s.line(t["team"], at)[0] is t else "looking"}
    def for_customer(s, customer, id_):
        """What a customer sees of their own ticket: no notes, no reasons between staff, no other customer."""
        t = s.find(id_)
        if not s._with_them(t, customer): return None
        h = s.person(t["helper"]) if t["helper"] else None
        return {"ref": t["ref"], "step": t["step"], **({"norate": True} if t.get("norate") and t["stars"] is None else {}), **({"with": x} if (x := [{"name": w["name"], "yes": w["yes"], **({"left": True} if w.get("left") else {}), **({"as": w["as"]} if customer in (t["customer"], w["who"]) else {})} for w in t.get("with", ()) if w["name"] or customer == t["customer"]]) else {}), **({"merged": s.find(t["merged"])["ref"]} if t.get("merged") else {}), "helper": h["name"] if h else "", "promise": t["promise"], **({"word": t["word"]["until"]} if t.get("word") else {}), **({"again": t["due"]["at"]} if "due" in t and s._is_open(t) and not t["due"].get("told") else {}), **({"time": t["time"]["at"]} if t.get("time") and t["time"]["who"] and t["step"] == "waiting" else {}), **({"guide": {"step": s._guide_text(x, t["lang"]) if (x := s._guide_step(t)) else "", "ask": x["ask"] if x else True, "did": list(t["guide"]["did"]), "of": t["guide"]["of"], **{k: copy.copy(t["guide"][k]) for k in ("on", "noes") if k in t["guide"]}}} if s._guided(t) else {"handed": True} if t.get("guide") and t["step"] == "waiting" else {}), **({"form": {"name": t["form"]["name"], "asks": copy.deepcopy(t["form"]["asks"])}} if t["customer"] == customer and "form" in t and "done" not in t["form"] and s._is_open(t) else {}), **({"goes": {"name": t["goes"]["name"], "text": t["text"]}} if t["customer"] == customer and t.get("goes") and s._is_open(t) else {}), "messages": copy.deepcopy([m for m in t["messages"] if m["from"] != "note" and ("file" not in m or m["from"] == "customer" or m["file"]["state"] in SEEN)])}
