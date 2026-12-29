"""No voice recording anywhere in LynkOmni (owner, 29 December 2026): no voice message, voice note, voicemail, microphone button that records or call
recording, on any plan or device. A device that reads a text aloud, a live call and a search by voice record nobody. LEFT names what was built before
the rule, with the session that takes it out: it may only get shorter, and a new place fails at once."""
import json, os, re, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SAYS = re.compile(r"\bvoice[- ]?(?:message|note|mail)s?\b|\brecord(?:s|ing)? (?:a|your|the|my) (?:voice|calls?)\b|\bcall recordings?\b", re.I)
TAKES = re.compile(r"\bMediaRecorder\b")
NEVER = re.compile(r"\b(?:no|never|not|without)\b[^.]{0,60}(?:voice|record)", re.I)
LEFT = {
    "CHAT": {"web/chat:ch_sign_recording", "web/chat:ch_record", "web/office:cw_k_voice", "web/office:cw_tidy_rule", "web/office:cw_cl_vm",
             "web/emulators/account-site:pc_card_voice_note", "web/emulators/merchant-phone:card_voice_note", "web/emulators/merchant-phone:ta_voice_note"},
    "SUPPORT": {"web/emulators/support-page:sup_x_voice", "web/emulators/support-page:sup_nd_voice", "web/emulators/support-desk:sud_x_voice", "web/emulators/support-desk:sup_nd_voice"},
    "LynkRian": {"ts/src/rianspeech.ts"},
    "NOTICE": {"ts/src/soundview.ts"},
}


def found():
    out = set()
    for d, dirs, names in os.walk(os.path.join(ROOT, "web")):
        dirs[:] = [x for x in dirs if x not in ("dist", "i18n", "node_modules")]
        if "strings.en.json" in names:
            with open(os.path.join(d, "strings.en.json"), encoding="utf-8") as f: words = json.load(f)
            out |= {f"{os.path.relpath(d, ROOT)}:{k}" for k, v in words.items() if isinstance(v, str) and SAYS.search(v) and not NEVER.search(v)}
    for folder in ("ts/src", "web/emulators"):
        for d, dirs, names in os.walk(os.path.join(ROOT, folder)):
            dirs[:] = [x for x in dirs if x != "dist"]
            for n in names:
                if n.endswith(".ts"):
                    with open(os.path.join(d, n), encoding="utf-8") as f:
                        if TAKES.search(f.read()): out.add(os.path.relpath(os.path.join(d, n), ROOT))
    return out


class NoVoiceRecording(unittest.TestCase):
    def test_nothing_new_records_a_voice(self):
        self.assertEqual(sorted(found() - set().union(*LEFT.values())), [], "voice recording is not allowed anywhere in LynkOmni (owner, 29 December 2026)")
    def test_what_is_gone_leaves_the_list(self):
        self.assertEqual(sorted(set().union(*LEFT.values()) - found()), [], "taken out: remove it from LEFT, so it can never come back")
    def test_the_microphone_is_not_asked_for_to_record(self):
        with open(os.path.join(ROOT, "catalog", "permissions.v1.json"), encoding="utf-8") as f: self.assertNotIn("voice_message", f.read())


if __name__ == "__main__":
    unittest.main()
