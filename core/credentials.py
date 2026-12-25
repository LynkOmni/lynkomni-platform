"""Signed cards a person shows elsewhere (point 39; build section 11; catalog/sign-in-elsewhere.v1.json "cards"): the pure rules of the open standards
SD-JWT VC (selective disclosure), key binding and the status list. Each fact is locked on its own: whoever reads the card sees only the ones opened."""
import base64, hashlib, json, os, zlib

from core import elsewhere as E

KINDS = E.REG["cards"]["kinds"]
_h = lambda text: E.b64(hashlib.sha256(text.encode()).digest())


def make(key, kind, values, holder, now, where, salt=lambda: E.b64(os.urandom(16))):
    """A card for this holder's own key. `where` is its place in the status list. ValueError for a fact the kind does not have, or one left out."""
    k = KINDS[kind]
    if set(values) != set(k["facts"]) or not all(isinstance(v, (str, int)) and str(v).strip() for v in values.values()): raise ValueError("exactly the facts of this kind of card")
    if not E.thumb(holder): raise ValueError("the wallet's own key")
    opened = [E.b64(json.dumps([salt(), f, values[f]], ensure_ascii=False, separators=(",", ":")).encode()) for f in k["facts"]]
    body = {"iss": E.ISSUER, "vct": k["type"], "iat": int(now), "exp": int(now) + k["days"] * 86400, "_sd_alg": "sha-256", "_sd": sorted(_h(d) for d in opened), "cnf": {"jwk": {x: holder[x] for x in ("kty", "crv", "x", "y")}}, "status": {"status_list": where}}
    return "~".join([E.sign(key, body, "dc+sd-jwt"), *opened, ""])
def facts(card):
    """What the holder's own wallet can open: {fact: value}."""
    return {n: v for _, n, v in (json.loads(E.unb64(d)) for d in card.split("~")[1:] if d)}
def show(card, only, holder_key, asker, nonce, now):
    """The card with only the chosen facts opened, bound to who asks and to this one question by the wallet's key."""
    head, *rest = card.split("~"); keep = [d for d in rest if d and json.loads(E.unb64(d))[1] in only]
    if set(only) - set(facts(card)): raise ValueError("this card has no such fact")
    text = "~".join([head, *keep, ""]); return text + E._signed(holder_key, {"alg": "ES256", "typ": "kb+jwt"}, {"iat": int(now), "aud": asker, "nonce": nonce, "sd_hash": _h(text)})
def read(shown, keys, asker, nonce, now, taken_back=lambda where: False):
    """What a checker does: {"type", "facts"} when LynkOmni signed the card, nobody changed it, the wallet holds its key, this is the answer to this question, and it is neither over nor taken back. Else None."""
    try:
        *parts, bound = shown.split("~"); head, opened = parts[0], parts[1:]; c = E.read(head, keys)
        if json.loads(E.unb64(head.split(".")[0])).get("typ") != "dc+sd-jwt" or not c or c["iss"] != E.ISSUER or not c["iat"] <= now + E.LIM["proof_s"] or now >= c["exp"] or taken_back(c["status"]["status_list"]): return None
        b = E._checked(bound, c["cnf"]["jwk"])
        if json.loads(E.unb64(bound.split(".")[0])).get("typ") != "kb+jwt" or not b or b["aud"] != asker or b["nonce"] != nonce or abs(now - b["iat"]) > E.REG["cards"]["ask_s"] or b["sd_hash"] != _h("~".join([*parts, ""])): return None
        out = {}
        for d in opened:
            _, n, v = json.loads(E.unb64(d))
            if _h(d) not in c["_sd"] or n in out: return None
            out[n] = v
        return {"type": c["vct"], "facts": out}
    except (AttributeError, IndexError, KeyError, TypeError, ValueError): return None


def status_list(size, taken):
    """One bit for each card, packed as the standard says: a checker loads the whole list, so LynkOmni never learns which card is being looked at."""
    raw = bytearray((size + 7) // 8 or 1)
    for i in taken: raw[i // 8] |= 1 << (i % 8)
    return {"bits": 1, "lst": E.b64(zlib.compress(bytes(raw), 9))}
def is_taken(lst, i): raw = zlib.decompress(E.unb64(lst["lst"])); return i // 8 >= len(raw) or bool(raw[i // 8] >> (i % 8) & 1)
