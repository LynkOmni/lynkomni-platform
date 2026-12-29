"""Care around a support ticket in the cloud (SUPPORT 14.13 to 14.18, owner locked 2026-12-25; rules in catalog/support.v1.json routing).
The app's engine is ts/src/supportlive.ts and both give the same answers. What helps a person is kept only with their yes; someone else
is on a ticket only after both said yes, never on a personal, safety or security one; a skill is earned on sample tickets a lead read; a
covered message stays in the ticket and the lead is told; a rest ends by itself. The audit holds who and what, never a need, a name that
was invited, or anyone's words."""
import calendar, json, re, time
from core import chat_cover, support_route

R = support_route.R
FAST = set(support_route.REG["fast_topics"])
HARD_LEVELS = tuple(support_route.REG["levels"].index(x) for x in support_route.REG["desk_team"]["hard"]["levels"])
OPEN = ("queued", "assigned", "in_progress", "pending_customer", "transfer_pending", "transferred")
_BLANK = (r"[^\s@]+@[^\s@]+\.[^\s@]+", r"(?i)@[a-z0-9._]{3,30}", r"\bLO[A-Z]{3,5}-[\d-]+", r"\+?\d[\d\s().-]{5,}\d")
def blank(text):
    """Email addresses, phone, card and account numbers, handles and LynkOmni numbers never leave a ticket."""
    for p in _BLANK: text = re.sub(p, "…", text)
    return text
def _at(ts): return calendar.timegm(time.strptime(ts, "%Y-%m-%dT%H:%M:%SZ"))
def _now(n): return time.time() if n is None else n

class SupportPeople:
    def __init__(s, support):
        s.s, s.db = support, support.db
        s.db.executescript("""
        create table if not exists support_needs(account text primary key, needs text);
        create table if not exists support_mates(conv text, who text, kind text, yes int, primary key(conv, who));
        create table if not exists support_practice(id integer primary key autoincrement, agent text, skill text, conv text, text text, answer text default '', state text default 'open');
        create table if not exists support_covered(conv text, message text, agent text, at real, primary key(conv, message));
        create table if not exists support_manners(who text primary key, state text);
        create table if not exists support_told(n integer primary key autoincrement, conv text, message text, step text, until int, at int);
        create table if not exists support_talks(conv text primary key, agent text, at integer);
        create table if not exists support_rests(agent text, at real, until real);
        create table if not exists support_issue(conv text primary key, issue text);
        create table if not exists support_fresh(issue text primary key, desk text, sample text);
        create table if not exists support_refreshed(agent text, issue text, primary key(agent, issue));""")
    # what helps the person
    def set_needs(s, account, needs, yes):
        keep = [x for x in R["needs"]["list"] if x in needs]
        if yes and keep: s.db.execute("insert or replace into support_needs values(?,?)", (account, json.dumps(keep)))
        else: s.db.execute("delete from support_needs where account=?", (account,))
        s.db.commit(); return s.needs_of(account)
    def needs_of(s, account):
        r = s.db.execute("select needs from support_needs where account=?", (account,)).fetchone(); return json.loads(r[0]) if r else []
    def needs_for(s, agent, conv):
        """Only whoever has the ticket now sees what helps the person."""
        c = s.s.get(conv)
        if c["owner"] != agent: raise PermissionError("only the responsible agent sees this")
        return s.needs_of(c["customer"])
    def idle_days(s, account):
        """The days of silence before each reminder and before a ticket is solved by itself: twice as many for someone who needs more time."""
        k = R["needs"]["slower"] if "more_time" in s.needs_of(account) else 1
        return {"remind": [d * k for d in R["idle"]["remind_days"]], "solve": R["idle"]["solve_days"] * k}
    # who else is on the ticket
    def may_share(s, conv): c = s.s.get(conv); return c["category"] not in R["with_you"]["never"] and c["category"] not in FAST
    def invite(s, by, conv, who, kind="colleague"):
        """The answer never says whether the username exists."""
        w = who.strip().lstrip("@").lower()
        if s.s.get(conv)["customer"] != by: raise PermissionError("only the person invites")
        if not s.may_share(conv): raise PermissionError("nobody else is added to a personal, safety or security ticket")
        if not w or w == by or kind not in ("colleague", "for_me"): raise ValueError("a username and a reason are needed")
        if s.db.execute("select 1 from support_mates where conv=? and who=?", (conv, w)).fetchone(): return {"ok": True}
        if s.db.execute("select count(*) from support_mates where conv=?", (conv,)).fetchone()[0] >= R["with_you"]["max"]: raise ValueError("a ticket has at most five people")
        s.db.execute("insert into support_mates values(?,?,?,0)", (conv, w, kind)); s.db.commit(); s.s._log(conv, by, "invited"); return {"ok": True}
    def answer_invite(s, who, conv, yes):
        q = "update support_mates set yes=1 where conv=? and who=? and yes=0" if yes else "delete from support_mates where conv=? and who=? and yes=0"
        if s.db.execute(q, (conv, who)).rowcount != 1: raise PermissionError("no invitation waits")
        s.db.commit(); s.s._log(conv, "guest", "mate_in" if yes else "mate_no")
    def let_go(s, by, conv, who):
        """The person ends it or the one who was added leaves: at once."""
        if by not in (s.s.get(conv)["customer"], who): raise PermissionError("not yours")
        s.db.execute("delete from support_mates where conv=? and who=?", (conv, who)); s.db.commit(); s.s._log(conv, "person" if by != who else "guest", "mate_out")
    def may_read(s, who, conv):
        return s.s.get(conv)["customer"] == who or (s.may_share(conv) and s.db.execute("select 1 from support_mates where conv=? and who=? and yes=1", (conv, who)).fetchone() is not None)
    def may_write(s, who, conv): return s.may_read(who, conv) and (s.s.get(conv)["customer"] == who or s.s.get(conv)["state"] in OPEN)
    # a skill is earned
    def _skills(s, agent): r = s.db.execute("select skills from agents where agent=?", (agent,)).fetchone(); return json.loads(r[0] or "null") if r else None
    def sample(s, agent, skill, conv, text):
        """conv: a solved ticket a lead called good; its text loses everything personal before it is kept."""
        mine, c = s._skills(agent), s.s.get(conv)
        if mine is None or skill in mine: raise ValueError("this person already has the skill")
        acted = any(e["payload"]["conv"] == conv and e["device"] == agent for e in s.s.c.store.of("_support", "support.audit"))
        if c["state"] not in ("resolved", "closed") or c["category"] in FAST | {"complaint"} or c["owner"] == agent or acted: raise ValueError("not a sample for this person")
        if s.db.execute("select 1 from support_practice where agent=? and conv=?", (agent, conv)).fetchone(): raise ValueError("already practised")
        i = s.db.execute("insert into support_practice(agent,skill,conv,text) values(?,?,?,?)", (agent, skill, conv, blank(text))).lastrowid; s.db.commit(); return i
    def send_sample(s, agent, sid, answer):
        if not answer.strip(): raise ValueError("write an answer first")
        if s.db.execute("update support_practice set answer=?, state='sent' where id=? and agent=? and state='open'", (answer.strip(), sid, agent)).rowcount != 1: raise PermissionError("not yours to send")
        s.db.commit()
    def good(s, agent, skill): return s.db.execute("select count(*) from support_practice where agent=? and skill=? and state='good'", (agent, skill)).fetchone()[0]
    def judge(s, lead, sid, good):
        """A lead of the same desk reads it, never their own. True when the skill is won."""
        r = s.db.execute("select agent,skill,state from support_practice where id=?", (sid,)).fetchone(); l, h = s.s._agent(lead), r and s.s._agent(r[0])
        if not r or not l or l[0] != "support_lead" or lead == r[0] or not h or h[1] != l[1]: raise PermissionError("a lead of this desk reads it")
        if r[2] != "sent": raise ValueError("nothing to read yet")
        if r[1].startswith("issue:"):                                   # a new or changed problem: one good answer is enough
            s.db.execute("update support_practice set state=? where id=?", ("good" if good else "again", sid))
            if good: s.db.execute("insert or ignore into support_refreshed values(?,?)", (r[0], r[1][6:]))
            s.db.commit(); return bool(good)
        s.db.execute("update support_practice set state=? where id=?", ("good" if good else "again", sid)); won = bool(good) and s.good(r[0], r[1]) >= R["practice"]["good"]
        if won: s.db.execute("update agents set skills=? where agent=?", (json.dumps(sorted(set(s._skills(r[0])) | {r[1]})), r[0]))
        s.db.commit(); return won
    # a new or changed problem: nobody gets its tickets before one good practice answer on the sample the lead wrote
    def about(s, conv, issue):
        if issue: s.db.execute("insert or replace into support_issue values(?,?)", (conv, issue)); s.db.commit()
    def issue_of(s, conv): r = s.db.execute("select issue from support_issue where conv=?", (conv,)).fetchone(); return r[0] if r else None
    def release(s, issues):
        """A new version added or changed these problems: whoever practised them before practises again. All of them or none."""
        bad = [i for i in issues if i not in support_route.ISSUES]
        if bad: raise ValueError(f"not in the list of problems: {', '.join(sorted(bad))}")
        for i in issues:
            s.db.execute("insert or replace into support_fresh values(?,?,null)", (i, support_route.desk(support_route.ISSUES[i]["topic"]))); s.db.execute("delete from support_refreshed where issue=?", (i,))
            s.db.execute("update support_practice set state='again' where skill=? and state in ('open','sent')", (f"issue:{i}",))
        s.db.commit()
    def is_fresh(s, issue): return s.db.execute("select 1 from support_fresh where issue=?", (issue,)).fetchone() is not None
    def refreshed(s, agent): return [r[0] for r in s.db.execute("select issue from support_refreshed where agent=?", (agent,))]
    def fresh_for(s, agent):
        """New or changed problems of this person's team they have not practised, and whether a sample waits."""
        a, mine, done = s.s._agent(agent), s._skills(agent), s.refreshed(agent)
        if not a: return []
        return [{"issue": i, "sample": t is not None} for i, t in s.db.execute("select issue,sample from support_fresh where desk=? order by issue", (a[1],)) if i not in done and (mine is None or support_route.needs(support_route.ISSUES[i]["topic"], "", i)["skill"] in mine)]
    def write_sample(s, lead, issue, text):
        """The team's lead writes it; whoever explains a problem to the team knows it."""
        l, f = s.s._agent(lead), s.db.execute("select desk from support_fresh where issue=?", (issue,)).fetchone()
        if not l or l[0] != "support_lead" or not f or f[0] != l[1]: raise PermissionError("the lead of the problem's team writes the sample")
        if not text.strip(): raise ValueError("write the sample first")
        s.db.execute("update support_fresh set sample=? where issue=?", (blank(text.strip()), issue)); s.db.execute("insert or ignore into support_refreshed values(?,?)", (lead, issue)); s.db.commit()
    def sample_fresh(s, agent, issue):
        f = next((x for x in s.fresh_for(agent) if x["issue"] == issue), None)
        if not f: raise ValueError("nothing to practise here")
        if not f["sample"]: raise ValueError("the lead has not written a sample yet")
        now = s.db.execute("select id from support_practice where agent=? and skill=? and state in ('open','sent')", (agent, f"issue:{issue}")).fetchone()
        if now: return now[0]
        i = s.db.execute("insert into support_practice(agent,skill,conv,text) select ?,?,'',sample from support_fresh where issue=?", (agent, f"issue:{issue}", issue)).lastrowid; s.db.commit(); return i
    def can_take(s, agent, conv):
        """The skill and right for the ticket, nobody they know, and its problem practised when it is new or changed."""
        c, i = s.s.get(conv), s.issue_of(conv); d, sk, ri, kn = s.db.execute("select dept,skills,rights,knows from agents where agent=?", (agent,)).fetchone()
        topic = c["category"] if c["category"] in R["topic_skill"] else "general"; need = support_route.needs(topic, c["product"] or "", i)
        return support_route.can_solve({"account": c["account"] or c["customer"], "desk": c["owner"][6:], "skill": need["skill"], "right": need["right"], "fresh": i if i and s.is_fresh(i) else None},
                                       {"id": agent, "desk": d, "skills": json.loads(sk or "null"), "rights": json.loads(ri or "null"), "knows": json.loads(kn or "[]"), "refreshed": s.refreshed(agent)})
    # a time instead of waiting (SUPPORT 14.5): the same answers as the app's engine
    def _talkers(s, conv):
        """Who can solve it, on duty now or not; those who speak the person's language first."""
        c = s.s.get(conv); rows = [(a, json.loads(lg)) for a, lg in s.db.execute("select agent,languages from agents where dept=? order by agent", (c["owner"][6:],)) if s.can_take(a, conv)]
        same = [a for a, lg in rows if any(x.split("-")[0] == (c["language"] or "en").split("-")[0] for x in lg)]; return same or [a for a, _ in rows]
    def _talks(s, but=""): return [{"who": a, "at": at} for a, at in s.db.execute("select agent,at from support_talks where conv<>?", (but,))]
    def _cal(s, conv): d = s.s.get(conv)["owner"][6:]; return support_route.REG["calendars"][next((x["calendar"] for x in support_route.REG["desks"] if x["id"] == d), "office")]
    def time_of(s, conv): r = s.db.execute("select at from support_talks where conv=?", (conv,)).fetchone(); return r and r[0]
    def _waits(s, account, conv):
        """Only the person's own waiting ticket; an urgent matter is helped now and never put off."""
        c = s.s.get(conv) if s.db.execute("select 1 from convs where conv=?", (conv,)).fetchone() else None
        if not c or account not in (c["customer"], c["account"]): raise PermissionError("not your ticket")
        return c["state"] == "queued" and c["category"] not in FAST
    def free_times(s, account, conv, now=None): return support_route.free_times(s._cal(conv), int(_now(now) // 60), s._talkers(conv), s._talks(conv)) if s._waits(account, conv) else []
    def choose_time(s, account, conv, start, now=None):
        if type(start) is not int or start not in s.free_times(account, conv, now): return {"ok": False, "why": "time"}
        talks = s._talks(conv); on = {a for a, in s.db.execute("select agent from agents where available=1")}
        who = min((a for a in s._talkers(conv) if support_route.free_at(a, start, talks)), key=lambda a: (a not in on, sum(x["who"] == a for x in talks)))
        s.db.execute("insert or replace into support_talks values(?,?,?)", (conv, who, start)); s.db.commit(); s.s._log(conv, "customer", "time_chosen"); return {"ok": True, "at": start}
    def give_back_time(s, account, conv):
        """Back in the line at the old place."""
        s._waits(account, conv)
        if s.time_of(conv) is None: return {"ok": False, "why": "step"}
        s.db.execute("delete from support_talks where conv=?", (conv,)); s.db.commit(); s.s._log(conv, "customer", "time_given_back"); return {"ok": True}
    def times_come(s, now=None):
        """Each time that has come: to its own helper when they are there, else first to anybody who can, else back in the line at the old place."""
        out, at = [], int(_now(now) // 60)
        for conv, who in s.db.execute("select conv,agent from support_talks where at<=? order by at", (at,)).fetchall():
            s.db.execute("delete from support_talks where conv=?", (conv,)); s.db.commit(); c = s.s.get(conv)
            if c["state"] != "queued": continue
            there = s.db.execute("select 1 from agents where agent=? and available=1", (who,)).fetchone() and not s.resting(who, now) and s.can_take(who, conv)
            topic, i = c["category"] if c["category"] in R["topic_skill"] else "general", s.issue_of(conv)
            who = who if there else s.s._pick(c["owner"][6:], c["language"], need=support_route.needs(topic, c["product"] or "", i), account=c["account"] or c["customer"], issue=i)
            if who: s.s._own(conv, "agent", who, "assigned"); s.s._log(conv, "system", "given_at_its_time"); out.append(conv)
        return out
    def times_near(s, now=None): at = int(_now(now) // 60); return s.db.execute("select conv,at from support_talks where at>? and at<=?", (at, at + R["choose_time"]["remind_minutes"])).fetchall()
    # a message that hurts, and a rest
    def cover(s, agent, conv, message, now=None):
        if s.s.get(conv)["owner"] != agent: raise PermissionError("only the responsible agent covers a message")
        if s.db.execute("insert or ignore into support_covered values(?,?,?,?)", (conv, message, agent, _now(now))).rowcount: s.s._log(conv, agent, "covered")
        s.db.commit()
    # the person is reminded politely and the chat is paused for a short time when it goes on (LynkChat's rules, core/chat_cover.py)
    def _manner(s, who): r = s.db.execute("select state from support_manners where who=?", (who,)).fetchone(); return json.loads(r[0]) if r else chat_cover.new()
    def _may_pause(s, conv):
        c = s.s.get(conv); return c["category"] not in FAST and c["category"] not in chat_cover.MN["support"]["never_paused"] and not s.db.execute("select 1 from support_needs where account=? and needs not in ('', '[]')", (c["account"] or c["customer"],)).fetchone()
    def waits(s, conv, who, text, now=None):
        """Before a person's message comes in: "" or paused. A cry for help and what cannot wait always come through."""
        return chat_cover.may_write(s._manner(who), int(_now(now) // 60), text) if s._may_pause(conv) else ""
    def heard(s, conv, who, message, text, now=None):
        """A person's message came in: covered when it may hurt, and what they are told, or "". The words are kept nowhere here."""
        if not chat_cover.cover(text): return ""
        owner = s.s.get(conv)["owner"]; s.db.execute("insert or ignore into support_covered values(?,?,?,?)", (conv, message, owner or "", _now(now))); s.s._log(conv, owner or "system", "covered")
        st, at, m = s._manner(who), int(_now(now) // 60), chat_cover.MN["support"]; step = chat_cover.step(st, message, at, m["warnings"], m["pause_minutes"], s._may_pause(conv))
        if step: s.db.execute("insert or replace into support_manners values(?,?)", (who, json.dumps(st))); s.db.execute("insert into support_told(conv, message, step, until, at) values(?,?,?,?,?)", (conv, message, step, st["until"], at))
        s.db.commit(); return step
    def not_hurtful(s, agent, conv, who, message, now=None):
        """A reminder that was wrong is taken back with an apology."""
        if s.s.get(conv)["owner"] != agent: raise PermissionError("only the responsible agent")
        s.db.execute("delete from support_covered where conv=? and message=?", (conv, message)); st = s._manner(who); back = chat_cover.mistake(st, message)
        if back: s.db.execute("insert or replace into support_manners values(?,?)", (who, json.dumps(st))); s.db.execute("insert into support_told(conv, message, step, until, at) values(?,?,'sorry',0,?)", (conv, message, int(_now(now) // 60)))
        s.s._log(conv, agent, "uncovered"); s.db.commit(); return back
    def says_mistake(s, who):
        st = s._manner(who); st["asked"] = bool(st["hits"]); s.db.execute("insert or replace into support_manners values(?,?)", (who, json.dumps(st))); s.db.commit(); return st["asked"]
    def told(s, conv): return s.db.execute("select message, step, until, at from support_told where conv=? order by n", (conv,)).fetchall()
    def covered(s, conv): return [r[0] for r in s.db.execute("select message from support_covered where conv=? order by at", (conv,))]
    def rough(s, lead, now=None):
        l = s.s._agent(lead)
        if not l or l[0] != "support_lead": raise PermissionError("leads only")
        return [r[0] for r in s.db.execute("select distinct v.conv from support_covered v join agents a on a.agent=v.agent where a.dept=? and v.at>?", (l[1], _now(now) - 86400))]
    def _hard(s, conv):
        """The fast lane, a higher level, or a ticket that came back."""
        c = s.s.get(conv); solved = sum(e["payload"]["conv"] == conv and e["payload"]["action"] == "resolved" for e in s.s.c.store.of("_support", "support.audit"))
        return c["category"] in FAST or c["priority"] in HARD_LEVELS or solved > 1
    def may_rest(s, agent, now=None):
        t, q, a = _now(now), R["rest"], s.s._agent(agent); took = [r[0] for r in s.db.execute("select at from support_rests where agent=? order by at", (agent,))]
        if not a or not a[3] or s.resting(agent, t) or sum(x > t - 86400 for x in took) >= q["a_day"]: return False
        since = max(t - q["within"] * 60, took[-1] if took else 0)
        if s.db.execute("select 1 from support_covered where agent=? and at>?", (agent, since)).fetchone(): return True
        return any(e["device"] == agent and e["payload"]["action"] == "resolved" and _at(e["ts"]) > since and s._hard(e["payload"]["conv"]) for e in s.s.c.store.of("_support", "support.audit"))
    def rest(s, agent, now=None):
        t = _now(now)
        if not s.may_rest(agent, t): raise PermissionError("a rest follows a hard ticket, at most four a day")
        s.db.execute("insert into support_rests values(?,?,?)", (agent, t, t + R["rest"]["minutes"] * 60)); s.db.commit()
    def ready(s, agent, now=None): s.db.execute("update support_rests set until=? where agent=? and until>?", (_now(now), agent, _now(now))); s.db.commit()
    def resting(s, agent, now=None): return s.db.execute("select 1 from support_rests where agent=? and until>?", (agent, _now(now))).fetchone() is not None
