"""LynkCCTV's door for other apps and AI tools (services/cctv_door.py): only the cameras the owner chose, never the video or a silent call, shut in one tap."""
import json, unittest

from tests.test_api_routes import Base, T


class Door(Base):
    biz = "01a00000-0000-7000-8000-0000000000b1"
    def setUp(self):
        super().setUp(); c = self.p.cctv
        for i in (1, 2, 3): c._on_CameraAdded(self.biz, {"camera_id": f"cam-{i}", "site_id": "s1"}, T)
        for n, (cam, kind) in enumerate((("cam-1", "intrusion"), ("cam-2", "intrusion"), ("cam-1", "duress"), (None, "intrusion"))): c._on_CameraAlarmRaised(self.biz, {"alarm_id": f"al-{n}", "site_id": "s1", "camera_id": cam, "kind": kind, "level": "urgent"}, T)
        for n, cams in enumerate((["cam-1"], ["cam-1", "cam-2"])): self.p.c.store.append(self.biz, "rec", "VideoPiecePacked", {"pack_id": f"pk-{n}", "site_id": "s1", "camera_ids": cams, "start": T - 60, "end": T, "print": "a" * 64})
        self.e = self.p.cctv_door
    def ids(self, what): return [x["id"] for x in self.ok(f"cctv:{what}.read")["records"]]
    def test_a_yes_to_the_app_opens_nothing_until_the_owner_chose_cameras(self):
        self.assertEqual([self.ids(x) for x in ("cameras", "alarms", "clips")], [[], [], []]); self.e.choose(self.biz, self.app, ["cam-1"], "owner")
        self.assertEqual([self.ids(x) for x in ("cameras", "alarms", "clips")], [["cam-1"], ["al-0"], ["pk-0"]], "no silent call, no alarm without a camera, and no piece with a camera it may not read about")
        self.assertEqual(self.ask("cctv:cameras.read", tail="/cam-2")[0], 404)
    def test_only_the_owner_chooses_and_one_tap_shuts_it_for_everybody(self):
        for f in (lambda: self.e.choose(self.biz, self.app, ["cam-1"], "manager"), lambda: self.e.shut(self.biz, "staff")):
            with self.assertRaises(PermissionError): f()
        for f in (lambda: self.e.choose(self.biz, self.app, ["cam-9"], "owner"), lambda: self.e.choose(self.biz, self.app, ["cam-1", "cam-1"], "owner")):
            with self.assertRaises(ValueError): f()
        with self.assertRaises(KeyError): self.e.choose(self.biz, "nobody", ["cam-1"], "owner")
        self.e.choose(self.biz, self.app, ["cam-1", "cam-2"], "owner"); self.assertEqual(self.ids("clips"), ["pk-0", "pk-1"]); self.assertEqual((self.e.shut(self.biz, "manager"), self.e.shut(self.biz, "owner")), (1, 0)); self.assertEqual(self.ids("cameras"), [])
        self.assertEqual([x["payload"]["cameras"] for x in self.p.c.store.of(self.biz, "cctv.door")], [2, 0])
    def test_it_only_reads_and_every_look_is_written_down(self):
        self.assertFalse(any(s.startswith("cctv:") and s.endswith(".write") for s in self.scopes)); self.assertEqual(self.ask("cctv:cameras.read", "POST", body={"id": "x"})[0], 405); n = len(self.p.c.store.of(self.biz, "api.access")); self.ids("alarms"); self.assertEqual(len(self.p.c.store.of(self.biz, "api.access")), n + 1)
        self.assertIsNone(self.d.asker)


if __name__ == "__main__": unittest.main()
