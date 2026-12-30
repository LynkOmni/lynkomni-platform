#!/usr/bin/env python3
"""The load test of LynkOmni's own AI server (section 11 of the LynkRian plan): many people ask at once through the real server rules
(services/rian_server.py) and a real model on this machine. It says how many were answered, how long the first words took and what a thousand
answers cost at the machine's own price, which replaces the assumptions in catalog/rian-server.v1.json.
  python3 tools/assist/load_try.py PORT PEOPLE AT_ONCE CENTS_AN_HOUR"""
import copy, os, sqlite3, sys, threading, time

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, ROOT)
from core import rian_chat, rian_desk  # noqa: E402
from services.rian_chat_runner import ChatModel  # noqa: E402
from services.rian_server import SERVER, Server  # noqa: E402

ASKS = ["Write a short, polite message to a customer whose order is two days late.", "Explain in simple words what a deposit is.", "Give me five ideas for a small bakery's opening day.",
        "Make this shorter: we would like to let you know that our shop will be closed on Monday because of the public holiday.", "What should a rental agreement for a market stall say?"]


def part(xs, bp):
    """The value under which bp of the list lies."""
    s = sorted(xs)
    return s[min(len(s) - 1, len(s) * bp // 10_000)] if s else None


def run(model, people, at_once, cents):
    rules = copy.deepcopy(SERVER)
    rules["at_once"], rules["cost"]["cents_an_hour"] = at_once, cents
    ceiling = rian_desk.Ceiling()
    ceiling.set("test", "owner", 10 ** 9, "test")
    s = Server(sqlite3.connect(":memory:", check_same_thread=False), model, ceiling, lambda: (), time.monotonic, lambda country: "2027-01-05", ["en"], rules)
    first, whole, why, keep = [], [], {}, threading.Lock()

    def one(n):
        chat = rian_chat.new_chat(f"c{n}", f"p{n}", "2027-01-05")
        rian_chat.say(chat, ASKS[n % len(ASKS)], "2027-01-05", True)
        at, seen = time.monotonic(), []
        r = s.answer(f"p{n}", "free" if n % 2 else "plus", {"role": "owner", "branch": None, "today": 0}, {"kind": "chat", "pages": 0, "lang": "en", "country": "RW"}, "q", chat, "general", "English",
                     shown=lambda c: seen.append(time.monotonic()) if not seen and c["turns"][-1]["text"] else None)
        with keep:
            if r["ok"]:
                first.append(seen[0] - at); whole.append(time.monotonic() - at)
            else:
                why[r["why"]] = why.get(r["why"], 0) + 1
    start = time.monotonic()
    jobs = [threading.Thread(target=one, args=(n,)) for n in range(people)]
    for j in jobs:
        j.start()
    for j in jobs:
        j.join()
    took = time.monotonic() - start
    return {"people": people, "answered": len(whole), "not_answered": why, "seconds": round(took, 1), "first_words_half": part(first, 5000), "first_words_95": part(first, 9500), "whole_half": part(whole, 5000),
            "cents_for_1000": round(took * cents / 3.6 / len(whole)) if whole else None}


if __name__ == "__main__":
    if len(sys.argv) != 5:
        sys.exit(__doc__)
    print(run(ChatModel(int(sys.argv[1])), *map(int, sys.argv[2:])))
