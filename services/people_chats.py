"""LynkChat for people, the post office (CHAT step 2; rules: catalog/people-chats.v1.json, core/people_chats.py; the device is
ts/src/peoplechat.ts, whose PhPost keeps the same rules for its tests).

It carries sealed messages between people's devices and can read none of them. A message is deleted the moment a device fetched it, and
after 30 days if nobody came. It keeps who may reach whom, never what was written. It cannot put a person into a group or a device onto an
account unseen: the devices themselves check that (sealed invitations, and an older device's signature). It writes no event with a person's
contact in it. Closed for real people until the gates in the register are done (later item people_chats_gates)."""
import json
import re

from core import people_chats as P
from services.support import Safety

DAY = 1440
KEY, B64 = re.compile(r"[A-Za-z0-9_-]{1,64}"), re.compile(r"[A-Za-z0-9+/]+={0,2}")
MOST_BYTES = 65536


def _b64(x, most=MOST_BYTES):
    return isinstance(x, str) and 0 < len(x) <= most and bool(B64.fullmatch(x))


def _count(x):
    return isinstance(x, int) and not isinstance(x, bool) and 0 <= x < 2 ** 53


def sealed(x):
    """The exact shape of a sealed message and nothing beside it, so plain words can never travel along by mistake."""
    if not isinstance(x, dict) or not {"head", "body"} <= set(x) <= {"head", "body", "first"}: return False
    h, f = x["head"], x.get("first")
    if not (isinstance(h, dict) and set(h) == {"dh", "pn", "n"} and _b64(h["dh"], 100) and _count(h["pn"]) and _count(h["n"]) and _b64(x["body"])): return False
    return f is None or (isinstance(f, dict) and set(f) == {"ik", "sign", "ek", "opk"} and all(_b64(f[k], 100) for k in ("ik", "sign", "ek")) and (f["opk"] is None or _count(f["opk"])))


def sealed_group(x):
    return isinstance(x, dict) and set(x) == {"key", "n", "body", "sig"} and _b64(x["key"], 100) and _count(x["n"]) and _b64(x["body"]) and _b64(x["sig"], 200)


class PeopleChats:
    def __init__(s, platform):
        s.p, s.db = platform, platform.c.store.db
        s.open = P.RULES["opens"]["open"]
        s.safety = Safety(platform.c, platform.ids, platform.support)
        s.db.executescript("""
        create table if not exists pp_person(person text primary key, child int default 0, guardian text);
        create table if not exists pp_device(person text, device text, keys text, by_device text, vouch text, primary key(person, device));
        create table if not exists pp_once(person text, device text, id int, pub text, primary key(person, device, id));
        create table if not exists pp_box(n integer primary key autoincrement, person text, device text, sender text, sender_device text, what text, grp text, seal text, at int);
        create table if not exists pp_pair(a text, b text, primary key(a, b));
        create table if not exists pp_wait(sender text, reader text, primary key(sender, reader));
        create table if not exists pp_no(sender text, reader text, at int, primary key(sender, reader));
        create table if not exists pp_block(person text, who text, primary key(person, who));
        create table if not exists pp_new(sender text, day int, n int, primary key(sender, day));
        create table if not exists pp_yes(child text, who text, primary key(child, who));
        create table if not exists pp_group(grp text, person text, primary key(grp, person));
        create table if not exists pp_unlisted(person text primary key);
        create index if not exists pp_box_who on pp_box(person, device, n);
        """)

    def _one(s, q, *a): return s.db.execute(q, a).fetchone()
    def _name(s, person): return s._one("select username from acct_people where person=?", person)[0]
    def _who(s, username):
        r = s._one("select a.person from acct_people a join pp_person p on p.person=a.person where a.username=? and a.status='active'", str(username).lstrip("@").lower())
        return r[0] if r else None

    # ---- people and their devices ------------------------------------------------------------------------------------------------------
    def start(s, person, guardian=None):
        """Somebody with an account switches personal chats on. A child's account exists only through a parent, who then says who may write."""
        if not s.open: return {"ok": False, "why": "closed"}
        if not s._one("select 1 from acct_people where person=? and status='active'", person) or (guardian and not s._one("select 1 from pp_person where person=? and child=0", guardian)): return {"ok": False, "why": "person"}
        with s.db: s.db.execute("insert or ignore into pp_person values(?,?,?)", (person, int(bool(guardian)), guardian))
        return {"ok": True}

    def approve(s, guardian, child, username, yes=True):
        """Only the child's own parent decides who reaches the child."""
        who = s._who(username)
        if not who or not s._one("select 1 from pp_person where person=? and guardian=?", child, guardian): return {"ok": False, "why": "guardian"}
        with s.db:
            s.db.execute("insert or ignore into pp_yes values(?,?)" if yes else "delete from pp_yes where child=? and who=?", (child, who))
            if not yes: s.db.execute("delete from pp_box where person=? and sender=?", (child, who))
        return {"ok": True}

    def publish(s, person, device, keys, once=(), by=None, vouch=None):
        """A device's open keys. The first device needs none before it; every other one carries an older device's signature, which the other
        people's devices check themselves: a signature the cloud made up would be left out by all of them."""
        if not s.open: return {"ok": False, "why": "closed"}
        if not s._one("select 1 from pp_person where person=?", person): return {"ok": False, "why": "person"}
        ok = KEY.fullmatch(str(device)) and isinstance(keys, dict) and set(keys) == {"ik", "sign", "spk", "sig"} and all(_b64(keys[k], 200) for k in keys) and all(_count(i) and _b64(pub, 100) for i, pub in once)
        if not ok or len(once) > P.RULES["crypto"]["first_keys"]: return {"ok": False, "why": "keys"}
        have = [d for (d,) in s.db.execute("select device from pp_device where person=?", (person,))]
        if device in have: return {"ok": False, "why": "exists"}
        if have and (by not in have or not _b64(vouch or "", 200)): return {"ok": False, "why": "older_device"}
        if len(have) >= P.RULES["messages"]["devices"]: return {"ok": False, "why": "devices"}
        with s.db:
            s.db.execute("insert into pp_device values(?,?,?,?,?)", (person, device, json.dumps(keys), by if have else None, vouch if have else None))
            s.db.executemany("insert into pp_once values(?,?,?,?)", [(person, device, i, pub) for i, pub in once])
        return {"ok": True}

    def more_keys(s, person, device, once):
        """A device fills its stock of one-time keys up again; a number that was ever used is refused."""
        if not s._one("select 1 from pp_device where person=? and device=?", person, device): return {"ok": False, "why": "device"}
        if len(once) > P.RULES["crypto"]["first_keys"] or not all(_count(i) and _b64(pub, 100) for i, pub in once): return {"ok": False, "why": "keys"}
        with s.db: s.db.executemany("insert or ignore into pp_once values(?,?,?,?)", [(person, device, i, pub) for i, pub in once])
        return {"ok": True}

    def keys_left(s, person, device): return s._one("select count(*) from pp_once where person=? and device=? and pub<>''", person, device)[0]

    def devices(s, username, take=False):
        """A person's devices as everyone may see them; with take, each hands out one one-time key and forgets it."""
        who, out = s._who(username), []
        if not who: return out
        for d, keys, by, vouch in s.db.execute("select device, keys, by_device, vouch from pp_device where person=? order by rowid", (who,)).fetchall():
            o = s._one("select id, pub from pp_once where person=? and device=? and pub<>'' order by id", who, d) if take else None
            if o:
                with s.db: s.db.execute("update pp_once set pub='' where person=? and device=? and id=?", (who, d, o[0]))
            out.append({"id": d, "keys": {**json.loads(keys), "opk": {"id": o[0], "pub": o[1]} if o else None}, "by": by, "vouch": vouch})
        return out

    def close_device(s, person, device):
        """A lost phone: closed from any other device in one step; what waited for it is deleted unread."""
        with s.db:
            n = s.db.execute("delete from pp_device where person=? and device=?", (person, device)).rowcount
            for t in ("pp_once", "pp_box"): s.db.execute(f"delete from {t} where person=? and device=?", (person, device))
        return {"ok": n == 1}

    # ---- carrying ------------------------------------------------------------------------------------------------------------------------
    def _judge(s, sender, reader, at):
        child = s._one("select child from pp_person where person=?", reader)[0]
        no = s._one("select at from pp_no where sender=? and reader=?", sender, reader); new = s._one("select n from pp_new where sender=? and day=?", sender, at // DAY)
        return P.reach(blocked=bool(s._one("select 1 from pp_block where person=? and who=?", reader, sender)), friends=bool(s._one("select 1 from pp_pair where a=? and b=?", *sorted((sender, reader)))),
                       child=bool(child), approved=bool(s._one("select 1 from pp_yes where child=? and who=?", reader, sender)), waiting=int(bool(s._one("select 1 from pp_wait where sender=? and reader=?", sender, reader))),
                       new_today=new[0] if new else 0, since_no=(at - no[0]) // DAY if no else None)

    def put(s, person, device, to, seals, at, group=None):
        """seals: [{"device", "seal"}], one for each device of the reader. The writer hears only what the rule lets them know."""
        if not s.open: return {"ok": False, "why": "closed"}
        if not s._one("select 1 from pp_device where person=? and device=?", person, device): return {"ok": False, "why": "device"}
        who = s._who(to)
        if not who: return {"ok": False, "why": "person"}
        if not seals or len(seals) > P.RULES["messages"]["devices"] or not all(isinstance(x, dict) and set(x) == {"device", "seal"} and sealed(x["seal"]) for x in seals): return {"ok": False, "why": "seal"}
        what, both = "message", group and all(s._one("select 1 from pp_group where grp=? and person=?", group, x) for x in (person, who))
        if both and s._one("select child from pp_person where person=?", who)[0] and not s._one("select 1 from pp_yes where child=? and who=?", who, person): return {"ok": True}
        if who != person and not both:
            go, why = s._judge(person, who, at)
            if go == "no": return {"ok": False, "why": why}
            if go == "quiet":
                if why != "blocked":
                    with s.db: s.db.execute("insert or ignore into pp_wait values(?,?)", (person, who))
                return {"ok": True}
            if go == "ask":
                what = "request"
                with s.db:
                    s.db.execute("insert or ignore into pp_wait values(?,?)", (person, who))
                    s.db.execute("insert into pp_new values(?,?,1) on conflict(sender, day) do update set n=n+1", (person, at // DAY))
        real = {d for (d,) in s.db.execute("select device from pp_device where person=?", (who,))}
        with s.db: s.db.executemany("insert into pp_box(person, device, sender, sender_device, what, grp, seal, at) values(?,?,?,?,?,?,?,?)", [(who, x["device"], person, device, what, None, json.dumps(x["seal"]), at) for x in seals if x["device"] in real])
        return {"ok": True}

    def put_group(s, person, device, group, seal, at):
        """One sealed text for everyone in the group; who has no key for it simply cannot open it."""
        if not s.open: return {"ok": False, "why": "closed"}
        if not s._one("select 1 from pp_device where person=? and device=?", person, device): return {"ok": False, "why": "device"}
        if not s._one("select 1 from pp_group where grp=? and person=?", group, person): return {"ok": False, "why": "group"}
        if not sealed_group(seal): return {"ok": False, "why": "seal"}
        rows = s.db.execute("select d.person, d.device, p.child from pp_group g join pp_device d on d.person=g.person join pp_person p on p.person=d.person where g.grp=? order by d.person, d.device", (group,)).fetchall()
        young = s._one("select child from pp_person where person=?", person)[0]
        rows = [(w, d) for w, d, child in rows if (w, d) != (person, device) and (not child or w == person or s._one("select 1 from pp_yes where child=? and who=?", w, person))
                and (not young or w == person or s._one("select 1 from pp_yes where child=? and who=?", person, w))]
        with s.db: s.db.executemany("insert into pp_box(person, device, sender, sender_device, what, grp, seal, at) values(?,?,?,?,'group',?,?,?)", [(w, d, person, device, group, json.dumps(seal), at) for w, d in rows])
        return {"ok": True}

    def take(s, person, device, got=0):
        """What waits for a device. Everything up to got, the last number the device has safely, is deleted first, so a line that drops in the
        middle loses nothing and nothing is kept once it arrived."""
        with s.db: s.db.execute("delete from pp_box where person=? and device=? and n<=?", (person, device, got))
        out = []
        for n, sender, d, what, grp, seal, at in s.db.execute("select n, sender, sender_device, what, grp, seal, at from pp_box where person=? and device=? order by n limit 500", (person, device)).fetchall():
            out.append({"n": n, "from": s._name(sender), "device": d, "at": at, "what": what, "group": grp, "seal": None if what == "group" else json.loads(seal), "gseal": json.loads(seal) if what == "group" else None})
        return out

    def tidy(s, at):
        with s.db:
            s.db.execute("delete from pp_new where day<?", (at // DAY - 1,))
            return s.db.execute("delete from pp_box where at<=?", (at - P.RULES["messages"]["waits_days"] * DAY,)).rowcount

    # ---- by phone number ---------------------------------------------------------------------------------------------------------------------
    def by_phone(s, person, on):
        """Whether people who have this person's number may ask to chat."""
        with s.db: s.db.execute("delete from pp_unlisted where person=?" if on else "insert or ignore into pp_unlisted values(?)", (person,))
        return {"ok": True}

    def ask_by_phone(s, person, device, phone_ref, at):
        """Asks whoever has this number. The answer is the same whatever happens, so a number never tells who is behind it; only the day's
        limit for new people is said, and it counts every number asked."""
        if not s.open: return {"ok": False, "why": "closed"}
        if not s._one("select 1 from pp_device where person=? and device=?", person, device): return {"ok": False, "why": "device"}
        n = s._one("select n from pp_new where sender=? and day=?", person, at // DAY)
        if n and n[0] >= P.RULES["reach"]["new_people_a_day"]: return {"ok": False, "why": "too_many_new"}
        with s.db: s.db.execute("insert into pp_new values(?,?,1) on conflict(sender, day) do update set n=n+1", (person, at // DAY))
        r = s.p.account.auth.db.execute("select person from identities where phone=?", (phone_ref,)).fetchone(); who = r[0] if r else None
        here = who and who != person and s._one("select child from pp_person where person=?", who)
        if not here or here[0] or s._one("select 1 from pp_unlisted where person=?", who): return {"ok": True}
        go, _why = s._judge(person, who, at)
        if go != "ask": return {"ok": True}
        with s.db:
            s.db.execute("insert or ignore into pp_wait values(?,?)", (person, who))
            s.db.executemany("insert into pp_box(person, device, sender, sender_device, what, grp, seal, at) values(?,?,?,?,'ask',null,'null',?)", [(who, d, person, device, at) for (d,) in s.db.execute("select device from pp_device where person=?", (who,)).fetchall()])
        return {"ok": True}

    # ---- yes, no, block, groups ------------------------------------------------------------------------------------------------------------
    def answer(s, person, username, yes, at):
        """The reader's own yes or no. A no is told to nobody."""
        who = s._who(username)
        if not who or not s._one("select 1 from pp_wait where sender=? and reader=?", who, person): return {"ok": False, "why": "nothing"}
        with s.db:
            s.db.execute("delete from pp_wait where sender=? and reader=?", (who, person))
            if yes: s.db.execute("insert or ignore into pp_pair values(?,?)", tuple(sorted((who, person)))); s.db.execute("delete from pp_wait where sender=? and reader=?", (person, who))
            else: s.db.execute("insert or replace into pp_no values(?,?,?)", (who, person, at))
        return {"ok": True}

    def block(s, person, username, on=True):
        who = s._who(username)
        if not who or who == person: return {"ok": False, "why": "person"}
        with s.db:
            s.db.execute("insert or ignore into pp_block values(?,?)" if on else "delete from pp_block where person=? and who=?", (person, who))
            if on: s.db.execute("delete from pp_box where person=? and sender=? and what<>'group'", (person, who))
        return {"ok": True}

    def enter(s, person, group):
        """A person's own device says that it joined. A child joins only when the parent approved every one already in it."""
        if not KEY.fullmatch(str(group)): return {"ok": False, "why": "group"}
        inside = [x for (x,) in s.db.execute("select person from pp_group where grp=?", (group,)) if x != person]
        if s._one("select child from pp_person where person=?", person)[0] and any(not s._one("select 1 from pp_yes where child=? and who=?", person, x) for x in inside): return {"ok": False, "why": "guardian"}
        kids = [x for x in inside if s._one("select child from pp_person where person=?", x)[0]]   # with a child inside, only somebody its parent approved comes in; nobody is told why
        if any(not s._one("select 1 from pp_yes where child=? and who=?", kid, person) for kid in kids): return {"ok": False, "why": "ended"}
        if len(inside) >= P.RULES["groups"]["people"]: return {"ok": False, "why": "full"}
        with s.db: s.db.execute("insert or ignore into pp_group values(?,?)", (group, person))
        return {"ok": True}

    def exit(s, person, group, by=None):
        """Leaves, or is taken out by somebody inside; the others' devices follow only an admin's own sealed word."""
        if by and not s._one("select 1 from pp_group where grp=? and person=?", group, by): return {"ok": False, "why": "group"}
        with s.db:
            n = s.db.execute("delete from pp_group where grp=? and person=?", (group, person)).rowcount
        return {"ok": n == 1}

    # ---- reports, the law, and leaving -----------------------------------------------------------------------------------------------------
    def report(s, person, username, reason, texts, now=None):
        """The reporter's own device opened and picked these messages. They go to the desk, into the vault, and the other side is told nothing."""
        who, R = s._who(username), P.RULES["report"]
        if not who or who == person: return {"ok": False, "why": "person"}
        if reason not in R["reasons"] or len(texts) > R["messages_max"] or any(not isinstance(t, str) or len(t) > P.RULES["messages"]["text_chars"] for t in texts): return {"ok": False, "why": "reason"}
        ref = s.p.vault.put(f"report|{person}", "report_words", json.dumps(list(texts), ensure_ascii=False)) if texts else None
        rid = s.safety.report(s.p.account._lynkid(person), R["reasons"][reason], {"about": s.p.account._lynkid(who), "reason": reason, "from": "people_chat", "words": ref, "picked": len(texts)})
        if R["blocks"]: s.block(person, username)
        return {"ok": True, "id": rid}

    def held(s, person):
        """Everything LynkOmni can say about a person's chats, to the person or to a court: never a word, because it has none."""
        n = lambda q: s._one(q, person)[0]
        return {"devices": n("select count(*) from pp_device where person=?"), "waiting_sealed": n("select count(*) from pp_box where person=?"), "groups": n("select count(*) from pp_group where person=?"), "words": None}

    def forget(s, person):
        """The account closes: keys, waiting messages and every tie go for good."""
        with s.db:
            for t in ("pp_person", "pp_device", "pp_once", "pp_box", "pp_block", "pp_group", "pp_unlisted"): s.db.execute(f"delete from {t} where person=?", (person,))
            s.db.execute("delete from pp_box where sender=?", (person,)); s.db.execute("delete from pp_pair where a=? or b=?", (person, person)); s.db.execute("delete from pp_yes where child=? or who=?", (person, person)); s.db.execute("delete from pp_block where who=?", (person,)); s.db.execute("delete from pp_new where sender=?", (person,))
            for t in ("pp_wait", "pp_no"): s.db.execute(f"delete from {t} where sender=? or reader=?", (person, person))
