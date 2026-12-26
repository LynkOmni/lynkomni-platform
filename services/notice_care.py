"""NOTICE for people, teams and guests (owner, 25 December 2026; points 37 to 44, 64 to 70, 111 to 119, 122, 125 to 127 and 138).
Rules only in catalog/notice.v1.json and core/notice.py; every message still goes through services/messages.py. This keeps no words of
a message, no place and no reason a person gave: only settings, references and counts. Nothing here costs LynkOmni anything new: all
of it uses the bell, push and email that are there."""
import hashlib
import json
import time

from core import notice as N
from core.locale import local_dt

PERSON, TEAM, GUEST = N.REG["person"], N.REG["team"], N.REG["guest"]
DAY = 86400


def _clock(now, country):
    """The person's own weekday and minute: by their country, else UTC."""
    if country:
        d = local_dt(time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(now)), country)
        return d.weekday(), d.hour * 60 + d.minute
    t = time.gmtime(now)
    return t.tm_wday, t.tm_hour * 60 + t.tm_min


class NoticeCare:
    def __init__(self, notifier, settings, on_shift=None, on_call=None, emit=None, lead=None):
        """on_shift(person) and on_call(person): LynkAttend's and the rota's answers, None when the person has no shifts.
        lead(business, person): who hands out the work of that person, or None."""
        self.n, self.st = notifier, settings
        self.on_shift, self.on_call = on_shift or (lambda p: None), on_call or (lambda p: False)
        self.emit = emit or (lambda who, type_, payload: None)
        self.mine, self.held, self.guests, self.rung, self.must, self.drills, self.waits = {}, {}, {}, [], {}, [], {}
        self.lead, self.proofs, self.moved = lead or (lambda b, p: None), [], {}
        self.again, self.disaster = {}, set()

    # ---- one person
    def of(self, person):
        return self.mine.setdefault(person, {"how_much": "everything", "quiet": [], "discreet": False, "simple": False, "copies": {}, "later": [], "fewer": set()})

    def set_how_much(self, person, choice):
        if choice not in PERSON["how_much"]:
            raise ValueError("everything, important or danger")
        self.of(person)["how_much"] = choice

    def add_quiet(self, person, why, days, start, end):
        q = self.of(person)["quiet"]
        if why not in PERSON["quiet_reasons"] or not days or any(d not in range(7) for d in days) or start == end or not (0 <= start < 1440 and 0 <= end < 1440):
            raise ValueError("a reason from the list, at least one day, and two different times")
        if len(q) >= PERSON["quiet_most"]:
            raise ValueError("no more quiet times")
        q.append({"why": why, "days": sorted(set(days)), "from": start, "to": end})

    def remove_quiet(self, person, i):
        self.of(person)["quiet"].pop(i)

    def fewer(self, person, kind, on=True):
        """Fewer like this (point 41): this kind waits in the bell and rings nowhere, until the person takes it back. Never danger or security."""
        if not N.KINDS[kind]["can_turn_off"] or N.family(kind) in ("danger", "security"):
            raise PermissionError(f"{kind} always reaches the person")
        (self.of(person)["fewer"].add if on else self.of(person)["fewer"].discard)(kind)

    def set_discreet(self, person, on):
        self.of(person)["discreet"] = bool(on)

    def set_simple(self, person, on):
        self.of(person)["simple"] = bool(on)

    def rings(self, person, kind, weekday, minute):
        m = self.of(person)
        return N.rings(kind, m["how_much"], m["quiet"], weekday, minute, self.on_shift(person), self.on_call(person))

    def last_week(self, person, now, how_much=None, quiet=None, country=None):
        """'Last week you would have received this many' with other settings, before they are switched on (point 114)."""
        m, n = self.of(person), 0
        for l in self.n.lines.values():
            if l["person"] == person and now - 7 * DAY <= l["first_at"] <= now:
                n += N.rings(l["kind"], how_much or m["how_much"], m["quiet"] if quiet is None else quiet, *_clock(l["first_at"], country), self.on_shift(person), self.on_call(person)) == "ring"
        return n

    def pause_about(self, person, records):
        """After a loss or a change of plans: everything about it stops at once, everywhere. No reason is asked or kept."""
        self.st.of(person).setdefault("muted_records", set()).update(records)
        for l in self.n.lines.values():
            if l["person"] == person and l["record"] in records and N.family(l["kind"]) not in ("danger", "security"):
                l.update(cleared=True, updated=time.time())

    def start_again(self, person, records):
        self.st.of(person).setdefault("muted_records", set()).difference_update(records)

    # ---- a copy of danger messages to somebody the person trusts
    def ask_copy(self, person, trusted):
        if trusted == person:
            raise ValueError("choose someone else")
        self.of(person)["copies"][trusted] = "asked"

    def answer_copy(self, trusted, person, yes):
        c = self.of(person)["copies"]
        if c.get(trusted) != "asked":
            raise ValueError("nobody asked")
        if yes:
            c[trusted] = "yes"
        else:
            del c[trusted]

    def end_copy(self, person, trusted):
        self.of(person)["copies"].pop(trusted, None)

    def notify(self, kind, person, event_id, now, **kw):
        """The one door for a message to a person: their choices, then the engine, then the copy of a danger message."""
        st = self.st.prefs(person, now)
        st["muted_records"] = self.st.of(person).get("muted_records", set())
        why = "fewer" if kind in self.of(person)["fewer"] else self.rings(person, kind, *_clock(now, kw.get("country")))
        if why != "ring" and N.KINDS[kind]["can_turn_off"]:
            kw["contacts"] = ("bell",)
        if (kw.get("country") in self.disaster or "*" in self.disaster) and N.family(kind) not in ("danger", "security"):
            why, kw["contacts"] = "disaster", ("bell",)                       # the little line there is belongs to danger
        res = self.n.notify(kind, person, event_id, now, prefs=st, **kw)
        res["rings"] = why
        if why == "ring" and res.get("nid"):
            self.rung.append({"person": person, "role": kw.get("role"), "business": kw.get("business"), "kind": kind, "at": now, "nid": res["nid"]})
        if N.family(kind) == "danger" and res["state"] != "duplicate":
            for who, state in self.of(person)["copies"].items():
                if state == "yes":
                    self.n.notify(kind, who, event_id, now, business=kw.get("business"), record=kw.get("record"))
        return res

    def snooze(self, nid, person, minutes, now, until_done=False):
        """Again in so many minutes, once or until it is done (point 40). Danger is taken over or answered, never put off."""
        l = self.n.lines[nid]
        if l["person"] != person:
            raise PermissionError("only your own")
        if N.family(l["kind"]) == "danger":
            raise PermissionError("danger is not put off")
        if not PERSON["snooze_least_min"] <= minutes <= PERSON["snooze_most_min"]:
            raise ValueError("between 5 minutes and 7 days")
        self.again[nid] = {"at": now + minutes * 60, "every": minutes * 60 if until_done else None}

    def ring_again(self, now):
        """What was put off and is due: rings unless it is done, over, or the person is in a quiet time (then when that ends)."""
        out = []
        for nid, a in list(self.again.items()):
            l = self.n.lines.get(nid)
            if not l or l["done_by"] or l["cleared"] or (a["at"] <= now and not N.still_useful(l["kind"], l["at"], now)):
                del self.again[nid]
            elif a["at"] <= now and self.rings(l["person"], l["kind"], *_clock(now, None)) == "ring":
                out.append(nid)
                if a["every"]:
                    a["at"] = now + a["every"]
                else:
                    del self.again[nid]
        return out

    def set_disaster(self, country, on):
        """Weak or full networks after a disaster (point 124): in that country ("*" for everywhere) only danger and security go out; the rest waits in the bell."""
        (self.disaster.add if on else self.disaster.discard)(country)

    # ---- teams
    def before_sending(self, sender, receiver, kind, next_shift=None):
        """What the sender sees first (points 117 to 119): send, or send at the start of the receiver's next shift as the start choice."""
        if N.family(kind) in ("danger", "security") or self.on_shift(receiver) is not False or self.on_call(receiver):
            return {"start": "now", "other": None}
        return {"start": "then", "at": next_shift, "other": "urgent"}

    def send_at(self, person, kind, event_id, at, **kw):
        self.held.setdefault(at, []).append((kind, person, event_id, kw))

    def withdraw(self, event_id):
        """Taken back before it went out; after that the engine's own take_back."""
        n = 0
        for at in list(self.held):
            keep = [h for h in self.held[at] if h[2] != event_id]
            n += len(self.held[at]) - len(keep)
            self.held[at] = keep
        return n

    def due(self, now):
        out = []
        for at in sorted(a for a in self.held if a <= now):
            out += [self.notify(k, p, e, now, **kw) for k, p, e, kw in self.held.pop(at)]
        return out

    def not_for_me(self, nid, by, to=None, now=0):
        """One tap sends it to the right person; the rule that chose wrongly goes to the owner as a suggestion, never changed by itself."""
        l = self.n.lines[nid]
        to = to or self.lead(l["business"], by)                       # one tap without a name: to who hands out the work
        if to is None:
            raise PermissionError("nobody to pass it to: choose a person")
        if l["person"] != by or to == by:
            raise PermissionError("only your own, and to somebody else")
        if not l["business"]:
            raise PermissionError("your own account's messages are only yours")
        res = self.n.notify(l["kind"], to, f"{l['events'][0]}#passed", now, record=l["record"], business=l["business"], facts=l["facts"])
        if res.get("nid"):
            l.update(done_by=to, read=True, seen=True, updated=now)
            self.emit(l["business"], "suggestion", {"kind": l["kind"], "role": l["role"]})
        return res

    def must_read(self, business, ref, people):
        self.must[(business, ref)] = {p: False for p in people}

    def have_read(self, business, ref, person):
        m = self.must[(business, ref)]
        if person not in m:
            raise PermissionError("not addressed to this person")
        m[person] = True

    def unread(self, business, ref):
        return sorted(p for p, r in self.must[(business, ref)].items() if not r)

    def noise(self, business, now, days=7):
        """What rang most, by kind, never by person (point 66)."""
        out = {}
        for r in self.rung:
            if r["business"] == business and now - r["at"] <= days * DAY:
                out[r["kind"]] = out.get(r["kind"], 0) + 1
        return sorted(out.items(), key=lambda x: (-x[1], x[0]))

    def over_limit(self, business, now):
        """Roles that got more in the last hour than their job can take: told to the manager as a role, without a name."""
        per = {}
        for r in self.rung:
            if r["business"] == business and now - r["at"] < 3600 and r["role"]:
                per.setdefault((r["role"], r["person"]), []).append(r)
        lim = TEAM["job_limit_an_hour"]
        return sorted({role for (role, _), x in per.items() if len(x) > lim.get(role, 10**9)})

    def one_line(self, business, facts, role, holders, now):
        """Many facts at once: one message for each cause (core/notice.py fold)."""
        by = {f["id"]: f for f in facts}
        out = []
        for line in N.fold(sorted(facts, key=lambda f: f["at"])):
            f = by[line["ids"][0]]
            for p in holders:
                out.append((line["why"], len(line["ids"]), self.notify(f["kind"], p, f"{f['id']}", now, business=business, role=role, facts={"n": len(line["ids"])})))
        return out

    def trial(self, sent, switched_off):
        """A new kind goes to a few people first and stops by itself when many switch it off (point 138)."""
        if sent < TEAM["trial_people"]:
            return "trying"
        return "stopped" if switched_off * 100 >= sent * TEAM["trial_stop_pct"] else "open_to_all"

    def drill(self, chain, now, answers):
        """A practice of one danger chain: [{person_ref, seconds or None}] in calling order. Who answered first, and where it stopped."""
        first = next((i for i, a in enumerate(answers) if a["seconds"] is not None), None)
        d = {"chain": chain, "at": now, "practice": True, "answered_at_step": None if first is None else first + 1, "seconds": None if first is None else answers[first]["seconds"], "steps": len(answers)}
        self.drills.append(d)
        return d

    # ---- proof of sending, for notices the law asks for (point 140)
    def prove(self, nid):
        """Seals what is known of one message: when, which ways, its state and the fingerprint of what it was about. Never its words, and the
        person only as a fingerprint. Each seal holds the one before it, so a later change shows."""
        l = self.n.lines[nid]
        f = lambda x: hashlib.sha256(x.encode()).hexdigest()
        row = {"nid": nid, "business": l["business"], "kind": l["kind"], "person": f(f"{nid}|{l['person']}"), "at": l["updated"], "ways": sorted(l["channels"]),
               "about": f(json.dumps(l["facts"] or {}, sort_keys=True, default=str)), "before": self.proofs[-1]["seal"] if self.proofs else ""}
        self.proofs.append({**row, "seal": f(json.dumps(row, sort_keys=True))})
        return self.proofs[-1]

    def proofs_hold(self):
        """The number of the first proof that was changed afterwards, or None when all of them hold."""
        before = ""
        for i, p in enumerate(self.proofs):
            row = {k: v for k, v in p.items() if k != "seal"}
            if row["before"] != before or hashlib.sha256(json.dumps(row, sort_keys=True).encode()).hexdigest() != p["seal"]:
                return i
            before = p["seal"]
        return None

    # ---- moving in from another tool (point 139)
    def move_in(self, business, kind, items, by):
        """Rotas and rules wait here until a person approves them. A kind LynkOmni does not know is named, never guessed."""
        self.moved.setdefault(business, {})[kind] = {"items": items, "by": by, "approved": None}
        return {"waits": True, "to_match": sorted({i["kind"] for i in items if i["kind"] not in N.KINDS}) if kind == "notice_rules" else []}

    def approve_moved(self, business, kind, by):
        m = self.moved[business][kind]
        if by == m["by"]:
            raise PermissionError("somebody other than who brought it in approves it")
        if kind == "notice_rules" and any(i["kind"] not in N.KINDS for i in m["items"]):
            raise ValueError("some kinds still have to be matched")
        m["approved"] = by

    def on_call_now(self, business, team, day, step=1):
        m = self.moved.get(business, {}).get("on_call")
        return [i["staff"] for i in m["items"] if i["team"] == team and i["step"] == step and i["from"] <= day <= i["to"]] if m and m["approved"] else []

    def drill_due(self, chain, now):
        last = max((d["at"] for d in self.drills if d["chain"] == chain), default=None)
        return last is None or now - last >= 30 * DAY

    # ---- "Tell me when": one thing, one step, then it ends
    def tell_when(self, person, tracker, record, step, now):
        """step: the one the person waits for, or None for the last one."""
        if tracker not in GUEST["for"]:
            raise ValueError("only for something that is on its way or being made ready")
        self.waits[(person, tracker, record)] = {"step": step, "ends": now + GUEST["ends_after_days"] * DAY if now else None}

    def stop_telling(self, person, tracker, record):
        self.waits.pop((person, tracker, record), None)

    def reached(self, tracker, record, step, now, over=False):
        """Who asked to hear of this step; each is told once."""
        out = []
        for k, w in list(self.waits.items()):
            if k[1:] != (tracker, record):
                continue
            if w["ends"] and now >= w["ends"]:
                del self.waits[k]
            elif over or w["step"] == step:
                out.append(k[0])
                del self.waits[k]
        return out

    # ---- guests: one order, one ticket, no account
    def tell_me(self, tracker, record, contact_ref, now):
        """'Tell me when it is ready' without an account: contact_ref is a push link or a vault reference, never an address in words."""
        if tracker not in GUEST["for"]:
            raise ValueError("only for something that is on its way or being made ready")
        self.guests[(tracker, record)] = {"to": contact_ref, "ends": now + GUEST["ends_after_days"] * DAY}

    def guest_step(self, tracker, record, now, over=False):
        """Whom to tell about this step, or None. The last step, and time, end it by themselves."""
        g = self.guests.get((tracker, record))
        if not g or now >= g["ends"]:
            self.guests.pop((tracker, record), None)
            return None
        if over:
            del self.guests[(tracker, record)]
        return g["to"]


class UndoFirst:
    """An action from a notification waits ten seconds before it is done, so it can be undone (point 125). Never for danger."""
    def __init__(self, run):
        self.run, self.waiting = run, {}

    def act(self, nid, action, now, danger=False):
        if danger:
            self.run(nid, action)
            return "done"
        self.waiting[nid] = (action, now + PERSON["undo_s"])
        return "waiting"

    def undo(self, nid):
        return self.waiting.pop(nid, None) is not None

    def tick(self, now):
        for nid in [n for n, (_, at) in self.waiting.items() if at <= now]:
            self.run(nid, self.waiting.pop(nid)[0])
