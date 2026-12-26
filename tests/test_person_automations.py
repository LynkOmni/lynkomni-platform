"""Build section 7: the automations that serve a person who deals with a business (services/person_side.py, person_automations.py)."""
import json, os, unittest, uuid
from datetime import datetime, timezone

from core import person_side as P

T0 = datetime(2027, 3, 1, 12, 0, tzinfo=timezone.utc).timestamp()      # a Monday, noon UTC
DAY, NOW = 86400, "2027-03-01T12:00:00Z"
WEEK = {**{d: [[540, 1080]] for d in P.DAYS[:5]}, "fri": [[540, 720], [1200, 120]], "special": {"2027-03-03": []}}   # Friday evening runs past midnight; Wednesday 3 March closed


class Rules(unittest.TestCase):
    def test_opening_hours(self):
        self.assertTrue(P.hours_ok(WEEK))
        for bad in ({"mon": [[540, 1080], [1000, 1200]]}, {"mon": [[1500, 10]]}, {"funday": []}, {"mon": [[1.5, 3]]}, {"special": {"3 March": []}}, {"mon": [[0, 1]] * 5}): self.assertFalse(P.hours_ok(bad), bad)
        self.assertEqual(P.open_until(WEEK, "2027-03-01", 720), 1080); self.assertIsNone(P.open_until(WEEK, "2027-03-01", 1080))
        self.assertEqual(P.open_until(WEEK, "2027-03-05", 1439), 1560)                       # Friday 23:59, until 02:00
        self.assertEqual(P.open_until(WEEK, "2027-03-06", 119), 120); self.assertIsNone(P.open_until(WEEK, "2027-03-06", 120))
        self.assertEqual(P.next_open(WEEK, "2027-03-02", 1100), ("2027-03-04", 540))         # Wednesday is a special day off
        self.assertEqual(P.next_open(WEEK, "2027-03-05", 800), ("2027-03-05", 1200)); self.assertEqual(P.next_open(WEEK, "2027-03-06", 200), ("2027-03-08", 540))
        self.assertIsNone(P.next_open({}, "2027-03-01", 0))

    def test_warranty_months_and_renewals(self):
        self.assertEqual(P.add_months("2027-01-31", 1), "2027-02-28"); self.assertEqual(P.add_months("2027-11-30", 3), "2028-02-29")
        self.assertEqual(P.renewal(["2027-01-05", "2027-02-05", "2027-03-05"]), {"period": "month", "day": "2027-04-05"})
        self.assertEqual(P.renewal(["2027-03-01", "2027-03-08", "2027-03-15"]), {"period": "week", "day": "2027-03-22"})
        self.assertIsNone(P.renewal(["2027-01-05", "2027-02-05"])); self.assertIsNone(P.renewal(["2027-01-05", "2027-01-20", "2027-03-05"]))

    def test_goods_go_to_the_longest_waiting_first(self):
        o = [{"id": "b", "product": "x", "need": 3000, "have": 0, "at": 2}, {"id": "a", "product": "x", "need": 2000, "have": 0, "at": 1}, {"id": "c", "product": "y", "need": 1000, "have": 0, "at": 0}]
        self.assertEqual(P.arrived(o, "x", 4000), ["a"]); self.assertEqual([x["have"] for x in o], [2000, 2000, 0]); self.assertEqual(P.arrived(o, "x", 1000), ["b"])


class Automations(unittest.TestCase):
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None))
        from services.platform import Platform
        self.p = Platform(); self.k = self.p.person_side; self.m = str(uuid.uuid4())
        self.p.business.create(self.m, "Shop", "shop", "XX", "USD", now=T0); self.k.set_owner(self.m, "olga")
        for f in ("lynkgrow", "lynksurvey", "lynkvcard"): self.p.billing.set_plan(self.m, f, "max") if hasattr(self.p.billing, "set_plan") else None

    def of(self, t): return [e["payload"] for e in self.p.c.store.of(self.m, t)]
    def told(self, kind): return [l for l in self.p.notifier.lines.values() if l["kind"] == kind]

    def sale(self, buyer=None, review=False, product=None, now=T0):
        from merchant.cloud import uuid7
        sid, pid = uuid7(), product or uuid7()
        if buyer: self.k.knows_buyer(self.m, sid, buyer, "fr", review)
        for t, pay in (("SaleRecorded", {"sale_id": sid, "receipt_number_local": "A-1", "lines": [{"line_no": 1, "product_id": pid, "product_name": "Lamp", "quantity_milli": 1000, "unit_price": 900, "discount": 0, "line_total": 900}], "subtotal": 900, "discount_total": 0, "tax_total": 0, "tax_mode": "inclusive", "total": 900, "currency": "USD"}),
                       ("ReceiptIssued", {"receipt_id": uuid7(), "sale_id": sid, "receipt_number_local": "A-1", "copy_number": 1, "validity": "valid"})):
            self.p.cloud.device_event(self.m, {"event_id": uuid7(), "type": t, "payload": pay}, now=now)
        return sid, pid

    def test_every_one_has_its_code(self):
        from services.flow import REGISTER
        mine = [a for a in REGISTER.values() if "person_automations.py" in (a.get("implemented_by") or "")]; self.assertEqual(len(mine), 14)
        for a in mine: self.assertIn(a["id"], self.p.flow.handlers); self.assertEqual(a["build_section"], 7)

    def test_a_shop_answers_only_from_its_own_records(self):
        self.assertEqual(self.k.ask_shop(self.m, "t1", "hours", now=T0), {"kind": "staff"})          # no hours set: nothing is made up
        self.k.set_hours(self.m, "owner", WEEK)
        self.assertEqual(self.k.ask_shop(self.m, "t2", "hours", now=T0)["until"], 1080)
        l = self.p.market.put(self.m, "Desk lamp", "home_and_garden", 900, now=T0)
        a = self.k.ask_shop(self.m, "t3", "item", "do you have a lamp, my name is Ann", now=T0)
        self.assertEqual([(x["name"], x["price"]) for x in a["items"]], [("Desk lamp", 900)])
        self.assertEqual(self.k.ask_shop(self.m, "t4", "item", "zebra", now=T0), {"kind": "staff"}); self.assertEqual(self.k.ask_shop(self.m, "t5", "other", "Can you repair it?", now=T0), {"kind": "staff"})
        self.assertNotIn("Ann", json.dumps(self.of("ShopChatOpened") + self.of("ShopQuestionAnswered"))); self.assertEqual(self.k.asked["t3"]["text"], "")
        with self.assertRaises(PermissionError): self.k.set_hours(self.m, "cashier", WEEK)

    def test_closed_is_said_once_each_time(self):
        self.k.set_hours(self.m, "owner", WEEK); say = lambda t, c="c1": self.p.cloud.signal(self.m, "MessageReceived", {"thread_id": c, "message_id": uuid.uuid4().hex, "lang": "fr"}, now=t)
        say(T0); self.assertEqual(self.of("ChatAwaySent"), [])                                      # open: nothing
        say(T0 + 8 * 3600); say(T0 + 9 * 3600); say(T0 + 9 * 3600, "c2")                            # Monday 20:00 and 21:00
        self.assertEqual([(x["thread_id"], x["opens_day"], x["opens_minute"]) for x in self.of("ChatAwaySent")], [("c1", "2027-03-02", 540), ("c2", "2027-03-02", 540)])
        say(T0 + DAY + 8 * 3600); self.assertEqual(self.of("ChatAwaySent")[-1]["opens_day"], "2027-03-04")   # closed again: said again, past the day off

    def test_receipts_warranties_and_one_question(self):
        from merchant.cloud import uuid7
        lamp = uuid7(); self.k.set_warranty(self.m, lamp, 24)
        self.sale(); self.assertEqual(self.k.wallet("ann"), [])                                      # nobody gave a code
        sid, _ = self.sale("ann", True, lamp)
        self.assertEqual([(r["kind"], r.get("until")) for r in self.k.wallet("ann")], [("receipt", None), ("warranty", "2029-03-01")])
        self.assertIsNone(self.k.claim("ann", self.m, sid, now=T0)); self.assertEqual(len(self.k.wallet("ann")), 2)      # the same receipt twice is one
        with self.assertRaises(PermissionError): self.k.claim("eve", self.m, sid, now=T0)
        day = lambda t: (self.p.flow.tick("daily", [self.m], now=t), len(self.told("review_request")))[1]
        self.assertEqual(day(T0 + 3600), 0); self.assertEqual(day(T0 + DAY + 3600), 1)                     # never on top of the receipt: the day after
        self.sale("ann", True, now=T0 + DAY); self.assertEqual(day(T0 + 3 * DAY), 1)                 # a rest of 90 days
        self.sale("ann", True, now=T0 + 91 * DAY); self.sale("ben", False, now=T0 + 91 * DAY); self.assertEqual(day(T0 + 92 * DAY), 2)
        late, _ = self.sale(now=T0 + 92 * DAY); self.assertEqual(self.k.claim("cat", self.m, late, review=True, now=T0 + 92 * DAY + 60), {"filed": 1}); self.assertEqual(day(T0 + 93 * DAY), 3)
        everything = json.dumps([e["payload"] for t in ("ReviewAsked", "WalletFiled", "AutomationRan") for e in self.p.c.store.of(self.m, t)])
        for who in ("ann", "ben", "cat"): self.assertNotIn(f'"{who}"', everything)
        row = self.k.wallet("ann")[0]["id"]; self.assertFalse(self.k.drop("eve", row)); self.assertTrue(self.k.drop("ann", row)); self.k.gone("ann"); self.assertEqual(self.k.wallet("ann"), [])

    def test_the_delivery_menu_puts_a_paper_in_the_account_of_whoever_scans_it_once(self):
        from core.secrethash import lookup_digest
        k, H = self.k, 3600; sid, _ = self.sale(); c = k.offer(self.m, "receipt", sid, now=T0)
        self.assertEqual(k.keep("ann", "short", now=T0)["state"], "ended"); self.assertEqual(k.keep("ann", c, now=T0 + 60)["state"], "kept")
        r = k.wallet("ann")[0]; self.assertEqual((r["kind"], r["total"], r["currency"], r["number"], r["lines"]), ("receipt", 900, "USD", "A-1", [{"name": "Lamp", "quantity_milli": 1000, "total": 900}]))
        self.assertEqual([k.keep(w, c, now=T0 + 90)["state"] for w in ("ben", "ann")], ["taken", "taken"])         # one person, once
        again = k.offer(self.m, "receipt", sid, now=T0 + 99); self.assertEqual(k.keep("ben", again, now=T0 + 100)["state"], "taken")     # a receipt somebody has stays theirs
        t = k.offer(self.m, "ticket", "LOTKT-1", "Jazz night", "2027-03-09", now=T0); self.assertEqual(k.keep("ben", t, now=T0 + H)["state"], "ended"); self.assertEqual(k.wallet("ben"), [])
        d = k.offer(self.m, "document", "LODOC-1", "House rules", now=T0); k.keep("ben", d, now=T0 + H - 1); self.assertEqual([(x["kind"], x["item"]) for x in k.wallet("ben")], [("document", "House rules")])
        with self.assertRaises(ValueError): k.offer(self.m, "payslip", "x", now=T0)
        self.assertNotIn(c, json.dumps([str(x) for x in (k.offered, k.early)]))                         # only the digest is kept

    def test_a_till_without_internet_makes_the_code_itself(self):
        from core.secrethash import lookup_digest
        k, H, code = self.k, 3600, "till-made-code-0123456789ab"
        self.assertEqual(k.keep("ann", code, now=T0 + 60)["state"], "waiting"); self.assertEqual(k.keep("eve", code, now=T0 + 61)["state"], "taken"); self.assertEqual(k.wallet("ann"), [])
        sid, _ = self.sale(now=T0 + 30 * H); self.assertIsNone(k.offer(self.m, "receipt", sid, now=T0 + 30 * H, code=lookup_digest(code), made=T0))
        self.assertEqual([x["total"] for x in k.wallet("ann")], [900])                                    # scanned in time: it joins when the till is back
        late = "till-made-code-0123456789cd"; k.keep("ben", late, now=T0 + 2 * H); two, _ = self.sale(now=T0 + 30 * H); k.offer(self.m, "receipt", two, now=T0 + 30 * H, code=lookup_digest(late), made=T0)
        self.assertEqual(k.wallet("ben"), [])                                                              # scanned after the hour: not

    def test_a_message_is_translated_or_left_as_it_is(self):
        from services.translation import SandboxTranslator
        self.assertFalse(self.k.sent(self.m, "c", "m0", "Hello", "en", "fr", now=T0)["translated"])     # no engine: the original
        self.k.words = SandboxTranslator(); x = self.k.sent(self.m, "c", "m1", "Hello, LynkOmni has 3 lamps", "en", "fr", now=T0)
        self.assertTrue(x["translated"]); self.assertIn("LynkOmni", x["text"]); self.assertIn("3", x["text"]); self.assertEqual(x["original"], "Hello, LynkOmni has 3 lamps")
        self.assertFalse(self.k.sent(self.m, "c", "m2", "Hello", "en", "en", now=T0)["translated"]); self.assertNotIn("Hello", json.dumps(self.of("MessageSent")))

    def test_a_payout_adds_up_or_is_refused(self):
        ok = [{"price": 10000, "charges": 250, "share": 500, "paid": 9250}, {"price": 999, "charges": 25, "share": 50, "paid": 924}]
        with self.assertRaises(ValueError): self.k.paid_out(self.m, "p1", "USD", [{**ok[0], "paid": 9251}], now=T0)
        self.assertEqual(self.told("storefront_payout"), []); self.assertTrue(self.k.paid_out(self.m, "p1", "USD", ok, now=T0)); self.assertFalse(self.k.paid_out(self.m, "p1", "USD", ok, now=T0))
        t = self.told("storefront_payout"); self.assertEqual((len(t), t[0]["person"], t[0]["facts"]["paid"]), (1, "olga", 10174))       # 9,250 + 924

    def test_one_question_after_a_delivery_a_person_followed(self):
        asked = []; self.p.survey.ask_after = lambda m, service, person=None, now=None, **kw: asked.append((service, person)) or ({"survey_id": "s"} if len(asked) == 1 else None)
        from merchant.cloud import uuid7
        a, b = uuid7(), uuid7(); self.k.follow_delivery("ann", self.m, a); self.p.flow.set_on(self.m, "survey-after-delivery"); self.p.billing.tier = lambda m, f=None, **kw: "pro"
        for d in (b, a): self.p.flow.on_event(self.m, {"id": uuid7(), "type": "DeliveryDelivered", "payload": {"delivery_id": d, "proof": "code"}}, now=T0)
        self.assertEqual(asked, [("delivery", "ann")])

    def test_a_payslip_is_told_without_a_figure(self):
        self.assertTrue(self.k.payslip(self.m, "ann", "LODOC-1", "2027-02", now=T0)); self.assertFalse(self.k.payslip(self.m, "ann", "LODOC-1", "2027-02", now=T0))
        t = self.told("payslip_ready"); self.assertEqual([(x["person"], x["facts"]) for x in t], [("ann", {})]); self.assertEqual(self.p.account.payslips("ann"), [{"lodoc": "LODOC-1", "period": "2027-02", "employer": self.m}])
        self.assertNotIn("ann", json.dumps(self.of("PayslipIssued") + self.of("AutomationRan")))

    def test_waiting_orders_are_told_when_all_of_it_is_here(self):
        from merchant.cloud import uuid7
        lamp = uuid7(); got = lambda n: self.p.cloud.device_event(self.m, {"event_id": uuid7(), "type": "StockReceived", "payload": {"stock_receipt_id": uuid7(), "lines": [{"product_id": lamp, "quantity_milli": n}]}}, now=T0 + 10)
        a, b = self.k.pre_order(self.m, "ann", lamp, 2000, now=T0), self.k.pre_order(self.m, "ben", lamp, 3000, now=T0 + 1); gone = self.k.pre_order(self.m, "cat", lamp, 1000, now=T0 - 5); self.k.cancel_pre_order("cat", gone)
        got(4000); self.assertEqual([x["person"] for x in self.told("pre_order_arrived")], ["ann"]); got(1000); self.assertEqual([x["person"] for x in self.told("pre_order_arrived")], ["ann", "ben"]); got(9000)
        self.assertEqual([x["pre_order"] for x in self.of("PreOrderArrived")], [a, b]); self.assertTrue(self.k.waits(self.m, lamp, "ann")); self.assertFalse(self.k.waits(self.m, lamp, "cat"))   # so back-in-stock never tells ann the same thing

    def test_a_card_asks_and_warns_and_stops_nothing(self):
        db = self.p.c.store.db; add = lambda txn, at, amount=500, shop="Music", card="c1": (db.execute("insert into vtxns(txn,card,account,state,amount,currency,merchant,created) values(?,?,?,?,?,?,?,?)", (txn, card, self.m, "settled", amount, "USD", shop, at)), db.commit())
        db.execute("insert into vcards(card,account,state,type) values('c1',?,'active','supplier')", (self.m,)); db.commit()
        for i, d in enumerate(("2026-12-03", "2027-01-03", "2027-02-03")): add(f"t{i}", datetime.fromisoformat(d + "T10:00:00+00:00").timestamp())
        self.assertEqual(self.k.renewals(self.m, T0 - 2 * DAY), [])                                # 27 February: more than three days before
        r = self.k.renewals(self.m, T0); self.assertEqual([(x["day"], x["period"], x["estimate"]) for x in r], [("2027-03-03", "month", True)]); self.assertEqual(self.k.renewals(self.m, T0 + 3600), [])
        self.k.set_card_rules(self.m, "owner", over_amount=10000, weekend=True); self.k.set_holder(self.m, "c1", "ann")
        spend = lambda txn, amount, ts=NOW: self.p.c.store.append(self.m, "server", "VirtualCardAuthorized", {"card": "c1", "txn": txn, "merchant": "Hotel", "mcc": "7011", "amount": amount}, ts=ts)
        spend("x1", 10000); self.assertEqual(self.told("card_spending_reason"), []); spend("x2", 10001); spend("x3", 5, "2027-03-06T12:00:00Z")
        self.assertEqual([(x["person"], x["facts"]["rules"]) for x in self.told("card_spending_reason")], [("ann", ["over_amount"]), ("ann", ["weekend"])])
        with self.assertRaises(PermissionError): self.k.give_reason("olga", "x2", "Team stay")
        self.k.give_reason("ann", "x2", " Team   stay "); self.assertEqual(self.k.outside["x2"]["reason"], "Team stay"); self.assertNotIn("Team", json.dumps(self.of("CardReasonAsked")))

    def test_an_order_waiting_for_goods_is_followed_and_handed_over_once_all_of_it_is_here(self):
        lamp = str(uuid.uuid4()); k = self.k; steps = lambda i: [e["payload"]["step"] for e in self.p.c.store.of(self.m, "TrackingStepReached") if e["payload"]["record"] == i]
        a, b = k.pre_order(self.m, "ann", lamp, 1000, now=T0), k.pre_order(self.m, "ben", lamp, 1000, now=T0)
        with self.assertRaises(ValueError): k.hand_over_pre_order(self.m, a, now=T0)              # nothing came in yet
        k.waiting[a]["told"] = True; k._moved(self.m, a, "arrived", T0 + 5)
        with self.assertRaises(ValueError): k.cancel_pre_order("ann", a, now=T0 + 6)
        with self.assertRaises(KeyError): k.hand_over_pre_order(str(uuid.uuid4()), a, now=T0 + 6)
        k.hand_over_pre_order(self.m, a, now=T0 + 7); k.cancel_pre_order("ben", b, now=T0 + 8)
        self.assertEqual((steps(a), steps(b)), (["waiting", "arrived", "collected"], ["waiting", "cancelled"])); self.assertNotIn("ann", str([e["payload"] for e in self.p.c.store.of(self.m, "PreOrderMoved")]))

if __name__ == "__main__":
    unittest.main()
