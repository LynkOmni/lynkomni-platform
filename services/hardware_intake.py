"""When hardware fails, the work still comes in (DRIVER UPDATE part C, master blueprint section 95, D18 to D24, D59), on the rules of
core/drivers.py (catalog/drivers.v1.json).

- Typing by hand: always with a reason; a row that touches money or stock waits for a second person's check (never the person who typed
  it); a door, gate or turnstile only with a manager's or the owner's role; card readers, fiscal devices, ballot scanners, security keys
  and the rest of by_hand.never are never typed (D24).
- Files, photos and paper forms: kept in LynkFiles under the intake (the type from its bytes, programs and archives refused), each with
  a check report; nothing joins while the report shows an error, money and stock rows wait for a second person, and accepted rows become
  the same events the hardware writes, marked came_in file or paper with the intake_id (contract version 21).
- Memory: records a device kept while cut off join once by device and sequence number, so a record already sent in a file never counts
  twice (D22).
No event carries a typed value, a file's name or content, a photo or a person's name; only fingerprints and counts.
"""
import hashlib, json, os, time

from contract.tools.validate_contract import uuid7
from core import drivers as D
from services.improvements import Table

_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(_ROOT, "contract", "event-payloads.v21.json"), encoding="utf-8") as _f:
    _EVENTS = json.load(_f)["events"]
DEVICE_TYPES = {n for n, e in _EVENTS.items() if "device" in e["origins"]}


class HardwareIntake:
    def __init__(s, p, now=time.time):
        s.p, s.now, db = p, now, p.c.store.db
        s.entries, s.intakes, s.seen = Table(db, "hw_entries"), Table(db, "hw_intakes"), Table(db, "hw_seen")

    def _emit(s, m, device, type_, payload):
        s.p.c.store.append(m, device, type_, payload)

    def _key(s, m, device, seq):
        return f"{m}|{device}|{seq}"

    def _join_rows(s, m, rows, came_in, intake_id):
        """Rows join once by device and sequence number; each becomes the event the hardware writes, marked how it came in."""
        keyed = [r for r in rows if "seq" in r and "device" in r]
        seen = [(r["device"], r["seq"]) for r in keyed if s.seen.get(s._key(m, r["device"], r["seq"]))]
        out = D.join_memory(seen, keyed)
        joined = out["joined"] + [r for r in rows if not ("seq" in r and "device" in r)]
        for r in joined:
            payload = {k: v for k, v in r.items() if k not in ("what", "device", "seq", "at")}
            payload["came_in"] = came_in
            if intake_id:
                payload["intake_id"] = intake_id
            s._emit(m, r.get("device", "server"), r["what"], payload)
            if "seq" in r and "device" in r:
                s.seen.put(s._key(m, r["device"], r["seq"]), {"intake": intake_id})
        return len(joined), out["duplicates"]

    # ---- typing by hand (D18 step 5, D24) ------------------------------------------------------------------------------------------
    def type_entry(s, m, device, by, kind, reason, row, pin_role=None):
        """A value typed by hand: refused where nothing may be typed; otherwise kept, and joined at once unless it waits for a second person."""
        p = D.by_hand_problems(kind, {"reason": reason, "by": by, "checked_by": "-", "pin_role": pin_role})
        p = [x for x in p if x not in ("second_person_missing", "second_person_is_same")]
        if p:
            raise PermissionError(p[0])
        if row.get("what") not in DEVICE_TYPES:
            raise ValueError("a typed row becomes an event a device may write")
        eid = uuid7()
        needs = bool(D.TOUCHES.get(kind))
        s.entries.put(eid, {"merchant": m, "device": device, "by": by, "kind": kind, "row": row, "state": "queued" if needs else "joined"})
        payload = {"entry_id": eid, "kind": kind, "reason": reason, "needs_second": needs, "came_in": "by_hand"}
        if pin_role:
            payload["pin_role"] = pin_role
        s._emit(m, device, "HardwareEntryTyped", payload)
        if not needs:
            s._join_rows(m, [row], "by_hand", None)
        return {"entry_id": eid, "state": "queued" if needs else "accepted", "needs_second": needs}

    def check_entry(s, m, device, entry_id, checked_by, confirmed=True):
        e = s.entries.get(entry_id)
        if not e or e["merchant"] != m:
            raise KeyError("unknown entry")
        if checked_by == e["by"]:
            raise PermissionError("second_person_is_same")
        if e["state"] != "queued":
            return e["state"]
        s._emit(m, device, "HardwareEntryChecked", {"entry_id": entry_id, "result": "confirmed" if confirmed else "returned", "came_in": "by_hand"})
        e["state"] = "joined" if confirmed else "returned"
        s.entries.put(entry_id, e)
        if confirmed:
            s._join_rows(m, [e["row"]], "by_hand", None)
        return e["state"]

    # ---- files, photos and paper forms (D19 to D21) ---------------------------------------------------------------------------------
    def send(s, m, device, by, kind, came_in, data, rows, form=None):
        """Checks an intake and keeps it with its report. Joins at once when nothing is wrong and no second person is needed."""
        report = D.check_file(kind, came_in, data, rows)
        if came_in == "paper" and not form:
            form = D.paper_form(kind)
        for r in rows or []:
            if not report["errors"] and r.get("what") not in DEVICE_TYPES:
                report["errors"].append({"code": "row_kind"}); report["accepted"] = 0
        iid = uuid7()
        doc = None
        if report["type"] not in D.FILES["refused"] and len(bytes(data)) <= D.FILES["max_bytes"] and not any(e["code"] in ("never_by_file", "no_file_for_kind", "no_paper_form") for e in report["errors"]):
            try:
                doc = s.p.files.store(m, by, "other", iid, "other", bytes(data))     # kept in LynkFiles under the intake (D20)
            except (ValueError, PermissionError):
                report["errors"].append({"code": "not_kept"}); report["accepted"] = 0
        s.intakes.put(iid, {"merchant": m, "device": device, "by": by, "kind": kind, "came_in": came_in, "rows": rows, "report": report,
                            "state": "failed" if report["errors"] else "sent", "document": doc})
        if report["type"] in ("csv", "json", "png", "jpeg", "webp", "pdf", "mp4"):
            sent = {"intake_id": iid, "kind": kind, "came_in": came_in, "sha256": hashlib.sha256(bytes(data)).hexdigest(), "file_type": report["type"], "rows": len(rows or [])}
            if form:
                sent["form"] = form
            if doc:
                sent["document_id"] = doc
            s._emit(m, device, "HardwareIntakeSent", sent)
        s._emit(m, "server", "HardwareIntakeChecked", {"intake_id": iid, "rows": report["rows"], "errors": len(report["errors"]), "needs_second": report["needs_second"]})
        if not report["errors"] and not report["needs_second"]:
            s._join(m, iid, None)
        return {"intake_id": iid, "report": report, "state": s.intakes.get(iid)["state"]}

    def check_intake(s, m, intake_id, checked_by):
        """A second person, never the sender, checks money and stock rows; then they join."""
        i = s.intakes.get(intake_id)
        if not i or i["merchant"] != m:
            raise KeyError("unknown intake")
        if not D.may_join(i["report"], i["by"], checked_by):
            raise PermissionError("errors" if i["report"]["errors"] else "second_person_is_same")
        if i["state"] == "sent":
            s._join(m, intake_id, checked_by)
        return s.intakes.get(intake_id)["state"]

    def _join(s, m, intake_id, checked_by):
        i = s.intakes.get(intake_id)
        joined, dup = s._join_rows(m, i["rows"], i["came_in"], intake_id)
        s._emit(m, "server", "HardwareIntakeJoined", {"intake_id": intake_id, "joined": joined, "duplicates": dup, "checked_by_second": bool(checked_by)})
        i["state"] = "accepted"; i["joined"], i["duplicates"] = joined, dup
        s.intakes.put(intake_id, i)

    def state(s, intake_id):
        return s.intakes.get(intake_id)["state"]

    # ---- memory (D22) ---------------------------------------------------------------------------------------------------------------
    def memory_read(s, m, device_id, kind, records):
        """Records a device kept while cut off: each joins once by device and sequence number, as the hardware wrote it."""
        if kind not in D.REGISTER["memory"]["kinds"]:
            raise ValueError("this kind keeps no memory")
        rows = [dict(r, device=device_id) for r in records]
        joined, dup = s._join_rows(m, rows, "hardware", None)
        seqs = [r["seq"] for r in rows] or [0]
        s._emit(m, "server", "HardwareMemoryRead", {"device_id": device_id, "kind": kind, "joined": joined, "duplicates": dup, "first_seq": min(seqs), "last_seq": max(seqs)})
        return {"joined": joined, "duplicates": dup}
