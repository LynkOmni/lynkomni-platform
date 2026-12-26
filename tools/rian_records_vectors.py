#!/usr/bin/env python3
"""Writes contract/vectors/rian-records.v1.json from core/rian_records.py and the words of web/rian (--check only compares)."""
import json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import rian_records as R  # noqa: E402
from tools import rian_plans_vectors as PV  # noqa: E402

RECORDS = [["item", "a", "A-1"], ["item", "r5", "Rice 5 kg"], ["item", "r25", "Rice 25 kg"], ["item", "m", "大米"], ["item", "s", "Sugar"], ["item", "c", "Cooking oil"], ["item", "z", "쌀"], ["customer", "Contoso", "Contoso"], ["customer", "Fabrikam Farms", "Fabrikam Farms"],
           ["customer", "Sugar Traders", "Sugar Traders"], ["invoice", "INV-1007", "INV-1007"]]
# (question, what it must find) as people type them
ASKED = {"en": [("How much is A-1?", [["price", "a"], ["stock", "a"]]), ("How much does A-1 cost?", [["price", "a"]]), ("price of rice 5 kg", [["price", "r5"]]), ("how much rice is left", [["stock", "r5"], ["stock", "r25"]]), ("is there any sugar in stock?", [["stock", "s"]]), ("What does Contoso still owe us?", [["owes", "Contoso"]]),
                ("contoso balance", [["owes", "Contoso"]]), ("INV-1007", [["owes", "INV-1007"]]), ("Sugar Traders debt", [["owes", "Sugar Traders"]]), ("A-1", [["price", "a"], ["stock", "a"]]), ("Do we have cooking oil?", [["price", "c"], ["stock", "c"]]), ("How much does fabrikam owe", [["owes", "Fabrikam Farms"]]),
                ("How much do I owe Contoso?", None), ("How much did A-1 cost last week?", None), ("Write a post about our sugar", None), ("sugar supplier", None), ("How much is it?", None), ("how much is A-10?", None), ("price of flour", None), ("What is Contoso's address?", None), ("", None),
                ("Raise the price of A-1", None), ("how many sugar did we sell", None), ("Who is Contoso?", None), ("price of A-1 and sugar", None)],
         "fr": [("Combien coûte le Sugar ?", [["price", "s"]]), ("Contoso doit combien ?", [["owes", "Contoso"]]), ("Combien je dois à Contoso ?", None)], "zh-Hans": [("大米多少钱？", [["price", "m"]]), ("大米还剩多少", [["stock", "m"]]), ("我们欠Contoso多少", None)],
         "ko": [("쌀은 얼마예요?", [["price", "z"]]), ("쌀 재고", [["stock", "z"]])], "ja": [("大米の在庫は？", [["stock", "m"]])], "sw": [("Bei ya sugar?", [["price", "s"]])], "de": [("Was kostet Sugar?", [["price", "s"]]), ("Wie viel schulde ich Contoso?", None)],
         "ar": [("كم سعر Sugar؟", [["price", "s"]])], "tr": [("Sugar kaç kaldı?", [["stock", "s"]])], "am": [], "th": []}
OF = {"price": ("A-1", "a"), "stock": ("Sugar", "s"), "owes": ("Contoso", "Contoso")}


def words(lang):
    w = PV.words(lang)
    return {k: w[k] for k in w if k.startswith(("rn_rq_", "rn_rx_"))}


def files():
    cases = []
    for lang, asked in ASKED.items():
        w = words(lang)
        qs = [q for q, _ in asked] + [w[f"rn_rx_{k}"].replace("{name}", n) for k, (n, _) in OF.items()]
        cases.append({"lang": lang, "asked": [[q, R.find(q, w, RECORDS)] for q in qs]})
    return {"contract/vectors/rian-records.v1.json": json.dumps({"records": RECORDS, "cases": cases}, ensure_ascii=False, separators=(",", ":")) + "\n"}


if __name__ == "__main__":
    for path, body in files().items():
        full = os.path.join(ROOT, path)
        if "--check" in sys.argv:
            if not os.path.isfile(full) or open(full, encoding="utf-8").read() != body:
                print(path, "is out of date: run python3 tools/rian_records_vectors.py"); sys.exit(1)
        else:
            with open(full, "w", encoding="utf-8") as f:
                f.write(body)
