"""Messages between a guest and the business about one booking (section 8; blueprint 64 and 74; link booking-chat).

- One conversation for each booking, only between the person who has it and the business's desks. Nobody else reads it, and staff never talk to each other here.
- Card numbers and codes are masked again here, whatever the phone did. The words lie in the vault only; no event and no notification carries them.
- Everybody of the business answers in the business's name: the guest never sees which person it was. A draft by LynkAssist is only ever sent by a person.
- A message sent twice after a bad connection is one message. Writing ends 30 days after the visit, and 90 days after it the words are gone."""
import functools
import json
import os
import re

from core import chat as CH
from core.bookings import DAY, no
from services.improvements import Table

OPEN, KEPT, MOST, WORDS, HOURLY = 30 * DAY, 90 * DAY, 200, 1000, 30
WEB = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "web", "chat")


@functools.lru_cache(maxsize=None)
def code_words(lang):
    """The words that show that a number beside them is a code: in English and in the writer's own language."""
    out = []
    for f in (os.path.join(WEB, "strings.en.json"), os.path.join(WEB, "i18n", f"{lang}.json")):
        if re.fullmatch(r"[A-Za-z-]{2,12}", str(lang)) and os.path.exists(f):
            with open(f, encoding="utf-8") as h: d = json.load(h)
            out += [w.strip() for w in re.split("[,،、]", next((v["ch_code_words"] for v in (d, *d.values()) if isinstance(v, dict) and "ch_code_words" in v), "")) if w.strip()]
    return tuple(out)


class BookingTalk:
    def __init__(s, platform): s.p, s.rows = platform, Table(platform.c.store.db, "bt_talks")
    def _of(s, m, pub): return s.rows.get(f"{m}|{pub}") or {"l": [], "until": 0, "guest": 0, "desk": 0}
    def open(s, b, t): return b["state"] not in ("held", "released") and t < b["to"] + OPEN

    def write(s, m, b, side, words, key, t, lang="en"):
        """`side`: guest or desk. `b`: the booking, already known to be this person's own, or this business's."""
        w, key, pub = str(words).strip()[:WORDS], str(key)[:60], b["told"]["id"]
        if not w or not key: return no("name")
        x = s._of(m, pub)
        if any(y["key"] == key and y["side"] == side for y in x["l"]): return {"ok": True}
        if not s.open(b, t): return no("state")
        if sum(1 for y in x["l"] if y["side"] == side and t - y["t"] < 3600) >= HOURLY: return no("too_many")
        l = [*x["l"], {"key": key, "side": side, "t": t, "words": s.p.vault.put(f"booking|{m}", "booking_talk", CH.mask(w, code_words(lang))["text"])}]
        for y in l[:-MOST]: s.p.vault.delete(y["words"])
        s.rows.put(f"{m}|{pub}", {**x, "l": l[-MOST:], "until": b["to"] + KEPT, side: t})
        if side == "desk" and not b["customer"].startswith("pii_") and "#" not in b["customer"]: s.p.notifier.notify("booking_message", b["customer"], f"talk:{pub}:{key}", t, business=m, record=pub)
        return {"ok": True}
    def read(s, m, pub, side, t):
        """This side has seen everything until now; only its own count of new messages hears of it."""
        x = s._of(m, pub)
        if x["l"]: s.rows.put(f"{m}|{pub}", {**x, side: max(x[side], t)})
        return {"ok": True}
    def shown(s, m, pub, side):
        """The messages as this side reads them, and how many are new to it."""
        x = s._of(m, pub); return {"list": [{"key": y["key"], "from": y["side"], "t": y["t"], "words": s.p.vault.get(y["words"]) or ""} for y in x["l"]], "new": sum(1 for y in x["l"] if y["side"] != side and y["t"] > x[side])}
    def tick(s, now):
        for k, x in list(s.rows.items()):
            if x["l"] and now >= x["until"]:
                for y in x["l"]: s.p.vault.delete(y["words"])
                s.rows.pop(k, None)
