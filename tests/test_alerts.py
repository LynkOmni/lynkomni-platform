"""LIVE ALERTS (owner, 24 December 2026): an alert about real life is never an app error. The register catalog/alerts.v1.json, the
rules core/alerts.py and ts/src/alerts.ts, and the one card ts/src/alertcard.ts are used by every screen that shows one."""
import glob
import json
import os
import re
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import alerts as A, build_sections, universal  # noqa: E402
from services import billing  # noqa: E402


def load(*p):
    with open(os.path.join(ROOT, *p), encoding="utf-8") as f:
        return json.load(f)


def page(emulator):
    with open(os.path.join(ROOT, "web", "emulators", "dist", f"lynkomni-{emulator}.html"), encoding="utf-8") as f:
        return f.read()


SCREENS = sorted(os.path.basename(os.path.dirname(p)) for p in glob.glob(os.path.join(ROOT, "web", "emulators", "*", "app.ts")))


class Register(unittest.TestCase):
    def test_the_register_is_whole_and_the_port_is_current(self):
        self.assertEqual(A.problems(), [])
        r = subprocess.run([sys.executable, "tools/alerts_vectors.py", "--check"], cwd=ROOT, capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_every_kind_belongs_to_a_real_service_and_section(self):
        reg = load("catalog", "universal.v1.json")
        known = set(billing.FAMILIES) | set(reg["platform_services"]) | set(reg["platform_waiting"]) | {"lynkmedix", "lynkstation", "market"}      # two services still to be registered, and LynkMarket
        for k in A.REGISTER["kinds"]:
            self.assertIn(k["service"], known, k["id"])
            self.assertIn(k["section"], [str(s) for s in build_sections.ORDER], k["id"])
            for e in k["shown_in"]:
                self.assertIn(e, SCREENS, k["id"])

    def test_the_waits_are_lynksentrys_own(self):
        i = load("catalog", "protection.v1.json")["incidents"]
        self.assertEqual((A.REGISTER["calling"]["urgent"]["step"], A.REGISTER["calling"]["due"]["step"]), (i["step_s"], i["warning_step_s"]))
        self.assertEqual((A.REGISTER["calling"]["urgent"]["quiet"], A.REGISTER["calling"]["due"]["quiet"]), (i["quiet_s"], i["warning_quiet_s"]))

    def test_every_lynksentry_alarm_is_a_kind_with_the_same_level(self):
        want = {"urgent": "urgent", "warning": "due", "notice": "note"}
        for name, a in load("catalog", "protection.v1.json")["alarms"].items():
            self.assertIn(name, A.KINDS)
            self.assertEqual(A.level(A.KINDS[name]["word"]), want[a["level"]], name)

    def test_it_is_a_rule_for_all_services(self):
        self.assertIn("live_alerts", {e["id"] for e in load("catalog", "universal.v1.json")["everywhere"]})
        self.assertTrue(universal)


class Rules(unittest.TestCase):
    LINE = ["nia", "noa", "ama"]

    def at(self, now, *steps, **k):
        return A.state(A.calling("urgent"), [{"t": 0, "by": "system", "what": "raised"}, *steps], self.LINE, now, **k)

    def test_seen_never_closes_and_the_next_person_is_called(self):
        s = self.at(120, {"t": 5, "by": "nia", "what": "seen"})
        self.assertEqual((s["state"], s["seen"], s["call"]), ("open", ["nia"], ["noa"]))
        self.assertEqual(self.at(360)["call"], ["nia"], "after the last person it starts again")
        self.assertEqual(self.at(0, everyone=True)["call"], self.LINE, "an SOS calls everyone at once")

    def test_done_needs_words_and_the_right_person(self):
        s = self.at(60, {"t": 10, "by": "nia", "what": "going"})
        self.assertEqual([A.may("done", s, "noa", "ok"), A.may("done", s, "nia", " "), A.may("done", s, "nia", "Treated"), A.may("done", s, "ama", "Treated", manages=True)], ["not_yours", "note_missing", "", ""])
        self.assertEqual(A.may("done", s, "nia", "Home", sos=True), "person_not_safe")

    def test_a_public_screen_never_shows_a_name_or_what_it_is_about(self):
        for w in A.WORDS:
            p = A.public(w, "Bed 1B")
            self.assertEqual(set(p), {"word", "place"})
            self.assertNotIn(p["word"], ("allergy", "take_care", "sos"))

    def test_a_silent_alert_never_sounds_where_it_was_sent(self):
        for w in A.WORDS:
            self.assertIsNone(A.sound(w, silent=True))


class Screens(unittest.TestCase):
    def test_a_registered_screen_uses_the_card_and_a_screen_with_the_card_is_registered(self):
        listed = {e for k in A.REGISTER["kinds"] for e in k["shown_in"]}
        for e in SCREENS:
            uses = "const AL_MARK" in page(e)
            own = 'ts/src/alertcard.js"' in self.text(os.path.join(ROOT, "web", "emulators", e, "app.ts"))
            if e in listed:
                self.assertTrue(uses, f"{e} is in catalog/alerts.v1.json but does not draw with ts/src/alertcard.ts")
            if own:
                self.assertIn(e, listed, f"{e} draws an alert: add it to its kind in catalog/alerts.v1.json")

    def test_no_real_life_alert_is_drawn_as_an_app_message(self):
        """The words of these alerts are never handed to the app's own message box."""
        words = ("_critical", "_allergic", "_unsafe_note", "_grounded", "_off_line", "_b_over", "_outside", "_distress", "_fridge_warm", "_rest_short", "_clash", "_missed",
                 "_not_listed", "_urgent_on", "sos_sent", "_unmet", "_danger", "_v_urgent")
        planning = {"wk_clash"}          # two plans that touch each other in a calendar
        bad = []
        for p in glob.glob(os.path.join(ROOT, "web", "emulators", "*", "app.ts")) + glob.glob(os.path.join(ROOT, "ts", "src", "*view.ts")):
            for m in re.finditer(r'noticeHtml\((?:this\.)?t, \{ level: "(?:error|warning)", text: (?:this\.)?t\("([a-z0-9_]+)"', self.text(p)):
                if m[1].endswith(words) and m[1] not in planning:
                    bad.append(f"{os.path.relpath(p, ROOT)}: {m[1]}")
        self.assertEqual(bad, [])

    def text(self, p):
        with open(p, encoding="utf-8") as f:
            return f.read()

    def test_red_is_never_a_full_box(self):
        with open(os.path.join(ROOT, "web", "shell", "alerts.css"), encoding="utf-8") as f:
            css = f.read()
        self.assertNotRegex(css, r"\.al-l-[a-z]+[^{]*\{[^}]*background")
        self.assertNotRegex(css, r"#[0-9a-fA-F]{3,8}\b|animation|@keyframes")

    def test_no_other_part_styles_the_same_class_names(self):
        """LynkAcademy's styles also begin with al-; two parts on one page must never dress each other (found 2026-12-25: a grey ring)."""
        names = lambda p: set(re.findall(r"(?<![\w.-])\.(al-[a-z0-9-]+)", re.sub(r"/\*.*?\*/", "", self.text(p), flags=re.S)))
        mine = names(os.path.join(ROOT, "web", "shell", "alerts.css"))
        used = set(re.findall(r'class="(al-[a-z]+)', self.text(os.path.join(ROOT, "ts", "src", "alertcard.ts"))))
        for p in glob.glob(os.path.join(ROOT, "web", "shell", "*.css")):
            if os.path.basename(p) != "alerts.css":
                self.assertEqual((mine | used) & names(p), set(), os.path.basename(p))

    def test_the_words_exist_in_every_language_and_are_never_error_or_warning(self):
        n = 0
        for p in glob.glob(os.path.join(ROOT, "web", "alerts", "i18n", "*.json")):
            lang, n = os.path.basename(p), n + 1
            words, app = load("web", "alerts", "i18n", lang)["texts"], load("web", "fields", "i18n", lang)["texts"]
            for w in A.WORDS:
                self.assertTrue(words.get(f"al_{w}"), f"{lang} {w}")
                self.assertNotEqual(words[f"al_{w}"], app["fd_error"], f"{lang} {w}")
        self.assertGreaterEqual(n, 51)



class TheBell(unittest.TestCase):
    """The bell, a phone notification and a locked phone use the same levels: a message about real life carries its word."""
    def test_a_message_and_its_alert_word_have_the_same_priority(self):
        reg = json.load(open(os.path.join(ROOT, "catalog", "alerts.v1.json"), encoding="utf-8"))
        kinds = [k for k in json.load(open(os.path.join(ROOT, "catalog", "messages.v1.json"), encoding="utf-8"))["kinds"] if k.get("alert")]
        self.assertGreaterEqual(len(kinds), 7)
        for k in kinds:
            self.assertEqual(reg["levels"][reg["words"][k["alert"]]]["priority"], k["priority"], k["id"])

    def test_every_page_that_draws_an_alert_carries_its_words(self):
        """A page that draws alerts only in its later part once showed "al_overdue" instead of the word."""
        sys.path.insert(0, os.path.join(ROOT, "web", "emulators"))
        import build_data
        dist, n = os.path.join(ROOT, "web", "emulators", "dist"), 0
        for f in sorted(os.listdir(dist)):
            if not f.endswith(".html"):
                continue
            with open(os.path.join(dist, f), encoding="utf-8") as page:
                if "alertTagHtml" in page.read():
                    n += 1
                    self.assertIn(os.path.join("web", "alerts"), build_data.shared_folders(f[len("lynkomni-"):-len(".html")]), f)
        self.assertGreater(n, 20)

    def test_the_bell_says_the_words_of_the_card_in_every_language(self):
        for f in sorted(os.listdir(os.path.join(ROOT, "web", "alerts", "i18n"))):
            card = json.load(open(os.path.join(ROOT, "web", "alerts", "i18n", f), encoding="utf-8")).get("texts", {})
            bell = json.load(open(os.path.join(ROOT, "web", "shell", "i18n", f), encoding="utf-8")).get("texts", {})
            for a, b in (("al_urgent", "ntf_prio_critical"), ("al_sos", "ntf_al_sos"), ("al_please_check", "ntf_al_please_check")):
                self.assertEqual(card.get(a), bell.get(b), f"{f} {a}")


if __name__ == "__main__":
    unittest.main()
