"""No voice recording anywhere in LynkOmni (owner, 29 December 2026): no voice message, voice note, voicemail, microphone button in
a chat or recorded call. Speaking to a device that turns the words into text, and a device reading a text aloud, record nobody.

Files that other build sessions still have to clear are named in WAITING with who clears them. The list only ever gets shorter: a
file that is not on it can never record a voice."""
import glob
import json
import os
import re
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WORDS = re.compile(r"voice[ _-]?(?:note|message|mail|recording)s?\b|MediaRecorder|\brecord_(?:start|stop|cancel)\b|recording a voice|:record`", re.I)
MIC = re.compile(r"openMicrophone\(|MediaRecorder|getUserMedia")
WAITING = {
    "CHAT": ("catalog/chat-world.v1.json", "services/billing.py", "services/chat_world.py", "services/services_partners.py", "ts/src/chatown.ts", "ts/src/chatspeech.ts",
             "ts/src/chatteam.ts", "ts/src/chattrust.ts", "ts/src/cwcall.ts", "ts/src/chatworld.generated.ts", "web/office/strings.en.json", "catalog/leaders.v1.json", "web/plans/strings.en.json"),
    "LynkRian": ("ts/src/rianspeech.ts",),
    "NOTICE": ("ts/src/soundview.ts", "catalog/sounds.v1.json"),
    "LynkCCTV": ("ts/src/camdesk.ts",),
    "M": ("catalog/build-tables.v1.json",),
}
#: A name of a text that a phone reads aloud to somebody answering a survey by phone; nobody is recorded.
FINE = ("ppl_sv_voice_note",)


def files():
    for pattern in ("ts/src/*.ts", "core/*.py", "services/*.py", "merchant/*.py", "catalog/*.json", "web/*/strings.en.json", "web/emulators/*/strings.en.json", "web/emulators/*/app.ts"):
        yield from glob.glob(os.path.join(ROOT, pattern))


def found():
    out = {}
    for path in files():
        with open(path, encoding="utf-8") as f:
            text = f.read()
        for name in FINE:
            text = text.replace(name, "")
        hit = WORDS.search(text)
        if hit:
            out[os.path.relpath(path, ROOT).replace(os.sep, "/")] = hit.group(0)
    return out


class NoVoice(unittest.TestCase):
    def test_nothing_new_records_a_voice(self):
        waiting = {f for files_ in WAITING.values() for f in files_}
        self.assertEqual({}, {k: v for k, v in found().items() if k not in waiting})

    def test_no_new_place_opens_the_microphone(self):
        """permissions.ts holds the one way to ask; the account page and the devices only hand it to the sound choice of NOTICE."""
        waiting = {f for files_ in WAITING.values() for f in files_} | {"ts/src/permissions.ts", "ts/src/emkit.ts", "web/emulators/account-site/app.ts"}
        opened = set()
        for path in files():
            if path.endswith(".ts"):
                with open(path, encoding="utf-8") as f:
                    if MIC.search(f.read()):
                        opened.add(os.path.relpath(path, ROOT).replace(os.sep, "/"))
        self.assertEqual(set(), opened - waiting)

    def test_the_shared_chat_has_no_microphone(self):
        with open(os.path.join(ROOT, "ts", "src", "chatview.ts"), encoding="utf-8") as f:
            self.assertNotIn("ui-mic", f.read())
        with open(os.path.join(ROOT, "catalog", "chat.v1.json"), encoding="utf-8") as f:
            chat = json.load(f)
        self.assertNotIn("voice", chat["bodies"])
        self.assertNotIn("ch_sign_recording", json.dumps(chat))

    def test_support_and_attachments_offer_none(self):
        with open(os.path.join(ROOT, "catalog", "support.v1.json"), encoding="utf-8") as f:
            self.assertNotIn("voice", json.load(f)["routing"]["needs"]["list"])
        with open(os.path.join(ROOT, "catalog", "attachments.v1.json"), encoding="utf-8") as f:
            a = json.load(f)
        self.assertNotIn("voice", a["bar"]["left"])
        self.assertNotIn('"id": "voice"', json.dumps(a))


if __name__ == "__main__":
    unittest.main()
