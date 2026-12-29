"""LynkRecover's automations (section 14, blueprint 67.9), registered in catalog/automations.v1.json, run by LynkFlow on services/recovery.py.
A try is made only under the customer's own capped instruction held by the provider; every message is told by LynkOmni's own free ways first."""
from core.recovery import DAY


def register(flow, platform):
    r = platform.recovery

    def note(message, who, ref, now, m, **kw): return platform.notifier.notify(message, who, ref, now, business=m, **kw)["state"] not in ("refused", "suppressed", "duplicate")

    def tries(f, m, p, now):
        """The tries that are due now. The provider asks the customer's own way to pay; only its answer pays."""
        due = r.due(m, now); return {"asked": [d["id"] for d in due], "why": "the time these payments most often go through, inside what each customer agreed to; one request at a time"} if due else None

    def tell(f, m, p, now):
        due = r.tick(m, now); told = 0
        for d in due:
            c = r.cases[d["case"]]; told += note(d["message"], c["customer"], f"recover:{c['id']}:{d['message']}:{len(c['told'])}", now, m, record=c["id"], lang=c["lang"], facts={k: d.get(k) for k in ("needs_you", "next_at", "ends_at", "then", "what")})
        return {"told": told, "why": "each customer hears what happened, what is tried next, what they can choose and what happens at the end, on the days the business set"} if due else None

    def before(f, m, p, now):
        due = r.ends_soon(m, now)
        for d in due: note("way_ends_soon", d["customer"], f"ends:{d['customer']}:{d['way']}:{int(d['ends'] // DAY)}", now, m, facts={"ends": d["ends"]})
        return {"told": len(due), "why": "a saved way to pay ends within thirty days, so the customer can renew it before a payment fails"} if due else None

    def fault(f, m, p, now):
        new = [x for x in r.faults if x["m"] == m and not x["said"]]
        for x in new: x["said"] = True
        return {"held": len(new), "why": "most payments through one provider failed with its own fault within the hour: the tries wait, and none of them counts against a customer"} if new else None

    def left(f, m, p, now):
        rows = r.left_waiting(m, now); return {"waiting": rows, "why": "payments queued offline have had no answer for a day; look at the device or ask the provider"} if rows else None

    for aid, fn in {"recover-retry-timing": tries, "recover-messages": tell, "recover-before-it-fails": before, "recover-provider-fault": fault, "offline-payment-follow": left}.items(): flow.handle(aid, fn)
