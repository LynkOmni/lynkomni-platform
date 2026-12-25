"""LynkCheck's codes through the API (build table 117.16 row 11): seal a document that stays with its owner, check any code, withdraw one."""
import hashlib, os, sys, unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from tests.test_api_routes import Base, T

SHA = lambda x: hashlib.sha256(x.encode()).hexdigest()


class Codes(Base):
    def setUp(self):
        super().setUp(); self.p.business.db.execute("insert or ignore into biz(lynkoid,country,currency) values('m1','RW','RWF')"); self.p.business.take_username("m1", "cornershop", now=T); self.d.allow("m2", self.app, self.scopes, "m2", now=T)
    def seal(self, text, m="m1"): return self.ok("check:codes.write", "POST", body={"sha256": SHA(text)}, **({"m": m} if m != "m1" else {}))
    def look(self, code, m="m2"): return self.ok("check:codes.read", tail=f"?code={code}", m=m)["records"]
    def test_a_code_is_given_once_and_anyone_can_check_it(self):
        x = self.seal("Work certificate"); self.assertRegex(x["code"], r"^[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$"); self.assertNotIn("code", self.ok("check:codes.read", tail=f"/{x['id']}"))
        [r] = self.look(x["code"]); self.assertEqual((r["sha256"], r["issuer"], r["state"], "m1" in str(r)), (SHA("Work certificate"), "@cornershop", "valid", False)); self.assertEqual(self.look(x["code"].lower()), [r]); self.assertNotEqual(r["sha256"], SHA("Work certificate, changed"))
        self.assertEqual(self.ok("check:codes.read", m="m2")["records"], [], "another business's list stays its own"); self.assertEqual(self.p.files.verify(x["code"])["issuer"], "@cornershop", "the same code answers on LynkOmni's own check page")
        kept = " ".join(str(r) for t in ("check_code", "events") for r in self.p.c.store.db.execute(f"select * from {t}")); self.assertNotIn(x["code"], kept)
    def test_a_made_up_code_is_nobodys_and_a_wrong_one_is_said(self):
        self.assertEqual(self.look("AAAA-AAAA-AAAA"), []); s, b = self.ask("check:codes.read", tail="?code=123"); self.assertEqual((s, "looks like" in b["error"]["message"]), (422, True))
        s, b = self.ask("check:codes.write", "POST", body={"sha256": "xyz"}); self.assertEqual((s, "64 characters" in b["error"]["message"]), (422, True))
    def test_a_withdrawn_code_says_so_and_never_comes_back(self):
        x = self.seal("Old price list"); self.assertEqual(self.ask("check:codes.write", "PATCH", f"/{x['id']}", {"state": "withdrawn"}, m="m2")[0], 404); y = self.ok("check:codes.write", "PATCH", f"/{x['id']}", {"state": "withdrawn"}); self.assertEqual((y["state"], y["code"]), ("withdrawn", None))
        self.assertEqual(self.look(x["code"])[0]["state"], "withdrawn"); self.assertEqual(self.p.files.verify(x["code"]), {"ok": False, "reason": "withdrawn", "issuer": "@cornershop"}); self.assertEqual(self.ask("check:codes.write", "PATCH", f"/{x['id']}", {"state": "valid"})[0], 422)
    def test_no_handle_no_code_and_the_month_holds_so_many(self):
        s, b = self.ask("check:codes.write", "POST", body={"sha256": SHA("x")}, m="m2"); self.assertEqual((s, "handle" in b["error"]["message"]), (422, True))
        for i in range(100): self.p.sealed_codes.seal("m1", SHA(str(i)), now=T)                          # Free holds 100 codes a month
        with self.assertRaisesRegex(ValueError, "plan_codes"): self.p.sealed_codes.seal("m1", SHA("one more"), now=T)
        self.p.sealed_codes.seal("m1", SHA("next month"), now=T + 40 * 86400); self.p.billing.set_plan("m1", "lynkcheck", "plus"); self.p.sealed_codes.seal("m1", SHA("one more"), now=T)


if __name__ == "__main__": unittest.main()
