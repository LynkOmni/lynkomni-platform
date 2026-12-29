"""Proof that a video is what the camera saw (LynkCCTV, CCTV UPDATE, master blueprint section 89; improvement 20). The camera's own signature
(core/signed_media.py) is checked over the recorded files of an export, beside LynkCCTV's own seal, and the copy that leaves carries content
credentials (the open C2PA standard), so any player that reads them shows who made the copy, what was changed in it and whether anybody
touched it since. The library that writes them (c2pa-python, MIT or Apache 2.0) is optional: without it, or without the business's own
certificate, a copy leaves with LynkCCTV's seal only and is never said to carry credentials. The signing key stays with its keeper: only a
function that signs is handed in."""
import json
import os

from core import checks as CK, signed_media as S

TITLE = "LynkCCTV"
SEEN = "com.lynkomni.cctv"
STATES = {"Trusted": ("right", True), "Valid": ("right", False), "Invalid": ("changed", False)}


def camera_signed(files, trusted=None):
    """What the camera's own signature says about recorded files that follow each other."""
    c = None
    for name in files:
        with open(name, "rb") as f:
            codec, nals = S.pieces(f.read())
        c = c or S.Check(codec, trusted)
        if codec != c.codec:
            raise S.BadFile("two kinds of video in one line")
        for n in nals:
            c.feed(n)
    return c.done() if c else {"state": "not_signed", "known": None, "camera": None, "certificates": [], "parts": [], "unsigned_end": 0}


def ready():
    try:
        import c2pa
        return bool(c2pa.Builder)
    except ImportError:
        return False


def with_credentials(source, dest, facts, certificates, sign, blurred, original=None):
    """Writes `dest`: the copy with its credentials. facts: {"pack", "seal", "missing": seconds, "camera_signature"}, never a name or a place.
    sign(data) gives an ES256 signature (64 bytes) made with the business's own key. False when it cannot be done here."""
    if not ready():
        return False
    import c2pa
    did = [{"action": "c2pa.opened" if original else "c2pa.created", **({"parameters": {"ingredientIds": ["original"]}} if original else {"digitalSourceType": "http://cv.iptc.org/newscodes/digitalsourcetype/digitalCapture"})}]
    if blurred:
        did.append({"action": "c2pa.edited", "parameters": {"description": "Bystanders blurred"}})
    made = {"claim_generator_info": [{"name": TITLE}], "title": os.path.basename(dest), "format": "video/mp4",
            "assertions": [{"label": "c2pa.actions.v2", "data": {"actions": did}}, {"label": SEEN, "data": {k: facts[k] for k in ("pack", "seal", "missing", "camera_signature")}}]}
    signer = c2pa.Signer.from_callback(sign, c2pa.C2paSigningAlg.ES256, certificates.decode())
    part = dest + ".part"
    try:
        with c2pa.Builder(json.dumps(made)) as b, open(source, "rb") as src, open(part, "w+b") as out:
            if original:
                with open(original, "rb") as o:
                    b.add_ingredient_from_stream(json.dumps({"title": "original", "label": "original", "relationship": "parentOf"}), "video/mp4", o)
            b.sign(signer, "video/mp4", src, out)
        os.replace(part, dest)
        return True
    finally:
        signer.close()
        if os.path.exists(part):
            os.remove(part)


def credentials(file, roots=None):
    """{"state": "right" | "changed" | "none", "known": is its signer trusted, "facts", "actions"} for any copy, ours or not."""
    import c2pa
    ctx = c2pa.Context.from_dict({"trust": {"trust_anchors": roots.decode()}, "verify": {"verify_trust": True}}) if roots else None
    try:
        with open(file, "rb") as f, c2pa.Reader("video/mp4", f, context=ctx) as r:
            state, known = STATES.get(r.get_validation_state(), ("changed", False))
            m = r.get_active_manifest() or {}
    except c2pa.C2paError as e:
        if "ManifestNotFound" in f"{type(e).__name__} {e}" or "JumbfNotFound" in str(e):
            return {"state": "none", "known": False, "facts": None, "actions": []}
        return {"state": "changed", "known": False, "facts": None, "actions": []}
    had = {a["label"]: a["data"] for a in m.get("assertions", [])}
    acts = next((v for k, v in had.items() if k.startswith("c2pa.actions")), {})
    return {"state": state, "known": known, "facts": had.get(SEEN), "actions": [a["action"] for a in acts.get("actions", [])]}


def check(file, roots=None):
    """The same, as LynkCheck reads it (catalog/checks.v1.json cctv.video), with where and when the seal says it was made. A piece that was
    never sealed, or whose signer nobody knows, is for a person to look at; it is not called false."""
    r = credentials(file, roots); native = r["state"] if r["state"] != "right" or r["known"] else "unknown_signer"
    return {**CK.outcome("cctv.video", native), "facts": r["facts"] if r["state"] == "right" else None}
