"""LynkOmni Lite's rules (LITE UPDATE, master blueprint section 96; catalog/lite.v1.json): when light mode is on and why.

The TypeScript side is ts/src/lite.ts; both must give the same answers (contract/vectors/lite.v1.json, python3 tools/lite_vectors.py
after a change). The facts are read on the device and never sent."""
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "lite.v1.json"), encoding="utf-8") as _f:
    R = json.load(_f)
WEAK = R["weak"]


def weak(facts):
    """Why this device counts as weak (data, memory, network, storage), or None. A missing fact counts as fine."""
    mem, cores, free = facts.get("memory_gb"), facts.get("cores"), facts.get("storage_mb")
    found = {
        "data": facts.get("save_data") is True,
        "memory": mem <= WEAK["memory_gb_max"] if mem else bool(facts.get("touch") and cores and cores <= WEAK["touch_cores_max"]),
        "network": facts.get("network") in WEAK["networks"],
        "storage": free is not None and free < WEAK["storage_mb_min"],
    }
    return next((k for k in WEAK["order"] if found[k]), None)


def light_mode(facts, choice="auto"):
    """{on, why}: the person's own choice wins; otherwise a weak device switches it on by itself."""
    if choice in ("on", "off"):
        return {"on": choice == "on", "why": "choice"}
    why = weak(facts)
    return {"on": why is not None, "why": why or "fast"}
