"""Finds that returned nothing (MENU ORDER part 6 point 19; owner 2026-12-18, project doc claude/lynkomni-menu-order.md).

When a menu's or drop-down's Find box finds nothing, a device counts the word typed (lowered, trimmed) by language and sends only
the totals for the day: never who typed it, the account, the device or the place. LynkOmni staff see a word only once it has been
looked for 5 times or more (catalog/navigation.v1.json menu_order finds_min_group), and use it to add other words and better plain
words."""
import json, os, unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
_MO = json.load(open(os.path.join(ROOT, "catalog", "navigation.v1.json"), encoding="utf-8"))["menu_order"]
MIN = _MO["finds_min_group"]
_LANGS = set(json.load(open(os.path.join(ROOT, "design", "fonts", "scripts.v1.json"), encoding="utf-8"))["languages"])


def _word(w):
    w = unicodedata.normalize("NFC", str(w)).strip().lower()
    return " ".join(w.split())[:40]


class MenuFinds:
    def __init__(self):
        self.days = {}

    def receive(self, day, counts):
        """Add a device's totals for one day: {language: {word: count}}. Unknown languages, empty words, anything with an @ or a
        run of 5 or more digits (which could be a contact or a number someone keeps private) and counts that are not whole and
        positive are dropped."""
        if not (isinstance(day, str) and len(day) == 10):
            raise ValueError("day must be YYYY-MM-DD")
        box = self.days.setdefault(day, {})
        kept = 0
        for lang, words in counts.items():
            if lang not in _LANGS or not isinstance(words, dict):
                continue
            for w, n in words.items():
                w = _word(w)
                digits = max((len(r) for r in "".join(c if c.isdigit() else " " for c in w).split()), default=0)
                if not w or "@" in w or digits >= 5 or not isinstance(n, int) or isinstance(n, bool) or n <= 0:
                    continue
                box.setdefault(lang, {})[w] = box.get(lang, {}).get(w, 0) + n
                kept += 1
        return kept

    def report(self, since=None):
        """Totals by language and word over the days from since (inclusive), only from 5 up, most looked for first."""
        tot = {}
        for day, box in self.days.items():
            if since is None or day >= since:
                for lang, words in box.items():
                    for w, n in words.items():
                        tot[(lang, w)] = tot.get((lang, w), 0) + n
        rows = [{"language": l, "word": w, "finds": n} for (l, w), n in tot.items() if n >= MIN]
        return sorted(rows, key=lambda r: (-r["finds"], r["language"], r["word"]))
