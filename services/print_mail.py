"""Printing by email in the cloud (blueprint 95; the rules are catalog/driver-fleet.v1.json mail, ts/src/printmore.ts is the page's twin): who may send,
guests whose permission ends by itself, and papers kept sealed only until the business's device takes them or their time ends. No event and
no log says who sent what; an unknown sender is refused and only counted."""
import json, os, uuid

from core.files import sniff
from core.secrethash import lookup_digest
from core.secretbox import seal, unseal

_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(_ROOT, "catalog", "driver-fleet.v1.json"), encoding="utf-8") as _f: REG = json.load(_f)
with open(os.path.join(_ROOT, "catalog", "contacts.v1.json"), encoding="utf-8") as _f: ADDRESS = next(p["address"] for p in json.load(_f)["patterns"] if p["id"] == "email_in_print")
MAIL, DAY = REG["mail"], 86400
_key = lambda email: lookup_digest((email or "").strip().lower())


class PrintMail:
    def __init__(s): s.on, s.people, s.guests, s.papers, s.refused = set(), {}, {}, {}, {}
    def address(s, username): return ADDRESS.replace("{username}", username)
    def switch(s, m, on, role):
        if role not in REG["may_change"]: raise PermissionError("the owner or a manager switches this")
        if on: s.on.add(m)
        else: s.on.discard(m); s.guests.pop(m, None); s.papers.pop(m, None)
    def person(s, m, who, email):
        """An address this person has confirmed in their account."""
        s.people.setdefault(m, {})[_key(email)] = who
    def invite(s, m, host, email, days, now):
        if m not in s.on: raise ValueError("printing by email is off")
        if days not in MAIL["guest_days"]: raise ValueError("choose one of the listed times")
        l = {k: g for k, g in s.guests.get(m, {}).items() if g[1] > now}; k = _key(email)
        if k in l: raise ValueError("this guest is invited already")
        if sum(g[0] == host for g in l.values()) >= MAIL["guests_max"]: raise ValueError(f"at most {MAIL['guests_max']} guests")
        l[k] = (host, now + days * DAY); s.guests[m] = l
    def arrived(s, m, sender, files, now):
        """How many papers wait and how many files were refused. The sender is told nothing, so nobody learns which addresses may print."""
        k = _key(sender); who = s.people.get(m, {}).get(k); g = s.guests.get(m, {}).get(k); by = who or (g[0] if g and g[1] > now else None); files = list(files)
        if m not in s.on or not by or len(files) > MAIL["files_max"]: s.refused[m] = s.refused.get(m, 0) + 1; return {"waiting": 0, "refused": len(files)}
        good = [d for d in files if sniff(d) in REG["file"]["kinds"] and len(d) <= REG["file"]["bytes_max"]]
        for d in good: s.papers.setdefault(m, []).append({"id": uuid.uuid4().hex, "by": by, "guest": not who, "sealed": seal(d.hex()), "at": now})
        return {"waiting": len(good), "refused": len(files) - len(good)}
    def take(s, m, now):
        """The business's own device takes what came: each paper once, and it is gone here."""
        s.tidy(now); l = s.papers.pop(m, []); return [{"id": p["id"], "by": p["by"], "guest": p["guest"], "data": bytes.fromhex(unseal(p["sealed"]))} for p in l]
    def tidy(s, now):
        for m in list(s.papers): s.papers[m] = [p for p in s.papers[m] if p["at"] + REG["hold_hours"] * 3600 > now]
        for m in list(s.guests): s.guests[m] = {k: g for k, g in s.guests[m].items() if g[1] > now}
