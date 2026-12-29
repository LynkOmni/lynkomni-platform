"""CHAT IDENTITY in messages (blueprint 119; build section 6): a notification or an email in which LynkAssist or LynkSupport speaks
carries that picture; every other message carries neither; a helper is shown by display name only, never with a photo."""
import base64, json, os, re, sys, unittest
import brand
from services import documents as D
from services import messages as M

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "messages.v1.json"), encoding="utf-8") as f:
    REG = json.load(f)
SPEAKS = {k["id"]: k["speaker"] for k in REG["kinds"] if "speaker" in k}


class Register(unittest.TestCase):
    def test_who_speaks(self):
        self.assertEqual(SPEAKS, {"assist_fix_done": "assistant", "assist_needs_confirm": "assistant", "assist_morning_brief": "assistant", "assist_saved_answer": "assistant",
                                  "support_request_received": "support", "support_answered": "support", "support_solved": "support", "support_time": "support"})
        self.assertLessEqual(set(SPEAKS.values()), set(REG["speakers"]))

    def test_everything_lynkassist_sends_says_so(self):
        for k in REG["kinds"]:
            if k["area"] == "assist": self.assertEqual(k.get("speaker"), "assistant", k["id"])

    def test_support_messages_go_only_the_free_ways(self):
        for k in REG["kinds"]:
            if k.get("speaker") == "support": self.assertNotIn("text", k["channels"], k["id"])

    def test_the_engine_sends_the_new_kinds_once(self):
        n = M.Notifier()
        self.assertNotEqual(n.notify("support_answered", "p1", "e1", 1_800_014_400, record="LOCASE-1")["state"], "duplicate")
        self.assertEqual(n.notify("support_answered", "p1", "e1", 1_800_014_400, record="LOCASE-1")["state"], "duplicate")


class Email(unittest.TestCase):
    def image(self, html, i):
        return base64.b64decode(re.findall(r'src="data:image/png;base64,([^"]+)"', html)[i])

    def test_a_helper_shows_by_name_with_the_support_picture(self):
        for theme in ("light", "dark"):
            h = D.email_html("Answered", ["p"], theme, speaker="support", agent="Ana")
            self.assertIn("Ana · LynkSupport", h)
            with open(brand.raster(f"email/picture-support-{theme}.png"), "rb") as f: self.assertEqual(self.image(h, 1), f.read())

    def test_lynkassist_always_says_it_is_an_assistant(self):
        h = D.email_html("Your morning", ["p"], speaker="assistant", marked="Assistant, not a person")
        self.assertIn("LynkAssist</strong> · Assistant, not a person", h)
        with self.assertRaises(ValueError): D.email_html("x", ["p"], speaker="assistant")
        with self.assertRaises(ValueError): D.email_html("x", ["p"], speaker="assistant", marked="m", agent="Ana")
        with self.assertRaises(ValueError): D.email_html("x", ["p"], speaker="business")

    def test_every_other_email_has_only_the_logo_and_the_wordmark(self):
        self.assertEqual(D.email_html("Your receipt", ["p"]).count("<img"), 2)


class Lines(unittest.TestCase):
    def test_every_page_with_a_chat_carries_the_icons_of_its_lines(self):
        """The line icons are named only in the register, so a page once shipped without them (found on 24 December 2026)."""
        sys.path.insert(0, os.path.join(ROOT, "web", "emulators"))
        import build_data as B
        with open(os.path.join(ROOT, "catalog", "chat.v1.json"), encoding="utf-8") as f: icons = {x["icon"] for x in json.load(f)["identity"]["lines"].values()}
        for e in ("support-desk", "support-page", "merchant-phone", "account-site"): self.assertLessEqual(icons, set(B.icons_used(e)), e)


if __name__ == "__main__":
    unittest.main()
