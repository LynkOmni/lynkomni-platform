"""A pass made from a key, the request log at the developer's own server, and who changed what (services/dev_watch.py). Figures worked by hand."""
import json, unittest

from core import developers as D
from tests.test_dev_desk import DAY, INV, SALES, T, Desk

LOG = "https://log.example.com/in"
EVENT = [min(t for t, e in D.EVENTS.items() if f"{e['api']}:{e['scope']}" == SALES)]


class Watch(unittest.TestCase):
    setUp, live, call, kid = Desk.setUp, Desk.live, Desk.call, Desk.kid
    @property
    def w(self): return self.d.watch
    def ask(self, key, body=None, address="203.0.113.7", now=T):
        st, h, out = self.d.http("POST", "https://api.lynkomni.com/v1/pass", {"Authorization": f"Bearer {key}"}, json.dumps(body).encode() if body is not None else b"", address, now=now); self.assertEqual(h["Cache-Control"], "private, no-store"); return st, json.loads(out)
    def code(self, r): return (r["status"], r["body"].get("error", {}).get("code"))

    def test_a_pass_does_less_than_its_key_and_ends_by_itself(self):
        key = self.live(networks=["203.0.113.0/24"]); st, p = self.ask(key, {"scopes": [SALES], "minutes": 5}); self.assertEqual((st, p["scopes"], p["ends"]), (200, [SALES], D.dt.datetime.fromtimestamp(T + 300, D.dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")))
        go = lambda scope=SALES, now=T, address="203.0.113.7": self.code(self.call(p["pass"], scope, now=now, address=address))
        self.assertEqual([go(), go(INV), go(address="198.51.100.1"), go(now=T + 299), go(now=T + 300)], [(200, None), (403, "scope_missing"), (403, "wrong_network"), (200, None), (401, "key_ended")])
        last = self.k.seek(self.app, "ben", now=T + 1, limit=1)[0]; self.assertEqual(last["key_id"], self.kid(), "it is written down under its key")
        got = self.d.http("GET", f"https://api.lynkomni.com/v1/pos/sales?business={self.shop}", {"Authorization": f"Bearer {p['pass']}"}, b"", "203.0.113.7", now=T + 2); self.assertEqual(got[0], 200, "over the web too")
        self.assertEqual(self.ask(p["pass"])[1]["error"]["code"], "bad_key", "a pass never makes another"); self.assertNotIn(p["pass"], json.dumps(self.d.db.execute("select * from dv_pass").fetchall()))
        self.d.stop_key(self.kid(), self.dev, T); self.assertEqual(go(now=T + 3), (401, "key_stopped"), "it stops with its key")

    def test_a_wrong_wish_for_a_pass_is_refused_with_its_reason(self):
        key = self.live(scopes=[SALES], networks=["203.0.113.0/24"]); why = lambda *a, **k: self.ask(*a, **k)[1]["error"]["code"]
        self.assertEqual([why(""), why("lk_live_" + "x" * 40), why(key, address="198.51.100.1"), why(key, {"minutes": 7}), why(key, {"minutes": "5"}), why(key, {"scopes": []}), why(key, {"scopes": [INV]}), why(key, {"days": 1})],
                         ["no_key", "bad_key", "wrong_network", "wrong_fields", "wrong_fields", "wrong_fields", "scope_missing", "wrong_fields"])
        self.assertEqual(self.ask(key)[1]["scopes"], [SALES], "nothing said: everything the key may do, for the usual time"); short = self.d.new_key(self.app, self.dev, "test", now=T, days=1)["key"]
        self.assertEqual(self.ask(short, {"minutes": 60}, now=T + DAY - 60)[1]["ends"], self.ask(short, {"minutes": 5}, now=T + DAY - 60)[1]["ends"], "never longer than its key")
        with self.assertRaises(PermissionError): self.w.make_for(self.kid(), self.dev, [SALES], 5, now=T)            # a live one asks who it is
        with self.assertRaises(PermissionError): self.w.make_for(self.kid(), "ben", [SALES], 5, "fresh", T)
        mine = self.w.make_for(self.kid(), self.dev, [SALES], 5, "fresh", T)["pass"]; self.assertEqual(self.code(self.call(mine, address="203.0.113.7")), (200, None)); self.d.found_in_public(f"KEY={mine}", T); self.assertEqual(self.code(self.call(mine, address="203.0.113.7")), (401, "bad_key"), "seen in public: it ends at once")

    def test_the_request_log_goes_to_the_developers_own_server_once_and_in_order(self):
        key = self.live(); self.call(key); secret = self.w.set_out(self.app, self.dev, "live", LOG, T); sent = lambda: [json.loads(b) for u, _, b in self.d.web.got if u == LOG]
        self.d.deliver(T); self.assertEqual(sent(), [], "nothing from before"); self.call(key, now=T + 1); self.call(key, now=T + 1, shop="nobody"); test = self.d.new_key(self.app, self.dev, "test", now=T)["key"]; self.d.call(test, SALES, "", now=T + 1)
        self.d.web.answers[LOG] = [500, 200, 200]; self.d.deliver(T + 2); one = sent()[0]; self.assertEqual([(r["permission"], r["status"], r["reason"], r["business"]) for r in one["requests"]], [(SALES, 200, None, self.shop), (SALES, 403, "no_consent", "nobody")]); self.assertEqual((one["live"], one["sequence"]), (True, 1))
        o = self.w.out(self.app, "ben"); self.assertEqual((o["state"], o["tries"], o["last_code"], o["sent"]), ("on", 1, "500", 0)); self.call(key, now=T + 3); self.d.deliver(o["next_at"] - 1); self.assertEqual(len(sent()), 1, "not before its turn")
        self.d.deliver(o["next_at"]); got = sent(); self.assertEqual([(x["sequence"], len(x["requests"])) for x in got], [(1, 2), (1, 2), (2, 1)], "the same batch again, then the next"); self.assertEqual(self.w.out(self.app, "ben")["sent"], 3)
        u, h, b = [x for x in self.d.web.got if x[0] == LOG][-1]; self.assertEqual(h["LynkOmni-Signature"], D.signature_header([secret], o["next_at"], b)); self.assertNotIn(key, b)
        with self.assertRaises(PermissionError): self.w.set_out(self.app, "stranger", "live", LOG, T)
        for bad in ("http://log.example.com", "https://localhost/x"):
            with self.assertRaises(ValueError): self.w.set_out(self.app, self.dev, "live", bad, T)
        self.w.stop_out(self.app, self.dev, T); self.call(key, now=T + 9); self.d.deliver(T + 9 * DAY); self.assertEqual(len(sent()), 3); self.assertIsNone(self.w.out(self.app, "ben"))

    def test_a_server_that_never_answers_is_stopped_and_goes_on_where_it_was(self):
        key = self.live(); self.w.set_out(self.app, self.dev, "live", LOG, T); self.call(key, now=T); self.d.web.answers[LOG] = 503
        t = T
        for _ in range(60):
            o = self.w.out(self.app, "ben")
            if o["state"] != "on": break
            t = max(t, o["next_at"]); self.d.deliver(t)
        self.assertEqual(o["state"], "stopped"); self.assertLessEqual(t - T, D.REG["webhooks"]["give_up_hours"] * 3600)
        del self.d.web.answers[LOG]; self.d.deliver(t + 1); self.assertEqual(self.w.out(self.app, "ben")["sent"], 0); self.w.again(self.app, self.dev, t + 2); self.d.deliver(t + 2); self.assertEqual(self.w.out(self.app, "ben")["sent"], 1)
        self.d.tidy(T + 40 * DAY); self.call(key, now=T + 40 * DAY); self.d.deliver(T + 40 * DAY); self.assertEqual(self.w.out(self.app, "ben")["sent"], 2, "an emptied log goes on")

    def test_who_changed_what(self):
        n = len(self.w.changes(self.app, "ben", now=T)); self.assertGreaterEqual(n, 2); self.live(scopes=[SALES], name="Nightly"); i = self.kid(); d, k, by = self.d, self.k, self.dev
        k.edit_key(i, by, name="Report", now=T + 1); k.edit_key(i, by, networks=["203.0.113.0/24"], now=T + 2); net = k.set_net(self.app, by, "Office", ["203.0.113.0/24"], now=T + 3); k.drop_net(self.app, by, net, T + 4); d.safe.block(self.app, by, ["198.51.100.7"], T + 5); d.safe.unblock(self.app, by, "198.51.100.7", T + 6)
        h = d.add_endpoint(self.app, "ben", "test", "https://a.example.com/x", EVENT, T + 7)["hook"]; d.set_endpoint(h, "ben", False, T + 8); d.remove_endpoint(h, "ben", T + 9); d.set_role(self.app, by, "eve", "viewer", T + 10); d.set_role(self.app, by, "eve", None, T + 11); d.stop_key(i, by, T + 12)
        got = [(x["by"], x["what"], x["how"], x["about"]) for x in self.w.changes(self.app, "ben", now=T + 13)][:12]
        self.assertEqual(got, [(by, "keys", "stopped", "Report"), (by, "team", "deleted", "@eve"), (by, "team", "changed", "@eve viewer"), ("ben", "hooks", "deleted", "https://a.example.com/x"), ("ben", "hooks", "off", "https://a.example.com/x"), ("ben", "hooks", "made", "https://a.example.com/x"),
                               (by, "blocked", "deleted", "198.51.100.7"), (by, "blocked", "made", "198.51.100.7"), (by, "nets", "deleted", "Office"), (by, "nets", "made", "Office: 203.0.113.0/24"), (by, "keys", "changed", "Report"), (by, "keys", "made", "Nightly")])
        self.assertEqual([len(self.w.changes(self.app, "ben", now=T + 13, **q)) for q in ({"who": "ben"}, {"what": "nets"}, {"what": "log"})], [3, 2, 0])
        for x in self.w.changes(self.app, "ben", now=T + 13): self.assertIn(x["what"], D.REG["watch"]["changes"]["what"]); self.assertIn(x["how"], D.REG["watch"]["changes"]["how"])
        with self.assertRaises(PermissionError): self.w.changes(self.app, "stranger", now=T)
        self.assertEqual(self.w.changes(self.app, "ben", now=T + 366 * DAY), [], "after a year it is forgotten")


if __name__ == "__main__": unittest.main()
