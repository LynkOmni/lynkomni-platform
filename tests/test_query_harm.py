"""Harmful links as a draft for a person (QRY-16), pages that only scripts fill (QRY-22), and the automations that read rankings and links."""
import types
import unittest

from services import query as Q
from services.query_partners import SandboxPageDrawer
from tests.test_query_tasks import A, DAY, Service, html

F = f"https://{A}/"


class Harm(unittest.TestCase):
    def attack(self):
        """300 good links are how things were. A week later 60 websites with 10 pages each link with the same words from pages about pills,
        and 20 good ones about bread link too. One website links from a bread page and from a pills page of its own."""
        s = Service().start(); s.go(("follow", {"words": ["rye bread"]}), ("name", {"name": "Johnny's Bakery", "mine": True}))
        old = [[f"https://old{i}.example/a", F] for i in range(300)]; s.go(("links", {"of": "", "day": "2026-12-25", "rows": old})); s.t += 7 * DAY
        bad = [f"https://bad{i:02d}.example/{k}" for i in range(60) for k in range(10)]; good = [f"https://good{i:02d}.example/bread" for i in range(20)]
        for a in bad: s.pages[a] = html("Cheap pills", f"<p>{a} buy pills now</p><a href='{F}'>best cheap pills</a>")
        for a in good: s.pages[a] = html("Rye bread in Kigali", f"<p>We like this rye bread very much</p><a href='{F}'>Johnny's Bakery</a>")
        s.go(("links", {"of": "", "day": "2027-01-01", "rows": old + [[a, F] for a in bad + good]})); return s

    def work(self, s):
        told = s.q.harm.day("m", s.t); s.run(80); return told, s.q.harm.day("m", s.t)

    def test_a_draft_with_reasons_and_no_good_website(self):
        s = self.attack(); a, b = self.work(s); self.assertEqual((a, [x["website"] for x in b]), ([], [A])); h = s.go()["world"]["harm"]
        self.assertEqual((h["bad"], h["all"], h["since"], h["until"]), (600, 620, "2027-01-01", "2027-01-01")); self.assertEqual({x["site"] for x in h["sites"]}, {f"bad{i:02d}.example" for i in range(60)}); self.assertTrue(all(x["signs"] == ["same_words", "no_topic"] for x in h["sites"])); self.assertEqual((h["read"], h["of"]), (80, 80))
        self.assertEqual(s.q.harm.day("m", s.t + DAY), [], "told once"); self.assertLessEqual(s.db.execute("select count(*) from qy_wait").fetchone()[0], 0)

    def test_a_person_decides_and_a_client_never_sees_it(self):
        s = self.attack(); self.work(s); h = s.go()["world"]["harm"]; me = types.SimpleNamespace(owner="m", name="Keza", role="staff", device="k", team=[], client=None)
        r = s.q.door.call(me, {"visit": "v" * 20, "site": A, "changes": [{"seq": 1, "at": s.t, "kind": "harm", "data": {"site": A, "since": h["since"], "answer": "saved"}}], "asks": [], "have": None}, s.t); self.assertEqual(r["changes"][0]["why"], "not_allowed")
        s.go(("harm", {"since": h["since"], "answer": "saved"}), who="Ana", role="manager", device="ana"); self.assertIsNone(s.go()["world"]["harm"]); self.assertEqual(s.q.harm.day("m", s.t), [], "what a person decided is not asked again")
        s.q.forget("m"); self.assertEqual([s.db.execute(f"select count(*) from {t}").fetchone()[0] for t in s.q.harm.TABLES], [0, 0, 0])

    def test_quiet_when_nothing_is_wrong(self):
        s = Service().start(); s.go(("links", {"of": "", "day": "2026-12-25", "rows": [[f"https://n{i}.example/", F] for i in range(900)]})); self.assertEqual(s.q.harm.day("m", s.t), []); self.assertEqual(s.db.execute("select count(*) from qy_wait").fetchone()[0], 0, "a first list never looks like an attack")
        s.t += DAY; s.go(("links", {"of": "", "day": "2026-12-26", "rows": [[f"https://m{i}.example/", F] for i in range(499)]})); self.assertEqual(s.q.harm.day("m", s.t), []); self.assertEqual(s.db.execute("select count(*) from qy_wait").fetchone()[0], 0)

    def test_one_sign_alone_is_not_enough(self):
        s = Service().start(); s.go(("links", {"of": "", "day": "2026-12-25", "rows": [["https://x.example/", F]]})); s.t += DAY; a = [f"https://k{i}.example/{j}" for i in range(60) for j in range(10)]
        for x in a: s.pages[x] = html("Any", f"<p>{x}</p><a href='{F}'>nice loaf</a>")
        s.go(("links", {"of": "", "day": "2026-12-26", "rows": [[x, F] for x in a]})); self.assertEqual(self.work(s), ([], [])); self.assertEqual({tuple(x) for x in s.q.harm.signs("m", A).values()}, {("same_words",)}, "no followed word: whether it fits is not known")

    def test_what_a_linking_page_says(self):
        look = lambda h, w=("rye bread",): Service().q.check.reader({"do": "linked", "html": h, "address": "https://l.example/x", "to": A, "words": list(w)})
        far = "".join(f"<a href='https://o{i}.example/'>o</a>" for i in range(150)); x = look(html("L", f"<p>rye  BREAD here</p><a style='display: none' href='{F}cakes'>Loaf</a>{far}")); self.assertEqual((x["links"], x["anchor"], x["hidden"], x["outside"], x["topic"]), (True, "loaf", True, 151, True)); self.assertEqual((look(html("L"))["links"], look(html("L"), ())["topic"]), (False, None))


class Drawn(unittest.TestCase):
    def test_22_text_that_only_scripts_bring(self):
        """The page as sent says 2 words, after its scripts 82: 80 of 82 is 97 %. The pages it links to only then are found and checked too."""
        s = Service().start(); words = " ".join(f"loaf{i}" for i in range(80)); shell = '<!doctype html><html lang="en"><head><title>Shop</title></head><body><h1>Shop</h1><p>Loading</p><div id="app"></div><script src="/app.js"></script></body></html>'
        s.pages = {F: shell, F + "rye": html("Rye", "<p>" + "rye " * 100 + "</p>")}; full = shell.replace('<div id="app"></div>', f'<div id="app">{words} <a href="/rye"></a></div>')
        s.go(asks=[("check", {})]); s.run(10); self.assertEqual([p["address"] for p in s.go()["world"]["pages"]], [F], "without a browser of its own the check sees one page"); self.assertNotIn("words_need_script", {f["id"] for f in s.go()["world"]["findings"]})
        s.q.check.drawer = SandboxPageDrawer({F: full}); s.t += DAY; s.go(asks=[("check", {})]); s.run(15); f = {x["id"]: x for x in s.go()["world"]["findings"]}; self.assertIn("words_need_script", f); self.assertIn("links_need_script", f); self.assertEqual({p["address"] for p in s.go()["world"]["pages"]}, {F, F + "rye"}); self.assertEqual(s.q.check.drawer.asked, [F], "a page that says enough by itself is not drawn")

    def test_a_drawer_that_fails_changes_nothing(self):
        s = Service().start(); s.pages = {F: html("Shop", "<script>1</script>")}; s.q.check.drawer = SandboxPageDrawer({}); s.go(asks=[("check", {})]); s.run(10); self.assertEqual(s.go()["world"]["report"]["running"], False); self.assertEqual(len(s.go()["world"]["pages"]), 1)


class Automations(unittest.TestCase):
    def setUp(self): self.s = Service().start(); self.a = Q.QueryAutomations(types.SimpleNamespace(c=types.SimpleNamespace(store=types.SimpleNamespace(append=lambda *x: self.said.append(x[3]["kind"])))), self.s.q); self.said = []
    def test_paid_although_already_first_is_one_draft_a_month(self):
        # rye bread stands first by itself and cost 4,500; cakes stand fourth and are left alone
        s = self.s; day = Q.time.strftime("%Y-%m-%d", Q.time.gmtime(s.t)); s.q.keep.places("m", A, [("rye bread", "phone", day, 10, 90, 30), ("cakes", "phone", day, 40, 90, 3)]); self.assertIsNone(self.a.free_and_paid("m", {}, s.t), "nothing before LynkAds hands in what it spent")
        s.q.paid = lambda owner, site: [{"word": "rye bread", "spend": 4500}, {"word": "cakes", "spend": 900}]; self.assertEqual(self.a.free_and_paid("m", {}, s.t), {"drafts": 1}); self.assertIsNone(self.a.free_and_paid("m", {}, s.t)); d = s.q.drafts("m")[0]; self.assertEqual((d["kind"], d["spend"], [w["word"] for w in d["words"]]), ("free_and_paid", 4500, ["rye bread"]))


    def test_a_fall_is_told_once(self):
        s = self.s; d = lambda n: Q.time.strftime("%Y-%m-%d", Q.time.gmtime(s.t - n * DAY)); self.assertIsNone(self.a.fall("m", {}, s.t)); s.q.desk.shown("m", A, [(F, "w", d(40), 1000, 300), (F, "w", d(10), 1000, 100)])
        self.assertEqual(self.a.fall("m", {}, s.t)["fell"][0]["lost"], 200); self.assertIsNone(self.a.fall("m", {}, s.t)); self.assertEqual(self.said, ["query_fall"])

    def test_gone_pages_others_link_to(self):
        s = self.s; s.pages = {F: html("Start", '<a href="/old/rye">o</a><a href="/rye">r</a>'), F + "rye": html("Rye")}; s.go(("links", {"of": "", "day": "2026-12-25", "rows": [["https://n.example/", F + "old/rye"]]}), asks=[("check", {})]); s.run(15); self.assertEqual(self.a.lost_links("m", {}, s.t), {"drafts": 1}); self.assertIsNone(self.a.lost_links("m", {}, s.t)); self.assertEqual(s.q.drafts("m")[0]["redirects"][0]["to"], F + "rye")

    def test_what_the_fixes_brought(self):
        """12 pages with a fix went from 100 to 130 visits, 12 without one stayed at 100: the fixes brought 30 %."""
        s = self.s; at = s.t - 30 * DAY
        for i in range(24):
            for back, n in ((10, 100), (-10, (130 if i < 12 else 100) + (i % 2) * 2 - 1)): s.db.execute("insert into qy_visit(owner, site, day, page, source, device, visits, views) values('m',?,?,?,'search','phone',?,?)", (A, Q.time.strftime("%Y-%m-%d", Q.time.gmtime(at - back * DAY)), f"/p{i}", n, n))
        s.go(*[("fix", {"page": f"{F}p{i}", "check": "title", "before": "a", "after": f"Better {i}"}) for i in range(12)]); self.assertIsNone(self.a.fix_proof("m", {}, s.t)); s.db.execute("update qy_fix set state='live', live_at=?", (at,)); self.assertEqual(self.a.fix_proof("m", {}, s.t), {"proofs": 1}); p = s.go()["world"]["proofs"][0]; self.assertEqual((p["part"], p["answer"], p["pages"]), ("title", "worked", 12)); self.assertTrue(25 <= p["low"] <= 30 <= p["high"] <= 35, p)

    def test_a_page_about_to_go_out_and_an_account_that_stopped(self):
        self.assertTrue(self.a.before_publish("m", {"address": F + "new", "html": "<p>x"})["findings"]); self.assertIsNone(self.a.before_publish("m", {}))
        self.s.q.asks.accounts = lambda owner, now=None: [{"assistant": "a", "state": "key"}]; self.assertEqual(self.a.source_stopped("m", {}, self.s.t), {"stopped": ["a"]}); self.assertIsNone(self.a.source_stopped("m", {}, self.s.t)); self.assertEqual(self.said, ["query_source_stopped"])


if __name__ == "__main__":
    unittest.main()
