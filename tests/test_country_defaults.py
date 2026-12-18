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
PY_ALLOWED = {
    "core/assist_trust.py": "a docstring that shows the shape of a part, not a value used",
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

    def test_no_typed_fallback_in_python_or_on_device_pages(self):
        """The Python reference and every emulator page follow the same rule: a fallback is a named constant or comes from the
        country pack (core/regions.py business_currency), and an exchange rate is never assumed to be 1."""
        py = re.compile(r'(\bor|\?\?|\|\|)\s*"[A-Z]{3}"|"currency":\s*"[A-Z]{3}"')
        one = re.compile(r'\?\?\s*1\)')
        found = []
        for top in ("core", "services", "identity", "people", "merchant"):
            for dirpath, _, files in os.walk(os.path.join(ROOT, top)):
                for f in files:
                    if f.endswith(".py"):
                        rel = os.path.relpath(os.path.join(dirpath, f), ROOT)
                        for i, line in enumerate(open(os.path.join(dirpath, f), encoding="utf-8"), 1):
                            if py.search(line) and rel not in PY_ALLOWED:
                                found.append(f"{rel}:{i}")
        emu = os.path.join(ROOT, "web", "emulators")
        for d in sorted(os.listdir(emu)):
            app = os.path.join(emu, d, "app.ts")
            if os.path.isfile(app):
                for i, line in enumerate(open(app, encoding="utf-8"), 1):
                    if "DATA.fx" in line and one.search(line):
                        found.append(f"web/emulators/{d}/app.ts:{i}")
        self.assertEqual(found, [], "use business_currency, the named constants or fxEstimate instead")

    def test_no_rate_is_never_a_guess(self):
        from core.money import FX, NoRate
        fx = FX()
        with self.assertRaises(NoRate):
            fx.convert(500, "USD", "XAF")
        self.assertIsNone(fx.try_convert(500, "USD", "XAF"))
        self.assertEqual(fx.into(500, "USD", "XAF"), (500, "USD"), "a US dollar price stays in US dollars")
        self.assertEqual(fx.into(500, "USD", "RWF"), (7250, "RWF"))
        from core.regions import business_currency
        self.assertEqual(business_currency(None, "cm"), "XAF")
        self.assertEqual(business_currency("EUR", "CM"), "EUR")

    def test_a_business_in_cameroon_is_billed_and_reported_without_a_guess(self):
        import os as _os
        _os.environ.pop("LYNK_MODE", None)
        from services.platform import Platform
        p = Platform(); p.register("cm1", "CM"); p.register("rw1", "RW")
        p.billing.set_plan("cm1", "lynkbooking", "max")
        b = p.billing.bill("cm1")
        self.assertEqual(b["currency"], "USD", "no XAF rate yet: LynkOmni's own bill stays in the price list's US dollars")
        self.assertGreater(b["total_minor"], 0)
        p.billing.set_plan("rw1", "lynkbooking", "max")
        self.assertEqual(p.billing.bill("rw1")["currency"], "RWF", "a known rate bills in the business's own money")
        p.control.record_revenue("cm1", "test:fee", 1000, "XAF", "CM")
        row = [r for r in p.control.revenue(by="stream") if r["group"] == "test:fee"][0]
        self.assertEqual(row["usd_minor"], 0)
        self.assertEqual(row["not_converted"], {"XAF": 1000}, "an amount with no rate is kept apart, never converted")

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

    def test_sample_rates_come_from_the_one_placeholder_table(self):
        """Samples never type a rate such as 1.10 or 1.08: they read ts/src/samplefx.ts, which reads the table written from
        core/money.py USD_RATES (tools/fx_sample.py), and leave a part out where no rate is known (v0.209.4)."""
        import subprocess, sys, re
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "fx_sample.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        for name in ("trsview.ts", "cashview.ts", "invview.ts"):
            src = open(os.path.join(ROOT, "ts", "src", name), encoding="utf-8").read()
            self.assertIn("sampleQuote(", src, name)
            self.assertIsNone(re.search(r"rate: \{ num: \d[\d_]*, den: \d", src), f"{name} types a sample rate")
            self.assertNotIn('"raw:1.1', src, name)


if __name__ == "__main__":
    unittest.main()
