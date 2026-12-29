"""SWITCHES (owner, 29 December 2026): every service on, look only or off, and one master switch. The rules live only in
catalog/switches.v1.json; ts/src/switches.ts is the same engine for the screens and must agree with
contract/vectors/switches.v1.json (python3 tools/switches_vectors.py after a change). Times are whole minutes since 1970."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RULES = json.loads((ROOT / "catalog" / "switches.v1.json").read_text(encoding="utf-8"))
_RANK = {p: i for i, p in enumerate(RULES["positions"])}


class Switches:
    """staff: who works at LynkOmni and in which role. services: the services there are. running(what): how many of a thing run now."""
    def __init__(self, staff, services, running=lambda what: 0):
        self.staff, self.services, self.running = dict(staff), tuple(services), running
        self.now, self.asked, self.log = {}, {}, []                       # what is not fully on, what waits for a second person, by its id; and every act, never changed

    def _may(self, who, right):
        return right in RULES["roles"].get(self.staff.get(who, ""), [])

    def _covers(self, what):
        return self.services if what == "everything" else () if what == "website" else (what,)

    def missing(self, x):
        """Everything still to fill in or put right, all at once, in the order of the form."""
        out = []
        if x.get("what") not in self.services and x.get("what") not in RULES["masters"]:
            out.append("what")
        if x.get("to") not in RULES["positions"][1:]:
            out.append("position")
        if not str(x.get("why", "")).strip():
            out.append("why")
        minutes = x.get("minutes")
        if not isinstance(minutes, int) or isinstance(minutes, bool) or minutes < 1:
            out.append("until")
        elif minutes > RULES["longest_minutes"]:
            out.append("too_long")
        return out + self._stopped_by(x.get("what"))

    def _stopped_by(self, what):
        """What is running now that this switch must not cut off."""
        return [thing for service, thing in RULES["never_while"].items() if service in self._covers(what) and self.running(thing) > 0]

    def switch(self, x, at):
        """Asks for off or look only; it counts once a second person agreed. x: by, what, to, why, minutes, countries (none = the world), emergency."""
        if not self._may(x.get("by"), "ask"):
            return {"ok": False, "why": ["right"]}
        wrong = self.missing(x)
        if wrong:
            return {"ok": False, "why": wrong}
        row = {"what": x["what"], "to": x["to"], "why": x["why"].strip(), "from": at, "until": at + x["minutes"], "by": x["by"],
               "second": None, "countries": sorted(x.get("countries") or []), "open": "", "open_country": ""}
        if x.get("emergency"):
            self.asked.pop(x["what"], None)
            self.now[x["what"]] = row
            self._write("emergency", x["by"], at, row)
        else:
            self.asked[x["what"]] = row
            self._write("asked", x["by"], at, row)
        return {"ok": True}

    def waiting(self, at):
        """The requests a second person can still answer."""
        return [w for w, r in sorted(self.asked.items()) if at - r["from"] <= RULES["ask_keeps_minutes"]]

    def answer(self, what, who, yes, at):
        """The second person agrees or declines, from their own sign-in. The person who asked
        may only take the request back. The minutes count from the moment it is switched."""
        if what not in self.waiting(at):
            return {"ok": False, "why": ["nothing"]}
        row = self.asked[what]
        if who == row["by"] and yes:
            return {"ok": False, "why": ["second_same"]}
        if who != row["by"] and not self._may(who, "agree"):
            return {"ok": False, "why": ["second_right"]}
        if yes:
            running = self._stopped_by(what)
            if running:
                return {"ok": False, "why": running}
            row.update({"from": at, "until": at + row["until"] - row["from"], "second": who})
            self.now[what] = row
        del self.asked[what]
        self._write("switched" if yes else "declined", who, at, row)
        return {"ok": True}

    def confirm(self, what, who, at):
        """The second person after an emergency."""
        row = self.now.get(what)
        if row is None or row["second"] is not None:
            return {"ok": False, "why": ["nothing"]}
        if who == row["by"]:
            return {"ok": False, "why": ["second_same"]}
        if not self._may(who, "agree"):
            return {"ok": False, "why": ["second_right"]}
        row["second"] = who
        self._write("confirmed", who, at, row)
        return {"ok": True}

    def owner_to_tell(self, at):
        """Emergencies nobody confirmed in time. Nothing is switched by this."""
        return [w for w, r in sorted(self.now.items()) if r["second"] is None and at - r["from"] >= RULES["confirm_minutes"]]

    def open(self, what, who, to, at, checks_passed, country=""):
        """On again, step by step; everyone ends it."""
        row = self.now.get(what)
        if row is None:
            return {"ok": False, "why": ["nothing"]}
        if not self._may(who, "open"):
            return {"ok": False, "why": ["right"]}
        if not checks_passed:
            return {"ok": False, "why": ["checks"]}
        steps = RULES["opens"]
        if to not in steps or (to == "country" and not country):
            return {"ok": False, "why": ["step"]}
        if steps.index(to) > (steps.index(row["open"]) + 1 if row["open"] else 0) and not row["countries"]:
            return {"ok": False, "why": ["step"]}
        if to == "everyone":
            del self.now[what]
        else:
            row["open"], row["open_country"] = to, country if to == "country" else ""
        self._write(f"open_{to}", who, at, row)
        return {"ok": True}

    def _write(self, act, who, at, row):
        self.log.append({"act": act, "by": who, "at": at, "what": row["what"], "to": row["to"], "why": row["why"], "countries": list(row["countries"])})

    def position(self, service, country, staff=False):
        """What one person meets in one service now. service "website" asks for the public site."""
        worst = "on"
        for row in self.now.values():
            if service != row["what"] and row["what"] != "everything":
                continue
            if row["countries"] and country not in row["countries"]:
                continue
            if row["open"] and staff or row["open"] == "country" and country == row["open_country"]:
                continue
            if _RANK[row["to"]] > _RANK[worst]:
                worst = row["to"]
        return worst

    def may(self, service, country, act, thing="", staff=False):
        """May this go on now? act: see or change. thing: one of stays_on, which no switch ever stops."""
        if thing in RULES["stays_on"]:
            return True
        p = self.position(service, country, staff)
        return p == "on" or (p == "look" and act == "see")

    def page(self, service, country, at):
        """What the maintenance page says, or None when there is nothing to say."""
        rows = [r for r in self.now.values() if r["what"] in (service, "everything") and (not r["countries"] or country in r["countries"]) and not (r["open"] == "country" and country == r["open_country"])]
        if not rows:
            return None
        row = max(rows, key=lambda r: (_RANK[r["to"]], r["until"]))
        late = at > row["until"]
        return {"what": row["what"], "position": row["to"], "why": row["why"], "back_at": None if late else row["until"], "late": late,
                "try_again_s": max(RULES["page"]["look_again_s"], 0 if late else (row["until"] - at) * 60)}


def look_again_s(chance):
    """When the page looks again: about a minute, spread so that not everybody comes back in the same second. chance: 0 to 999."""
    return RULES["page"]["look_again_s"] + RULES["page"]["spread_s"] * chance // 1000


def problems(services):
    """The register against what there is: used by the tests."""
    out = [f"{s} is not a service" for s in RULES["never_while"] if s not in services]
    if set(RULES["masters"]) & set(services):
        out.append("a master has the name of a service")
    return out
