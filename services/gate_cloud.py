"""LynkGate in the cloud (GATE UPDATE, blueprint 90 and 90.7; section 9): what the gates of a business report, who is told, and its
automations, registered in catalog/automations.v1.json and run by LynkFlow. The numbers are catalog/gate.v1.json "cloud".

The gate itself decides on its own site, without the internet (core/gate.py, ts/src/gatelive.ts). Here a pass, a permit, a bill, a
wrong charge, a top-up and a tag order only move forward, step by step, for their trackers. Money counts when it is cash in the hand or
when the payment provider itself confirms it. A person is told at their own reference in the PII vault, never by a contact kept here.
No event carries a plate, a tag, a name, a code or a place, and nothing here ever opens a gate, charges anyone or decides a dispute."""
import time

from contract.tools.validate_contract import uuid7
from core import checks as CK, power as PW
from core.gate import REG
from services.flow import REGISTER
from services.improvements import Table
from services.tracking import epoch, iso, register as tracking_register

RULES, DAY, TIERS = REG["cloud"], 86400, ("free", "plus", "pro", "max")
KINDS = {k["id"]: k for k in tracking_register()["kinds"] if k["family"] == "lynkgate"}
ORDER = {i: [r["state"] for st in k["steps"] for r in st["on"]] for i, k in KINDS.items()}
ENDS = {i: {r["state"] for st in k["steps"] if st.get("terminal") for r in st["on"]} for i, k in KINDS.items()}
PAID = {"gate_bill": "paid", "gate_topup": "confirmed"}                # only paid() writes these


class GateCloud:
    def __init__(s, flow, platform):
        s.f, s.p, db = flow, platform, platform.c.store.db
        s.items, s.sites, s.told, s.days, s.pays, s.accounts, s.looks = (Table(db, f"gate_{n}") for n in ("items", "sites", "told", "days", "pays", "accounts", "looks"))
        platform.c.store.observers.append(s._follow)
        for aid, fn in s.handlers().items():
            flow.handle(aid, fn)
        flow.on_tick.append(s._clock)

    # ---- plumbing ----------------------------------------------------------------------------------------------------------------
    def _plan(s, m, aid):
        return TIERS.index(s.p.billing.tier(m, "lynkgate")) >= TIERS.index(REGISTER[aid]["min_tier"])

    def _once(s, *key):
        k = "|".join(map(str, key))
        if k in s.told:
            return False
        s.told.put(k, {}); return True

    def _alert(s, m, kind, ref, detail, aid, now):
        s.f.emit(m, "AlertSent", {"kind": kind, "ref": ref, "detail": detail}, aid, now)

    def _write(s, kind, x, m, key, now, facts=None, to="who", record=None):
        """One message to one person, once. False when nobody chose to be told."""
        who = x.get(to)
        if not who:
            return False
        got = s.p.notifier.notify(kind, who, key, now, facts=facts, record=record, lang=x.get("lang") or "en", business=m, contacts=("bell", "push", "email"))
        return got["state"] != "duplicate"

    def item(s, m, kind, record):
        x = s.items.get(f"{m}|{kind}|{record}")
        if x is None:
            raise ValueError("nothing with that id at this business")
        return x

    # ---- the sites ---------------------------------------------------------------------------------------------------------------
    def site(s, m, site, desk=()):
        """A site and the people of the business who hear about it."""
        had = s.sites.get(site)
        if had is not None and had["m"] != m:
            raise ValueError("no site with that id")
        s.sites.put(site, {"m": m, "desk": list(desk), "heard": had["heard"] if had else None, "quiet": had["quiet"] if had else False, "power": had.get("power") if had else None, "power_told": had.get("power_told", False) if had else False})

    def heard(s, m, site, now=None, power=None):
        """The keeper on the site said it is there (it does so every few minutes while it has a network)."""
        x = s.sites[site]
        if x["m"] != m:
            raise ValueError("no site with that id")
        x["heard"] = int(time.time() if now is None else now); PW.keep(x, power)
        if x["quiet"]:
            x["quiet"] = False

    # ---- things that move step by step ---------------------------------------------------------------------------------------------
    def open(s, m, kind, record=None, who=None, lang="en", now=None, **more):
        """A new pass, permit request, bill, wrong charge, top-up or tag order in its first state. `who` is a vault reference."""
        if kind not in KINDS:
            raise ValueError("not something LynkGate follows")
        now, record = int(time.time() if now is None else now), record or uuid7()
        k = f"{m}|{kind}|{record}"
        if k in s.items:
            return record                                                       # the same record sent twice is one record
        for f in ("amount", "due", "until"):
            if more.get(f) is not None and (type(more[f]) is not int or more[f] < 0):
                raise ValueError("whole numbers only")
        s.items.put(k, {"state": ORDER[kind][0], "who": who, "lang": lang, "at": now, "moved": now, "said": [], **more})
        s._say(m, kind, record, ORDER[kind][0], now)
        return record

    def _say(s, m, kind, record, state, now):
        s.p.c.store.append(m, "server", f"{kind}.state", {KINDS[kind]["key"]: record, "state": state}, ts=now)

    def _move(s, m, kind, record, state, now, **more):
        x = s.item(m, kind, record)
        if state not in ORDER[kind]:
            raise ValueError("not a state this has")
        if x["state"] in ENDS[kind] or x["state"] == state:
            return False
        if ORDER[kind].index(state) < ORDER[kind].index(x["state"]):
            return False                                                        # a late word never takes a step back
        for f, v in more.items():
            x[f] = v
        x["state"], x["moved"] = state, now
        s._say(m, kind, record, state, now)
        return True

    def state(s, m, kind, record, state, now=None, **more):
        """What the site or a person of the business reports. Paid is never reported here: see paid()."""
        if PAID.get(kind) == state:
            raise ValueError("money counts only as cash, or when the provider confirms it: use paid()")
        now = int(time.time() if now is None else now)
        moved = s._move(m, kind, record, state, now, **more)
        if moved and kind == "gate_permit" and state == "offered":
            x = s.item(m, kind, record)
            s.p.cloud.signal(m, "GatePermitOffered", {"permit_id": record, "until": x.get("until")}, now=now)
        if moved and kind == "gate_permit" and state == "held":
            x = s.item(m, kind, record)
            s.p.cloud.event(m, "PermitIssued", {"permit_id": record, "area_id": x["area"], "valid_until": iso(x["until"])}, now=now)
        if moved and kind == "gate_dispute":
            s.p.cloud.signal(m, "GateDisputeMoved", {"dispute_id": record, "state": state}, now=now)
        return moved

    # ---- passes ------------------------------------------------------------------------------------------------------------------
    def give_pass(s, m, site, kind, until, who=None, lang="en", host=None, now=None):
        """A pass made in the cloud: the visitor is told where to find it, and the host when they come."""
        if kind not in REG["pass_kinds"]:
            raise ValueError("not a kind of pass")
        now, pid = int(time.time() if now is None else now), uuid7()
        if until <= now:
            raise ValueError("a pass ends after it starts")
        s.open(m, "gate_pass", pid, who, lang, now, until=int(until), host=host)
        s.p.cloud.event(m, "PassIssued", {"pass_id": pid, "site_id": site, "kind": kind, "valid_until": iso(until)}, now=now)
        if who:
            s.p.cloud.signal(m, "GatePassShared", {"pass_id": pid}, now=now)
        return pid

    def share_pass(s, m, record, who, lang="en", host=None, now=None):
        """A pass made on a device: who gets it and who invited them, as vault references. The visitor is told once."""
        x = s.item(m, "gate_pass", record)
        x.update(who=who, lang=lang, host=host)
        s.p.cloud.signal(m, "GatePassShared", {"pass_id": record}, now=now)

    def came(s, m, record, now=None):
        """The site's keeper says this pass opened a lane, on its way in."""
        now = int(time.time() if now is None else now)
        x = s.item(m, "gate_pass", record)
        s._move(m, "gate_pass", record, "arrived", now)
        s.p.cloud.signal(m, "GateVisitorCame", {"pass_id": record}, now=now)
        return x["state"] == "arrived"

    def arriving(s, m, record, minutes, now=None):
        """The visitor's or driver's own phone says when it will be there. Only the minutes are given, never where they are."""
        x = s.item(m, "gate_pass", record)
        if type(minutes) is not int or not 1 <= minutes <= RULES["arriving_max_min"] or x["state"] != "sent":
            raise ValueError("whole minutes, before they came")
        s.p.cloud.signal(m, "GateArrivingSoon", {"pass_id": record, "minutes": minutes}, now=now)

    # ---- money -------------------------------------------------------------------------------------------------------------------
    def paid(s, m, kind, record, way, payment=None, now=None):
        """Cash in the hand counts at once. Any other way waits for the provider's own answer to this payment."""
        if kind not in PAID:
            raise ValueError("nothing is paid for this")
        if way not in REG["pay"]["ways"]:
            raise ValueError("not a way to pay")
        now = int(time.time() if now is None else now)
        s.item(m, kind, record)
        if way in REG["pay"]["offline"]:
            return s._move(m, kind, record, PAID[kind], now)
        if not payment:
            raise ValueError("a payment the provider can answer for")
        s.pays.put(f"{m}|{payment}", {"kind": kind, "record": record})
        return False

    def _on_PaymentStatusChanged(s, m, p, t):
        if p.get("source") != "provider_callback":
            return
        x = s.pays.get(f"{m}|{p['payment_id']}")
        if x is None:
            return
        if p.get("to_status") == "confirmed":
            s._move(m, x["kind"], x["record"], PAID[x["kind"]], t)
        elif p.get("to_status") == "failed" and x["kind"] == "gate_topup":        # a bill stays to pay; a top-up that failed is over
            s._move(m, "gate_topup", x["record"], "failed", t)

    def balance(s, m, account, balance, low, who=None, lang="en", now=None):
        """A prepaid account's balance after a passage or a top-up. The driver hears once when it goes under their own line."""
        if any(type(v) is not int for v in (balance, low)):
            raise ValueError("whole minor units only")
        k = f"{m}|{account}"; had = s.accounts.get(k) or {"low": False, "who": None, "lang": "en", "times": 0}
        is_low = balance < low
        s.accounts.put(k, {"low": is_low, "who": who or had["who"], "lang": lang if who else had["lang"], "times": had["times"] + (1 if is_low and not had["low"] else 0)})
        if is_low and not had["low"]:
            s.p.cloud.signal(m, "GateBalanceLow", {"account_id": account, "below_zero": balance < 0}, now=now)
        return is_low

    def bill(s, m, record, amount, currency, due, who=None, lang="en", now=None):
        """Something to pay later by plate, or a month of an account: the amount, and until when it can be paid without a late fee."""
        now = int(time.time() if now is None else now)
        if type(amount) is not int or amount <= 0 or due <= now:
            raise ValueError("an amount above zero in whole minor units, and a day that is still ahead")
        rid = s.open(m, "gate_bill", record, who, lang, now, amount=amount, currency=currency, due=int(due))
        if s._once("bill", m, rid):
            s.p.cloud.signal(m, "GateBillReady", {"bill_id": rid, "due": int(due)}, now=now)
        return rid

    def may_add_late_fee(s, m, record, now=None):
        """A late fee only after the driver was reminded, in time to pay without it."""
        now, x = int(time.time() if now is None else now), s.item(m, "gate_bill", record)
        return x["state"] == "reminded" and now > max(x["due"], x["moved"] + RULES["bill"]["reminder_first_s"])

    def month(s, m, account, customer, lines, period):
        """A month of an account's passages as a draft; a person sends it. Lines are [name, how many, one price in whole minor units]."""
        if not lines or any(type(n) is not int or type(u) is not int or n <= 0 or u < 0 for _, n, u in lines):
            raise ValueError("whole numbers only, and at least one line")
        s.accounts.put(f"{m}|month|{account}|{period}", {"customer": customer, "lines": [list(x) for x in lines], "invoice": None, "said": False})

    def send_month(s, m, account, period, by):
        """The owner, a manager or the accountant says yes: the draft becomes one LynkInv invoice, once."""
        x = s.accounts[f"{m}|month|{account}|{period}"]
        if x["invoice"] is None:
            got = s.p.invoicing.issue(m, x["customer"], [{"name": n, "qty_milli": q * 1000, "unit_minor": u} for n, q, u in x["lines"]], preparer=by)
            if "id" not in got:
                return got                                                      # over the owner's amount: LynkInv holds it for approval
            x["invoice"] = got["id"]
        return {"id": x["invoice"]}

    # ---- following the log -------------------------------------------------------------------------------------------------------
    def _follow(s, m, type_, p, ts):
        fn = getattr(s, f"_on_{type_}", None)
        if fn:
            fn(m, p, int(epoch(ts)))

    def _on_PassIssued(s, m, p, t):
        s.open(m, "gate_pass", p["pass_id"], None, "en", t, until=int(epoch(p["valid_until"])), host=None)

    def _count(s, m, t, what, n=1):
        k = f"{m}|{s._day_of(m, t)}"; x = s.days.get(k)
        if x is None:
            s.days.put(k, {}); x = s.days[k]
        x[what] = x.get(what, 0) + n

    def _on_GatePassageRecorded(s, m, p, t):
        if not s._once("passage", m, p["passage_id"]):
            return
        s._count(m, t, p["direction"]); s._count(m, t, f"by_{p['opened_by']}")
        for f in p.get("flags", []):
            s._count(m, t, f"flag_{f}")
        if p.get("flags"):
            s.looks.put(f"{m}|{p['passage_id']}", {"signs": list(p["flags"]), "at": t, "by": None})

    # ---- LynkCheck (catalog/checks.v1.json gate.*) -------------------------------------------------------------------------------------------
    def check_of(s, m, passage):
        """What LynkCheck says of one passage; None when there is none. A sign is never an accusation and never acts by itself."""
        if f"passage|{m}|{passage}" not in s.told:
            return None
        x = s.looks.get(f"{m}|{passage}")
        return CK.outcome("gate.passage", "clean" if x is None else "looked" if x["by"] else "flagged")

    def to_look_at(s, m):
        """Passages with a sign that nobody looked at yet: the passage and its signs, never a plate, a tag or a person."""
        return [{"passage_id": i, "signs": x["signs"], "check": s.check_of(m, i)["result"]} for i, x in s._mine_looks(m) if not x["by"]]

    def looked(s, m, passage, by, now=None):
        """A person from the desk of the business looked at it. Nothing else changes."""
        x = s.looks.get(f"{m}|{passage}")
        if x is None or not any(v["m"] == m and by in v["desk"] for _, v in s.sites.items()):
            raise ValueError("nothing to look at, or not somebody of the desk")
        if x["by"]:
            return False
        x["by"], x["looked"] = by, int(time.time() if now is None else now)
        return True

    def _mine_looks(s, m): return [(k.split("|", 1)[1], x) for k, x in list(s.looks.items()) if k.startswith(f"{m}|")]

    def check_pass(s, m, record, now=None):
        """Is this pass good now? For anyone at the business who is shown a pass; it opens nothing and tells nobody who it is for."""
        now = int(time.time() if now is None else now); x = s.items.get(f"{m}|gate_pass|{record}")
        return CK.outcome("gate.pass", "not_ours" if x is None else "stopped" if x["state"] == "cancelled" else "over" if x["state"] == "over" or (x.get("until") is not None and now >= x["until"]) else "good")

    def _on_TollCharged(s, m, p, t):
        if s._once("charge", m, p["charge_id"]):
            s._count(m, t, f"charged_{p['currency']}", p["amount"])

    # ---- time passing ------------------------------------------------------------------------------------------------------------
    def _clock(s, kind, subjects, now):
        """What never waits for a switch: a pass that is over closes, and an offer nobody answered goes back."""
        now = int(now)
        if kind == "daily":                                                     # who it was about goes once it is long over; the steps stay
            for k, x in s.items.items():
                if x["state"] in ENDS[k.split("|", 2)[1]] and (x["who"] or x.get("host")) and now - x["moved"] >= RULES["forget_people_days"] * DAY:
                    x.update(who=None, host=None)
        if kind != "minutely":
            return []
        for k, x in list(s.items.items()):
            m, kd, rec = k.split("|", 2)
            if m not in subjects:
                continue
            if kd == "gate_pass" and x["state"] in ("sent", "arrived") and x.get("until") and now >= x["until"]:
                s._move(m, kd, rec, "over", now)
            elif kd == "gate_permit" and x["state"] == "offered" and x.get("until") and now >= x["until"]:
                s._move(m, kd, rec, "passed_on", now)
        return []

    def _mine(s, m, kind):
        return [(k.split("|", 2)[2], x) for k, x in s.items.items() if k.startswith(f"{m}|{kind}|")]

    def _day_of(s, m, now):
        """The business's own day, in whole days."""
        import datetime
        from zoneinfo import ZoneInfo
        from merchant.automations import _tz
        return (datetime.datetime.fromtimestamp(now, ZoneInfo(_tz(s.p.business, m))).date() - datetime.date(1970, 1, 1)).days

    # ---- the automations ---------------------------------------------------------------------------------------------------------
    def handlers(s):
        mine = {"gate-pass-sent": s.pass_sent, "gate-visitor-came": s.visitor_came, "gate-arriving-soon": s.arriving_told, "gate-please-check": s.please_check,
                "gate-balance-low": s.balance_low, "gate-bill-ready": s.bill_ready, "gate-bill-reminder": s.bill_reminder, "gate-month-draft": s.month_draft,
                "gate-dispute-steps": s.dispute_steps, "gate-dispute-waiting": s.dispute_waiting, "gate-permit-offered": s.permit_offered,
                "gate-permit-ending": s.permit_ending, "gate-emergency-told": s.emergency_told, "gate-remote-told": s.remote_told, "gate-site-quiet": s.site_quiet, "gate-power-low": s.power_low,
                "gate-day-summary": s.day_summary}
        return {a: (lambda f, m, p, now, a=a, fn=fn: fn(m, p, int(now)) if s._plan(m, a) else None) for a, fn in mine.items()}

    def pass_sent(s, m, p, now):
        x = s.item(m, "gate_pass", p["pass_id"])
        return {"told": 1, "why": "somebody made a pass for you: it is in your account, and only you see its code"} if s._write("gate_pass_sent", x, m, f"pass:{p['pass_id']}", now, {"until": x["until"]}, record=p["pass_id"]) else None

    def visitor_came(s, m, p, now):
        x = s.item(m, "gate_pass", p["pass_id"])
        return {"told": 1, "why": "the visitor you invited came in"} if s._write("gate_visitor_came", x, m, f"came:{p['pass_id']}", now, to="host", record=p["pass_id"]) else None

    def arriving_told(s, m, p, now):
        x = s.item(m, "gate_pass", p["pass_id"])
        return {"told": 1, "why": "your visitor said they are nearly there; only the minutes are given"} if s._write("gate_arriving", x, m, f"soon:{p['pass_id']}:{now // 600}", now, {"minutes": p["minutes"]}, to="host", record=p["pass_id"]) else None

    def please_check(s, m, p, now):
        if not p.get("flags"):
            return None
        s._alert(m, "gate_please_check", p["passage_id"], {"signs": p["flags"], "way": p["direction"]}, "gate-please-check", now)
        return {"signs": p["flags"], "why": "something at a lane does not fit; a person looks at it, and nobody is accused"}

    def balance_low(s, m, p, now):
        a = s.accounts[f"{m}|{p['account_id']}"]
        return {"told": 1, "why": "the balance went under the line you chose; you hear it once until it is topped up"} if s._write("gate_balance_low", a, m, f"low:{p['account_id']}:{a['times']}", now, {"below_zero": p["below_zero"]}) else None

    def bill_ready(s, m, p, now):
        x = s.item(m, "gate_bill", p["bill_id"])
        return {"told": 1, "why": "there is something to pay, with the day until which nothing is added"} if s._write("gate_bill_ready", x, m, f"bill:{p['bill_id']}", now, {"amount_minor": x["amount"], "currency": x["currency"], "due": x["due"]}, record=p["bill_id"]) else None

    def bill_reminder(s, m, p, now):
        """Always before a late fee. A bill nobody can be told about is shown to the business instead, and gets no late fee."""
        n, nobody = 0, 0
        for rec, x in s._mine(m, "gate_bill"):
            if x["state"] == "due" and now >= x["due"] - RULES["bill"]["reminder_before_s"]:
                if x["who"]:
                    s._write("gate_bill_reminder", x, m, f"remind:{rec}", now, {"amount_minor": x["amount"], "currency": x["currency"], "due": x["due"]}, record=rec)
                    s._move(m, "gate_bill", rec, "reminded", now); n += 1
                elif "nobody" not in x["said"]:
                    x["said"] = x["said"] + ["nobody"]; nobody += 1
        if nobody:
            s._alert(m, "gate_bill_nobody", str(now // 3600), {"bills": nobody}, "gate-bill-reminder", now)
        return {"reminded": n, "nobody_to_tell": nobody, "why": "a charge is nearly due; the driver is always reminded before the site may add a late fee"} if n or nobody else None

    def power_low(s, m, p, now):
        out = []
        for site, x in s.sites.items():
            if x["m"] == m and PW.tell(x, now):
                out.append(site)
                for who in x["desk"]:
                    s.p.notifier.notify("site_power_low", who, f"power:{site}:{x['power']['t']}", now, business=m, record=site, facts={"minutes": x["power"]["minutes"]} if x["power"]["minutes"] is not None else None)
        return {"sites": len(out), "why": "a site runs on its battery and it is nearly empty; after that its gates stay as the site set them for a power cut"} if out else None

    def month_draft(s, m, p, now):
        out = []
        for k, x in s.accounts.items():
            if k.startswith(f"{m}|month|") and x["invoice"] is None and not x["said"]:
                x["said"] = True; _, _, account, period = k.split("|", 3)
                out.append({"account": account, "period": period, "total_minor": sum(q * u for _, q, u in x["lines"])})
        return {"drafts": out, "why": "a month of passages is added up for each account; it is a draft until a person sends it as an invoice"} if out else None

    def dispute_steps(s, m, p, now):
        x = s.item(m, "gate_dispute", p["dispute_id"])
        return {"told": 1, "why": "the site answered about the charge you said is wrong, with its reason"} if s._write("gate_dispute_answer", x, m, f"answer:{p['dispute_id']}", now, {"right": p["state"] == "upheld"}, record=p["dispute_id"]) else None

    def dispute_waiting(s, m, p, now):
        old = [rec for rec, x in s._mine(m, "gate_dispute") if x["state"] == "open" and now - x["at"] >= RULES["dispute"]["wait_s"]]
        if not old:
            return None
        s._alert(m, "gate_dispute_waiting", str(s._day_of(m, now)), {"waiting": len(old)}, "gate-dispute-waiting", now)
        return {"waiting": len(old), "why": "drivers wait for an answer about a charge; a person decides, waiting never does"}

    def permit_offered(s, m, p, now):
        x = s.item(m, "gate_permit", p["permit_id"])
        return {"told": 1, "why": "a permit became free and you are next in line; say yes before the time is over"} if s._write("gate_permit_offered", x, m, f"offer:{p['permit_id']}", now, {"until": p["until"]}, record=p["permit_id"]) else None

    def permit_ending(s, m, p, now):
        n, today = 0, s._day_of(m, now)
        for rec, x in s._mine(m, "gate_permit"):
            if x["state"] != "held":
                continue
            left = s._day_of(m, x["until"]) - today
            due = [d for d in RULES["permit"]["remind_days"] if left <= d and f"d{d}" not in x["said"]]
            if left < 0:
                s._move(m, "gate_permit", rec, "ended", now)
            elif due:                                                            # days missed while nothing ran are one message, not three
                x["said"] = x["said"] + [f"d{d}" for d in due]
                n += s._write("gate_permit_ending", x, m, f"ending:{rec}:{min(due)}", now, {"days": left}, record=rec)
        return {"told": n, "why": "a season permit ends soon; its holder hears it in time to keep it"} if n else None

    def emergency_told(s, m, p, now):
        s._alert(m, "gate_emergency", p["emergency_id"], {"what": p["what"], "kind": p.get("kind"), "lanes": p.get("lanes")}, "gate-emergency-told", now)
        return {"what": p["what"], "why": "lanes were opened for an emergency, or the emergency was ended; opening needs no PIN, so the owner always hears it"}

    def remote_told(s, m, p, now):
        s._alert(m, "gate_opened_remotely", p["opening_id"], {"two_people": bool(p.get("second_person"))}, "gate-remote-told", now)
        return {"opening": p["opening_id"], "why": "a lane was opened from the control room; the reason is kept with the passage"}

    def site_quiet(s, m, p, now):
        out = []
        for site, x in s.sites.items():
            if x["m"] == m and x["heard"] is not None and not x["quiet"] and now - x["heard"] >= RULES["site_quiet_s"]:
                x["quiet"] = True; out.append(site)
                for who in x["desk"]:
                    s.p.notifier.notify("gate_site_quiet", who, f"quiet:{site}:{x['heard']}", now, business=m, record=site)
                s._alert(m, "gate_site_quiet", site, {"minutes": (now - x["heard"]) // 60}, "gate-site-quiet", now)
        return {"sites": len(out), "why": "a site has not been heard from; its gates keep working by themselves, and what they wrote down comes when it is back"} if out else None

    def day_summary(s, m, p, now):
        d = s._day_of(m, now) - 1; x = s.days.get(f"{m}|{d}")
        if not x or not s._once("day", m, d):
            return None
        fig = dict(x); s._alert(m, "gate_day", str(d), fig, "gate-day-summary", now)
        return {**fig, "why": "yesterday at the gates in numbers only: in, out, what opened them, what to look at and what was charged, each currency by itself"}


def register(flow, platform):
    platform.gate = GateCloud(flow, platform)
    return platform.gate
