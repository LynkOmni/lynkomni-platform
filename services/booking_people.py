"""Who a booking is for (LynkBooking section 8; catalog/details.v1.json): the names, the contact and the documents a service needs, for all of its services. platform.booking_people.

- They lie in the vault. The booking, its events and its messages never hold them; only the reference is kept, with the day it is deleted.
- The person who booked reads and changes them. The desks of the business that the booking is with read them, and nobody else. A document's number is asked for on its own, and each time it is
  written down who read it.
- Only what the register asks for that service is taken; anything else is refused, never quietly kept.
- Documents are gone two days after the last day, everything else thirty days after it.

Every answer is {"ok": True, ...} or {"ok": False, "why": a short reason}."""
import json
import os
import re
from datetime import date, datetime, timezone

from core.bookings import DAY, no
from services.improvements import Table

with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "details.v1.json"), encoding="utf-8") as _f: D = json.load(_f)
PAPERS_S, KEPT_S, FAR_S = D["keep_days"]["papers"] * DAY, D["keep_days"]["rest"] * DAY, 400 * DAY
OF_PERSON = {"given": 60, "family": 60, "y": 4, "m": 2, "d": 2, "nat": 2, "kind": 8}
OF_PAPER = {"no": 24, "from": 2, "ey": 4, "em": 2, "ed": 2}
OF_ALL = {"names": 6000, "land": 2, "tel": 20, "mail": 200, "plate": 15, "arrive": 10, "occasion": 20, "what": 200, "note": 500}


class BookingPeople:
    def __init__(s, platform):
        s.p, db = platform, platform.c.store.db; s.rows, s.of = Table(db, "bw_who"), Table(db, "bw_of")
        platform.booking_person.ops |= {"details": s._mine, "details_save": s._save}
        platform.bookings.ops |= {"people_of": s._people, "papers_of": s._papers}

    # ---- which business a booking is with, whatever kind it is
    def _where(s, who, i):
        """[(business, public id)] of a booking, tickets, a journey of several companies or an order of several things: only of this person; else []."""
        if (b := s.p.booking_work._booking(i)): return [(b["m"], i, b["from"])] if b["customer"] == who else []
        if (g := s.p.lines.trips.g.get(i)): l = [x["order"] for x in g["legs"]] if g["who"] == who else []
        else: l = next((r["refs"] for k, r in s.p.bookings.orders.o.items() if k.endswith(f"|{i}") and r["who"] == who), [])
        return [(b["m"], x, b["from"]) for x in l if (b := s.p.booking_work._booking(x))]

    @staticmethod
    def fields(need):
        r = D["services"][need["svc"]]; return {*r.get("always", []), *(r.get("border", []) if need.get("border") else []), *(r.get("vehicle", []) if need.get("vehicle") else []), *r["ask"]}

    def _clean(s, need, x):
        """What the register asks for and nothing more: (what is read every day, the documents), or a reason."""
        f = s.fields(need); n = int(need["n"]); l = x["people"]
        if not 1 <= n <= D["names_most"] or not 1 <= len(l) <= n: return "people"
        text = lambda o, k, most: str(o.get(k) or "").strip()[:most]
        people = [{k: text(p, k, m) for k, m in OF_PERSON.items() if k not in ("y", "m", "d", "nat", "kind") or (k in ("y", "m", "d") and "born" in f) or (k == "nat" and "nat" in f) or (k == "kind" and f & {"doc", "licence"})} for p in l]
        if any(not p["given"] or not p["family"] for p in people): return "name"
        if any(re.search(r"\d", p["given"] + p["family"]) for p in people): return "name"
        asks, papers = f & {"doc", "licence"}, [{"short": True} if p.get("short") and not p.get("later") else None if p.get("later") else {k: text(p, k, m) for k, m in OF_PAPER.items()} for p in l]
        if any(p and not p.get("short") and not (5 <= len(re.sub(r"[\s-]", "", p["no"])) <= 20) for p in papers) and asks: return "p:no"
        if not asks and any(text(p, "no", 24) for p in l): return "not_asked"
        rest = {k: text(x, k, m) for k, m in OF_ALL.items() if k in ("land", "tel", "mail", "names") or k in f}
        if any(text(x, k, 1) for k in ("plate", "occasion", "what", "note") if k not in f): return "not_asked"
        if not rest["tel"] or not rest["mail"]: return "contact"
        return {"people": people, "names_later": bool(x.get("names_later")), **rest}, papers if asks else []

    # ---- the person
    def _save(s, who, a, t):
        i, need = str(a["booking"]), {k: a["need"].get(k) for k in ("svc", "n", "kids", "border", "vehicle", "first", "until")}; at = s._where(who, i)
        if not at: return no("none")
        x = s._clean(need, a["set"])
        if isinstance(x, str): return no(x)
        last = min(max([w[2] for w in at] + [int(datetime.combine(date.fromisoformat(need["until"]), datetime.min.time(), timezone.utc).timestamp()) + DAY]), t + FAR_S); was = s.rows.get(f"{who}|{i}"); old = (s._read(was["papers"]) if was else None) or []
        for n, p in enumerate(x[1]):
            if p and p.get("short"): x[1][n] = old[n] if n < len(old) else None                        # not typed again: it stays as it was
        if was: s._gone(was)
        put = lambda kind, v: s.p.vault.put(f"person|{who}", kind, json.dumps(v, ensure_ascii=False, separators=(",", ":")))
        r = {"who": who, "need": need, "main": put("booking_people", x[0]), "papers": put("booking_papers", x[1]) if any(x[1]) else None, "until": last, "at": [[m, k] for m, k, _ in at]}
        s.rows.put(f"{who}|{i}", r)
        for m, k, _ in at: s.of.put(f"{m}|{k}", {"row": f"{who}|{i}"})
        return s._mine(who, {"booking": i}, t)
    def _read(s, ref): return json.loads(s.p.vault.get(ref) or "null") if ref else None
    def _mine(s, who, a, t):
        """The person's own; a document's number is only its last three characters, and typed again to change it."""
        out = []
        for k, r in s.rows.items():
            if r["who"] != who or (a.get("booking") and k != f"{who}|{a['booking']}"): continue
            main, papers = s._read(r["main"]), s._read(r["papers"]) or []
            out.append({"booking": k.partition("|")[2], "need": r["need"], "set": {**main, "people": [{**p, **(s._short(papers[i]) if i < len(papers) and papers[i] else {"later": True} if s.fields(r["need"]) & {"doc", "licence"} else {})} for i, p in enumerate(main["people"])]}})
        return {"ok": True, "details": out}
    @staticmethod
    def _short(p): return {**p, "no": p["no"][-3:], "short": True, "later": False}

    # ---- the desks of the business the booking is with
    def _row(s, e, m, by, a):
        if not e.may(by, "desk"): return None, "not_allowed"
        x = s.of.get(f"{m}|{a['booking']}"); r = s.rows.get(x["row"]) if x else None; return (r, None) if r else (None, "none")
    def _people(s, e, m, by, a):
        r, why = s._row(e, m, by, a)
        return no(why) if why else {"ok": True, "people": s._shown(r)}
    def at_desk(s, m, pub):
        """For the desks' own list (services/bookings.py): what is read every day, or None."""
        x = s.of.get(f"{m}|{pub}"); r = s.rows.get(x["row"]) if x else None; return s._shown(r) if r else None
    def of_desk(s, m, ids):
        """The same for the desks of lines, rides ahead and events: {the desk's own id: its public id} to who each is for."""
        return {i: w for i, pub in ids.items() if pub and (w := s.at_desk(m, pub))}
    def _shown(s, r):
        x, papers = s._read(r["main"]), s._read(r["papers"]) or []; asks = bool(s.fields(r["need"]) & {"doc", "licence"})
        return {**x, "svc": r["need"]["svc"], "n": r["need"]["n"], "people": [{**p, "paper": ("yes" if i < len(papers) and papers[i] else "later") if asks else None} for i, p in enumerate(x["people"])]}
    def _papers(s, e, m, by, a):
        """The whole documents, for the border or the hand-over of a vehicle. Each look is written down."""
        r, why = s._row(e, m, by, a)
        if why: return no(why)
        s.p.c.store.append(m, "server", "audit.viewed", {"viewer": by, "role": "desk", "filter": "booking_papers", "rows": 1})
        return {"ok": True, "papers": s._read(r["papers"]) or []}

    # ---- keeping no longer than needed
    def forget(s, who):
        """The account is closed. What a booking still ahead needs stays with the business until its day, as for any other customer."""
        for k, r in list(s.rows.items()):
            if r["who"] == who: s.rows.put(k, {**r, "who": ""})
    def _gone(s, r):
        for k in ("main", "papers"):
            if r[k]: s.p.vault.delete(r[k])
    def tick(s, now):
        for k, r in list(s.rows.items()):
            if r["papers"] and now >= r["until"] + PAPERS_S: s.p.vault.delete(r["papers"]); r = {**r, "papers": None}; s.rows.put(k, r)
            if now >= r["until"] + KEPT_S:
                s._gone(r); s.rows.pop(k)
                for m, i in r["at"]: s.of.pop(f"{m}|{i}")
