"""LynkQuery asks AI assistants by itself, through a made-up source: consent, the owner's monthly number, plain reading, a person where unsure."""
import json
import os
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from services import query as Q, query_ask as A, query_partners as P  # noqa: E402
from tests.test_query import platform  # noqa: E402

T, S = 1798156800, "bakery.example"


class Source(P.SandboxAnswerSource):
    def __init__(self): self.say, self.asked, self.lands = {}, [], []

    def ask(self, assistant, ref, q, country=None): self.asked.append((assistant, q)); self.lands.append(country); r = self.say.get((assistant, q), self.say.get(q, "I do not know.")); return r if isinstance(r, dict) else {"ok": True, "text": r, "cited": ["https://www.city-news.example/a"]}


class Ask(unittest.TestCase):
    def setUp(self):
        self.p = platform("pro"); self.q = Q.QueryCloud(self.p, lambda a: None); self.a = self.q.asks; self.s = self.a.source = Source(); self.q.add_site("m", f"https://{S}"); self.n = 0

    def go(self, kind, role="owner", **d):
        self.n += 1; r = self.q.keep.apply("m", "Ama", role, "phone", [{"seq": self.n, "at": T, "kind": kind, "data": {"site": S, **d}}], T)[0]; return r["why"] or r["state"]

    def on(self, a="sample-a", most=100): self.a.connect("m", "owner", "Ama", a, "secret://k", most, True, T)

    def test_own_groups_and_pages_high_in_search_beside_answers(self):
        """By hand: 6 answers show sources; /cakes/a or /cakes/b stand in 3 of them; of three words in the first ten, /rye is used, /buns is not, and oats stand on place 11."""
        run = self.q.db.execute; self.on(); day = Q.time.strftime("%Y-%m-%d", Q.time.gmtime(T - Q.DAY)); run("insert into qy_bunch(owner, site, name, begins, at) values('m',?,'Cakes','[\"/cakes\"]',?)", (S, T)) if "at" in [r[1] for r in run("pragma table_info(qy_bunch)")] else run("insert into qy_bunch(owner, site, name, begins) values('m',?,'Cakes','[\"/cakes\"]')", (S,))
        def answers(l):
            for i, own in enumerate(l): run("insert into qy_answer(owner, site, assistant, question, day, named, rivals, cited, own, text, tone) values('m',?,'a',?,?,0,'[]',?,?,'','{}')", (S, f"q{i}", day, json.dumps(["x.example"]) if own is not None else "[]", json.dumps(own or [])))
        answers([["/cakes/a"], ["/cakes/a", "/cakes/b"], ["/cakes/b", "/rye"], []]); self.assertEqual(self.a._inside("m", S, T), {"inside": [], "unused": None, "four": None}, "four answers with sources say nothing")
        run("delete from qy_answer"); answers([["/cakes/a"], ["/cakes/a", "/cakes/b"], ["/cakes/b", "/rye"], [], [], ["/rye"], None])
        self.q.keep.standing = lambda *a: {"rye": 10, "buns": 100, "cheap buns": 40, "oats": 110}
        for w, p, n in (("rye", "/rye", 9), ("buns", "/buns", 5), ("buns", "/", 2), ("cheap buns", "/buns", 3), ("oats", "/oats", 9)): run("insert into qy_shown(owner, site, page, word, day, shows, clicks) values('m',?,?,?,?,?,0)", (S, f"https://{S}{p}", w, day, n))
        self.assertEqual(self.a._inside("m", S, T), {"inside": [["Cakes", 3, 6]], "unused": {"all": 1, "rows": [["/buns", "cheap buns", 40]], "high": 3}, "four": {"n": [1, 1, 2, 2], "rows": [["/cakes/a", 2, "", None], ["/cakes/b", 2, "", None]]}}, "by hand: /rye is both, /buns high only, the two cakes a source only, / and /oats neither")
        run("insert into qy_shown(owner, site, page, word, day, shows, clicks) values('m',?,?,'oats',?,4,0)", (S, f"https://{S}/cakes/b", day)); self.assertEqual(self.a._inside("m", S, T)["four"]["rows"][1], ["/cakes/b", 2, "oats", 110], "with its word and place")

    def test_who_is_named_and_whose_website_is_the_source(self):
        """By hand, five answers with sources: the business in 3 and its website, a subdomain once, in 2; Nook in 3 and its website in 2, once by its address on the list; forum.example stands behind 2 of the 3 that name the business."""
        run = self.q.db.execute; self.on(); day = Q.time.strftime("%Y-%m-%d", Q.time.gmtime(T - Q.DAY)); run("insert into qy_rival(owner, site, rival, at) values('m',?,'nook-bread.example',?)", (S, T))
        for n, m in (("Ama's Bakery", 1), ("Nook Bread", 0), ("Quiet Oven", 0)): run("insert into qy_name(owner, site, name, mine, also, near, grp) values('m',?,?,?,'[]','','')", (S, n, m))
        def one(i, named, rivals, cited): run("insert into qy_answer(owner, site, assistant, question, day, named, rivals, cited, own, text, tone) values('m',?,'a',?,?,?,?,?,'[]','',null)", (S, f"q{i}", day, named, json.dumps(rivals), json.dumps(cited)))
        N = "Nook Bread"; rows = [(1, [], [S, "forum.example"]), (1, [N], [f"shop.{S}", "nook-bread.example"]), (1, [], ["forum.example"]), (0, [N], ["www2.nookbread.example", "forum.example"]), (0, [N], ["news.example"])]
        for i, x in enumerate(rows[:4]): one(i, *x)
        one(8, 1, [N], []); self.assertIsNone(self.a._sourced("m", S, T), "four answers with sources say nothing"); one(4, *rows[4])
        self.assertEqual(self.a._sourced("m", S, T), {"of": 5, "rows": [["", 3, 2, [["forum.example", 2], ["nook-bread.example", 1]]], [N, 3, 2, [["forum.example", 1], ["news.example", 1], [f"shop.{S}", 1]]]]}); self.assertEqual(self.a.result("m", S, T)["cites"]["of"], 5)

    def test_one_question_in_several_groups(self):
        """By hand, five questions: all in Bread, Q0 and Q1 in Kigali too; Q0 names the business. Bread 1 of 5, Kigali 1 of 2; each group counts a question once."""
        from services.query_ask import groups
        self.assertEqual(groups(" Bread ,  Big  loaves، Bread、x，,1,2,3"), ["Bread", "Big loaves", "x", "1", "2"]); self.assertEqual((groups(None), groups(" , ")), ([], [])); self.assertEqual(len(groups("y" * 99)[0]), 40)
        self.go("name", name="Ama's Bread", mine=True)
        for i in range(5): self.go("question", question=f"Q{i}?", fact=None); self.assertEqual(self.go("askwho", question=f"Q{i}?", assistants=None, group="Kigali,Bread" if i < 2 else "Bread"), "accepted")
        self.on(); self.s.say = {f"Q{i}?": {"ok": True, "text": "Nobody." if i else "Ama's Bread.", "cited": []} for i in range(5)}; self.a.step("m", T); r = {g["name"]: g["each"] for g in self.a.result("m", S, T)["groups"]}
        self.assertEqual(self.a.questions("m", S)[0]["group"], "Kigali, Bread"); self.assertEqual({k: v[0][-2:] for k, v in r.items()}, {"Bread": [5, 1], "Kigali": [2, 1]}); day = self.q.db.execute("select max(day) from qy_answer").fetchone()[0]
        self.assertEqual([self.q.see.table("m", "owner", S, [f"ai:{day}:{day}::{g}"], T)[0]["now"] for g in ("Bread", "Kigali", "Kig")], [[5, 1], [2, 1], [0, 0]])
        most = Q.REG["answers"]["groups_max"]; self.q.db.execute("update qy_askwho set grp='Bread'"); [self.go("question", question=f"M{i}?", fact=None) for i in range(5)]; [self.assertEqual(self.go("askwho", question=f"M{i}?", assistants=None, group=",".join(f"g{i}{j}" for j in range(5))), "accepted" if 5 * (i + 1) + 1 <= most else "plan_limit", i) for i in range(5)]

    def test_how_strongly_each_name_stands(self):
        """By hand, six answers: Ama alone; Ama before Nook; Nook before Ama; Nook alone with a negative word; nobody; and one kept before the order was, which counts nowhere."""
        run = self.q.db.execute; self.on(); day = Q.time.strftime("%Y-%m-%d", Q.time.gmtime(T - Q.DAY)); N = "Nook"
        rows = [(1, [], [""], None, {}), (1, [N], ["", N], "good", {N: "both"}), (1, [N], [N, ""], "bad", {}), (0, [N], [N], None, {N: "bad"}), (0, [], [], None, {}), (1, [N], [], None, {})]
        def one(i, named, rv, tn, tone, of): run("insert into qy_answer(owner, site, assistant, question, day, named, rivals, cited, text, tone, turn, tells) values('m',?,'a',?,?,?,?,'[]','',?,?,?)", (S, f"q{i}", day, named, json.dumps(rv), tone, json.dumps(tn), json.dumps({"of": of})))
        for i, x in enumerate(rows[1:]): one(i, *x)
        self.assertIsNone(self.a._stands("m", S, day), "four answers with an order say nothing"); one(9, *rows[0])
        self.assertEqual(self.a._stands("m", S, day), {"of": 5, "rows": [["", 1, 1, 0, 1, 2], [N, 0, 1, 1, 1, 2]]}); self.assertEqual(self.a.result("m", S, T)["roles"]["of"], 5)

    def test_words_assistants_use_for_one_question(self):
        """By hand, four answers: opening hours in 3, sourdough in 2, rye in 1; bread stands in the question, Good Oven is a rival's name, "there" is a small word. /visit says both, /rye only one."""
        run = self.q.db.execute; self.go("name", name="Good Oven", mine=False); q = "Where is good bread?"
        def put(l): [run("insert into qy_answer(owner, site, assistant, question, day, named, rivals, cited, own, text, tone) values('m',?,?,?,'2026-12-01',0,'[]','[]','[]',?,'{}')", (S, f"a{i}{t[:4]}", q, t)) for i, t in enumerate(l)]
        put(["Good Oven has bread. Opening hours are long there.", "Ask for sourdough bread there"]); self.assertIsNone(self.a.whole("m", S, q, "x")["words"], "two answers say nothing")
        put(["Look at the opening hours, and the sourdough.", "Bread, rye. Good Oven: opening hours 7 to 9"]); run("delete from qy_list where owner='m'")
        for p, w in (("/visit", "Our opening hour is long. Sourdough daily."), ("/rye", "Sourdough and rye")): run("insert into qy_list(owner, site, address, title, words) values('m',?,?,?,?)", (S, f"https://{S}{p}", "Bakery", w))
        self.assertEqual(self.a.whole("m", S, q, "x")["words"], {"of": 4, "page": "/visit", "rows": [["opening hours", 3, True], ["sourdough", 2, True]]})
        run("delete from qy_list where address like '%/visit'"); self.assertEqual(self.a.whole("m", S, q, "x")["words"]["rows"], [["opening hours", 3, False], ["sourdough", 2, True]]); run("delete from qy_list"); self.assertIsNone(self.a.whole("m", S, q, "x")["words"]["page"])

    def test_only_the_owner_connects_with_consent_and_a_reference(self):
        for role, ref, ok, most, e in (("manager", "secret://k", True, 9, PermissionError), ("owner", "secret://k", False, 9, PermissionError), ("owner", "sk-123", True, 9, ValueError), ("owner", "secret://k", True, 0, ValueError)):
            with self.assertRaises(e): self.a.connect("m", role, "Ama", "sample-a", ref, most, ok, T)
        self.go("question", question="Best bread?", fact=None); self.assertEqual(self.a.step("m", T), 0, "nothing is asked before the owner connects")
        self.on(); self.assertNotIn("secret", json.dumps(self.a.accounts("m", T))); self.a.end("m", "owner", "sample-a"); self.assertEqual(self.a.step("m", T), 0)

    def test_single_pages_and_questions_with_the_own_name(self):
        """By hand: 'Is Ama's Bread good?' holds the name and is answered with it; 'Who bakes rye?' does not and names nobody."""
        self.go("name", name="Ama's Bread", mine=True); self.go("question", question="Who bakes rye?", fact=None); self.on(); self.s.say = {"Who bakes rye?": {"ok": True, "text": "Many.", "cited": ["https://city.example/rye?who=me#x", "https://city.example/rye", f"https://{S}/rye"]}, "Is Ama's Bread good?": {"ok": True, "text": "Ama's Bread is good.", "cited": ["https://city.example/rye"]}}
        self.a.step("m", T); self.assertIsNone(self.a.result("m", S, T)["apart"], "one side alone says nothing"); self.go("question", question="Is Ama's Bread good?", fact=None); self.a.step("m", T); r = self.a.result("m", S, T)
        self.assertEqual(r["pages"], [{"page": "city.example/rye", "n": 2, "questions": r["pages"][0]["questions"]}, {"page": f"{S}/rye", "n": 1, "questions": ["Who bakes rye?"]}]); self.assertEqual(sorted(r["pages"][0]["questions"]), ["Is Ama's Bread good?", "Who bakes rye?"]); self.assertNotIn("who=me", json.dumps(r)); self.assertEqual(r["apart"], [[1, 1], [1, 1]])

    def test_whose_name_comes_first_the_own_part_and_one_assistant_alone(self):
        """By hand, five questions to two assistants. A: own name first in 2 (once before Good Oven), second in 1 after Good Oven, rivals only in 1, nobody in 1. B: own name first and Sun Bakery behind it in 2, nobody in 3."""
        for n, m in (("Ama's Bread", True), ("Amas", True), ("Good Oven", False), ("Sun Bakery", False)): self.go("name", name=n, mine=m)
        for i in range(5): self.go("question", question=f"Q{i}?", fact=None)
        self.on(); self.on("sample-b"); a, b = "sample-a", "sample-b"
        self.s.say = {(a, "Q0?"): "Try Ama's Bread, then Good Oven.", (a, "Q1?"): "Good Oven is first, Amas is next, and Ama's Bread too.", (a, "Q2?"): "Ama's Bread.", (a, "Q3?"): "Good Oven or Sun Bakery.", (b, "Q0?"): "Amas and Sun Bakery.", (b, "Q1?"): "Amas, not Sun Bakery."}
        self.assertEqual(self.a.step("m", T), 10); r = self.a.result("m", S, T); one = {x["name"]: x for x in r["one"]}; self.assertEqual(len(one), 2); A_, B_ = [x for _, x in sorted(one.items())]
        self.assertEqual(r["place"], {"of": 5, "at": [4, 1, 0], "before": [["Good Oven", 1, 2], ["Sun Bakery", 2, 2]]}); self.assertEqual(r["part"], {"now": [5, 11], "weeks": []})
        self.assertEqual((A_["asked"], A_["place"], A_["part"]["now"]), (5, None, [3, 7]), "three answers are too few to say how early"); self.assertEqual((B_["asked"], B_["place"], B_["part"]), (5, None, None), "four names are too few"); self.assertNotIn("look", A_); self.assertNotIn("one", A_)
        self.assertEqual(sum(x["mine"] for x in A_["by"]), 3); self.assertEqual(self.q.db.execute("select count(*) from qy_answer").fetchone()[0], 10, "all answers are read again afterwards")

    def test_which_assistants_get_a_question(self):
        """By hand: A goes to both, B only to b; after a says nothing of it any more, both get B again."""
        for q in "AB": self.go("question", question=q, fact=None)
        self.assertEqual(self.go("askwho", question="B", assistants=["sample-b"]), "not_complete", "not connected yet"); self.on(); self.on("sample-b")
        self.assertEqual([self.go("askwho", question="B", assistants=x) for x in ([], ["sample-b", "sample-b"], "sample-b", ["sample-b"])], ["not_complete"] * 3 + ["accepted"]); self.assertEqual(self.go("askwho", question="C", assistants=None), "not_found")
        self.assertEqual(self.a.step("m", T), 3); self.assertEqual(sorted(self.s.asked), [("sample-a", "A"), ("sample-b", "A"), ("sample-b", "B")]); self.assertEqual(self.a.questions("m", S), [{"question": "A", "fact": None}, {"question": "B", "fact": None, "who": ["sample-b"]}])
        self.assertEqual(self.go("askwho", question="B", assistants=None), "accepted"); self.s.asked.clear(); self.a.step("m", T); self.assertEqual(self.s.asked, [("sample-a", "B")], "the one that has not had it yet")

    def test_each_question_weekly_and_never_above_the_months_number(self):
        for i in range(5): self.go("question", question=f"Q{i}", fact=None)
        self.on(most=7); self.assertEqual(self.a.step("m", T), 5); self.assertEqual(self.a.step("m", T + Q.DAY), 0); self.assertEqual(self.a.step("m", T + 7 * Q.DAY), 5, "a new month begins on 1 January")
        self.assertEqual(self.a.step("m", T + 14 * Q.DAY), 2); self.assertEqual(self.a.step("m", T + 15 * Q.DAY), 0); self.assertEqual(self.a.accounts("m", T + 15 * Q.DAY)[0]["used"], 7)

    def test_week_by_week_first_sources_and_websites_behind_rivals(self):
        """Three questions, two weeks. Week 1: named in one of three; week 2: in two of three. Sources, by hand: own website 1st, 4th and not at all."""
        for q in "ABC": self.go("question", question=q, fact=None)
        self.go("name", name="Ama's Bread", mine=True); self.go("name", name="Good Oven", mine=False); self.on(); h = lambda *l: [f"https://{x}.example/p" for x in l]; w = lambda text, *c: {"ok": True, "text": text, "cited": list(c)}
        self.s.say = {"A": w("Ama's Bread.", f"https://{S}/", *h("news", "both")), "B": w("Good Oven.", *h("both", "guide")), "C": w("Good Oven.")}; self.a.step("m", T); self.assertEqual(self.a.result("m", S, T)["weeks"], [], "one week is no line")
        t = T + 35 * Q.DAY; self.s.say = {"A": w("Ama's Bread.", *h("x", "y", "z"), f"https://{S}/a"), "B": w("Ama's Bread, Good Oven.", *h("news")), "C": w("Good Oven.", *h("fresh", "guide"))}; self.a.step("m", t); r = self.a.result("m", S, t); day = lambda x: Q.time.strftime("%Y-%m-%d", Q.time.gmtime(x))
        self.assertEqual(r["weeks"], [[day(t - 41 * Q.DAY), 3, 1], [day(t - 6 * Q.DAY), 3, 2]]); self.assertEqual(r["lead"], {"first": 1, "of": 5}); self.assertEqual(r["gap"], [{"name": "guide.example", "n": 2, "rivals": ["Good Oven"], "fresh": False}, {"name": "fresh.example", "n": 1, "rivals": ["Good Oven"], "fresh": True}])

    def test_own_pages_the_answers_point_to(self):
        """Two answers point to /cakes, one of them twice; / is named once, without its slash; nothing after "?" is kept."""
        self.go("question", question="A", fact=None); self.go("question", question="B", fact=None); self.on(); w = lambda *l: {"ok": True, "text": "Yes.", "cited": list(l)}
        self.s.say = {"A": w(f"https://{S}/cakes?who=ama", f"https://www.{S}/cakes", "https://other.example/x"), "B": w(f"https://{S}/cakes", f"https://{S}")}; self.a.step("m", T); r = self.a.result("m", S, T)["own"]
        self.assertEqual([(x["path"], x["n"], sorted(x["questions"]), x["shut"]) for x in r], [("/cakes", 2, ["A", "B"], False), ("/", 1, ["B"], False)]); self.assertNotIn("who=ama", str(self.q.db.execute("select * from qy_answer").fetchall()))
        self.q.db.execute("insert into qy_page(owner, site, address, seen_at, answer) values('m',?,?,1,'{\"status\": 404}')", (S, f"https://{S}/cakes")); self.assertTrue(self.a.result("m", S, T)["own"][0]["shut"]); self.assertEqual(self.a.result("m", S, T + 91 * Q.DAY)["own"], [])

    def test_named_rivals_cited_and_the_range(self):
        self.go("name", name="Ama's Bread", mine=True); self.go("name", name="Good Oven", mine=False); self.go("question", question="A", fact=None); self.go("question", question="B", fact=None); self.on()
        self.s.say = {"A": "Try AMA'S BREAD or Good Oven.", "B": "Good Ovens are hot."}; self.a.step("m", T); self.assertIsNone(self.a.result("m", S, T)["assistants"][0]["low_bp"]); self.s.say["B"] = f"See {S} today"; self.a.step("m", T + 7 * Q.DAY); self.s.say = {}; self.a.step("m", T + 14 * Q.DAY); r = self.a.result("m", S, T + 14 * Q.DAY)
        self.assertEqual((r["asked"], r["assistants"], r["rivals"], r["cited"]), (6, [{"assistant": "Sample assistant A", "asked": 6, "low_bp": 0, "high_bp": 10_000}], [{"name": "Good Oven", "n": 2}], [{"name": "city-news.example", "n": 6}]))
        self.assertEqual(r["each"], [{"assistant": "Sample assistant A", "asked": 6, "mine": r["each"][0]["mine"], "names": [{"name": "Good Oven", "n": 2}]}]); self.assertLessEqual(r["each"][0]["mine"], 6); self.assertEqual([(x["question"], x["asked"]) for x in r["by"]], [("A", 3), ("B", 3)]); self.assertEqual(sum(x["mine"] for x in r["by"]), r["each"][0]["mine"])

    def test_what_an_answer_says_about_a_fact(self):
        self.assertEqual([A.states(t, v) for t, v in (("It costs 3 500 francs.", "3,500"), ("It costs 3,000 francs.", "3,500"), ("From 3,000 to 4,000.", "3,500"), ("I do not know.", "3,500"), ("Open 08:00–18:00 at 12 Hill Road.", "07:00 – 19:00"), ("Owned by Bo.", "Ama"), ("Owned by Ama.", "Ama"), ("It costs 13,500.", "3,500"))], [("right", "3,500"), ("other", "3,000"), ("unsure", None), ("unsure", None), ("other", "08:00–18:00"), ("unsure", None), ("right", "Ama"), ("other", "13,500")])

    def test_a_wrong_answer_reaches_the_desk_and_an_unsure_one_a_person(self):
        self.assertEqual(self.go("question", question="How much is rye?", fact="Price"), "not_found"); self.go("fact", name="Price", value="3,500", source=None); self.go("question", question="How much is rye?", fact="Price"); self.on(); self.on("sample-b")
        self.s.say = {("sample-a", "How much is rye?"): "It is 3,000.", ("sample-b", "How much is rye?"): "Between 3,000 and 4,000."}; self.a.step("m", T); w = self.q.desk.wrong("m", S); self.assertEqual([(x["assistant"], x["said"], x["state"]) for x in w], [("Sample assistant A", "3,000", "draft")])
        look = self.a.result("m", S, T)["look"]; self.assertEqual([x["assistant"] for x in look], ["Sample assistant B"])
        with self.assertRaises(PermissionError): self.a.check("m", "LynkAssist", "owner", look[0]["id"], None)
        self.a.check("m", "Keza", "staff", look[0]["id"], "4,000"); self.assertEqual(len(self.q.desk.wrong("m", S)), 2); self.assertEqual(self.a.result("m", S, T)["look"], [])
        self.a.step("m", T + 7 * Q.DAY); self.assertEqual(len([x for x in self.q.desk.noted("m", S) if x["assistant"].endswith("A")]), 1, "the same wrong answer is not noted twice"); self.go("corrected", assistant="Sample assistant A", fact="Price", day="2026-12-25"); self.s.say = {"How much is rye?": "It is 3,500."}; self.a.step("m", T + 14 * Q.DAY); self.assertEqual({x["state"] for x in self.q.desk.wrong("m", S)}, {"right_now"})
        self.assertNotEqual(self.q.db.execute("select max(text) from qy_answer").fetchone()[0], ""); self.a.step("m", T + 200 * Q.DAY); self.assertEqual(self.q.db.execute("select count(*) from qy_answer where text<>'' and day<'2027-01-31'").fetchone()[0], 0)

    def test_how_often_each_question_is_asked(self):
        """By hand, 28 days: A every week 4 times, B every 2 weeks 2, C every 4 weeks 1."""
        for x in "ABC": self.go("question", question=x, fact=None)
        self.on(); self.assertEqual([self.go("askwho", question=x, assistants=None, every=e) for x, e in (("A", 7), ("B", 14), ("C", 28), ("C", 10), ("C", "28"), ("C", True))], ["accepted"] * 3 + ["not_complete"] * 3)
        self.assertEqual([x.get("every") for x in self.a.questions("m", S)], [None, 14, 28]); [self.a.step("m", T + d * Q.DAY) for d in range(28)]
        self.assertEqual([sum(q == x for _, q in self.s.asked) for x in "ABC"], [4, 2, 1]); self.assertEqual(self.a.accounts("m", T, "other.example")[0]["elsewhere"], 7, "what the other websites need")

    def test_one_company_with_several_names_and_a_name_that_means_something_else(self):
        """By hand, 4 answers: Q0 writes GoodOven and Good Oven (one name, once), Q1 the shop Apple beside bread, Q2 apple the fruit, Q3 the business by its other name."""
        for i in range(4): self.go("question", question=f"Q{i}?", fact=None)
        self.on(); self.s.say = {"Q0?": "GoodOven is fresh. Good Oven is big.", "Q1?": "Apple has fresh bread.", "Q2?": "An apple a day.", "Q3?": "Try Mama Ama, then GoodOven."}; self.go("tone", word="fresh", good=True)
        self.assertEqual([self.go("name", name=n, mine=m, **k) for n, m, k in (("Ama's Bread", True, {"also": ["Mama  Ama", "Ama's Bread"]}), ("Good Oven", False, {"also": ["GoodOven"]}), ("Apple", False, {"near": "bread"}), ("X", False, {"also": ["y"] * 11}), ("X", False, {"also": "y"}), ("X", False, {"near": 5}))], ["accepted"] * 3 + ["fields"] * 3)
        self.assertEqual(self.a.names("m", S), [{"name": "Ama's Bread", "mine": True, "also": ["Mama Ama"]}, {"name": "Apple", "mine": False, "near": "bread"}, {"name": "Good Oven", "mine": False, "also": ["GoodOven"]}])
        self.a.step("m", T); rows = lambda: {q: (n, json.loads(r), json.loads(t)) for q, n, r, t in self.q.db.execute("select question, named, rivals, turn from qy_answer")}; want = {"Q0?": (0, ["Good Oven"], ["Good Oven"]), "Q1?": (0, ["Apple"], ["Apple"]), "Q2?": (0, [], []), "Q3?": (1, ["Good Oven"], ["", "Good Oven"])}
        self.assertEqual(rows(), want); self.assertEqual({r["name"]: r["n"] for r in self.a.result("m", S, T)["rivals"]}, {"Good Oven": 2, "Apple": 1})
        self.assertEqual(json.loads(self.q.db.execute("select tells from qy_answer where question='Q0?'").fetchone()[0])["words"], {"Good Oven": ["fresh"]})
        # answers already there are counted anew when the names change
        self.go("name", name="Good Oven", mine=False); self.assertEqual(rows()["Q3?"], (1, [], [""])); self.go("name", name="Apple", mine=False); self.assertEqual(rows()["Q2?"][1], ["Apple"]); self.go("name_out", name="Ama's Bread"); self.assertEqual(rows()["Q3?"][0], 0)
        self.a._again.__globals__["R"]["recount"], old = 1, self.a._again.__globals__["R"]["recount"]
        try: self.go("name", name="Good Oven", mine=False, also=["GoodOven"]); self.assertEqual(self.q.db.execute("select count(*) from qy_answer where stale=1").fetchone()[0], 3); self.a.step("m", T); self.assertEqual(rows()["Q3?"][1], ["Good Oven"])
        finally: self.a._again.__globals__["R"]["recount"] = old

    def test_whose_websites_stand_behind_the_answers(self):
        """By hand: week 1 own 2 (one a subdomain), rival 2 (one by address, one spelled like a name), others 1; week 2 own 0, rival 1, others 4."""
        self.go("question", question="A", fact=None); self.go("question", question="B", fact=None); self.go("name", name="Sun Bakery", mine=False, also=["SunBakes"]); self.go("rival", address="https://good-oven.example"); self.on()
        w = lambda *l: {"ok": True, "text": "x", "cited": [f"https://{h}/p" for h in l]}
        self.s.say = {"A": w(S, f"shop.{S}", "www.good-oven.example"), "B": w("sun-bakes.example", "news.example", "news.example")}; self.a.step("m", T); r = self.a.result("m", S, T)["whose"]; self.assertEqual((r["now"], [x[1:] for x in r["weeks"]]), ([2, 2, 1], [[2, 2, 1]]))
        self.s.say = {"A": w("menu.good-oven.example", "a.example", "b.example"), "B": w("news.example", f"not{S}")}; self.a.step("m", T + 7 * Q.DAY); r = self.a.result("m", S, T + 7 * Q.DAY)["whose"]; self.assertEqual((r["now"], [x[1:] for x in r["weeks"]]), ([2, 3, 5], [[2, 2, 1], [0, 1, 4]]))
        self.assertIsNone(self.a.result("m", S, T + 120 * Q.DAY)["whose"], "nothing in the time looked at")

    def test_own_pages_facts_told_right_and_groups_beside_the_time_before(self):
        """By hand. Three questions about one fact in two rounds 28 days apart: 3 right of 3, then 1 right, 1 other, 1 unsure: 4 of 5. In the last round /rye is a source of two answers (twice in one counts once), and one answer neither names the business nor uses its pages."""
        self.go("name", name="Ama's Bread", mine=True); self.go("fact", name="Price", value="3,500", pages=[]); w = lambda t, *l: {"ok": True, "text": t, "cited": [f"https://{S}{p}" for p in l]}
        for i in range(3): self.go("question", question=f"Q{i}?", fact=None); self.go("askwho", question=f"Q{i}?", assistants=None, group="Bread")
        self.on(); self.assertIsNone(self.a.paths("m", S, T)); self.s.say = {f"Q{i}?": w("Ama's Bread.", "/cakes") for i in range(3)}; self.a.step("m", T)
        set_ = lambda day, how: [self.q.db.execute("update qy_answer set fact='Price', how=?, said=? where question=? and day=?", (h, x, f"Q{i}?", day)) for i, (h, x) in enumerate(how)]; d = lambda n: self.q.db.execute("select max(day) from qy_answer").fetchone()[0]
        set_(d(0), [("right", "3,500")] * 3); self.assertIsNone(self.a.result("m", S, T)["facts"], "three answers are too few"); self.assertNotIn("month", self.a.result("m", S, T)["groups"][0])
        later = T + 28 * Q.DAY; self.s.say = {"Q0?": w("Ama's Bread.", "/rye", "/rye"), "Q1?": w("Nobody.", "/rye", "/"), "Q2?": w("Nobody.")}; self.a.step("m", later); set_(d(0), [("by_hand", "3,500"), ("other", "3,200"), ("unsure", None)])
        r = self.a.result("m", S, later); self.assertEqual((r["facts"]["now"], r["facts"]["by"], r["facts"]["weeks"]), ([4, 5], [["Price", 4, 5]], []))
        self.q.db.execute("insert into qy_visit(owner, site, day, page, source, device, views, visits) values('m',?,?,'/rye','assistant','phone',4,3)", (S, d(0))); self.q.db.execute("insert into qy_visit(owner, site, day, page, source, device, views, visits) values('m',?,?,'/rye','search','phone',9,9)", (S, d(0)))
        self.assertEqual(self.a.paths("m", S, later), {"all": 2, "rows": [["/rye", None, 2, 3], ["/", None, 1, 0]]}, "without a log nobody says a robot read nothing")
        self.q.logs.by_assistants = lambda *x: {"/rye": 7, "/old": 2}; self.assertEqual(self.a.paths("m", S, later)["rows"], [["/rye", 7, 2, 3], ["/", 0, 1, 0], ["/old", 2, 0, 0]])
        for i in range(3, 6): self.go("question", question=f"Q{i}?", fact=None); self.go("askwho", question=f"Q{i}?", assistants=None, group="Bread")
        l = self.q.db.execute("select * from qy_answer").fetchall(); at = [c[1] for c in self.q.db.execute("pragma table_info(qy_answer)")].index("question"); no = [c[1] for c in self.q.db.execute("pragma table_info(qy_answer)")].index("id")
        for x in l: x = list(x); x[no] = None; x[at] = x[at].replace("0", "3").replace("1", "4").replace("2", "5"); self.q.db.execute(f"insert into qy_answer values({','.join('?' * len(x))})", x)
        self.assertEqual(self.a.result("m", S, later)["groups"][0]["month"], [[6, 4], [6, 6]])

    def test_groups_of_names_parts_of_websites_asking_daily_and_chosen_days(self):
        """By hand. Four questions, one round: Q0 and Q1 name the business, Q0 also Good Oven, Q2 Good Oven and Sun Bakery, Q3 nobody, but its sources are own pages, which counts as naming it. Chains = both rivals: 3 own of 6 names."""
        for n, m, g in (("Ama's Bread", True, "Chains"), ("Good Oven", False, " Big  chains "), ("Sun Bakery", False, "Big chains")): self.go("name", name=n, mine=m, group=g)
        self.assertEqual(self.a.names("m", S), [{"name": "Ama's Bread", "mine": True}, {"name": "Good Oven", "mine": False, "group": "Big chains"}, {"name": "Sun Bakery", "mine": False, "group": "Big chains"}])
        for i in range(4): self.go("question", question=f"Q{i}?", fact=None); self.go("askwho", question=f"Q{i}?", assistants=None, group="All")
        self.on(); w = lambda t, *l: {"ok": True, "text": t, "cited": [f"https://{x}" for x in l]}
        self.s.say = {"Q0?": w("Ama's Bread. Good Oven.", "forum.example/r/kigali/1", "forum.example/r/kigali/2", "news.example/food/a"), "Q1?": w("Ama's Bread.", "forum.example/r/kigali/1", "forum.example/r/rome/1"), "Q2?": w("Good Oven and Sun Bakery.", "news.example/food/b", "news.example"), "Q3?": w("Nobody.", f"{S}/a/b", f"{S}/a/c")}
        self.a.step("m", T); r = self.a.result("m", S, T); self.assertEqual(r["clubs"], [["Big chains", 3, 6]]); self.assertEqual(r["parts"], [["forum.example/r/kigali", 2, 2], ["news.example/food", 2, 2]]); self.assertEqual(r["groups"][0]["names"], [], "four answers are too few to say who leads")
        day = self.q.db.execute("select max(day) from qy_answer").fetchone()[0]; ask = lambda a, b, h="": self.q.see.table("m", "owner", S, [f"ai:{a}:{b}:{h}"], T)[0]
        x = ask(day, day); self.assertEqual((x["now"], x["before"], x["year"], x["by"], x["names"]), ([4, 3], [0, 0], [0, 0], [["Sample assistant A", 4, 3]], [["Good Oven", 2], ["Sun Bakery", 1]])); self.assertEqual(ask(day, day, "forum.example")["now"], [2, 2]); self.assertEqual(ask(day, day, "orum.example")["now"], [0, 0])
        run = self.q.db.execute; run("update qy_askwho set grp='Gisenyi: centre' where question='Q2?'"); g = ask(day, day, ":Gisenyi: centre"); self.assertEqual((g["group"], g["now"], g["names"], g["sources"]), ("Gisenyi: centre", [1, 0], [["Good Oven", 1], ["Sun Bakery", 1]], [["news.example", 1]])); self.assertEqual([ask(day, day, x)["now"] for x in (":All", "forum.example:All", "forum.example:Gisenyi: centre", ":Nobody")], [[3, 3], [2, 2], [0, 0], [0, 0]]); run("update qy_askwho set grp='All' where question='Q2?'")
        for bad in (("2026-13-01", day), (day, "2020-01-01"), ("2020-01-01", day), ("", "")): self.assertEqual(ask(*bad)["kind"], "no", bad)
        self.assertEqual(self.go("askwho", question="Q0?", assistants=None, group="All", every=1), "accepted"); n = len(self.s.asked); self.a.step("m", T + Q.DAY); self.assertEqual(self.s.asked[n:], [("sample-a", "Q0?")], "only this one is asked every day"); self.a.step("m", T + Q.DAY); self.assertEqual(len(self.s.asked), n + 1)
        self.go("question", question="Rest?", fact=None); self.assertEqual([self.go("askwho", question="Rest?", assistants=None, every=Q.REG["answers"]["paused"] + d) for d in (1, 0)], ["not_complete", "accepted"]); self.a.step("m", T + Q.DAY); self.assertEqual(len(self.s.asked), n + 1, "not asked for now, not even the first time")
        self.a.step("m", T + 7 * Q.DAY); self.assertEqual(len(self.s.asked), n + 5); x = ask(self.q.db.execute("select max(day) from qy_answer").fetchone()[0], self.q.db.execute("select max(day) from qy_answer").fetchone()[0]); self.assertEqual((x["now"], x["before"]), ([4, 3], [0, 0]))
        a = self.a.result("m", S, T + 7 * Q.DAY)["groups"][0]; self.assertEqual(a["names"], [["", 7], ["Good Oven", 5], ["Sun Bakery", 2]])

    def test_a_refused_key_stops_and_a_busy_one_waits(self):
        self.go("question", question="A", fact=None); self.on(); self.s.say = {"A": {"ok": False, "why": "busy"}}; self.assertEqual(self.a.step("m", T), 0); self.assertEqual(self.a.accounts("m", T)[0]["state"], "on"); self.s.say = {"A": {"ok": False, "why": "key"}}; self.a.step("m", T); self.assertEqual(self.a.accounts("m", T)[0]["state"], "key"); n = len(self.s.asked); self.a.step("m", T); self.assertEqual(len(self.s.asked), n)
        self.q.forget("m"); self.assertFalse([t for t in A.QueryAsk.TABLES if self.q.db.execute(f"select 1 from {t} where owner='m'").fetchone()])

    def test_only_others_named_and_the_sentences_behind_good_and_bad_words(self):
        """By hand, 5 questions: Q0 to Q3 name Good Oven alone, Q4 the business. Good Oven stands in 5 answers: with a good word in Q0 and Q4, with a bad one in Q1; Sun Bakery stands in one, too few to be told."""
        self.assertEqual(A.sentences("One. Two? 3.5 km\nकल। آج۔ 今日。明日"), ["One.", "Two?", "3.5 km", "कल।", "آج۔", "今日。", "明日"])
        for n, m in (("Ama's Bread", True), ("Good Oven", False), ("Sun Bakery", False)): self.go("name", name=n, mine=m)
        for w, g in (("fresh", True), ("slow", False)): self.assertEqual(self.go("tone", word=w, good=g), "accepted")
        for i in range(5): self.go("question", question=f"Q{i}?", fact=None)
        self.on(); full = lambda t, *l: {"ok": True, "text": t, "cited": [], "searches": list(l)}
        self.s.say = {"Q0?": full("Good Oven is fresh.", "Rye bread", "rye bread", ""), "Q1?": full("Good Oven is slow. Sun Bakery too.", "rye bread"), "Q2?": full("Good Oven."), "Q3?": full("Good Oven is there."), "Q4?": full("Ama's Bread is fresh. Ama's Bread is slow on Sunday. Good Oven is fresh.", "ama")}
        self.a.step("m", T); r = self.a.result("m", S, T)
        self.assertEqual([(x["question"], x["asked"], x["n"], x["rivals"]) for x in r["lost"]], [("Q0?", 1, 1, ["Good Oven"]), ("Q1?", 1, 1, ["Good Oven", "Sun Bakery"]), ("Q2?", 1, 1, ["Good Oven"]), ("Q3?", 1, 1, ["Good Oven"])])
        self.assertEqual([[x["text"] for x in r["quotes"][k]] for k in ("good", "bad")], [["Ama's Bread is fresh."], ["Ama's Bread is slow on Sunday."]]); self.assertEqual(r["of"], [["Good Oven", 2, 1, 5]])
        self.assertEqual(sorted((x["text"], x["n"]) for x in r["searches"]), [("Rye bread", 1), ("ama", 1), ("rye bread", 2)]); self.assertEqual(self.a.result("m", S, T + 40 * Q.DAY)["lost"], [], "older than the days looked at")
        self.a.step("m", T + 200 * Q.DAY); self.assertNotIn("slow on Sunday", str(self.q.db.execute("select tells from qy_answer where day<'2027-01-31'").fetchall()), "the sentences go with the text")

    def test_asked_as_from_a_country_only_where_the_assistant_allows_it(self):
        """By hand: sample-a may be asked as from a country, sample-b not. A question from Kenya goes to a alone and says so; without a country both get it."""
        self.go("question", question="A", fact=None); self.assertEqual(self.go("askwho", question="A", assistants=None, country="KE"), "not_complete", "nobody is connected"); self.on("sample-b"); self.assertEqual(self.go("askwho", question="A", assistants=None, country="KE"), "not_complete"); self.on()
        self.assertEqual([self.go("askwho", question="A", assistants=w, country=c) for w, c in ((None, "XX"), (["sample-b"], "KE"), (None, "KE"))], ["not_complete", "not_complete", "accepted"]); self.assertEqual(self.a.questions("m", S), [{"question": "A", "fact": None, "country": "KE"}])
        self.a.step("m", T); self.assertEqual((self.s.asked, self.s.lands), ([("sample-a", "A")], ["KE"])); self.assertEqual(self.q.db.execute("select land from qy_answer").fetchall(), [("KE",)]); self.assertEqual([x["lands"] for x in self.a.accounts("m", T)], [True, False])
        self.assertEqual(self.go("askwho", question="A", assistants=None), "accepted"); self.a.step("m", T + 7 * Q.DAY); self.assertEqual(self.s.lands[1:], [None, None]); self.assertEqual(self.a.questions("m", S), [{"question": "A", "fact": None}])

    def test_groups_of_questions_who_is_ahead_words_beside_names_and_websites(self):
        """By hand. Q0 and Q1 are in the group Bread. Week 1: Q0 names both, Q1 Good Oven alone, Q2 the business alone. Week 2: Q0 names Good Oven alone, Q1 and Q2 as before."""
        for n, m in (("Ama's Bread", True), ("Good Oven", False)): self.go("name", name=n, mine=m)
        self.go("tone", word="fresh", good=True); self.go("tone", word="slow", good=False)
        for i in range(3): self.go("question", question=f"Q{i}?", fact=None)
        self.on(); self.assertEqual([self.go("askwho", question=f"Q{i}?", assistants=None, group=" Bread ") for i in (0, 1)], ["accepted"] * 2); self.assertEqual(self.a.questions("m", S), [{"question": "Q0?", "fact": None, "group": "Bread"}, {"question": "Q1?", "fact": None, "group": "Bread"}, {"question": "Q2?", "fact": None}])
        w = lambda t, *h: {"ok": True, "text": t, "cited": [f"https://{x}.example/a" for x in h]}; self.s.say = {"Q0?": w("Ama's Bread is fresh. Good Oven is slow.", "news", "guide"), "Q1?": w("Good Oven is fresh and slow.", "guide"), "Q2?": w("Ama's Bread.", "news")}; self.a.step("m", T)
        self.s.say["Q0?"] = w("Good Oven.", "news"); self.a.step("m", T + 7 * Q.DAY); r = self.a.result("m", S, T + 7 * Q.DAY)
        self.assertEqual(r["groups"], [{"name": "Bread", "each": [["Sample assistant A", 4, 1]], "names": []}]); self.assertEqual(r["behind"], [{"question": "Q0?", "mine": 1, "asked": 2, "ahead": [["Good Oven", 2]]}]); self.assertEqual([x["question"] for x in r["lost"]], ["Q1?"])
        self.assertEqual(r["tied"], [{"word": "fresh", "good": True, "mine": 1, "names": [["Good Oven", 2]]}, {"word": "slow", "good": False, "mine": 0, "names": [["Good Oven", 3]]}]); self.assertEqual(r["beside"], [["news.example", 2, 1], ["guide.example", 0, 1]])
        for i in range(19): self.go("question", question=f"R{i}?", fact=None); self.assertEqual(self.go("askwho", question=f"R{i}?", assistants=None, group=f"G{i}"), "accepted")
        self.assertEqual((self.go("askwho", question="Q2?", assistants=None, group="One more"), self.go("askwho", question="Q2?", assistants=None, group="G3")), ("plan_limit", "accepted")); self.go("askwho", question="Q0?", assistants=None); self.assertNotIn("group", self.a.questions("m", S)[0])

    def test_whole_answers_sources_without_the_own_website_fading_pages_and_pages_only_read(self):
        """By hand. Eight questions, two rounds 28 days apart. Before: /cakes is a source of all eight. Now: of Q0 alone; Q1 to Q3 name the business and show another website, the rest show nothing."""
        self.go("name", name="Ama's Bread", mine=True); [self.go("question", question=f"Q{i}?", fact=None) for i in range(8)]; self.on(); w = lambda t, *l, read=(): {"ok": True, "text": t, "cited": list(l), "read": list(read)}
        self.s.say = {f"Q{i}?": w("Ama's Bread.", f"https://{S}/cakes") for i in range(8)}; self.a.step("m", T); self.assertIsNone(self.a.result("m", S, T)["bare"]); self.assertIsNone(self.a.result("m", S, T)["fades"])
        self.s.say = {"Q0?": w("Ama's Bread.\n\nOpen now.", f"https://{S}/cakes", read=[f"https://{S}/cakes", f"https://{S}/prices?x=1", "https://guide.example/a", "nonsense"]), **{f"Q{i}?": w("Ama's Bread.", "https://news.example/a", read=["https://guide.example/a"]) for i in (1, 2, 3)}, **{f"Q{i}?": w("Nobody.") for i in (4, 5, 6, 7)}}
        t = T + 28 * Q.DAY; self.a.step("m", t); r = self.a.result("m", S, t)
        self.assertEqual(r["bare"], {"n": 3, "of": 12, "by": [["Q1?", 1], ["Q2?", 1], ["Q3?", 1]]}); self.assertEqual(r["fades"], {"asked": [8, 8], "rows": [["/cakes", 1, 8]]}, "7 fewer: 49 is more than 4 times 9"); self.assertEqual(r["opened"], [[f"{S}/prices", 1], ["guide.example/a", 4]])
        x = self.q.see.table("m", "staff", S, ["answers:Q0?"], t); self.assertEqual(x, [{"line": "answers:Q0?", "kind": "answers", "question": "Q0?", "list": [["Sample assistant A", Q.time.strftime("%Y-%m-%d", Q.time.gmtime(t)), "Ama's Bread.\n\nOpen now.", [f"{S}/cakes"], ""]], "words": None}])
        with self.assertRaises(PermissionError): self.q.see.table("m", "client", S, ["answers:Q0?"], t)
        self.assertEqual(self.q.see.table("m", "staff", S, ["answers:Never asked"], t)[0]["list"], [])


if __name__ == "__main__": unittest.main()
