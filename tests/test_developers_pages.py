"""LynkDev's pages (build section 11): one view on one engine, the same rules in both languages, every word there, and every page with its way in."""
import json, os, re, subprocess, sys, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)


def read(*p):
    with open(os.path.join(ROOT, *p), encoding="utf-8") as f: return f.read()


PAGES = ["dev_apps", "dev_keys", "dev_requests", "dev_try", "dev_places", "dev_record", "dev_agents", "dev_rules", "dev_file", "dev_notices", "dev_usage", "dev_docs", "hub_show", "hub_find", "hub_mine", "dev_connected"]


class DeveloperPages(unittest.TestCase):
    def test_shared_cases_are_current(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "developers_vectors.py"), "--check"], cwd=ROOT, capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_the_engine_stands_alone(self):
        for f in ("devlive.ts", "devrules.ts", "devplaces.ts"):
            got = set(re.findall(r'^import (?!type)[^;]*from "\./([^"]+)\.js"', read("ts", "src", f), re.M))
            self.assertEqual(got - {"developers.generated", "devrules", "devplaces", "devfields", "sha256"}, set(), f)

    def test_every_page_is_registered_and_drawn_only_by_the_shared_view(self):
        view = read("ts", "src", "devview.ts"); lists = read("ts", "src", "officepages.ts"); nav = read("catalog", "business-app.v1.json")
        for p in PAGES:
            self.assertIn(f'"{p}"', view); self.assertIn(p, lists + view); self.assertIn("developers", nav)
        for page in ("merchant-phone", "owner-web"):
            self.assertNotIn('class="dp-', read("web", "emulators", page, "app.ts"))

    def test_every_word_the_page_can_ask_for_exists(self):
        en = json.loads(read("web", "office", "strings.en.json"))
        live = read("ts", "src", "devlive.ts") + read("ts", "src", "devrules.ts")
        errors = json.loads(read("catalog", "developers.v1.json"))["errors"]
        need = {f"dp_rule_{p}" for p in PAGES} | {f"of_page_{p}" for p in PAGES} | {f"dp_x_{c}" for c in (errors if isinstance(errors, dict) else [e["id"] for e in errors])}
        need |= {f"dp_why_{w}" for w in re.findall(r'why: "([a-z_]+)"', live + read("ts", "src", "devauto.ts"))} | {f"dp_why_{w}" for w in re.findall(r'"(rule_[a-z]+)"', read("ts", "src", "devauto.ts")) if w != "rule_day"}
        need |= {f"dp_{w}" for w in re.findall(r'"dp_([a-z0-9_]+)"', read("ts", "src", "devview.ts"))}
        hub, reg = read("ts", "src", "hubview.ts"), json.loads(read("catalog", "hub.v1.json")); need |= set(re.findall(r'"(hb_[a-z0-9_]+)"', hub)) - {"hb_group", "hb_kind", "hb_give", "hb_say", "hb_why"}
        need |= {f"hb_kind_{k}" for k in reg["kinds"]} | {f"hb_q_{q}" for q in reg["people"]["questions"]} | {f"hb_r_{r}" for r in reg["reports"]} | {f"hb_g_{g['id']}" for g in json.loads(read("catalog", "navigation.v1.json"))["groups"]} | {f"hb_risk_{r}" for r in ("low", "middle", "high")}
        self.assertEqual(sorted(k for k in need if k not in en), [])

    def test_a_key_or_secret_is_never_kept_on_the_device(self):
        self.assertNotIn("keepValue", read("ts", "src", "devview.ts") + read("ts", "src", "devlive.ts"))

    def test_on_beside_a_state_says_switched_on(self):
        """English writes "On" for a day and for a switch; in other languages these are two words."""
        import glob, json
        here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        for f in glob.glob(os.path.join(here, "web", "office", "i18n", "*.json")):
            with open(f, encoding="utf-8") as a, open(f.replace("office", "permissions"), encoding="utf-8") as b: self.assertEqual(json.load(a)["texts"]["ag_state_on"], json.load(b)["texts"]["pm_on"], f)


if __name__ == "__main__":
    unittest.main()
