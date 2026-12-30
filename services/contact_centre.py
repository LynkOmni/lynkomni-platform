"""LynkChat's contact centre in the cloud (build section 11; rules core/inbox.py and catalog/service.v1.json): each business's conversations, queues,
people and service levels, the same on every device and through the API.

Rules kept here: an event says only that a conversation was opened, written in or closed, with a fingerprint of the words, never the words; an app
answers a customer only while no person has the conversation, and otherwise leaves a note; what an app reads has no notes, contacts, card numbers or
codes in it; an alert names the conversation, never the customer or what was said."""
import hashlib, re, time

from core import inbox as I
from core.chat import mask
from core.api_fields import CHAT
from core import reword as W
from services.chat_bridge import ChatBridge
from services.chat_store import Centre, ChatStore, Rules

APP = "app"
SAYS = {**CHAT["says"], "conversation": "there is no such conversation", "with_person": "a person is answering this customer: leave a note for them instead (kind note)", "state": "a conversation never goes back to new", "agent": "there is no such person"}
minute = lambda t: int(t // 60)


def cleared(text):
    """Emails and long numbers taken out of what an app reads: contacts have their own permission. An order number keeps its letters."""
    return re.sub(r"(?<![A-Za-z0-9-])\+?\d(?:[\s().-]?\d){6,}(?![A-Za-z0-9])", "••••", re.sub(r"\S+@\S+", "••••", text))


class ContactCentre:
    def __init__(s, p):
        s.p, s.boxes, s.reminders, s.told, s.ruled, s.store, s.bridge, s.rewords = p, {}, {}, set(), {}, ChatStore(p), ChatBridge(p), None     # rewords: LynkRian on LynkOmni's own computers (services/rian_chat_runner.py ChatModel)
    def of(s, m):
        """The business's inbox, as it was when the cloud last stopped (services/chat_store.py keeps every step)."""
        if m not in s.boxes:
            s.boxes[m] = Centre(s.store, m); s.told.update(s.store.lines(m, "told")); r = s.store.open(m, "reminder")
            if r: s.reminders[m] = r
            if s.store.open(m, "rules"): s.rules(m)
        return s.boxes[m]
    def has(s, m): return m in s.boxes or s.store.has(m)
    def rules(s, m):
        """The business's own rules (core/chat_rules.py): when this happens in a chat, do that. They act on their own after every step here and each minute."""
        if m not in s.ruled:
            def told(conv, kind, r): s._said(m, conv, "assistant", r) if kind == "reply" else s._event(m, "ConversationHandedOver", conversation_id=conv, **{"from": "staff", "to": "staff"})
            box = s.of(m)
            if m not in s.ruled: s.ruled[m] = Rules(box, told, s.store)
        return s.ruled[m]
    def _settle(s, m, at):
        """The rules first, so a chat they give to another group is offered there and to nobody else before."""
        if m in s.ruled: s.ruled[m].look(at)
        s.of(m).route(at)
    def _event(s, m, type_, **x): s.p.c.store.append(m, "server", type_, x)
    def _said(s, m, conv, author, r):
        """A new message is told as a fact with its fingerprint; a repeat told nothing."""
        msg = s.of(m).by_msg[r["id"]]
        if msg["kind"] != "public": return
        s.bridge.out(m, conv, msg); s._event(m, "MessagePosted", message_id=r["id"], conversation_id=conv, author=author, body="text", masked=bool(r.get("masked")), content_sha256=hashlib.sha256(msg["text"].encode()).hexdigest())

    def _told(s, m, conv, by, r):
        """Each colleague a note names is told once; the alert names the chat, never the note's words."""
        for to in r.get("named", []): s._event(m, "AlertSent", kind="chat_mention", ref=conv, detail={"to": [to], "by": by})

    # ---- customers
    def receive(s, m, channel, customer, text, lang="en", subject="", priority=None, ref=None, conv=None, now=None):
        """A customer writes: into their conversation when it is named, or into a new one. The channel's own number (ref) twice is one message."""
        at = minute(time.time() if now is None else now)
        r, new = s._in(m, channel, customer, text, lang, subject, priority, ref, conv, at)
        if new is not None: s._in_told(m, r, new, at)
        return r
    def _in(s, m, channel, customer, text, lang, subject, priority, key, conv, at, ref=None, files=()):
        """The message stands in the inbox; which chats it opened, or None when it was there already. ref is its name on a visitor's page."""
        b = s.of(m)
        if not str(text).strip() and not files: raise ValueError("empty")
        had = b.refs.get((channel, key)) if key else None
        if had: return {"id": had["id"], "conv": had["conv"], "ok": True}, None
        before = set(b.convs)
        if conv is None:
            o = b.open(channel, customer, m, lang, subject, at, priority or "normal")
            if not o["ok"]: raise ValueError(o["why"])
            conv = o["id"]
        elif conv not in b.convs: raise KeyError("there is no such record")
        r = b.from_customer(conv, text, at, channel, key, files)
        if ref: b.fix(r["conv"], r["id"], ref=ref)
        return r, [c for c in b.convs if c not in before]
    def _in_told(s, m, r, new, at, after=()):
        for c in new: s._event(m, "ConversationOpened", conversation_id=c, kind="customer_business", opened_by="customer")
        s._said(m, r["conv"], "customer", r); [s._said(m, c, "assistant", x) for c, x in after]; s._settle(m, at)

    # ---- people and apps
    def taken(s, m, conv, at):
        """Does a person have it: assigned, offered, being looked at, or already answered by one? What an app or the assistant wrote does not count."""
        b = s.of(m); c = b.convs[conv]
        return bool(c["assignee"] or c["offered"] or b._answering(conv, APP, at) or any(x["kind"] == "public" and not x["from_customer"] and x["author"] not in (APP, I.ASSISTANT) for x in b.of(conv)))
    def answer(s, m, conv, person, text, kind="public", confirm=False, seen=None, now=None, files=(), reply_to=None, way=None):
        b, at = s.of(m), minute(time.time() if now is None else now)
        if person == APP and kind == "public" and conv in b.convs and s.taken(m, conv, at): raise ValueError("with_person")
        if files and kind == "public" and conv in b.convs and str(b.convs[conv]["customer"]).startswith("gu-"):      # on a visitor's page only files that came in and passed their check (services/attachments.py)
            files, why = s.p.chat_world.files_of(m, b.convs[conv].get("page") or conv, person, files)
            if why: return {"ok": False, "why": why}
        r = b.write(conv, person, kind, text, at, confirm, seen, {"files": list(files), "reply_to": reply_to, "way": way})
        if r["ok"]: s._said(m, conv, "business", r)
        s._told(m, conv, person, r)
        if not r["ok"] and person == APP: raise (KeyError("there is no such record") if r["why"] == "conversation" else ValueError(r["why"]))
        return r
    def reword(s, m, conv, person, text, how):
        """A shorter or friendlier version of what this person typed (core/reword.py). Nothing is sent, kept or told; what fails a check is never shown."""
        b = s.of(m); c = b.convs.get(conv); a = b.agents.get(person)
        if not c: return {"ok": False, "why": "conversation"}
        if not a or a["gone"] or a["role"] == "observer": return {"ok": False, "why": "observer"}
        if s.rewords is None: return {"ok": False, "why": "not_ready"}
        names = [x["name"] for x in b.agents.values() if x["name"]] + [c["customer"]]
        return W.reword(s.rewords, mask(text, I.WORDS["en"])["text"], how, c["lang"], names)
    def move(s, m, conv, by, state=None, tags=None, group=None, note=None, now=None):
        """A new state, more tags, or another group with a note. Checked whole before anything changes."""
        b, at = s.of(m), minute(time.time() if now is None else now); c = b.convs.get(conv)
        if not c: raise KeyError("there is no such record")
        if state and c["state"] == "closed": raise ValueError("closed")
        if state == "closed" and c["state"] != "solved": raise ValueError("solve_first")
        if state == "new": raise ValueError("state")
        if group and not (note or "").strip(): raise ValueError("note")
        if group and not any(not a["gone"] and group in a["groups"] for a in b.agents.values()): raise ValueError("group")
        if (group or note) and c["state"] == "closed": raise ValueError("closed")
        if note:
            r = b.write(conv, by, "note", note, at)
            if not r["ok"]: raise ValueError(r["why"])
            s._told(m, conv, by, r)
        if group: c["group"] = c["handed"] = group; b._give(c, None); c["declined"] = []; c["waiting_since"] = at; b._mark(c, at, "transferred", by); s._event(m, "ConversationHandedOver", conversation_id=conv, **{"from": "staff", "to": "staff"})
        if tags: b.tag(conv, tags)
        if state:
            b.set_state(conv, state, by, at)
            if state == "closed": s._event(m, "ConversationClosed", conversation_id=conv, reason="solved")
        s._settle(m, at); return c
    def desk(s, m, conv, by, step, value=None, msg=None, now=None, why=None):
        """The everyday steps of a person of the team (core/chat_desk.py): give, urgent, label, unlabel, correct, take_back, join (value: the other chat),
        hide (value: the words, why: one of the reasons; a lead only), list (value: name and search), unlist, save_reply (value: title, text, variants, mine, id to change one) and drop_reply. A reply the reminder uses stays. state_add (value: name, base), state_drop and state are the business's own names for
        the states; hours (value: a calendar) its opening days. A changed message is told
        with the fingerprint of what stands now; the first words are not kept."""
        b, at = s.of(m), minute(time.time() if now is None else now)
        r = {"give": lambda: b.give_to(conv, value, by, at), "urgent": lambda: b.set_priority(conv, value, by, at), "label": lambda: b.add_label(conv, value or "", by), "unlabel": lambda: b.drop_label(conv, value, by),
             "correct": lambda: b.correct(conv, msg, by, value or "", at), "take_back": lambda: b.take_back(conv, msg, by, at), "join": lambda: b.join(conv, value, by, at), "hide": lambda: b.hide_part(conv, msg, value or "", why, by, at),
             "list": lambda: b.add_list(by, value["name"], value["ask"]), "unlist": lambda: b.drop_list(by, value),
             "state_add": lambda: b.add_state(by, value["name"], value["base"]), "state_drop": lambda: b.drop_state(by, value), "state": lambda: b.use_state(conv, value, by, at), "hours": lambda: b.set_hours(by, value),
             "save_reply": lambda: s._save_reply(b, by, value), "drop_reply": lambda: {"ok": False, "why": "used"} if (s.reminders.get(m) or {}).get("saved") == value else b.drop_saved(by, value)}[step]() if by in b.agents else {"ok": False, "why": "agent"}
        x = b.by_msg.get(msg)
        if r["ok"] and step in ("correct", "take_back", "hide") and x["kind"] == "public": s._event(m, "MessageEdited", message_id=msg, content_sha256=hashlib.sha256(x["text"].encode()).hexdigest())
        if r["ok"] and step == "hide": s.p.chat_world.hide_tasks(m, x.get("ref"), value)
        if r["ok"] and step in ("correct", "take_back", "hide", "join"): s.bridge.to_visitor(m, conv)
        if r["ok"]: s._settle(m, at)
        return r
    def team(s, m, by, step, value=None, conv=None, now=None):
        """The team's own steps (contact_centre.work): hours (value: person and a calendar), shifts (value: person and LynkHR's shifts), here, status_many
        (value: people, status, custom; each is told), told_read, label_words (value: label, words), not_label, proposed, big."""
        b, at, v = s.of(m), minute(time.time() if now is None else now), value or {}
        if by not in b.agents or b.agents[by]["gone"]: return {"ok": False, "why": "agent"}
        r = {"hours": lambda: b.work_hours(by, v["person"], v["hours"]), "shifts": lambda: b.work_shifts(v["person"], v["shifts"]) if b._lead(by) else {"ok": False, "why": "role"}, "here": lambda: b.here(by, bool(v["yes"]), at), "told_read": lambda: b.told_read(by),
             "status_many": lambda: b.status_many(by, v["people"], v["status"], at, v.get("custom")), "label_words": lambda: b.set_label_words(by, v["label"], v["words"]), "not_label": lambda: b.not_label(conv, v["label"], by),
             "proposed": lambda: {"ok": True, "labels": b.proposed(conv)}, "big": lambda: {"ok": True, **b.big(at)}}[step]()
        if step == "status_many" and r["ok"]:
            told = [x for x in r["done"] if x != by]
            if told: s._event(m, "AlertSent", kind="chat_status", ref=by, detail={"to": told, "by": by})
        if r["ok"] and step in ("status_many", "here"): b.route(at)
        return r
    def orders(s, m, by, conv, now=None):
        """The customer's orders beside the chat, read now from LynkMarket and never copied. Only for a chat of a signed-in customer: a name somebody
        typed proves nothing."""
        b, at = s.of(m), int(time.time() if now is None else now); c = b.convs.get(conv)
        if not c or (b.agents.get(by) or {"gone": True})["gone"]: return {"ok": False, "why": "conversation"}
        if s.p.chat_world._guest_of(m, conv): return {"ok": True, "at": at, "rows": []}
        rows = [{k: o[k] for k in ("code", "step", "total", "currency")} | {"at": o["placed_at"]} for o in s.p.market.orders.values() if o["merchant"] == m and o["buyer"] == c["customer"] and o["placed_at"]]
        return {"ok": True, "from": "LynkMarket", "at": at, "rows": sorted(rows, key=lambda o: -o["at"])[:5]}
    def start(s, m, by, channel, customer, text, lang="en", now=None):
        """The business writes first, only to a customer who wrote to it before (core/inbox.py start)."""
        b, at = s.of(m), minute(time.time() if now is None else now); r = b.start(by, channel, customer, m, lang, text, at)
        if r["ok"]: s._event(m, "ConversationOpened", conversation_id=r["conv"], kind="customer_business", opened_by="business"); s._said(m, r["conv"], "business", r)
        return r
    @staticmethod
    def _save_reply(b, by, v):
        """One's own reply, or the whole team's by a lead; with an id it changes that one."""
        if v.get("id"): return b.set_saved(by, v["id"], v["title"], v["text"], v.get("variants"))
        return {"ok": False, "why": "role"} if not v.get("mine") and not b._lead(by) else b.add_saved(v["title"], v["text"], by if v.get("mine") else None, variants=v.get("variants"))
    def status(s, m, person, status, custom=None, now=None):
        b, at = s.of(m), minute(time.time() if now is None else now)
        if person not in b.agents or b.agents[person]["gone"]: raise KeyError("there is no such record")
        r = b.set_status(person, status, at, custom)
        if not r["ok"]: raise ValueError(r["why"])
        b.route(at); return s.person(m, person, now)

    # ---- what the API shows
    def shown(s, m, c, now=None, words=False):
        b, at = s.of(m), minute(time.time() if now is None else now); t = b.reply(c, at); q = b.queue_for(c)
        out = {"id": c["id"], "channel": c["channel"], "lang": c["lang"], "state": c["state"], "priority": c["priority"], "tags": list(c["tags"]), "queue": q["id"] if q else c["handed"] or "standard", "customer": c["customer"], "with_person": s.taken(m, c["id"], at), "unanswered": len(b.unanswered(c["id"])),
               "opened_at": c["opened"] * 60, "last_at": c["last"] * 60, "reply": t["state"] if t else None, "reply_due_at": t["due"] * 60 if t and t["due"] is not None else None, "messages": None}
        if words: out["messages"] = [{"id": x["id"], "by": "customer" if x["from_customer"] else "assistant" if x["author"] == I.ASSISTANT else "app" if x["author"] == APP else "business", "text": cleared(x["text"]), "at": x["at"] * 60} for x in b.customer_view(c["id"])]
        return out
    def queues(s, m, now=None): return [{"id": q["id"], "name": q["name"] or "Standard", "waiting": q["waiting"], "offered": q["offered"], "longest_minutes": q["longest"], "at_risk": q["at_risk"], "missed": q["missed"]} for q in s.of(m).board(minute(time.time() if now is None else now))["queues"]]
    def people(s, m, now=None): return [{k: a[k] for k in ("id", "status", "custom", "load", "capacity")} for a in s.of(m).board(minute(time.time() if now is None else now))["agents"]]
    def person(s, m, id_, now=None): return next((a for a in s.people(m, now) if a["id"] == id_), {"id": id_, "status": s.of(m).agents[id_]["status"], "custom": s.of(m).agents[id_]["custom"], "load": 0, "capacity": 0})

    # ---- the two automations
    def set_reminder(s, m, by, saved, after_minutes=None):
        """An owner or a lead chooses the saved reply a quiet customer gets, and after how long."""
        b = s.of(m); n = I.CC["reminder"]["after_minutes"] if after_minutes is None else after_minutes
        if not b._lead(by): raise PermissionError("an owner or a lead chooses the reminder")
        r = next((x for x in b.saved if x["id"] == saved and x["owner"] is None), None)
        if not r or any(I.LEFT.search(x) for x in (r["text"], *r["variants"].values())): raise ValueError("choose one of the team's saved replies with nothing left to fill in")
        if not isinstance(n, int) or isinstance(n, bool) or not 60 <= n <= 43200: raise ValueError("between an hour and 30 days")
        s.reminders[m] = {"saved": saved, "after": n}; s.store.seal(m, "reminder", s.reminders[m])
    def due(s, m, now):
        """Replies that are nearly late or late: each told once for its clock, to the person who has it or to the leads."""
        b, at, out = s.of(m), minute(now), []
        for c in b.convs.values():
            t = b.reply(c, at)
            if not t or t["state"] not in ("at_risk", "missed") or (key := (m, c["id"], t["metric"], t["start"], t["state"])) in s.told: continue
            s.told.add(key); s.store.line(m, "told", [key]); to = [c["assignee"]] if c["assignee"] else [a["id"] for a in b.agents.values() if a["role"] in ("lead", "admin") and not a["gone"]]
            s._event(m, "AlertSent", kind="chat_reply_" + ("late" if t["state"] == "missed" else "due"), ref=c["id"], detail={"to": to, "metric": t["metric"], "minutes": t["elapsed"], "target": t["target"]}, by_automation="chat-reply-due"); out.append(c["id"])
        return out
    def remind(s, m, now):
        b, at, r, out = s.of(m), minute(now), s.reminders.get(m), []
        if not r: return out
        for c in list(b.convs.values()):
            if c["state"] != "pending" or at - c["last"] < r["after"]: continue
            f = b.fill(r["saved"], {}, c["lang"]); x = b.remind(c["id"], f["text"], at) if f["ok"] else f
            if x["ok"]: s._said(m, c["id"], "assistant", x); out.append(c["id"])
        return out


def register(flow, p):
    k = p.contact

    def reply_due(f, m, pl, now):
        ids = k.due(m, now) if k.has(m) else []; return {"conversations": ids, "why": "a customer's reply is nearly late or late"} if ids else None

    def quiet(f, m, pl, now):
        ids = k.remind(m, now) if k.has(m) else []; return {"conversations": ids, "why": "the customer stayed quiet, so your own reminder went out once"} if ids else None
    flow.handle("chat-reply-due", reply_due); flow.handle("chat-quiet-reminder", quiet)
    flow.on_tick.append(lambda kind, subjects, now: [(k.of(m), k.rules(m).look(minute(now)) if m in k.ruled else 0, k.of(m).tick(minute(now))) for m in subjects if k.has(m)] and [] if kind == "minutely" else [])
