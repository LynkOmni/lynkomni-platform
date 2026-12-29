"""No register holds the same thing twice: two branches joined side by side can leave an old copy of a row beside the new one,
and then one reader takes the first and another the last (found on the Business menu, 24 December 2026)."""
import collections
import glob
import json
import os
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


# a list that is an order of turns, where the same word comes back on purpose
TURNS = {"/crux/careful_by"}      # catalog/rian.v1.json: which model looks first, second and third


def doubles(value, path=""):
    """Every list of rows in which an id, service or key comes twice, and every list of words with a word twice."""
    found = []
    if isinstance(value, dict):
        for k, v in value.items():
            found += doubles(v, path + "/" + k)
    elif isinstance(value, list):
        if value and all(isinstance(x, dict) for x in value):
            for name in ("old", "id", "service", "key"):      # two old names may lead to one new name (catalog/names.v1.json now_called)
                names = [x.get(name) for x in value]
                if all(isinstance(n, str) for n in names):
                    found += [f"{path} {name} {n}" for n, c in collections.Counter(names).items() if c > 1]
                    break
        elif value and path not in TURNS and all(isinstance(x, str) for x in value):
            found += [f"{path} {n}" for n, c in collections.Counter(value).items() if c > 1]
        for i, v in enumerate(value):
            found += doubles(v, f"{path}[{i}]")
    return found


class NoDoubles(unittest.TestCase):
    def test_every_register_holds_each_row_once(self):
        for f in sorted(glob.glob(os.path.join(ROOT, "catalog", "*.json")) + glob.glob(os.path.join(ROOT, "providers", "*.json"))):
            keys = []

            def pairs(p):
                keys.extend(k for k, c in collections.Counter(k for k, _ in p).items() if c > 1)
                return dict(p)
            with open(f, encoding="utf-8") as fh:
                value = json.load(fh, object_pairs_hook=pairs)
            self.assertEqual(([], []), (keys, doubles(value)), os.path.basename(f))

    def test_a_double_is_found(self):
        self.assertEqual(["/m service a"], doubles({"m": [{"service": "a"}, {"service": "a", "x": 1}]}))
        self.assertEqual(["/w b"], doubles({"w": ["b", "b"]}))


if __name__ == "__main__":
    unittest.main()
