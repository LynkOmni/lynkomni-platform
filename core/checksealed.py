"""LynkCheck's sealed bids and fair draws (CHECK UPDATE, blueprint 117.18 points 36 and 37; catalog/checks.v1.json sealed and draws): the parts
anyone can work out again. The locking itself is services/sealing.py (X25519 and ChaCha20-Poly1305); nothing here is home-made cryptography."""
import hashlib
import hmac
import json


def digest(*parts):
    """A digest of several parts that cannot be confused with other parts of the same letters."""
    return hashlib.sha256(json.dumps([p if isinstance(p, str) else p.hex() for p in parts], ensure_ascii=False, separators=(",", ":")).encode()).hexdigest()


def split(secret, n, rnd):
    """The secret in n parts; all n are needed, and any n - 1 say nothing about it."""
    parts = [rnd(len(secret)) for _ in range(n - 1)]; last = bytes(secret)
    for p in parts: last = bytes(a ^ b for a, b in zip(last, p))
    return parts + [last]


def join(parts):
    out = bytes(len(parts[0]))
    for p in parts: out = bytes(a ^ b for a, b in zip(out, p))
    return out


def chain(rows):
    """The list of arrivals as a chain: taking one away, adding one or changing the order changes the last link."""
    last = "0" * 64
    for r in rows: last = digest(last, r["bid"], r["box"], str(r["at"]))
    return last


def opening_problems(show, receipts=()):
    """What is wrong with a published opening, worked out by anyone from what is shown: the public key, the key, the boxes, the bids and the
    chain. `receipts`: the signed receipts a bidder holds."""
    from services import sealing
    from cryptography.hazmat.primitives.asymmetric.x25519 import X25519PrivateKey
    key, out = bytes.fromhex(show["key"]), []
    if X25519PrivateKey.from_private_bytes(key).public_key().public_bytes_raw().hex() != show["public"]: out.append("key")
    if chain(show["rows"]) != show["chain"]: out.append("chain")
    if any(r["at"] >= show["closes"] for r in show["rows"]): out.append("late")
    for r in show["rows"]:
        if hashlib.sha256(bytes.fromhex(show["boxes"][r["bid"]])).hexdigest() != r["box"]: out.append(f"box:{r['bid']}"); continue
        try: words = sealing.unseal(bytes.fromhex(show["boxes"][r["bid"]]), key).decode()
        except Exception: words = None                                                      # locked for another key: shown as unreadable, never guessed
        if words != show["bids"][r["bid"]]: out.append(f"bid:{r['bid']}")
    held = {r["bid"]: r for r in show["rows"]}
    out += [f"receipt:{r['bid']}" for r in receipts if held.get(r["bid"]) != {k: r[k] for k in ("bid", "box", "at")}]
    return out


def order(secret, entries, witnesses):
    """The draw's order: each entry's place comes from the secret, every entry and every witness's words together."""
    seed = bytes.fromhex(digest(secret, digest(*sorted(entries)), *witnesses)); return sorted(entries, key=lambda e: (hmac.new(seed, e.encode(), "sha256").digest(), e))
