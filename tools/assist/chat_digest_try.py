#!/usr/bin/env python3
"""Tries a long document's summary (core/rian_digest.py) and the words of a trade (core/rian_trades.py) on a real open model running on this
computer. The contract and its figures are invented. A person reads the report.
  python3 tools/assist/chat_digest_try.py PORT"""
import json, os, sys, time

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, ROOT)
from core import rian_chat as C, rian_digest as G, rian_trades as W  # noqa: E402
from services.rian_chat_runner import ChatModel  # noqa: E402
from tools.rian_trades import words  # noqa: E402

PAGES = [
    "SUPPLY CONTRACT\nThis contract is between Contoso Foods, the buyer, and Fabrikam Farms, the supplier. It begins on 1 March 2027 and runs for 36 months. It is renewed for 12 months at a time unless one side gives notice.",
    "PRICES\nThe price of rice is 1,150 RWF a kilo. The price of beans is 980 RWF a kilo. Prices stay the same for the first 12 months. After that the supplier may raise them once a year, by 4 percent at most, with 60 days' notice.",
    "DELIVERY\nThe supplier delivers every Tuesday before 9:00 to the buyer's warehouse in Kigali. The smallest order is 500 kilos. The largest order the supplier must accept is 8,000 kilos a week.",
    "PAYMENT\nThe buyer pays within 30 days of the invoice. Late payment costs 1.5 percent for each month that has begun. The buyer pays a deposit of 2,000,000 RWF, which comes back within 14 days of the end of the contract.",
    "QUALITY\nThe buyer may send back goods within 48 hours of delivery when more than 2 percent are damaged. The supplier replaces them within 3 days at no cost. The colour of the sacks is not important.",
    "LATE DELIVERY\nFor each day of delay the supplier pays the buyer 50,000 RWF, but not more than 10 percent of the order. No payment is due when a road is closed by the authorities.",
    "ENDING THE CONTRACT\nEither side may end the contract with 90 days' written notice. The buyer may end it at once when three deliveries in a row are late. The supplier may end it at once when an invoice is unpaid for more than 60 days.",
    "OTHER TERMS\nNeither side tells others the prices, during the contract and for 2 years after it. Disputes go first to a mediator in Kigali, then to the courts of Rwanda. Changes to the contract count only in writing and signed by both sides."]
MUST = {1: "36", 2: "4", 4: "30", 6: "50,000", 7: "90"}   # what a reader must find, by page


def main(port):
    model = ChatModel(int(port), timeout=900)
    ask = lambda system, user: "".join(model.ask({"system": system, "messages": [{"role": "user", "content": user}]}))  # noqa: E731
    for lang in ("English", "French", "Swahili", "Spanish", "Portuguese", "German", "Italian", "Dutch"):
        t, job = time.time(), G.start(PAGES, lang)
        while (p := G.ask_model(job)) is not None:
            G.take(job, ask(p["system"], p["user"]))
        r = G.result(job)
        found = [page for page, x in MUST.items() if any(p["page"] == page and x in p["point"] + p["quote"] for p in r["points"])]
        print(f"SUMMARY {lang}: {len(r['points'])} points, {r['dropped']} left out, must-have pages {found} of {list(MUST)}, {len(r['unsaid'])} other sentences with figures listed, {time.time() - t:.0f} s", flush=True)
        for p in r["points"]:
            print(f"   page {p['page']}: {p['point'] or '(the document itself)'}  <<{p['quote']}>>", flush=True)
    for lang, name, q in (("fr", "French", "Écris un court message à un client : il a rendu une lampe, nous lui devons 45000 RWF."), ("es", "Spanish", "Escribe un mensaje corto a un cliente: su factura vence mañana."), ("sw", "Swahili", "Andika ujumbe mfupi kwa mteja: ankara yake inaisha muda kesho.")):
        w = words(lang)
        for told in ("", W.tell("shop", lang, lambda x: w["rn_w_" + x])):   # noqa: B023  used at once
            chat = C.new_chat("t", "tester", "2026-12-25")
            C.say(chat, q, "2026-12-25", True)
            p = C.prompt(chat, name, trade=told)
            print(f"TRADE WORDS {name} {'with' if told else 'without'} the list:", "".join(model.ask(p)).replace("\n", " / ")[:500], flush=True)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
