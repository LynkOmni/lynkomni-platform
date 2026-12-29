"""LynkStation in the cloud: a station's record is read the same way there as on the station, counts once however it arrives, and only the
provider's own answer pays (core/station_record.py, services/station_cloud.py; STATION UPDATE 88)."""
import copy, json, os, random, unittest

os.environ["LYNK_MODE"] = "sandbox"
from core.station_record import Record, month, open_tanks
from services.station_cloud import RULES, StationRefused

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "contract/vectors/station-record.v1.json"), encoding="utf-8") as f: CASES = json.load(f)["cases"]
T0 = 1_798_416_000
PEOPLE = [{"id": "ona", "role": "owner"}, {"id": "max", "role": "manager"}, {"id": "cy", "role": "cashier"}]


class SameAnswer(unittest.TestCase):
    def test_the_cloud_reads_a_record_as_the_station_does(self):
        for c in CASES:
            r = Record(c["setup"])
            for e in c["log"]: r.take(e)
            for k, v in c["truth"].items(): self.assertEqual(r.truth()[k], v, (c["setup"]["id"], k))
            for e in c["log"]: self.assertFalse(r.take(e))                              # the same key a second time changes nothing
            self.assertEqual(r.truth(), c["truth"])
            for m in c["months"]: self.assertEqual(open_tanks(r, m["from"], m["to"]), []); self.assertEqual(month(r, m["terms"], m["from"], m["to"]), m["row"])


def setup(i="A", **o):
    return {"id": i, "unit": "litre", "currency": "EUR", "digits": 9, "offset": 0, "regulated": False, "no_discount": False, "prices": {"petrol": 200_000, "diesel": 180_000}, "people": PEOPLE,
            "pumps": [{"id": f"P{n}", "mode": "postpay", "nozzles": [{"id": f"P{n}-1", "grade": "petrol", "tank": "T1", "meter": 0}, {"id": f"P{n}-2", "grade": "diesel", "tank": "T2", "meter": 0}]} for n in (1, 2)],
            "tanks": [{"id": "T1", "grade": "petrol", "size": 1_000_000, "level": 250_000, "factor": None, "base": False}, {"id": "T2", "grade": "diesel", "size": 1_000_000, "level": 900_000, "factor": None, "base": False}], **o}


class Dev:
    """A device writing its own numbered entries."""
    def __init__(s, name): s.name, s.n, s.out = name, 0, []
    def w(s, what_, by="", key=None, t=T0, **d): s.n += 1; s.out.append({"key": key or f"{s.name}#{s.n}", "dev": s.name, "n": s.n, "t": t, "by": by, "kind": what_, "d": d}); return s
    def fill(s, pump, no, a, b, t=T0):
        s.w("authorised", pump=pump, stop=None, off=0, t=t); s.w("nozzle_up", key=f"{pump}/{no}/up", pump=pump, nozzle=f"{pump}-1", meter=a, t=t); s.w("nozzle_down", key=f"{pump}/{no}/down", pump=pump, meter=b, t=t); return f"{pump}:{pump}/{no}/down"


class Cloud(unittest.TestCase):
    def setUp(self):
        from services.platform import Platform
        p = Platform(); self.c = p.station; p.c.store.append("m", "server", "merchant.registered", {"country": "DE", "currency": "EUR"}); self.c.now = lambda: T0; self.c.site("m", setup(), ["till", "tab"])
    def refused(self, why, f, *a, **k):
        with self.assertRaises(StationRefused) as x: f(*a, **k)
        self.assertEqual(str(x.exception), why)

    def test_a_whole_record_in_pieces_late_twice_and_out_of_order(self):
        for c in CASES:
            i = c["setup"]["id"]; log = [e for e in c["log"]]
            # what the provider wrote on the sample station comes from the cloud here: it is taken straight in, the rest through the door
            allowed = [e for e in log if self.c._allowed(e)]; own = [{**e, "n": k + 1} for k, e in enumerate(allowed)]
            self.c.site("m", c["setup"], ["till"]); pieces = [own[a:a + 90] for a in range(0, len(own), 60)]; random.Random(4).shuffle(pieces)
            while self.c.have(i).get("till", 0) < len(own):
                for p in pieces: self.c.take("m", i, "till", p)
            want = Record(c["setup"])
            for e in own: want.take(e)
            self.assertEqual(self.c.record(i).truth(), want.truth())
            self.c.made.clear(); self.assertEqual(self.c.record(i).truth(), want.truth())         # read again from what is kept

    def test_drivers_find_only_a_station_that_was_put_there_with_its_live_prices(self):
        page = {"name": " Horizon ", "at": [-1_285_500, 36_821_500], "hours": [[0, 360, 1320]]}; who = {r: next(p["id"] for p in setup()["people"] if p["role"] == r) for r in ("manager", "cashier")}
        self.refused("fu_why_role", self.c.show, "m", "A", page, who["cashier"]); self.refused("unknown_station", self.c.show, "other", "A", page, who["manager"])
        for bad in ({"name": " "}, {"at": [91_000_000, 0]}, {"at": [1.5, 0]}, {"hours": [[7, 0, 60]]}, {"hours": [[0, 0, 1440]]}): self.refused("fu_why_amount", self.c.show, "m", "A", {**page, **bad}, who["manager"])
        self.c.show("m", "A", page, who["manager"]); self.assertEqual(self.c.shown(), [], "a station that never told anything has no price to show")
        d = Dev("till"); d.fill("P1", 1, 0, 10_000); self.c.take("m", "A", "till", d.out); x = self.c.shown()[0]
        self.assertEqual((x["name"], x["price"], x["told"]), ("Horizon", dict(self.c.record("A").live), T0)); self.assertEqual(set(x), {"id", "name", "at", "hours", "offset", "unit", "currency", "price", "told"})
        self.c.site("m", setup(), ["till", "tab"]); self.assertEqual(len(self.c.shown()), 1, "kept when its people change"); self.c.show("m", "A", None, who["manager"]); self.assertEqual(self.c.shown(), [])

    def test_only_the_providers_answer_pays(self):
        d = Dev("till"); f = d.fill("P1", 1, 0, 10_000); d.w("paid", "cy", fill=f, way="card", amount=2_000, pay="p1"); d.w("confirmed", "provider", pay="p1", ok=True); d.w("paid", "cy", fill=d.fill("P2", 1, 0, 5_000), way="cash", amount=1_000, pay="p2")
        self.assertEqual(self.c.take("m", "A", "till", d.out), {"till": 9}); r = self.c.record("A")
        self.assertEqual(r.takings(), {"cash": 1_000}); self.assertEqual(r.due(r.fill(f)), 2_000)                 # 10 litres at 2.00, still owed
        self.assertIn({"what": "set_aside", "of": "till:confirmed"}, self.c.needs("A", T0))
        self.refused("fu_why_fill", self.c.provider_answer, "A", "p2", True); self.refused("fu_why_fill", self.c.provider_answer, "A", "nothing", True)
        self.assertTrue(self.c.provider_answer("A", "p1", True)); self.assertTrue(self.c.provider_answer("A", "p1", True)); self.assertEqual(r.takings(), {"cash": 1_000, "card": 2_000})
        self.assertFalse(self.c.provider_answer("A", "p1", False)); self.assertEqual(r.takings()["card"], 2_000); self.assertIn({"what": "answers_differ", "of": "p1"}, self.c.needs("A", T0))
        back = self.c.since("m", "A", "tab", {"till": 9}); self.assertEqual([(e["dev"], e["kind"], e["by"]) for e in back], [("cloud", "confirmed", "provider")])
        self.assertEqual(self.c.take("m", "A", "till", back), {"till": 9, "cloud": 1})                          # its own words coming back change nothing

    def test_a_prepayment_starts_after_the_answer_and_the_rest_goes_back_once(self):
        d = Dev("till").w("prepaid", pump="P1", grade="petrol", money=3_000, way="wallet", pay="w1"); self.c.take("m", "A", "till", d.out); r = self.c.record("A")
        self.assertFalse(r.now["P1"]["held"]); self.c.provider_answer("A", "w1", True); self.assertTrue(r.now["P1"]["held"]); self.assertEqual(r.now["P1"]["stop"], 15_002)      # 30.00 at 2.00, and up to 2 ml more still rounds to 30.00
        d.w("nozzle_up", key="u", pump="P1", nozzle="P1-1", meter=0).w("nozzle_down", key="dn", pump="P1", meter=9_000); self.c.take("m", "A", "till", d.out)
        self.assertEqual(self.c.refunds("A"), [{"id": "P1:dn", "what": "fill", "pay": "w1", "amount": 1_200}])   # 9 litres are 18.00
        self.assertTrue(self.c.provider_returned("A", "P1:dn")); self.assertEqual(self.c.refunds("A"), []); self.refused("fu_why_fill", self.c.provider_returned, "A", "P1:dn")

    def test_food_a_wash_a_charge_and_an_order_are_paid_by_the_provider_alone(self):
        plan = {"bands": [{"from_min": 0, "to_min": 1440, "kwh": 40_000}], "minute": 0, "start": 50, "idle_minute": 0, "idle_free_s": 0}
        d = Dev("till").w("food.ordered", id="f1", who="c", to="", lines=[{"id": "tea", "name": "Tea", "qty": 2, "price": 150}]).w("wash.buy", id="w1", bay="B1", prog="p", price=800)
        d.w("charge.start", id="c1", point="E1", meter=0, plan=plan).w("charge.end", id="c1", wh=10_000, t=T0 + 600).w("charge.paid", id="c1", way="card", amount=450, pay="c1-p1")        # 10 kWh at 0.40 and 0.50 to start
        d.w("order.placed", id="o1", who="c", place="x", kind="gas", price=2_000, fee=300, deposit=1_000, each=1_000, count=2, empties=1).w("order.left", id="o1", van="v").w("order.delivered", id="o1", given=2, back=1)
        d.w("food.paid", "provider", id="f1", ok=True).w("order.paid", "provider", id="o1", way="provider"); self.c.take("m", "A", "till", d.out); r = self.c.record("A")
        self.assertEqual(r.asked(), {"c1-p1": "pay", "f1": "food", "w1": "wash", "o1": "order"}); self.assertEqual(sum(r.taken().values()), 0)
        self.assertFalse(self.c.provider_answer("A", "o1", False))                                                # tried again
        for i in ("o1", "f1", "w1", "c1-p1"): self.assertTrue(self.c.provider_answer("A", i, True))
        self.assertEqual(r.taken(), {"fuel": 0, "charging": 450, "food": 300, "wash": 800, "orders": 5_300})       # two cylinders 40.00, one deposit 10.00, the trip 3.00
        self.c.take("m", "A", "till", d.w("food.cannot", "cy", id="f1").w("wash.begin", bay="B1", mark="buy:w1", prog="p").w("wash.broke", bay="B1").out)
        self.assertEqual([(x["id"], x["amount"]) for x in self.c.refunds("A")], [("f1", 300), ("w1", 800)])
        for i in ("f1", "w1"): self.c.provider_returned("A", i)
        self.assertEqual(self.c.refunds("A"), []); self.assertEqual(r.taken()["food"] + r.taken()["wash"], 0)

    def test_wrong_doors(self):
        d = Dev("till").w("stop"); far = Dev("other").w("stop")
        self.refused("unknown_station", self.c.take, "n", "A", "till", d.out); self.refused("unknown_device", self.c.take, "m", "A", "x", d.out); self.refused("unknown_device", self.c.take, "m", "A", "till", far.out); self.refused("unknown_station", self.c.site, "n", setup(), ["till"])
        self.refused("fu_why_amount", self.c.take, "m", "A", "till", d.out * (RULES["entries_max"] + 1)); self.refused("fu_why_role", self.c.site, "m", setup("Z"), ["cloud"]); self.refused("unknown_device", self.c.since, "m", "A", "x", {})
        self.c.take("m", "A", "tab", d.out); self.assertEqual(self.c.have("A"), {"till": 1})                      # one device passes on another's
        other = setup(); other["pumps"][0]["nozzles"][0]["meter"] = 5; self.refused("fu_why_twice", self.c.site, "m", other, ["till"]); more = setup(people=[*PEOPLE, {"id": "abe", "role": "attendant"}]); self.c.site("m", more, ["till", "tab", "t3"]); self.assertEqual(self.c.record("A").now["P1"]["state"], "stopped")

    def test_one_price_for_many_stations(self):
        self.c.site("m", setup("B", regulated=True), ["b"]); self.c.site("m", setup("C", people=[{"id": "zoe", "role": "owner"}]), ["c"]); self.c.site("n", setup("X"), ["x"])
        self.assertEqual(self.c.price("m", "pr1", "petrol", 210_000, T0 + 60, "max"), {"A": "sent", "B": "fu_why_ref", "C": "fu_why_role"})
        self.assertEqual(self.c.price("m", "pr1", "petrol", 210_000, T0 + 60, "max", ref="Order 7"), {"A": "sent", "B": "sent", "C": "fu_why_role"}); self.assertEqual(len(self.c.since("m", "A", "till", {})), 1)
        self.assertEqual(self.c.price("m", "pr1", "petrol", 211_000, T0 + 60, "max", ["A"]), {"A": "fu_why_twice"}); self.assertEqual(self.c.price("m", "pr2", "petrol", 2.5, T0, "max", ["A"]), {"A": "fu_why_amount"}); self.assertEqual(self.c.price("m", "pr2", "petrol", 5, T0 + 61 * 86400, "max", ["A"]), {"A": "fu_why_day"})
        self.assertEqual(self.c.without("m", "pr1"), {"A": "planned", "B": "waiting", "C": "none"}); self.assertIn({"what": "price_waits", "of": "pr1"}, self.c.needs("B", T0))
        self.c.take("m", "A", "till", Dev("till").w("price_live", key="live:pr1", id="pr1", t=T0 + 60).out); self.assertEqual(self.c.record("A").live["petrol"], 210_000); self.assertNotIn("A", self.c.without("m", "pr1")); self.refused("unknown_station", self.c.price, "m", "p", "petrol", 1, T0, "max", ["X"])

    def test_what_a_fleet_card_took_here_is_heard_at_the_other_stations_once(self):
        self.c.site("m", setup("B"), ["b"]); self.c.site("n", setup("X"), ["x"]); d = Dev("till").w("fleet.begin", pump="P1", card="C1", vehicle="v", odometer=5, allowed_by=None); d.fill("P1", 1, 0, 30_000)
        for _ in range(2): self.c.take("m", "A", "till", d.out)
        [e] = self.c.since("m", "B", "b", {}); self.assertEqual((e["kind"], e["d"]["use"]["card"], e["d"]["use"]["qty"], e["d"]["use"]["amount"]), ("fleet.heard", "C1", 30_000, 6_000)); self.assertEqual(self.c.since("m", "A", "tab", {"till": 9}), []); self.assertEqual(self.c.since("n", "X", "x", {}), [])
        self.assertEqual(self.c.record("A").takings(), {"account": 6_000})                                        # 30 litres at 2.00 on the customer's account

    def test_a_month_waits_for_a_second_person_and_goes_to_the_books_once(self):
        self.c.site("m", setup("B"), ["b"]); terms = {"kind": "company", "commission": 0, "cost": {"petrol": 120_000, "diesel": 100_000}, "tax_bp": 2_000}; end = T0 + 30 * 86400
        for i, d, meters in (("A", Dev("till"), 60_000), ("B", Dev("b"), 30_000)):
            d.fill("P1", 1, 0, meters, t=T0 + 50); d.w("tank.day", "max", tank="T1", qty=250_000 - meters - 1_000, water=0, t=end - 60)
            if i == "A": d.w("tank.day", "max", tank="T2", qty=900_000, water=0, t=end - 50)
            self.c.take("m", i, d.name, d.out)
        self.c.set_terms("m", "A", terms, "max"); self.refused("fu_why_role", self.c.set_terms, "m", "A", terms, "cy"); self.refused("fu_why_amount", self.c.set_terms, "m", "A", {**terms, "kind": "dealer"}, "max")
        self.assertEqual(self.c.close_month("m", "2027-01", T0, end, "max"), {"state": "open", "open": {"B": ["terms"]}}); self.c.set_terms("m", "B", {**terms, "kind": "dealer", "dealer": "d1", "commission": 5_000}, "max")
        self.assertEqual(self.c.close_month("m", "2027-01", T0, end, "max")["open"], {"B": ["T2"]}); self.c.take("m", "B", "b", d.w("tank.day", "max", tank="T2", qty=900_000, water=0, t=end - 40).out)
        self.assertEqual(self.c.close_month("m", "2027-01", T0, end, "max"), {"state": "waiting"}); self.refused("fu_why_second", self.c.approve_month, "m", "2027-01", "max"); self.refused("fu_why_role", self.c.approve_month, "m", "2027-01", "cy")
        # A: 60 litres at 2.00 = 120.00, a sixth is tax = 20.00; cost 60 x 1.20 = 72.00, one litre lost = 1.20. B: half of it for a dealer at 0.05 a litre = 1.50
        posted = []; real = self.c.p.books._post_journal; self.c.p.books._post_journal = lambda m, kind, lines, a, b, day: posted.append((kind, lines, a, b, day)) or real(m, kind, lines, a, b, day)
        self.assertTrue(self.c.approve_month("m", "2027-01", "ona")); self.refused("fu_why_twice", self.c.approve_month, "m", "2027-01", "ona"); self.refused("fu_why_twice", self.c.close_month, "m", "2027-01", T0, end, "max")
        self.assertEqual(posted[0][:4], ("station", [["1000", 12_000, 0], ["1100", 6_000, 0], ["1200", 0, 11_040], ["2100", 0, 3_000], ["2460", 0, 150], ["4000", 0, 15_000], ["5000", 10_800, 0], ["5010", 240, 0], ["6370", 150, 0]], "max", "ona"))
        self.assertEqual([len(self.c.see_month("m", "2027-01", x)) for x in ("ona", "d1", "cy")], [2, 1, 0])

    def test_a_station_in_another_currency_is_named_and_never_added(self):
        self.c.site("m", setup("U", currency="USD"), ["u"]); end = T0 + 86400
        for i, d in (("A", Dev("till")), ("U", Dev("u"))):
            self.c.set_terms("m", i, {"kind": "company", "commission": 0, "cost": {}, "tax_bp": 0}, "max")
            for k, q in (("T1", 250_000), ("T2", 900_000)): d.w("tank.day", "max", tank=k, qty=q, water=0, t=end)
            self.c.take("m", i, d.name, d.out)
        self.assertEqual(self.c.close_month("m", "x", T0, end, "max"), {"state": "open", "open": {"U": ["currency"]}})

    def test_what_came_in_late_is_worked_out_before_a_month_is_agreed(self):
        terms = {"kind": "company", "commission": 0, "cost": {"petrol": 120_000}, "tax_bp": 0}; d = Dev("till"); end = T0 + 86400; self.c.set_terms("m", "A", terms, "max")
        for i, q in (("T1", 250_000), ("T2", 900_000)): d.w("tank.day", "max", tank=i, qty=q, water=0, t=end - 5)
        self.c.take("m", "A", "till", d.out); self.c.close_month("m", "x", T0, end, "max"); late = Dev("tab"); late.fill("P2", 1, 0, 5_000, t=T0 + 9); self.c.take("m", "A", "tab", late.out)
        self.refused("fu_why_differs", self.c.approve_month, "m", "x", "ona"); self.assertEqual(self.c.close_month("m", "x", T0, end, "max"), {"state": "waiting"})

    def test_the_overview_is_for_those_who_run_the_station_and_every_look_is_kept(self):
        self.c.site("m", setup("C", people=[{"id": "zoe", "role": "owner"}]), ["c"]); d = Dev("till"); d.fill("P1", 1, 0, 60_000); self.c.take("m", "A", "till", d.out)
        [a] = self.c.overview("m", "max"); self.assertEqual(a["tanks"][0], {"id": "T1", "level": 190_000, "size": 1_000_000, "low": True}); self.assertEqual(a["needs"], [{"what": "low_tank", "of": "T1"}])        # under a fifth of the tank
        self.refused("fu_why_role", self.c.overview, "m", "cy"); self.assertEqual([x["ok"] for _, x in self.c.looks.items()], [True, False]); self.assertEqual([x["station"] for x in self.c.overview("m", "zoe")], ["C"])
        self.assertIn({"what": "silent", "of": "A"}, self.c.needs("A", T0 + 1_800)); self.assertNotIn({"what": "silent", "of": "A"}, self.c.needs("A", T0 + 1_799))


if __name__ == "__main__":
    unittest.main()
