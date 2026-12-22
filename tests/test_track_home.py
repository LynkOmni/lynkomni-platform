"""The Track home (TRACKING UPDATE 72.3; section 7 row 72.9): the register agrees with the trackers and the address map, the list's
order, and nothing waits on the person without a button."""
import json, os, subprocess, sys, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import track_home as T  # noqa: E402

NOW = 1_797_900_000


def load(name):
    with open(os.path.join(ROOT, "catalog", name), encoding="utf-8") as f:
        return json.load(f)


def item(ref, kind="order", step="placed", **more):
    return {"ref": ref, "kind": kind, "step": step, "ended": False, "late": False, "eta": None, "at": NOW - 60, "inside": False, "child_kinds": [], **more}


class TrackHome(unittest.TestCase):
    def refs(self, items, group, **kw):
        return [r["ref"] for r in T.home(items, NOW, **kw)["groups"][group]]

    def test_the_register_agrees_with_the_trackers_and_the_address_map(self):
        self.assertEqual(T.problems(load("tracking.v1.json"), load("addresses.v1.json")["account_paths"]), [])

    def test_generated_files_are_current(self):
        subprocess.run([sys.executable, os.path.join(ROOT, "tools", "track_home_vectors.py"), "--check"], check=True)

    def test_every_button_has_its_words(self):
        with open(os.path.join(ROOT, "web", "tracking", "strings.en.json"), encoding="utf-8") as f:
            words = json.load(f)
        for key in list(T.HOME["acts"].values()) + ["th_needs_you", "th_earlier", "th_next", "th_all"]:
            self.assertIn(key, words)

    def test_late_first_then_the_soonest_promise_then_the_newest(self):
        rows = [item("old", at=NOW - 900), item("new"), item("soon", eta=NOW + 600), item("later", eta=NOW + 6000), item("late", late=True, eta=NOW - 60)]
        self.assertEqual(self.refs(rows, "in_progress"), ["late", "soon", "later", "new", "old"])

    def test_a_download_that_is_ready_waits_for_the_person_and_then_leaves(self):
        ready = item("d", "data_request", "ready_to_download", ended=True)
        self.assertEqual(self.refs([ready], "needs_you"), ["d"])
        gone = dict(ready, at=NOW - 31 * T.DAY)
        self.assertEqual(sum(len(g) for g in T.home([gone], NOW)["groups"].values()), 0)

    def test_what_ended_lately_is_listed_newest_first_and_capped(self):
        done = [item(f"e{i:02}", step="delivered", ended=True, at=NOW - i * 3600) for i in range(25)]
        got = self.refs(done, "earlier")
        self.assertEqual((got[0], len(got)), ("e00", T.HOME["earlier_max"]))

    def test_the_filter_shows_one_kind_and_an_unknown_kind_shows_all(self):
        rows = [item("o"), item("r", "repair", "received")]
        self.assertEqual(T.home(rows, NOW)["kinds"], ["order", "repair"])
        self.assertEqual(self.refs(rows, "in_progress", kind="repair"), ["r"])
        self.assertEqual(len(self.refs(rows, "in_progress", kind="nothing")), 2)
        self.assertEqual(T.home(rows[:1], NOW)["kinds"], [], "one kind needs no filter")


if __name__ == "__main__":
    unittest.main()
