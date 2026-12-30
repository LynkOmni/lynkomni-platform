"""What a person's screens get from the cloud, on a made-up business run through the real cloud side. The three answers are kept in
contract/vectors/query-screen.v1.json, from which ts/test/query_load.test.ts draws every page.

    python3 tests/test_query_screen.py --write      writes them again after a change"""
import json
import os
import re
import sys
import types
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from services import query as Q  # noqa: E402
from services.query_partners import SandboxAnswerSource, SandboxTextWriter  # noqa: E402
from services.query_screen import screen  # noqa: E402
from tests.test_query import platform  # noqa: E402

T, S, F, OUT = 1798156800, "ama-cafe.example", "https://ama-cafe.example/", os.path.join(ROOT, "contract", "vectors", "query-screen.v1.json")
TEAM = [("Ama", "owner"), ("Joel", "manager"), ("Keza", "staff")]
PAGES = {"": ("Fresh bread in Kigali, baked every day", '<a href="/rye">Rye</a> <a href="/cakes">Cakes</a> <a href="/gone">Old</a>'), "rye": ("Rye", '<a href="/">Start</a> Our rye bread costs 3,500 and is baked every morning.'), "cakes": ("Birthday cakes in Kigali", '<meta name="robots" content="noindex">')}


def web(a):
    base = {"address": a, "hops": [], "headers": {"content-type": "text/html; charset=utf-8"}, "body": b"", "ms": 80, "loop": False}
    p = PAGES.get(a.removeprefix(F)) if a.startswith(F) else None
    if a.endswith("/robots.txt"): return {**base, "status": 200, "headers": {"content-type": "text/plain"}, "body": b"User-agent: *\nAllow: /\n"}
    if Q.urllib.parse.urlsplit(a).hostname == "good-oven.example": return {**base, "status": 200, "body": b"<html lang=en><title>Rye bread from 3,200</title><h1>Rye bread</h1><h2>Prices</h2><p>" + b"bread " * 300 + b"</p></html>"}
    return {**base, "status": 200, "body": f'<!doctype html><html lang="en"><head><title>{p[0]}</title></head><body><h1>{p[0]}</h1>{p[1]}</body></html>'.encode()} if p else {**base, "status": 404}


def full():
    """A business that has used LynkQuery for a while."""
    p = platform("pro"); q = Q.QueryCloud(p, web); q.asks.source, q.write.writer, db, n = SandboxAnswerSource(), SandboxTextWriter(), q.db, [500]
    with open(os.path.join(ROOT, "contract", "vectors", "query-changes.v1.json"), encoding="utf-8") as f: l = [c for c in json.load(f)["changes"] if c["kind"] not in ("fix_ask", "fix", "fix_move")]
    bad = [x for x in q.keep.apply("m", "Ama", "owner", "phone", l, T) if x["state"] != "accepted"]; assert not bad, bad

    def go(kind, who="Ama", role="owner", now=T, **d):
        n[0] += 1; r = q.keep.apply("m", who, role, "phone", [{"seq": n[0], "at": now, "kind": kind, "data": {"site": S, **d}}], now)[0]; assert r["state"] == "accepted", (kind, r)
    near = [("m", {"place_id": "b1", "kind": "branch", "name": "Station Road Bread", "at": [-1_950_000, 30_060_000], "landmark": ""}), ("n", {"place_id": "b2", "kind": "shop", "name": "City Bread", "at": [-1_941_000, 30_069_000], "landmark": ""})]; q.near.places = types.SimpleNamespace(own=lambda o: [x for k, x in near if k == o], everyone=lambda: near); go("near", word="bread", on=True); db.execute("update qy_site set proven=1, google_ref='secret://g' where site=?", (S,)); key = q.switch_on("m", S, "owner", T - 40 * Q.DAY); db.execute("update qy_key set site_key='sampleKey0000001'"); key = "sampleKey0000001"; go("follow", words=["fresh bread", "birthday cake"]); go("fact", name="Price", value="3,500", source=F + "rye"); go("question", question="Who bakes rye bread?", fact="Price"); go("name", name="Ama's Cafe", mine=True)
    for ago in (45, 30, 3, 1, 0):
        for page, src, first, before, times in (("/", "search", True, None, 6), ("/rye", "website", False, "/", 5), ("/cakes", "social", True, None, 3 if ago > 20 else 1)):
            for _ in range(times): q.count(key, "https://" + S, "Mozilla/5.0", json.dumps({"page": page, "kind_of_source": src, "kind_of_device": "phone", "first": first, **({"before": before} if before else {})}).encode(), T - ago * Q.DAY + 60)
    for _ in range(20): q.site.speed(key, "https://" + S, "Mozilla/5.0", json.dumps({"page": "/rye", "kind_of_device": "phone", "shown": 4600, "answered": 90, "jumped": 0}).encode(), T + 60)
    for _ in range(6): q.found(key, "https://" + S, "Mozilla/5.0", json.dumps({"word": "gluten free", "found": False}).encode(), T + 60)
    q.keep.places("m", S, [("rye bread", "phone", "2026-11-20", 90, 100, 9), ("rye bread", "phone", "2026-12-20", 31, 200, 30), ("fresh bread", "phone", "2026-12-20", 120, 50, 1)])
    q.desk.shown("m", S, [(F + "cakes", "birthday cake", "2026-11-10", 900, 90), (F + "cakes", "birthday cake", "2026-12-10", 100, 8), (F + "rye", "rye bread", "2026-12-10", 200, 30)])
    q.keep._figures("m", {"source": "planner_file", "rows": [["rye bread", 900, "2026-12-01"]], "country": ""}, T, T)
    q.asks.connect("m", "owner", "Ama", "sample-a", "secret://k", 100, True, T); q.asks.step("m", T, 20)
    q.db.execute("insert into qy_print values('m',?,?,?)", (S, F + "rye", json.dumps({"status": 200, "hops": 0, "hidden": False, "title": "Bread", "desc": "", "h1": "Rye", "words": 13, "out": 1, "main": None, "drawn": False, "to": ""})))   # the check before saw another title
    q.check.start("m", "owner", S, T); q.desk.outline("m", "owner", S, "rye bread", ["https://good-oven.example/rye", "https://good-oven.example/a", "https://good-oven.example/b"], T); q.rivals.week("m", T)
    for i in range(120): q.check.step(T + i * 20)
    go("listing", address="https://food-map.example/ama"); go("fix", who="Keza", role="staff", page=F + "rye", check="description", before="", after="Rye bread baked every morning in Kigali. Order before nine."); q.site.propose("m", T); q.site.day("m", T)
    for i in range(20): q.check.step(T + 4000 + i * 20)
    q.db.execute("insert into qy_file(owner, site, kind, address, status, seen_at, n, pages) values('m',?,'out','https://blog.ama-cafe.example/',200,?,2,?)", (S, T, json.dumps([F])))
    from services.query_partners import SandboxSearchUpdates
    q.rivals.updates = SandboxSearchUpdates({"id": "s", "name": "Sample core update", "begin": "2026-12-01", "end": None}); q.rivals.engine(T)
    go("home", cards=["sites", "three", "health", "goals", "fell", "news", "ask", "notes", "report", "web"]); go("writing", word="rye bread", month="2027-02", page=""); go("bunch", name="Bread", begins=["/rye", "/bread"]); go("view", list="words", name="Cakes", set={"fifind": "cake"})
    go("rule", part="", how="say", words="Order")
    go("stall", day="2026-12-19", rows=[["rye bread", 900, 80, 9, 2, 30]])
    go("aside", id="share_kind", page="", why="We do not use social media", on=True)
    q.draft("m", "redirects", {"website": S, "redirects": [{"from": F + "old", "to": F + "rye"}], "ask": [F + "fair"]}, T)
    q.write.draft("m", "owner", S, {"word": "rye bread", "lang": "en", "parts": ["Prices"], "words_low": 10, "words_high": 50}, T)
    q.share.remark(q.share.make("m", "owner", "Ama", S, {"title": "Rye page", "text": "Rye bread\nEvery day", "lang": "en"}, T), 1, "Nice", T)
    db.execute("insert or replace into qy_tell values('m',?,?,1,'told',?)", (S, "5a" * 16, T)); db.commit()
    return q


def empty():
    q = Q.QueryCloud(platform("free"), web); q.add_site("n", "https://new.example"); q.db.execute("insert into qy_tell values('n','new.example',?,0,'',null)", ("6b" * 16,)); return q


def cases():
    a, b = full(), empty(); c = next(x["id"] for x in a.keep.clients("m")); a.db.execute("update qy_site set client=? where owner='m' and site=?", (c, S)); a.add_site("m", "https://other-client.example")
    return {"owner": screen(a, "m", "Ama", "owner", S, TEAM, now=T + 4500), "client": screen(a, "m", "Cora", "client", S, TEAM, client=c, now=T + 4500), "new": screen(b, "n", "Ben", "owner", "new.example", [("Ben", "owner")], now=T)}, a, c


class Screen(unittest.TestCase):
    def setUp(self): self.c, self.q, self.client = cases()

    def test_no_text_tells_a_rule_of_ours(self):
        """The owner's hard rule of 30 December 2026, 09:29: who sees something, and how it is kept, counted or checked inside, is no text for a screen. Kept: qy_rv_club_sub, because a business must know what it shares before it joins the club."""
        said = re.compile(r"(?i)nobody (else )?(sees|is followed)|only you see|is kept\b(?! by)|nothing is (sent|made up)|counted without|read on this device|shown from \d|once a week|\bstaff (draft|research|see)|manager approves|safe, where|never a guess|no single person")
        with open(os.path.join(ROOT, "web", "query", "strings.en.json"), encoding="utf-8") as h: self.assertEqual([k for k, v in json.load(h).items() if said.search(v) and k != "qy_rv_club_sub"], [])

    def test_no_text_has_the_name_of_another(self):
        """A name given twice would show one text in the place of the other."""
        for d in ("query", "querychecks"):
            twice = []
            with open(os.path.join(ROOT, "web", d, "strings.en.json"), encoding="utf-8") as f: json.load(f, object_pairs_hook=lambda p: twice.extend(k for k, _ in p if [x for x, _ in p].count(k) > 1) or dict(p))
            self.assertEqual(twice, [], d)

    def test_the_kept_answers_are_fresh(self):
        with open(OUT, encoding="utf-8") as f: self.assertEqual(json.load(f)["cases"], json.loads(json.dumps(self.c)), "run python3 tests/test_query_screen.py --write")

    def test_a_used_business_fills_every_part(self):
        k, w = self.c["owner"]["kept"], self.c["owner"]["world"]; may_be_empty = {"rounds", "pins", "cites", "cites_out", "cap", "word_days", "let_go", "across", "ad_value", "label_rules", "watching", "soon", "tries", "halves", "boards", "lookats", "wishes", "linkline", "both", "matters", "daily", "shows", "apart", "aims", "arrivals", "fading", "page_search", "elsewhere", "lands", "meanings", "proofs", "near", "shop", "harm", "said_no", "hand", "rival_words", "history", "links", "rising", "inside", "open", "link_facts", "robots", "band", "server_log", "texts", "checked"}
        self.assertEqual([x for x, v in {**k, **w}.items() if v in ([], {}, None, "", 0) and x not in may_be_empty], []); self.assertEqual(next(x for x in w["words"] if x["word"] == "rye bread")["now"], 31)
        self.assertEqual([(d["page"], d["before"]["clicks"], d["after"]["clicks"], d["hidden"]) for d in w["drop"]], [("/cakes", 90, 8, True)]); self.assertIn(F + "gone", w["gone"]); self.assertTrue(w["health"] and w["findings"] and w["report"]["last"])

    def test_a_clients_person_gets_only_what_is_theirs(self):
        x = json.dumps(self.c["client"]); k = self.c["client"]["kept"]
        for secret in ("other-client.example", "Joel", "Keza", "secret://", "sample-a", "5a5a"): self.assertNotIn(secret, x, secret)
        self.assertEqual((k["team"], k["log"], k["fixes"], [s["id"] for s in k["sites"]]), ([], [], [], [S, "hill.example"])); self.assertIn("Keza", json.dumps(self.c["owner"]))
        for who in (dict(client=None), dict(client="c-else"), dict(client=self.client, site="other-client.example")):
            with self.assertRaises(PermissionError): screen(self.q, "m", "Cora", "client", who.pop("site", S), TEAM, now=T, **who)
        for role, owner, site in (("owner", "n", S), ("nobody", "m", S), ("owner", "m", "nothing.example")):
            with self.assertRaises(PermissionError): screen(self.q, owner, "Eve", role, site, now=T)

    def test_a_new_business_says_nothing_made_up(self):
        w = self.c["new"]["world"]; self.assertEqual((w["health"], w["pages"], w["words"], w["drop"], w["voice"], w["open"], w["speeds"]), (None, [], [], [], [], None, [])); self.assertEqual(w["all"], [{"site": "new.example", "health": None, "visits": None, "before": None, "up": 0, "down": 0}])


if __name__ == "__main__":
    if "--write" in sys.argv:
        with open(OUT, "w", encoding="utf-8") as f: f.write(json.dumps({"about": "What the cloud gives one person's LynkQuery screens, on made-up businesses: written by tests/test_query_screen.py, drawn by ts/test/query_load.test.ts.", "now": T + 4500, "cases": cases()[0]}, ensure_ascii=False, indent=1) + "\n")
        print("wrote", OUT)
    else: unittest.main()
