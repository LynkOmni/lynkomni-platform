"""Where is my vehicle? on a basic phone: the menu (core/channels.py own_*) on the cloud's own answers (services/own_phone.py; section 7B)."""
import os, unittest, uuid

from core import channels as C, map_rules as R

T0, KEY, KIND = 1_794_200_000, bytes(32), R.MAP["places"]["kinds"][0]
D = 111_195                                                         # metres in one degree of latitude (6,371 km x pi / 180)


class OwnPhone(unittest.TestCase):
    def setUp(self):
        from services.location import PositionStore
        from services.platform import Platform
        self.p = Platform(); self.m = str(uuid.uuid4()); self.p.business.create(self.m, "Trans", "shop", "XX", "USD", now=T0)
        self.p.billing.set_plan(self.m, "lynkmotion_land", "max"); self.p.location = PositionStore(self.p, key=KEY, now=lambda: T0); self.o = self.p.own_phone
        self.van, self.bus = (self.p.location.add_unit(self.m, "asset", "vehicle", now=T0)["unit"] for _ in range(2))
        for d, u in (("dev-1", self.van), ("dev-2", self.bus)): self.p.location.add_device(self.m, u, d)
        self.o.name(self.m, "owner", self.van, " Van  7 "); self.o.name(self.m, "owner", self.bus, "Bus 3")
        self.p.map_cloud.put(self.m, KIND, "Depot", (0, 0), now=T0)

    def fix(self, dev, seq, t, metres): self.assertEqual(self.p.location.receive(self.m, dev, [{"seq": seq, "t": t, "lat": round(metres * 1_000_000 / D), "lon": 0, "acc_m": 5}], now=T0)["kept"], 1)

    def ctx(self, role="owner"): return self.o.context(self.m, "u-own", role, {"stolen": "It has been stolen", "sure": "Yes"}, lambda t: {"1357": "ok", "8642": "duress"}.get(t, "wrong"), now=T0)

    def run_(self, *typed, role="owner"):
        ctx, st, out = self.ctx(role), C.own_start(), []
        for t in typed:
            st, ends, act = C.own_step(st, t, ctx)
            if act: out.append(self.o.act(self.m, role, act, now=T0))
        return C.own_page(st, ctx), out

    def test_far_and_moving_then_near_and_standing(self):
        self.fix("dev-1", 1, T0 - 300, 9_000); self.fix("dev-1", 2, T0 - 120, 14_400)                    # 5,400 m in 180 s; 14.4 km is said as 14
        self.fix("dev-2", 1, T0 - 7_200, 400); self.fix("dev-2", 2, T0 - 5_400, 400)
        page, _ = self.run_("1357"); self.assertEqual([v["name"] for k, v in page if k == "ch_s_choice"], ["Bus 3", "Van 7"])
        self.assertEqual(self.run_("1357", "2")[0][:2], [("ow_far", {"name": "Van 7", "n": 14, "place": "Depot"}), ("ow_moving", {"n": 2})])
        self.assertEqual(self.run_("1357", "1")[0][:2], [("ow_near", {"name": "Bus 3", "place": "Depot"}), ("ow_still", {"n": 90})])
        looks = self.p.location.looks(self.m, "owner"); self.assertEqual({(x["viewer"], x["outcome"]) for x in looks}, {("u-own", "seen")}); self.assertEqual(len(looks), 2, "one line for each question")

    def test_nothing_is_said_before_the_pin_and_a_duress_pin_shows_an_empty_list(self):
        self.fix("dev-1", 1, T0 - 60, 0)
        self.assertEqual([k for k, _ in self.run_()[0]], ["ppl_door_pin", "ch_end"]); self.assertEqual([k for k, _ in self.run_("1111")[0]], ["bp_wrong_pin", "ppl_door_pin", "ch_end"])
        page, acts = self.run_("8642", "1"); self.assertEqual([k for k, _ in page], ["ow_none", "ch_end"]); self.assertEqual(acts, [{"duress": True}]); self.assertEqual(self.p.location.looks(self.m, "owner"), [])

    def test_theft_mode_asks_once_more_and_is_written_once_without_a_place_or_a_name(self):
        self.fix("dev-1", 1, T0 - 60, 0)
        self.assertEqual(self.run_("1357", "2", "1")[1], []); _, acts = self.run_("1357", "2", "1", "1"); self.assertEqual(acts, [{"theft": self.van}])
        self.o.act(self.m, "owner", {"theft": self.van}, now=T0); on = [e["payload"] for e in self.p.c.store.of(self.m, "TheftModeOn")]
        self.assertEqual(on, [{"subject_id": self.van, "on": True}]); self.assertIn("ow_on", [k for k, _ in self.run_("1357", "2")[0]])
        self.assertNotIn("Van 7", str([e["payload"] for e in self.p.c.store.of(self.m, "TheftModeOn", "location.unit_added")]))

    def test_only_the_owner_or_a_manager_and_only_their_own_things(self):
        for role in ("driver", "cashier", "assigned_driver"):
            with self.assertRaises(PermissionError): self.ctx(role)
        me = self.p.location.add_unit(self.m, "person", "person", now=T0)["unit"]
        with self.assertRaises(PermissionError): self.o.name(self.m, "owner", me, "Ama")
        with self.assertRaises(ValueError): self.o.name(self.m, "owner", self.van, "x" * 21)
        self.o.name(self.m, "owner", self.van, ""); self.assertEqual([n for _, n in self.o.vehicles(self.m, "owner")], ["Bus 3"])
        self.assertEqual(self.run_("1357", "1")[0][0], ("ow_unknown", {"name": "Bus 3"}))

    def test_every_page_fits_one_screen_of_a_basic_phone_in_every_language(self):
        import glob, json
        w = {"name": "Mmmmmmmmmmmmmmmmm 20", "place": "Depot Nyabugogo", "km": 1234, "min": 59, "moving": True, "theft": False}
        ctx = {"vehicles": [("a", w["name"])], "where": lambda _: w, "left": 2, "pin": lambda t: "ok"}
        for f in sorted(glob.glob(os.path.join("web", "pos", "i18n", "*.json"))):
            t = json.load(open(f, encoding="utf-8"))["texts"]; ctx["names"] = {"stolen": t["ow_stolen"], "sure": t["ow_sure"]}
            for s in ("one", "sure", "on"):
                self.assertLessEqual(len(C.render(C.own_page({"screen": s, "id": "a", "off": 0, "quiet": False}, ctx), t)), C.USSD_MAX, f"{f} {s}")
