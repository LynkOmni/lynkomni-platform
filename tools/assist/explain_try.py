#!/usr/bin/env python3
"""Tries the plain words for the differences of two documents (core/rian_explain.py) on a real open model running on this computer. Both contracts
are invented. A person reads the report; a language opens only when every sentence shown is right.
  python3 tools/assist/explain_try.py PORT "en,fr" """
import os, sys, time

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, ROOT)
from core import rian_compare as Q, rian_explain as X  # noqa: E402
from services.rian_chat_runner import ChatModel  # noqa: E402

NAMES = {"en": "English", "fr": "French", "es": "Spanish", "de": "German", "pt": "Portuguese", "it": "Italian", "nl": "Dutch", "sw": "Swahili"}
OLD = """The tenant pays 180,000 RWF a month, before the 5th day.
The landlord repairs the roof and the water pipes.
The tenant may keep one dog.
Either side may end the lease with 90 days' written notice.
The deposit of 360,000 RWF comes back within 14 days of the end of the lease.
The tenant may not use the flat as an office.
Visitors may park in the yard for at most 2 hours.
The landlord may enter the flat only after telling the tenant 24 hours before."""
NEW = """The tenant pays 195,000 RWF a month, before the 5th day.
The landlord repairs the roof. The tenant repairs the water pipes.
The tenant may not keep animals.
The landlord may end the lease with 60 days' written notice, the tenant with 90 days' written notice.
The deposit of 360,000 RWF comes back within 30 days of the end of the lease.
The tenant may use one room of the flat as an office.
The landlord may enter the flat only after telling the tenant 24 hours before.
A late rent costs 2 percent for each week that has begun."""
STALL = [("Le vendeur livre chaque lundi avant 9 heures. Le client peut rendre la marchandise sous 48 heures. Le transport est payé par le vendeur.", "Le vendeur livre chaque jeudi avant 11 heures. Le client ne peut pas rendre la marchandise. Le transport est payé par le client."),
         ("The guarantee lasts 24 months. It does not cover the battery. Repairs are free.", "The guarantee lasts 12 months. It also covers the battery. Repairs cost 5,000 RWF each.")]


def main(port, langs):
    model = ChatModel(int(port), timeout=900)
    for lang in langs.split(","):
        for a, b in [(OLD, NEW)] + STALL:
            t, rows = time.time(), Q.compare(a, b)["rows"]
            job = X.start(rows, NAMES[lang], lang)
            while (p := X.ask_model(job)) is not None:
                X.take(job, "".join(model.ask({"system": p["system"], "messages": [{"role": "user", "content": p["user"]}]})))
            print(f"EXPLAIN {lang}: {len(job['said'])} of {len(job['rows'])} said, {time.time() - t:.0f} s", flush=True)
            for i, r in enumerate(rows):
                s = job["said"].get(str(i))
                print(f"   {r['kind']}: <<{r.get('was', '')}>> -> <<{r.get('now', '')}>>\n      " + (f"BEFORE {s['was']} | NOW {s['now']}" if s else "(left to itself)"), flush=True)


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(*sys.argv[1:])
