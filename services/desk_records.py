"""What the desks of one business keep together beside its bookings (section 8; catalog/desk-records.v1.json): the records of a page's engine, such as a hotel's bills and
rooms or a host's homes. The page works by its own engine (ts/src/hotellive.ts, ts/src/homelive.ts), also without internet; ts/src/deskrecords.ts sends what changed here.

- Every record has its own number. A change made on an older number is refused with what is true now, so nobody's work is overwritten unseen; the same change sent twice is one.
- The content is kept in the vault, because a bill or a room list can hold a person's name; the table keeps only its reference.
- A provider's reference is written by `provider` alone, never by a page. Whose role may write a record stands in the register, and is asked anew each time.
- This decides no place, no seat and no price: services/bookings.py does. Nothing here is written to the event log."""
import json
import os
import time

from core import bookings as B
from services.improvements import Table

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
R = json.load(open(os.path.join(ROOT, "catalog", "desk-records.v1.json"), encoding="utf-8"))
ROLES = {"set_up": ("owner", "manager"), "decide": ("owner", "manager"), "desk": ("owner", "manager", "desk"), "see": ("owner", "manager", "desk", "staff")}


SECOND = "\x1f"                                                                    # between the parts of an id made of several fields


def _broken(x):
    """Money and amounts are whole numbers; a number with a decimal part is refused, never rounded."""
    return isinstance(x, float) or (isinstance(x, int) and abs(x) > B.SAFE) or (isinstance(x, dict) and any(_broken(v) for v in x.values())) or (isinstance(x, list) and any(_broken(v) for v in x))


def _last(spec, data):
    """The first day on which this record is not kept any more; a record that must go and names no real day is refused."""
    g = spec.get("gone_after"); return B.day_plus(data[g["day"]], g["days"] + 1) if g and data is not None else None


def _refs(data, path):
    """Every value at a path such as "ref" or "parts.ref"."""
    if isinstance(data, list): return [v for x in data for v in _refs(x, path)]
    if not isinstance(data, dict): return []
    head, _, rest = path.partition("."); return _refs(data.get(head), rest) if rest else [data.get(head)]


def _kept(old, new):
    """Whether everything that was paid is still there, unchanged."""
    if old is None: return True
    if "parts" in old: return new is not None and all(not x["ref"] or (i < len(new["parts"]) and new["parts"][i] == x) for i, x in enumerate(old["parts"]))
    return not old.get("ref") or old == new


def _guests(g, x):
    """What only the guest may say in a record: their answer to a claim, or to an outage, by booking."""
    if x is None: return {}
    if g.get("rows"): return {r["booking"]: r[g["field"]] for r in x[g["rows"]] if r.get(g["field"])}
    return {x["booking"]: x[g["field"]]} if x[g["field"]] in g["values"] else {}


class DeskRecords:
    def __init__(s, platform): s.p, db = platform, platform.c.store.db; s.t, s.n, s.blocks = Table(db, "dr_records"), Table(db, "dr_count"), Table(db, "dr_desks"); s.seen = {}; s.books = Table(db, "dr_books")
    def _role(s, m, who): return s.p.bookings.engine(m).people.get(who)

    def _next(s, m, app): k = f"{m}|{app}"; n = (s.n.get(k) or {"n": 0})["n"] + 1; s.n.put(k, {"n": n}); return n
    def _data(s, r): return json.loads(s.p.vault.get(r["ref"])) if r["ref"] else None
    def _put(s, m, app, c, i, data):
        """The new content is kept and the older one is gone from the vault: what a desk deletes is deleted here too."""
        key = f"{m}|{app}|{c}|{i}"; old, n = s.t.get(key), s._next(m, app)
        last = _last(R["apps"][app]["collections"][c], data)
        s.t.put(key, {"v": n, **({"last": last} if last else {}), "c": c, "id": i, "ref": s.p.vault.put(f"desk|{m}", f"{app}_{c}", json.dumps(data, ensure_ascii=False)) if data is not None else None})
        if old and old["ref"]: s.p.vault.delete(old["ref"])
        return n

    def tick(s, now):
        """What is only needed around its day, such as what a guest may not eat, goes by itself (gone_after in the register), and every desk hears of it."""
        today = B.date_of(now, "Etc/GMT+12")                                       # the place on earth where a day ends last
        for k, r in list(s.t.items()):
            if r.get("last") and r["last"] < today: m, app, c, i = k.split("|", 3); s._put(m, app, c, i, None)

    def call(s, who, m, op, a, now=None):
        """The page's door; the person comes from the signed-in session."""
        s.p.bookings.t = int(time.time() if now is None else now); app = a.get("app") if isinstance(a, dict) else None; role = s._role(m, who)
        if app not in R["apps"] or role not in ROLES["see"]: return B.no("not_allowed")
        try: return {"read": s._read, "write": s._write, "desk": s._desk}[op](m, who, role, app, a)
        except (KeyError, TypeError, ValueError, AttributeError): return B.no("none")

    def _desk(s, m, who, role, app, a):
        """A number of its own for each device, so that two desks without internet never give one name to two things."""
        k = f"{m}|{str(a['device'])[:60]}"; had = s.blocks.get(k)
        if had is None: n = s._next(m, "desks"); s.blocks.put(k, {"n": n}); return {"ok": True, "desk": n}
        return {"ok": True, "desk": had["n"]}

    def _read(s, m, who, role, app, a):
        """What changed since a number the desk knows; a record that was taken away comes as null."""
        since, at, spec, here = int(a.get("since") or 0), f"{m}|{app}|", R["apps"][app]["collections"], s.p.bookings.at_desk(m); rows = []
        for k, r in s.t.items():
            if not k.startswith(at) or r["v"] <= since or (role == "staff" and spec[r["c"]]["write"] != "see"): continue          # who only cleans sees the rooms, never a bill
            d, b = s._data(r), spec[r["c"]].get("booking")
            if b and d is not None and (r["id"] if b == "key" else d["booking"]) not in here: continue                             # of a stay long gone, which this desk does not hold
            rows.append({"c": r["c"], "id": r["id"], "v": r["v"], "data": d})
        return {"ok": True, "n": (s.n.get(f"{m}|{app}") or {"n": 0})["n"], "rows": sorted(rows, key=lambda r: r["v"])}

    def _why_not(s, m, spec, i, by, old, new):
        """Why this person may not write this record; None when they may. Everything the page's engine asks of a second person is asked here again."""
        e = s.p.bookings.engine(m); role = e.people.get(by); has = lambda what: role in ROLES[what]; x = new if new is not None else old
        if not has(spec["write"]):
            may = spec.get("may"); f = may and may["field"]
            if not may or not has(may["role"]) or old is None or new is None or {**old, f: 0} != {**new, f: 0} or old.get(f) not in may["from"] or new.get(f) not in may["to"]: return "not_allowed"
        o = spec.get("only_by")
        if o and (not o.get("when") or any(x.get(f) in l and (old or {}).get(f) != x.get(f) for f, l in o["when"].items())) and x.get(o["field"]) != by: return "not_allowed"
        for g in spec.get("signed", ()):
            if new is None or new.get(g["field"]) not in g["values"] or (old or {}).get(g["field"]) == new[g["field"]]: continue
            if new.get(g["name"]) != by or not has(g["role"]): return "not_allowed"
            if g.get("not") and (old is None or old.get(g["not"]) == by): return "someone_else"
        if spec.get("guest") and new is not None and {**_guests(spec["guest"], old), **_guests(spec["guest"], new)} != _guests(spec["guest"], old): return "guest"
        b = None
        if spec.get("booking"):
            b = s.p.bookings.by_public(m, i if spec["booking"] == "key" else x.get("booking"))
            if b is None and old is None: return "no_booking"
        if new is not None and spec.get("adds") and (new["n"] * new["each"] != new["amount"] or sum(t["amount"] for t in new["to"]) != new["amount"]): return "parts"
        if spec.get("provider") and not _kept(old, new): return "paid"                                    # what was paid stays as it was: a mistake is put right with a line of its own
        own = {p["ref"] for p in b["paid"]} if b else set()                                             # what the cloud itself knows was paid for the booking
        for path in spec.get("provider", ()):
            had, now = _refs(old, path), _refs(new, path)
            if any(r and r not in now for r in had): return "paid"                                       # what a provider confirmed is never taken away by a page
            if any(r and r not in had and r not in own and not str(r).startswith(R["own_ref"]) and not (isinstance(new, dict) and new.get("way") in spec.get("own_ways", ())) for r in now): return "provider"
        return None

    def _write(s, m, who, role, app, a):
        out, bills = [], set()
        for x in a["list"][:R["most"]]:
            c, i, new = str(x["c"]), str(x["id"])[:300], x.get("data"); spec = R["apps"][app]["collections"].get(c)
            try:
                if spec is None or len(json.dumps(new, ensure_ascii=False)) > R["max_bytes"] or _broken(new) or (new is not None and spec["kind"] == "list" and SECOND.join(str(new[f]) for f in spec["id"]) != i): out.append({"c": c, "id": i, "ok": False, "why": "none", "v": 0, "data": None}); continue
                r = s.t.get(f"{m}|{app}|{c}|{i}"); old = s._data(r) if r else None; v = r["v"] if r else 0; _last(spec, new)
                if old == new: out.append({"c": c, "id": i, "ok": True, "v": v}); continue
                why = "changed" if int(x.get("v") or 0) != v else s._why_not(m, spec, i, str(x["by"]), old, new)
            except (KeyError, TypeError, ValueError, AttributeError): why, v, old = "none", 0, None
            out.append({"c": c, "id": i, "ok": False, "why": why, "v": v, "data": old} if why else {"c": c, "id": i, "ok": True, "v": s._put(m, app, c, i, new)})
            if not why: s._ask_guests(m, app, c, i, old, new)
            if not why and (app, c) == ("hotel", "claims") and new and new["state"] == "taken" and (old or {}).get("state") != "taken": s.p.deposits.claimed(m, new)
            if not why and app == "hotel" and c in ("paid", "items"): bills.add((new or old)["booking"])
        for b in sorted(bills): s._books(m, b)
        return {"ok": True, "done": out}

    # ---- what a guest answers for themselves
    def _ask_guests(s, m, app, c, i, old, new):
        """Whoever has to answer is told, once for each question."""
        if new is None or (app, c) not in (("hotel", "claims"), ("homes", "outages")): return
        for b in ([new["booking"]] if c == "claims" and new["state"] == "asked" else [r["booking"] for r in new["rows"] if not r["answer"]] if c == "outages" else []):
            x = s.p.bookings.by_public(m, b)
            if x and not x["customer"].startswith("pii_") and "#" not in x["customer"]: s.p.notifier.notify("booking_asks_you", x["customer"], f"asks:{m}|{c}|{i}|{b}", s.p.bookings.t, business=m, record=b)
    def asks(s, m, mine):
        """The questions about these bookings, for the guest's own ticket. mine: the long ids of the guest's bookings."""
        dm = [{"kind": "damage", "id": i, **{k: c[k] for k in ("booking", "amount", "state", "taken")}, "before": c["before"]["t"], "after": c["after"]["t"]} for i, c in s.all(m, "hotel", "claims").items() if c["booking"] in mine]
        return dm + [{"kind": "outage", "id": i, "booking": r["booking"], "amount": r["back"], "here": r["here"], "state": r["answer"] or "asked"} for i, o in s.all(m, "homes", "outages").items() for r in o["rows"] if r["booking"] in mine]
    def answer(s, m, booking, kind, i, how):
        """The guest's own answer, once. services/bookings.py has made sure that it is their booking and does what it means for the price."""
        app, c = {"damage": ("hotel", "claims"), "outage": ("homes", "outages")}[kind]; x = json.loads(json.dumps(s.all(m, app, c)[i]))
        if kind == "damage":
            if x["booking"] != booking or x["state"] != "asked" or how not in ("yes", "no"): return B.no("already")
            x.update({"state": "accepted", "taken": x["amount"]} if how == "yes" else {"state": "disputed"})
        else:
            r = next(r for r in x["rows"] if r["booking"] == booking)
            if r["answer"] or how not in ("stay", "leave"): return B.no("already")
            r["answer"] = how
        s._put(m, app, c, i, x)
        if kind == "damage" and how == "yes": s.p.deposits.claimed(m, x)
        return {"ok": True}

    def all(s, m, app, c):
        """One kind of record as the cloud's own rules read it (core/stay_rules.py): id to content."""
        n = (s.n.get(f"{m}|{app}") or {"n": 0})["n"]; k = (m, app); had = s.seen.get(k)
        if had is None or had[0] != n:
            at, l = f"{m}|{app}|", {}
            if n:
                for key, r in s.t.items():
                    if key.startswith(at) and r["ref"]: l.setdefault(r["c"], {})[r["id"]] = s._data(r)
            had = s.seen[k] = (n, l)
        return had[1].get(c, {})

    def provider(s, m, app, c, i, reference, part=None):
        """The payment partner's own answer, written by the cloud alone. The same answer twice changes nothing."""
        spec, r = R["apps"][app]["collections"][c], s.t.get(f"{m}|{app}|{c}|{i}")
        if r is None or not spec.get("provider") or not reference: return B.no("none")
        d = s._data(r); x = d["parts"][part] if part is not None else d
        if x["ref"]: return {"ok": True} if x["ref"] == reference else B.no("paid_already")
        x["ref"] = reference; s._put(m, app, c, i, d)
        if app == "hotel" and c == "paid": s._books(m, d["booking"])
        return {"ok": True}

    def _books(s, m, booking):
        """What a guest's bill brings into the books (services/booking_office.py), each payment once: cash into the till, a provider's into the clearing account, one given back out again. What is
        on a company's invoice belongs to the invoice. The town's tax is never the house's income: once the bill is paid it is owed to the town."""
        b = s.p.bookings.by_public(m, booking)
        if b is None: return
        own, O, k = {p["ref"] for p in b["paid"]}, s.p.booking_office, f"{m}|{booking}"; had = s.books.get(k) or {"done": [], "tax": 0}; done, tax = list(had["done"]), had["tax"]
        items = [x for x in s.all(m, "hotel", "items").values() if x["booking"] == booking]; paid = [x for x in s.all(m, "hotel", "paid").values() if x["booking"] == booking and x["ref"]]
        for x in paid:
            if x["key"] in done or x["ref"] in own or x["way"] == "company": continue
            box = "1000" if x["way"] == "cash" else "1010"; done.append(x["key"])
            if x["amount"] > 0: O.taken(m, booking, x["amount"], box)
            else: O.back(m, booking, -x["amount"], box)
        due = sum(x["amount"] for x in items if x["kind"] == "tax") if items and sum(x["amount"] for x in paid) >= sum(x["amount"] for x in items) else 0
        if due != tax: O.town_tax(m, due - tax)
        s.books.put(k, {"done": done, "tax": due})
