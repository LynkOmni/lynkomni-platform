"""Asks a backup power unit how it is, over the site's own network (catalog/drivers.v1.json backup_power, standard SNMP; the open tables of
RFC 1628 that such units share, whatever their maker). It only reads: nothing here switches a unit off or changes it. A unit that does not
answer gives None, and core/power.py then says quiet, never fine. The password of the unit (its community word) stays on the site."""
import secrets
import socket

BASE = (1, 3, 6, 1, 2, 1, 33, 1)
ASK = {"battery": (*BASE, 2, 1, 0), "minutes": (*BASE, 2, 3, 0), "percent": (*BASE, 2, 4, 0), "output": (*BASE, 4, 1, 0), "test": (*BASE, 7, 3, 0)}


def _tlv(tag, body):
    n = len(body); size = bytes([n]) if n < 128 else bytes([0x80 | len(b := n.to_bytes((n.bit_length() + 7) // 8, "big"))]) + b
    return bytes([tag]) + size + body


def _int(v): return _tlv(2, v.to_bytes(v.bit_length() // 8 + 1, "big", signed=True))


def _oid(o):
    out = bytes([o[0] * 40 + o[1]])
    for v in o[2:]:
        part = [v & 0x7F]
        while v := v >> 7:
            part.insert(0, 0x80 | (v & 0x7F))
        out += bytes(part)
    return _tlv(6, out)


def question(community, number, names=tuple(ASK)):
    """One GetRequest (version 2c) for everything at once."""
    rows = b"".join(_tlv(0x30, _oid(ASK[n]) + _tlv(5, b"")) for n in names)
    return _tlv(0x30, _int(1) + _tlv(4, community.encode()) + _tlv(0xA0, _int(number) + _int(0) + _int(0) + _tlv(0x30, rows)))


def _read(b, at):
    if at + 2 > len(b): raise ValueError("cut")
    tag, n, at = b[at], b[at + 1], at + 2
    if n & 0x80:
        k = n & 0x7F
        if not 1 <= k <= 3 or at + k > len(b): raise ValueError("length")
        n, at = int.from_bytes(b[at:at + k], "big"), at + k
    if at + n > len(b): raise ValueError("cut")
    return tag, b[at:at + n], at + n


def _all(b):
    out, at = [], 0
    while at < len(b):
        tag, body, at = _read(b, at); out.append((tag, body))
    return out


def answer(raw, number, names=tuple(ASK)):
    """{name: whole number} of what the unit said; a value it does not have is left out. None when this is not an answer to our question."""
    try:
        top = _read(raw, 0)
        version, _, pdu = _all(top[1])[:3]
        if top[0] != 0x30 or version != (2, b"\x01") or pdu[0] != 0xA2: return None
        rid, _, _, rows = _all(pdu[1])[:4]
        if int.from_bytes(rid[1], "big", signed=True) != number: return None
        want, out = {_oid(ASK[n])[2:]: n for n in names}, {}
        for _, row in _all(rows[1]):
            (_, oid), (tag, v) = _all(row)[:2]
            if oid in want and tag in (2, 0x42) and v: out[want[oid]] = int.from_bytes(v, "big", signed=tag == 2)
        return out
    except (ValueError, IndexError, TypeError):
        return None


def reading(said, now):
    """The unit's own numbers as one reading of core/power.py. None when it did not even say where the power comes from."""
    out = (said or {}).get("output")
    if out is None: return None
    whole = lambda v, top: v if type(v) is int and 0 <= v <= top else None
    from core.power import RULES
    return {"t": now, "source": "battery" if out == 5 else "mains" if out in (3, 4, 6, 7) else "unknown", "percent": whole(said.get("percent"), 100), "minutes": whole(said.get("minutes"), RULES["minutes_max"]),
            "low": said.get("battery") in (3, 4), "worn": said.get("test") == 3}


def ask(address, community, now, port=161, wait_s=2.0, tries=2):
    """One look at a unit, or None. A late or foreign packet is never taken for its answer."""
    number = secrets.randbelow(2**31 - 1) + 1; q = question(community, number)
    with socket.socket(socket.AF_INET6 if ":" in address else socket.AF_INET, socket.SOCK_DGRAM) as s:
        s.settimeout(wait_s); s.connect((address, port))
        for _ in range(tries):
            try:
                s.send(q); got = answer(s.recv(4096), number)
            except OSError:
                continue
            if got: return reading(got, now)
    return None
