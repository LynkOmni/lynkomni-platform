"""LynkChat's CHAT register (locked by the owner on 25 December 2026; catalog/chat-world.v1.json): the 75 improvements, the locked
numbers, the plan limits, which files each engine may bring in, and the honest words about security."""
import json
import os
import re
import subprocess
import sys
import unittest

from services import billing

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "ts", "src")
with open(os.path.join(ROOT, "catalog", "chat-world.v1.json"), encoding="utf-8") as _f:
    REG = json.load(_f)
ENGINES = ("chatreach", "chatdeal", "chatgroup", "chattrust", "chatteam", "chatlook", "chatexact")


def read(name):
    with open(os.path.join(SRC, name), encoding="utf-8") as f:
        return f.read()


class ChatWorld(unittest.TestCase):
    def test_register_is_current(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "chat_world_register.py"), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout)

    def test_every_improvement_says_where_it_stands(self):
        for i in REG["improvements"]:
            m = re.match(r"(chat\w+)\.ts ", i["where"])
            if i["state"] in ("screen", "engine") and m:
                text = read(m.group(1) + ".ts")
                names = re.findall(r"\b[a-z]\w+\b|\b[A-Z]\w+\b", i["where"].split(".ts ", 1)[1].split(";")[0].split(" every ")[0])
                self.assertTrue(any(re.search(rf"\b{n}\b", text) for n in names), i)

    def test_plan_limits_only_grow_and_prices_stay(self):
        self.assertEqual([billing.FAMILIES["lynkchat"][3][n] for n in range(4)], [0, 4, 11, 27])
        t = [billing.CHAT_LIMITS[k] for k in ("free", "plus", "pro", "max")]
        big = 10 ** 9
        for key in ("staff", "conversations", "assistant_solved", "history_months", "links", "file_mb", "shared_open", "offer_people", "paths", "ask_requests", "brands"):
            v = [big if x[key] is None else x[key] for x in t]
            self.assertEqual(v, sorted(v), key)
        self.assertEqual([x["extra_1000_cents"] for x in t], [None, 300, 200, 100])
        self.assertEqual([x["seats"] for x in billing.FEATURES["lynkchat"]], [x["staff"] for x in t], "one number of staff for each plan")

    def test_lynkchat_works_alone(self):
        own = {"chatworld.generated", "inboxlive", "bizcal", "sha256", "usernames", "branding", "chatassist", "chatplain", "chatdeal", "chatreach", "chatvisit"}
        for e in ENGINES:
            self.assertEqual(set(re.findall(r'^import .* from "\./([\w.]+)\.js";', read(e + ".ts"), re.M)) - own, set(), e)
        self.assertEqual([x for x in re.findall(r"^import (type )?", read("chatdoors.ts"), re.M) if not x], [], "the doors bring in types only")

    def test_honest_words(self):
        for e in ENGINES + ("cwview",):
            for line in read(e + ".ts").splitlines():
                if "end-to-end" in line:
                    self.assertRegex(line, r"not end-to-end|never called end-to-end", e)
        with open(os.path.join(ROOT, "web", "office", "strings.en.json"), encoding="utf-8") as f:
            words = {k: v for k, v in json.load(f).items() if k.startswith("cw_")}
        self.assertFalse([k for k, v in words.items() if "encrypt" in v.lower() or "best in the world" in v.lower()])


if __name__ == "__main__":
    unittest.main()
