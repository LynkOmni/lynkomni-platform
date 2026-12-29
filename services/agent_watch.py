"""Automation fraud-signal (build section 12; blueprint 42 I), run by LynkFlow on core/agent_watch.py and merchant/agent.py look(): an unusual
pattern at an agent point is told to the licensed partner whose service it is, once for a day and a sign. It never blocks, slows or accuses,
the partner alone decides, and nothing in it names a customer."""
import time, uuid


def watch(platform, subjects, now):
    """The clock's side: today and yesterday of each agent point (a request near midnight is seen too)."""
    ran, now = [], int(now)
    for m in subjects:
        if not platform.agent.approved.get(m): continue
        for day in (time.strftime("%Y-%m-%d", time.gmtime(now - 86400)), time.strftime("%Y-%m-%d", time.gmtime(now))):
            for x in platform.agent.look(m, day, now):
                eid = uuid.uuid4().hex
                platform.c.store.append(m, "server", "UnusualAgentPattern", x, id_=eid)
                ran += platform.flow.on_event(m, {"id": eid, "type": "UnusualAgentPattern", "payload": x}, now=now)
    return ran


def register(flow, platform):
    def tell(f, m, p, now):
        gw = platform.agent.partners.get(p["partner_id"])
        if gw is None: return None
        gw.tell_pattern(m, p["day"], p["sign"], p["count"])
        return {"partner": p["partner_id"], "sign": p["sign"], "why": "an unusual pattern at this agent point: the partner is told and decides; nothing here is blocked"}
    flow.handle("fraud-signal", tell)
    flow.on_tick.append(lambda kind, subjects, now: watch(platform, subjects, now) if kind == "hourly" else [])
