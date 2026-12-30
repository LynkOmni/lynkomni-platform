"""One stop list for a business's offers: what somebody says in its mail counts in every LynkOmni service, and the other way round.

The mail system (mail/src/stops.ts) asks over one sealed line: it tells which addresses stopped or came back there, and hears
who stopped or came back here since the last time. The newest wish of a person counts; of two in the same moment, the one that
stops. Receipts, orders and answers are not offers and never ask this list (catalog/messages.v1.json: only the basis opt_in does).

An address is handed back only over that line, read from the PII vault in that moment. Kept here are only its lookup digest,
the day and the wish; no event carries an address. A business without a key has no line, and nothing is answered."""
import hashlib, hmac, json, time
from core.secrethash import lookup_digest

ROUND, LATE_S, KEY_LEAST = 500, 300, 32


def seal(key, at, body):
    return hmac.new(key.encode("utf-8"), f"{at}.{body}".encode("utf-8"), hashlib.sha256).hexdigest()


class MailStops:
    def __init__(s, p, now=time.time):
        s.p, s.now, s.keys, s.wish, s.log, s.quiet = p, now, {}, {}, {}, False     # wish: (business, digest) -> (at in ms, stopped); log: business -> [(digest, person)]
        p.notifier.on_stop = s.heard

    @staticmethod
    def _d(address):
        return lookup_digest("mail-stop:" + address.strip().lower())

    def connect(s, business, key):
        """The key only this business's mail and LynkOmni know. It comes from the secret store and is never shown again."""
        if not isinstance(key, str) or len(key) < KEY_LEAST:
            raise ValueError("the key needs at least %d characters" % KEY_LEAST)
        s.keys[business] = key

    def disconnect(s, business):
        s.keys.pop(business, None)

    # ---- who is who: LynkCRM's record of this business, by the fingerprint of its email
    def _address(s, business, person):
        try:
            r = s.p.crm.recs[person]
        except KeyError:
            return None
        return s.p.vault.get(r["email_ref"]) if r["merchant"] == business and r.get("email_ref") else None

    def _people(s, business, address):
        from services.crm import _fp
        fp = _fp(address.strip().lower())
        return [k for k, r in s.p.crm.recs.items() if r["merchant"] == business and r.get("email_fp") == fp]

    def _newer(s, business, digest, on, at):
        old = s.wish.get((business, digest))
        if old and (old[0] > at or old[1] == on or (old[0] == at and not on)):
            return False
        if not old and not on:
            return False
        s.wish[(business, digest)] = (at, on)
        return True

    def heard(s, person, business, on):
        """A person said STOP, or opted in again, anywhere in LynkOmni."""
        if s.quiet or not business:
            return
        known = [person] if s._address(business, person) else []
        ref = None if known else s.p.account.auth.email_ref(person)
        a = s._address(business, person) if known else s.p.vault.get(ref) if ref else None
        if not a:
            return
        d, at = s._d(a), int(s.now() * 1000)
        old = s.wish.get((business, d))
        if s._newer(business, d, on, max(at, old[0] + 1) if old and not on else at):
            for one in (known or s._people(business, a))[:1]:               # a person's own address goes only to a business that already has it
                s.log.setdefault(business, []).append((d, one))

    def stopped(s, business, address):
        """Has this address stopped this business's offers, whoever it belongs to?"""
        w = s.wish.get((business, s._d(address)))
        return bool(w and w[1])

    # ---- the line
    def answer(s, business, body, at, sealed):
        """One question of the mail system. Anything not sealed with the business's own key, or older than five minutes, is refused."""
        key, now = s.keys.get(business), s.now()
        if not key or not str(at).isdigit() or abs(now - int(at)) > LATE_S or not hmac.compare_digest(seal(key, at, body), str(sealed)):
            raise PermissionError("not sealed by this business's mail")
        q = json.loads(body)
        since, changes = q.get("since", ""), q.get("changes", [])
        if not isinstance(since, str) or not (since == "" or since.isdigit()) or not isinstance(changes, list) or len(changes) > ROUND:
            raise ValueError("this question can't be read")
        log = s.log.get(business, [])
        start = min(int(since or 0), len(log))
        out, seen = [], set()
        for d, person in log[start:start + ROUND]:                         # before the changes are taken, so nobody hears their own words back
            a = s._address(business, person)
            if a and d not in seen and s._d(a) == d:
                seen.add(d)
                w = s.wish[(business, d)]
                out.append({"address": a, "on": w[1], "at": w[0]})
        for c in changes:
            if isinstance(c, dict):
                s._take(business, c.get("address"), c.get("on"), c.get("at"), int(now * 1000))
        end = min(start + ROUND, len(log))
        return {"changes": out, "next": str(end), "more": end < len(log)}

    def _take(s, business, address, on, at, now_ms):
        if not isinstance(address, str) or "@" not in address or len(address) > 320 or not isinstance(on, bool) or type(at) is not int or not 0 < at <= now_ms + LATE_S * 1000:
            return
        if not s._newer(business, s._d(address), on, at):
            return
        s.quiet = True
        try:
            for person in s._people(business, address):
                (s.p.notifier.stop if on else s.p.notifier.opt_in_again)(person, business)
        finally:
            s.quiet = False
