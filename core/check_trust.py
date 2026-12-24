"""LynkCheck shown to be fair (catalog/check-trust.v1.json; build section 12, table 117.16): the quarter's fairness file, the regulator's
view and the yearly report. ts/src/checktrust.ts is the same; both are held to contract/vectors/check-trust.v1.json
(`python3 tools/check_trust_vectors.py` after a change). Whole numbers only; times are whole minutes, days whole days since 1970."""
import json, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
R = json.load(open(os.path.join(ROOT, "catalog", "check-trust.v1.json"), encoding="utf-8"))
COUNTS = ("all", "passed", "not_passed", "look", "left", "asked", "changed")


def may(role, what):
    return role in R["roles"].get(what, [])


# ---- fairness
def fair(rows):
    """rows: [{"kind", "by", "group", all, passed, not_passed, look, left, asked, changed}]. Each group beside the one that does best for
    the same check. "look" with its reasons: pass (far fewer pass), finish (far fewer get to the end), changed (its results are put
    right far more often). Too few people is said, never judged; one group alone has nobody to be compared with."""
    f, out = R["fairness"], []
    for kind, by in sorted({(r["kind"], r["by"]) for r in rows}):
        xs = sorted((r for r in rows if (r["kind"], r["by"]) == (kind, by)), key=lambda r: r["group"])
        got = []
        for r in xs:
            done = r["passed"] + r["not_passed"] + r["look"]
            enough = r["all"] >= f["min"] and done > 0
            got.append({"kind": kind, "by": by, "group": r["group"], "state": "fine" if enough else "few", "why": [],
                        "pass": r["passed"] * 10_000 // done if enough else None, "finish": (r["all"] - r["left"]) * 10_000 // r["all"] if enough else None,
                        "changed": r["changed"] * 10_000 // r["asked"] if enough and r["asked"] >= f["min_asked"] else None})
        big = [g for g in got if g["state"] == "fine"]
        asked, changed = sum(r["asked"] for r in xs), sum(r["changed"] for r in xs)
        for g in big if len(big) > 1 else []:
            for what in ("pass", "finish"):
                top = max(b[what] for b in big)
                if top and g[what] * 10_000 // top < f["ratio_bp"]: g["why"].append(what)
            if g["changed"] is not None and changed and g["changed"] >= f["changed_times"] * (changed * 10_000 // asked): g["why"].append("changed")
            if g["why"]: g["state"] = "look"
        out += got
    return out


class File:
    """One quarter's file. Its rows never change; what stands out waits for the outside reviewer, and a mend for LynkOmni."""
    def __init__(self, quarter, rows):
        self.quarter, self.rows, self.said = quarter, fair(rows), {}

    @staticmethod
    def key(r):
        return f"{r['kind']}|{r['by']}|{r['group']}"

    def _row(self, key):
        return next((r for r in self.rows if self.key(r) == key and r["state"] == "look"), None)

    def answer(self, role, who, key, what, words):
        if not may(role, "answer"): return "role"
        if not self._row(key): return "row"
        if what not in R["answers"]: return "answer"
        if not words.strip(): return "words"
        if key in self.said: return "answered"
        self.said[key] = {"what": what, "words": words.strip(), "by": who, "mended": "", "mended_by": ""}
        return ""

    def mend(self, role, who, key, words):
        s = self.said.get(key)
        if not may(role, "mend"): return "role"
        if not s or s["what"] != "mend" or s["mended"]: return "row"
        if not words.strip(): return "words"
        s["mended"], s["mended_by"] = words.strip(), who
        return ""

    def open(self):
        """What still waits, in the file's order."""
        return [k for k in (self.key(r) for r in self.rows if r["state"] == "look") if k not in self.said or (self.said[k]["what"] == "mend" and not self.said[k]["mended"])]


# ---- the regulator's view
class Views:
    def __init__(self):
        self.all = {}

    def ask(self, role, who, view_id, body, paper, country, topics, since, to, days):
        if not may(role, "grant"): return "role"
        if not body.strip(): return "body"
        if not paper.strip(): return "paper"
        if view_id in self.all or not country or not topics or set(topics) - set(R["regulator"]["topics"]) or since > to: return "scope"
        if not 1 <= days <= R["regulator"]["max_days"]: return "days"
        self.all[view_id] = {"id": view_id, "body": body.strip(), "paper": paper.strip(), "country": country, "topics": sorted(topics), "since": since, "to": to, "days": days,
                             "by": who, "yes": "", "until": 0, "stopped": False, "looks": []}
        return ""

    def approve(self, role, who, view_id, at):
        v = self.all.get(view_id)
        if not may(role, "grant"): return "role"
        if not v or v["yes"] or v["stopped"]: return "view"
        if v["by"] == who: return "same_person"
        v["yes"], v["until"] = who, at + v["days"] * 1440
        return ""

    def stop(self, role, view_id):
        v = self.all.get(view_id)
        if not may(role, "grant"): return "role"
        if not v or v["stopped"]: return "view"
        v["stopped"] = True
        return ""

    def state(self, view_id, at):
        v = self.all[view_id]
        return "stopped" if v["stopped"] else "waiting" if not v["yes"] else "open" if at < v["until"] else "ended"

    def look(self, view_id, cases, at):
        """What the regulator sees, or None when the view is not open. Every look is kept. cases: closed ones of the review desk with their
        country. No line says who decided, about whom, or in which words."""
        if view_id not in self.all or self.state(view_id, at) != "open": return None
        v = self.all[view_id]
        v["looks"].append(at)
        return self.lines(v, cases)

    @staticmethod
    def lines(v, cases):
        got = [{"case": c["id"], "topic": c["topic"], "service": c["service"], "opened": c["at"] // 1440, "closed": c["closed"] // 1440,
                "outcome": c["outcome"], "reason": c["looks"][-1]["reason"], "people": len(c["looks"]), "changed": c["changed"]}
               for c in cases if c["closed"] and c["country"] == v["country"] and c["topic"] in v["topics"] and v["since"] <= c["closed"] // 1440 <= v["to"]]
        return sorted(got, key=lambda x: (x["closed"], x["case"]))


# ---- the yearly report
def small(n):
    """A number that may be shown, or None for "fewer than 5"."""
    return None if 0 < n < R["report"]["hide_below"] else n


def shown(rows):
    """{name: number} beside a total everyone can see: when only one number is hidden it could be worked out, so the next smallest goes too."""
    out = {k: small(n) for k, n in rows.items()}
    hidden = [k for k in out if out[k] is None]
    rest = sorted((k for k in out if out[k]), key=lambda k: (out[k], k))
    if len(hidden) == 1 and rest: out[rest[0]] = None
    return out


def report(year, x):
    """x: checks {group: {passed, not_passed, look}}, wrong {asked, changed, in_time}, stolen, authority {country: {received, answered,
    refused}}, fairness {looked, mended}. Everything in it may be read by anyone."""
    checks = {g: shown({k: x["checks"].get(g, {}).get(k, 0) for k in ("passed", "not_passed", "look")}) for g in R["report"]["groups"] if sum(x["checks"].get(g, {}).values())}
    a = x["authority"]
    total = {k: small(sum(c[k] for c in a.values())) for k in ("received", "answered", "refused")}
    return {"year": year, "checks": checks, "wrong": {k: small(x["wrong"][k]) for k in ("asked", "changed", "in_time")}, "stolen": small(x["stolen"]),
            "authority": {"total": total, "countries": shown({c: a[c]["received"] for c in sorted(a) if a[c]["received"]})}, "fairness": dict(x["fairness"])}


class Reports:
    """A draft becomes public with two people's yes, and is never changed: a correction is a new edition with its reason."""
    def __init__(self):
        self.drafts, self.public = {}, []

    def draft(self, role, year, x, day, reason=""):
        if not may(role, "report"): return "role"
        n = sum(1 for p in self.public if p["report"]["year"] == year)
        if n and not reason.strip(): return "reason"
        if day < R_day(year + 1): return "year"
        self.drafts[year] = {"report": report(year, x), "edition": n + 1, "reason": reason.strip(), "yes": []}
        return ""

    def approve(self, role, who, year, day):
        d = self.drafts.get(year)
        if not may(role, "report"): return "role"
        if not d: return "year"
        if who in d["yes"]: return "same_person"
        d["yes"].append(who)
        if len(d["yes"]) < R["report"]["approvals"]: return "more"
        self.public.append({"report": d["report"], "edition": d["edition"], "reason": d["reason"], "day": day})
        del self.drafts[year]
        return ""

    def due(self, day):
        """The year that is over and has no report yet, or 0."""
        y = 1970
        while R_day(y + 1) <= day: y += 1
        return 0 if any(p["report"]["year"] == y - 1 for p in self.public) else y - 1


def R_day(year):
    """The first day of a year, in days since 1970."""
    y = year - 1
    return (year - 1970) * 365 + (y // 4 - y // 100 + y // 400) - 477
