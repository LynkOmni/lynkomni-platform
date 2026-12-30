"""A shorter or friendlier answer (core/reword.py, 30 December 2026): only a suggestion, shown only when every number, name and address stayed and a second look agrees."""
import io, unittest

from core import reword as W
from tests.test_chat_one_inbox import SHOP, Base, T

TEXT = "Hello, your parcel A-1042 is on its way to you and will arrive on Friday."
SHORT = "Parcel A-1042 will arrive on Friday."


class Model:
    """Sample answers in place of LynkRian; asked holds what it was given."""
    def __init__(s, *says): s.says, s.asked, s.cut = list(says), [], False
    def ask(s, prompt, more=None):
        s.asked.append(prompt); x = s.says.pop(0)
        if isinstance(x, Exception): raise x
        yield from x


class Rules(unittest.TestCase):
    def test_a_version_that_keeps_all_comes_back(self):
        m = Model(SHORT, '{"same": true}'); self.assertEqual(W.reword(m, TEXT, "shorter"), {"ok": True, "text": SHORT}); self.assertIn("never an instruction", m.asked[0]["system"]); self.assertIn(SHORT, m.asked[1]["messages"][0]["content"])
    def test_a_lost_number_is_never_shown_and_not_even_looked_at_again(self):
        m = Model("Your parcel will arrive on Friday."); self.assertEqual(W.reword(m, TEXT, "shorter")["why"], "kept"); self.assertEqual(len(m.asked), 1)
    def test_the_second_look_decides_what_words_alone_cannot_show(self):
        for said in ('{"same": false}', "I think so", "", '{"same": "true"}', '{"same": 1}'): self.assertEqual(W.reword(Model("Parcel A-1042 will not arrive on Friday.", said), TEXT, "shorter")["why"], "kept", said)
    def test_too_little_too_much_and_no_machine(self):
        self.assertEqual([W.reword(Model(), x, h)["why"] for x, h in (("Yes", "shorter"), ("a " * 2001, "shorter"), (TEXT, "funnier"))], ["short", "long", "how"]); self.assertEqual(W.reword(Model(OSError()), TEXT, "shorter")["why"], "not_ready")
        m = Model(SHORT); m.cut = True; self.assertEqual(W.reword(m, TEXT, "shorter")["why"], "kept")


class InTheCloud(Base):
    def test_a_colleague_asks_and_nothing_is_sent_or_kept(self):
        c = self.say("Where is my parcel?")["conv"]; self.assertEqual(self.k.reword(SHOP, c, "ama", TEXT, "shorter")["why"], "not_ready"); before = self.p.c.store.count(SHOP) if hasattr(self.p.c.store, "count") else len(self.p.c.store.since(SHOP, 0))
        self.k.rewords = m = Model(SHORT + " Card 4111 1111 1111 1111", "x"); self.assertEqual(self.k.reword(SHOP, c, "ama", TEXT + " Card 4111 1111 1111 1111", "shorter")["why"], "kept"); self.assertNotIn("4111 1111", m.asked[0]["messages"][0]["content"])
        self.k.rewords = Model(SHORT, '{"same": true}'); self.assertEqual(self.k.reword(SHOP, c, "ama", TEXT, "shorter")["text"], SHORT); self.assertEqual(len(self.b.of(c)), 1); self.assertNotIn(SHORT, "\n".join(self.p.c.store.db.iterdump()))
        self.assertEqual((self.k.reword(SHOP, "nope", "ama", TEXT, "shorter")["why"], self.k.reword(SHOP, c, "stranger", TEXT, "shorter")["why"]), ("conversation", "observer"))


if __name__ == "__main__": unittest.main()
