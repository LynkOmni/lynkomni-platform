"""A business's settings start in its own country (owner, 18 December 2026): its currency and time zone come only from the
country list through ts/src/glcore.ts (glCountryDefaults, businessCurrency, LiveBooks.startIn). No code falls back to a currency
or time zone typed for it (any currency code, or "UTC") except the places listed here with their reason, and no page's
sample data types a currency: samples are in the business's own currency, or a supplier's in its own country's."""
import json
import os
import re
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "ts", "src")
FALLBACK = re.compile(r'(\?\?|\|\|)\s*"([A-Z]{3}|UTC)"')
SAMPLE = re.compile(r'currency: "[A-Z]{3}"')
ALLOWED = {
    "footer.ts": "the footer clock when a page has no country pack at all",
}


class CountryDefaults(unittest.TestCase):
    def test_no_typed_fallback_currency_or_time_zone(self):
        found = []
        for name in sorted(os.listdir(SRC)):
            if not name.endswith(".ts") or name.endswith(".generated.ts") or name in ALLOWED:
                continue
            for i, line in enumerate(open(os.path.join(SRC, name), encoding="utf-8"), 1):
                if FALLBACK.search(line):
                    found.append(f"{name}:{i}")
        self.assertEqual(found, [], "ask glcore businessCurrency or glCountryDefaults instead of typing a currency or UTC")

    def test_no_page_types_a_sample_currency(self):
        found = []
        for name in sorted(os.listdir(SRC)):
            if name.endswith("view.ts") or name.endswith("page.ts"):
                for i, line in enumerate(open(os.path.join(SRC, name), encoding="utf-8"), 1):
                    if SAMPLE.search(line):
                        found.append(f"{name}:{i}")
        self.assertEqual(found, [], "a sample is in the business's own currency (handed in) or its country's (glCountryDefaults)")

    def test_every_country_with_a_known_currency_has_its_defaults(self):
        listed = json.load(open(os.path.join(ROOT, "contract", "countries.v1.json"), encoding="utf-8"))["countries"]
        decimals = json.load(open(os.path.join(ROOT, "contract", "currencies.v1.json"), encoding="utf-8"))["decimals"]
        gen = open(os.path.join(SRC, "gl.generated.ts"), encoding="utf-8").read()
        money = json.loads(re.search(r'"country_money":(\{.*?\})', gen).group(1))
        for code, v in listed.items():
            if v.get("currency") in decimals:
                self.assertEqual(money.get(code, [None])[0], v["currency"], code)
        self.assertEqual(money["CM"], ["XAF", "Africa/Douala"])

    def test_the_books_start_in_the_country(self):
        acc = open(os.path.join(SRC, "accview.ts"), encoding="utf-8").read()
        self.assertGreaterEqual(acc.count("startIn(this.c.country?.()"), 2)
        self.assertIn("this.books.startIn(c.country?.()", acc)


if __name__ == "__main__":
    unittest.main()
