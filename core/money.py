"""Money is integer minor units + currency code. Never use floats for money."""
import json, os
from decimal import Decimal, ROUND_HALF_EVEN

# Decimals per currency come from the contract's currency list (contract/currencies.v1.json), the one source shared by every language.
with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "contract", "currencies.v1.json"), encoding="utf-8") as _f:
    CURRENCIES = json.load(_f)["decimals"]
# PLACEHOLDER units per 1 USD. Replace with a live FX provider before real use.
USD_RATES = {"USD": "1", "RWF": "1450", "KES": "129", "UGX": "3700", "TZS": "2600",
             "NGN": "1500", "GHS": "12", "INR": "84", "AED": "3.6725", "EUR": "0.92"}

def to_minor(amount, cur):
    return int((Decimal(str(amount)) * Decimal(10) ** CURRENCIES[cur]).quantize(Decimal(1), ROUND_HALF_EVEN))

def fmt(minor, cur):
    d = CURRENCIES[cur]
    return f"{cur} {Decimal(minor) / Decimal(10) ** d:,.{d}f}"

# When nothing is known about a business (no profile, no country), amounts fall back to this one named currency. Everything else
# starts from the business's own country (core/regions.py pack currency); never type a currency in its place (tests/test_country_defaults.py).
FALLBACK_CURRENCY = "USD"


class NoRate(LookupError):
    """No exchange rate is known for a currency. Money is never converted by guess: the caller shows or charges it another honest way."""


class FX:
    """Swap `rates` for a live provider; the interface stays the same. A currency without a rate is never guessed:
    convert() raises NoRate, try_convert() gives None, and into() keeps an amount fixed in US dollars in US dollars."""
    def __init__(self, rates=None):
        self.rates = {k: Decimal(v) for k, v in (rates or USD_RATES).items()}
    def has(self, cur):
        return cur in self.rates
    def convert(self, minor, src, dst):
        if src == dst:
            return minor
        for c in (src, dst):
            if c not in self.rates:
                raise NoRate(f"no exchange rate is known for {c}")
        usd = (Decimal(minor) / Decimal(10) ** CURRENCIES[src]) / self.rates[src]
        return to_minor(usd * self.rates[dst], dst)
    def try_convert(self, minor, src, dst):
        """The converted amount, or None when a rate is missing."""
        try:
            return self.convert(minor, src, dst)
        except NoRate:
            return None
    def into(self, minor, src, dst):
        """(amount, currency): the amount in dst when a rate is known, otherwise unchanged in src. A price fixed in US dollars is
        then charged in US dollars rather than at a made-up rate."""
        got = self.try_convert(minor, src, dst)
        return (minor, src) if got is None else (got, dst)
