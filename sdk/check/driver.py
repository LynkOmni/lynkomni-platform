import asyncio, json, os, sys, traceback
from concurrent.futures import ThreadPoolExecutor
E = os.environ; sys.path.insert(0, E["KIT"])
import lynkomni as L
kit = L.LynkOmni(base=E["BASE"], business=E.get("BUSINESS", ""), tries=int(E.get("TRIES") or L.TRIES), first_wait_ms=int(E.get("FIRST_WAIT") or L.FIRST_WAIT_MS), timeout_s=int(E.get("TIMEOUT_MS") or 30000) / 1000)
rec = lambda c: getattr(getattr(kit, c["api"].replace("-", "_")), c["rec"].replace(".", "_")); q = lambda c: c.get("query") or {}
def watched(c):
    out = []
    def watch(t): out.append([t["method"], t["path"], t["status"], t["try"], t["request_id"] != "", t["ms"] >= 0]); raise ValueError("a watcher that breaks")
    try: getattr(kit.with_(business=c["business"], tries=c["tries"], watch=watch), c["api"]).sales.list()
    except L.LynkOmniError: pass
    return out
def own(c):
    import urllib.request as U; n = []; o = U.build_opener(U.ProxyHandler({}))
    def go(req, timeout): n.append(1); return o.open(req, timeout=timeout)
    r = len(kit.with_(app=c["app"], opener=go).pos.sales.list()["records"]); return [len(n), r]
async def aio(c):
    beats, done = 0, asyncio.create_task(_eight())
    while not done.done(): beats += 1; await asyncio.sleep(0.001)
    n = 0
    async for _ in kit.aio.pos.sales.each(): n += 1
    return [await done, n, beats > 0]
async def _eight(): return sum(len(p["records"]) for p in await asyncio.gather(*[kit.aio.pos.sales.list() for _ in range(8)]))
DO = {"list": lambda c: rec(c).list(**q(c)), "get": lambda c: rec(c).get(c["id"], **q(c)), "read": lambda c: rec(c).read(**q(c)), "make": lambda c: rec(c).make(c["fields"], c.get("repeat")), "change": lambda c: rec(c).change(c["id"], c["fields"], c.get("repeat")),
      "each": lambda c: [r["id"] for r in rec(c).each(**q(c))], "float": lambda c: rec(c).make({"price_minor": 1.5}), "big": lambda c: rec(c).make({"lines": [{"n": 2**53}]}), "put": lambda c: kit.outbox(c["file"]).put(c["method"], c["path"], c["fields"]), "send": lambda c: kit.outbox(c["file"]).send(),
      "box": lambda c: {"waiting": kit.outbox(c["file"]).waiting, "refused": kit.outbox(c["file"]).refused}, "trusted": lambda c: L.trusted(c["secret"], c["header"], c["body"], c["now"]), "notice": lambda c: L.notice(c["secret"], c["header"], c["body"], c["now"]), "show": lambda c: repr(kit) + str(kit),
      "sign": lambda c: L.sign(c["secret"], c["body"], c["now"]), "raw": lambda c: kit.request(c["method"], c["path"], c.get("query"), c.get("fields")), "proxied": lambda c: len(getattr(kit.with_(proxy=c["proxy"]), c["api"]).sales.list()["records"]), "watched": watched, "own": own, "aio": lambda c: asyncio.run(aio(c)),
      "many": lambda c: len(list(ThreadPoolExecutor(c["n"]).map(lambda _: rec(c).list(**q(c)), range(c["n"]))))}
for line in sys.stdin:
    c = json.loads(line)
    try: out = {"ok": DO[c["op"]](c)}
    except L.LynkOmniError as e: out = {"error": {"status": e.status, "code": e.code, "message": e.reason, "fix": e.fix, "fields": e.fields, "request_id": e.request_id, "text": str(e) + repr(e) + traceback.format_exc()}}
    print(json.dumps(out), flush=True)
