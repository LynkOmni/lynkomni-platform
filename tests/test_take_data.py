"""LynkID: take your data with you, and choices and addresses that follow the person (identity/take_data.py, identity/follow.py)."""
import io, json, zipfile

from core import my_data as D
from tests import test_my_data as M
from tests.test_my_data import DAY, T0


class Base(M.Kept):
    def ok(self, person=None, now=T0):
        p = person or self.me; tok = self.a.sign_in(p, "account", "Phone", "Kigali", now); return self.a.auth.complete_stepup(p, tok, self.a.auth.begin_stepup(p, now), now)
    def read(self, data): z = zipfile.ZipFile(io.BytesIO(data)); return {n: z.read(n) for n in z.namelist()}


for _n in [n for n in dir(Base) if n.startswith("test")]: setattr(Base, _n, None)          # only its own tests below, not the ones it is built on


class Take(Base):
    def test_one_file_with_everything_readable_and_checked(self):
        self.a.follow.put(self.me, "d1", "theme", "dark", now=T0); self.a.follow.save_address(self.me, "home", "12 Market Street", T0); self.d.remember(self.me, "I shop on Saturdays", now=T0)
        su = self.ok(); r = self.a.take.ask(self.me, su, now=T0); f = self.read(self.a.take.fetch(self.me, r, su, words={"settings": "Your <settings>"}, now=T0))
        self.assertEqual(set(f), {"read-me.html", "list.json", *(f"data/{p}.json" for p in D.REG["download"]["parts"])}); part = lambda p: json.loads(f[f"data/{p}.json"])["data"]
        self.assertEqual(part("settings")["choices"], {"theme": "dark"}); self.assertEqual(part("addresses")[0]["text"], "12 Market Street"); self.assertEqual(part("profile")["username"], "grace.k"); self.assertEqual(part("memory")[0]["what"], "I shop on Saturdays")
        import hashlib
        for x in json.loads(f["list.json"])["files"]: self.assertEqual(x["sha256"], hashlib.sha256(f[x["name"]]).hexdigest())
        page = f["read-me.html"].decode(); self.assertIn("Your &lt;settings&gt;", page); self.assertIn("12 Market Street", page)
        everything = b"".join(f.values()).decode().lower()
        for never in ("river stones", "argon2", "recovery_hash", "token", self.other.lower()): self.assertNotIn(never, everything)
        self.assertEqual(self.events("DataTaken")[0]["to"], "download"); self.assertEqual(self.events("SecurityAlertSent")[-1]["kind"], "data_request")

    def test_it_needs_a_fresh_check_each_time_ends_after_a_week_and_is_never_somebody_elses(self):
        with self.assertRaises(PermissionError): self.a.take.ask(self.me, "stale", now=T0)
        su = self.ok(); r = self.a.take.ask(self.me, su, now=T0); other = self.ok(self.other)
        with self.assertRaises(PermissionError): self.a.take.fetch(self.other, r, other, now=T0)
        with self.assertRaises(PermissionError): self.a.take.fetch(self.me, r, "stale", now=T0)
        for bad in (["passwords"], ["profile", "profile"]):
            with self.assertRaises(ValueError): self.a.take.fetch(self.me, r, su, bad, now=T0)
        self.assertEqual(set(self.read(self.a.take.fetch(self.me, r, su, ["orders"], now=T0))), {"read-me.html", "list.json", "data/orders.json"})
        late = T0 + 7 * DAY; su = self.ok(now=late)
        with self.assertRaises(ValueError): self.a.take.fetch(self.me, r, su, now=late)

    def test_a_copy_arrives_only_when_the_storage_says_so(self):
        t, su = self.a.take, self.ok(); r = t.ask(self.me, su, now=T0)
        with self.assertRaisesRegex(PermissionError, "coming_soon"): t.copy(self.me, r, su, "RW", now=T0)                          # no storage is signed yet
        t.ready = lambda country: True
        with self.assertRaisesRegex(PermissionError, "connect"): t.copy(self.me, r, su, "RW", now=T0)
        q = t.connect(self.me, T0)
        with self.assertRaises(PermissionError): t.copy(self.me, r, su, "RW", now=T0)                                                # asked is not a yes
        self.assertTrue(t.storage_answer(q, "ref-1", T0)); self.assertFalse(t.storage_answer(q, "ref-2", T0)); c = t.copy(self.me, r, su, "RW", ["settings"], now=T0)
        self.assertEqual(t.copies(self.me)[0]["state"], "sent"); self.assertTrue(t.copy_answer(c, True, T0)); self.assertFalse(t.copy_answer(c, False, T0)); self.assertEqual(t.copies(self.me)[0]["state"], "confirmed")
        t.disconnect(self.me)
        with self.assertRaises(PermissionError): t.copy(self.me, r, su, "RW", now=T0)

    def test_only_settings_come_back_and_only_from_a_whole_file(self):
        self.a.follow.put(self.me, "d1", "theme", "dark", now=T0); self.d.keep_for(self.me, "assist", 90, T0); self.d.set_memory(self.me, False, T0)
        su = self.ok(); r = self.a.take.ask(self.me, su, now=T0); data = self.a.take.fetch(self.me, r, su, now=T0)
        got = self.a.take.bring_back(self.other, data, "d9", T0); self.assertEqual((sorted(got["done"]), got["left"]), (["assist", "assist_memory", "theme"], []))
        self.assertEqual((self.a.follow.all(self.other), self.d.days(self.other, "assist"), self.d.memory_on(self.other)), ({"theme": "dark"}, 90, False)); self.assertEqual(self.a.consents(self.other, T0), [])
        f = self.read(data); f["data/settings.json"] = f["data/settings.json"].replace(b"dark", b"light"); out = io.BytesIO()
        with zipfile.ZipFile(out, "w") as z: [z.writestr(n, b) for n, b in f.items()]
        with self.assertRaisesRegex(ValueError, "changed_file"): self.a.take.bring_back(self.me, out.getvalue(), "d1", T0)
        for bad in (b"", b"%PDF-1.7", b"PK\x03\x04broken"):
            with self.assertRaisesRegex(ValueError, "not_this_file"): self.a.take.bring_back(self.me, bad, "d1", T0)


class Following(Base):
    def test_the_last_change_wins_whichever_arrives_first(self):
        f = self.a.follow; self.assertTrue(f.put(self.me, "phone", "theme", "dark", T0 + 60, now=T0 + 60)["kept"])
        self.assertEqual(f.put(self.me, "laptop", "theme", "light", T0, now=T0 + 90), {"kept": False, "why": "a_later_change", "value": "dark"})          # made offline earlier, came in later
        self.assertTrue(f.put(self.me, "laptop", "theme", "light", T0 + 999_999, now=T0 + 100)["kept"]); self.assertTrue(f.put(self.me, "phone", "theme", "auto", now=T0 + 101)["kept"])      # a wrong clock never blocks the next change
        self.assertEqual(f.pull(self.me, "tablet"), {"theme": "auto"}); self.assertEqual(f.pull(self.me, "tablet", since=T0 + 101), {}); self.assertEqual(f.pull(self.other, "tablet"), {})

    def test_shared_devices_and_devices_kept_apart(self):
        f = self.a.follow; f.put(self.me, "phone", "language", "sw", now=T0); self.assertFalse(f.put(self.me, "kiosk", "language", "fr", shared=True, now=T0 + 1)["kept"]); self.assertEqual(f.pull(self.me, "kiosk", shared=True), {})
        f.keep_apart(self.me, "laptop", now=T0); self.assertEqual(f.put(self.me, "laptop", "language", "fr", now=T0 + 2)["why"], "this_device_only"); self.assertEqual(f.pull(self.me, "laptop"), {}); f.keep_apart(self.me, "laptop", False, T0); self.assertEqual(f.pull(self.me, "laptop"), {"language": "sw"})

    def test_what_a_choice_may_hold(self):
        f = self.a.follow
        for k, v, why in (("theme", "pink", "value"), ("language", "xx", "value"), ("salary", 1, "choice"), ("menu_pins", {"a": "x" * 3000}, "size"), ("menu_pins", {"a": "4111 1111 1111 1111"}, "secret"), ("sounds", "on", "value")):
            with self.assertRaisesRegex(ValueError, why): f.put(self.me, "d", k, v, now=T0)
        with open(D.os.path.join(D.ROOT, "catalog", "storage.v1.json"), encoding="utf-8") as h: synced = {i["id"] for i in json.load(h)["items"] if i["synced"]}
        self.assertEqual({c["storage"] for c in D.FOLLOW.values()} - {None}, synced, "what a device marks as following the person really follows")

    def test_a_place_without_a_street_name_is_kept_changed_and_used_first(self):
        f = self.a.follow; pin = [1_950_000, 30_060_000]
        for why, text, more in (("where", "", {"note": "x"}), ("look_for", "", {"pin": pin}), ("pin", "x", {"pin": [1.5, 2]}), ("wishes", "x", {"wishes": ["ring", "no_ring"]}), ("long_floor secret", "x", {"floor": "4111 1111 1111 1111 " * 3})):
            with self.assertRaisesRegex(ValueError, f"^{why}$"): f.save_address(self.me, "home", text, T0, more)
        a = f.save_address(self.me, "home", "", T0, {"pin": pin, "look_for": " blue  gate ", "wishes": ["call"]}); b = f.save_address(self.me, "work", "12 Market Street", T0 + 1)
        self.assertEqual(f.addresses(self.me)[0]["look_for"], "blue gate"); self.assertNotIn("gate", json.dumps(self.events("SavedAddressesChanged")))
        f.use_first(self.me, b); self.assertEqual([x["id"] for x in f.addresses(self.me)], [b, a])
        self.assertEqual(f.save_address(self.me, "other", "12 Market Street", T0 + 2, {"floor": "2nd"}, change=b), b); self.assertEqual((f.addresses(self.me)[0]["label"], f.addresses(self.me)[0]["floor"], len(f.addresses(self.me))), ("other", "2nd", 2))
        with self.assertRaises(ValueError): f.save_address(self.other, "home", "x", T0, change=b)
        with self.assertRaises(ValueError): f.use_first(self.other, b)

    def test_addresses_live_in_the_vault_and_leave_with_the_person(self):
        f = self.a.follow; i = f.save_address(self.me, "home", " 12  Market Street ", T0); self.assertEqual(f.save_address(self.me, "work", "12 market street", T0), i); self.assertNotIn("Market", json.dumps(self.events("SavedAddressesChanged")))
        for l, x, why in (("moon", "x", "label"), ("home", " ", "empty"), ("home", "x" * 201, "long"), ("home", "4111 1111 1111 1111", "secret")):
            with self.assertRaisesRegex(ValueError, why): f.save_address(self.me, l, x, T0)
        for n in range(9): f.save_address(self.me, "other", f"Street {n}", T0)
        with self.assertRaisesRegex(ValueError, "full"): f.save_address(self.me, "other", "One more", T0)
        self.assertFalse(f.drop_address(self.other, i)); self.assertTrue(f.drop_address(self.me, i)); self.assertEqual(len(f.addresses(self.me)), 9); f.gone(self.me); self.assertEqual(f.addresses(self.me), [])


del Base
