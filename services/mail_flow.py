"""The mail and LynkFlow (mail/src/chats.ts, services/flow.py): an email can start one of the business's automations, and an approved
automation can prepare an email. Nothing here sends one: what an automation prepared waits among the drafts of the mailbox, and a person
sends it, changes it or throws it away.

Two yeses are needed: the business switches the link "mail-flow" on (catalog/connections.v1.json) and whoever runs the mail chooses the
mailbox. Over goes that an email came: from whom, when, in which language and with how many files, never its subject or its words. The
address of somebody LynkCRM doesn't know stands only in the vault, and no event names anybody.

An automatic answer of the mailbox and LynkFlow's own messages may not both answer the same customer: the clash check of LynkFlow
asks the mail too, and shows the pair before either of them runs."""
from services.flow import REGISTER

LINK, MOST, WORDS_MOST = "mail-flow", 50, 5000
CAME = "mail_came"
ANSWERS = ("closed-hours-reply", "chat-assistant-answer")           # LynkChat's own automatic answers, for a mailbox that stands in its inbox
PREPARES = {"consented-greetings": True, "lapsed-customers": True}   # automations whose approved draft can wait in a mailbox; True: an offer, so only to who agreed to offers


class MailFlow:
    def __init__(s, p):
        s.p, s.words, s.box, s.leads = p, {}, {}, {}
        p.flow.when_approved["mail-new-lead"] = s._lead
        for a in PREPARES:
            p.flow.when_approved[a] = lambda m, did, by, draft, a=a: s._write(m, a, did, draft)
        p.flow.also_clash.append(s.clashes)
        p.flow.handle("mail-new-lead", s.new_lead)

    # ---- an email came
    def came(s, business, q):
        who = q.get("from")
        if not all(isinstance(q.get(k), str) and 0 < len(q[k]) <= 200 for k in ("key", "mailbox")) or not isinstance(who, dict) or not isinstance(who.get("address"), str) or "@" not in who["address"] \
                or type(q.get("at")) is not int or type(q.get("first")) is not bool or type(q.get("files")) is not int or not isinstance(q.get("lang"), str):
            raise ValueError("this question can't be read")
        if not s.p.shared.link_on(business, LINK):
            raise PermissionError("the business has not switched this on")
        person = s.p.mail_inbox._who(business, who["address"])
        payload = {"mailbox": q["mailbox"], "from": person, "known": not person.startswith("pii_"), "first": q["first"], "files": q["files"], "lang": q["lang"][:20]}
        s.p.flow.metric(CAME, business, {**payload, "_name": str(who.get("name") or "")[:200]}, q["key"], now=q["at"] / 1000)
        return {"heard": True}

    def new_lead(s, flow, business, x, now):
        """Somebody LynkCRM doesn't know wrote for the first time: a lead a person confirms, once for each of them."""
        if x["known"] or not x["first"] or (business, x["from"]) in s.leads:
            return None
        s.leads[(business, x["from"])] = s.p.vault.put(x["from"], "customer_name", x["_name"].strip()) if x["_name"].strip() else ""
        return {"guest": x["from"], "mailbox": x["mailbox"], "why": "somebody you don't have in LynkCRM wrote to a mailbox you share; they become a lead only if you say so"}

    def _lead(s, business, did, by, draft):
        guest = did["guest"]; address = s.p.vault.get(guest)
        if not address or s.p.mail_stops._people(business, address):
            return None                                                                       # forgotten meanwhile, or somebody added them by hand
        name = s.leads.get((business, guest)) or ""
        who = {"name": s.p.vault.get(name) if name else None, "email": address, "source": "email"}
        try:
            return s.p.crm.create(business, by, "lead", **who)
        except PermissionError:                                                               # this kind of workspace keeps no leads
            return s.p.crm.create(business, by, "customer", **who)

    # ---- an automation prepares an email
    def set_words(s, business, automation, by, subject, text, mailbox=""):
        """The business's own words for what an automation prepares, and the mailbox they wait in. {name} becomes the customer's name."""
        if automation not in PREPARES:
            raise ValueError("this automation prepares no email")
        if not by:
            raise PermissionError("a person of the business writes these words")
        if not str(text).strip() or len(text) > WORDS_MOST or len(subject) > 300 or "\n" in subject:
            raise ValueError("write what the email says")
        s.words[(business, automation)] = {"subject": subject.strip(), "text": text.strip(), "by": by, "mailbox": mailbox.strip().lower()}

    @staticmethod
    def _fill(words, name):
        return words.replace("{name}", name) if name else words.replace(" {name}", "").replace("{name}", "").strip()

    def _write(s, business, automation, did, draft):
        """The owner approved the draft: each customer who agreed to emails gets one that waits in the mailbox. Asked twice, it is there once."""
        w, seen = s.words.get((business, automation)), s.p.mail_seen
        if not w or not s.p.shared.link_on(business, LINK) or business not in seen.lines or not seen.post:
            return None
        rows = [x["record"] for x in did.get("drafts", []) if x.get("channel") == "email"] or did.get("customers", [])
        letters = []
        for rid in rows:
            address = s.p.mail_stops._address(business, rid)
            if not address or not s.p.office_auto._may(business, rid, "email", PREPARES[automation]):
                continue
            ref = s.p.crm.recs[rid].get("name_ref"); name = (s.p.vault.get(ref) or "") if ref else ""
            letters.append({"key": f"{draft[:20]}-{len(letters)}", "to": {"name": name, "address": address}, "subject": s._fill(w["subject"], name), "text": s._fill(w["text"], name)})
        made = 0
        for i in range(0, len(letters), MOST):
            got = seen._ask(business, {"ask": "prepare", "mailbox": w["mailbox"], "run": f"{draft[:20]}-{i}", "letters": letters[i:i + MOST]})
            made += got["made"] if got and got.get("ok") is True and type(got.get("made")) is int else 0
        return {"prepared": made, "of": len(letters)}

    # ---- two answers to one customer
    def clashes(s, business, on):
        """Mailboxes that answer by themselves while LynkChat would answer the same email too."""
        if not s.p.shared.link_on(business, "mail-chat-inbox") or business not in s.p.mail_seen.lines or not s.p.mail_seen.post:
            return []
        theirs = [a for a in ANSWERS if a in on]
        got = s.p.mail_seen._ask(business, {"ask": "answering"}) if theirs else None
        rows = [x for x in (got or {}).get("rows") or [] if isinstance(x, str)][:200] if got and isinstance(got.get("rows"), list) else []
        return [{"a": a, "b": f"mail:{x}", "trigger": REGISTER[a]["trigger"], "why": "two_customer_messages"} for x in rows for a in theirs]
