"""Private tracking links and requests from the tracker (TRACKING UPDATE 72.3 and 72.8; section 7 row 72.9): the code is never kept,
a receiver never sees the order, a request never moves a step, and nothing private reaches a signal."""
import json, os, subprocess, sys, unittest, uuid

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from contract.tools.validate_contract import uuid7  # noqa: E402
from core import track_links as L  # noqa: E402
from services.platform import Platform  # noqa: E402

T0 = 1_797_900_000
DAY = 86400


def load(*p):
    with open(os.path.join(ROOT, *p), encoding="utf-8") as f:
        return json.load(f)


class Register(unittest.TestCase):
    def test_every_step_is_a_customer_step_and_the_address_is_in_the_map(self):
        kinds = {k["id"]: {s["id"]: s for s in k["steps"]} for k in load("catalog", "tracking.v1.json")["kinds"]}
        for a, rule in L.LINKS["actions"].items():
            for kind, steps in rule["kinds"].items():
                self.assertIn(kind, L.LINKS["kinds"], a)
                for s in [] if steps == "any" else steps:
                    self.assertTrue(kinds[kind][s]["customer"], f"{a}: {kind}.{s}")
        self.assertIn(L.LINKS["link"]["path"], load("catalog", "addresses.v1.json")["shop_paths"])

    def test_generated_files_and_words_are_current(self):
        subprocess.run([sys.executable, os.path.join(ROOT, "tools", "track_links_vectors.py"), "--check"], check=True)
        words = load("web", "tracking", "strings.en.json")
        for key in [f"tl_{a}" for a in L.LINKS["actions"]] + [f"tl_r_{r}" for r in L.LINKS["reasons"]] + [f"tl_{p}" for p in L.LINKS["day_parts"]]:
            self.assertIn(key, words)


class InTheCloud(unittest.TestCase):
    def setUp(self):
        self.p, self.m = Platform(), str(uuid.uuid4())
        self.order, self.dlv = uuid7(), uuid7()
        self.ev("OrderSentToKitchen", {"order_id": self.order, "lines": [{"line_no": 0}]}, 0)

    def ev(self, type_, payload, dt):
        self.p.tracking.t.apply({"type": type_, "payload": payload, "at": T0 + dt}, owner=self.m)

    def deliver(self, to="on_the_way"):
        self.ev("DeliveryRequested", {"delivery_id": self.dlv, "order_id": self.order}, 60)
        if to != "requested":
            self.ev("DeliveryPickedUp", {"delivery_id": self.dlv}, 120)
        if to == "delivered":
            self.ev("DeliveryDelivered", {"delivery_id": self.dlv, "proof": "code"}, 600)

    def link(self, role="buyer", dt=10):
        made = self.p.track_links.make(self.m, "order", self.order, role, now=T0 + dt)
        return made["link_id"], made["url"].split("#")[1]

    def everything_kept(self):
        """Every signal and every row of this service's tables, as text."""
        out = [json.dumps(e, default=str) for e in self.p.c.store.since(self.m)]
        for t in ("track_link", "track_ask", "track_take"):
            out += [repr(r) for r in self.p.c.store.db.execute(f"select * from {t}")]
        return "\n".join(out)

    def test_the_code_is_long_after_the_hash_and_never_kept(self):
        made = self.p.track_links.make(self.m, "order", self.order, "buyer", now=T0)
        base, code = made["url"].split("#")
        self.assertEqual((base, len(code)), ("https://shop.lynkomni.com/track/shared", 32))
        kept = self.everything_kept()
        self.assertIn("TrackingLinkMade", kept)
        self.assertNotIn(code, kept)

    def test_a_wrong_a_stopped_and_an_ended_link_all_answer_the_same(self):
        t = self.p.track_links
        lid, code = self.link()
        self.assertIsNone(t.open("x" * 32, now=T0 + 20)); self.assertIsNone(t.open(None, now=T0 + 20))
        self.assertIsNotNone(t.open(code, now=T0 + 20))
        self.assertFalse(t.stop(str(uuid.uuid4()), lid, now=T0 + 30), "another business cannot stop it")
        self.assertTrue(t.stop(self.m, lid, now=T0 + 30))
        self.assertIsNone(t.open(code, now=T0 + 40))
        _, code = self.link()
        self.deliver("delivered")
        self.assertIsNotNone(t.open(code, now=T0 + 13 * DAY)); self.assertIsNone(t.open(code, now=T0 + 15 * DAY))

    def test_only_the_owner_of_the_item_makes_a_link_and_only_so_many(self):
        with self.assertRaises(LookupError):
            self.p.track_links.make(str(uuid.uuid4()), "order", self.order, "buyer", now=T0)
        for _ in range(L.LINKS["link"]["most_links"]):
            self.link()
        with self.assertRaises(ValueError):
            self.link()

    def test_a_receiver_follows_the_delivery_and_never_the_order(self):
        _, code = self.link("receiver")
        self.assertIsNone(self.p.track_links.open(code, now=T0 + 20)["view"], "no delivery yet: nothing about the order")
        self.deliver()
        got = self.p.track_links.open(code, now=T0 + 200)
        self.assertEqual(got["view"]["kind"], "delivery")
        self.assertNotIn(self.order, json.dumps(got)); self.assertNotIn(self.dlv, json.dumps(got))
        self.assertFalse(self.p.track_links.ask(code, "cancel", "yes", now=T0 + 210)["ok"])

    def test_the_business_chooses_what_it_takes_and_a_problem_is_always_open(self):
        t = self.p.track_links
        _, code = self.link()
        self.assertEqual(t.open(code, now=T0 + 20)["can"], ["problem"])
        with self.assertRaises(PermissionError):
            t.take(self.m, "cancel", True, "cashier")
        t.take(self.m, "cancel", True, "owner")
        self.assertEqual(t.open(code, now=T0 + 20)["can"], ["cancel", "problem"])
        with self.assertRaises(ValueError):
            t.take(self.m, "problem", False, "owner")

    def test_a_request_waits_for_the_answer_and_never_moves_a_step(self):
        t = self.p.track_links
        t.take(self.m, "cancel", True, "owner")
        _, code = self.link()
        before = t.open(code, now=T0 + 20)["view"]
        self.assertEqual(t.ask(code, "cancel", "", now=T0 + 20), {"ok": False, "why": "not_sure"})
        asked = t.ask(code, "cancel", "yes", now=T0 + 21)
        self.assertEqual(t.ask(code, "cancel", "yes", now=T0 + 22), {"ok": False, "why": "waiting"})
        self.assertEqual([w["action"] for w in t.waiting(self.m)], ["cancel"])
        self.assertFalse(t.answer(str(uuid.uuid4()), asked["ask_id"], True, "someone", now=T0 + 30), "another business cannot answer")
        self.assertTrue(t.answer(self.m, asked["ask_id"], True, "staff", now=T0 + 30))
        self.assertFalse(t.answer(self.m, asked["ask_id"], False, "staff", now=T0 + 31), "answered once")
        after = t.open(code, now=T0 + 32)
        self.assertEqual((after["view"]["step"], after["asks"]), (before["step"], [{"action": "cancel", "state": "confirmed"}]))

    def test_too_late_once_it_is_on_the_way(self):
        t = self.p.track_links
        for a in ("place", "new_time"):
            t.take(self.m, a, True, "manager")
        _, code = self.link()
        self.deliver()
        self.assertEqual(t.ask(code, "place", "Blue gate", now=T0 + 200), {"ok": False, "why": "too_late"})

    def test_a_new_place_is_only_a_vault_reference(self):
        t = self.p.track_links
        t.take(self.m, "place", True, "owner")
        _, code = self.link()
        self.assertTrue(t.ask(code, "place", "Blue gate, Market Street", now=T0 + 20)["ok"])
        kept = self.everything_kept()
        self.assertIn("TrackingRequestMade", kept)
        self.assertNotIn("Blue gate", kept)
        self.assertEqual(self.p.vault.get(t.waiting(self.m)[0]["choice"]), "Blue gate, Market Street")

    def test_only_a_pickup_point_the_business_offers(self):
        t = self.p.track_links
        t.take(self.m, "pickup", True, "owner")
        _, code = self.link()
        self.assertEqual(t.ask(code, "pickup", "p9", points=("p1",), now=T0 + 20)["why"], "choose_point")
        self.assertTrue(t.ask(code, "pickup", "p1", points=("p1",), now=T0 + 20)["ok"])

    def test_the_shipment_card_in_a_chat_shows_steps_and_opens_the_trackers_own_request(self):
        """motion-chat: never who carries it or where; only what the business takes; never offline; one link for each card."""
        from unittest import mock
        self.deliver("requested")
        chat = self.p.office_chat
        with mock.patch.object(chat, "now", lambda: T0 + 70):
            conv = chat.open(self.m)
            c = chat.card(self.m, conv, "shipment", self.dlv)
            self.assertEqual((c["service"], c["body"]["step"], c["actions"]), ("lynktrace", "requested", []))
            self.assertNotIn(self.dlv, json.dumps(c["body"]))
            self.assertEqual(sorted(c["body"]), ["ended", "eta", "late", "progress", "state", "step", "steps"])
            for a in ("new_time", "place"):
                self.p.track_links.take(self.m, a, True, "owner")
            self.assertEqual(chat.card(self.m, conv, "shipment", self.dlv)["actions"], ["leave_with", "reschedule"])
            self.assertEqual(chat.card(self.m, conv, "shipment", self.dlv, online=False)["actions"], [])
            urls = [chat.act(self.m, conv, "shipment", self.dlv, "reschedule") for _ in range(7)]
            self.assertEqual((urls[0]["opens"], urls[0]["request"]), ("lynktrace", "new_time"))
            self.assertIsNone(self.p.track_links.open(urls[0]["url"].split("#")[1], T0 + 71))
            self.assertIn("new_time", self.p.track_links.open(urls[6]["url"].split("#")[1], T0 + 71)["can"])
            with self.assertRaises(ValueError):
                chat.card("someone-else", chat.open("someone-else"), "shipment", self.dlv)
        self.ev("DeliveryPickedUp", {"delivery_id": self.dlv}, 120)
        self.assertEqual(chat.card(self.m, conv, "shipment", self.dlv)["actions"], [], "it is on its way: too late")
        with self.assertRaises(PermissionError):
            chat.act(self.m, conv, "shipment", self.dlv, "reschedule")
        for e in self.p.c.store.since(self.m):
            self.assertNotIn("#", json.dumps(e["payload"]))


if __name__ == "__main__":
    unittest.main()
