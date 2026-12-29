"""What a family or a tenant waits on (section 9B, blueprint 72.9 and 74.9): five trackers, an agreement, and their cards in a chat."""
import json, os, unittest, uuid
os.environ["LYNK_MODE"] = "sandbox"

from services import tracking as TK
from services.follow_records import CARD, KINDS


class FollowRecords(unittest.TestCase):
    def setUp(self):
        from services.platform import Platform
        self.p = Platform(); self.m, self.other = str(uuid.uuid4()), str(uuid.uuid4()); self.f = self.p.follow
        for m in (self.m, self.other): self.p.business.create(m, "Place", "shop", "XX", "USD")

    def step(self, kind, rec, m=None): return self.p.tracking.view(kind, TK.own_ref(m or self.m, kind, rec), "person")["step"]

    def test_each_kind_goes_from_its_first_step_to_its_end_and_stays_there(self):
        ways = {"school_application": ("received", "waiting", "offered", "accepted"), "school_fee": ("due", "part_paid", "paid"), "report_card": ("ready", "read"),
                "rental_application": ("received", "checking", "taken"), "rent_agreement": ("to_sign", "signed", "running", "ended"), "deposit_return": ("counting", "asked", "counting", "asked", "back")}
        self.assertEqual(set(ways), set(KINDS))
        for kind, states in ways.items():
            for st in states:
                self.assertTrue(self.f.move(self.m, kind, "r1", st)); self.assertFalse(self.f.move(self.m, kind, "r1", st), "said twice, written once")
                self.assertEqual(self.step(kind, "r1"), self.f.steps[kind][st]["id"])
            self.assertFalse(self.f.move(self.m, kind, "r1", states[0]), "an ending is never taken back"); self.assertEqual(self.step(kind, "r1"), self.f.steps[kind][states[-1]]["id"])

    def test_two_businesses_with_the_same_number_never_share_a_tracker(self):
        self.f.move(self.m, "school_fee", "b1", "paid"); self.f.move(self.other, "school_fee", "b1", "due")
        self.assertEqual((self.step("school_fee", "b1"), self.step("school_fee", "b1", self.other)), ("paid", "due"))

    def test_only_a_reference_and_a_known_state_come_in(self):
        for bad in (("school_fee", "b1", "late"), ("invoice", "b1", "due"), ("school_fee", "Ana Ndi", "due"), ("school_fee", "", "due"), ("school_fee", None, "due"), ("report_card", "r1", "draft")):
            with self.assertRaises(ValueError): self.f.move(self.m, *bad)
        self.f.move(self.m, "report_card", "r1", "ready")
        for e in self.p.c.store.of(self.m, "report_card.state"): self.assertEqual(set(e["payload"]), {"card_id", "state"})

    def card(self, conv, kind, ref, m=None): return self.p.office_chat.card(m or self.m, conv, kind, ref)

    def test_a_card_is_only_for_the_customer_who_follows_it_and_opens_their_own_page(self):
        mum, dad = self.customer("Mum"), self.customer("Dad")
        self.f.move(self.m, "report_card", "r1", "ready"); c, d = self.p.office_chat.open(self.m, mum), self.p.office_chat.open(self.m, dad)
        with self.assertRaises(PermissionError): self.card(c, "school_update", "report_card:r1")
        self.f.is_for(self.m, "head", "report_card", "r1", mum); x = self.card(c, "school_update", "report_card:r1")
        self.assertEqual((x["service"], x["body"]["about"], x["body"]["step"], x["body"]["state"], x["actions"]), ("lynkschool", "report_card", "ready", "accepted", ["open_mine"]))
        self.assertEqual(self.p.office_chat.act(self.m, c, "school_update", "report_card:r1", "open_mine"), {"opens": "lynkschool", "address": "https://account.lynkomni.com/school/cards"})
        with self.assertRaises(PermissionError): self.card(d, "school_update", "report_card:r1")
        with self.assertRaises(ValueError): self.card(c, "home_update", "report_card:r1")       # a school's record is never a home's card
        with self.assertRaises(ValueError): self.card(c, "school_update", "report_card:r9")
        self.assertNotIn("Mum", json.dumps([e["payload"] for e in self.p.c.store.since(self.m) if e["type"].startswith("chat.")]))

    def customer(self, name): return self.p.crm.create(self.m, "own", "customer", name=name)

    def test_a_repair_is_a_home_card_too(self):
        tom = self.customer("Tom"); self.p.property.report(self.m, "j1", "p1", "plumbing"); self.p.property.move(self.m, "j1", "given"); self.f.is_for(self.m, "man", "home_repair", "j1", tom)
        self.assertEqual(self.card(self.p.office_chat.open(self.m, tom), "home_update", "home_repair:j1")["body"]["step"], "repair_given")

    def test_every_step_that_waits_on_the_person_has_its_button(self):
        home = json.load(open("catalog/track-home.v1.json"))["needs"]; reg = {k["id"]: k for k in json.load(open(TK.REGISTER))["kinds"]}
        for k in KINDS: self.assertEqual(set(home.get(k, {})), set(reg[k].get("waits_on_customer", [])), k)
        self.assertEqual(sorted(k for ks in CARD.values() for k in ks), sorted((*KINDS, "home_repair")))


if __name__ == "__main__":
    unittest.main()
