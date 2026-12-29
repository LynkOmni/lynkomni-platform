"""An answer that goes out later, a chat put aside and a task made from a message (catalog/chat-world.v1.json team.later). The TypeScript side is
ts/src/chatlater.ts; the shared cases are in contract/vectors/chat-world.v1.json. Times are whole minutes since 1970.

A fact is what is true of a chat now: open, customer (how many messages the customer wrote), answers (how many public answers people gave),
assignee, works (does this person work here and may they answer), due (when a promised answer is due, or None)."""
import re
from core import chat_world as W
RULE = W.RULES["team"]["later"]
DAY = 1440

def _time_why(when, now):
    return "past" if when <= now else "far" if when - now > RULE["days_max"] * DAY else ""

def by_day(at, offset):
    """The same minute, or the end of the quiet hours when it falls in them. offset is the clock the chat is kept on."""
    frm, to = W.TRUST["quiet_from"], W.TRUST["quiet_to"]; m = (at + offset) % DAY
    return at if to <= m < frm else at + (to - m if m < to else DAY - m + to)

def plan_why(text, due, now, waiting, by, fact):
    if not fact["works"]: return "role"
    if not fact["open"]: return "closed"
    if not text.strip(): return "empty"
    if re.search(r"\{\w+\}", text): return "placeholder"
    if fact["assignee"] not in (None, by): return "assigned_to_other"
    return "one" if waiting else _time_why(due, now)

def outcome(item, fact, now):
    """send, wait, or why it stops. It stops as soon as the reason is there, not when its time comes, so the writer sees it early."""
    if not fact["open"]: return "closed"
    if not fact["works"]: return "left"
    if fact["customer"] != item["customer"]: return "customer"
    if fact["answers"] != item["answers"]: return "answered"
    if fact["assignee"] not in (None, item["by"]): return "other"
    return "send" if now >= item["due"] else "wait"

def aside_why(until, now, fact):
    return "role" if not fact["works"] else "closed" if not fact["open"] else _time_why(until, now)

def back_at(until, fact):
    return until if fact["due"] is None else min(until, fact["due"] - RULE["back_before"])

def is_back(z, fact, now):
    return not fact["open"] or fact["customer"] != z["customer"] or now >= back_at(z["until"], fact)

def task_why(text, works, day, today):
    return "empty" if not text.strip() else "long" if len(text.strip()) > RULE["task_max"] else "person" if not works else "past" if day < today else ""
