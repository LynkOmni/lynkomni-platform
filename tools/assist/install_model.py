#!/usr/bin/env python3
"""Fetches one open model of catalog/rian.v1.json for testing, once, into a folder: refuses it unless its maker's licence is the one the
register names, takes the smallest-loss 4-bit file from a known converter, and writes model.json with the exact version and fingerprint.
Only build machines run this; no app or service downloads a model.
  python3 tools/assist/install_model.py MODEL_ID FOLDER"""
import hashlib, json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CONVERTERS = ("ggml-org", "unsloth", "bartowski", "lmstudio-community", "QuantFactory", "mradermacher")


def main(model_id, out):
    from huggingface_hub import HfApi, hf_hub_download
    with open(os.path.join(ROOT, "catalog", "rian.v1.json"), encoding="utf-8") as f:
        m = next(x for x in json.load(f)["models"] if x["id"] == model_id)
    api = HfApi()
    base = api.model_info(m["repo"])
    licence = getattr(base.card_data, "license", None)
    if licence != m["licence"]:
        sys.exit(f"refused: {m['repo']} licence is {licence!r}, the register says {m['licence']!r}")
    name = m["repo"].split("/")[1]
    own = [m["file_repo"]] if m.get("file_repo") else []                          # the maker's own file, where the register names it
    for who in [""] if own else CONVERTERS:
        for repo in own if not who else (f"{who}/{name}-GGUF", f"{who}/{m['repo'].replace('/', '_')}-GGUF"):
            try:
                info = api.model_info(repo)
            except Exception as e:
                print("not at", repo, type(e).__name__)
                continue
            files = [s.rfilename for s in info.siblings if s.rfilename.lower().endswith("q4_k_m.gguf") and "mmproj" not in s.rfilename.lower()]
            if not files:
                continue
            if getattr(info, "gated", False):
                sys.exit(f"refused: {repo} asks for an account and a yes to its maker's terms ({info.gated}); only the owner may give that")
            path = hf_hub_download(repo, files[0], revision=info.sha, local_dir=out)
            h = hashlib.sha256()
            with open(path, "rb") as f:
                for block in iter(lambda: f.read(1 << 20), b""):
                    h.update(block)
            os.replace(path, os.path.join(out, "model.gguf"))
            with open(os.path.join(out, "model.json"), "w", encoding="utf-8") as f:
                json.dump({"id": model_id, "maker": m["repo"], "maker_version": base.sha, "licence": licence, "file": f"{repo}/{files[0]}", "file_version": info.sha, "sha256": h.hexdigest()}, f, indent=1)
            print(open(os.path.join(out, "model.json")).read())
            return
    sys.exit("no 4-bit file found at a known converter")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], os.path.abspath(sys.argv[2]))
