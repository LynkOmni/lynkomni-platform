"""The meaning finder on the shop's own computer: only choices, only where Zap finds nothing, and never in the way."""
import unittest

from core import rian_zap as Z
from services import rian_host as H
from services.rian_meaning import MOST, Meaning

PACK = [{"id": "refund", "qs": ["How do I give money back?", "Return a payment"], "a": "Open the sale and choose Refund.", "source": "help"},
        {"id": "pos-price", "qs": ["What does LynkPOS cost?"], "a": "From $0 a month.", "source": "help"},
        {"id": "again", "qs": ["Undo a sale"], "a": "Open the sale and choose Refund.", "source": "help"}]
TOPICS = ({"money", "back", "reimburse", "payment", "undo"}, {"cost", "lynkpos"}, {"weather", "rain"})
NOW = {"ai": True, "online": False, "tasks": True}


class Reads:
    """Stands in for the model: a text is as near as the topics it shares."""
    def __init__(self): self.read = []

    def encode(self, texts):
        self.read.append(len(texts))
        return [[len(set(Z.words(t)) & topic) for topic in TOPICS] for t in texts]


def ask(question, near):
    return Z.ask(question, Z.index([]), Z.index([]), Z.index(PACK, True), NOW, near)


class Finder(unittest.TestCase):
    def test_offers_a_choice_where_zap_finds_nothing(self):
        r = Reads(); m = Meaning(r.encode, {"en": PACK}); q = "Reimburse someone"
        self.assertEqual("none", ask(q, ())["kind"])
        a = ask(q, m.near(q, "en"))
        self.assertEqual(("close", ["refund"], None), (a["kind"], [o["id"] for o in a["options"]], a["a"]))             # one of two with the same answer, and no answer by itself
        m.near(q, "en"); self.assertEqual([4, 1, 1], r.read)                                                             # the ready questions are read once

    def test_never_changes_what_zap_is_sure_of_and_never_mixes_products(self):
        m = Meaning(Reads().encode, {"en": PACK}); q = "What does LynkPOS cost?"
        self.assertEqual(ask(q, ()), ask(q, m.near(q, "en")))
        q = "LynkCRM cost"; self.assertTrue(m.near(q, "en")); self.assertNotIn("pos-price", [o["id"] for o in ask(q, m.near(q, "en"))["options"]])

    def test_nothing_near_no_pack_no_question(self):
        m = Meaning(Reads().encode, {"en": PACK})
        for q, lang in (("Will it rain?", "en"), ("Reimburse someone", "fr"), ("", "en"), ("xyz", "en"), (None, "en"), (7, "en")): self.assertEqual([], m.near(q, lang))
        many = Meaning(Reads().encode, {"en": [{"id": str(i), "qs": ["money back"], "a": str(i), "source": ""} for i in range(MOST + 9)]}); self.assertEqual(MOST, len(many.near("money", "en")))

    def test_over_the_shops_computer_and_without_it(self):
        h = H.Host(H.connect(":memory:"), "s", "plus", {"ama": {"role": "cashier", "branch": "Huye"}}, {}, lambda *a: [], lambda: 0); h.switch("owner", True)
        inv = h.invite("owner", "Till", ["ama"])

        def send(blob):
            out = []; h.handle(blob, out.append); return iter(out)
        d = H.Device(inv, send); d.join(inv["code"]); q = "Reimburse someone"
        self.assertEqual([], d.find("ama", q, "en"))
        h.meaning = Meaning(Reads().encode, {"en": PACK}); self.assertEqual("refund", ask(q, d.find("ama", q, "en"))["options"][0]["id"])
        self.assertEqual([], d.find("joe", q, "en"))                                                                     # not a person of this device: silence
        h.meaning = Meaning(lambda texts: [], {"en": PACK}); self.assertEqual([], d.find("ama", q, "en"))                 # a model that fails
        h.meaning = Meaning(lambda texts: 1 // 0, {"en": PACK}); self.assertEqual([], d.find("ama", q, "en"))
        self.assertTrue(h.room.acquire(blocking=False))                                                                  # the room is free again


if __name__ == "__main__":
    unittest.main()
