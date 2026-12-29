"""Two word packs that several pages share never use one key for two different texts: a page that carries both would show one of them in the
wrong place (found 29 December 2026: "Track an order" on LynkKiosk read "What was checked", and an order in LynkMarket was headed "First
character of the number")."""
import glob, json, os, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# Found the same day in other sessions' packs and told to Lynk Build M; a row leaves this list in the change that renames it. Never add one.
STILL = {("office", "portal"): {"pt_ok_accepted", "pt_sample_on", "pt_statement", "pt_why_amount", "pt_why_currency", "pt_why_date", "pt_why_expired", "pt_why_not_in", "pt_why_not_yours", "pt_why_own", "pt_why_reason", "pt_why_twice"},
         ("office", "people"): {"pp_yes", "pp_new", "pp_back", "pp_d_day"}, ("office", "tracking"): {"tl_waiting"}, ("office", "shell"): {"ex_none"}, ("pos", "shell"): {"offline"}}


def clashes():
    seen, out = {}, {}
    for f in sorted(glob.glob(os.path.join(ROOT, "web", "*", "strings.en.json"))):
        pack = os.path.basename(os.path.dirname(f))
        with open(f, encoding="utf-8") as h: words = json.load(h)
        for k, v in words.items():
            if k.startswith("_"): continue
            for other, text in seen.get(k, []):
                if text != v: out.setdefault(tuple(sorted((pack, other))), set()).add(k)
            seen.setdefault(k, []).append((pack, v))
    return out


class WordsSharedOnce(unittest.TestCase):
    def test_one_key_has_one_text(self):
        new = {pair: sorted(keys - STILL.get(pair, set())) for pair, keys in clashes().items()}
        self.assertEqual({p: k for p, k in new.items() if k}, {}, "rename the key of the newer pack")


if __name__ == "__main__": unittest.main()
