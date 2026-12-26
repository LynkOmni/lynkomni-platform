"""Back and Forward everywhere (NAVIGATION UPDATE, master blueprint section 102).

The reference rules for the one shared history part. ts/src/history.ts runs the same rules on the browser's own
history and must agree on every case of contract/vectors/history.v1.json (python3 tools/history_vectors.py).
Every rule lives in catalog/navigation.v1.json "history"; nothing here is typed twice.

A History is one person's trail on one device: its entries (an address, the kind of move that made it, the flow it
belongs to and the saved view state), where the person is in it, and the pop-ups open on top. Every answer is plain
data, so the cloud, the device and the tests read it the same way.
"""
import json
import os
import re
from urllib.parse import urlsplit, parse_qsl

from core.navigation import NAV

RULES = NAV["history"]
DEVICES = ("phone", "tablet", "computer")
with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "addresses.v1.json"), encoding="utf-8") as _f:
    PUBLIC_HOSTS = tuple(h["host"] for h in json.load(_f)["hosts"] if h.get("indexed"))


def cache_headers(host):
    """The headers for a page on a host: private (not indexed, or unknown) is never cached, so Back after sign-out or Lock
    never shows it from memory; public may be kept and is checked again before reuse."""
    return dict(RULES["cache"]["public" if (host or "").lower() in PUBLIC_HOSTS else "private"])


def unsaved_field(name, kind="text", kept=False):
    """Whether typing in this field counts as unsaved work (Leave without saving?): never a search, filter or a field
    already kept as a draft, never a secret, never a kind that holds no typing."""
    if kept or kind in RULES["unsaved"]["skip_kinds"]:
        return False
    words = re.split(r"[^a-z0-9]+", re.sub(r"([a-z0-9])([A-Z])", r"\1_\2", name or "").lower())   # any word of the name, not only its ends
    return not (_secret(name or "") or any(w in RULES["never_in_address"] for w in words))


def move_kind(kind, device="computer"):
    """What a move does to the history: push (a new place), replace (the same place, another view) or none."""
    how = RULES["moves"].get(kind)
    if how is None:
        raise ValueError(f"unknown move {kind!r}")
    if isinstance(how, dict):
        return how[device if device in how else "computer"]
    return how


def _secret(name):
    n = re.sub(r"([a-z0-9])([A-Z])", r"\1_\2", name).lower().replace("-", "_")   # staffPin and staff-pin read as staff_pin
    return any(n == w or n.endswith("_" + w) or n.startswith(w + "_") for w in RULES["never_in_address"])


def address_problems(address):
    """Names in an address that would put a secret into history (codes, tokens, PINs and the rest). Empty is safe."""
    parts = urlsplit(address)
    found = [k for k, _ in parse_qsl(parts.query, keep_blank_values=True) if _secret(k)]
    found += [k for k, _ in parse_qsl(parts.fragment, keep_blank_values=True) if "=" in parts.fragment and _secret(k)]
    return sorted(set(found))


def key_action(key="", alt=False, meta=False, ctrl=False, button=None):
    """Which way a key or mouse button goes: back, forward or None. The same on every device and in every direction."""
    if button is not None:
        name = f"mouse:{button}"
    else:
        mods = ("Alt+" if alt else "") + ("Meta+" if meta else "") + ("Control+" if ctrl else "")
        name = mods + key
    for way in ("back", "forward"):
        if name in RULES["keys"][way]:
            return way
    return None


def leave_check(screen=None, dirty=False):
    """Before leaving a page: None to go, or what to ask (a focus screen mid-way, or unsaved changes)."""
    if screen in RULES["focus_screens"]:
        return {"ask": "focus", "choices": ["leave", "stay"]}
    if dirty:
        return {"ask": "unsaved", "choices": list(RULES["unsaved_choices"])}
    return None


class History:
    def __init__(self, address, device="computer", shared=False, outside=False, parent=None):
        if device not in DEVICES:
            raise ValueError(f"unknown device {device!r}")
        self.device, self.shared = device, shared
        self.entries = [{"address": address, "kind": "page", "flow": None, "state": {}}]
        self.index = 0
        self.popups = []
        self._recent = []
        self.outside = outside
        self.parent = parent
        self._seen(address, "page")

    # -- reading ----------------------------------------------------------------------------------------------------
    @property
    def here(self):
        return self.entries[self.index]

    def snapshot(self):
        return {"index": self.index, "addresses": [e["address"] for e in self.entries],
                "popups": list(self.popups), "recent": self.recent()}

    def can_back(self):
        return bool(self.popups) or self.index > 0 or (self.outside and self.parent is not None)

    def back_to(self):
        """The address Back goes to, so the arrow can name it; None while a pop-up is open or nothing is behind."""
        if self.popups:
            return None
        if self.index > 0:
            return self.entries[self.index - 1]["address"]
        return self.parent if self.outside else None

    def arrive(self, behind):
        """Opened from a link, an email, a notification, a QR code or a search result: the places above this page are built
        behind it, the start page first, so Back walks up inside LynkOmni and never straight out of it."""
        here = self.entries[self.index]
        for a in behind:
            if address_problems(a):
                return {"did": "refused", "why": "secret_in_address", "names": address_problems(a)}
        self.entries = [{"address": a, "kind": "page", "flow": None, "state": {}} for a in behind if a != here["address"]] + [here]
        self.index = len(self.entries) - 1
        self.popups, self.outside, self.parent = [], False, None
        return {"did": "arrived", "behind": [e["address"] for e in self.entries[:-1]]}

    def can_forward(self):
        return not self.popups and self.index < len(self.entries) - 1

    def recent(self):
        """The last places visited, newest first, on this device only and never on a shared device."""
        return [] if self.shared and not RULES["recent"]["shared_devices"] else list(self._recent)

    # -- moving -----------------------------------------------------------------------------------------------------
    def _seen(self, address, kind):
        if self.shared or kind not in ("page", "record"):
            return
        self._recent = [address] + [a for a in self._recent if a != address]
        del self._recent[RULES["recent"]["max"]:]

    def move(self, kind, address, state=None, flow=None):
        """Go somewhere: a new page or record is pushed, a tab, filter or search replaces the current entry."""
        bad = address_problems(address)
        if bad:
            return {"did": "refused", "why": "secret_in_address", "names": bad}
        how = move_kind(kind, self.device)
        if how == "none":
            return {"did": "none"}
        entry = {"address": address, "kind": kind, "flow": flow, "state": dict(state or {})}
        if how == "replace":
            entry["kind"] = self.here["kind"]
            entry["flow"] = self.here["flow"] if flow is None else flow
            entry["state"] = {**self.here["state"], **entry["state"]}
            self.entries[self.index] = entry
        else:
            del self.entries[self.index + 1:]
            self.entries.append(entry)
            self.index += 1
            over = len(self.entries) - RULES["max_entries"]
            if over > 0:
                del self.entries[:over]
                self.index -= over
        if how == "push":
            self.popups.clear()
        self._seen(address, entry["kind"])
        return {"did": how}

    def save_state(self, state):
        """Keep the view as it is now (scroll, tab, filters, search, expanded parts, selection, draft, focus)."""
        keep = {k: v for k, v in state.items() if k in RULES["restore"]}
        self.here["state"] = keep
        return keep

    def open_popup(self, name):
        """On a phone or tablet a pop-up takes one step of history so Back closes it; on a computer it takes none."""
        how = move_kind("popup", self.device)
        self.popups.append(name)
        return {"did": how}

    def close_popup(self):
        return {"did": "close_popup", "popup": self.popups.pop()} if self.popups else {"did": "none"}

    def back(self, screen=None, dirty=False, confirmed=False):
        """One step back: the top pop-up first, then the page before. A focus screen or unsaved work asks first.
        A person who came from outside goes up to the parent page inside LynkOmni instead of leaving."""
        if self.popups:
            return self.close_popup()
        if not confirmed:
            ask = leave_check(screen, dirty)
            if ask:
                return {"did": "ask", **ask}
        if self.index > 0:
            self.index -= 1
            return {"did": "back", "to": self.here["address"], "state": dict(self.here["state"])}
        if self.outside and self.parent is not None:
            self.entries.insert(0, {"address": self.parent, "kind": "page", "flow": None, "state": {}})
            self.outside, self.parent = False, None
            self._seen(self.entries[0]["address"], "page")
            return {"did": "up", "to": self.here["address"], "state": {}}
        return {"did": "none"}

    def forward(self):
        if not self.can_forward():
            return {"did": "none"}
        self.index += 1
        return {"did": "forward", "to": self.here["address"], "state": dict(self.here["state"])}

    def complete(self, flow, address):
        """A payment, refund, vote, signature or sign-up is done: its steps leave history and the result takes their
        place, so Back goes before the flow and never into a step that could send it again."""
        if flow not in RULES["done_replaces"]:
            raise ValueError(f"{flow!r} is not a flow that replaces its steps")
        first = next((i for i, e in enumerate(self.entries[: self.index + 1]) if e["flow"] == flow), None)
        if first is None:
            first = self.index + 1
        del self.entries[first:]
        self.entries.append({"address": address, "kind": "page", "flow": None, "state": {}})
        self.index = len(self.entries) - 1
        self.popups.clear()
        self._seen(address, "page")
        return {"did": "done", "to": address, "removed_steps": True}

    def clear(self, reason, landing):
        """Sign-out, Lock everything, a staff Lock, the end of a visit, idle or the next staff PIN: nothing behind is
        left to go back to, and Recent goes with sign-out and Lock everything."""
        if reason not in RULES["clear_on"]:
            raise ValueError(f"unknown reason {reason!r}")
        self.entries = [{"address": landing, "kind": "page", "flow": None, "state": {}}]
        self.index = 0
        self.popups.clear()
        self.outside, self.parent = False, None
        if reason in RULES["recent"]["cleared_on"] or self.shared:
            self._recent = []
        return {"did": "cleared", "to": landing}


def run(script):
    """Run a scripted case (the shared vectors): a start and a list of steps, answering the result and the snapshot
    after every step."""
    s = script["start"]
    h = History(s["address"], s.get("device", "computer"), s.get("shared", False), s.get("outside", False), s.get("parent"))
    out = []
    for step in script["steps"]:
        op = step["op"]
        if op == "move":
            r = h.move(step["kind"], step["address"], step.get("state"), step.get("flow"))
        elif op == "save":
            r = {"did": "saved", "kept": h.save_state(step["state"])}
        elif op == "popup":
            r = h.open_popup(step["name"])
        elif op == "back":
            r = h.back(step.get("screen"), step.get("dirty", False), step.get("confirmed", False))
        elif op == "forward":
            r = h.forward()
        elif op == "complete":
            r = h.complete(step["flow"], step["address"])
        elif op == "arrive":
            r = h.arrive(step["behind"])
        elif op == "clear":
            r = h.clear(step["reason"], step["landing"])
        else:
            raise ValueError(op)
        out.append({"result": r, **h.snapshot(), "can_back": h.can_back(), "can_forward": h.can_forward(), "back_to": h.back_to()})
    return out


def validate():
    """The register holds what the rules need."""
    problems = []
    for k in ("moves", "restore", "done_replaces", "focus_screens", "unsaved_choices", "never_in_address",
              "clear_on", "recent", "keys", "basic_phone", "max_entries", "outside_arrival"):
        if k not in RULES:
            problems.append(f"history.{k} missing")
    for p in NAV.get("protected", []):
        if p not in RULES.get("focus_screens", []):
            problems.append(f"protected screen {p} is not a focus screen")
    for d in ("phone", "tablet", "computer"):
        if move_kind("popup", d) not in ("push", "none"):
            problems.append(f"popup on {d}")
    return problems
