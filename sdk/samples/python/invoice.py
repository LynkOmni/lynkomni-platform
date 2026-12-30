"""Makes an invoice, even without internet: the change waits in a file and is sent the next time, only once."""
import os
import sys

from lynkomni import LynkOmni

customer, amount = (sys.argv[1:] + ["sample-4", "1500"][len(sys.argv) - 1:])[:2]
kit = LynkOmni(base=os.environ.get("LYNKOMNI_BASE") or "https://api.lynkomni.com")
box = kit.outbox("waiting.json")
before = len(box.refused)
box.put("POST", "/v1/invoicing/invoices", {"customer": customer, "lines": [{"quantity_thousandths": 1000, "unit_minor": int(amount)}]})
sent = box.send()
for done in sent["accepted"]:
    invoice = done["answer"]
    print(f"Made {invoice['number']}: {invoice['total_minor']} {invoice['currency']}")
for no in box.refused[before:]:
    print(f"Refused: {no['why']}")
if sent["waiting"]:
    print(f"No internet. Kept, and sent next time: {sent['waiting']}")
