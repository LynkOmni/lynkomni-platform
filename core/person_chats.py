"""A person's side of LynkChat (CHAT UPDATE, blueprint 74; section 7 row 74.9): the one inbox, the controls over a business (mute,
stop, block, report), the first-contact notice, the verified mark and the look-alike warning. The rules live only in
catalog/person-chats.v1.json; the conversation rules stay in catalog/chat.v1.json. The TypeScript port is ts/src/personchats.ts and
contract/vectors/person-chats.v1.json proves both agree (`python3 tools/person_chats_vectors.py`)."""
import json
import os

from core.usernames import skeleton

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "person-chats.v1.json"), encoding="utf-8") as f:
    RULES = json.load(f)


def inbox(rows, blocked=()):
    """{list, blocked}: ids in order. A row is {id, business, support, at}: LynkSupport first, then newest first; blocked apart."""
    live = [r for r in rows if r.get("support") or r["business"] not in blocked]
    gone = [r for r in rows if not r.get("support") and r["business"] in blocked]
    key = lambda r: (0 if r.get("support") else 1, -(r.get("at") or 0), r["id"])
    return {"list": [r["id"] for r in sorted(live, key=key)], "blocked": [r["id"] for r in sorted(gone, key=key)]}


def may(control, support=False):
    """Whether this control is offered for this conversation."""
    c = RULES["controls"].get(control)
    return bool(c) and (c["support"] or not support)


def delivers(kind, stopped=False, blocked=False):
    """Whether a message of this kind from a business reaches the person."""
    if kind not in RULES["kinds"]:
        return False
    held = set(RULES["controls"]["block"]["holds"] if blocked else []) | set(RULES["controls"]["stop"]["holds"] if stopped else [])
    return kind not in held


def desk(reason):
    """The desk a report goes to, or None for a reason that is not on the list."""
    return RULES["report_reasons"].get(reason)


def first_contact(started_by, my_messages, my_orders):
    return started_by == "business" and my_messages == 0 and my_orders == 0


def _fold(text):
    return skeleton("".join(ch for ch in (text or "").lower() if ch.isalnum()))


def look_alike(business, verified):
    """The verified business this one could be taken for, or None. business and each of verified: {username, name}."""
    if business.get("verified"):
        return None
    mine = {_fold(business.get("name")), _fold(business.get("username"))} - {""}
    for v in verified:
        if v["username"] == business.get("username"):
            continue
        if mine & ({_fold(v.get("name")), _fold(v.get("username"))} - {""}):
            return v["username"]
    return None
