"""The licensed crypto exchange a business is referred to (services/catalog.py crypto_exchange; provider item catalog_crypto_exchange).

Referral only: LynkOmni never trades, holds coins or money, sets a price or promises one. The exchange sells to the person on its own
page, checks who they are, takes the payment itself and sends the coins to the person's own wallet. For that reason an exchange whose
interface converts the key holder's own balance does not fit this slot: LynkOmni would be the one holding the money.

Rules every adapter keeps: a price is the exchange's own, told with every fee and the whole sum before the person goes on, and only when
the parts add up exactly; coin amounts stay the text the exchange wrote, never a float; no name, wallet address or contact is ever put in
the link; only the exchange's own answer says a purchase is completed or failed; the service stays "Coming to your country soon." until
an exchange licensed there is signed.
"""
import base64
import hashlib
import hmac
import re
import urllib.parse


class CryptoExchange:
    def quote(self, coin, currency, amount_minor):
        """{"ok", "coin_amount", "price", "fees_minor", "total_minor", "currency", "expires_at"}"""
        raise NotImplementedError

    def hand_over(self, order_id, coin, currency, amount_minor, language="en"):
        """{"ok", "url"}: the exchange's own page, where the person signs in, pays and gives their own wallet"""
        raise NotImplementedError

    def result(self, order_id):
        """"pending", "completed" or "failed", or None when the exchange did not answer"""
        raise NotImplementedError


class SandboxCryptoExchange(CryptoExchange):
    """SANDBOX: a labelled sample. It opens no page and never says a purchase went through."""
    def quote(self, coin, currency, amount_minor):
        return {"ok": True, "coin_amount": "1", "price": "sample", "fees_minor": 0, "total_minor": amount_minor, "currency": currency, "expires_at": None, "practice": True}

    def hand_over(self, order_id, coin, currency, amount_minor, language="en"):
        return {"ok": True, "url": None, "practice": True}

    def result(self, order_id):
        return "pending"


def signed_link(page, params, secret):
    """The exchange's published rule: HMAC-SHA256 of the whole query, its question mark included, in base64, added last."""
    q = "?" + urllib.parse.urlencode(params, quote_via=urllib.parse.quote)
    return page + q + "&signature=" + urllib.parse.quote(base64.b64encode(hmac.new(secret.encode(), q.encode(), hashlib.sha256).digest()).decode(), safe="")


class ConnectedCryptoExchange(CryptoExchange):
    """The connector for an exchange that sells to the person on its own page (providers/connectors.v1.json moonpay). Off until its
    ledger entry is signed for the country."""
    PAGES = {"test": "https://buy-sandbox.moonpay.com/", "live": "https://buy.moonpay.com/"}

    def __init__(self, connection):
        self.c = connection

    @staticmethod
    def _asked(coin, currency, amount_minor):
        from core.money import CURRENCIES
        return bool(re.fullmatch(r"[a-z0-9_]{2,24}", coin or "")) and currency in CURRENCIES and type(amount_minor) is int and amount_minor > 0

    def quote(self, coin, currency, amount_minor):
        from providers.connect import minor_exact
        if not self._asked(coin, currency, amount_minor):
            return {"ok": False, "reason": "not_asked_right"}
        r = self.c.run("quote", key=f"{coin}{currency}{amount_minor}", coin=coin, currency=currency, amount_minor=amount_minor)
        if r["state"] != "sent":
            return {"ok": False, "reason": "not_sold_here" if r["http"] in (400, 404) else "partner_down"}
        a = r.get("answer") or {}
        parts = [minor_exact(a.get(k, 0), currency) for k in ("baseCurrencyAmount", "feeAmount", "extraFeeAmount", "networkFeeAmount")]; total = minor_exact(a.get("totalAmount"), currency)
        got = str(a.get("quoteCurrencyAmount") or "")
        if None in parts or total is None or sum(parts) != total or parts[0] != amount_minor or not re.fullmatch(r"\d+(\.\d+)?", got):
            return {"ok": False, "reason": "price_does_not_add_up"}                # never shown when a fee cannot be told exactly
        return {"ok": True, "coin_amount": got, "price": str(a.get("quoteCurrencyPrice") or ""), "fees_minor": total - parts[0], "total_minor": total, "currency": currency, "expires_at": a.get("expiresAt")}

    def hand_over(self, order_id, coin, currency, amount_minor, language="en"):
        from providers.connect import major_string
        if not self._asked(coin, currency, amount_minor) or not re.fullmatch(r"[A-Za-z0-9-]{8,64}", order_id or ""):
            return {"ok": False, "reason": "not_asked_right"}
        return {"ok": True, "url": signed_link(self.PAGES[self.c.env], {"apiKey": self.c._key("publishable_key"), "currencyCode": coin, "baseCurrencyCode": currency.lower(),
                "baseCurrencyAmount": major_string(amount_minor, currency), "lockAmount": "true", "externalTransactionId": order_id, "language": language}, self.c._key("secret_key"))}

    def result(self, order_id):
        """The exchange does not promise one purchase per order (a person may try again after a refusal): one that went through decides."""
        r = self.c.run("find", key=order_id, order=order_id)
        if r["state"] != "sent" or not isinstance(r.get("answer"), list):
            return None
        got = [x.get("status") for x in r["answer"] if x.get("externalTransactionId") == order_id]
        return "completed" if "completed" in got else ("failed" if got and all(s == "failed" for s in got) else "pending")
