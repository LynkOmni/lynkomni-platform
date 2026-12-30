"""LynkRian calls things by the same names as LynkOmni's own screens, for every trade and in every finished language (improvement 11)."""
import json, os, subprocess, sys, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import rian_trades as W, rian_zap  # noqa: E402
from tools import rian_trades as T  # noqa: E402


class RianTrades(unittest.TestCase):
    def test_every_word_is_the_word_of_its_screen_in_every_language(self):
        self.assertEqual(0, subprocess.run([sys.executable, "tools/rian_trades.py", "--check"], cwd=ROOT).returncode)
        for lang in T.langs():
            with open(os.path.join(ROOT, "web", "rian", "i18n", lang + ".json"), encoding="utf-8") as f:
                have = {k: v for k, v in json.load(f)["texts"].items() if k.startswith("rn_w_")}
            self.assertEqual(T.words(lang), have, f"{lang}: run python3 tools/rian_trades.py --words FOLDER and claude_packs.py rian FOLDER")

    def test_every_trade_of_the_quick_starts_has_a_list_and_every_word_is_used(self):
        trades = {t for r in rian_zap.ZAP["tasks"]["ready"] for t in r["trades"]} - {"all"}
        self.assertEqual(set(), trades - set(W.TRADES["trades"]))
        used = {x for l in W.TRADES["trades"].values() for x in l}
        self.assertEqual(used, set(W.TRADES["terms"]))
        self.assertTrue(all(len(l) == len(set(l)) <= W.TRADES["words_max"] for l in W.TRADES["trades"].values()))

    def test_one_word_never_stands_for_two_things_of_a_trade_in_the_main_languages(self):
        for lang in ("fr", "es", "pt", "de", "it", "ar"):
            w = T.words(lang)
            for trade, terms in W.TRADES["trades"].items():
                said = [w["rn_w_" + x] for x in terms]
                self.assertEqual(len(said), len(set(said)), f"{lang} {trade}: {said}")

    def test_nothing_is_added_in_english_or_without_a_trade(self):
        self.assertEqual("", W.tell("shop", "en", str))
        self.assertEqual("", W.tell("none", "fr", str))


if __name__ == "__main__":
    unittest.main()
