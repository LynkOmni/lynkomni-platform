#!/usr/bin/env python3
"""Puts the photos and videos the owner approved into LynkOmni's shared library (catalog/photos.v1.json store).

    python3 tools/photos/keep.py <gathered folder> lynkstock:12345 market:12345 booking_flights:678
    python3 tools/photos/keep.py own <picture file> lynkstock,market          an own picture, first in its places

Each pick is use:number, from photos.json of the gathered folder. A photo is kept once, however many uses show it."""
import hashlib, json, os, sys, tempfile, time

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, ROOT)
from core import photos as PH


def keep(folder, picks, doc, root):
    with open(os.path.join(folder, "photos.json"), encoding="utf-8") as f:
        found = json.load(f)["uses"]
    photos = {p["id"]: p for r in found for p in r["photos"]}
    videos = {v["id"]: v for r in found for v in r["videos"]}
    uses = {u["id"]: u for u in doc["uses"]}

    def copy(name, sub, new, sha):
        if os.path.basename(name) != name:
            raise ValueError("a file outside the gathered folder")
        with open(os.path.join(folder, name), "rb") as f:
            body = f.read()
        if sha and hashlib.sha256(body).hexdigest() != sha:
            raise ValueError(f"{name} changed since it was looked at")
        os.makedirs(os.path.join(root, sub), exist_ok=True)
        with open(os.path.join(root, sub, new), "wb") as f:
            f.write(body)
        return {"file": new, "sha256": hashlib.sha256(body).hexdigest()}
    for pick in picks:
        use_id, _, n = pick.partition(":"); n = int(n); use = uses[use_id]
        if use["use"] != "photo":
            raise ValueError(f"{use_id} is decided as a drawing")
        kind = "photo" if n in photos else "video"
        src = photos.get(n) or videos[n]
        if not PH.match(use, src["tags"])[0]:
            raise ValueError(f"{n} does not match the purpose of {use_id}")
        row = next((r for r in doc["approved"] if r["id"] == n and r["kind"] == kind and r.get("source") != "lynkomni"), None)
        if row is None:
            row = {"id": n, "kind": kind, "uses": [], "maker": src["maker"], "page": src["page"], "license": doc["source"]["license_page"], "tags": src["tags"], "taken_on": src["taken_on"]}
            if kind == "video":
                row["seconds"] = src["seconds"]
                row["files"] = [copy(src["file"], doc["store"]["videos"], f"{n}.mp4", src.get("sha256")), copy(src["still"], doc["store"]["videos"], f"{n}.still.webp", None)]
            else:
                row.update(enhanced=src["enhanced"], subject_at=src["subject_at"], first_look=src["first_look"], places={})
            doc["approved"].append(row)
        if kind == "photo" and use["place"] not in row["places"]:
            if uses[src["use"]]["place"] != use["place"]:
                raise ValueError(f"{n} was cut for another kind of place; gather it for {use_id} first")
            row["places"][use["place"]] = {name: {"veil": s["veil"], "files": [{**copy(f["file"], doc["store"]["photos"], f"{n}.{use['place']}.{name}.{f['width']}.webp", f["sha256"]), "width": f["width"], "bytes": f["bytes"]} for f in s["files"]]}
                                           for name, s in src["shapes"].items()}
        if use_id not in row["uses"]:
            row["uses"].append(use_id)
    return doc


def own(path, use_ids, doc, root):
    """An own picture: the same checks as every other, and its reasons when it is refused. Its number is its fingerprint."""
    from tools.photos import gather as G
    u, uses = doc["uploads"], {x["id"]: x for x in doc["uses"]}
    if any(uses[i]["use"] != "photo" for i in use_ids):
        raise ValueError("one of these places is decided as a drawing")
    with open(path, "rb") as f:
        body = f.read(u["max_bytes"] + 1)
    if len(body) > u["max_bytes"]:
        raise ValueError("the file is too big: at most %d MB" % (u["max_bytes"] >> 20))
    try:
        im = G.opened(body)
    except Exception:
        raise ValueError("the file is not a PNG, JPEG or WebP picture") from None
    why = [] if im.width >= u["min_width"] and im.height >= u["min_height"] else [f"smaller than {u['min_width']} by {u['min_height']}"]
    why += G.scanner(im)[0] + (["a face can be recognised"] if G.faces(im) else [])
    if why:
        raise ValueError("refused: " + ", ".join(why))
    n = hashlib.sha256(body).hexdigest()[:12]
    row = next((r for r in doc["approved"] if r["id"] == n), None)
    if row is None:
        row = {"id": n, "kind": "photo", "source": "lynkomni", "uses": [], "taken_on": time.strftime("%Y-%m-%d", time.gmtime()), "places": {}}
    with tempfile.TemporaryDirectory() as d:
        for i in use_ids:
            place = uses[i]["place"]
            if place not in row["places"]:
                made, bad = G.finish(im, f"{n}.{place}", place, d)
                if bad:
                    raise ValueError("refused after enhancing: " + ", ".join(bad))
                os.makedirs(os.path.join(root, u["photos"]), exist_ok=True)
                for s in made["shapes"].values():
                    for f in s["files"]:
                        with open(os.path.join(d, f["file"]), "rb") as a, open(os.path.join(root, u["photos"], f["file"]), "wb") as b:
                            b.write(a.read())
                row["places"][place] = made.pop("shapes"); row.update(made)
            if i not in row["uses"]:
                row["uses"].append(i)
    if row not in doc["approved"]:
        doc["approved"].append(row)
    row["first"] = 1 + max((r.get("first", 0) for r in doc["approved"] if r is not row), default=0)
    return row


if __name__ == "__main__":
    path = os.path.join(ROOT, "catalog", "photos.v1.json")
    if sys.argv[1] == "own":
        own(sys.argv[2], sys.argv[3].split(","), PH.P, ROOT); done = PH.P
    else:
        done = keep(sys.argv[1], sys.argv[2:], PH.P, ROOT)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(done, f, ensure_ascii=False, indent=1); f.write("\n")
    print(f"{len(done['approved'])} photos and videos in the library.")
