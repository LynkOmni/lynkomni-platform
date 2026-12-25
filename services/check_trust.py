"""LynkCheck shown to be fair, in the cloud (platform.check_trust; build section 12, table 117.16), on core/check_trust.py: counts by
group as checks end, the quarter's fairness file, a regulator's read-only view and the yearly report.

It keeps counts only: a country, a language and a way of doing a check that the check itself had, never who the person is. Every file is
sealed with its fingerprint, every look of a regulator is logged, and what the law requires is answered by people, not here."""
import hashlib, json

from core import check_trust as CT, checks as CK
from services.control import COMPANY


class CheckTrust:
    def __init__(self, platform):
        self.p, self.c = platform, platform.c
        self.views, self.reports, self.files, self.seals = CT.Views(), CT.Reports(), {}, {}
        self.rows, self.years, self.asked_by = {}, {}, {}

    def _log(self, type_, **more):
        self.c.store.append(COMPANY, "server", type_, more)

    def _year(self, day):
        y = 1970
        while CT.R_day(y + 1) <= day: y += 1
        return self.years.setdefault(y, {"checks": {}, "wrong": {"asked": 0, "changed": 0, "in_time": 0}, "stolen": 0, "authority": {}, "fairness": {"looked": 0, "mended": 0}})

    # ---- what every check tells when it ends
    def _add(self, kind, country, language, way, **more):
        if way not in CT.R["ways"]: raise ValueError("a check is done on a smartphone, on a basic phone or with help at a desk")
        for by, group in (("country", country), ("language", language), ("way", way)):
            row = self.rows.setdefault((kind, by, group), {"kind": kind, "by": by, "group": group, **dict.fromkeys(CT.COUNTS, 0)})
            for k, n in more.items(): row[k] += n

    def ended(self, kind, native, country, language, way, day):
        """One check ended with the service's own outcome word; the check engine says what it means."""
        res = CK.result(kind, native)
        if res == CK.WAITING: raise ValueError("this check has not ended")
        k = {"passed": "passed", "not_passed": "not_passed", "please_check": "look"}[res]
        self._add(kind, country, language, way, all=1, **{k: 1})
        g = self._year(day)["checks"].setdefault(CK.kind(kind)["group"], {"passed": 0, "not_passed": 0, "look": 0})
        g[k] += 1

    def left(self, kind, country, language, way):
        """Somebody began a check and did not get to the end."""
        CK.kind(kind); self._add(kind, country, language, way, all=1, left=1)

    def said_wrong(self, kind, country, language, way, changed, in_time, day):
        """A person said a result was wrong, and it has been looked at again."""
        CK.kind(kind); self._add(kind, country, language, way, asked=1, changed=int(changed))
        w = self._year(day)["wrong"]; w["asked"] += 1; w["changed"] += int(changed); w["in_time"] += int(in_time)

    def stolen(self, day): self._year(day)["stolen"] += 1

    def authority(self, country, what, day):
        """A request for data from an authority: received, then answered or refused by people, as the law requires."""
        if what not in ("received", "answered", "refused"): raise ValueError("received, answered or refused")
        self._year(day)["authority"].setdefault(country, {"received": 0, "answered": 0, "refused": 0})[what] += 1
        self._log("check.authority_request", country=country, what=what)

    # ---- the fairness file
    def close_quarter(self, quarter):
        """The quarter is over: its file is made and sealed, and counting starts again."""
        if quarter in self.files: raise ValueError("this quarter has its file")
        f = self.files[quarter] = CT.File(quarter, list(self.rows.values()))
        self.rows = {}
        self.seals[quarter] = hashlib.sha256(json.dumps(f.rows, sort_keys=True, separators=(",", ":")).encode()).hexdigest()
        self._log("check.fairness_file", quarter=quarter, sha256=self.seals[quarter], open=len(f.open()))
        return f

    def answer(self, role, who, quarter, key, what, words, day):
        r = self.files[quarter].answer(role, who, key, what, words)
        if not r: self._year(day)["fairness"]["looked"] += 1; self._log("check.fairness_answered", quarter=quarter, row=key, what=what, by=who)
        return r

    def mend(self, role, who, quarter, key, words, day):
        r = self.files[quarter].mend(role, who, key, words)
        if not r: self._year(day)["fairness"]["mended"] += 1; self._log("check.fairness_mended", quarter=quarter, row=key, by=who)
        return r

    # ---- the regulator's view
    def ask(self, role, who, view_id, body, paper, country, topics, since, to, days):
        r = self.views.ask(role, who, view_id, body, paper, country, topics, since, to, days)
        if not r: self._log("check.view_asked", view=view_id, paper=paper, country=country, topics=sorted(topics), days=days, by=who)
        return r

    def approve(self, role, who, view_id, at):
        r = self.views.approve(role, who, view_id, at)
        if not r: self._log("check.view_opened", view=view_id, until=self.views.all[view_id]["until"], by=who)
        return r

    def stop(self, role, who, view_id):
        r = self.views.stop(role, view_id)
        if not r: self._log("check.view_stopped", view=view_id, by=who)
        return r

    def look(self, view_id, at):
        desk = self.p.check_desk
        got = self.views.look(view_id, [{**x, "country": desk.where.get(i, "")} for i, x in desk.desk.cases.items()], at)
        self._log("check.view_looked", view=view_id, open=got is not None)
        return got

    # ---- the yearly report
    def due(self, day):
        """The year that is over, has something to tell and has no report yet, or 0."""
        y = self.reports.due(day)
        return y if y in self.years else 0

    def draft(self, role, year, day, reason=""):
        if year not in self.years: return "year"
        r = self.reports.draft(role, year, self.years[year], day, reason)
        if not r: self._log("check.report_drafted", year=year)
        return r

    def publish(self, role, who, year, day):
        r = self.reports.approve(role, who, year, day)
        if not r: self._log("check.report_public", year=year, edition=self.reports.public[-1]["edition"], by=who)
        return r
