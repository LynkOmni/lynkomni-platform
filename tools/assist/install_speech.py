#!/usr/bin/env python3
"""Fetches the speech model of catalog/rian-speech.v1.json for testing, once, into a folder: refuses it unless its maker's licence is the one the
register names, and writes model.json with the exact version and fingerprint. Only build machines run this.
  python3 tools/assist/install_speech.py FOLDER"""
import hashlib, json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def main(out):
    from huggingface_hub import HfApi, hf_hub_download
    with open(os.path.join(ROOT, "catalog", "rian-speech.v1.json"), encoding="utf-8") as f:
        m = json.load(f)["model"]
    api = HfApi()
    base, info = api.model_info(m["repo"]), api.model_info(m["file_repo"])
    licence = getattr(base.card_data, "license", None)
    if licence != m["licence"]:
        sys.exit(f"refused: {m['repo']} licence is {licence!r}, the register says {m['licence']!r}")
    path = hf_hub_download(m["file_repo"], m["file"], revision=info.sha, local_dir=out)
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            h.update(block)
    os.replace(path, os.path.join(out, "model.bin"))
    with open(os.path.join(out, "model.json"), "w", encoding="utf-8") as f:
        json.dump({"id": m["id"], "maker": m["repo"], "maker_version": base.sha, "licence": licence, "file": f"{m['file_repo']}/{m['file']}", "file_version": info.sha, "sha256": h.hexdigest()}, f, indent=1)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(os.path.abspath(sys.argv[1]))
