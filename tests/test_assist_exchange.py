"""LynkAssist prepares an exchange and never makes one (services/assist_exchange.py; section 10)."""
from unittest import mock

from services import assist_register as AR
from services.assist_exchange import EXCHANGE_ACTIONS, NEVER, ExchangeAssist
from tests import test_exchange_cloud as X
from tests.test_exchange_office import ON


class Helper(X.Cloud):
    def ask(self, role="owner", **k):
        with mock.patch("providers.availability", return_value=ON): return ExchangeAssist(self.p, X.M, "u-owner", "u-owner").do("d1", "u-owner", role, "exchange_request", **{"frm": "USD", "to": "EUR", "amount": 100000, **k})

    def test_registered_built_and_never_more_than_prepared(self):
        for a in EXCHANGE_ACTIONS: self.assertEqual((AR.ACTIONS[a]["status"], AR.ACTIONS[a]["class"], AR.ACTIONS[a]["offline"]), ("built", "D", "never"))
        for n in NEVER: self.assertNotIn(f"exchange_{n}", AR.ACTIONS)

    def test_a_price_is_ready_and_nothing_is_placed(self):
        r = self.ask(); self.assertEqual((r["run"], r["prepared"]["placed"], r["prepared"]["waits"]), (False, False, [])); self.assertEqual(self.of("ExchangeOrderPlaced"), [])
        q = r["prepared"]["price"]; self.assertEqual(self.o.quotes.get(q["quote_id"])["to_amount"], q["to_amount"])          # the same price the page itself shows
        self.assertEqual(self.o.place(X.M, q["quote_id"], "ana")["state"], "placed")                                        # a person goes on with it

    def test_what_stands_in_the_way_is_said_first(self):
        p = self.payee(); self.c.pause(X.M, 2); self.o.set_approval(X.M, 50000); r = self.ask(payee=p)["prepared"]
        self.assertEqual([w["why"] for w in r["waits"]], ["paused", "payee_waits", "second_person"]); self.assertEqual([w.get("until") for w in r["waits"]], [X.T0 + 2 * X.D, X.T0 + X.D, None])
        self.o.stop_payee(X.M, p); self.assertIn("no_payee", [w["why"] for w in self.ask(payee=p)["prepared"]["waits"]])

    def test_a_country_that_is_not_open_a_wrong_amount_and_a_cashier(self):
        with mock.patch("providers.availability", return_value={"state": "coming_soon", "message": "Coming to your country soon.", "notify_me": True}):
            r = ExchangeAssist(self.p, X.M, "u-owner", "u-owner").do("d1", "u-owner", "owner", "exchange_request", frm="USD", to="EUR", amount=100000)["prepared"]
        self.assertEqual((r["price"], r["waits"][0]["why"]), (None, "coming_soon"))
        for bad in (0, -5, 1.5, True):
            with self.assertRaises(ValueError): self.ask(amount=bad)
        self.assertNotIn("prepared", self.ask(role="cashier")); self.assertNotIn("prepared", self.ask(online=False))


for _n in [n for n in dir(X.Cloud) if n.startswith("test_") and n not in vars(Helper)]: setattr(Helper, _n, None)          # they run in tests/test_exchange_cloud.py
