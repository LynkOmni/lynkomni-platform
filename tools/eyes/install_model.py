#!/usr/bin/env python3
"""Installs a picture recognition model of catalog/eyes.v1.json once into a folder (used as LYNK_EYES_DIR) on the site's own computer.
This is the only place that downloads one. It refuses a model that is not in the register, a licence the register does not allow, and a
file whose fingerprint differs.
    python3 tools/eyes/install_model.py yolox-nano /path/to/folder"""
import hashlib
import os
import sys
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
from core import eyes as E  # noqa: E402


def main(mid, folder):
    m = E.model(mid)
    with urllib.request.urlopen(m["url"], timeout=120) as r:
        data = r.read()
    if hashlib.sha256(data).hexdigest() != m["sha256"]:
        sys.exit(f"refused: {mid} is not the file in the register")
    os.makedirs(folder, exist_ok=True)
    with open(os.path.join(folder, m["file"]), "wb") as f:
        f.write(data)
    print(f"installed {mid} {m['version']} ({m['licence']}) into {folder}")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], os.path.abspath(sys.argv[2]))
