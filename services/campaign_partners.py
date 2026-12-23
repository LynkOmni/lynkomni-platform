"""The email and text partners of LynkGrow's campaigns (enterprise step 11, GRW-03; catalog/campaigns.v1.json delivery;
providers/registry.v1.json campaign_email and campaign_text).

A business sends campaigns only through a partner signed in its own country, from its own checked sending domain or registered
sender name, and pays the partner's price, shown first or inside its plan: LynkOmni pays nothing for anyone. Until one is signed a
channel is "Coming to your country soon." and a campaign that uses it does not launch; in-app messages need no partner. The
sandbox below and its TypeScript twin (ts/src/growsend.ts SandboxSendPartner) are used until then.

Rules every adapter keeps: LynkOmni's number goes with every try, and a number the partner already holds is never sent again; an
answer that never came is "unknown", never "accepted", and is looked up; only a notice with a valid signature, no older than the
limit, says what happened to a message, and a notice carries the message's number and never the person's address or the words; no
open pixel or link of LynkOmni's is added; every marketing email carries one-click unsubscribe (RFC 8058) and every text says how
to stop.
"""
import hashlib
import hmac
import json
from pathlib import Path

RULES = json.loads((Path(__file__).resolve().parents[1] / "catalog" / "campaigns.v1.json").read_text(encoding="utf-8"))["delivery"]
ANSWERS = ("accepted", "later", "never", "unknown")
NOTICE_MAX_AGE_S = 300
CHANNELS = tuple(c for c, slot in RULES["channels"].items() if slot)


class CampaignSender:
    def send(self, number, channel, to, message, stop):
        """stop: the one-click unsubscribe address (email) or the stop word (text); without it nothing is sent."""
        raise NotImplementedError

    def has(self, number):
        raise NotImplementedError

    def notice(self, body, signature, sent_at, now):
        raise NotImplementedError


class SandboxCampaignSender(CampaignSender):
    """SANDBOX: accepts each number once and reaches nobody; reports nothing by itself."""
    def __init__(self, secret=b"sandbox-only"):
        self.held, self._secret, self.answers = {}, secret, []

    def send(self, number, channel, to, message, stop):
        if channel not in CHANNELS:
            return {"answer": "never", "reason": "channel"}
        if not (number and to and message):
            return {"answer": "never", "reason": "missing"}
        if not stop:
            return {"answer": "never", "reason": "no_way_to_stop"}
        answer = self.answers.pop(0) if self.answers else "accepted"
        if answer in ("accepted", "unknown"):
            self.held.setdefault(number, channel)
        return {"answer": answer, "number": number, "status": "sandbox"}

    def has(self, number):
        return number in self.held

    def sign(self, body, sent_at):
        return hmac.new(self._secret, str(int(sent_at)).encode() + b"." + body, hashlib.sha256).hexdigest()

    def notice(self, body, signature, sent_at, now):
        """The checked notice as {id, number, kind}, or None: a wrong signature, an old or future one, or an unknown kind."""
        if not hmac.compare_digest(self.sign(body, sent_at), str(signature)) or abs(now - sent_at) > NOTICE_MAX_AGE_S:
            return None
        n = json.loads(body)
        if n.get("kind") not in RULES["notices"] or n.get("number") not in self.held or not n.get("id"):
            return None
        return {"id": n["id"], "number": n["number"], "kind": n["kind"]}
