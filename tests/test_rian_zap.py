"""LynkRian Zap: ready answers, honest about how sure they are, in every finished language."""
import json, os, subprocess, sys, unittest

from core import rian_zap as Z
from tools import rian_zap_vectors as V
from tools.assist import knowledge_pack as K

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EN = Z.index(V.pack("en"), True)
NOW = {"ai": True, "online": True, "tasks": True}


def shop(*facts):
    return Z.index([{"id": str(i), "qs": [q], "a": a, "source": "record"} for i, (q, a) in enumerate(facts)])


class Zap(unittest.TestCase):
    def test_files_are_current(self):
        self.assertEqual(subprocess.run([sys.executable, "tools/rian_zap_vectors.py", "--check"], cwd=ROOT).returncode, 0)

    def test_every_ready_question_finds_its_own_answer_in_every_language(self):
        for lang in K.LANGS:
            ix = Z.index(V.pack(lang), True)
            says = {e["id"]: e["a"] for e in ix["entries"]}
            sure = 0
            for e in ix["entries"]:
                m = Z.match(ix, e["qs"][0])
                self.assertIn(m["kind"], ("sure", "close"), (lang, e["id"]))
                self.assertIn(e["a"], [says[i] for i in m["ids"]], (lang, e["id"]))
                sure += m["kind"] == "sure"
            self.assertGreaterEqual(100 * sure, 90 * len(ix["entries"]), lang)

    def test_a_telling_word_that_is_missing_is_offered_never_asserted(self):
        from tools.assist import knowledge_pack as K
        pack = K.build("2026-12-25", "en")
        for q, not_sure in (("is my money safe", "help-where_money"), ("why was my payment stopped", "help-ad_stopped"), ("how do i rent a car safely", "help-rent_home")):
            self.assertNotEqual(Z.match(Z.index([{"id": e["id"], "qs": [e["q"]], "a": e["a"], "source": ""} for e in pack["entries"]], True), q)["kind"], "sure", (q, not_sure))

    def test_open_chat_is_not_held_up_by_a_weak_match(self):
        self.assertEqual([Z.ask("how do i grill fish safely", Z.index([]), Z.index([]), EN, {"ai": x})["kind"] for x in (True, False)], ["none", "close"])
        self.assertEqual("none", Z.ask("tell me a story", Z.index([]), Z.index([]), EN, {"ai": False})["kind"])   # not even "Tell me about LynkOmni" is near

    def test_other_words_for_the_same_question(self):
        for q, want in {"how do i reach a real person": "help-reach_person", "i can't sign in": "help-cant_sign_in", "what is my password": "help-cant_sign_in", "talk to a human": "help-reach_person", "how to spot fake jobs": "help-fake_job", "how much does LynkPOS cost": "price-lynkpos", "how to free space on phone": "help-free_space", "is this email from lynkomni real": "help-fake_email"}.items():
            m = Z.match(EN, q)
            self.assertTrue(m["kind"] != "none" and m["ids"][0] == want, (q, m))   # sure, or the first of the few offered

    def test_what_it_does_not_know_it_says(self):
        for q in ("what is the weather in Paris tomorrow", "write a poem about rain", "who won the football match", "how do I cook rice", "asdf qwer", ""):
            a = Z.ask(q, Z.index([]), Z.index([]), EN, {})
            self.assertEqual((a["kind"], a["a"], a["next"]), ("none", None, ["keep"]), q)
        self.assertNotEqual(Z.match(EN, "how much is LynkFoo")["kind"], "sure")

    def test_never_the_price_of_something_else(self):
        s = shop(("How much is rice?", "1,200"), ("How much is milk 5 litre?", "3,900"), ("How much is black shoes size 42?", "15,000"), ("Do you deliver on Sunday?", "No"), ("When are you open?", "08:00 to 18:00"))
        for q in ("how much is beans", "how much is milk", "how much is milk 2 litre", "how much are red shoes size 42", "how much is black shoes size 43", "do you deliver on Monday?", "when are you closed?"):
            self.assertNotEqual(Z.ask(q, Z.index([]), s, EN, NOW)["kind"], "sure", q)
        for q, a in (("how much is rice", "1,200"), ("How much is milk 5 litre", "3,900"), ("do you deliver on sundays", "No")):
            self.assertEqual(Z.ask(q, Z.index([]), s, EN, NOW)["a"], a, q)

    def test_a_changed_price_shows_at_once(self):
        for price in ("1,200", "1,350"):
            self.assertEqual(Z.ask("how much is rice", Z.index([]), shop(("How much is rice?", price)), EN, NOW)["a"], price)

    def test_an_answer_that_needs_signing_in_is_said_so(self):
        a = Z.ask("Where does my legal name go?", Z.index([]), Z.index([]), EN, NOW)
        self.assertEqual((a["kind"], a["a"]), ("sign_in", None))

    def test_only_what_the_owner_approved_and_only_for_that_business(self):
        book, other = [], []
        Z.own_propose(book, "ama", "Is parking free?", "Yes, behind the shop.", "2026-12-25")
        self.assertEqual(Z.ask("is parking free", Z.index(Z.own_entries(book)), Z.index([]), EN, NOW)["kind"], "none")
        self.assertEqual(Z.own_decide(book, "ama", "cashier", "own-1", True)["why"], "role")
        Z.own_decide(book, "eve", "owner", "own-1", True)
        self.assertEqual(Z.ask("is parking free", Z.index(Z.own_entries(book)), Z.index([]), EN, NOW)["a"], "Yes, behind the shop.")
        self.assertEqual(Z.ask("is parking free", Z.index(Z.own_entries(other)), Z.index([]), EN, NOW)["kind"], "none")
        Z.own_propose(book, "joe", "is parking free", "Only on weekdays.", "2026-12-26", "own-1")                 # That is wrong
        Z.own_decide(book, "eve", "owner", "own-2", True)
        self.assertEqual([(r["id"], r["state"]) for r in book], [("own-1", "replaced"), ("own-2", "live")])
        self.assertEqual(Z.ask("is parking free", Z.index(Z.own_entries(book)), Z.index([]), EN, NOW)["a"], "Only on weekdays.")

    def test_nothing_private_leaves_or_is_reused(self):
        left = Z.missed(EN, "Is Jean Habimana 0788123456 of Kimironko, jean@mail.rw, late with LynkPOS?")
        for word in ("jean", "habimana", "0788123456", "kimironko", "mail"):
            self.assertNotIn(word, left.split())
        self.assertEqual(Z.missed_list([("en", "sell", f"p{i}") for i in range(4)] * 3), [])
        store = {}
        self.assertFalse(Z.reuse_put(store, "en", "What do I owe?", "5", {"books": "1"}, False))
        self.assertFalse(Z.reuse_put(store, "en", "Is order 77 late?", "Yes", {"help": "1"}, True))
        self.assertTrue(Z.reuse_put(store, "en", "What is VAT?", "A tax.", {"help": "1"}, True))
        self.assertEqual((Z.reuse_get(store, "en", "what is vat", {"help": "1"}), Z.reuse_get(store, "en", "what is vat", {"help": "2"}), store), ("A tax.", None, {}))

    def test_a_form_never_guesses(self):
        f = Z.form("invoice", {"customer": "Kivu Paper", "item": "chairs", "quantity": "2", "price": "95"}, "Invoice Kivu Paper for 20 desks at 95.5 each", {})
        self.assertEqual((sorted(f["fields"]), f["ask"]), (["customer"], "item"))

    def test_questions_no_answer_covers_are_never_answered_and_seldom_offered_something(self):
        with open(os.path.join(ROOT, "tools", "assist", "find_other.v1.json"), encoding="utf-8") as f:
            other = json.load(f)
        for lang, asked in other.items():
            if lang != "note":
                ix = Z.index(V.pack(lang), True); kinds = [Z.match(ix, q)["kind"] for q in asked]
                self.assertEqual((20, 0), (len(asked), kinds.count("sure")), lang); self.assertLessEqual(kinds.count("close"), 5, lang)
        self.assertEqual("none", Z.match(Z.index(V.pack("en"), True), "Tell me a joke")["kind"]); self.assertEqual("sure", Z.match(Z.index(V.pack("en"), True), "Tell me about LynkOmni")["kind"])


if __name__ == "__main__":
    unittest.main()
