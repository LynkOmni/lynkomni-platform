"""A business's own news and offers on its big screens (build section 13): the register, its generated copy and its places."""
import json, os, unittest
from tools import screen_show_register as R

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
read = lambda *p: open(os.path.join(ROOT, *p), encoding="utf-8").read()


class ScreenShow(unittest.TestCase):
    def setUp(self): self.r = json.loads(read("catalog/screen-show.v1.json"))
    def test_the_generated_copy_is_the_registers(self): self.assertEqual(read("ts/src/screenshow.generated.ts"), R.text())
    def test_only_the_owner_or_a_manager_says_yes_and_an_offer_ends(self): self.assertEqual((self.r["approvers"], self.r["needs_last_day"]), (["owner", "manager"], ["offer", "event", "job"]))
    def test_every_screen_it_shows_on_is_a_customers_wall_screen_and_draws_the_band(self):
        e = {x["id"]: x for x in json.loads(read("catalog/emulators.v1.json"))["emulators"]}
        for i in self.r["screens"]: self.assertTrue(e[i]["customer_facing"], i); self.assertIn("ssBandHtml(", read("web", "emulators", e[i]["built_in"], "app.ts"), i)
    def test_adverts_never_come_in_here(self): self.assertNotIn("ads", read("ts/src/screenshow.ts").split("import", 2)[2].split("\n")[0]); self.assertIn("dscreen_signage", {p["id"] for p in json.loads(read("catalog/ads.v1.json"))["places"]})


if __name__ == "__main__":
    unittest.main()
