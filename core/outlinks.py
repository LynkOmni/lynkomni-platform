"""Outside links (EXTERNAL LINKS, owner 2026-12-08): which addresses leave LynkOmni and how one is shown before the person goes.

The reference for ts/src/outlink.ts; contract/vectors/outlinks.v1.json (tools/outlink_vectors.py) proves the two agree. An address
is inside LynkOmni only when its host is one of the hosts of catalog/addresses.v1.json; every other http or https address is
outside. Nothing here opens anything: it only says what the notice must show."""
import json
import os
from urllib.parse import urlsplit

from core.usernames import skeleton

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "addresses.v1.json"), encoding="utf-8") as _f:
    _A = json.load(_f)
INSIDE = frozenset(h["host"] for h in _A["hosts"])
RULE = _A["outside_links"]
_BRAND = skeleton(RULE["brand_skeleton"])


def shown_host(host):
    """The host the way people read it: each xn-- label decoded (Punycode, RFC 3492); a label that does not decode stays as it is."""
    out = []
    for label in host.split("."):
        if label.startswith("xn--"):
            try:
                label = label[4:].encode("ascii").decode("punycode")
            except (UnicodeError, ValueError):
                pass
        out.append(label)
    return ".".join(out)


def classify(url):
    """{"ok", "inside", "host", "shown", "look_alike"} for an address. ok is False for anything that is not a web address with a host
    (javascript:, data:, mailto: and the rest never go through the notice). A relative address is inside."""
    url = (url or "").strip()
    try:
        parts = urlsplit(url)
    except ValueError:
        return {"ok": False, "inside": False, "host": "", "shown": "", "look_alike": False}
    if not parts.scheme and not parts.netloc:
        return {"ok": True, "inside": True, "host": "", "shown": "", "look_alike": False}
    if parts.scheme.lower() not in RULE["schemes"] or not parts.hostname:
        return {"ok": False, "inside": False, "host": "", "shown": "", "look_alike": False}
    host = ".".join(lab if lab.isascii() else "xn--" + lab.encode("punycode").decode("ascii") for lab in parts.hostname.lower().rstrip(".").split("."))
    if host in INSIDE:
        return {"ok": True, "inside": True, "host": host, "shown": host, "look_alike": False}
    shown = shown_host(host)
    look = _BRAND in skeleton(shown.replace(".", "").replace("-", "")) or "@" in parts.netloc
    return {"ok": True, "inside": False, "host": host, "shown": shown, "look_alike": look}
