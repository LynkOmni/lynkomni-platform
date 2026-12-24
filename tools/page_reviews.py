#!/usr/bin/env python3
"""What public pages are due to be read again, and by whom (core/page_reviews.py).

    python3 tools/page_reviews.py [<folder of a published website>]        what is due
    python3 tools/page_reviews.py --read /pricing product_lead <folder>    a person in that role has read the page today

With a published folder (tools/publish_site.py), a page whose English words changed since it was read is due too."""
import datetime
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from core import page_reviews as P  # noqa: E402


def marks(folder):
    with open(os.path.join(folder, "_lynk", "pages.json"), encoding="utf-8") as f:
        return {p: v["en"][0] for p, v in json.load(f).items() if "en" in v}


def main(argv):
    path, reg, today, all_pages = os.path.join(ROOT, "catalog", "page-reviews.v1.json"), P.load("catalog", "page-reviews.v1.json"), datetime.date.today(), P.pages()
    if argv[:1] == ["--read"]:
        page, role, folder = argv[1:4]
        reg["read"] = P.record(reg["read"], page, all_pages[page], role, today, marks(folder)[page], today)
        with open(path, "w", encoding="utf-8") as f:
            json.dump(reg, f, ensure_ascii=False, indent=1)
            f.write("\n")
        return 0
    got = P.due(today, reg["read"], all_pages, marks(argv[0]) if argv else None)
    for page, role, why in got:
        print(f"{role:16} {why:14} {page}")
    print(f"{len(got)} of {len(all_pages)} pages are due")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
