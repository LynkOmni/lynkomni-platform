"""The everyday steps of a chat: correcting or taking back a message, lists, their order and labels (catalog/service.v1.json
contact_centre.desk). The TypeScript side is ts/src/chatdesk.ts; the shared cases are in contract/vectors/inbox.v1.json. Times are whole minutes."""
import json, os
from core.chat import CHAT
with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "service.v1.json"), encoding="utf-8") as f: RULE = json.load(f)["contact_centre"]["desk"]
RULE["fix_minutes"] = CHAT["edit"]["window_minutes"]
RANK = {"low": 0, "normal": 1, "high": 2, "urgent": 3}

def _own(m, now):
    return "not_yours" if not m["mine"] else "gone" if m["removed"] else "stays" if not m["words"] else "too_late" if now - m["at"] > RULE["fix_minutes"] else ""

def fix_why(m, text, now):
    """May this person correct this message? Only their own words, for a short time, and never once the other side has answered them."""
    return _own(m, now) or ("answered" if m["answered"] else "empty" if not text.strip() else "")

def back_why(m, now):
    return _own(m, now)

def in_list(name, c, who):
    """c: assignee, open, ours (the customer waits for the team), late."""
    if name == "mine": return c["assignee"] == who
    if name == "nobody": return c["assignee"] is None and c["open"]
    if name == "ours": return c["open"] and c["ours"]
    return c["open"] and c["late"] if name == "late" else True

def order(cs, how):
    """Each c: id, seq, last, due (None when nothing is due), priority. The same order every time."""
    key = {"due": lambda c: (c["due"] is None, c["due"] or 0, c["seq"]), "new": lambda c: (-c["last"], c["seq"]), "old": lambda c: (c["last"], c["seq"]),
           "urgent": lambda c: (-RANK[c["priority"]], c["due"] is None, c["due"] or 0, c["seq"])}[how]
    return [c["id"] for c in sorted(cs, key=key)]

def join_why(a, b):
    """May the chat b go into the chat a? Only two chats of the same customer, while the first is still open."""
    return "same" if a["id"] == b["id"] else "customer" if not a["customer"] or a["customer"] != b["customer"] else "joined" if b.get("joined") or b["state"] == "closed" else ""

HIDDEN = "\u2022\u2022\u2022"
def hide(text, part, reason):
    """(the text without the part, why not). Every place it stands is hidden; the part itself is kept nowhere."""
    p = part.strip()
    return (text, "reason") if reason not in RULE["hide_reasons"] else (text, "part") if not p or p in HIDDEN or p not in text else (text.replace(p, HIDDEN), "")

def label(text): return " ".join(text.split())
def label_why(text, has):
    t = label(text)
    return "label" if not 1 <= len(t) <= RULE["label_chars"] or (len(has) >= RULE["labels_max"] and t.casefold() not in [x.casefold() for x in has]) else ""
