"""LynkQuery's cloud side on made-up websites, one line of JSON in and one out, for ts/test/query_link.test.ts: the real page of a device
against the real door. Not a server: it reads from the test that started it and ends with it."""
import json
import os
import sys
import types

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from services import query as Q  # noqa: E402
from tests.test_query import platform  # noqa: E402
from tests.test_query_screen import web  # noqa: E402

T = 1798156800
extra, pages = {}, {}


def visit(a):
    if a in pages: return {"address": a, "status": 200, "hops": [], "headers": {"content-type": "text/html"}, "body": pages[a].encode(), "ms": 20, "loop": False}
    x = web(a)
    return {**x, "body": x["body"].replace(b"<head>", b"<head>" + extra["line"].encode())} if extra.get("line") and x["body"].startswith(b"<!doctype") else x


def main():
    q = Q.QueryCloud(platform("pro"), visit); door, now = q.door, [T]
    for line in sys.stdin:
        x = json.loads(line)
        if "tick" in x:
            for _ in range(x["tick"]): now[0] += 20; q.check.step(now[0])
            out = {"now": now[0]}
        elif "pages" in x: pages.update(x["pages"]); out = {}
        elif "run" in x:                       # what the cloud does by itself: the business's own connected account and the like
            at, name = q, x["run"].split(".")
            for n in name: at = getattr(at, n)
            out = {"done": at(*x["args"]) is None}
        elif "sql" in x: q.db.execute(x["sql"]); q.db.commit(); out = {}
        elif "line" in x: extra["line"] = x["line"]; out = {}
        else: out = door.call(types.SimpleNamespace(owner="m", name=x["me"], role=x["role"], device=x["device"], team=[("Ama", "owner"), ("Joel", "manager"), ("Keza", "staff")], client=x.get("client")), x["body"], now[0])
        print(json.dumps(out), flush=True)


if __name__ == "__main__":
    main()
