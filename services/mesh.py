"""LynkMesh in the cloud (section 14, lane M4; rules in catalog/mesh.v1.json through core/mesh.py): passes and keys for the devices of a
place, taking a device out, and packets other devices carried here. The cloud alone signs a pass, a notice of new keys and an answer.

Honest limits: the radios are the phone apps' (ledger item mesh_relay), and keys and sealing need the security review before release.
The library is `cryptography`; nothing here is our own cipher. LynkMesh carries data, never money, and takes no fee."""
import base64
import hashlib
import json
import os
import time

from core import mesh as M
from services.improvements import Table
from services.sealing import generate_keypair, seal, unseal

ROLES = ("owner", "manager")


def _b(x):
    return base64.b64encode(x).decode()


def _u(x):
    return base64.b64decode(x)


def signing_pair():
    from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
    k = Ed25519PrivateKey.generate()
    return _b(k.private_bytes_raw()), _b(k.public_key().public_bytes_raw())


def sign(private, text):
    from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
    return _b(Ed25519PrivateKey.from_private_bytes(_u(private)).sign(text.encode()))


def signed(public, text, sig):
    from cryptography.exceptions import InvalidSignature
    from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
    try:
        Ed25519PublicKey.from_public_bytes(_u(public)).verify(_u(sig), text.encode())
        return True
    except (InvalidSignature, ValueError, TypeError):
        return False


def seal_area(key, area, key_set, text):
    """A record for one area of a place, for the devices that hold that area's key."""
    from cryptography.hazmat.primitives.ciphers.aead import ChaCha20Poly1305
    nonce = os.urandom(12)
    return _b(nonce + ChaCha20Poly1305(_u(key)).encrypt(nonce, text.encode(), f"{area}|{key_set}".encode()))


def open_area(key, area, key_set, sealed):
    from cryptography.exceptions import InvalidTag
    from cryptography.hazmat.primitives.ciphers.aead import ChaCha20Poly1305
    try:
        raw = _u(sealed)
        return ChaCha20Poly1305(_u(key)).decrypt(raw[:12], raw[12:], f"{area}|{key_set}".encode()).decode()
    except (InvalidTag, ValueError):
        return None


def packet_body(cloud_pub, device, private, text):
    """What a device hands to its neighbours for the cloud: signed by the device, then sealed so only the cloud opens it."""
    inner = json.dumps({"dev": device, "text": text, "sig": sign(private, f"{device}\n{text}")})
    return _b(seal(inner.encode(), _u(cloud_pub)))


class MeshCloud:
    """deliver(business, device, text) hands what arrived to the service that owns it and answers whether it was accepted."""

    def __init__(s, p, deliver=None, now=time.time, master=None):
        s.p, s.now = p, now
        s.deliver = deliver or (lambda business, device, text: True)
        db = p.c.store.db
        s.devs, s.sites, s.done = Table(db, "mesh_devices"), Table(db, "mesh_sites"), Table(db, "mesh_answers")
        s._master = master or os.urandom(32)                     # from the secret store in production (ledger later item mesh_keys)
        s._sign, s.sign_pub = signing_pair()
        priv, pub = generate_keypair()
        s._open, s.seal_pub = priv, _b(pub)

    def _say(s, o):
        text = json.dumps(o, ensure_ascii=False, separators=(",", ":"))
        return {"text": text, "sig": sign(s._sign, text)}

    def key_set(s, business, place):
        r = s.sites.get(f"{business}|{place}")
        return r["key_set"] if r else 1

    def _key(s, business, place, key_set, area):
        """Worked out from the master key each time, so no key of a place is ever written down."""
        from cryptography.hazmat.primitives import hashes
        from cryptography.hazmat.primitives.kdf.hkdf import HKDF
        return _b(HKDF(hashes.SHA256(), 32, salt=None, info=f"lynkmesh|{business}|{place}|{key_set}|{area}".encode()).derive(s._master))

    def _box(s, dev, d, key_set):
        # "call" is the key devices of the place know each other by when they call out (core/mesh.py called); it opens no record
        keys = {f"{a}|{n}": s._key(d["business"], d["place"], n, a) for a in (*d["areas"], "call") for n in range(d["since_set"], key_set + 1)}
        return _b(seal(json.dumps({"dev": dev, "keys": keys}).encode(), _u(d["box_pub"])))

    def _pass(s, dev, d, key_set):
        t = int(s.now())
        return s._say({"dev": dev, "business": d["business"], "place": d["place"], "key_set": key_set, "from": t, "until": t + M.REG["pass"]["days"] * 86400, "areas": d["areas"]})

    def add(s, business, place, dev, areas, box_pub, sign_pub, role):
        """The owner or a manager lets a device of the business take part, for the areas its work needs."""
        if role not in ROLES:
            raise PermissionError("the owner or a manager adds a device")
        areas = sorted(set(areas))
        if not areas or any(a not in M.REG["areas"] for a in areas):
            raise ValueError("areas")
        had = s.devs.get(dev)
        if had and had["business"] != business and had["on"]:
            raise PermissionError("this device belongs to another business")
        n = s.key_set(business, place)
        d = {"business": business, "place": place, "areas": areas, "box_pub": box_pub, "sign_pub": sign_pub, "since_set": n, "on": True}
        s.devs.put(dev, d)
        s.p.c.store.append(business, "server", "mesh.device_added", {"device": dev, "areas": areas})
        return s.renew(dev)

    def renew(s, dev):
        """A fresh pass for a device that still takes part; it asks by itself whenever it has internet."""
        d = s.devs.get(dev)
        if not d or not d["on"]:
            raise PermissionError("this device was taken out")
        n = s.key_set(d["business"], d["place"])
        return {"pass": s._pass(dev, d, n), "box": s._box(dev, d, n), "sign_pub": s.sign_pub, "seal_pub": s.seal_pub}

    def remove(s, business, dev, role):
        """Out at once: the others get new keys in one signed notice, which any of them may carry to the rest without internet."""
        if role not in ROLES:
            raise PermissionError("the owner or a manager takes a device out")
        d = s.devs.get(dev)
        if not d or d["business"] != business or not d["on"]:
            raise KeyError("no such device")
        d["on"] = False
        n = s._new_set(business, d["place"])
        s.p.c.store.append(business, "server", "mesh.device_removed", {"device": dev, "key_set": n})
        return s._notice(business, d["place"], n)

    def change(s, business, dev, areas, role):
        """What a device may see from now on. New keys go round in the same signed notice, so an area taken away is closed for everything
        written afterwards, also with no internet; what the device had already read cannot be called back."""
        if role not in ROLES:
            raise PermissionError("the owner or a manager decides what a device may see")
        d = s.devs.get(dev)
        if not d or d["business"] != business or not d["on"]:
            raise KeyError("no such device")
        areas = sorted(set(areas))
        if not areas or any(a not in M.REG["areas"] for a in areas):
            raise ValueError("areas")
        d["areas"] = areas
        s.devs.put(dev, d)
        n = s._new_set(business, d["place"])
        s.p.c.store.append(business, "server", "mesh.device_areas", {"device": dev, "areas": areas, "key_set": n})
        return s._notice(business, d["place"], n)

    def _new_set(s, business, place):
        n = s.key_set(business, place) + 1
        s.sites.put(f"{business}|{place}", {"key_set": n})
        return n

    def _notice(s, business, place, n):
        rest = {i: x for i, x in s.devs.items() if x["on"] and x["business"] == business and x["place"] == place}
        return s._say({"business": business, "place": place, "key_set": n, "made": int(s.now()), "boxes": {i: s._box(i, x, n) for i, x in rest.items()}, "passes": {i: s._pass(i, x, n) for i, x in rest.items()}})

    def take(s, pk):
        """One packet, brought by any device. Answers the cloud's signed word, the same for every copy. A copy that was changed on its way
        gets no signed word at all, so it can never spoil the good one that is still coming."""
        if not isinstance(pk, dict) or not isinstance(pk.get("id"), str) or not 0 < len(pk["id"]) <= 80 or pk.get("kind") not in ("batch", "sos", "alert"):
            return {"state": "refused"}
        had = s.done.get(pk["id"])
        try:
            inner = json.loads(unseal(_u(pk["body"]), s._open))
            dev, text = inner["dev"], inner["text"]
            d = s.devs.get(dev)
            good = d is not None and signed(d["sign_pub"], f"{dev}\n{text}", inner["sig"])
        except Exception:                                        # sealed for someone else, cut short or changed on the way
            good = False
        if not good:
            return {"state": "unreadable"}
        print_ = hashlib.sha256(f"{dev}\n{text}".encode()).hexdigest()
        if had:
            return {"state": "answered", "answer": had["answer"]} if had["print"] == print_ else {"state": "refused"}
        ok = bool(s.deliver(d["business"], dev, text))
        a = s._say({"id": pk["id"], "ok": ok, "at": int(s.now())})
        s.done.put(pk["id"], {"answer": a, "print": print_, "at": int(s.now())})
        return {"state": "answered", "answer": a}

    def tidy(s):
        """Answers are kept as long as a copy can still be on its way, then twice that."""
        old = int(s.now()) - 2 * M.REG["packet"]["live_s"]
        gone = [k for k, r in s.done.items() if r["at"] < old]
        for k in gone:
            s.done.pop(k)
        return len(gone)
