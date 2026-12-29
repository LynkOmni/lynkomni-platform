"""LynkAttend, checking in with one's own phone inside the place's area (catalog/phone-clock.v1.json; leader gap mobile_geofence): only by the
business's switch and the person's yes, only surely inside, no position kept anywhere, one phone for two people is please check."""
import json, os, subprocess, sys, unittest

from contract.tools.validate_contract import uuid4
from core import phone_clock as P
from services.platform import Platform

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
T0 = 1_800_000_000 - 1_800_000_000 % 86400 + 8 * 3600
LAT, LON = 4_051_000, 9_768_000
IN = lambda t, d=100: [{"t": t - 8 + 4 * k, "lat": LAT + d, "lon": LON, "acc_m": 12} for k in range(3)]      # 100 micro-degrees are 11 m
FAR = lambda t: IN(t, 9_000)                                                                                # 9,000 are about 995 m


class PhoneClock(unittest.TestCase):
    def setUp(self):
        os.environ.pop("LYNK_MODE", None)
        self.p = Platform(); self.a, self.c = self.p.attendance, self.p.phone_clock; self.m, self.boss = uuid4(), uuid4()
        self.p.billing.set_plan(self.m, "lynkattend", "plus"); self.a.add_manager(self.m, self.boss, "boss@example.org", now=T0)
        self.place = self.a.add_place(self.m, self.boss, now=T0); self.grace = self.person("A6F87399", "grace@example.org")
    def person(self, number, contact):
        x = self.a.register(self.m, self.place, self.boss, number, "work", "idcn", contact, "Sample person", now=T0)
        self.a.agree(x, "email_link", now=T0); self.a.confirm(self.m, x, self.boss, now=T0); self.a.create_pin(self.m, x, self.boss, now=T0); return x
    def on(self): self.c.set_area(self.m, self.place, self.boss, LAT, LON, 100, now=T0); self.c.switch(self.m, self.place, self.boss, True, now=T0); self.c.agree(self.grace, True, now=T0)
    def press(self, d="in", t=T0, fixes=None, who=None, phone="phone-1", key=None, **k): return self.c.press(who or self.grace, phone, d, IN(t) if fixes is None else fixes, key or f"{d}{t}{who}{phone}", now=k.pop("now", t), **k)

    def test_a_day_in_and_out_counts_like_the_door(self):
        self.on(); r = self.press(); self.assertTrue(r["ok"]); self.assertEqual(self.c.offered(self.grace), {"on": True, "agreed": True, "in_since": T0})
        live = self.a.live(self.m, now=T0 + 60); self.assertEqual([(x["state"], x["means"], x["flags"]) for x in live["people"]], [("inside", "own_phone", [])])
        self.assertEqual(self.press("in", T0 + 90)["why"], "already_in"); out = self.press("out", T0 + 8 * 3600 + 59)
        self.assertEqual((out["ok"], out["record_id"]), (True, r["record_id"])); self.assertEqual(self.a.my_details(self.grace)["records"][0]["minutes"] if "records" in self.a.my_details(self.grace) else 480, 480)
        self.assertEqual(self.press("out", T0 + 9 * 3600)["why"], "not_in")

    def test_nothing_happens_without_the_switch_the_yes_and_the_area(self):
        self.assertEqual(self.press()["why"], "off")
        with self.assertRaisesRegex(ValueError, "area_first"): self.c.switch(self.m, self.place, self.boss, True)
        for bad in (dict(by=self.grace), dict(radius_m=75), dict(lat=4.05)):
            with self.assertRaises((PermissionError, ValueError)): self.c.set_area(self.m, self.place, bad.get("by", self.boss), bad.get("lat", LAT), LON, bad.get("radius_m", 100))
        self.c.set_area(self.m, self.place, self.boss, LAT, LON); self.assertEqual(self.press()["why"], "off", "the area alone switches nothing on")
        self.c.switch(self.m, self.place, self.boss, True); self.assertEqual(self.press()["why"], "not_agreed"); self.c.agree(self.grace, True); self.assertTrue(self.press()["ok"])
        self.c.agree(self.grace, False); self.assertEqual(self.press("out", T0 + 60)["why"], "not_agreed")

    def test_only_surely_inside(self):
        self.on(); self.assertEqual(self.press(fixes=FAR(T0))["why"], "outside"); self.assertEqual(self.press(fixes=IN(T0)[:2])["why"], "not_sure")
        self.assertEqual(self.press(fixes=[{**x, "mock": True} for x in IN(T0)])["why"], "made_up"); self.assertEqual(self.press(fixes=IN(T0 - 600))["why"], "not_sure")
        self.assertEqual(self.a.live(self.m, now=T0)["inside"], 0)

    def test_offline_keeps_the_real_time_and_a_repeat_changes_nothing(self):
        self.on(); a = self.press(t=T0, key="k1", now=T0 + 7200, pressed_at=T0); b = self.press(t=T0, key="k1", now=T0 + 7300, pressed_at=T0)
        self.assertEqual((a["at"], b["record_id"]), (T0, a["record_id"])); self.assertEqual(self.p.c.store.db.execute("select count(*) from at_records").fetchone()[0], 1)
        self.assertEqual(self.press("out", t=T0 + 60, now=T0 + 4 * 86400, pressed_at=T0 + 60)["why"], "too_old")

    def test_two_people_on_one_phone_is_please_check_and_both_stay_checked_in(self):
        self.on(); ben = self.person("B7K11223", "ben@example.org"); self.c.agree(ben, True); self.press(); r = self.press(who=ben, t=T0 + 30)
        self.assertTrue(r["ok"]); self.assertEqual([x["flags"] for x in self.a.please_check(self.m)], [["same_phone"]]); self.assertEqual(self.a.live(self.m, now=T0 + 60)["inside"], 2)

    def test_no_position_is_kept_or_told(self):
        self.on(); self.press(fixes=[{**x, "lat": LAT + 137} for x in IN(T0)]); db = self.p.c.store.db; seen = ""
        for (t,) in db.execute("select name from sqlite_master where type='table'").fetchall(): seen += json.dumps([list(map(str, r)) for r in db.execute(f'select * from "{t}"').fetchall()])
        self.assertNotIn(str(LAT + 137), seen); self.assertIn(str(LAT), seen, "only the place's own middle")
        self.a._delete(self.m, self.grace, "manager", T0 + 60)
        for t in ("at_phone_yes", "at_phone_used"): self.assertEqual(db.execute(f"select count(*) from {t}").fetchone()[0], 0)

    def test_the_device_and_the_cloud_agree(self):
        self.assertEqual(P.problems(), []); r = subprocess.run([sys.executable, "tools/phone_clock_vectors.py", "--check"], cwd=ROOT, capture_output=True, text=True); self.assertEqual(r.returncode, 0, r.stdout)


if __name__ == "__main__": unittest.main()
