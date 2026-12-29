"""LynkJobs' paid work in the cloud (build section 8B; rules in catalog/jobs.v1.json freelance, shift and agency): the Python twin of
ts/src/jobwork.ts on core/jobs.py. contract/vectors/jobwork.v1.json decides when the two disagree (tools/jobwork_vectors.py). LynkOmni never
holds the money: a licensed provider does, and only its answer, written by the cloud, counts. Whole minor units, whole seconds."""
import copy
import re

from core.jobs import APPLY, JOB, JOBS, add, contact, day_ok, days, no, whole, yes

FREE, SHIFT, REVIEWS = JOBS["freelance"], JOBS["shift"], JOBS["reviews"]
CUR = re.compile(r"[A-Z]{3}")


def part(n, num, den):
    """Half away from nothing, once."""
    return (n * num * 2 + den) // (den * 2)


def minutes(x): return (x["to"] - x["from"]) // 60


class Work:
    """H: core.jobs.Jobs or what looks like it. share_bp: LynkOmni's share, only from services/billing.py. ask(d) hands a money step to the licensed provider."""
    KEPT = ("briefs", "bids", "works", "shifts", "takes", "held", "yesses")

    def __init__(s, H, share_bp, ask=lambda d: None, told=lambda *a: None):
        s.H, s.share_bp, s.ask, s.told = H, share_bp, ask, told
        s.briefs, s.bids, s.works, s.shifts, s.takes, s.held, s.yesses = [], [], [], [], [], [], []

    # ---- a piece of work somebody needs
    def need(s, client, d):
        if not d["what"].strip(): return no("what")
        if contact(d["what"]): return no("contact")
        if not CUR.fullmatch(d["currency"]): return no("pay")
        if not day_ok(d["last"]) or d["last"] < s.H.today(): return no("last")
        i = s.H.next("b"); s.briefs.append({"id": i, "client": client, "what": d["what"].strip(), "currency": d["currency"], "last": d["last"], "open": True}); return yes(id=i)

    def _brief(s, i): return next((b for b in s.briefs if b["id"] == i), None)
    def bid(s, worker, brief, amount, words):
        b = s._brief(brief)
        if not b or not b["open"] or b["last"] < s.H.today(): return no("closed")
        if b["client"] == worker: return no("own_work")
        if not whole(amount, 1): return no("amount")
        if contact(words): return no("contact")
        if any(x["brief"] == brief and x["worker"] == worker and x["state"] == "open" for x in s.bids): return no("twice")
        i = s.H.next("q"); s.bids.append({"id": i, "brief": brief, "worker": worker, "amount": amount, "words": words.strip(), "state": "open"}); return yes(id=i)

    def offers(s, who, brief):
        """The client sees every offer; a worker sees only their own."""
        b = s._brief(brief); return [dict(x) for x in s.bids if x["brief"] == brief and (b["client"] == who or x["worker"] == who)] if b else []

    def take_bid(s, client, i):
        q = next((x for x in s.bids if x["id"] == i), None); b = q and s._brief(q["brief"])
        if not b or b["client"] != client: return no("not_yours")
        if not b["open"] or q["state"] != "open": return no("closed")
        r = s.agree(client, client, q["worker"], {"what": b["what"], "currency": b["currency"], "parts": [{"name": b["what"], "amount": q["amount"], "due": None}], "lookDays": FREE["look_days"]})
        if not r["ok"]: return r
        b["open"] = False
        for x in s.bids:
            if x["brief"] == b["id"] and x["state"] == "open":
                x["state"] = "taken" if x is q else "no"
                if x is not q: s.told(x["worker"], "bid_no", b["id"])
        return r

    # ---- the agreement, on one version
    @staticmethod
    def _bad(t):
        if not t["what"].strip() or not CUR.fullmatch(t["currency"]): return "what"
        if not t["parts"] or len(t["parts"]) > FREE["milestones_most"] or any(not p["name"].strip() or not whole(p["amount"], 1) or (p["due"] is not None and not day_ok(p["due"])) for p in t["parts"]): return "parts"
        return None if whole(t["lookDays"], 3) and t["lookDays"] <= 30 else "days"
    def _mile(s, p): return {"name": p["name"].strip(), "amount": p["amount"], "fee": part(p["amount"], s.share_bp, 10_000), "due": p["due"], "state": "planned", "delivered": None, "note": "", "asked": None, "told": [], "toWorker": 0}

    def agree(s, by, client, worker, t):
        if client == worker: return no("own_work")
        if by not in (client, worker): return no("not_yours")
        bad = s._bad(t)
        if bad: return no(bad)
        i = s.H.next("f"); s.works.append({"id": i, "client": client, "worker": worker, "terms": copy.deepcopy(t), "version": 1, "yes": {"client": int(by == client), "worker": int(by == worker)}, "state": "asked", "miles": [s._mile(p) for p in t["parts"]], "ratings": [], "ended": None}); return yes(id=i)

    def work(s, i): return next((w for w in s.works if w["id"] == i), None)
    def yes(s, by, i, version):
        """A yes to the version on the screen; a changed version needs both again."""
        w = s.work(i)
        if not w or by not in (w["client"], w["worker"]): return no("not_yours")
        if version != w["version"]: return no("changed")
        w["yes"]["client" if by == w["client"] else "worker"] = version
        if w["yes"]["client"] == w["yes"]["worker"] == version and w["state"] == "asked": w["state"] = "agreed"
        return yes(id=i)

    def alter(s, by, i, t):
        """New parts or days. What is already held, delivered or paid stays as it was agreed."""
        w = s.work(i)
        if not w or by not in (w["client"], w["worker"]): return no("not_yours")
        if w["state"] == "ended": return no("ended")
        bad = s._bad(t); busy = lambda m: m["state"] != "planned" or m["asked"]  # noqa: E731
        if bad: return no(bad)
        if t["currency"] != w["terms"]["currency"] and any(busy(m) for m in w["miles"]): return no("pay")
        n = next((k for k, m in enumerate(w["miles"]) if not busy(m)), len(w["miles"]))
        if len(t["parts"]) < n or any(t["parts"][k]["amount"] != m["amount"] or t["parts"][k]["name"].strip() != m["name"] for k, m in enumerate(w["miles"][:n])): return no("held")
        if any(busy(m) for m in w["miles"][n:]): return no("held")
        w["terms"] = copy.deepcopy(t); w["version"] += 1; w["yes"] = {"client": w["version"] if by == w["client"] else 0, "worker": w["version"] if by == w["worker"] else 0}; w["state"] = "asked"; w["miles"] = w["miles"][:n] + [s._mile(p) for p in t["parts"][n:]]; return yes(id=i)

    # ---- the parts and their money
    def _at(s, i, k): w = s.work(i); return w, (w["miles"][k] if w and whole(k) and k < len(w["miles"]) else None)
    def _step(s, w, k, what, amount, fee): w["miles"][k]["asked"] = what; s.ask({"work": w["id"], "part": k, "what": what, "amount": amount, "fee": fee, "currency": w["terms"]["currency"]})

    def hold(s, by, i, k):
        """The client pays a part to the provider before its work starts: the whole amount for the worker, and LynkOmni's share on top."""
        w, m = s._at(i, k)
        if not m or by != w["client"]: return no("not_yours")
        if w["state"] != "agreed": return no("not_agreed")
        if m["state"] != "planned" or m["asked"]: return no("held")
        s._step(w, k, "hold", m["amount"], m["fee"]); return yes(n=m["amount"] + m["fee"])

    def answer(s, i, k, what, ok):
        """Only the provider's answer, written by the cloud; a repeat changes nothing."""
        w, m = s._at(i, k)
        if not m or m["asked"] != what: return no("nothing_waiting")
        m["asked"] = None
        if not ok: s.told(w["client"], "money_failed", i); return yes()
        argued = m["state"] == "argued"
        if what == "hold": m["state"] = "held"; s.told(w["worker"], "held", i)
        elif what == "release":
            if m["state"] == "accepted": m["toWorker"] = m["amount"]
            m["state"] = "settled" if argued else "released"; s.told(w["worker"], "paid", i)
        else: m["state"] = "settled" if argued else "returned"
        if all(x["state"] in ("released", "settled", "returned") for x in w["miles"]) and w["state"] == "agreed": w["state"] = "ended"; w["ended"] = s.H.today()
        return yes()

    def deliver(s, by, i, k, note):
        w, m = s._at(i, k)
        if not m or by != w["worker"]: return no("not_yours")
        if m["asked"] or m["state"] not in ("held", "changes"): return no("not_held")
        if not note.strip(): return no("words")
        m.update(state="delivered", delivered=s.H.today(), note=note.strip(), told=[]); s.told(w["client"], "delivered", i); return yes()

    def accept(s, by, i, k):
        w, m = s._at(i, k)
        if not m or by != w["client"]: return no("not_yours")
        if m["state"] != "delivered": return no("not_delivered")
        m["state"] = "accepted"; s._step(w, k, "release", m["amount"], m["fee"]); return yes()

    def changes(s, by, i, k, words):
        w, m = s._at(i, k)
        if not m or by != w["client"]: return no("not_yours")
        if m["state"] != "delivered": return no("not_delivered")
        if not words.strip(): return no("reason")
        m.update(state="changes", note=words.strip(), delivered=None); s.told(w["worker"], "changes", i); return yes()

    def tick(s):
        """Once a day: reminds a silent client, and after the days both agreed to lets the provider release on the client's own standing yes."""
        t, reminded, released = s.H.today(), 0, 0
        for w in s.works:
            look = w["terms"]["lookDays"]
            for k, m in enumerate(w["miles"]):
                if m["state"] != "delivered" or not m["delivered"] or m["asked"]: continue
                d = days(m["delivered"], t)
                for r in [max(1, x * look // FREE["look_days"]) for x in FREE["remind_days"]]:
                    if d >= r and r not in m["told"]:
                        m["told"].append(r)
                        if d < look: reminded += 1; s.told(w["client"], "look", w["id"])
                if d >= look: m["state"] = "accepted"; released += 1; s._step(w, k, "release", m["amount"], m["fee"])
        return {"reminded": reminded, "released": released}

    def argue(s, by, i, k, words):
        w, m = s._at(i, k)
        if not m or by not in (w["client"], w["worker"]): return no("not_yours")
        if m["asked"] or m["state"] not in ("held", "delivered", "changes"): return no("not_held")
        if not words.strip(): return no("reason")
        m["state"] = "argued"; m["note"] = words.strip(); s.told(w["worker"] if by == w["client"] else w["client"], "argued", i); return yes()

    def settle(s, i, k, d):
        """Both agree, or a named person at the provider decides: the worker's part and the client's add up to the whole."""
        w, m = s._at(i, k)
        if not m or m["state"] != "argued" or m["asked"]: return no("nothing_waiting")
        if not whole(d["toWorker"]) or d["toWorker"] > m["amount"]: return no("amount")
        if not d["provider"] and not (d["client"] and d["worker"]): return no("both")
        m["toWorker"] = d["toWorker"]; m["fee"] = part(d["toWorker"], s.share_bp, 10_000)
        s._step(w, k, "release" if d["toWorker"] else "return", d["toWorker"] or m["amount"], m["fee"] if d["toWorker"] else 0); return yes(n=m["amount"] - d["toWorker"])

    def give_back(s, by, i, k):
        w, m = s._at(i, k)
        if not m or by != w["worker"]: return no("not_yours")
        if m["asked"] or m["state"] not in ("held", "changes"): return no("not_held")
        s._step(w, k, "return", m["amount"], 0); return yes()

    def sums(s, i):
        """For the worker and the client: what is held, paid and still to come, always adding up to the whole."""
        r = {"whole": 0, "held": 0, "paid": 0, "back": 0, "planned": 0}
        for m in s.work(i)["miles"]:
            r["whole"] += m["amount"]
            if m["state"] in ("released", "settled"): r["paid"] += m["toWorker"]; r["back"] += m["amount"] - m["toWorker"]
            else: r[{"planned": "planned", "returned": "back"}.get(m["state"], "held")] += m["amount"]
        return r

    def rate(s, by, i, stars, words=""):
        w = s.work(i)
        if not w or by not in (w["client"], w["worker"]): return no("not_yours")
        if w["state"] != "ended" or not any(m["toWorker"] > 0 for m in w["miles"]): return no("not_ended")
        side = "client" if by == w["client"] else "worker"
        if any(r["by"] == side for r in w["ratings"]) or days(w["ended"], s.H.today()) > REVIEWS["days"]: return no("too_late")
        if not whole(stars, 1) or stars > REVIEWS["most"]: return no("marks")
        if contact(words): return no("contact")
        w["ratings"].append({"by": side, "stars": stars, "words": words.strip(), "day": s.H.today()}); return yes()
    def ratings(s, i):
        """Both at once: when both wrote, or when the days passed."""
        w = s.work(i); return [dict(r) for r in w["ratings"]] if w and w["ended"] and (len(w["ratings"]) == 2 or days(w["ended"], s.H.today()) > REVIEWS["days"]) else []

    # ---- day and shift work
    def add_shift(s, by, org, d):
        if not s.H.may(by, org, JOB["approve"]): return no("not_allowed")
        if not s.H.org(org)["checked"]: return no("not_checked")
        if not d["what"].strip(): return no("what")
        if contact(d["what"]): return no("contact")
        if not whole(d["from"]) or not whole(d["to"]) or d["from"] <= s.H.now() or d["to"] <= d["from"] or d["to"] - d["from"] > SHIFT["most_minutes"] * 60: return no("times")
        if not whole(d["pay"], 1) or not CUR.fullmatch(d["currency"]) or d["way"] not in SHIFT["ways"]: return no("pay")
        late = d.get("lateOff") or 0
        if not whole(d["places"], 1) or not whole(late) or late > 10_000: return no("places")
        i = s.H.next("h"); s.shifts.append({"id": i, "org": org, "by": by, "what": d["what"].strip(), **{k: d[k] for k in ("from", "to", "pay", "per", "currency", "way", "places")}, "lateOff": late, "off": None}); return yes(id=i)

    def shift(s, i): return next((x for x in s.shifts if x["id"] == i), None)
    def _holds(s, i): return [x for x in s.takes if x["shift"] == i and x["state"] not in ("back", "off")]
    def _take(s, i, person, *states): return next((x for x in s.takes if x["shift"] == i and x["person"] == person and (not states or x["state"] in states)), None)

    def take(s, person, i):
        """The first who takes a place has it. Never two at once, nor without the rest between."""
        x = s.shift(i)
        if not x or x["off"] is not None or x["from"] <= s.H.now(): return no("closed")
        if any(p["id"] == person and p["org"] == x["org"] and p["role"] in JOB["approve"] for p in s.H.staff): return no("own_work")
        mine = [s.shift(k["shift"]) for k in s.takes if k["person"] == person and k["state"] not in ("back", "off")]
        if any(m["id"] == i for m in mine): return no("twice")
        if len(s._holds(i)) >= x["places"]: return no("full")
        if any(m["from"] < x["to"] and x["from"] < m["to"] for m in mine): return no("busy")
        if any((m["from"] - x["to"] if m["from"] >= x["to"] else x["from"] - m["to"]) < SHIFT["rest_minutes"] * 60 for m in mine): return no("rest")
        s.takes.append({"shift": i, "person": person, "at": s.H.now(), "state": "taken", "org": None, "mine": None, "minutes": None, "due": 0, "paid": "none", "why": ""}); return yes(id=i)

    def leave(s, person, i):
        x, k = s.shift(i), s._take(i, person, "taken")
        if not x or not k: return no("not_yours")
        if x["from"] <= s.H.now(): return no("too_late")
        k["state"] = "back"; return yes()

    def call_off(s, by, i):
        """The business calls it off. Late, each person still gets the part of the pay the business promised for that."""
        x = s.shift(i)
        if not x or not s.H.may(by, x["org"], JOB["approve"]): return no("not_allowed")
        if x["off"] is not None or x["to"] <= s.H.now(): return no("closed")
        x["off"] = s.H.now(); late = x["from"] - x["off"] < SHIFT["late_off_minutes"] * 60
        for k in s._holds(i):
            if k["state"] != "taken": continue
            k["state"] = "off"
            if late and x["lateOff"]: k["due"] = part(s._whole(x, minutes(x)), x["lateOff"], 10_000)
            s.told(k["person"], "shift_off_late" if late else "shift_off", i)
        return yes()
    @staticmethod
    def _whole(x, n): return x["pay"] if x["per"] == "shift" else part(x["pay"], n, 60)

    def worked(s, by, i, person, a, b):
        """Each side writes when the work began and ended. The same on both sides settles it; a difference waits for a person."""
        x, k = s.shift(i), s._take(i, person)
        if not x or not k or k["state"] not in ("taken", "argued"): return no("not_yours")
        if not whole(a) or not whole(b) or b <= a or b > s.H.now() or b - a > SHIFT["most_minutes"] * 60 or a >= x["to"] or b <= x["from"]: return no("times")
        mine = by == person
        if not mine and not s.H.may(by, x["org"], JOB["approve"]): return no("not_allowed")
        k["mine" if mine else "org"] = {"from": a, "to": b}
        if k["mine"] and k["org"]:
            if minutes(k["mine"]) == minutes(k["org"]): s._fix(k, x, minutes(k["mine"]))
            else: k["state"] = "argued"
        return yes()
    def _fix(s, k, x, n): k["minutes"] = n; k["due"] = s._whole(x, n); k["state"] = "worked"

    def settle_time(s, by, i, person, n, why):
        """A difference is settled by an owner of the business with a reason, never below what the business itself wrote down."""
        x, k = s.shift(i), s._take(i, person, "argued")
        if not x or not k: return no("nothing_waiting")
        if not s.H.may(by, x["org"], ["owner"]): return no("not_allowed")
        if not why.strip(): return no("reason")
        a, b = minutes(k["mine"]), minutes(k["org"])
        if not whole(n, 1) or n < min(a, b) or n < b or n > max(a, b): return no("times")
        k["why"] = why.strip(); s._fix(k, x, n); s.told(person, "time_settled", i); return yes()

    def pay(s, by, i, person):
        x, k = s.shift(i), s._take(i, person)
        if not x or not k or not s.H.may(by, x["org"], JOB["approve"]): return no("not_allowed")
        if not k["due"] or k["state"] not in ("worked", "off") or k["paid"] != "none": return no("nothing_waiting")
        k["paid"] = "sent"; s.told(person, "cash_came" if x["way"] == "cash" else "pay_sent", i); return yes(n=k["due"])

    def came(s, by, i, person, ok=True):
        """Cash counts once the worker says it came; the provider's way only on its own answer."""
        x, k = s.shift(i), s._take(i, person)
        if not x or not k or k["paid"] != "sent": return no("nothing_waiting")
        if by != (person if x["way"] == "cash" else "provider"): return no("not_yours")
        k["paid"] = "confirmed" if ok else "none"
        if ok and k["state"] == "worked": k["state"] = "paid"
        return yes()

    # ---- agencies
    def say_yes(s, person, agency, job):
        """The person's own yes to one agency for one job."""
        if not (s.H.org(agency) or {}).get("agency") or not s.H.job(job): return no("what")
        x = {"person": person, "agency": agency, "job": job}
        if x not in s.yesses: s.yesses.append(x)
        return yes()

    def forward(s, by, agency, job, person, gave, answers):
        """An agency puts a person forward: only with that yes, and only while no other agency holds them for that business."""
        j, t = s.H.job(job), s.H.today()
        if not j or not s.H.may(by, agency, APPLY["decide"]): return no("not_allowed")
        o = s.H.org(agency)
        if not o or not o["agency"] or not o["checked"]: return no("not_checked")
        if {"person": person, "agency": agency, "job": job} not in s.yesses: return no("no_yes")
        h = next((x for x in s.held if x["client"] == j["org"] and x["person"] == person and x["until"] >= t), None)
        if h and h["agency"] != agency: return no("held_by_other")
        r = s.H.apply(person, job, gave, answers, way="agency", agency=agency)
        if r["ok"] and not h: s.held.append({"agency": agency, "client": j["org"], "person": person, "until": add(t, JOBS["agency"]["hold_days"])})
        return r

    def save(s): return copy.deepcopy({k: getattr(s, k) for k in s.KEPT})
    def load(s, x):
        for k in s.KEPT: setattr(s, k, copy.deepcopy(x[k]))
        return s
