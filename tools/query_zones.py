"""Which country a device's time zone belongs to (contract/time-zone-countries.v1.json), from the public time zone data of this machine.
LynkQuery's visitor counter uses it: the browser says only its time zone and its language, never where the person is.

    python3 tools/query_zones.py           writes it (after an update of the time zone data)
    python3 tools/query_zones.py --check   every zone still belongs to a country LynkOmni knows"""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT, DATA = os.path.join(ROOT, "contract", "time-zone-countries.v1.json"), "/usr/share/zoneinfo"


def build():
    with open(os.path.join(DATA, "zone.tab"), encoding="utf-8") as f: zones = {x[2].strip(): x[0] for x in (line.split("\t") for line in f if not line.startswith("#"))}
    with open(os.path.join(DATA, "tzdata.zi"), encoding="utf-8") as f: old = {x[2]: x[1] for x in (line.split() for line in f if line.startswith("L "))}
    for name, now in old.items():
        if "/" in name and not name.startswith("Etc/"):
            while now in old and now not in zones: now = old[now]
            if now in zones: zones.setdefault(name, zones[now])
    out = {}
    for name, land in sorted(zones.items()): out.setdefault(land, []).append(name)
    return dict(sorted(out.items()))


def problems(d):
    with open(os.path.join(ROOT, "contract", "countries.v1.json"), encoding="utf-8") as f: known = set(json.load(f)["countries"])
    l = [z for x in d.values() for z in x]
    return [f"{c}: not a country LynkOmni knows" for c in d if c not in known and c not in ("AQ", "BV", "HM", "GS", "TF", "UM")] + ([] if len(l) == len(set(l)) else ["a time zone stands twice"])


if __name__ == "__main__":
    if "--check" in sys.argv:
        with open(OUT, encoding="utf-8") as f: d = json.load(f)["countries"]
    else: d = build()
    bad = problems(d)
    if bad: sys.exit("\n".join(bad))
    if "--check" not in sys.argv:
        with open(OUT, "w", encoding="utf-8") as f: f.write('{\n "note": "Written by tools/query_zones.py from the public time zone data. Do not edit by hand.",\n "countries": {\n' + ",\n".join(f"  {json.dumps(k)}: {json.dumps(v)}" for k, v in d.items()) + "\n }\n}\n")
        print(f"wrote {os.path.relpath(OUT, ROOT)}: {len(d)} countries")
