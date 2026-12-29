"""LynkCheck for developers (build section 11; leader gap "developer"): checks, yes or no questions, helpers and the button, through the API's front door."""
import json, os, subprocess, time, unittest
from unittest import mock

from core import checkcodes as C, helper_proof as H
from tests.test_api_routes import Base

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class CheckApi(Base):
    biz = "01900000-0000-7000-8000-000000000001"
    def setUp(self):
        os.environ["LYNK_MODE"] = "sandbox"; self.addCleanup(lambda: os.environ.pop("LYNK_MODE", None)); super().setUp(); self.p.business.db.execute("insert or ignore into biz(lynkoid,country,currency) values(?,'RW','RWF')", (self.biz,)); self.p.business.take_username(self.biz, "cornershop"); self.p.billing.set_plan(self.biz, "lynkcheck", "pro"); k = self.p.check_cases; k.add_partner("first", "RW", {"identity": 120}); k.set_flow(self.biz, "owner", {"name": "New staff", "steps": ["identity"], "keep_months": 12, "payer": "business"})
        self.p.account.db.execute("insert into acct_people(person,username,status) values('ana-id','ana.k','active')")
    def test_one_question_with_a_button(self):
        x = self.ok("check:checks.write", "POST", body={"question": "work", "country": "RW"}); self.assertEqual((x["result"], x["url"]), ("waiting", f"https://account.lynkomni.com/checks#{x['code']}"))
        look = lambda: self.ok("check:checks.read", tail=f"/{x['id']}")["result"]; self.assertEqual(look(), "waiting")
        with mock.patch.object(self.p.check_yes, "_can", lambda *a: True): self.p.check_yes.say_yes("ana-id", x["code"])
        self.assertEqual(look(), "passed"); self.assertNotIn("ana", json.dumps(self.ok("check:checks.read")))
    def test_a_whole_check_starts_with_the_persons_yes(self):
        b = {"flow": "New staff", "person": "@Ana.K", "purpose": "New job", "country": "RW"}; x = self.ok("check:checks.write", "POST", body=b); self.assertRegex(x["id"], "^LOVER-"); self.assertEqual(self.ok("check:checks.read", tail=f"/{x['id']}")["result"], "waiting")
        k = self.p.check_cases; k.agree("ana-id", x["id"]); k.partner_answer(k.cases[x["id"]]["steps"]["identity"]["request"], "passed"); self.assertEqual(self.ok("check:checks.read", tail=f"/{x['id']}")["result"], "passed")
        for bad, n in (({**b, "person": "nobody.here"}, 404), ({**b, "flow": "Other"}, 404), ({**b, "purpose": " "}, 422), ({"country": "RW"}, 422), ({**b, "question": "adult"}, 422)): self.assertEqual(self.ask("check:checks.write", "POST", body=bad)[0], n, bad)
        self.assertEqual(self.ask("check:checks.read", m="m2")[0], 403, "another business did not allow it")
    def test_a_helper_is_asked_for_its_proof(self):
        key = C.new_key(); p = self.p.helper_proofs.make(self.biz, "owner", "Orders", ["order"], 30, 5, C.public(key), {"minor": 500, "currency": "RWF"}); now = int(time.time())
        shown = H.use(key, p["proof"], "a" * 16, "shop.b", "order", now, 400, "RWF"); b = {"shown": shown, "nonce": "a" * 16, "to": "shop.b", "act": "order", "minor": 400, "currency": "RWF"}
        r = self.ok("check:helpers.ask", "POST", body=b); self.assertEqual((r["result"], r["why"], r["most_minor"]), ("passed", "acts_for", 500)); self.assertEqual(self.ok("check:helpers.ask", "POST", body={**b, "nonce": "b" * 16})["why"], "not_the_holder"); self.assertEqual(self.ask("check:helpers.ask", "POST", body={**b, "act": "sign"})[0], 422)
    def test_the_button_and_its_words(self):
        self.assertEqual(subprocess.run(["node", os.path.join(ROOT, "sdk", "check-button", "build.mjs"), "--check"], capture_output=True).returncode, 0); w = json.load(open(os.path.join(ROOT, "web", "site", "developers", "check-button", "words.json"), encoding="utf-8")); self.assertTrue(all("LynkOmni" in x["text"] for x in w.values())); self.assertEqual(w["ar"]["dir"], "rtl")
