"""The desk for legal requests in the cloud (platform.legal_desk; build section 12, table 103.9), on core/legal_desk.py. The log holds
codes only. A legal name leaves the vault only through identity/account.py's gate, and every pass is on the person's own list."""
import time

from core import legal_desk as LD
from services.control import COMPANY


def _min(now): return int(time.time() if now is None else now) // 60


class LegalDesk:
    def __init__(self, platform):
        self.p, self.c, self.requests, self.names = platform, platform.c, LD.Requests(), LD.Names()

    def _log(self, what, rid, **more): self.c.store.append(COMPANY, "server", what, {"request": rid, **more})

    # ---- requests from authorities
    def open(self, role, who, body, country, paper, basis, about, fields, now=None):
        """about: the account's internal person. Returns ("", id) or (why, "")."""
        rid = f"legal-{len(self.requests.all) + 1}"
        r = self.requests.open(role, who, rid, body, country, paper, basis, about, fields, _min(now))
        if r: return r, ""
        self.p.check_trust.authority(country, "received", _min(now) // 1440); self._log("legal.opened", rid, by=who, country=country, basis=basis, asked=list(self.requests.all[rid]["asked"]))
        return "", rid

    def confirm(self, role, who, rid, how):
        r = self.requests.confirm(role, rid, how)
        if not r: self._log("legal.confirmed", rid, by=who, how=how)
        return r

    def propose(self, role, who, rid, given, reason, words, quiet_days=0):
        r = self.requests.propose(role, who, rid, given, reason, words, quiet_days)
        if not r: self._log("legal.proposed", rid, by=who, answer=self.requests.all[rid]["answer"], reason=reason if not given else "")
        return r

    def back(self, role, who, rid):
        r = self.requests.back(role, who, rid)
        if not r: self._log("legal.sent_back", rid, by=who)
        return r

    def approve(self, role, who, rid, now=None):
        r = self.requests.approve(role, who, rid, _min(now))
        if r: return r
        x = self.requests.all[rid]; self.p.check_trust.authority(x["country"], "answered" if x["given"] else "refused", _min(now) // 1440)
        self._log("legal.decided", rid, by=who, answer=x["answer"], quiet=x["quiet"] > 0)
        self.tell(now)
        return ""

    def answer(self, role, who, rid, now=None):
        """What is handed over: only the approved fields. ("", fields) or (why, {})."""
        r = self.requests.look(role, who, rid, _min(now))
        if r: return r, {}
        x, a = self.requests.all[rid], self.p.account
        self._log("legal.looked", rid, by=who)
        out = a.record_for_law(x["about"], [f for f in x["given"] if LD.R["fields"][f] == "record"])
        if "legal_name" in x["given"]: out["legal_name"] = a.legal_name_by_law(x["about"], rid, x["country"], quiet=not x["told"], now=now)
        return "", {**out, **{f: {"by_hand": x["paper"]} for f in x["given"] if LD.R["fields"][f] == "by_hand"}}

    def tell(self, now=None):
        """The people who may be told now are told, today or on the day the ban ends: who asked, what, and what was given."""
        for rid in self.requests.to_tell(_min(now)):
            x = self.requests.all[rid]; self.requests.told(rid, _min(now)); self.p.account.law_told(x["about"], rid, now)
            self.p.notifier.notify("legal_request_told", x["about"], rid, time.time() if now is None else now, facts={"answer": x["answer"]}); self._log("legal.told", rid)

    def about_me(self, person):
        """What a person sees of requests about them, once they may be told."""
        return [{"body": x["body"], "country": x["country"], "at": x["at"], "asked": list(x["asked"]), "given": list(x["given"])} for x in self.requests.all.values() if x["about"] == person and x["told"]]

    # ---- a legal name with the person's own yes
    def ask_name(self, role, who, case, about, why, now=None):
        nid = f"name-{len(self.names.all) + 1}"
        r = self.names.ask(role, who, nid, case, about, why, _min(now))
        if r: return r, ""
        self.p.notifier.notify("legal_name_asked", about, nid, time.time() if now is None else now, record=case, facts={"why": why}); self._log("legal.name_asked", nid, by=who, case=case, why=why)
        return "", nid

    def person_says(self, nid, person, yes, now=None):
        """The person's own answer, from their account. The yes is a consent with its own end, listed and stopped there too."""
        r = self.names.says(nid, person, yes, _min(now))
        if r: return r
        a, x = self.p.account, self.names.all[nid]
        if yes: x["consent"] = a.grant_consent(person, "support", f"legal-name:{nid}", x["why"], 1, now); a.tell_legal_name_use(person, "support_case", nid, now)
        elif x.get("consent"): a.withdraw_consent(person, x["consent"], now=now)
        self._log("legal.name_answered", nid, yes=yes)
        return ""

    def see_name(self, role, who, nid, now=None):
        """("", the legal name) for the one who asked, while the yes stands; or (why, "")."""
        x = self.names.all.get(nid)
        if x and not self.p.account.consent_allows(x["about"], "support", f"legal-name:{nid}", now) and self.names.state(nid, _min(now)) == "open": self.names.says(nid, x["about"], False, _min(now))
        r = self.names.look(role, who, nid, _min(now))
        if r: return r, ""
        self._log("legal.name_seen", nid, by=who)
        return "", self.p.account.legal_name_for(x["about"], "support_case", nid, now)
