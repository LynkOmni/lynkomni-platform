"""LynkChat's CHAT additions in the cloud (locked 25 December 2026; rules core/chat_world.py, catalog/chat-world.v1.json).

The cloud judges for itself what a device already showed: chat links and guests, the month's conversations, answers written without
internet (each once, a second answer held for its writer), what two sides agreed, who may be written to first, and offers to people
who said yes. Words are kept only sealed away in the vault, never in a table here, an event or a log. The owner is told at 80 of 100
and when the limit is reached; nobody is refused and nothing is charged without the owner's own yes. A business is never told that a
person stopped or blocked it. Times are whole minutes since 1970 (UTC)."""
import datetime
import hashlib
import json
import re
import secrets
import time

from core import chat_desk as D
from core import chat_jobs as J
from core import chat_cover as V
from core import chat_figures as F
from core import chat_find as Q
from core import chat_known as K
from core import chat_later as T
from core import chat_visit as VI
from core import chat_lines as L
from core import chat_world as W
from core import emails as E
from core.chat import mask
from core.inbox import ASSISTANT, WORDS
from core.secrethash import lookup_digest
from identity.arrive_safe import uuid7
from services.billing import CHAT_LIMITS
from services.emails import EmailDesk

OWNER_ROLES = ("owner",)


def _own(i):
    """A record's own reference in an event: it opens nothing by itself."""
    return i.split("-", 1)[1]


def _key(x):
    """A reference the contract takes as it is, or a short fingerprint of one that is written another way."""
    return x if re.fullmatch(r"[A-Za-z0-9_-]{1,64}", x) else hashlib.sha256(x.encode()).hexdigest()[:32]


def _terms_sha(t):
    return hashlib.sha256(json.dumps(t, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


class ChatWorld:
    def __init__(s, platform):
        s.p, s.db = platform, platform.c.store.db
        s.words = None                                        # LynkOmni's own translation engine (services/translation.py), None until it is there
        s.db.executescript("""
        create table if not exists cw_link(business text, link text, place text, name text, is_on int default 1, uses int default 0, first text, primary key(business, link));
        create table if not exists cw_guest(guest text primary key, business text, link text, device text, lang text, conv text, contact text, last int, next text, room text);
        create table if not exists cw_matter(n integer primary key autoincrement, guest text, conv text unique, subject text);
        create index if not exists cw_matter_guest on cw_matter(guest);
        create table if not exists cw_write(guest text, at int);
        create table if not exists cw_guest_says(guest text primary key, name text, company text, yes_at int);
        create table if not exists cw_site(business text primary key, look text, privacy int default 0);
        create table if not exists cw_msg(n integer primary key autoincrement, business text, conv text, ref text, by_whom text, customer int, words text, at int, answered text, edited int, removed int, hidden int, files text, unique(business, ref));
        create table if not exists cw_joined(business text, other text, conv text, primary key(business, other));
        create table if not exists cw_held(business text, ref text, conv text, by_whom text, words text, why text, primary key(business, ref));
        create table if not exists cw_use(business text, month text, used int default 0, extra int default 0, charged int default 0, told text default '[]', primary key(business, month));
        create table if not exists cw_agree(id text primary key, state text, a text, words text, business text, conv text);
        create table if not exists cw_sender(id text primary key, since int, sent int default 0, bad int default 0, state text default 'ok', decided_by text, appeal text default 'none');
        create table if not exists cw_mark(id text, mark text, primary key(id, mark));
        create table if not exists cw_person(person text primary key, zone text, child int);
        create table if not exists cw_yes(person text, business text, what text, primary key(person, business, what));
        create table if not exists cw_reached(id text, day int, person text, primary key(id, day, person));
        create table if not exists cw_plan(id text primary key, business text, what text, words text, by_whom text, wall int, state text default 'waiting', sent int default 0, done text default '[]');
        create table if not exists cw_news(id text primary key, business text, words text, at int, wall int);
        create table if not exists cw_got(person text, offer text, business text, at int, primary key(person, offer, business));
        create table if not exists cw_job(id text primary key, kind text, business text, about text, sealed text, open int default 1, link text);
        create table if not exists cw_side(id text primary key, business text, conv text, with_kind text, with_id text);
        create table if not exists cw_side_line(n integer primary key autoincrement, side text, by_whom text, words text, file text, at int);
        create table if not exists cw_side_mail(side text, event text, primary key(side, event));
        create table if not exists cw_side_to(side text primary key, lang text, upto int default 0);
        create table if not exists cw_path(id text primary key, business text, name text, draft text, made_by text, tried text, running text, approved_by text);
        create table if not exists cw_look(business text primary key, full text, kept_until int);
        create table if not exists cw_name(business text primary key, name text);
        create table if not exists cw_branch(business text, branch text, spec text, taken int default 0, primary key(business, branch));
        create table if not exists cw_device(device text primary key, who text, at int, lost int default 0);
        create table if not exists cw_step(conv text primary key, who text, step text, at int);
        create table if not exists cw_staff(id text, business text, ended int, primary key(id, business));
        create table if not exists cw_moved(business text, ref text, name text, primary key(business, ref));
        create table if not exists cw_closed(business text primary key, at int);
        create table if not exists cw_helper(agent text, day int, n int, primary key(agent, day));
        create table if not exists cw_app_stop(business text, app text, why text, at int, primary key(business, app));
        create table if not exists cw_cover(business text primary key, words text, auto int default 1, warnings int default 2, pause int default 15);
        create table if not exists cw_known(business text, id integer primary key autoincrement, title text, texts text, by_whom text, until int default 0, fixed int default 0);
        create table if not exists cw_known_told(known int, conv text, who text, lang text, primary key(known, who));
        create table if not exists cw_manner(business text, who text, state text, conv text, primary key(business, who));
        create table if not exists cw_told(n integer primary key autoincrement, business text, conv text, ref text, step text, minutes int, until int, at int);
        create table if not exists cw_uncover(business text, person text, primary key(business, person));
        create table if not exists cw_pin(n integer primary key autoincrement, business text, conv text, ref text, by_whom text, at int, unique(business, ref));
        create table if not exists cw_later(id text primary key, business text, conv text, by_whom text, words text, due int, customer int, answers int, state text default 'waiting', why text);
        create table if not exists cw_aside(business text, conv text, by_whom text, until int, customer int, primary key(business, conv));
        create table if not exists cw_task(n integer primary key autoincrement, business text, conv text, ref text, who text, by_whom text, words text, day int, done_by text);
        create table if not exists cw_time(sale text primary key, business text, adviser text, start int, until int);
        create index if not exists cw_job_link on cw_job(link); create index if not exists cw_msg_conv on cw_msg(business, conv, n); create index if not exists cw_write_guest on cw_write(guest, at);
        """)

    def _one(s, q, *a):
        return s.db.execute(q, a).fetchone()

    def _plan(s, business):
        return s.p.billing.tier(business, "lynkchat")

    # ---- links and guests ------------------------------------------------------------------------------------------------------------
    def add_link(s, business, place, name, first=""):
        """first: words of the business that wait in the visitor's box; they are sent only by the visitor."""
        if len(first.strip()) > VI.RULE["first_chars"]: return {"ok": False, "why": "first"}
        if place not in W.REACH["link_places"]: return {"ok": False, "why": "place"}
        if not name.strip(): return {"ok": False, "why": "empty"}
        most = CHAT_LIMITS[s._plan(business)]["links"]
        if most is not None and s._one("select count(*) from cw_link where business=? and is_on=1", business)[0] >= most: return {"ok": False, "why": "plan"}
        link = f"ln-{s._one('select count(*) from cw_link where business=?', business)[0] + 1}"
        with s.db: s.db.execute("insert into cw_link(business, link, place, name, first) values(?,?,?,?,?)", (business, link, place, name.strip(), first.strip()))
        s.p.cloud.fact(business, "ChatLinkAdded", {"link": link, "place": place})
        return {"ok": True, "id": link}

    def switch_link(s, business, link, on):
        """A code that was switched off still opens the business's chat; it only stops counting towards the plan."""
        with s.db: done = s.db.execute("update cw_link set is_on=? where business=? and link=? and is_on<>?", (int(on), business, link, int(on))).rowcount == 1
        if done: s.p.cloud.fact(business, "ChatLinkSwitched", {"link": link, "on": bool(on)})
        return {"ok": done or bool(s._one("select 1 from cw_link where business=? and link=?", business, link))}

    def scan(s, business, link, device, lang, at):
        """device is the phone's own random number, never a serial number. The same phone on the same link goes on with the same chat."""
        if not s._one("select 1 from cw_link where business=? and link=?", business, link): return {"ok": False, "why": "link"}
        first = s._one("select first from cw_link where business=? and link=?", business, link)[0] or ""
        g = s._one("select guest, conv from cw_guest where business=? and link=? and device=? and ?-last<=?", business, link, device, at, W.REACH["guest_days"] * W.DAY)
        if g: return {"ok": True, "guest": g[0], **({"first": first} if first and not g[1] else {})}
        guest = "gu-" + secrets.token_hex(8)
        with s.db:
            s.db.execute("insert into cw_guest(guest, business, link, device, lang, conv, contact, last) values(?,?,?,?,?,?,?,?)", (guest, business, link, device, lang, None, None, at))
            s.db.execute("update cw_link set uses=uses+1 where business=? and link=?", (business, link))
        return {"ok": True, "guest": guest, **({"first": first} if first else {})}

    def set_site(s, business, look, today=None):
        """The chat button on a website and what a visitor is asked (chat-world.v1.json reach.site)."""
        R = W.REACH["site"]
        if look.get("picture") not in R["pictures"] or look.get("side") not in R["sides"] or look.get("size") not in R["sizes"]: return {"ok": False, "why": "choice"}
        words, closed = str(look.get("words") or "").strip(), str(look.get("closed") or "").strip()
        if len(words) > R["words_chars"] or len(closed) > R["closed_chars"]: return {"ok": False, "why": "long"}
        kept = {**{k: look[k] for k in ("picture", "side", "size")}, "words": words, "closed": closed, **{k: bool(look.get(k)) for k in ("ask_name", "ask_company", "ask_privacy")},
                "lang": str(look.get("lang") or "en"), "hide_closed": bool(look.get("hide_closed")), "files": bool(look.get("files", True)), "find": bool(look.get("find", True)), "about": str(look.get("about") or "").strip(), "address": str(look.get("address") or "").strip()}
        hi = look.get("greet") or {"text": "", "page": "/", "after": VI.RULE["greet"]["after"][0]}; no = VI.greet_why(hi)
        if no: return {"ok": False, "why": no}
        pages, hosts = (list(dict.fromkeys(f(x) for x in look.get(k) or [])) for f, k in ((VI.page, "pages"), (VI.host, "hosts"))); note = look.get("notice") or {"text": "", "ends": ""}
        if max(len(kept["about"]), len(kept["address"])) > VI.RULE["about_chars"]: return {"ok": False, "why": "about"}
        for x, most, why in ((pages, "pages_max", "page"), (hosts, "hosts_max", "host")):
            if "" in x or len(x) > VI.RULE[most]: return {"ok": False, "why": why}
        bad = VI.notice_why(note["text"], note["ends"], today or datetime.datetime.now(datetime.timezone.utc).date().isoformat())
        if bad: return {"ok": False, "why": bad}
        kept |= {"pages": pages, "hosts": hosts, "notice": {"text": note["text"].strip(), "ends": note["ends"]} if note["text"].strip() else None, "greet": {"text": hi["text"].strip(), "page": VI.page(hi["page"]), "after": hi["after"]} if hi["text"].strip() else None}
        with s.db: s.db.execute("insert into cw_site values(?,?,?) on conflict(business) do update set look=excluded.look, privacy=excluded.privacy", (business, json.dumps(kept, ensure_ascii=False), int(kept["ask_privacy"])))
        return {"ok": True}
    def site(s, business):
        r = s._one("select look from cw_site where business=?", business)
        return {"picture": "sign", "side": "right", "size": "medium", "words": "", "closed": "", "ask_name": False, "ask_company": False, "ask_privacy": False, "hide_closed": False, "pages": [], "hosts": [], "files": True, "find": True, "notice": None, "about": "", "address": "", "greet": None, **(json.loads(r[0]) if r else {})}

    # ---- what a visitor finds besides writing (core/chat_visit.py) and more than one matter with the same business
    def visit(s, guest, at, came_from="", lang=None):
        """Everything a visitor's page shows around the chat, read afresh: the notice of today in their language, the business in its own words, their
        place in line, their matters, and whether they came from one of the business's own websites. Nothing of it is kept."""
        g = s._one("select business, conv, lang from cw_guest where guest=?", guest)
        if not g: return {"ok": False, "why": "guest"}
        look, b = s.site(g[0]), s.p.contact.of(g[0]); cal = b.calendars[0]; off = next((c["offset"] for c in reversed(cal.get("changes") or []) if at >= c["from"]), cal["offset"])
        say = VI.notice(look["notice"], datetime.date.fromordinal((at + off) // 1440 + 719163).isoformat())
        return {"ok": True, "notice": s._in_words(say, look.get("lang") or "en", lang or g[2]), "about": look["about"], "address": look["address"], "hours": {k: cal[k] for k in ("days", "open", "close")}, "files": look["files"], "find": look["find"],
                "line": s.p.contact.bridge.line(g[0], g[1], at) if g[1] else None, "matters": s.matters(guest), "own": VI.own(look["hosts"], came_from)}
    def greeting(s, business, at_page, seconds, at, lang=None):
        """The one message the business shows first on its own page, in the reader's language where the engine is sure. Asked without any name, and nothing is kept."""
        b, look = s.p.contact.of(business), s.site(business); return s._in_words(VI.greets(look["greet"], at_page, seconds, W.bizcal.minutes(b.calendars[0], at, at + 1) > 0), look.get("lang") or "en", lang)
    def _in_words(s, text, source, lang):
        """The same words in the reader's language where the engine is sure, else as they were written."""
        from services import translation
        if not text or not s.words or not lang or lang == source: return text
        try: got = translation.run(s.words, [text], source, lang)
        except Exception: return text
        return got[0][0] or text
    def find_answers(s, guest, text):
        """Only answers the business wrote and somebody else approved, while its assistant is on; what was looked for is kept nowhere."""
        g = s._one("select business, lang from cw_guest where guest=?", guest)
        if not g or not s.site(g[0])["find"]: return []
        a = s.p.chat_auto.answers(g[0]); lang = g[1] or "en"; cards = a.live["cards"] if a.on and a.live else []
        return VI.find(cards, text, lang) or (VI.find(cards, text, lang.split("-")[0]) if "-" in lang else [])
    def matters(s, guest):
        now = s._one("select conv from cw_guest where guest=?", guest); now = now and now[0]
        return [{"conv": c, "subject": (s.p.vault.get(w) or "") if w else "", "on": c == now} for c, w in s.db.execute("select conv, subject from cw_matter where guest=? order by n", (guest,)).fetchall()]
    def new_matter(s, guest, subject):
        """Another matter gets a chat of its own; it opens with its first message. A pause for hurtful words holds for all of them."""
        g, x = s._one("select business, conv from cw_guest where guest=?", guest), subject.strip()
        if not g: return {"ok": False, "why": "guest"}
        if not g[1]: return {"ok": False, "why": "first_matter"}
        if not x or len(x) > VI.RULE["matter_chars"]: return {"ok": False, "why": "long" if x else "empty"}
        if sum(s.p.contact.bridge.is_open(g[0], m["conv"]) for m in s.matters(guest)) >= VI.RULE["matters_max"]: return {"ok": False, "why": "matters"}
        with s.db: s.db.execute("update cw_guest set conv=null, next=? where guest=?", (s.p.vault.put(guest, "chat_matter", mask(x, WORDS["en"])["text"]), guest))
        return {"ok": True}
    def subject(s, conv): r = s._one("select subject from cw_matter where conv=?", conv); return (s.p.vault.get(r[0]) or "") if r and r[0] else ""
    def go_matter(s, guest, conv):
        with s.db: return {"ok": s.db.execute("update cw_guest set conv=?, next=null where guest=? and exists(select 1 from cw_matter where guest=? and conv=?)", (conv, guest, guest, conv)).rowcount == 1}
    def _guest_of(s, business, conv):
        """The visitor of any of their chats: (guest, language), or None."""
        return s._one("select guest, lang from cw_guest where business=? and (conv=? or guest in (select guest from cw_matter where conv=?)) limit 1", business, conv, conv)
    def _yes(s, business, guest):
        """Is the yes to the privacy note there, where this business asks for it?"""
        r = s._one("select privacy from cw_site where business=?", business); return not (r and r[0]) or bool(s._one("select 1 from cw_guest_says where guest=? and yes_at is not null", guest))
    def guest_details(s, guest, name, company, yes, at):
        """What a visitor says of themself; both may be empty. Kept only in the vault; no event says that a name was given."""
        g, R, name, company = s._one("select business from cw_guest where guest=?", guest), W.REACH["site"], name.strip(), company.strip()
        if not g: return {"ok": False, "why": "guest"}
        odd = lambda x: re.search(r"@|://|www\.|\d(?:[\s().-]?\d){5}", x, re.I) or any(r in re.sub(r"[\W_]", "", x.lower()) for r in W.LOOK["reserved"])
        if len(name) > R["name_chars"] or len(company) > R["company_chars"] or odd(name) or odd(company): return {"ok": False, "why": "name"}
        had = s._one("select yes_at from cw_guest_says where guest=?", guest); was = had[0] if had else None
        if s.site(g[0])["ask_privacy"] and not yes and was is None: return {"ok": False, "why": "privacy"}
        put = lambda kind, x: s.p.vault.put(guest, kind, x) if x else None
        with s.db: s.db.execute("insert or replace into cw_guest_says values(?,?,?,?)", (guest, put("guest_name", name), put("guest_company", company), was if was is not None else at if yes else None))
        return {"ok": True}
    # ---- photos and files of a visitor (services/attachments.py takes them in pieces and checks each before anybody else sees it)
    def _room(s, guest):
        """The chat the visitor is in, or the name the next one will have, so a file can come in before the first word."""
        g = s._one("select conv, room from cw_guest where guest=?", guest)
        if g[0] or g[1]: return g[0] or g[1]
        i = uuid7()
        with s.db: s.db.execute("update cw_guest set room=? where guest=?", (i, guest))
        return i
    def room_of(s, conv):
        """(business, visitor, chat) for a chat of a website visitor, or None."""
        r = s._one("select business, guest from cw_guest where conv=? or room=? limit 1", conv, conv) or s._one("select g.business, g.guest from cw_matter m join cw_guest g on g.guest=m.guest where m.conv=? limit 1", conv)
        if not r:
            to = s._one("select business, conv from cw_joined where other=?", conv); r = to and s._guest_of(to[0], s._now(to[0], conv)); r = r and (to[0], r[0])
        return (*r, s._now(r[0], conv)) if r else None
    def guest_file(s, guest, aid, name, size, sha256, at):
        """A visitor begins a photo or a file. aid is made by the device; asking again goes on where it stopped."""
        g = s._one("select business from cw_guest where guest=?", guest)
        if not g: return {"ok": False, "why": "guest"}
        if not s._yes(g[0], guest): return {"ok": False, "why": "privacy"}
        if not s.site(g[0])["files"]: return {"ok": False, "why": "no_files"}
        wait = V.may_write(s._manner(g[0], guest), at, "")
        if wait: return {"ok": False, "why": wait}
        A, room = s.p.attachments, s._room(guest); used = {x for (f,) in s.db.execute("select files from cw_msg where business=? and conv=? and files is not null", (g[0], room)) for x in json.loads(f)}
        if aid not in A.files and sum(f["conv"] == room and f["by"] == guest and i not in used and f["state"] != "refused" for i, f in A.files.items()) >= D.RULE["files_max"]: return {"ok": False, "why": "files"}
        try: r = A.start(room, {"id": guest, "side": "person"}, aid, name, size, sha256)
        except ValueError: return {"ok": False, "why": "file"}
        return {"ok": r["state"] != "refused", **r}
    def guest_piece(s, guest, aid, n, data):
        try: r = s.p.attachments.piece(aid, {"id": guest, "side": "person"}, n, data)
        except (KeyError, PermissionError, ValueError): return {"ok": False, "why": "file"}
        return {"ok": r["state"] != "refused", **r}
    def files_of(s, business, conv, who, ids):
        """What stands in the message for each file, or why it cannot go: only the sender's own, in this chat, all here and checked."""
        out = []
        if len(ids) > D.RULE["files_max"]: return [], "files"
        for i in dict.fromkeys(ids):
            f = s.p.attachments.files.get(i) if isinstance(i, str) else None
            if not f or f["by"] != who or f["owner"] != business or s._now(business, f["conv"]) != s._now(business, conv) or f["state"] not in ("safe", "warned", "held"): return [], "file"
            out.append({"id": i, "kind": "photo" if f["kind"] in ("png", "jpeg", "webp") else "file", "name": f["name"] if f["state"] != "held" else "", "size": f["size"], "state": f["state"]})
        return out, ""
    def drop_files(s, business, ref):
        """A message taken back takes its files with it, for both sides."""
        for (f,) in s.db.execute("select files from cw_msg where business=? and ref=? and files is not null", (business, ref)).fetchall(): [s.p.attachments.drop(i) for i in json.loads(f)]
    def file_checked(s, conv, aid, f):
        g = s.room_of(conv)
        if g: s.p.contact.bridge.file_checked(g[0], g[2], aid, f)
    def _shown_files(s, ids):
        """As the reader of the chat sees them: one that is held, taken back or gone keeps its line and shows no name."""
        out = []
        for i in json.loads(ids or "[]"):
            f = s.p.attachments.files.get(i) or {"state": "refused", "kind": None, "size": 0, "name": ""}; ok = f["state"] in ("safe", "warned") and not s.p.attachments._gone(f)
            out.append({"id": i, "kind": "photo" if f["kind"] in ("png", "jpeg", "webp") else "file", "name": f["name"] if ok else "", "size": f["size"], "state": f["state"]})
        return out

    def guest_write(s, guest, ref, text, at, greeted=False, files=()):
        g = s._one("select business, conv, link, lang from cw_guest where guest=?", guest)
        if not g: return {"ok": False, "why": "guest"}
        if not s._yes(g[0], guest): return {"ok": False, "why": "privacy"}
        if not text.strip() and not files: return {"ok": False, "why": "empty"}
        if files and not s.site(g[0])["files"]: return {"ok": False, "why": "no_files"}
        business, conv, link, lang = g; key = f"{guest}|{ref}"
        if s._one("select 1 from cw_msg where business=? and ref=?", business, key): return {"ok": True, "conv": conv, "again": True}
        if s._one("select count(*) from cw_write where guest=? and at>?", guest, at - 1)[0] >= W.REACH["guest_writes_per_minute"]: return {"ok": False, "why": "slow_down"}
        wait = V.may_write(s._manner(business, guest), at, text)
        if wait: return {"ok": False, "why": wait, "until": s._manner(business, guest)["until"]}
        metas, bad = s.files_of(business, conv or s._room(guest), guest, files) if files else ([], "")
        if bad: return {"ok": False, "why": bad}
        new = conv is None; conv = conv or s._room(guest); about = s._one("select next from cw_guest where guest=?", guest)[0] if new else None
        words = (s.p.vault.get(about) or "") if about else (s.site(business)["greet"] or {}).get("text", "") if new and greeted else ""   # a first message they answered names the chat for both
        about = s.p.vault.put(conv, "chat_matter", words) if words else None   # kept under its own chat, so deleting that chat takes it
        with s.db:
            s.db.execute("delete from cw_write where guest=? and at<=?", (guest, at - 1))
            s.db.execute("insert into cw_write values(?,?)", (guest, at))
            s.db.execute("update cw_guest set conv=?, last=?, room=null where guest=?", (conv, at, guest))
            if new: s.db.execute("insert into cw_matter(guest, conv, subject) values(?,?,?)", (guest, conv, about)); s.db.execute("update cw_guest set next=null where guest=?", (guest,))
        bridge = s.p.contact.bridge; conv = s._now(business, conv); b, r, opened = bridge.heard(business, conv, guest, key, text, lang, at, metas); alone = not bridge.with_person(business, conv, at)
        s._keep(business, conv, key, guest, True, b.by_msg[r["id"]]["text"], at, [x["id"] for x in metas]); told = s._heard(business, conv, guest, key, text, at); known = "" if told or not alone else s._known_answer(business, conv, guest, text, lang, at)
        if new: s.p.cloud.fact(business, "GuestChatOpened", {"conversation_id": conv, "link": link, "language": lang})
        bridge.told(business, r, opened, at)
        return {"ok": True, "conv": conv, **({"told": told} if told else {}), **({"known": known} if known else {}), **({"use": s.conversation(business, at)} if new else {})}

    def leave_contact(s, guest, ref):
        """Only the vault's reference, never the address or the number."""
        if not re.fullmatch(r"pii_[0-9a-f]+", ref): return {"ok": False, "why": "vault"}
        with s.db: return {"ok": s.db.execute("update cw_guest set contact=? where guest=?", (ref, guest)).rowcount == 1}

    def seen_by(s, guest):
        """What a business sees of a guest: whether an answer can reach them, never how."""
        g = s._one("select contact from cw_guest where guest=?", guest)
        n = s._one("select name from cw_guest_says where guest=?", guest)
        return {"name": ((s.p.vault.get(n[0]) if n and n[0] else None) or "guest") if g else "", "reach": bool(g and g[0]), "contact": None}

    # ---- messages and answers written offline ----------------------------------------------------------------------------------------
    def _now(s, business, conv):
        """The chat a joined one lives on in; what is written to the old one lands there."""
        r = s._one("select conv from cw_joined where business=? and other=?", business, conv); return r[0] if r else conv
    def _keep(s, business, conv, ref, by, customer, text, at, files=()):
        conv = s._now(business, conv); words = s.p.vault.put(conv, "chat_words", text)
        with s.db: s.db.execute("insert into cw_msg(business, conv, ref, by_whom, customer, words, at, files) values(?,?,?,?,?,?,?,?)", (business, conv, ref, by, int(customer), words, at, json.dumps(list(files)) if files else None))

    def _thread(s, business, conv):
        conv = s._now(business, conv)
        return [{"ref": r, "customer": bool(c), "answered": a} for r, c, a in s.db.execute("select ref, customer, answered from cw_msg where business=? and conv=? order by n", (business, conv))]

    def answer(s, business, conv, ref, person, text, at, seen=None, anyway=False):
        """One answer from a device, written online or not, delivered once or many times. ref is the answer's own number."""
        if s._one("select 1 from cw_msg where business=? and ref=?", business, ref): return {"ok": True, "again": True}
        conv = s._now(business, conv)
        if not text.strip(): return {"ok": False, "why": "empty"}
        thread = s._thread(business, conv)
        if not thread: return {"ok": False, "why": "conversation"}
        why, answers = W.offline_answer(thread, seen)
        if why and not anyway:
            if not s._one("select 1 from cw_held where business=? and ref=?", business, ref):
                words = s.p.vault.put(conv, "chat_words", text)
                with s.db: s.db.execute("insert into cw_held values(?,?,?,?,?,?)", (business, ref, conv, person, words, why))
                s.p.cloud.fact(business, "OfflineAnswerHeld", {"conversation_id": conv, "answer": _key(ref), "reason": why})
            return {"ok": False, "why": why, "held": True}
        text = mask(text, WORDS["en"])["text"]; s._keep(business, conv, ref, person, False, text, at)
        with s.db:
            s.db.executemany("update cw_msg set answered=? where business=? and ref=?", [(ref, business, r) for r in answers])
            s.db.execute("delete from cw_held where business=? and ref=?", (business, ref))
        s.p.contact.bridge.answered(business, conv, ref, person, text, at, answers); return {"ok": True, "answered": len(answers)}

    def from_mesh(s, business, _device, text):
        """What a device wrote without internet, brought by another device nearby (services/mesh.py MeshCloud hands it over once its seal and
        its writer's signature are checked; ts/src/chatmesh.ts made it). True when it is in, False when the answer is held for its writer.
        A packet stands alone and may come twice. The customer's own messages count only in a conversation this business already has."""
        try: p = json.loads(text)
        except ValueError: return False
        good = lambda x, *keys: isinstance(x, dict) and all(isinstance(x.get(k), str) and 0 < len(x[k]) <= 4000 for k in ("ref", "conv", "text", *keys)) and type(x.get("at")) is int
        if not isinstance(p, dict) or p.get("v") != 1 or not isinstance(p.get("heard"), list) or not all(good(h) for h in p["heard"]) or not isinstance(p.get("answers"), list) or not all(good(a, "person") for a in p["answers"]): return False
        for h in sorted(p["heard"], key=lambda h: h["at"]):
            if s._thread(business, h["conv"]) and not s._one("select 1 from cw_msg where business=? and ref=?", business, h["ref"]): s._from_near(business, h)
        done = [s.answer(business, a["conv"], a["ref"], a["person"], a["text"], a["at"], a.get("seen"))["ok"] for a in p["answers"]]   # in the order they were written; the last is the one this packet is for
        return done[-1] if done else True

    def _from_near(s, business, h):
        conv = s._now(business, h["conv"]); g = s._guest_of(business, conv); text = mask(h["text"], WORDS["en"])["text"]
        s._keep(business, conv, h["ref"], g[0] if g else h["conv"], True, text, h["at"])
        if g: b = s.p.contact.bridge; _, r, opened = b.heard(business, conv, g[0], h["ref"], h["text"], g[1], h["at"]); b.told(business, r, opened or [], h["at"])

    def release(s, business, ref, person, send, at):
        """The writer sends the held answer anyway, or throws it away; nobody else can."""
        h = s._one("select conv, words from cw_held where business=? and ref=? and by_whom=?", business, ref, person)
        if not h: return {"ok": False, "why": "missing"}
        text = s.p.vault.get(h[1])
        with s.db:
            s.db.execute("delete from cw_held where business=? and ref=?", (business, ref)); s.db.execute("delete from pii_vault where ref=?", (h[1],))
        s.p.cloud.fact(business, "HeldAnswerSettled", {"conversation_id": h[0], "answer": _key(ref), "how": "sent" if send else "dropped"})
        return s.answer(business, h[0], ref, person, text, at, anyway=True) if send else {"ok": True}

    def read(s, business, conv):
        conv = s._now(business, conv); return [{"ref": r, "customer": bool(c), "text": s.p.vault.get(w) or "", "at": t, "answered": bool(a), **({"edited": e} if e else {}), **({"removed": x} if x else {}), **({"hidden": h} if h else {}), **({"files": s._shown_files(f)} if f and not x else {})} for r, c, w, t, a, e, x, h, f in
                s.db.execute("select ref, customer, words, at, answered, edited, removed, hidden, files from cw_msg where business=? and conv=? order by n", (business, conv))]

    def read_in(s, business, conv, lang, team_lang, own_words=()):
        """Both sides write in their own language (improvement 27): each message in the reader's language, with the original beside it.
        lang is the reader's, team_lang the language the business writes in; the customer's is the one their chat was opened in. A
        translation counts only when services/translation.run accepts it, so numbers, names and amounts come back unchanged; otherwise
        the original stands and says so. own_words are the business's: {"word", "to": {lang: ...}}, never the engine's guess. Nothing
        translated is kept."""
        from services import translation
        g = s._guest_of(business, conv); g = g and g[1:]
        rows, todo = s.read(business, conv), {}
        for i, m in enumerate(rows):
            m.update(source=(g[0] if g and g[0] else team_lang) if m["customer"] else team_lang, original=m["text"], translated=False, state=None)
            if m["text"] and m["source"] != lang: todo.setdefault(m["source"], []).append(i)
        keep = sorted((w for w in own_words if w["word"]), key=lambda w: -len(w["word"]))
        for source, idx in todo.items():
            texts = []
            for i in idx:
                text = rows[i]["text"]
                for n, w in enumerate(keep): text = text.replace(w["word"], "{lynkown%d}" % n)
                texts.append(text)
            try: got = translation.run(s.words, texts, source, lang) if s.words else None
            except Exception: got = [(None, "engine error", 0)] * len(texts)
            for j, i in enumerate(idx):
                if got is None or got[j][0] is None: rows[i]["state"] = "queued" if got is None else "failed"; continue
                text = got[j][0]
                for n, w in enumerate(keep): text = text.replace("{lynkown%d}" % n, w["to"].get(lang, w["word"]))
                rows[i].update(text=text, translated=True)
        return rows

    def change(s, business, conv, ref, by, text, at):
        """Who wrote a message corrects it, or takes it back with text None (core/chat_desk.py). Both sides see that it changed; the first words go."""
        ms = s.db.execute("select ref, by_whom, customer, words, at, removed from cw_msg where business=? and conv=? order by n", (business, conv)).fetchall(); i = next((n for n, m in enumerate(ms) if m[0] == ref), None)
        if i is None: return {"ok": False, "why": "conversation"}
        _, who, customer, words, when, gone = ms[i]; later = ms[i + 1:]
        m = {"mine": who == by != ASSISTANT and (bool(customer) or s.is_staff(business, by)), "words": True, "at": when, "removed": bool(gone), "answered": any(bool(x[2]) != bool(customer) and x[1] != ASSISTANT and not x[5] for x in later)}
        why = D.back_why(m, at) if text is None else D.fix_why(m, text, at)
        if why: return {"ok": False, "why": why}
        safe = "" if text is None else mask(text.strip(), WORDS["en"])["text"]
        if text is not None and customer and (wait := V.may_write(s._manner(business, by), at, safe)): return {"ok": False, "why": wait}
        s.p.vault.replace(words, safe); out = {"ok": True}; team = lambda: s.p.contact.bridge.to_team(business, conv, by, at)
        with s.db:
            if text is not None: s.db.execute("update cw_msg set edited=? where business=? and ref=?", (at, business, ref))
        if text is not None: team(); told = s._heard(business, conv, by, ref, safe, at) if customer else None; return {**out, **({"told": told} if told else {})}   # hurtful words are hurtful in a correction too
        with s.db:
            s.db.execute("update cw_msg set removed=?, edited=null where business=? and ref=?", (at, business, ref))
            if not customer:                                        # what it answered waits again, unless a later answer of a person stands
                nxt = next((x[0] for x in later if not x[2] and x[1] != ASSISTANT and not x[5]), None); n = s.db.execute("update cw_msg set answered=? where business=? and answered=?", (nxt, business, ref)).rowcount
                if n and nxt is None: out["waits"] = True
            s.db.execute("delete from cw_pin where business=? and ref=?", (business, ref))
        s.drop_files(business, ref)
        team(); return out

    def join(s, business, conv, other, person, at=None):
        """Two chats of one customer become one (the same rule as core/inbox.py join): every message, task, pin and side chat of the other moves here in
        the order it came, a planned answer or a pause of the other one ends, and its words are kept again under this chat, so forgetting it takes all."""
        if not s.is_staff(business, person): return {"ok": False, "why": "agent"}
        conv = s._now(business, conv); a, b = s._customer(business, conv), s._customer(business, other)
        if s._now(business, other) != other: return {"ok": False, "why": "same" if s._now(business, other) == conv else "joined"}
        if not a or not b: return {"ok": False, "why": "conversation"}
        if conv == other: return {"ok": False, "why": "same"}
        if a[0] != b[0]: return {"ok": False, "why": "customer"}
        for i in [r[0] for r in s.db.execute("select id from cw_later where business=? and conv=? and state='waiting'", (business, other)).fetchall()]: s._stop_later(i, "joined")
        with s.db:
            for table in ("cw_msg", "cw_held", "cw_task"):
                for row, w in s.db.execute(f"select rowid, words from {table} where business=? and conv=?", (business, other)).fetchall(): s.db.execute(f"update {table} set words=?, conv=? where rowid=?", (s.p.vault.put(conv, "chat_words", s.p.vault.get(w) or ""), conv, row))
            for table in ("cw_pin", "cw_told", "cw_side", "cw_manner", "cw_agree"): s.db.execute(f"update {table} set conv=? where business=? and conv=?", (conv, business, other))
            s.db.execute("update cw_known_told set conv=? where conv=?", (conv, other)); s.db.execute("update cw_guest set conv=? where business=? and conv=?", (conv, business, other))
            s.db.execute("delete from cw_matter where conv=? and exists(select 1 from cw_matter where conv=?)", (other, conv)); s.db.execute("update cw_matter set conv=? where conv=?", (conv, other))
            s.db.execute("delete from cw_pin where business=? and conv=? and n not in (select n from cw_pin where business=? and conv=? order by n limit ?)", (business, conv, business, conv, W.RULES["team"]["pins_max"]))
            s.db.execute("delete from cw_aside where business=? and conv=?", (business, other)); s.db.execute("delete from cw_step where conv=?", (other,))
            s.db.execute("update cw_joined set conv=? where business=? and conv=?", (conv, business, other)); s.db.execute("insert into cw_joined values(?,?,?)", (business, other, conv))
        s.p.vault.delete_subject(other); s.p.contact.bridge.joined(business, conv, other, person, int(time.time() // 60) if at is None else at); return {"ok": True, "id": conv}

    def hide(s, business, role, conv, ref, part, reason, at):
        """A lead hides a sensitive part of a message for good, on both sides, also where a task repeats it. What it was is kept nowhere."""
        conv = s._now(business, conv)
        if role not in ("lead", "owner", "manager"): return {"ok": False, "why": "role"}
        m = s._one("select words, removed from cw_msg where business=? and conv=? and ref=?", business, conv, ref)
        if not m: return {"ok": False, "why": "conversation"}
        if m[1]: return {"ok": False, "why": "gone"}
        text, why = D.hide(s.p.vault.get(m[0]) or "", part, reason)
        if why: return {"ok": False, "why": why}
        s.p.vault.replace(m[0], text)
        s.hide_tasks(business, ref, part)
        with s.db: s.db.execute("update cw_msg set hidden=? where business=? and ref=?", (at, business, ref))
        s.p.contact.bridge.to_team(business, conv, "", at); return {"ok": True, "id": ref}
    def hide_tasks(s, business, ref, part):
        """A task made from the message repeats its words: the hidden part goes there too."""
        for (w,) in s.db.execute("select words from cw_task where business=? and ref=?", (business, ref)).fetchall(): s.p.vault.replace(w, (s.p.vault.get(w) or "").replace(part.strip(), D.HIDDEN))

    def forget(s, business, conv):
        """A person asked for the chat to be deleted: the words go for good, the counts stay."""
        conv = s._now(business, conv)
        if not s._one("select 1 from cw_msg where business=? and conv=?", business, conv): return {"ok": False, "why": "conversation"}
        n = s.p.vault.delete_subject(conv); [s.p.attachments.drop(i) for i, f in list(s.p.attachments.files.items()) if f["owner"] == business and s._now(business, f["conv"]) == conv]
        with s.db: s.db.execute("delete from cw_held where business=? and conv=?", (business, conv)); [s.db.execute(f"delete from {x} where business=? and conv=?", (business, conv)) for x in ("cw_later", "cw_aside", "cw_task", "cw_pin", "cw_manner", "cw_told")]; s.db.execute("delete from cw_known_told where conv=?", (conv,))
        g = s._guest_of(business, conv)
        if g:                                                              # what a visitor said of themself goes with their words
            s.p.vault.delete_subject(g[0])
            with s.db: s.db.execute("delete from cw_guest_says where guest=?", (g[0],)); s.db.execute("update cw_guest set contact=null, next=null where guest=?", (g[0],)); s.db.execute("update cw_matter set subject=null where conv=?", (conv,))
        s.p.contact.bridge.erased(business, conv); return {"ok": True, "words": n}

    # ---- the phone lines (37) --------------------------------------------------------------------------------------------------------
    # One desk for each business, sealed whole; the call partner tells what happens on the line, and every answer goes back to it.
    def _phone(s, business, act):
        """act works on the desk; every call that ended by it is told once, with its line and times and never who called."""
        if "call_desk" not in CHAT_LIMITS[s._plan(business)]["calls"]: return {"ok": False, "why": "plan"}
        row = s._one("select id from cw_job where kind='phone' and business=?", business)
        i = row[0] if row else s._new("phone", business, "", L.Lines().d)
        ref, d = s._job(i, "phone"); x = L.Lines(d); over = {c["id"] for c in d["calls"] if c["state"] == "ended"}
        got = act(x)
        s.p.vault.replace(ref, json.dumps(x.d))
        for c in x.d["calls"]:
            if c["state"] == "ended" and c["id"] not in over:
                s.p.cloud.fact(business, "PhoneCallEnded", {"line": _key(c["line"]), "call": _own(f"{i}:{c['id']}"), "how": c["how"], "waited": (c["began"] or c["ended"]) - c["at"], "talked": c["ended"] - c["began"] if c["began"] else 0, "called_back": c["back"]})
        return got

    @staticmethod
    def _step(why): return {"ok": not why, **({"why": why} if why else {})}

    def phone_line(s, business, role, line, name, cal, people, most, urgent=False):
        if role not in ("owner", "manager"): return {"ok": False, "why": "role"}
        return s._phone(business, lambda x: s._step(x.line(line, name, cal, people, most, urgent)))

    def phone_sign(s, business, who, on, at): return s._phone(business, lambda x: s._step(x.sign(who, on, at)))

    def phone_come(s, business, line, conv, ref, at):
        """The partner's call reached this line. conv is the caller's conversation, so the business sees a name or a chat, never the number."""
        def act(x):
            got = x.come(line, conv, ref, at)
            return {"ok": got["go"] != "missing", **got, "rings": x.tick(at), "place": x.place(got.get("id")), "about": x.about(got.get("id"), at)}
        return s._phone(business, act)

    def phone_tick(s, business, at): return s._phone(business, lambda x: {"ok": True, "rings": x.tick(at)})

    def phone_step(s, business, step, at, call=None, who=None):
        """step: answer, end, ready, back, no_reply or message; whoever is free then gets the next call at once."""
        def act(x):
            do = {"answer": lambda: x.answer(call, who, at), "end": lambda: x.end(call, at), "ready": lambda: x.ready(who, at), "back": lambda: x.ask_back(call), "no_reply": lambda: x.no_reply(call, at), "message": lambda: x.message(call, at)}.get(step)
            why = do() if do else "missing"
            return {**s._step(why), "rings": [] if why else x.tick(at)}
        return s._phone(business, act)

    def phone_report(s, business, line, since, to): return s._phone(business, lambda x: {"ok": True, **x.report(line, since, to)} if line in x.d["lines"] else {"ok": False, "why": "missing"})

    # ---- the figures -------------------------------------------------------------------------------------------------------------------
    def figures(s, business, since, to, promised, offset=0, open_minutes=lambda a, b: b - a):
        """Counts and waits of the chats and calls that came from since to before to (minutes since 1970), and the time before. promised is the
        business's own promise for a first answer; offset its clock; open_minutes counts only its open hours. Never who, neither side."""
        return F.figures(s._came(business, 2 * since - to, to, promised, offset, open_minutes), since + offset, to + offset)

    def staff_needed(s, business, at, an_hour, offset=0):
        """People needed for each hour of a week, from the last four weeks; None while there is too little to go by. Never who."""
        if an_hour not in F.RULE["staff_an_hour"]: return None
        day = (at + offset) // W.DAY; to = day * W.DAY - offset
        return F.staff(s._came(business, to - F.RULE["staff_weeks"] * 7 * W.DAY, to, 0, offset), day, an_hour)

    def _came(s, business, frm, to, promised, offset, open_minutes=lambda a, b: b - a):
        rows = []
        for conv, at, who in s.db.execute("select conv, min(at), by_whom from cw_msg where business=? and customer=1 group by conv having min(at)>=? and min(at)<?", (business, frm, to)).fetchall():
            got = s._one("select min(at) from cw_msg where business=? and conv=? and customer=0 and removed is null and by_whom<>? and at>=?", business, conv, ASSISTANT, at)[0]
            lang = s._guest_of(business, conv); lang = lang and lang[1:]
            rows.append({"person": who, "at": at + offset, "channel": "chat", "lang": (lang and lang[0]) or "", "waited": open_minutes(at, got if got is not None else max(at, to)), "promised": promised, "answered": got is not None})
        desk = s._one("select id from cw_job where kind='phone' and business=?", business)
        for c in s._job(desk[0], "phone")[1]["calls"] if desk else ():
            if c["back"] or c["state"] in ("waiting", "ringing") or not frm <= c["at"] // 60 < to: continue           # who asked to be called back did not wait on the line
            rows.append({"person": c["who"], "at": c["at"] // 60 + offset, "channel": "phone", "lang": "", "waited": -(-((c["began"] or c["ended"]) - c["at"]) // 60), "promised": L.RULE["in_time_s"] // 60, "answered": bool(c["began"])})
        return rows

    # ---- an answer that goes out later, a chat put aside, a task from a message (core/chat_later.py) ----------------------------------
    def _fact(s, business, conv, person):
        """closed and the person a chat is given to are on the team's devices; what the cloud knows is who wrote and who works here."""
        c, a = s._one("select coalesce(sum(customer), 0), coalesce(sum(1 - customer), 0) from cw_msg where business=? and conv=?", business, conv)
        return {"open": bool(c + a) and not s._one("select 1 from cw_closed where business=?", business), "customer": c, "answers": a, "assignee": None, "works": s.is_staff(business, person), "due": None}

    def answer_later(s, business, conv, ref, person, text, due, at, offset=0):
        """ref is the answer's own number, as in answer(): asked twice, planned once, sent once. Returns when it goes out, moved out of the night."""
        if s._one("select 1 from cw_later where id=?", f"{business}:{ref}"): return {"ok": True, "again": True}
        fact = s._fact(business, conv, person); why = T.plan_why(text, due, at, s._one("select count(*) from cw_later where business=? and conv=? and state='waiting'", business, conv)[0], person, fact)
        if why: return {"ok": False, "why": why}
        when, words = T.by_day(due, offset), s.p.vault.put(conv, "chat_words", text)
        with s.db: s.db.execute("insert into cw_later(id, business, conv, by_whom, words, due, customer, answers) values(?,?,?,?,?,?,?,?)", (f"{business}:{ref}", business, conv, person, words, when, fact["customer"], fact["answers"]))
        return {"ok": True, "at": when}

    def not_later(s, business, ref, person):
        if not s.is_staff(business, person): return {"ok": False, "why": "role"}
        return {"ok": s._stop_later(f"{business}:{ref}", "taken_back")}

    def _stop_later(s, i, why):
        """Once only; the words of an answer that is not sent do not stay."""
        with s.db:
            if s.db.execute("update cw_later set state='stopped', why=? where id=? and state='waiting'", (why, i)).rowcount != 1: return False
            s.db.execute("delete from pii_vault where ref=(select words from cw_later where id=?)", (i,))
        return True

    def later_tick(s, at):
        """From the clock: every waiting answer goes out, waits on, or stops with its reason. A clock that runs twice sends once."""
        sent = 0
        for i, business, conv, person, words, due, customer, answers in s.db.execute("select id, business, conv, by_whom, words, due, customer, answers from cw_later where state='waiting' order by due, id").fetchall():
            got = T.outcome({"by": person, "due": due, "customer": customer, "answers": answers}, s._fact(business, conv, person), at)
            if got == "wait": continue
            text = s.p.vault.get(words)
            if got != "send" or not text: s._stop_later(i, got if got != "send" else "closed"); continue
            with s.db: mine = s.db.execute("update cw_later set state='sent' where id=? and state='waiting'", (i,)).rowcount == 1
            if mine: s.answer(business, conv, i.split(":", 1)[1], person, text, at, anyway=True); sent += 1; s.db.execute("delete from pii_vault where ref=?", (words,)); s.db.commit()
        return sent

    def later(s, business, person):
        """For the team: what goes out and when, and what was stopped and why."""
        if not s.is_staff(business, person): return []
        return [{"ref": i.split(":", 1)[1], "conv": c, "by": b, "text": s.p.vault.get(w) or "", "at": d, "state": st, "why": y} for i, c, b, w, d, st, y in s.db.execute("select id, conv, by_whom, words, due, state, why from cw_later where business=? order by due, id", (business,))]

    def put_aside(s, business, conv, person, until, at):
        fact = s._fact(business, conv, person); why = T.aside_why(until, at, fact)
        if why: return {"ok": False, "why": why}
        with s.db: s.db.execute("insert or replace into cw_aside values(?,?,?,?,?)", (business, conv, person, until, fact["customer"]))
        return {"ok": True}

    def bring_back(s, business, conv, person):
        if not s.is_staff(business, person): return {"ok": False, "why": "role"}
        with s.db: return {"ok": s.db.execute("delete from cw_aside where business=? and conv=?", (business, conv)).rowcount == 1}

    def aside(s, business, person, at):
        """The chats that are still put aside; one that is back leaves the list by itself."""
        if not s.is_staff(business, person): return []
        rows = s.db.execute("select conv, by_whom, until, customer from cw_aside where business=? order by until, conv", (business,)).fetchall()
        gone = [c for c, _, u, n in rows if T.is_back({"until": u, "customer": n}, s._fact(business, c, person), at)]
        with s.db: s.db.executemany("delete from cw_aside where business=? and conv=?", [(business, c) for c in gone])
        return [{"conv": c, "by": b, "until": u} for c, b, u, _ in rows if c not in gone]

    def task(s, business, conv, ref, person, who, text, day, today):
        """A task from a message, for one person who works here. day and today are whole days since 1970 on the business's clock."""
        if not s.is_staff(business, person): return {"ok": False, "why": "role"}
        if not s._one("select 1 from cw_msg where business=? and conv=? and ref=?", business, conv, ref): return {"ok": False, "why": "conversation"}
        why = T.task_why(text, s.is_staff(business, who), day, today)
        if why: return {"ok": False, "why": why}
        words = s.p.vault.put(conv, "chat_words", text.strip())
        with s.db: n = s.db.execute("insert into cw_task(business, conv, ref, who, by_whom, words, day) values(?,?,?,?,?,?,?)", (business, conv, ref, who, person, words, day)).lastrowid
        return {"ok": True, "id": n}

    def task_done(s, business, n, person):
        if not s.is_staff(business, person): return {"ok": False, "why": "role"}
        with s.db: return {"ok": s.db.execute("update cw_task set done_by=? where business=? and n=? and done_by is null", (person, business, n)).rowcount == 1}

    def tasks(s, business, person):
        """Open tasks, the earliest day first."""
        if not s.is_staff(business, person): return []
        return [{"id": n, "conv": c, "ref": r, "who": w, "by": b, "text": s.p.vault.get(t) or "", "day": d} for n, c, r, w, b, t, d in s.db.execute("select n, conv, ref, who, by_whom, words, day from cw_task where business=? and done_by is null order by day, n", (business,))]

    # ---- finding a chat, and the lines the team pinned -------------------------------------------------------------------------------
    def find(s, business, person, ask, offset=0, before=None):
        """The team's search (core/chat_find.py). ask is what the device took apart: words, month, year, channel, state, lang. Looks at the newest
        messages first, a part at a time; older is where to go on, None once everything was looked at. Nothing of the search is kept."""
        if not s.is_staff(business, person): return {"ok": False, "why": "role"}
        if ask["state"]: return {"ok": False, "why": "state"}                                                                # a chat's state is on the team's devices, not here
        most, rows, who = Q.RULE["scan_max"], [], {}
        got = s.db.execute("select n, conv, ref, words, at from cw_msg where business=? and n<? order by n desc limit ?", (business, before if before is not None else 1 << 62, most)).fetchall()
        for n, conv, ref, words, at in got:
            if conv not in who:
                g = s._guest_of(business, conv); g = g and s._one("select contact from cw_guest where guest=?", g[0]); who[conv] = (g and g[0] and s.p.vault.get(g[0])) or ""
            rows.append({"conv": conv, "msg": ref, "at": at + offset, "text": s.p.vault.get(words) or "", "who": who[conv], "channel": "chat", "state": ""})
        return {"ok": True, "hits": Q.find(rows, ask)[:Q.RULE["max"]], "older": got[-1][0] if len(got) == most else None}

    def pin(s, business, conv, ref, person, at):
        """A few lines of a chat stay at the top for the team, on every device. The customer never sees them; the words are not copied."""
        if not s.is_staff(business, person): return {"ok": False, "why": "role"}
        if not s._one("select 1 from cw_msg where business=? and conv=? and ref=?", business, conv, ref): return {"ok": False, "why": "conversation"}
        if s._one("select 1 from cw_pin where business=? and ref=?", business, ref): return {"ok": True, "again": True}
        if len(s.pins(business, conv, person)) >= W.RULES["team"]["pins_max"]: return {"ok": False, "why": "pins"}
        with s.db: s.db.execute("insert into cw_pin(business, conv, ref, by_whom, at) values(?,?,?,?,?)", (business, conv, ref, person, at))
        return {"ok": True}

    # ---- one answer for a problem many customers write about (core/chat_known.py) --------------------------------------------------------
    def known_save(s, business, person, title, texts):
        """texts: {language: {"ask": [...], "say", "done"}}. Off until a lead who did not write it switches it on."""
        if not s.is_staff(business, person): return {"ok": False, "why": "role"}
        why = K.problem(title, texts)
        if why: return {"ok": False, "why": why}
        with s.db: return {"ok": True, "id": s.db.execute("insert into cw_known(business, title, texts, by_whom) values(?,?,?,?)", (business, title.strip(), json.dumps(texts, ensure_ascii=False), person)).lastrowid}

    def _known(s, business, i): return s._one("select title, texts, by_whom, until, fixed from cw_known where business=? and id=?", business, i)

    def known_on(s, business, person, role, i, hours, at, leads=()):
        """leads: everyone here who may switch it on. It ends by itself after its hours."""
        x = s._known(business, i); why = "state" if not x or x[4] or hours not in K.RULE["hours"] else K.may_start(role, person, x[2], leads) if s.is_staff(business, person) else "role"
        if why: return {"ok": False, "why": why}
        with s.db: s.db.execute("update cw_known set until=? where id=?", (at + hours * 60, i))
        return {"ok": True, "until": at + hours * 60}

    def known_off(s, business, role, i):
        if K.may_start(role, "", "x", ()): return {"ok": False, "why": "role"}
        with s.db: return {"ok": s.db.execute("update cw_known set until=0 where business=? and id=? and until>0", (business, i)).rowcount == 1}

    def _known_answer(s, business, conv, who, text, lang, at):
        """Once for each customer, never where a person has the chat, nor on hurtful words or a cry for help. The words that were sent, or ""."""
        if V.cry(text) or V.cover(text, s._cover_words(business)) or s._one("select 1 from cw_msg where business=? and conv=? and customer=0 and by_whom<>?", business, conv, ASSISTANT): return ""
        on = [{"id": i, "texts": json.loads(t), "until": u} for i, t, u in s.db.execute("select id, texts, until from cw_known where business=? and fixed=0 and until>? order by id", (business, at))]; i = K.fits(on, text, lang, at)
        if not i or s._one("select 1 from cw_known_told where known=? and who=?", i, who): return ""
        texts = next(n["texts"] for n in on if n["id"] == i); k = K.language(texts, lang); ref = f"known|{i}|{who}"
        s._keep(business, conv, ref, ASSISTANT, False, texts[k]["say"], at); s.p.contact.bridge.assistant(business, conv, ref, texts[k]["say"], at, True)
        with s.db: s.db.execute("insert into cw_known_told values(?,?,?,?)", (i, conv, who, k)); s.db.execute("update cw_msg set answered=? where business=? and conv=? and customer=1 and answered is null", (ref, business, conv))
        return texts[k]["say"]

    def known_fixed(s, business, person, role, i, at):
        """Everybody who got the message is told once; where a person has the chat now, that person tells them ("left")."""
        x = s._known(business, i)
        if K.may_start(role, "", "x", ()) or not s.is_staff(business, person): return {"ok": False, "why": "role"}
        if not x or x[4]: return {"ok": False, "why": "state"}
        told, left, texts = 0, [], json.loads(x[1])
        with s.db: s.db.execute("update cw_known set fixed=1, until=0 where id=?", (i,))
        for conv, who, k in s.db.execute("select conv, who, lang from cw_known_told where known=? order by rowid", (i,)).fetchall():
            if s._one("select 1 from cw_msg where business=? and conv=? and customer=0 and by_whom<>?", business, conv, ASSISTANT): left.append(conv); continue
            if s._one("select 1 from cw_msg where business=? and conv=?", business, conv): s._keep(business, conv, f"fixed|{i}|{who}", ASSISTANT, False, texts[k]["done"], at); s.p.contact.bridge.assistant(business, conv, f"fixed|{i}|{who}", texts[k]["done"], at); told += 1
        return {"ok": True, "told": told, "left": left}

    def known(s, business, person):
        if not s.is_staff(business, person): return []
        return [{"id": i, "title": t, "texts": json.loads(x), "by": b, "until": u, "fixed": bool(f), "told": s._one("select count(*) from cw_known_told where known=?", i)[0]} for i, t, x, b, u, f in s.db.execute("select id, title, texts, by_whom, until, fixed from cw_known where business=? order by id desc", (business,)).fetchall()]

    def rush(s, business, person, at):
        """Words many more customers use in the last hour than in the week before. Only pointed out; read when asked and kept nowhere."""
        if not s.is_staff(business, person): return []
        langs = dict(s.db.execute("select m.conv, g.lang from cw_matter m join cw_guest g on g.guest=m.guest where g.business=?", (business,)).fetchall())
        return K.rush([{"person": w, "at": a, "text": s.p.vault.get(t) or "", "lang": langs.get(c) or ""} for c, w, t, a in s.db.execute("select conv, by_whom, words, at from cw_msg where business=? and customer=1 and at>? and at<=?", (business, at - 7 * W.DAY, at)).fetchall()], at)

    # ---- hurtful messages, covered for the team ----------------------------------------------------------------------------------------
    def cover_words(s, business, role, words=None):
        """The business's own words to cover, beside LynkOmni's own list. Only an owner or a manager changes them."""
        if role not in ("owner", "manager"): return {"ok": False, "why": "role"}
        if words is not None:
            r = V.own_words(words)
            if r["why"]: return {"ok": False, "why": r["why"]}
            with s.db: s.db.execute("insert into cw_cover(business, words) values(?,?) on conflict(business) do update set words=excluded.words", (business, json.dumps(r["words"], ensure_ascii=False)))
        return {"ok": True, "words": s._cover_words(business)}

    def _cover_words(s, business): r = s._one("select words from cw_cover where business=?", business); return json.loads(r[0]) if r and r[0] else []

    # the customer is reminded politely, told what comes next, and paused for a short time when it goes on (core/chat_cover.py step)
    def manners(s, business, role, auto=None, warnings=None, pause=None):
        """Whether customers are reminded by itself, how many times before a pause, and how long a pause is."""
        if role not in ("owner", "manager"): return {"ok": False, "why": "role"}
        now = s._mn_rule(business); auto, warnings, pause = (now[0] if auto is None else bool(auto)), warnings or now[1], pause or now[2]
        if warnings not in V.MN["warnings"] or pause not in V.MN["pause_minutes"]: return {"ok": False, "why": "choice"}
        with s.db: s.db.execute("insert into cw_cover(business, auto, warnings, pause) values(?,?,?,?) on conflict(business) do update set auto=excluded.auto, warnings=excluded.warnings, pause=excluded.pause", (business, int(auto), warnings, pause))
        return {"ok": True, "auto": auto, "warnings": warnings, "pause": pause}

    def _mn_rule(s, business): r = s._one("select auto, warnings, pause from cw_cover where business=?", business); return (bool(r[0]), r[1], r[2]) if r else (True, V.MN["warnings"][0], V.MN["pause_minutes"][0])
    def _manner(s, business, who): r = s._one("select state from cw_manner where business=? and who=?", business, who); return json.loads(r[0]) if r else V.new()
    def _keep_manner(s, business, who, conv, st):
        with s.db: s.db.execute("insert or replace into cw_manner values(?,?,?,?)", (business, who, json.dumps(st), conv))
    def _tell(s, business, conv, ref, step, minutes, until, at):
        with s.db: s.db.execute("insert into cw_told(business, conv, ref, step, minutes, until, at) values(?,?,?,?,?,?,?)", (business, conv, ref, step, minutes, until, at))
        return {"step": step, "minutes": minutes, "until": until}

    def _heard(s, business, conv, who, ref, text, at, by_hand=False):
        auto, warnings, pause = s._mn_rule(business)
        if V.cry(text) or not (by_hand or (auto and V.cover(text, s._cover_words(business)))): return None
        st = s._manner(business, who); step = V.step(st, ref, at, warnings, pause)
        if not step: return None
        s._keep_manner(business, who, conv, st); return s._tell(business, conv, ref, step, pause, st["until"], at)

    def told(s, business, conv):
        """The reminders in this chat, for both sides: which message, which step, how long. The words are each reader's own (chat register, identity lines)."""
        return [{"msg": r, "step": p, "minutes": m, "until": u, "at": a} for r, p, m, u, a in s.db.execute("select ref, step, minutes, until, at from cw_told where business=? and conv=? order by n", (business, conv))]

    def _customer(s, business, conv, ref=None):
        return s._one("select by_whom, ref, words from cw_msg where business=? and conv=? and customer=1 and (? is null or ref=?) order by n desc limit 1", business, conv, ref, ref)

    def remind(s, business, conv, ref, person, at):
        """By hand, for words the check did not know."""
        m = s._customer(business, conv, ref)
        if not s.is_staff(business, person) or not m: return {"ok": False, "why": "role" if m else "conversation"}
        told = s._heard(business, conv, m[0], ref, s.p.vault.get(m[2]) or "", at, True); return {"ok": bool(told), **({"told": told} if told else {"why": "nothing_new"})}

    def not_hurtful(s, business, conv, ref, person, at):
        """A reminder that was wrong is taken back with an apology, and the chat is open again."""
        m = s._customer(business, conv, ref)
        if not s.is_staff(business, person) or not m: return {"ok": False, "why": "role" if m else "conversation"}
        st = s._manner(business, m[0]); back = V.mistake(st, ref)
        if back: s._keep_manner(business, m[0], conv, st); s._tell(business, conv, ref, "sorry", 0, 0, at)
        return {"ok": True, "taken_back": back}

    def says_mistake(s, guest):
        """The customer's own button: a person of the team looks."""
        g = s._one("select business, conv from cw_guest where guest=?", guest); st = s._manner(g[0], guest) if g else None
        if not st or not (st["hits"] or st["ended"]): return {"ok": False, "why": "nothing"}
        st["asked"] = True; s._keep_manner(g[0], guest, g[1], st); return {"ok": True}

    def end_chats(s, business, role, conv, on, at):
        """Only an owner or a manager ends the chats with a customer, or opens them again. Orders, payments and refunds are not touched."""
        m = s._customer(business, conv)
        if role not in ("owner", "manager") or not m: return {"ok": False, "why": "role" if m else "conversation"}
        st = s._manner(business, m[0]); st["ended"], st["asked"] = bool(on), False
        if on: s._tell(business, conv, m[1], "ended", 0, 0, at)
        else: st["hits"], st["until"] = [], 0
        s._keep_manner(business, m[0], conv, st); return {"ok": True}

    def to_look_at(s, business, role, at):
        """Chats a person should look at: the customer says it was a mistake, the chat is paused, or a person ended it."""
        if role not in ("owner", "manager"): return []
        out = []
        for conv, t in s.db.execute("select conv, state from cw_manner where business=? order by conv", (business,)):
            st = json.loads(t); why = "says" if st["asked"] else "ended" if st["ended"] else "paused" if at < st["until"] else ""
            if why: out.append({"conv": conv, "why": why})
        return out

    def cover_for_me(s, business, person, on):
        """Each person's own choice, on every device."""
        if not s.is_staff(business, person): return {"ok": False, "why": "role"}
        with s.db: s.db.execute("delete from cw_uncover where business=? and person=?" if on else "insert or ignore into cw_uncover values(?,?)", (business, person))
        return {"ok": True}

    def covered(s, business, person, conv):
        """The customer's messages this person sees covered, with the kind. Worked out when asked; kept nowhere and told to nobody."""
        if not s.is_staff(business, person) or s._one("select 1 from cw_uncover where business=? and person=?", business, person): return {}
        own = s._cover_words(business)
        return {r: k for r, k in ((r, V.cover(s.p.vault.get(w) or "", own)) for r, w in s.db.execute("select ref, words from cw_msg where business=? and conv=? and customer=1 order by n", (business, conv)).fetchall()) if k}

    def unpin(s, business, conv, ref, person):
        if not s.is_staff(business, person): return {"ok": False, "why": "role"}
        with s.db: return {"ok": s.db.execute("delete from cw_pin where business=? and conv=? and ref=?", (business, conv, ref)).rowcount == 1}

    def pins(s, business, conv, person):
        """In the order they were pinned; a message that is gone takes its pin with it."""
        if not s.is_staff(business, person): return []
        return [{"msg": r, "by": b, "at": t} for r, b, t in s.db.execute("select p.ref, p.by_whom, p.at from cw_pin p join cw_msg m on m.business=p.business and m.ref=p.ref where p.business=? and p.conv=? order by p.n", (business, conv))]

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
        if tell: s.p.cloud.fact(business, "ChatUseReached", {"month": m, "at": "80" if tell == "near" else "limit"})
        return {"taken": True, "tell": tell, "over_by": max(0, used - u["limit"])}

    def add_thousand(s, business, role, yes, at):
        """Only the owner's own yes adds a thousand and charges it."""
        cents = CHAT_LIMITS[s._plan(business)]["extra_1000_cents"]
        if cents is None: return {"ok": False, "why": "plan"}
        if role not in OWNER_ROLES or yes is not True: return {"ok": False, "why": "yes"}
        m = s._month(at); s._use(business, m)
        with s.db: s.db.execute("update cw_use set extra=extra+1, charged=charged+? where business=? and month=?", (cents, business, m))
        s.p.cloud.fact(business, "ChatUseAdded", {"month": m, "cents": cents})
        return {"ok": True, "cents": cents}

    # ---- what we agreed ----------------------------------------------------------------------------------------------------------------
    def propose(s, by, to, terms, day, zone, at, business=None, conv=None):
        """business and conv: the conversation the card was made in, so the business's own record can say that something was agreed."""
        a, why = W.propose(by, to, terms, day, zone, at)
        if why: return {"ok": False, "why": why}
        aid = "ag-" + secrets.token_hex(8)
        with s.db: s.db.execute("insert into cw_agree values(?,?,?,?,?,?)", (aid, a["state"], json.dumps(a), json.dumps([s.p.vault.put(aid, "chat_terms", json.dumps({**terms, "at": at}))]), business, conv))
        s._offered(business, "AgreementProposed", aid, 1, terms)
        return {"ok": True, "id": aid}

    def _offered(s, business, kind, aid, version, terms):
        """A proposal inside a business's own conversation goes into its record: the fingerprint of the words, the price and its currency."""
        if business: s.p.cloud.fact(business, kind, {"agreement": _own(aid), "version": version, "terms_sha256": _terms_sha(terms), "amount": terms["price"], "currency": terms["currency"]})

    def _agree(s, aid, act):
        r = s._one("select a, state, business from cw_agree where id=?", aid)
        if not r: return {"ok": False, "why": "missing"}
        a = json.loads(r[0]); why = act(a)
        with s.db: s.db.execute("update cw_agree set state=?, a=? where id=?", (a["state"], json.dumps(a), aid))
        if r[2] and a["state"] != r[1]: s.p.cloud.fact(r[2], "AgreementSettled", {"agreement": _own(aid), "version": len(a["by"]), "how": a["state"]})
        return {"ok": not why, **({"why": why} if why else {}), "state": a["state"]} if why != "missing" else {"ok": False, "why": why}

    def counter(s, aid, by, terms, at):
        r = s._agree(aid, lambda a: W.counter(a, by, terms, at))
        if r["ok"]:
            refs = json.loads(s._one("select words from cw_agree where id=?", aid)[0]) + [s.p.vault.put(aid, "chat_terms", json.dumps({**terms, "at": at}))]
            with s.db: s.db.execute("update cw_agree set words=? where id=?", (json.dumps(refs), aid))
            s._offered(s._one("select business from cw_agree where id=?", aid)[0], "AgreementCountered", aid, len(refs), terms)
        return r

    def say_yes(s, aid, who, version, at):
        was = s._one("select state from cw_agree where id=?", aid); r = s._agree(aid, lambda a: W.say_yes(a, who, version, at))
        if r["ok"] and r["state"] == "agreed" and was[0] != "agreed": s._agreed(aid)
        return r

    def _agreed(s, aid):
        """Written once, when both said yes to the same words: only their fingerprint, the price and its currency."""
        refs, business, conv = s._one("select words, business, conv from cw_agree where id=?", aid)
        if not (business and conv): return
        t = json.loads(s.p.vault.get(json.loads(refs)[-1])); t.pop("at")
        s.p.cloud.fact(business, "ChatAgreementMade", {"conversation_id": conv, "agreement": _own(aid), "amount": t["price"], "currency": t["currency"],
                       "terms_sha256": _terms_sha(t)})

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
        held = r[2] == "ok" and W.hold_after_report(r[0] + 1, r[1])
        with s.db: s.db.execute("update cw_sender set bad=?, state=? where id=?", (r[0] + 1, "held" if held else r[2], business))
        if held: s.p.cloud.fact(business, "SenderHeld", {"sender": _key(business), "reason": "reports"})

    def decide(s, business, staff, limit):
        """Only a person at LynkOmni decides what follows a hold, for every linked account together."""
        r = s._one("select state from cw_sender where id=?", business)
        if not r or r[0] != "held": return {"ok": False, "why": "state"}
        to = "limited" if limit else "ok"
        for x in s.linked(business):
            with s.db: done = s.db.execute("update cw_sender set state=?, decided_by=?, bad=case when ? then bad else 0 end where id=? and state='held'", (to, staff, int(limit), x)).rowcount
            if done: s.p.cloud.fact(x, "SenderDecided", {"sender": _key(x), "decision": to})
        return {"ok": True}

    def sender_cases(s, at):
        """What waits for a person at LynkOmni (staff.lynkomni.com/control-center, Message senders): counts only, one row for each group of
        linked accounts, those asking for another look first. Never who reported, a customer or anyone's words."""
        out, seen = [], set()
        for i, since, sent, bad, state, by, appeal in s.db.execute("select id, since, sent, bad, state, decided_by, appeal from cw_sender where appeal='open' or state='held' order by appeal='open' desc, since, id").fetchall():
            group = s.linked(i)
            if appeal != "open" and i in seen: continue
            seen.update(group if state == "held" else ())
            out.append({"sender": i, "days": (at - since) // W.DAY, "sent": sent, "reports": bad, "linked": len(group), "new_people_a_day": W.daily(since, at), "asks_again": appeal == "open", "decided_by": by})
        return out

    def ask_again(s, business):
        with s.db: return {"ok": s.db.execute("update cw_sender set appeal='open' where id=? and state='limited' and appeal='none'", (business,)).rowcount == 1}

    def hear(s, business, staff, lift):
        """Someone else hears the appeal, never the person who decided."""
        r = s._one("select appeal, decided_by from cw_sender where id=?", business)
        if not r or r[0] != "open": return {"ok": False, "why": "state"}
        if r[1] == staff: return {"ok": False, "why": "same_person"}
        with s.db: s.db.execute("update cw_sender set appeal=?, state=case when ? then 'ok' else state end, bad=case when ? then 0 else bad end where id=?", ("lifted" if lift else "kept", int(lift), int(lift), business))
        s.p.cloud.fact(business, "SenderAppealHeard", {"sender": _key(business), "decision": "ok" if lift else "limited"})
        return {"ok": True}

    def offer(s, business, offer, at, places=None):
        """An offer to many: each person at most once, only with their yes, within their week's limit from every business together, at a
        fair hour of their own. Someone who stopped or blocked the business is left out quietly, and the business is not told."""
        if not s._one("select 1 from cw_sender where id=?", business): return {"send": [], "why": {"sender": 1}}
        if s._held(business)[0]: return {"send": [], "why": {"held": 1}}
        most, send, why, hours, quiet = CHAT_LIMITS[s._plan(business)]["offer_people"], [], {}, {}, []

        def no(k): why[k] = why.get(k, 0) + 1
        for person, zone, child in s.db.execute("select p.person, p.zone, p.child from cw_person p join cw_yes y on y.person=p.person and y.business=? and y.what='offers' order by p.rowid", (business,)).fetchall():
            if places is not None and zone not in places: continue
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
        # the count takes in those left out quietly, so the record never says that somebody stopped the business
        if send or quiet: s.p.cloud.fact(business, "ChatOfferSent", {"offer": _key(offer), "sent": len(send) + len(quiet)})
        return {"send": send, "why": why, "counted": len(send) + len(quiet)}

    # ---- news and offers planned for a later time (team.planned)
    def plan_news(s, business, role, what, text, wall, by, at):
        """A lead or the owner plans it for a day and an hour of the business's own clock (wall); each reader gets it at that hour on theirs."""
        if role not in ("owner", "manager", "lead"): return {"ok": False, "why": "role"}
        if what not in ("news", "offers"): return {"ok": False, "why": "choice"}
        r = s._one("select state from cw_sender where id=?", business)
        if not r: return {"ok": False, "why": "sender"}
        if s._held(business)[0]: return {"ok": False, "why": "held"}
        cal = s.p.contact.of(business).calendars[0]; off = next((c["offset"] for c in reversed(cal.get("changes") or []) if at >= c["from"]), cal["offset"])
        why = W.planned_why(text, wall, at + off, s._one("select count(*) from cw_plan where business=? and state in ('waiting','going')", business)[0])
        if why: return {"ok": False, "why": why}
        i = "pn-" + secrets.token_hex(8)
        with s.db: s.db.execute("insert into cw_plan(id, business, what, words, by_whom, wall) values(?,?,?,?,?,?)", (i, business, what, s.p.vault.put(i, "chat_news", text.strip()), by, wall))
        return {"ok": True, "id": i}
    def stop_news(s, business, role, plan):
        """It stops for everybody it has not reached yet."""
        if role not in ("owner", "manager", "lead"): return {"ok": False, "why": "role"}
        with s.db: done = s.db.execute("update cw_plan set state='stopped' where id=? and business=? and state in ('waiting','going')", (plan, business)).rowcount == 1
        if done and s._one("select done from cw_plan where id=?", plan)[0] == "[]": s.p.vault.delete_subject(plan)
        return {"ok": done, **({} if done else {"why": "state"})}
    def planned(s, business):
        return [{"id": i, "what": w, "text": s.p.vault.get(t) or "", "wall": at, "state": st, "sent": n} for i, w, t, at, st, n in s.db.execute("select id, what, words, wall, state, sent from cw_plan where business=? order by wall, id", (business,)).fetchall()]
    def news_tick(s, at):
        """From the clock: each planned one goes out in the places where its hour has come. A clock that runs twice sends once."""
        out = []
        for i, business, what, words, wall, sent, done in s.db.execute("select id, business, what, words, wall, sent, done from cw_plan where state in ('waiting','going') and wall<=? order by wall, id", (at + 840,)).fetchall():
            done = json.loads(done); zones = [z for (z,) in s.db.execute("select distinct p.zone from cw_person p join cw_yes y on y.person=p.person where y.business=? and y.what=?", (business, what))]
            due, everywhere = W.places_due(wall, zones, at); fresh = [z for z in due if z not in done]
            if fresh and not s._held(business)[0]:
                with s.db: mine = s.db.execute("update cw_plan set state='going', done=? where id=? and done=? and state in ('waiting','going')", (json.dumps(done + fresh), i, json.dumps(done))).rowcount == 1
                if mine and what == "offers":
                    r = s.offer(business, i, at, fresh); n = r.get("counted", 0); out += [{"plan": i, "text": s.p.vault.get(words), **x} for x in r["send"]]
                elif mine:
                    marks = ",".join("?" * len(fresh)); n = s._one(f"select count(*) from cw_yes y join cw_person p on p.person=y.person where y.business=? and y.what='news' and p.zone in ({marks})", business, *fresh)[0]
                    with s.db: s.db.execute("insert or ignore into cw_news values(?,?,?,?,?)", (i, business, words, at, wall))
                if mine:
                    with s.db: s.db.execute("update cw_plan set sent=sent+? where id=?", (n, i))
            if everywhere:
                with s.db: s.db.execute("update cw_plan set state='sent' where id=? and state in ('waiting','going')", (i,))
        return out
    def offers_for(s, person, at):
        """The planned offers that have reached this person, newest first."""
        return [{"business": b, "text": s.p.vault.get(w) or "", "at": t} for b, w, t in s.db.execute("select g.business, p.words, g.at from cw_got g join cw_plan p on p.id=g.offer where g.person=? and g.at>0 and g.at<=? order by g.at desc, g.offer", (person, at)).fetchall()]
    def news_for(s, person, at):
        """What a person sees in the news place: only of the businesses they follow, newest first, each from its hour where they live."""
        z = s._one("select zone from cw_person where person=?", person)
        return [] if not z else [{"business": b, "text": s.p.vault.get(w) or "", "at": W.at_place(wall, z[0])} for b, w, wall in s.db.execute("select n.business, n.words, n.wall from cw_news n join cw_yes y on y.business=n.business and y.person=? and y.what='news' order by n.at desc, n.id", (person,)).fetchall() if W.at_place(wall, z[0]) <= at]

    # ---- the jobs inside a chat --------------------------------------------------------------------------------------------------------
    # Each is one record, sealed whole in the vault; the table holds only its kind, its business and whether it is still open.
    def _new(s, kind, business, about, state):
        i = {"shared": "sh-", "basket": "bk-", "request": "rq-", "refund": "rf-", "advice": "av-", "sale": "as-", "phone": "pl-"}[kind] + secrets.token_hex(8)
        with s.db: s.db.execute("insert into cw_job(id, kind, business, about, sealed) values(?,?,?,?,?)", (i, kind, business, about, s.p.vault.put(i, "chat_job", json.dumps(state))))
        return i

    def _job(s, i, kind):
        r = s._one("select sealed from cw_job where id=? and kind=?", i, kind)
        return (r[0], json.loads(s.p.vault.get(r[0]))) if r else (None, None)

    def _do(s, i, kind, cls, act, missing="missing"):
        ref, d = s._job(i, kind)
        if d is None: return {"ok": False, "why": missing}
        x = cls(d); why = act(x)
        if not why: s.p.vault.replace(ref, json.dumps(x.d))
        return {"ok": not why, **({"why": why} if why else {})}

    # ---- shared chats ------------------------------------------------------------------------------------------------------------------
    def shared_open(s, business, about, record, by, name, at, staff=False, currency=""):
        most = CHAT_LIMITS[s._plan(business)]["shared_open"]
        if most is not None and s._one("select count(*) from cw_job where kind='shared' and business=? and open=1", business)[0] >= most: return {"ok": False, "why": "plan"}
        x, why = J.Shared.open(about, record, by, name, staff, currency, at)
        if why: return {"ok": False, "why": why}
        i = s._new("shared", business, about, x.d); s.p.cloud.fact(business, "SharedChatOpened", {"chat": _own(i), "about": about})
        return {"ok": True, "id": i}

    def _shared_over(s, i, why):
        with s.db: done = s.db.execute("update cw_job set open=0, link=null where id=? and open=1", (i,)).rowcount
        if done: s.p.cloud.fact(s._one("select business from cw_job where id=?", i)[0], "SharedChatEnded", {"chat": _own(i), "why": why})

    def shared(s, i, step, *a):
        """One step of a shared chat: leave, write, order, agree, ask, vote, close_vote, bring, stop_link."""
        if step not in ("leave", "write", "order", "agree", "ask", "vote", "close_vote", "bring", "stop_link"): raise ValueError(step)
        r = s._do(i, "shared", J.Shared, lambda x: getattr(x, step)(*a), "chat")
        if step == "stop_link" and r["ok"]:
            with s.db: s.db.execute("update cw_job set link=null where id=?", (i,))
        if step == "leave" and r["ok"]:                              # the last person left: it ends, and money still owed stays written down
            ref, d = s._job(i, "shared")
            if not J.Shared(d)._now() and d["ended"] is None: s.p.vault.replace(ref, json.dumps({**d, "ended": a[1], "link": None})); s._shared_over(i, "everyone_left")
        return r

    def shared_invite(s, i, by, at):
        code = secrets.token_urlsafe(16); d = lookup_digest(code); r = s._do(i, "shared", J.Shared, lambda x: x.invite(by, d, at), "chat")
        if r["ok"]:
            with s.db: s.db.execute("update cw_job set link=? where id=?", (d, i))
            r["code"] = code
        return r

    def shared_peek(s, code, at):
        """What a link shows before joining: what it is about and who opened it. Every link that does not work gives the same nothing."""
        r = s._one("select id from cw_job where link=?", lookup_digest(code)); x = J.Shared(s._job(r[0], "shared")[1]) if r else None
        return {"about": x.d["about"], "from": x.d["people"][0]["name"]} if x and x.link_works(lookup_digest(code), at) else None

    def shared_join(s, code, who, name, yes, at, staff=False):
        d = lookup_digest(code); r = s._one("select id from cw_job where link=?", d)
        if not r: return {"ok": False, "why": "link"}
        out = s._do(r[0], "shared", J.Shared, lambda x: x.join(d, who, name, staff, yes is True, at))
        return {**out, **({"id": r[0]} if out["ok"] else {})}

    def shared_paid(s, i, person, amount, partner_ref):
        """Called only with the payment partner's own confirmation."""
        return s._do(i, "shared", J.Shared, lambda x: x.paid(person, amount, partner_ref), "chat")

    def shared_end(s, i, by, at, why="closed_by_opener"):
        """why is matter_ended when the order or trip itself is over."""
        if why not in ("closed_by_opener", "matter_ended"): raise ValueError(why)
        r = s._do(i, "shared", J.Shared, lambda x: x.end(by, at), "chat")
        if r["ok"]:
            s._shared_over(i, why); r["summary"] = J.Shared(s._job(i, "shared")[1]).summary()
        return r

    def shared_view(s, i, who, at):
        """For someone who was never in it, the same nothing as for a chat that does not exist."""
        d = s._job(i, "shared")[1]; x = J.Shared(d) if d else None; lines = x.view(who, at) if x else []
        return {"lines": lines, **({"basket": x.basket(), "owe": x.owe(), "still_owed": x.still_owed()} if x and x._here(who) and lines else {})}

    def tidy_ended(s, at):
        """Ended shared chats are deleted once nobody may read them any more."""
        n = 0
        for i, ref in s.db.execute("select id, sealed from cw_job where kind='shared' and open=0").fetchall():
            ended = json.loads(s.p.vault.get(ref))["ended"]
            if at - ended > J.SHARED["ended_read_days"] * W.DAY:
                s.p.vault.delete_subject(i); n += 1
                with s.db: s.db.execute("delete from cw_job where id=?", (i,))
        return n

    # ---- one basket, two hands (stock is the shop's own door: price, free, take, give) ---------------------------------------------------
    def basket_open(s, business):
        if not CHAT_LIMITS[s._plan(business)]["basket"]: return {"ok": False, "why": "plan"}
        return {"ok": True, "id": s._new("basket", business, "", J.Basket().d)}

    def basket_change(s, i, by, ref, stock, sku, add=None, set_=None, rev=None):
        if by not in ("customer", "seller"): return {"ok": False, "why": "choice"}
        return s._do(i, "basket", J.Basket, lambda x: x.change(by, ref, stock, sku, add, set_, rev))

    def basket_see(s, i, stock):
        d = s._job(i, "basket")[1]; return J.Basket(d).see(stock) if d else None

    def basket_agree(s, i, rev, stock):
        short = []

        def act(x):
            why, sh = x.agree(i, rev, stock); short.extend(sh); return why
        r = s._do(i, "basket", J.Basket, act); return {**r, **({"short": short} if short else {})}

    def basket_cancel(s, i, stock): return s._do(i, "basket", J.Basket, lambda x: x.cancel(i, stock) or "")

    # ---- one request to several shops --------------------------------------------------------------------------------------------------
    def request(s, by, items, shops, currency, at):
        x, why = J.Request.ask(by, items, shops, currency, at)
        return {"ok": False, "why": why} if why else {"ok": True, "id": s._new("request", "", "", x.d)}

    def request_offer(s, i, shop, lines, at): return s._do(i, "request", J.Request, lambda x: x.offer(shop, lines, at))
    def request_choose(s, i, who, shop): return s._do(i, "request", J.Request, lambda x: x.choose(who, shop))

    def request_view(s, i, shop, at):
        d = s._job(i, "request")[1]; return J.Request(d).shop_view(shop, at) if d else None

    def request_compare(s, i, who):
        d = s._job(i, "request")[1]; return J.Request(d).compare(who) if d else None

    # ---- small apps inside the chat (improvement 10) -----------------------------------------------------------------------------------
    def app_screen(s, business, app, screen, lang, at):
        """What an app's own server sent, checked before anyone sees it. An app that asks for a secret, carries a link or takes LynkOmni's name is
        stopped in this business until its owner or a manager lets it back in. Nothing the app sent is kept."""
        if s._one("select 1 from cw_app_stop where business=? and app=?", business, app): return {"ok": False, "why": "stopped"}
        why = J.small_screen(screen, lang)
        if why in ("secret", "link", "name"):
            with s.db: s.db.execute("insert or ignore into cw_app_stop values(?,?,?,?)", (business, app, why, at))
            s.p.cloud.fact(business, "ChatAppStopped", {"app": _key(app), "reason": why})
        return {"ok": not why, **({"why": why} if why else {})}

    def apps_stopped(s, business): return [{"app": a, "why": w, "at": t} for a, w, t in s.db.execute("select app, why, at from cw_app_stop where business=? order by at, app", (business,))]

    def app_allow(s, business, role, app):
        if role not in ("owner", "manager"): return {"ok": False, "why": "not_allowed"}
        with s.db: done = s.db.execute("delete from cw_app_stop where business=? and app=?", (business, app)).rowcount == 1
        if done: s.p.cloud.fact(business, "ChatAppAllowed", {"app": _key(app)})
        return {"ok": done}

    @staticmethod
    def app_ref(business, app, person, secret):
        """The only number an app knows a person by: another one in every business and every app, and nothing can be read from it."""
        return hashlib.sha256(json.dumps([secret, business, app, person]).encode()).hexdigest()[:32]

    # ---- paid advice (improvement 61) --------------------------------------------------------------------------------------------------
    def advice_offer(s, business, offer, may=lambda kind, adviser: False):
        """may: is this licensed kind open in the country, and was the adviser's licence checked by LynkCheck? Asked again at every sale."""
        o = {k: offer.get(k) for k in ("adviser", "what", "by", "price", "currency", "minutes", "hours", "licensed")}
        why = J.advice_offer(o, CHAT_LIMITS[s._plan(business)]["paid_advice"], may)
        if why: return {"ok": False, "why": why}
        i = s._new("advice", business, "", o); s.p.cloud.fact(business, "AdviceOffered", {"offer": _own(i), "by": o["by"], "amount": o["price"], "currency": o["currency"]})
        return {"ok": True, "id": i}

    def advice_stop(s, business, offer):
        with s.db: done = s.db.execute("update cw_job set open=0 where id=? and kind='advice' and business=? and open=1", (offer, business)).rowcount == 1
        if done: s.p.cloud.fact(business, "AdviceOfferStopped", {"offer": _own(offer)})
        return {"ok": done}

    def advice_buy(s, offer, customer, yes, at, start=None, question="", child=False, may=lambda kind, adviser: False):
        row, o = s._one("select business from cw_job where id=? and kind='advice' and open=1", offer), s._job(offer, "advice")[1]
        if not row or o is None: return {"ok": False, "why": "missing"}
        if o["licensed"] and not may(o["licensed"], o["adviser"]): return {"ok": False, "why": "licence"}
        x, why = J.Advice.buy(o, customer, yes, at, start, question, child)
        if why: return {"ok": False, "why": why}
        if x.d["start"] is not None and s._one("select 1 from cw_time where business=? and adviser=? and start<? and until>?", row[0], o["adviser"], x.d["start"] + x.d["minutes"], x.d["start"]): return {"ok": False, "why": "taken"}
        i = s._new("sale", row[0], offer, x.d)
        if x.d["start"] is not None:
            with s.db: s.db.execute("insert into cw_time values(?,?,?,?,?)", (i, row[0], o["adviser"], x.d["start"], x.d["start"] + x.d["minutes"]))
        s.p.cloud.fact(row[0], "AdviceBought", {"sale": _own(i), "offer": _own(offer), "amount": x.d["price"], "currency": x.d["currency"]})
        return {"ok": True, "id": i, "price": x.d["price"], "currency": x.d["currency"]}

    def _sale(s, i, act):
        """One step, and what it changed told as facts: paid, ended (once, also when something was cleared up later) and given back."""
        was = s._job(i, "sale")[1]; r = s._do(i, "sale", J.Advice, act); d = s._job(i, "sale")[1]
        if d:
            over, tell = ("done", "stopped"), lambda kind, **x: s.p.cloud.fact(s._one("select business from cw_job where id=?", i)[0], kind, {"sale": _own(i), **x, "currency": d["currency"]})
            if d["paid"] and not was["paid"]: tell("AdvicePaid", amount=d["price"], late=was["state"] in over)
            if d["state"] in over and was["state"] not in over and not d["cleared"]: tell("AdviceEnded", how=d["why"] or "given", owed=d["owed"])
            if d["back"] > was["back"]: tell("AdviceMoneyReturned", amount=d["back"] - was["back"])
        if d and d["state"] in ("done", "stopped"):
            with s.db:
                s.db.execute("update cw_job set open=? where id=?", (2 if d["owed"] > d["back"] else 0, i))      # 2: over, with money still to give back
                if d["state"] == "stopped" and d["why"] != "customer_absent": s.db.execute("delete from cw_time where sale=?", (i,))
        elif d:
            with s.db: s.db.execute("update cw_job set open=1 where id=?", (i,))
        return r

    def advice_paid(s, i, ref, paid, amount, at):
        """The payment partner's own answer, written by the cloud alone."""
        return s._sale(i, lambda x: x.partner(ref, paid, amount, at, bool(s._one("select 1 from cw_time where sale=?", i))))

    def advice_returned(s, i, ref, amount): return s._sale(i, lambda x: x.returned(ref, amount))

    def advice(s, i, step, *a):
        """One step of a sale by one of its two people: arrive, away, finish, answer, clear_up or cancel."""
        if step not in ("arrive", "away", "finish", "answer", "clear_up", "cancel"): raise ValueError(step)
        return s._sale(i, lambda x: getattr(x, step)(*a))

    def advice_view(s, i, who):
        d = s._job(i, "sale")[1]; return J.Advice(d).view(who) if d else None

    def advice_tick(s, at):
        """The clock, for every sale still open. Returns the sales with money to give back, for the payment partner."""
        for i, in s.db.execute("select id from cw_job where kind='sale' and open=1").fetchall(): s._sale(i, lambda x: x.tick(at))
        owed = []
        for i, in s.db.execute("select id from cw_job where kind='sale' and open=2").fetchall():
            d = s._job(i, "sale")[1]; owed.append({"id": i, "amount": d["owed"] - d["back"], "currency": d["currency"]})
        return owed

    # ---- refunds, as the payment partner tells them ------------------------------------------------------------------------------------
    def refund_ask(s, business, order, amount, currency, at):
        """One refund for one order: asking again is the same refund."""
        had = s._one("select id from cw_job where kind='refund' and business=? and about=?", business, order)
        if had: return {"ok": True, "id": had[0], "again": True}
        x, why = J.Refund.ask(amount, currency, at)
        return {"ok": False, "why": why} if why else {"ok": True, "id": s._new("refund", business, order, x.d)}

    def refund_notice(s, i, ref, step, amount, at): return s._do(i, "refund", J.Refund, lambda x: x.partner(ref, step, amount, at))

    def refund(s, i):
        d = s._job(i, "refund")[1]
        return {"state": J.Refund(d).state(), "steps": d["steps"], "asked": d["asked"], "returned": d["returned"], "currency": d["currency"]} if d else None

    # ---- side threads: beside the customer's chat, never in it -------------------------------------------------------------------------
    def side_open(s, business, conv, kind, other, lang="en"):
        """kind 'team' or 'supplier'; 'email' is a supplier with no account: other is the vault's reference of the address, never the address."""
        k = CHAT_LIMITS[s._plan(business)]
        if kind not in ("team", "supplier", "email"): return {"ok": False, "why": "choice"}
        if not k["side_threads"] or (kind != "team" and not k["suppliers"]): return {"ok": False, "why": "plan"}
        if kind == "email" and not re.fullmatch(r"pii_[0-9a-f]+", other): return {"ok": False, "why": "vault"}
        i = "sd-" + secrets.token_hex(8)
        with s.db:
            s.db.execute("insert into cw_side values(?,?,?,?,?)", (i, business, conv, kind, other))
            if kind == "email": s.db.execute("insert into cw_side_to(side, lang) values(?,?)", (i, lang))
        return {"ok": True, "id": i}

    def side_mail(s, i, door, now, name=None, stopped=None):
        """Sends what the staff wrote since the last email. It carries only the staff's own words and an address of its own for the answer; it
        never names the customer or the chat. Returns 'sent', 'nothing' or why it could not go; what did not go is tried again."""
        r = s._one("select c.business, c.with_id, t.lang, t.upto from cw_side c join cw_side_to t on t.side=c.id where c.id=?", i)
        if not r: return "missing"
        new = s.db.execute("select n, words from cw_side_line where side=? and n>? and by_whom<>'supplier' order by n limit ?", (i, r[3], E.REG["template"]["max_lines"])).fetchall()
        if not new: return "nothing"
        said = [" ".join(mask(s.p.vault.get(w) or "", [*WORDS.get(r[2], []), *WORDS["en"]])["text"].split()) for _, w in new]
        them = {"to": s.p.vault.get(r[1]), "lines": said, "business": name, "reply_to": s.p.message_desk.reply_address(r[0], i, now)}
        got = EmailDesk(door, lambda _: them, today=lambda: datetime.datetime.fromtimestamp(now, datetime.timezone.utc).date(), stopped=stopped).send(r[1], "side_question", r[2])
        if got == "sent":
            with s.db: s.db.execute("update cw_side_to set upto=? where side=?", (new[-1][0], i))
        return got

    def _side_reply(s, i, business, text, event):
        """The supplier's answer by email: their own words only, without the earlier emails quoted under them, each email once."""
        r = s._one("select with_id from cw_side where id=? and business=? and with_kind='email'", i, business)
        if not r: return False
        own = []
        for line in text.splitlines():
            if line.startswith(">") or re.match(r"-{2,}\s*(Original|Forwarded)", line) or "@reply." in line or "reply+" in line: break
            own.append(line)
        while own and (not own[-1].strip() or (len(own) < len(text.splitlines()) and own[-1].rstrip().endswith(":"))): own.pop()     # "On Monday Ama wrote:" goes with the quote
        words = "\n".join(own).strip()[:4000]
        if event:
            with s.db:
                if not s.db.execute("insert or ignore into cw_side_mail values(?,?)", (i, event)).rowcount: return True
        if words: s.side_write(i, ("email", r[0]), "supplier", words, int(time.time() // 60))
        return True

    def side_write(s, i, side, by, text, at, file=None):
        """side: ('staff', the business), ('team', id) or ('supplier', id): only the business itself or the other side of this very thread."""
        r = s._one("select business, with_kind, with_id from cw_side where id=?", i)
        if not r or tuple(side) not in (("staff", r[0]), (r[1], r[2])): return {"ok": False, "why": "missing"}
        if not text.strip() and not file: return {"ok": False, "why": "empty"}
        with s.db: s.db.execute("insert into cw_side_line(side, by_whom, words, file, at) values(?,?,?,?,?)", (i, by, s.p.vault.put(i, "chat_words", text), file, at))
        return {"ok": True}

    def _lines(s, i): return [{"by": b, "text": s.p.vault.get(w) or "", "file": f, "at": t} for b, w, f, t in s.db.execute("select by_whom, words, file, at from cw_side_line where side=? order by n", (i,))]

    def side_for_staff(s, business, conv):
        return [{"id": i, "with": [k, o], "lines": s._lines(i)} for i, k, o in s.db.execute("select id, with_kind, with_id from cw_side where business=? and conv=?", (business, conv)).fetchall()]

    def side_for_supplier(s, supplier):
        """Everything a supplier can ever reach: its own threads, without the customer's chat, and nobody else's."""
        return [{"id": i, "lines": s._lines(i)} for (i,) in s.db.execute("select id from cw_side where with_kind='supplier' and with_id=?", (supplier,)).fetchall()]

    # ---- chat paths --------------------------------------------------------------------------------------------------------------------
    def path_save(s, business, by, name, start, steps, path=None):
        old = s._one("select id from cw_path where id=? and business=?", path, business) if path else None
        if path and not old: return {"ok": False, "why": "missing"}
        if not old:
            most = CHAT_LIMITS[s._plan(business)]["paths"]
            if most is not None and s._one("select count(*) from cw_path where business=?", business)[0] >= most: return {"ok": False, "why": "plan"}
        if not name.strip() or not 0 < len(steps) <= J.TEAM["path_steps_max"] or any(x["kind"] not in J.TEAM["path_kinds"] for x in steps): return {"ok": False, "why": "steps"}
        i, draft = path or "pa-" + secrets.token_hex(8), json.dumps([start, steps])
        with s.db:
            if old: s.db.execute("update cw_path set name=?, draft=?, made_by=?, tried=null where id=?", (name.strip(), draft, by, i))
            else: s.db.execute("insert into cw_path(id, business, name, draft, made_by) values(?,?,?,?,?)", (i, business, name.strip(), draft, by))
        return {"ok": True, "id": i}

    def path_try(s, business, path, answers=()):
        r = s._one("select draft from cw_path where id=? and business=?", path, business)
        if not r: return {"ok": False, "why": "missing"}
        start, steps = json.loads(r[0]); bad = J.path_problems(start, steps)
        if bad: return {"ok": False, "why": bad[0][1], "problems": bad}
        with s.db: s.db.execute("update cw_path set tried=? where id=?", (J.path_print(start, steps), path))
        return {"ok": True, **J.path_walk(start, steps, answers)}

    def path_on(s, business, path, by):
        """Someone other than its maker switches it on, only as it was tried. Until then customers go on with the approved one."""
        r = s._one("select draft, made_by, tried from cw_path where id=? and business=?", path, business)
        if not r: return {"ok": False, "why": "missing"}
        if by == r[1]: return {"ok": False, "why": "own"}
        if r[2] != J.path_print(*json.loads(r[0])): return {"ok": False, "why": "try_first"}
        with s.db: s.db.execute("update cw_path set running=draft, approved_by=? where id=?", (by, path))
        return {"ok": True}

    def path_go(s, business, path, answers):
        """A customer on the path: always the approved version; with none, a person answers."""
        r = s._one("select running from cw_path where id=? and business=?", path, business)
        return J.path_walk(*json.loads(r[0]), answers) if r and r[0] else {"steps": [], "ends": "person"}

    # ---- the business's own look ---------------------------------------------------------------------------------------------------------
    def look_save(s, business, look, at):
        """Saved only without a problem; every reason comes back at once. A name belongs to the first business that uses it."""
        known = [{"name": n, "business": b} for b, n in s.db.execute("select business, name from cw_name")]
        r = J.check_look(look, CHAT_LIMITS[s._plan(business)]["look"], known, business)
        if r["problems"]: return {"ok": False, "why": r["problems"][0]["why"], "problems": r["problems"]}
        with s.db:
            s.db.execute("insert or replace into cw_look values(?,?,null)", (business, json.dumps(r["look"]))); s.db.execute("insert or replace into cw_name values(?,?)", (business, look["name"]))
        return {"ok": True, "moved": r["moved"], "words": r["words"]}

    def look(s, business, at):
        """What people see: the nearest look the plan allows. The full one waits twelve months for the plan to come back."""
        r = s._one("select full, kept_until from cw_look where business=?", business)
        if not r: return None
        full, limits = json.loads(r[0]), CHAT_LIMITS[s._plan(business)]["look"]; shown = J.nearest_look(full, limits); same = shown == J.nearest_look(full, CHAT_LIMITS["max"]["look"])
        until = None if same else r[1] or at + J.LOOK["keep_look_months"] * 30 * W.DAY
        if until and at > until: full, until = shown, None
        with s.db: s.db.execute("update cw_look set full=?, kept_until=? where business=?", (json.dumps(full), until, business))
        return {"look": shown, "kept_until": until, "always": list(J.LOOK["never_changed"])}

    # ---- outside assistants --------------------------------------------------------------------------------------------------------------
    # They come only through LynkDev's agents' door (services/agent_door.py), where every message waits for the person's own yes.
    def helper_for(s, agent, customer=None, now=None):
        """The mark of an assistant that writes now, or a refusal: it writes as a customer only for the person it works for, within the day's limit."""
        if customer is not None and customer != agent["person"]: raise PermissionError("an assistant writes only for the person it works for")
        day = int((time.time() if now is None else now) // 86400); n = (s._one("select n from cw_helper where agent=? and day=?", agent["agent"], day) or (0,))[0]
        if n >= W.TRUST["helper_a_day"]: raise ValueError(f"an assistant writes at most {W.TRUST['helper_a_day']} messages a day")
        with s.db: s.db.execute("insert into cw_helper values(?,?,1) on conflict(agent, day) do update set n=n+1", (agent["agent"], day)); s.db.execute("delete from cw_helper where day<?", (day - 1,))
        return agent["name"]

    @staticmethod
    def marked(box, r, mark):
        """The message carries the assistant's name for good, and the conversation says that an outside assistant wrote in it."""
        if mark is None or not r.get("ok", True): return
        box.by_msg[r["id"]]["helper"] = mark; box.tag(r["conv"], ["outside_assistant"])

    @staticmethod
    def helper_may(act):
        why = W.helper_act(act); return {"ok": not why, **({"why": why} if why else {})}

    # ---- branches --------------------------------------------------------------------------------------------------------------------------
    def branch(s, business, branch, brand, langs, cal, people):
        """A branch or a brand of the business: its languages, its opening hours and how many are at work now."""
        if not branch.strip() or not brand.strip() or not langs: return {"ok": False, "why": "empty"}
        if W.bizcal.problems(cal): return {"ok": False, "why": "hours"}
        if not J.whole(people): return {"ok": False, "why": "number"}
        most = CHAT_LIMITS[s._plan(business)]["brands"]; brands = {json.loads(x)["brand"] for (x,) in s.db.execute("select spec from cw_branch where business=?", (business,))}
        if most is not None and brand not in brands and len(brands) >= most: return {"ok": False, "why": "plan"}
        with s.db: s.db.execute("insert into cw_branch(business, branch, spec) values(?,?,?) on conflict(business, branch) do update set spec=excluded.spec", (business, branch, json.dumps({"brand": brand, "langs": list(langs), "cal": cal, "people": people})))
        return {"ok": True}

    def branch_for(s, business, brand, lang, at, branch=None):
        rows = s.db.execute("select branch, spec, taken from cw_branch where business=?", (business,)).fetchall()
        r = W.branch_for({b: json.loads(x) for b, x, _ in rows}, {b: n for b, _, n in rows}, branch, brand, lang, at)
        if not r: return None
        with s.db: s.db.execute("update cw_branch set taken=taken+1 where business=? and branch=?", (business, r[0]))
        return {"branch": r[0], "why": r[1]}

    # ---- devices and staff -------------------------------------------------------------------------------------------------------------------
    def device_in(s, who, device, at):
        """A device signed in through LynkOmni's own sign-in (identity/device_session.py); a lost one never comes back by itself."""
        r = s._one("select who, lost from cw_device where device=?", device)
        if r and r[1]: return {"ok": False, "why": "lost"}
        with s.db: s.db.execute("insert or replace into cw_device values(?,?,?,0)", (device, who, at))
        return {"ok": True}

    def _on(s, device):
        r = s._one("select who from cw_device where device=? and lost=0", device); return r[0] if r else None

    def device_lost(s, using, lost):
        """From another device of the same person, everything on the lost one closes in one step."""
        a, b = s._on(using), s._on(lost)
        if not a or a != b or using == lost: return {"ok": False, "why": "device"}
        with s.db: s.db.execute("update cw_device set lost=1 where device=?", (lost,))
        return {"ok": True}

    def step(s, device, conv, step, at):
        """The step of a sale is kept with the chat, so another device of the same person goes on from it."""
        who = s._on(device)
        if not who: return {"ok": False, "why": "lost"}
        had = s._one("select who from cw_step where conv=?", conv)
        if had and had[0] != who: return {"ok": False, "why": "person"}
        with s.db: s.db.execute("insert or replace into cw_step values(?,?,?,?)", (conv, who, step, at))
        return {"ok": True}

    def go_on(s, device, conv):
        who, r = s._on(device), s._one("select who, step from cw_step where conv=?", conv); return r[1] if who and r and r[0] == who else None

    def staff(s, business, person, works, at):
        with s.db: s.db.execute("insert or replace into cw_staff values(?,?,?)", (person, business, None if works else at))

    def is_staff(s, business, person):
        """"Is this person really from the shop?" One plain yes or no, the same no for someone who left and someone unknown."""
        r = s._one("select ended from cw_staff where id=? and business=?", person, business); return bool(r) and r[0] is None

    # ---- moving in, the day, the week, and closing for good ------------------------------------------------------------------------------------
    def move_in(s, business, rows):
        """People from another tool: rows of {ref (the vault's), name}. Doubles join, and nobody on the list has said yes to offers here."""
        n, doubles, bad = 0, 0, 0
        for r in rows:
            if not re.fullmatch(r"pii_[0-9a-f]+", r["ref"]) or not r["name"].strip(): bad += 1; continue
            if s._one("select 1 from cw_moved where business=? and ref=?", business, r["ref"]): doubles += 1; continue
            with s.db: s.db.execute("insert into cw_moved values(?,?,?)", (business, r["ref"], s.p.vault.put(r["ref"], "name", r["name"].strip())))
            n += 1
        return {"kept": n, "doubles": doubles, "bad": bad}

    def unanswered(s, business, frm, to):
        """The owner's day: chats where the customer's last words still wait, the longest wait first."""
        out = [{"id": c, "last": t, "waiting": True, "state": "open"} for c, t in s.db.execute("select conv, max(at) from cw_msg where business=? and customer=1 and answered is null and removed is null group by conv", (business,))]
        return W.open_at_close(out, frm, to)

    def close_business(s, business, role, chats, goes, at):
        """Only the owner. Every open order and payment has a place to go first; then the links end, and each customer is told once by the caller."""
        if role not in OWNER_ROLES: return {"ok": False, "why": "yes", "told": [], "moved": [], "stuck": []}
        if s._one("select 1 from cw_closed where business=?", business): return {"ok": True, "again": True, "told": [], "moved": [], "stuck": []}
        r = W.close_business(chats, goes)
        if r["ok"]:
            with s.db: s.db.execute("insert into cw_closed values(?,?)", (business, at)); s.db.execute("update cw_link set is_on=0 where business=?", (business,))
        return r
