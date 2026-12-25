"""The cloud side of sending without a network (blueprint section 49; rules in catalog/location-sending.v1.json, read through
core/location_send.py). It opens what a device sealed, checks that the device really sent it, and hands the positions to the one
position store (services/location.py), which alone decides what may be kept.

- Each device gets its own key when it is added; the cloud keeps it locked under the store's master key. A message with a wrong check
  mark is refused whole, whoever carried it.
- The same record by several ways counts once. An SOS or an alert is raised once, even when its position may not be kept.
- Text and satellite messages and ship and aircraft broadcasts wait for their licensed partner in the country.
- No event says where: only which unit, which kind and by which way."""
import json
import os
import secrets
import time

from core import location as L
from core import location_send as LS
from services.location import AREA

FAMILIES = ("lynkmotion_land", "lynkmotion_sea", "lynkmotion_air", "lynkguard", "lynktrace")


def partner_open(item, country):
    """Whether the licensed partner of a way is signed in this country (the sandbox runs in development only)."""
    if item is None or os.environ.get("LYNK_MODE") == "sandbox":
        return True
    import providers
    return any(i["id"] == item and providers.applies(i, country) and providers.item_status(i, country) in providers.OK_STATUS for i in providers.items())


class LocationSending:
    def __init__(s, p, keypair=None, now=time.time, on_alert=None):
        s.p, s.store, s.db, s.now, s._pair, s.on_alert = p, p.location, p.c.store.db, now, keypair, on_alert
        s.db.executescript("""
        create table if not exists loc_device_keys(tag blob primary key, device text, locked blob);
        create table if not exists loc_heard(device text, seq integer, kind text, primary key(device, seq, kind));""")

    # ---- keys
    def pair(s):
        """The cloud's own sealing keys. PLACEHOLDER: new for this run until the key service holds them (ledger later item position_store_keys)."""
        if s._pair is None:
            from services.sealing import generate_keypair
            s._pair = generate_keypair()
        return s._pair

    def add_device(s, m, unit, device):
        """Adds the device to its unit and gives it its key and the cloud's public key, once, to be kept in its secure storage."""
        s.store.add_device(m, unit, device)
        key, nonce, tag = secrets.token_bytes(32), os.urandom(12), LS.tag(device)
        s.db.execute("insert or replace into loc_device_keys values(?,?,?)", (tag, device, nonce + s.store._master().encrypt(nonce, key, tag)))
        s.db.commit()
        return {"key": key, "cloud": s.pair()[1]}

    def _key(s, tag):
        r = s.db.execute("select locked from loc_device_keys where tag=?", (tag,)).fetchone()
        return s.store._master().decrypt(r[0][:12], r[0][12:], tag) if r else None

    def _whose(s, tag):
        r = s.db.execute("select k.device, u.unit, u.merchant, u.kind from loc_device_keys k join loc_devices d on d.device=k.device join loc_units u on u.unit=d.unit "
                         "where k.tag=? and u.removed is null", (tag,)).fetchone()
        if not r:
            raise PermissionError("this device was never added")
        return r

    # ---- which ways are open
    def _has(s, m, feature):
        return any(s.p.billing.entitlement(m, f).get(feature) for f in FAMILIES)

    def ways_open(s, m, kind="position"):
        """The ways this business may use. A plan never closes a way to an SOS; a missing partner does, because nobody could carry it."""
        code = s.p.c.profile(m).get("country")
        return [w["id"] for w in LS.SEND["ways"] if kind in w["kinds"] and (kind == "sos" or not w["feature"] or s._has(m, w["feature"]))
                and partner_open(w["partner"], code)]

    # ---- coming in
    def _raise(s, m, unit, device, kind, seq, t, way):
        if kind not in ("sos", "alert"):
            return False
        if s.db.execute("insert or ignore into loc_heard values(?,?,?)", (device, seq, kind)).rowcount == 0:
            return False
        s.db.commit()
        s.p.c.store.append(m, "server", "location.called", {"unit": unit, "kind": kind, "way": way, "at": t})
        if s.on_alert:
            s.on_alert(m, unit, kind, t)
        return True

    def receive_batch(s, sealed, way="network", now=None):
        """A whole upload, straight from the device or carried by another one (LynkMesh). Answers which records are settled, so the device
        lets go of exactly those."""
        from services.sealing import unseal
        if way not in ("network", "mesh"):
            raise ValueError("a whole upload needs a network or a device nearby")
        got = int(s.now() if now is None else now)
        plain = unseal(sealed, s.pair()[0])
        tag, mark, body = plain[:8], plain[8:40], plain[40:]
        key = s._key(tag)
        if key is None or not secrets.compare_digest(LS.check(key, tag + body, 32), mark):
            raise PermissionError("not from this device")
        device, unit, m, _ = s._whose(tag)
        b = json.loads(body)
        fixes, raised, early = [], 0, set()
        for x in b["records"]:
            x = dict(x, t=LS.right_time(x["t"], x.get("clock"), b["sent"], got, way), via=way)
            raised += s._raise(m, unit, device, x.get("kind"), x["seq"], x["t"], way)
            if x["t"] > got + L.REG["fix"]["future_s"]:
                early.add(x["seq"])              # the device's clock is ahead and this way cannot put it right: it stays on the device for a network
            elif x.get("lat") is not None:
                fixes.append(x)
        out = s.store.receive(m, device, fixes, got)
        return {"unit": unit, "raised": raised, "settled": [x["seq"] for x in b["records"] if x["seq"] not in early], **out}

    def relay(s, **kw):
        """LynkMesh for location uploads: another device nearby carries the sealed upload and cannot open it. forward(carried) hands it in;
        the relay shows sent until then, and accepted only when the cloud took it."""
        from services.improvements import MeshRelay

        class Door:
            def push(self, sealed):
                try:
                    s.receive_batch(sealed, "mesh", kw["now"]() if "now" in kw else None)
                    return {"results": [{"result": "accepted"}]}
                except Exception:                # sealed for someone else, changed on the way or not from a known device: refused as a whole
                    return {"results": [{"result": "refused"}]}
        return MeshRelay(Door(), db=s.db, table="loc_mesh", **kw)

    def receive_small(s, blob, way, now=None):
        """One sealed text or satellite message."""
        from services.sealing import unseal
        got = int(s.now() if now is None else now)
        msg = LS.unpack(unseal(LS.from_text(blob) if way == "text" else blob, s.pair()[0]), s._key)
        device, unit, m, _ = s._whose(msg["tag"])
        if way not in s.ways_open(m, msg["kind"]):
            raise PermissionError("this way is not open for this business")
        first = msg["points"][0]
        raised = s._raise(m, unit, device, msg["kind"], first["seq"], first["t"], way)
        out = s.store.receive(m, device, [dict(x, via=way) for x in msg["points"] if x.get("lat") is not None], got)
        return {"unit": unit, "kind": msg["kind"], "battery": msg["battery"], "raised": raised, **out}

    def receive_broadcast(s, m, unit, source, rows, now=None):
        """Positions a ship or an aircraft broadcast, from the licensed partner: only for the business's own unit, only where its own
        trackers were silent."""
        B, got = LS.SEND["broadcast"], int(s.now() if now is None else now)
        u = s.store._unit(m, unit)
        if u["subject"] != "asset" or u["kind"] not in B["kinds"]:
            raise ValueError("only for the business's own ship or aircraft")
        if not s._has(m, B["feature"]) or not partner_open(B["partner"], s.p.c.profile(m).get("country")):
            raise PermissionError("this way is not open for this business")
        device = f"broadcast:{unit}"
        s.store.add_device(m, unit, device)
        rows = [x for x in rows if isinstance(x.get("t"), int)]
        gap = B["own_first_s"]
        own = [x["t"] for x in s.store._read(m, unit, min(x["t"] for x in rows) - gap, max(x["t"] for x in rows) + gap, got) if x.get("via") != "broadcast"] if rows else []
        use = [dict(x, seq=x["t"], via="broadcast") for x in rows if not any(abs(x["t"] - t) < gap for t in own)]
        return dict(s.store.receive(m, device, use, got), own_first=len(rows) - len(use), source=source)


def seal_batch(key, cloud_public, device, records, sent):
    """The device's side of an upload (the offline core does this in Rust; here for tests and the sandbox)."""
    from services.sealing import seal
    tag, body = LS.tag(device), json.dumps({"sent": sent, "records": records}, separators=(",", ":")).encode()
    return seal(tag + LS.check(key, tag + body, 32) + body, cloud_public)


assert set(AREA.values()) <= set(FAMILIES)
