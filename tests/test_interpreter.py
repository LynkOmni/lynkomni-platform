"""The counter interpreter (catalog/interpreter.v1.json; CONNECT UPDATE 71.6 and 71.9): the register, the sentences in every language and the
cloud's typed words, which are checked and never kept."""
import glob
import json
import os
import subprocess
import sys
import types
import unittest

from services import interpreter, translation

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Interpreter(unittest.TestCase):
    def test_the_register_is_whole_and_its_file_is_current(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "interpreter_register.py"), "--check"], capture_output=True, text=True)
        self.assertEqual((r.returncode, r.stdout), (0, ""))

    def test_every_sentence_is_in_every_language_and_no_two_read_the_same(self):
        keys = [f"ip_{part[0]}_{p['id']}" for part in ("staff", "customer") for p in interpreter.RULES[part]]
        for path in glob.glob(os.path.join(ROOT, "web", "shell", "i18n", "*.json")):
            with open(path, encoding="utf-8") as fh:
                texts = json.load(fh)["texts"]
            said = [texts[k] for k in keys]
            self.assertEqual(len(set(said)), len(said), os.path.basename(path))
            self.assertIn("{amount}", texts["ip_s_total"])

    def test_typed_words_are_checked_hidden_where_private_and_never_kept(self):
        heard = []

        class Engine(translation.Translator):
            def translate(self, texts, source, target):
                heard.extend(texts)
                return texts
        p = types.SimpleNamespace(translator=None)
        i = interpreter.CounterInterpreter(p)
        self.assertIsNone(i.say("Hello", "en", "fr"), "no engine, no guess")
        p.translator = Engine()
        for bad in (("", "en", "fr"), ("x" * 201, "en", "fr"), ("Hi", "en", "en"), ("Hi", "en", "zz")):
            self.assertIsNone(i.say(*bad))
        self.assertEqual(heard, [])
        i.say("My card is 4111 1111 1111 1111", "en", "fr")
        self.assertNotIn("4111 1111 1111 1111", " ".join(heard))
        self.assertEqual(set(vars(i)), {"p", "asked"}, "nothing is kept beside the count")


if __name__ == "__main__":
    unittest.main()
