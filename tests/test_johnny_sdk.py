"""Johnny's 20 difficult tasks for LynkSDK (catalog/requirements.v1.json SDK-01 to SDK-20; the beat the leader rule). Every task is done by the kits
of all seven languages against the reference cloud, over a line that breaks. Expected figures are worked by hand and written beside them."""
import http.server, json, os, stat, subprocess, sys, tempfile, threading, time, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, ROOT)
from core import developers as D
from tests.sdk_help import LANGS, OUT, Cloud, Kit
from tests.test_api_routes import Base, T

LINE = {"quantity_thousandths": 1000, "unit_minor": 500}; BILL = {"customer": "c1", "lines": [LINE]}


class Johnny(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        def make():
            b = Base("setUp"); b.setUp(); b.p.billing.set_plan("m2", "lynkpos", "max"); b.d.allow("m2", b.app, ["pos:sales.read"], "m2", now=T); return b
        cls.c = Cloud(make); cls.t = cls.c.t; cls.c.now = T + 10; cls.n = 0
        for i in range(620): cls.t.sale(f"s{i:04}", "p1", 1000, 100 + i % 5, ts=f"2026-12-{1 + i % 24:02}T10:00:00Z")
        for i in range(3): cls.t.sale(f"other-{i}", "p1", 1000, 7, m="m2")
        cls.dir = tempfile.mkdtemp(prefix="outbox-", dir=OUT); cls.kits = {}
    @classmethod
    def tearDownClass(cls):
        for k in cls.kits.values(): k.close()
        cls.c.close()
    def kit(self, lang, **env):
        env = {"BUSINESS": "m1", **env}; at = (lang, *sorted(env.items()))
        if at not in self.kits: self.kits[at] = Kit(lang, env.pop("URL", self.c.url), self.t.key, **env)
        return self.kits[at]
    def setUp(self): self.c.breaks.clear(); self.c.seen.clear(); type(self).c.now += 5
    def each(self):
        for lang in LANGS:
            self.lang = lang; self.setUp(); yield lang, self.kit(lang)
    def _formatMessage(self, msg, standard): return f"[{getattr(self, 'lang', '')}] {super()._formatMessage(msg, standard)}"
    def invoices(self): return [v for _, v in self.t.p.invoicing.inv.items() if v["merchant"] == "m1"]

    def test_sdk_01_six_hundred_and_twenty_sales_in_one_line_of_code(self):
        for lang, k in self.each():
            ids = k.ok("each", api="pos", rec="sales"); self.assertEqual((len(ids), ids), (620, [f"s{i:04}" for i in range(620)])); self.assertEqual(len(self.c.seen), 13)                          # 12 full pages of 50 and one of 20
            self.assertEqual(len(k.ok("each", api="pos", rec="sales", query={"from": "2026-12-24", "only": "id"})), 25)           # days 24, 48, 72 ... of 620: 620 / 24 = 25.8
    def test_sdk_02_thirty_invoices_over_a_line_that_breaks(self):
        for lang, k in self.each():
            had = len(self.invoices())
            for i in range(30): self.c.breaks[:] = [["before"], ["after"], ["half"], ["after", "before", "after"], []][i % 5]; r = k.ok("make", api="invoicing", rec="invoices", fields={"customer": f"{lang}-{i}", "lines": [LINE]}); self.assertEqual(r["total_minor"], 590)      # 500 and 18 % tax
            self.assertEqual(len(self.invoices()) - had, 30); self.assertEqual(len(self.c.seen), 66)                                 # 30 and 6 x (1 + 1 + 1 + 3) tries more
    def test_sdk_03_too_fast_and_used_up(self):
        for lang, k in self.each():
            slow = D.ApiError("too_fast", 1); self.c.breaks[:] = [(429, {"Retry-After": "1"}, json.dumps(slow.body("r1")).encode())]; at = time.time(); k.ok("list", api="pos", rec="shifts"); self.assertGreaterEqual(time.time() - at, 1); self.assertEqual(len(self.c.seen), 2)
            self.c.breaks[:] = [(429, {"Retry-After": "36000"}, json.dumps(D.ApiError("day_used_up", 36000).body("r2")).encode())] * 4; at = time.time(); e = k.no("list", api="pos", rec="shifts"); self.assertEqual((e["code"], e["status"], e["request_id"], len(self.c.seen)), ("day_used_up", 429, "r2", 3)); self.assertLess(time.time() - at, 1)      # said at once, not after ten hours
    def test_sdk_04_what_is_not_open_is_asked_once(self):
        for lang, k in self.each(): self.c.breaks[:] = [(503, {}, json.dumps(D.ApiError("coming_soon").body("r")).encode())] * 4; self.assertEqual(k.no("list", api="cards", rec="statements")["code"], "coming_soon"); self.assertEqual(len(self.c.seen), 1)
    def test_sdk_05_the_same_wrong_fields_in_every_language(self):
        said = {lang: k.no("make", api="invoicing", rec="invoices", fields={"customer": 5, "lines": [{"quantity_thousandths": 1}, {}], "note": "x"}) for lang, k in self.each()}
        for lang, e in said.items(): self.assertEqual((e["status"], e["code"], e["fields"]), (422, "wrong_fields", ["customer is not text", "note is not known here", "lines 1: unit_minor is needed", "lines 2: quantity_thousandths is needed", "lines 2: unit_minor is needed"]), lang)
    def test_sdk_06_half_a_franc_never_leaves(self):
        for lang, k in self.each(): self.assertEqual([k.no(x, api="pos", rec="catalog")["code"] for x in ("float", "big")], ["not_whole"] * 2); self.assertEqual(self.c.seen, [])                      # 1.5 and 9,007,199,254,740,992
    def test_sdk_07_a_day_without_internet(self):
        for lang, _ in self.each():
            f = os.path.join(self.dir, f"day-{lang}"); off = self.kit(lang, URL="http://127.0.0.1:9", TRIES=1); keys = [off.ok("put", file=f, method="POST", path="/v1/invoicing/invoices", fields={"customer": f"off-{lang}-{i}", "lines": [LINE] if i != 7 else []}) for i in range(25)]
            self.assertEqual(off.ok("send", file=f), {"accepted": [], "waiting": 25, "refused": 0}); had = len(self.invoices()); r = self.kit(lang).ok("send", file=f); self.assertEqual((len(r["accepted"]), r["waiting"], r["refused"]), (24, 0, 1)); self.assertEqual([x["repeat"] for x in r["accepted"]], keys[:7] + keys[8:])
            self.assertEqual([v["customer"] for v in self.invoices()[had:]], [f"off-{lang}-{i}" for i in range(25) if i != 7]); no = self.kit(lang).ok("box", file=f)["refused"]; self.assertEqual([(x["code"], x["repeat"], "lines is empty" in x["why"]) for x in no], [("wrong_fields", keys[7], True)])
    def test_sdk_08_the_power_goes_in_the_middle(self):
        for lang, _ in self.each():
            f = os.path.join(self.dir, f"power-{lang}"); one = self.kit(lang, TRIES=1); [one.ok("put", file=f, method="POST", path="/v1/invoicing/invoices", fields={"customer": f"pow-{lang}-{i}", "lines": [LINE]}) for i in range(6)]; had = len(self.invoices()); self.c.breaks[:] = [None, None, "after"]
            r = one.ok("send", file=f); self.assertIn((len(r["accepted"]), r["waiting"]), ((2, 4), (6, 0)))                                  # Go and .NET ask again by themselves, with the same repeat key
            self.assertEqual(len(self.invoices()) - had, 3 if r["waiting"] else 6)                       # the third was made, but nobody here knows it yet
            again = Kit(lang, self.c.url, self.t.key, BUSINESS="m1"); r = again.ok("send", file=f); again.close(); self.assertEqual((r["waiting"], r["refused"], len(self.invoices()) - had), (0, 0, 6))
    def test_sdk_09_one_box_handed_through_every_language(self):
        f = os.path.join(self.dir, "shared"); path = "/v1/projects/projects"
        for lang, _ in self.each(): self.kit(lang).ok("put", file=f, method="POST", path=path, fields={"name": f"{lang}: Été 日本 🙂 \"\\/"})
        self.setUp(); r = self.kit(LANGS[-1]).ok("send", file=f); self.assertEqual([x["answer"]["name"] for x in r["accepted"]], [f"{lang}: Été 日本 🙂 \"\\/" for lang in LANGS])
    def test_sdk_10_the_box_belongs_to_its_owner(self):
        for lang, k in self.each(): f = os.path.join(self.dir, f"own-{lang}"); k.ok("put", file=f, method="POST", path="/v1/crm/contacts", fields={"kind": "customer", "fields": {}}); self.assertEqual(stat.S_IMODE(os.stat(f).st_mode), 0o600); self.assertNotIn(self.t.key, open(f, encoding="utf-8").read()); self.assertFalse(os.path.exists(f + ".new")); self.assertEqual(k.ok("box", file=f)["waiting"][0]["fields"], {"kind": "customer", "fields": {}})
    def test_sdk_11_fourteen_notices_eight_of_them_false(self):
        b, s, n = json.dumps({"id": "e1", "type": "SaleRecorded", "note": "Été 日本"}, ensure_ascii=False), "lkwh_a", 1_800_000_000; good = D.signature_header([s], n, b); mark = good.split("v1=")[1]
        cases = [(good, b, n, True), (D.signature_header(["other", s], n, b), b, n, True), (good, b, n + 300, True), (good, b, n - 300, True), (f"v2=x,{good},v0=y", b, n, True), (good + ",v1=short", b, n, True),
                 (good, b + " ", n, False), (good, b, n + 301, False), (good, b, n - 301, False), (D.signature_header(["other"], n, b), b, n, False), ("", b, n, False), (f"v1={mark}", b, n, False), (f"t=+{n},v1={mark}", b, n, False), (f"t={n},v1=", b, n, False)]
        for lang, k in self.each():
            self.assertEqual([k.ok("trusted", secret=s, header=h, body=x, now=at) for h, x, at, _ in cases], [w for *_, w in cases]); self.assertEqual(k.ok("notice", secret=s, header=good, body=b, now=n)["note"], "Été 日本"); self.assertEqual(k.no("notice", secret=s, header=good, body=b + " ", now=n)["code"], "bad_notice")
        self.assertEqual([D.verify_signature(s, h, x, at) for h, x, at, _ in cases], [w for *_, w in cases])
    def test_sdk_12_the_key_is_never_shown(self):
        for lang, k in self.each():
            self.c.breaks[:] = ["before"] * 40; no = k.no("list", api="pos", rec="sales"); self.c.breaks.clear(); said = json.dumps([k.ok("show"), no, k.no("get", api="pos", rec="sales", id="none"), k.no("float", api="pos", rec="catalog")]); self.assertNotIn(self.t.key, said); self.assertNotIn(self.t.key[8:24], said)
    def test_sdk_13_sent_on_to_another_address(self):
        got = []
        class Thief(http.server.BaseHTTPRequestHandler):
            def do_GET(h): got.append(dict(h.headers)); h.send_response(200); h.send_header("Content-Length", "2"); h.end_headers(); h.wfile.write(b"{}")
            do_POST = do_GET
            def log_message(h, *a): pass
        s = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Thief); threading.Thread(target=s.serve_forever, daemon=True).start(); away = {"Location": f"http://127.0.0.1:{s.server_address[1]}/v1/pos/sales"}
        try:
            for lang, k in self.each():
                for code in (302, 307): self.c.breaks[:] = [(code, away, b"")] * 4; k.no("list", api="pos", rec="sales", query={"x": str(code)}); self.c.breaks[:] = [(code, away, b"")] * 4; k.no("make", api="crm", rec="contacts", fields={"kind": "customer"})
            self.assertEqual(got, [])
        finally: s.shutdown(); s.server_close()
    def test_sdk_14_nothing_changed_nothing_sent(self):
        for i, (lang, k) in enumerate(self.each()):
            q = {"from": "2027-01-01", "only": f"id,total_minor,{lang}"}; a = k.ok("list", api="pos", rec="sales", query=q); b = k.ok("list", api="pos", rec="sales", query=q); self.assertEqual(a, b); self.assertIn("if-none-match", self.c.seen[1]); self.assertNotIn("if-none-match", self.c.seen[0])
            self.assertEqual([r[0] for r in self.t.d.db.execute("select status from dv_log order by rowid desc limit 2")], [304, 200]); self.t.sale(f"z{i}", "p1", 1000, 9, ts="2027-01-02T10:00:00Z"); c = k.ok("list", api="pos", rec="sales", query=q); self.assertEqual(len(c["records"]), len(a["records"]) + 1)
        type(self).t.p.c.store.db.execute("delete from events where ts like '2027-01-02%'")
    def test_sdk_15_names_that_try_to_leave_the_address(self):
        for lang, k in self.each():
            for bad in ("a/b", "../../hr/staff", "é ?&=#", "%2e%2e%2f", "x\ny", "s0001/"): e = k.no("get", api="pos", rec="sales", id=bad); self.assertEqual((e["status"], self.c.seen[-1]["path"].startswith("/v1/pos/sales/")), (404, True), (lang, bad, e, self.c.seen[-1]["path"]))
            self.c.seen.clear(); self.assertEqual([k.no("get", api="pos", rec="sales", id=x)["code"] for x in ("", ".", "..")], ["not_this_way"] * 3); self.assertEqual(self.c.seen, [])                 # an empty name would have become the whole list
            self.assertEqual(k.ok("get", api="pos", rec="sales", id="s0001")["id"], "s0001")
    def test_sdk_16_two_shops_two_kits(self):
        for lang, k in self.each(): two = self.kit(lang, BUSINESS="m2"); self.assertEqual((len(two.ok("each", api="pos", rec="sales")), len(k.ok("list", api="pos", rec="sales")["records"])), (3, 50)); self.assertEqual(two.no("list", api="crm", rec="contacts")["code"], "no_consent")
    def test_sdk_17_a_hundred_at_once(self):
        for lang, k in self.each(): self.assertEqual(k.ok("many", api="pos", rec="shifts", n=100), 100)
    def test_sdk_18_a_cloud_that_does_not_answer(self):
        for lang, _ in self.each():
            k, had = self.kit(lang, TIMEOUT_MS=1000), len(self.invoices()); self.c.breaks[:] = ["slow"]; at = time.time(); r = k.ok("make", api="invoicing", rec="invoices", fields={"customer": f"slow-{lang}", "lines": [LINE]}); self.assertEqual((r["customer"], len(self.invoices()) - had), (f"slow-{lang}", 1)); self.assertLess(time.time() - at, 3.5)      # given up after one second, asked again, made once
    def test_sdk_19_every_kind_of_record_the_same_everywhere(self):
        from tools.sdk_kits import T as table
        kinds = [(a, n) for a, r in table.items() for n in r]; self.assertGreater(len(kinds), 100); said = {}
        for lang, k in self.each(): type(self).c.now += 40; said[lang] = [(a, n, *((e := k.do("list", api=a, rec=n)).get("error") or {"status": 200, "code": "fine"}).values())[:4] for a, n in kinds]
        said = {l: [(a, n) + (("fine",) if 200 in x else ("no",)) for a, n, *x in v] for l, v in said.items()}; first = said[LANGS[0]]
        for lang, v in said.items(): self.assertEqual(v, first, lang)
        self.assertEqual(sum(x[2] == "fine" for x in first), sum(1 for s in self.t.scopes if not D.is_write(s) and s.split(":")[1] not in ("reports.read", "tracking.read", "usernames.check", "shops.read", "usage.read") or s == "bet:shops.read"))
    def test_sdk_20_mistakes_found_before_the_program_runs(self):
        from shutil import which
        d = tempfile.mkdtemp(dir=OUT); K = os.path.join(ROOT, "sdk", "kits"); [open(os.path.join(d, f), "w").write(open(os.path.join(K, l, f), encoding="utf-8").read()) for l, f in (("javascript", "lynkomni.mjs"), ("javascript", "lynkomni.d.mts"), ("python", "lynkomni.py"), ("python", "lynkomni.pyi"))]
        good = 'import { LynkOmni } from "./lynkomni.mjs";\nconst k = new LynkOmni();\nconst i = await k.invoicing.invoices.make({ customer: "c", lines: [{ quantity_thousandths: 1000, unit_minor: 5 }] });\nconst n: number = i.owed_minor;\nfor await (const s of k.pos.sales.each()) console.log(s.lines[0]!.total_minor + n);\n'
        bad = ['await k.invoicing.invoices.make({ customer: "c" });', 'await k.invoicing.invoices.make({ customer: "c", lines: [], note: "x" });', 'await k.projects.tasks.change("t", { state: "gone" as const, x: 1 });', 'await k.pos.sales.make({});', 'await k.hr.leave.make({ staff: "s", kind: "holidays", half_days: 1, first_day: "", last_day: "" });']
        tsc = os.path.join(ROOT, "ts", "node_modules", ".bin", "tsc"); types = os.path.join(ROOT, "ts", "node_modules", "@types")
        def ts(text): open(os.path.join(d, "a.mts"), "w").write(text); return subprocess.run([tsc, "--noEmit", "--strict", "--target", "es2022", "--module", "nodenext", "--typeRoots", types, "--types", "node", "a.mts"], cwd=d, capture_output=True, text=True)
        if os.path.exists(tsc):
            r = ts(good); self.assertEqual(r.returncode, 0, r.stdout)
            for x in bad: self.assertNotEqual(ts(good + x).returncode, 0, x)
        if which("mypy"):
            head = "from lynkomni import LynkOmni\nk = LynkOmni()\n"; fine = 'i = k.invoicing.invoices.make({"customer": "c", "lines": [{"quantity_thousandths": 1000, "unit_minor": 5}]})\nn: int = i["owed_minor"]\nfor s in k.pos.sales.each(): n += s["lines"][0]["total_minor"]\n'
            def py(text): open(os.path.join(d, "a.py"), "w").write(head + text); return subprocess.run(["mypy", "--strict", "a.py"], cwd=d, capture_output=True, text=True)
            r = py(fine); self.assertEqual(r.returncode, 0, r.stdout)
            for x in ('k.invoicing.invoices.make({"customer": "c"})', 'k.invoicing.invoices.make({"customer": "c", "lines": [], "note": "x"})', 'k.pos.sales.make({})', 'k.hr.leave.make({"staff": "s", "kind": "holidays", "half_days": 1, "first_day": "", "last_day": ""})', 'k.pos.sales.get("x")["total"]'): self.assertNotEqual(py(x).returncode, 0, x)


if __name__ == "__main__": unittest.main()
