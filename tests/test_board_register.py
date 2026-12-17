"""LynkStat's board pack (enterprise build step 9, Johnny's STA-01): catalog/board.v1.json is sound, its TypeScript copy is current,
every section the requirement names has its figures, every figure reconciles through its source's own report, every word of the pages
exists (with a definition for every figure), the rules that keep the pack honest are written down, and the engine never brings in
another service's engine as running code."""
import json
import os
import re
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import board_register  # noqa: E402

REG = json.load(open(os.path.join(ROOT, "catalog", "board.v1.json"), encoding="utf-8"))
OFFICE = json.load(open(os.path.join(ROOT, "web", "office", "strings.en.json"), encoding="utf-8"))
WORK = json.load(open(os.path.join(ROOT, "web", "work", "strings.en.json"), encoding="utf-8"))
SRC = os.path.join(ROOT, "ts", "src")
PAGES = ("stat_board", "stat_model", "stat_ask", "crm_dashboards")


def imports(name):
    text = open(os.path.join(SRC, name), encoding="utf-8").read()
    return {m.group(2) for m in re.finditer(r'^import (type )?[^;]*? from "\./([a-z0-9.]+)\.js";', text, re.M) if not m.group(1)}


class BoardRegister(unittest.TestCase):
    def test_register_has_no_problems(self):
        self.assertEqual(board_register.problems(REG), [])

    def test_typescript_copy_is_current(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "board_register.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_the_problems_are_caught(self):
        bad = json.loads(json.dumps(REG))
        bad["pack"]["approve"].append("staff"); bad["pack"]["read_draft"].append("board"); bad["privacy"]["min_group"] = 3
        bad["metrics"]["revenue"]["check"] = "crm_forecast"
        found = board_register.problems(bad)
        for w in ("staff never approve", "the board reads issued packs only", "groups below 5 are hidden", "revenue: every figure reconciles through its source's own report"):
            self.assertIn(w, found)

    def test_board_never_prepares_and_staff_never_see(self):
        p = REG["pack"]
        for k in ("prepare", "approve", "read_draft", "read_issued"):
            self.assertNotIn("staff", p[k])
        self.assertNotIn("board", p["prepare"] + p["approve"] + p["read_draft"])
        self.assertIn("board", p["read_issued"])

    def test_every_word_of_the_pages_exists(self):
        text = open(os.path.join(SRC, "boardview.ts"), encoding="utf-8").read() + open(os.path.join(SRC, "boardlive.ts"), encoding="utf-8").read()
        same = dict(re.findall(r'(bd_[a-z0-9_]+): "([a-z0-9]+_[a-z0-9_]+)"', text))
        for k in set(re.findall(r'"(bd_[a-z0-9_]+)"', text)) - set(same):
            self.assertIn(k, OFFICE, k)
        for k, v in same.items():
            self.assertNotIn(k, OFFICE, f"{k} reuses {v}, so it is never written twice")
            self.assertIn(v, {**OFFICE, **WORK}, v)
        families = {"bd_sec_": REG["sections"], "bd_src_": REG["sources"], "bd_st_": REG["pack"]["states"], "bd_cmp_": REG["compare"], "bd_unit_": REG["units"],
                    "bd_m_": list(REG["metrics"]), "bd_def_": list(REG["metrics"]), "bd_check_": sorted({m["check"] for m in REG["metrics"].values()}),
                    "bd_did_": ["prepare", "refresh", "submit", "approve", "send_back", "issue", "view", "reproduce", "ask"], "bd_risk_": ["contraction", "churn"]}
        for p, vals in families.items():
            for v in vals:
                self.assertTrue(p + v in OFFICE or p + v in same, p + v)
        for page in PAGES:
            self.assertIn(f"of_page_{page}", OFFICE)
            self.assertIn(f"bd_rule_{page}", OFFICE)

    def test_the_engine_is_standalone(self):
        self.assertFalse(imports("boardlive.ts") - {"board.generated", "books", "stats", "sha256"}, "the engine brings in only its register, whole-number arithmetic, the measure formulas and the fingerprint")


if __name__ == "__main__":
    unittest.main()
