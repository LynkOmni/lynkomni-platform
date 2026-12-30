"""The emails of a mailbox several people share, in the one inbox of LynkChat beside the chats (mail/src/chats.ts, services/contact_centre.py).

Two yeses are needed: the business switches the link "mail-chat-inbox" on (catalog/connections.v1.json) and whoever runs the mail
chooses the mailbox. From then on each new email of a customer is a message of a conversation here, and whoever answers first, in the
mail or in the inbox, gives the one answer: an answer from the mail is written down here, and one that is written here leaves from the
mailbox, under the name and with the rights its writer has in the mail. A lead says which address a member of the team has there.

The mailbox stays the home of every email. Here stand its new words, as in every conversation, with card numbers and codes hidden; the
address of somebody LynkCRM doesn't know is kept in the vault only, and no event names anybody."""
import hashlib, json

from core.inbox import no

LINK, WORDS_MOST, FILES_MOST = "mail-chat-inbox", 50_000, 50
WHY = {"answered": "answered_meanwhile", "leak": "mail_leak", "full": "mail_full", "not_yours": "mail_person", "off": "mail_off", "gone": "mail_gone", "refused": "mail_refused"}


class MailInbox:
    def __init__(s, p):
        s.p, s.convs, s.guests, s.mates = p, {}, {}, {}

    # ---- the people: which address somebody of the team has in the mail
    def mate(s, business, by, person, address):
        """A lead or the owner of the inbox says it. The mail itself still decides what that address may do."""
        b = s.p.contact.of(business)
        if not b._lead(by):
            raise PermissionError("a lead says who has which mailbox")
        if person not in b.agents or b.agents[person]["gone"]:
            raise KeyError("there is no such person")
        address = str(address).strip().lower()
        if address and any(a == address and who != person for (m, who), a in s.mates.items() if m == business):
            raise ValueError("somebody else has this address already")
        if address:
            s.mates[(business, person)] = address
        else:
            s.mates.pop((business, person), None)

    # ---- from the mail
    def take(s, business, q):
        """One email of a customer, or our own answer to one. Told twice, it is there once. Gives the conversation it is in."""
        who, mine = q.get("from"), q.get("mine")
        if not all(isinstance(q.get(k), str) and len(q[k]) <= n for k, n in (("key", 200), ("mailbox", 60), ("subject", 2000), ("text", WORDS_MOST), ("lang", 20), ("conv", 80))) or not q["key"] or not q["mailbox"] \
                or not isinstance(who, dict) or not isinstance(who.get("address"), str) or type(q.get("at")) is not int or not isinstance(q.get("files"), list) or not (mine is None or isinstance(mine, dict)):
            raise ValueError("this question can't be read")
        if not s.p.shared.link_on(business, LINK):
            raise PermissionError("the business has not switched this on")
        k, now = s.p.contact, q["at"] // 1000
        files = [f"[{' '.join(f.split())[:200]}]" for f in q["files"][:FILES_MOST] if isinstance(f, str) and f.strip()]
        text = "\n".join(x for x in [q["text"].strip() or q["subject"].strip(), *files] if x) or "…"
        if mine is not None:
            return {"conv": s._ours(business, q["conv"], q["key"], text, str(mine.get("address") or ""), now)}
        had = q["conv"] if q["conv"] in k.of(business).convs else None
        r = k.receive(business, "email", s._who(business, who["address"]), text, q["lang"] or "en", q["subject"].strip()[:300], ref=q["key"], conv=had, now=now)
        s.convs[(business, r["conv"])] = q["mailbox"]
        return {"conv": r["conv"]}

    def _ours(s, business, conv, key, text, address, now):
        """An answer that left from the mailbox answers here too, whoever has the conversation: it is out already."""
        k, b = s.p.contact, s.p.contact.of(business)
        if conv not in b.convs:
            raise ValueError("there is no such conversation")
        if ("mail", key) in b.refs:
            return conv
        by = next((who for (m, who), a in s.mates.items() if m == business and a == address.strip().lower() and who in b.agents), "mail")
        r = b.write(conv, by, "public", text, int(now // 60), confirm=True)
        if r["ok"]:
            b.refs[("mail", key)] = b.by_msg[r["id"]]
            k._said(business, conv, "business", r)
        return conv                                                                      # a closed one stays closed: the customer's next email opens it again

    def _who(s, business, address):
        """The customer LynkCRM knows under this address, else a guest whose address only the vault holds."""
        address = address.strip().lower()
        for one in s.p.mail_stops._people(business, address):
            return one
        at = (business, hashlib.sha256(address.encode()).hexdigest())
        if at not in s.guests:
            s.guests[at] = s.p.vault.put(f"mail:{business}:{at[1]}", "email", address)
        return s.guests[at]

    # ---- to the mail
    def here(s, business, conv):
        """Whether an answer in this conversation has to leave as an email."""
        return (business, conv) in s.convs

    def send(s, business, conv, person, text, again):
        """None when it left (or leaves in a moment), else why not. The same press twice is one email."""
        address, b = s.mates.get((business, person)), s.p.contact.of(business)
        if not address:
            return no("mail_person")
        if not s.p.shared.link_on(business, LINK) or business not in s.p.mail_seen.lines or not s.p.mail_seen.post:
            return no("mail_off")
        last = next((x["id"] for x in reversed(b.of(conv)) if x["from_customer"]), "")
        key = hashlib.sha256(json.dumps([business, conv, person, last, text], ensure_ascii=False).encode()).hexdigest()[:40]
        got = s.p.mail_seen._ask(business, {"ask": "answer", "key": key, "mailbox": s.convs[(business, conv)], "conv": conv, "text": text, "person": address, "again": bool(again)})
        if got is None or type(got.get("ok")) is not bool or not got["ok"] and got.get("no") not in WHY:
            return no("mail_away")
        if got["ok"]:
            return no("mail_waits") if got.get("waits") is True else None                 # somebody there looks at it first; once it leaves, the mail writes it down here
        return no(WHY[got["no"]], **({"held": True} if got["no"] == "answered" else {}))
