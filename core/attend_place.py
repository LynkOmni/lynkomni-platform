"""LynkAttend on LynkMap (catalog/map-places.v1.json attend-map; the TypeScript twin is ts/src/attendplace.ts): where the door of a place of
work is, and whether a door device stands at it. The device's own position is used once for the answer and then forgotten: only the answer
is kept. It is a question to look at, never an accusation, and it never stops anyone from checking in."""
import json, os
from . import location

LEAST_M, MOST_M, START_M, ROUGH_M = 15, 500, 50, 100
SAYS = ("there", "away", "unsure")


def door_problem(at, radius_m):
    """Why a door cannot be put on the map, or None."""
    if not (isinstance(at, (list, tuple)) and len(at) == 2 and all(type(x) is int for x in at) and abs(at[0]) <= 90_000_000 and abs(at[1]) <= 180_000_000): return "place"
    if type(radius_m) is not int or not LEAST_M <= radius_m <= MOST_M: return "radius"
    return None


def door_says(door, radius_m, at, acc_m):
    """there, away or unsure. A rough reading never says away unless it is away even at its best."""
    if door_problem(door, radius_m) or door_problem(at, LEAST_M) or type(acc_m) is not int or acc_m < 0: return "unsure"
    d = location.distance_m(tuple(door), tuple(at))
    if d - acc_m > radius_m: return "away"
    return "there" if d <= radius_m and acc_m <= ROUGH_M else "unsure"


def vectors():
    door, out = (4_051_100, 9_767_900), []
    for radius in (LEAST_M, START_M, MOST_M):
        for step in (0, 90, 300, 460, 900, 4_500, 30_000):
            for acc in (0, 8, 40, 101, 2_000): at = (door[0] + step, door[1] - step); out.append({"door": door, "radius_m": radius, "at": at, "acc_m": acc, "says": door_says(door, radius, at, acc)})
    bad = [{"at": a, "radius_m": r, "problem": door_problem(a, r)} for a, r in (((0, 0), 14), ((0, 0), 15), ((0, 0), 500), ((0, 0), 501), ((90_000_001, 0), 50), ((0, 180_000_001), 50), ((0, 0), 0))]
    return {"numbers": {"least_m": LEAST_M, "most_m": MOST_M, "start_m": START_M, "rough_m": ROUGH_M}, "says": out, "problems": bad}


PATH = os.path.join(os.path.dirname(__file__), "..", "contract", "vectors", "attendplace.v1.json")
if __name__ == "__main__":
    with open(PATH, "w", encoding="utf-8") as f: json.dump(vectors(), f, ensure_ascii=False, separators=(",", ":")); f.write("\n")
