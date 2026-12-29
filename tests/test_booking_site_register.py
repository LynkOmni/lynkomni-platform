"""LynkBooking's own website (section 8): the register holds, its TypeScript copy is fresh, and its pages are the ones of the address map."""
import json, unittest
from unittest import mock

from tools import booking_site_register as B


class Register(unittest.TestCase):
    def test_the_register_holds_and_the_copy_is_fresh(self):
        with mock.patch("sys.argv", ["x", "--check"]): self.assertEqual(B.main(), 0)

    def test_the_address_map_knows_every_page_and_the_host_is_live(self):
        with open(B.SRC, encoding="utf-8") as f: r = json.load(f)
        with open("catalog/addresses.v1.json", encoding="utf-8") as f: a = json.load(f)
        self.assertEqual(a["booking_paths"], [p["path"] for p in r["pages"]])
        host = next(h for h in a["hosts"] if h["host"] == r["host"]); self.assertTrue(host["indexed"]); self.assertNotIn("retired", host)
        self.assertEqual(r["pages"][0]["id"], "flights"); self.assertEqual(r["pages"][0]["path"], "/")


if __name__ == "__main__": unittest.main()
