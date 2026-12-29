"""LynkAssist and a person's own mailbox (mail/src/doors.ts; catalog/assist.v1.json area "mail"): how many emails wait for them, the last ones with
somebody by subject and time, and a draft they asked for.

Only the person themselves says yes, in the settings of their mail, and it ends the moment they say so. LynkAssist reads no words of an
email, tells nobody else, and never sends: what it writes waits among the drafts, labelled, until the person sends it."""
import hashlib, uuid

from services import assist_connect as AC
from services.assist_connect import ConnectAssist

SUBJECT_MOST, TEXT_MOST = 300, 20_000
AC.PART_AREA["mail"] = "assist"
AC.KINDS["mail"] = ("mail",)


class MailDoors:
    """Whose mailbox LynkAssist may look into: one yes for each person, asked for in LynkOmni and given in the mail."""
    def __init__(s, p):
        s.p, s.refs, s.asked = p, {}, {}
        p.mail_seen.tell.append(s._heard)

    def join(s, business, person, address):
        """The person asks for it themselves. Whether that mailbox exists is never said."""
        seen = s.p.mail_seen
        if business not in seen.lines or not seen.post:
            return {"ok": False, "reason": "not_joined"}
        request = "assist-" + uuid.uuid4().hex
        got = seen._ask(business, {"ask": "join", "request": request, "scope": "assist", "person": str(address).strip().lower()})
        if not got or got.get("ok") is not True:
            return {"ok": False, "reason": "not_joined"}
        s.asked[(business, request)] = person
        return {"ok": True, "state": "pending"}

    def _heard(s, business, request, ref, yes):
        person = s.asked.get((business, request))
        if person is None:
            return
        if yes:
            s.refs[(business, person)] = ref
        elif s.refs.get((business, person)) == ref:
            s.refs.pop((business, person))

    def ask(s, business, person, question):
        """None: not joined, ended or away. Then nothing is said about the mail, never "no emails"."""
        ref = s.refs.get((business, person))
        if not ref or business not in s.p.mail_seen.lines:
            return None
        got = s.p.mail_seen._ask(business, {**question, "ref": ref})
        if got is not None and got.get("on") is False:
            s.refs.pop((business, person), None)                                    # ended over there
        return got if got and got.get("on") is True else None

    def end(s, business, person):
        ref = s.refs.pop((business, person), None)
        if ref:
            s.p.mail_seen._ask(business, {"ask": "end", "ref": ref})


class MailAssist(ConnectAssist):
    def _parts(self, names, since, role):
        out, hidden = super()._parts([n for n in names if n != "mail"], since, role)
        if "mail" in names or "drafts" in names:                                     # the morning brief says it too
            got = self.p.mail_doors.ask(self.m, self.by, {"ask": "waiting"})
            if got and type(got.get("waiting")) is int and got["waiting"] >= 0:
                out["mail"] = {"count": got["waiting"], "source": "mail"}
        return out, hidden

    def _run(self, action_id, args):
        ask = lambda q: self.p.mail_doors.ask(self.m, self.by, q)
        if action_id == "mail_with":
            address = str(args["address"]).strip().lower()
            got = ask({"ask": "about", "address": address})
            rows = [{"at": x["at"] // 1000, "mine": x["mine"], "subject": " ".join(x["subject"].split())[:300]} for x in (got or {}).get("rows") or []
                    if isinstance(x, dict) and type(x.get("at")) is int and type(x.get("mine")) is bool and isinstance(x.get("subject"), str)][:10]
            return {"joined": got is not None, "rows": rows, "label": "from your own mailbox"}, None
        if action_id == "mail_draft":
            to, subject, text = str(args["to"]).strip(), " ".join(str(args.get("subject", "")).split())[:SUBJECT_MOST], str(args["text"]).strip()
            if "@" not in to or not text or len(text) > TEXT_MOST:
                raise ValueError("a draft needs an address and words")
            key = hashlib.sha256("\n".join((self.m, self.by, to.lower(), subject, text)).encode()).hexdigest()[:40]
            got = ask({"ask": "draft", "key": key, "to": {"name": str(args.get("name", ""))[:200], "address": to}, "subject": subject, "text": text})
            return {"joined": got is not None, "waits": bool(got and got.get("ok") is True), "sent": False, "label": "a draft by LynkAssist; you send it"}, None
        return super()._run(action_id, args)
