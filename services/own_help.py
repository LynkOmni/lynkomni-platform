"""A business's own help desk in the cloud (SUPPORT, owner locked 2026-12-25): one desk for each business that uses LynkSupport for its own
customers, on the engine core/own_help.py, the same as the app's (ts/src/ownhelp.ts), and on its plan (core/support_plan.py).

Rules kept here: the names and words of customers live only in the vault, never in the log, which says only which ticket moved and how; a helper is
someone the business gave that work, and their role in the desk is the desk's own; a customer reads and writes only their own tickets, and is never
refused because of a plan; a business that leaves takes everything with it, and a person who asks to be forgotten leaves only the figures."""
import json
import re
import time

from core import own_look as OL, own_move as OM, support_plan as SP, support_route
from core.chat import mask
from core.own_help import R, OwnHelp, no, way
from services.contact_centre import cleared

STREAM = "_own_help"
REMIND = support_route.R["choose_time"]["remind_minutes"]
APP = "app"
SAYS = {"empty": "write the text first", "plan": "opening tickets from an app comes with the Max plan of LynkSupport", "limit": "the business's plan holds no more", "not_found": "there is no such record", "step": "this ticket is not open"}
minute = lambda t: int(t // 60)
# The steps that belong to the desk's people; each is one step of the engine, in the same order of arguments.
STAFF = ("add_hours", "set_hours", "remove_hours", "add_team", "set_team", "remove_team", "set_times", "add_person", "set_person", "set_role", "remove_person", "add_kind", "set_kind", "remove_kind", "add_ready", "set_ready", "remove_ready",
         "approve_ready", "add_article", "set_article", "approve_article", "put_back", "plan_article", "set_news", "file_article", "no_rating", "set_page", "remove_page", "set_short", "bin_ticket", "put_ticket_back", "set_section", "remove_section", "set_label", "remove_label", "set_break", "remove_break", "take_break", "set_why", "remove_why", "set_mark", "remove_mark", "mark", "set_start", "remove_start", "step_done", "for_kinds", "set_basic", "set_known", "drop_known", "forget", "set_sort", "remove_sort", "set_thing", "remove_thing", "about", "take_offer", "edit_note", "pin", "set_link", "remove_link", "set_quiet", "set_again", "follow", "read_news", "set_quick", "set_about", "set_top", "set_also", "set_olds", "move_rule", "remove_quick", "do_quick", "set_readers", "set_check", "still_right", "flag", "set_block", "remove_block", "drop_article_file", "set_idle", "rule_back", "drop_form", "read_named", "hide", "label", "set_field", "remove_field", "fill", "set_most", "remove_article", "show_article", "add_rule", "set_rule", "remove_rule", "switch_rule", "set_report", "remove_report", "use_advice", "hush", "set_own_role", "remove_own_role", "set_sign_in", "remove_sign_in", "set_strict", "ask_data", "agree", "look", "try_start", "try_step", "try_stop", "go_live", "take_back", "take", "note", "wait_for", "solve", "pass_on", "ask", "answer_ask", "tie", "untie", "set_urgent", "change", "set_aside", "merge", "many", "set_macro", "answer_all", "set_time", "remove_time", "set_view", "remove_view", "ask_expert", "ask_yes", "say_yes", "drop_ask", "add_partner", "remove_partner", "away", "give_word", "split", "keep_from", "set_guide", "switch_guide", "remove_guide")
MOVES = ("change", "many", "do_quick", "remove_person", "set_person", "set_role", "set_own_role", "pass_on", "remove_kind", "go_live", "take_back", "bin_ticket", "put_ticket_back", "away", "keep_from", "set_guide", "switch_guide", "remove_guide")         # after these a waiting ticket may have somebody new


def about(text, most=155):
    """The first words of an article without its signs, for the description search engines show."""
    text = re.sub(r"^\|[\s:|-]+\|$", "", text, flags=re.M); text = re.sub(r"^\|(.+)\|$", lambda m: m[1].replace("|", " "), text, flags=re.M)
    x = " ".join(re.sub(r"\[\[[0-9]+\]\]|^#+ |^- |^[0-9]+\. |\*\*", " ", re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", text), flags=re.M).split())
    return x if len(x) <= most else x[:most].rsplit(" ", 1)[0].rstrip(".,;:") + "…"


class OwnHelpDesks:
    def __init__(s, p, code_words=()):
        s.p, s.db, s.words, s.signed, s.desks, s.last, s.about, s.told, s.placed = p, p.c.store.db, tuple(code_words), (), {}, {}, {}, {}, {}
        s.clock = time.time
        from services.own_help_mail import OwnHelpMail
        s.mail = OwnHelpMail(s)
        s.db.execute("create table if not exists own_help_past(business text primary key, ref text)"); s.db.execute("create table if not exists own_help(business text primary key, ref text)"); s.db.execute("create table if not exists own_help_trial(business text primary key, until real)")
        s.db.execute("create table if not exists own_help_tickets(business text, ticket text, n int, ref text, primary key(business, ticket))"); s.db.execute("create table if not exists own_help_in(business text, person text, until real, primary key(business, person))"); s.db.execute("create table if not exists own_help_refs(ref text primary key, business text)"); s.db.commit()

    # ---- kept
    def _clean(s, text): return mask(text, s.words)["text"]
    def _ref(s, business): return lambda: s.p.ids.assign("CASE", None)

    def tier(s, business):
        """The business's plan of LynkSupport. Until its prices are in billing every desk is on Free."""
        from services.billing import FAMILIES
        own = s.p.billing.tier(business, "lynksupport") if "lynksupport" in FAMILIES else "free"
        return SP.PLANS["trial"]["tier"] if own in ("free", "plus") and s.trial_until(business) > s.clock() else own
    def trial_until(s, business): r = s.db.execute("select until from own_help_trial where business=?", (business,)).fetchone(); return r[0] if r else 0
    def start_trial(s, business, by, now=None):
        """The days of Pro to try, once for each business, asked for by its owner. Nothing is charged, and at the end the desk goes back to its own plan by itself with nothing deleted."""
        s._inside(business, by, now); d, now = s._desk(business), s.clock() if now is None else now
        if not d.may(by, "people"): return no("rights")
        if s.trial_until(business): return no("same")
        if s.tier(business) not in ("free", "plus"): return no("plan")
        until = now + SP.PLANS["trial"]["days"] * 86400; s.db.execute("insert into own_help_trial values(?,?)", (business, until)); s.db.commit(); s._desk(business); s._keep(business, "trial_started", "", now); return {"ok": True, "until": until}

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
            s.last[business] = {t["id"] for t in rows if d._is_open(t)}; s.told[business] = {t["id"]: s._where(t) for t in rows}
        d.tier = s.tier(business); return d

    @staticmethod
    def _where(t): return {"step": t["step"], "answers": sum(m["from"] == "helper" for m in t["messages"]), "passed": t["passed"], "rated": t["stars"] is not None}
    @staticmethod
    def moved(was, t):
        """What an app is told about a ticket since the last time (contract version 29, OwnTicketMoved), in the order it happened."""
        if not was: return ["opened", *(["answered"] if t["answers"] else []), *(["solved"] if t["step"] == "solved" else [])]
        done, new = ("solved", "closed"), t["step"] != was["step"]
        return [*(["reopened"] if new and was["step"] in done and t["step"] not in done else []), *(["passed"] if t["passed"] > was["passed"] else []), *(["answered"] if t["answers"] > was["answers"] else []),
                *(["waiting_for_customer"] if new and t["step"] == "for_customer" else []), *([t["step"]] if new and t["step"] in done else []), *(["rated"] if t["rated"] and not was["rated"] else [])]
    def _keep(s, business, what, ticket, now=None, every=False):
        """Kept after every step: the set-up, and the tickets that can have changed (open now, open before, or the one named). The log hears which
        ticket and which step, never a name or a word."""
        d = s.desks[business]; before = s.last.get(business, set()); put = lambda subject, x: (s.p.vault.delete_subject(subject), s.p.vault.put(subject, "note", json.dumps(x, ensure_ascii=False)))[1]
        s.db.execute("insert or replace into own_help values(?,?)", (business, put(f"own_help:{business}", d.set_up())))
        for x in d.binned:                                                        # taken out of the lists: kept with the set-up until it is put back or its days are over
            if s.db.execute("delete from own_help_tickets where business=? and ticket=?", (business, x["id"])).rowcount: s.p.vault.delete_subject(f"own_help:{business}:{x['id']}")
        for n, t in enumerate(d.tickets):
            if every or d._is_open(t) or t["id"] in before or t["ref"] == ticket: s.db.execute("insert or ignore into own_help_refs values(?,?)", (t["ref"], business)); s.db.execute("insert or replace into own_help_tickets values(?,?,?,?)", (business, t["id"], n, put(f"own_help:{business}:{t['id']}", t)))
        s.db.commit(); s.last[business] = {t["id"] for t in d.tickets if d._is_open(t)}
        told = s.told.setdefault(business, {})
        for t in [t for t in d.tickets if every or d._is_open(t) or t["id"] in before or t["ref"] == ticket]:
            is_ = s._where(t); was = told.get(t["id"])
            if is_ != was:
                told[t["id"]] = is_
                for step in s.moved(was, is_): s.p.cloud.fact(business, "OwnTicketMoved", {"ticket": t["ref"], "step": step}, now)
        s.p.c.store.append(STREAM, "server", "own_help.step", {"business": business, "what": what, "ticket": ticket, "at": time.time() if now is None else now})

    def _desk(s, business):
        d = s.of(business)
        if not d: raise KeyError("this business has no help desk")
        return d
    def _assign(s, business, d, at, now):
        """Waiting tickets find their person, who hears of it once, never with a word of the ticket."""
        got = d.assign(at)
        for g in got: s._yours(business, d.find(g["ticket"]), g["helper"], now)
        return got
    def _yours(s, business, t, helper, now):
        n = sum(x["what"] == "given" for x in t["steps"]); s.about[(helper, "own_help_given")] = (business, t["id"])
        return s.p.notifier.notify("own_help_given", helper, f"own_help_given:{t['ref']}:{n}", time.time() if now is None else now, record=t["ref"], business=business)
    def _number(s, d, id_): t = d.find(id_) if isinstance(id_, str) else None; return t["ref"] if t else ""

    # ---- the people of the desk
    def do(s, business, by, step, *args, now=None, show=False, names=()):
        """One step by a person of the desk. The desk itself says who may do what; a refusal changes and logs nothing. show: a partner who is asked may read the conversation."""
        if step not in STAFF: raise ValueError("there is no such step")
        s._inside(business, by, now)
        d, at = s._desk(business), minute(time.time() if now is None else now)
        r = getattr(d, step)(by, *args, *([] if step in ("read_named", "read_news") else [at]), *([show is True] if step == "ask_expert" else [list(names)] if step == "note" else []))
        files = r.pop("files", None)                                              # a customer asked to be forgotten: what they sent goes too
        for f in files or (): s.p.attachments.drop(f)
        if r["ok"]:
            if step in MOVES: s._assign(business, d, at, now)
            if step == "set_basic" and args[0] == "nets": s.placed = {k: v for k, v in s.placed.items() if k[0] != business}     # everybody says again where they are
            for t in ([d.find(i) for i in r["done"]] if step == "many" else [d.find(args[0])] if step == "solve" else [d.find(args[0]), *(t for t in d.tickets if t["main"] == args[0])] if step == "answer_all" else []):
                if t["step"] == "solved" and t["solved"] == at: s._tell(business, t, "solved", now)
            for who in dict.fromkeys(names) if step == "note" else ():
                t = d.find(args[0]); s.about[(who, "own_help_named")] = (business, t["id"]); s.p.notifier.notify("own_help_named", who, f"own_help_named:{t['ref']}:{len(t['messages'])}", time.time() if now is None else now, record=t["ref"], business=business)
            if step == "ask_yes" or (step == "ask_expert" and d._in(d.partners, args[1])):
                t = d.find(args[0]); s.about[(args[1], "own_help_asked")] = (business, t["id"])
                s.p.notifier.notify("own_help_asked", args[1], f"own_help_asked:{t['ref']}:{r['id']}", time.time() if now is None else now, record=t["ref"], business=business)
            s._keep(business, step, s._number(d, args[0]) if args else s._number(d, r.get("id")), now, step in ("remove_kind", "go_live", "take_back") or files is not None)
            if files is not None: s.mail.tidy(business)
        return r

    def say(s, business, by, ticket, text, read, origin=None, now=None, lang=""):
        s._inside(business, by, now)
        d, at = s._desk(business), minute(time.time() if now is None else now); had = origin in d.seen; r = d.say(by, ticket, text, at, read, origin, lang)
        if r["ok"] and not had:
            s._keep(business, "answered", s._number(d, ticket), now); t = d.find(ticket)
            if t["messages"][-1]["from"] == "helper": s._tell(business, t, "answered", now)
        return r
    def say_ready(s, business, by, ticket, ready, text, read, origin=None, now=None):
        """An answer that began as a ready one, and the steps the business set for it. The customer hears once: answered, or solved."""
        s._inside(business, by, now)
        d, at = s._desk(business), minute(time.time() if now is None else now); had = origin in d.seen; r = d.say_ready(by, ticket, ready, text, at, read, origin)
        if r["ok"] and not had: s._keep(business, "answered", s._number(d, ticket), now); t = d.find(ticket); s._tell(business, t, "solved" if t["step"] == "solved" else "answered", now)
        return r
    def open_for(s, business, by, x, now=None):
        """A helper writes a question down for somebody who asked in person. x: name, text, lang, brand, kind and either the customer of a ticket the desk has, or their email address, kept only in the vault."""
        s._inside(business, by, now); d, now = s._desk(business), time.time() if now is None else now; who, way_, addr = x.get("customer") or "", "chat", ""
        if not d.may(by, "answer"): return no("rights")
        if who: t = next((t for t in reversed(d.tickets) if t["customer"] == who and d.sees(by, t["id"])), None); way_ = t["way"] if t else ""
        else: addr = s.mail.addressed(x.get("email")); way_ = "email" if addr else ""
        if not way_: return no("not_found")
        bad = way(s.tier(business), way_, s.signed)
        if bad: return no(bad)
        if addr: who = s.mail.keep(business, addr)
        r = d.open_for(by, {"customer": who, "name": x.get("name") or "", "way": way_, "text": x.get("text") or "", "lang": x.get("lang") or d.person(by)["langs"][0], "brand": x.get("brand"), "kind": x.get("kind"), "start": x.get("start")}, minute(now))
        if r["ok"]:
            t = d.find(r["id"])
            if addr or who.startswith("mail-"): s.mail._mark(t, True)
            s._assign(business, d, minute(now), now); s._keep(business, "written_down", t["ref"], now); s._tell(business, t, "received", now)
        return r
    def review(s, business, by, ticket, good, text="", now=None):
        s._inside(business, by, now)
        d = s._desk(business); r = d.review(by, ticket, good, text)
        if r["ok"]: s._keep(business, "reviewed", s._number(d, ticket), now)
        return r
    def learned(s, business, by, ticket, now=None):
        """The helper read what a lead wrote about their answer."""
        s._inside(business, by, now); d = s._desk(business); r = d.learned(by, ticket)
        if r["ok"]: s._keep(business, "learned", s._number(d, ticket), now)
        return r
    def look_for(s, business, by, find, now=None):
        """The tickets that fit, of those this person may see; `find` may also be the number of a view they have."""
        s._inside(business, by, now); d = s._desk(business)
        if isinstance(find, str): find = next((v["find"] for v in d.views_of(by) if v["id"] == find), None)
        if not isinstance(find, dict): raise KeyError("there is no such view")
        return d.matches(by, find, minute(time.time() if now is None else now))
    def on_shift(s, business, by, on, now=None):
        """Only a person puts themself on or off. Who comes on gets what waits for them."""
        s._inside(business, by, now)
        d, at = s._desk(business), minute(time.time() if now is None else now); r = d.set_online(by, bool(on), at)
        if r["ok"]: s._assign(business, d, at, now); s._keep(business, "on_shift" if on else "off_shift", "", now)
        return r
    def presence(s, business, person, here, now=None):
        """Said by the connection itself, never by a person: a helper's app went silent, or is back. Nothing moves inside the grace."""
        d, at = s._desk(business), minute(time.time() if now is None else now); r = d.back(person) if here else d.dropped(person, at)
        if r["ok"]: s._keep(business, "connection_back" if here else "connection_lost", "", now)
        return r
    def mine(s, business, by, now=None):
        """What this person works on: their own, the line of their teams, what other teams asked, and for a lead what to read."""
        d, at = s._desk(business), minute(time.time() if now is None else now); p = d.person(by); s._inside(business, by, now)
        if not p: raise PermissionError("this person does not work at this desk")
        teams = [t["id"] for t in d.teams if t["id"] in p["teams"] or d.may(by, "review")]
        return {"yours": [t["id"] for t in d.tickets if t["helper"] == by and d._is_open(t)], "waiting": [t["id"] for m in teams for t in d.line(m, at) if d.sees(by, t["id"])], "asked": [(t["id"], a["id"]) for t, a in d.asked_of(by)], "to_read": [t["id"] for t in d.to_review(by)], "to_learn": d.to_learn(by)}
    # ---- partners outside the business (Max): nothing of the desk opens for them but what they are asked
    def for_partner(s, business, who):
        """What this partner is asked now; an empty list for anybody else, so nobody learns whether a desk is there."""
        d = s.of(business); return d.for_partner(who) if d else []
    def answer_outside(s, business, who, ask, text, now=None):
        d = s.of(business)
        if not d: return no("not_found")
        r = d.answer_outside(who, ask, text, minute(time.time() if now is None else now))
        if r["ok"]: s._keep(business, "partner_answered", "", now)
        return r
    # ---- the company's own sign-in (provider ledger staff_directory): only its answer makes it live, lets a person in or stops one
    def came_in(s, business, person, now=None):
        """The company's sign-in said who this person is. It counts for one working day, then they come in again."""
        d = s._desk(business); now = time.time() if now is None else now
        if not d.signin or d.signin["state"] != "live" or not d.let_in(person, True): raise PermissionError("the company's sign-in is not live for this person")
        s.db.execute("insert or replace into own_help_in values(?,?,?)", (business, person, now + R["sign_in"]["session_minutes"] * 60)); s.db.commit()
    def let_in(s, business, person, now=None):
        d = s._desk(business); r = s.db.execute("select until from own_help_in where business=? and person=?", (business, person)).fetchone()
        return d.let_in(person, bool(r) and r[0] > (time.time() if now is None else now))
    def _inside(s, business, person, now):
        """A person of the desk who has not come in the way the company asks can do nothing; a stranger is refused by the desk itself."""
        if s._desk(business).person(person) and not s.let_in(business, person, now): raise PermissionError("sign in through your company first")
        d = s._desk(business); p = d.person(person)
        if p and p["role"] != "owner" and d.basics["nets"] and SP.has(d.tier, "stricter_rules") and not s.placed.get((business, person)): raise PermissionError("work from the business's own network")
    def came_from(s, business, person, address):
        """Said by the person's session each time its address changes: whether the business lets its helpers work from there. The address itself is kept nowhere."""
        ok = s._desk(business).from_here(address); s.placed[(business, person)] = ok; return ok
    def directory_answer(s, business, ok, now=None): r = s._desk(business).sign_in_answer(bool(ok), minute(time.time() if now is None else now)); s._keep(business, "sign_in_live" if ok else "sign_in_refused", "", now); return r
    def directory_changes(s, business, changes, now=None):
        """What the company's directory says: people come, change, are stopped or leave. A stopped person is out at once."""
        d, at, out = s._desk(business), minute(time.time() if now is None else now), []
        for c in changes:
            r = d.from_company(c, at); out.append(r)
            if r["ok"] and c["change"] in ("suspend", "remove"): s.db.execute("delete from own_help_in where business=? and person=?", (business, c["user"]))
        s._assign(business, d, at, now); s._keep(business, "directory", "", now); return out
    def report(s, business, by, start, to, only=None): return s._desk(business).report(by, minute(start), minute(to), only)
    def rows(s, business, by, split, start, to): return s._desk(business).rows(by, split, minute(start), minute(to))
    def forecast(s, business, by, now=None): return s._desk(business).forecast(by, minute(time.time() if now is None else now))
    def try_run(s, business, by, now=None):
        """The desk's own past tickets through its set-up of now and through the practice copy: figures and ticket numbers, never a name or a word."""
        s._inside(business, by, now)
        d = s._desk(business); r = d.try_run(by, minute(time.time() if now is None else now))
        if "of" in r: s._keep(business, "tried", "", now)
        return r
    def advice(s, business, by, now=None): return s._desk(business).advice(by, minute(time.time() if now is None else now))

    def take_data(s, business, by, now=None):
        s._inside(business, by, now)
        d = s._desk(business); x = d.take_data(by, minute(time.time() if now is None else now))
        if x is None: raise PermissionError("only an owner takes the desk's data, and with the stricter rule only after a second person said yes")
        s._keep(business, "data_taken", "", now); L = s.p.own_look.of(business, now); return {**x, "old_tickets": s._past(business).state(), "look": L.state()["now"] if L else []}

    # ---- telling the customer, in the business's own name (message kinds own_help_received, own_help_answered, own_help_solved)
    def _tell(s, business, t, what, now, once=None):
        """Once for each step, by the person's own ways; an answer only until they write again, so ten lines from a helper are one message. Never with a word of the ticket."""
        if t["customer"].startswith("mail-"): return s.mail.post(business, now)                                                  # someone who wrote by email is answered by email (services/own_help_mail.py)
        if t["way"] == "api" or not t["customer"] or ":" in t["customer"]: return None                        # an app tells its own customers; a forgotten person hears nothing
        kind, n = f"own_help_{what}", sum(m["from"] == "customer" for m in t["messages"]); s.about[(t["customer"], kind)] = (business, t["id"])
        return s.p.notifier.notify(kind, t["customer"], f"{kind}:{t['ref']}:{n if once is None else once}", time.time() if now is None else now, record=t["ref"], lang=t["lang"], country=t.get("country"), business=business)
    def letter(s, person, kind, lang):
        """What the email about a ticket adds to the one template: the business's look, its own words for the moment, the number and the way to its page. Read for the one email and never kept."""
        if kind.startswith("support_"): return s.p.support_mail.letter(person, kind, lang)                           # LynkOmni's own support
        at = s.about.get((person, kind)); d = s.of(at[0]) if at else None; t = d.find(at[1]) if d else None
        if t and kind == "own_help_asked" and any(a.get("outside") and a.get("person") == person for a in t["asks"]):
            look = s.p.own_look.letter(at[0], "main"); return {"record": t["ref"], **({"business": look["name"], "look": look} if look else {})}
        if not t or t["customer"] != person: return {}
        look, L = s.p.own_look.letter(at[0], t["brand"]), s.p.own_look.of(at[0]); words = L.now[t["brand"]]["more"]["words"] if look else {}
        says = OL.say(words.get({"own_help_received": "waiting", "own_help_solved": "solved"}.get(kind)), lang); link = s.p.own_look._ours(at[0], t["brand"]) if look else None
        return {"record": t["ref"], "reply_to": s.p.message_desk.reply_address(at[0], t["ref"], s.clock()), "lines": [says] if says else [], **({"business": look["name"], "look": look} if look else {}), **({"link": link} if link else {})}

    def by_mail(s, ref, business, text, event):
        """An answer to a ticket's reply address: a help desk's ticket takes it; a case of LynkOmni's own support joins that one (services/support_mail.py)."""
        if s.of_ticket(ref): return s.mail.reply(ref, business, text, event)
        if s.p.support_mail.reply(ref, business, text, event): return True
        D = s.p.message_desk; D.land("case", ref, business, text) if D.land else D.threads.setdefault((business, ref), []).append({"from": "email", "at": s.clock(), "text": text}); return True

    # ---- files on a ticket, sent and checked by the one attachment engine (services/attachments.py); the conversation is the ticket's number
    def of_ticket(s, ref):
        """(business, ticket) of a ticket's public number, or None."""
        r = s.db.execute("select business from own_help_refs where ref=?", (ref,)).fetchone()
        return (r[0], next(t for t in s.of(r[0]).tickets if t["ref"] == ref)) if r else None
    def of_article(s, conv):
        """(business, article) of the place an article's files are kept under, or None."""
        p = conv.split(":") if isinstance(conv, str) else []; d = s.of(p[1]) if len(p) == 3 and p[0] == "help-article" else None; a = d._in(d.articles, p[2]) if d else None; return (p[1], a) if a else None
    def may_read_file(s, conv, person): b, a = s.of_article(conv); return s.of(b).may_open(a, "customer" if person else "")
    def reads(s, business, person, ref):
        d = s.of(business)
        if s.of_article(ref): return s.let_in(business, person) and d.may(person, "answer")
        return s.let_in(business, person) and not d.needs_why(person, s.of_ticket(ref)[1]["id"], minute(time.time())) and d.sees(person, s.of_ticket(ref)[1]["id"]) is not None
    def leads(s, business, person): return s.of(business).may(person, "review")
    def send_file(s, business, who, ticket, file, name, size, sha256, now=None):
        """The customer or the ticket's helper sends a file: it joins the ticket at once and is seen by the other side after its check."""
        d, at = s._desk(business), minute(time.time() if now is None else now); t = d.find(ticket)
        if not t: return no("not_found")
        if t.get("mail") and who != t["customer"] and size > R["mail"]["out_mb"] * 1048576: return no("too_big")                                           # larger than an email carries
        r = d.attach(who, ticket, {"id": file, "name": str(name), "size": size}, at)
        if not r["ok"]: return r
        s._keep(business, "file_sent", t["ref"], now); return {**r, **s.p.attachments.start(t["ref"], {"id": who, "side": "person" if d._with_them(t, who) else "staff"}, file, name, size, sha256)}
    def file_checked(s, ref, file, state, now=None):
        """Said only by the check, or by a lead's decision on a held file. A question to the sender leaves it waiting."""
        a = s.of_article(ref)
        if a:
            if s.of(a[0]).article_file_checked(a[1]["id"], file, state)["ok"]: s._keep(a[0], f"article_file_{state}", "", now)
            return
        t = s.of_ticket(ref)
        if not t or state not in ("safe", "warned", "held", "refused"): return
        if s.of(t[0]).checked(t[1]["id"], file, state, minute(time.time() if now is None else now))["ok"]:
            s._keep(t[0], f"file_{state}", ref, now)
            if state in ("safe", "warned") and any(m.get("file", {}).get("id") == file and m["from"] == "helper" for m in t[1]["messages"]): s._tell(t[0], t[1], "answered", now)

    # ---- its customers
    def ask(s, business, customer, name, text, lang, how="chat", brand=None, kind=None, origin=None, now=None, country=None):
        """A customer asks, with the time they will be answered by. A way in that the plan or a provider does not have yet says so."""
        bad = way(s.tier(business), how, s.signed)
        if bad: return no(bad)
        d, at = s._desk(business), minute(time.time() if now is None else now); had = len(d.tickets); r = d.open(customer, name, how, text, lang, at, brand, kind, origin, country=country or s._country(customer))
        if r["ok"] and len(d.tickets) > had: s._assign(business, d, at, now); s._keep(business, "opened", s._number(d, r["id"]), now); s._tell(business, d.find(r["id"]), "received", now)
        return {**r, "promise": d.find(r["id"])["promise"] * 60} if r["ok"] else r
    # ---- a question that belongs to another business: it goes there only after the customer's own yes
    def _other(s, business, handle):
        """The open desk of the business with this handle, never the same one; None when there is none."""
        r = s.p.business.db.execute("select lynkoid from biz where username=?", (str(handle).strip().lstrip("@").lower(),)).fetchone(); return r[0] if r and r[0] != business and s.of(r[0]) else None
    def offer(s, business, by, ticket, handle, now=None):
        s._inside(business, by, now); d, to = s._desk(business), s._other(business, handle)
        if not to: return no("not_found")
        L = s.p.own_look.of(to); r = d.offer(by, ticket, to, L.now["main"]["look"]["name"] if L and "main" in L.now else str(handle).strip().lstrip("@"), minute(time.time() if now is None else now))
        if r["ok"]: s._keep(business, "offered", s._number(d, ticket), now)
        return r
    def answer_offer(s, business, customer, ticket, ok, now=None):
        """The customer's yes opens their question at the other desk, with the words they first asked and nothing else; a no leaves everything here."""
        d, at = s._desk(business), minute(time.time() if now is None else now); t = d.find(ticket); to = (t.get("goes") or {}).get("to") if t and t["customer"] == customer else None
        if ok and to and not s.of(to): return no("not_found")                              # that desk closed meanwhile: nothing is lost here
        r = d.answer_offer(customer, ticket, ok is True, at); g = r.pop("goes", None)
        if not r["ok"]: return r
        s._keep(business, "offer_yes" if g else "offer_no", t["ref"], now)
        if not g: return r
        new = s.ask(g["to"], customer, t["name"], g["text"], g["lang"], "help_page", origin=f"from:{t['ref']}", now=now); return {**r, "business": g["to"], "ticket": new["id"], "promise": new["promise"]}
    def me_too(s, business, customer, name, lang, known, brand=None, now=None):
        """One press at the known problem on the help page: the customer's own ticket, tied to its main one."""
        d, at = s._desk(business), minute(time.time() if now is None else now); had = len(d.tickets); r = d.me_too(customer, name, lang, known, at, brand, s._country(customer))
        if r["ok"] and len(d.tickets) > had: s._keep(business, "opened", s._number(d, r["id"]), now); s._tell(business, d.find(r["id"]), "received", now)
        return r
    def _country(s, person): r = s.p.account.db.execute("select country from acct_signup where person=?", (person,)).fetchone() if isinstance(person, str) else None; return r[0] if r and r[0] else None
    def first_note(s, business, ticket, text, now=None):
        """What a customer answered before the chat, for the helpers only; said once, by the page."""
        t = s._desk(business).find(ticket); origin = f"page:{ticket}"
        if t and not any(m["origin"] == origin for m in t["messages"]): t["messages"].append({"from": "note", "who": "page", "text": s.of(business).clean(text), "at": minute(time.time() if now is None else now), "origin": origin}); s._keep(business, "noted", t["ref"], now)
    def write(s, business, customer, ticket, text, origin=None, now=None):
        d, at = s._desk(business), minute(time.time() if now is None else now); had = origin in d.seen; r = d.write(customer, ticket, text, at, origin)
        if r["ok"] and not had: s._assign(business, d, at, now); s._keep(business, "customer_wrote", s._number(d, r["id"]), now)
        return r
    # ---- a small form inside a ticket
    def send_form(s, business, by, ticket, form, read, now=None):
        s._inside(business, by, now); d = s._desk(business); r = d.send_form(by, ticket, form, minute(time.time() if now is None else now), read)
        if r["ok"]: s._keep(business, "answered", s._number(d, ticket), now); s._tell(business, d.find(ticket), "answered", now)
        return r
    def answer_form(s, business, customer, ticket, said, words, now=None):
        d, at = s._desk(business), minute(time.time() if now is None else now); r = d.answer_form(customer, ticket, said, words, at)
        if r["ok"]: s._assign(business, d, at, now); s._keep(business, "customer_wrote", s._number(d, r["id"]), now)
        return r
    def gone_quiet(s, business, person, now=None):
        """The person's own device saw no touch for the business's time."""
        s._inside(business, person, now); d, at = s._desk(business), minute(time.time() if now is None else now); r = d.gone_quiet(person, at)
        if r["ok"]: s._assign(business, d, at, now); s._keep(business, "off_shift", "", now)
        return r
    # ---- a time the customer chooses instead of waiting (SUPPORT 14.5)
    def _busy(s, business, now):
        """What the helpers already have in the business's own LynkBooking, when a person there is tied to somebody of the desk. Alone, nothing."""
        d, e = s._desk(business), s.p.bookings.engine(business) if hasattr(s.p, "bookings") else None; ids = {p["id"] for p in d.people}
        tied = {u["id"]: u["person"] for u in (e.s["units"].values() if e else ()) if u.get("person") in ids}
        rows = [(x["unit"], x["from"], x["to"]) for x in e.s["busy"]] + [(u, b["from"], b["to"]) for b in e.s["bookings"].values() if e.live(b) for u in b["units"]] if tied else []
        return [{"who": tied[u], "from": a // 60, "to": -(-z // 60)} for u, a, z in rows if u in tied and z > now]
    def free_times(s, business, customer, ticket, now=None): now = time.time() if now is None else now; return s._desk(business).free_times(customer, ticket, minute(now), s._busy(business, now))
    def choose_time(s, business, customer, ticket, start, now=None):
        now = time.time() if now is None else now; d = s._desk(business); r = d.choose_time(customer, ticket, start, minute(now), s._busy(business, now)) if isinstance(start, int) and not isinstance(start, bool) else {"ok": False, "why": "time"}
        if r["ok"]: s._keep(business, "time_chosen", s._number(d, ticket), now)
        return r
    def give_back_time(s, business, customer, ticket, now=None):
        d, at = s._desk(business), minute(time.time() if now is None else now); r = d.give_back_time(customer, ticket, at)
        if r["ok"]: s._assign(business, d, at, now); s._keep(business, "time_given_back", s._number(d, ticket), now)
        return r
    def guide_answer(s, business, customer, ticket, yes, done, now=None):
        """The customer's own press on the step in front of them (Done or Yes; anything else brings a person)."""
        if type(done) is not int: return {"ok": False, "why": "step"}
        return s._guide(business, ticket, now, lambda d, at: d.guide_answer(customer, ticket, yes, done, at))
    def guide_person(s, business, customer, ticket, now=None): return s._guide(business, ticket, now, lambda d, at: d.guide_person(customer, ticket, at))
    def _guide(s, business, ticket, now, act):
        d, at = s._desk(business), minute(time.time() if now is None else now); r = act(d, at)
        if r["ok"]: s._assign(business, d, at, now); s._keep(business, "guide_step", s._number(d, ticket), now)
        return r
    def remind(s, business, now):
        """Each chosen time that is near, told to its customer once."""
        d, at = s.of(business), minute(now); near = [t for t in d.tickets if d._later(t, at) and t["time"]["at"] - at <= REMIND] if d else []
        return [t["ref"] for t in near if s._tell(business, t, "time", now, t["time"]["at"])]
    # ---- somebody the customer lets in on their ticket: asked by username, seen by name once they said yes, gone at one press of either
    def ask_in(s, business, customer, ticket, username, now=None):
        """The answer never says whether the username exists; somebody who has it is told once, without a word of the ticket."""
        at = time.time() if now is None else now; as_ = str(username).strip().lstrip("@").lower(); r = s.p.account.db.execute("select person from acct_people where username=?", (as_,)).fetchone() if as_ else None; who = r[0] if r else ""
        d = s._desk(business); r = d.ask_in(customer, ticket, as_, who, minute(at))
        if r["ok"]:
            s._keep(business, "asked_in", ref := s._number(d, ticket), at)
            if ticket in d.asked_in(who): s.about[(who, "own_help_let_in")] = (business, ticket); s.p.notifier.notify("own_help_let_in", who, f"own_help_let_in:{ref}:{who}", at, record=ref, business=business)
        return r
    def come_in(s, business, person, ticket, yes, now=None):
        d = s._desk(business); r = d.come_in(person, ticket, yes is True, (s.p.account.shown_as(person, now) or {}).get("name", ""), minute(time.time() if now is None else now))
        if r["ok"]: s._keep(business, "came_in" if yes is True else "stayed_out", s._number(d, ticket), now)
        return r
    def leave(s, business, by, ticket, username, now=None):
        d = s._desk(business); r = d.leave(by, ticket, str(username), minute(time.time() if now is None else now))
        if r["ok"]: s._keep(business, "left", s._number(d, ticket), now)
        return r
    def asked_in(s, business, person):
        """What somebody sees before they say yes: who asks, and nothing of the ticket."""
        d = s._desk(business); return [{"id": id_, "name": d.find(id_)["name"]} for id_ in d.asked_in(person)]
    def rate(s, business, customer, ticket, stars, said="", now=None, why=""):
        d = s._desk(business); r = d.rate(customer, ticket, stars, said, why)
        if r["ok"]: s._keep(business, "rated", s._number(d, ticket), now)
        return r
    def customer_solved(s, business, customer, ticket, now=None):
        d = s._desk(business); r = d.customer_solved(customer, ticket, minute(time.time() if now is None else now))
        if r["ok"]: s._keep(business, "customer_solved", s._number(d, ticket), now)
        return r
    def seen_by_customer(s, business, customer, now=None): d, at = s._desk(business), minute(time.time() if now is None else now); return [{"id": t["id"], **d.for_customer(customer, t["id"]), "finding": d.finding(t["id"], at)} for t in d.tickets if d._with_them(t, customer)]
    # ---- moving here from another help desk (core/own_move.py). The file itself is never kept.
    def _past(s, business):
        r = s.db.execute("select ref from own_help_past where business=?", (business,)).fetchone(); return OM.OldTickets(json.loads(s.p.vault.get(r[0])) if r else [])
    def _keep_past(s, business, old):
        sub = f"own_help:{business}:past"; s.p.vault.delete_subject(sub); s.db.execute("delete from own_help_past where business=?", (business,))
        if old.list: s.db.execute("insert into own_help_past values(?,?)", (business, s.p.vault.put(sub, "note", json.dumps(old.state(), ensure_ascii=False))))
        s.db.commit()
    def move_check(s, business, by, kind, raw, cols=None, day_first=False, now=None):
        """The report before anything joins, checked in the cloud whatever the device said. Without the right to do it: None."""
        s._inside(business, by, now); d = s._desk(business)
        if kind not in OM.R["kinds"] or not d.may(by, "people" if kind == "people" else "set_up"): return None
        if len(raw.encode()) > OM.R["mb"] * 1048576: return {"good": [], "bad": [{"row": 0, "field": "", "why": "rows"}], "count": 0, "cols": {}}
        t = OM.rows(raw); c = OM.match(kind, t[0] if t else []); c.update({k: v for k, v in (cols or {}).items() if k in c and type(v) is int}); at = minute(time.time() if now is None else now)
        known = [v for a in d.articles for v in a["title"].values()] if kind == "articles" else s._usernames(d) if kind == "people" else s._past(business).known()
        return {**OM.check(kind, t, c, bool(day_first), known, at, OM.kept(d.tier, d.strict["keep_days"])), "cols": c}
    def _usernames(s, d): return [r[0] for p in d.people for r in s.p.account.db.execute("select username from acct_people where person=?", (p["id"],)).fetchall()]
    def move_in(s, business, by, kind, raw, cols=None, day_first=False, team="", lang="en", now=None):
        """What is right joins once; what is wrong is only told. {"done", "left", "bad"}"""
        x = s.move_check(business, by, kind, raw, cols, day_first, now); d = s._desk(business); at = minute(time.time() if now is None else now)
        if x is None: return no("rights")
        if kind == "tickets": old = s._past(business); n = old.bring(x["good"], s._clean); s._keep_past(business, old); r = {"done": n, "left": [{"name": y["number"], "why": "limit"} for y in x["good"][n:]]}
        else: r = OM.join(d, by, kind, x["good"], at, team, lang, lambda u: (s.p.account.db.execute("select person from acct_people where username=?", (u,)).fetchone() or ("",))[0])
        s._keep(business, "moved_in", "", now); return {"ok": True, **r, "bad": x["bad"]}
    def past(s, business, by, words, now=None):
        """Old tickets are found and read by whoever leads the desk."""
        s._inside(business, by, now); return s._past(business).search(words) if s._desk(business).may(by, "review") else []
    def drop_past(s, business, by, number, now=None):
        s._inside(business, by, now)
        if not s._desk(business).may(by, "set_up"): return no("rights")
        old = s._past(business); n = old.drop(str(number))
        if n: s._keep_past(business, old); s._keep(business, "old_ticket_removed", "", now)
        return {"ok": bool(n), **({} if n else {"why": "not_found"})}
    # ---- two languages on one ticket: everybody writes and reads in their own; nothing translated is kept
    def read(s, business, person, ticket, lang):
        """The ticket's messages for one reader: each in their language with the original beside it. A translation counts only when services/translation.run accepts it;
        otherwise the original stands and says so (state "failed", or "queued" while the engine is not there)."""
        d = s._desk(business); mine = d.for_customer(person, ticket); t = d.find(ticket)
        if not mine and not d.sees(person, ticket): return []
        rows = [{**m, "source": m.get("lang", t["lang"]), "original": m["text"], "translated": False, "state": None} for m in (mine["messages"] if mine else [m for m in t["messages"] if m["from"] != "note"])]
        s._put(rows, lang, d.basics["words"]); return rows
    @staticmethod
    def _held(text, words):
        """The business's own names stand behind a sign the engine leaves alone, the longest first; back gives them again."""
        used = []
        for w in sorted(words, key=len, reverse=True):
            new = re.sub(rf"(?<!\w){re.escape(w)}(?!\w)", f"{{own_{len(used)}}}", text)
            if new != text: text = new; used.append(w)
        return text, used
    @staticmethod
    def _back(text, used):
        for i, w in enumerate(used): text = text.replace(f"{{own_{i}}}", w)
        return text
    def _put(s, rows, lang, words=()):
        from services import translation
        base, engine, todo = lambda x: x.split("-")[0], s.p.chat_world.words, {}
        for m in rows:
            if m["text"] and "file" not in m and base(m["source"]) != base(lang): todo.setdefault(m["source"], []).append(m)
        for source, those in todo.items():
            held = [s._held(m["text"], words) for m in those]
            try: got = translation.run(engine, [x for x, _ in held], source, lang) if engine else [(None, "", 0)] * len(those)
            except Exception: got = [(None, "engine error", 0)] * len(those)
            for m, g, (_, used) in zip(those, got, held): m.update(text=s._back(g[0], used), translated=True) if g[0] else m.update(state="failed" if engine else "queued")
    def in_theirs(s, t, m, business=""):
        """A helper's answer in the customer's language, for a way that holds one text only: email and the button phone. The original where no translation passed."""
        row = {**m, "source": m.get("lang", t["lang"])}; s._put([row], t["lang"], s._desk(business).basics["words"] if business else ()); return row["text"]
    def search(s, business, text, lang, customer=None): d = s._desk(business); return [{"id": a["id"], "title": a["title"], "text": a["text"]} for a in d.search(text, lang, "customer" if customer else "")]

    # ---- the business's own apps (LynkSupport API): by a ticket's public number, never with a name, a note or a contact
    def shown(s, business, t, words=False):
        d = s._desk(business); open_ = d._is_open(t); sec = lambda m: None if m is None else m * 60
        out = {"id": t["ref"], "state": t["step"], "kind": (d._in(d.kinds, t["kind"]) or {"name": None})["name"], "team": d._team(t["team"])["name"], "channel": t["way"], "lang": t["lang"], "customer": t["customer"] if t["way"] == "api" else None, "urgent": t["urgent"], "with_person": open_ and t["helper"] is not None,
               "asked_at": sec(t["asked"]), "promised_at": sec(t["promise"]), "answered_at": sec(t["answered"]), "solved_at": sec(t["solved"]), "in_time": None if t["answered"] is None else t["answered"] <= t["promise"], "passed": t["passed"], "stars": t["stars"], "messages": None}
        if words: out["messages"] = [{"by": {"customer": "customer", "helper": "business"}.get(m["from"], "assistant"), "text": cleared(m["text"]), "at": m["at"] * 60} for m in t["messages"] if m["from"] != "note" and "file" not in m]
        return out
    def by_number(s, business, ref):
        t = next((t for t in s._desk(business).tickets if t["ref"] == ref), None)
        if not t: raise KeyError("there is no such record")
        return t
    def app_tickets(s, business, state=None, customer=None, words=False):
        d = s.of(business); return [s.shown(business, t, words) for t in reversed(d.tickets) if state in (None, t["step"]) and customer in (None, t["customer"] if t["way"] == "api" else "")] if d else []
    def _told(s, r):
        if not r["ok"]: raise (KeyError if r["why"] == "not_found" else ValueError)(SAYS.get(r["why"], r["why"]))
        return r
    def app_open(s, business, customer, text, lang="en", kind=None, ref=None, now=None):
        """A customer asked in the business's own app or website. Helpers see the reference the app gave, so it is never a contact."""
        d = s._desk(business); k = next((k["id"] for k in d.kinds if k["name"] == kind), None)
        if kind and not k: raise ValueError("there is no such kind of question at this desk")
        r = s._told(s.ask(business, customer, customer, text, lang, "api", None, k, f"api:{ref}" if ref else None, now)); return s.shown(business, d.find(r["id"]))
    def app_write(s, business, ref, text=None, note=None, message=None, now=None):
        """What the customer wrote next, or a note for the helpers. A solved ticket opens again, and after 14 days a new one is tied to it."""
        t, d = s.by_number(business, ref), s.of(business)
        if t["way"] != "api": raise ValueError("an app writes only in tickets that came from an app")
        if not (text or note or "").strip(): raise ValueError(SAYS["empty"])
        if note: t["messages"].append({"from": "note", "who": APP, "text": s._clean(note.strip()), "at": minute(time.time() if now is None else now), "origin": f"app:{len(t['messages'])}:note"}); s._keep(business, "noted", ref, now)
        return s.shown(business, d.find(s._told(s.write(business, t["customer"], t["id"], text, f"api:{message}" if message else None, now))["id"]) if text else t)
    # ---- pictures inside an article: kept, checked and scanned by services/images.py; none shows before its check
    def add_picture(s, business, by, article, data, shows, ask_for_check=False, now=None):
        """A picture that breaks a rule raises PictureRefused with every reason. shows: {language: what it shows}."""
        s._inside(business, by, now); d, at = s._desk(business), minute(time.time() if now is None else now); a = d._in(d.articles, article)
        if not a: return no("not_found")
        if not d.may(by, "set_up"): return no("rights")
        if not shows or not all(str(v).strip() for v in shows.values()): return no("empty")
        if len(a.get("pics", [])) >= R["articles"]["pictures_max"]: return no("limit", limit=R["articles"]["pictures_max"])
        x = s.p.images.add(business, "article_photo", data, for_id=article, ask_for_check=ask_for_check); s.p.images.describe(business, x["picture_id"], next(iter(shows.values())))
        r = d.add_picture(by, article, x["picture_id"], shows, at); s._keep(business, "article_picture", "", now); return {**r, "state": x["state"]}
    def drop_picture(s, business, by, article, n, now=None):
        s._inside(business, by, now); d = s._desk(business); a = d._in(d.articles, article); pic = next((x["id"] for x in (a or {}).get("pics", []) if x["n"] == n), None); r = d.drop_picture(by, article, n, minute(time.time() if now is None else now))
        if r["ok"]: s.p.images.remove(business, pic); s._keep(business, "article_picture", "", now)
        return r
    def add_article_file(s, business, by, article, file, name, size, sha256, now=None):
        """A file that goes with an article: a guide or a film. Readers see it after its check."""
        s._inside(business, by, now); d = s._desk(business); r = d.add_article_file(by, article, file, str(name), size, minute(time.time() if now is None else now))
        if not r["ok"]: return r
        s._keep(business, "article_file", "", now); return {**r, **s.p.attachments.start(f"help-article:{business}:{article}", {"id": by, "side": "staff"}, file, name, size, sha256)}
    def page_article(s, business, article, lang, customer=None):
        """One shown article as its own page has it, in the reader's language or its first one, with only the pictures that passed their check; None for any other."""
        d = s.of(business); a = d._in(d.articles, article) if d else None
        if not a or not d.may_open(a, "customer" if customer else ""): return None
        own = lambda r: r.get(lang) or r.get(lang.split("-")[0]) or next(iter(r.values()), ""); text = d.whole(own(a["text"]), lang); shown = s.p.images.shown(business, "article_photo", article); sec = d._in(d.sections, a.get("section"))
        return {"id": a["id"], "title": own(a["title"]), "text": text, "about": about(text), "changed": a.get("at", 0), "quiet": bool(a.get("quiet")) or a.get("for") == "link", "near": [{"id": x["id"], "title": own(x["title"])} for i in d.near(article, lang.split("-")[0], "customer" if customer else "") for x in [d._in(d.articles, i)]], "section": own(sec["name"]) if sec else "", "within": [own(d._in(d.sections, i)["name"]) for i in reversed(d._above(sec["id"]))] if sec else [], "pictures": [{"n": x["n"], "picture": x["id"], "shows": own(x["shows"])} for x in a.get("pics", []) if x["id"] in shown], "files": [{"id": f["id"], "name": f["name"], "size": f["size"]} for f in a.get("files", []) if f["state"] in ("safe", "warned")], "langs": sorted(a["title"])}
    def article_seen(s, business, article, customer=None, now=None):
        """A person opened a shown article: one more on its count, and nothing about who or when."""
        return s._counted(business, article, customer, lambda d, who: d.opened_article(article, who), now)
    def article_helped(s, business, article, good, customer=None, now=None): return s._counted(business, article, customer, lambda d, who: d.helped(article, good is True), now)
    def _counted(s, business, article, customer, do, now):
        d = s.of(business); a = d._in(d.articles, article) if d else None; who = "customer" if customer else ""
        if not a or not d.may_open(a, who): return False
        do(d, who); s._keep(business, "article_counted", "", now); return True
    def app_articles(s, business): d = s.of(business); return [{"id": a["id"], "title": a["title"], "text": a["text"], "live": a["live"], "helped": a["yes"], "did_not_help": a["no"]} for a in d.articles] if d else []
    def app_article(s, business, id_=None, title=None, text=None, live=None, now=None):
        """An article added or changed by the business's own app, under the same limits as one written by hand."""
        d = s._desk(business); a = d._in(d.articles, id_) if id_ else None; at = minute(time.time() if now is None else now)
        if id_ and not a: raise KeyError("there is no such record")
        if any(not isinstance(v, str) or not v.strip() for x in (title, text) if x is not None for v in x.values()) or (not a and not (title and text)): raise ValueError(SAYS["empty"])
        if not a: s._told(d._full("articles", len(d.articles)) or {"ok": True}); id_ = d._put(d.articles, "p", {"title": {}, "text": {}, "live": False, "by": APP, "yes": 0, "no": 0}, APP, "article_added", at)["id"]; a = d.articles[-1]
        else: d._did(APP, "article_changed", id_, at)
        a["title"].update(title or {}); a["text"].update(text or {}); a["live"] = a["live"] if live is None else live; s._keep(business, "article", "", now); return next(x for x in s.app_articles(business) if x["id"] == id_)

    def forget(s, customer, now=None):
        """A person asks to be forgotten: their name and words leave every business's desk; the ticket stays for the figures only."""
        n = 0
        for (business,) in s.db.execute("select business from own_help").fetchall():
            d = s.of(business); had = [t for t in d.tickets if t["customer"] == customer]
            for t in had:
                for f in d.blank(t, f"forgotten:{t['id']}"): s.p.attachments.drop(f)
            times = [y for y in d.times if y["what"] == "customer" and y["who"] == customer]
            for y in times: d.times.remove(y)
            along, out = d.forget_with(customer), d.unbin(lambda x: x["ticket"]["customer"] == customer)
            for f in (f for x in out for f in x["files"]): s.p.attachments.drop(f)
            if out or had or times or along: s._keep(business, "customer_forgotten", "", now, True); n += len(had)
            s.mail.tidy(business)
        return n

    # ---- every minute
    def businesses(s): return [b for (b,) in s.db.execute("select business from own_help").fetchall()]
    def tick(s, business, now):
        """Waiting tickets find a person who came free, long-solved ones close, and each ticket that is nearly late is told once to a lead."""
        d, at = s.of(business), minute(now)
        if not d: return []
        gone = any("lost" in p for p in d.people) or any(d._guided(t) for t in d.tickets); given, closed, late, cleared = s._assign(business, d, at, now), d.close(at), d.tick(at), d.clear(at); given = [*given, *s._assign(business, d, at, now)]        # what an absent helper left goes on in the same minute
        old = s._past(business) if at % 1440 == 0 else None                                                   # once a day
        if old and old.clear(at, OM.kept(d.tier, d.strict["keep_days"])): s._keep_past(business, old)
        for x in cleared:
            for f in x["files"]: s.p.attachments.drop(f)
        for id_ in late:
            t = d.find(id_); to = [t["helper"]] if t["helper"] else []
            s.p.c.store.append(business, "server", "AlertSent", {"kind": "own_help_late", "ref": t["ref"], "detail": {"to": to + [p["id"] for p in d.people if d.may(p["id"], "review") and p["id"] not in to and p["id"] not in t.get("notFor", ())]}, "by_automation": "own-help-late"})
        s.mail.post(business, now)
        if cleared: s.mail.tidy(business)
        if gone or given or closed or late or cleared: s._keep(business, "minute", "", now, bool(closed or cleared))
        return [s._number(d, x) for x in late]
    def send_reports(s, business, now):
        """The reports the business planned, once for each full week or month that had tickets: a link to each person who may read them, never the figures."""
        d = s.of(business); due = d.due_reports(minute(now)) if d else []
        for r in due:
            for person in r["to"]: s.p.notifier.notify("own_help_report", person, f"own_help_report:{business}:{r['id']}:{r['till']}", now, record=r["id"], business=business)
        if due: s._keep(business, "reports_sent", "", now)
        return due


def register(flow, p):
    k = p.own_help

    def late(f, m, pl, now):
        refs = k.tick(m, now); return {"tickets": refs, "why": "a customer's ticket is nearly late"} if refs else None
    flow.handle("own-help-late", late)

    def near(f, m, pl, now):
        refs = k.remind(m, now); return {"tickets": refs, "why": "the time this customer chose is near"} if refs else None
    flow.handle("own-help-time", near)

    def report(f, m, pl, now):
        due = k.send_reports(m, now); return {"reports": [r["id"] for r in due], "why": "a report this business planned is ready"} if due else None
    flow.handle("own-help-report", report)
