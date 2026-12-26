"""The desk for legal requests, and a legal name seen with the person's own yes (catalog/legal-desk.v1.json; build section 12, table
103.9). ts/src/legaldesk.ts is the same; both are held to contract/vectors/legal-desk.v1.json (`python3 tools/legal_desk_vectors.py`).
Whole minutes since 1970."""
import json, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
R = json.load(open(os.path.join(ROOT, "catalog", "legal-desk.v1.json"), encoding="utf-8"))


def may(role, what):
    return role in R["roles"].get(what, [])


class Requests:
    def __init__(self):
        self.all = {}

    def open(self, role, who, rid, body, country, paper, basis, about, fields, at):
        """A written request: who asks, their paper in LynkFiles, the legal basis they name, the account and exactly what is asked."""
        if not may(role, "work"): return "role"
        if rid in self.all: return "request"
        if not body.strip() or not country: return "body"
        if not paper.strip(): return "paper"
        if basis not in R["bases"]: return "basis"
        if not about.strip(): return "about"
        if set(fields) & set(R["never"]): return "never"
        if not fields or set(fields) - set(R["fields"]): return "fields"
        self.all[rid] = {"id": rid, "body": body.strip(), "country": country, "paper": paper.strip(), "basis": basis, "about": about.strip(), "asked": [f for f in R["fields"] if f in fields], "at": at,
                         "due": at + R["bases"][basis]["hours"] * 60, "state": "new", "confirmed": "", "answer": "", "given": [], "reason": "", "words": "", "quiet": 0, "by": "", "yes": "", "closed": 0, "told": 0, "looks": []}
        return ""

    def confirm(self, role, rid, how):
        """The authority was reached through its own official contact, never the one in the letter."""
        x = self.all.get(rid)
        if not may(role, "work"): return "role"
        if not x or x["state"] != "new": return "request"
        if how not in R["confirmed_by"]: return "how"
        x["confirmed"], x["state"] = how, "confirmed"
        return ""

    def propose(self, role, who, rid, given, reason, words, quiet_days):
        """What would be given; nothing means refuse, with a reason. Only a confirmed authority is ever given anything."""
        x = self.all.get(rid)
        if not may(role, "work"): return "role"
        if not x or x["state"] not in ("new", "confirmed"): return "request"
        if given:
            if x["state"] == "new": return "confirm"
            if set(given) - set(x["asked"]): return "fields"
        else:
            if reason not in R["refuse"]: return "reason"
            if x["state"] == "new" and reason != "not_real": return "confirm"
        if not words.strip(): return "words"
        if isinstance(quiet_days, bool) or not 0 <= quiet_days <= R["quiet_max_days"]: return "days"
        x.update(state="proposed", given=[f for f in x["asked"] if f in given], reason="" if given else reason, words=words.strip(), quiet=quiet_days, by=who,
                 answer="refused" if not given else "all" if set(given) == set(x["asked"]) else "part")
        return ""

    def back(self, role, who, rid):
        """The second person wants it done again."""
        x = self.all.get(rid)
        if not may(role, "work"): return "role"
        if not x or x["state"] != "proposed": return "request"
        x.update(state="confirmed" if x["confirmed"] else "new", answer="", given=[], reason="", words="", quiet=0, by="")
        return ""

    def approve(self, role, who, rid, at):
        x = self.all.get(rid)
        if not may(role, "work"): return "role"
        if not x or x["state"] != "proposed": return "request"
        if x["by"] == who: return "same_person"
        x.update(state="closed", yes=who, closed=at)
        return ""

    def look(self, role, who, rid, at):
        """The answer is opened to hand it over: only by the two who decided, for a few days, every look kept."""
        x = self.all.get(rid)
        if not may(role, "work"): return "role"
        if not x or x["state"] != "closed" or not x["given"]: return "request"
        if who not in (x["by"], x["yes"]): return "person"
        if at >= x["closed"] + R["open_days"] * 1440: return "ended"
        x["looks"].append({"who": who, "at": at})
        return ""

    def to_tell(self, at):
        """The people who are to be told now."""
        return sorted(x["id"] for x in self.all.values() if x["state"] == "closed" and not x["told"] and x["reason"] != "no_account" and at >= x["closed"] + x["quiet"] * 1440)

    def told(self, rid, at):
        if rid not in self.to_tell(at): return False
        self.all[rid]["told"] = at
        return True

    def board(self, at):
        live = [x for x in self.all.values() if x["state"] != "closed"]
        return {"open": len(live), "late": sum(1 for x in live if at > x["due"]), "second": sum(1 for x in live if x["state"] == "proposed"), "quiet": sum(1 for x in self.all.values() if x["state"] == "closed" and not x["told"] and x["reason"] != "no_account")}


class Names:
    """A legal name for one support case, only when the person says yes."""
    def __init__(self):
        self.all = {}

    def ask(self, role, who, nid, case, about, why, at):
        if not may(role, "name"): return "role"
        if nid in self.all: return "request"
        if not case.strip(): return "case"
        if not about.strip(): return "about"
        if why not in R["name"]["why"]: return "reason"
        self.all[nid] = {"id": nid, "case": case.strip(), "about": about.strip(), "why": why, "by": who, "at": at, "said": "", "until": 0, "looks": []}
        return ""

    def state(self, nid, at):
        x = self.all[nid]
        if x["said"] == "yes": return "open" if at < x["until"] else "ended"
        return x["said"] or ("ended" if at >= x["at"] + R["name"]["answer_days"] * 1440 else "waiting")

    def says(self, nid, about, yes, at):
        """The person answers. A yes may be taken back at any time."""
        x = self.all.get(nid)
        if not x or x["about"] != about: return "request"
        st = self.state(nid, at)
        if not yes and st in ("waiting", "open"): x["said"], x["until"] = "no", 0; return ""
        if st != "waiting": return "request"
        x["said"], x["until"] = "yes", at + R["name"]["hours"] * 60
        return ""

    def look(self, role, who, nid, at):
        x = self.all.get(nid)
        if not may(role, "name"): return "role"
        if not x or x["by"] != who: return "person"
        if self.state(nid, at) != "open": return "yes"
        x["looks"].append(at)
        return ""
