#!/usr/bin/env python3
"""The sample map the LynkMap page carries (ts/src/mapsample.generated.ts): the world's countries, larger towns, main roads between
Douala and Nairobi and the streets of central Nairobi, small enough to travel inside one page. A real app gets its areas from
LynkOmni's map store instead. Data: Natural Earth (public domain), GeoNames (CC BY), OpenStreetMap contributors (ODbL).

    python3 tools/map_sample.py <folder with world.json, geo.json, cities.json, roads.json, streets.json, zones.json, names.json, satellite.jpg, terrain.jpg>"""
import base64, io, json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AFRICA = set("DZ AO BJ BW BF BI CV CM CF TD KM CG CD CI DJ EG GQ ER SZ ET GA GM GH GN GW KE LS LR LY MG MW ML MR MU MA MZ NA NE NG RW ST SN SC SL SO ZA SS SD TZ TG TN UG ZM ZW".split())
MANY = set("AR AU BR CA CD CL CY EC ES FM GL ID KI KZ MN MX NZ PF PG PS PT RU UA US UM".split())
STREETS, ROADS = (36.795, 36.862, -1.318, -1.258), (8.0, 42.0, -6.0, 8.0)


def thin(pts, tol):
    """Douglas-Peucker on whole points; ends are always kept."""
    keep, todo = {0, len(pts) - 1}, [(0, len(pts) - 1)]
    while todo:
        a, b = todo.pop()
        (x1, y1), (x2, y2), far, at = pts[a], pts[b], tol, None
        dx, dy = x2 - x1, y2 - y1
        n = dx * dx + dy * dy
        for i in range(a + 1, b):
            px, py = pts[i][0] - x1, pts[i][1] - y1
            t = max(0, min(1, (px * dx + py * dy) / n)) if n else 0
            d = ((px - t * dx) ** 2 + (py - t * dy) ** 2) ** 0.5
            if d > far:
                far, at = d, i
        if at is not None:
            keep.add(at)
            todo += [(a, at), (at, b)]
    return [pts[i] for i in sorted(keep)]


def steps(pts):
    out, a, b = [], 0, 0
    for x, y in pts:
        out += [x - a, y - b]
        a, b = x, y
    return out


def main(src):
    load = lambda n: json.load(open(os.path.join(src, n), encoding="utf-8"))
    w, geo, tr = load("world.json"), {g[0]: g for g in load("geo.json")}, None
    tr, arcs = w["transform"], []
    for a in w["arcs"]:                                   # each shared border is thinned once, so neighbours still meet
        x = y = 0
        p = []
        for dx, dy in a:
            x, y = x + dx, y + dy
            p.append((round((x * tr["scale"][0] + tr["translate"][0]) * 100), round((y * tr["scale"][1] + tr["translate"][1]) * 100)))
        arcs.append(thin(p, 9) if len(p) > 3 else p)
    lands, used = [], {}
    for g in w["objects"]["countries"]["geometries"]:
        polys = [g["arcs"]] if g["type"] == "Polygon" else g["arcs"]
        code, big = (geo.get(g.get("id")) or [0, ""])[1], []
        for p in polys:
            size = sum(len(arcs[i if i >= 0 else ~i]) for i in p[0])
            pts = [q for i in p[0] for q in arcs[i if i >= 0 else ~i]]
            wide = max(q[0] for q in pts) - min(q[0] for q in pts) + max(q[1] for q in pts) - min(q[1] for q in pts)
            if wide > 60 or p is polys[0] and len(polys) == 1 and size > 3:
                big.append([[used.setdefault(i if i >= 0 else ~i, len(used)) if i >= 0 else ~used.setdefault(~i, len(used)) for i in r] for r in p])
        if big:
            lands.append([code or "", big])
    world = {"a": [steps(arcs[i]) for i in used], "l": lands}
    zones, zs = load("zones.json"), {"": 0}                # a town says its clock only where its country keeps more than one
    many = {c[1] for c, z in zip(load("cities.json"), zones) if c[1] in MANY}
    towns = [[c[0], c[1], round(c[2] * 1000), round(c[3] * 1000), c[4], *([zs.setdefault(z, len(zs))] if c[1] in many else [])] for c, z in zip(load("cities.json"), zones)
             if c[4] >= 2000 or c[1] in AFRICA and c[4] >= 250 or c[5] or c[1] in many and c[4] >= 300]
    old, at = load("names.json"), {}
    for i, n in old["towns"]:                             # what towns were called before; countries by their code
        c = load("cities.json")[i]
        at[f"{c[0]}|{c[1]}"] = n
    names_of = {"c": old["countries"], "t": [[k, n] for k, n in ((f"{t[0]}|{t[1]}", at.get(f"{t[0]}|{t[1]}")) for t in towns) if n]}
    r = load("roads.json")
    pts, x, y = [], 0, 0
    for i in range(0, len(r["n"]), 2):
        x, y = x + r["n"][i], y + r["n"][i + 1]
        pts.append((x, y))
    inside = lambda p: ROADS[0] <= p[0] / 1e4 <= ROADS[1] and ROADS[2] <= p[1] / 1e4 <= ROADS[3]
    ids, names, edges = {}, {"": 0}, []
    for e in r["e"]:
        if not (inside(pts[e[0]]) and inside(pts[e[1]])):
            continue
        x, y = pts[e[0]]
        line = [(x, y)]
        for j in range(5, len(e), 2):
            x, y = x + e[j], y + e[j + 1]
            line.append((x, y))
        line.append(pts[e[1]])
        line = thin(line, 60)
        edges.append([ids.setdefault(e[0], len(ids)), ids.setdefault(e[1], len(ids)), e[2], names.setdefault(r["s"][e[3]], len(names)), e[4], *steps([(p[0] - line[0][0], p[1] - line[0][1]) for p in line[1:-1]])])
    wide = {"n": steps([pts[i] for i in ids]), "s": list(names), "e": edges}
    N, S, E = load("streets.json")
    box = lambda p: STREETS[0] <= p[0] / 1e5 <= STREETS[1] and STREETS[2] <= p[1] / 1e5 <= STREETS[3]
    ids, names, edges = {}, {"": 0}, []
    for e in E:
        if box(N[e[0]]) and box(N[e[1]]):
            edges.append([ids.setdefault(e[0], len(ids)), ids.setdefault(e[1], len(ids)), e[2], e[3], e[4], names.setdefault(S[e[5]] or "", len(names)), e[6]])
    city = {"n": steps([N[i] for i in ids]), "s": list(names), "e": edges}
    from PIL import Image
    pics = {}
    for n in ("satellite", "terrain"):
        b = io.BytesIO()
        Image.open(os.path.join(src, n + ".jpg")).convert("RGB").resize((1024, 1024), Image.LANCZOS).save(b, "JPEG", quality=58, optimize=True)
        pics[n] = "data:image/jpeg;base64," + base64.b64encode(b.getvalue()).decode()
    q = lambda v: json.dumps(json.dumps(v, ensure_ascii=False, separators=(",", ":")), ensure_ascii=False)
    out = ["// GENERATED by tools/map_sample.py. Do not edit by hand.", "/** The LynkMap page's sample map. World: hundredths of a degree; roads: ten-thousandths; streets: hundred-thousandths; each point is a step from the one before. */"]
    for k, v in (("MS_WORLD", world), ("MS_TOWNS", {"z": list(zs), "t": towns}), ("MS_NAMES", names_of), ("MS_ROADS", wide), ("MS_STREETS", city)):
        out.append(f"export const {k}: string = {q(v)};")
        print(k, len(q(v)) // 1024, "KB")
    out.append(f"export const MS_PICTURES: Readonly<Record<string, string>> = {json.dumps(pics)};")
    print("pictures", {k: len(v) // 1024 for k, v in pics.items()}, len(lands), "countries", len(towns), "towns")
    open(os.path.join(ROOT, "ts", "src", "mapsample.generated.ts"), "w", encoding="utf-8").write("\n".join(out) + "\n")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
