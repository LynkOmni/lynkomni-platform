"""The owner chooses the speech models of the shop's own computer: signed, only with an open language, stopped and gone on with, and one tap away."""
import io, os, sys, tarfile, tempfile, unittest
from unittest import mock

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import rian_speech  # noqa: E402
from identity.offline import DeviceKey  # noqa: E402
from services import rian_ears as E, rian_package as P  # noqa: E402

KEY, MAIN = DeviceKey(), rian_speech.SPEECH["model"]["id"]


class RianEars(unittest.TestCase):
    def setUp(self):
        box = tempfile.TemporaryDirectory(); self.addCleanup(box.cleanup); self.box = box.name
        self.parts, self.lists, self.tried, self.fine, self.free = {}, [], [], True, 10 ** 12

    def add(self, data, model=MAIN, step=1, key=KEY):
        path = os.path.join(self.box, "made")
        with open(path, "wb") as f:
            f.write(data)
        self.lists.append(P.make(path, model, f"1.{step}", step, "a/b", "abc", "mit", "A maker", key, 100))
        self.parts.update({P.hashlib.sha256(data[i:i + 100]).hexdigest(): data[i:i + 100] for i in range(0, len(data), 100)})

    def ears(self):
        return E.Ears(os.path.join(self.box, "ears"), KEY.public, lambda: self.lists, lambda m, p: self.tried.append((m, p)) or self.fine, lambda f: self.free)

    def archive(self, names):
        out = io.BytesIO()
        with tarfile.open(fileobj=out, mode="w") as t:
            for n in names:
                i = tarfile.TarInfo(n); i.size = 4; t.addfile(i, io.BytesIO(b"data"))
        return out.getvalue()

    def test_offered_downloaded_heard_with_and_removed(self):
        self.add(b"a" * 1050); e = self.ears()
        self.assertEqual([{"model": MAIN, "languages": rian_speech.SPEECH["open"], "size": 1050, "left": 1050, "state": "none", "busy": False}], e.rows()); self.assertEqual({}, e.files())
        self.assertEqual("role", e.fetch("manager", MAIN, [self.parts.get])["why"]); self.assertEqual("unknown", e.fetch("owner", "buzz-ha", [self.parts.get])["why"])
        self.assertTrue(e.fetch("owner", MAIN, [self.parts.get])["ok"]); self.assertEqual("ready", self.ears().rows()[0]["state"])
        with open(self.ears().files()[MAIN], "rb") as f:
            self.assertEqual(b"a" * 1050, f.read())
        self.assertEqual("role", e.remove("cashier", MAIN)["why"]); self.assertTrue(e.remove("owner", MAIN)["ok"]); self.assertEqual(({}, "none"), (e.files(), e.rows()[0]["state"])); self.assertEqual("unknown", e.remove("owner", "../ears")["why"])

    def test_the_second_reader_of_bills_travels_the_same_way(self):
        self.add(self.archive(["model.gguf", "mmproj.gguf"]), E.EYE); e = self.ears(); self.assertEqual([(E.EYE, [])], [(r["model"], r["languages"]) for r in e.rows()]); self.assertIsNone(e.eye())
        self.assertTrue(e.fetch("owner", E.EYE, [self.parts.get])["ok"]); path, step = e.eye(); self.assertTrue(os.path.isfile(path)); self.assertEqual({}, e.files())                        # it hears nothing
        self.assertEqual({"model.gguf", "mmproj.gguf"}, set(os.listdir(os.path.join(self.box, "ears", E.EYE, f"open-{step}")))); self.assertTrue(e.remove("owner", E.EYE)["ok"]); self.assertIsNone(e.eye())

    def test_the_finder_by_meaning_travels_the_same_way_and_needs_no_double_room(self):
        self.add(b"g" * 900, E.FINDER); e = self.ears(); self.free = P.PACKAGE["room_left"] + 900; self.assertEqual([(E.FINDER, [])], [(r["model"], r["languages"]) for r in e.rows()]); self.assertIsNone(e.finder())
        self.assertTrue(e.fetch("owner", E.FINDER, [self.parts.get])["ok"]); path, step = e.finder(); self.assertEqual((900, 1), (os.path.getsize(path), step)); self.assertEqual(({}, None), (e.files(), e.eye()))
        self.assertTrue(e.remove("owner", E.FINDER)["ok"]); self.assertIsNone(e.finder())

    def test_no_room_a_stop_and_going_on(self):
        self.add(bytes(range(256)) * 4); e = self.ears(); self.free = P.PACKAGE["room_left"] + 1000
        self.assertEqual("no_room", e.fetch("owner", MAIN, [self.parts.get])["why"]); self.free += 100

        def slow(want, n=[0]):  # noqa: B006
            n[0] += 1
            if n[0] == 4:
                e.stop("owner"); self.assertEqual("busy", e.fetch("owner", MAIN, [])["why"]); self.assertEqual("busy", e.remove("owner", MAIN)["why"])
            return self.parts[want]
        self.assertEqual("stopped", e.fetch("owner", MAIN, [slow])["why"]); r = self.ears().rows()[0]; self.assertEqual(("coming", 624, False), (r["state"], r["left"], r["busy"]))
        self.assertTrue(self.ears().fetch("owner", MAIN, [self.parts.get])["ok"])

    def test_what_lynkomni_did_not_sign_or_does_not_work_here_is_not_used(self):
        self.add(b"b" * 300, key=DeviceKey()); self.assertEqual([], self.ears().rows()); self.lists.clear()
        self.add(b"a" * 300); e = self.ears(); e.fetch("owner", MAIN, [self.parts.get]); old = e.files()[MAIN]; self.add(b"c" * 300, step=2); self.assertEqual("newer", e.rows()[0]["state"]); self.fine = False
        self.assertEqual("failed_here", e.fetch("owner", MAIN, [self.parts.get])["why"]); self.assertEqual(old, e.files()[MAIN])

    def test_a_model_with_its_own_word_list_is_a_folder_of_named_files_only(self):
        def also(lang):
            return ("buzz-ta", "ta") if lang == "ta" else rian_speech.reader(lang)
        with mock.patch.dict(rian_speech.SPEECH, {"open": [*rian_speech.SPEECH["open"], "ta"]}), mock.patch.object(E, "reader", also):
            self.add(self.archive(["model.bin", "../../evil"]), "buzz-ta"); e = self.ears(); self.assertEqual("failed_here", e.fetch("owner", "buzz-ta", [self.parts.get])["why"]); self.assertEqual([], self.tried); self.assertEqual({}, e.files())
            self.add(self.archive(["model.bin", "config.json"]), "buzz-ta", 2); self.assertTrue(e.fetch("owner", "buzz-ta", [self.parts.get])["ok"]); at = e.files()["buzz-ta"]
            self.assertEqual(["config.json", "model.bin"], sorted(os.listdir(at))); self.assertEqual([("buzz-ta", at)], self.tried); self.assertEqual([["ta"]], [r["languages"] for r in e.rows()])
            self.add(self.archive(["model.bin"]), "buzz-ta", 3); self.assertTrue(e.fetch("owner", "buzz-ta", [self.parts.get])["ok"]); self.assertFalse(os.path.exists(at)); self.assertEqual(["model.bin"], os.listdir(e.files()["buzz-ta"]))


if __name__ == "__main__":
    unittest.main()
