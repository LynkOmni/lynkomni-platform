/** A person's own websites, words and files in LynkQuery, and a finding that becomes a LynkProj task. Figures worked by hand. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { qyFindTable, qyOpenFile, qyReadTable } from "../src/queryfile.js";
import { QueryView } from "../src/queryview.js";
import { qsWorld } from "../src/querysample.js";

const W = Object.assign({}, ...["query", "querychecks"].map((n) => JSON.parse(readFileSync(new URL(`../../../web/${n}/strings.en.json`, import.meta.url), "utf8")))) as Record<string, string>;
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
  v.act("go:words"); assert.ok(v.draw().includes("mandazi kigali")); v.act("go:ranks"); assert.ok(!v.draw().includes("mandazi kigali"));   // not followed, so no place is claimed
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
test("people and clients: only an owner or a manager, never the owner removed, each client's website carries its name", () => {
  const { v, w } = make(), say = (act: string): string => { v.act(act); return v.note!.text; }; v.act("go:setup");
  v.f["person"] = "Lina"; v.f["role"] = "viewer"; assert.equal(say("person"), W["qy_said_person"]); assert.equal(w.live.role("Lina"), "viewer");
  v.f["person"] = ""; v.act("person"); assert.equal(w.live.role("Musa"), "viewer"); assert.ok(v.draw().includes(W["qy_all_in"]!));   // the first free person when none is chosen
  v.f["person"] = "Nobody"; v.act("person"); assert.equal(w.live.role("Nobody"), null);
  assert.equal(say("out:Ama"), W["qy_why_not_allowed"]); assert.equal(say("out:Lina"), W["qy_said_out"]); assert.equal(w.live.role("Lina"), null);
  assert.equal(say("client"), W["qy_why_client"]); v.f["client"] = " Hill Bread "; assert.equal(say("client"), W["qy_said_client"]); v.f["client"] = "hill bread"; assert.equal(say("client"), W["qy_why_client_twice"]);
  v.f["of"] = [...w.live.clients.keys()][0]!; v.f["site"] = "hill-bread.example"; assert.equal(say("site"), W["qy_said_site"]); assert.equal(w.live.sites.get("hill-bread.example")!.client, v.f["of"]);
  v.act("who:Keza"); const h = v.draw(); assert.ok(!h.includes('data-qy="person"') && !h.includes('data-qy="out:')); v.f["person"] = "Lina"; assert.equal(say("person"), W["qy_why_not_allowed"]);
});
