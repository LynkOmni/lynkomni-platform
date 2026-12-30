import { QUERY_REG } from "../src/query.generated.js";
/** LynkQuery's screens on the sample: every page draws, every word exists and is used, typed text never becomes code, and roles hold. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { qyReadTitles } from "../src/queryfile.js";
import { qyReadChat, qyReadCites, qyReadSeen } from "../src/querycites.js";
import { qySift } from "../src/querysift.js";
import { qyBranchSpots } from "../src/queryrank.js";
import { QY_PAGES, QueryView } from "../src/queryview.js";
import { qyFacts, qyGtin } from "../src/querycheck.js";
import { qyAim, qyTextBlocks, qyTextFile, qyTextRuns } from "../src/querywords.js";
import { qsWorld } from "../src/querysample.js";
import { qyAskGroups, qyLow } from "../src/querylive.js";

const root = new URL("../../../", import.meta.url), pack = (n: string): Record<string, string> => JSON.parse(readFileSync(new URL(`web/${n}/strings.en.json`, root), "utf8").replaceAll("{me}", "LynkQuery").replaceAll("{ads}", "LynkAds")), W = { ...pack("fields"), ...pack("query"), ...pack("querychecks") }, used = new Set<string>();
const make = (): QueryView => new QueryView({ t: (k, v = {}) => { assert.ok(k in W, `no words for ${k}`); used.add(k); return W[k]!.replace(/\{(\w+)\}/g, (_, x: string) => { assert.ok(x in v, `${k} needs ${x}`); return String(v[x]); }); }, num: String, money: (n) => `$${n}`, day: (d) => d }, qsWorld(Date.UTC(2026, 11, 25) / 1000));

test("every page draws, and typed text stays text", () => {
  const v = make(); for (const p of QY_PAGES) { v.act(`go:${p}`); assert.ok(v.draw().includes("qv-card"), p); }
  const evil = `"><script>alert(1)</script>`; v.f["html"] = v.f["words"] = v.f["budget"] = evil; v.act("read"); v.act("clean"); for (const p of ["site", "words"]) { v.act(`go:${p}`); assert.ok(!v.draw().includes("<script>")); }
});
test("the forecast counts dollars and cents exactly", () => {
  const v = make(); v.act("go:words"); v.f["sales"] = "3"; for (const [typed, ok] of [["320", true], ["320.5", true], ["0.29", true], ["1e5", false], ["-4", false], ["", false], ["3.999", false]] as const) { v.f["budget"] = typed; assert.equal(v.draw().includes("qv-dl"), ok, typed); }
});
test("a fix: staff may not, a reason is needed, offline waits, live and undone", () => {
  const v = make(), said = (act: string): string => { v.act(act); return v.note!.text; }, id = /yes:(f\d+)/.exec((v.act("go:approve"), v.draw()))![1]!;
  v.act("who:Keza"); assert.equal(said(`yes:${id}`), W["qy_why_not_allowed"]); v.act("who:Joel"); assert.equal(said(`no:${id}`), W["qy_why_needs_reason"]); assert.equal(said(`yes:${id}`), W["qy_said_yes"]); v.draw(); v.act("line"); assert.equal(said(`live:${id}`), W["qy_why_offline"]); v.act("line"); assert.equal(said(`live:${id}`), W["qy_said_live"]); v.draw(); assert.equal(said(`undo:${id}`), W["qy_said_undone"]); assert.ok(v.draw().includes(W["qy_st_undone"]!));
});

test("money and page addresses keep their own direction in a right-to-left sentence", () => {
  const v = make(), h = v.draw(); v.act("go:answers"); assert.ok(v.draw().includes("\u2066/rye\u2069")); v.act("go:links"); assert.match(v.draw(), /\u2066\/old\/rye → /);
  assert.match(h, /\u2066\$\d+\u2069/); assert.doesNotMatch(h, /[^\u2066]\$\d/);
});

test("every number is in the reader's own digits, and those digits can be typed", () => {
  const bn = (x: string): string => x.replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]!), T = JSON.parse(readFileSync(new URL("web/query/i18n/bn.json", root), "utf8").replaceAll("{me}", "LynkQuery").replaceAll("{ads}", "LynkAds")).texts as Record<string, string>;
  const v = new QueryView({ t: (k, x = {}) => (T[k] ?? "").replace(/\{(\w+)\}/g, (_, n: string) => String(x[n])), num: (n) => bn(String(n)), money: (n) => bn(`$${n}`), day: bn }, qsWorld(Date.UTC(2026, 11, 25) / 1000)), left: string[] = [];
  for (const p of QY_PAGES) { v.act(`go:${p}`); const text = v.draw().replace(/\u2066[^\u2069$]*\u2069/g, " ").replace(/<code[\s\S]*?<\/code>|<textarea[\s\S]*?<\/textarea>|<[^>]*>|&\w+;/g, " "); left.push(...(text.match(/\S*[0-9]\S*/g) ?? []).filter((x) => !x.startsWith("CO2")).map((x) => `${p}: ${x}`)); }
  assert.deepEqual(left, []); v.act("go:words"); v.f["budget"] = "৪৫০"; v.f["sales"] = "৫"; assert.ok(v.draw().includes("qv-dl"));
});
test("every page's results can be taken away: the same figures as on the screen, in the reader's language, and never the sample's code words", () => {
  const v = make();
  for (const p of QY_PAGES.filter((x) => x !== "tools")) {   // the tools have a result only once somebody used them
    v.page = p; const d = v.doc("en", "ltr"); assert.ok(d, p); assert.equal(d.about.length, 2); assert.ok(d.sections.every((s) => (s.lines?.length ?? 0) + (s.table?.rows.length ?? 0) > 0), p);
    for (const s of d.sections) for (const r of s.table?.rows ?? []) assert.equal(r.length, s.table!.head.length, p);
    assert.doesNotMatch(JSON.stringify(d), /\bq[yc]_|undefined|\\u206[69]/, p);
  }
  v.page = "site"; assert.match(v.doc("en", "ltr")!.sections[0]!.heading, new RegExp(String(v.doc("en", "ltr")!.sections[0]!.table!.rows.length)));   // the number in the heading is the number of rows
  assert.equal(v.out("go:home", "en", "ltr"), false); assert.equal(v.out("out:csv", "en", "ltr"), true);
});
test("the branches in LynkMap: the weakest with its reason, a word asked, taken away, and none shown", () => {
  const v = make(), w = (v as unknown as { w: ReturnType<typeof qsWorld> }).w, page = (): string => { v.act("go:ranks"); return v.draw(); };
  assert.match(page(), /Station Road/); const b = w.near!.words[0]!; assert.equal(b.all, 3); assert.ok(b.branches.every((x) => x.spots.length === 49));
  v.f["nearword"] = " Cakes "; v.act("near"); assert.deepEqual(w.near!.words.map((x) => x.word), ["cakes", "bread"]); assert.equal(w.live.changes.at(-1)!.kind, "near"); v.act("nearout:1"); assert.deepEqual(w.near!.words.map((x) => x.word), ["cakes"]);
  w.near = { branches: 0, words: [] }; assert.match(page(), /LynkMap shows none/); w.near = null; assert.doesNotMatch(page(), /Your branches in LynkMap/);
  assert.deepEqual(qyBranchSpots(Array.from({ length: 49 }, (_, i) => (i < 21 ? 0 : 2))).weak_areas, ["north_east", "north_west"]);
});
test("reviews of the own shop come into the box, and what is out of stock is named beside the forecast", () => {
  const v = make(), w = (v as unknown as { w: ReturnType<typeof qsWorld> }).w; v.act("go:words"); assert.match(v.draw(), /LynkMarket: 6/); v.act("takereviews"); v.act("themes"); assert.match(v.draw(), /fresh bread/); assert.ok(v.f["reviews"]!.includes("Rye bread still warm"));
  w.shop = { reviews: 0, out: ["Rye bread, small", "Tea"] }; v.f["ppword"] = "rye bread"; const h = v.draw(); assert.match(h, /Out of stock in your shop now: Rye bread, small</); assert.doesNotMatch(h, /LynkMarket: /); w.shop = null; assert.doesNotMatch(v.draw(), /Out of stock/);
});

test("a day that ends with a full stop does not bring a second one", () => {
  const v = new QueryView({ t: (k, x = {}) => (W[k] ?? "").replace(/\{(\w+)\}/g, (_, n: string) => String(x[n])), num: String, money: (n) => `$${n}`, day: (d) => `${d}.` }, qsWorld(Date.UTC(2026, 11, 25) / 1000)); assert.ok(!v.draw().includes("..")); assert.ok(v.draw().includes("2027-03-31.</span>") || /\d{4}-\d\d-\d\d\.</.test(v.draw()));
});
test("titles and descriptions from one file become drafts, and every row left out says why", () => {
  const v = make(), W2 = v as unknown as { w: ReturnType<typeof qsWorld>; takeTitles(x: string): void; titled: { made: number; same: number; out: { at: number; why: string }[] } }, w = W2.w, p = w.pages.filter((x) => x.status === 200 && !x.hops), path = (i: number): string => new URL(p[i]!.address).pathname, had = w.live.fixes.size;
  W2.takeTitles(`Address,Title,Meta description\n${path(0)},A new title for this page,${p[0]!.desc}\n${path(0)},Again,\n/nowhere-at-all,X,Y\n${path(1)},,\nhttps://other.example/a,X,Y\n`);
  assert.equal(W2.titled.made, 1); assert.deepEqual(W2.titled.out, [{ at: 3, why: "qy_mx_twice" }, { at: 4, why: "qy_mx_page" }, { at: 5, why: "qy_no_data" }, { at: 6, why: "qy_mx_page" }]); assert.equal(w.live.fixes.size, had + 1); assert.equal([...w.live.fixes.values()].at(-1)!.state, "draft");
  v.act("go:approve"); assert.match(v.draw(), /This page stands in the file twice/); W2.takeTitles("nothing,here\n1,2\n"); assert.equal(v.note!.ok, false); assert.equal(v.note!.text, W["qy_mx_file"]);
  assert.equal(qyReadTitles("/a\tTitle one\tWords\n/b\tTitle two\tMore", "x.example")!.rows.length, 2);   // without a heading row
});
test("pages built alike, pages in other languages, and words by two labels or without one", () => {
  const v = make(), w = (v as unknown as { w: ReturnType<typeof qsWorld> }).w; v.act("go:site"); const h = v.draw(); assert.match(h, /Pages that are built alike/); assert.match(h, /Your pages in other languages/); assert.match(h, /does not name the others/);
  v.act("buildtask:0"); assert.equal(v.note!.ok, true); assert.match(v.draw(), new RegExp(W["qy_in_task"]!)); assert.ok(w.web!.builds!.rows.length);
  const r = (word: string, tags: string[]): never => ({ word, tags, low: null, high: null, price: 0, hard: null, want: "learn" }) as never, l = [r("a", ["x", "y"]), r("b", ["x"]), r("c", ["y"])];
  assert.deepEqual(qySift(l, { tag: "x", and: "y" } as never).map((x) => (x as { word: string }).word), ["a"]); assert.deepEqual(qySift(l, { without: "x" } as never).map((x) => (x as { word: string }).word), ["c"]);
  const q = w.live, set = (limits: Record<string, number>): boolean => q.setScope("Ama", w.site, { leave: [], most: null, every: "week", limits } as never).ok; assert.equal(set({ total_heavy: 40000 }), true); assert.equal(set({ total_heavy: 50001 }), false);
});
test("a part of the service is found by its name on every page this person may see, and nothing else", () => {
  const v = make(), look = (x: string): { page: string; title: string }[] => { v.f["jwfind"] = x; v.act("jump"); return (v as unknown as { jumps: { page: string; title: string }[] }).jumps; };
  const l = look("cookies"); assert.equal(l[0]!.title, "Cookies your pages set"); assert.equal(l[0]!.page, "site"); assert.equal(v.page, "home"); v.act("jumpto:0"); assert.equal(v.page, "site"); assert.equal(v.jumped, "Cookies your pages set"); assert.ok(v.draw().includes("<h2>Cookies your pages set</h2>"));
  assert.deepEqual(look("zzzz"), []); assert.match(v.draw(), /<p role="status">/); assert.deepEqual(look(" "), []); assert.ok(look("goals").some((x) => x.page === "setup"));
});
test("words and labels beside each other, how fast the server answers, robots by part, the counter elsewhere, and an own limit of words", () => {
  const v = make(), w = (v as unknown as { w: ReturnType<typeof qsWorld> }).w, q = w.live; v.act("go:site"); const h = v.draw(); for (const k of ["qy_sy", "qy_sy_slow", "qy_rx", "qy_tv"]) assert.ok(h.includes(W[k]!), k); assert.match(h, /0 – 0\.2/); assert.match(h, /&gt; 1\.5/);
  assert.ok((v as unknown as { news(): { text: string }[] }).news().some((x) => x.text.startsWith(`${W["qy_tv"]!}: `))); v.act("go:words"); const m = v.draw(); assert.ok(m.includes(W["qy_my"]!)); v.act("tick:rye bread"); v.act("tick:birthday cake kigali"); v.act("go:ranks"); assert.ok(v.draw().includes(W["qy_lz"]!));
  const all = q.followed(w.site).length; assert.equal(q.setCap("Keza", w.site, 5).ok, false); assert.equal(q.setCap("Ama", w.site, 0).ok, false); assert.equal(q.setCap("Ama", w.site, all + 1).ok, true); const r = q.follow("Ama", w.site, ["one more", "and two more"]); assert.ok(r.ok && r.added === 1 && r.full === 1); assert.equal(q.room(w.site), 0);
  v.act("go:setup"); assert.ok(v.draw().includes(W["qy_cu"]!)); v.f["cumost"] = ""; v.act("cap"); assert.equal(q.cap(w.site), null); v.f["cumost"] = "x"; v.act("cap"); assert.equal(v.note!.ok, false);
});
test("the owner's file of Bing: by search, by page and by day, found by its headings, and nothing of another website", () => {
  const S = "x.example", r = qyReadCites("Report,AI Performance\nGrounding query,Intent,Citations,Citation share\nHow to  store Rye,Research,\"1,200\",9.1%\nbest bakery,Local,40,\nhow to store rye,Research,5,1%\nama@x.example,Local,3,2%\nx,Local,no,2%\n", S)!;
  assert.deepEqual(r, { kind: "search", day: null, rows: [["how to store rye", 1205, null], ["best bakery", 40, null]], out: 2 });
  assert.deepEqual(qyReadCites("Page,Citations\nhttps://www.x.example/a?b=1,7\nhttps://other.example/a,9\n/b,8\n", S), { kind: "page", day: null, rows: [["/b", 8, null], ["/a", 7, null]], out: 1 });
  assert.deepEqual(qyReadCites("Date,Citations,Cited pages\n2026-12-01,4,2\n12/2/2026,6,3\n2026-13-01,1,1\n", S), { kind: "day", day: "2026-12-02", rows: [["2026-12-02", 6, null], ["2026-12-01", 4, null]], out: 1 });
  assert.equal(qyReadCites("Query,Clicks\na,1\n", S), null); assert.equal(qyReadCites("Citations,Clicks\n4,1\n", S), null);
});
test("own pages in Microsoft's AI answers beside the file before, one tap follows a search, and a client sees none of it", async () => {
  const v = make(), w = (v as unknown as { w: ReturnType<typeof qsWorld> }).w, q = w.live, plain = (): string => v.draw().replace(/[\u2066-\u2069]/g, ""); v.act("go:answers"); assert.match(plain(), /gluten free cake kigali/); assert.match(plain(), /Answers: 66 · [^<]*: 41 · Your part of all sources: 9\.1%/); assert.ok(plain().includes(W["qy_mz_pages"]!));
  v.act("take:how to store rye bread"); assert.ok(q.followed(w.site).includes("how to store rye bread")); await v.file(new TextEncoder().encode("Date,Citations\n2026-12-01,4\n2026-12-02,6\n"), "cites"); assert.equal(v.note!.ok, true, v.note!.text); await v.file(new TextEncoder().encode("Date,Citations\n2026-12-03,9\n"), "cites"); assert.equal(q.cites(w.site).find((x) => x.kind === "day")!.rows.length, 3);
  await v.file(new TextEncoder().encode("a,b\n1,2"), "cites"); assert.equal(v.note!.text, W["qy_mz_none"]); v.act("citesout:day:2026-12-03"); assert.equal(v.note!.ok, true); assert.ok(!q.cites(w.site).some((x) => x.kind === "day")); assert.equal(q.bringCites("Lina", w.site, { kind: "day", day: "2026-12-03", rows: [["2026-12-03", 1, null]] }).ok, false);
  v.act("go:ranks"); const h = plain(); assert.ok(h.includes(W["qy_vy"]!)); assert.match(h, /Visits: 212\. Before: 198\./); assert.match(h, /Visits: 604\. Before: 521\./);
});
test("a fault aside until a day, one fault to send on, parts kept at hand, and good and bad answers for each question", () => {
  const v = make(), w = (v as unknown as { w: ReturnType<typeof qsWorld> }).w, q = w.live, plain = (): string => v.draw().replace(/[\u2066-\u2069]/g, "").replace(/&#39;/g, "'"); v.act("go:site"); const n = q.asides(w.site).length;
  v.act(/data-qy="(aside:\d+)"/.exec(v.draw())![1]!); v.f["sawhy"] = "New shop"; v.f["sauntil"] = "2020-01-01"; v.act("asidego"); assert.equal(v.note!.box, "sauntil"); assert.equal(q.asides(w.site).length, n);
  v.f["sauntil"] = "2027-03-01"; v.act("asidego"); assert.equal(q.asides(w.site)[0]!.until, "2027-03-01"); assert.match(plain(), /New shop[^<]*Until: /); assert.equal(q.send().find((c) => c.kind === "aside")!.data["until"], "2027-03-01");
  const f = w.findings.find((x) => !q.isAside(w.site, x.id, x.page) && !x.page.startsWith("https://your-page"))!; v.f["zykind"] = f.id; const h = plain(); assert.ok(h.includes(W["qy_zy"]!)); assert.ok(h.slice(h.indexOf(W["qy_zy_sub"]!)).includes(f.page));
  v.f["jwfind"] = "one fault send"; v.act("jump"); const i = /data-qy="pin:(\d+)"/.exec(v.draw())![1]!; v.act(`pin:${i}`); assert.deepEqual(q.pins("Ama"), ["site:qy_zy"]); v.act("go:home"); assert.match(plain(), /data-qy="pinto:site:qy_zy"/); v.act("pinto:site:qy_zy"); assert.deepEqual([v.page, v.jumped], ["site", W["qy_zy"]]);
  v.act("pinout:site:qy_zy"); assert.deepEqual(q.pins("Ama"), []); assert.deepEqual(q.send().filter((c) => c.kind === "pins").map((c) => c.data), [{ parts: ["site:qy_zy"] }, { parts: [] }]); assert.equal(q.log.some((x) => x.what === "pins"), false);
  v.act("go:answers"); assert.match(plain(), /Positive words: 8 · Negative words: 2/);
});
test("texts nobody changed, pages with few own links, and who changed what by person, part and day", () => {
  const v = make(), w = (v as unknown as { w: ReturnType<typeof qsWorld> }).w, q = w.live, plain = (): string => v.draw().replace(/[\u2066-\u2069]/g, ""), card = (k: string): string => { const h = plain(), i = h.indexOf(`<h2>${W[k]!}`); assert.ok(i >= 0, k); const end = [h.indexOf("</section>", i), h.indexOf("</details>", i)].filter((x) => x > 0); return h.slice(i, Math.min(...end)); }; v.act("go:site");
  assert.match(card("qy_zt"), /\/delivery[\s\S]*Since [^<]*Visits: 96/); assert.match(plain(), /Fewer than 3 of your pages link to these/); assert.match(plain(), /Your pages that link to it: 1 · /);
  v.act("crmoreon"); v.f["crstill"] = "6"; v.f["crfew"] = "5"; v.act("scope"); assert.equal(v.note!.ok, true, v.note!.text); assert.deepEqual([q.scope(w.site).still, q.scope(w.site).few], [6, 5]); assert.equal(q.setScope("Ama", w.site, { leave: [], most: null, every: "week", still: 5 }).ok, false); assert.equal(q.setScope("Ama", w.site, { leave: [], most: null, every: "week", few: 0 }).ok, false);
  q.setPins("Joel", []); q.log.length = 0; q.log.push({ at: Date.parse(`${w.today}T00:00:00Z`) / 1000 - 40 * 86_400, who: "Keza", what: "aside", about: "few_words" }, { at: Date.parse(`${w.today}T00:00:00Z`) / 1000 + 60, who: "Joel", what: "scope", about: w.site });
  const home = ["approve", "home", "setup"].find((p) => { v.act(`go:${p}`); return plain().includes(`<h2>${W["qy_wh"]!}`); }); assert.ok(home); const both = card("qy_wh"); assert.ok(both.includes("Keza") && both.includes("Joel")); const names = (): string[] => [...card("qy_wh").matchAll(/<b>([^<]*)<\/b>/g)].map((m) => m[1]!);
  assert.deepEqual(names(), ["Joel", "Keza"]); v.f["whwho"] = "Keza"; assert.deepEqual(names(), ["Keza"]); v.f["whdays"] = "7"; assert.deepEqual(names(), []); assert.ok(card("qy_wh").includes(W["qy_nothing"]!)); v.f["whwho"] = ""; assert.deepEqual(names(), ["Joel"]); v.f["whdays"] = ""; v.f["whpart"] = W["qy_cr"]!; assert.deepEqual(names(), ["Joel"]);
});
test("how early assistants name the business, its part of all names, and one assistant alone", () => {
  const v = make(), plain = (): string => v.draw().replace(/[\u2066-\u2069]/g, ""); v.act("go:answers"); let h = plain(); assert.match(h, /In 9 of 20 answers/); assert.match(h, /Your name before this one: 7 of 13/); assert.ok(h.includes(W["qy_zh"]!)); assert.match(h, /42\.3%/); assert.match(h, /Positive words: 8 · Negative words: 2/);
  v.f["aione"] = "Assistant A"; h = plain(); assert.match(h, /In 8 of 17 answers/); assert.match(h, /Your name before this one: 6 of 11/); assert.match(h, /45\.2%/); assert.match(h, /Positive words: 7 · Negative words: 1/);
  v.f["aione"] = "Assistant B"; h = plain(); assert.ok(!h.includes(W["qy_zg_sub"]!), "too few answers say nothing"); assert.match(h, /30%/); const all = (v as unknown as { airs(): { asked: number } }); assert.equal(all.airs().asked, 9); v.act("go:home"); assert.equal(all.airs().asked, 48, "other pages keep all assistants together");
});
test("questions where only others are named, the sentences behind the words, the searches behind answers, and asking as from a country", () => {
  const v = make(), w = (v as unknown as { w: ReturnType<typeof qsWorld> }).w, q = w.live, S = w.site, plain = (): string => v.draw().replace(/[\u2066-\u2069]/g, ""); v.act("go:answers"); let h = plain(); const boxOf = (): string | undefined => (v.note as { box?: string } | null)?.box;
  assert.ok(h.includes(W["qy_zi"]!)); assert.match(h, /Which bakery opens on Sunday\?<\/b><span>Good Oven, Sun Bakery · In 5 of 6 answers/); assert.match(h, /In the last 28 days/); assert.match(h, /friendly staff and fresh rye loaves/); assert.match(h, /Some visitors find Ama(?:'|&#39;)s Bread expensive/); assert.match(h, /Positive words: 9 · Negative words: 6 · Answers: 21/);
  assert.ok(h.includes('data-qy="take:bakery open sunday kigali"')); v.act("take:bakery open sunday kigali"); assert.ok(q.followed(S).includes("bakery open sunday kigali")); assert.ok(!plain().includes('data-qy="take:bakery open sunday kigali"'), "followed once");
  const one = q.questions(S)[0]!.question; v.f["xsq"] = one; v.f["xsland"] = "KE"; q.log.length = 0; v.act("xsfrom"); assert.equal(q.questions(S)[0]!.country, "KE"); assert.match(plain(), /Then only these assistants get the question: Assistant A</); assert.deepEqual(q.askFrom("Ama", S, one, "XX"), { ok: false, why: "not_found" });
  assert.equal(q.askWho("Ama", S, one, "sample-b", ["sample-a", "sample-b"]).ok, true); assert.equal(q.questions(S)[0]!.country, "KE", "the country stays"); v.act("xsq:x"); v.f["xsland"] = ""; v.act("xsfrom"); assert.equal("country" in q.questions(S)[0]!, false);
  h = plain(); assert.ok(h.includes(W["qy_zm"]!));
});
test("own groups of questions, who is ahead, words beside names, and websites behind answers that name the business", () => {
  const v = make(), w = (v as unknown as { w: ReturnType<typeof qsWorld> }).w, q = w.live, S = w.site, plain = (): string => v.draw().replace(/[\u2066-\u2069]/g, ""); v.act("go:answers"); const h = plain();
  assert.match(h, /My business: 4 · Good Oven: 9 · Sun Bakery: 5 · Answers: 12/); assert.match(h, /Negative words · My business: 3 · Good Oven: 5 · Sun Bakery: 1/); assert.match(h, /Assistant A: In 9 of 14 answers · Assistant B: In 2 of 6 answers/); assert.match(h, /Only you: 1 · You and others: 5/);
  const one = q.questions(S)[0]!.question; v.f["xsq"] = one; v.f["xsgroup"] = "  Bread   and rolls "; v.act("xsgrp"); assert.equal(q.questions(S)[0]!.group, "Bread and rolls"); assert.equal(q.askWho("Ama", S, one, "sample-b", ["sample-a", "sample-b"]).ok, true); assert.equal(q.askFrom("Ama", S, one, "KE").ok, true);
  assert.deepEqual(q.questions(S)[0], { question: one, fact: q.questions(S)[0]!.fact, who: ["sample-a"], country: "KE", group: "Bread and rolls" }, "each part stays when another changes"); assert.match(plain(), /Bread and rolls · KE/); q.addQuestions("Ama", S, [one], null); assert.deepEqual(q.questions(S).find((x) => x.question === one), { question: one, fact: null, who: ["sample-a"], country: "KE", group: "Bread and rolls" }, "typed again it keeps its parts"); assert.equal(q.askGroup("Ama", S, one, "").ok, true); assert.equal("group" in q.questions(S).find((x) => x.question === one)!, false); assert.deepEqual(q.askGroup("Ama", S, "Not asked", "x"), { ok: false, why: "not_found" });
});
test("own pages and assistants, facts told right, groups beside the time before, and suggested groups", () => {
  const v = make(), w = (v as unknown as { w: ReturnType<typeof qsWorld> }).w, q = w.live, S = w.site, plain = (): string => v.draw().replace(/[\u2066-\u2069]/g, ""); v.act("go:answers"); const h = plain();
  assert.match(h, /<th scope="row">\/rye<\/th><td class="n" data-l="Read by AI robots">34<\/td><td class="n" data-l="Answers that use it">9<\/td><td class="n" data-l="Visits from AI">12<\/td>/); assert.match(h, /Right in 4 of 7 answers/); assert.match(h, /Last 28 days: 5 of 7\. The 28 days before: 3 of 6\./);
  w.ai!.result!.paths!.rows[0]![1] = null; assert.match(plain(), /data-l="Read by AI robots">–</, "no log: nothing is said");
  q.addQuestions("Ama", S, ["Where is good oat bread?", "Who bakes oat bread at night?"], null); const at = plain(), i = Number(/data-qy="xsall:(\d+)" aria-label="Make this group: (?:[^"]*bread|oat[^"]*)"/.exec(at)?.[1]); assert.ok(i >= 0, "questions that share words are put forward"); q.log.length = 0; v.act(`xsall:${i}`);
  const g = q.questions(S).filter((x) => x.group && /bread|oat/.test(x.group)); assert.ok(g.length >= 2); assert.equal(plain().includes(`Make this group: ${g[0]!.group}"`), false, "a group that exists is not put forward again");
});
test("the own products for shops of search engines and AI assistants, only as the page says them", () => {
  assert.deepEqual(["4006381333931", "4006381333932", "4 006381-333931", "036000291452", "96385074", "123"].map(qyGtin), ["4006381333931", "", "4006381333931", "036000291452", "96385074", ""]);
  const at = "https://a.example/rye", of = (...l: object[]): unknown => qyFacts({ address: at, status: 200, hops: 0, headers: {}, ms: 0, html: `<html lang="en"><script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@graph": l })}</script></html>` }).goods;
  assert.deepEqual(of({ "@type": "Product", name: "Rye <b>bread</b>", image: ["/r.jpg"], brand: "Ama", offers: [{ "@type": "Offer", availability: "PreOrder", itemCondition: "https://schema.org/UsedCondition", priceSpecification: { price: 12.5, priceCurrency: "usd" } }] }), [["Rye bread", "", "12.5", "USD", "preorder", "https://a.example/r.jpg", "Ama", "", "", "used"]]);
  assert.deepEqual(of({ "@type": "Product", name: "Set", url: at + "/#x", offers: { "@type": "AggregateOffer", lowPrice: 3, priceCurrency: "USD" } }, { "@type": "Product", name: "Else", url: "/cakes", offers: {} }, { "@type": "Product", name: "Free", offers: { price: "0", priceCurrency: "USD" } }), [["Set", "", "", "", "", "", "", "", "", ""], ["Free", "", "", "", "", "", "", "", "", ""]], "a range is no price, a product of another page belongs there, nothing costs nothing");
  const v = make(), plain = (): string => v.draw().replace(/[\u2066-\u2069]/g, ""); v.act("go:site"); let h = plain(); assert.match(h, /4 of 6 can go into the list/); assert.match(h, /12000 RWF · No picture · Not said whether it is in stock/); v.act("goods"); h = plain(); assert.match(h, /data-qy="save:goods"/);
});
test("what a person wants with a question, by its words and only in the languages of the own pages", () => {
  assert.deepEqual(["What is the best rye bread?", "How much is rye bread?", "Where can I buy the best rye?", "How is rye baked?", "Is stop sign bread real?"].map((x) => qyAim(x, ["en"])), ["compare", "buy", "compare", "know", "know"]); assert.deepEqual([qyAim("Quel est le prix du pain ?", ["fr"]), qyAim("Quel est le prix du pain ?", ["en"]), qyAim("パンの値段は", ["ja"]), qyAim("최고 빵집은?", ["ko"])], ["buy", "know", "buy", "compare"]);
  const v = make(); v.act("go:answers"); assert.match(v.draw(), /What people want with your questions/);
});
test("AI answers of chosen days, groups of names, parts of websites, who leads a group, and notes beside the weeks", () => {
  const v = make(), w = (v as unknown as { w: ReturnType<typeof qsWorld> }).w, q = w.live, S = w.site, plain = (): string => v.draw().replace(/[\u2066-\u2069]/g, ""); v.act("go:answers"); let h = plain(); const boxOf = (): string | undefined => (v.note as { box?: string } | null)?.box;
  assert.match(h, /Around the corner[\s\S]*27\/45/); assert.match(h, /forum\.example\/r\/kigali/); assert.match(h, /Named most often: My business/); assert.match(h, /Named most often: Good Oven/);
  const wk = w.ai!.result!.weeks!.at(-1)![0]; assert.equal(q.mark("Ama", S, wk, "New sign outside").ok, true); assert.match(plain(), /2026-12-19 · New rye recipe · New sign outside/);
  v.f["aufrom"] = "2026-02-30"; v.act("aidays"); assert.equal(boxOf(), "aufrom"); v.f["aufrom"] = "2026-12-01"; v.f["auto"] = "2026-11-01"; v.act("aidays"); assert.equal(boxOf(), "auto"); v.f["auto"] = "2026-12-20"; v.act("aidays"); assert.equal(v.note, null); h = plain(); assert.match(h, /In 7 of 12 answers/); assert.match(h, /In the same number of days before: 5\/11/);
  v.f["ausite"] = "https://city-news.example/food"; v.act("aidays"); assert.match(plain(), /In 1 of 3 answers/); v.f["auto"] = "2028-12-20"; v.act("aidays"); assert.equal(boxOf(), "auto", "more than a year at once");
  v.f["ainame"] = "Rye King"; v.f["aiclub"] = " Big   chains "; v.act("nadd"); assert.deepEqual(q.names(S).find((x) => x.name === "Rye King"), { name: "Rye King", mine: false, group: "Big chains" }); assert.equal(v.f["aiclub"], ""); v.act(`nopen:${q.names(S).findIndex((x) => x.name === "Rye King")}`); assert.equal(v.f["aiclub"], "Big chains"); assert.equal(q.addName("Ama", S, "Ama Ltd", true, [], "", "Mine").ok, true); assert.equal("group" in q.names(S).find((x) => x.name === "Ama Ltd")!, false);
});
test("the text of a page before and after its last change, side by side", () => {
  assert.deepEqual(qyTextRuns("One loaf costs 3,200 today", "One rye loaf costs 3,500 today"), [["same", "One"], ["in", "rye"], ["same", "loaf costs"], ["out", "3,200"], ["in", "3,500"], ["same", "today"]]);
  assert.deepEqual(qyTextRuns("今日はパン", "今日は米"), [["same", "今日は"], ["out", "パン"], ["in", "米"]]); assert.deepEqual(qyTextRuns("", "a"), [["in", "a"]]); assert.deepEqual(qyTextRuns("a b", "a b"), [["same", "a b"]]);
  const v = make(); v.act("go:tools"); v.f["tbin"] = "/rye"; v.act("table"); const h = v.draw().replace(/[\u2066-\u2069]/g, ""); assert.match(h, /<del>3,200<\/del>/); assert.match(h, /<ins>3,500<\/ins>/); assert.doesNotMatch(h, /<ins>3,200/);
});
test("whole answers, questions people ask, answers without the own website, fading pages and pages only read", () => {
  const v = make(), w = (v as unknown as { w: ReturnType<typeof qsWorld> }).w, q = w.live, S = w.site, plain = (): string => v.draw().replace(/[\u2066-\u2069]/g, ""); v.act("go:answers"); let h = plain(); const boxOf = (): string | undefined => (v.note as { box?: string } | null)?.box;
  assert.match(h, /In 6 of 15 answers that name you and show sources\./); assert.match(h, /In 2 of 24 answers · In the 28 days before: In 12 of 24 answers/); assert.match(h, /My business · Answers: 4/); assert.ok(!h.includes("long opening hours"));
  v.f["xaq"] = q.questions(S)[0]!.question; v.act("xaread"); h = plain(); assert.match(h, /<p dir="auto">Several bakeries in Kigali/); assert.match(h, /<p dir="auto">Ama(?:'|&#39;)s Bread is known/); assert.match(h, /\/rye<\/b><span>My business/);
  const k = /data-qy="(qtake:[^"]+)"/.exec(h); assert.ok(k, "a question people ask is proposed"); const word = k[1]!.slice(6); v.act(k[1]!); assert.ok(q.questions(S).some((x) => x.question === word)); assert.ok(!plain().includes(`data-qy="${k[1]}"`), "asked once");
});
test("numbers nearly used up, a password on a report's link, and another wording proposed and taken over", () => {
  const v = make(), w = (v as unknown as { w: ReturnType<typeof qsWorld> }).w, q = w.live, plain = (): string => v.draw().replace(/[\u2066-\u2069]/g, ""), note = (): string => (v.note as { text: string } | null)?.text ?? "";
  v.act("go:home"); assert.match(plain(), /Assistant B, Questions to ask · Used this month: 17 of 20/); v.act("go:setup"); assert.match(plain(), /Used this month: 17 of 20/); assert.deepEqual([[79, 100], [80, 100], [0, 0], [4, 5]].map(([a, b]) => qyLow(a!, b!)), [false, true, false, true]);
  v.act("go:report"); const n = w.shows!.length; v.f["nlword"] = "short"; v.act("shownew"); assert.equal(note(), "At least 8 letters or numbers."); assert.equal(w.shows!.length, n); v.f["nlword"] = "long enough"; v.act("shownew"); assert.equal(w.shows!.at(-1)!.locked, true); assert.equal(v.f["nlword"], ""); assert.match(plain(), /with a password/);
  v.act("shownew"); assert.equal("locked" in w.shows!.at(-1)!, false);
  w.shut = true; v.act("go:shown"); let h = plain(); assert.match(h, /This report asks for a password/); assert.match(h, /Sample password: rye and honey/); assert.ok(!h.includes(w.shown!.title)); v.act("unshut"); v.f["shword"] = "nope"; v.act("unshut"); assert.equal(note(), "That is not the right password."); v.f["shword"] = "rye and honey"; v.act("unshut"); assert.ok(plain().includes(w.shown!.title)); assert.equal(v.f["shword"], "");
  v.act("go:reading"); v.act("reword:3"); assert.equal(v.f["rmtext"], w.reading!.parts[2]); v.act("remark"); assert.ok(v.note && !v.note.ok, "the same text is no proposal"); v.f["rmtext"] = "Keep it in a cloth bag."; v.act("remark"); assert.deepEqual(w.reading!.remarks.at(-1)!.slice(0, 2).concat(w.reading!.remarks.at(-1)!.slice(4)), [3, "Keep it in a cloth bag.", "new"]); assert.match(plain(), /Proposed wording/);
  v.act("go:words"); h = plain(); assert.ok(h.includes('data-qy="wtake:1:3"')); assert.ok(!h.includes('data-qy="textback:1"')); v.act("wtake:1:3"); h = plain(); assert.ok(!h.includes('data-qy="wtake:1:3"')); assert.match(h, /Used in the text/); v.f["mytext"] = "something"; v.act("textback:1"); assert.ok(v.note && !v.note.ok); v.f["mytext"] = ""; v.act("textback:1"); assert.match(v.f["mytext"]!, /mill in Musanze/); assert.equal(q.followed(w.site).length > 0, true);
});
test("a change for some days only, one pattern for many titles, and one yes for many after a second look", () => {
  const v = make(), w = (v as unknown as { w: ReturnType<typeof qsWorld> }).w, q = w.live, S = w.site, at = `https://${S}`, clean = (): string => v.draw().replace(/[\u2066-\u2069]/g, ""); const day = (n: number): string => new Date(Date.parse(w.today) + n * 86_400_000).toISOString().slice(0, 10); q.fixes.clear();
  const made = q.draftFix("Joel", { site: S, page: `${at}/rye`, check: "title", before: "Rye", after: "Sale" }) as { id: string }; v.act("go:approve"); v.act(`yes:${made.id}`); assert.ok(clean().includes(W["qy_dpl"]!)); v.f[`lfrom_${made.id}`] = day(4); v.f[`lto_${made.id}`] = day(2); v.act(`live:${made.id}`); assert.equal(q.fixes.get(made.id)!.state, "approved"); assert.ok(v.note!.text.includes(w.today)); v.f[`lfrom_${made.id}`] = day(2); v.f[`lto_${made.id}`] = day(4); v.act(`live:${made.id}`);
  const f = q.fixes.get(made.id)!; assert.deepEqual([f.state, f.from, f.until], ["live", day(2), day(4)]); assert.ok(clean().includes(W["qy_dpl_wait"]!.replace("{d}", day(2)))); assert.deepEqual(q.changes.at(-1)!.data, { site: S, page: `${at}/rye`, check: "title", to: "live", reason: null, from: day(2), until: day(4) }); f.from = null; f.until = day(-1); assert.equal(q.openFix(f.page, "title"), null); assert.ok(clean().includes(W["qy_dpl_over"]!.replace("{d}", day(-1))));
  // By hand: every readable page with a main heading gets "Heading | Shop"; one without a heading is left out.
  v.who = "Joel"; v.act("go:approve"); v.f["papat"] = "Our shop"; v.act("patsee"); assert.equal(v.note!.ok, false); const ok = w.pages.filter((p) => p.status === 200 && !p.hops && p.h1.trim()), none = w.pages.filter((p) => p.status === 200 && !p.hops && !p.h1.trim()).length; v.f["papat"] = " [h]  | Ama's Bread "; v.act("patsee"); assert.ok(clean().includes(W["qy_dpa_go"]!.replace("{n}", String(ok.length)))); if (none) assert.ok(clean().includes(W["qy_dpa_out"]!.replace("{n}", String(none)))); v.act("patgo");
  const l = [...q.fixes.values()].filter((x) => x.state === "draft" && x.check === "title"); assert.equal(l.length, ok.length); assert.deepEqual(new Set(l.map((x) => x.after)), new Set(ok.map((p) => `${p.h1.trim()} | Ama's Bread`))); assert.ok(l.length > 2); assert.ok(!v.draw().includes('data-qy="manyyes:title"'), "never the one who wrote them");
  v.act("who:Ama"); v.act("go:approve"); v.act("manyyes:title"); assert.ok(clean().includes(W["qy_dpb_sure"]!.replace("{n}", String(l.length)))); v.act("manyno"); assert.ok(l.every((x) => x.state === "draft")); v.act("manyyes:title"); v.act("manygo"); assert.ok(l.every((x) => x.state === "approved" && x.approved_by === "Ama")); v.act("manylive:title"); v.act("manygo"); assert.ok(l.every((x) => x.state === "live"));
});
test("one list of what to do for AI answers: a robot kept out first, then by answers, last what has no number; each opens its card", () => {
  const v = make(), w = (v as unknown as { w: ReturnType<typeof qsWorld> }).w, R = w.ai.result, X = v as unknown as { firstForAi(): { name: string; text: string; page: string; card: string; n: number; plan?: string }[]; finds: { id: string; group: string; level: string; page: string; count: number; part?: string }[] }; const clean = (x: string): string => x.replace(/[\u2066-\u2069]/g, "");
  // By hand: Lost one asked 3 times; Behind 5 against 1, so 4 answers; 2 answers without the own website; /cakes from 6 down to 1, so 5; /rye high in search, no number. A question in both lists stands once.
  R.lost = [{ question: "Lost one?", asked: 3, n: 2, rivals: ["Nook"] }]; R.behind = [{ question: "Behind?", mine: 1, asked: 6, ahead: [["Nook", 5], ["Oven", 2]] }, { question: "Lost one?", mine: 0, asked: 3, ahead: [["Nook", 2]] }]; R.bare = { n: 2, of: 9, by: [] }; R.fades = { asked: [10, 10], rows: [["/cakes", 1, 6], ["/up", 3, 3]] }; R.unused = { all: 1, high: 1, rows: [["/rye", "rye bread", 30]] };
  const l = X.firstForAi(), rest = l.filter((x) => x.card && x.card !== "qy_wrong"); assert.deepEqual(rest.map((x) => [clean(x.name), x.n]), [["/cakes", 5], ["Behind?", 4], ["Lost one?", 3], [W["qy_xb"], 2], ["/rye", 0]]); assert.equal(l.filter((x) => clean(x.name) === "Lost one?")[0]!.plan, "Lost one?");
  const shut = l.findIndex((x) => x.page === "site"), first = l.findIndex((x) => x.page === "answers"); assert.ok(shut < first); v.act("go:answers"); const h = v.draw(); assert.ok(clean(h).includes(W["qy_adf"]!)); v.act("planask:Lost one?"); assert.ok(!X.firstForAi().some((x) => x.plan)); const at = X.firstForAi().findIndex((x) => x.card === "qy_yg"); v.act("go:home"); v.act(`aidogo:${at}`); assert.equal((v as unknown as { page: string }).page, "answers"); assert.equal(v.jumped, W["qy_yg"]);
  assert.ok(clean(JSON.stringify(v.doc("en", "ltr"))).includes(W["qy_adf"]!)); v.act("worktask:aido"); assert.equal(v.note!.text, W["qy_said_task"]); assert.ok(!v.draw().includes('data-qy="worktask:aido"')); for (const k of ["lost", "behind", "bare", "fades", "unused"] as const) delete R[k]; assert.deepEqual(X.firstForAi().filter((x) => x.card && x.card !== "qy_wrong"), []);
});
test("one question in several own groups, in the comma of any script", () => {
  assert.deepEqual(qyAskGroups(" Bread ,  Big  loaves، Bread、x，,1,2,3"), ["Bread", "Big loaves", "x", "1", "2"]); assert.deepEqual(qyAskGroups(undefined), []); const w = qsWorld(1_798_200_000), q = w.live, S = w.site, [a, b] = q.questions(S).map((x) => x.question) as [string, string];
  assert.ok(q.askGroup("Ama", S, a, "Kigali,Bread").ok); assert.equal(q.questions(S).find((x) => x.question === a)!.group, "Kigali, Bread"); const had = new Set(q.questions(S).flatMap((x) => qyAskGroups(x.group))).size; assert.ok(q.askGroup("Ama", S, b, "Bread").ok); assert.ok(had >= 2);
  for (const x of q.questions(S)) q.askGroup("Ama", S, x.question, ""); const l = q.addQuestions("Ama", S, [0, 1, 2, 3, 4].map((i) => `More ${i}?`), null); assert.ok(l.ok); const most = QUERY_REG.answers.groups_max; [0, 1, 2, 3, 4].forEach((i) => assert.equal(q.askGroup("Ama", S, `More ${i}?`, [0, 1, 2, 3, 4].map((j) => `g${i}${j}`).join()).ok, 5 * (i + 1) <= most));
});
test("how strongly each business is named, and which parts of a rival's website bring its words", () => {
  const v = make(), w = (v as unknown as { w: ReturnType<typeof qsWorld> }).w, q = w.live, S = w.site, all = (): string => v.draw().replace(/[\u2066-\u2069]/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " "); v.act("go:answers");
  assert.match(all(), /40 answers of the last 90 days.*?My website The only name: 6 · First of several: 12 · One of several: 7 · With a negative word: 2 · Not named: 13 /); for (const r of w.ai.result.roles!.rows) assert.equal(r.slice(1).reduce((a: number, b) => a + (b as number), 0), 40, "the five add up to all");
  // By hand: /shop has rye (place 3, 200) and oats (place 12, 50); /blog/a only one word, so it is not a part; an address and a path are the same part.
  const me = (v as unknown as { who: string }).who, r = q.rivals(S)[0]!; assert.ok(q.bringRivalWords(me, S, r, [["rye", 200, 3, `https://${r}/shop/rye`], ["oats", 50, 12, "/shop?x=oats"], ["tips", 900, 1, `${r}/blog/a`], ["no page", 5, 1]]).ok); v.act("go:links"); v.act(`onerival:${r}`);
  assert.match(all(), /Parts of its website that bring its words \/shop Words: 2\. In the first ten: 1\. Their searches together: 250\./); assert.ok(!/Parts of its website that bring its words [^]*?\/blog Words/.test(all()));
});
test("a sentence of an own page is changed, seen before and after, and waits for somebody's yes", () => {
  const v = make(), w = (v as unknown as { w: ReturnType<typeof qsWorld> }).w, q = w.live, S = w.site, box = (v as unknown as { f: Record<string, string> }).f, h = (): string => v.draw().replace(/[\u2066-\u2069]/g, "").split("<h2>Change a sentence on your page")[1]?.split("</section>")[0] ?? ""; v.act("go:approve");
  assert.match(h(), /Take the text from this page/); v.act("lines"); assert.match(h(), /The first loaves are ready at six\./); const at = (say: string): number => Number(new RegExp(`data-qy="lineat:(\\d+)" aria-label="Change: ${say}`).exec(h())![1]);
  v.act(`lineat:${at("The first loaves")}`); box["linenew"] = "  The first loaves are  ready at five. "; v.act("linetake"); v.act(`lineat:${at("You can also")}`); box["linenew"] = ""; v.act("linetake"); assert.match(h(), /<del dir="auto">The first loaves are ready at six\.<\/del><ins dir="auto">The first loaves are ready at five\.<\/ins>/); assert.match(h(), /<ins dir="auto">–<\/ins>/);
  v.act("linego"); const f = [...q.fixes.values()].at(-1)!; assert.deepEqual([f.check, f.state, JSON.parse(f.after)], ["text", "draft", [["The first loaves are ready at six.", "The first loaves are ready at five."], ["You can also call us or come by.", ""]]]); assert.match(v.draw(), /Sentences on the page/);
  // By hand: once live, a second change keeps the first words as the sign, and taking the old words back leaves only the other sentence.
  const me = (v as unknown as { who: string }).who, all = q.fixes.get(f.id)!; all.state = "live"; all.live_at = 1; assert.ok(q.textFix(me, S, f.page, [["The first loaves are ready at five.", "The first loaves are ready at four."]]).ok); const g = [...q.fixes.values()].at(-1)!; assert.deepEqual(JSON.parse(g.after)[0], ["The first loaves are ready at six.", "The first loaves are ready at four."]); assert.equal(g.before, f.after);
  g.state = "refused"; assert.ok(q.textFix(me, S, f.page, [["The first loaves are ready at five.", "The first loaves are ready at six."]]).ok); assert.deepEqual(JSON.parse([...q.fixes.values()].at(-1)!.after), [["You can also call us or come by.", ""]]);
});
test("who is named beside whose website is the source, and own labels beside rivals", () => {
  const v = make(), w = (v as unknown as { w: ReturnType<typeof qsWorld> }).w, q = w.live, S = w.site, card = (h: string): string => v.draw().replace(/[\u2066-\u2069]/g, "").split(`<h2>${h}`)[1]?.split("</section>")[0]?.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ") ?? "";
  v.act("go:answers"); const a = card("Who is named, and whose website is the source"); assert.match(a, /My website Named: In 9 of 15 answers · Own website as a source: In 5 of 15 answers · Other websites behind these answers: city-news\.example \(4\), forum\.example \(3\)/); assert.match(a, /Oven House Named: In 3 of 15 answers · Own website as a source: In 0 of 15/);
  w.ai.result.cites = null; assert.equal(card("Who is named, and whose website is the source"), "", "nothing under five answers");
  // By hand: of the words with one label, a rival counts only where its place and the own one are both known, so moving it from 1 to 90 turns "higher" into "lower".
  v.act("go:ranks"); const r = q.rivals(S)[0]!, tag = "By hand", at = (v as unknown as { tracked(): { word: string; now: number | null }[] }).tracked().filter((x) => x.now).map((x) => x.word), word = at[0]!, who = (v as unknown as { who: string }).who;
  assert.ok(q.tag(who, S, word, tag, true).ok); q.bringRivalWords(who, S, r, [[word, 100, 1], ["a word nobody follows", 10, 1]]); const one = (): string => card("Your labels beside your rivals").split("By hand ")[1]?.slice(0, 80) ?? "";
  const first = one(); q.bringRivalWords(who, S, r, [[word, 100, 90]]); assert.match(one(), /higher than you for 0, lower for 1/); q.bringRivalWords(who, S, r, [[word, 100, null]]); assert.equal(one(), "", "a place nobody knows says nothing"); assert.match(first, /for [01], lower for [01]/);
});
test("a topic in search and in AI answers beside each other, and round numbers of visits", () => {
  const v = make(), w = (v as unknown as { w: ReturnType<typeof qsWorld> }).w, q = w.live, S = w.site, plain = (): string => v.draw().replace(/[\u2066-\u2069]/g, ""); v.act("go:answers"); const card = (): string => plain().split("Your topics in search and in AI answers")[1]!.split("</section>")[0]!.replace(/<[^>]+>/g, " ").replace(/\s+/g, " "); // By hand: only "Where can I buy rye bread in Kigali?" was asked (16 times, 11 name the business); "How much is rye bread in Kigali?" waits; places 1.2 on average.
  assert.match(card(), /Bestseller Average place: 19 .*No question for AI assistants about it yet/); assert.match(card(), /Loaves Average place: 1\.2 .*Visits: 402\. Before: 351\. · AI answers that name you: 11 of 16 · Questions: 2/);
  assert.equal(q.tag("Ama", S, "birthday cake kigali", "Bestseller", false).ok, true); assert.doesNotMatch(card(), /Bestseller/, "a label nothing carries is no topic");
  v.act("go:home"); v.act("all:qy_nw"); assert.match(plain(), /1000 visits in 28 days/); assert.doesNotMatch(plain(), /500 visits in 28 days/); v.act("go:visitors"); const r = plain().split("Round numbers you reached")[1]!; assert.match(r, /1000 visits in 28 days/); assert.match(r, /250 visits from search in 28 days/); assert.match(r, /or before/);
});
test("what people look for on a kind of page, a question that rests, and the text as a file", () => {
  const v = make(), w = (v as unknown as { w: ReturnType<typeof qsWorld> }).w, q = w.live, S = w.site, plain = (): string => v.draw().replace(/[\u2066-\u2069]/g, ""); v.f["ppword"] = "rye bread"; v.act("go:words"); let h = plain();
  assert.match(h, /What people look for on this kind of page: One product/, "three of the four pages read say they are a product"); assert.match(h, /What it is made of, size and weight/); assert.match(h, /Whether you have it now, delivery and returns/);
  v.f["ppkind"] = "compare"; h = plain(); assert.match(h, /this kind of page: Comparison/); assert.match(h, /A table with the differences/); v.f["ppword"] = "a word without a plan"; assert.match(plain(), /this kind of page: Comparison/, "a chosen kind helps before any page is read"); v.f["ppword"] = "rye bread"; v.f["ppkind"] = "none"; assert.doesNotMatch(plain(), /What people look for on this kind/);
  const x = q.questions(S)[0]!.question; assert.equal(q.askEvery("Ama", S, x, 5).ok, false); assert.equal(q.askEvery("Ama", S, x, QUERY_REG.answers.paused).ok, true); v.act("go:answers"); assert.match(plain(), /Not asked for now, answers stay/);
  const b = qyTextBlocks("# Rye <b>bread</b>\n\nPrices:\nA loaf costs 3*200.\n1. Fresh\n## Order\nCall us", ["prices"]); assert.deepEqual(b.map((y) => y[0]), ["h1", "h2", "p", "p", "h2", "p"]);
  const html = qyTextFile(b, "html", "en", "ltr"); assert.match(html, /<title>Rye &lt;b&gt;bread&lt;\/b&gt;<\/title>/); assert.ok(!html.includes("<b>")); assert.match(html, /<h2>Prices<\/h2>\n<p>A loaf costs 3\*200\.<\/p>/); assert.match(qyTextFile(b, "html", "ar", "rtl"), /<html lang="ar" dir="rtl">/);
  assert.equal(qyTextFile(b, "md", "en", "ltr"), "# Rye \\<b\\>bread\\</b\\>\n\n## Prices\n\nA loaf costs 3\\*200.\n\n1\\. Fresh\n\n## Order\n\nCall us\n"); assert.equal(qyTextFile(b, "txt", "en", "ltr").split("\n\n")[1], "Prices");
  v.act("go:words"); assert.ok(!plain().includes('data-qy="save:text:html"')); v.f["mytext"] = "One line"; assert.ok(plain().includes('data-qy="save:text:html"'));
});
test("own groups and pages high in search beside AI answers, one question for several places, and an earlier day of the map", () => {
  const v = make(), w = (v as unknown as { w: ReturnType<typeof qsWorld> }).w, q = w.live, S = w.site, plain = (): string => v.draw().replace(/[\u2066-\u2069]/g, ""), box = (): string | undefined => (v.note as { box?: string } | null)?.box; v.act("go:answers"); let h = plain();
  assert.match(h, /Your own groups of pages in AI answers/); assert.match(h, /In 5 of 15 answers/); assert.match(h, /birthday cake kigali · Place 9/);
  v.f["pqask"] = "Where can I buy bread?"; v.act("qplaces"); assert.equal(box(), "pqask"); v.f["pqask"] = "Where can I buy bread in ...?"; v.f["pqlist"] = " "; v.act("qplaces"); assert.equal(box(), "pqlist");
  v.f["pqlist"] = Array.from({ length: 21 }, (_, i) => `P${i}`).join("\n"); v.act("qplaces"); assert.equal(box(), "pqlist"); assert.equal(q.questions(S).some((x) => x.group === "P1"), false, "nothing is asked half");
  v.f["pqlist"] = "Kigali\n Huye \nKigali"; v.act("qplaces"); assert.equal(v.note?.ok, true); assert.deepEqual(q.questions(S).filter((x) => ["Kigali", "Huye"].includes(x.group ?? "")).map((x) => [x.question, x.group]), [["Where can I buy bread in Kigali?", "Kigali"], ["Where can I buy bread in Huye?", "Huye"]]); assert.equal(v.f["pqask"], "");
  v.act("go:ranks"); h = plain(); assert.match(h, /Compare with an earlier day/); assert.doesNotMatch(h, /▲ higher than/); const day = w.near!.words[0]!.branches[0]!.older![0]![0]; v.f["nbday"] = day; h = plain(); assert.ok(h.includes(`▲ higher than on ${day}, ▼ lower`)); assert.match(h, /<td class="[a-z ]*">\d+ [▲▼]<\/td>/);
});
test("who stands at each spot around a branch, and another business's spots beside", () => {
  const v = make(), w = (v as unknown as { w: ReturnType<typeof qsWorld> }).w, plain = (): string => v.draw().replace(/[\u2066-\u2069]/g, ""); v.act("go:ranks"); assert.doesNotMatch(plain(), /Tap a spot/); v.act("nswho"); let h = plain(); assert.match(h, /Tap a spot/); assert.equal((h.match(/data-qy="nsat:/g) ?? []).length, 49);
  assert.match(h, /Row 4 from the north, spot 4 from the west/); const b = w.near!.words[0]!.branches[0]!, first = (x: string): string[] => [...x.split("Row ").at(-1)!.split("</ol>")[0]!.matchAll(/<b>([^<]+)<\/b>/g)].map((m) => m[1]!); assert.equal(first(h.slice(h.indexOf("Tap a spot")))[b.spots[24]! - 1], "Station Road");
  v.act("nsat:0"); h = plain(); assert.match(h, /aria-pressed="true" aria-label="Row 1 from the north, spot 1 from the west: 5"/); v.f["nsriv"] = "1"; h = plain(); assert.ok(h.includes('aria-label="Sunrise Bakery: Spot by spot, north at the top"'));
  v.f["nspick"] = `Old Market:${w.near!.words[0]!.word}`; v.act("nswho"); assert.match(plain(), /<h3>Old Market · /); assert.equal(v.f["nsriv"], "", "another branch begins anew");
});
test("own pages in search and in AI answers, one group for chosen days, and what people who find a page want", () => {
  const v = make(), w = (v as unknown as { w: ReturnType<typeof qsWorld> }).w, plain = (): string => v.draw().replace(/[\u2066-\u2069]/g, ""); v.act("go:answers"); let h = plain();
  assert.match(h, /High in search, and used by AI assistants<\/span><b>2<\/b><i style="inline-size:29%/, "2 of 7 pages"); assert.match(h, /<b>\/order<\/b><span>Answers: 2 · order bread online · Place 18</);
  const q = w.live.questions(w.site)[0]!.question; assert.ok(w.live.askGroup("Ama", w.site, q, "Kimironko").ok); v.f["aufrom"] = "2026-12-01"; v.f["auto"] = "2026-12-28"; v.f["augrp"] = "Kimironko"; v.act("aidays"); h = plain(); assert.match(h, / · Kimironko<\/p><p>In 2 of 5 answers/); v.f["augrp"] = ""; v.act("aidays"); assert.match(plain(), /In 7 of 12 answers/);
  v.act("onepage:/rye"); h = plain(); assert.match(h, /What people who find this page want/); const part = h.slice(h.indexOf("What people who find this page want")).split("</ul>")[0]!; assert.equal([...part.matchAll(/(\d+)%/g)].reduce((a, m) => a + Number(m[1]), 0), 100, "the parts make the whole");
});
test("before and after one page, by hand", () => {
  const v = make(), w = (v as unknown as { w: ReturnType<typeof qsWorld> }).w, plain = (): string => v.draw().replace(/[\u2066-\u2069]/g, ""); w.live.ways = () => [{ from: "/", to: "/rye", n: 30 }, { from: "/cakes", to: "/rye", n: 10 }, { from: "/rye", to: "/order", n: 12 }, { from: "/rye", to: "/x", n: 4 }, { from: "/", to: "/cakes", n: 9 }];
  v.act("go:visitors"); let h = plain(), part = h.slice(h.indexOf("Before and after one page")); assert.match(part, /Where they came from<\/h3><ul class="qv-bars"><li><span>\/<\/span><b>30 · 75%<\/b>.*?<span>\/cakes<\/span><b>10 · 25%/); assert.match(part, /Where people go next<\/h3><ul class="qv-bars"><li><span>\/order<\/span><b>12 · 75%<\/b><i[^>]*><\/i><\/li><\/ul>/, "/x has too few people to be told");
  v.f["erpage"] = "/cakes"; h = plain(); part = h.slice(h.indexOf("Before and after one page")); assert.match(part, /<span>\/<\/span><b>9 · 100%<\/b>[\s\S]*?Where people go next<\/h3><ul class="qv-bars"><li><span>\/rye<\/span><b>10 · 100%/);
});
test("kinds of pages assistants use, read for one question, and a page planned for it", () => {
  const v = make(), plain = (): string => v.draw().replace(/[\u2066-\u2069]/g, ""), part = (): string => { const h = plain(), i = h.indexOf("Kinds of pages that assistants use"); return h.slice(i, i + 3500); }; v.act("go:answers"); assert.match(part(), /<span>One product<\/span><b>1<\/b><i style="inline-size:100%/, "one of the five was read for a word already"); assert.match(part(), /Not read yet: 4/); assert.doesNotMatch(part().split("</section>")[0]!, /Plan a page that answers/);
  v.act("etread"); const h = part(); assert.match(h, /Not read yet: 2/, "three pages belong to the question"); assert.match(h, /<span>List of products<\/span><b>1<\/b><i style="inline-size:33%/); assert.match(h, /Plan a page that answers this question/);
  v.act("etplan"); const w = plain(); assert.match(w, /<option value="where can i buy rye bread in kigali" selected>/); assert.match(w, /prices · on 3 pages/, "the plan is made from the pages the assistants use");
});
test("Google's own file about AI answers: read in any language, the usual report refused by name, pages often shown and seldom clicked", async () => {
  const S = "amas-bread.example", f = (...l: string[]): string => l.join("\n");
  assert.deepEqual(qyReadSeen(f("Top pages,Clicks,Impressions,CTR", `https://${S}/rye,24,860,2.79%`, `https://www.${S}/cakes?x=1,3,610,0.49%`, "https://other.example/a,1,10,10%", `https://${S}/odd,9,10,20%`, `https://${S}/more,11,10,110%`), S), { kind: "gpage", day: null, rows: [["/rye", 860, 24], ["/cakes", 610, 3]], out: 3 }, "another website, a rate that does not fit and more clicks than times shown are left out");
  assert.deepEqual(qyReadSeen(f("Datum;Klicks;Impressionen;CTR", "2026-12-01;1;50;2 %", "2026-12-02;0;45;0 %"), S), { kind: "gday", day: "2026-12-02", rows: [["2026-12-02", 45, 0], ["2026-12-01", 50, 1]], out: 0 }); assert.deepEqual(qyReadSeen(f("人気のページ,クリック数,表示回数,CTR", `https://${S}/,"1,200","24,000",5%`), S), { kind: "gpage", day: null, rows: [["/", 24_000, 1_200]], out: 0 });
  assert.deepEqual(qyReadSeen(f("Date,Impressions", "2026-11-01,7"), S), { kind: "gday", day: "2026-11-01", rows: [["2026-11-01", 7, null]], out: 0 }, "before December 2026 there were no clicks in it"); assert.equal(qyReadSeen(f("Top pages,Clicks,Impressions,CTR,Position", `https://${S}/rye,24,860,2.79%,4.1`), S), "usual"); assert.equal(qyReadSeen("a,b\n1,2", S), null);
  const v = make(), w = (v as unknown as { w: ReturnType<typeof qsWorld> }).w, plain = (): string => v.draw().replace(/[\u2066-\u2069]/g, ""), part = (): string => { const h = plain(), i = h.indexOf("Your pages in Google's AI answers"); return h.slice(i, h.indexOf("</section>", i)); }; v.act("go:answers"); const h = part();
  assert.match(h, /Shown: 2940 · Clicks: 57 \(1\.9%\)/, "28 days by hand: 4 weeks of 90 to 120 = 735 each; clicks 3, 2, 1 nine times and 3"); assert.match(h, /The 28 days before that<\/b><span>Shown: 2296 · Clicks: 42 \(1\.8%\)/); assert.match(h, /<li class="qv-row qv-find"><span class="qv-main"><b>\/cakes<\/b><span>Shown: 610 · Clicks: 3 \(0\.5%\) · [^<]*Often shown, seldom clicked/, "first in the list"); assert.equal((h.match(/seldom clicked/g) ?? []).length, 1);
  await v.file(new TextEncoder().encode(f("Top pages,Clicks,Impressions,CTR,Position", `https://${w.site}/rye,24,860,2.79%,4.1`)), "seen"); assert.match(v.note!.text, /usual report with places/); await v.file(new TextEncoder().encode(f("Date,Clicks,Impressions,CTR", `${w.today},5,100,5%`)), "seen"); assert.equal(v.note!.ok, true, v.note!.text); assert.equal(w.live.cites(w.site).find((x) => x.kind === "gday")!.rows[0]![1], 100); assert.ok(w.live.cites(w.site).some((x) => x.kind === "search"), "Microsoft's stay as they are");
});
test("Google's file by countries and devices in the reader's own language, and the words assistants use for a question", () => {
  const S = "amas-bread.example", f = (...l: string[]): string => l.join("\n");
  assert.deepEqual(qyReadSeen(f("Pays,Clics,Impressions,CTR", "Rwanda,48,2310,2.08%", "États-Unis,1,50,2%", "Région inconnue,0,3,0%"), S), { kind: "gland", day: null, rows: [["RW", 2310, 48], ["US", 50, 1], ["ZZ", 3, 0]], out: 0 });
  assert.deepEqual(qyReadSeen(f("Gerät;Klicks;Impressionen;CTR", "Mobil;41;2260;1,81 %", "Computer;17;610;2,79 %", "Tablet;2;70;2,86 %"), S), { kind: "gdev", day: null, rows: [["phone", 2260, 41], ["computer", 610, 17], ["tablet", 70, 2]], out: 0 }); assert.deepEqual((qyReadSeen(f("デバイス,クリック数,表示回数,CTR", "モバイル,1,100,1%", "パソコン,1,50,2%"), S) as { rows: unknown }).rows, [["phone", 100, 1], ["computer", 50, 1]]);
  assert.deepEqual((qyReadSeen(f("Country,Clicks,Impressions,CTR", "Japan,1,100,1%"), S) as { kind: string }).kind, "gland", "one country is still a country");
  const v = make(), plain = (): string => v.draw().replace(/[\u2066-\u2069]/g, ""); v.act("go:answers"); let h = plain(); h = h.slice(h.indexOf("Your pages in Google's AI answers")); assert.match(h, /Countries<\/h3>.*?<b>(RW|Rwanda)<\/b><span>Shown: 2310 · Clicks: 48 \(2\.1%\)/s); assert.match(h, /What they use<\/h3>.*?<b>Phone<\/b><span>Shown: 2260/s);
  assert.doesNotMatch(plain(), /Words assistants use for this question/); v.act("xaread"); assert.match(plain(), /Words assistants use for this question<\/h3><p class="qv-sub">From at least 3 answers[^<]*<\/p>.*?<b>opening hours<\/b><span>In 4 of 5 answers · Not on your page \/rye<.*?<b>fresh<\/b><span>In 4 of 5 answers · On your page \/rye</s);
});

test("a question a person typed is kept for the whole team and answered anew each time", () => {
  const v = make(), q = (v as unknown as { w: ReturnType<typeof qsWorld> }).w.live; v.act("who:Ama"); v.act("go:home"); v.f["ask"] = W["qy_ask_visits"]!; v.act("ask"); assert.ok(v.draw().includes('data-qy="askkeep"')); v.act("askkeep"); assert.deepEqual(q.views(q.sites.keys().next().value!).filter((x) => x.list === "ask").map((x) => x.set), [{ ask: W["qy_ask_visits"]! }]);
  assert.ok(!v.draw().includes('data-qy="askkeep"'), "kept once"); v.act("who:Joel"); v.act("go:home"); v.f["ask"] = ""; const b = /data-qy="(askgo:\d+)"/.exec(v.draw()); assert.ok(b); v.act(b[1]!); assert.equal(v.f["ask"], W["qy_ask_visits"]); assert.ok(v.draw().includes('class="qv-ans"')); v.act("who:Ama"); v.act("go:home"); v.act(b[1]!.replace("askgo", "viewout")); assert.ok(!v.draw().includes("askgo:"));
});

test("what to do at each website assistants use, and what ChatGPT says about the business", () => {
  assert.deepEqual(qyReadChat("1,200", "17", "Fresh bread in Kigali; 58\n\nTop 10 cakes 22"), [["*", 1200, 17], ["Fresh bread in Kigali", 58, null], ["Top 10 cakes", 22, null]]); for (const [a, b, c] of [["x", "1", ""], ["1", "", ""], ["1", "1", "Bread"], ["1", "1", "a@b.example 4"]] as const) assert.equal(qyReadChat(a, b, c), null);
  const v = make(), w = (v as unknown as { w: ReturnType<typeof qsWorld> }).w, q = w.live; v.act("who:Ama"); v.act("go:answers"); const html = v.draw(); assert.ok(html.includes(W["qy_sra_links"]!)); assert.ok(html.includes(W["qy_sch_row"]!.replace("{a}", "130").replace("{b}", "17"))); assert.ok(html.includes("58")); 
  w.ai.result.cited.push({ name: "oven-notes.example", n: 6 }); assert.ok(v.draw().includes(W["qy_sra_ask"]!)); v.act("srcwish:oven-notes.example"); assert.ok(q.wishes(w.site).some((x) => x.host === "oven-notes.example")); assert.ok(v.draw().includes(W["qy_sra_noted"]!));
  v.f["schm"] = "few"; v.act("chatkeep"); assert.equal(v.note!.box, "schm"); v.f["schm"] = "150"; v.f["schc"] = "20"; v.f["scht"] = "Rye bread; 9"; v.act("chatkeep"); assert.equal(v.note!.ok, true); assert.deepEqual(q.cites(w.site).find((x) => x.kind === "chat")!.rows, [["*", 150, 20], ["Rye bread", 9, null]]);
});
