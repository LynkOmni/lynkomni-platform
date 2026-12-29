"""One inbox for what people write under the adverts (LynkAds; build section 12), on the inbox block of catalog/ad-formats.v1.json. A comment
is held only for what can be seen for certain, never for an opinion. The cloud reads every comment, so this runs only there; the page draws
the reasons it was given."""
import re

from core import chat
from core.ad_formats import R

B = R["inbox"]
WHY = ("card", "person", "link", "same", "word")
_LINK = re.compile(r"(?:https?://|www\.)?([a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,24})(?=[/:?#\s]|$|[.,!)](?:\s|$))", re.I)
_MAIL = re.compile(r"[^\s@]+@[^\s@]+\.[^\s@]{2,}")
_PHONE = re.compile(r"(?<![\w.,])\+?\d[\d\s().-]{7,17}\d(?![\w])")


def norm(text): return " ".join(re.findall(r"\w+", text.casefold()))


def reasons(text, own_hosts=(), own_words=(), earlier=()):
    """Why this comment waits for a person; [] shows as it is. own_hosts: the business's own websites. earlier: other comments of the last hours."""
    out, own = [], {h.casefold().removeprefix("www.") for h in own_hosts}
    if "card" in chat.mask(text)["found"]: out.append("card")
    rest = _MAIL.sub(" ", text)
    if rest != text or ("card" not in out and any(9 <= len(re.sub(r"\D", "", m.group())) <= 15 for m in _PHONE.finditer(rest))): out.append("person")
    if any((h := m.group(1).casefold().removeprefix("www.")) not in own and not any(h.endswith("." + o) for o in own) for m in _LINK.finditer(rest)): out.append("link")
    n = norm(text)
    if n and sum(norm(e) == n for e in earlier) + 1 >= B["same"]: out.append("same")
    if any(chat.has_word(text, w) for w in own_words if w.strip()): out.append("word")
    return out


def reply_wrong(text):
    """Why an answer cannot go: "words" (nothing written), "long" or "card" (a card number never leaves in an answer); "" when it can."""
    t = text.strip()
    return "words" if not t else "long" if len(t) > B["longest"] else "card" if "card" in chat.mask(t)["found"] else ""


def ordered(items):
    """What needs a person first: hidden ones nobody has looked at, then those without an answer, the longest waiting first; then the rest, newest first."""
    need = lambda m: 0 if m["why"] and not m["looked"] else 1 if not m["answered"] and not m["done"] and not m["hidden"] else 2  # noqa: E731
    return sorted(items, key=lambda m: (need(m), m["at"] if need(m) < 2 else -m["at"], m["id"]))
