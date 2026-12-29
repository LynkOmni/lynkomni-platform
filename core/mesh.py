"""LynkMesh's rules (blueprint 49 layer 2, section 14; catalog/mesh.v1.json; TypeScript port ts/src/mesh.ts; shared cases
contract/vectors/mesh.v1.json, `python3 tools/mesh_vectors.py` after a change). Pure functions only: no radio and no key is here.
Sealing is services/sealing.py; the radios belong to the phone apps (rust/lynk-offline/src/mesh.rs is their port)."""
import hashlib
import hmac
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "mesh.v1.json"), encoding="utf-8") as _f:
    REG = json.load(_f)
WAYS = {w["id"]: w for w in REG["ways"]}


def pair_ways(a, b):
    """The ways two devices share, best first."""
    return sorted(set(a) & set(b), key=lambda w: -WAYS[w]["rank"])


def plan_links(devices, near):
    """devices: {id: [ways]}; near: [[a, b, [ways that reach]]]. Which links to keep: first a tree of the best links, so nobody who can
    be reached is left alone, then a second way or a second neighbour while there is room. The same picture gives every device the same plan."""
    room = {(d, w): WAYS[w]["links"] for d, ws in devices.items() for w in ws}
    edges = []
    for a, b, ws in near:
        a, b = sorted((a, b))
        for w in pair_ways(pair_ways(devices[a], devices[b]), ws):
            edges.append((-WAYS[w]["rank"], a, b, w))
    edges.sort()
    head = {d: d for d in devices}

    def top(x):
        while head[x] != x:
            x = head[x]
        return x
    out, main = [], set()

    def take(a, b, w, spare):
        if room[(a, w)] < 1 or room[(b, w)] < 1:
            return False
        room[(a, w)] -= 1
        room[(b, w)] -= 1
        out.append({"a": a, "b": b, "way": w, "spare": spare})
        return True
    for _, a, b, w in edges:
        if top(a) != top(b) and take(a, b, w, False):
            head[max(top(a), top(b))] = min(top(a), top(b))
            main.add((a, b, w))
    has = {}
    for a, b, w in sorted(main):
        for d in (a, b):
            has[d] = has.get(d, 0) + 1
    for _, a, b, w in edges:                 # a spare for each device that hangs on one link only
        if (a, b, w) in main:
            continue
        if (has.get(a, 0) <= REG["links"]["spare"] or has.get(b, 0) <= REG["links"]["spare"]) and take(a, b, w, True):
            for d in (a, b):
                has[d] = has.get(d, 0) + 1
    return out


def islands(ids, links):
    """The groups that can reach each other."""
    left, out = sorted(ids), []
    while left:
        seen, todo = {left[0]}, [left[0]]
        while todo:
            x = todo.pop()
            for k in links:
                for p, q in ((k["a"], k["b"]), (k["b"], k["a"])):
                    if p == x and q not in seen:
                        seen.add(q)
                        todo.append(q)
        out.append(sorted(seen))
        left = [i for i in left if i not in seen]
    return out


def pass_ok(p, business, place, key_set, now):
    """Why a pass is not good here, or None. The signature is checked before this."""
    if p["business"] != business or p["place"] != place:
        return "other_place"
    if p["key_set"] < key_set:
        return "removed"
    if now >= p["until"] or p["until"] - p["from"] > REG["pass"]["days"] * 86400:
        return "ended"
    if now < p["from"]:
        return "not_yet"
    return None if p["areas"] and all(a in REG["areas"] for a in p["areas"]) else "areas"


def live_s(kind):
    return REG["packet"]["sos_live_s"] if kind == "sos" else REG["packet"]["live_s"]


def pass_on(pk, dev, now):
    """May this device take a packet to carry it? None, or why not. pk: id, kind, made, hops, size, business. dev: business, carry, battery,
    charging, used, held (ids), wire speaks."""
    if pk["wire"] not in REG["speaks"]:
        return "other_version"
    if pk["kind"] not in REG["first"]:
        return "kind"
    if pk["id"] in dev["held"]:
        return "had"
    if pk["hops"] > REG["packet"]["hops"]:
        return "too_far"
    if now - pk["made"] >= live_s(pk["kind"]):
        return "too_old"
    if pk["kind"] == "sos":
        return None
    if pk["business"] != dev["business"] and not dev["carry"]:
        return "not_carrying"
    if dev["battery"] < REG["carry"]["battery_low"] and not dev["charging"]:
        return "battery"
    if pk["business"] != dev["business"] and dev["used"] + pk["size"] > REG["carry"]["store_bytes"]:
        return "full"
    return None


def order(packets):
    """What goes first over a slow link: a call for help, then alerts and the cloud's answers, then records, batches, files; older first."""
    return sorted(packets, key=lambda p: (REG["first"][p["kind"]], p["made"], p["id"]))


def fits(packets, way, budget):
    """Which packets go in this meeting, best first, within the bytes there is time for."""
    out = []
    for p in order(packets):
        if p["size"] > WAYS[way]["packet"] or (p["kind"] == "file" and not WAYS[way]["files"]) or p["size"] > budget:
            continue
        out.append(p["id"])
        budget -= p["size"]
    return out


def missing(have, theirs):
    """have, theirs: {device: highest number in a row}. What to ask for: exactly the records not held, never the whole again."""
    return [[d, have.get(d, 0) + 1, n] for d, n in sorted(theirs.items()) if n > have.get(d, 0)]


def record_ok(r):
    k = REG["records"].get(r["kind"])
    if not k:
        return "kind"
    v = r["value"]
    if k["join"] == "sum" and (isinstance(v, bool) or not isinstance(v, int) or abs(v) > 2 ** 53 - 1):
        return "whole"
    if k["join"] == "steps" and v not in k["steps"]:
        return "step"
    return None


def _late(r):
    return (r["at"], r["dev"], r["n"])


def view(records):
    """The one picture every device draws from the same records, in any order. A record: dev, n, at (a counter that grows with everything
    seen), kind, key, value, seen {device: number} known when it was written."""
    groups, rows = {}, {(r["dev"], r["n"]): r for r in records}
    for r in rows.values():
        groups.setdefault((r["kind"], r["key"]), []).append(r)
    out = []
    for (kind, key), rs in sorted(groups.items()):
        k = REG["records"][kind]
        rs.sort(key=_late)
        row = {"kind": kind, "key": key}
        if k["join"] == "sum":
            row["value"] = sum(r["value"] for r in rs)
        elif k["join"] == "add":
            row["value"] = len(rs)
        elif k["join"] == "steps":
            row["value"] = max((r["value"] for r in rs), key=k["steps"].index)
        else:
            last = rs[-1]
            row["value"] = last["value"]
            other = [r for r in rs[:-1] if last["seen"].get(r["dev"], 0) < r["n"] and r["value"] != last["value"] and r["dev"] != last["dev"]]
            # one that a later writer had already seen is settled
            other = [r for r in other if not any(q["dev"] != r["dev"] and q["seen"].get(r["dev"], 0) >= r["n"] for q in rs)]
            if other:
                row["check"] = sorted({json.dumps(r["value"], ensure_ascii=False) for r in other})
        out.append(row)
    return out


def keeper(devices):
    """Which device keeps everything for the place. devices: id, mains, ways, since, on."""
    on = [d for d in devices if d["on"]]
    if not on:
        return None
    return min(on, key=lambda d: (not d["mains"], -max([WAYS[w]["rank"] for w in d["ways"]] or [0]), d["since"], d["id"]))["id"]


def upload_ok(net, size, own, used_today):
    """May a carrier send this to the cloud now? Its own always; others' within its mobile allowance."""
    if net not in ("wifi", "mobile"):
        return False
    return own or net == "wifi" or used_today + size <= REG["carry"]["mobile_bytes_day"]


def make_room(held, need, limit=None):
    """Which carried packets go when there is no room: strangers' only, the least urgent and oldest first, never a call for help."""
    limit = REG["carry"]["store_bytes"] if limit is None else limit
    used, out = sum(p["size"] for p in held), []
    for p in sorted((p for p in held if not p["own"] and p["kind"] != "sos"), key=lambda p: (-REG["first"][p["kind"]], p["made"], p["id"])):
        if used + need <= limit:
            break
        used -= p["size"]
        out.append(p["id"])
    return out if used + need <= limit else None


def near(heard, now):
    """What the nearby list says of a neighbour."""
    ago = now - heard
    return "here" if ago < REG["near"]["stale_s"] else "quiet" if ago < REG["near"]["gone_s"] else "gone"


def guard(sent_last_minute, wrong, left_out_since, now):
    if left_out_since is not None and now - left_out_since < REG["guard"]["away_s"]:
        return "left_out"
    if wrong >= REG["guard"]["bad"]:
        return "leave_out"
    return "wait" if sent_last_minute >= REG["guard"]["per_minute"] else "ok"


def pieces(size):
    if isinstance(size, bool) or not isinstance(size, int) or not 0 < size <= REG["file"]["max_bytes"]:
        return None
    return -(-size // REG["file"]["piece"])


def ask_pieces(total, held, neighbours):
    """Shares the pieces still missing over the neighbours who have them: the rarest first, each neighbour as evenly as can be."""
    want = [i for i in range(total) if i not in held]
    who = {i: sorted(n for n, h in neighbours.items() if i in h) for i in want}
    load, out = {n: 0 for n in neighbours}, []
    for i in sorted(want, key=lambda i: (len(who[i]), i)):
        if not who[i]:
            continue
        n = min(who[i], key=lambda n: (load[n], n))
        load[n] += 1
        out.append([i, n])
    return sorted(out)


# ---- finding each other (the phone apps' radios; the place's key comes with the pass)
def called(key, device, now):
    """What a device calls out now: it says nothing to a stranger and changes with the window."""
    return hmac.new(key, f"lynk-mesh|{device}|{now // REG['find']['window_s']}".encode(), hashlib.sha256).digest()[:REG["find"]["tag_bytes"]]


def who_called(heard, key, devices, now):
    """Which device of this place it is, or None for a stranger. The window before and after count too: clocks differ a little."""
    w = REG["find"]["window_s"]
    return next((d for d in sorted(devices) for at in (now, now - w, now + w) if hmac.compare_digest(called(key, d, at), heard)), None)


def look(app_open, joined, battery, charging, help_waits):
    """[seconds to look, in every seconds]."""
    r = REG["find"]["look"]
    if help_waits:
        return r["help"]
    if battery < REG["carry"]["battery_low"] and not charging:
        return r["low_battery"]
    return r[("open_" if app_open or charging else "away_") + ("joined" if joined else "alone")]


def wait_s(failed, device):
    """How long to wait before calling a neighbour again that did not answer: longer each time, and not the same for every device."""
    first, most = REG["find"]["wait_s"]
    s = min(most, first * 2 ** min(failed, 10))
    return s + sum(device.encode()) % (s // 2 + 1)


def steps(me, open_links, plan, now):
    """What this device does now. open_links: [{to, way, planned}], planned being when the link was last in the plan; plan: plan_links.
    join: the links this device opens itself; leave: those it lets go; keep: those whose time is written down again."""
    mine = {(k["b"] if k["a"] == me else k["a"], k["way"]) for k in plan if me in (k["a"], k["b"])}
    has = {(k["to"], k["way"]) for k in open_links}
    return {"join": [list(x) for x in sorted(mine - has) if me < x[0]], "keep": [list(x) for x in sorted(mine & has)],
            "leave": [list(x) for x in sorted((k["to"], k["way"]) for k in open_links if (k["to"], k["way"]) not in mine and now - k["planned"] >= REG["find"]["settle_s"])]}
