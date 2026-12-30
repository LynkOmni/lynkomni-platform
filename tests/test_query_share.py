"""A text that others read and comment on through a link, and the own text of an own page (services/query_share.py)."""
import json
import os
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from services import query as Q, query_share as S  # noqa: E402
from tests.test_query import platform  # noqa: E402

T, SITE, TEXT = 1798156800, "bakery.example", "Rye bread\r\n\n  Baked   every day.\nOrder before noon."


class Share(unittest.TestCase):
    def setUp(self):
        self.q = Q.QueryCloud(platform("plus")); self.n = 0; self.s = self.q.share; self.go("site", {"address": SITE})

    def go(self, kind, data, role="owner", at=T):
        self.n += 1; r = self.q.keep.apply("m", "Ama", role, "phone", [{"seq": self.n, "at": at, "kind": kind, "data": data}], at)[0]; return r["why"] or r["state"]

    def make(self, role="owner", now=T, **d): return self.s.make("m", role, "Ama", SITE, {"title": "Rye page", "text": TEXT, "lang": "en", **d}, now)

    def test_who_may_and_what_is_refused(self):
        for role in ("viewer", "client", ""):
            with self.assertRaises(PermissionError): self.make(role)
        for bad in ({"title": " "}, {"title": "x" * 121}, {"text": " \n "}, {"text": "x" * 20001}, {"text": 5}, {"lang": "xx"}):
            with self.assertRaises(ValueError): self.make(**bad)
        for _ in range(S.R["most"]): self.make()
        with self.assertRaises(ValueError): self.make()
        self.make(now=T + 31 * Q.DAY)

    def test_whoever_has_the_link_reads_and_comments(self):
        code = self.make(); x = self.s.page(code, T); self.assertEqual((x["title"], x["parts"], x["until"], x["remarks"]), ("Rye page", ["Rye bread", "Baked every day.", "Order before noon."], "2027-01-24", []))
        self.assertIsNone(self.s.remark(code, 2, " Really  every day? ", T)); self.assertIsNone(self.s.remark(code, 0, "Good", T))
        for part, text, why in ((4, "a", "fields"), (-1, "a", "fields"), (True, "a", "fields"), (1, " ", "fields"), (1, "x" * 1001, "fields"), (1, 5, "fields"), (1, "write to ama@b.example", "private"), (1, "call +250 788 000 000", "private"), (1, "٠٧٨٨٠٠٠٠٠٠", "private")): self.assertEqual(self.s.remark(code, part, text, T), why, text)
        self.assertEqual(self.s.page(code, T)["remarks"], [[2, "Really every day?", "2026-12-25", 1, ""], [0, "Good", "2026-12-25", 2, ""]]); l = self.s.list("m", SITE, T); self.assertEqual([(y["title"], y["by"], y["remarks"][0][1]) for y in l], [("Rye page", "Ama", "Really every day?")]); self.assertEqual(self.s.list("m2", SITE, T), [])
        self.assertNotIn(code, json.dumps(self.q.db.execute("select * from qy_passed").fetchall()))

    def test_another_wording_is_taken_over_or_left(self):
        """By hand: two proposals for paragraph 2 and one for 3; the first is taken, the second left, the third taken. A paragraph with the own phone number may keep it; another one may not bring one."""
        code = self.make(text=TEXT + "\nCall +250 788 000 000 to order."); go = lambda part, text, **k: self.s.remark(code, part, text, T, True)
        self.assertEqual([go(p, x) for p, x in ((0, "All"), (1, "Rye bread"), (5, "x"), (1, "x" * 3001), (1, "Call +250 788 000 000"))], ["fields"] * 4 + ["private"]); self.assertEqual([go(p, x) for p, x in ((2, "Baked  each day."), (2, "Fresh."), (4, "Order at +250 788 000 000."))], [None] * 3)
        i = self.s.list("m", SITE, T)[0]["id"]; say = lambda r, use, role="owner": self.go("wording", {"id": i, "remark": r, "use": use}, role)
        self.assertEqual([say(1, True, "viewer"), say(1, True), say(1, True), say(2, False), say(3, True), say(9, True), say(2, True)], ["not_allowed", "accepted", "not_found", "accepted", "accepted", "not_found", "not_found"])
        x = self.s.page(code, T); self.assertEqual(x["parts"], ["Rye bread", "Baked each day.", "Order before noon.", "Order at +250 788 000 000."]); self.assertEqual([r[4] for r in x["remarks"]], ["taken", "left", "taken"])
        got = lambda owner, l: self.q.see.table(owner, "staff", SITE, [l], T)[0]["text"]; self.assertEqual(got("m", f"text:{i}"), "\n".join(x["parts"])); self.assertEqual([got("m", "text:99"), got("m", "text:x")], ["", ""])

    def test_a_flood_is_held_back_and_full_is_full(self):
        code = self.make()
        for i in range(S.R["remarks_most"]): self.assertIsNone(self.s.remark(code, 0, "ok", T + i // S.R["a_minute"] * 61))
        self.assertEqual(self.s.remark(code, 0, "ok", T + 9999), "full"); two = self.make()
        for _ in range(S.R["a_minute"]): self.s.remark(two, 0, "ok", T)
        self.assertEqual(self.s.remark(two, 0, "ok", T + 5), "wait"); self.assertIsNone(self.s.remark(two, 0, "ok", T + 61))

    def test_it_ends_and_takes_its_comments_along(self):
        a, b = self.make(), self.make(); self.s.remark(a, 0, "ok", T); self.s.remark(b, 0, "ok", T); i = self.s.list("m", SITE, T)[0]["id"]
        self.assertEqual([self.go("pass_out", {"id": i}, "viewer"), self.go("pass_out", {"id": i}), self.go("pass_out", {"id": i})], ["not_allowed", "accepted", "not_found"]); self.assertIsNone(self.s.page(a, T)); self.assertEqual(self.s.remark(a, 0, "ok", T), "not_found")
        n = lambda: self.q.db.execute("select count(*) from qy_remark").fetchone()[0]; self.assertEqual(n(), 1); self.assertIsNone(self.s.page(b, T + 30 * Q.DAY)); self.s.tidy(T + 30 * Q.DAY); self.assertEqual(n(), 0)
        for odd in (None, "", 7, "t" + "x" * 40, "../" * 9): self.assertIsNone(self.s.page(odd, T))

    def test_the_own_text_of_a_page(self):
        self.assertEqual(S.own_text("<title>T</title><header>Rye</header><nav><ul><li>Home</li></ul></nav><main><h1>Rye <b>bread</b></h1><p>Baked &amp; sold<br>daily</p><script>x()</script></main><footer>c</footer>"), "Rye\nRye bread\nBaked & sold\ndaily")
        asked, page = [], {"status": 200, "headers": {"content-type": "text/html"}, "body": b"<h1>Rye</h1><p>Every day</p>", "ms": 5}
        def visit(url, **_): asked.append(url); return {**page, "body": b"User-agent: *\nDisallow: /private"} if url.endswith("robots.txt") else page
        self.q.visit = visit; self.assertEqual(self.s.page_text("m", "owner", SITE, "/rye", T), {"path": "/rye", "text": "Rye\nEvery day"}); self.assertEqual(asked, [f"https://{SITE}/robots.txt", f"https://{SITE}/rye"])
        for path, why in (("/private/a", "closed"), ("//evil.example/a", "fields"), ("rye", "fields"), (None, "fields")):
            with self.assertRaisesRegex(ValueError, why): self.s.page_text("m", "owner", SITE, path, T)
        self.assertEqual(len(asked), 2); page["status"] = 404
        with self.assertRaises(LookupError): self.s.page_text("m", "owner", SITE, "/rye", T + 60)
        with self.assertRaises(PermissionError): self.s.page_text("m", "viewer", SITE, "/rye", T)

    def test_a_plan_keeps_its_note(self):
        d = {"site": SITE, "word": "rye", "month": "2027-01", "page": ""}; self.assertEqual([self.go("writing", {**d, "note": "x" * 301}), self.go("writing", {**d, "note": 5}), self.go("writing", {**d, "note": " By  Friday "})], ["not_complete", "not_complete", "accepted"]); self.assertEqual(self.q.see.writing("m", SITE)[0]["note"], "By Friday")


if __name__ == "__main__": unittest.main()
