"""A person's saved address on an order (catalog/my-data.v1.json follow.addresses.details on core/my_data.py; platform.my_addresses).
The addresses themselves live with the person (identity/follow.py, only in the vault). An order keeps its own copy, shown to whoever
brings it only while they carry it and never to the shop, and the copy goes some days after the order ends. The distance a delivery is
priced by is worked out here, from the two places. Nothing here is ever in an event."""
import json, time

from core import location, my_data as D

DETAILS = D.REG["follow"]["addresses"]["details"]


class MyAddresses:
    def __init__(s, platform):
        s.p, s.vault, s.lent = platform, platform.vault, {}      # order -> {person, ref, ends}

    def _one(s, person, aid):
        a = next((x for x in s.p.account.follow.addresses(person) if x["id"] == aid), None)
        if not a: raise ValueError("unknown address")
        return a

    def _drop(s, ref): s.vault.db.execute("delete from pii_vault where ref=?", (ref,)); s.vault.db.commit()

    def metres(s, person, aid, shop_place):
        """The distance between the shop and this address, or None when one of them has no pin."""
        pin = s._one(person, aid)["pin"]
        return location.distance_m(tuple(shop_place), tuple(pin)) if shop_place and pin else None

    def lend(s, person, aid, order):
        a = {k: v for k, v in s._one(person, aid).items() if k not in ("id", "at")}
        s.lent[order] = {"person": person, "ref": s.vault.put(person, "address", json.dumps(a, ensure_ascii=False)), "ends": None}

    def for_order(s, order, who, step):
        """What this viewer may see of the order's address now; {} is nothing."""
        l = s.lent.get(order)
        a = json.loads(s.vault.get(l["ref"]) or "{}") if l else {}
        return {k: a[k] for k in D.address_seen(who, step) if a.get(k)}

    def open_of(s, person, aid): return s._one(person, aid).get("open")

    def order_open(s, order):
        l = s.lent.get(order); return json.loads(s.vault.get(l["ref"]) or "{}").get("open") if l else None

    def _no_door(s, l):
        """The code of the gate or door goes the moment the order ends, before the rest of the address."""
        a = json.loads(s.vault.get(l["ref"]) or "{}")
        if a.pop("door", ""): s._drop(l["ref"]); l["ref"] = s.vault.put(l["person"], "address", json.dumps(a, ensure_ascii=False))

    def ended(s, order, now=None):
        if order in s.lent and s.lent[order]["ends"] is None: s._no_door(s.lent[order]); s.lent[order]["ends"] = (int(time.time()) if now is None else now) + DETAILS["copy_days_after_end"] * D.DAY

    def tick(s, now):
        over = [o for o, l in s.lent.items() if l["ends"] is not None and now >= l["ends"]]
        for o in over: s._drop(s.lent.pop(o)["ref"])
        return over

    def gone(s, person):
        """The account closed: every copy goes."""
        for o in [o for o, l in s.lent.items() if l["person"] == person]: s._drop(s.lent.pop(o)["ref"])
