"""LynkQuery's cloud side on made-up websites, one line of JSON in and one out, for ts/test/query_link.test.ts: the real page of a device
against the real door. Not a server: it reads from the test that started it and ends with it."""
import json
import os
import sys
import types

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from core.switches import Switches  # noqa: E402
from services import query as Q  # noqa: E402
from tests.test_query import platform  # noqa: E402
from tests.test_query_screen import full, web  # noqa: E402

T = 1798156800
extra, pages = {}, {}


def visit(a):
    if a in pages and not pages[a]: return {**web(a), "status": 503, "body": b""}
    if a in pages: return {"address": a, "status": 200, "hops": [], "headers": {"content-type": "text/html"}, "body": pages[a].encode(), "ms": 20, "loop": False}
    x = web(a)
    return {**x, "body": x["body"].replace(b"<head>", b"<head>" + extra["line"].encode())} if extra.get("line") and x["body"].startswith(b"<!doctype") else x


def real():
    """The whole platform, a bakery with three people, its place in LynkMap and its shop in LynkMarket; asked for with QY_REAL=1."""
    os.environ["LYNK_MODE"] = "sandbox"
    from tests.test_query_join import AT, lines, person
    for where, more in lines(): where.update(more)
    from services.platform import Platform
    from services.query_partners import SandboxTextWriter
    from services.query_join import join
    p = Platform(); j = join(p, visit); j.q.write.writer = SandboxTextWriter(); p.business.create("m", "Bakery", "shop", "XX", "USD", now=T); p.billing.set_plan("m", "lynkquery", "pro"); p.billing.set_plan("m", "lynkmap", "plus")
    for who, name, role in (("ama", "Ama", "owner"), ("joel", "Joel", "manager"), ("keza", "Keza", "staff")): person(p, who, name, who); p.shared.set_role("m", who, role, "platform")
    person(p, "cora", "Cora", "cora"); person(p, "zed", "Zed", "zed")
    p.map_cloud.put("m", "branch", "Ama's Bakery", AT, public=True, now=T); p.market.set_shop("m", own={"rule": "fixed", "fee": 0, "by": "own_rider"}, show_offers=True); rye = p.market.put("m", "Rye bread", "pantry", 30000, on_hand_milli=0, now=T)
    for i in range(6): p.market.looked_for("rye bread", [rye], f"v{i}", now=T)
    return p, j


def main():
    p, j = real() if os.environ.get("QY_REAL") else (None, None); q = j.q if j else full() if os.environ.get("QY_FULL") else Q.QueryCloud(platform("pro"), visit); door, now = q.door, [T]
    sw = Switches({"lena": "status_lead", "omar": "owner"}, ("lynkquery",)); q.rest.page = lambda country, minute: sw.page("lynkquery", country, minute)
    if os.environ.get("QY_FULL"): tier = q.p.billing.tier; q.p.billing.tier = lambda o, *a: "free" if o == "new" else tier(o, *a)          # "Ben@new" is a business that begins on Free
    for line in sys.stdin:
        x = json.loads(line)
        if "tick" in x:
            for _ in range(x["tick"]): now[0] += 60 if j else 20; p.flow.tick("minutely", ["m"], now=now[0]) if j else q.check.step(now[0])
            out = {"now": now[0]}
        elif "clock" in x:                     # a day later in LynkOmni: what LynkFlow starts by itself
            now[0] += x.get("days", 0) * 86400; out = {"now": now[0], "ran": [r["automation"] for k in x["clock"] for r in p.flow.tick(k, ["m"], now=now[0])]}
        elif "invited" in x: out = j.invited(x["invited"], now[0])
        elif "accept" in x: out = j.accept(x["person"], x["accept"], now[0])
        elif "on" in x: [p.flow.set_on("m", a) for a in x["on"]]; out = {}
        elif "shown" in x: out = q.site.shown(x["shown"])
        elif "told" in x: out = [e["payload"]["kind"] for e in p.c.store.of("m", "AlertSent")]
        elif "role" in x and "body" not in x: p.shared.set_role("m", x["who"], x["role"], "ama"); out = {}
        elif "counted" in x: out = {"done": len([q.count(x["key"], x["origin"], "Mozilla", json.dumps(b), now[0]) for b in x["counted"]])}
        elif "pages" in x: pages.update(x["pages"]); out = {}
        elif "run" in x:                       # what the cloud does by itself: the business's own connected account and the like
            at, name = q, x["run"].split(".")
            for n in name: at = getattr(at, n)
            out = {"done": at(*x["args"]) is None}
        elif "switch" in x:                    # LynkOmni's own switch (core/switches.py): "look", "off", or "on" again
            if x["switch"] == "on": sw.now.pop("lynkquery", None)
            else: sw.switch({"by": "lena", "what": "lynkquery", "to": x["switch"], "why": "New storage", "minutes": 60}, now[0] // 60); r = sw.answer("lynkquery", "omar", True, now[0] // 60); assert r["ok"], r
            out = {}
        elif "sql" in x: q.db.execute(x["sql"]); q.db.commit(); out = {}
        elif "line" in x: extra["line"] = x["line"]; out = {}
        elif j: out = j.call(x["me"], "m", x["device"], x["body"], now[0])
        else: out = door.call(types.SimpleNamespace(owner=x["me"].partition("@")[2] or "m", name=x["me"].partition("@")[0], role=x["role"], device=x["device"], team=[("Ama", "owner"), ("Joel", "manager"), ("Keza", "staff")], client="c1" if x["role"] == "client" else None), x["body"], now[0])
        print(json.dumps(out), flush=True)


if __name__ == "__main__":
    main()
