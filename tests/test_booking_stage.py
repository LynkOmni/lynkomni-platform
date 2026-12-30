"""Somebody on stage who is followed by name (services/booking_person.py, automation act-alert): told once for each new event, whoever sells it."""
import json, unittest

from tests.test_shows_cloud import H, T0, Base


class Stage(Base):
    def ask(self, who, op, **a): return self.s.call(who, "", op, a, self.t)
    def hour(self, who="cu1"): self.t += 3600; self.p.flow.tick("hourly", [who], now=self.t); return sum(1 for k, w in self.sent if k == "booking_act_on" and w == who)

    def test_told_once_for_each_new_event(self):
        a = self.event("Night", T0 + 50 * H, **{"with": [" Mara  Lind", "Mara Lind", "Old Pete"]}); self.assertEqual(self.e().s["events"][a]["with"], ["Mara Lind", "Old Pete"]); f, = self.ask("cu1", "fan", name="mara lind", on=True)["fans"]; self.assertEqual([x["id"] for x in f["next"]], [f"{self.m}:{a}"]); self.assertEqual(self.hour(), 0, "what was on sale is not news")
        b = self.event("Day", T0 + 60 * H, **{"with": ["Mara Lind"]}); self.assertEqual((self.hour(), self.hour()), (1, 1)); f, = self.ask("cu1", "fans")["fans"]; self.assertEqual([x["what"] for x in f["next"]], ["Night", "Day"]); self.assertEqual(self.ask("cu2", "fans")["fans"], []); self.assertNotIn("mara", json.dumps([dict(x) if not isinstance(x, tuple) else x for x in self.sent], default=str).lower())
        self.act("max", "off", [b]); self.assertEqual(len(self.ask("cu1", "fans")["fans"][0]["next"]), 1); self.assertEqual(self.ask("cu1", "fan", name="MARA LIND", on=False)["fans"], []); self.event("Third", T0 + 70 * H, **{"with": ["Mara Lind"]}); self.assertEqual(self.hour(), 1)

    def test_at_most_fifty_and_gone_with_the_account(self):
        for i in range(50): self.assertTrue(self.ask("cu1", "fan", name=f"N{i}")["ok"])
        self.assertEqual(self.ask("cu1", "fan", name="one more")["why"], "too_many"); self.assertEqual(self.ask("cu1", "fan", name=" ")["why"], "name"); self.p.booking_person.forget("cu1"); self.assertEqual(self.ask("cu1", "fans")["fans"], [])


class Film(Base):
    def test_only_a_safe_address_outside(self):
        from services.booking_orders import film_ok
        for ok, u in ((True, "https://films.example/night"), (False, "http://films.example/x"), (False, "javascript:alert(1)"), (False, "https://lynkomni.com/x"), (False, "https://lynk0mni.example/x"), (False, "https://a@films.example/x")): self.assertEqual(film_ok(u), ok, u)
        a = self.event("Night", T0 + 50 * H, film="https://films.example/night"); self.assertEqual(self.e().s["events"][a]["film"], "https://films.example/night")


if __name__ == "__main__": unittest.main()
