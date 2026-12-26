#!/usr/bin/env python3
"""LynkLayout register (locked as SEAT, owner 25 December 2026): checks catalog/layouts.v1.json (kinds, templates, questions,
who may fix a layout, the services that use the shared part) and writes it into ts/src/layouts.generated.ts.

    python3 tools/layouts_register.py            writes the TypeScript copy
    python3 tools/layouts_register.py --check    fails when the copy is stale or the register is broken"""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "catalog", "layouts.v1.json")
TS = os.path.join(ROOT, "ts", "src", "layouts.generated.ts")


def problems(r):
    out, q = [], r["questions"]
    if r["which_first"] != ["provider", "user", "lynklayout"]:
        out.append("a layout fixed by a provider comes first, then the user's own, then LynkLayout (owner)")
    for k, v in r["kinds"].items():
        if not set(v["ask"]) <= set(q):
            out.append(f"{k} asks something without a question")
        if v.get("fixed") and v["ask"]:
            out.append(f"{k} is fixed, so it asks nothing")
        if k != "empty" and len(v["templates"]) < 2:
            out.append(f"{k} needs several templates")
        ids = [t["id"] for t in v["templates"]]
        if len(ids) != len(set(ids)):
            out.append(f"{k} has a template twice")
        for t in v["templates"]:
            for a, x in t.items():
                if a == "id" or (a == "n" and v.get("fixed")):
                    continue
                d = q.get(a)
                if not d or a not in v["ask"]:
                    out.append(f"{k} {t['id']}: {a} is not one of its questions")
                elif d["kind"] == "number" and not (isinstance(x, int) and d["least"] <= x <= d["most"]):
                    out.append(f"{k} {t['id']}: {a} is outside its limits")
                elif d["kind"] == "choice" and x not in d["of"]:
                    out.append(f"{k} {t['id']}: {a} is not a choice")
    if not r["kinds"]["ward"].get("staff_only"):
        out.append("a ward is for staff only")
    products = {p["family"] if "family" in p else p["id"] for p in json.load(open(os.path.join(ROOT, "catalog", "products.v1.json"), encoding="utf-8")).get("products", [])}
    for s, kinds in r["services"].items():
        if not set(kinds) <= set(r["kinds"]):
            out.append(f"{s} has an unknown kind")
        if products and s.startswith("lynk") and s not in products and s not in ("lynkmap", "lynkkiosk", "lynkdscreen", "lynkstation", "lynkmedix", "lynkcctv", "lynkgate"):
            out.append(f"{s} is not a product")
    return out


def luminance(h):
    v = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    v = [x / 12.92 if x <= .03928 else ((x + .055) / 1.055) ** 2.4 for x in v]
    return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]


def colours():
    """The sections' colours from the design tokens; each stands out from its surface (WCAG 2.2, 3 to 1)."""
    t = json.load(open(os.path.join(ROOT, "design", "tokens.v1.json"), encoding="utf-8"))
    for theme in ("light", "dark"):
        ground = luminance(t["themes"][theme]["bg-surface"][0])
        for c in t["layout_colours"][theme]:
            a, b = sorted((luminance(c), ground), reverse=True)
            if (a + .05) / (b + .05) < 3:
                raise SystemExit(f"{c} does not stand out in the {theme} theme")
    return [f"light-dark({a}, {b})" for a, b in zip(t["layout_colours"]["light"], t["layout_colours"]["dark"], strict=True)]


def text(r):
    keep = {k: v for k, v in r.items() if k not in ("$comment", "services", "view", "rules", "words")}
    keep["sample_prices"] = {k: v for k, v in r["sample_prices"].items() if k != "$comment"}
    keep["colours"] = colours()
    return ("// Written by tools/layouts_register.py from catalog/layouts.v1.json; never edit by hand.\n"
            f"export const LAYOUTS = {json.dumps(keep, ensure_ascii=False, separators=(',', ':'))} as const;\n")


def main():
    r = json.load(open(SRC, encoding="utf-8"))
    bad = problems(r)
    if bad:
        print("\n".join(bad))
        return 1
    new = text(r)
    if "--check" in sys.argv:
        if not os.path.exists(TS) or open(TS, encoding="utf-8").read() != new:
            print("ts/src/layouts.generated.ts is stale: run python3 tools/layouts_register.py")
            return 1
        return 0
    with open(TS, "w", encoding="utf-8") as f:
        f.write(new)
    print(f"{len(r['kinds'])} kinds, {sum(len(k['templates']) for k in r['kinds'].values())} templates")
    return 0


if __name__ == "__main__":
    sys.exit(main())
