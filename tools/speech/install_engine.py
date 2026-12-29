#!/usr/bin/env python3
"""Installs LynkOmni's own speech engine once into a local folder (used as LYNK_SPEECH_DIR; services/speech.py).

    pip install sherpa-onnx numpy
    python3 tools/speech/install_engine.py /path/to/engine

Whisper small and Whisper base (MIT licence), as int8 ONNX files published by the sherpa-onnx project (Apache 2.0). Each file's fingerprint
is in catalog/speech.v1.json; a file that differs is refused. The only place that downloads the models; about 0.85 GB to fetch, 0.5 GB kept."""
import hashlib
import io
import json
import os
import sys
import tarfile
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def main(out):
    with open(os.path.join(ROOT, "catalog", "speech.v1.json"), encoding="utf-8") as f:
        e = json.load(f)["engine"]
    os.makedirs(out, exist_ok=True)
    for size, url in e["from"].items():
        with urllib.request.urlopen(url) as r:
            t = tarfile.open(fileobj=io.BytesIO(r.read()), mode="r:bz2")
        for m in t:
            n = os.path.basename(m.name)
            if m.isfile() and n in e["files_sha256"]:
                b = t.extractfile(m).read()
                if hashlib.sha256(b).hexdigest() != e["files_sha256"][n]:
                    sys.exit(f"refused: {n} is not the file that was tested")
                with open(os.path.join(out, n), "wb") as f:
                    f.write(b)
    missing = [n for n in e["files_sha256"] if not os.path.exists(os.path.join(out, n))]
    if missing:
        sys.exit(f"missing: {', '.join(missing)}")
    with open(os.path.join(out, "engine.json"), "w", encoding="utf-8") as f:
        json.dump({"engine": e["name"], "licence": e["licence"], "files_sha256": e["files_sha256"]}, f, indent=1)
    print(f"installed {e['name']} into {out}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(os.path.abspath(sys.argv[1]))
