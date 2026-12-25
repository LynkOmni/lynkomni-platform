"""LynkChat's CHAT rules that the cloud judges for itself (locked 25 December 2026; catalog/chat-world.v1.json, plan limits from
services/billing.py CHAT_LIMITS). The reference for ts/src/chatlook.ts ChatUse, chatdeal.ts Agreements, chattrust.ts scam, fairHour and
takeBack and chatreach.ts OfflineDesk; the shared cases are contract/vectors/chat-world.v1.json (python3 tools/chat_world_register.py).

Nothing here keeps anyone's words. Times are whole minutes since 1970 (UTC); money is whole minor units."""
import datetime
import json
import os
import re
import unicodedata
from zoneinfo import ZoneInfo

from core.usernames import skeleton

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "chat-world.v1.json"), encoding="utf-8") as _f:
    RULES = json.load(_f)
REACH, DEAL, TRUST, LOOK = RULES["reach"], RULES["deal"], RULES["trust"], RULES["look"]
PLANS = ("free", "plus", "pro", "max")
DAY = 1440
_EPOCH = datetime.datetime(1970, 1, 1, tzinfo=datetime.timezone.utc)


# ---- the month's conversations: counted, told, never refused ------------------------------------------------------------------------
def use_tell(used, limit, told=()):
    """What the owner is told when conversation number `used` has been taken: 'near', 'reached' or None, each once for a limit."""
    tell = None
    if used * 100 >= limit * LOOK["warn_at_pct"] and f"near:{limit}" not in told:
        tell = "near"
    if used >= limit and f"reached:{limit}" not in told:
        tell = "reached"
    return tell


# ---- clocks -------------------------------------------------------------------------------------------------------------------------
def _wall(at, zone):
    d = (_EPOCH + datetime.timedelta(minutes=at)).astimezone(ZoneInfo(zone))
    return int((d.replace(tzinfo=datetime.timezone.utc) - _EPOCH).total_seconds() // 60)


def local_minute(at, zone):
    """The minute of the day (0 to 1439) in a place."""
    return _wall(at, zone) % DAY


def day_end(day, zone):
    """The minute (UTC) a day ends in a place, on that place's own clock, clock changes included."""
    nxt = int((datetime.datetime.fromisoformat(day).replace(tzinfo=datetime.timezone.utc) - _EPOCH).total_seconds() // 60) + DAY
    at = nxt
    for _ in range(3):
        at = nxt - (_wall(at, zone) - at)
    return at


def fair_hour(at, zone):
    """The minute (UTC) an offer may reach someone: now, or the end of the quiet hours where they are."""
    frm, to = TRUST["quiet_from"], TRUST["quiet_to"]
    m = local_minute(at, zone)
    if to <= m < frm:
        return at
    t = at + (to - m if m < to else DAY - m + to)
    return t + to - local_minute(t, zone)


# ---- the scam shield ----------------------------------------------------------------------------------------------------------------
def _plain(s):
    return " " + re.sub(r"\s+", " ", re.sub("[’‘]", "'", unicodedata.normalize("NFKC", s).lower())) + " "


def _bare(name):
    return skeleton(re.sub(r"[\s._-]", "", name))


def scam(msg, facts):
    """Reasons and points for one message; a warning is never an accusation. msg: text, lang, from, name, senderDays. facts: confirmed
    (did the payment partner confirm?), shops (the real shops' names), knownHosts."""
    t, lists = _plain(msg["text"]), TRUST["scam"]["words"]
    langs = [x for x in dict.fromkeys([msg["lang"], msg["lang"].split("-")[0], "en"]) if x in lists]

    def says(k):
        return any(p in t for x in langs for p in lists[x][k])
    out = []
    if msg["from"] == "customer" and says("paid"):
        out.append("claims_paid")
        if facts.get("confirmed") is False:
            out.append("no_payment")
    if says("out"):
        out.append("pay_outside")
    if says("secret"):
        out.append("asks_secret")
    if says("rush"):
        out.append("rush")
    if msg.get("name") and any(s != msg["name"] and _bare(s) == _bare(msg["name"]) for s in facts.get("shops", ())):
        out.append("copied_name")
    if any(h != "lynkomni.com" and not h.endswith(".lynkomni.com") and h not in facts.get("knownHosts", ()) for h in re.findall(r"https?://([^\s/?#]+)", t)):
        out.append("link_outside")
    if msg["senderDays"] < 7:
        out.append("new_sender")
    points = sum(TRUST["scam"]["weights"][r] for r in out)
    return {"warn": points >= TRUST["scam"]["warn_at"], "reasons": out, "points": points}


# ---- what we agreed -----------------------------------------------------------------------------------------------------------------
def terms_ok(t):
    def whole(x):
        return isinstance(x, int) and not isinstance(x, bool)
    return bool(t["what"].strip()) and whole(t["price"]) and t["price"] >= 0 and whole(t["quantity"]) and t["quantity"] > 0 and bool(re.fullmatch(r"[A-Z]{3}", t["currency"]))


def propose(by, to, terms, day, zone, at):
    if by == to:
        return None, "sides"
    if not terms_ok(terms):
        return None, "terms"
    end = day_end(day, zone)
    if end <= at:
        return None, "ended"
    return {"sides": [by, to], "by": [by], "yes": [by], "ends": end, "state": "open", "agreed_at": None}, ""


def _live(a, who, at):
    if a["state"] == "open" and at >= a["ends"]:
        a["state"] = "ended"
    return who in a["sides"]


def counter(a, by, terms, at):
    """The other side answers with its own terms; every earlier yes is gone. a['by'] holds who wrote each version."""
    if not _live(a, by, at): return "missing"
    if a["state"] != "open": return a["state"]
    if a["by"][-1] == by: return "your_turn_done"
    if len(a["by"]) >= DEAL["counter_rounds"]: return "rounds"
    if not terms_ok(terms): return "terms"
    a["by"].append(by); a["yes"] = [by]
    return ""


def say_yes(a, who, version, at):
    """version is the one on the person's screen: a yes to older words is never a yes to newer ones."""
    if not _live(a, who, at): return "missing"
    if a["state"] != "open": return "" if a["state"] == "agreed" else a["state"]
    if version != len(a["by"]): return "changed"
    if who not in a["yes"]: a["yes"].append(who)
    if all(x in a["yes"] for x in a["sides"]): a["state"], a["agreed_at"] = "agreed", at
    return ""


def refuse(a, who, at):
    if not _live(a, who, at): return "missing"
    if a["state"] != "open": return a["state"]
    a["state"] = "refused"
    return ""


# ---- answers written without internet ------------------------------------------------------------------------------------------------
def offline_answer(messages, seen):
    """May an answer written offline go now? messages: the conversation in order, {ref, customer, answered}; seen: the ref of the last
    message its writer had read. Returns (why it is held or '', the customer messages it answers)."""
    refs = [m["ref"] for m in messages]
    upto = refs.index(seen) if seen in refs else -1
    read = [m for m in messages[:upto + 1] if m["customer"]]
    if read and all(m["answered"] for m in read):
        return "answered_meanwhile", []
    return "", [m["ref"] for m in (messages if upto < 0 else read) if m["customer"] and not m["answered"]]


# ---- senders ------------------------------------------------------------------------------------------------------------------------
def linked(marks, who):
    """Accounts that share an owner, a device or a payout place, through any number of steps, count as one sender. marks: {id: [mark]}."""
    out = {who}
    while True:
        seen = {m for x in out for m in marks.get(x, ())}
        more = {x for x, ms in marks.items() if x not in out and seen & set(ms)}
        if not more:
            return sorted(out)
        out |= more


def daily(since, at):
    """How many new people a sender may write to on a day (None: no limit)."""
    n = 0
    for x in TRUST["sender_levels"]:
        if (at - since) // DAY >= x["after_days"]:
            n = x["new_people_a_day"]
    return n


def hold_after_report(bad, sent):
    return bad >= TRUST["bad_min"] and bad * 10000 > sent * TRUST["bad_share_bp"]


def take_back(by, kind, sent_at, who, at, removed=False):
    if by != who: return "not_yours"
    if kind in TRUST["never_taken_back"]: return "stays"
    return "too_late" if not removed and at - sent_at > TRUST["take_back_minutes"] else ""
