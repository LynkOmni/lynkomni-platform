"""The owner's page and the shop's computer on one machine: only that page, only its key, only the owner; a till is let in from start to end."""
import json, os, re, sys, tempfile, time, unittest, urllib.error, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import rian_speech  # noqa: E402
from identity.offline import DeviceKey  # noqa: E402
import threading, time  # noqa: E402
from services.rian_asks import Asks  # noqa: E402
from services import rian_door as D, rian_ears as E, rian_host as H, rian_package as P, rian_shop as S  # noqa: E402
from tests.test_rian_host import PEOPLE, records  # noqa: E402

KEY, MAIN, APP = DeviceKey(), rian_speech.SPEECH["model"]["id"], "https://app.lynkomni.com"


class RianDoor(unittest.TestCase):
    def setUp(self):
        box = tempfile.TemporaryDirectory(); self.addCleanup(box.cleanup); path = os.path.join(box.name, "made"); self.free = 10 ** 12
        with open(path, "wb") as f:
            f.write(b"speech")
        self.list = P.make(path, MAIN, "1.1", 1, "a/b", "abc", "mit", "A maker", KEY, 100)
        ears = E.Ears(os.path.join(box.name, "ears"), KEY.public, lambda: [self.list], lambda m, p: True, lambda f: self.free)
        self.shop = S.ShopComputer(os.path.join(box.name, "shop"), KEY.public, "shop-1", "pro", PEOPLE, records, lambda: 1000, lambda: 0, lambda: {"memory_gb": 32, "free_disk_gb": 100}, ears=ears)
        self.door = D.Door(self.shop, "127.0.0.1", APP, lambda: [lambda want: b"speech"]); self.addCleanup(self.door.close); self.addCleanup(self.shop.stop)

    def call(self, do, person="eve", auth=None, origin=APP, host=None, **args):
        h = {"Authorization": "Bearer " + (auth or self.door.key), "Content-Type": "application/json", "Origin": origin, **({"Host": host} if host else {})}
        with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(urllib.request.Request(f"http://127.0.0.1:{self.door.port}/own", json.dumps({"person": person, "do": do, "args": args}).encode(), h), timeout=10) as r:
            return json.load(r)

    def test_another_page_another_name_or_a_wrong_key_gets_nothing(self):
        for bad in ({"auth": "x"}, {"origin": "https://evil.example"}, {"host": f"evil.example:{self.door.port}"}):
            with self.assertRaises(urllib.error.HTTPError) as e:
                self.call("state", **bad)
            self.assertEqual(404, e.exception.code); e.exception.close()
        self.assertEqual({"ok": False, "why": "role"}, self.call("state", person="ama")); self.assertEqual("role", self.call("turn", person="nobody", on=True)["why"]); self.assertEqual("unknown", self.call("rm")["why"]); self.assertEqual("unknown", self.call("turn")["why"])

    def test_the_app_gives_the_records_for_a_phones_question_through_the_door(self):
        self.assertEqual("unknown", self.call("asked")["why"]); self.door.asks = asks = Asks(5); got = []; self.assertEqual("role", self.call("asked", person="ama")["why"])
        page = threading.Thread(target=lambda: (lambda q: self.call("tell", id=q["id"], rows=[{"name": q["role"], "text": q["question"]}]))(self.call("asked")["ask"])); page.start()
        while asks.app_at is None: time.sleep(0.01)
        got = asks.read("cashier", "Huye", "ama", "How much rice?"); page.join(5); self.assertEqual([{"name": "cashier", "text": "How much rice?"}], got)

    def test_a_weak_computer_is_offered_only_the_small_parts_that_fit(self):
        self.shop.facts = lambda: {"memory_gb": 3, "free_disk_gb": 100}; s = self.call("state")["state"]; self.assertEqual((True, []), (s["weak"], s["speech"]))
        self.shop.host.ears.lists = lambda l=self.list: [l, P.make(l_path, E.FINDER, "1.1", 1, "a/b", "abc", "mit", "A maker", KEY, 100)]
        with tempfile.NamedTemporaryFile(delete=False) as f: f.write(b"finder"); l_path = f.name
        self.addCleanup(os.unlink, l_path); self.assertEqual([E.FINDER], [r["model"] for r in self.call("state")["state"]["speech"]])
        self.shop.facts = lambda: {"memory_gb": 1, "free_disk_gb": 100}; self.assertEqual([], self.call("state")["state"]["speech"])

    def test_the_owner_lets_a_till_in_and_shuts_it_out(self):
        self.assertFalse(self.call("state")["state"]["on"]); self.assertEqual("off", self.call("device", name="Till", people=["ama"])["why"]); self.assertTrue(self.call("turn", on=True)["state"]["on"])
        inv, address, port = H.read_ticket(self.call("device", name="Till", people=["ama"])["ticket"]); d = H.Device(inv, H.over_wifi(address, port)); self.assertTrue(d.join(inv["code"])["ok"]); s = self.call("state")["state"]
        self.assertEqual([("Till", ["ama"])], [(x["name"], x["people"]) for x in s["devices"]]); self.assertEqual([], self.call("remove", key=s["devices"][0]["key"])["state"]["devices"])
        with self.assertRaises((urllib.error.HTTPError, StopIteration, ConnectionError)) as e:
            d.call("ama", "ready")
        if isinstance(e.exception, urllib.error.HTTPError):
            e.exception.close()
        self.assertEqual(["19:00", "07:00"], self.call("hours", hours=["19:00", "07:00"])["state"]["hours"]); self.assertEqual("unknown", self.call("hours", hours=["25:00", "07:00"])["why"]); self.assertIsNone(self.call("hours", hours=None)["state"]["hours"])

    def test_speech_is_downloaded_behind_the_page_and_taken_away(self):
        self.free = 5; self.assertEqual("no_room", self.call("ear", model=MAIN, what="get")["why"]); self.free = 10 ** 12; self.assertTrue(self.call("ear", model=MAIN, what="get")["ok"])
        for _ in range(100):
            if self.call("state")["state"]["speech"][0]["state"] == "ready":
                break
            time.sleep(0.05)
        self.assertEqual("ready", self.call("state")["state"]["speech"][0]["state"]); self.assertEqual("none", self.call("ear", model=MAIN, what="remove")["state"]["speech"][0]["state"])

    def test_the_page_knows_every_word_the_program_says(self):
        with open(os.path.join(ROOT, "ts", "src", "rianownview.ts"), encoding="utf-8") as f:
            ts = f.read()
        state = self.call("state")["state"]; own = ts[ts.index("export interface RnOwnState"):ts.index("export interface RnOwnEar")]; ear = ts[ts.index("export interface RnOwnEar"):ts.index("export type RnOwnTicket")]
        for part, said in ((own, state), (ear, state["speech"][0])):
            for k in said:
                self.assertTrue(re.search(rf"\b{k}\??:", part), k)


if __name__ == "__main__":
    unittest.main()
