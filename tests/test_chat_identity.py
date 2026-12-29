"""CHAT IDENTITY (master blueprint 119, owner approved 24 December 2026): LynkAssist's picture and LynkSupport's emblem at one
size per place, 'Name · LynkSupport' on every agent message, balanced message colours in both themes, and the join, transfer,
waiting, shift-end and exit lines. It updates the look and the names of LynkChat; every rule of CHAT UPDATE 74 stays."""
import json, os, re, unittest
import brand
from brand import check as brand_check
from core import chat as C
from services import translation as T

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
read = lambda *p: open(os.path.join(ROOT, *p), encoding="utf-8").read()
TOKENS = json.loads(read("design", "tokens.v1.json"))["themes"]
WORDS = json.loads(read("web", "chat", "strings.en.json"))
CSS = read("web", "shell", "chat.css")
A, S = "assistant-profile-picture", "support-profile-picture"


class ChatIdentity(unittest.TestCase):
    def test_the_register_follows_the_blueprint(self):
        self.assertEqual(C.identity_problems(), [])
        self.assertEqual(C.IDENTITY["blueprint"], "119")
        self.assertEqual({k: C.IDENTITY["sizes_px"][k] for k in ("list", "header", "message")}, {"list": 48, "header": 44, "message": 28})

    def test_only_two_pictures_and_always_the_same_size_in_the_same_place(self):
        for place in C.ID_PLACES:
            a, s = C.identity_picture("assistant", place), C.identity_picture("support", place)
            self.assertEqual(a["size_px"], s["size_px"], place)
        for who in ("business", "customer", "system", "staff"):       # agents and everyone else have no photo
            self.assertIsNone(C.identity_picture(who, "message"))
        self.assertEqual(brand.surface(A)["sizesPx"], brand.surface(S)["sizesPx"])
        self.assertEqual(sorted(brand.surface(A)["sizesPx"]), sorted(C.IDENTITY["sizes_px"].values()))

    def test_the_styles_draw_exactly_the_registers_sizes(self):
        for place, px in C.IDENTITY["sizes_px"].items():
            self.assertIn(f'.ch-pic[data-place="{place}"] {{ inline-size: {px}px; block-size: {px}px; }}', CSS, place)

    def test_the_small_versions_take_over_where_the_blueprint_says(self):
        self.assertFalse(brand.picture(A, "light", 28).small)             # the full picture from 28 px
        self.assertTrue(brand.picture(A, "light", 16).small)
        self.assertEqual(brand.manifest()["pictures"]["smallAtOrBelowPx"], 24)
        self.assertTrue(brand.picture(S, "light", 28).small)              # the emblem inside would be under its 24 px minimum
        self.assertFalse(brand.picture(S, "light", 44).small)
        for size in (48, 44, 28, 16):
            self.assertEqual(brand.picture(A, "light", size).rel, brand.picture(A, "dark", size).rel)        # the same in both themes
            self.assertNotEqual(brand.picture(S, "light", size).rel, brand.picture(S, "dark", size).rel)     # each theme its own emblem
            self.assertEqual(brand.picture(S, "contrast-dark", size).rel, brand.picture(S, "dark", size).rel)
        with self.assertRaises(KeyError):
            brand.picture(A, "light", 64)                                 # not a size the blueprint gives
        with self.assertRaises(KeyError):
            brand.picture("web-header", "light", 48)

    def test_the_pictures_hold_no_name_no_face_and_nothing_unsafe(self):
        for sid in (A, S):
            for theme in ("light", "dark"):
                for size in (48, 16):
                    svg = brand.picture_svg(sid, theme, size)
                    self.assertNotRegex(svg, r"<text|<image|<script|<use|href=|<style")
                    self.assertIn('viewBox="0 0 100 100"', svg)
        self.assertIn('aria-label="LynkAssist"', brand.picture_svg(A, "light", 48))
        self.assertIn('aria-label="LynkSupport"', brand.picture_svg(S, "light", 48))
        self.assertIn("#EFE9FF", brand.picture_svg(S, "light", 48))
        self.assertIn("#261D45", brand.picture_svg(S, "dark", 48))
        self.assertTrue(brand.manifest()["pictures"]["support"]["clearSpaceException"])   # the owner's exception is recorded

    def test_brand_gates_know_the_two_places(self):
        self.assertEqual(brand_check.surface_checks(), [])
        self.assertEqual(brand_check.PICTURE_SIZES, sorted(C.IDENTITY["sizes_px"].values(), reverse=True))

    def test_message_colours_are_the_approved_ones_in_both_themes(self):
        want = {"light": {"chat-own-bg": "#E6DDFF", "chat-own-text": "#18181B", "chat-other-bg": "#FFFFFF", "chat-other-border": "#E4E4E7", "chat-line": "#5B33D6", "chat-line-rule": "#B9A6FF"},
                "dark": {"chat-own-bg": "#352A6B", "chat-own-text": "#FFFFFF", "chat-other-bg": "#27272A", "chat-other-border": "#3F3F46", "chat-line": "#C4B5FD", "chat-line-rule": "#6A5CA8"}}
        for theme, d in want.items():
            for k, v in d.items():
                self.assertEqual(TOKENS[theme][k][0], v, f"{theme} {k}")
            self.assertEqual(TOKENS[theme]["brand-primary"][0], "#7C4DFF")            # the Send button, the only solid violet
        for theme in ("contrast-light", "contrast-dark"):
            for k in want["light"]:
                self.assertIn(k, TOKENS[theme], f"{theme} {k}")
        self.assertIn(".ch-msg.out { align-self: flex-end; background: var(--chat-own-bg);", CSS)
        self.assertIn("background: var(--chat-other-bg); border: 1px solid var(--chat-other-border);", CSS)
        self.assertNotRegex(CSS, r"#[0-9a-fA-F]{3,8}\b")                              # colours only from the tokens

    def test_lines_have_no_card_and_their_own_icons_and_words(self):
        rule = re.search(r"\.ch-line \{([^}]*)\}", CSS).group(1)
        self.assertIn("background: none", rule); self.assertIn("border: 0", rule); self.assertIn("color: var(--chat-line)", rule)
        self.assertIn("var(--chat-line-rule)", CSS)
        icons = brand.manifest()["icons"]
        self.assertEqual({k: v["icon"] for k, v in C.ID_LINES.items()},
                         {"remind": "ui-info", "last_reminder": "ui-info", "paused": "ui-clock", "polite": "ui-info", "lead_takes_over": "ui-transfer", "reminder_mistake": "ui-check", "team_ended": "ui-signout",
                          "joined": "ui-user-plus", "business_joined": "ui-user-plus", "supervisor_joined": "ui-user-plus", "passed": "ui-transfer", "waiting": "ui-clock", "shift_end": "ui-signout", "left": "ui-signout",
                          "solved": "ui-check", "reopened": "ui-undo", "supervisor_left": "ui-signout"})
        for kind, ln in C.ID_LINES.items():
            self.assertIn(ln["icon"], icons, kind)
            self.assertIn(ln["words"], WORDS, kind)
            for v in ln["vars"]:
                self.assertIn("{" + v + "}", WORDS[ln["words"]], kind)

    def test_the_approved_words(self):
        self.assertEqual(WORDS["ch_id_support"], "{name} · LynkSupport")
        self.assertEqual(WORDS["ch_id_supervisor"], "{name} · LynkSupport · Supervisor")
        self.assertEqual(WORDS["ch_id_not_person"], "Assistant, not a person")
        self.assertEqual(WORDS["ch_line_joined"], "{name} from LynkSupport joined the chat")
        self.assertEqual(WORDS["ch_line_supervisor"], "{name}, a supervisor, joined the chat")
        self.assertEqual(WORDS["ch_line_passed"], "{from} passed you to {to} in {team}. {to} has the full conversation, so you will not need to repeat anything.")
        self.assertEqual(WORDS["ch_line_waiting"], "You are number {place} in line, about {minutes} minutes.")
        self.assertEqual(WORDS["ch_line_shift_end"], "{name} has finished for today. {next} is taking over.")
        self.assertEqual(WORDS["ch_line_left"], "{name} left the chat. LynkAssist is back.")
        for lab in C.IDENTITY["labels"].values():
            self.assertIn(lab["words"], WORDS)

    def test_an_agent_is_always_named_and_nobody_joins_without_a_name(self):
        self.assertEqual(C.identity_label("support", "Ama")["words"], "ch_id_support")
        self.assertEqual(C.identity_label("support", "Grace", supervisor=True)["words"], "ch_id_supervisor")
        self.assertIsNone(C.identity_label("support", ""))
        self.assertIsNone(C.identity_label("customer", "Ama"))
        self.assertEqual(C.identity_label("business", "Ama", business="Kivu Fresh Market")["vars"], {"name": "Ama", "business": "Kivu Fresh Market"})
        own = C.identity_label("assistant", business="Kivu Fresh Market", own_assistant=True)
        self.assertEqual((own["picture"], own["badge"], own["also"]), ("business_logo", "assistant", "ch_id_not_person_short"))
        self.assertIsNone(C.identity_line("joined", {}))
        self.assertIsNone(C.identity_line("passed", {"from": "Ama", "to": "Daniel"}))
        self.assertTrue(C.identity_line("left", {"name": "Grace"})["assistant_returns"])
        self.assertEqual(C.identity_header("assistant")["under"], "ch_id_not_person")
        self.assertEqual(C.identity_header("support", "Grace", True)["under"], "ch_id_live_supervisor")
        self.assertTrue(C.identity_header("support", "Daniel")["verified"])

    def test_lynksupport_is_a_name_never_translated_and_never_taken(self):
        self.assertIn("LynkSupport", T.GLOSSARY)
        reserved = json.loads(read("contract", "usernames.v1.json"))
        self.assertIn("lynksupport", json.dumps(reserved))

    def test_every_page_that_draws_a_chat_sets_the_pictures_and_never_draws_its_own(self):
        import sys
        sys.path.insert(0, os.path.join(ROOT, "web", "emulators"))
        import build_data
        base = os.path.join(ROOT, "web", "emulators")
        pages = [e for e in sorted(os.listdir(base)) if os.path.isfile(os.path.join(base, e, "app.ts")) and build_data.imports_part(e, "chatview.ts")]
        self.assertGreaterEqual(len(pages), 3)
        for e in pages:
            src = read("web", "emulators", e, "app.ts")
            self.assertRegex(src, r"setChatPictures\(DATA\.brand\.identity\)|pictures: DATA\.brand\.identity", e)   # itself, or handed to the office pages of its later part
            self.assertNotIn("lynkomni-picture-", src, e)                 # a place, never a file
        for name in os.listdir(os.path.join(ROOT, "ts", "src")):
            if name.endswith(".ts") and name not in ("chatview.ts", "brand.ts", "identitymark.ts"):
                self.assertNotIn("identityPictureSvg(", read("ts", "src", name), f"{name}: profile pictures are drawn only by the shared chat part")
        pics = build_data.identity_pictures()
        self.assertEqual(pics["assistant"]["name"], "LynkAssist"); self.assertEqual(pics["support"]["name"], "LynkSupport")
        self.assertNotEqual(pics["support"]["light"]["full"], pics["support"]["dark"]["full"])


if __name__ == "__main__":
    unittest.main()
