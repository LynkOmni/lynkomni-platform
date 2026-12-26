"""The arrivals board (build section 13, rows 72.9 and 91.9): its register, and what it never shows."""
import json, os, unittest

from tools import arrivals_board_register as REG

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
read = lambda *p: open(os.path.join(ROOT, *p), encoding="utf-8").read()
R = json.loads(read("catalog/arrivals-board.v1.json"))


class ArrivalsBoard(unittest.TestCase):
    def test_the_generated_rules_are_fresh(self): self.assertEqual(read("ts/src/arriveboard.generated.ts"), REG.text())

    def test_never_a_driver_a_plate_or_a_position(self):
        i = read("ts/src/arriveboard.ts"); fields = i[i.index("export interface AbTrip"):i.index("export type AbState")].lower()
        for w in ("driver", "plate", "position", "lat", "lon", "distance", "passenger"): self.assertNotIn(w + ":", fields)
        self.assertEqual(set(R["never"]), {"driver", "passenger", "plate", "position", "distance"})

    def test_numbers_make_sense(self):
        self.assertLess(R["minutes_until"], R["show_minutes"]); self.assertLess(R["no_word_after_minutes"], R["off_after_minutes"]); self.assertLessEqual(R["silent_after_seconds"], R["report_fresh_seconds"])

    def test_one_board_for_every_screen(self):
        for e in ("lynk-dscreen", "merchant-phone"): self.assertIn("arriveboard.js", read("web/emulators", e, "app.ts"))


if __name__ == "__main__": unittest.main()
