"""LynkAssist and NOTICE (owner 2026-12-25, point 91): "Why did I get this?", "What did I miss?", "Fewer of these" and "Tell me when it is
ready". Answered by fixed rules from the registers, on the device where there is no internet, never by an AI model: so it costs LynkOmni
nothing. A setting changes only after Confirm, can be undone, and danger and security are never lowered."""
from core import notice as N
from services.assist_account import AccountAssist

NOTICE_SKILLS = ("notice_why", "notice_missed", "notice_quieter", "notice_tell_when")


class NoticeAssist(AccountAssist):
    def __init__(self, account, care, billing=None):
        super().__init__(account, billing)
        self.care = care
        self.handlers.update({"notice_why": self._why, "notice_missed": self._missed, "notice_quieter": self._quieter, "notice_tell_when": self._tell})

    def undo(self, person, entry_id, now=None):
        e = next((x for x in self.history.get(person, []) if x["id"] == entry_id), None)
        if not super().undo(person, entry_id, now):
            return False
        r = e["result"]
        if e["action"] == "notice_quieter":
            self.care.set_how_much(person, r["was"]) if r["what"] == "how_much" else self.care.st.mute(person, r["kind"], False)
        elif e["action"] == "notice_tell_when":
            self.care.stop_telling(person, r["tracker"], r["record"])
        return True

    def _own(self, person, nid):
        l = self.care.n.lines.get(nid)
        if not l or l["person"] != person:
            raise ValueError("not one of yours")
        return l

    def _why(self, person, nid, now=None):
        l = self._own(person, nid)
        k, p = N.KINDS[l["kind"]], N.present(l["kind"])
        return {"event": k["trigger"], "basis": k["basis"], "can_turn_off": k["can_turn_off"], "level": p["level"], "sound": p["sound"], "source": "catalog/messages.v1.json"}

    def _missed(self, person, since, now=None):
        mine = [l for l in self.care.n.lines.values() if l["person"] == person and not l["cleared"]]
        fresh = sorted((l for l in mine if l["at"] > since and not l["read"]), key=lambda l: (N.ORDER.index(N.family(l["kind"])), -l["at"]))
        waits = [l["nid"] for l in mine if N.KINDS[l["kind"]].get("actions") and not l["done_by"] and not l["acked"]]
        return {"three": [l["nid"] for l in fresh[:3]], "new": len(fresh), "waiting": waits}

    def _quieter(self, person, how_much=None, kind=None, now=None):
        if kind:
            self.care.st.mute(person, kind)                       # refuses what cannot be turned off
            return {"what": "kind", "kind": kind}
        was = self.care.of(person)["how_much"]
        self.care.set_how_much(person, how_much)
        return {"what": "how_much", "was": was, "now": how_much}

    def _tell(self, person, tracker, record, step=None, now=None):
        self.care.tell_when(person, tracker, record, step, now or 0)
        return {"tracker": tracker, "record": record, "step": step}
