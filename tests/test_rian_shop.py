"""The shop's own computer as one piece, over its real Wi-Fi link: it comes back as it was, a hard question runs when it may, and a crash is repaired."""
import json, os, stat, sys, tempfile, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from identity.offline import DeviceKey  # noqa: E402
from services import rian_host as H, rian_package as P, rian_shop as S  # noqa: E402
from services.rian_program import Program  # noqa: E402
from tests.test_rian_host import PEOPLE, records  # noqa: E402
from tests.test_rian_program import FAKE  # noqa: E402

KEY, STRONG = DeviceKey(), {"memory_gb": 32, "free_disk_gb": 100}
ALL = {"asks": [{"ask": "profit", "kind": "number"}], "facts": [{"name": "sales", "value": "4,850,000", "passage": 1}, {"name": "cost", "value": "3,152,500", "passage": 1}], "sum": "F1 - F2"}
SAYS = FAKE.replace('self.rfile.read(int(self.headers["Content-Length"]))', 'body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))').replace(
    "        if fine:", "        if fine and not body.get('stream'): self.wfile.write(json.dumps({'choices': [{'message': {'content': %r}}]}).encode()); return\n        if fine:" % json.dumps(ALL))
DOCS = [{"name": "Report", "text": "Sales came to 4,850,000 RWF.\nThe goods sold had cost 3,152,500 RWF."}]


class RianShop(unittest.TestCase):
    def setUp(self):
        box = tempfile.TemporaryDirectory(); self.addCleanup(box.cleanup); self.box, self.now, self.minute, self.facts = box.name, 1000, 23 * 60, STRONG
        self.exe = os.path.join(self.box, "server")
        with open(self.exe, "w") as f:
            f.write(SAYS)
        os.chmod(self.exe, stat.S_IRWXU)
        self.c = self.computer()

    def computer(self):
        c = S.ShopComputer(os.path.join(self.box, "shop"), KEY.public, "shop-1", "pro", PEOPLE, records, lambda: self.now, lambda: self.minute, lambda: self.facts, make=lambda f, **k: Program(f, self.exe, **k))
        self.addCleanup(c.stop); return c

    def bring(self, model, step=1):
        path = os.path.join(self.box, "made")
        with open(path, "wb") as f:
            f.write(f"{model} {step}".encode())
        m = P.make(path, model, f"1.{step}", step, "a/b", "abc", "mit", "A maker", KEY, 100); s = self.c.shelves[model]
        with open(path, "rb") as f:
            data = f.read()
        self.assertTrue(s.fetch(m, [lambda want: data])["ok"]); self.assertTrue(s.switch(m, lambda p: True)["ok"])

    def till(self, c):
        send = H.over_wifi("127.0.0.1", c.wifi.server_port); inv = c.host.invite("owner", "Till", ["ama"]); d = H.Device(inv, send); self.assertTrue(d.join(inv["code"])["ok"]); return d

    def test_after_a_power_cut_the_till_is_still_let_in_and_the_question_goes_on(self):
        self.assertEqual({"all": "off"}, self.c.start("127.0.0.1")); self.assertEqual("role", self.c.switch("manager", True)["why"]); self.assertTrue(self.c.switch("owner", True)["ok"])
        self.bring("volt"); self.assertEqual({}, self.c.start("127.0.0.1")); port = self.c.wifi.server_port; d = self.till(self.c)
        self.assertEqual(["volt"], d.call("ama", "ready")["models"]); self.assertEqual(["Hello"], list(d.chat("ama", "volt", "hi").ask({"system": "", "messages": [{"role": "user", "content": "hi"}]})))
        i = d.call("ama", "crux_add", question="What is the gross profit?", docs=DOCS)["id"]; self.assertEqual(0, self.c.tick())                             # the second model is not here yet
        self.c.stop(); self.c = c = self.computer(); self.assertTrue(c.host.on); self.assertEqual({}, c.start("127.0.0.1", port))                            # the power came back
        self.assertEqual(["volt"], d.call("ama", "ready")["models"])                                                                                        # the very same till, never let in again
        self.bring("crux_careful"); c.line.set_hours("owner", "19:00", "07:00"); self.minute = 12 * 60; self.assertEqual(0, c.tick()); self.minute = 23 * 60; self.assertEqual(1, c.tick())
        self.assertFalse(c.programs["crux_careful"].running()); self.assertEqual(["volt", "crux"], d.call("ama", "ready")["models"]); mine = d.call("ama", "crux_mine")["mine"]; self.assertEqual((i, "done"), (mine[0]["id"], mine[0]["state"])); self.assertIn("1697500", json.dumps(mine[0]))

    def test_a_crash_is_repaired_a_new_version_takes_over_and_a_weak_computer_says_so(self):
        self.c.switch("owner", True); self.bring("volt"); self.c.start(); p = self.c.programs["volt"]; p.process.kill(); p.process.wait(); self.c.tick(); self.assertTrue(p.running()); self.assertEqual(["volt"], list(self.c.host.models))
        self.bring("volt", 2); self.c.start(); self.assertFalse(p.running()); self.assertIn("volt-2", self.c.programs["volt"].model)
        self.c.switch("owner", False); self.assertFalse(self.c.programs["volt"].running()); self.assertEqual(0, self.c.tick())
        self.facts = {"memory_gb": 4, "free_disk_gb": 100}; self.c = self.computer(); self.c.switch("owner", True); self.assertEqual({"volt": "weak"}, self.c.start()); self.assertEqual({}, self.c.host.models)

    def test_volt_sees_pictures_once_its_eye_is_here(self):
        self.c.switch("owner", True); self.bring("volt"); self.c.start(); self.assertFalse(self.c.host.models["volt"].sees); eye = [os.path.join(self.box, "eye")]
        open(eye[0], "wb").close(); self.c.see = lambda: (eye[0], 1) if eye else None; self.c.tick(); self.assertTrue(self.c.host.models["volt"].sees); p = self.c.programs["volt"]; self.assertEqual(eye[0], p.eye)
        with open(p.model + ".said") as f:
            self.assertIn("--mmproj", f.read().splitlines()[-1])
        self.c.tick(); self.assertIs(p, self.c.programs["volt"]); eye.clear(); self.c.tick(); self.assertFalse(self.c.host.models["volt"].sees); self.assertFalse(p.running())      # taken away: it goes on without

    def test_the_keys_are_for_this_program_only(self):
        self.assertEqual(0o600, stat.S_IMODE(os.stat(os.path.join(self.box, "shop", "keys")).st_mode))


if __name__ == "__main__":
    unittest.main()
