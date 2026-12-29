/** Every LynkQuery page drawn from what the cloud really sends (contract/vectors/query-screen.v1.json, written by tests/test_query_screen.py):
 *  a used business, a client's person, and a business that began today. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { QY_PAGES, QueryView } from "../src/queryview.js";
import { qyWorld } from "../src/queryload.js";
import type { QyScreen } from "../src/queryload.js";

const read = (p: string): unknown => JSON.parse(readFileSync(new URL(`../../../${p}`, import.meta.url), "utf8").replaceAll("{me}", "LynkQuery").replaceAll("{ads}", "LynkAds")), W = { ...(read("web/fields/strings.en.json") as Record<string, string>), ...(read("web/query/strings.en.json") as Record<string, string>) } as Record<string, string>, C = read("web/querychecks/strings.en.json") as Record<string, string>;
const V = read("contract/vectors/query-screen.v1.json") as { now: number; cases: Record<"owner" | "client" | "new", QyScreen> };
const make = (k: keyof typeof V.cases) => { const w = qyWorld(structuredClone(V.cases[k]), () => V.now), v = new QueryView({ t: (x, y = {}) => { const s = W[x] ?? C[x]; assert.ok(s !== undefined, x); return s.replace(/\{(\w+)\}/g, (_, n: string) => String(y[n])); }, num: String, money: (n) => `$${n}`, day: (d) => d }, w); v.who = V.cases[k].kept.who; return { v, w }; };

test("every page is drawn for each of the three, with nothing broken in it", () => {
  for (const k of ["owner", "client", "new"] as const) { const { v, w } = make(k); assert.equal(w.live.changes.length, 0, "what came from the cloud is not sent back"); for (const p of [...QY_PAGES, "report", "shop"] as const) { v.page = p; const h = v.draw(); assert.ok(h.length > (p === "shop" ? 300 : 500), `${k} ${p}`); assert.ok(!/undefined|NaN|\[object|null</.test(h), `${k} ${p}: ${/.{60}(undefined|NaN|\[object|null<).{40}/.exec(h)?.[0]}`); if (p !== "shop") v.doc("en", "ltr"); } }
});
test("the used business sees its own figures", () => {
  const { v, w } = make("owner"), at = (p: typeof v.page): string => { v.page = p; return v.draw(); };
  assert.ok(at("ranks").includes("3.1")); assert.ok(at("approve").includes("Rye bread baked every morning in Kigali. Order before nine.")); assert.ok(at("visitors").includes("Shown within 5 seconds: too slow")); assert.ok(at("setup").includes("birthday cake")); assert.ok(at("words").includes("900"));
  assert.ok(at("home").includes("/cakes") || at("home").includes(W["qy_c_hidden"]!)); const f = [...w.live.fixes.values()].find((x) => x.state === "draft")!; assert.equal(w.live.approve("Joel", f.id).ok, true); assert.deepEqual(w.live.changes.map((c) => c.kind), ["fix_move"]);
});
test("a client's person works on the own website only, and a new business is told there is no data", () => {
  const { v, w } = make("client"); assert.deepEqual(w.live.mySites("Cora"), ["ama-cafe.example", "hill.example"]); assert.equal(w.live.follow("Cora", w.site, ["x"]).ok, false); v.page = "words"; assert.ok(v.draw().includes("rye bread"));
  const n = make("new"); for (const p of ["site", "words", "ranks", "answers", "visitors"] as const) { n.v.page = p; { const h = n.v.draw(); assert.ok(h.includes(W["qy_no_data"]!) || h.includes(W["qy_nothing"]!), p); }; } assert.equal(n.w.live.follow("Ben", n.w.site, ["bread"]).ok, true);
});
test("the first day is calm: the first steps alone, empty cards in one closed line, forms closed, and no figure nobody typed", () => {
  const { v } = make("new"); v.page = "home"; let h = v.draw(); assert.equal((h.match(/class="qv-card/g) ?? []).length, 1); assert.ok(h.includes(W["qy_sh"]!)); assert.ok(!h.includes(W["qy_health"]!));
  v.page = "words"; h = v.draw(); assert.ok(h.includes('<details class="qv-idle">')); assert.ok(h.includes('<details class="qv-card qv-fold">')); assert.ok(!/id="qin-(budget|sales)"[^>]* value="[^"]/.test(h)); assert.ok(!/<select id="qin-[a-z]+"[^>]*><\/select>/.test(h));
  const opens = (x: string): number => (x.match(/<div\b/g) ?? []).length - (x.match(/<\/div>/g) ?? []).length; for (const p of ["home", "site", "words", "ranks", "links", "answers", "visitors", "tools", "setup"] as const) { v.page = p; assert.equal(opens(v.draw()), 0, p); }
  (v as unknown as { c: { country: () => string } }).c.country = () => "RW"; v.page = "words"; assert.match(v.draw(), /id="qin-mcland"[^>]*><option value="RW"/);
  const full = make("owner").v; full.page = "home"; assert.ok(full.draw().includes(W["qy_health"]!));
});
test("a client's person is led to no page that is closed to them, and a word that was not there before did not fall", () => {
  const { v } = make("client"); for (const p of ["home", "site", "words", "ranks", "links", "answers", "visitors"] as const) { v.page = p; const h = v.draw(); for (const x of h.matchAll(/data-qy="go:([a-z]+)"/g)) assert.ok(["home", "site", "words", "ranks", "links", "answers", "visitors", "report"].includes(x[1]!), `${p}: ${x[1]}`); assert.ok(!h.includes("than No data"), p); }
  v.page = "links"; assert.ok(!v.draw().includes(W["qy_lk_in"]!)); v.page = "answers"; assert.ok(!/No data<\/b><i/.test(v.draw()));
});
test("a business in use sees its results first, and what is needed now and then stands closed under its name", () => {
  const { v, w } = make("owner"); v.page = "home"; let h = v.draw(); const at = (k: string): number => h.indexOf(`>${W[k]!}</h2>`.replace("{me}", "LynkQuery")), shut = (k: string): boolean => h.includes(`<details class="qv-card qv-fold"><summary><h2>${W[k]!}</h2>`);
  assert.ok(at("qy_three") > 0 && at("qy_three") < at("qy_ask") && at("qy_health") < at("qy_ask")); assert.ok(shut("qy_rp") && !shut("qy_ask") && !shut("qy_health"));
  v.page = "setup"; h = v.draw(); assert.ok(shut("qy_goals") && shut("qy_people") && !shut("qy_sites") && !shut("qy_follow")); v.allOpen = true; assert.ok(!v.draw().includes('qv-fold"><summary>')); assert.ok(w);
});
test("a business that begins today is led step by step, and the line and the code come only from the cloud", () => {
  const { v, w } = make("new"), q = w.live; v.page = "home"; let h = v.draw(); const s = q.sites.get(w.site)!;
  assert.ok(h.includes("Done: 0 of 5")); assert.ok(h.includes(s.mark!)); assert.match(s.mark!, /^lynkquery-[0-9a-f]{24}$/); assert.ok(!h.includes('data-qy="counter:on"'));
  assert.equal(q.setCounter("Ben", w.site, true).ok, false); v.act("prove"); assert.deepEqual(q.changes.map((c) => c.kind), ["prove"]); h = v.draw(); assert.ok(h.includes(W["qy_sh_wait"]!)); assert.ok(!h.includes('data-qy="prove"'));
  s.proven = true; s.proof = "proven"; v.act("counter:on"); assert.equal(s.counter, true); assert.deepEqual(q.changes.map((c) => c.kind), ["prove", "counter"]); assert.ok(v.draw().includes("Done: 2 of 5"));
});
test("every line of the cloud's log says which part it was, and no inner name is shown", () => {
  const { v, w } = make("owner"); v.page = "approve"; const h = v.draw(); assert.ok(h.includes(W["qy_wh"]!)); for (const x of w.live.log) if (x.what.includes("_")) assert.ok(!h.includes(x.what), x.what);
  const parts = (v as unknown as { whatChanged(x: unknown): { text: string } }); for (const x of w.live.log) assert.ok(!/^(Added|Removed)/.test(parts.whatChanged(x).text), x.what);
});
