"""LynkDoc: pages made from the registers, answers that are only ever lines of the pages, an open door for AI tools, and nothing that disappears
without its notice."""
import json, os, re, subprocess, sys, unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, ROOT)
from core import agent_door as G, developers as D, devdocs as X
from services.platform import Platform
from tools import devdocs_register as R

read = lambda *p: json.load(open(os.path.join(ROOT, *p), encoding="utf-8"))
T = 1_800_000_000
def msg(m, **p): return {"jsonrpc": "2.0", "id": 1, "method": m, "params": {**p, "_meta": {G.META + "protocolVersion": G.NEW, G.META + "clientCapabilities": {}}}}


class Pages(unittest.TestCase):
    def test_partners_by_country_come_only_from_what_is_live(self):
        x = lambda n, k, st, c, **m: {"name": n, "kind": k, "status": st, "countries": c, **m}
        self.assertEqual(R.partners([x("Sample Bank", "bank_rail", "live", ["KE", "RW"]), x("Sample Pay", "card_issuer", "live", ["RW"], brand_licence=True), x("Other", "bank_rail", "contract_signed", ["RW"])]), [["KE", "bank rail"], ["RW", "Sample Pay, bank rail"]], "a partner's name needs its brand licence")
        self.assertEqual(R.partners(), [], "nothing is connected yet: when this changes, run tools/devdocs_register.py and mend this line")
    def test_the_register_is_current(self): self.assertEqual(subprocess.run([sys.executable, "tools/devdocs_register.py", "--check"], cwd=ROOT, capture_output=True, text=True).returncode, 0)
    def test_every_api_error_and_notice_is_on_a_page(self):
        P = X.pages(); self.assertEqual({k[4:] for k in P if k.startswith("api/")}, {a["id"] for a in read("catalog", "apis.v1.json")["apis"] if a["scopes"]})
        for c in D.REG["errors"]: self.assertIn(f"| {c} | {D.REG['errors'][c][0]} |", P["errors"]["text"])
        for e in D.REG["events"]: self.assertIn(f"| {e['type']} | {e['api']}:{e['scope']} |", P["events"]["text"])
    def test_links_lead_to_pages(self):
        for id_, p in X.pages().items():
            for a in re.findall(r'https://lynkomni\.com(/[^\s"]+)', p["text"]): self.assertTrue(os.path.exists(os.path.join(ROOT, "web", "site", a[1:])), f"{id_}: {a}")
    def test_nothing_goes_without_its_notice(self):
        old = {"error:a": "2026-01-01", "error:b": "2026-01-01"}; self.assertEqual(R.merge(old, ["error:a", "error:c"], {}, "2026-12-24")[1], ["error:b is gone: apps depend on it. List it under ended with a day at least 12 months ahead first."])
        self.assertEqual(R.merge(old, ["error:a", "error:c"], {"error:b": "2026-12-01"}, "2026-12-24"), ({"error:a": "2026-01-01", "error:b": "2026-01-01", "error:c": "2026-12-24"}, []))
        self.assertEqual((R.ended_problems({"x": "2027-12-23"}, {"x": "2026-12-24"}), R.ended_problems({"x": "2027-12-24"}, {"x": "2026-12-24"})), (["x ends sooner than 12 months after it was announced"], []))
    def test_small_words_for_every_language(self): self.assertEqual(set(read("catalog", "devdocs.v1.json")["small_words"]), set(read("design", "fonts", "scripts.v1.json")["languages"]))


class Answers(unittest.TestCase):
    def setUp(self): self.p = Platform(); self.d = self.p.docs
    def test_the_shared_questions(self):
        for q, page in read("contract", "vectors", "devdocs-asks.v1.json")["asks"]:
            a = X.answer(q); self.assertEqual(bool(a), page is not None, (q, a))
            if page: self.assertIn(page, [x["page"] for x in a], q); self.assertTrue(all(x["line"] in X.pages()[x["page"]]["text"] or " · " in x["line"] for x in a))
    def test_the_open_door(self):
        self.assertEqual([t["name"] for t in self.d.door(msg("tools/list"), now=T)[1]["result"]["tools"]], ["docs_find", "docs_read"])
        r = self.d.door(msg("tools/call", name="docs_find", arguments={"words": "signature"}), now=T)[1]["result"]["structuredContent"]["pages"]; self.assertIn("notices", [x["page"] for x in r])
        self.assertIn("whole number", self.d.door(msg("tools/call", name="docs_read", arguments={"page": "numbers"}), now=T)[1]["result"]["structuredContent"]["text"])
        self.assertIn("# LynkPOS", self.d.door(msg("tools/call", name="docs_read", arguments={"page": "api/pos"}), now=T)[1]["result"]["structuredContent"]["text"]); self.assertTrue(self.d.door(msg("tools/call", name="docs_find", arguments={"words": "How do I check a signature?"}), now=T)[1]["result"]["structuredContent"]["pages"])
        for bad in ("../../CLAUDE", "nothing", "api/../../x"): self.assertTrue(self.d.door(msg("tools/call", name="docs_read", arguments={"page": bad}), now=T)[1]["result"]["isError"])
    def test_one_address_never_slows_the_others(self): self.assertEqual([self.d.door(msg("tools/list"), address="a", now=T + 9)[0] for _ in range(27)].count(429), 2); self.assertEqual(self.d.door(msg("tools/list"), address="b", now=T + 9)[0], 200)
    def test_lynkassist_answers_or_hands_over(self):
        got = lambda q, i: self.p.flow.on_event("ana", {"id": i, "type": "ask", "payload": {"question": q, "automation": "docs-assistant"}}, now=T)
        import inspect; self.assertIn("docs-assistant", self.p.flow.handlers if hasattr(self.p.flow, "handlers") else inspect.getsource(sys.modules["services.docs"]))
        self.assertIsNone(self.d.ask("refund webhook for whales", "w")); self.assertTrue(self.d.ask("How do I check a signature?", "w"))
    def test_only_totals_and_never_private_words(self):
        for i in range(5): self.d.ask("refund whales", f"p{i}", T)
        self.d.ask("mail me at a@b.com about whales", "x", T); self.d.ask("card 4111111111111111 whales", "x", T); [self.d.ask("rare whale songs", f"q{i}", T) for i in range(4)]; [self.d.vote("keys", f"v{i}", i > 1) for i in range(6)]
        with self.assertRaises(PermissionError): self.d.report(False, T)
        self.assertEqual(self.d.report(True, T), {"lost": [{"words": "refund whales", "people": 5}], "pages": [{"page": "keys", "yes": 4, "no": 2}]}); self.assertEqual(self.d.report(True, T + 91 * 86400)["lost"], [])
    def test_why_a_page_did_not_help_is_a_total_from_five_people(self):
        for i in range(5): self.d.because("keys", f"p{i}", "hard")
        self.d.because("keys", "p9", "code"); self.d.because("keys", "p9", "wrong"); self.assertEqual(self.d.why(True), [{"page": "keys", "reason": "hard", "people": 5}])
        with self.assertRaises(ValueError): self.d.because("keys", "p1", "my own words")
        with self.assertRaises(PermissionError): self.d.why(False)

    def test_every_way_to_narrow_a_list_is_one_the_real_api_keeps_to(self):
        """A page promises ?state= only where the cloud's own answer reads it: the words after the question mark stand in the route's own code."""
        import json, os, re
        root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); read = lambda *p: open(os.path.join(root, *p), encoding="utf-8").read(); code = read("services", "api_routes.py") + read("services", "api_more.py")
        for scope, words in json.loads(read("catalog", "devdocs.v1.json"))["narrow"].items():
            at = code.index(f'("{scope}"'); part = code[at:at + 500]; fn = re.match(r'\("[^"]+", (\w+)\)', part); part = part.split("); reads(")[0].split("); writes(")[0] if not fn or fn[1] == "lambda" else code[code.index(f"def {fn[1]}(m, "):][:900]
            for w in words: self.assertIn(f'q.get("{w}")', part, f"{scope} {w}")

if __name__ == "__main__": unittest.main()
