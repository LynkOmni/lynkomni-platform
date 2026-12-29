"""LynkSupport on a basic phone, the cloud's side (SUPPORT; core/support_phone.py is the menu). One session is one call, one USSD session or one text message.
It belongs to the person the phone's number is confirmed for. The same session serves LynkOmni's own support and a business's own help desk, on every plan.

Rules kept here: what a person writes lives only in the vault, with card numbers and codes covered; a repeated message of the network never asks twice; a ticket is
read only after the account PIN; nothing is sent by text message, the answer waits in the menu. It stays off until a gateway is signed (ledger ussd_gateway)."""
import json
import time

from core.own_help import no_signs
from core import bizcal, support_phone as P, support_route as SR
from core.chat import mask

FAST = SR.REG["fast_topics"]
KEEP = 20                                          # tickets one phone lists, the newest first


class LynkOmniDesk:
    """LynkOmni's own support: its ticket is the support conversation (services/support.py); the words of basic phones are kept here."""
    name, fast = "LynkSupport", FAST

    def __init__(s, p):
        s.p, s.db = p, p.c.store.db
        s.db.execute("create table if not exists support_phone(conv text, n integer primary key autoincrement, who text, ref text, at int, key text unique)"); s.db.execute("create table if not exists support_phone_of(conv text primary key, person text, promise int)")
    def topics(s, say): return [(x, say(f"sup_t_{x}")) for x in P.TOPICS]
    def stops(s, say): return [(x, say(f"sup_st_{x}")) for x in SR.R["stops"]]
    def _put(s, conv, who, text, now, key):
        if text and not s.db.execute("select 1 from support_phone where key=?", (key,)).fetchone(): s.db.execute("insert into support_phone(conv,who,ref,at,key) values(?,?,?,?,?)", (conv, who, s.p.vault.put(conv, "support_words", mask(text, ())["text"]), int(now), key)); s.db.commit()
    def words(s, conv): return [{"who": w, "text": s.p.vault.get(r), "at": at} for w, r, at in s.db.execute("select who,ref,at from support_phone where conv=? order by n", (conv,))]
    def ask(s, person, topic, stops, text, lang, country, key, now, signed_in=True):
        """signed_in: the person's own confirmed phone or account; someone who wrote by email is not (services/support_mail.py)."""
        had = s.db.execute("select conv,promise from support_phone_of where conv=(select conv from support_phone where key=?)", (key,)).fetchone()
        if had: return {"number": s._no(had[0]), "by": had[1]}
        conv = s.p.support.open_conversation(person, topic, lang, account=person if signed_in else None, authenticated=signed_in, case_id=s.p.support.open_case(person, topic), now=now, country=country); desk = SR.desk(topic)
        cal = SR.REG["calendars"][next(x["calendar"] for x in SR.REG["desks"] if x["id"] == desk)]; n = SR.REG["fast_targets" if topic in FAST else "targets"]; n = n["reply"] if topic in FAST else n[SR.REG["levels"][s.p.support.priority_for(person)]]["reply"]
        by = bizcal.add(cal, int(now // 60), n) * 60; s.db.execute("insert into support_phone_of values(?,?,?)", (conv, person, by)); s._put(conv, "person", text or f"({topic}{', ' + stops if stops else ''})", now, key); return {"number": s._no(conv), "by": by}
    def _no(s, conv): return s.p.support.get(conv)["case_id"]
    def answer(s, agent, conv, text, now=None):
        """The helper who has the ticket answers; the person hears it when they dial again, and by their own ways or by email (services/support_mail.py)."""
        c = s.p.support.get(conv)
        if c["owner"] != agent: raise PermissionError("only the responsible agent can act")
        if not text.strip(): raise ValueError("write the text first")
        now = time.time() if now is None else now; s._put(conv, agent, text.strip(), now, f"{agent}:{conv}:{now}")
        if c["state"] in ("assigned", "in_progress", "transferred"): s.p.support._state(conv, "pending_customer")
        s.p.support_mail.tell(conv, now)
    def mine(s, person, say):
        out = []
        for conv, by in s.db.execute("select conv,promise from support_phone_of where person=? order by rowid desc limit ?", (person, KEEP)).fetchall():
            c, all_ = s.p.support.get(conv), s.words(conv); said = next((x for x in reversed(all_) if x["who"] != "person"), None); st = c["state"]
            step = "resolved" if st == "resolved" else "closed" if st == "closed" else "waiting_for_you" if st == "pending_customer" else "with" if c["owner_kind"] == "agent" else "received"
            out.append({"id": conv, "number": s._no(conv), "about": say(f"sup_t_{c['category']}"), "step": say(f"sup_s_{step}"), "by": None if said or st in ("resolved", "closed") else by, "who": s.name, "said": no_signs(said["text"]) if said else "", "may": "again" if st == "resolved" else "" if st == "closed" else "answer"})
        return out
    def say(s, person, conv, text, key, now):
        if not s.db.execute("select 1 from support_phone_of where conv=? and person=?", (conv, person)).fetchone(): return False
        s._put(conv, "person", text, now, key)
        if s.p.support.get(conv)["state"] in ("pending_customer", "resolved"): s.p.support._state(conv, "in_progress")
        return True


class BusinessDesk:
    """A business's own help desk (services/own_help.py): the menu is its help page by phone, so it is there on every plan."""
    fast = ()

    def __init__(s, p, business, name): s.p, s.b, s.name = p, business, name
    def _d(s): return s.p.own_help._desk(s.b)
    def topics(s, say): return [(k["id"], k["name"]) for k in s._d().kinds] + [("", say("sup_t_general"))]
    def stops(s, say): return []
    def ask(s, person, topic, stops, text, lang, country, key, now):
        kind = next((k for k in s._d().kinds if k["id"] == topic), None); r = s.p.own_help.ask(s.b, person, "", text or (kind["name"] if kind else "?"), lang, how="help_page", kind=topic or None, origin=key, now=now, country=country)
        return {"number": s._d().find(r["id"])["ref"], "by": r["promise"]} if r["ok"] else None
    def mine(s, person, say):
        steps, out, d = {"solved": "resolved", "closed": "closed", "for_customer": "waiting_for_you", "with_helper": "with"}, [], s._d()
        for t in [x for x in reversed(d.tickets) if x["customer"] == person][:KEEP]:
            said = next((m for m in reversed(t["messages"]) if m["from"] in ("helper", "assistant") and "file" not in m), None); done = t["step"] in ("solved", "closed"); k = next((x["name"] for x in d.kinds if x["id"] == t["kind"]), None)
            out.append({"id": t["id"], "number": t["ref"], "about": k or say("sup_t_general"), "step": say(f"sup_s_{steps.get(t['step'], 'received')}"), "by": None if said or done else t["promise"] * 60, "who": s.name, "said": no_signs(s.p.own_help.in_theirs(t, said, s.b)) if said else "", "may": {"solved": "again", "closed": ""}.get(t["step"], "answer")})
        return out
    def say(s, person, ticket, text, key, now): return s.p.own_help.write(s.b, person, ticket, text, origin=key, now=now)["ok"]


class PhoneHelp:
    """One session. `say(key)` gives the person's language, `clock(seconds)` a time in their own country, `pin(typed)` is the account's own check (ok, duress, wrong
    or locked) and `key` is the network's name for this session, so a repeated message changes nothing."""
    def __init__(s, desk, person, lang, country, say, clock, pin, key, now=time.time):
        s.desk, s.person, s.lang, s.country, s.words, s.clock, s.pin, s.key, s.now = desk, person, lang, country, say, clock, pin, key, now; s.state, s.ended, s.sent, s.left, s.duress = P.start(), False, {"number": "", "by": ""}, 0, False
    def _tickets(s): return [{**x, "by": s.clock(x["by"]) if x["by"] else ""} for x in s.desk.mine(s.person, s.words)]
    def _pin(s, typed): r = s.pin(typed); r, s.left = r if isinstance(r, tuple) else (r, s.left); return r
    def ctx(s): return {"name": s.desk.name, "topics": s.desk.topics(s.words), "stops": s.desk.stops(s.words), "fast": list(s.desk.fast), "tickets": s._tickets, "sent": s.sent, "left": s.left, "pin": s._pin}
    def page(s): return P.page(s.state, s.ctx())
    def _ask(s, topic, stops, text):
        r = s.desk.ask(s.person, topic, stops, text, s.lang, s.country, f"{s.key}:ask", s.now()); s.sent = {"number": r["number"], "by": s.clock(r["by"])} if r else s.sent; return bool(r)
    def reply(s, text):
        if s.ended: return s.page()
        s.state, s.ended, a = P.step(s.state, text, s.ctx()); a = a or {}
        if a.get("duress"): s.duress = True                     # the gateway raises the silent alert; the page looks like any other
        if "ask" in a: s._ask(a["ask"]["topic"], a["ask"]["stops"], a["ask"]["text"])
        elif "say" in a: s.desk.say(s.person, a["say"], a["text"], f"{s.key}:{a['say']}", s.now())
        elif "again" in a: s.desk.say(s.person, a["again"], s.words("spc_not_solved"), f"{s.key}:{a['again']}", s.now())
        return s.page()
    def sms(s, text):
        """One text message in, one page out. It never repeats a word of a ticket: a text stays on the phone for everyone to read."""
        a = P.parse_sms(text)
        if a is None: return [("spc_sms_help", {})]
        if "ask" in a: s._ask("general", "", a["ask"]); s.state = {**P.start(), "screen": "sent"}; return s.page()
        x = next((x for x in s._tickets() if x["may"] == "answer" or "where" in a), None)
        if not x: return [("spc_none", {})]
        if "say" in a: s.desk.say(s.person, x["id"], a["say"], f"{s.key}:{x['id']}", s.now()); s.state = {**P.start(), "screen": "saved"}; return s.page()
        return [("spc_ticket", {"number": x["number"], "step": x["step"]})]
