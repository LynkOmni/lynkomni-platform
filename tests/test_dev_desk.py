"""LynkDev's desk in the cloud (services/dev_desk.py): what the leader's own page offers, with who may do it. Figures worked by hand. Sample data only."""
import json, unittest

from core import developers as D
from services.developers import COMPANY
from tests.test_developers import INV, SALES, T, URL, FrontDoor as Door

H, DAY = 3600, 86400


class Desk(unittest.TestCase):
    def setUp(self):
        Door.setUp(self); self.k = self.d.desk; self.d.set_role(self.app, self.dev, "ben", "developer"); self.d.allow(self.shop, self.app, [SALES, INV], "owner", now=T)
    live, call = Door.live, Door.call
    def kid(self, n=0): return self.d.keys(self.app, self.dev, T)[n]["key_id"]

    def test_a_key_is_changed_without_a_new_one_and_more_asks_who_it_is(self):
        key = self.live(scopes=[SALES], networks=["203.0.113.0/24"], name="Nightly"); i = self.kid(); e = lambda by="dev-1", **k: self.k.edit_key(i, by, now=T, **k)
        self.assertEqual(self.call(key, address="198.51.100.1")["status"], 403); e(name="Report", note="Server 2"); self.assertEqual((self.d.keys(self.app, self.dev, T)[0]["name"], self.k.note(i)), ("Report", "Server 2"))
        with self.assertRaises(PermissionError): e(scopes=[SALES, INV])
        with self.assertRaises(PermissionError): e(networks=[])
        with self.assertRaises(PermissionError): e("ben", name="x")
        with self.assertRaises(D.ApiError): e(scopes=["hr:staff.read"], token="fresh")
        with self.assertRaises(Exception): e(networks=["nowhere"], token="fresh")
        e(scopes=[SALES, INV], networks=["203.0.113.0/24", "198.51.100.0/24"], token="fresh"); self.assertEqual(self.call(key, address="198.51.100.1")["status"], 200); e(scopes=[SALES]); self.assertEqual(self.call(key, INV, address="198.51.100.1")["status"], 403, "less never asks, and counts at once")
        self.assertEqual(len(self.p.c.store.of(COMPANY, "dev.key.changed")), 2, "each change of what it may do is written down; a new name is not")

    def test_what_was_never_used_and_what_was_asked(self):
        key = self.live(scopes=[SALES, INV]); i = self.kid(); self.assertEqual(self.k.never_used(i, "ben"), []); self.call(key); self.assertEqual(self.k.never_used(i, "ben"), [INV]); other = self.live(scopes=[SALES])
        self.call(key, INV, now=T + 2 * H, shop="nobody", address="198.51.100.7"); self.call(key, INV, now=T + 2 * H, shop="nobody"); self.call(other, "stock:stock.read", now=T + 2 * H); s = lambda **k: len(self.k.seek(self.app, "ben", now=T + 2 * H, **k))
        self.assertEqual([s(), s(bad=True), s(bad=False), s(hours=1), s(key_id=i), s(business="nobody"), s(address="198.51.100.7"), s(code="scope_missing"), s(method="POST"), s(limit=1)], [4, 3, 1, 3, 3, 2, 1, 1, 0, 1])
        self.assertEqual([(g["code"], g["times"], g["last"]) for g in self.k.groups(self.app, "ben", now=T + 2 * H)], [("no_consent", 2, T + 2 * H), ("scope_missing", 1, T + 2 * H)]); one = self.k.seek(self.app, "ben", now=T + 2 * H, code="scope_missing")[0]; self.assertTrue(one["fix"]); self.assertEqual(self.k.seek(self.app, "ben", now=T + 2 * H, about=one["request_id"])[0]["at"], T + 2 * H)
        with self.assertRaises(PermissionError): self.k.seek(self.app, "stranger", now=T)
        with self.assertRaises(ValueError): self.k.seek(self.app, "ben", now=T, colour="red")
        self.assertEqual(s(hours=10**6), 4); self.assertEqual(len(self.k.seek(self.app, "ben", now=T + 31 * DAY)), 0)

    def test_a_request_keeps_only_the_names_of_its_fields(self):
        self.d.allow(self.shop, self.app, ["invoicing:invoices.write"], "owner", now=T); key = self.live(); self.call(key, "invoicing:invoices.write", method="POST", body={"total": 5, "customer": "Ama Mensah"}, repeat_key="r1")
        self.assertEqual(self.k.seek(self.app, "ben", now=T, method="POST")[0]["sent"], ["customer", "total"]); self.assertNotIn("Ama", json.dumps(self.k.seek(self.app, "ben", now=T)))

    def test_every_try_is_kept_and_one_notice_goes_again(self):
        h = self.d.add_endpoint(self.app, self.dev, "live", URL, ["SaleRecorded"], now=T)["hook"]; self.k.note_endpoint(h, "ben", "Our server"); self.assertEqual(self.k.note(h), "Our server"); seen = []; self.d._post = lambda hook, send, body, t: seen.append(json.loads(body)["sequence"]) or (500 if len(seen) == 1 else 200)
        self.p.c.store.append(self.shop, "till", "SaleRecorded", {"sale_id": "s1", "lines": [], "total": 5, "currency": "RWF"}); self.d.follow(self.shop, now=T); self.d.deliver(now=T); [x] = self.d.sends(h, "ben"); self.d.deliver(now=T + 60)
        self.assertEqual(self.k.tries(x["send"], "ben"), [{"at": T, "said": "500"}, {"at": T + 60, "said": "200"}]); self.k.send_again(x["send"], "ben", now=T + 90); self.d.deliver(now=T + 90); self.assertEqual(seen, [1, 1, 1], "the same number, so the app knows it"); self.assertEqual(len(self.k.tries(x["send"], "ben")), 3)
        self.d.take_back(self.shop, self.app, [SALES], now=T + 91)
        with self.assertRaises(D.ApiError): self.k.send_again(x["send"], "ben", now=T + 92)
        self.d.set_endpoint(h, "ben", False)
        with self.assertRaises(ValueError): self.k.send_again(x["send"], "ben", now=T + 92)
        self.d.tidy(now=T + 91 * DAY); self.assertEqual(self.d.db.execute("select count(*) from dv_tries").fetchone()[0], 0)

    def test_one_list_of_networks_for_several_keys(self):
        k = self.k; n = k.set_net(self.app, self.dev, "Office", ["203.0.113.0/24"], now=T); k.set_first(self.app, self.dev, n); key = self.live(scopes=[SALES]); go = lambda x, **o: self.call(key, address=x, **o)["status"]
        self.assertEqual((go("203.0.113.9"), go("198.51.100.1")), (200, 403), "a new live key begins with the list")
        with self.assertRaises(PermissionError): k.set_net(self.app, "ben", "Home", ["198.51.100.7"], now=T)
        with self.assertRaises(ValueError): k.set_net(self.app, self.dev, "office", ["198.51.100.7"], now=T)
        with self.assertRaises(ValueError): k.set_net(self.app, self.dev, "Empty", [], now=T)
        with self.assertRaises(PermissionError): k.set_net(self.app, self.dev, "Office", ["0.0.0.0/0"], net=n, now=T)
        with self.assertRaises(PermissionError): k.edit_key(self.kid(), self.dev, net=None, now=T)
        k.set_net(self.app, self.dev, "Office", ["203.0.113.0/24", "198.51.100.0/24"], net=n, token="fresh", now=T); self.assertEqual(go("198.51.100.1"), 200, "every key follows")
        new = self.d.roll_key(self.kid(), self.dev, 0, token="fresh", now=T); self.assertEqual(k.net_of(new["key_id"]), n); self.assertEqual(self.call(new["key"], address="192.0.2.9", now=T + 1)["status"], 403)
        with self.assertRaises(ValueError): k.drop_net(self.app, self.dev, n, now=T)
        self.d.stop_key(new["key_id"], self.dev, now=T); k.set_first(self.app, self.dev, None); k.drop_net(self.app, self.dev, n, now=T + 1); self.assertEqual(k.lists(self.app, self.dev), [])

    def test_health_tells_once_and_closes(self):
        key = self.live(scopes=[SALES], networks=["203.0.113.0/24"], days=15); t = T; on = lambda: sorted(x["kind"] for x in self.k.health(self.app, "ben", now=t) if x["ended"] is None); go = lambda scope=SALES, at="203.0.113.9": self.call(key, scope, now=t, address=at); self.assertEqual(on(), [])
        go(at="198.51.100.1"); self.assertEqual(on(), ["blocked"]); self.assertEqual(len(self.k.health(self.app, "ben", now=t)), 1); t += DAY + 1; self.assertEqual(on(), ["ending"], "less than 14 days are left; the look from elsewhere is a day old")
        for i in range(20): t += 1; go(INV if i < 4 else SALES)
        self.assertEqual(on(), ["ending", "failing"], "4 of 20 is 20 %"); t += 1; go(); self.assertEqual(on(), ["ending"], "4 of 21 is less")
        t += 2 * DAY; self.d.stop_key(self.kid(), self.dev, now=t); self.assertEqual(on(), []); self.assertEqual(len(self.k.health(self.app, "ben", now=t)), 3); t += 31 * DAY; self.assertEqual(self.k.health(self.app, "ben", now=t), [])
        with self.assertRaises(PermissionError): self.k.health(self.app, "stranger", now=t)

    def test_before_going_live_and_an_app_deleted(self):
        r = lambda: [k for k, v in self.k.ready(self.app, "ben", now=T).items() if v]; self.assertEqual(r(), ["team"]); self.call(self.d.new_key(self.app, self.dev, "test", now=T)["key"]); key = self.live(networks=["203.0.113.0/24"]); self.d.add_endpoint(self.app, self.dev, "live", URL, ["SaleRecorded"], now=T); self.assertEqual(len(r()), 5)
        with self.assertRaises(PermissionError): self.k.rename(self.app, "ben", "x")
        self.k.rename(self.app, self.dev, " Reports "); self.assertEqual(self.d._app(self.app)["name"], "Reports")
        with self.assertRaises(PermissionError): self.k.delete_app(self.app, self.dev, now=T)
        self.k.delete_app(self.app, self.dev, token="fresh", now=T); self.assertEqual(self.call(key, address="203.0.113.9")["status"], 401); self.assertEqual(self.d.allowed(self.shop, self.app), set())
        with self.assertRaises(KeyError): self.d.new_key(self.app, self.dev, "test", now=T)

    def test_the_notices_of_every_address(self):
        self.d.add_endpoint(self.app, self.dev, "live", URL, ["SaleRecorded"], now=T); self.d.add_endpoint(self.app, self.dev, "live", URL + "2", ["SaleRecorded"], now=T); self.p.c.store.append(self.shop, "till", "SaleRecorded", {"sale_id": "s1", "lines": [], "total": 5, "currency": "RWF"}); self.d.follow(self.shop, now=T); e = lambda **k: len(self.k.events(self.app, "ben", **k))
        self.assertEqual((e(), e(about="s1"), e(about="s2"), e(state="confirmed"), e(type="SaleRecorded", limit=1)), (2, 2, 0, 0, 1))


if __name__ == "__main__": unittest.main()
