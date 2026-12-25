"""LynkChat's CHAT additions in the cloud (locked 25 December 2026; rules core/chat_world.py, catalog/chat-world.v1.json).

The cloud judges for itself what a device already showed: chat links and guests, the month's conversations, answers written without
internet (each once, a second answer held for its writer), what two sides agreed, who may be written to first, and offers to people
who said yes. Words are kept only sealed away in the vault, never in a table here, an event or a log. The owner is told at 80 of 100
and when the limit is reached; nobody is refused and nothing is charged without the owner's own yes. A business is never told that a
person stopped or blocked it. Times are whole minutes since 1970 (UTC)."""
import json
import re
import secrets

from core import chat_world as W
from services.billing import CHAT_LIMITS

OWNER_ROLES = ("owner",)


class ChatWorld:
    def __init__(s, platform):
        s.p, s.db = platform, platform.c.store.db
        s.db.executescript("""
        create table if not exists cw_link(business text, link text, place text, name text, is_on int default 1, uses int default 0, primary key(business, link));
        create table if not exists cw_guest(guest text primary key, business text, link text, device text, lang text, conv text, contact text, last int);
        create table if not exists cw_write(guest text, at int);
        create table if not exists cw_msg(n integer primary key autoincrement, business text, conv text, ref text, by_whom text, customer int, words text, at int, answered text, unique(business, ref));
        create table if not exists cw_held(business text, ref text, conv text, by_whom text, words text, why text, primary key(business, ref));
        create table if not exists cw_use(business text, month text, used int default 0, extra int default 0, charged int default 0, told text default '[]', primary key(business, month));
        create table if not exists cw_agree(id text primary key, state text, a text, words text);
        create table if not exists cw_sender(id text primary key, since int, sent int default 0, bad int default 0, state text default 'ok', decided_by text, appeal text default 'none');
        create table if not exists cw_mark(id text, mark text, primary key(id, mark));
        create table if not exists cw_person(person text primary key, zone text, child int);
        create table if not exists cw_yes(person text, business text, what text, primary key(person, business, what));
        create table if not exists cw_reached(id text, day int, person text, primary key(id, day, person));
        create table if not exists cw_got(person text, offer text, business text, at int, primary key(person, offer, business));
        create index if not exists cw_msg_conv on cw_msg(business, conv, n); create index if not exists cw_write_guest on cw_write(guest, at);
        """)

    def _one(s, q, *a):
        return s.db.execute(q, a).fetchone()

    def _plan(s, business):
        return s.p.billing.tier(business, "lynkchat")

    # ---- links and guests ------------------------------------------------------------------------------------------------------------
    def add_link(s, business, place, name):
        if place not in W.REACH["link_places"]: return {"ok": False, "why": "place"}
        if not name.strip(): return {"ok": False, "why": "empty"}
        most = CHAT_LIMITS[s._plan(business)]["links"]
        if most is not None and s._one("select count(*) from cw_link where business=? and is_on=1", business)[0] >= most: return {"ok": False, "why": "plan"}
        link = f"ln-{s._one('select count(*) from cw_link where business=?', business)[0] + 1}"
        with s.db: s.db.execute("insert into cw_link(business, link, place, name) values(?,?,?,?)", (business, link, place, name.strip()))
        return {"ok": True, "id": link}

    def switch_link(s, business, link, on):
        """A code that was switched off still opens the business's chat; it only stops counting towards the plan."""
        with s.db: return {"ok": s.db.execute("update cw_link set is_on=? where business=? and link=?", (int(on), business, link)).rowcount == 1}

    def scan(s, business, link, device, lang, at):
        """device is the phone's own random number, never a serial number. The same phone on the same link goes on with the same chat."""
        if not s._one("select 1 from cw_link where business=? and link=?", business, link): return {"ok": False, "why": "link"}
        g = s._one("select guest from cw_guest where business=? and link=? and device=? and ?-last<=?", business, link, device, at, W.REACH["guest_days"] * W.DAY)
        if g: return {"ok": True, "guest": g[0]}
        guest = "gu-" + secrets.token_hex(8)
        with s.db:
            s.db.execute("insert into cw_guest values(?,?,?,?,?,?,?,?)", (guest, business, link, device, lang, None, None, at))
            s.db.execute("update cw_link set uses=uses+1 where business=? and link=?", (business, link))
        return {"ok": True, "guest": guest}

    def guest_write(s, guest, ref, text, at):
        g = s._one("select business, conv from cw_guest where guest=?", guest)
        if not g: return {"ok": False, "why": "guest"}
        if not text.strip(): return {"ok": False, "why": "empty"}
        business, conv = g; key = f"{guest}|{ref}"
        if s._one("select 1 from cw_msg where business=? and ref=?", business, key): return {"ok": True, "conv": conv, "again": True}
        if s._one("select count(*) from cw_write where guest=? and at>?", guest, at - 1)[0] >= W.REACH["guest_writes_per_minute"]: return {"ok": False, "why": "slow_down"}
        new = conv is None; conv = conv or "cv-" + secrets.token_hex(8)
        with s.db:
            s.db.execute("delete from cw_write where guest=? and at<=?", (guest, at - 1))
            s.db.execute("insert into cw_write values(?,?)", (guest, at))
            s.db.execute("update cw_guest set conv=?, last=? where guest=?", (conv, at, guest))
        s._keep(business, conv, key, guest, True, text, at)
        return {"ok": True, "conv": conv, **({"use": s.conversation(business, at)} if new else {})}

    def leave_contact(s, guest, ref):
        """Only the vault's reference, never the address or the number."""
        if not re.fullmatch(r"pii_[0-9a-f]+", ref): return {"ok": False, "why": "vault"}
        with s.db: return {"ok": s.db.execute("update cw_guest set contact=? where guest=?", (ref, guest)).rowcount == 1}

    def seen_by(s, guest):
        """What a business sees of a guest: whether an answer can reach them, never how."""
        g = s._one("select contact from cw_guest where guest=?", guest)
        return {"name": "guest" if g else "", "reach": bool(g and g[0]), "contact": None}

    # ---- messages and answers written offline ----------------------------------------------------------------------------------------
    def _keep(s, business, conv, ref, by, customer, text, at):
        words = s.p.vault.put(conv, "chat_words", text)
        with s.db: s.db.execute("insert into cw_msg(business, conv, ref, by_whom, customer, words, at) values(?,?,?,?,?,?,?)", (business, conv, ref, by, int(customer), words, at))

    def _thread(s, business, conv):
        return [{"ref": r, "customer": bool(c), "answered": a} for r, c, a in s.db.execute("select ref, customer, answered from cw_msg where business=? and conv=? order by n", (business, conv))]

    def answer(s, business, conv, ref, person, text, at, seen=None, anyway=False):
        """One answer from a device, written online or not, delivered once or many times. ref is the answer's own number."""
        if s._one("select 1 from cw_msg where business=? and ref=?", business, ref): return {"ok": True, "again": True}
        if not text.strip(): return {"ok": False, "why": "empty"}
        thread = s._thread(business, conv)
        if not thread: return {"ok": False, "why": "conversation"}
        why, answers = W.offline_answer(thread, seen)
        if why and not anyway:
            if not s._one("select 1 from cw_held where business=? and ref=?", business, ref):
                words = s.p.vault.put(conv, "chat_words", text)
                with s.db: s.db.execute("insert into cw_held values(?,?,?,?,?,?)", (business, ref, conv, person, words, why))
            return {"ok": False, "why": why, "held": True}
        s._keep(business, conv, ref, person, False, text, at)
        with s.db:
            s.db.executemany("update cw_msg set answered=? where business=? and ref=?", [(ref, business, r) for r in answers])
            s.db.execute("delete from cw_held where business=? and ref=?", (business, ref))
        return {"ok": True, "answered": len(answers)}

    def release(s, business, ref, person, send, at):
        """The writer sends the held answer anyway, or throws it away; nobody else can."""
        h = s._one("select conv, words from cw_held where business=? and ref=? and by_whom=?", business, ref, person)
        if not h: return {"ok": False, "why": "missing"}
        text = s.p.vault.get(h[1])
        with s.db:
            s.db.execute("delete from cw_held where business=? and ref=?", (business, ref)); s.db.execute("delete from pii_vault where ref=?", (h[1],))
        return s.answer(business, h[0], ref, person, text, at, anyway=True) if send else {"ok": True}

    def read(s, business, conv):
        return [{"ref": r, "customer": bool(c), "text": s.p.vault.get(w) or "", "at": t, "answered": bool(a)} for r, c, w, t, a in
                s.db.execute("select ref, customer, words, at, answered from cw_msg where business=? and conv=? order by n", (business, conv))]

    def forget(s, business, conv):
        """A person asked for the chat to be deleted: the words go for good, the counts stay."""
        if not s._one("select 1 from cw_msg where business=? and conv=?", business, conv): return {"ok": False, "why": "conversation"}
        n = s.p.vault.delete_subject(conv)
        with s.db: s.db.execute("delete from cw_held where business=? and conv=?", (business, conv)); s.db.execute("update cw_guest set contact=null where conv=?", (conv,))
        return {"ok": True, "words": n}

    # ---- the month's conversations ---------------------------------------------------------------------------------------------------
    @staticmethod
    def _month(at):
        return (W._EPOCH + W.datetime.timedelta(minutes=at)).strftime("%Y-%m")

    def _use(s, business, month):
        with s.db: s.db.execute("insert or ignore into cw_use(business, month) values(?,?)", (business, month))
        used, extra, charged, told = s._one("select used, extra, charged, told from cw_use where business=? and month=?", business, month)
        return {"used": used, "extra": extra, "charged": charged, "told": json.loads(told), "limit": CHAT_LIMITS[s._plan(business)]["conversations"] + extra * 1000}

    def use(s, business, at):
        return s._use(business, s._month(at))

    def conversation(s, business, at):
        """Counts one conversation. Never refuses: a customer over the limit is taken like any other."""
        m = s._month(at); u = s._use(business, m); used = u["used"] + 1; tell = W.use_tell(used, u["limit"], u["told"])
        told = u["told"] + {"near": [f"near:{u['limit']}"], "reached": [f"near:{u['limit']}", f"reached:{u['limit']}"], None: []}[tell]
        with s.db: s.db.execute("update cw_use set used=?, told=? where business=? and month=?", (used, json.dumps(sorted(set(told))), business, m))
        return {"taken": True, "tell": tell, "over_by": max(0, used - u["limit"])}

    def add_thousand(s, business, role, yes, at):
        """Only the owner's own yes adds a thousand and charges it."""
        cents = CHAT_LIMITS[s._plan(business)]["extra_1000_cents"]
        if cents is None: return {"ok": False, "why": "plan"}
        if role not in OWNER_ROLES or yes is not True: return {"ok": False, "why": "yes"}
        m = s._month(at); s._use(business, m)
        with s.db: s.db.execute("update cw_use set extra=extra+1, charged=charged+? where business=? and month=?", (cents, business, m))
        return {"ok": True, "cents": cents}

    # ---- what we agreed ----------------------------------------------------------------------------------------------------------------
    def propose(s, by, to, terms, day, zone, at):
        a, why = W.propose(by, to, terms, day, zone, at)
        if why: return {"ok": False, "why": why}
        aid = "ag-" + secrets.token_hex(8)
        with s.db: s.db.execute("insert into cw_agree values(?,?,?,?)", (aid, a["state"], json.dumps(a), json.dumps([s.p.vault.put(aid, "chat_terms", json.dumps({**terms, "at": at}))])))
        return {"ok": True, "id": aid}

    def _agree(s, aid, act):
        r = s._one("select a from cw_agree where id=?", aid)
        if not r: return {"ok": False, "why": "missing"}
        a = json.loads(r[0]); why = act(a)
        with s.db: s.db.execute("update cw_agree set state=?, a=? where id=?", (a["state"], json.dumps(a), aid))
        return {"ok": not why, **({"why": why} if why else {}), "state": a["state"]} if why != "missing" else {"ok": False, "why": why}

    def counter(s, aid, by, terms, at):
        r = s._agree(aid, lambda a: W.counter(a, by, terms, at))
        if r["ok"]:
            refs = json.loads(s._one("select words from cw_agree where id=?", aid)[0]) + [s.p.vault.put(aid, "chat_terms", json.dumps({**terms, "at": at}))]
            with s.db: s.db.execute("update cw_agree set words=? where id=?", (json.dumps(refs), aid))
        return r

    def say_yes(s, aid, who, version, at): return s._agree(aid, lambda a: W.say_yes(a, who, version, at))
    def refuse(s, aid, who, at): return s._agree(aid, lambda a: W.refuse(a, who, at))

    def agreement(s, aid, who, at):
        """Both sides read the same history; nobody else reads any of it. The price counts only once both said yes to the same words."""
        r = s._agree(aid, lambda a: "" if W._live(a, who, at) else "missing")
        if not r["ok"]: return None
        a, refs = s._one("select a, words from cw_agree where id=?", aid); a = json.loads(a); v = [json.loads(s.p.vault.get(x)) for x in json.loads(refs)]
        return {"state": a["state"], "versions": [{"by": b, "terms": {k: x for k, x in t.items() if k != "at"}, "at": t["at"]} for b, t in zip(a["by"], v)], "price": v[-1]["price"] if a["state"] == "agreed" else None}

    # ---- who may be written to -------------------------------------------------------------------------------------------------------
    def sender(s, business, marks, at):
        """marks are fingerprints of the owner, the device and the payout place, never the things themselves."""
        if any(not re.fullmatch(r"[0-9a-f]{64}", m) for m in marks): raise ValueError("a mark is a fingerprint, never the thing itself")
        with s.db:
            s.db.execute("insert or ignore into cw_sender(id, since) values(?,?)", (business, at))
            s.db.executemany("insert or ignore into cw_mark values(?,?)", [(business, m) for m in marks])

    def linked(s, business):
        marks = {i: [] for (i,) in s.db.execute("select id from cw_sender")}
        for i, m in s.db.execute("select id, mark from cw_mark"): marks[i].append(m)
        return W.linked(marks, business)

    def _held(s, business):
        g = s.linked(business)
        return any(s._one("select state from cw_sender where id=?", x)[0] != "ok" for x in g), g

    def person(s, person, zone, child=False):
        with s.db: s.db.execute("insert into cw_person values(?,?,?) on conflict(person) do update set zone=excluded.zone, child=excluded.child", (person, zone, int(child)))

    def follow(s, person, business, what, yes):
        """A yes to news and a yes to offers are two separate yeses, both the person's own, both ended in one tap."""
        p = s._one("select child from cw_person where person=?", person)
        if not p: return {"ok": False, "why": "person"}
        if what not in ("news", "offers"): return {"ok": False, "why": "choice"}
        if yes and p[0]: return {"ok": False, "why": "child"}
        with s.db: s.db.execute("insert or ignore into cw_yes values(?,?,?)" if yes else "delete from cw_yes where person=? and business=? and what=?", (person, business, what))
        return {"ok": True}

    def wrote(s, person, business):
        """Someone wrote first: the business may answer, which is never a yes to offers."""
        with s.db: s.db.execute("insert or ignore into cw_yes values(?,?,'wrote')", (person, business))

    def may_start(s, business, person, at):
        r = s._one("select since from cw_sender where id=?", business)
        if not r: return {"ok": False, "why": "sender"}
        held, group = s._held(business)
        if held: return {"ok": False, "why": "held"}
        if not s._one("select 1 from cw_yes where person=? and business=?", person, business): return {"ok": False, "why": "no_yes"}
        day, most = at // W.DAY, W.daily(r[0], at); marks = ",".join("?" * len(group))
        used = {x for (x,) in s.db.execute(f"select person from cw_reached where day=? and id in ({marks})", (day, *group))}
        if person not in used and most is not None and len(used) >= most: return {"ok": False, "why": "limit"}
        with s.db:
            s.db.execute("insert or ignore into cw_reached values(?,?,?)", (business, day, person)); s.db.execute("update cw_sender set sent=sent+1 where id=?", (business,))
        # the business hears only that the message was sent; whether it arrives is the person's own choice (services/person_chats.py)
        return {"ok": True}

    def report(s, business):
        r = s._one("select bad, sent, state from cw_sender where id=?", business)
        if not r: return
        with s.db: s.db.execute("update cw_sender set bad=?, state=? where id=?", (r[0] + 1, "held" if r[2] == "ok" and W.hold_after_report(r[0] + 1, r[1]) else r[2], business))

    def decide(s, business, staff, limit):
        """Only a person at LynkOmni decides what follows a hold, for every linked account together."""
        r = s._one("select state from cw_sender where id=?", business)
        if not r or r[0] != "held": return {"ok": False, "why": "state"}
        with s.db:
            for x in s.linked(business): s.db.execute("update cw_sender set state=?, decided_by=?, bad=case when ? then bad else 0 end where id=? and state='held'", ("limited" if limit else "ok", staff, int(limit), x))
        return {"ok": True}

    def ask_again(s, business):
        with s.db: return {"ok": s.db.execute("update cw_sender set appeal='open' where id=? and state='limited' and appeal='none'", (business,)).rowcount == 1}

    def hear(s, business, staff, lift):
        """Someone else hears the appeal, never the person who decided."""
        r = s._one("select appeal, decided_by from cw_sender where id=?", business)
        if not r or r[0] != "open": return {"ok": False, "why": "state"}
        if r[1] == staff: return {"ok": False, "why": "same_person"}
        with s.db: s.db.execute("update cw_sender set appeal=?, state=case when ? then 'ok' else state end, bad=case when ? then 0 else bad end where id=?", ("lifted" if lift else "kept", int(lift), int(lift), business))
        return {"ok": True}

    def offer(s, business, offer, at):
        """An offer to many: each person at most once, only with their yes, within their week's limit from every business together, at a
        fair hour of their own. Someone who stopped or blocked the business is left out quietly, and the business is not told."""
        if not s._one("select 1 from cw_sender where id=?", business): return {"send": [], "why": {"sender": 1}}
        if s._held(business)[0]: return {"send": [], "why": {"held": 1}}
        most, send, why, hours, quiet = CHAT_LIMITS[s._plan(business)]["offer_people"], [], {}, {}, []

        def no(k): why[k] = why.get(k, 0) + 1
        for person, zone, child in s.db.execute("select p.person, p.zone, p.child from cw_person p join cw_yes y on y.person=p.person and y.business=? and y.what='offers' order by p.rowid", (business,)).fetchall():
            if child: no("child"); continue
            if s._one("select 1 from cw_got where person=? and offer=? and business=?", person, offer, business): no("once"); continue
            if zone not in hours: hours[zone] = W.fair_hour(at, zone)
            when = hours[zone]
            if s._one("select count(*) from cw_got where person=? and ?-at<?", person, when, 7 * W.DAY)[0] >= W.TRUST["offers_per_week"]: no("weekly"); continue
            if len(send) + len(quiet) >= most: no("plan"); continue
            reaches = s.p.person_chats.delivers(person, business, "optional")
            # someone left out quietly is counted once like the others (or a second try would give it away), and their week stays free
            with s.db: s.db.execute("insert into cw_got values(?,?,?,?)", (person, offer, business, when if reaches else 0))
            (send if reaches else quiet).append({"person": person, "at": when})
        return {"send": send, "why": why, "counted": len(send) + len(quiet)}
