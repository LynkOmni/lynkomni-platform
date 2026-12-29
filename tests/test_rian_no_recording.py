"""Nothing in LynkRian records or listens to a person's voice (owner, 29 December 2026). Reading a text aloud stays."""
import glob, json, os, re, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LISTENS = re.compile(r"getUserMedia|MediaRecorder|AudioContext|SpeechRecognition|microphone|whisper|rn_mic|ui-mic|speech to text", re.I)


class NoRecording(unittest.TestCase):
    def test_no_file_of_lynkrian_listens(self):
        files = [f for p in ("ts/src/rian*.ts", "services/rian_*.py", "core/rian*.py", "catalog/rian*.json", "web/shell/rian.css", "providers/registry.v1.json", "tools/assist/*.py") for f in glob.glob(os.path.join(ROOT, p))]
        self.assertGreater(len(files), 60)
        for f in files:
            with open(f, encoding="utf-8") as g:
                self.assertIsNone(LISTENS.search(g.read()), os.path.relpath(f, ROOT))

    def test_no_word_of_it_is_left_in_any_language(self):
        for f in [os.path.join(ROOT, "web/rian/strings.en.json"), *glob.glob(os.path.join(ROOT, "web/rian/i18n/*.json"))]:
            with open(f, encoding="utf-8") as g:
                self.assertEqual([], re.findall(r'"(rn_mic\w*|rn_vw_\w+|rn_own_deaf|rn_own_ear\w*)"', json.dumps(json.load(g))), f)


if __name__ == "__main__":
    unittest.main()
