"""Changes to running adverts in the cloud (LynkAds; build section 12), on core/ad_control.py: every change goes through here with the person's
role, waits for a second person where the business wants that, is kept with who and when, and can be undone. The business's own rules run each
day through LynkFlow (ads-own-rules) and only tell, lower or pause."""
import time
from bisect import bisect_left

from core import ad_control as C, ad_formats as F, enterprise as ENT
from core.ad_campaign import C as CAMP


class AdControl:
    def __init__(self, outside):
        self.x, self.roles, self.lines, self.asks, self.past, self.rules, self.n = outside, {}, {}, {}, [], {}, 0; self.clients, self.at = {}, {}
        self.flows, self.titles, self.gone = {}, {}, {}

    def role(self, who):
        """The first person of a business is its owner; anybody added later only looks until the owner gives them a role. Working for a client,
        a person has the lower of their role at the agency and what the client allowed."""
        if (c := self.acting(who)): rank = C.C["roles"].index; return max(self._own(who), self.clients[(self.x.p.ad_sales.desk.teams[who], c)]["role"], key=rank)
        return self._own(who)

    def _own(self, who):
        t = self.x.p.ad_sales.desk.teams
        return self.roles.get(who) or ("owner" if who == next((p for p, o in t.items() if o == t.get(who)), None) else "reader")
    def _may(self, who, act):
        r = C.may(self.role(who), act)
        if r == "no": raise PermissionError("role")
        return r

    def _here(self, who, i):
        """The campaign, when it is this business's and in the countries this person works in."""
        c = self.x._mine(who, i)
        if not self.x.waves.covers(who, c["org"], {k for g in c["of"].values() for k in g["who"].get("countries", [])}): raise PermissionError("country")
        return c

    def give(self, who, person, role):
        """The owner gives a role; the last owner stays one."""
        org = self.x._org(who); self._may(who, "settings")
        if role not in C.C["roles"] or self.x._org(person) != org: raise ValueError("role")
        team = [p for p, o in self.x.p.ad_sales.desk.teams.items() if o == org]
        if role != "owner" and self.role(person) == "owner" and sum(self.role(p) == "owner" for p in team) == 1: return "last_owner"
        n = F.limit(self.x._row(org)["plan"], "team")
        if 0 <= n < len(team): return "plan"
        self._keep(org, who, "role", "", self.role(person), role, person=person); self.roles[person] = role; return ""

    # ---- an agency and its clients
    def client(self, who, org):
        """An agency asks to work for a client; nothing opens before the client's own owner says yes."""
        me = self.x.p.ad_sales.desk.teams.get(who); n = F.limit(self.x._row(me)["plan"], "clients")
        if self._own(who) not in ("owner", "manager"): raise PermissionError("role")
        if org == me or org not in self.x.p.ad_sales.desk.teams.values(): return "gone"
        if 0 <= n <= sum(a == me for a, _ in self.clients): return "plan"
        self.clients.setdefault((me, org), {"role": "", "asked": time.time(), "people": {who}}); self.x._log("adclient.asked", agency=me, client=org); return ""

    def client_says(self, who, agency, role):
        """The client's owner says what the agency may do (manager, maker or reader), or takes it back with ""."""
        org = self.x.p.ad_sales.desk.teams.get(who); k = (agency, org)
        if self._own(who) != "owner" or k not in self.clients: raise PermissionError("not_yours")
        if role not in ("", "manager", "maker", "reader"): raise ValueError("role")
        if role: self.clients[k]["role"] = role; self.x._row(agency)["clients"].setdefault(org, 0)
        else: del self.clients[k]; self.x._row(agency)["clients"].pop(org, None)
        self.x._log("adclient.said", agency=agency, client=org, role=role)

    def assign(self, who, org, people):
        """Which of the agency's people work for this client. Its owners see every client; anybody else only those they are given, everywhere."""
        teams = self.x.p.ad_sales.desk.teams; me = teams.get(who); c = self.clients.get((me, org))
        if self._own(who) not in ("owner", "manager") or not c or not self._mine_client(who, me, org): raise PermissionError("not_yours")
        if any(teams.get(p) != me for p in people): raise ValueError("people")
        c["people"] = set(people); self.x._log("adclient.assigned", agency=me, client=org, people=len(c["people"]))

    def _mine_client(self, who, me, org): c = self.clients.get((me, org)); return bool(c) and (self._own(who) == "owner" or who in c["people"])

    def work_for(self, who, org):
        """From now on this person works in the client's ads ("" : back in their own business)."""
        me = self.x.p.ad_sales.desk.teams.get(who)
        if org and not (self._mine_client(who, me, org) and self.clients[(me, org)]["role"]): raise PermissionError("not_yours")
        self.at[who] = org

    def acting(self, who):
        org = self.at.get(who); me = self.x.p.ad_sales.desk.teams.get(who)
        return org if org and self._mine_client(who, me, org) and self.clients[(me, org)]["role"] else ""

    def hand(self, who):
        """Who LynkOmni's own places see: the person, or for a client a stand-in of the agency inside the client's business, so the client's own money and rules count."""
        org = self.acting(who)
        if not org: return who
        k = f"agency:{self.x.p.ad_sales.desk.teams[who]}:{org}"; self.x.p.ad_sales.desk.teams[k] = org; self.roles[k] = "reader"; return k

    def overview(self, who):
        """This person's clients of an agency in one table: {client, role, campaigns, spent, results}; one that has not said yes shows nothing of its own."""
        me = self.x.p.ad_sales.desk.teams.get(who); out = []
        for (a, org), v in self.clients.items():
            if a != me or not self._mine_client(who, me, org): continue
            mine = [c for c in self.x.camps.values() if c["org"] == org] if v["role"] else []
            out.append({"client": org, "role": v["role"], "campaigns": len(mine), "spent": sum(x["spent"] for c in mine for x in c["reach"].p.values()), "results": sum(s.get("results", 0) for c in mine for s in c["seen"].values())})
        return out

    def _keep(self, org, who, what, camp, was, now, at=None, **more):
        self.n += 1; self.past.append({"n": self.n, "org": org, "who": who, "at": time.time() if at is None else at, "what": what, "campaign": camp, "was": was, "now": now, "undone": False, **more})
        self.x._log("adcontrol.changed", n=self.n, who=who, what=what, campaign=camp, was=was if isinstance(was, (int, bool)) else None, now=now if isinstance(now, (int, bool)) else None); return self.n

    def history(self, who, i=None):
        """Newest first; every change of this business, or of one campaign."""
        org = self.x._org(who); return [dict(h) for h in reversed(self.past) if h["org"] == org and i in (None, h["campaign"])]

    # ---- a second person
    def second(self, who, line):
        """From how much more (cents) a second person must say yes; None for never. Making it looser needs a second person itself, when there is one."""
        org = self.x._org(who); self._may(who, "settings"); was = self.lines.get(org)
        if line is not None and line < 0: raise ValueError("line")
        if was is not None and (line is None or line > was) and self._others(org, who): return self._ask(org, who, "line", "", was, line)
        self._keep(org, who, "line", "", was, line); self.lines[org] = line; return ""

    def _others(self, org, who): return [p for p, o in self.x.p.ad_sales.desk.teams.items() if o == org and C.may_decide(self.role(p), who, p)]
    def _ask(self, org, who, what, camp, was, now, run=None):
        self.n += 1; self.asks[self.n] = {"n": self.n, "org": org, "who": who, "what": what, "campaign": camp, "was": was, "now": now, "at": time.time(), "run": run, "yes": [], "steps": self._steps(org, now) if what in ("start", "budget") else []}
        self.x._log("adcontrol.asked", n=self.n, who=who, what=what, campaign=camp); return "asked"

    # ---- several steps for a large budget, on the rules of core/enterprise.py (a large organisation's own approval flow)
    def flow(self, who, steps):
        """steps: [{role: a title, from_minor: the total in cents it starts from, stand_in: the title that may step in}], in order. It comes on top
        of the second person and never replaces it. Changing one that stands needs a second person too, when there is one."""
        org = self.x._org(who); self._may(who, "settings"); was = self.flows.get(org, [])
        if self.x._row(org)["plan"] != "max": raise PermissionError("plan")
        if any(not s.get("role") or type(s.get("from_minor", 0)) is not int or s.get("from_minor", 0) < 0 for s in steps): raise ValueError("steps")
        ENT.flow_steps(steps, 0); steps = [dict(s) for s in steps]                         # not more steps than the register allows
        if was and self._others(org, who): return self._ask(org, who, "flow", "", len(was), len(steps), lambda: self._set_flow(org, steps))
        self._set_flow(org, steps); self._keep(org, who, "flow", "", len(was), len(steps)); return ""
    def _set_flow(self, org, steps): self.flows[org] = steps; return org, None

    def title(self, who, person, title):
        org = self.x._org(who); self._may(who, "settings")
        if self.x._org(person) != org: raise PermissionError("not_yours")
        self._keep(org, who, "title", "", self.titles.get((org, person), ""), title, person=person); self.titles[(org, person)] = title

    def away(self, who, until, person=None):
        """A person is away until a moment (0: back again), said by themselves or by the owner."""
        org = self.x._org(who); p = person or who
        if p != who: self._may(who, "settings")
        if self.x._org(p) != org: raise PermissionError("not_yours")
        self._keep(org, who, "away", "", int(self.gone.get((org, p), 0)), int(until), person=p); self.gone[(org, p)] = until

    def _steps(self, org, total): return ENT.flow_steps(self.flows.get(org, []), total)
    def _step(self, who, a, now):
        """Whether this person may give the next yes: "" or why not."""
        org = a["org"]; n = len(a["yes"]); t = a["steps"][n]["role"] if n < len(a["steps"]) else ""; mine = [p for (o, p), x in self.titles.items() if o == org and x == t and self.x.p.ad_sales.desk.teams.get(p) == org]
        r = ENT.may_approve(a["steps"], a["yes"], a["who"], who, self.titles.get((org, who), ""), bool(mine) and all(p == a["who"] or self.gone.get((org, p), 0) > now for p in mine))
        return "" if r["ok"] else {"preparer": "own", "already_approved": "twice"}.get(r["why"], "role")

    def open(self, who, now=None):
        org, now = self.x._org(who), time.time() if now is None else now
        for k in [k for k, a in self.asks.items() if now - a["at"] > C.C["asks_days"] * 86400]: del self.asks[k]
        return [{k: v for k, v in a.items() if k != "run"} for a in self.asks.values() if a["org"] == org]

    def decide(self, who, n, yes, now=None):
        """The second person's word. Returns "" when done, "own" for the asker, "gone" when it is over or something changed since."""
        org = self.x._org(who); self.open(who, now); a = self.asks.get(n)
        if not a or a["org"] != org: return "gone"
        if a.get("steps"):
            if (why := self._step(who, a, time.time() if now is None else now)): return why
            if yes and len(a["yes"]) + 1 < len(a["steps"]): a["yes"].append({"who": who, "at": time.time() if now is None else now}); self.x._log("adcontrol.step", n=n, who=who, step=len(a["yes"])); return "next"
        elif not C.may_decide(self.role(who), a["who"], who): return "own" if who == a["who"] else "role"
        del self.asks[n]; self.x._log("adcontrol.decided", n=n, who=who, yes=yes)
        if not yes: return ""
        if a["what"] == "flow": a["run"](); self._keep(org, a["who"], "flow", "", a["was"], a["now"], second=who); return ""
        if a["what"] == "line": self._keep(org, a["who"], "line", "", a["was"], a["now"], second=who); self.lines[org] = a["now"]; return ""
        if a["what"] == "budget": return self._budget(a["who"], a["campaign"], a["now"], who) if self._goal(a["campaign"]) == a["was"] else "gone"
        i, left = a["run"](); self._keep(org, a["who"], "start", i or "", 0, a["now"], second=who); return "" if i else "gone"

    # ---- changes
    def start(self, who, total, run):
        """run(): starts the campaign and returns (id, ...). Runs now, or waits for the second person ("asked")."""
        org = self.x._org(who); self._may(who, "start")
        if C.needs(self.role(who), total, self.lines.get(org)) or self._steps(org, total): return self._ask(org, who, "start", "", 0, total, run), None
        r = run()
        if r[0]: self._keep(org, who, "start", r[0], 0, total)
        return "", r

    def _goal(self, i): return self.x.camps[i]["whole"]
    def _budget(self, who, i, total, second=None, now=False):
        c, was = self.x.camps[i], self._goal(i); o = self.x._row(c["org"])
        if c["over"]: return "over"
        if total == was: self.x.steady.raises.pop(i, None); return ""                      # the higher budget that waited is not wanted any more
        if o["limit"] is not None and total > was and sum(self.x._whole(k) for k in self.x.camps.values() if k["org"] == c["org"]) + total - was > o["limit"]: return "ceiling"
        if not now and self.x.steady.raise_later(who, i, was, total, second): return ""
        r = self.x.rebudget(i, total)
        if r: return r
        self._keep(c["org"], who, "budget", i, was, total, **({"second": second} if second else {})); return ""

    def budget(self, who, i, total):
        c = self._here(who, i); self._may(who, "budget"); was = self._goal(i)
        if total < CAMP["least"] or (total == was and i not in self.x.steady.raises): return "least" if total < CAMP["least"] else "same"
        if C.needs(self.role(who), total - was, self.lines.get(c["org"])) or (total > was and self._steps(c["org"], total)): return self._ask(c["org"], who, "budget", i, was, total)
        return self._budget(who, i, total)

    def caps(self, who, day=None, month=None, today=None):
        """The most in one day and in one month over all campaigns; only the owner sets it, and it stands in the history."""
        org = self.x._org(who); self._may(who, "settings"); was = dict(self.x._row(org)["caps"]); out = self.x.ceilings(who, day, month, today)
        for s, n in (("day", day), ("month", month)):
            if was[s] != n: self._keep(org, who, f"most_{s}", "", was[s], n)
        return out

    def pause(self, who, i, on=True):
        self._here(who, i); self._may(who, "pause" if on else "resume")
        if not self.x.pause(who, i, on): return "same"
        self._keep(self.x.camps[i]["org"], who, "pause", i, not on, on); return ""

    def stop(self, who, i):
        self._here(who, i); self._may(who, "stop"); self._keep(self.x.camps[i]["org"], who, "stop", i, False, True); return self.x.stop(who, i)

    def undo(self, who, n):
        """Back to what it was, as a change of its own; a stop cannot be undone, and neither can something changed again since."""
        org = self.x._org(who); k = bisect_left(self.past, n, key=lambda h: h["n"]); h = self.past[k] if k < len(self.past) else None      # they stand in the order of their numbers
        if not h or h["n"] != n or h["org"] != org or h["undone"]: return "gone"
        if h["what"] not in ("budget", "pause"): return "never"
        i = h["campaign"]; now = self._goal(i) if h["what"] == "budget" else "paused" in self.x.camps[i]["why"]
        if now != h["now"]: return "changed"
        r = self.budget(who, i, h["was"]) if h["what"] == "budget" else self.pause(who, i, h["was"])
        if r in ("", "asked"): h["undone"] = True
        return r

    # ---- the business's own rules
    def rule(self, who, r, campaign=None):
        """A new rule for one campaign or all of them; returns (number, what is wrong)."""
        org = self.x._org(who); self._may(who, "rule"); bad = C.rule_wrong(r)
        if self.x._row(org)["plan"] == "free": bad = ["plan"]
        elif sum(v["org"] == org for v in self.rules.values()) >= C.C["rules"]: bad.append("many")
        if campaign: self.x._mine(who, campaign)
        if bad: return None, bad
        self.n += 1; n = self.n; self.rules[n] = {"n": n, "org": org, "campaign": campaign, "last": {}, **{k: r[k] for k in ("if", "over", "days", "then")}}; self._keep(org, who, "rule", campaign or "", 0, n); return n, []

    def drop(self, who, n):
        self._may(who, "rule")
        if n not in self.rules or self.rules[n]["org"] != self.x._org(who): raise PermissionError("not_yours")
        self._keep(self.rules[n]["org"], who, "rule", self.rules[n]["campaign"] or "", n, 0); del self.rules[n]

    def run(self, shop, today, at=None):
        """Once a day. A rule speaks at most once for the days it looked at."""
        out = []
        for r in self.rules.values():
            if self.x._row(r["org"])["shop"] != shop: continue
            for i, c in self.x.camps.items():
                if c["org"] != r["org"] or c["over"] or c["reach"].stopping or r["campaign"] not in (None, i) or not c["by_day"]: continue
                if today - r["last"].get(i, -99) < r["days"] or c["why"] or not C.hits(r, c["by_day"], min(c["by_day"]), today): continue
                r["last"][i] = today; did, was = r["then"], self._goal(i); spent = sum(x["spent"] for x in c["reach"].p.values())
                new = C.lowered(was, spent, CAMP["least"]) if did == "lower" else None
                if new is not None and not self.x.rebudget(i, new, today): self._keep(c["org"], f"rule:{r['n']}", "budget", i, was, new, at)
                elif did != "tell": did = "pause"; self.x.rest(i, "paused"); self._keep(c["org"], f"rule:{r['n']}", "pause", i, False, True, at)
                out.append({"rule": r["n"], "campaign": i, "did": did})
        return out
