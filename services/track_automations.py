"""The three tracking automations of build section 7 (TRACKING UPDATE, blueprint 72.4), registered in catalog/automations.v1.json
and run by LynkFlow (services/flow.py) on the rules of core/track_automations.py:

- tracking-delay-notice: the person waiting is told once per change that their item is delayed, with the reason and the new time,
  by the way they chose and in their language; never a flood, never for a practice tracker, and it waits for quiet hours.
- tracking-step-starts-next: a reached step drafts the next thing; a person confirms it, nothing starts by itself.
- tracking-close-the-loop: when an item ends, what happened is filed in LynkFiles as a text record (steps and times only), a review
  is asked after a good ending, and the item's figures go into the event LynkStat reads.

None moves money, and no event here carries a name, a contact, an address or a position."""
from core import track_automations as R
from merchant.cloud import SIGNALS
from services.flow import REGISTER


def _signal(f, subject, type_, payload, automation_id, now):
    if type_ not in SIGNALS: raise ValueError(f"{type_} is not a Business app signal")
    return f.emit(subject, type_, payload, automation_id, now)


class TrackAutomations:
    def __init__(s, platform):
        s.p = platform
        s.told = {}          # (owner, kind, record) -> [{"at", "eta", "reason"}]: the delay notices already sent for an item
        s.closed = set()     # (kind, record): loops already closed

    def _tz(s, m):
        from merchant.automations import _tz
        return _tz(s.p.business, m)

    # ---- tracking-delay-notice
    def _delay_one(s, f, m, kind, record, now):
        tr = s.p.tracking; r = tr.t.recs.get((kind, record)); sub = tr.t.subs.get((kind, record))
        if r is None or r["owner"] != m or r["practice"] or not sub or not r["order"]: return None
        told = s.told.setdefault((m, kind, record), [])
        why = R.delay_reason(r["eta"], now, tr.t._ended(kind, r), told)
        if why is None: return None
        from services.tracking import iso
        told.append({"at": now, "eta": r["eta"], "reason": why})
        step = tr.t._current(kind, r)
        _signal(f, m, "TrackingDelayTold", {"kind": kind, "record": record, "step": step, "reason": why, "new_time": iso(r["eta"]) if why == "later_time" else None,
                                             "channel": sub["channel"], "lang": sub["lang"], "held_until": tr.quiet_until(now, s._tz(m))}, "tracking-delay-notice", now)
        return {"kind": kind, "record": record, "reason": why}

    def delay_notice(s, f, m, p, now):
        """A reached step is told by order-updates, so this never adds a second message to the same event: a delay is told only
        from the clock (watch below), one item at a time."""
        if not p.get("only"): return None
        x = s._delay_one(f, m, p["only"][0], p["only"][1], now)
        if not x: return None
        return {"told": 1, "items": [x], "why": "an item a person chose to follow is delayed: they are told once per change, with the reason and the new time, by the way they chose"}

    def watch(s, m, now):
        """The clock's side: time passing can make an item late with no new step, so LynkFlow's minute clock calls this (flow.on_tick). Each item and
        estimate is its own run, so the same delay is never told twice."""
        tr, f, ran = s.p.tracking, s.p.flow, []
        a = REGISTER["tracking-delay-notice"]
        for (kind, record), r in sorted(tr.t.recs.items()):
            if r["owner"] != m or (kind, record) not in tr.t.subs or r["eta"] is None or tr.t._ended(kind, r): continue
            if R.delay_reason(r["eta"], now, False, s.told.get((m, kind, record), [])) is None: continue
            ran += f._run(a, m, {"only": [kind, record]}, trigger_event=f"watch:{kind}:{record}:{int(r['eta'])}", now=now)
        return ran

    # ---- tracking-step-starts-next
    def starts_next(s, f, m, p, now):
        tr = s.p.tracking; r = tr.t.recs.get((p["kind"], p["record"]))
        if r is None or r["practice"]: return None
        order = next((x["order_id"] for x in r["seen"].values() if isinstance(x, dict) and x.get("order_id")), None)
        thing = R.next_thing(p["kind"], p["step"], has_delivery=any(c[0] == "delivery" for c in r["children"]), has_order=order is not None)
        if thing is None: return None
        parent = {"kind": r["parent"][0], "record": r["parent"][1]} if r["parent"] else ({"kind": "order", "record": order} if order and p["kind"] != "order" else None)
        return {"next": thing, "kind": p["kind"], "record": p["record"], "step": p["step"], "for": parent,
                "why": "a step was reached that starts the next thing; it waits as a draft until a person confirms it"}

    # ---- tracking-close-the-loop
    def close_loop(s, f, m, p, now):
        tr = s.p.tracking; kind, record = p["kind"], p["record"]; r = tr.t.recs.get((kind, record))
        if r is None or r["practice"] or not tr.t._ended(kind, r) or (kind, record) in s.closed: return None
        k = tr.t.kinds[kind]; steps = k["steps"]
        if not k.get("promise"): return None          # only kinds that promise a time; a counter payment never makes an extra record
        reached = [(steps[i]["id"], r["reached"].get(i)) for i in r["order"]]
        end_i = next(i for i in reversed(r["order"]) if steps[i].get("terminal"))
        ending, state, ended_at = steps[end_i]["id"], steps[end_i]["state"], r["reached"].get(end_i) or now
        figures = R.loop_figures(reached, k.get("promise", {}), ended_at)
        ref = s.p.ids.assign(k["record"], record) if k.get("record") else kind
        evidence, kept = None, "filed"
        try:
            e = R.RULES["loop"]["evidence"]
            if kind not in R.RULES["loop"]["evidence_kinds"]: raise ValueError("no evidence is filed for this kind")
            evidence = s.p.files.store(m, "lynkflow", e["record_kind"], record, e["kind"], R.evidence_text(kind, ref, reached, ending, figures).encode("utf-8"))
        except (PermissionError, ValueError):
            kept = "not_filed"                       # not a kind that files evidence, or storage is full: the loop still closes, and says so
        ask = "review" if R.asks_review(kind, state, any(st.get("customer") for st in steps) and (kind, record) in tr.t.subs) else None
        s.closed.add((kind, record))
        _signal(f, m, "TrackingLoopClosed", {"kind": kind, "record": record, "ending": ending, "state": state, "evidence": evidence, "ask": ask, **figures}, "tracking-close-the-loop", now)
        return {"kind": kind, "record": record, "ending": ending, "evidence": kept, "ask": ask, **figures,
                "why": "the item ended: what happened is filed, a review is asked after a good ending, and its figures are ready for LynkStat"}


def register(flow, platform):
    ta = platform.track_automations = TrackAutomations(platform)
    for aid, fn in {"tracking-delay-notice": ta.delay_notice, "tracking-step-starts-next": ta.starts_next, "tracking-close-the-loop": ta.close_loop}.items():
        flow.handle(aid, fn)
    flow.on_tick.append(lambda kind, subjects, now: [x for m in subjects for x in ta.watch(m, now)] if kind == "minutely" else [])
    return ta
