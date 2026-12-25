/** A person's own websites, words and files in LynkQuery, and a finding that becomes a LynkProj task. Figures worked by hand. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { QY_ASKS, qyAsk } from "../src/queryask.js";
import { qyLostSites, qyReadLinks, qyWouldWin } from "../src/queryown.js";
import { qyCarries, qyNamed, qyWrongDesk } from "../src/querydesk.js";
import { qyOldPages } from "../src/querycontent.js";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { qyFinish, qyInsidePage, qyJob, qyKeep } from "../src/queryrun.js";
import { qyTopPages, qyWhatChanged } from "../src/querynews.js";
import { qyDraftCheck, qyHard, qyWants } from "../src/queryhard.js";
import { qyOldDay, qyReadHistory, qyTrails } from "../src/queryhist.js";
import { qyFindTable, qyOpenFile, qyReadTable } from "../src/queryfile.js";
import { qyFault, qyNorm } from "../src/querywords.js";
import { QueryView } from "../src/queryview.js";
import { LiveQuery, qyGoalState } from "../src/querylive.js";
import { qsWorld } from "../src/querysample.js";

const W = Object.assign({}, ...["query", "querychecks", "emulators/query-app"].map((n) => JSON.parse(readFileSync(new URL(`../../../web/${n}/strings.en.json`, import.meta.url), "utf8")))) as Record<string, string>;
const make = (): { v: QueryView; w: ReturnType<typeof qsWorld> } => { const w = qsWorld(Date.UTC(2026, 11, 25) / 1000); return { w, v: new QueryView({ t: (k, x = {}) => { assert.ok(k in W, k); return W[k]!.replace(/\{(\w+)\}/g, (_, n: string) => String(x[n])); }, num: String, money: (n) => `$${n}`, day: (d) => d }, w) }; };
const PLANNER = "Keyword Stats 2026-12-25 at 10_00_00\nDecember 1, 2025 - November 30, 2026\nKeyword\tCurrency\tAvg. monthly searches\tCompetition\nmandazi kigali\tRWF\t1,300\tLow\nRye Bread\tRWF\t1100\tLow\n\nrye bread\tRWF\t1100\tLow\nrye bread\tRWF\t900\tLow\nama@shop.example\tRWF\t50\tLow\nsamosa\tRWF\t10 – 100\tLow\n";

test("a Keyword Planner file: the lines above the table are skipped, the columns are found, every row is accounted for with its line", () => {
  const t = qyFindTable(PLANNER)!; assert.deepEqual([t.head[t.word], t.head[t.count]], ["Keyword", "Avg. monthly searches"]);
  const r = qyReadTable(t); assert.deepEqual([...r.good], [["mandazi kigali", 1300], ["rye bread", 1100]]);
  assert.deepEqual(r.out, [{ at: 7, why: "repeat" }, { at: 8, why: "two" }, { at: 9, why: "private" }, { at: 10, why: "number" }]);
  assert.equal(r.rows, r.good.size + r.out.length);   // 6 rows: 2 used, 4 left out
});
test("other shapes: semicolons with 1.300, no heading, two-byte text; pictures, prose and decimals are refused", async () => {
  assert.deepEqual([...qyReadTable(qyFindTable("Mot;Recherches\npain;1.300\ngâteau;20")!).good], [["pain", 1300], ["gâteau", 20]]);
  assert.deepEqual([...qyReadTable(qyFindTable("bread,10\ncake,20")!).good], [["bread", 10], ["cake", 20]]);
  const s = "Keyword\tSearches\npain\t10", b = new Uint8Array(2 + s.length * 2); b.set([0xff, 0xfe]); [...s].forEach((c, i) => { b[2 + i * 2] = c.charCodeAt(0); }); assert.equal((await qyOpenFile(b) as string).replace(/^\ufeff/, ""), s);
  assert.equal(await qyOpenFile(new Uint8Array([0x89, 0x50, 0, 1])), null); assert.equal(qyFindTable("just words"), null); assert.equal(qyFindTable("a,b\nbread,cake"), null); assert.equal(qyFindTable(""), null);
  assert.equal(qyReadTable(qyFindTable("w,n\nbread,10\ncake,1.5")!).out[0]!.why, "number");
});
test("the file's figures join the Words page beside LynkOmni's own, once", () => {
  const { v, w } = make(), had = w.words.length; v.act("go:setup"); v.f["rows"] = PLANNER; v.act("rows"); assert.match(v.draw(), /qy|bring/); v.act("bring");
  assert.equal(v.note!.text, "Words brought in: 2. You see them on the Words page."); assert.equal(w.words.length, had + 1);
  const rye = w.words.find((x) => x.word === "rye bread")!.figs; assert.deepEqual(rye.map((f) => [f.source, f.value]), [["lynkomni_searches", 900], ["planner_file", 1100]]);
  v.act("go:words"); assert.ok(v.draw().includes("mandazi kigali")); v.act("go:ranks"); assert.ok(!v.draw().includes("<b>mandazi kigali</b>"));   // not followed, so no place is claimed
});
test("websites and words: added once, faults say why, followed words appear with no data", () => {
  const { v, w } = make(), say = (field: string, x: string, act: string): string => { v.f[field] = x; v.act(act); return v.note!.text; }; v.act("go:setup");
  assert.equal(say("site", "not a site", "site"), W["qy_why_bad_address"]); assert.equal(say("site", "https://amas-bread.example/x", "site"), W["qy_why_already_done"]); assert.equal(say("site", "ama-cafe.example", "site"), W["qy_said_site"]); assert.ok(v.draw().includes(W["qy_site_new"]!));
  assert.equal(say("follow", "  \n", "follow"), W["qy_why_words"]); assert.equal(say("follow", "Mandazi\nrye bread\nmandazi", "follow"), "New words you follow: 1. No room on your plan for: 0."); v.act("go:ranks"); assert.ok(v.draw().includes("mandazi"));
  w.live.setPlan("free"); assert.equal(say("site", "third.example", "site"), W["qy_why_plan_limit"]);
  const evil = `"><img src=x>`; for (const k of ["site", "follow", "rows"]) v.f[k] = evil; v.act("go:setup"); assert.ok(!v.draw().includes("<img"));
});
test("a finding becomes one task; offline it waits and is made once back online", () => {
  const { v, w } = make(); v.act("go:site"); const id = /data-qy="task:(\d+)"/.exec(v.draw())![1]!; v.act(`task:${id}`); v.act(`task:${id}`); assert.equal(v.note!.text, W["qy_said_task"]); assert.equal(w.told.filter((x) => x.startsWith("task ")).length, 1); assert.ok(v.draw().includes(W["qy_in_task"]!)); assert.ok(!v.draw().includes(`"task:${id}"`));
  const next = /data-qy="task:(\d+)"/.exec(v.draw())![1]!; v.act("line"); v.act(`task:${next}`); v.act(`task:${next}`); assert.equal(v.note!.text, W["qy_waits"]); assert.equal(w.told.filter((x) => x.startsWith("task ")).length, 1); v.act("line"); assert.equal(w.told.filter((x) => x.startsWith("task ")).length, 2);
});
test("people show with their role and are never changed here; each client's website carries its name", () => {
  const { v, w } = make(), say = (act: string): string => { v.act(act); return v.note!.text; }; v.act("go:setup"); const h = v.draw(); for (const [who, role] of [["Ama", "owner"], ["Keza", "staff"], ["Lina", "viewer"]]) assert.ok(h.includes(`<b>${who}</b><span>${role}</span>`)); assert.ok(!/data-qy="(person|out:)/.test(h));
  assert.equal(say("client"), W["qy_why_client"]); v.f["client"] = " Hill Bread "; assert.equal(say("client"), W["qy_said_client"]); v.f["client"] = "hill bread"; assert.equal(say("client"), W["qy_why_client_twice"]);
  v.f["of"] = [...w.live.clients.keys()][0]!; v.f["site"] = "hill-bread.example"; assert.equal(say("site"), W["qy_said_site"]); assert.equal(w.live.sites.get("hill-bread.example")!.client, v.f["of"]);
  v.act("who:Keza"); assert.ok(!v.draw().includes('data-qy="client"')); v.f["client"] = "Other"; assert.equal(say("client"), W["qy_why_not_allowed"]);
});
test("goals: this month's 1,260 visits against 1,500, place 2.1 against 3, and faults", () => {
  const { v, w } = make(), say = (act: string): string => { v.act(act); return v.note!.text; }; let h = v.draw();
  assert.ok(h.includes("Now: 1260. Goal: 1500. Until 2027-03-31.")); assert.ok(h.includes("Now: 2.1. Goal: 3. Until 2027-03-31.")); assert.ok(h.includes(W["qy_goal_reached"]!) && h.includes(W["qy_goal_going"]!));   // 620+210+160+140+90+40 = 1,260
  v.act("go:setup"); for (const bad of ["", "0", "ten", "-5"]) { v.f["target"] = bad; assert.equal(say("goal"), W["qy_why_goal"], bad); }
  v.f["target"] = "1,200"; assert.equal(say("goal"), W["qy_said_goal"]); assert.equal(w.live.goals.size, 2); assert.ok(v.draw().includes("Goal: 1200. Until 2027-01-31."));   // the day shown first is the day that is kept
  v.f["goal"] = "place:birthday cake kigali"; v.f["target"] = "101"; assert.equal(say("goal"), W["qy_why_goal"]);
  v.act("who:Lina"); v.f["target"] = "5"; assert.equal(say("goal"), W["qy_why_not_allowed"]); assert.ok(!v.draw().includes('data-qy="goal"')); v.act("who:Ama"); assert.equal(say(`goalout:${[...w.live.goals.keys()][0]}`), W["qy_said_goal_out"]); assert.equal(w.live.goals.size, 1);
  const g = { id: "g", site: "s", kind: "place" as const, word: "x", target: 3, by_day: "2026-12-31" }; assert.deepEqual([[3, "2027-01-01"], [3.1, "2026-12-31"], [3.1, "2027-01-01"], [null, "2026-12-01"]].map(([n, d]) => qyGoalState(g, n as number | null, d as string)), ["reached", "going", "missed", "no_data"]);
});
test("tools: a move in one step, a change proven or not, and the best months, worked by hand", () => {
  const { v } = make(), say = (act: string): string => { v.act(act); return v.note?.text ?? ""; }; v.act("go:tools"); for (const a of ["mv", "pv", "ss"]) assert.equal(say(a), W["qy_why_tool"]); assert.deepEqual(v.doc("en", "ltr")!.sections.map((x) => x.heading), [W["qy_old"]]);
  v.f["mvold"] = "shop.example/old/birthday-cakes\nhttps://shop.example/xyz\nnot an address"; v.f["mvnew"] = "shop.example/birthday-cakes\nshop.example/bread"; v.act("mv"); let h = v.draw();
  assert.ok(h.includes("Matched: 1. You choose: 1.")); assert.ok(h.includes("https://shop.example/old/birthday-cakes → https://shop.example/birthday-cakes")); assert.ok(h.includes(W["qy_ask_you"]!));
  const rows = (a: (i: number) => string, n = 12): string => Array.from({ length: n }, (_, i) => a(i)).join("\n"); v.f["pva"] = rows((i) => `100; ${128 + (i % 5)}`); v.f["pvb"] = rows((i) => `1,000; ${998 + (i % 5)}`); v.act("pv"); h = v.draw(); assert.ok(h.includes(W["qy_pv_worked"]!), "about 30% more against no change");
  v.f["pva"] = rows(() => "100; 130", 3); v.act("pv"); h = v.draw(); assert.ok(h.includes(W["qy_pv_not_sure"]!) && h.includes("At least 10 pages"));
  v.f["ssin"] = rows((i) => `${2025 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}; ${i % 12 === 11 ? 900 : 100}`, 24); v.act("ss"); h = v.draw(); assert.ok(h.includes("Highest in: 12. Prepare your page in: 10."));
  v.f["ssin"] = "2026-12; 500"; v.act("ss"); assert.ok(v.draw().includes(W["qy_ss_no_data"]!)); assert.equal(v.doc("en", "ltr")!.sections.length, 4);
});
test("a result goes in a chat only to one of the business's clients", () => {
  const { v, w } = make(); v.f["sendway"] = "chat"; v.act("sendopen"); v.f["sendto"] = "a@b.example"; v.act("send"); assert.equal(v.sends.items[0]!.way, "email");   // no client yet, so only email
  v.f["client"] = "Hill Bread"; v.act("client"); v.act("send"); assert.deepEqual([v.sends.items[0]!.way, v.sends.items[0]!.to, v.sends.items[0]!.card, v.sends.items[0]!.state], ["chat", "Hill Bread", "report", "sent"]); assert.equal(w.live.clients.size, 1);
});
test("a word has one form and one fault, the same here and in the cloud (contract/vectors/query-words.v1.json)", () => {
  for (const [raw, form, why] of JSON.parse(readFileSync(new URL("../../../contract/vectors/query-words.v1.json", import.meta.url), "utf8")).words as [string, string | null, string | null][]) { assert.equal(qyFault(raw), why, raw); if (form !== null) assert.equal(qyNorm(raw), form.normalize("NFKC"), raw); }
});
test("each change on the device goes to the cloud once, in order, and waits while offline", () => {
  const { v, w } = make(), q = w.live, from = q.changes.length; assert.ok(q.changes.every((c) => c.state === "accepted")); q.online = false; v.f["site"] = "ama-cafe.example"; v.act("site"); v.f["follow"] = "mandazi"; v.act("follow"); v.f["client"] = "Hill Bread"; v.act("client"); v.f["target"] = "700"; v.act("goal"); v.f["rows"] = PLANNER; v.act("rows"); v.act("bring");
  const mine = q.changes.slice(from); assert.deepEqual(mine.map((c) => [c.kind, c.state]), [["site", "queued"], ["follow", "queued"], ["client", "queued"], ["goal", "queued"], ["figures", "queued"]]); assert.deepEqual(q.send(), []);
  q.online = true; const l = q.send(); assert.deepEqual(l.map((c) => c.seq), mine.map((c) => c.seq)); assert.equal(q.send().length, 5, "sent again until answered"); q.answered(l.map((c, i) => ({ seq: c.seq, state: i ? "accepted" as const : "failed" as const, why: i ? null : "plan_limit" }))); assert.deepEqual(q.send(), []); assert.equal(q.changes[from]!.why, "plan_limit");
  assert.equal([...q.clients.keys()][0], [...(() => { const o = make(); o.v.f["client"] = "hill  BREAD"; o.v.act("client"); return o.w.live.clients.keys(); })()][0], "the same client on two devices is one");
});
test("what a device sends is what the cloud takes (contract/vectors/query-changes.v1.json, also read by tests/test_query_keep.py)", () => {
  const at = Date.UTC(2026, 11, 25) / 1000, q = new LiveQuery("Ama", "pro", () => at); q.addSite("Ama", "ama-cafe.example"); q.follow("Ama", "ama-cafe.example", ["Mandazi", "rye bread"]); q.addClient("Ama", "Hill Bread", ""); q.addSite("Ama", "hill.example", [...q.clients.keys()][0]!); q.bring("Ama", [["mandazi", 1300]], "2026-12-25");
  const g = q.setGoal("Ama", { site: "ama-cafe.example", kind: "place", word: "Mandazi", target: 3, by_day: "2027-03-31" }); q.setGoal("Ama", { site: "ama-cafe.example", kind: "visits", word: null, target: 500, by_day: "2027-03-31" }); assert.ok(g.ok); q.removeGoal("Ama", g.id);
  const S = "ama-cafe.example"; for (const r of [q.setFact("Ama", S, "Price of rye", "3,500", `${S}/rye`), q.setFact("Ama", S, "Opens", "07:00", ""), q.noteAnswer("Ama", S, { assistant: "Assistant A", question: "How much is rye?", named: true, fact: "Price of rye", said: "3,000" }), q.corrected("Ama", S, "Assistant A", "Price of rye"), q.dropFact("Ama", S, "Opens"), q.setLaw("Ama", `https://${S}/terms`, true), q.setLinks("Ama", S, "", [{ from: "https://a.example/x", to: `https://${S}/rye` }]), q.setLinks("Ama", S, "Rival", [{ from: "https://b.example/x", to: null }]), q.dropLinks("Ama", S, "Rival"), q.addQuestions("Ama", S, ["How much is rye?"], "Price of rye"), q.addQuestions("Ama", S, ["Who bakes?"], null), q.dropQuestion("Ama", S, "Who bakes?"), q.addName("Ama", S, "Ama Cafe", true), q.addName("Ama", S, "Oven", false), q.dropName("Ama", S, "Oven"), q.addRival("Ama", S, "oven.example"), q.addRival("Ama", S, "b.example"), q.dropRival("Ama", S, "b.example"), q.watchPage("Ama", S, "oven.example/rye"), q.joinClub("Ama", S, true), q.notePlace("Ama", S, "Mandazi", "oven.example", 1), q.bringRivalWords("Ama", S, "oven.example", [["rye bread", 900]]), q.bringHistory("Ama", S, "Rank Book", "place", [{ word: "mandazi", country: "", day: "2025-03-31", value: 124 }, { word: "mandazi", country: "RW", day: "2025-04-30", value: 90 }]), q.bringHistory("Ama", S, "Old List", "searches", [{ word: "mandazi", country: "", day: "2025-03-31", value: 1300 }]), q.dropHistory("Ama", S, "Old List", "searches"), q.noLetter("Ama", "news.example"), q.tag("Ama", S, "Mandazi", "Breakfast", true), q.tag("Ama", S, "Mandazi", "Old", true), q.tag("Ama", S, "Mandazi", "Old", false), q.bring("Ama", [["mandazi", 700]], "2026-12-25", "KE"), q.setLimit("Ama", S, 5)]) assert.ok(r.ok);
  assert.deepEqual(q.send().map(({ seq, at: t, kind, data }) => ({ seq, at: t, kind, data })), JSON.parse(readFileSync(new URL("../../../contract/vectors/query-changes.v1.json", import.meta.url), "utf8")).changes);
});
test("the program the cloud runs is the one these checks make", () => {
  execFileSync(process.execPath, [fileURLToPath(new URL("../../../tools/query_worker.mjs", import.meta.url)), "--check"], { stdio: "pipe" });
  const p = qyKeep({ address: "https://a.example/x", status: 200, hops: 1, headers: {}, html: "<h1>Hi</h1>", ms: 1 }); assert.ok(!("h1_n" in p.facts) && p.facts["hops"] === 1); assert.equal(qyFinish([], { robots_status: 404, robots_text: "", list_status: 404, list: null, now: 0 }, "https://a.example/").pages, 0);
  assert.deepEqual(qyJob({ do: "pages", robots_text: null, reads: [{ address: "nonsense", status: 200, hops: 0, headers: {}, html: "", ms: 0 }] }), [null]);
});
test("a question in one's own words finds its answer in every language, and an unclear one is not guessed", () => {
  const langs = readdirSync(new URL("../../../web/query/i18n/", import.meta.url)).map((f) => f.slice(0, -5)), wrong: string[] = [];
  for (const l of langs) { const T = JSON.parse(readFileSync(new URL(`../../../web/query/i18n/${l}.json`, import.meta.url), "utf8")).texts as Record<string, string>, Q = Object.fromEntries(QY_ASKS.map((id) => [id, T[`qy_ask_${id}`]!])) as Record<typeof QY_ASKS[number], string>; for (const id of QY_ASKS) { const h = qyAsk(Q[id], Q, []); if (h?.kind !== "question" || h.id !== id) wrong.push(`${l} ${id}`); } }
  assert.deepEqual(wrong, []); const E = Object.fromEntries(QY_ASKS.map((id) => [id, W[`qy_ask_${id}`]!])) as Record<typeof QY_ASKS[number], string>, ask = (s: string): string | null => { const h = qyAsk(s, E, ["rye bread"]); return h === null ? null : h.kind === "word" ? h.word : h.id; };
  assert.deepEqual(["why are visits falling", "did we reach the goal", "how is RYE BREAD doing?", "is the site healthy", "what do people not find", "what first"].map(ask), ["fell", "goals", "rye bread", "health", "missing", "first"]); assert.deepEqual(["", "???", "what is the weather in Paris", "website"].map(ask), [null, null, null, null]);
});
test("answers come from the screens' own figures; a check now runs once, and waits while offline", () => {
  const { v, w } = make(); v.f["ask"] = "How many visits this month?"; v.act("ask"); assert.ok(v.draw().includes("Visits in one month: 1260")); v.act("ask:places"); assert.ok(v.draw().includes("bread kigali: 2.1")); v.f["ask"] = "tell me about rye bread"; v.act("ask"); assert.ok(v.draw().includes(`${W["qy_searches"]}: 900 – 1000`)); v.f["ask"] = "football"; v.act("ask"); assert.equal(v.note!.text, W["qy_ask_no"]);
  v.act("go:site"); assert.ok(v.draw().includes("New: 3. Fixed: 5. Came back: 1.")); v.act("line"); v.act("check"); assert.equal(v.note!.text, W["qy_waits"]); assert.equal(w.report.running, false); v.act("line"); assert.equal(w.report.running, true); const h = v.draw(); assert.ok(h.includes(W["qy_ck_run"]!) && !h.includes('data-qy="check"')); w.report.running = false; v.act("who:Lina"); v.act("check"); assert.equal(v.note!.text, W["qy_why_not_allowed"]);
});
test("a wrong answer stays open until it was corrected and asked again; ranges need three days", () => {
  let d = 1; const q = new LiveQuery("Ama", "pro", () => Date.UTC(2026, 10, d) / 1000), S = "a.example"; q.addSite("Ama", S); const f = (v: string) => q.setFact("Ama", S, "Price", v, `${S}/rye`), say = (said: string | null, named = true) => q.noteAnswer("Ama", S, { assistant: "Helper", question: "How much?", named, fact: said === null ? null : "Price", said }), st = () => qyWrongDesk(q.noted(S), q.facts(S)).map((r) => `${r.state} ${r.again}`);
  assert.equal((q.setFact("Ama", S, " ", "x", "") as { why: string }).why, "fields"); assert.equal((q.setFact("Ama", S, "P", "x", "b.example/x") as { why: string }).why, "not_yours"); f("3,500"); assert.deepEqual(q.facts(S)[0], { name: "Price", value: "3,500", source: `https://${S}/rye` });
  say("3 500"); assert.deepEqual(st(), []); say("3,000", false); assert.deepEqual(st(), ["draft null"]); assert.deepEqual(qyNamed(q.noted(S)).map((x) => x.low_bp), [null]); assert.ok(q.corrected("Ama", S, "Helper", "Price").ok); assert.deepEqual(st(), ["sent 2026-11-15"]); assert.equal((q.corrected("Ama", S, "Helper", "Price") as { why: string }).why, "wrong_state");
  d = 15; say("3000"); assert.deepEqual(st(), ["still_wrong null"]); d = 16; say("3500"); assert.deepEqual(st(), ["right_now null"]); say("2,900"); assert.deepEqual(st(), ["draft null"]); f("2,900"); assert.deepEqual(qyNamed(q.noted(S)).map((x) => [x.low_bp, x.high_bp]), [[5_000, 10_000]]);
  assert.deepEqual(qyCarries("3,000", [{ address: "a", text: "costs 3000" }, { address: "b", text: "13,000" }, { address: "c", text: "3 000 francs" }, { address: "d", text: "3,000,000" }]), ["a", "c"]);
});
test("what is not known never removes a page, and a page the law asks for stays", () => {
  const p = { address: "https://a.example/old", word: "", clicks: 0, shows: 0, sales: 0, linking: 0, changed_days: 900, law: false }; const g = (x: object): string => Object.entries(qyOldPages([{ ...p, ...x }]).group).find(([, l]) => l.length)![0];
  assert.deepEqual([g({}), g({ linking: null }), g({ sales: null }), g({ changed_days: null }), g({ law: true })], ["remove", "improve", "improve", "keep", "keep"]);
});
test("the desk, the page plan and old pages on the screen", () => {
  const { v, w } = make(); v.act("go:answers"); let h = v.draw(); assert.ok(h.includes("It said: \u20663,000\u2069. Right: \u20663,500\u2069.") && h.includes(W["qy_wr_right_now"]!) && h.includes("your own page \u2066/rye\u2069")); v.act("corrected:0"); assert.equal(v.note!.text, W["qy_said_corrected"]); assert.ok(v.draw().includes("Ask again on 2027-01-08"));
  v.act("note"); assert.equal(v.note!.text, W["qy_why_fields"]); Object.assign(v.f, { anwho: "Assistant C", anq: "Who bakes?", anfact: "Opening hours", ansaid: "never" }); v.act("note"); assert.equal(v.note!.text, W["qy_said_kept"]); assert.ok(v.draw().includes("It said: \u2066never\u2069")); v.act("who:Lina"); v.act("factout:0"); assert.equal(v.note!.text, W["qy_why_not_allowed"]); v.act("who:Ama");
  v.act("go:words"); v.f["ppword"] = "bread kigali"; v.f["ppfrom"] = "x.example/a\ny.example/b"; v.act("plan"); assert.equal(v.note!.text, W["qy_why_pages"]); v.f["ppfrom"] += "\nz.example/c"; v.act("plan"); h = v.draw(); assert.ok(h.includes("prices · on 3 pages") && !h.includes("our story") && h.includes("Length: 420 to 600 words") && h.includes("Price of rye bread: 3,500") && h.includes(W["qy_pp_left"]!));
  v.act("go:tools"); h = v.draw(); assert.ok(h.includes("\u2066/easter-2020\u2069: Remove") && h.includes("\u2066/rye-2021\u2069: Join with \u2066/rye\u2069") && h.includes("\u2066/terms\u2069: Keep")); v.act("law:https://amas-bread.example/easter-2020"); assert.ok(v.draw().includes("\u2066/easter-2020\u2069: Keep")); assert.equal(w.live.law(w.site).size, 2);
});
test("the shop's plain view shows the same figures", () => { const { v } = make(); v.page = "shop"; const h = v.draw(); assert.ok(h.includes(W["qy_sf"]!) && h.includes("Visits in one month: 1260") && h.includes("opening hours") && !/\bqy_|undefined/.test(h)); });
test("links lists from Google Search Console and other tools: every row used or left out", () => {
  const S = "me.example"; assert.deepEqual(qyReadLinks("Site,Linking pages\na.example,12\nb.example,3\na.example,12", S), { links: [{ from: "https://a.example/", to: null }, { from: "https://b.example/", to: null }], out: 1, rows: 3 });
  assert.deepEqual(qyReadLinks('"Referring page URL"\t"Target URL"\n"https://a.example/p,1"\t"https://www.me.example/rye"\n"https://me.example/x"\t"https://me.example/y"\nnothing\t', S), { links: [{ from: "https://a.example/p,1", to: "https://www.me.example/rye" }], out: 2, rows: 3 });
  assert.equal(qyReadLinks("hello\n3.5\nana@a.example", S).links.length, 0); assert.deepEqual(qyReadLinks([["Domain", "Rank"], ["c.example", "55.2"]], null).links, [{ from: "https://c.example/", to: null }]); const l = (x: string) => ({ from: `https://${x}/`, to: null }); assert.deepEqual(qyLostSites({ day: "", links: [l("a.example")], before: [l("a.example"), l("b.example")] }), ["b.example"]);
});
test("links, robots, copied text and an advert draft on the screen", async () => {
  const { v, w } = make(); v.act("go:links"); let h = v.draw(); assert.ok(h.includes("Websites: 5. Links: 6.") && h.includes("old-blog.example") && h.includes("/old/rye → /rye") && h.includes("food-map.example") && !h.includes("visit-kigali.example</")); assert.ok(h.includes("rivals: 3") || h.includes("3 rivals"));
  v.f["lkof"] = "new"; v.f["lkrows"] = "x.example"; v.act("links"); assert.equal(v.note!.text, W["qy_why_rival"]); v.f["lkname"] = "Oven"; v.act("links"); assert.equal(v.note!.text, "Links brought in: 1. Left out: 0."); v.f["lkrows"] = "words only"; v.act("links"); assert.equal(v.note!.text, W["qy_why_links"]); v.act("linksout:Oven"); assert.equal(w.live.links(w.site).size, 4); await v.file(new TextEncoder().encode("new.example/a,amas-bread.example/rye"), "links"); assert.ok(v.draw().includes("Websites: 1. Links: 1."));
  const L = (ua: string, p = "/", st = 200): string => `9.9.9.9 - - [25/Dec/2026:10:00:00 +0000] "GET ${p} HTTP/1.1" ${st} 10 "-" "${ua}"`; const log = [L("Mozilla/5.0"), L("x Googlebot/2.1", "/old", 404), L("x Googlebot/2.1"), L("GPTBot/1.2"), "rubbish"].join("\n"); v.act("go:tools"); await v.log(new Blob([log])); h = v.draw(); assert.ok(h.includes("Lines: 5. Visits by people: 1. Not readable: 1.") && h.includes("Visits: 2. Wasted on moved or broken pages: 1.")); assert.ok(!h.includes("9.9.9.9"));
 await v.log(await new Response(new Blob([log]).stream().pipeThrough(new CompressionStream("gzip"))).blob()); assert.ok(v.draw().includes("Lines: 5.")); await v.log(new Blob(["just a letter\n"])); assert.equal(v.note!.text, W["qy_why_log"]);
  v.f["cpa"] = "we bake every morning before the sun is up in Kigali"; v.f["cpb"] = "They say we bake every morning before the sun is up today"; v.act("copied"); assert.ok(v.draw().includes("Too much is the same")); v.f["cpb"] = "Something else entirely"; v.act("copied"); assert.ok(v.draw().includes("The same words: 0%")); v.act("advert"); assert.equal(v.note!.text, W["qy_said_ad"]); v.f["budget"] = "x"; v.act("advert"); assert.equal(v.note!.text, W["qy_whole"]);
  w.voice.length = 0; v.act("go:ranks"); assert.ok(v.draw().includes(W["qy_no_data"]!));
});
test("AI assistants asked by themselves: the owner agrees first, offline refuses, unsure answers wait for a person", () => {
  const { v, w } = make(), say = (a: string): string => { v.act(a); return v.note?.text ?? ""; }; v.act("go:answers"); let h = v.draw(); for (const x of ["Asked this month: 48 of 200.", "33.33% – 58.33%", "Good Oven", "food-map.example", W["qy_ai_look"]!]) assert.ok(h.includes(x), x);
  assert.equal(say("ai"), W["qy_why_goal"]); v.f["aimost"] = "50"; v.act("ai"); assert.ok(v.draw().includes(W["qy_ai_agree"]!)); v.act("line"); assert.equal(say("aiyes"), W["qy_why_offline"]); v.act("line"); v.act("ai"); assert.equal(say("aiyes"), W["qy_said_ai"]); assert.deepEqual(w.ai.accounts.map((x) => x.most), [200, 50]); assert.equal(say("aiend:sample-a"), W["qy_said_out"]);
  assert.equal((w.live.connectAi("Joel", "sample-c", 5, true) as { why: string }).why, "only_owner"); assert.equal((w.live.connectAi("Ama", "sample-c", 5, false) as { why: string }).why, "no_consent"); v.act("who:Joel"); assert.ok(!v.draw().includes(W["qy_ai_do"]!)); v.act("who:Ama");
  assert.equal(say("look:1"), W["qy_why_fields"]); v.f["look_1"] = "4,000"; assert.equal(say("look:1"), W["qy_said_kept"]); h = v.draw(); assert.ok(!h.includes(W["qy_ai_look"]!) && h.includes("It said: \u20664,000\u2069."));
  v.f["aiq"] = "Who bakes?\n\nWho bakes?\nWho delivers?"; say("qadd"); assert.equal(w.live.questions(w.site).length, 5); say("qout:0"); assert.equal(w.live.questions(w.site).length, 4); v.f["ainame"] = "Hill Bread"; say("nadd"); assert.equal(w.live.names(w.site).length, 4); w.ai.assistants.length = 0; assert.ok(v.draw().includes(W["qy_soon"]!));
});
test("rivals, who would win, places by hand, ideas and the word gap", () => {
  const { v, w } = make(), say = (a: string): string => { v.act(a); return v.note?.text ?? ""; }; v.act("go:links"); let h = v.draw(); for (const x of ["Among the 100000 most visited websites", "Visits in a month: 9000 to 40000, an estimate", W["qy_rv_small"]!, "New title: ", "Rye bread → Rye bread from 3,200", W["qy_rc_gone"]!, W["qy_rv_join"]!]) assert.ok(h.includes(x), x);
  v.f["rival"] = "good-oven.example/x"; assert.equal(say("rival"), W["qy_why_rival_twice"]); v.f["rival"] = "hill-bread.example"; assert.equal(say("rival"), W["qy_said_kept"]); assert.ok(v.draw().includes(W["qy_site_new"]!)); v.f["watch"] = "x.example/a"; assert.equal(say("watch"), W["qy_why_watch"]); v.f["watch"] = "hill-bread.example/a"; assert.equal(say("watch"), W["qy_said_kept"]); say("club"); assert.ok(v.draw().includes(W["qy_rv_in"]!)); v.act("who:Keza"); assert.ok(!v.draw().includes(W["qy_rv_leave"]!)); v.act("who:Ama");
  v.act("go:ranks"); h = v.draw(); assert.ok(h.indexOf("amas-bread.example/") > 0 && h.includes(W["qy_ww_title"]!)); v.f["hpplace"] = "0"; assert.equal(say("hand"), W["qy_why_place"]); v.f["hpplace"] = "4"; v.f["hpwho"] = "good-oven.example"; assert.equal(say("hand"), W["qy_said_kept"]); assert.deepEqual(w.live.handPlaces(w.site)[0], { word: "bread kigali", who: "good-oven.example", place: 4, day: "2026-12-25" });
  v.act("go:words"); h = v.draw(); assert.ok(h.includes("bread delivery kigali") && h.includes("sandwich platter") && !h.includes("take:rye bread")); assert.ok(h.includes("Demand score: ")); say("take:sandwich platter"); assert.ok(w.live.followed(w.site).includes("sandwich platter")); assert.ok(!v.draw().includes("take:sandwich platter")); assert.equal(say("ideas"), W["qy_why_words"]); v.f["idseed"] = "fresh bread"; v.act("ideas"); h = v.draw(); assert.ok(h.includes("fresh bread every") && h.includes("On 2 websites")); v.f["idseed"] = "zebra"; v.act("ideas"); assert.ok(v.draw().includes(W["qy_id_none"]!));
  v.act("go:setup"); v.f["rows"] = "word;searches\npizza;700"; v.act("rows"); v.f["wordsof"] = "sun-bakery.example"; v.act("bring"); assert.deepEqual(w.live.rivalWords(w.site).get("sun-bakery.example"), [["pizza", 700]]); assert.ok(!w.words.some((x) => x.word === "pizza"));
});
test("who would win: worked by hand, one page a website, never without the words", () => {
  const p = (site: string, title: string, heads: string[], band: number | null) => ({ site, address: `https://${site}/`, title, heads, band });
  assert.deepEqual(qyWouldWin("Rye bread", [p("a.example", "Rye bread", [], null), p("b.example", "Bread", ["Our rye bread"], 1_000), p("c.example", "Cars", ["Wheels"], 1_000), p("a.example", "Rye", [], null)]).map((x) => [x.site, x.points, x.why]), [["b.example", 75, ["heads", "band"]], ["a.example", 50, ["title"]]]); assert.deepEqual(qyWouldWin(" ", []), []);
});

test("old figures from another tool: days read or asked about, every figure accounted for, tools never mixed", () => {
  assert.deepEqual(["2025-03-31", "20250331", "2025-3-31 08:00", "31.03.2025", "3/31/2025", "Mar 2025", "2025-03", "31/02/2025", "03/04/2025", "soon"].map((x) => qyOldDay(x, null)), ["2025-03-31", "2025-03-31", "2025-03-31", "2025-03-31", "2025-03-31", "2025-03-01", "2025-03-01", null, "ask", null]);
  const L = "Keyword,Date,Position,Country\nRye Bread,03/04/2025,12.4,rw\nrye bread,04/04/2025,9,rw\nrye bread,04/04/2025,9,rw\nrye bread,04/04/2025,8,rw\ncake,05/04/2025,-,rw\ncake,06/04/2025,far,rw\n,07/04/2025,3,rw"; assert.equal(qyReadHistory(L, "place")!.ask, true);
  const r = qyReadHistory(L, "place", "dmy")!; assert.deepEqual([r.rows, r.repeats, r.empty, r.out, r.first, r.last], [[{ word: "rye bread", country: "RW", day: "2025-04-03", value: 124 }, { word: "rye bread", country: "RW", day: "2025-04-04", value: 90 }], 1, 1, [{ at: 5, why: "two" }, { at: 7, why: "number" }, { at: 8, why: "empty" }], "2025-04-03", "2025-04-04"]); assert.equal(qyReadHistory(L, "place", "mdy")!.first, "2025-03-04");
  assert.equal(qyReadHistory(`${L}\ncake,25/04/2025,7,rw`, "place")!.ask, false, "one sure day settles the others");
  const wide = qyReadHistory("Report of 2025\nKeyword;Volume;bakery.example_20250101;bakery.example_20250101_type;bakery.example_20250201\ncake;900;7;organic;>100\nrye bread;100;12,46;organic;3", "place")!; assert.deepEqual([wide.rows.map((x) => [x.word, x.day, x.value]), wide.empty], [[["cake", "2025-01-01", 70], ["rye bread", "2025-01-01", 125], ["rye bread", "2025-02-01", 30]], 1]);
  assert.deepEqual(qyReadHistory("Month\tKeyword\tSearches\n2024-01\tcake\t1,300\n2024-02\tcake\t0", "searches")!.rows.map((x) => x.value), [1300, 0]); assert.equal(qyReadHistory("Keyword;Searches\ncake;900", "searches"), null, "no days, no history");
  const h = [{ tool: "A", kind: "place" as const, rows: [{ word: "cake", country: "", day: "2025-02-01", value: 90 }, { word: "cake", country: "", day: "2025-01-01", value: 200 }] }, { tool: "B", kind: "place" as const, rows: [{ word: "cake", country: "", day: "2025-02-01", value: 110 }] }], t = qyTrails(h, "Cake", "place"); assert.deepEqual([t.clashes, t.trails.map((x) => [x.tool, x.first.value, x.best, x.last.value])], [1, [["A", 200, 90, 90], ["B", 110, 110, 110]]]);
  const many = ["Keyword;Date;Position", ...Array.from({ length: 100_100 }, (_, i) => `word ${i};2025-01-01;${(i % 90) + 1}`)].join("\n"), big = qyReadHistory(many, "place")!; assert.equal(big.rows.length, 100_000); assert.deepEqual(big.out.map((x) => x.why).filter((x, i, l) => l.indexOf(x) === i), ["no_room"]); assert.equal(big.out.length, 100);
});
test("old figures and the open web on the screens", () => {
  const { v, w } = make(), say = (a: string): string => { v.act(a); return v.note?.text ?? ""; }; v.act("go:ranks"); let h = v.draw(); assert.ok(h.includes("Rank Book") && h.includes("First 58 (") && h.includes("Days on which two tools disagree: 3") && h.includes("<polyline"));
  v.act("go:setup"); v.f["hsrows"] = "Keyword;Date;Position\nrye bread;03/04/2025;4"; assert.equal(say("history"), W["qy_why_hs_tool"]); v.f["hstool"] = "Third"; assert.equal(say("history"), W["qy_hs_order"]); assert.ok(v.draw().includes(W["qy_hs_first"]!)); v.f["hsorder"] = "mdy"; assert.equal(say("history"), "Figures brought in: 1, from 2025-03-04 to 2025-03-04. Left out: 0."); v.act("go:ranks"); assert.ok(v.draw().includes("Third")); v.act("go:setup"); assert.equal(say("historyout:2"), W["qy_said_out"]); assert.equal(w.live.history(w.site).length, 2);
  v.f["hstool"] = "Bad"; v.f["hsrows"] = "nothing here"; assert.equal(say("history"), W["qy_why_history"]); v.act("go:links"); h = v.draw(); for (const x of [W["qy_ow"]!, "city-news.example", W["qy_ow_lost"]!, "visit-kigali.example", "It does not hold every page."]) assert.ok(h.includes(x), x); w.open = null; assert.ok(v.draw().includes(W["qy_ow_none"]!));
});

test("early signs, links inside the website, named without a link, and letters a person sends", () => {
  const { v, w } = make(), say = (a: string): string => { v.act(a); return v.note?.text ?? ""; }; v.act("go:words"); assert.ok(v.draw().includes("Your own search box: 240% of the usual")); v.act("go:site"); assert.ok(v.draw().includes("Link the words")); assert.equal(say("inside:0"), W["qy_said_task"]); v.act("go:links"); assert.ok(v.draw().includes("travel-notes.example/kigali"));
  assert.equal(say("letters"), W["qy_why_fields"]); v.f["ltto"] = "city-news.example; news@city-news.example\nblog.city-news.example info@city-news.example\nfood-map.example, ama.k@mail.example\ncity-news.example; x@city-news.example\nrubbish"; v.f["lttext"] = "Hello {site}, we pay $50 for a link"; assert.equal(say("letters"), W["qy_lt_pays"]); v.f["lttext"] = "Hello {site}, our guide may help."; v.act("letters"); let h = v.draw();
  for (const x of ["Letters: 2. Left out: 3.", "Hello city-news.example, our guide may help.", W["qy_lt_private_person"]!, W["qy_lt_twice"]!, W["qy_lt_not_read"]!]) assert.ok(h.includes(x), x); assert.equal(say("noletter:city-news.example"), W["qy_said_no"]); h = v.draw(); assert.ok(h.includes("Letters: 1. Left out: 4.")); assert.ok(w.live.saidNo.has("city-news.example"));
  const P = (html: string) => ({ address: "https://b.example/", status: 200, hops: 0, headers: {}, ms: 1, html }), N = [{ to: "https://b.example/rye", words: "Rye bread" }, { to: "https://b.example/cakes", words: "Birthday cakes" }, { to: "https://b.example/x", words: "Cakes" }];
  assert.deepEqual(qyInsidePage(P('<p>Fresh rye bread, and <a href="/cakes">birthday cakes</a>.</p>'), N), [{ to: "https://b.example/rye", words: "rye bread" }]); assert.deepEqual(qyInsidePage(P("<p>Rye breads only</p>"), N), []); assert.deepEqual(qyInsidePage({ ...P("<p>rye bread</p>"), status: 404 }, N), []);
});

test("how hard a word is, what people want, and whether a text is ready", () => {
  const P = [{ address: "https://a.example/", headings: ["Rye bread"], band: 1_000 }, { address: "https://b.example/", headings: ["Bread"], band: null }, { address: "https://c.example/", headings: ["Our rye bread"] }];
  assert.deepEqual(qyHard("Rye bread", P, { band: 10_000, headings: ["Rye bread"] }), { score: 63, low: 53, high: 73, read: 3, pass: 1, level: "middle" });   // 100 + 20 + 40 = 160, 100 + 20 + 100 = 220, over 3; own 40 + 48 = 88
  assert.equal(qyHard("rye bread", P.slice(1)), null, "two pages say nothing"); assert.equal(qyHard("rye bread", P)!.pass, null); assert.equal(qyHard("パン", [1, 2, 3].map((i) => ({ address: `https://p${i}.example/`, headings: ["焼きたてパン"], band: null })))!.score, 40);
  const K = (...l: string[][]) => l.map((kinds, i) => ({ address: `https://p${i}.example/`, headings: [], kinds })); assert.deepEqual(qyWants(K(["Product"], ["Product", "FAQPage", "Product"], ["Article"], [])), { want: "buy", sure: 2, read: 3 }); assert.equal(qyWants(K(["Product"], ["Article"], ["Product"], ["Article"])).want, null); assert.equal(qyWants(K(["Product"], ["Product"])).want, null);
  const plan = { word: "rye bread", parts: ["Prices", "How we bake it"], words_low: 10, words_high: 20, facts: [{ name: "Price", value: "3,500" }], also: ["dark loaf"] }, r = qyDraftCheck("Our rye bread costs 3 500 francs. How we bake it: slowly.", plan);
  assert.deepEqual([r.words, r.done, r.all, r.needs.filter((n) => !n.ok).map((n) => ("about" in n ? n.about : n.need))], [12, 5, 7, ["Prices", "dark loaf"]]); assert.equal(qyDraftCheck("rye bread ".repeat(50), plan).needs.find((n) => n.need === "too_often")!.ok, false); assert.equal(qyDraftCheck("", plan).done, 1);
});
test("words by country, by label and by how hard they are, on the screen", () => {
  const { v, w } = make(), say = (a: string): string => { v.act(a); return v.note?.text ?? ""; }, list = (): string => { const h = v.draw(), i = h.indexOf(W["qy_fi_show"]! + "</button>"); return h.slice(i, h.indexOf("</section>", i)); }; v.act("go:words"); let h = list(); assert.ok(h.indexOf("<b>bread kigali</b>") < h.indexOf("<b>rye bread</b>") && h.includes(W["qy_wt_buy"]!) && h.includes("How hard:"));
  v.f["fiorder"] = "easy"; h = list(); assert.ok(h.indexOf("<b>rye bread</b>") < h.indexOf("<b>bread kigali</b>")); v.f["fitag"] = "Loaves"; h = list(); assert.ok(h.includes("sourdough price") && !h.includes("<b>bread kigali</b>")); v.f["fitag"] = ""; v.f["fifind"] = "Cake"; v.act("find"); h = list(); assert.ok(h.includes("birthday cake kigali") && !h.includes("<b>rye bread</b>")); v.f["fifind"] = ""; v.act("find");
  v.act("go:setup"); v.f["land"] = "KE"; v.f["rows"] = "Keyword;Searches\nmandazi;900\nbread kigali;40"; v.act("rows"); say("bring"); v.act("go:words"); h = list(); assert.ok(h.includes("mandazi") && h.includes("40") && !h.includes("8000") && !h.includes("<b>rye bread</b>"), "one country alone"); v.f["filand"] = ""; h = list(); assert.ok(h.includes("8000") && !h.includes("Planner file: 40,"));
  v.f["tgword"] = "rye bread"; assert.equal(say("tag"), W["qy_why_fields"]); v.f["tglabel"] = "Autumn"; assert.equal(say("tag"), W["qy_said_kept"]); assert.deepEqual(w.live.tags(w.site, "Rye bread"), ["Autumn", "Loaves"]); assert.equal(say("untag:Autumn"), W["qy_said_out"]);
  v.f["ppword"] = "sourdough price"; v.f["mytext"] = "x"; assert.equal(say("text"), W["qy_tx_first"]); v.f["ppword"] = "rye bread"; v.act("text"); assert.ok(v.draw().includes(W["qy_tx_miss"]!));
});

test("what changed, the most visited pages, and a report on one page", () => {
  const base = { today: "2026-12-25", limit: 3, words: [{ word: "a", now: 20, before: 50 }, { word: "b", now: 20, before: 49 }, { word: "c", now: 0, before: 50 }, { word: "d", now: 90, before: 20 }], rivals: [{ rival: "r.example", band: null, visits: null, pages: [], changes: [{ address: "https://r.example/x", day: "2026-12-25", what: "gone", was: "", now: "" }] }], check: { day: "2026-12-24", new: 0, fixed: 0, back: 0 }, lost: { day: "2026-12-20", n: 2 }, goals: [{ name: "g", state: "going", day: "2026-12-25" }], rising: [], wrong: [] };
  assert.deepEqual(qyWhatChanged(base).map((n) => ("word" in n ? n.word : n.kind)), ["d", "a", "rival", "lost"], "2.9 places are not three, an unknown place is no fall, an empty check is no news");
  const r = qyTopPages({ "/": 5, "/cakes": 3, "/cakes/wedding": 3, "/zero": 0 }); assert.deepEqual(r, { pages: [{ path: "/", visits: 5, share_bp: 4546 }, { path: "/cakes", visits: 3, share_bp: 2727 }, { path: "/cakes/wedding", visits: 3, share_bp: 2727 }], parts: [{ part: "/cakes", visits: 6, pages: 2 }, { part: "/", visits: 5, pages: 1 }], all: 11 });
  const { v, w } = make(), say = (a: string): string => { v.act(a); return v.note?.text ?? ""; }; let h = v.draw(); assert.ok(h.includes("birthday cake kigali: from place 6.2 to 19 in a month") && h.includes("good-oven.example")); v.f["limit"] = "13"; assert.equal(say("limit"), W["qy_said_kept"]); assert.equal(w.live.limit(w.site), 13); assert.ok(!v.draw().includes("from place 6.2")); v.f["limit"] = "0"; assert.equal(say("limit"), "Type a whole number from 1 to 50.");
  v.f["rpfor"] = "Hill Bread"; v.act("part:goals"); v.act("go:report"); h = v.draw(); assert.ok(h.includes("<h2>Hill Bread</h2>") && h.includes("79") && !h.includes(`<h3>${W["qy_goals"]}`)); const d = v.doc("en", "ltr")!; assert.equal(d.title, "Hill Bread: Report"); assert.deepEqual(d.sections.map((x) => x.heading), ["qy_health", "qy_goal_visits", "qy_places", "qy_tp", "qy_nw"].map((k) => W[k])); assert.ok(d.sections.every((x) => x.lines!.every((y) => !/[\u2066\u2069]/.test(y))));
});
