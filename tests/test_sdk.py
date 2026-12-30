"""LynkSDK (build section 11): the kits are written from the registers, need nothing else, and are given out exactly as they were tested."""
import hashlib, json, os, re, subprocess, sys, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, ROOT)
from core import api_fields as F, developers as D, practice as P
from tools import sdk_kits as S

read = lambda *p: open(os.path.join(ROOT, *p), encoding="utf-8").read()


class Kits(unittest.TestCase):
    def test_the_kits_and_their_copies_are_current(self): self.assertEqual(subprocess.run([sys.executable, "tools/sdk_kits.py", "--check"], cwd=ROOT).returncode, 0)
    def test_every_kind_of_record_an_api_has_is_in_the_kits(self):
        want = {(a["id"], s.rsplit(".", 1)[0]) for a in D.APIS.values() for s in a["scopes"] if P.kind_of(f"{a['id']}:{s}") and not s.endswith((".events", ".check"))}
        self.assertEqual(want - {(a, n) for a, r in S.T.items() for n in r}, set()); self.assertEqual([S.T["accounting"]["reports"], S.T["invoicing"]["invoices"], S.T["projects"]["tasks"], S.T["pos"]["sales"]], ["r", "lgm", "lgmc", "lg"])
    def test_a_kit_needs_nothing_else(self):
        own = {"go": r'^\t"([^"]+)"$', "java": r"^import (?:static )?([\w.]+)", "javascript": r'from "([^"]+)"', "python": r"^(?:import|from) (.+?)(?: import .*)?$", "ruby": r'^require "([^"]+)"', "php": r"^(?:require|include)\S* (.*)$", "csharp": r"^using ([\w.]+);"}; ok = {"go": lambda x: "." not in x.split("/")[0], "java": lambda x: x.startswith("java."), "javascript": lambda x: x.startswith("node:"), "python": lambda x: all(y.strip().split(".")[0] in sys.stdlib_module_names for y in x.split(",")), "ruby": lambda x: x in ("json", "net/http", "openssl", "securerandom"), "php": lambda x: False, "csharp": lambda x: x.startswith("System")}
        for k in S.K["kits"]:
            for x in re.findall(own[k["id"]], read("sdk", "kits", k["id"], k["files"][0]), re.M): self.assertTrue(ok[k["id"]](x), (k["id"], x))
            for f in k["files"]: self.assertLess(len(read("sdk", "kits", k["id"], f).encode()), 80_000, f)                       # raised from 75,000 on 29 December 2026 for a proxy, a watcher and one-call settings in every kit
    def test_each_new_version_is_among_what_changed(self): self.assertEqual(S.K["kit_versions"][-1], S.K["kit_version"]); since = json.loads(read("contract", "vectors", "devdocs-since.v1.json")); self.assertTrue(all(f"kit:{k['id']} {v}" in json.dumps(since) for k in S.K["kits"] for v in S.K["kit_versions"]))
    def test_what_is_given_out_has_its_mark(self):
        marks = dict(reversed(l.split("  ")) for l in read("web", "site", "developers", "sdks", "sha256.txt").splitlines())
        self.assertEqual(marks, {f"{k['id']}/{f}": hashlib.sha256(read("sdk", "kits", k["id"], f).encode()).hexdigest() for k in S.K["kits"] for f in k["files"]})
    def test_the_words_the_kits_retry_on_are_the_apis_own(self):
        codes = D.REG["errors"]; self.assertEqual([c for c in S.K["never_retry_codes"] + S.K["retry_codes"] if c not in codes], []); self.assertEqual([c for c in S.K["never_retry_codes"] if codes[c][0] not in S.K["retry_status"]], []); self.assertEqual(sorted(codes[c][0] for c in codes if codes[c][0] >= 500 and codes[c][0] not in S.K["retry_status"]), [])
        self.assertEqual(F.problems(), []); self.assertEqual(S.N["TOLERANCE_S"], D.REG["webhooks"]["tolerance_s"])


if __name__ == "__main__": unittest.main()
