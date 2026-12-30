"""LynkChat's own three automations (CHAT; registered in catalog/automations.v1.json, run by LynkFlow):

- chat-assistant-answer: the business's assistant answers a customer nobody is answering yet, only with approved answers, and says it is an
  assistant (core/chat_answers.py); it stays silent once a person has the conversation.
- chat-announcement: a draft of news for the people who follow the business. A person reads it and sends it; nothing goes out by itself.
- chat-rating: after a conversation is closed the customer may give 1 to 5. Never required, never after something harmful, not again within
  the rest period, and never beside a LynkSurvey survey that already follows chats. Results below min_answers stay hidden.

Words live only in the vault or in the conversation; no event here carries words, a name or a contact."""
import uuid

from core import inbox as I
from core.chat import mask
from core.chat_answers import AF, harm
from core.chat_world import DAY, RULES
from services.chat_store import Answers
from services.contact_centre import minute

RATE = RULES["team"]["rating"]


class ChatAutomations:
    def __init__(s, platform):
        s.p, s.db, s.boxes = platform, platform.c.store.db, {}
        s.db.executescript("""
        create table if not exists ca_news(id text primary key, business text, words text, lang text, made_by text, sent_by text, at int);
        create table if not exists ca_rating(conv text primary key, business text, customer text, asked int, score int);
        """)
        platform.c.store.observers.append(s._hear)

    def _hear(s, m, type_, payload, ts):
        """A customer's message and a closed conversation are offered to LynkFlow once each."""
        if type_ == "MessagePosted" and payload.get("author") == "customer": ref = payload["message_id"]
        elif type_ == "ConversationClosed": ref = payload["conversation_id"]
        else: return
        s.p.flow.on_event(m, {"id": f"chat:{ref}", "type": type_, "payload": dict(payload)}, now=s._when(m, payload["conversation_id"]))
    def _when(s, m, conv):
        """The conversation's own time, so a message that arrives late is judged by when it was written."""
        c = s.p.contact.of(m).convs.get(conv) if s.p.contact.has(m) else None
        return max(c["last"], c["log"][-1]["at"]) * 60 if c else None
    def _paid(s, m): return s.p.billing.tier(m, "lynkchat") != "free"

    # ---- the assistant
    def answers(s, m):
        if m not in s.boxes: s.boxes[m] = Answers(s.p.contact.of(m), s.p.contact.store)
        return s.boxes[m]
    def said(s, m, conv, act):
        """Runs one step of the assistant and tells each of its messages as a fact with its fingerprint."""
        b = s.p.contact.of(m); had = len(b.of(conv)); r = act(s.answers(m))
        for x in b.of(conv)[had:]: s.p.contact._said(m, conv, "assistant", {"id": x["id"]})
        s.p.contact.bridge.to_visitor(m, conv); return r
    def answer(s, f, m, pl, now):
        conv = pl["conversation_id"]
        if not s._paid(m) or not s.p.contact.has(m) or conv not in s.p.contact.of(m).convs: return None
        r = s.said(m, conv, lambda a: a.handle(conv, minute(now)))
        if not r["ok"]: return None
        did = r.get("did") or {"do": "settled"}
        why = {"answer": "nobody was answering yet, and the business has an approved answer to this question", "which": "two approved answers fit, so it asked once which one is meant", "settled": "the customer said it helped"}
        return {"conversation": conv, "did": did["do"], **({"reason": did["reason"]} if did["do"] == "person" else {}), "why": why.get(did["do"], "it was not sure or a person was needed, so it passed the conversation to a person")}

    # ---- news for followers
    def news_draft(s, f, m, pl, now):
        text = str(pl.get("text") or "").strip()
        if not text or not s._paid(m): return None
        if harm(text): raise ValueError("these words cannot be sent to customers")
        text = mask(text, [*I.WORDS.get(pl.get("lang", "en"), []), *I.WORDS["en"]])["text"]; id_ = "nw-" + uuid.uuid4().hex
        with s.db: s.db.execute("insert into ca_news values(?,?,?,?,?,null,?)", (id_, m, s.p.vault.put(id_, "news", text), pl.get("lang", "en"), pl.get("by", ""), minute(now)))
        n = s.readers(m)
        return {"news": id_, "readers": n if n >= RATE["min_answers"] else None, "why": "you asked for news to your followers; read it and send it yourself"}
    def readers(s, m): return s.db.execute("select count(*) from cw_yes y join cw_person p on p.person=y.person where y.business=? and y.what='news' and p.child=0", (m,)).fetchone()[0]
    def news(s, m, id_):
        """The draft for the person who reads it before it goes."""
        r = s.db.execute("select words, lang, sent_by from ca_news where id=? and business=?", (id_, m)).fetchone()
        return r and {"text": s.p.vault.get(r[0]) or "", "lang": r[1], "sent": bool(r[2])}
    def send_news(s, m, id_, by, at):
        """A person sends it, once. It goes to the followers' news place, never into their chats."""
        if not by or by == I.ASSISTANT: raise PermissionError("a person sends news")
        r = s.db.execute("select sent_by from ca_news where id=? and business=?", (id_, m)).fetchone()
        if not r: return {"ok": False, "why": "missing"}
        if r[0]: return {"ok": True, "again": True}
        if not s.p.chat_world._one("select 1 from cw_sender where id=?", m): return {"ok": False, "why": "sender"}
        if s.p.chat_world._held(m)[0]: return {"ok": False, "why": "held"}
        with s.db: s.db.execute("update ca_news set sent_by=?, at=? where id=?", (by, at, id_))
        return {"ok": True}
    def news_for(s, person):
        """The person's news place: only businesses they follow and did not stop or block, newest first. Never for a child."""
        q = "select n.business, n.words, n.lang, n.at from ca_news n join cw_yes y on y.business=n.business and y.what='news' join cw_person p on p.person=y.person where y.person=? and p.child=0 and n.sent_by is not null order by n.at desc, n.rowid desc"
        return [{"by": b, "text": s.p.vault.get(w) or "", "lang": l, "at": t} for b, w, l, t in s.db.execute(q, (person,)).fetchall() if s.p.person_chats.delivers(person, b, "optional")]

    # ---- the rating after a chat
    def ask_rating(s, f, m, pl, now):
        conv, at = pl["conversation_id"], minute(now)
        c = s.p.contact.of(m).convs.get(conv) if s.p.contact.has(m) else None
        if not c or not s._paid(m) or c["channel"] not in AF["channels"]: return None
        if f.is_on(m, "survey-after-chat") and s.p.survey.open_after(m, "lynkchat"): return None              # that survey asks instead, never both
        if c["priority"] == "urgent" or (s.answers(m).tracks.get(conv) or {}).get("reason") == "harmful": return None
        if s.db.execute("select 1 from ca_rating where business=? and customer=? and ?-asked<?", (m, c["customer"], at, RATE["rest_days"] * DAY)).fetchone(): return None
        with s.db: s.db.execute("insert into ca_rating values(?,?,?,?,null)", (conv, m, c["customer"], at))
        return {"conversation": conv, "why": "the conversation ended; the customer may give 1 to 5, and never has to"}
    def rating_waiting(s, customer, at):
        """What the customer's own page may ask about: only while it is open and not answered."""
        return [{"business": b, "conversation": c} for b, c in s.db.execute("select business, conv from ca_rating where customer=? and score is null and ?-asked<=? order by asked", (customer, at, RATE["open_days"] * DAY))]
    def rate(s, customer, conv, score, at):
        if not isinstance(score, int) or isinstance(score, bool) or not 1 <= score <= RATE["scale"]: return {"ok": False, "why": "score"}
        if not any(x["conversation"] == conv for x in s.rating_waiting(customer, at)): return {"ok": False, "why": "missing"}
        with s.db: s.db.execute("update ca_rating set score=? where conv=?", (score, conv))
        return {"ok": True}
    def ratings(s, m, frm, to):
        """How many were asked and answered, and how many gave each score: scores only from min_answers up, never by name."""
        rows = s.db.execute("select score from ca_rating where business=? and asked>=? and asked<?", (m, frm, to)).fetchall(); got = [r[0] for r in rows if r[0]]
        return {"asked": len(rows), "answered": len(got), "scores": [got.count(n) for n in range(1, RATE["scale"] + 1)] if len(got) >= RATE["min_answers"] else None}


def register(flow, platform):
    a = platform.chat_auto = ChatAutomations(platform)
    for aid, fn in {"chat-assistant-answer": a.answer, "chat-announcement": a.news_draft, "chat-rating": a.ask_rating}.items(): flow.handle(aid, fn)
    # paid advice (61): the clock ends talks that are used up and finds what is owed back; no automation, so nothing to switch off
    flow.on_tick.append(lambda kind, subjects, now: platform.chat_world.advice_tick(minute(now)) and [] if kind == "minutely" else [])
    # answers written for later and planned news go out from the same clock; one that runs twice sends once
    flow.on_tick.append(lambda kind, subjects, now: (platform.chat_world.later_tick(int(now // 60)), platform.chat_world.news_tick(int(now // 60))) and [] if kind == "minutely" else [])
    flow.on_tick.append(lambda kind, subjects, now: [a.answers(m).tick(minute(now)) for m in subjects if m in a.boxes or platform.contact.store.open(m, "assistant")] and [] if kind == "hourly" else [])
