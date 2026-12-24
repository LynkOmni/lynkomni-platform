"""The Partner Hub's watch in the cloud (platform.partner_watch; build section 12, blueprint 44 G and table 117.16), on
core/partner_watch.py and services/partner_connections.py: partners' papers checked by a second person, told before they end; every
connection's scorecard; and which partner takes the next request, with an approved backup when one stops answering.

Everything is kept in LynkOmni's own log with connection numbers, codes and whole numbers: never a key, a paper's content, a customer or
a request's content. Three automations live here: licence-expiry (daily), scorecard-compute (hourly), partner-failover (at the answer
that shows it)."""
from core import checks as CK, partner_watch as PW
from services.control import COMPANY
from services.partner_connections import PartnerConnections

FIGURES = ("requests", "answered", "in_time", "money_rows", "money_right", "troubles", "promises", "promises_kept", "sudden_changes")


class PartnerWatch:
    def __init__(self, platform, hub=None):
        self.c, self.hub = platform.c, hub or PartnerConnections()
        self.hub.watch, self.routes = self, PW.Routes({})
        self.papers, self.told, self.scores, self.counted, self.sent = {}, {}, {}, {}, {}

    def _log(self, type_, **more):
        self.c.store.append(COMPANY, "server", type_, more)

    @staticmethod
    def _may(role, what):
        if not PW.may(role, what): raise PermissionError("this role cannot do this")

    def _place(self, cid):
        """"service|country" of a connection, known to the routes from now on."""
        c = self.hub._row(cid)
        return self.routes.conns.setdefault(cid, f"{c['slot']}|{c['country']}")

    # ---- papers
    def file(self, who, role, cid, kind, document, ends, day):
        """A paper is filed in LynkFiles first; here only its number, its kind and its last day (0 for a paper with no last day)."""
        self._may(role, "file"); self._place(cid)
        if kind not in PW.R["papers"]: raise ValueError("not a paper the hub knows")
        if not document: raise ValueError("file the paper in LynkFiles first")
        if isinstance(ends, bool) or not isinstance(ends, int) or (ends and ends < day): raise ValueError("a last day that is still to come, or none")
        self.papers.setdefault(cid, {})[kind] = {"ends": ends, "by": who, "signed": "", "document": document}
        self.told.pop((cid, kind), None)
        self._log("partner.paper_filed", connection=cid, paper=kind, document=document, ends=ends, by=who)

    def sign(self, who, role, cid, kind):
        """The second person: the lawyer for the licence and the contract, the security reviewer for the data terms."""
        p = self.papers.get(cid, {}).get(kind)
        if not p: raise ValueError("this paper is not filed")
        self._may(role, PW.R["papers"][kind]["sign"])
        if p["by"] == who: raise PermissionError("the paper is checked by a different person")
        p["signed"] = who
        self._log("partner.paper_checked", connection=cid, paper=kind, by=who)

    def lacking(self, cid, day):
        return PW.lacking(self.papers.get(cid, {}), day)

    def check(self, cid, kind, day):
        """The same answer through LynkCheck's one engine: a paper that ends soon is for a person to look at, never a refusal by itself."""
        return CK.outcome("partner.paper", PW.paper_state(self.papers.get(cid, {}).get(kind), day))

    def calendar(self, day):
        """Every paper with a last day, the first to end first."""
        return sorted(({"connection": c, "paper": k, "ends": p["ends"], "state": PW.paper_state(p, day)} for c, ps in self.papers.items() for k, p in ps.items() if p["ends"]),
                      key=lambda x: (x["ends"], x["connection"], x["paper"]))

    def daily(self, day):
        """Automation licence-expiry: legal@ and partners@ are told before a paper ends and once when it has. It only tells."""
        out = []
        for cid in sorted(self.papers):
            if self.hub._row(cid)["step"] == "unplugged": continue
            for kind, p in sorted(self.papers[cid].items()):
                w = PW.warn(p, day, self.told.get((cid, kind)))
                if w is None: continue
                self.told[(cid, kind)] = w
                out.append({"connection": cid, "paper": kind, "ends": p["ends"], "within": w})
                self._log("partner.paper_ending", to=list(PW.R["tell"]), **out[-1])
        return out

    # ---- which partner takes the next request
    def usable(self, day):
        return [c["id"] for c in self.hub.live() if not self.lacking(c["id"], day)]

    def is_ready(self, slot, country, day):
        """A service is offered only while one of its partners is live with every needed paper; otherwise "Coming to your country soon."."""
        ids = set(self.usable(day))
        return any(c["id"] in ids for c in self.hub.live() if (c["slot"], c["country"]) == (slot, country))

    def propose(self, who, role, slot, country, order, how="order"):
        self._may(role, "route")
        for i in order: self._place(i)
        r = self.routes.propose(f"{slot}|{country}", order, how, who)
        if not r: self._log("partner.route_asked", place=f"{slot}|{country}", order=list(order), how=how, by=who)
        return r

    def approve(self, who, role, slot, country):
        self._may(role, "route")
        r = self.routes.approve(f"{slot}|{country}", who)
        if not r: self._log("partner.route_approved", place=f"{slot}|{country}", by=who)
        return r

    def send(self, request, slot, country, day):
        """Which connection takes this request (its own unique number), or None while it waits. It never has two partners."""
        for c in self.hub.live():
            if (c["slot"], c["country"]) == (slot, country): self._place(c["id"])
        i = self.routes.send(request, f"{slot}|{country}", self.usable(day))
        if i is not None and request not in self.sent: self.sent[request] = i; self._count(i, requests=1)
        return i

    def not_sent(self, request):
        """Nothing reached the partner (the line could not be opened), so another may take it. A lost answer is looked up instead."""
        i = self.sent.pop(request, None)
        if i is not None: self._count(i, requests=-1)
        self.routes.not_sent(request)

    def answer(self, request, how, at, in_time=True):
        """How the partner that has this request answered. Automation partner-failover: the answer that shows a partner is down moves new
        requests to the approved backup at once. A person can undo it (back)."""
        i = self.sent[request]
        if how == "ok": self._count(i, answered=1, in_time=int(in_time))
        return self._heard(i, at, how)

    def tried(self, cid, how, at):
        """A harmless test call to a partner that is down or stopped."""
        return self._heard(cid, at, how)

    def _heard(self, cid, at, how):
        place = self._place(cid)
        if not self.routes.answer(cid, at, how): return None
        to = self.routes.pick(place, self.usable(at // 1440))
        self._log("partner.failover", place=place, connection=cid, to=to)      # to None: nobody is left, new requests wait
        return {"from": cid, "to": to}

    def pause(self, who, role, cid, at):
        """The emergency stop: one senior person, looked at again within a day."""
        self._may(role, "pause"); self._place(cid)
        r = self.routes.pause(cid, who, at)
        if not r: self._log("partner.paused", connection=cid, by=who)
        return r

    def back(self, who, role, cid):
        self._may(role, "route")
        r = self.routes.back(cid)
        if not r: self._log("partner.resumed", connection=cid, by=who)
        return r

    def waiting_go(self, day):
        """What waited goes out in the order it came; nothing is lost and nothing goes twice."""
        out = self.routes.drain(self.usable(day))
        for q, i in out:
            if q not in self.sent: self.sent[q] = i; self._count(i, requests=1)
        return out

    # ---- scorecards
    def _count(self, cid, **more):
        f = self.counted.setdefault(cid, dict.fromkeys(FIGURES, 0))
        for k, n in more.items(): f[k] += n

    def figures(self, cid, **more):
        """What other services know about a partner: money rows matched, troubles, promises kept, sudden changes; whole numbers only."""
        self._place(cid)
        if set(more) - set(FIGURES) or any(isinstance(n, bool) or not isinstance(n, int) or n < 0 for n in more.values()): raise ValueError("whole numbers of the figures the scorecard knows")
        self._count(cid, **more)

    def new_month(self):
        """The month is closed: its scores stay as "the month before" and counting starts again."""
        for cid, s in self.scores.items(): s["before"] = s["score"]
        self.counted = {}

    def hourly(self, day):
        """Automation scorecard-compute: every connection's scorecard; written only when it changed."""
        for c in self.hub.live():
            cid = c["id"]; self._place(cid)
            got = PW.score(self.counted.get(cid, dict.fromkeys(FIGURES, 0)), self.papers.get(cid, {}), day)
            old = self.scores.get(cid, {"score": None, "before": None})
            self.scores[cid] = {**got, "before": old["before"]}
            if got["score"] is not None and got["score"] != old["score"]: self._log("partner.scored", connection=cid, score=got["score"], suggest=got["suggest"])
        return self.scores

    def beside(self, cid):
        """Its score beside the others for the same service in the same country, best first: [(connection, score)]."""
        place = self._place(cid)
        return sorted(((i, s["score"]) for i, s in self.scores.items() if s["score"] is not None and self.routes.conns.get(i) == place), key=lambda x: (-x[1], x[0]))

    def decide(self, who, role, cid, what, why):
        """Keep, improve or replace is a person's decision, with the reason; the score only suggested it."""
        self._may(role, "decide")
        if what not in ("keep", "improve", "replace") or not why.strip(): raise ValueError("a decision needs a reason")
        self._log("partner.decided", connection=cid, what=what, why=why.strip(), by=who)
