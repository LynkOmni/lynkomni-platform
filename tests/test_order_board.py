"""The order board (build section 13): its register, its generated copy, its emulator and what it never shows."""
import json, os, re, unittest
from tools import order_board_register as R

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
read = lambda *p: open(os.path.join(ROOT, *p), encoding="utf-8").read()


class OrderBoard(unittest.TestCase):
    def test_the_generated_copy_is_the_registers(self):
        self.assertEqual(read("ts/src/orderboard.generated.ts"), R.text())
    def test_a_tills_letter_is_never_mistaken_for_a_figure(self):
        n = json.loads(read("catalog/order-board.v1.json"))["number"]; self.assertFalse(set("IOQ") & set(n["letters"])); self.assertEqual(len(set(n["letters"])), len(n["letters"]))
    def test_the_emulator_is_registered_and_built(self):
        e = next(x for x in json.loads(read("catalog/emulators.v1.json"))["emulators"] if x["id"] == "pos.order_board"); self.assertEqual((e["built_in"], e["planned"], e["counted"], e["user"]), ("order-board", False, False, "none"))
    def test_an_order_on_the_board_is_only_its_number(self):
        fact = re.search(r"interface ObFact \{([^}]*)\}", read("ts/src/orderboard.ts")).group(1); self.assertEqual(re.findall(r"(\w+)\??:", fact), ["id", "order", "what", "at", "number"], "a new field could carry a name, an item or a price")


if __name__ == "__main__":
    unittest.main()
