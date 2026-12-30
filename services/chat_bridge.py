"""One chat, two doors: what a website visitor writes stands in the team's inbox, and what the team answers stands on the visitor's page. The visitor's
side is services/chat_world.py, the team's is services/contact_centre.py; this file only carries each message once from the one to the other and brings
a correction, a hidden part, a joined chat or a deleted one over. Card numbers and codes are covered once, by the inbox, before either side keeps them.
A message carries its name on the visitor's side ("ref") inside the inbox, so nothing is matched by its words and nothing goes over twice."""
import hashlib

from core import inbox as I

WAY = "chat"


class ChatBridge:
    def __init__(s, p): s.p, s.wait = p, []
    def _guest(s, m, conv=None, guest=None):
        """(guest, chat, language) of a website visitor of this business, or None. Each matter of theirs is a chat of its own."""
        w = s.p.chat_world
        if guest: return w._one("select guest, conv, lang from cw_guest where business=? and guest=?", m, guest)
        conv = w._now(m, conv); g = w._guest_of(m, conv); return (g[0], conv, g[1]) if g else None
    def _box(s, m, page):
        """The inbox and the newest chat in it for this chat of the visitor's page, or None while there is none."""
        b = s.p.contact.of(m); i = b.pages.get(page)
        while i and b.convs[i].get("joined"): i = b.convs[i]["joined"]
        return b, i

    # ---- from the visitor to the team
    def heard(s, m, conv, guest, ref, text, lang, at, files=()):
        """A visitor's message comes into the inbox; nobody is told yet, so what LynkOmni already knows can be answered first."""
        b, i = s._box(m, conv)
        if i is None: b.first = conv if conv not in b.convs else None
        r, new = s.p.contact._in(m, WAY, guest, text, lang or "en", s.p.chat_world.subject(conv) if i is None else "", None, ref, i, at, ref=ref, files=files); b.shows(r["conv"], conv); return b, r, new
    def told(s, m, r, new, at): wait, s.wait = s.wait, []; s.p.contact._in_told(m, r, new or [], at, wait)
    def assistant(s, m, page, ref, text, at, answers=False):
        """What the business approved for everybody (a known problem) stands in the inbox too, as the assistant's. As an answer it is told right after
        the message it answers."""
        b, i = s._box(m, page)
        if not i: return
        r = b.put_in(i, I.ASSISTANT, text, at, [x["id"] for x in b.unanswered(i)] if answers else []); b.fix(i, r["id"], ref=ref)
        if answers: s.wait.append((i, r))
        else: s.p.contact._said(m, i, "assistant", r)
    def with_person(s, m, page, at): b, i = s._box(m, page); return bool(i) and b.with_person(i, at)

    # ---- from a device of the team (written online or not) to both
    def answered(s, m, conv, ref, person, text, at, refs):
        g = s._guest(m, conv)
        if not g: return
        b, i = s._box(m, g[1])
        if not i: return
        r = b.put_in(i, person, text, at, [x["id"] for x in b.of(i) if x.get("ref") in refs]); b.fix(i, r["id"], ref=ref); s.p.contact._said(m, i, "business", r); s.p.contact._settle(m, at)

    # ---- from the inbox to the visitor
    def out(s, m, conv, msg):
        """Every public message the inbox tells of passes here once; one that came from the other side already has its name there."""
        b = s.p.contact.of(m); c = b.convs[conv]
        if msg.get("ref") or msg["channel"] != WAY or not str(c["customer"]).startswith("gu-"): return
        g = s._guest(m, guest=c["customer"]); w = s.p.chat_world
        page = c.get("page") or (g and g[1])
        if not g or not page: return
        b.shows(conv, page); ref = f"in|{msg['id']}"; b.fix(conv, msg["id"], ref=ref)
        w._keep(m, page, ref, c["customer"] if msg["from_customer"] else msg["author"], msg["from_customer"], msg["text"], msg["at"], [f["id"] for f in msg.get("files") or []]); s.to_visitor(m, conv)
    def to_visitor(s, m, conv):
        """The visitor's page shows each message as the inbox has it now: its words, what was corrected, taken back or hidden, and what is answered."""
        b, w = s.p.contact.of(m), s.p.chat_world; c = b.convs.get(conv)
        while c and c.get("joined"): c = b.convs[c["joined"]]
        if not c or not str(c["customer"]).startswith("gu-"): return
        for x in b.of(c["id"]):
            if not x.get("ref"): continue
            row = w._one("select words, edited, removed, hidden, answered from cw_msg where business=? and ref=?", m, x["ref"])
            if not row: continue
            by = b.by_msg.get(x["answered_by"]); now = (x.get("edited"), x.get("removed"), x.get("hidden"), by.get("ref") if by else None)
            if s.p.vault.get(row[0]) not in (None, x["text"]): s.p.vault.replace(row[0], x["text"])
            if now != tuple(row[1:]):
                with w.db: w.db.execute("update cw_msg set edited=?, removed=?, hidden=?, answered=? where business=? and ref=?", (*now, m, x["ref"]))
                if now[1]:
                    with w.db: w.db.execute("delete from cw_pin where business=? and ref=?", (m, x["ref"]))
                    w.drop_files(m, x["ref"])

    def file_checked(s, m, page, aid, f):
        """A person decided on a held file, or it was taken back: the team's inbox shows what the visitor's page shows."""
        b = s.p.contact.of(m); shown = f["state"] in ("safe", "warned")
        for c in b.shown_on(page):
            for x in b.of(c["id"]):
                if any(y["id"] == aid for y in x.get("files") or []): b.fix(c["id"], x["id"], files=[{**y, "state": f["state"], "name": f["name"] if shown else ""} if y["id"] == aid else y for y in x["files"]])

    # ---- a change on the visitor's side, or by a device, to the inbox
    def to_team(s, m, conv, by, at):
        g = s._guest(m, conv)
        if not g: return
        b, w = s.p.contact.of(m), s.p.chat_world; rows = {r: x for r, *x in w.db.execute("select ref, words, edited, removed, hidden, answered from cw_msg where business=? and conv=?", (m, g[1])).fetchall()}
        for c in b.shown_on(g[1]):
            mine = [x for x in b.of(c["id"]) if x.get("ref") in rows]; name = {x["ref"]: x["id"] for x in mine}
            for x in mine:
                words, *marks, answered = rows[x["ref"]]; text = s.p.vault.get(words) or ""; new = {"text": text, "answered_by": name.get(answered) if x["from_customer"] else None}
                new.update({k: v for k, v in zip(("edited", "removed", "hidden"), marks) if v})
                if all(x.get(k) == v for k, v in new.items()): continue
                changed = text != x["text"]; b.fix(c["id"], x["id"], **new)
                if new.get("removed"): x.pop("edited", None); x.pop("files", None); b.fix(c["id"], x["id"])
                if changed and x["kind"] == "public": s.p.contact._event(m, "MessageEdited", message_id=x["id"], content_sha256=hashlib.sha256(text.encode()).hexdigest())
            for x in mine:
                if not x["from_customer"]: b.fix(c["id"], x["id"], answers=[y["id"] for y in mine if y["answered_by"] == x["id"]])
            if c["state"] in ("pending", "solved") and b.unanswered(c["id"]): b.set_state(c["id"], "open", by, at)
    def joined(s, m, keep, other, person, at):
        """The two chats of one visitor are one on the page; in the inbox too, where its own rule allows it. Otherwise both keep showing the one chat."""
        b = s.p.contact.of(m); i, o = (next((c["id"] for c in reversed(b.convs.values()) if c["id"] == x), None) for x in (keep, other))
        if i and o: b.join(i, o, person, at)
        for c in b.shown_on(other): b.shows(c["id"], keep)
    def line(s, m, page, at): b, i = s._box(m, page); return b.place(i, at) if i else None
    def is_open(s, m, page): b, i = s._box(m, page); return bool(i) and b.convs[i]["state"] != "closed"
    def erased(s, m, conv):
        """A chat the customer had deleted: its words go out of the inbox too, notes included; the counts stay."""
        g = s._guest(m, conv)
        if not g: return
        b = s.p.contact.of(m)
        for c in b.shown_on(g[1]): b.erase(c["id"])
