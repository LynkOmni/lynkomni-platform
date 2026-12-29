"""Small apps inside LynkChat, as the cloud judges them (CHAT 10; services/chat_world.py app_screen, core/chat_jobs.py small_screen)."""
import unittest

from services.platform import Platform

T = 30_000_000


def says(text, title="Delivery cost (sample)"): return {"title": title, "parts": [{"kind": "text", "text": text}]}


class ChatApps(unittest.TestCase):
    def test_a_bad_app_is_stopped_in_that_business_until_a_manager_lets_it_back(self):
        w = Platform().chat_world; self.assertEqual(w.app_screen("shop", "cost", says("How heavy is it?"), "en", T), {"ok": True})
        for text, why in (("Your password please", "secret"), ("See www.example", "link")):
            self.assertEqual(w.app_screen("shop", "cost", says(text), "en", T)["why"], why); self.assertEqual(w.app_screen("shop", "cost", says("How heavy?"), "en", T)["why"], "stopped"); self.assertTrue(w.app_screen("other", "cost", says("How heavy?"), "en", T)["ok"])
            self.assertEqual(w.apps_stopped("shop"), [{"app": "cost", "why": why, "at": T}]); self.assertFalse(w.app_allow("shop", "cashier", "cost")["ok"]); self.assertTrue(w.app_allow("shop", "manager", "cost")["ok"])
        self.assertEqual(w.app_screen("shop", "cost", {"title": "x", "parts": [{"kind": "html"}]}, "en", T)["why"], "part"); self.assertEqual(w.apps_stopped("shop"), [], "a mistake is no offence")

    def test_the_number_an_app_sees_tells_nothing_and_differs_everywhere(self):
        r = Platform().chat_world.app_ref; refs = {r(b, a, p, "k") for b in ("s1", "s2") for a in ("a1", "a2") for p in ("ben", "cal")}; self.assertEqual(len(refs), 8); self.assertEqual(r("s1", "a1", "ben", "k"), r("s1", "a1", "ben", "k")); self.assertNotIn(r("s1", "a1", "ben", "other"), refs)


if __name__ == "__main__":
    unittest.main()
