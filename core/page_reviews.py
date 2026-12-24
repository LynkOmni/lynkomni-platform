"""Who owns each public page and when it is read again (LynkReach, blueprint 71.9: page owners and review dates).

The owners and how often are catalog/site.v1.json reviews; the days a person really read a page are catalog/page-reviews.v1.json.
A page nobody has read, a page read too long ago and a page whose words changed since are due. Nothing here is shown to visitors."""
import datetime
from urllib.parse import urlsplit
import hashlib
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def load(*p):
    with open(os.path.join(ROOT, *p), encoding="utf-8") as f:
        return json.load(f)


def pages():
    """Every built page of the website: its path and its kind (the home page is its own kind)."""
    return {p["breadcrumb"][-1]: "home" if p["breadcrumb"][-1] == "/" else p["kind"] for p in load("catalog", "search.v1.json")["pages"]
            if urlsplit(p["url"]).hostname == "lynkomni.com" and p.get("status") == "built"}


def owner(kind, rules=None):
    """The role that owns a kind of page, and after how many days it is read again."""
    kinds = (rules or load("catalog", "site.v1.json")["reviews"])["kinds"]
    role, days = kinds[kind]
    return role, days


def mark(words):
    """The mark of a page's words: it changes when the words do, and says nothing about them."""
    return hashlib.sha256(" ".join(words.split()).encode()).hexdigest()[:16]


def due(today, read, all_pages, marks=None):
    """What is due today: [(path, role, why)]. marks holds the present mark of each page's words where they are known."""
    out = []
    for path, kind in sorted(all_pages.items()):
        role, days = owner(kind)
        r = read.get(path)
        if not r:
            out.append((path, role, "never_read"))
        elif marks and marks.get(path) and marks[path] != r["mark"]:
            out.append((path, role, "words_changed"))
        elif (today - datetime.date.fromisoformat(r["on"])).days >= days:
            out.append((path, role, "time"))
    return out


def record(read, path, kind, role, on, words_mark, today):
    """One page read by a person. Only its owner's role counts, never a day still to come."""
    if owner(kind)[0] != role:
        raise ValueError("role")
    if on > today:
        raise ValueError("future")
    return {**read, path: {"on": on.isoformat(), "role": role, "mark": words_mark}}
