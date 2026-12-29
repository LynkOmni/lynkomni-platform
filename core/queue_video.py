"""Being served by video in LynkQueue (gap virtual_meetings; the TypeScript twin is ts/src/queuevideo.ts, the cases contract/vectors/queuevideo.v1.json).
A person who joined on their own phone may ask to be served by video where the section offers it; the ticket, the line and the place in it stay
the same. At the call a room opens for exactly two: the counter and the ticket holder, each with a code of their own that one device uses at a
time. It is never recorded, no word of it is kept, and it ends with the visit. When a line drops, the same button brings the person back; when
the next section has no video, the person comes in and keeps the place."""
import json, os

WAIT_S, BACK_S = 180, 120          # how long the counter waits before calling again; how long a dropped line is waited for
SIDES = ("person", "counter")
WAYS = ("smartphone",)             # a person who joined with their own phone; nobody else has a screen for it


class Room:
    def __init__(s, ticket, codes, now):
        """codes: the two codes already scrambled, {scrambled: side}."""
        s.ticket, s.codes, s.opened, s.over = ticket, dict(codes), now, None
        s.on, s.left, s.seen, s.together, s.minutes_s = {}, {}, set(), None, 0

    def enter(s, code, device, now):
        side = s.codes.get(code)
        if side is None: return "no"
        if s.over is not None: return "over"
        if s.on.get(side, device) != device: return "other_device"
        if side not in s.on:
            s.on[side] = device; s.left.pop(side, None); s.seen.add(side)
            if len(s.on) == 2: s.together = now
        return "in"

    def drop(s, side, now):
        if side not in s.on or s.over is not None: return False
        if s.together is not None: s.minutes_s += now - s.together; s.together = None
        del s.on[side]; s.left[side] = now; return True

    def says(s, now):
        """What the counter sees: open, waiting, call_again, dropped, lost or over."""
        if s.over is not None: return "over"
        if "person" in s.on: return "open"
        if "person" in s.seen: return "lost" if now - s.left["person"] >= BACK_S else "dropped"
        return "call_again" if now - s.opened >= WAIT_S else "waiting"

    def end(s, now):
        if s.over is None:
            for side in list(s.on): s.drop(side, now)
            s.over = now
        return -(-s.minutes_s // 60)          # whole minutes, a started one counts


class Video:
    """One place: which sections serve by video, and which tickets asked for it."""
    def __init__(s): s.sections, s.asked, s.rooms = set(), set(), {}
    def switch(s, section, on): (s.sections.add if on else s.sections.discard)(section)
    def ask(s, ticket, section, via, state, on=True):
        if state != "waiting": return "too_late"
        if not on: s.asked.discard(ticket); return "in_person"
        if via not in WAYS: return "no_phone"
        if section not in s.sections: return "not_here"
        s.asked.add(ticket); return "video"
    def called(s, ticket, section, codes, now):
        """At the call. A second call for the same ticket keeps its room."""
        if ticket not in s.asked or section not in s.sections: return None
        if ticket not in s.rooms or s.rooms[ticket].over is not None: s.rooms[ticket] = Room(ticket, codes, now)
        else: s.rooms[ticket].opened = now
        return s.rooms[ticket]
    def sent_on(s, ticket, section, now):
        """The ticket goes to another section: the room closes; video stays only where that section has it."""
        if ticket in s.rooms: s.rooms[ticket].end(now)
        if ticket not in s.asked: return "in_person"
        if section in s.sections: return "video"
        s.asked.discard(ticket); return "come_in"
    def done(s, ticket, now):
        s.asked.discard(ticket); r = s.rooms.get(ticket); return r.end(now) if r else 0


def vectors():
    out, v = [], Video(); C = {"p": "person", "c": "counter"}
    def put(op, *a):
        if op == "enter": r = v.rooms[a[0]].enter(*a[1:])
        elif op == "drop": r = v.rooms[a[0]].drop(*a[1:])
        elif op == "says": r = v.rooms[a[0]].says(a[1])
        elif op == "called": x = v.called(a[0], a[1], C, a[2]); r = x is not None
        else: r = getattr(v, op)(*a)
        out.append([op, list(a), r])
    for x in (("ask", "t1", "SRV", "smartphone", "waiting"), ("switch", "SRV", True), ("ask", "t1", "SRV", "reception", "waiting"), ("ask", "t1", "SRV", "smartphone", "called"), ("ask", "t1", "SRV", "smartphone", "waiting"),
              ("called", "t9", "SRV", 0), ("called", "t1", "SRV", 100), ("says", "t1", 279), ("says", "t1", 280), ("called", "t1", "SRV", 290), ("says", "t1", 300), ("enter", "t1", "x", "d1", 300), ("enter", "t1", "c", "till", 300), ("enter", "t1", "p", "d1", 310),
              ("enter", "t1", "p", "d2", 311), ("enter", "t1", "p", "d1", 312), ("says", "t1", 320), ("drop", "t1", "person", 400), ("drop", "t1", "person", 401), ("says", "t1", 519), ("says", "t1", 520), ("enter", "t1", "p", "d2", 530),
              ("sent_on", "t1", "PAY", 561), ("enter", "t1", "p", "d2", 562), ("says", "t1", 562), ("done", "t1", 600), ("switch", "PAY", True), ("ask", "t2", "SRV", "smartphone", "waiting"), ("sent_on", "t2", "PAY", 610), ("ask", "t2", "PAY", "smartphone", "waiting", False),
              ("called", "t2", "PAY", 620), ("sent_on", "t2", "SRV", 630), ("switch", "SRV", False), ("ask", "t3", "PAY", "smartphone", "waiting"), ("called", "t3", "PAY", 700), ("enter", "t3", "p", "d", 701), ("enter", "t3", "c", "till", 702), ("done", "t3", 763), ("done", "t4", 800)): put(*x)
    return {"wait_s": WAIT_S, "back_s": BACK_S, "ways": list(WAYS), "steps": out}


PATH = os.path.join(os.path.dirname(__file__), "..", "contract", "vectors", "queuevideo.v1.json")
if __name__ == "__main__":
    with open(PATH, "w", encoding="utf-8") as f: json.dump(vectors(), f, ensure_ascii=False, separators=(",", ":")); f.write("\n")
