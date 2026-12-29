"""Creators in ads (LynkAds, ADS-35 and improvement 190; build section 12): nobody's face, voice or name is in an ad without their own yes to exactly these terms: where,
until when, for how much, and with the label that says it is paid. When the time ends the ad stops before it, by the clock of each country.
LynkOmni pays nobody: the business pays the creator, and here stands only what is due."""
import time
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from contract.tools.validate_contract import uuid7
from core.regions import country

AHEAD = 60                                                                             # minutes: the look comes every hour, so what ends before the next one ends now


def last_minute(land, day):
    """The minute since 1970 at which this day (since 1970) is over in that country."""
    d = datetime(1970, 1, 1) + timedelta(days=day + 1); return int(d.replace(tzinfo=ZoneInfo(country(land)["tz"])).timestamp()) // 60


class AdCreators:
    def __init__(self, outside): self.x, self.deals, self.calls = outside, {}, {}

    def ask(self, who, creator, lands, last_day, fee_cents, label, words, brief):
        """The business writes the terms. creator: the creator's own LynkOmni account; label: the words that say it is paid; words: the version of the terms."""
        org = self.x._org(who); self.x.control._may(who, "start")
        if not lands or not label.strip() or not words or type(fee_cents) is not int or fee_cents < 0: raise ValueError("terms")
        i = uuid7(); self.deals[i] = {"org": org, "creator": creator, "lands": sorted(set(lands)), "last": last_day, "fee": fee_cents, "label": label.strip(), "words": words, "files": [f.get("id") for f in brief["files"]], "state": "asked", "camps": [], "paid": False}
        self.x._log("adcreator.asked", deal=i, countries=len(set(lands)), last=last_day); return i

    def say(self, creator, i, yes):
        """Only the creator, with their own account. A no after a yes stops the ads the same moment; what was due stays due."""
        d = self.deals.get(i)
        if not d or d["creator"] != creator: raise PermissionError("not_yours")
        if d["state"] == "ended": return "ended"
        if yes and d["state"] == "no": return "ask_again"
        d["state"] = "yes" if yes else "no"; self.x._log("adcreator.said", deal=i, yes=bool(yes))
        if not yes: [self.x.rest(c, "rights") for c in d["camps"]]
        return ""

    def start(self, who, i, c, brief, link="", now=None):
        """One campaign for each country, because each ends by its own clock. The label stands in every text; nothing starts without the yes, in
        another country, with another file or past the last day. Returns ({country: campaign}, what is wrong)."""
        d = self._mine(who, i); now = time.time() if now is None else now; lands = sorted({k for g in c["groups"] for k in g["who"]["countries"]}); bad = []
        if d["state"] != "yes": bad.append("consent")
        if set(lands) - set(d["lands"]): bad.append("country")
        if [f.get("id") for f in brief["files"]] != d["files"]: bad.append("files")
        if c["end"] > d["last"]: bad.append("days")
        if any(d["label"] not in t for t in brief["words"].get("text", []) + brief.get("more", {}).get("text", [])) or not brief["words"].get("text"): bad.append("label")
        if bad: return {}, bad
        out, part = {}, c["total"] // len(lands)
        for n, k in enumerate(lands):
            one = {**c, "name": f"{c['name']} {k}", "total": part + (c["total"] - part * len(lands) if not n else 0), "groups": [{**g, "who": {**g["who"], "countries": [k]}} for g in c["groups"]]}
            j, wrong, _ = self.x.campaign(who, one, brief, link, today=int(now) // 86400)
            if not j: bad.append(wrong[0][2] if wrong else "formats"); continue
            self.x.camps[j]["watch"]["rights_at"] = last_minute(k, d["last"]); d["camps"].append(j); out[k] = j
        return out, bad

    # ---- a call to creators (TikTok's Branded Mission and its like): the business writes what it wishes for, creators answer, a person chooses
    def call(self, who, name, wish, lands, closes, last_day, fee_cents, label, words, most=10):
        """closes: the last day to answer; last_day: until when a chosen video may be an ad; fee_cents: for each chosen one, seen before anybody answers; words: the version of the terms."""
        org = self.x._org(who); self.x.control._may(who, "start")
        if not name.strip() or not 1 <= len(wish.strip()) <= 1000 or not lands or not label.strip() or not words or type(fee_cents) is not int or fee_cents < 0 or closes > last_day or not 1 <= most <= 100: raise ValueError("terms")
        i = uuid7(); self.calls[i] = {"org": org, "name": name.strip(), "wish": wish.strip(), "lands": sorted(set(lands)), "closes": closes, "last": last_day, "fee": fee_cents, "label": label.strip(), "words": words, "most": most, "sent": {}, "took": {}}
        self.x._log("adcreator.called", call=i, countries=len(set(lands)), closes=closes, last=last_day); return i

    def answer(self, creator, i, file_id, words, day):
        """A creator's own video for a call. Sending it is the yes to the terms that were shown, no other version; until it is chosen it can be sent again or taken back (file_id None)."""
        q = self.calls[i]
        if words != q["words"]: return "ask_again"
        if creator in q["took"]: return "taken"
        if file_id is None: q["sent"].pop(creator, None); return ""
        if day > q["closes"]: return "late"
        q["sent"][creator] = file_id; self.x._log("adcreator.answered", call=i, answers=len(q["sent"])); return ""

    def answers(self, who, i): q = self._call(who, i); return [{"creator": k, "file": f, "taken": k in q["took"]} for k, f in sorted(q["sent"].items())]

    def take(self, who, i, creator):
        """A person of the business chooses an answer. It becomes an agreement like every other: the creator's yes with its last day, its label and its fee, for this one video."""
        q = self._call(who, i); self.x.control._may(who, "start")
        if creator not in q["sent"]: raise ValueError("creator")
        if creator in q["took"]: return q["took"][creator]
        if len(q["took"]) >= q["most"]: raise ValueError("most")
        d = self.ask(who, creator, q["lands"], q["last"], q["fee"], q["label"], q["words"], {"files": [{"id": q["sent"][creator]}]}); self.say(creator, d, True); q["took"][creator] = d; return d

    def _call(self, who, i):
        q = self.calls.get(i)
        if not q or q["org"] != self.x._org(who): raise PermissionError("not_yours")
        return q

    def due(self, who): org = self.x._org(who); return [{"deal": i, "creator": d["creator"], "cents": d["fee"]} for i, d in self.deals.items() if d["org"] == org and d["camps"] and not d["paid"]]
    def paid(self, who, i):
        """A person of the business says that the creator has been paid; it is their own payment, outside LynkAds."""
        d = self._mine(who, i); self.x.control._may(who, "settings"); d["paid"] = True; self.x._log("adcreator.paid", deal=i)

    def hourly(self, org, now):
        """Rests every ad whose right ends before the next look, and closes what has ended everywhere. Returns the ads that rest now."""
        out, at = [], int(now) // 60
        for i, d in self.deals.items():
            if d["org"] != org: continue
            for j in d["camps"]:
                c = self.x.camps[j]
                if not c["over"] and at + AHEAD >= c["watch"].get("rights_at", 1 << 60) and "rights" not in c["why"]:
                    if "rights" in c["anyway"]: c["anyway"].remove("rights")                # nobody can let it run on: the right is the creator's
                    self.x.rest(j, "rights"); out.append(j)
            if d["state"] == "yes" and all(at >= last_minute(k, d["last"]) for k in d["lands"]): d["state"] = "ended"
        return out

    def _mine(self, who, i):
        d = self.deals.get(i)
        if not d or d["org"] != self.x._org(who): raise PermissionError("not_yours")
        return d
