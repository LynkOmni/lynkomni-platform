"""Sending emails (CONNECT UPDATE, blueprint 71.7). core/emails.py makes the email; this sends it through the licensed delivery
partner behind EmailDoor (ledger sms_otp), one stream at a time, and only from a domain whose sender proof was found.

EmailDesk is the one door out: it is the Notifier's sender for the email channel. A kind with no words, a domain without proof or
a paused stream is never sent by email, so the message goes by the person's next way instead. Only totals by stream are counted."""
import datetime as dt

from core import emails as E


class EmailDoor:
    """What the delivery partner must offer. deliver() says only whether the partner took the message."""

    def records(self, domain):
        raise NotImplementedError

    def deliver(self, message, stream):
        raise NotImplementedError

    def to_add(self, domain):
        """The records a business adds at its own domain so the partner may send for it: [{type, name, value}]."""
        raise NotImplementedError


class SandboxEmailDoor(EmailDoor):
    """SANDBOX: keeps the emails in memory. Nothing leaves this machine."""

    def __init__(self, found=None, down=False):
        self.found = found if found is not None else {d: {"spf": True, "dkim_bits": 2048, "dmarc": "reject"} for d in E.REG["proof"]["domains"]}
        self.down, self.sent = down, []

    def records(self, domain):
        return self.found.get(domain, {})

    def to_add(self, domain):
        return [{"type": "TXT", "name": domain, "value": "v=spf1 include:sandbox.example ~all"}, {"type": "TXT", "name": f"lynk._domainkey.{domain}", "value": "v=DKIM1; k=rsa; p=SANDBOX"}, {"type": "TXT", "name": f"_dmarc.{domain}", "value": "v=DMARC1; p=quarantine"}]

    def deliver(self, message, stream):
        if self.down:
            return False
        self.sent.append((stream, message))
        return True


class EmailDesk:
    """profile(person) gives what the vault and the account hold for one email: to, word, year and any lines; it is read for the
    one email and never kept. other is the sender of the other channels."""

    def __init__(self, door, profile, other=None, on_tell=None, today=None, stopped=None, about=None):
        self.about = about or (lambda person, kind, lang: {})      # what one message adds of its own, such as a business's look (services/own_help.py letter)
        self.stopped = stopped or (lambda address: False)          # services/message_care.py: addresses whose emails came back
        self.door, self.profile, self.other, self.on_tell = door, profile, other, on_tell
        self.today = today or (lambda: dt.datetime.now(dt.timezone.utc).date())
        self.totals = {s["id"]: {"sent": 0, "bounced": 0, "complained": 0} for s in E.REG["streams"]}
        self.paused, self.told, self.held = {}, set(), []

    def deliver(self, channel, person, kind, lang):
        if channel != "email":
            return bool(self.other) and self.other.deliver(channel, person, kind, lang)
        return self.send(person, kind, lang) == "sent"

    def send(self, person, kind, lang):
        """sent, or why not: no_words, no_address, came_back, no_proof, paused, not_ready or not_taken."""
        if not E.has_words(kind):
            return self._held(kind, "no_words")
        sender = E.KINDS[kind]["sender"]
        stream = E.stream_of(sender)["id"]
        if stream in self.paused:
            return self._held(kind, "paused")
        domain = sender.split("@")[1]
        if E.proof(domain, self.door.records(domain)):
            return self._held(kind, "no_proof")
        who = dict(self.profile(person) or {})
        if not who.get("to"):
            return self._held(kind, "no_address")
        if self.stopped(who["to"]):
            return self._held(kind, "came_back")
        about = dict(self.about(person, kind, lang) or {})
        own = (about.get("look") or {}).get("sender")
        if own and E.proof(own.split("@")[1], self.door.records(own.split("@")[1]), own=True):      # a record is gone: the email still goes, from LynkOmni's address
            about["look"] = {**about["look"], "sender": None}
        try:
            message = E.compose(kind, lang, self.today().year, **{**who, **about})
        except ValueError:
            return self._held(kind, "not_ready")
        if not self.door.deliver(message, stream):
            return self._held(kind, "not_taken")
        self.totals[stream]["sent"] += 1
        return "sent"

    def _held(self, kind, why):
        self.held.append((kind, why))          # the kind and the reason only: never who it was for
        return why

    def report(self, stream, bounced=0, complained=0):
        """The partner's totals for a stream. Above the limits the news stream pauses; for any other, the staff are told once."""
        t = self.totals[stream]
        t["bounced"] += int(bounced)
        t["complained"] += int(complained)
        got = E.watch(stream, t["sent"], t["bounced"], t["complained"])
        if got == "pause":
            self.paused.setdefault(stream, self.today().isoformat())
        if got != "ok" and stream not in self.told:
            self.told.add(stream)
            if self.on_tell:
                self.on_tell(stream, got)
        return got

    def start_again(self, stream, by, reason):
        """A person at LynkOmni starts a paused stream again, with a reason; its totals start fresh."""
        if stream not in self.paused or not by or not str(reason or "").strip():
            return False
        del self.paused[stream]
        self.told.discard(stream)
        self.totals[stream] = {"sent": 0, "bounced": 0, "complained": 0}
        return True
