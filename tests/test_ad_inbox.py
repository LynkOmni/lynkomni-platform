"""One inbox for the comments and messages under every platform's adverts (LynkAds; build section 12). Worked by hand."""
import json, unittest

from core import ad_inbox as B
from services.control import COMPANY
from tests.test_ad_automations import T0, World as Base, ran


class Rules(unittest.TestCase):
    def test_only_what_is_certain_is_held(self):
        r = lambda t, **k: B.reasons(t, **k)  # noqa: E731
        for ok in ("The bread was terrible and too dear!", "Is it 1.500 or 2.000?", "Open 08.00 to 18.00?", "Order 12345678 is late", "Great...thanks", "यह रोटी अच्छी है"): self.assertEqual(r(ok), [], ok)
        self.assertEqual(r("pay me 4111 1111 1111 1111"), ["card"]); self.assertEqual(r("call Ben +250 788 123 456"), ["person"]); self.assertEqual(r("write ben@mail.example"), ["person"])
        self.assertEqual(r("cheaper at www.other.example/win"), ["link"]); self.assertEqual(r("see shop.bakery.example.", own_hosts=["www.bakery.example"]), []); self.assertEqual(r("see notbakery.example now", own_hosts=["bakery.example"]), ["link"])
        self.assertEqual(r("Win now!", earlier=["win NOW", "Win, now"]), ["same"]); self.assertEqual(r("Win now!", earlier=["win now"]), [])
        self.assertEqual(r("That is rotten", own_words=["rotten"]), ["word"]); self.assertEqual(r("That is rottenish", own_words=["rotten"]), [])

    def test_an_answer_never_carries_a_card_number(self):
        self.assertEqual([B.reply_wrong(t) for t in (" ", "x" * 1001, "4111111111111111", "Thank you")], ["words", "long", "card", ""])


class Inbox(Base):
    def setUp(self):
        super().setUp(); self.g = self.x.world["google"]; self.k = next(k for k in self.x.camps[self.i]["refs"] if k.startswith("google")); self.ref = self.x.camps[self.i]["refs"][self.k]; self.b = self.x.inbox
    def there(self, c): return self.g.camps[self.ref]["talk"][c]
    def id(self, c): return f"{self.i}.{self.k}:{c}"
    def rows(self): return {m["there"]: m for m in self.b.rows("una", T0)}

    def test_hidden_until_a_person_looks_and_a_bad_review_stays(self):
        self.g.write(self.ref, "c1", "Worst bread in town", T0 - 60); self.g.write(self.ref, "c2", "Win at www.win.example", T0 - 30, who="Zed"); self.b.gather(self.i, T0)
        self.assertFalse(self.there("c1")["hidden"]); self.assertTrue(self.there("c2")["hidden"]); r = self.rows(); self.assertEqual((list(r), r["c2"]["why"], r["c2"]["hidden"]), (["c2", "c1"], ["link"], True))
        self.b.look("una", self.id("c2"), True); self.assertFalse(self.there("c2")["hidden"]); self.b.gather(self.i, T0); self.assertFalse(self.there("c2")["hidden"])     # the person's word stays
        log = json.dumps([e["payload"] for e in self.p.c.store.of(COMPANY, "adinbox.came")]); self.assertIn("link", log)
        self.assertNotIn("Worst bread", log); self.assertNotIn("Zed", log)

    def test_a_platform_that_does_not_answer_is_asked_again_with_the_same_key(self):
        self.g.write(self.ref, "c1", "Do you open on Sunday?", T0 - 60); self.b.gather(self.i, T0); self.g.lose_answers = 1
        self.assertEqual(self.b.reply("una", self.id("c1"), "Yes, from 8."), ""); r = self.rows()["c1"]; self.assertEqual((r["answered"], r["waits"]), (False, ["reply"]))
        self.b.gather(self.i, T0); r = self.rows()["c1"]; self.assertEqual((r["answered"], r["waits"], self.there("c1")["replies"]), (True, [], ["Yes, from 8."]))       # it had arrived: not twice
        self.g.down = True; self.b.look("una", self.id("c1"), False); self.b.look("una", self.id("c1"), True); self.assertEqual(self.rows()["c1"]["waits"], ["hide"]); self.g.down = False; self.b.gather(self.i, T0); self.assertFalse(self.there("c1")["hidden"])

    def test_nobody_else_and_no_longer_than_needed(self):
        self.g.write(self.ref, "c1", "Hello", T0 - 60); self.g.write(self.ref, "old", "Hello", T0 - 91 * 86400); self.b.gather(self.i, T0); self.assertEqual(list(self.rows()), ["c1"])
        self.p.ad_sales.team("bo", "m2"); self.assertEqual(self.b.rows("bo", T0), [])
        with self.assertRaises(PermissionError): self.b.reply("bo", self.id("c1"), "x")
        self.assertEqual(self.b.rows("una", T0 + 91 * 86400), [])

    def test_a_first_answer_only_in_approved_words_when_switched_on(self):
        self.p.register("m9", "RW"); lead = lambda n, at: (self.g.write(self.ref, n, "Do you deliver?", at, kind="message"), self.x.lead("m1", n, "a", name="Ana", email="ana@mail.example", agreed=True, talk=(self.i, self.k, n)))  # noqa: E731
        lead("w1", T0); self.assertEqual(self.there("w1")["replies"], [])                    # off until its owner switches it on
        self.f.set_on("m1", "ads-lead-answered", True); lead("w2", T0); self.assertEqual(self.there("w2")["replies"], [])          # on, but no words approved
        self.assertEqual(self.b.settings("una", first={"en": "4111 1111 1111 1111"}), "card"); self.assertEqual(self.b.settings("una", first={"en": "Thank you! We answer today."}), "")
        import time; now = time.time(); lead("w3", now); self.assertEqual(self.there("w3")["replies"], ["Thank you! We answer today."]); lead("w4", now - 400); self.assertEqual(self.there("w4")["replies"], [])
        self.assertEqual(self.there("w3")["hidden"], False)


if __name__ == "__main__": unittest.main()
