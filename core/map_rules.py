"""LynkMap's rules as the cloud needs them (MAP; catalog/map.v1.json). Pure functions on whole numbers; the device's own rules are
ts/src/mapnet.ts, maplive.ts and mapnames.ts, read from the same register, and tests/test_map_cloud.py runs the same cases by hand."""
import json
import os

with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "catalog", "map.v1.json"), encoding="utf-8") as _f:
    MAP = json.load(_f)
DAY = 86400


def place_ok(at):
    return (isinstance(at, (list, tuple)) and len(at) == 2 and all(isinstance(x, int) and not isinstance(x, bool) for x in at)
            and abs(at[0]) <= 90_000_000 and abs(at[1]) <= 180_000_000)


def road_news(raw, now):
    """The road reports that still count: [{road, kind, t, by, gone, checker}] -> [{road, kind, t, state: warns|stands, age_s}].
    One person warns; two different people, or a checker, make it stand; two saying it is gone end it; each kind fades by its age."""
    rep, by = MAP["reports"], {}
    for r in raw:
        if r["kind"] in rep["kinds"] and r["t"] <= now and now - r["t"] < rep["kinds"][r["kind"]]["live_s"]:
            by.setdefault((r["road"], r["kind"]), []).append(r)
    out = []
    for (road, kind), rs in sorted(by.items()):
        said = [r for r in rs if not r.get("gone")]
        if not said:
            continue
        last = max(r["t"] for r in said)
        gone = {r["by"] for r in rs if r.get("gone") and r["t"] >= last}
        if len(gone) >= rep["gone_after"] or any(r.get("gone") and r.get("checker") and r["t"] >= last for r in rs):
            continue
        stands = len({r["by"] for r in said}) >= rep["blocks_after"] or any(r.get("checker") for r in said)
        out.append({"road": road, "kind": kind, "t": last, "state": "stands" if stands else "warns", "age_s": now - last})
    return out


def name_step(kind, source, people, checks, said_at, now):
    """What happens to a proposed name: live, checking (a person must look), waiting (more people or quiet days) or refused.
    people: how many different people said the same within agree_window_s; checks: who checked it, never the one who said it."""
    n = MAP["names"]
    need = n["rules"].get(kind, {}).get(source)
    if need is None:
        return "refused"
    if source == "person" and people >= n["agree_people"]:
        return "live" if need == 0 or len(set(checks)) >= need else "checking"
    if len(set(checks)) >= max(1, need):
        return "live"
    if need > 0:
        return "checking"
    if source == "person":
        return "waiting"
    if source == "open_map":
        return "live" if now - said_at >= n["settle_s"] else "waiting"
    return "live"


def may(role, right):
    return role in MAP["roles"][right]


def share_seconds_ok(seconds):
    return isinstance(seconds, int) and 60 <= seconds <= MAP["live_share"]["max_s"]


def area_due(saved_at, now, wifi, charging):
    """An offline area is refreshed after stale_days, only on Wi-Fi and while charging."""
    return bool(wifi and charging and now - saved_at >= MAP["offline"]["stale_days"] * DAY)
