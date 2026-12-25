"""A business's own help desk in the cloud (SUPPORT, owner locked 2026-12-25): one desk for each business that uses LynkSupport for its own
customers, on the engine core/own_help.py, the same as the app's (ts/src/ownhelp.ts), and on its plan (core/support_plan.py).

Rules kept here: the names and words of customers live only in the vault, never in the log, which says only which ticket moved and how; a helper is
someone the business gave that work, and their role in the desk is the desk's own; a customer reads and writes only their own tickets, and is never
refused because of a plan; a business that leaves takes everything with it, and a person who asks to be forgotten leaves only the figures."""
import json
import time

from core import support_plan as SP
from core.chat import mask
from core.own_help import OwnHelp, no, way

STREAM = "_own_help"
minute = lambda t: int(t // 60)
# The steps that belong to the desk's people; each is one step of the engine, in the same order of arguments.
STAFF = ("add_hours", "set_hours", "remove_hours", "add_team", "set_team", "remove_team", "set_times", "add_person", "set_person", "set_role", "remove_person", "add_kind", "set_kind", "remove_kind", "add_ready", "set_ready", "remove_ready",
         "approve_ready", "add_article", "set_article", "remove_article", "show_article", "add_rule", "set_rule", "remove_rule", "switch_rule", "take", "note", "wait_for", "solve", "pass_on", "ask", "answer_ask", "tie", "untie", "answer_all")
MOVES = ("remove_person", "set_person", "pass_on", "remove_kind")         # after these a waiting ticket may have somebody new


class OwnHelpDesks:
    def __init__(s, p, code_words=()):
        s.p, s.db, s.words, s.signed, s.desks, s.last = p, p.c.store.db, tuple(code_words), (), {}, {}
        s.db.execute("create table if not exists own_help(business text primary key, ref text)")
        s.db.execute("create table if not exists own_help_tickets(business text, ticket text, n int, ref text, primary key(business, ticket))"); s.db.commit()

    # ---- kept
    def _clean(s, text): return mask(text, s.words)["text"]
    def _ref(s, business): return lambda: s.p.ids.assign("CASE", None)

    def tier(s, business):
        """The business's plan of LynkSupport. Until its prices are in billing every desk is on Free."""
        from services.billing import FAMILIES
        return s.p.billing.tier(business, "lynksupport") if "lynksupport" in FAMILIES else "free"

    def start(s, business, owner, name, langs, team, hours, offset, now=None):
        """The owner opens the desk with its first team and its usual hours. Opening it again changes nothing."""
        if s.p.shared.role(business, owner) != "owner": raise PermissionError("only the owner opens the business's help desk")
        if s.of(business): return s.of(business)
        d = s.desks[business] = OwnHelp(s.tier(business), {"id": owner, "name": name, "langs": list(langs)}, {"team": team, "hours": hours, "offset": offset}, s._clean, s._ref(business))
        s._keep(business, "desk_opened", "", now); return d

    def of(s, business):
        """The business's desk, on the plan it has now, or None when it never opened one."""
        d = s.desks.get(business)
        if not d:
            r = s.db.execute("select ref from own_help where business=?", (business,)).fetchone()
            if not r: return None
            rows = [json.loads(s.p.vault.get(ref)) for (ref,) in s.db.execute("select ref from own_help_tickets where business=? order by n", (business,))]
            d = s.desks[business] = OwnHelp.opened({**json.loads(s.p.vault.get(r[0])), "tickets": rows, "seen": [m["origin"] for t in rows for m in t["messages"]]}, s._clean, s._ref(business))
            s.last[business] = {t["id"] for t in rows if d._is_open(t)}
        d.tier = s.tier(business); return d

    def _keep(s, business, what, ticket, now=None, every=False):
        """Kept after every step: the set-up, and the tickets that can have changed (open now, open before, or the one named). The log hears which
        ticket and which step, never a name or a word."""
        d = s.desks[business]; before = s.last.get(business, set()); put = lambda subject, x: (s.p.vault.delete_subject(subject), s.p.vault.put(subject, "note", json.dumps(x, ensure_ascii=False)))[1]
        s.db.execute("insert or replace into own_help values(?,?)", (business, put(f"own_help:{business}", d.set_up())))
        for n, t in enumerate(d.tickets):
            if every or d._is_open(t) or t["id"] in before or t["ref"] == ticket: s.db.execute("insert or replace into own_help_tickets values(?,?,?,?)", (business, t["id"], n, put(f"own_help:{business}:{t['id']}", t)))
        s.db.commit(); s.last[business] = {t["id"] for t in d.tickets if d._is_open(t)}
        s.p.c.store.append(STREAM, "server", "own_help.step", {"business": business, "what": what, "ticket": ticket, "at": time.time() if now is None else now})

    def _desk(s, business):
        d = s.of(business)
        if not d: raise KeyError("this business has no help desk")
        return d
    def _number(s, d, id_): t = d.find(id_) if isinstance(id_, str) else None; return t["ref"] if t else ""

    # ---- the people of the desk
    def do(s, business, by, step, *args, now=None):
        """One step by a person of the desk. The desk itself says who may do what; a refusal changes and logs nothing."""
        if step not in STAFF: raise ValueError("there is no such step")
        d, at = s._desk(business), minute(time.time() if now is None else now)
        r = getattr(d, step)(by, *args, at)
        if r["ok"]:
            if step in MOVES: d.assign(at)
            s._keep(business, step, s._number(d, args[0]) if args else s._number(d, r.get("id")), now, step == "remove_kind")
        return r

    def say(s, business, by, ticket, text, read, origin=None, now=None):
        d, at = s._desk(business), minute(time.time() if now is None else now); had = origin in d.seen; r = d.say(by, ticket, text, at, read, origin)
        if r["ok"] and not had: s._keep(business, "answered", s._number(d, ticket), now)
        return r
    def review(s, business, by, ticket, good, text="", now=None):
        d = s._desk(business); r = d.review(by, ticket, good, text)
        if r["ok"]: s._keep(business, "reviewed", s._number(d, ticket), now)
        return r
    def on_shift(s, business, by, on, now=None):
        """Only a person puts themself on or off. Who comes on gets what waits for them."""
        d, at = s._desk(business), minute(time.time() if now is None else now); r = d.set_online(by, bool(on), at)
        if r["ok"]: d.assign(at); s._keep(business, "on_shift" if on else "off_shift", "", now)
        return r
    def mine(s, business, by, now=None):
        """What this person works on: their own, the line of their teams, what other teams asked, and for a lead what to read."""
        d, at = s._desk(business), minute(time.time() if now is None else now); p = d.person(by)
        if not p: raise PermissionError("this person does not work at this desk")
        teams = [t["id"] for t in d.teams if t["id"] in p["teams"] or d.may(by, "review")]
        return {"yours": [t["id"] for t in d.tickets if t["helper"] == by and d._is_open(t)], "waiting": [t["id"] for m in teams for t in d.line(m, at) if d.sees(by, t["id"])], "asked": [(t["id"], a["id"]) for t, a in d.asked_of(by)], "to_read": [t["id"] for t in d.to_review(by)]}
    def report(s, business, by, start, to): return s._desk(business).report(by, minute(start), minute(to))

    def take_data(s, business, by, now=None):
        d = s._desk(business); x = d.take_data(by, minute(time.time() if now is None else now))
        if x is None: raise PermissionError("only an owner takes the desk's data")
        s._keep(business, "data_taken", "", now); return x

    # ---- its customers
    def ask(s, business, customer, name, text, lang, how="chat", brand=None, kind=None, origin=None, now=None):
        """A customer asks, with the time they will be answered by. A way in that the plan or a provider does not have yet says so."""
        bad = way(s.tier(business), how, s.signed)
        if bad: return no(bad)
        d, at = s._desk(business), minute(time.time() if now is None else now); had = len(d.tickets); r = d.open(customer, name, how, text, lang, at, brand, kind, origin)
        if r["ok"] and len(d.tickets) > had: d.assign(at); s._keep(business, "opened", s._number(d, r["id"]), now)
        return {**r, "promise": d.find(r["id"])["promise"] * 60} if r["ok"] else r
    def write(s, business, customer, ticket, text, origin=None, now=None):
        d, at = s._desk(business), minute(time.time() if now is None else now); had = origin in d.seen; r = d.write(customer, ticket, text, at, origin)
        if r["ok"] and not had: d.assign(at); s._keep(business, "customer_wrote", s._number(d, r["id"]), now)
        return r
    def rate(s, business, customer, ticket, stars, said="", now=None):
        d = s._desk(business); r = d.rate(customer, ticket, stars, said)
        if r["ok"]: s._keep(business, "rated", s._number(d, ticket), now)
        return r
    def seen_by_customer(s, business, customer): d = s._desk(business); return [{"id": t["id"], **d.for_customer(customer, t["id"])} for t in d.tickets if t["customer"] == customer]
    def search(s, business, text, lang): return [{"id": a["id"], "title": a["title"], "text": a["text"]} for a in s._desk(business).search(text, lang)]

    def forget(s, customer, now=None):
        """A person asks to be forgotten: their name and words leave every business's desk; the ticket stays for the figures only."""
        n = 0
        for (business,) in s.db.execute("select business from own_help").fetchall():
            d = s.of(business); had = [t for t in d.tickets if t["customer"] == customer]
            for t in had:
                gone = f"forgotten:{t['id']}"; t.update(customer=gone, name="", text="", said="")
                for i, m in enumerate(t["messages"]): d.seen.discard(m["origin"]); m.update(who=gone if m["from"] == "customer" else m["who"], text="", origin=f"{gone}:{i}")
                for a in t["asks"]: a["text"], a["answer"] = "", a["answer"] and "-"
                for x in t["steps"]: x["by"] = gone if x["by"] == customer else x["by"]; x.pop("why", None)
                if t["review"]: t["review"]["text"] = ""
            if had: s._keep(business, "customer_forgotten", "", now, True); n += len(had)
        return n

    # ---- every minute
    def businesses(s): return [b for (b,) in s.db.execute("select business from own_help").fetchall()]
    def tick(s, business, now):
        """Waiting tickets find a person who came free, long-solved ones close, and each ticket that is nearly late is told once to a lead."""
        d, at = s.of(business), minute(now)
        if not d: return []
        given, closed, late = d.assign(at), d.close(at), d.tick(at)
        for id_ in late:
            t = d.find(id_); to = [t["helper"]] if t["helper"] else []
            s.p.c.store.append(business, "server", "AlertSent", {"kind": "own_help_late", "ref": t["ref"], "detail": {"to": to + [p["id"] for p in d.people if d.may(p["id"], "review") and p["id"] not in to]}, "by_automation": "own-help-late"})
        if given or closed or late: s._keep(business, "minute", "", now, bool(closed))
        return [s._number(d, x) for x in late]


def register(flow, p):
    k = p.own_help

    def late(f, m, pl, now):
        refs = k.tick(m, now); return {"tickets": refs, "why": "a customer's ticket is nearly late"} if refs else None
    flow.handle("own-help-late", late)
