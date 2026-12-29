"""One conversation between LynkMap's page and the real door (services/map_door.py), written to contract/vectors/map-door.v1.json: what the page asks and what the cloud answers.
ts/test/mapcloud.test.ts plays the page's side and must ask exactly this. Run after a change to either; --check only compares."""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
os.environ.setdefault("LYNK_MODE", "sandbox")
OUT = os.path.join(ROOT, "contract", "vectors", "map-door.v1.json")
T, M = 1_798_600_000, "m1"
GATE, SHOP, AREA = [-1_283_300, 36_830_400], [-1_267_600, 36_810_800], [[-1_258_000, 36_797_000], [-1_258_000, 36_820_000], [-1_276_000, 36_822_000]]


def build():
    from services.platform import Platform
    p = Platform(); p.shared.set_role(M, "ada", "owner", "x"); p.shared.set_role(M, "ben", "manager", "ada"); p.shared.set_role(M, "cy", "accountant", "ada"); say, ids = [], {}

    def tidy(x):
        """The cloud's random ids, written as I1, I2 ... so that the file stays the same."""
        s = json.dumps(x)
        for k in ("place_id", "area_id", "id"):
            for r in (x.get("places") or []) + (x.get("areas") or []) + [x, x.get("clash") or {}]:
                if len(str(r.get(k) or "")) == 36: ids.setdefault(r[k], f"I{len(ids) + 1}")
        for a, b in ids.items(): s = s.replace(a, b)
        x = json.loads(s)
        for k, i in (("places", "place_id"), ("areas", "area_id")):
            if k in x: x[k].sort(key=lambda r: r[i])                                                  # made in the same second: their order says nothing
        return x

    def ask(op, a, t=T, who="ada", hidden=False):
        real = json.dumps(a)
        for r, i in ids.items(): real = real.replace(f'"{i}"', f'"{r}"')
        r = tidy(p.map_door.call(who, M, op, json.loads(real), t))
        if not hidden: say.append({"who": who, "op": op, "a": a, "r": r})
        return r

    shop = {"kind": "shop", "name": "Safi", "at": SHOP, "landmark": "Waiyaki Way", "public": True, "t": T, "more": {"note": "Key at the bakery", "hours": [{"day": 1, "open": 480, "close": 1200}]}}
    ask("list", {}); ask("put", {**shop, "key": "k1"})
    ask("put_area", {"x": {"name": "Westlands", "kind": "delivery", "points": AREA, "price_minor": 50000, "currency": "KES"}, "key": "k2"}); ask("list", {})
    # without a connection: the shop is renamed twice, a gate comes and goes, another stays; all of it goes later, the newest name once
    ask("put", {**shop, "name": "Safi Shop", "id": "I1", "v": 1, "key": "k1"}); ask("put", {"kind": "gate", "name": "Blue gate", "at": GATE, "landmark": "", "public": False, "t": T, "more": {}, "key": "k4"}); ask("list", {})
    # a manager changes the shop first: the page hears of it and shows theirs
    ask("put", {**shop, "name": "Safi West", "key": "x", "id": "I1", "v": 2}, who="ben", hidden=True); ask("put", {**shop, "name": "Safi East", "id": "I1", "v": 2, "key": "k1"}); ask("list", {})
    ask("remove", {"id": "I3"}); ask("list", {})
    # refused: an accountant looks and changes nothing; a second area is more than the Free plan holds
    ask("put", {**shop, "name": "No", "key": "k9"}, who="cy"); ask("put_area", {"x": {"name": "Second", "kind": "sales", "points": AREA, "price_minor": None, "currency": None}, "key": "k5"}); ask("list", {})
    return {"$comment": "Made by tools/map_door_vectors.py from services/map_door.py; ts/test/mapcloud.test.ts plays the page's side.", "now": T, "say": say}


if __name__ == "__main__":
    text = json.dumps(build(), ensure_ascii=False, indent=1, sort_keys=True) + "\n"
    if "--check" in sys.argv:
        ok = os.path.exists(OUT) and open(OUT, encoding="utf-8").read() == text
        print("ok" if ok else "out of date (run python3 tools/map_door_vectors.py)"); sys.exit(0 if ok else 1)
    open(OUT, "w", encoding="utf-8").write(text); print("wrote", OUT)
