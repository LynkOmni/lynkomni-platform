"""Voice messages in words in LynkChat's cloud (CHAT 22 and 24; services/chat_world.py voice, voice_words and voices)."""
import json
import unittest

from services.platform import Platform
from services.services_partners import SandboxSpeech

AT, FR, EN = 29_900_000, "Pouvez-vous venir dimanche ? La pièce coûte 25.", "Can you come on Sunday? The part costs 25."


class Words:
    """A made-up engine that knows two sentences; the second one it gets wrong."""
    plain_tokens, round_trip = True, False
    known = {FR: EN, EN: FR, "Il en faut 15.": "It takes 50."}

    def translate(self, texts, source, target):
        return [self.known.get(t, t) for t in texts]


class ChatVoice(unittest.TestCase):
    def setUp(self):
        self.p = Platform(); self.w = self.p.chat_world; self.w.words = Words(); self.d = SandboxSpeech(); self.w._keep("shop", "c1", "q1", "c1", True, "Hello (sample)", AT)

    def test_the_words_follow_once_and_the_voice_is_always_there(self):
        self.assertEqual(self.w.voice("shop", "c1", "v1", True, "file-1", 24, AT, self.d), {"ok": True, "written": False}); self.assertEqual(self.w.voices("shop", "c1", "en")[0]["state"], "waiting")
        self.assertTrue(self.w.voice_words("shop", "v1", {"words": FR, "lang": "fr", "sure": 9300})); self.assertFalse(self.w.voice_words("shop", "v1", {"words": "Autre", "lang": "fr", "sure": 9900}))
        m = self.w.voices("shop", "c1", "en")[0]; self.assertEqual((m["text"], m["original"], m["voice"], m["state"]), (EN, FR, "file-1", None)); self.assertIsNone(self.w.voices("shop", "c1", "fr")[0]["original"])

    def test_a_wrong_number_and_an_unclear_voice_are_never_passed_off_as_right(self):
        self.d.put("file-1", "Il en faut 15.", "fr", 9000); self.d.put("file-2", FR, "fr", 4000)
        for i in (1, 2): self.assertTrue(self.w.voice("shop", "c1", f"v{i}", True, f"file-{i}", 9, AT + i, self.d)["written"])
        self.assertEqual([(m["state"], m["text"]) for m in self.w.voices("shop", "c1", "en")], [("original", "Il en faut 15."), ("unclear", FR)])

    def test_what_is_not_whole_is_refused_and_nothing_stays_outside_the_vault(self):
        for a in (("c1", "v", True, "f", 0), ("c1", "v", True, "f", 181), ("c1", "v", True, "f", 1.5), ("c1", "v", True, "", 9), ("nobody", "v", True, "f", 9)): self.assertFalse(self.w.voice("shop", *a, AT)["ok"])
        self.w.voice("shop", "c1", "v1", True, "file-1", 9, AT)
        for bad in (None, {}, {"words": " ", "lang": "en", "sure": 9000}, {"words": "x", "lang": "", "sure": 9000}, {"words": "x", "lang": "en", "sure": 10001}, {"words": "x", "lang": "en", "sure": 0.9}, {"words": "x", "lang": "en", "sure": True}): self.assertFalse(self.w.voice_words("shop", "v1", bad))
        self.assertFalse(self.w.voice_words("other", "v1", {"words": "x", "lang": "en", "sure": 9000})); self.assertTrue(self.w.voice_words("shop", "v1", {"words": "Kingfisher, card 4111 1111 1111 1111 (sample)", "lang": "en", "sure": 9000}))
        self.assertNotIn("4111 1111", self.w.voices("shop", "c1", "en")[0]["text"]); db = self.p.c.store.db
        for (t,) in db.execute("select name from sqlite_master where type='table' and name<>'pii_vault'").fetchall(): self.assertNotIn("Kingfisher", json.dumps(db.execute(f'select * from "{t}"').fetchall(), default=str), t)
        self.assertEqual(self.w.forget("shop", "c1")["voices"], ["file-1"]); self.assertEqual(self.w.voices("shop", "c1", "en"), [])


if __name__ == "__main__":
    unittest.main()
