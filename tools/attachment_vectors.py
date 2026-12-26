#!/usr/bin/env python3
"""Shared vectors for the attachment engine (ATTACH UPDATE, master blueprint 94): core/attachments.py is the reference and
ts/src/attachments.ts must agree. Also writes ts/src/attachments.generated.ts, and the names of its
icons apart in ts/src/attachicons.generated.ts: a page that only checks files carries no name of an icon that is not released yet.
  python3 tools/attachment_vectors.py          writes contract/vectors/attachments.v1.json and the TypeScript copy of the register
  python3 tools/attachment_vectors.py --check  fails when either is out of date (tests/test_attachments.py)"""
import json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import attachments as A  # noqa: E402

OUT = os.path.join(ROOT, "contract", "vectors", "attachments.v1.json")
TS = os.path.join(ROOT, "ts", "src", "attachments.generated.ts")
ICONS = os.path.join(ROOT, "ts", "src", "attachicons.generated.ts")
HEADS = {"pdf": "255044462d312e37", "png": "89504e470d0a1a0a", "jpeg": "ffd8ffe000104a46", "zip": "504b030414000600", "exe": "4d5a90000300", "elf": "7f454c460201", "script": "23212f62696e2f7368", "amr": "2321414d520a", "mp4": "0000001866747970",
         "webp": "524946460000000057454250", "wav": "524946460000000057415645", "text": "68656c6c6f", "utf16": "fffe680065", "junk": "0102030405", "old": "d0cf11e0a1b11ae1", "none": ""}
NAMES = ["menu.pdf", "photo.JPG", "photo.jpeg", "photo.png", "list.xlsx", "macro.xlsm", "setup.exe", "invoice.pdf.exe", "run.sh", "page.html", "all.zip", "voice.amr", "film.mov", "note.txt", "sheet.csv", "noending", ".hidden", "a.b/c.docx", "strange.xyz", "part.stl", "old.doc", "trailing.pdf. "]


def _try(f, *a):
    try: return {"value": f(*a)}
    except ValueError: return {"error": True}


def build():
    MB, P = A.MB, A.REG["upload"]["piece_kb"] * 1024
    built = ["3", "4", "5", "6"]
    menus = [{"place": p, "role": r, "online": o, "built": b, "has": h} for p in A.REG["places"] for r in A.REG["roles"] for o in (True, False) for b, h in ((built, ["camera", "microphone", "screen"]), (built, []), (built + ["7", "14"], ["camera"]))]
    files = [{}, {"uploading": True, "result": "safe"}, {"result": "held"}, {"result": "safe", "until": 103}, {"result": "safe", "until": 104}, {"result": "safe", "until": 99}, {"result": "warned", "view_only": True, "no_download": True, "signed": True, "sealed": True, "kept_offline": True},
             {"result": "safe", "version": 2}, {"result": "safe", "version": 2, "replaced": True}, {"result": "safe", "scan": "not_scanned"}, {"result": "safe", "scan": "clean"}]
    chains = [[{"id": "a"}, {"id": "b", "replaces": "a"}, {"id": "c", "replaces": "b"}, {"id": "x"}], [{"id": "a"}, {"id": "b", "replaces": "a"}, {"id": "c", "replaces": "a"}], [{"id": "a", "replaces": "z"}], [{"id": "a", "replaces": "a"}], [{"id": "a", "replaces": "b"}, {"id": "b", "replaces": "a"}]]
    ctx = [("device_details", {"app_version": "0.286.0", "connection": "3G", "errors": ["E-104"]}, y) for y in (True, False)] + [("this_screen", {"address": "app.lynkomni.com/invoicing", "step": "2"}, True), ("this_screen", {"address": "app.lynkomni.com/x?token=1"}, True), ("this_screen", {}, True),
           ("device_details", {"device": "4111 1111 1111 1111", "typed": "hello"}, True), ("device_details", {"errors": ["a b"], "system": "x" * 81}, True), ("device_details", {"errors": "E1", "system": "\U0001d49c" * 80, "language": ""}, True), ("pick_payment", {"payment": "LOPAY-1234567890123", "kind": "card"}, False), ("pick_payment", {"kind": 4}, False), ("other", {}, True)]
    reqs = [{"needs": n, "got": g, "asked": 100, "today": t, "until": u, "cancelled": c} for n in (["front", "back"], ["one"]) for g in ({}, {"front": "safe"}, {"front": "safe", "back": "refused"}, {"front": "warned", "back": "held"}, {"front": "safe", "back": "safe"}, {"one": "safe"})
            for t, u, c in ((100, 107, False), (101, 107, False), (107, 107, False), (103, None, False), (101, 107, True))] + [{"needs": x, "got": {}, "asked": 1, "today": 1, "until": None, "cancelled": False} for x in ([], ["a", "a"], [str(i) for i in range(11)])]
    return {"version": 1, "description": "The attachment engine (ATTACH UPDATE 94). core/attachments.py is the reference.",
            "menu": [dict(m, expect=A.menu(m["place"], m["role"], m["online"], m["built"], m["has"])) for m in menus],
            "tile": [{"name": n, "expect": A.tile(n)} for n in NAMES],
            "kind": [{"hex": h, "expect": A.kind_of(bytes.fromhex(h))} for h in HEADS.values()],
            "judge": [{"name": n, "hex": h, "size": s, "limit": l, "own": o, "expect": A.judge(n, bytes.fromhex(h), s, l, o)} for n in NAMES for h in HEADS.values() for s, l, o in ((1000, 100, None), (100 * MB, 100, None), (100 * MB + 1, 100, {"archive": "refuse", "macros": "allow", "active": "hold"}))]
                     + [{"name": "a.pdf", "hex": HEADS["pdf"], "size": 0, "limit": 100, "own": None, "expect": A.judge("a.pdf", bytes.fromhex(HEADS["pdf"]), 0, 100)}],
            "limit": [{"role": r, "tier": t, "expect": A.limit_mb(r, t)} for r, t in (("person", None), ("staff", None), ("staff", "free"), ("staff", "plus"), ("staff", "pro"), ("staff", "max"))],
            "upload": [{"size": s, "got": g, "failed": f, "expect": A.upload(s, g, f)} for s in (0, 1, P, P + 1, 7 * P) for g in ([], [0], [0, 2, 9, -1], list(range(7))) for f in (0, 1, 4, 5)],
            "wifi": [{"size": s, "wifi": w, "chosen": c, "expect": A.asks_wifi(s, w, c)} for s in (25 * MB, 25 * MB + 1) for w in (True, False) for c in (True, False)],
            "badges": [{"file": f, "today": 100, "expect": A.badges(f, 100)} for f in files],
            "before": [{"sha": x, "sent": s, "expect": A.sent_before(x, s)} for x, s in (("a", []), ("a", [{"sha256": "a", "at": 5}, {"sha256": "b", "at": 9}, {"sha256": "a", "at": 7}]))],
            "versions": [{"files": c, "expect": _try(A.versions, c)} for c in chains],
            "context": [{"kind": k, "facts": f, "consent": y, "expect": A.context_problems(k, f, y)} for k, f, y in ctx],
            "secret": [{"name": n, "expect": A.secret_rule(n)} for n in NAMES],
            "requests": [dict(r, expect=_try(A.request_state, r["needs"], r["got"], r["asked"], r["today"], r["until"], r["cancelled"])) for r in reqs]}


def _apart(x, at, icons):
    """The register without its icons, which are put in `icons` under the place they were found."""
    if isinstance(x, list): return [_apart(v, f"{at}.{v['id'] if isinstance(v, dict) and 'id' in v else i}", icons) for i, v in enumerate(x)]
    if not isinstance(x, dict): return x
    icons.update({f"{at}.{k}".lstrip(".").removesuffix(".icon"): v for k, v in x.items() if isinstance(v, str) and v.startswith(("ui-", "product-"))})
    if at == ".badges": return list(x)                                     # only their names, in the register's order
    return {k: _apart(v, f"{at}.{k}", icons) for k, v in x.items() if not (isinstance(v, str) and v.startswith(("ui-", "product-")))}


def icon_source():
    icons = {}; _apart(A.REG, "", icons)
    return ("// GENERATED by tools/attachment_vectors.py from catalog/attachments.v1.json. Do not edit by hand.\n/** The icon of each thing in the attachment menu and of each badge, by its place in the register. */\n"
            f"export const ATTACH_ICONS: Readonly<Record<string, string>> = {json.dumps(icons, ensure_ascii=False, separators=(',', ':'))};\n")


def ts_source():
    keep = {k: v for k, v in A.REG.items() if k not in ("agreed", "rule", "events", "never", "group_rule")}
    keep = _apart(keep, "", {})
    return ("// GENERATED by tools/attachment_vectors.py from catalog/attachments.v1.json. Do not edit by hand.\n"
            "import type { AttachmentRegister } from \"./attachments.js\";\n"
            f"export const ATTACHMENTS = {json.dumps(keep, ensure_ascii=False, separators=(',', ':'))} as unknown as AttachmentRegister;\n")


def main():
    files = ((OUT, json.dumps(build(), ensure_ascii=False, separators=(",", ":")) + "\n"), (TS, ts_source()), (ICONS, icon_source()))
    if "--check" in sys.argv:
        stale = [os.path.relpath(p, ROOT) for p, want in files if not os.path.exists(p) or open(p, encoding="utf-8").read() != want]
        if stale: print("out of date:", ", ".join(stale), "- run python3 tools/attachment_vectors.py"); sys.exit(1)
        return
    for p, text in files:
        with open(p, "w", encoding="utf-8") as f: f.write(text)
    print("wrote", ", ".join(os.path.relpath(p, ROOT) for p, _ in files))


if __name__ == "__main__":
    main()
