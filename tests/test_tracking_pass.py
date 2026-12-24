"""The open tracking pass (MAP improvement 54, build table 120.12 row 11): three companies in two countries and one other tracking system keep one record."""
import copy, json, time, unittest

from core import tracking_pass as TP
from tests.test_api_routes import Base, T

DAY, NOW = 86400, int(time.time())
SSCC = "urn:epc:id:sscc:4012345.1234567890"


class Pass(Base):
    def setUp(self):
        super().setUp()
        for m, h in (("m1", "cornershop"), ("m2", "northtruck")): self.p.business.db.execute("insert or ignore into biz(lynkoid,country,currency) values(?,'KE','KES')", (m,)); self.p.business.take_username(m, h, now=T)
        self.d.allow("m2", self.app, self.scopes, "m2", now=T); self.k2 = self.p.track_passes.key("m2")
    def new(self, **g): return self.ok("trace:passes.write", "POST", body=g or {"pieces": 3, "weight_g": 12500})
    def step(self, x, step, m="m1", **k): return self.ok("trace:passes.write", "PATCH", f"/{x['id']}", {"step": step, **k}, m=m)
    def give(self, p, m="m2"): return self.ask("trace:passes.write", "POST", body={"record": p}, m=m)
    def test_from_shop_to_carrier_to_a_company_that_never_heard_of_lynkomni(self):
        x = self.new(); self.step(x, "handed_over", to=self.k2, country="KE"); mine = self.ok("trace:passes.read", tail=f"/{x['id']}"); self.assertEqual((mine["lines"], mine["holder"], mine["check"]), (2, "@northtruck", "passed"))
        s, y = self.give(mine["record"]); self.assertEqual((s, y["id"]), (200, x["id"])); other = TP.new_key()                      # the third company works on its own computer with its own key
        z = self.step(y, "handed_over", m="m2", to=TP.public(other), country="TZ"); far = TP.add(TP.add(z["record"], other, "Pwani Boats", "customs", TP.stamp(time.time() + 50), country="TZ", place="Zanzibar"), other, "Pwani Boats", "delivered", TP.stamp(time.time() + 60), country="TZ")
        s, back = self.give(far, "m1"); self.assertEqual((s, back["lines"], back["state"], back["check"], back["holder"]), (200, 5, "delivered", "passed", None)); self.assertEqual({k["handle"] for k in back["known"]}, {"@cornershop", "@northtruck"}, "the boat company is only what it says of itself")
        self.assertEqual(self.ask("trace:passes.write", "PATCH", f"/{x['id']}", {"step": "held"})[0], 422)
        self.assertEqual(self.ok("trace:passes.write", "POST", body={"record": mine["record"]})["lines"], 5, "an older copy never takes anything away")
    def test_a_changed_pass_is_never_taken_and_two_stories_are_never_joined(self):
        x = self.new(); p = self.step(x, "on_the_way")["record"]; q = copy.deepcopy(p); q["lines"][0]["at"] = TP.stamp(NOW - DAY); s, b = self.give(q); self.assertEqual((s, "not signed" in b["error"]["message"]), (422, True)); self.assertEqual(self.ok("trace:passes.read", m="m2")["records"], [])
        self.assertEqual(self.give(p)[0], 200); a = self.step(x, "at_hub")["record"]; self.step({"id": x["id"]}, "damaged", m="m2"); s, b = self.give(a); self.assertEqual((s, "different stories" in b["error"]["message"]), (422, True)); self.assertEqual(self.ok("trace:passes.read", tail=f"/{x['id']}", m="m2")["state"], "damaged", "nothing was replaced")
    def test_who_goes_on_without_a_hand_over_is_shown_not_accused(self):
        x = self.new(); self.give(x["record"]); y = self.step(x, "at_hub", m="m2"); self.assertEqual((y["check"], y["why"]), ("please_check", [{"line": 2, "says": "another company goes on without a hand-over to it"}]))
    def test_another_tracking_system_joins_through_the_open_standard(self):
        ev = lambda step, day, i, disp="in_transit": {"type": "ObjectEvent", "eventTime": f"2026-12-{day}T10:00:00.000+03:00", "eventTimeZoneOffset": "+03:00", "epcList": [i], "action": "OBSERVE", "bizStep": f"https://ref.gs1.org/cbv/BizStep-{step}", "disposition": disp}
        x = self.new(); g = x["goods"]; doc = {"@context": "https://ref.gs1.org/standards/epcis/2.0.0/epcis-context.jsonld", "type": "EPCISDocument", "schemaVersion": "2.0", "creationDate": "2026-12-24T00:00:00Z", "epcisBody": {"eventList": [ev("arriving", 21, g, "in_progress"), ev("shipping", 20, g), ev("shipping", 20, SSCC), ev("killing", 22, g)]}}
        go = lambda: self.ask("trace:passes.write", "PATCH", f"/{x['id']}", {"epcis": doc}); s, y = go(); self.assertEqual((s, [(l["step"], l["at"], l.get("source")) for l in y["record"]["lines"][1:]]), (200, [("picked_up", "2026-12-20T07:00:00Z", "epcis"), ("at_hub", "2026-12-21T07:00:00Z", "epcis")]))
        self.assertIn("comes from another tracking system", json.dumps(y["why"])); self.assertEqual(go()[0], 422, "the same report twice adds nothing")
        out = self.ok("trace:passes.read", tail=f"/{x['id']}?as=epcis")["epcis"]; self.assertEqual([e["bizStep"] for e in out["epcisBody"]["eventList"]], ["commissioning", "shipping", "arriving"]); self.assertEqual(TP.from_epcis(out)[0][g], sorted([[l["step"], l["at"]] for l in y["record"]["lines"]], key=lambda e: e[1])); self.assertEqual((y["check"], y["state"]), ("passed", "created"), "history that came late is no mistake")
    def test_nothing_private_and_no_secret_leaves(self):
        x = self.new(); key = self.p.track_passes._me("m1")[1]; kept = " ".join(str(r) for t in ("tp_keys", "tp_pass", "events") for r in self.p.c.store.db.execute(f"select * from {t}")); self.assertNotIn(key, kept); self.assertNotIn(key, str(x)); self.assertNotIn("\"m1\"", json.dumps(x))
        self.assertEqual(self.ask("trace:passes.write", "PATCH", f"/{x['id']}", {"step": "at_hub", "at": TP.stamp(NOW + 9 * DAY)})[0], 422); self.assertEqual(self.ask("trace:passes.write", "PATCH", f"/{x['id']}", {"step": "at_hub", "phone": "070"})[0], 422)


if __name__ == "__main__": unittest.main()
