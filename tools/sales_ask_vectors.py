"""Writes contract/vectors/sales-ask.v1.json: how the website matches a product question, from services/site_automations.py (the
reference). Run after a change to it, to catalog/site.v1.json sales, or to a product name or plain word."""
import json, os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from services import site_automations as sa

ASKED = {"en": ["How much is LynkAcc?", "what does invoicing cost", "LynkAcademy for our school", "LynkAcc or LynkInv?", "What is the weather?", "", "price of lynkpos please",
                "Do you have an Enterprise plan for LynkAcc?", "LynkMPay", "accounting", "Accounting and Invoicing", "LynkChat", "business chat for my shop"],
         "fr": ["Combien coûte LynkCRM ?", "le prix de LynkStock", "Bonjour"]}
SIZES = [(None, None), (250, None), (None, 10), (249, 9), (5000, 3)]


def cases():
    out = {"sales": sa.SALES, "words": {}, "cases": []}
    for lang, qs in ASKED.items():
        words = out["words"][lang] = sa.product_words(lang)
        plain = [p["words"][-1] for p in words if p["family"] in ("lynkacc", "lynkinv")]
        for q in qs + [f"? {w.lower()} ?" for w in plain]:
            for people, places in (SIZES if q == qs[0] else SIZES[:1]):
                a = sa.answer(q, lang, people, places)
                out["cases"].append({"lang": lang, "question": q, "people": people, "places": places,
                                     "out": {"kind": a["kind"], "family": a.get("family"), "reason": a.get("reason"), "page": a.get("page") if a["kind"] == "hand_over" else None, "next": a.get("next")}})
    return out


if __name__ == "__main__":
    v = cases()
    with open(os.path.join(ROOT, "contract", "vectors", "sales-ask.v1.json"), "w", encoding="utf-8") as f:
        json.dump(v, f, indent=1, sort_keys=True, ensure_ascii=False); f.write("\n")
    print(f"{len(v['cases'])} sales question cases -> contract/vectors/sales-ask.v1.json")
