"""LynkQueue on the devices of one place (LynkQ; build section 3B): the queue keeper.

Inside each building one device is the queue keeper (a LynkTab, LynkPC or LynkPOS the manager picked). Every other device, kiosk,
printer, screen or counter, only follows it, so the order stays exactly right with or without internet. The keeper gives out ticket
numbers from the block of codes the cloud set aside for it (a code is never used twice), keeps the fair order (staff press Call next
and never choose), moves people between sections and writes every step as a contract event on its own chain (dv/box.py). If the
keeper switches off, another added device takes over with the same queue and its own block of codes."""
import copy

from contract.tools.validate_contract import uuid7
from core import queue_rules as X, queue_tickets as R, checks as CK
from dv.box import LocalRejection
from people import common
from people.common import added_device_may


class QueueKeeper:
    def __init__(s, box, pack=None):
        s.box, s.pack = box, None
        s.booked = {}                                   # booked times that have their ticket (LynkBooking)
        s.tickets, s.seq, s.next_code, s.counters, s.served_since_priority, s.avg, s.learn = {}, 0, {}, {}, 0, {}, {}
        s.typed = {}
        s.notes, s.help = [], {}                        # what the cloud needs to show the same line (tell_line), and kiosks where someone asked for help
        if pack: s.setup(pack)
    def setup(s, pack):
        """What the cloud gives an added device: the place's sections, counters, hours, priority balance and this device's blocks."""
        s.pack = pack
        for code, b in pack["blocks"].items():
            for x in [b] + pack.get("later_blocks", {}).get(code, []): s._add_block(code, x)
        for x in pack["sections"]:                                            # the manager's usual time, until this place's own is learned
            typed = x.get("rules", {}).get("usual")                            # typed by the owner: the learning starts again there, once
            if x["code"] not in s.learn or (typed and s.typed.get(x["code"]) != typed): s.learn[x["code"]] = x.get("average_minutes", 4) * 100
            s.typed[x["code"]] = typed
            s.avg[x["code"]] = R.usual_minutes(s.learn[x["code"]])
        for c in pack["counters"]: s.counters.setdefault(c["counter_id"], {"state": "closed", "serving": None, "sections": c["sections"]})["sections"] = c["sections"]
    def _ready(s):
        if not s.pack: raise LocalRejection("device_not_added")                # only an added device can give out or call tickets
    def _add_block(s, code, b):
        """A block waits its turn after those the device already has, so no code is skipped or given twice."""
        last = R.code(min(R.index(b["first"]) + b["count"] - 1, R.CAPACITY - 1)); slot = s.next_code.get(code)
        if not slot: s.next_code[code] = {"next": b["first"], "last": last, "more": []}
        elif R.index(b["first"]) > R.index((slot["more"] or [slot])[-1]["last"]):
            if slot["next"] is None: slot.update(next=b["first"], last=last)
            else: slot["more"].append({"first": b["first"], "last": last})
    def _abs(s): return int(s.box.clock.timestamp() // 60)                    # whole minutes that never start again at midnight
    def _minute(s): return common.local((s.pack or {}).get("tz", "UTC"), s.box.clock.timestamp())[1]      # on the place's own clock
    def _weekday(s): return common.weekday(common.local((s.pack or {}).get("tz", "UTC"), s.box.clock.timestamp())[0])
    def _left(s, sec): return X.minutes_left(sec, sec.get("rules", {}).get("days"), s._weekday(), s._minute())
    def _tidy(s):
        """A ticket is for its own day: when its section opens again (or a whole day later, for one that never closes), what was still
        waiting is gone, even if this device was off at closing time. The cloud writes "Not served today"."""
        for t in s.tickets.values():
            if t["state"] in ("waiting", "missed") and s._abs() >= t["until"]: t["state"] = "not_served_today"
    def _section(s, code):
        sec = next((x for x in s.pack["sections"] if x["code"] == code), None)
        if not sec: raise LocalRejection("section_closed")
        return sec

    # ---- getting a ticket
    def may_not_be_served(s, section):
        """Told before the ticket is taken when the wait is longer than the time left before closing."""
        sec = s._section(section); wait = R.wait_minutes(len(s.order(section)) + 1, s.avg[section], max(1, s.open_counters(section))); left = s._left(sec)
        return wait is not None and left is not None and wait > left
    def issue(s, section, via="reception", priority=False, by=None, phone_mark=None, appointment=None, then=(), only=None, party=1):
        s._ready(); added_device_may(s.box, "IssueTicket"); s._tidy(); sec = s._section(section); left = s._left(sec)
        rules = sec.get("rules", {}); today = s._abs() - s._minute()
        if refused := X.why(sec, rules, left, sum(1 for t in s.tickets.values() if t["first"] == section and t["at"] >= today)): raise LocalRejection(refused)          # "Laboratory is closed. Opens tomorrow at 8:00."
        if not X.party_ok(rules, party): raise LocalRejection("too_many_together")
        if then and X.visit_wrong([section, *then], {x["code"] for x in s.pack["sections"]}): raise ValueError("up to 5 different sections of this place")
        if s.pack.get("free_limit_reached"): raise LocalRejection("free_limit_reached")                      # LynkQueue Free: the day the limit is reached still works; later days need a paid tier
        if phone_mark and any(t["phone"] == phone_mark and t["section"] == section and t["state"] == "waiting" for t in s.tickets.values()): raise LocalRejection("one_waiting_ticket_per_phone")
        slot = s.next_code.get(section)
        if not slot or slot["next"] is None: raise LocalRejection("no_codes_left_on_this_device")           # the cloud gives the next block when online
        code = slot["next"]; nxt = R.next_code(code)
        while R.rude(code): code, nxt = nxt, R.next_code(nxt)
        if nxt and R.index(nxt) <= R.index(slot["last"]): slot["next"] = nxt
        elif slot["more"]: b = slot["more"].pop(0); slot.update(next=b["first"], last=b["last"])
        else: slot["next"] = None
        until = s._abs() + (1440 if left == 1440 else X.opens_in(sec, rules.get("days"), s._weekday(), s._minute()))        # when the section opens again
        tid = uuid7(); s.seq += 1
        s.tickets[tid] = {"id": tid, "section": section, "first": section, "code": code, "seq": s.seq, "priority": bool(priority), "appointment": appointment, "held": False, "state": "waiting", "calls": 0, "counter": None,
                          "phone": phone_mark, "late_used": False, "missed_min": None, "called_at": None, "until": until, "via": via, "at": s._abs(),
                          "then": list(then), "only": list(only) if only else None, "aside": False, "not_before": None, "party": party}
        s.box._emit("TicketIssued", {"ticket_id": tid, "place_id": s.pack["place_id"], "section": section, "code": code, "via": via, "priority": bool(priority), "device_id": s.box.d})
        if priority and by: s.box._emit("TicketPriorityMarked", {"ticket_id": tid, "by": by})
        if then or only or party > 1: s._note(tid, then=list(then), only=s.tickets[tid]["only"])
        return {"ticket_id": tid, "number": R.ticket_number(section, code), "place": s.place(tid), "wait_minutes": s.wait(tid)}
    def issue_booked(s, booking):
        """A guest with a booked time from LynkBooking: the ticket keeps that time, so it is called then. Once for each booking."""
        a = next((x for x in s.pack.get("appointments", []) if x["booking"] == booking), None)
        if a is None: raise LocalRejection("not_booked_today")
        if booking in s.booked: raise LocalRejection("already_has_a_ticket")
        mine = [c["counter_id"] for c in s.pack["counters"] if a.get("member") and c.get("staff") == a["member"]]          # booked with one staff member: only their counter calls it, and it is told that the person is here
        out = s.issue(a["section"], via="appointment", appointment=a["minute"], only=mine); s.booked[booking] = out["ticket_id"]; return {**out, **({"for_counters": mine} if mine else {})}
    def mark_priority(s, ticket, by):
        t = s._waiting(ticket); t["priority"] = True; s.box._emit("TicketPriorityMarked", {"ticket_id": ticket, "by": by})
    def _waiting(s, ticket):
        t = s.tickets.get(ticket)
        if not t or t["state"] != "waiting": raise LocalRejection("ticket_finished")
        return t

    # ---- the fair order
    def _own(s, counter): return next((bool(c.get("own")) for c in s.pack["counters"] if c["counter_id"] == counter), False)
    def order(s, section=None, sections=None, counter=None):
        """The order Call next will follow for one section (or a counter's sections, in the order the manager set). counter: only who may be
        called there (core/queue_rules.py at_counter)."""
        now = s._abs(); may = (lambda t: X.at_counter(t, counter, s._own(counter), now)) if counter else (lambda t: X.in_line(t, now))
        secs = sections or ([section] if section else [x["code"] for x in s.pack["sections"]])
        lanes, since = [], s.served_since_priority; way = X.way(s.pack.get("calling", {}), s._minute()) if sections else "list"; since0 = since
        for code in secs:
            if way != "list": since = since0                                  # each section keeps its own fair order; the way only says which section's first person comes
            line = R.line_order([t for t in s.tickets.values() if t["state"] == "waiting" and t["section"] == code and may(t)], since, s._minute(), s.pack.get("priority_balance", R.PRIORITY_BALANCE)); lanes.append({"ids": line, "at": {i: s.tickets[i]["at"] for i in line}, "goal": next((x.get("rules", {}).get("goal") for x in s.pack["sections"] if x["code"] == code), None)})
            for tid in line: since = 0 if s.tickets[tid]["priority"] else since + 1
        return X.counter_order(lanes, way)
    def open_counters(s, section=None): return sum(1 for c in s.counters.values() if c["state"] == "open" and (section is None or section in c["sections"]))
    def place(s, ticket):
        t = s.tickets[ticket]; o = s.order(t["section"])
        return R.place_of(ticket, o) if ticket in o else None
    def wait(s, ticket):
        t = s.tickets[ticket]; p = s.place(ticket)
        return None if p is None else R.wait_minutes(p, s.avg[t["section"]], s.open_counters(t["section"]))

    # ---- the counter
    def counter_state(s, counter, state, by=None):
        s._ready(); added_device_may(s.box, "SetCounterState"); c = s.counters[counter]
        if state not in ("open", "paused", "closed"): raise ValueError("open, paused or closed")
        if c["state"] == state: return
        c["state"] = state
        s.box._emit("CounterStateChanged", {"counter_id": counter, "place_id": s.pack["place_id"], "state": state, **({"by": by} if by else {})})
    def call_next(s, counter):
        s._ready(); added_device_may(s.box, "ServeTicket"); s._tidy(); c = s.counters[counter]
        if c["state"] != "open": raise LocalRejection("counter_closed")
        if c["serving"]: raise LocalRejection("still_serving")
        if s.paperwork(counter): raise LocalRejection("paperwork_first")       # its own button ends it earlier
        o = s.order(sections=c["sections"], counter=counter)
        if not o: raise LocalRejection("no_one_waiting")
        return s._call(c, counter, s.tickets[o[0]])
    def _call(s, c, counter, t):
        t.update(state="called", calls=1, counter=counter, called_at=s.box.clock.timestamp()); c["serving"] = t["id"]
        s.served_since_priority = 0 if t["priority"] else s.served_since_priority + 1
        s.box._emit("TicketCalled", {"ticket_id": t["id"], "counter_id": counter, "call": 1, "by_number": True})
        return {"ticket_id": t["id"], "number": R.ticket_number(t["first"], t["code"])}
    def _serving(s, counter):
        c = s.counters[counter]; t = s.tickets.get(c["serving"])
        if not t: raise LocalRejection("no_one_waiting")
        return c, t
    def call_again(s, counter):
        c, t = s._serving(counter)
        if t["calls"] >= R.CALLS_BEFORE_MISSED: raise LocalRejection("called_three_times")
        t["calls"] += 1; s.box._emit("TicketCalled", {"ticket_id": t["id"], "counter_id": counter, "call": t["calls"], "by_number": True})
    def served(s, counter, what=()):
        """Done. what: what was done, from the section's own list; it is counted for the section and the day, never beside the ticket. A visit
        with more sections goes on by itself: the same ticket and arrival time wait in the next one."""
        c, t = s._serving(counter); names = s._section(t["section"]).get("rules", {}).get("done") or []
        if any(w not in names for w in what): raise ValueError("not in the owner's list")
        for w in dict.fromkeys(what): s.notes.append({"id": uuid7(), "section": t["section"], "what": w, "day": s._abs() // 1440})
        c["serving"], c["done_at"], c["done_in"] = None, s.box.clock.timestamp(), t["section"]
        s.learn[t["section"]] = R.learned(s.learn.get(t["section"], 400), int(s.box.clock.timestamp() - t["called_at"])); s.avg[t["section"]] = R.usual_minutes(s.learn[t["section"]])
        if t["then"]: s._send(t, t["then"].pop(0)); s._note(t["id"], then=list(t["then"])); return
        t["state"] = "served"; s.box._emit("TicketServed", {"ticket_id": t["id"], "counter_id": counter})
    def missed(s, counter):
        c, t = s._serving(counter)
        if t["calls"] < R.CALLS_BEFORE_MISSED: raise LocalRejection("call_three_times_first")
        t.update(state="missed", missed_min=s._abs()); c["serving"] = None
        s.box._emit("TicketMissed", {"ticket_id": t["id"]})
    def paperwork(s, counter):
        """Seconds left for the paperwork of the last person (the section's own minutes); 0 when the next one can be called."""
        c = s.counters[counter]; sec = next((x for x in s.pack["sections"] if x["code"] == c.get("done_in")), {})
        return X.paperwork_left(sec.get("rules", {}).get("paperwork"), c.get("done_at"), s.box.clock.timestamp())
    def ready(s, counter): s.counters[counter]["done_at"] = None
    def _send(s, t, to, **hold):
        t.update(section=to, state="waiting", calls=0, counter=None, **{"only": None, "aside": False, "not_before": None, **hold})
        s.box._emit("TicketSentTo", {"ticket_id": t["id"], "to_section": to})
    def _note(s, ticket, **what): p = s.tickets[ticket]["party"]; s.notes.append({"id": uuid7(), "ticket": ticket, **what, **({"party": p} if p > 1 else {})})
    def take_notes(s): out, s.notes = s.notes, []; return out
    def send_to(s, counter, to_section, to_counter=None, place="arrival", after=None, by=None):
        """The same ticket goes on to another section: one ticket for the whole visit. It keeps its arrival time; or it goes on as priority (kept
        with who did it, like every priority), or as the last. to_counter: that counter alone calls it, in the same section too. after: not
        before so many minutes."""
        c, t = s._serving(counter); s._section(to_section)
        if to_counter is not None and (to_counter not in s.counters or to_section not in s.counters[to_counter]["sections"]): raise ValueError("a counter of that section")
        if to_section == t["section"] and to_counter in (None, counter): raise ValueError("another section or counter")
        if place not in X.R["send"] or (after is not None and not X._whole(after, X.R["later"])): raise ValueError("arrival, priority or last; 1 to 240 minutes")
        c["serving"] = None; hold = {"only": [to_counter] if to_counter else None, "not_before": s._abs() + after if after else None}; t["then"] = [x for x in t["then"] if x != to_section]
        s._send(t, to_section, **hold)
        if place == "priority" and not t["priority"]: t["priority"] = True; s.box._emit("TicketPriorityMarked", {"ticket_id": t["id"], "by": by or counter})
        after_t = max(s.tickets.values(), key=lambda x: x["seq"])["id"]                                   # the last of those who are here now, whenever the cloud hears of it
        if place == "last": s.seq += 1; t.update(seq=s.seq, priority=False)
        if to_counter or after or place == "last" or t["then"]: s._note(t["id"], then=list(t["then"]), **hold, **({"last": after_t} if place == "last" else {}))
    def set_aside(s, counter):
        """The person fills in a form or fetches a paper: the counter takes the next one, and this ticket waits outside the line until they are back."""
        c, t = s._serving(counter); c["serving"] = None; s._send(t, t["section"], only=[counter], aside=True); s._note(t["id"], then=list(t["then"]), only=[counter], aside=True)
    def set_aside_at(s, counter): return [t["id"] for t in s.tickets.values() if t["state"] == "waiting" and t["aside"] and counter in (t["only"] or [])]
    def back_again(s, counter, ticket):
        """Back with the form: the visit goes on at the counter where it began, as soon as that counter is free."""
        c, t = s.counters[counter], s._waiting(ticket)
        if not t["aside"] or counter not in (t["only"] or []): raise ValueError("not set aside here")
        if c["state"] != "open": raise LocalRejection("counter_closed")
        if c["serving"]: raise LocalRejection("still_serving")
        t["aside"] = False; s._note(ticket, then=list(t["then"]), only=t["only"]); return s._call(c, counter, t)
    def serve_now(s, counter, section):
        """Someone stands at the counter without a ticket. Only while nobody waits in that section, so nobody is passed."""
        c = s.counters[counter]
        if c["state"] != "open": raise LocalRejection("counter_closed")
        if c["serving"]: raise LocalRejection("still_serving")
        if section not in c["sections"]: raise ValueError("a section of this counter")
        if s.order(section): raise LocalRejection("people_wait")
        return s._call(c, counter, s.tickets[s.issue(section)["ticket_id"]])
    def take_off(s, ticket, by, reason):
        """The person is not waiting any more, or cannot be helped here. The reason is kept with who did it."""
        if reason not in X.R["off"]: raise ValueError("a reason from the list")
        t = s._waiting(ticket); t["state"] = "left"; s.box._emit("TicketLeft", {"ticket_id": ticket}); s._note(ticket, off=reason, by=by)
    def send_waiting(s, ticket, to_section):
        """A waiting ticket goes to another section with its arrival time (reception, or a manager from afar)."""
        s._section(to_section); t = s._waiting(ticket)
        if to_section == t["section"]: raise ValueError("another section")
        t["then"] = [x for x in t["then"] if x != to_section]; s._send(t, to_section)
        if t["then"]: s._note(ticket, then=list(t["then"]))
    def do_asked(s, asked):
        """What a manager asked from afar: [(id, "" or why not)] for the cloud."""
        out = []
        for a in asked:
            try:
                if a["what"] == "send": s.send_waiting(a["ticket"], a["section"])
                elif s.counters[a["counter"]]["serving"] and a["what"] != "open": raise LocalRejection("still_serving")
                else: s.counter_state(a["counter"], a["what"], by=a["by"])
                out.append((a["id"], ""))
            except (LocalRejection, ValueError) as e: out.append((a["id"], str(e)))
        return out
    def too_long(s):
        """Sections where somebody waits longer than the owner's own limit (30 minutes when none was set): shown to everybody on duty here."""
        now, out = s._abs(), []
        for x in s.pack["sections"]:
            w = [now - t["at"] for t in s.tickets.values() if t["state"] == "waiting" and t["section"] == x["code"]]; most = x.get("rules", {}).get("goal") or X.R["long_wait"]
            if w and max(w) > most: out.append({"section": x["code"], "longest": max(w), "limit": most})
        return out
    def notice(s, section): n = (s.pack or {}).get("notice"); return n if X.notice_on(n, section, s._abs()) else None
    def ask_help(s, device): s.help.setdefault(device, s._abs())                # pressed twice is one request; nothing about the person is kept
    def help_given(s, device): s.help.pop(device, None)
    def put_back(s, ticket, by):
        """Within 15 minutes a missed ticket goes back in after the next 3 people (reception)."""
        s._tidy(); t = s.tickets.get(ticket)
        if not t or t["state"] != "missed": raise LocalRejection("ticket_finished")
        o = R.put_back(s.order(t["section"]) + [ticket], ticket, t["missed_min"], s._abs())
        if o is None: raise LocalRejection("too_late_to_put_back")
        s._reseq(t, o); t.update(state="waiting", calls=0, counter=None)
        s.box._emit("TicketPutBack", {"ticket_id": ticket, "by": by})
    def _reseq(s, t, order):
        """Places a ticket where the new order puts it (arrival order is a number, so it can sit between two)."""
        special = {x for x in order if s.tickets[x]["priority"] or s.tickets[x]["appointment"] is not None} - {t["id"]}
        t["seq"] = R.seq_between(order, t["id"], {x: s.tickets[x]["seq"] for x in order}, special)
        t["priority"] = False if order.index(t["id"]) else t["priority"]
    def check_ticket(s, number):
        """Real, for this place and for today, or "Not valid here"."""
        sec, _, code = number.partition("-")
        t = next((x for x in s.tickets.values() if x["first"] == sec and x["code"] == code), None) if R.valid_code(code) else None
        ok = bool(t) and t["state"] in ("waiting", "called")
        return {"valid": ok, "state": t["state"] if t else "not_valid_here", "check": CK.result("queue.ticket", "valid" if ok else "not_valid")}   # asked of the one check engine (catalog/checks.v1.json)

    # ---- the person on their phone (relayed by the cloud or the building's own network)
    def running_late(s, ticket, from_cloud=False):
        """from_cloud: the person asked on the internet and the cloud already wrote it, so the keeper only moves the ticket."""
        t = s._waiting(ticket)
        if t["late_used"]: raise LocalRejection("already_used_once")
        o = s.order(t["section"]); s._reseq(t, R.running_late(o, ticket)); t["late_used"] = True
        if not from_cloud: added_device_may(s.box, "ChangeTicketPlace"); s.box._emit("TicketRunningLate", {"ticket_id": ticket})
    def leave(s, ticket, from_cloud=False):
        t = s._waiting(ticket); t["state"] = "left"
        if not from_cloud: s.box._emit("TicketLeft", {"ticket_id": ticket})
    def close_day(s):
        """Closing: the keeper clears today's queue (the cloud writes "Not served today") and closes the counters."""
        left = [t["id"] for t in s.tickets.values() if t["state"] in ("waiting", "missed")]
        for t in s.tickets.values():
            if t["id"] in left: t["state"] = "not_served_today"
        for cid, c in s.counters.items():
            if c["state"] != "closed" and not c["serving"]: s.counter_state(cid, "closed")
        return left
    def please_come(s):
        """Tickets taken by phone that have 5 people or fewer ahead: "Please come now" (sent once each)."""
        s._tidy(); near = {tid for x in s.pack["sections"] for tid in s.order(x["code"])[:x.get("rules", {}).get("near") or R.PLEASE_COME_AT]}
        out = [t["id"] for t in s.tickets.values() if t["id"] in near and t["phone"] and not t.get("told")]
        for tid in out: s.tickets[tid]["told"] = True
        return out

    # ---- LynkAttend link (only when switched on): a counter opens when its person checks in and closes when they check out
    def on_check(s, member, direction, counters):
        """counters: the counters this person serves (from the cloud's setup). It can be undone with the counter's own buttons."""
        done = []
        for cid in counters:
            c = s.counters.get(cid)
            if not c or c["serving"]: continue                                 # never closes a counter in the middle of serving someone
            want = "open" if direction == "in" else "closed"
            if c["state"] != want: s.counter_state(cid, want, by=member); done.append(cid)
        return done

    # ---- another device takes over as queue keeper, with the same queue and its own codes
    def take_over_from(s, old):
        s._ready(); added_device_may(s.box, "TakeOverQueueKeeper")
        s.booked = dict(old.booked)
        s.tickets, s.seq, s.served_since_priority, s.avg = copy.deepcopy(old.tickets), old.seq, old.served_since_priority, dict(old.avg); s.learn = dict(old.learn); s.typed = dict(old.typed); s.notes, s.help = old.take_notes(), dict(old.help)
        for cid, c in old.counters.items(): s.counters[cid] = dict(c)
        s.box._emit("QueueKeeperChanged", {"place_id": s.pack["place_id"], "device_id": s.box.d})
        unused = {code: v for code, v in old.next_code.items() if v["next"]}
        for code, v in unused.items(): s.box._emit("TicketCodesVoided", {"place_id": s.pack["place_id"], "device_id": old.box.d, "section": code, "first": v["next"], "last": v["last"], "reason": "block_not_used"})
        return sorted(unused)
