"""LynkCheck's papers, marks, badges, access reviews, inspections and pick-up (CHECK UPDATE, blueprint 117.5, 117.11 and 117.18; section 7), on
the rules of catalog/checks.v1.json. Days are whole days since 1970 in the business's own time zone; the caller says which day it is.

- A mark is worked out from the papers each time it is asked, so it can never outlive the paper it rests on.
- Nobody accepts their own paper, confirms their own access or inspects what they run.
- An event names the kind and the day, never the person."""
import hashlib
import hmac
import secrets
import time
import uuid

from core import badges as B
from core import checks as CK
from core.queue_tickets import ALPHABET

R = CK.REGISTER
MAY = ("owner", "manager", "reviewer")


class CheckPapers:
    def __init__(s, platform):
        s.p = platform
        s.papers, s.needs, s.told, s.had = {}, {}, set(), {}          # had: (merchant, group, holder) -> the mark as last told
        s.langs = {}                                                    # (merchant, holder) -> the language they read
        s.members, s.badges = {}, {}                                    # (merchant, holder) -> group; badge id -> row
        s.by_number, s.asks, s.wrong, s.day_ = {}, {}, {}, None          # badge number -> badge id; today's asks and wrong tries, as digests only
        s.access, s.rounds, s.items, s.pick, s.leaving = {}, {}, {}, {}, {}                # leaving: (merchant, holder) -> their last day

    def _signal(s, m, type_, payload): s.p.cloud.write(m, type_, payload)
    @staticmethod
    def _may(role):
        if role not in MAY: raise PermissionError("the owner, a manager or a reviewer decides this")

    def _plan(s, m):
        if not s.p.billing.entitlement(m, "lynkcheck")["inspections_badges_access_rounds"]: raise PermissionError("a higher plan has badges, access reviews and inspections")

    # ---- papers and the mark that rests on them
    def need(s, m, role, group, kinds):
        """The papers everyone in a group must have, such as riders."""
        s._may(role)
        if not kinds or set(kinds) - set(R["papers"]["kinds"]): raise ValueError("unknown paper")
        s.needs[(m, group)] = list(dict.fromkeys(kinds))

    def join(s, m, holder, group, lang="en"):
        if (m, group) not in s.needs: raise ValueError("unknown group")
        s.members[(m, holder)] = group; s.langs[(m, holder)] = lang

    def add(s, m, holder, kind, file_digest, until_day, by):
        if kind not in R["papers"]["kinds"]: raise ValueError("unknown paper")
        i = uuid.uuid4().hex; s.papers[i] = {"merchant": m, "holder": holder, "kind": kind, "file": file_digest, "until": until_day, "state": "waiting", "added_by": by, "decided_by": None, "why": None}; return i

    def decide(s, m, actor, role, paper, yes, why=None, day=None):
        s._may(role); x = s.papers.get(paper)
        if not x or x["merchant"] != m: raise ValueError("unknown paper")
        if actor == x["holder"]: raise PermissionError("nobody accepts their own paper")
        if x["state"] != "waiting": raise ValueError("not_now")
        if not yes and why not in R["papers"]["refuse"]: raise ValueError("say why, so they can fix it")
        if yes and day is not None and x["until"] <= day: raise ValueError("this paper has already ended")
        x.update(state="accepted" if yes else "refused", decided_by=actor, why=None if yes else why); return x["state"]

    def lacks(s, m, holder, day):
        """The papers this holder lacks on this day; empty means the mark shows."""
        g = s.members.get((m, holder)); have = {x["kind"] for x in s.papers.values() if x["merchant"] == m and x["holder"] == holder and x["state"] == "accepted" and x["until"] > day}
        return [k for k in s.needs.get((m, g), []) if k not in have] if g else None

    def marked(s, m, holder, day): return s.lacks(m, holder, day) == []

    def day(s, m, day):
        """Once a day: whom to remind and whose mark went or came back. Asked twice, it tells nothing twice."""
        for (mm, h), last in list(s.leaving.items()):
            if mm == m and last < day: s.left(m, h)
        latest, have = {}, {}
        for i, x in s.papers.items():
            if x["merchant"] == m and x["state"] == "accepted":
                k = (x["holder"], x["kind"]); have.setdefault(x["holder"], set())
                if x["until"] > day: have[x["holder"]].add(x["kind"])
                if k not in latest or x["until"] > s.papers[latest[k]]["until"]: latest[k] = i
        remind = []
        for (h, kind), i in latest.items():
            left = s.papers[i]["until"] - day; mark = next((d for d in sorted(R["papers"]["remind_days"]) if 0 < left <= d), None)      # the nearest reminder still ahead: a missed day is caught up once
            if (m, h) in s.members and kind in s.needs[(m, s.members[(m, h)])] and mark and (i, mark) not in s.told: s.told.add((i, mark)); remind.append({"holder": h, "kind": kind, "days": left})
        gone, back = [], []
        for (mm, h), g in s.members.items():
            if mm != m: continue
            miss = [k for k in s.needs[(m, g)] if k not in have.get(h, ())]; was = s.had.get((m, g, h))
            if was and miss: gone.append({"holder": h, "lacks": miss}); s._signal(m, "CheckMarkRemoved", {"group": g, "kinds": miss, "day": day})
            if was is False and not miss: back.append(h)
            s.had[(m, g, h)] = not miss
        return {"remind": sorted(remind, key=lambda r: (r["days"], r["holder"], r["kind"])), "gone": sorted(gone, key=lambda r: r["holder"]), "back": sorted(back)}

    # ---- badges
    def badge(s, m, role, holder, kind, now=None):
        s._may(role); s._plan(m)
        if kind not in R["badges"]["kinds"]: raise ValueError("unknown badge")
        for b in s.badges.values():
            if b["merchant"] == m and b["holder"] == holder and b["on"]: b["on"] = False                       # a new badge ends the old one
        i = uuid.uuid4().hex[:12]; s.badges[i] = {"merchant": m, "holder": holder, "kind": kind, "secret": secrets.token_bytes(32), "on": True}
        n = B.number(secrets.randbits(63))
        while n in s.by_number: n = B.number(secrets.randbits(63))                                             # a number is never used twice, not even after its badge stopped
        s.badges[i]["number"] = n; s.by_number[n] = i; return i

    def _face(s, b, step):
        v = int.from_bytes(hmac.new(b["secret"], str(step).encode(), "sha256").digest()[:8], "big"); out = ""
        for _ in range(R["badges"]["length"]): v, r = divmod(v, len(ALPHABET)); out += ALPHABET[r]
        return out

    def _digits(s, b, step):
        d = R["badges"]["proof_digits"]; return f"{int.from_bytes(hmac.new(b['secret'], f'n{step}'.encode(), 'sha256').digest()[:8], 'big') % 10 ** d:0{d}d}"

    def proof(s, m, holder, badge, now=None):
        """The changing numbers, for the person's own phone only."""
        b = s.badges[badge]
        if (b["merchant"], b["holder"]) != (m, holder) or not b["on"]: raise PermissionError("not your badge")
        c, t = R["badges"]["change_seconds"], int(time.time() if now is None else now); return {"numbers": s._digits(b, t // c), "seconds_left": c - t % c}

    def face(s, badge, now=None): return s._face(s.badges[badge], int(time.time() if now is None else now) // R["badges"]["change_seconds"])

    def _today(s, b, day): return b["on"] and s.leaving.get((b["merchant"], b["holder"]), day) >= day and ((b["merchant"], b["holder"]) not in s.members or s.marked(b["merchant"], b["holder"], day))

    def ask(s, number, asker, day, proof=None, now=None):
        """Is this agent real? For anyone, with no account. asker: whatever tells one asker from another (a phone, a session); only a digest of
        it stays, for one day, to slow down guessing."""
        if s.day_ != day: s.day_, s.asks, s.wrong = day, {}, {}
        num, who = B.tidy(number), hashlib.sha256(f"{day}:{asker}".encode()).hexdigest()
        say = lambda native, b=None: {"native": native, "result": CK.result(B.KIND, native), "business": s.p.market.shop_name(b["merchant"]) if b else None, "kind": b["kind"] if b else None}
        if not B.written_right(num): return say("mistyped")
        s.asks[who] = s.asks.get(who, 0) + 1
        if s.asks[who] > R["badges"]["asks_per_day"]: return say("too_many")
        b = s.badges.get(s.by_number.get(num)); works = bool(b) and s._today(b, day); ok = None
        if works and proof is not None:
            step, p = int(time.time() if now is None else now) // R["badges"]["change_seconds"], B.tidy(proof) or ""
            ok = any(hmac.compare_digest(s._digits(b, step - i), p) for i in range(R["badges"]["typed_late_steps"] + 1))
            if not ok:
                w = s.wrong.setdefault(num, set()); new = who not in w; w.add(who)
                if new and len(w) == R["badges"]["copied_after"]: s._signal(b["merchant"], "BadgeMaybeCopied", {"kind": b["kind"], "day": day})      # told once a day
        a = B.answer(works, ok); return say(a, b if a in ("here", "number_only") else None)

    def copies(s, m, role):
        """The numbers a copy may be in use of today, for the owner or a manager: a new badge ends the old number."""
        s._may(role); return sorted(n for n, w in s.wrong.items() if B.copied(len(w)) and s.badges[s.by_number[n]]["merchant"] == m)

    def works_here(s, badge, code, day, now=None):
        """Does this person work here today? Yes or no, and for whom; never a name or why not."""
        b, step = s.badges.get(badge), int(time.time() if now is None else now) // R["badges"]["change_seconds"]
        ok = bool(b) and s._today(b, day) and any(hmac.compare_digest(s._face(b, step - i), str(code).upper()) for i in range(R["badges"]["late_steps"] + 1))
        return {"yes": ok, "business": s.p.market.shop_name(b["merchant"]) if ok else None, "kind": b["kind"] if ok else None}

    def left(s, m, holder):
        """Someone left or changed role: badge, membership and accesses stop at once."""
        n = 0; s.leaving.pop((m, holder), None)
        for b in s.badges.values():
            if b["merchant"] == m and b["holder"] == holder and b["on"]: b["on"] = False; n += 1
        s.members.pop((m, holder), None)
        for a in s.access.values():
            if a["merchant"] == m and a["holder"] == holder and a["state"] == "on": a["state"] = "ended"; n += 1
        return n

    def leaves(s, m, holder, last_day, day):
        """The last day is still a working day; the day after, everything has stopped."""
        if last_day < day: return s.left(m, holder)
        s.leaving[(m, holder)] = last_day; return 0

    # ---- who still needs which access
    def grant(s, m, role, holder, what, manager):
        s._may(role); s._plan(m); i = uuid.uuid4().hex; s.access[i] = {"merchant": m, "holder": holder, "what": what, "manager": manager, "state": "on"}; return i

    def open_round(s, m, role, day):
        """A round for every access that is on. One whose holder is its own manager goes to the owner."""
        s._may(role); s._plan(m)
        if any(r["merchant"] == m and r["open"] for r in s.rounds.values()): raise ValueError("a round is already open")
        i = uuid.uuid4().hex; s.rounds[i] = {"merchant": m, "open": True, "due": day + R["access"]["answer_days"], "ask": {a: ("owner" if x["manager"] == x["holder"] else x["manager"]) for a, x in s.access.items() if x["merchant"] == m and x["state"] == "on"}, "said": {}}; return i

    def answer(s, round_, actor, access, keep):
        r = s.rounds[round_]
        if not r["open"] or r["ask"].get(access) != actor: raise PermissionError("this access is not yours to confirm")
        r["said"][access] = bool(keep)
        if not keep: s.access[access]["state"] = "ended"

    def close_round(s, round_, day):
        """On the due day what nobody answered is paused, with a notice; nothing is deleted."""
        r = s.rounds[round_]
        if day < r["due"] and len(r["said"]) < len(r["ask"]): raise ValueError("not_now")
        quiet = [a for a in r["ask"] if a not in r["said"] and s.access[a]["state"] == "on"]
        for a in quiet: s.access[a]["state"] = "paused"
        r["paused"] = quiet
        r["open"] = False; out = {"kept": sum(r["said"].values()), "ended": sum(not v for v in r["said"].values()), "paused": len(quiet)}; s._signal(r["merchant"], "CheckAccessReviewed", out); return out

    def restore(s, m, actor, role, access):
        s._may(role); a = s.access[access]
        if a["merchant"] != m or a["state"] != "paused": raise ValueError("not_now")
        if actor == a["holder"]: raise PermissionError("nobody restores their own access")
        a["state"] = "on"

    # ---- inspections
    def item(s, m, role, name, kind, lines, every_days, runs_it, first_day):
        """`lines`: [{id, picture}] the questions; `runs_it`: who may not inspect it."""
        s._may(role); s._plan(m)
        if kind not in R["inspections"]["kinds"] or not lines or every_days < 1: raise ValueError("an item has a kind, its lines and how often")
        i = uuid.uuid4().hex; s.items[i] = {"merchant": m, "name": name, "kind": kind, "lines": lines, "every": every_days, "runs": set(runs_it), "due": first_day, "last": None, "history": []}; return i

    def inspect(s, item, inspector, answers, pictures, signed, day):
        """Every line answered, pictures where asked, signed; the next day it is due starts from the day it was done."""
        x = s.items[item]; ids = [l["id"] for l in x["lines"]]
        if inspector in x["runs"]: raise PermissionError("someone who does not run it inspects it")
        if set(answers) != set(ids) or not signed: raise ValueError("answer every line and sign")
        if any(l.get("picture") and not pictures.get(l["id"]) for l in x["lines"]): raise ValueError("a picture is missing")
        ok = all(answers[i] is True for i in ids); x["last"] = {"day": day, "by": inspector, "passed": ok, "not_right": [i for i in ids if answers[i] is not True]}; x["history"].append(x["last"])
        if ok: x["due"] = day + x["every"]
        return x["last"]

    def item_state(s, item, day):
        x = s.items[item]
        if x["last"] and not x["last"]["passed"]: return "not_passed"
        return "overdue" if day >= x["due"] and (not x["last"] or x["last"]["day"] != day) else "waiting" if not x["last"] else "passed"

    def remind_inspections(s, m, day):
        """What to tell today: due soon at each mark, and overdue once. Asked twice, it tells nothing twice."""
        out = []
        for r in s.due(m, day):
            x = s.items[r["item"]]; mark = "overdue" if r["state"] == "overdue" else next((d for d in sorted(R["inspections"]["remind_days"]) if 0 < r["days"] <= d), None)
            if mark and ("item", r["item"], x["due"], mark) not in s.told: s.told.add(("item", r["item"], x["due"], mark)); out.append({**r, "due_day": x["due"], "mark": mark})
        return out

    def due(s, m, day): return sorted(({"item": i, "name": x["name"], "days": x["due"] - day, "state": s.item_state(i, day)} for i, x in s.items.items() if x["merchant"] == m and x["due"] - day <= max(R["inspections"]["remind_days"])), key=lambda r: (r["days"], r["name"]))

    # ---- a child at the gate
    def named(s, m, child, parent, people):
        """The people a parent named, by the parent alone; each must have a passed identity check of their own."""
        s.pick[(m, child)] = {"parent": parent, "people": set(people) | {parent}}

    def may_take(s, m, child, person, now=None):
        x = s.pick.get((m, child)); ok = bool(x) and person in x["people"] and bool(s.p.check_cases._good(person, "identity", int(time.time() if now is None else now)))
        return CK.outcome("child.pick_up", "named" if ok else "ask_parent")
