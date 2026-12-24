"""Is it real? (CHECK UPDATE, build section 5; master blueprint section 117): what the free page lynkomni.com/verify says of a
pasted link, email address, message or LynkOmni code. The reference; the page runs the port ts/src/verify.ts on the visitor's own
device, and contract/vectors/verify.v1.json keeps both the same (python3 tools/verify_vectors.py after a change).

It only finds what is in the text and names its own outcome word; what the word means is asked of the one check engine
(core/checks.py, kind message.origin). A web address is judged by core/outlinks.py, an email address by the contacts map, a code
by the check digit of core/ids.py. A code that is written correctly is only "waiting": that proves nothing about the record, so it
is never called real. Nothing pasted is kept or sent."""
import json, os, re

from core import checks as CK, ids, outlinks
from core.usernames import skeleton

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KIND = "message.origin"
MAX_TEXT, MAX_FOUND = 4000, 10
ORDER = ("not_passed", "please_check", "waiting", "passed")          # the worst comes first
with open(os.path.join(ROOT, "catalog", "contacts.v1.json"), encoding="utf-8") as _f:
    _C = json.load(_f)
OURS = tuple(sorted({e["address"].lower() for e in _C["senders"] + _C["inbound"]}))
REPLY = tuple(sorted(p["address"].lower() for p in _C["patterns"] if p["id"] == "reply"))
_BRAND = skeleton(outlinks.RULE["brand_skeleton"])
_EDGE = "\"'“”‘’«»‹›()[]{}<>,;!?*_`|"
_SPLIT = re.compile(r"[ \t\r\n\f\v\u00a0\u2028\u2029\u3000\"“”«»<>()\[\]{}、。，；！？।؟،؛]+")
_BAD = re.compile(r"^(javascript|data|vbscript|file|blob):", re.I)
_WEB = re.compile(r"^[a-z][a-z0-9+.-]*://", re.I)
_MAIL = re.compile(r"^[^@/\\:]+@[^@/\\:.]+(\.[^@/\\:.]+)+$")
_BARE = re.compile(r"^([^.\s/:?#@]+\.)+[^.\s/:?#@0-9]{2,}(:[0-9]+)?([/?#].*)?$")
_CODE = re.compile(r"^LO[A-Z]{2,4}-?[0-9][0-9-]*$")


def _email(a):
    a = a.lower()
    if a in OURS or any(re.fullmatch(re.escape(p).replace(re.escape("{token}"), "[a-z0-9_-]+"), a) for p in REPLY): return "email_ours"
    c = outlinks.classify("https://" + a.rsplit("@", 1)[1])
    local = skeleton(re.sub(r"[.+_-]", "", a.rsplit("@", 1)[0]))
    return "email_look_alike" if c["look_alike"] or (not c["inside"] and _BRAND in local) else "email_outside"


def _link(u):
    c = outlinks.classify(u)
    return "link_unsafe" if not c["ok"] else "link_ours" if c["inside"] else "link_look_alike" if c["look_alike"] else "link_outside"


def _code(c):
    m = re.fullmatch(r"LO([A-Z]{2,4})-?([0-9]{4})-?([0-9]{4})-?([0-9]{4})", c)
    return "code_written_right" if m and m.group(1) in ids.TYPES and ids.luhn_ok("".join(m.group(2, 3, 4))) else "code_mistyped"


def find(text):
    """Every link, email address and LynkOmni code in the text, each once, the worst first: [{"what", "native", "result"}].
    An empty list: there is nothing in the text this page can check."""
    out, seen = [], set()
    for token in _SPLIT.split((text or "")[:MAX_TEXT]):
        token = token.strip(_EDGE).rstrip(".:,")
        if token.lower().startswith("mailto:"): token = token[7:].split("?")[0]
        if not token: continue
        if _BAD.match(token) or _WEB.match(token): native = _link(token)
        elif _MAIL.match(token): native = _email(token)
        elif _CODE.match(token.upper()): token = token.upper(); native = _code(token)
        elif _BARE.match(token): native = _link("https://" + token)
        else: continue
        if token.lower() in seen: continue
        seen.add(token.lower()); out.append({"what": token, "native": native, "result": CK.result(KIND, native)})
    return sorted(out, key=lambda f: ORDER.index(f["result"]))[:MAX_FOUND]
