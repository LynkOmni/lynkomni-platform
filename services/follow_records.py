"""What somebody waits on in LynkSchool and LynkProperty, followed on their tracker (section 9B, blueprint 72.9): an application to a
school, a school bill, a report card, an application for a home, a rent agreement and a deposit that comes back. The two engines on the device say where
each one is (ts/src/waitfollow.ts); this keeps the last word and writes it once. Only a reference and a state come here: anything else,
such as a name, a mark, a reason or an amount, is refused. An ending stands: a second look is a record of its own."""
import json
import re

from services.improvements import Table
from services.tracking import REGISTER, own_ref

KINDS = ("school_application", "school_fee", "report_card", "rental_application", "rent_agreement", "deposit_return")
CARD = {"school_update": KINDS[:3], "home_update": KINDS[3:] + ("home_repair",)}   # which card of a chat may show which tracker
REF = re.compile(r"[A-Za-z0-9][A-Za-z0-9:_-]{0,63}")

with open(REGISTER, encoding="utf-8") as _f:
    _REG = json.load(_f)


class FollowRecords:
    def __init__(s, platform):
        s.p = platform
        s.last = Table(platform.c.store.db, "follow_records")
        kinds = {k["id"]: k for k in _REG["kinds"]}
        s.steps = {k: {on["state"]: st for st in kinds[k]["steps"] for on in st["on"]} for k in KINDS}
        s.key = {k: kinds[k]["key"] for k in KINDS}
        s.page = {k: kinds[k]["viewers"]["person"] for ks in CARD.values() for k in ks}

    def move(s, m, kind, record, state):
        """True when the tracker moved. The same word again, and any word after the ending, change nothing."""
        if kind not in KINDS or state not in s.steps[kind]:
            raise ValueError("a kind and a state of the tracking register")
        if not isinstance(record, str) or not REF.fullmatch(record):
            raise ValueError("a reference, never a name or words")
        k = f"{m}|{kind}|{record}"
        was = (s.last.get(k) or {}).get("state")
        if was == state or (was and s.steps[kind][was].get("terminal")):
            return False
        s.last.put(k, {"state": state})
        s.p.c.store.append(m, "server", f"{kind}.state", {s.key[kind]: own_ref(m, kind, record), "state": state})
        return True

    # ---- the card in a chat with the business (catalog/chat.v1.json: school_update, home_update)
    def is_for(s, m, by, kind, record, customer):
        """Somebody at the business says which customer follows a record: only that customer's conversation can carry its card."""
        if kind not in s.page or (kind, own_ref(m, kind, record)) not in s.p.tracking.t.recs:
            raise ValueError("a record that is followed")
        c = s.p.crm.recs.get(customer)
        if not c or c["merchant"] != m:
            raise PermissionError("not this business's customer")
        s.p.c.store.append(m, by, "chat.follow_customer_set", {"kind": kind, "record": record, "customer": customer})

    def card(s, m, card, ref, customer=False):
        """How it stands, in the words of its own tracker. `ref` is kind:record. With `customer` given, only when it is theirs."""
        kind, _, record = ref.partition(":")
        r = s.p.tracking.t.recs.get((kind, own_ref(m, kind, record))) if kind in CARD[card] else None
        if not r:
            raise ValueError("no record of that kind with that id")
        if customer is not False:
            said = [e["payload"]["customer"] for e in s.p.c.store.of(m, "chat.follow_customer_set") if (e["payload"]["kind"], e["payload"]["record"]) == (kind, record)]
            if not customer or not said or said[-1] != customer:
                raise PermissionError("only for the customer who follows it")
        v = s.p.tracking.view(kind, own_ref(m, kind, record), "person")
        return {"about": kind, **{k: v[k] for k in ("state", "step", "steps", "ended")}}
