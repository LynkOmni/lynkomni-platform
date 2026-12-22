"""The automations of build section 4 (LynkAcc, LynkInv, LynkCRM, LynkStat, LynkFiles, LynkVote, LynkBooking, LynkExchange and the
ad share), each registered in catalog/automations.v1.json and run by LynkFlow (services/flow.py). Found unwired by the deep scan of
22 December 2026 and built as catch-up 10.

Every handler works only through the service that owns the records (platform.books, invoicing, crm, stats, files, vote,
booking_office, exchange_office, ads, hr); none keeps a second copy of another service's records. None moves money, files with an
authority, pays anyone or changes a credential: money counts only on the provider's or partner's answer, drafts wait for a person,
and a message to a customer goes only where that customer agreed to the channel.

The office services write their facts straight to the log, so this module follows the log (one observer) and offers each fact to
LynkFlow under the trigger name the register uses. A fact is offered once: the trigger id is the fingerprint of the fact itself."""
import hashlib, json, time

from core import accounts as AC, books as B
from services.improvements import Table

DAY = 86400
# the log's own event names -> the trigger names of catalog/automations.v1.json
FOLLOWS = {"expense.recorded": "ExpenseRecorded", "bill.recorded": "ExpenseRecorded", "expense_claim.submitted": "ExpenseRecorded",
           "invoice.payment": "PaymentConfirmed", "refund.recorded": "RefundConfirmed", "sale.recorded": "any_sale_or_refund",
           "sale.voided": "any_sale_or_refund", "VoteOpened": "VoteOpened", "BallotCast": "BallotCast",
           "VoteResultCertified": "VoteResultCertified", "SignatureCompleted": "SignatureCompleted", "BookingPaid": "BookingPaid",
           "ExchangeSettled": "ExchangeSettled", "repair.status_changed": "RepairStatusChanged", "bank.statement_imported": "StatementImported"}
PAID_STATES = ("paid",)                                    # survey-after-invoice-paid asks only once the whole invoice is paid
ALSO = {"refund.recorded": ["any_sale_or_refund"]}        # a refund is watched for anomalies too
WATCH = {"window": DAY, "voids": 5, "refunds": 5}          # anomaly-watch: this many in a day is worth a look (a flag, never an accusation)
VOTE_WATCH = {"window": 600, "ballots": 50}               # vote-anomaly-watch: this many ballots in ten minutes is flagged for the observers
QUIET_DAYS = 7                                             # follow-up-tasks: a quote with no answer after a week
LAPSED_DAYS = 90                                           # lapsed-customers: no activity for this long
WARRANTY_DAYS = 30                                         # warranty-reminder: this long before the end
SIGN_REMIND_AFTER, SIGN_REMIND_BEFORE = 3 * DAY, 2 * DAY   # docs-signature-reminder


def _fp(*parts):
    return hashlib.sha256(json.dumps(parts, sort_keys=True, default=str).encode()).hexdigest()[:24]
def _day(t): return time.strftime("%Y-%m-%d", time.gmtime(t))
def _month(t): return time.strftime("%Y-%m", time.gmtime(t))


class OfficeAutomations:
    def __init__(s, flow, platform):
        s.f, s.p, db = flow, platform, platform.c.store.db
        s.done, s.learnt, s.tasks = Table(db, "oa_done"), Table(db, "oa_learnt"), Table(db, "oa_tasks")
        s.warranties, s.repairs = Table(db, "oa_warranties"), Table(db, "oa_repairs")
        platform.c.store.observers.append(s._follow)
        flow.tick_hooks.append(s._daily)
        for aid, fn in s._handlers().items():
            flow.handle(aid, fn)

    # ---- plumbing ----------------------------------------------------------------------------------------------------------------
    def _follow(s, m, type_, payload, ts):
        if type_ == "document.issued" and payload.get("kind") == "quote": s.fire(m, "QuoteSent", payload, ts)
        if type_ == "invoice.payment" and payload.get("state") in PAID_STATES: s.fire(m, "InvoicePaid", payload, ts)
        for trig in [FOLLOWS[type_]] + ALSO.get(type_, []) if type_ in FOLLOWS else []:
            if payload.get("by_automation"): continue
            s.fire(m, trig, payload, ts)
    def _daily(s, kind, subjects, now):
        """Quotes go quiet with time, not with an event: once a day each business's open quotes are looked at again."""
        out = []
        if kind == "daily":
            for m in subjects: out += s.fire(m, "QuoteSent", {"sweep": _day(now if now is not None else time.time())}, now=now)
        return out
    def fire(s, m, trigger, payload, ts=None, now=None):
        """Offer one fact to LynkFlow under its register trigger name; the same fact is never offered twice."""
        return s.f.on_event(m, {"id": "oa:" + _fp(trigger, m, payload, ts), "type": trigger, "payload": dict(payload)}, now=now)
    def _once(s, key):
        if key in s.done: return False
        s.done.put(key, {"at": int(time.time())}); return True
    def _tell(s, m, kind, ref, detail, aid):
        s.p.c.store.append(m, "server", "AlertSent", {"kind": kind, "ref": ref, "detail": detail, "by_automation": aid})
    def _tb(s, m): return AC.trial_balance(s.p.accountant.journal(m))
    def _channel(s, m, rid, marketing=False):
        """The first channel this customer agreed to, or None: nothing is sent without it."""
        if rid not in s.p.crm.recs: return None
        return next((c for c in ("chat", "email", "sms", "push") if s._may(m, rid, c, marketing)), None)
    def _may(s, m, rid, channel, marketing):
        try: return s.p.crm.may_message(m, rid, channel, marketing)
        except Exception: return False

    # ---- the after-sale records LynkCRM's reminders need (warranties and repair tickets; plan limits in billing FEATURES lynkcrm) ---
    def add_warranty(s, m, customer, item, ends_on):
        if not s.p.billing.entitlement(m, "lynkcrm").get("warranties"): raise PermissionError("warranties need LynkCRM")
        wid = _fp("w", m, customer, item, ends_on); s.warranties.put(wid, {"merchant": m, "customer": customer, "item": item, "ends_on": ends_on, "reminded": False}); return wid
    def open_repair(s, m, customer, item, now=None):
        cap = s.p.billing.entitlement(m, "lynkcrm").get("repair_tickets", 0)
        month = _month(now or time.time())
        used = sum(1 for _, r in s.repairs.items() if r["merchant"] == m and r["month"] == month)
        if cap is not None and used >= cap: raise PermissionError("repair tickets used up for this LynkCRM plan this month")
        rid = _fp("r", m, customer, item, used, month)
        s.repairs.put(rid, {"merchant": m, "customer": customer, "item": item, "step": "received", "month": month, "told": []}); return rid
    def move_repair(s, m, rid, step):
        r = s.repairs[rid]
        if r["merchant"] != m: raise KeyError("no such repair")
        order = ["received", "checked", "repairing", "ready", "collected"]
        if step not in order or order.index(step) <= order.index(r["step"]): raise ValueError("a repair only moves forward")
        r["step"] = step
        s.p.c.store.append(m, "server", "repair.status_changed", {"repair": rid, "step": step, "customer": r["customer"]})
        return step

    # ---- handlers ----------------------------------------------------------------------------------------------------------------
    def _handlers(s):
        p = s.p

        # LynkAcc
        def bank_match(f, m, pl, now):
            if pl.get("sha256") and not s._once(f"bank|{m}|{pl['sha256']}"): return None      # the same statement is matched once
            items = pl.get("book_items")
            if items is None:                                       # what the books expect from the bank: every invoice payment with a reference
                items = [{"id": f"{iid}:{i}", "amount": pay["amount_minor"], "day": int(now // DAY), "ref": pay.get("ref")}
                         for iid, v in p.invoicing.inv.items() if v["merchant"] == m for i, pay in enumerate(v["payments"]) if pay.get("method") != "cash"]
            r = p.books.match_bank(m, items, pl.get("days"))
            if not r["matched"] and not r["unmatched"]: return None
            return {"matched": len(r["matched"]), "to_review": len(r["unmatched"]), "pairs": r["matched"],
                    "why": "a statement arrived; lines with the same amount and a matching reference or a near date were matched, the rest wait for a person"}

        def expense_categorise(f, m, pl, now):
            payee = (pl.get("supplier") or pl.get("payee") or "").strip().lower()
            if not payee: return None
            key = f"{m}|{payee}"
            if pl.get("corrected_account"):                        # the owner's correction is what it learns from
                s.learnt.put(key, {"account": pl["corrected_account"]}); return None
            known = s.learnt.get(key)
            if not known or known["account"] == pl.get("account"): return None
            return {"suggested_account": known["account"], "for": pl.get("bill") or pl.get("claim") or pl.get("expense"),
                    "why": "this payee was put in this category before; the suggestion can be undone and a correction teaches the next one"}

        def month_close_checklist(f, m, pl, now):
            done = list(pl.get("done") or [])
            missing = B.close_missing(done)
            total = len(B.BOOKS["closing"]["checklist"])
            score = (total - len(missing)) * 100 // total
            s._tell(m, "month_close_checklist", _month(now), {"missing": missing, "health": score}, "month-close-checklist")
            return {"missing": missing, "health": score, "why": "the month ended; this is what is still to do before the books can be closed"}

        def tax_return_prepare(f, m, pl, now):
            tb = s._tb(m)
            collected, paid = tb.get("2100", 0), tb.get("1300", 0)
            if not collected and not paid: return None
            return {"period": pl.get("tax_period") or _month(now), "tax_collected_minor": collected, "tax_paid_minor": paid, "to_pay_minor": collected - paid,
                    "why": "the tax period ended; the figures come from the books and nothing is filed until the owner confirms and the authority answers"}

        def payroll_run_prepare(f, m, pl, now):
            period = pl.get("pay_period") or _month(now)
            if not s._once(f"payroll|{m}|{period}"): return None
            out = p.hr.payroll(m, period, "lynkflow", week_minutes=pl.get("week_minutes"), commission=pl.get("commission"))
            if not out["gross"]: return None
            return {"period": period, "staff": len(out["figures"]), "gross_minor": out["gross"], "draft": out["draft"],
                    "why": "pay day is near; payroll is only a draft in LynkAcc that a second person posts, and nobody is paid before the owner approves"}

        # LynkInv
        def recurring_invoice_issue(f, m, pl, now):
            issued = [r for r in p.invoicing.run_due(pl.get("today_day", int(now // DAY))) if p.invoicing.inv[r["id"]]["merchant"] == m]
            if not issued: return None
            links = 0
            for r in issued:
                try: p.invoicing.pay_link(m, r["id"]); links += 1
                except Exception: pass                              # pay links are "Coming to your country soon." until the payment partner is signed
            return {"issued": [r["id"] for r in issued], "pay_links": links, "why": "a recurring invoice was due; each period is issued once, with its pay link where pay links are on"}

        def invoice_reminders(f, m, pl, now):
            owing = {v["customer"] for _, v in p.invoicing.inv.items() if v["merchant"] == m}
            consented = {c: [ch for ch in ("chat", "email", "sms") if s._may(m, c, ch, False)] for c in owing}
            sent = p.invoicing.remind_due(m, pl.get("today") or _day(now), consented)
            return {"reminders": sent, "why": "an unpaid invoice reached a reminder step; a reminder goes once per step, only on a channel the customer agreed to, and stops when it is paid, promised or disputed"} if sent else None

        def payment_match(f, m, pl, now):
            iid = pl.get("invoice")
            if iid not in p.invoicing.inv or pl.get("method") == "cash": return None
            v = p.invoicing.inv[iid]
            if v["merchant"] != m or not s._once(f"paymatch|{iid}|{len(v['payments'])}"): return None
            return {"invoice": iid, "state": v["state"], "outstanding_minor": p.invoicing.outstanding(iid),
                    "why": "the provider confirmed this payment, so the invoice shows it and the books hold it in the payments clearing account until the payout"}

        def refund_credit_note(f, m, pl, now):
            iid, amount = pl.get("invoice"), pl.get("amount_minor", 0)
            if iid not in p.invoicing.inv or amount <= 0: return None
            v = p.invoicing.inv[iid]
            if v["merchant"] != m or not s._once(f"refundnote|{iid}|{amount}|{pl.get('ref')}"): return None
            return {"invoice": iid, "credit_note_minor": min(amount, v["total_minor"] - v["credited_minor"]), "reason": "refund",
                    "why": "a refund was confirmed for this invoice; the credit note is a draft, because an issued invoice never changes and a person confirms the note"}

        # LynkCRM
        def duplicate_customers(f, m, pl, now):
            groups = [g for g in p.crm.duplicates(m) if len(g) > 1 and s._once(f"dup|{m}|{'|'.join(g)}")]
            return {"groups": groups, "why": "these records share an email, a phone number or a name at the same company; a merge is shown first and can be undone"} if groups else None

        def follow_up_tasks(f, m, pl, now):
            out = []
            for did, d in p.invoicing.docs.items():
                if d["merchant"] != m or d["kind"] != "quote" or d.get("invoice") or d.get("state") == "accepted": continue
                if now - d["issued_at"] < QUIET_DAYS * DAY or f"{m}|{did}" in s.tasks: continue
                s.tasks.put(f"{m}|{did}", {"merchant": m, "about": did, "customer": d.get("customer"), "kind": "follow_up", "made": int(now), "done": False})
                out.append(did)
            return {"tasks": out, "why": "a quote has had no answer for a week; a follow-up task was added and can be removed"} if out else None

        def consented_greetings(f, m, pl, now):
            today = (pl.get("today") or _day(now))[5:]
            out = []
            for rid, r in p.crm.recs.items():
                if r["merchant"] != m or r.get("merged_into") or str(r["fields"].get("birthday", ""))[5:] != today: continue
                ch = s._channel(m, rid, marketing=True)
                if ch and s._once(f"greet|{rid}|{(pl.get('today') or _day(now))[:4]}"): out.append({"record": rid, "channel": ch, "kind": "birthday"})
            return {"drafts": out, "why": "it is their birthday and they agreed to hear from you on this channel; the message is a draft you send or drop"} if out else None

        def lapsed_customers(f, m, pl, now):
            out = []
            for rid, r in p.crm.recs.items():
                if r["merchant"] != m or r.get("merged_into") or r.get("kind") != "customer": continue
                last = max([e["at"] for e in (r.get("timeline") or [])] or [0])
                last = last if isinstance(last, (int, float)) else time.mktime(time.strptime(str(last)[:10], "%Y-%m-%d"))
                if last and now - last >= LAPSED_DAYS * DAY and s._once(f"lapsed|{rid}|{_month(now)}"): out.append(rid)
            return {"customers": out, "offer": "draft", "why": "these customers have not bought for three months; the win-back offer is a draft for you and is never used for adverts"} if out else None

        def warranty_reminder(f, m, pl, now):
            out = []
            for wid, w in s.warranties.items():
                if w["merchant"] != m or w["reminded"]: continue
                left = (time.mktime(time.strptime(w["ends_on"], "%Y-%m-%d")) - time.mktime(time.gmtime(now))) // DAY
                ch = s._channel(m, w["customer"])
                if 0 <= left <= WARRANTY_DAYS and ch:
                    w["reminded"] = True
                    p.c.store.append(m, "server", "warranty.reminder", {"warranty": wid, "channel": ch, "ends_on": w["ends_on"], "by_automation": "warranty-reminder"})
                    out.append(wid)
            return {"reminded": out, "why": "a warranty ends within a month; the customer is told once, on a channel they agreed to"} if out else None

        def repair_status(f, m, pl, now):
            r = s.repairs.get(pl.get("repair"))
            if not r or r["merchant"] != m or pl["step"] in r["told"]: return None
            ch = s._channel(m, r["customer"])
            if not ch: return None
            r["told"] = r["told"] + [pl["step"]]
            p.c.store.append(m, "server", "repair.update_sent", {"repair": pl["repair"], "step": pl["step"], "channel": ch, "by_automation": "repair-status"})
            return {"repair": pl["repair"], "step": pl["step"], "channel": ch, "why": "the repair moved a step; the customer is told each step once, on a channel they agreed to"}

        # LynkStat
        def daily_alert(f, m, pl, now):
            fig = p.stats.figures(m)
            if not any(fig[k] for k in ("sales", "refunds", "orders", "invoices_open")): return None      # never sent with nothing to say
            s._tell(m, "daily_alert", _day(now), {k: fig[k] for k in ("sales", "refunds", "orders", "invoices_open")}, "daily-alert")
            return {"figures": {k: fig[k] for k in ("sales", "refunds", "orders", "invoices_open")}, "why": "this is the daily alert at the time you chose, from your own figures"}

        def weekly_insight(f, m, pl, now):
            fig = p.stats.figures(m)
            notes = []
            if fig["sales"] and fig["refunds"] * 10 > fig["sales"]: notes.append("refunds_high")
            if fig["invoices_open"] > fig["invoices_paid"]: notes.append("more_open_than_paid")
            if fig["sales"] and fig["expenses"] + fig["cost_of_sales"] > fig["sales"]: notes.append("spending_above_sales")
            if not notes: return None                             # nothing worth a note this week
            return {"notes": notes, "figures": fig, "labelled": "suggestion", "why": "a weekly look at your figures; each note opens a draft and nothing is done without you"}

        def monthly_report(f, m, pl, now):
            period = pl.get("month") or _month(now)
            if not s._once(f"report|{m}|{period}"): return None
            fig = p.stats.figures(m)
            return {"period": period, "report": fig, "fingerprint": _fp(period, fig), "why": "the month ended; the report is built from the books, LynkInv and LynkCRM and keeps no customer's personal data"}

        def anomaly_watch(f, m, pl, now):
            since = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(now - WATCH["window"]))
            voids = sum(1 for e in p.c.store.of(m, "sale.voided") if e["ts"] >= since)
            refunds = sum(1 for e in p.c.store.of(m, "refund.recorded") if e["ts"] >= since)
            found = [k for k, n in (("voids", voids), ("refunds", refunds)) if n >= WATCH[k]]
            if not found or not s._once(f"anomaly|{m}|{_day(now)}|{','.join(found)}"): return None
            s._tell(m, "anomaly", _day(now), {"voids": voids, "refunds": refunds}, "anomaly-watch")
            return {"found": found, "voids": voids, "refunds": refunds, "why": "more voids or refunds than usual in a day; this is only a flag to look at, never an accusation"}

        def stock_out_forecast(f, m, pl, now):
            low = [x for x in (pl.get("items") or []) if x.get("daily_sold_milli", 0) > 0 and x["on_hand_milli"] // x["daily_sold_milli"] <= x.get("lead_days", 7)]
            if not low: return None
            return {"restock": [{"item": x["item"], "days_left": x["on_hand_milli"] // x["daily_sold_milli"], "suggest_milli": x["daily_sold_milli"] * 2 * x.get("lead_days", 7)} for x in low],
                    "labelled": "estimate", "why": "at the pace of recent sales these items run out before a delivery could arrive; the restock order is a draft"}

        def cash_forecast(f, m, pl, now):
            tb = s._tb(m)
            cash = tb.get("1000", 0) + tb.get("1010", 0) + tb.get("1020", 0)
            owed_in = sum(p.invoicing.outstanding(i) for i, v in p.invoicing.inv.items() if v["merchant"] == m and v["state"] not in ("paid", "void", "credited", "written_off"))
            owed_out = sum(b.get("total_minor", 0) - b.get("paid_minor", 0) for _, b in p.books.bills.items() if b["merchant"] == m and b.get("state") != "paid")
            ends = cash + owed_in - owed_out
            if not (cash or owed_in or owed_out): return None      # never sent with nothing to say
            return {"cash_minor": cash, "to_come_in_minor": owed_in, "to_go_out_minor": owed_out, "expected_minor": ends, "short": ends < 0, "labelled": "estimate",
                    "why": "a weekly look at cash: what you hold, what customers owe and what you owe; any finance offer is only a draft and needs your consent"}

        # LynkFiles
        def docs_signature_reminder(f, m, pl, now):
            out = []
            for rid, r in p.files.requests.items():
                if r["merchant"] != m or p.files.state(rid) not in ("partly_signed", "sent"): continue
                sent_at = r["until"] - _link_days() * DAY
                for which, due in (("after", now - sent_at >= SIGN_REMIND_AFTER), ("before", r["until"] - now <= SIGN_REMIND_BEFORE)):
                    if due and s._once(f"signremind|{rid}|{which}|{len(r['signed'])}"):
                        p.c.store.append(m, "server", "signature.reminder", {"request_id": rid, "which": which, "by_automation": "docs-signature-reminder"}); out.append([rid, which])
            return {"reminded": out, "why": "it is this signer's turn and the link ends soon or three days have passed; one reminder each, never after they signed"} if out else None

        def signature_request_expiry(f, m, pl, now):
            out = [rid for rid, r in p.files.requests.items() if r["merchant"] == m and p.files.state(rid) == "expired" and s._once(f"signexp|{rid}")]
            for rid in out: s._tell(m, "signature_request_expired", rid, {}, "signature-request-expiry")
            return {"expired": out, "why": "the signing links ended before everyone signed; the request is closed and nothing is shown as signed that was not"} if out else None

        def share_link_expiry(f, m, pl, now):
            out = []
            for lid, l in p.files.links.items():
                if l["merchant"] == m and not l["stopped"] and now >= l["until"]:
                    p.files.stop_link(m, lid); out.append(lid)
            return {"stopped": len(out), "why": "these share links reached their end date and no longer open"} if out else None

        def signed_copy_to_record(f, m, pl, now):
            rid = pl.get("request_id")
            r = p.files.requests.get(rid) if rid else None
            if not r or r["merchant"] != m or not s._once(f"signedcopy|{rid}"): return None
            d = p.files.docs.get(r["document"])
            return {"document": r["document"], "record_kind": d.get("record_kind"), "record": d.get("record_id"), "sha256": r["sha256"],
                    "why": "everyone signed; the signed version stays under the record it belongs to, with its fingerprint"}

        # LynkVote
        def vote_invite_on_open(f, m, pl, now):
            vid = pl["vote_id"]
            if not s._once(f"voteinvite|{vid}"): return None
            n = sum(1 for k, _ in p.vote.voters.items() if k.startswith(vid + "|"))
            p.c.store.append(m, "server", "vote.invitations_sent", {"vote_id": vid, "voters": n, "by_automation": "vote-invite-on-open"})
            return {"vote": vid, "invited": n, "why": "the vote opened; every voter on the locked roll gets the invitation once, in their language"}

        def vote_reminder_rounds(f, m, pl, now):
            out = []
            for vid, v in p.vote.votes.items():
                if v["merchant"] != m or v["state"] != "open": continue
                for i, at in enumerate(v["rules"].get("reminders") or pl.get("reminders", {}).get(vid, []), 1):
                    if now >= at and s._once(f"voteremind|{vid}|{i}"): out.append([vid, i, p.vote.remind(m, vid, i)])
            return {"rounds": out, "why": "the organiser set this reminder time; only voters who have not voted yet are reminded, once each round"} if out else None

        def vote_close_on_time(f, m, pl, now):
            out = []
            for vid, v in p.vote.votes.items():
                if v["merchant"] == m and v["state"] == "open" and v["rules"].get("closes_at") and now >= v["rules"]["closes_at"]:
                    out.append([vid, p.vote.close(m, vid)])
            return {"closed": out, "why": "the closing time in the vote's locked rules was reached; the number of ballots and the head of the public list are published"} if out else None

        def vote_roll_sync(f, m, pl, now):
            out = []
            for vid, v in p.vote.votes.items():
                if v["merchant"] != m or v["roll_locked"]: continue
                have, want = set(v["roll"]), set(pl.get("members") or [])
                add, drop = sorted(want - have), sorted(have - want)
                if (add or drop) and s._once(f"rollsync|{vid}|{_fp(add, drop)}"): out.append({"vote": vid, "add": len(add), "remove": len(drop)})
            return {"updates": out, "why": "members changed before the roll locked; the update is a draft the organiser confirms, and a locked roll is never touched"} if out else None

        def vote_anomaly_watch(f, m, pl, now):
            vid = pl["vote_id"]
            since = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(now - VOTE_WATCH["window"]))
            n = sum(1 for e in p.c.store.of(m, "BallotCast") if e["payload"]["vote_id"] == vid and e["ts"] >= since)
            mism = any(x == "mismatch" for x in (p.vote.check_mirrors(m, vid) or {}).values()) if p.vote.votes[vid].get("mirrors") else False
            if n < VOTE_WATCH["ballots"] and not mism: return None
            if not s._once(f"voteanomaly|{vid}|{int(now // VOTE_WATCH['window'])}"): return None
            p.vote.flag(m, vid, "burst" if n >= VOTE_WATCH["ballots"] else "mirror_mismatch")
            return {"vote": vid, "ballots_in_window": n, "why": "an unusual pattern of ballots; it is flagged for the organiser and observers, and no ballot is removed and nobody is named"}

        def vote_results_notice(f, m, pl, now):
            vid = pl["vote_id"]
            if not s._once(f"voteresults|{vid}"): return None
            n = sum(1 for k, _ in p.vote.voters.items() if k.startswith(vid + "|"))
            p.c.store.append(m, "server", "vote.results_notice_sent", {"vote_id": vid, "voters": n, "by_automation": "vote-results-notice"})
            return {"vote": vid, "told": n, "why": "the result was certified; voters are told it is published, with the link to the proofs"}

        # LynkBooking
        def booking_money_to_books(f, m, pl, now):
            bid = pl.get("booking_id")
            r = p.booking_office.bk.get(f"{m}|{bid}")
            if not r or not s._once(f"bookmoney|{m}|{_fp(pl)}"): return None
            return {"booking": bid, "held_minor": r["held"], "earned_minor": r["earned"],
                    "why": "a booking payment was confirmed; it is held as received in advance until check-in and earned from then"}

        def booking_commission_record(f, m, pl, now):
            bid = pl.get("booking_id")
            r = p.booking_office.bk.get(f"{m}|{bid}")
            # the booking service marks the payment that completes a booking (paid in full and the visit happened, or its kept fee is final);
            # until that mark the money is only held and may still go back, so nothing is charged on it
            if not r or not r.get("confirmed") or not pl.get("complete") or r.get("commission") is not None: return None
            amount = p.booking_office.record_commission(m, bid, pl.get("paid_tickets", 0))
            return {"booking": bid, "commission_minor": amount, "why": "LynkBooking brought this customer, so its commission is worked out by the locked rule and recorded once; your own customers are never charged"} if amount else None

        def booking_company_invoice(f, m, pl, now):
            out = []
            for row in pl.get("companies") or []:
                inv = p.booking_office.company_invoice(m, row["customer"], row["company_record"], row["start"], row["end"])
                if inv: out.append(inv["id"] if isinstance(inv, dict) else inv)
            return {"invoices": out, "why": "the month ended; one invoice per company for its bookings, each booking invoiced once, for the owner to confirm"} if out else None

        # LynkExchange
        def exchange_to_books(f, m, pl, now):
            oid = pl.get("order_id") or pl.get("order")
            if not oid or not s._once(f"exbooks|{oid}"): return None
            return {"order": oid, "why": "the licensed partner settled this exchange; the books hold foreign money at cost and book a rate gain or loss only when it comes back"}

        def exchange_pays_invoice_or_bill(f, m, pl, now):
            oid = pl.get("order_id") or pl.get("order")
            o = p.exchange_office.orders.get(oid) if oid else None
            target = o and (o.get("invoice") or o.get("bill"))
            if not target or not s._once(f"expays|{oid}"): return None
            return {"order": oid, "paid": target, "why": "the partner settled; the invoice or bill this exchange was for is recorded as paid once"}

        def exchange_proof_on_settle(f, m, pl, now):
            oid = pl.get("order_id") or pl.get("order")
            if not oid: return None
            proof = p.exchange_office.proof(m, oid)
            return {"order": oid, "proof": proof["document_id"], "why": "you switched this on: a proof of exchange is kept in LynkFiles with a code anyone can check"}

        # the links from LynkAttend, LynkQueue and LynkSurvey into the office services (NEW UPDATE 4, blueprint 63.4); each is off until the owner switches it on
        def attend_hours_to_payroll(f, m, pl, now):
            member, minutes = pl.get("member_id"), pl.get("minutes", 0)
            if not member or minutes <= 0: return None
            day = int(now // DAY)
            week = p.attendance.hours(m, member, day - 6, day)
            return {"member": member, "minutes": minutes, "week_minutes": week, "why": "a shift ended; the hours are a draft for LynkAcc's payroll that the manager confirms, and nobody is paid from a draft"}

        def queue_visits_to_crm(f, m, pl, now):
            rid = pl.get("customer_id")
            if not rid or rid not in p.crm.recs or not s._once(f"qvisit|{pl.get('ticket_id')}"): return None
            p.crm.add_activity(m, rid, "queue", int(now), pl["ticket_id"])
            return {"record": rid, "why": "this customer agreed to link their visits; the visit is on their LynkCRM record"}

        def survey_after_invoice_paid(f, m, pl, now):
            v = p.invoicing.inv.get(pl.get("invoice"))
            if not v or v["merchant"] != m or not s._once(f"svinv|{pl['invoice']}"): return None
            asked = p.survey.ask_after(m, "lynkinv", person=v["customer"], now=now)
            return {"asked": 1, "why": "the invoice was paid in full; one short question, never more often than the survey's rest time allows"} if asked else None

        def survey_answers_to_crm(f, m, pl, now):
            cur = p.survey.db.execute("select * from sv_answers where merchant=?", (m,))
            cols = [c[0] for c in cur.description]
            row = next((dict(zip(cols, r)) for r in cur.fetchall() if pl.get("answer_id") in r), None)
            rid = row and row.get("person")
            if pl.get("test") or not rid or rid not in p.crm.recs or not s._once(f"svans|{pl['answer_id']}"): return None
            p.crm.add_activity(m, rid, "surveys", int(now), pl["answer_id"])
            return {"record": rid, "why": "a named answer came in; it is saved on the customer's LynkCRM record (an anonymous answer never is)"}

        def people_dashboards(f, m, pl, now):
            since = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(now - DAY))
            n = lambda t: sum(1 for e in p.c.store.of(m, t) if e["ts"] >= since)
            fig = {"check_ins": n("CheckedIn"), "tickets_served": n("TicketServed"), "survey_answers": n("SurveyAnswerReceived")}
            if not any(fig.values()) or not s._once(f"ppldash|{m}|{_day(now)}"): return None
            return {"figures": fig, "why": "yesterday's attendance, queue and survey counts for the LynkStat dashboards; counts only, nobody is named"}

        # the ad share
        def ads_earnings_to_books(f, m, pl, now):
            out = p.ads.record_earnings(m, pl.get("ad_period") or _month(now - 28 * DAY))
            return {"recorded": out, "why": "the month ended; your ad share is recorded once per month and currency and posted to LynkAcc as other income"} if out else None

        return {"bank-match": bank_match, "expense-categorise": expense_categorise, "month-close-checklist": month_close_checklist,
                "tax-return-prepare": tax_return_prepare, "payroll-run-prepare": payroll_run_prepare,
                "recurring-invoice-issue": recurring_invoice_issue, "invoice-reminders": invoice_reminders, "payment-match": payment_match,
                "refund-credit-note": refund_credit_note, "duplicate-customers": duplicate_customers, "follow-up-tasks": follow_up_tasks,
                "consented-greetings": consented_greetings, "lapsed-customers": lapsed_customers, "warranty-reminder": warranty_reminder,
                "repair-status": repair_status, "daily-alert": daily_alert, "weekly-insight": weekly_insight, "monthly-report": monthly_report,
                "anomaly-watch": anomaly_watch, "stock-out-forecast": stock_out_forecast, "cash-forecast": cash_forecast,
                "docs-signature-reminder": docs_signature_reminder, "signature-request-expiry": signature_request_expiry,
                "share-link-expiry": share_link_expiry, "signed-copy-to-record": signed_copy_to_record,
                "vote-invite-on-open": vote_invite_on_open, "vote-reminder-rounds": vote_reminder_rounds, "vote-close-on-time": vote_close_on_time,
                "vote-roll-sync": vote_roll_sync, "vote-anomaly-watch": vote_anomaly_watch, "vote-results-notice": vote_results_notice,
                "booking-money-to-books": booking_money_to_books, "booking-commission-record": booking_commission_record,
                "booking-company-invoice": booking_company_invoice, "exchange-to-books": exchange_to_books,
                "exchange-pays-invoice-or-bill": exchange_pays_invoice_or_bill, "exchange-proof-on-settle": exchange_proof_on_settle,
                "ads-earnings-to-books": ads_earnings_to_books, "attend-hours-to-payroll": attend_hours_to_payroll,
                "queue-visits-to-crm": queue_visits_to_crm, "survey-after-invoice-paid": survey_after_invoice_paid,
                "survey-answers-to-crm": survey_answers_to_crm, "people-dashboards": people_dashboards}


def _link_days():
    from core import files as F
    return F.FILES["signing"]["link_days"]


def register(flow, platform):
    platform.office_auto = OfficeAutomations(flow, platform)
    return platform.office_auto
