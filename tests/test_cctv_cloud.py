"""LynkCCTV in the cloud: one person is called at a time, a silent alarm is told only where the owner said, waiting decides nothing, and no
event names anybody (services/cctv_cloud.py, catalog/cctv.v1.json cloud_side; CCTV UPDATE 89, section 9)."""
import hashlib, json, os, time, unittest, uuid

os.environ.setdefault("LYNK_MODE", "sandbox")
from contract.tools.validate_contract import uuid7
from services.camera_cloud import SandboxVideoStore
from services.cctv_cloud import RULES, WAITS

T0, H, D = 1_794_200_000, 3600, 86400
def iso(t): return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(t))
def u(): return str(uuid.uuid4())


class Cctv(unittest.TestCase):
    def setUp(self):
        from services.platform import Platform
        self.p = Platform(); self.m = u(); self.p.business.create(self.m, "Corner shop", "shop", "XX", "USD", now=T0)
        self.p.billing.set_plan(self.m, "lynkcctv", "max"); self.c = self.p.cctv; self.site = "site-1"
        self.c.site(self.m, self.site, ["u-ama", "u-kofi"], silent=["u-owner"])

    def ev(self, type_, t=T0, **p): self.p.cloud.device_event(self.m, {"event_id": uuid7(), "type": type_, "payload": p}, now=t)
    def of(self, *t): return [e["payload"] for e in self.p.c.store.of(self.m, *t)]
    def tick(self, kind, t): self.p.flow.tick(kind, [self.m], now=t)
    def lines(self, who=None, kind=None): return [l for l in self.p.notifier.lines.values() if who in (None, l["person"]) and kind in (None, l["kind"])]
    def alerts(self, kind): return [a["detail"] for a in self.of("AlertSent") if a["kind"] == kind]
    def alarm(self, aid="a-1", kind="intrusion", level="check", camera="cam-1", t=T0):
        self.ev("CameraAlarmRaised", t, alarm_id=aid, site_id=self.site, camera_id=camera, kind=kind, level=level)
    def called(self): return [l["person"] for l in self.lines() if l["kind"].startswith("cctv_alarm_")]

    # ---- alarms
    def test_an_alarm_goes_from_person_to_person_until_somebody_goes(self):
        """A check waits 180 seconds: Ama at 0, Kofi at 180, Ama again at 360; Kofi is going at 400 and nobody more is called."""
        self.assertEqual(WAITS["check"], 180); self.alarm(); self.assertEqual(self.called(), ["u-ama"])
        self.tick("minutely", T0 + 120); self.assertEqual(self.called(), ["u-ama"])
        self.tick("minutely", T0 + 180); self.tick("minutely", T0 + 240); self.assertEqual(self.called(), ["u-ama", "u-kofi"])
        self.tick("minutely", T0 + 360); self.assertEqual(self.called(), ["u-ama", "u-kofi", "u-ama"]); self.assertEqual(self.lines("u-ama")[-1]["facts"]["time_called"], 2)
        self.ev("CameraAlarmStepped", T0 + 400, alarm_id="a-1", step="going"); self.tick("minutely", T0 + 5000); self.assertEqual(len(self.called()), 3)

    def test_passing_it_on_brings_the_next_one_at_once_and_closed_stays_closed(self):
        self.alarm(level="urgent", kind="panic", camera=None); self.ev("CameraAlarmStepped", T0 + 5, alarm_id="a-1", step="passed"); self.tick("minutely", T0 + 6)
        self.assertEqual(self.called(), ["u-ama", "u-kofi"]); self.assertEqual({l["kind"] for l in self.lines()}, {"cctv_alarm_urgent"})
        self.ev("CameraAlarmClosed", T0 + 20, alarm_id="a-1", outcome="false"); self.ev("CameraAlarmStepped", T0 + 30, alarm_id="a-1", step="passed"); self.tick("minutely", T0 + 900)
        self.assertEqual(len(self.called()), 2)

    def test_nobody_answered_is_said_once_and_the_alarm_stays_open(self):
        self.alarm()
        for k in range(1, 12): self.tick("minutely", T0 + k * 180)
        self.assertEqual(self.called(), ["u-ama", "u-kofi"] * RULES["rounds"]); self.assertEqual(self.alerts("cctv_nobody_answered"), [{"what": "intrusion", "called": 4}])
        self.assertEqual(self.c.alarms[f"{self.m}|a-1"]["state"], "called"); self.assertEqual(self.of("CameraAlarmClosed"), [])

    def test_a_silent_alarm_reaches_only_who_the_owner_named_and_leaves_no_sign(self):
        self.alarm(kind="duress", level="urgent", camera=None); self.assertEqual([(l["person"], l["kind"], l["lock_screen"]) for l in self.lines()], [("u-owner", "cctv_alarm_silent", "neutral")])
        for k in range(1, 9): self.tick("minutely", T0 + k * 60)
        self.assertEqual(self.called(), ["u-owner", "u-owner"]); self.ev("CameraAlarmClosed", T0 + 900, alarm_id="a-1", outcome="real"); self.tick("daily", T0 + D)
        self.assertEqual([a for a in self.of("AlertSent")], []); self.assertFalse([h for h in self.p.flow.history(self.m) if "cctv" in json.dumps(h, default=str)])
        self.assertFalse(self.c.site(self.m, "site-2", ["u-ama"]))                                            # the owner is told: nobody would hear a silent alarm there

    def test_open_alarms_are_in_lynkchecks_one_list_but_never_a_silent_one(self):
        self.alarm("a-1"); self.alarm("a-2", kind="duress", level="urgent"); mine = lambda: [r["record"] for r in self.p.checks.please_check(self.m)]
        self.assertEqual(mine(), ["a-1"]); self.ev("CameraAlarmClosed", T0 + 60, alarm_id="a-1", outcome="false"); self.assertEqual(mine(), [])

    def test_a_site_with_nobody_to_call_says_so(self):
        self.ev("CameraAlarmRaised", alarm_id="a-9", site_id="site-9", camera_id=None, kind="panic", level="urgent"); self.assertEqual(self.alerts("cctv_nobody_to_call"), [{"what": "panic"}])

    def test_a_company_is_called_first_for_its_cameras_only_and_only_until_its_day(self):
        self.c.monitoring_on(self.m, self.site, "comp-1", ["cam-1"], ["o-desk"], until=T0 + D, now=T0)
        self.alarm("a-1", camera="cam-1"); self.alarm("a-2", camera="cam-2"); self.assertEqual(self.called(), ["o-desk", "u-ama"])
        self.tick("minutely", T0 + D); self.assertEqual([e["state"] for e in self.of("MonitoringShareChanged")], ["on", "off"])
        n = len(self.lines("o-desk")); self.alarm("a-3", camera="cam-1", t=T0 + D + 1); self.tick("minutely", T0 + D + 400); self.assertEqual(len(self.lines("o-desk")), n)
        self.assertFalse(self.c.monitoring_off(self.m, self.site, "comp-1"))
        with self.assertRaises(ValueError): self.c.monitoring_on(self.m, self.site, "comp-1", ["cam-1"], ["o"], until=T0, now=T0)

    # ---- cameras and sites
    def test_cameras_that_went_dark_together_are_one_message(self):
        for c in ("cam-1", "cam-2", "cam-3"): self.ev("CameraAdded", camera_id=c, site_id=self.site, place="public", standard="onvif-t")
        self.ev("CameraHealthChanged", T0, site_id=self.site, camera_id="cam-1", state="offline"); self.ev("CameraHealthChanged", T0 + 60, site_id=self.site, camera_id="cam-2", state="covered"); self.ev("CameraHealthChanged", T0 + 60, site_id=self.site, camera_id="cam-3", state="blurred")
        self.tick("minutely", T0 + 540); self.assertEqual(self.lines(), []); self.tick("minutely", T0 + 660); self.tick("minutely", T0 + 720)
        self.assertEqual([l["facts"] for l in self.lines("u-ama", "cctv_camera_down")], [{"cameras": 2, "what": "several"}])
        self.ev("CameraHealthChanged", T0 + 800, site_id=self.site, camera_id="cam-1", state="not_recording"); self.tick("minutely", T0 + 2000); self.assertEqual(len(self.lines("u-ama")), 1)
        self.ev("CameraHealthChanged", T0 + 2100, site_id=self.site, camera_id="cam-1", state="ok"); self.ev("CameraHealthChanged", T0 + 2200, site_id=self.site, camera_id="cam-1", state="offline"); self.tick("minutely", T0 + 2800)
        self.assertEqual([l["facts"] for l in self.lines("u-ama")][1:], [{"cameras": 1, "what": "offline"}])

    def test_a_quiet_site_is_one_message_and_not_one_for_each_camera(self):
        self.c.heard(self.m, self.site, now=T0); self.ev("CameraHealthChanged", T0 + 600, site_id=self.site, camera_id="cam-1", state="offline")
        self.tick("minutely", T0 + 900); self.tick("minutely", T0 + 1300); self.assertEqual([l["kind"] for l in self.lines("u-ama")], ["cctv_site_quiet"])
        self.c.heard(self.m, self.site, now=T0 + 2000); self.tick("minutely", T0 + 2900); self.assertEqual(len(self.lines("u-ama", "cctv_site_quiet")), 2)
        with self.assertRaises(ValueError): self.c.heard(u(), self.site)

    # ---- locked video
    def test_locked_video_is_safe_in_two_places_lost_once_and_deleted_in_time(self):
        a, b = SandboxVideoStore("a", "africa"), SandboxVideoStore("b", "africa"); self.c.video.stores = [a, b]
        self.assertIsNone(self.c.video.switch_on(self.m, self.site, "africa", "plus", b"k", b"s", True))        # 7 days on Plus
        piece = {"camera": "cam-1", "start": T0, "end": T0 + 60, "digest": hashlib.sha256(b"clear").hexdigest()}
        self.assertEqual(self.c.keep(self.m, self.site, piece, b"day", b"locked", now=T0 + 90), "safe"); self.assertEqual(self.of("VideoKeptSafe")[0]["digest"], piece["digest"])
        a.kept.clear(); self.tick("hourly", T0 + 90 + 7 * D - H); self.assertEqual(self.of("VideoCopyLost"), [])
        self.c.video.pieces[next(iter(dict(self.c.video.pieces.items())))]["checked"] = T0 - 7 * D; self.tick("hourly", T0 + H)
        self.assertEqual([e["left"] for e in self.of("VideoCopyLost")], [1]); self.assertEqual(len(a.kept), 1)      # made again from the other place
        self.assertEqual([l["facts"] for l in self.lines("u-ama", "cctv_video_lost")], [{"copies_left": 1}])
        self.tick("hourly", T0 + 60 + 7 * D); self.assertEqual([(e["why"], e["digest"]) for e in self.of("VideoDeleted")], [("time", piece["digest"])]); self.assertEqual((a.kept, b.kept), ({}, {}))
        with self.assertRaises(ValueError): self.c._site(u(), self.site)

    # ---- people, shares and software
    def test_somebody_who_asks_gets_an_answer_and_is_forgotten(self):
        """30 days to answer: the business hears 7, 2 and 0 days before; nothing is ever answered by waiting."""
        r = self.c.ask(self.m, self.site, "see", "v-yaw", "fr", now=T0)
        for d in range(1, 34): self.tick("daily", T0 + d * D)
        self.assertEqual([l["facts"]["days"] for l in self.lines("u-ama", "cctv_request_due")], [7, 2, 0]); self.assertEqual(self.lines("v-yaw"), [])
        self.assertTrue(self.c.answer(self.m, r, "refused", now=T0 + 33 * D)); self.assertFalse(self.c.answer(self.m, r, "done"))
        self.assertEqual([(l["kind"], l["lang"], l["facts"]) for l in self.lines("v-yaw")], [("cctv_request_answered", "fr", {"done": False})])
        self.assertEqual([e["state"] for e in self.of("VideoRequestStepped")], ["asked", "refused"])
        self.tick("daily", T0 + 62 * D); self.assertEqual(self.c.asks[f"{self.m}|{r}"]["who"], "v-yaw"); self.tick("daily", T0 + 63 * D); self.assertIsNone(self.c.asks[f"{self.m}|{r}"]["who"])
        for bad in (lambda: self.c.answer(u(), r, "done"), lambda: self.c.ask(self.m, self.site, "copy", "v"), lambda: self.c.answer(self.m, r, "asked")):
            with self.assertRaises(ValueError): bad()

    def test_a_share_is_told_once_and_ends_by_itself_or_when_stopped(self):
        for i in ("s-1", "s-2"): self.c.share(self.m, i, "pack-1", self.site, T0 + D, now=T0)
        self.assertTrue(self.c.share_opened(self.m, "s-1", now=T0 + H)); self.assertTrue(self.c.share_opened(self.m, "s-1", now=T0 + 2 * H)); self.assertEqual(len(self.lines("u-ama", "cctv_share_opened")), 1)
        self.assertTrue(self.c.share_stop(self.m, "s-2", now=T0 + H)); self.assertFalse(self.c.share_opened(self.m, "s-2", now=T0 + 2 * H)); self.assertFalse(self.c.share_opened(self.m, "s-1", now=T0 + D)); self.assertFalse(self.c.share_opened(u(), "s-1", now=T0))
        self.tick("minutely", T0 + D); self.assertEqual([(e["share_id"], e["state"]) for e in self.of("VideoShareChanged")], [("s-1", "opened"), ("s-2", "stopped"), ("s-1", "ended")])

    def test_software_that_went_back_and_a_company_that_stops_soon_are_told(self):
        for r in ("done", "back"): self.ev("RecorderSoftwareChanged", site_id=self.site, unit_id="rec-1", result=r, to="2.1", **{"from": "2.0"})
        self.assertEqual([l["kind"] for l in self.lines("u-ama")], ["cctv_software_back"])
        self.c.monitoring_on(self.m, self.site, "comp-1", ["cam-1"], ["o-desk"], until=T0 + 10 * D, now=T0)
        for d in range(1, 12): self.tick("daily", T0 + d * D)
        self.assertEqual([l["facts"]["days"] for l in self.lines("u-ama", "cctv_monitoring_ending")], [7, 1])

    def test_yesterday_in_numbers_leaves_the_silent_one_out(self):
        for i, k in enumerate(("intrusion", "crowd", "duress")): self.alarm(f"a-{i}", kind=k, level="urgent" if k == "duress" else "check", t=T0)
        for i, o in ((0, "real"), (1, "false"), (2, "real")): self.ev("CameraAlarmClosed", T0 + 60, alarm_id=f"a-{i}", outcome=o)
        self.tick("daily", T0 + D); self.tick("daily", T0 + D + 5); self.assertEqual(self.alerts("cctv_day"), [{"alarms": 2, "was_real": 1, "was_false": 1}])

    # ---- what always holds
    def test_no_event_names_anybody_and_the_free_plan_still_calls_for_help(self):
        self.p.billing.set_plan(self.m, "lynkcctv", "free"); self.alarm(kind="panic", level="urgent", camera=None); self.assertEqual(self.called(), ["u-ama"])
        self.c.ask(self.m, self.site, "remove", "v-yaw", now=T0); self.c.monitoring_on(self.m, self.site, "comp-1", ["cam-1"], ["o-desk"], now=T0)
        log = json.dumps([e["payload"] for e in self.p.c.store.since(self.m)])
        for word in ("v-yaw", "u-ama", "u-owner", "o-desk"): self.assertNotIn(word, log)
        self.c.heard(self.m, self.site, now=T0); self.tick("minutely", T0 + 900); self.assertEqual(self.lines(kind="cctv_site_quiet"), [])     # from Plus


if __name__ == "__main__": unittest.main()
