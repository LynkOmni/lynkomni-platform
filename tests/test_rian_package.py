"""LynkRian's models on customers' own devices: only what LynkOmni signed, only the parts that changed, from the shop's own devices first, and the
old model until the new one works."""
import os, random, sys, tempfile, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from identity.offline import DeviceKey  # noqa: E402
from services import rian_package as P  # noqa: E402

KEY = DeviceKey()
GOOD = lambda path: True  # noqa: E731


class RianPackage(unittest.TestCase):
    def setUp(self):
        self.box = tempfile.TemporaryDirectory()
        self.addCleanup(self.box.cleanup)
        r = random.Random(5)
        self.one = bytes(r.randrange(256) for _ in range(1050))               # 11 parts of 100 bytes, the last one 50
        self.two = self.one[:300] + b"x" * 100 + self.one[400:] + b"new end"  # part 4 and the last part differ

    def list(self, data, step, key=KEY, **more):
        path = os.path.join(self.box.name, f"made{step}")
        with open(path, "wb") as f:
            f.write(data)
        a = {"model": "flex", "version": f"1.{step}", "maker": "a/b", "maker_version": "abc", "licence": "apache-2.0", "credit": "A maker", **more}
        return P.make(path, a["model"], a["version"], step, a["maker"], a["maker_version"], a["licence"], a["credit"], key, 100)

    def lynk(self, data, asked=None):
        parts = {P.hashlib.sha256(data[i:i + 100]).hexdigest(): data[i:i + 100] for i in range(0, len(data), 100)}

        def ask(want):
            if asked is not None:
                asked.append(want)
            return parts.get(want)
        return ask

    def shelf(self, name="a"):
        return P.Shelf(os.path.join(self.box.name, name), KEY.public)

    def held(self, s):
        with open(s.file(s.current()), "rb") as f:
            return f.read()

    def test_first_install_then_only_what_changed(self):
        s, m1, m2, asked = self.shelf(), self.list(self.one, 1), self.list(self.two, 2), []
        self.assertEqual({"ok": True, "download": 1050, "disk": 1050}, s.offer(m1))
        self.assertTrue(s.fetch(m1, [self.lynk(self.one)])["ok"])
        self.assertIsNone(s.current())                                        # nothing is in use before its check
        self.assertTrue(s.switch(m1, GOOD)["ok"])
        self.assertEqual({"ok": True, "download": 157, "disk": 1057}, s.offer(m2))      # 100 + 57 bytes of 1,057
        self.assertEqual([2], s.fetch(m2, [self.lynk(self.two, asked)])["from"])
        self.assertEqual(2, len(asked))
        self.assertEqual(self.one, self.held(s))                              # the old one still answers
        self.assertTrue(s.switch(m2, GOOD)["ok"])
        self.assertEqual(self.two, self.held(s))
        self.assertEqual(["current.json", "flex-2.model"], sorted(os.listdir(s.folder)))
        self.assertEqual("not_newer", s.offer(m1)["why"])                     # nobody can put an old one with known faults back

    def test_only_what_lynkomni_signed(self):
        s, m = self.shelf(), self.list(self.one, 1)
        self.assertEqual("signature", s.offer({**m, "version": "9.0"})["why"])
        self.assertEqual("signature", s.offer(self.list(self.one, 1, DeviceKey()))["why"])
        self.assertEqual("licence", s.offer(self.list(self.one, 1, licence="cc-by-nc-4.0"))["why"])
        self.assertEqual("list", s.offer(self.list(self.one, 1, model="../../x"))["why"])
        self.assertEqual("signature", s.offer(None)["why"])

    def test_a_changed_copy_in_the_shop_is_refused(self):
        s, m = self.shelf(), self.list(self.one, 1)
        r = s.fetch(m, [lambda want: b"z" * 100, self.lynk(self.one)])
        self.assertEqual((True, [0, 11], [0]), (r["ok"], r["from"], r["refused"]))
        self.assertTrue(s.switch(m, GOOD)["ok"])
        self.assertEqual(self.one, self.held(s))

    def test_one_download_for_the_whole_shop(self):
        a, b, m, asked = self.shelf("a"), self.shelf("b"), self.list(self.one, 1), []
        a.fetch(m, [self.lynk(self.one)]); a.switch(m, GOOD)
        r = b.fetch(m, [a.give, self.lynk(self.one, asked)])
        self.assertEqual(([11, 0], []), (r["from"], asked))
        self.assertTrue(b.switch(m, GOOD)["ok"])
        self.assertEqual((None, None), (a.give("0" * 64), a.give(None)))

    def test_it_goes_on_after_a_power_cut(self):
        s, m, asked = self.shelf(), self.list(self.one, 1), []
        count = iter(range(99))
        self.assertEqual("stopped", s.fetch(m, [self.lynk(self.one)], lambda: next(count) >= 4)["why"])
        again = self.shelf()
        self.assertEqual(650, again.offer(m)["download"])
        self.assertTrue(again.fetch(m, [self.lynk(self.one, asked)])["ok"])
        self.assertEqual(7, len(asked))
        with open(os.path.join(s.folder, "next.part"), "r+b") as f:            # a part broken on the disk
            f.seek(210); f.write(b"!!!!")
        self.assertEqual("not_complete", again.switch(m, GOOD)["why"])
        self.assertEqual(100, again.offer(m)["download"])
        self.assertTrue(again.fetch(m, [self.lynk(self.one)])["ok"])
        self.assertTrue(again.switch(m, GOOD)["ok"])

    def test_an_update_that_fails_here_leaves_the_old_one(self):
        s, m1, m2, m3 = self.shelf(), self.list(self.one, 1), self.list(self.two, 2), self.list(self.two + b"!", 3)
        s.fetch(m1, [self.lynk(self.one)]); s.switch(m1, GOOD)

        def stops(path):
            raise MemoryError
        for bad, m in ((lambda path: False, m2), (stops, m3)):
            s.fetch(m, [self.lynk(self.two), self.lynk(self.two + b"!")])
            self.assertEqual("failed_here", s.switch(m, bad)["why"])
            self.assertEqual(self.one, self.held(s))
            self.assertEqual("failed_here", s.offer(m)["why"])                # not offered again and again
        self.assertEqual("not_found", s.fetch(self.list(b"q" * 250, 4), [self.lynk(self.one)])["why"])
        s.remove()
        self.assertEqual([], os.listdir(s.folder))


if __name__ == "__main__":
    unittest.main()
