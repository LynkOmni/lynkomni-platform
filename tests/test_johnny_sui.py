"""Johnny's tasks for LynkSuite, SUI-12 to SUI-20 (catalog/requirements.v1.json; the first eleven are in ts/test/johnny_sui.test.ts): the bill of nine
products, the till against the web shop, one gift card on every door, outside apps, notices, a test copy, rights and languages. Every expected figure
is worked by hand beside it."""
import glob, json, os, sys, unittest, uuid

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from core import developers as D, shared as SH
from core.reservations import Reservations
from services import billing as B
from tests import test_cart, test_hub
from tests.test_api_routes import Base, T
from tests.test_hub import CAT, DAY, INV, SALES, YES

NINE = ("lynkpos", "lynkacc", "lynkinv", "lynkcrm", "lynkstock", "lynkrewards", "lynkstat", "lynkgrow", "lynkchat")


class Company(Base):
    def test_sui_12_the_bill_of_nine_products_and_of_the_suite(self):
        """Plus: 15 + 6 + 7 + 6 + 3 + 3 + 12 + 4 + 4 = 60. Pro: 35 + 19 + 19 + 19 + 9 + 9 + 29 + 12 + 11 = 162, less 3 because LynkPOS Pro brings LynkRewards Plus = 159.
        Max: 89 + 49 + 48 + 49 + 22 + 22 + 79 + 32 + 27 = 417, less 9 because LynkPOS Max brings LynkRewards Pro = 408. With LynkSaver, 25% off nine plans: 45, 119.25 and 306. LynkSuite: 32, 81, 205."""
        self.p.register("us", "US"); plan = lambda f, t: self.p.billing.set_plan("us", f, t); bill = lambda: self.p.billing.bill("us")["total_minor"]; self.assertEqual(sorted(NINE), sorted(B.SUITE_MEMBERS))
        for tier, alone, suite in (("plus", 4500, 3200), ("pro", 11925, 8100), ("max", 30600, 20500)):
            plan("lynksuite", "free"); [plan(f, tier) for f in NINE]; self.assertEqual(bill(), alone); plan("lynksuite", tier); self.assertEqual(bill(), suite); self.assertEqual({self.p.billing.tier("us", f) for f in NINE}, {tier})
        plan("lynkfiles", "plus"); self.assertEqual(bill(), 20900); plan("lynksuite", "pro"); self.assertEqual(bill(), 8100 + 400 + 5400 + 3000 + 2900 + 3000 + 1300 + 1300 + 5000 + 2000 + 1600)          # each product kept at Max costs only what Max adds to Pro

    def test_sui_13_the_last_ten_pieces_at_the_till_and_in_the_web_shop(self):
        """10 pieces, 12 buyers online: 10 hold one, 2 are told before they pay. The till sells 3 all the same, each flagged. 8 online payments are confirmed and 2 fail: 10 - 3 - 8 = 1 short."""
        said = []; r = Reservations(lambda t, p: said.append((t, p))); hand = 10_000; got = [r.reserve(f"h{i}", "lamp", 1000, f"o{i}", hand, T)["ok"] for i in range(12)]; self.assertEqual(got, [True] * 10 + [False] * 2)
        for i in range(3): x = r.in_person_sale("lamp", 1000, hand, T + i); self.assertTrue(x["ok"]); hand = x["on_hand_milli"]
        self.assertEqual([p["short_milli"] for t, p in said if t == "StockConflictFlagged"], [1000, 2000, 3000]); states = [r.on_payment(f"h{i}", "confirmed" if i < 8 else "failed", T + 60) for i in range(10)]; self.assertEqual(states, ["committed"] * 8 + ["released"] * 2)
        self.assertIsNone(r.on_payment("h0", "confirmed", T + 61)); self.assertEqual(hand - sum(p["quantity_milli"] for t, p in said if t == "StockReservationCommitted"), -1000); self.assertEqual(r.held("lamp", T + 62), 0)

    def test_sui_15_an_outside_app_reads_the_till_the_shelf_and_the_books(self):
        """200 kg in, 40 sales of 2.5 kg at 20.00 a kg: 50.00 each, 2,000.00 in all, 100 kg left."""
        self.p.c.store.append("m1", "till", "StockReceived", {"stock_receipt_id": "r1", "lines": [{"product_id": "rice", "quantity_milli": 200_000}]}); [self.sale(f"s{i}", "rice", 2_500, 2000) for i in range(40)]; s = self.ok("pos:sales.read")
        self.assertEqual((len(s["records"]), sum(x["total_minor"] for x in s["records"]), s["next"]), (40, 200_000, None)); self.assertEqual(self.ok("stock:stock.read")["records"][0]["quantity_thousandths"], 100_000); self.assertEqual(self.ok("analytics:reports.read") is not None, True); self.assertEqual(self.ask("pos:sales.read", m="m2")[0], 403)

    def test_sui_16_a_thousand_sales_while_the_other_system_is_down(self):
        """The receiving system is down for two hours. Then every sale arrives, once, each with its number, so it can put them in order."""
        h = self.d.add_endpoint(self.app, "dev", "live", "https://erp.example.com/in", ["SaleRecorded"], now=T); url = "https://erp.example.com/in"; self.d.web.answers[url] = 500; [self.sale(f"s{i:04}", "rice", 1000, 10) for i in range(1000)]; self.d.follow("m1", T); down = 0
        for m in range(120): self.d.deliver(T + m * 60, most=2000); down = len(self.d.web.got)
        self.assertGreater(down, 0); self.d.web.answers[url] = 200; self.d.web.got.clear(); t = T + 7200
        for m in range(60 * 36): self.d.deliver(t + m * 60, most=2000)
        got = [json.loads(b) for _, _, b in self.d.web.got]; self.assertEqual(len(got), 1000); self.assertEqual(len({x["record"]["id"] for x in got}), 1000); self.assertEqual({x["state"] for x in self.d.sends(h["hook"], "dev")}, {"confirmed"})
        self.assertEqual(sorted(x["sequence"] for x in got), list(range(1, 1001))); self.assertEqual([x["record"]["id"] for x in sorted(got, key=lambda x: x["sequence"])], [f"s{i:04}" for i in range(1000)])

    def test_sui_18_a_test_copy_of_the_whole_company_touches_nothing_real(self):
        copy = self.p.shared.test_copy("m1"); self.assertTrue(self.p.shared.is_test_copy(copy)); before = len(self.p.c.store.since("m1", 0)); [self.sale(f"x{i}", "rice", 1000, 10, m=copy) for i in range(50)]; self.p.crm.create(copy, "ana", "customer", name="Ama Mensah"); self.p.invoicing.issue(copy, "c1", [{"name": "Work", "qty_milli": 1000, "unit_minor": 5000}])
        self.assertEqual(len(self.p.c.store.since("m1", 0)), before); self.assertEqual([self.ok(s)["records"] for s in ("pos:sales.read", "crm:contacts.read", "invoicing:invoices.read")], [[], [], []]); self.assertEqual(self.p.c.profile(copy)["currency"], self.p.c.profile("m1")["currency"]); self.assertEqual(self.ask("pos:sales.read", m=copy)[0], 403)

    def test_sui_19_five_roles_across_nine_products(self):
        areas = [f.removeprefix("lynk") for f in NINE]; may = lambda role, p: [a for a in areas if SH.may("base", role, a, p)]
        self.assertEqual(may("owner", "view"), areas); self.assertEqual((may("staff", "approve"), may("staff", "post"), may("staff", "admin"), may("auditor", "prepare"), may("auditor", "approve"), may("auditor", "post"), may("manager", "admin"), may("accountant", "admin")), ([],) * 8)
        self.p.shared.set_role("m1", "omar", "owner", "boss"); self.p.shared.set_role("m1", "ana", "manager", "boss"); self.assertEqual([self.p.shared.may("m1", w, "acc", "view") for w in ("omar", "nobody")], [True, False]); self.assertFalse(self.p.shared.may("m2", "omar", "acc", "view"))
        for actor, who, role in (("ana", "ana", "owner"), ("ana", "omar", "staff"), ("nobody", "ana", "staff")):
            with self.assertRaises(PermissionError): self.p.shared.change_role("m1", actor, who, role, "x", now=T)

    def test_sui_20_nine_names_in_every_language(self):
        """A company whose people read 50 languages: each of the nine has its own plain words in each, short enough for a button, and never two alike."""
        packs = {os.path.basename(p)[:-5]: json.load(open(p, encoding="utf-8")) for p in glob.glob(os.path.join(B.__file__.rsplit(os.sep, 2)[0], "web", "names", "i18n", "*.json"))}; self.assertGreaterEqual(len(packs), 49)
        for lang, d in packs.items(): w = [d.get("texts", d)["nm_" + f.removeprefix("lynk")] for f in NINE]; self.assertEqual(len(set(w)), 9, lang); self.assertTrue(all(0 < len(x) <= 40 for x in w), lang)


class Card(test_cart.InTheCloud):
    def test_sui_14_one_gift_card_at_the_till_in_the_web_shop_and_offline(self):
        """100.00 on the card: 30.00 at the till, a 56.89 order online, and 20.00 more on a till that was offline: 6.89 too much, flagged once and never blocked."""
        card = self.card(10_000); use = lambda n: self.p.c.store.append(self.m, "till-1", "VoucherRedeemed", {"redemption_id": str(uuid.uuid4()), "voucher_id": card, "amount": n, "currency": "KES"}); left = lambda: self.p.office_money.balance(self.m, card)
        use(3000); code = self.basket(); v = self.c.use_cards(code, [card], test_cart.T0); self.assertEqual((left(), v["total"], v["rest"]), (7000, 5689, 0)); self.assertEqual(self.c.pay(code, 5689, now=test_cart.T0), {"paid": True}); self.assertEqual(left(), 1311)
        use(2000); self.assertEqual(self.of("StoredValueConflictFlagged")[0]["held"], -689); self.assertEqual(len(self.of("StoredValueConflictFlagged")), 1)
        books = sum(d - c for e in self.p.c.store.of(self.m, "journal.posted") for a, d, c in e["payload"]["lines"] if a == "2200"); self.assertEqual(books, 689)
for _n in [n for n in dir(test_cart.InTheCloud) if n.startswith("test_")]: setattr(Card, _n, None)                      # only the task, not the basket's own tests again


class Hub(test_hub.Base):
    def test_sui_17_an_app_from_the_store_for_forty_shops_and_the_day_it_leaves(self):
        """It bills, so two people look at it. 40 shops join; one leaves: it alone is closed at once, and only the app's own answer ends it."""
        app, _ = self.make("Biller", [SALES, INV]); self.h.send(app, "dev", T); self.assertEqual([self.h.look(app, w, YES, now=T) for w in ("staff1", "staff2")], ["checking", "listed"]); shops = [f"c{i}" for i in range(40)]; self.h.join_many(shops, app, "boss", [SALES, INV], now=T); key = self.live_key(app)
        call = lambda b, n: self.d.call(key, SALES, b, "GET", "/v1/pos/sales", now=T + n)["status"]; self.assertEqual([call(b, i // 10) for i, b in enumerate(shops)], [200] * 40); x = self.h.leave("c7", app, "boss", T + 100); self.assertEqual([call(b, 200 + i // 10) for i, b in enumerate(shops)].count(403), 1); self.assertEqual(self.h.left("c7")[0]["state"], "waiting")
        self.h.deleted(key, x, T + DAY); self.assertEqual((self.h.left("c7")[0]["state"], self.h.figures(app, "dev", T + DAY)["joined"]), ("deleted", 39))


del Base
if __name__ == "__main__": unittest.main()
