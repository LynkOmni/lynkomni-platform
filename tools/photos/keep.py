#!/usr/bin/env python3
"""Puts the photos and videos the owner approved into LynkOmni's shared library (catalog/photos.v1.json store).

    python3 tools/photos/keep.py <gathered folder> lynkstock:12345 market:12345 booking_flights:678

Each pick is use:number, from photos.json of the gathered folder. A photo is kept once, however many uses show it."""
import hashlib, json, os, sys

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
        row = next((r for r in doc["approved"] if r["id"] == n and r["kind"] == kind), None)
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


if __name__ == "__main__":
    path = os.path.join(ROOT, "catalog", "photos.v1.json")
    done = keep(sys.argv[1], sys.argv[2:], PH.P, ROOT)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(done, f, ensure_ascii=False, indent=1); f.write("\n")
    print(f"{len(done['approved'])} photos and videos in the library.")
