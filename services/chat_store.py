"""The team's inbox stays when the cloud starts again: its chats, people, queues, own replies and states, its rules and its assistant
(core/inbox.py, core/chat_rules.py, core/chat_answers.py). Everything a person wrote or is called lies sealed in the vault; the plain tables hold only
ids, times and counts. Whatever changes a chat or a setting is kept at the end of that same step, however it was asked for."""
import json

from core import chat_answers as A
from core import chat_rules as R
from core import inbox as I
from identity.arrive_safe import uuid7

CHAT = ("open", "assign", "from_customer", "write", "assist", "to_people", "remind", "set_state", "use_state", "give_to", "set_priority", "add_label", "drop_label", "not_label", "correct", "take_back", "join", "hide_part", "tag", "use_saved", "accept", "decline", "to_lead", "transfer", "put_in", "fix", "erase", "look", "start", "shows", "place")
SET = ("add_state", "drop_state", "set_hours", "add_list", "drop_list", "add_saved", "set_saved", "drop_saved", "add_agent", "add_custom", "leave", "set_status", "work_hours", "work_shifts", "here", "status_many", "told_read", "set_label_words", "add_queue", "route", "tick")
RULES = ("add", "try_", "ask", "yes", "pause", "resume", "remove", "look")
ANSWERS = ("save_card", "remove_card", "set_words", "set_tests", "test", "approve", "switch_on", "handle", "pick", "ask_person", "helped", "tick")
PER_CHAT = ("convs", "msgs", "by_msg", "refs", "seen")              # the rest of an inbox is its settings; who looks at a chat just now is kept nowhere


def pack(x):
    """Plain JSON that remembers what was a tuple or a set."""
    def f(v):
        if isinstance(v, dict): return {k: f(y) for k, y in v.items()}
        if isinstance(v, tuple): return {"__t": [f(y) for y in v]}
        if isinstance(v, (set, frozenset)): return {"__s": sorted((f(y) for y in v), key=str)}
        return [f(y) for y in v] if isinstance(v, list) else v
    return json.dumps(f(x), ensure_ascii=False)


def unpack(text):
    def f(d): return tuple(d["__t"]) if set(d) == {"__t"} else set(d["__s"]) if set(d) == {"__s"} else d
    return json.loads(text, object_hook=f)


def kept(names):
    """Each of these steps ends by keeping what it changed; a step inside a step waits for the outer one."""
    def on(cls):
        def one(name):
            base = getattr(cls, name)
            def step(s, *a, **k):
                s.deep += 1
                try: return base(s, *a, **k)
                finally:
                    s.deep -= 1
                    if a and isinstance(a[0], str): s.dirty.add(a[0])
                    if not s.deep: s.save()
            step.__name__, step.__doc__ = name, base.__doc__; return step
        for name in names: setattr(cls, name, one(name))
        return cls
    return on


class Rows(set):
    """A set that writes each new thing down as its own line, so nothing long is written twice."""
    def __init__(s, store, business, kind): super().__init__(store.lines(business, kind)); s.at = (store, business, kind)
    def add(s, x):
        if x not in s: super().add(x); s.at[0].line(*s.at[1:], [x])
    def update(s, xs):
        new = list(dict.fromkeys(x for x in xs if x not in s)); super().update(new)
        if new: s.at[0].line(*s.at[1:], new)


class Lines(list):
    def __init__(s, store, business, kind): super().__init__(store.lines(business, kind)); s.at = (store, business, kind)
    def append(s, x): super().append(x); s.at[0].line(*s.at[1:], [x])


class Refs(dict):
    """The channel's own number of a message also stands on the message, so it is kept with it."""
    def __setitem__(s, k, m): super().__setitem__(k, m); m["key"] = list(k)


@kept(CHAT + SET)
class Centre(I.Inbox):
    """One business's inbox: the same engine, with the platform's own ids for what is kept and told."""
    def __init__(s, store=None, business=""):
        s.deep, s.dirty, s.store, s.business, s.first, s.pages = 1, set(), store, business, None, {}; s.holds, s.busy = {}, {}
        super().__init__(); s.refs = Refs()
        if store: store.load(s)
        s.deep = 0; s.dirty.clear()
    def _id(s, p):
        if p == "cv" and s.first: i, s.first = s.first, None; return i
        return uuid7() if p in ("cv", "m") else super()._id(p)
    # what touches a chat says so
    def _keep(s, m): s.dirty.add(m["conv"]); super()._keep(m)
    def _give(s, c, assignee, offered=None): s._let(c); s.dirty.add(c["id"]); I.Inbox._give(c, assignee, offered); s._has(c)
    def _mark(s, c, at, what, by): s.dirty.add(c["id"]); super()._mark(c, at, what, by)
    def _move(s, c, state, at, by): s._let(c); s.dirty.add(c["id"]); r = super()._move(c, state, at, by); s._has(c); return r
    # who has which chats, so a busy inbox never looks through every chat it ever had
    def _whose(s, c): return {x for x in (c["assignee"], (c["offered"] or {}).get("to")) if x}
    def _let(s, c):
        for p in s._whose(c): s.holds.get(p, {}).pop(c["id"], None); s.busy.get(p, {}).pop(c["id"], None)
    def _has(s, c):
        for p in s._whose(c):
            s.holds.setdefault(p, {})[c["id"]] = c
            if c["offered"] or c["state"] in ("new", "open"): s.busy.setdefault(p, {})[c["id"]] = c
    def _held(s, person): return sorted(s.holds.get(person, {}).values(), key=lambda c: c["seq"])
    def load(s, agent, ch, now):
        quiet = I.live(ch) and ch != "phone"
        return sum(1 for c in s.busy.get(agent, {}).values() if c["channel"] == ch and ((c["offered"] or {}).get("to") == agent or (c["state"] in ("new", "open") and not (quiet and now - c["last"] >= I.CC["inactive_minutes"]))))
    def open(s, channel, customer, *a, **k):
        r = super().open(channel, customer, *a, **k)
        if r["ok"]: s.dirty.add(r["id"])
        return r
    def shows(s, conv, page):
        """This chat stands on a visitor's page as that one; the newest is the one that goes on."""
        c = s.convs[conv]; s.pages[page] = conv
        if c.get("page") != page: c["page"] = page
        return {"ok": True}
    def shown_on(s, page): return [c for c in s.convs.values() if c.get("page") == page]
    def unanswered(s, conv): return [m for m in super().unanswered(conv) if not m.get("removed")]
    def put_in(s, conv, person, text, at, answers):
        """What already reached the customer stands here too, whatever state the chat is in."""
        c = s.convs[conv]; i = s._id("m"); mine = [m for m in s.unanswered(conv) if m["id"] in answers]
        for m in mine: m["answered_by"] = i
        s._keep({"id": i, "conv": conv, "kind": "public", "author": person, "from_customer": False, "text": text, "at": at, "channel": c["channel"], "answers": [m["id"] for m in mine], "answered_by": None}); c["last"] = max(c["last"], at)
        if c["state"] == "new" and person != I.ASSISTANT: s._move(c, "open", at, person)
        return {"ok": True, "id": i, "answered": len(mine)}
    def fix(s, conv, msg, **what): s.by_msg[msg].update(what); return {"ok": True}
    def erase(s, conv):
        """The words go for good; that there was a chat, when, and how it went stays for the counts."""
        for m in s.of(conv): m["text"] = ""; m.pop("files", None)
        s.convs[conv]["subject"] = ""; return {"ok": True}
    def save(s):
        if s.store: s.store.save(s)
        s.dirty.clear()


@kept(RULES)
class Rules(R.Rules):
    def __init__(s, box, told, store):
        s.deep, s.dirty, s.store = 1, set(), store; super().__init__(box, told); m = box.business
        s.seen, s.sent, s.runs = Rows(store, m, "rule_seen"), Rows(store, m, "rule_sent"), Lines(store, m, "rule_run")
        for k, v in (store.open(m, "rules") or {}).items(): setattr(s, k, v)
        s.deep = 0
    def save(s): s.dirty.clear(); s.store.seal(s.b.business, "rules", {"all": s.all, "n": s.n, "left": s.left})


@kept(ANSWERS)
class Answers(A.Answers):
    def __init__(s, box, store):
        s.deep, s.dirty, s.store = 1, set(), store; super().__init__(box); m = box.business
        s.log, s.tracks = Lines(store, m, "assistant"), store.tracks(m)
        for k, v in (store.open(m, "assistant") or {}).items(): setattr(s, k, v)
        s.deep = 0
    def _note(s, at, kind, who, conv="", card="", why=""): s.dirty.add(conv); super()._note(at, kind, who, conv, card, why)
    def save(s):
        for c in s.dirty & set(s.tracks): s.store.track(s.I.business, c, s.tracks[c])
        s.dirty.clear(); s.store.seal(s.I.business, "assistant", {k: getattr(s, k) for k in ("draft", "live", "on", "result", "n", "hands")})


class ChatStore:
    def __init__(s, p):
        s.p, s.db, s.last = p, p.c.store.db, {}
        s.db.executescript("""
        create table if not exists cc_box(business text, kind text, sealed text, primary key(business, kind));
        create table if not exists cc_chat(business text, conv text primary key, seq int, sealed text);
        create table if not exists cc_line(n integer primary key autoincrement, business text, kind text, body text);
        create table if not exists cc_track(business text, conv text primary key, body text);
        create index if not exists cc_chat_business on cc_chat(business, seq); create index if not exists cc_line_kind on cc_line(business, kind, n);
        """)
    def has(s, m): return bool(s.db.execute("select 1 from cc_box where business=?", (m,)).fetchone())

    # ---- lines and tracks: ids, times and counts only
    def line(s, m, kind, xs):
        with s.db: s.db.executemany("insert into cc_line(business, kind, body) values(?,?,?)", [(m, kind, pack(x)) for x in xs])
    def lines(s, m, kind): return [unpack(b) for (b,) in s.db.execute("select body from cc_line where business=? and kind=? order by n", (m, kind)).fetchall()]
    def track(s, m, conv, t):
        with s.db: s.db.execute("insert or replace into cc_track values(?,?,?)", (m, conv, pack(t)))
    def tracks(s, m): return {c: unpack(b) for c, b in s.db.execute("select conv, body from cc_track where business=? order by rowid", (m,)).fetchall()}

    # ---- sealed: settings, rules, the assistant, and each chat whole
    def _put(s, ref, subject, field, text):
        """The same sealed place again while it is there; a new one after its words were deleted."""
        return ref if ref and s.p.vault.replace(ref, text) else s.p.vault.put(subject, field, text)
    def seal(s, m, kind, x):
        text = pack(x)
        if s.last.get((m, kind)) == text: return
        r = s.db.execute("select sealed from cc_box where business=? and kind=?", (m, kind)).fetchone(); ref = s._put(r and r[0], f"inbox|{m}", f"chat_{kind}", text)
        with s.db: s.db.execute("insert or replace into cc_box values(?,?,?)", (m, kind, ref))
        s.last[(m, kind)] = text
    def open(s, m, kind):
        r = s.db.execute("select sealed from cc_box where business=? and kind=?", (m, kind)).fetchone(); text = s.p.vault.get(r[0]) if r else None
        if text is not None: s.last[(m, kind)] = text
        return unpack(text) if text else None
    @staticmethod
    def settings(b): return {k: v for k, v in vars(b).items() if k not in (*PER_CHAT, "deep", "dirty", "store", "business", "first", "pages", "holds", "busy")}
    def save(s, b):
        m = b.business; s.seal(m, "inbox", s.settings(b))
        for i in [c for c in b.dirty if c in b.convs]:
            r = s.db.execute("select sealed from cc_chat where conv=?", (i,)).fetchone(); ref = s._put(r and r[0], f"inbox|{m}|{i}", "chat_box", json.dumps({"c": b.convs[i], "m": b.of(i)}, ensure_ascii=False))
            with s.db: s.db.execute("insert or replace into cc_chat values(?,?,?,?)", (m, i, b.convs[i]["seq"], ref))
    def load(s, b):
        for k, v in (s.open(b.business, "inbox") or {}).items(): setattr(b, k, v)
        for ref in s.db.execute("select sealed from cc_chat where business=? order by seq", (b.business,)).fetchall():
            text = s.p.vault.get(ref[0])
            if not text: continue
            x = json.loads(text); c = x["c"]; b.convs[c["id"]] = c; b._has(c)
            if c.get("page"): b.pages[c["page"]] = c["id"]
            b.msgs[c["id"]] = x["m"]
            for y in x["m"]:
                b.by_msg[y["id"]] = y
                if y.get("key"): b.refs[tuple(y["key"])] = y
