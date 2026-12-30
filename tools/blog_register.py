#!/usr/bin/env python3
"""LynkBlog register (owner 2026-12-17): checks catalog/blog.v1.json against the other registers (navigation groups, automations,
messages, LynkAssist actions, leaders) and writes it into ts/src/blog.generated.ts with the competitor names the claims check
refuses (from catalog/leaders.v1.json, kept internal) and the retired product names (catalog/names.v1.json now_called).

    python3 tools/blog_register.py            writes the TypeScript copy
    python3 tools/blog_register.py --check    fails when the copy is stale or the register is broken"""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "catalog", "blog.v1.json")
TS = os.path.join(ROOT, "ts", "src", "blog.generated.ts")
RIVALS = os.path.join(ROOT, "ts", "src", "blogrivals.generated.ts")


def load(*p):
    with open(os.path.join(ROOT, *p), encoding="utf-8") as f:
        return json.load(f)


EVERYDAY = ("here",)   # a company's first word that is also an everyday word: only its full name counts


def leaders():
    """Every leader recorded in catalog/leaders.v1.json, as the short names a post might use (kept internal, never shown)."""
    out = set()
    for e in load("catalog", "leaders.v1.json")["entries"]:
        name = e.get("leader")
        if isinstance(name, dict):
            name = name.get("name")
        if not name:
            continue
        first = re.split(r"[(,;]", str(name))[0].strip()
        if first:
            out.add(first)
            if len(first.split(" ")[0]) >= 4 and first.split(" ")[0].lower() not in EVERYDAY:
                out.add(first.split(" ")[0])
    return sorted(out - set(load("catalog", "blog.v1.json")["partners_named_ok"]), key=str.lower)


def retired():
    """Old product names that were replaced (names register now_called), refused in a post."""
    reg = load("catalog", "names.v1.json")
    out = [x["old"] for x in reg.get("now_called", [])] + list(reg.get("retired", []))
    return sorted({x for x in out if isinstance(x, str) and x.startswith("Lynk")})


def problems(r):
    out = []
    if r["states"][0] != "draft" or "published" not in r["states"]:
        out.append("states start at draft and include published")
    for s, nxt in r["moves"].items():
        if s not in r["states"] or any(n not in r["states"] for n in nxt):
            out.append(f"moves: {s}")
    if r["moves"]["draft"] != ["in_review"]:
        out.append("a draft only goes to review")
    if "published" in r["moves"]["draft"] or "published" in r["moves"]["in_review"]:
        out.append("nothing is published without approval")
    roles = r["roles"]
    if any(v["approves"] and not v["edits"] for v in roles.values()):
        out.append("an approver is an editor")
    if roles["writer"]["approves"] or roles["writer"]["claims"] or roles["writer"]["publishes"]:
        out.append("a writer never approves, checks claims or publishes")
    if roles["support"] != {k: False for k in roles["support"]}:
        out.append("support may only read")
    groups = {g["id"] for g in load("catalog", "navigation.v1.json")["groups"]}
    for t, v in r["topics"].items():
        if v["group"] is not None and v["group"] not in groups:
            out.append(f"topic {t}: unknown group")
    if groups - {v["group"] for v in r["topics"].values()}:
        out.append("every navigation group has its topic")
    if not set(r["claims_kinds"]) <= set(r["kinds"]):
        out.append("claims kinds are kinds")
    L = r["limits"]
    if not (0 < L["title_min"] < L["title_max"] <= 70 and 0 < L["description_min"] < L["description_max"] <= 160):
        out.append("title and description limits")
    if L["min_group"] < 5:
        out.append("min_group is at least 5")
    if set(r["checks"].values()) - {"error", "warning"}:
        out.append("checks are error or warning")
    autos = {a["id"]: a for a in load("catalog", "automations.v1.json")["automations"]}
    for a in r["automations"]:
        if a not in autos:
            out.append(f"automation {a} is not in catalog/automations.v1.json")
    for a in ("blog-letter-new-post", "blog-letter-digest"):
        if a in autos and autos[a].get("consent") != "opt_in":
            out.append(f"{a}: LynkLetter goes only to subscribers who chose it")
    kinds = {k["id"]: k for k in load("catalog", "messages.v1.json")["kinds"]}
    for k in r["messages"]:
        if k not in kinds:
            out.append(f"message {k} is not in catalog/messages.v1.json")
        elif kinds[k]["trigger"] not in r["events"]:
            out.append(f"message {k}: its trigger is a LynkBlog event")
    acts = {a["id"] for a in load("catalog", "assist.v1.json")["actions"]}
    for a in r["assist_actions"]:
        if a not in acts:
            out.append(f"LynkAssist action {a} is not in catalog/assist.v1.json")
    for phrase in ("never approves their own", "never silently changed", "never goes stale", "labelled", "only to subscribers who chose it", "never empty", "groups under 5 hidden"):
        if phrase not in r["rule"]:
            out.append(f"the rule says: {phrase}")
    feeds = r["seo"]["feeds"]
    if any(not v.startswith("/blog/") for v in feeds.values()):
        out.append("feeds live under /blog")

    def floats(x):
        return isinstance(x, float) or (isinstance(x, dict) and any(floats(v) for v in x.values())) or (isinstance(x, list) and any(floats(v) for v in x))
    if floats(r):
        out.append("no decimals in the register")
    return out


def text(r):
    r = {k: v for k, v in r.items() if k not in ("improvements", "agreed", "rule")}      # our own notes stay in the register: no page needs them
    return ("// GENERATED by tools/blog_register.py from catalog/blog.v1.json, catalog/leaders.v1.json and catalog/names.v1.json. Do not edit by hand.\n"
            "export const BLOG = " + json.dumps(r, ensure_ascii=False, separators=(",", ":")) + " as const;\n"
            "/** Product names that were replaced, refused in a post. */\n"
            "export const BLOG_RETIRED: readonly string[] = " + json.dumps(retired(), ensure_ascii=False) + ";\n")


def rivals():
    """Leaders' names stay internal: a file of their own, which only the staff's blog desk brings in (ts/src/blogdesk.ts), never a public page."""
    return ("// GENERATED by tools/blog_register.py from catalog/leaders.v1.json. Do not edit by hand. Internal: only ts/src/blogdesk.ts may bring this in.\n"
            "/** Leaders' names, refused in a post by the claims check (never shown, never in a public page). */\n"
            "export const BLOG_RIVALS: readonly string[] = " + json.dumps(leaders(), ensure_ascii=False) + ";\n")


def main(argv):
    r = load("catalog", "blog.v1.json")
    bad = problems(r)
    if bad:
        print("\n".join(bad))
        return 1
    t = text(r)
    for path, want in ((TS, t), (RIVALS, rivals())):
        if "--check" in argv:
            with open(path, encoding="utf-8") as f:
                if f.read() != want:
                    print(f"{os.path.relpath(path, ROOT)} is stale: run python3 tools/blog_register.py")
                    return 1
        else:
            with open(path, "w", encoding="utf-8") as f:
                f.write(want)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
