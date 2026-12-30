#!/usr/bin/env python3
"""LynkQuery's register (owner, 25 December 2026): checks catalog/query.v1.json and writes it into ts/src/query.generated.ts.

    python3 tools/query_register.py            writes the TypeScript copy
    python3 tools/query_register.py --check    fails when the copy is stale or the register is broken"""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "catalog", "query.v1.json")
TS = os.path.join(ROOT, "ts", "src", "query.generated.ts")
EMBED = os.path.join(ROOT, "ts", "src", "queryembed.generated.ts")
WORDS = os.path.join(ROOT, "web", "querychecks", "strings.en.json")
MIN_CHECKS = 350
CLOUD = {"google", "automations", "connections", "rule", "agreed", "version", "counter", "groups", "open", "search_box", "offline", "assist", "writing", "draw", "shop", "front_door"}
RULES = ("pays no data supplier", "obeys each website's robots file", "never slows a website", "never reads a search engine's result pages", "never pooled, not even as totals",
         "nothing under 5", "never mixed with Google data", "missing data says no data", "an estimate is always called one", "a person approves it", "it can be undone",
         "No link is bought", "nobody who said no is written to", "never sends, publishes, spends or approves", "First place is never promised")


def total(r):
    """Every separate thing a website is checked for: page and website checks, the parts each kind of page data needs, and the AI readers let in."""
    return len(r["checks"]) + sum(len(v) for v in r["page_data"].values()) + len(r["answers_robots"])


def problems(r):
    out = []
    with open(WORDS, encoding="utf-8") as f:
        words = json.load(f)
    ids = [c["id"] for c in r["checks"]]
    out += [f"{k}: words of a check that is gone" for k in words if k[3:-2] not in ids]
    if set(r["counter"]["hosts"]) - set(r["counter"]["sources"]) or r["counter"]["keep_months"] < r["keywords"]["season_months"]:
        out.append("the counter's sources are listed, and its totals last long enough to see a season")
    out += [f"{i}: checked twice" for i in sorted({i for i in ids if ids.count(i) > 1})]
    if total(r) < MIN_CHECKS:
        out.append(f"at least {MIN_CHECKS} checks, there are {total(r)}")
    for c in r["checks"]:
        if c["level"] not in r["levels"] or c["group"] not in r["groups"] or c["op"] not in ("eq", "gt", "lt", "in", "between"):
            out.append(f"{c['id']}: level, group and way of comparing come from the register")
        if not words.get(f"qc_{c['id']}_s") or not words.get(f"qc_{c['id']}_f"):
            out.append(f"{c['id']}: every check says what is wrong and how to fix it")
        if not re.fullmatch(r"[a-z0-9_]+", c["id"]):
            out.append(f"{c['id']}: small letters and underscores")
    google = [k for k in r["sources"] if k.startswith("google") or k == "planner_file"]
    if len(google) < 3 or any(r["sources"][k]["pool"] for k in google):
        out.append("a customer's Google data is never pooled")
    if r["sources"]["counter"]["pool"]:
        out.append("a visitor counter belongs to its own website; only the club's totals are shared")
    if r["privacy"]["min_group"] < 5:
        out.append("nothing under 5 is shown")
    if set(r["privacy"]["counter_keeps"]) & set(r["privacy"]["never_kept"]):
        out.append("the visitor counter keeps nothing about a person")
    for k in ("approve", "spend", "connect", "people"):
        if set(r["roles"][k]) & {"staff", "viewer", "client"}:
            out.append(f"{k}: only an owner or a manager")
    if r["roles"]["spend"] != ["owner"]:
        out.append("only the owner spends")
    if set(r["assist"]["may"]) & set(r["assist"]["never"]) or not {"send", "publish", "spend", "approve"} <= set(r["assist"]["never"]):
        out.append("LynkAssist only drafts, explains and suggests")
    if "live" in r["fixes"]["moves"]["draft"] or "undone" not in r["fixes"]["moves"]["live"]:
        out.append("a fix is approved before it goes live, and can be undone")
    order = ("free", "plus", "pro", "max")
    for k in ("keywords", "reports", "pages", "sites"):
        v = [r["plans"][t][k] for t in order]
        if v != sorted(v) or len(set(v)) != 4:
            out.append(f"{k}: each plan gives more than the one below")
    if r["robot"]["pace_ms"] < 1000 or not {"google", "bing"} <= set(r["robot"]["never_labels"]):
        out.append("the crawler is polite and never reads a search engine's result pages")
    for a in r["automations"]:
        if a["level"] == "auto" and a["assist"]:
            out.append(f"{a['id']}: LynkAssist never acts by itself")
        if a["customer_message"] and (a.get("consent") != "opt_in" or a["default"] != "off"):
            out.append(f"{a['id']}: a message to a customer is off until it is chosen")
        if any(w in a["action"].lower() for w in ("draft", "rejection file")) and a["level"] != "draft":
            out.append(f"{a['id']}: a draft waits for a person")
    for k in ("automations", "connections"):
        i = [x["id"] for x in r[k]]
        if len(i) != len(set(i)) or any(not x.startswith("query-") for x in i):
            out.append(f"{k}: every id once, beginning with query-")
    out += [f"the rule says: {w}" for w in RULES if w not in r["rule"]]

    def floats(x):
        return isinstance(x, float) or (isinstance(x, dict) and any(floats(v) for v in x.values())) or (isinstance(x, list) and any(floats(v) for v in x))
    if floats(r):
        out.append("no decimals in the register")
    return out


def text(r):
    r = {k: v for k, v in r.items() if k not in CLOUD}                            # what no screen reads stays in the register
    r["logs"] = {k: v for k, v in r["logs"].items() if k != "lists"}              # only the cloud reads the robots' published lists; a page never holds an outside address
    with open(os.path.join(ROOT, "contract", "countries.v1.json"), encoding="utf-8") as f:
        r["countries"] = " ".join(sorted(json.load(f)["countries"]))
    with open(os.path.join(ROOT, "design", "fonts", "scripts.v1.json"), encoding="utf-8") as f:
        d = json.load(f)
        r["rtl"] = [k for k, v in d["languages"].items() if d["scripts"][v["script"]]["dir"] == "rtl"]          # a text saved as a file runs its own way
    return ("// GENERATED by tools/query_register.py from catalog/query.v1.json. Do not edit by hand.\n"
            "export const QUERY_REG = " + json.dumps(r, ensure_ascii=False, separators=(",", ":")) + " as const;\n")


def embed_text(r):
    """The little a customer's website needs: never the whole register."""
    small = {"counter": {k: r["counter"][k] for k in ("hosts", "page_max", "files")} | {"name_max": r["shared_links"]["name_max"]}, "box": r["search_box"], "words": {k: r["keywords"][k] for k in ("max_letters", "max_words")}}
    return ("// GENERATED by tools/query_register.py from catalog/query.v1.json. Do not edit by hand.\n"
            "export const QUERY_EMBED = " + json.dumps(small, ensure_ascii=False, separators=(",", ":")) + " as const;\n")


def main(argv):
    with open(SRC, encoding="utf-8") as f:
        r = json.load(f)
    bad = problems(r)
    if bad:
        print("\n".join(bad))
        return 1
    for path, t in ((TS, text(r)), (EMBED, embed_text(r))):
        if "--check" in argv:
            with open(path, encoding="utf-8") as f:
                if f.read() != t:
                    print(f"{os.path.relpath(path, ROOT)} is stale: run python3 tools/query_register.py")
                    return 1
        else:
            with open(path, "w", encoding="utf-8") as f:
                f.write(t)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
