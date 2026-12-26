"""Who builds what: the one list of build sessions (catalog/lanes.v1.json; owner, 24 December 2026: everything is channelled to a
session and nothing is left out). open_work() gathers every piece still to build from the registers, each with its session, so a
piece without one is found by tests/test_lanes.py and never by the owner."""
import json, os

from core import build_sections as B

_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def _load(*path):
    with open(os.path.join(_ROOT, *path), encoding="utf-8") as f:
        return json.load(f)


REG = _load("catalog", "lanes.v1.json")
SESSIONS, SECTIONS, SERVICES, WAITING = REG["sessions"], REG["sections"], REG["services"], REG["waiting"]
OWN = REG["own_sessions"]                                  # built in a session of their own, whatever the section


def session_for(section, service=None):
    """The session that builds a piece of this section (for this service, when it belongs to one), or None when nobody does."""
    s = SECTIONS.get(str(section))
    if not s:
        return None
    if service in OWN["services"]:
        return OWN["services"][service]
    if service in s.get("services", {}):
        return s["services"][service]
    if s.get("shared") and service in SERVICES:
        return SERVICES[service]
    return s["lead"]


def session_for_table(section, table):
    """The session that builds a build table's row in this section."""
    s = SECTIONS.get(str(section))
    return s and (OWN["tables"].get(table) or s.get("tables", {}).get(table, s["lead"]))


def open_work():
    """Every piece still to build: (kind, section, what, session)."""
    out = []
    for n in B.ORDER:
        if B.status(n) != "locked":
            for tid, _, _ in B.missing(n):
                out.append(("table row", str(n), tid, session_for_table(n, tid)))
    for e in _load("catalog", "leaders.v1.json")["entries"]:
        home = str(e.get("tasks_in") or e["home_section"])
        if e["status"] == "to_find":
            out.append(("leader comparison", home, e["id"], SERVICES.get(e["id"])))
        if len(e["johnny_tasks"]) < e["tasks_target"]:
            out.append(("Johnny tasks", home, f'{e["id"]} {len(e["johnny_tasks"])} of {e["tasks_target"]}', SERVICES.get(e["id"])))
        for g in e["gaps"]:
            if not g.get("built"):
                out.append(("leader gap", str(g["build_in"]), f'{e["id"]}.{g["id"]}', session_for(g["build_in"], e["id"])))
    for a in _load("catalog", "automations.v1.json")["automations"]:
        if not a.get("implemented_by"):
            out.append(("automation", str(a["build_section"]), a["id"], session_for(a["build_section"], a.get("family"))))
    for m in _load("catalog", "emulators.v1.json")["emulators"]:
        if m.get("planned"):
            out.append(("emulator", str(m["build_section"]), m["id"], session_for(m["build_section"], m.get("service"))))
    for w in _load("design", "fonts", "language_waves.v1.json")["waves"]:
        if not w.get("done"):
            out.append(("language wave", str(w["section"]), f'wave {w["wave"]}', REG["across"]["language_waves"]))
    for w in WAITING:
        out.append(("service to register", w["section"], w["name"], w["session"]))
    return out
