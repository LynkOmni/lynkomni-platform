#!/usr/bin/env python3
"""Shared cases for LynkSchool's draft report comments (core/school.py comment_parts, ts/src/schoollive.ts scCommentParts):
`python3 tools/school_comment_vectors.py` writes contract/vectors/school-comment.v1.json; --check fails when it is stale."""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core.school import comment_parts  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "school-comment.v1.json")


def sub(name, bp, *missing):
    return {"subject": name, "bp": bp, "missing": list(missing)}


CASES = [([sub("Maths", 7500), sub("Art", 9100), sub("Music", 7499), sub("French", 4999), sub("Sport", 5000), sub("Science", None, "Lab")], 20, 9500),
         ([sub(f"S{i}", 9000) for i in range(5)], 3, 0), ([sub(f"S{i}", 100 * i) for i in range(5)], 1, 10000), ([sub("A", None, "x", "y")], 0, None), ([], 0, None)]


def main():
    text = json.dumps({"cases": [{"in": list(c), "out": comment_parts(*c)} for c in CASES]}, ensure_ascii=False, indent=1) + "\n"
    if "--check" in sys.argv:
        sys.exit(0 if os.path.exists(OUT) and open(OUT, encoding="utf-8").read() == text else "school-comment vectors are stale")
    open(OUT, "w", encoding="utf-8").write(text)


if __name__ == "__main__":
    main()
