#!/usr/bin/env python3
"""Writes contract/vectors/health-door.v1.json: what a health device signs, so ts/src/meddoor.ts and services/health_door.py agree to the
last character. Run after a change to either; --check only compares."""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from identity.device_session import Sessions  # noqa: E402
from identity.offline import _canon  # noqa: E402
from services.health_door import address  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "health-door.v1.json")


def build():
    bodies = [("take", "{\"entries\":[]}"), ("emergency", "{\"by\":\"ama\",\"code\":\"K7P2\",\"why\":\"Évanoui, أحد\"}")]
    ask = [{"what": w, "body": b, "address": address(w, b), "ts": 1804575600 + i, "nonce": "ab" * 12, "token": "abcdefgh_-12345678",
            "text": _canon(Sessions.proof_body("abcdefgh_-12345678", "POST", address(w, b), 1804575600 + i, "ab" * 12)).decode()} for i, (w, b) in enumerate(bodies)]
    hello = {"what": "hello", "device": "hd-1", "ts": 1804575600, "nonce": "cd" * 12}
    join = {"what": "join", "code": "K7P2M9QRT4"}
    my = {"what": "my", "session_tail": "9f8e7d6c", "ts": 1804575600, "nonce": "ef" * 12}
    return {"version": 1, "my": {"fields": my, "text": _canon(my).decode()}, "ask": ask, "hello": {"fields": hello, "text": _canon(hello).decode()}, "join": {"fields": join, "text": _canon(join).decode()}}


if __name__ == "__main__":
    text = json.dumps(build(), ensure_ascii=False, indent=1) + "\n"
    if "--check" in sys.argv:
        sys.exit(0 if os.path.exists(OUT) and open(OUT, encoding="utf-8").read() == text else "out of date: run tools/health_door_vectors.py")
    with open(OUT, "w", encoding="utf-8") as f:
        f.write(text)
