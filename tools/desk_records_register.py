"""Writes ts/src/deskrecords.generated.ts from catalog/desk-records.v1.json; --check only compares."""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "ts", "src", "deskrecords.generated.ts")


def text():
    r = json.load(open(os.path.join(ROOT, "catalog", "desk-records.v1.json"), encoding="utf-8"))
    apps = {a: {c: {k: v for k, v in s.items() if k in ("kind", "id")} for c, s in x["collections"].items()} for a, x in r["apps"].items()}
    return "// Made by tools/desk_records_register.py from catalog/desk-records.v1.json. Never edit by hand.\n" \
        f"export const DESK_RECORDS: {{ most: number; apps: Record<string, Record<string, {{ kind: string; id?: string[] }}>> }} = {json.dumps({'most': r['most'], 'apps': apps}, ensure_ascii=False)};\n"


if __name__ == "__main__":
    if "--check" in sys.argv: sys.exit(0 if open(OUT, encoding="utf-8").read() == text() else "ts/src/deskrecords.generated.ts is not what tools/desk_records_register.py makes")
    open(OUT, "w", encoding="utf-8").write(text()); print("wrote ts/src/deskrecords.generated.ts")
