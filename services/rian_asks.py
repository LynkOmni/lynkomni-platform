"""A phone's question on the shop's own computer, and the records it may be answered from: the Business app on that same computer reads them, at that
moment and by the role of the person who asks (ts/src/rianrecords.ts rqPassages), so no copy of the records lies anywhere. When the app is closed or
slow, the question is answered without records, never from old ones. Nothing here is kept."""
import itertools, threading, time

WAIT_S, HOLD_S, MOST_ROWS, MOST_CHARS = 4, 20, 12, 6000


class Asks:
    def __init__(self, wait=WAIT_S, clock=time.monotonic):
        self.wait, self.clock, self.n = wait, clock, itertools.count(1)
        self.open, self.new, self.app_at = {}, threading.Condition(), None

    def read(self, role, branch, person, question, before=""):
        """For services/rian_host.py Host.records: [{"name", "text"}], empty when the app does not answer in time."""
        with self.new:
            if self.app_at is None or self.clock() - self.app_at > HOLD_S + 10:   # no app is listening: the phone does not wait
                return []
            i = next(self.n)
            row = self.open[i] = {"ask": {"id": i, "role": role, "branch": branch, "person": person, "question": question, "before": before}, "given": False, "rows": None}
            self.new.notify_all()
            self.new.wait_for(lambda: row["rows"] is not None, self.wait)
            self.open.pop(i, None)
            return row["rows"] or []

    def next(self, hold=HOLD_S):
        """For the app's page: the next question that needs records, or None after a while; the page then asks again."""
        with self.new:
            self.app_at = self.clock()
            self.new.wait_for(lambda: any(not r["given"] for r in self.open.values()), hold)
            self.app_at = self.clock()
            row = next((r for r in self.open.values() if not r["given"]), None)
            if row is None:
                return None
            row["given"] = True
            return row["ask"]

    def tell(self, i, rows):
        """The app's answer. {"ok"}: false when it came too late or is not what it should be."""
        fine = isinstance(rows, list) and len(rows) <= MOST_ROWS and all(isinstance(r, dict) and set(r) == {"name", "text"} and all(isinstance(v, str) and len(v) <= MOST_CHARS for v in r.values()) for r in rows)
        with self.new:
            row = self.open.get(i) if type(i) is int else None
            if row is None or not row["given"] or row["rows"] is not None:
                return {"ok": False}
            row["rows"] = rows if fine else []
            self.new.notify_all()
            return {"ok": fine}
