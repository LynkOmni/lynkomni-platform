"""LynkCheck's flows and cases in the cloud (CHECK UPDATE, blueprint 117.4, 117.5, 117.6 and 117.9; section 7), on core/checkcases.py.

- Nothing starts before the person agreed to this asker, this purpose and these steps; stopping, withdrawing and disputing are always theirs.
- A partner's answer is written by the cloud alone, once: a late one of a partner that was replaced changes nothing and costs nobody anything.
- A sensitive step never fails a person by itself, and nobody decides a case they asked for, are the subject of, or already decided.
- A business sees results, never a document; every look is written down, refused ones too. Events carry the record's id and never who it is about.
- LynkOmni pays nothing: the partner's price and LynkOmni's share are shown first and carried by whoever the business set."""
import hashlib
import time
import uuid

from core import checkcases as K
from core import checks as CK
from core import regions
from services import billing

C = K.CASES
SHARE = billing.SERVICE_FEES[C["fee"]["share"]]
NATIVE = ("passed", "failed", "unclear")


def _now(n): return int(time.time() if n is None else n)
def _month(t): return time.strftime("%Y-%m", time.gmtime(t))
def plan_told(p, m, what, before, after, most, t):
    """The owner hears once when each line of the plan is crossed; nothing already started stops."""
    if not most: return
    for line in CK.REGISTER["plan_told_percent"]:
        if before * 100 < line * most <= after * 100: p.flow.metric("check_plan_use", m, {"what": what, "percent": line, "used": after, "most": most}, f"{_month(t)}:{what}:{line}:{most}", now=t)


class CheckCases:
    def __init__(s, platform):
        s.p = platform
        s.flows, s.cases, s.requests = {}, {}, {}
        s.partners, s.down = {}, set()               # country -> [{name, prices: {step: cents}}], in the order they are tried
        s.rules = {}                                 # (country, step) -> {allowed, keep_months, source, lawyer, at}: only what a lawyer reviewed
        s.good = {}                                  # (person, step) -> {check, at, until}: the person's own passed checks, reused only with their yes
        s.caps, s.fees, s.counted, s.asked, s.looks = {}, [], {}, {}, []; s.open, s.month, s.marked, s.untold, s.board = {}, {}, {}, {}, {}          # what is set aside for open requests, and what a business paid in a month

    def _signal(s, m, type_, payload, t): s.p.cloud.write(m, type_, payload, now=t)
    @staticmethod
    def _role(role, what):
        if role not in C["roles"][what]: raise PermissionError(f"not for this role: {what}")

    # ---- what LynkOmni and its partners set
    def confirm_rule(s, country, step, allowed, source, lawyer, keep_months=0, now=None):
        """A country's rule counts only with its source and the lawyer who reviewed it; until then a step the law decides is not offered there."""
        if not source or not lawyer: raise ValueError("a rule needs its source and who reviewed it")
        s.rules[(country, step)] = {"allowed": bool(allowed), "keep_months": keep_months, "source": source, "lawyer": lawyer, "at": _now(now)}

    def add_partner(s, name, country, prices):
        """A signed partner for a country (the Partner Hub): the price of each step it does, in US cents."""
        if any(x not in K.STEPS or not K.STEPS[x]["partner"] for x in prices): raise ValueError("unknown partner step")
        for v in prices.values(): K.fee(v, SHARE)
        s.partners.setdefault(country, []).append({"name": name, "prices": dict(prices)})

    def _doing(s, several, country, step):
        """Who can do this step here, in order; from the plan that has it, the next one takes over when the first is down."""
        got = [p for p in s.partners.get(country, []) if step in p["prices"]] if regions.enabled(country, K.STEPS[step]["service"]) else []
        return got if several else got[:1]

    # ---- flows
    def set_flow(s, m, role, flow, flow_id=None):
        s._role(role, "set"); why = K.flow_problem(flow)
        if why: raise ValueError(why)
        old = s.flows.get(flow_id); most = s.p.billing.entitlement(m, "lynkcheck")["flows"]
        if flow_id and (not old or old["merchant"] != m): raise ValueError("unknown flow")
        if flow.get("more") and not s.p.billing.entitlement(m, "lynkcheck")["risk_levels_compare_partners"]: raise PermissionError("a higher plan asks more steps at a higher level")
        if not old and most is not None and sum(f["merchant"] == m for f in s.flows.values()) >= most: raise PermissionError("plan_limit")
        fid = flow_id or uuid.uuid4().hex; s.flows[fid] = {**flow, "merchant": m, "version": (old["version"] if old else 0) + 1}; return fid

    def from_template(s, m, role, name, payer="business", keep_months=12): return s.set_flow(m, role, {"name": name, "steps": list(C["templates"][name]), "keep_months": keep_months, "payer": payer})

    def drop_flow(s, m, role, flow_id):
        """A flow the business no longer uses; checks already asked keep their own steps to the end."""
        s._role(role, "set")
        if (s.flows.get(flow_id) or {}).get("merchant") != m: raise ValueError("unknown flow")
        del s.flows[flow_id]

    def set_cap(s, m, role, cents):
        s._role(role, "set")
        if not s.p.billing.entitlement(m, "lynkcheck")["spending_cap"]: raise PermissionError("a higher plan has a spending cap")
        s.caps[m] = K.fee(cents, 0)[0]

    # ---- asking
    def ask(s, m, actor, role, flow_id, subject, country, purpose, branch=None, signs=(), marks=None, key=None, now=None, lang="en"):
        """A new case that waits for the person's yes, or why not. `marks`: digests of the device, number or face, kept only inside this business."""
        s._role(role, "ask"); t = _now(now); f = s.flows.get(flow_id)
        if not f or f["merchant"] != m: raise ValueError("unknown flow")
        if not str(purpose).strip(): raise ValueError("say why, so the person can decide")
        if key is not None and (m, key) in s.asked: return s._told(s.asked[(m, key)])
        plan = s.p.billing.entitlement(m, "lynkcheck"); several = plan["risk_levels_compare_partners"]; lvl = K.level(signs); steps, left, soon = {}, [], []
        for x in K.steps_for(f, country, lvl):
            st, r = K.STEPS[x], s.rules.get((country, x))
            if st.get("law") and r and not r["allowed"]: left.append(x); continue                                     # the law forbids it here: never asked, and said so
            if (st.get("law") and not r) or (st["partner"] and not s._doing(several, country, x)): soon.append(x); continue
            price = K.fee(max(p["prices"][x] for p in s._doing(several, country, x)), SHARE) if st["partner"] else (0, 0, 0)          # the most it can cost, so a second partner never costs more than was shown
            steps[x] = {"state": "waiting", "result": "waiting", "price": price[0], "share": price[1], "most": price[2], "partner": None, "request": None, "reused": False}
        if soon: return {"refused": "coming_soon", "steps": soon}
        if not steps: return {"refused": "not_allowed_here", "steps": left}
        most = plan["cases_per_month"]; k = (m, _month(t))
        if most is not None and s.counted.get(k, 0) >= most: raise PermissionError("plan_limit")
        s.counted[k] = s.counted.get(k, 0) + 1; plan_told(s.p, m, "cases", s.counted[k] - 1, s.counted[k], most, t); cid = s.p.ids.assign("VER", uuid.uuid4().hex)
        s.cases[cid] = {"merchant": m, "flow": flow_id, "flow_name": f["name"], "version": f["version"], "payer": f["payer"], "keep_months": f["keep_months"], "subject": subject, "country": country, "purpose": str(purpose).strip(), "asker": actor, "branch": branch,
                        "level": lvl, "several": several, "signs": sorted(set(signs)), "marks": dict(marks or {}), "steps": steps, "left_out": left, "state": "asked", "at": t, "moved": t, "consent": None, "decisions": [], "disputes": [], "delete_at": None, "told_quiet": False, "review_by": None, "up": 0, "lang": lang, "quiet_days": f.get("quiet_days") or C["inactive_days"]}
        for k2, v in (marks or {}).items():
            if f"shared_{k2}" not in C["signs"]: raise ValueError("unknown mark")
            s.marked.setdefault((m, k2, v), set()).add(cid)
        if key is not None: s.asked[(m, key)] = cid
        s._signal(m, "CheckRequested", {"check": cid, "steps": list(steps)}, t); s.tell(cid, "check_request", "asked", t, {"asks": s.p.market.shop_name(m), "purpose": str(purpose).strip()}); return s._told(cid)

    def _told(s, cid):
        """What the person is shown before they say yes."""
        c = s.cases[cid]; f = sum(x["price"] + x["share"] for x in c["steps"].values() if not x["reused"])
        return {"check": cid, "asks": s.p.market.shop_name(c["merchant"]), "purpose": c["purpose"], "steps": list(c["steps"]), "left_out": c["left_out"], "keep_months": c["keep_months"], "sees": C["roles"]["see"], "payer": c["payer"], "fee_cents": f if c["payer"] == "person" else 0,
                "can_reuse": [x for x in c["steps"] if s._good(c["subject"], x, c["at"])]}

    def _case(s, cid, m=None, person=None):
        c = s.cases.get(cid)
        if not c or (m is not None and c["merchant"] != m) or (person is not None and c["subject"] != person): raise ValueError("unknown check")
        return c

    def _move(s, cid, to, t):
        c = s.cases[cid]
        if not K.may_move(c["state"], to): raise ValueError("not_now")
        c["state"], c["moved"], c["told_quiet"] = to, t, False
        if to == "review": c["review_by"], c["up"] = t + C["review"]["answer_hours"] * 3600, 0
        elif c.get("parent"): s._child(cid, t)

    # ---- the person's side
    def _good(s, person, step, t):
        g = s.good.get((person, step)); return g if g and g["until"] > t else None

    def agree(s, person, cid, reuse=(), fee_seen=0, now=None):
        """The person's yes to this asker, purpose and steps; `reuse`: which of their own passed checks to show again."""
        c, t = s._case(cid, person=person), _now(now)
        if c["state"] != "asked": raise ValueError("not_now")
        mine = {x: s._good(person, x, t) for x in reuse}
        if any(x not in c["steps"] or not g for x, g in mine.items()): raise ValueError("this check cannot be used again")
        due = sum(x["price"] + x["share"] for k, x in c["steps"].items() if k not in mine) if c["payer"] == "person" else 0
        if due != fee_seen: raise ValueError("fee_changed")
        c["consent"] = {"at": t, "purpose": c["purpose"], "steps": list(c["steps"]), "keep_months": c["keep_months"], "reuse": sorted(mine)}; s._move(cid, "running", t)
        for x, g in mine.items(): c["steps"][x].update(state="done", result="passed", reused=True, until=g["until"], price=0, share=0)
        for x in c["steps"]: s._begin(cid, x, t)
        s._settle(cid, t); return c["state"]

    def refuse(s, person, cid, now=None): s._case(cid, person=person); s._move(cid, "refused", _now(now))

    def not_me(s, person, cid, now=None):
        """I did not start this check: it stops at once and goes to the safety desk; what a partner still sends back is dropped."""
        c, t = s._case(cid, person=person), _now(now); s._move(cid, "stopped", t); s._end(cid, t); s._signal(c["merchant"], "CheckStoppedByPerson", {"check": cid}, t); s.p.flow.user_action(c["merchant"], "not_my_check", {"check": cid}, now=t)

    def withdraw(s, person, cid, now=None):
        """The business sees nothing more from now on; the data goes now, or when the law's time ends where it must be kept."""
        c, t = s._case(cid, person=person), _now(now); s._move(cid, "withdrawn", t); s._end(cid, t); s._signal(c["merchant"], "CheckConsentWithdrawn", {"check": cid, "delete_day": c["delete_at"] // 86400}, t); return c["delete_at"]

    def _end(s, cid, t):
        c = s.cases[cid]
        s._unmark(cid); keep = max([s.rules.get((c["country"], x), {}).get("keep_months", 0) for x, v in c["steps"].items() if v["state"] == "done"] or [0]); c["delete_at"] = c["at"] + keep * K.MONTH if keep else t

    def _unmark(s, cid):
        c = s.cases[cid]
        for k, v in c["marks"].items(): s.marked.get((c["merchant"], k, v), set()).discard(cid)
        c["marks"] = {}

    def dispute(s, person, cid, words, now=None):
        """That is wrong: someone who did not decide it looks again, and the answer comes with its reason."""
        c, t = s._case(cid, person=person), _now(now)
        if c["state"] not in ("not_passed", "passed"): raise ValueError("not_now")
        if not str(words).strip(): raise ValueError("say what is wrong")
        s._move(cid, "review", t); c["review_by"] = t + C["review"]["dispute_hours"] * 3600; c["disputes"].append({"at": t, "words": str(words).strip()[:1000], "answer": None}); s._signal(c["merchant"], "CheckDisputeOpened", {"check": cid}, t)

    def mine(s, person, now=None):
        """My checks: who asked, why, the result, who looked and when it ends."""
        t = _now(now); return [{"check": i, "asks": s.p.market.shop_name(c["merchant"]), "purpose": c["purpose"], "state": c["state"], "steps": {x: v["result"] for x, v in c["steps"].items()}, "decided": [d["reason"] for d in c["decisions"]], "disputes": [d["answer"] for d in c["disputes"]],
                                "looks": sum(l["check"] == i and l["seen"] for l in s.looks), "kept_until": c["delete_at"]} for i, c in s.cases.items() if c["subject"] == person and not (c["delete_at"] is not None and c["delete_at"] <= t)]

    def forget(s, person, cid, now=None):
        """The person deletes a finished check: gone now, or locked until the day the law lets it go."""
        c, t = s._case(cid, person=person), _now(now)
        if c["state"] in ("asked", "running", "review"): raise ValueError("not_now")
        s._end(cid, t); s.tick(t); return c["delete_at"] if c["delete_at"] > t else None

    # ---- the steps
    def _begin(s, cid, x, t, approved=False):
        """Starts a partner step at the first partner that is up; above the business's cap it waits for a yes."""
        c = s.cases[cid]; st = c["steps"][x]; m = c["merchant"]
        if c["state"] != "running" or st["state"] not in ("waiting", "queued", "needs_yes") or not K.STEPS[x]["partner"]: return
        up = [p for p in s._doing(c["several"], c["country"], x) if (p["name"], c["country"]) not in s.down and K.fee(p["prices"][x], SHARE)[2] <= st["most"]]
        if not up: st["state"] = "queued"; return
        price, share, whole = K.fee(up[0]["prices"][x], SHARE)
        if c["payer"] == "business" and m in s.caps and not approved and s.spent(m, t) + s.open.get(m, 0) + whole > s.caps[m]:
            st["state"] = "needs_yes"; s.p.flow.metric("check_partner_spend", m, {"check": cid, "cap": s.caps[m], "spent": s.spent(m, t)}, f"{_month(t)}:{s.caps[m]}", now=t); return
        r = uuid.uuid4().hex; s.requests[r] = {"check": cid, "step": x, "partner": up[0]["name"], "country": c["country"], "merchant": m, "payer": c["payer"], "price": price, "share": share, "live": True}
        if c["payer"] == "business": s.open[m] = s.open.get(m, 0) + whole
        st.update(state="sent", partner=up[0]["name"], request=r, price=price, share=share)

    def _shut(s, r):
        """A request is over: what was set aside for it is free again."""
        r["live"] = False
        if r["payer"] == "business": s.open[r["merchant"]] -= r["price"] + r["share"]

    def spent(s, m, now=None): return s.month.get((m, _month(_now(now))), 0)

    def approve_spend(s, m, actor, role, cid, now=None):
        s._role(role, "set"); c, t = s._case(cid, m), _now(now)
        if actor == c["asker"]: raise PermissionError("someone who did not ask approves the cost")
        for x, v in c["steps"].items():
            if v["state"] == "needs_yes": s._begin(cid, x, t, approved=True)

    def partner_answer(s, request, native, charged=True, until=None, now=None):
        """Cloud only. The first answer to a live request counts; anything else changes nothing and is never charged on."""
        t = _now(now); r = s.requests.get(request)
        if not r or native not in NATIVE + ("not_done",): raise ValueError("unknown request or answer")
        if not r["live"]: return "late"
        s._shut(r); c, x, whole = s.cases.get(r["check"]), r["step"], r["price"] + r["share"]
        if charged and native != "not_done" and whole:                                                                  # kept even when the person withdrew: the work was done and is paid by whoever agreed to
            s.fees.append({k: r[k] for k in ("merchant", "check", "step", "partner", "price", "share", "payer")} | {"month": _month(t)})
            if r["payer"] == "business": s.month[(r["merchant"], _month(t))] = s.spent(r["merchant"], t) + whole
            s._signal(r["merchant"], "CheckFeeRecorded", {"check": r["check"], "price": r["price"], "share": r["share"], "currency": billing.PRICE_CURRENCY, "payer": r["payer"]}, t); s.fees[-1]["booked"] = False
        if not c or c["state"] != "running": return "dropped"                                                                   # stopped or withdrawn meanwhile: the answer is not kept
        s._answered(r["check"], x, "unclear" if native == "not_done" else native, t, until); return "taken"

    def own_answer(s, cid, x, native, until=None, now=None):
        """The answer of one of LynkOmni's own steps: a code typed back, a referee's words, a paper a reviewer read."""
        c = s._case(cid)
        if c["state"] != "running" or K.STEPS[x]["partner"] or c["steps"][x]["state"] != "waiting" or native not in NATIVE: raise ValueError("not_now")
        s._answered(cid, x, native, _now(now), until)

    def _answered(s, cid, x, native, t, until):
        st, rule = s.cases[cid]["steps"][x], K.STEPS[x]; res = {"passed": "passed", "unclear": "please_check", "failed": "please_check" if rule.get("sensitive") else "not_passed"}[native]
        st.update(state="done", result=res, native=native, until=min(until or t + rule["good_months"] * K.MONTH, t + rule["good_months"] * K.MONTH))
        if native == "passed" and st["until"] > t: s.good[(s.cases[cid]["subject"], x)] = {"check": cid, "at": t, "until": st["until"], "country": s.cases[cid]["country"]}                  # only a real answer is a proof; a reviewer's yes counts in their own business only
        if x == "owners" and native == "passed": s._owner(cid)
        s._settle(cid, t)

    def _owner(s, cid):
        """LynkSaver counts companies of one owner together: when a business has itself checked and one person owns more than half, LynkSaver is told
        who that is. It keeps only a one-way code; with no such person nothing is told."""
        c = s.cases[cid]; main = [p["who"] for p in c["steps"]["owners"].get("people", ()) if p["share_bp"] > 5000]
        if c["subject"] == c["merchant"] and len(main) == 1 and hasattr(s.p, "plans"): s.p.plans.owner_answer(c["merchant"], cid, main[0])

    def _settle(s, cid, t):
        c = s.cases[cid]
        if c["state"] != "running": return
        r = K.result_of([v["result"] for v in c["steps"].values()])
        if r == "passed":
            shared = sorted(k for k, v in c["marks"].items() if len(s.marked.get((c["merchant"], k, v), ())) >= C["pattern"]["least"])
            if shared: r = "please_check"; c["signs"] = sorted({*c["signs"], *(f"shared_{k}" for k in shared)}); s.p.flow.metric("check_shared_device_or_number", c["merchant"], {"check": cid, "signs": [f"shared_{k}" for k in shared]}, cid, now=t)      # a person looks; nobody is refused by it
        if r != "waiting": s._move(cid, "review" if r == "please_check" else r, t); s._result(cid, r, t)

    def _result(s, cid, r, t):
        c = s.cases[cid]
        if c["disputes"] and c["disputes"][-1]["answer"]: s.tell(cid, "check_dispute_answer", f"dispute{len(c['disputes'])}", t, {"result": r, "reason": c["disputes"][-1]["answer"]})          # always told: no switch stops it
        elif r != "please_check": s.untold.setdefault((c["merchant"], r), []).append(cid)
        s._signal(c["merchant"], "CheckResultRecorded", {"check": cid, "result": r, "acts_alone": CK.acts_alone(r)}, t)

    def tell(s, cid, kind, what, t, facts=None, person=None):
        """One message about one check, in the person's language, once for each happening."""
        c = s.cases[cid]; return s.p.notifier.notify(kind, person or c["subject"], f"{cid}:{what}", t, facts=facts, record=cid, lang=c["lang"], country=c["country"], business=c["merchant"], contacts=("bell", "push", "email"))

    def fixes(s, cid):
        """Where it did not pass and what to do next; a sensitive step names no finding."""
        return [{"step": x, "fix": C["fix"]["steps"][x]} for x, v in s.cases[cid]["steps"].items() if v["result"] == "not_passed"]

    def overdue(s, m, now=None):
        """Doubtful cases past their promised time go up one level: reviewer, manager, owner. Waiting never decides them."""
        t, up = _now(now), C["review"]["up"]; out = []
        for i, c in s.cases.items():
            if c["merchant"] == m and c["state"] == "review" and c["review_by"] <= t: c["up"] = min(c["up"] + 1, len(up) - 1); c["review_by"] = t + C["review"]["answer_hours"] * 3600; out.append({"check": i, "to": up[c["up"]]})
        return out

    # ---- the people behind a business
    def owners(s, cid, actor, top, holdings, flow_id, country_of, now=None):
        """Cloud, from the registry partner's answer: everyone in control gets a check of their own, with their own yes; the business's step waits for all of them."""
        c, t = s._case(cid), _now(now); st = c["steps"]["owners"]; found = K.in_control(top, holdings)
        if c["state"] != "running" or st["state"] == "done": raise ValueError("not_now")
        if not found: s._answered(cid, "owners", "unclear", t, None); return []
        kids = []
        for f in found:
            r = s.ask(c["merchant"], actor, "staff", flow_id, f["who"], country_of(f["who"]), c["purpose"], branch=c["branch"], now=t)
            if "refused" in r: raise ValueError("a person in control cannot be checked here yet")
            s.cases[r["check"]]["parent"] = cid; kids.append(r["check"])
        st.update(state="people", people=[{**f, "check": k} for f, k in zip(found, kids)]); return st["people"]

    def _child(s, cid, t):
        up = s.cases[cid].get("parent"); c = s.cases.get(up)
        if not c or c["state"] != "running" or c["steps"]["owners"]["state"] != "people": return
        got = [s.cases[p["check"]]["state"] if p["check"] in s.cases else "closed" for p in c["steps"]["owners"]["people"]]
        if all(g not in ("asked", "running", "review") for g in got): s._answered(up, "owners", "passed" if set(got) == {"passed"} else "unclear", t, None)      # one that did not pass is looked at by people, never a refusal by itself

    # ---- a partner that is down
    def partner_down(s, name, country, now=None):
        """Its open requests go to the next partner that is up, or wait in the queue; an answer it sends later is late and changes nothing."""
        t = _now(now)
        if (name, country) in s.down: return 0
        s.down.add((name, country)); n = 0
        for r in [r for r in s.requests.values() if r["live"] and r["partner"] == name and r["country"] == country]:
            s._shut(r); c = s.cases.get(r["check"])
            if not c or c["state"] != "running": continue
            c["steps"][r["step"]]["state"] = "queued"; s._begin(r["check"], r["step"], t); n += 1
        s._status(country)
        for m in {c["merchant"] for c in s.cases.values() if c["country"] == country and c["state"] == "running"}: s._signal(m, "CheckPartnerUnavailable", {"country": country, "since_day": t // 86400}, t)
        return n

    def partner_up(s, name, country, now=None):
        s.down.discard((name, country)); t = _now(now); before = [(i, x) for i, c in s.cases.items() if c["country"] == country and c["state"] == "running" for x, v in c["steps"].items() if v["state"] == "queued"]
        for i, x in before: s._begin(i, x, t)
        s._status(country); return sum(s.cases[i]["steps"][x]["state"] == "sent" for i, x in before)

    def _status(s, country):
        """LynkStatus says so in plain words and never names the partner: confirmed while checks wait, watched while another partner does them all, resolved when it is back."""
        out = any(c == country for _, c in s.down); waits = any(v["state"] == "queued" for c in s.cases.values() if c["country"] == country and c["state"] == "running" for v in c["steps"].values()); b, inc = s.p.status, s.board.get(country)
        if out and not inc: inc = s.board[country] = b.report("LynkCheck", f"Some checks are slower than usual in {regions.country(country)['name']}"); b.confirm(inc, "the partner connection")
        if inc: b.set_state(inc, "resolved" if not out else "confirmed" if waits else "monitoring")
        if inc and not out: del s.board[country]

    # ---- the partners' fees in the books
    def unbooked(s, m): return [f for f in s.fees if f["merchant"] == m and f["payer"] == "business" and not f["booked"]]

    def draft_fees(s, m, now=None):
        """One draft bill for each partner and month since the last time: its price and LynkOmni's share, in the business's own currency. A person approves it. No rate: it waits, never a guess."""
        t, cur, groups, out = _now(now), s.p.c.profile(m)["currency"], {}, []
        for f in s.unbooked(m): groups.setdefault((f["month"], f["partner"]), []).append(f)
        for (month, partner), rows in sorted(groups.items()):
            price, share = sum(f["price"] for f in rows), sum(f["share"] for f in rows); total = s.p.c.fx.try_convert(price + share, billing.PRICE_CURRENCY, cur)
            if total is None: out.append({"month": month, "waits": "no_rate", "cents": price + share}); continue
            b = s.p.books.record_bill(m, "lynkcheck", total, account="6100", supplier=partner)["bill"]
            for f in rows: f["booked"] = b
            out.append({"month": month, "bill": b, "checks": len(rows), "price_cents": price, "share_cents": share, "total": total, "currency": cur})
        return out

    # ---- the review desk
    def desk(s, m, role, branch=None):
        """What waits for a person, the longest wait first. A branch's reviewer sees that branch only."""
        s._role(role, "decide"); return sorted(({"check": i, "flow": c["flow_name"], "by": c["review_by"], "with": C["review"]["up"][c["up"]], "level": c["level"], "dispute": bool(c["disputes"] and not c["disputes"][-1]["answer"]), "needs": s._people(c), "have": len(s._round(c)), "steps": [x for x, v in c["steps"].items() if v["result"] == "please_check"]}
                                                 for i, c in s.cases.items() if c["merchant"] == m and c["state"] == "review" and branch in (None, c["branch"])), key=lambda x: (x["by"], x["check"]))

    @staticmethod
    def _people(c): return C["review"]["sensitive_people"] if any(K.STEPS[x].get("sensitive") and v["result"] == "please_check" for x, v in c["steps"].items()) or (c["disputes"] and any(K.STEPS[x].get("sensitive") for x in c["steps"])) else 1
    @staticmethod
    def _round(c): return [d for d in c["decisions"] if d["round"] == len(c["disputes"])]

    def decide(s, m, actor, role, cid, yes, reason, now=None):
        """One reviewer's decision with its reason. A sensitive case is settled only when two different people say the same."""
        s._role(role, "decide"); c, t = s._case(cid, m), _now(now)
        if c["state"] != "review": raise ValueError("not_now")
        if reason not in C["review"]["reasons"]: raise ValueError("say why")
        if actor in (c["asker"], c["subject"]): raise PermissionError("nobody decides a check they asked for or are the subject of")
        if any(d["by"] == actor for d in c["decisions"]): raise PermissionError("someone else decides: you already did")
        c["decisions"].append({"by": actor, "yes": bool(yes), "reason": reason, "at": t, "round": len(c["disputes"])}); same = [d for d in s._round(c) if d["yes"] == bool(yes)]
        if len(same) < s._people(c): return "waiting"
        r = "passed" if yes else "not_passed"
        for v in c["steps"].values():
            if v["result"] == "please_check" or (c["disputes"] and v["result"] != "passed"): v["result"] = r
        if yes:
            for v in c["steps"].values(): v["result"] = "passed"
        if c["disputes"]: c["disputes"][-1]["answer"] = reason
        s._move(cid, r, t); s._result(cid, r, t); return r

    def see(s, m, actor, role, cid, branch=None, now=None):
        """The business's view: results only, and every look is written down."""
        c = s._case(cid, m); ok = role in C["roles"]["see"] and branch in (None, c["branch"]); s.looks.append({"merchant": m, "check": cid, "by": actor, "role": role, "at": _now(now), "seen": ok})
        if not ok: raise PermissionError("this check is not for you")
        if c["state"] in ("withdrawn", "stopped", "refused"): return {"check": cid, "state": c["state"]}
        return {"check": cid, "state": c["state"], "flow": c["flow_name"], "level": c["level"], "signs": c["signs"], "steps": {x: {"result": v["result"], "until": v.get("until"), "reused": v["reused"]} for x, v in c["steps"].items()}, "left_out": c["left_out"], "decided": [{k: d[k] for k in ("by", "yes", "reason", "at")} for d in c["decisions"]]}

    def add_picture(s, cid, x, picture_ref, now=None): s._case(cid)["steps"][x].update(picture=picture_ref, picture_until=_now(now) + C["picture_days"] * 86400)

    def picture(s, m, actor, role, cid, x, now=None):
        """An ID picture opens only for a reviewer, only while this case waits for one, and never for support."""
        c = s._case(cid, m); ok = role in C["roles"]["decide"] and c["state"] == "review" and actor not in (c["asker"], c["subject"]) and bool(c["steps"][x].get("picture")); s.looks.append({"merchant": m, "check": cid, "by": actor, "role": role, "at": _now(now), "seen": ok, "picture": True})
        if not ok: raise PermissionError("this picture is not for you")
        return c["steps"][x]["picture"]

    # ---- seen together, counted and paid
    def together(s, m, role):
        """This business's own cases that share a device, number or face. A sign for a person, never a refusal."""
        s._role(role, "see")
        if not s.p.billing.entitlement(m, "lynkcheck")["sealed_bids_fair_draws"]: raise PermissionError("a higher plan shows connected cases")
        return s.shared(m)

    def shared(s, m):
        """The same groups for LynkOmni's own warning, which every plan has."""
        return K.together({i: c["marks"] for i, c in s.cases.items() if c["merchant"] == m and c["marks"]})

    def figures(s, m, role):
        """Counts only: never a person."""
        s._role(role, "see"); mine = [c for c in s.cases.values() if c["merchant"] == m]; n = lambda st: sum(c["state"] == st for c in mine); paid = [f for f in s.fees if f["merchant"] == m]
        return {"cases": len(mine), **{st: n(st) for st in C["states"]}, "reused": sum(v["reused"] for c in mine for v in c["steps"].values()), "partner_cents": sum(f["price"] for f in paid), "share_cents": sum(f["share"] for f in paid), "paid_checks": len(paid)}

    def report(s, m, role):
        """The figures page: how many pass, how long it takes, where people stop and each flow beside the others, as counts only."""
        s._role(role, "see"); paid = {}
        for f in s.fees:
            if f["merchant"] == m: paid[f["check"]] = paid.get(f["check"], 0) + f["price"] + f["share"]
        return K.figures([{"flow": c["flow_name"], "state": c["state"], "at": c["at"], "moved": c["moved"], "agreed": c["consent"] is not None, "waiting": [x for x, v in c["steps"].items() if v["result"] == "waiting"], "fee": paid.get(i, 0)} for i, c in s.cases.items() if c["merchant"] == m])

    def please_check(s, m): return [{"check_id": i, "sign": "review", "check": "please_check"} for i, c in s.cases.items() if c["merchant"] == m and c["state"] == "review"]

    # ---- time
    def tick(s, now=None, m=None, what=("pictures", "quiet", "gone")):
        """Pictures go when their time ends; what was promised to be deleted is deleted; a check nobody moved is told first, then closed."""
        t = _now(now); out = {"pictures": 0, "deleted": 0, "told": [], "closed": []}
        for i, c in list(s.cases.items()):
            if m not in (None, c["merchant"]): continue
            for v in c["steps"].values():
                if "pictures" in what and v.get("picture") and v["picture_until"] <= t: v["picture"] = None; out["pictures"] += 1
            if "quiet" in what and c["state"] in ("asked", "running"):
                quiet = t - c["moved"]
                if quiet >= (c["quiet_days"] + C["notice_days"]) * 86400 and c["told_quiet"]: s._move(i, "closed", t); out["closed"].append(i)
                elif quiet >= c["quiet_days"] * 86400 and not c["told_quiet"]: c["told_quiet"] = True; out["told"].append(i)
            if c["delete_at"] is None and c["state"] in ("passed", "not_passed", "refused", "closed"): c["delete_at"] = c["moved"] + c["keep_months"] * K.MONTH
            if "gone" in what and c["delete_at"] is not None and c["delete_at"] <= t:
                s._unmark(i); del s.cases[i]; s.looks = [l for l in s.looks if l["check"] != i]; out["deleted"] += 1
        return out

    @staticmethod
    def mark(business, value):
        """A device, number or face as a digest that means nothing outside this business."""
        return hashlib.sha256(f"lynkcheck-mark|{business}|{value}".encode()).hexdigest()[:24]
