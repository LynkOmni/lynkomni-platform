"""LynkExchange's newer parts in the cloud (EXCHANGE UPDATE, blueprint 65; section 10), on services/exchange_office.py, core/exchange.py and the
events of contract version 28: rate alerts, held rates, standing instructions, being asked to be paid from abroad, a pause, an order the partner
is checking or could not deliver, signs passed to the partner, and a partner's statement. The rules are catalog/exchange.v1.json.

LynkOmni never holds money and never makes an exchange by itself. A standing instruction is held and carried out by the licensed partner, inside
the amount, the total and the end the person set; here it is only followed, checked and told. A rate is a fraction of whole numbers; without a
fresh one nothing is told, held or guessed. No event carries a name, bank details, a link's code or a rate."""
import datetime
import hashlib
import secrets
import time

from contract.tools.validate_contract import uuid7
from core import checks as CK, exchange as X
from services import billing as BL
from services.flow import REGISTER
from services.improvements import Table
from services.tracking import iso

R, DAY, TIERS = X.REG, 86400, ("free", "plus", "pro", "max")
LATE_S = DAY                                                         # an order with no promised time is late after a day
APP_WAITS_S = 7 * DAY                                                # a payment an app prepared waits a week for a person, then it is over


class ExchangeCloud:
    def __init__(s, flow, platform):
        s.f, s.p, s.o, db = flow, platform, platform.exchange_office, platform.c.store.db
        s.alerts, s.rates, s.holds, s.ins, s.asks, s.pauses, s.flags, s.paid, s.apps = (Table(db, f"exc_{n}") for n in ("alerts", "rates", "holds", "ins", "asks", "pauses", "flags", "paid", "apps"))
        s._list = False
        s.o.before_place.append(s._may_place)
        platform.c.store.observers.append(s._follow)
        for aid, fn in s.handlers().items():
            flow.handle(aid, lambda f, m, p, now, a=aid, fn=fn: fn(m, p, int(now)) if s._plan(m, a) else None)
        flow.on_tick.append(s._clock)

    # ---- plumbing ----------------------------------------------------------------------------------------------------------------
    def now(s): return int(s.o.now())
    def _tier(s, m): return TIERS.index(s.p.billing.tier(m, "lynkexchange"))
    def _plan(s, m, aid): return s._tier(m) >= TIERS.index(REGISTER[aid]["min_tier"])
    def _emit(s, m, type_, payload): s.o._say(m, type_, payload)
    def _limit(s, m, k): return R["limits"][k][s._tier(m)]

    def _mine(s, table, m): return [(k.split("|", 1)[1], x) for k, x in table.items() if k.startswith(f"{m}|")]

    def _tell(s, m, kind, key, now, who=None, facts=None, record=None):
        got = s.p.notifier.notify(kind, who or s.p.person_side.owner_of(m), key, now, facts=facts, record=record, business=m, contacts=("bell", "push", "email"))
        return got["state"] != "duplicate"

    def _get(s, table, m, i):
        x = table.get(f"{m}|{i}")
        if x is None:
            raise KeyError("nothing with that id at this business")
        return x

    # ---- rates and alerts ----------------------------------------------------------------------------------------------------------
    def rate(s, frm, to, rate, at):
        """The newest mid-market rate from the partner's feed. An older one never replaces a newer one."""
        if len(rate) != 2 or any(type(v) is not int or v <= 0 for v in rate):
            raise ValueError("a rate is two whole numbers above nothing")
        had = s.rates.get(f"{frm}-{to}")
        if had is None or at > had["at"]:
            s.rates.put(f"{frm}-{to}", {"rate": list(rate), "at": int(at)})

    def fresh(s, frm, to, now):
        x = s.rates.get(f"{frm}-{to}")
        return x["rate"] if x and 0 <= now - x["at"] <= R["rates"]["stale_s"] else None

    def alert(s, m, who, frm, to, target, now=None):
        """Tell me when the rate reaches this. Which way it has to move is read from the rate now, so an alert is never true already."""
        now = s.now() if now is None else int(now); r = s.fresh(frm, to, now); cap = s._limit(m, "rate_alerts")
        if r is None:
            return {"ok": False, "why": "no_rate"}
        if len(target) != 2 or any(type(v) is not int or v <= 0 for v in target) or r[0] * target[1] == target[0] * r[1]:
            return {"ok": False, "why": "target"}
        if cap is not None and sum(1 for _, a in s._mine(s.alerts, m) if a["who"] == who and a["on"]) >= cap:
            return {"ok": False, "why": "higher_plan"}
        aid = secrets.token_hex(8)
        s.alerts.put(f"{m}|{aid}", {"who": who, "from": frm, "to": to, "target": list(target), "up": not X.reached(r, target), "on": True})
        return {"ok": True, "id": aid}

    def stop_alert(s, m, who, aid):
        x = s.alerts.get(f"{m}|{aid}")
        if x is None or x["who"] != who or not x["on"]:
            return False
        x["on"] = False; return True

    # ---- a pause -------------------------------------------------------------------------------------------------------------------
    def pause(s, m, days):
        """The owner pauses their own exchanges for some days. It can be made longer, and nobody ends it early."""
        if type(days) is not int or not 1 <= days <= R["protect"]["pause_days_max"]:
            raise ValueError("whole days, up to the most a pause may last")
        until = max(s.now() + days * DAY, (s.pauses.get(m) or {"until": 0})["until"])
        s.pauses.put(m, {"until": until}); s._emit(m, "ExchangePauseSet", {"pause_id": secrets.token_hex(8), "days": days})
        return until

    def _paused(s, m, q):
        x = s.pauses.get(m)
        if x and s.now() < x["until"] and not q["practice"]:
            raise ValueError("paused: you paused your exchanges, and a pause is never ended early")

    def _may_place(s, m, q):
        s._paused(m, q)
        if q.get("hold"):                                             # a held rate is used once, for its whole amount
            x = s._get(s.holds, m, q["hold"])
            if not x["on"]:
                raise ValueError("this held rate is used or over")
            x["on"] = False; s._emit(m, "ExchangeRateHoldEnded", {"hold_id": q["hold"], "how": "used"})

    # ---- a payment another app prepared (LynkAPI): it only waits, and a person of the business sends it at a price they see themselves ----------------
    def from_app(s, m, quote_id, payee=None):
        """The app sent back a price it was given. Nothing is placed and no money moves: it waits for a person, a week at most."""
        q, now = s.o.quotes.get(quote_id), s.now()
        if not q or q["merchant"] != m:
            raise KeyError("there is no such price")
        if now > q["until"]:
            raise ValueError("this price is over: ask for a new one")
        x = s.o.payees.get(f"{m}|{payee}") if payee else None
        if payee and (not x or x.get("stopped")):
            raise KeyError("there is no such recipient")
        for check in s.o.before_place:
            check(m, q)
        s.o.quotes.pop(quote_id); rid = uuid7()
        s.apps.put(f"{m}|{rid}", {"state": "waiting", "from": q["from"], "to": q["to"], "amount": q["amount"], "to_amount": q["to_amount"], "part": q["part"], "payee": payee, "practice": q["practice"],
                                  "until": now + APP_WAITS_S, "order": None})
        return rid

    def app_send(s, m, rid, by, quote_id, approver=None):
        """A person of the business says yes, at a fresh price for exactly this payment; the owner's two-person rule holds as for any other."""
        x, q = s._waits(m, rid), s.o.quotes.get(quote_id)
        if not q or q["merchant"] != m or (q["from"], q["to"], q["amount"], q["practice"]) != (x["from"], x["to"], x["amount"], x["practice"]):
            raise ValueError("a fresh price for this payment is needed")
        r = s.o.place(m, quote_id, by, x["payee"], approver); x.update(state="sent", order=r["order_id"]); return r

    def _waits(s, m, rid):
        x = s._get(s.apps, m, rid)
        if x["state"] != "waiting" or s.now() >= x["until"]:
            raise ValueError("this payment does not wait any more")
        return x

    def app_stop(s, m, rid, by_app=False):
        """The app takes it back, or a person says no."""
        s._waits(m, rid)["state"] = "cancelled" if by_app else "refused"

    def transfers(s, m):
        """Every order, and every payment an app prepared under the one number the app was given."""
        orders = {k: o for k, o in s.o.orders.items() if o["merchant"] == m}; sent = {x["order"]: rid for rid, x in s._mine(s.apps, m) if x["order"]}; out = []
        for k, o in orders.items():
            out.append({"id": sent.get(k, o["public_id"]), "kind": o["kind"], "state": o["state"], "amount_minor": o["amount"], "currency": o["from"], "to_amount_minor": o.get("to_amount", o["to_amount_quoted"]), "to_currency": o["to"], "part_minor": o["part"], "practice": o["practice"]})
        for rid, x in s._mine(s.apps, m):
            if not x["order"]:
                out.append({"id": rid, "kind": "send" if x["payee"] else "convert", "state": "over" if x["state"] == "waiting" and s.now() >= x["until"] else x["state"], "amount_minor": x["amount"], "currency": x["from"], "to_amount_minor": x["to_amount"], "to_currency": x["to"], "part_minor": x["part"], "practice": x["practice"]})
        return out

    def shown_rates(s):
        """Mid-market rates young enough to show, each as two whole numbers."""
        now = s.now(); return [{"id": k, "currency": k[:3], "to_currency": k[4:], "times": x["rate"][0], "over": x["rate"][1], "at": x["at"]} for k, x in s.rates.items() if s.fresh(k[:3], k[4:], now)]

    # ---- what the partner says about an order (cloud only) ----------------------------------------------------------------------------------
    def partner_checking(s, oid):
        """The partner is looking at an order. It takes longer, and nobody is accused."""
        o = s.o._order(oid)
        if o["state"] != "paid" or o["practice"]:
            return o["state"]
        o["state"] = "checking"; s._emit(o["merchant"], "ExchangeOrderHeld", {"order_id": oid, "state": "checking"}); return "checking"

    def partner_carries_on(s, oid):
        o = s.o._order(oid)
        if o["state"] != "checking":
            return o["state"]
        o["state"], o["cleared"] = "paid", True; s._emit(o["merchant"], "ExchangeOrderHeld", {"order_id": oid, "state": "paid"}); return "paid"

    def check_of(s, m, oid):
        """The licensed partner's own check, as LynkCheck reads it (catalog/checks.v1.json exchange.partner): only what the partner said.
        None where it said nothing of the kind: an order in practice, or one that ended without arriving, whatever the reason was."""
        o = s.o._order(oid)
        if o["merchant"] != m:
            raise KeyError("no such order")
        native = None if o["practice"] else "cleared" if o["state"] == "settled" or (o["state"] == "paid" and o.get("cleared")) else {"placed": "sent", "paid": "sent", "checking": "looking"}.get(o["state"])
        return CK.outcome("exchange.partner", native) if native else None

    def partner_not_delivered(s, oid):
        """Paid, and it cannot arrive: the whole amount is owed back, until the partner's refund says it is."""
        o = s.o._order(oid)
        if o["state"] not in ("paid", "checking") or o["practice"]:
            return o["state"]
        o["state"] = "refund_due"; s._emit(o["merchant"], "ExchangeRefundDue", {"order_id": oid, "amount": o["amount"], "currency": o["from"]}); return "refund_due"

    # ---- a held rate ----------------------------------------------------------------------------------------------------------------------
    def hold(s, m, frm, to, amount, rate, until, fee, partner_ref):
        """The partner agreed to keep a rate for an amount until a time (from Pro). Its fee was shown before."""
        if s._tier(m) < 2:
            raise PermissionError("holding a rate is part of Pro and Max")
        now = s.now()
        if any(type(v) is not int or v <= 0 for v in (amount, *rate)) or type(fee) is not int or fee < 0 or until <= now or not partner_ref:
            raise ValueError("whole amounts, a time ahead, and the partner's own answer")
        hid = secrets.token_hex(8)
        s.holds.put(f"{m}|{hid}", {"from": frm, "to": to, "amount": amount, "rate": list(rate), "until": int(until), "fee": fee, "ref": partner_ref, "on": True, "said": False})
        s._emit(m, "ExchangeRateHeld", {"hold_id": hid, "amount": amount, "currency": frm, "to_currency": to, "until": iso(until)})
        return hid

    def use_hold(s, m, hid):
        """A quote at the held rate, for its whole amount, once."""
        x = s._get(s.holds, m, hid); now = s.now()
        if not x["on"] or now >= x["until"]:
            raise ValueError("this held rate is used or over")
        part = X.part_bps(s.o._tier_bps(m), BL.EXCHANGE_LEVELS, s.o.volume_30d(m)); price = X.quote(x["amount"], x["rate"][0], x["rate"][1], part)
        import uuid
        qid = uuid.uuid4().hex
        s.o.quotes.put(qid, {"merchant": m, "kind": "convert", "from": x["from"], "to": x["to"], "amount": x["amount"], "rate": x["rate"], "part_bps": part, **price,
                             "until": min(x["until"], now + R["protect"]["step_s"]), "practice": False, "for_id": None, "hold": hid})
        return {"quote_id": qid, "to_amount": price["to_amount"], "part": price["part"]}

    # ---- many payments at once ------------------------------------------------------------------------------------------------------------------
    def pay_list(s, m, by, frm, lines, approver=None):
        """Each line is [receiver, currency, amount]. Nothing is placed while one line is wrong: every wrong line is named with its reason, and
        the owner's amount for a second person counts the whole list, never line by line."""
        cap, now = s._limit(m, "batch_payees"), s.now(); s._paused(m, {"practice": False})
        if cap == 0 or (cap is not None and len(lines) > cap):
            raise PermissionError("your plan pays fewer receivers at once")
        wrong, quotes = [], []
        for n, (rid, to, amount) in enumerate(lines):
            pe = s.o.payees.get(f"{m}|{rid}")
            why = ("no_payee" if pe is None or pe.get("stopped") else "payee_waits" if now < pe.get("ready", 0) else "amount" if type(amount) is not int or amount <= 0
                   else "twice" if [rid, to, amount] in [list(x) for x in lines[:n]] else None)
            if why:
                wrong.append({"line": n, "why": why})
        if wrong or not lines:
            return {"ok": False, "wrong": wrong}
        total, rule = sum(a for _, _, a in lines), s.o.settings.get(m)
        if rule and total > rule["over"] and (approver is None or approver == by):
            raise PermissionError("a second person approves this list; never the person who prepared it")
        for n, (rid, to, amount) in enumerate(lines):
            try:
                q = s.o.quote(m, frm, to, amount, kind="send")
            except ValueError:                                           # so little that nothing would arrive
                q = {"state": "too_small"}
            if q["state"] != "quoted":
                wrong.append({"line": n, "why": q["state"]})
            quotes.append(q)
        if wrong:
            for q in quotes:
                s.o.quotes.pop(q.get("quote_id", ""))
            return {"ok": False, "wrong": wrong}
        s._list = True                                                   # a list is one act: it is never "many quickly"
        try:
            orders = [s.o.place(m, q["quote_id"], by, payee=rid, approver=approver)["order_id"] for q, (rid, _, _) in zip(quotes, lines)]
        finally:
            s._list = False
        return {"ok": True, "orders": orders, "total": total}

    # ---- standing instructions: held and carried out by the partner ----------------------------------------------------------------------------
    def instruct(s, m, by, frm, to, each, most, payee, until, every=None, start=None, target=None):
        now, cap = s.now(), s._limit(m, "scheduled_and_targets"); s._paused(m, {"practice": False}); pe = s.o.payees.get(f"{m}|{payee}")
        if cap is not None and sum(1 for _, i in s._mine(s.ins, m) if i["state"] != "ended") >= cap:
            raise PermissionError("your plan holds fewer standing instructions")
        if any(type(v) is not int or v <= 0 for v in (each, most)) or most < each:
            raise ValueError("an amount each time and a total that holds at least one")
        if pe is None or pe.get("stopped"):
            raise KeyError("no such payee")
        if now < pe.get("ready", 0):
            raise ValueError("payee_waits")
        if not now < until <= now + R["instruction"]["most_days"] * DAY:
            raise ValueError("an end that is ahead, and at most a year")
        if (every is None) == (target is None) or (every is not None and (every not in R["instruction"]["every"] or type(start) is not int or start < now)):
            raise ValueError("either a day that repeats or a rate to wait for")
        iid = secrets.token_hex(8)
        s.ins.put(f"{m}|{iid}", {"from": frm, "to": to, "each": each, "most": most, "spent": 0, "payee": payee, "until": int(until), "every": every, "start": start,
                                 "target": target, "state": "asked", "by": by, "n": 0, "told": -1, "orders": {}})
        s._emit(m, "ExchangeInstructionStepped", {"instruction_id": iid, "step": "asked"}); return iid

    def instruction_live(s, m, iid):
        """Only the partner's own answer makes it live."""
        x = s._get(s.ins, m, iid)
        if x["state"] != "asked":
            return False
        x["state"] = "live"; s._emit(m, "ExchangeInstructionStepped", {"instruction_id": iid, "step": "live"}); return True

    def end_instruction(s, m, iid):
        """Anybody who may see it may end it, at once; what the partner already began is an order like any other."""
        x = s._get(s.ins, m, iid)
        if x["state"] == "ended":
            return False
        x["state"] = "ended"; s._emit(m, "ExchangeInstructionStepped", {"instruction_id": iid, "step": "ended"}); return True

    @staticmethod
    def due(x, n):
        """The n-th time of a repeating instruction, counted from its first day, so the 31st stays the last day of a shorter month."""
        if x["every"] == "week":
            return x["start"] + n * 7 * DAY
        d = datetime.datetime.fromtimestamp(x["start"], datetime.timezone.utc); y, mo = divmod(d.month - 1 + n, 12)
        first = datetime.date(d.year + y, mo + 1, 1); last = (datetime.date(first.year + first.month // 12, first.month % 12 + 1, 1) - datetime.timedelta(days=1)).day
        return int(d.replace(year=first.year, month=first.month, day=min(d.day, last)).timestamp())

    def instruction_made(s, m, iid, partner_ref):
        """The partner reports that it carried the instruction out. Outside what the person set it is refused and shown, never accepted quietly."""
        x, now = s._get(s.ins, m, iid), s.now()
        if partner_ref in x["orders"]:
            return {"ok": True, "n": x["orders"][partner_ref]}                       # the same report twice is one time
        early = x["every"] is not None and now < s.due(x, x["n"])
        if x["state"] != "live" or now >= x["until"] or x["spent"] + x["each"] > x["most"] or early:
            s.f.emit(m, "AlertSent", {"kind": "exchange_outside_instruction", "ref": iid, "detail": {"reference": partner_ref}}, "exchange-instruction-soon", now)
            return {"ok": False, "why": "outside"}
        n = x["n"]; x["orders"] = {**x["orders"], partner_ref: n}; x["n"], x["spent"] = n + 1, x["spent"] + x["each"]
        s._tell(m, "exchange_instruction_done", f"ins:{iid}:{n}", now, facts={"amount_minor": x["each"], "currency": x["from"], "left_minor": x["most"] - x["spent"]}, record=iid)
        if x["target"] is not None or x["spent"] + x["each"] > x["most"]:
            s.end_instruction(m, iid)
        return {"ok": True, "n": n}

    # ---- being paid from abroad ----------------------------------------------------------------------------------------------------------------
    def ask(s, m, amount, currency, days):
        """A link that asks for an amount. Its code is given once and kept only as a fingerprint."""
        if type(amount) is not int or amount <= 0 or type(days) is not int or not 1 <= days <= R["ask"]["most_days"]:
            raise ValueError("a whole amount, and a number of days")
        aid, code = secrets.token_hex(8), secrets.token_urlsafe(24)
        s.asks.put(f"{m}|{aid}", {"code": hashlib.sha256(code.encode()).hexdigest(), "amount": amount, "currency": currency, "until": s.now() + days * DAY, "state": "open", "ref": None})
        s._emit(m, "ExchangeAskStepped", {"ask_id": aid, "step": "made"}); return {"id": aid, "code": code}

    def _by_code(s, code):
        h = hashlib.sha256(code.encode()).hexdigest()
        return next(((k.split("|", 1), x) for k, x in s.asks.items() if secrets.compare_digest(x["code"], h)), (None, None))

    def ask_seen(s, code):
        """What the payer sees: how much is asked. Nothing about who else was asked, and nothing when it is over."""
        _, x = s._by_code(code)
        return {"amount": x["amount"], "currency": x["currency"]} if x and x["state"] == "open" and s.now() < x["until"] else None

    def ask_paid(s, code, arrived, partner_ref):
        """Only the partner's answer: the exact amount arrived. The same answer twice is one payment, another one is not taken."""
        key, x = s._by_code(code)
        if x is None or x["state"] == "ended":
            return {"ok": False, "why": "over"}
        if x["state"] == "paid":
            return {"ok": x["ref"] == partner_ref, **({} if x["ref"] == partner_ref else {"why": "paid_twice"})}
        if arrived != x["amount"]:
            return {"ok": False, "why": "other_amount"}
        x.update({"state": "paid", "ref": partner_ref}); s._tell(key[0], "exchange_ask_paid", f"ask:{key[1]}", s.now(), facts={"amount_minor": arrived, "currency": x["currency"]}, record=key[1])
        s._emit(key[0], "ExchangeAskStepped", {"ask_id": key[1], "step": "ended"}); return {"ok": True}

    def end_ask(s, m, aid):
        x = s._get(s.asks, m, aid)
        if x["state"] != "open":
            return False
        x["state"] = "ended"; s._emit(m, "ExchangeAskStepped", {"ask_id": aid, "step": "ended"}); return True

    # ---- a partner's statement -------------------------------------------------------------------------------------------------------------------
    def statement(s, m, rows, since, until):
        """Each line of the partner's statement beside our settled orders: [reference, amount, arrived]. What does not fit is named for a person."""
        ours = {o["ref"]: o for _, o in s.o.orders.items() if o["merchant"] == m and o["state"] == "settled" and not o["practice"] and since <= o["settled_at"] < until}
        same, differs, unknown, seen = 0, [], [], set()
        for ref, amount, arrived in rows:
            o = ours.get(ref)
            if o is None or ref in seen:
                unknown.append(ref)
            elif (o["amount"], o["to_amount"]) == (amount, arrived):
                same += 1
            else:
                differs.append(ref)
            seen.add(ref)
        missing = [r for r in ours if r not in seen]; left = len(differs) + len(unknown) + len(missing)
        s._emit(m, "ExchangeStatementChecked", {"statement_id": secrets.token_hex(8), "matched": same, "open": left})
        return {"matched": same, "differs": differs, "not_with_us": unknown, "not_with_them": missing}

    # ---- following the log, and the clock -----------------------------------------------------------------------------------------------------------
    def _follow(s, m, type_, p, ts):
        if type_ == "ExchangeOrderPlaced" and not p["practice"]:
            s._look(m, p)
        elif type_ == "ExchangeOrderPaid":
            s.paid.put(p["order_id"], {"m": m, "at": s.now(), "said": False})
        elif type_ in ("ExchangeSettled", "ExchangeOrderFailed", "ExchangeRefunded"):
            s.paid.pop(p["order_id"])

    def _look(s, m, p):
        """Signs for the partner, who alone decides. Amounts are compared only in the same currency, never by a guessed rate."""
        F, now, oid = R["flags"], s.now(), p["order_id"]
        done = [o["amount"] for _, o in s.o.orders.items() if o["merchant"] == m and o["state"] == "settled" and not o["practice"] and o["from"] == p["currency"]]
        kinds = ["much_bigger"] if len(done) >= F["bigger_after"] and p["amount"] > max(done) * F["bigger_times"] else []
        x = s.flags.get(m) or {"at": []}; at = [t for t in x["at"] if now - t <= F["quick_s"]] + [now]
        if s._list:
            at = []
        else:
            s.flags.put(m, {"at": at})
        if len(at) >= F["quick_count"]:
            kinds.append("many_quickly")
        for k in kinds:
            s._emit(m, "ExchangeOrderFlagged", {"order_id": oid, "kind": k})

    def _clock(s, kind, subjects, now):
        now = int(now)
        if kind != "minutely":
            return []
        for k, x in s.holds.items():
            m, hid = k.split("|", 1)
            if m in subjects and x["on"] and now >= x["until"]:
                x["on"] = False; s._emit(m, "ExchangeRateHoldEnded", {"hold_id": hid, "how": "over"})
        for k, x in s.ins.items():
            m, iid = k.split("|", 1)
            if m in subjects and x["state"] != "ended" and now >= x["until"]:
                s.end_instruction(m, iid)
        for k, x in s.asks.items():
            m, aid = k.split("|", 1)
            if m in subjects and x["state"] == "open" and now >= x["until"]:
                s.end_ask(m, aid)
        return []

    # ---- the automations ----------------------------------------------------------------------------------------------------------------------------
    def handlers(s):
        return {"rate-alert": s.rate_alert, "exchange-payee-changed": s.payee_changed, "exchange-instruction-soon": s.instruction_soon,
                "exchange-refund-due": s.refund_due, "exchange-order-checking": s.order_checking, "exchange-order-late": s.order_late, "exchange-hold-ending": s.hold_ending}

    def rate_alert(s, m, p, now):
        n = 0
        for aid, a in s._mine(s.alerts, m):
            r = s.fresh(a["from"], a["to"], now) if a["on"] else None
            if r and (X.reached(r, a["target"]) if a["up"] else X.reached(a["target"], r)):
                a["on"] = False
                n += s._tell(m, "exchange_rate_reached", f"rate:{aid}", now, who=a["who"], facts={"from": a["from"], "to": a["to"]}, record=aid)
        return {"told": n, "why": "a rate you asked about was reached; nothing was exchanged, and the price you would get is shown before you decide"} if n else None

    def payee_changed(s, m, p, now):
        if p["step"] == "stopped":
            return None
        s._tell(m, "exchange_payee_changed", f"payee:{p['payee_id']}:{p['usable_from']}", now, facts={"new": p["step"] == "added", "usable_from": p["usable_from"]}, record=p["payee_id"])
        return {"told": 1, "why": "a receiver was added or its bank details changed; no money can go there for a day, so you have time to stop it"}

    def instruction_soon(s, m, p, now):
        n = 0
        for iid, x in s._mine(s.ins, m):
            if x["state"] == "live" and x["every"] is not None:
                t = s.due(x, x["n"])
                if x["told"] < x["n"] and 0 <= t - now <= R["instruction"]["tell_before_s"] and t < x["until"]:
                    x["told"] = x["n"]; n += s._tell(m, "exchange_instruction_soon", f"soon:{iid}:{x['n']}", now, facts={"amount_minor": x["each"], "currency": x["from"], "at": iso(t)}, record=iid)
        return {"told": n, "why": "your standing instruction runs tomorrow; you can still stop it"} if n else None

    def refund_due(s, m, p, now):
        s._tell(m, "exchange_refund_due", f"back:{p['order_id']}", now, facts={"amount_minor": p["amount"], "currency": p["currency"]}, record=p["order_id"])
        return {"told": 1, "why": "the money could not be delivered, so all of it is owed back to you by the licensed partner; it is followed until it is back"}

    def order_checking(s, m, p, now):
        if p["state"] != "checking" or not s._tell(m, "exchange_checking", f"check:{p['order_id']}", now, record=p["order_id"]):
            return None
        return {"told": 1, "why": "the licensed partner is checking this order, as the law asks of it; it may ask you for a paper"}

    def order_late(s, m, p, now):
        n = 0
        for oid, x in s.paid.items():
            if x["m"] == m and not x["said"] and now - x["at"] >= LATE_S and s.o.orders[oid]["state"] in ("paid", "checking"):
                x["said"] = True; n += s._tell(m, "exchange_late", f"late:{oid}", now, record=oid)
        return {"told": n, "why": "an order was paid a day ago and has not arrived; the partner is asked, and you see every step"} if n else None

    def hold_ending(s, m, p, now):
        n = 0
        for hid, x in s._mine(s.holds, m):
            if x["on"] and not x["said"] and 0 < x["until"] - now <= DAY:
                x["said"] = True; n += s._tell(m, "exchange_hold_ending", f"hold:{hid}", now, facts={"until": iso(x["until"])}, record=hid)
        return {"told": n, "why": "a rate held for you ends within a day"} if n else None


def register(flow, platform):
    platform.exchange_cloud = ExchangeCloud(flow, platform)
    return platform.exchange_cloud
