"""One visit on a screen many people use (build section 13; catalog/shared-screens.v1.json). The Python reference of ts/src/visitend.ts
(contract/vectors/shared-screens.v1.json; run python3 tools/shared_screens_vectors.py after a change)."""
import json, pathlib

from core import storage as ST

R = json.loads((pathlib.Path(__file__).resolve().parent.parent / "catalog/shared-screens.v1.json").read_text(encoding="utf-8"))


def what_now(place, quiet, extra=0, busy=False):
    """place: start, visit or finished. quiet: whole seconds since the last touch. extra: more time the person asked for.
    Gives [what, seconds left]: stay, ask, end or welcome; the seconds count only while it asks."""
    if busy: return ["stay", 0]
    if place == "start": return ["welcome" if quiet >= R["welcome_after_seconds"] else "stay", 0]
    if place == "finished": return ["end" if quiet >= R["finished_after_seconds"] else "stay", 0]
    asked = quiet - R["ask_after_seconds"] - extra
    if asked < 0: return ["stay", 0]
    left = R["answer_within_seconds"] - asked
    return ["ask", left] if left > 0 else ["end", 0]


def forgotten():
    """The kept items a visit's end removes: everything that is not the device's own."""
    return sorted(i["id"] for i in ST.R["items"] if i["id"] not in R["device_keeps"])
