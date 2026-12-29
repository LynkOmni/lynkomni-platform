/** An agency on the whole platform (services/query_join.py): two clients kept apart, a client's own person who comes in with a code shown
 *  once, the reports the cloud prepares each month and what a person decides about them. All made up. */
import assert from "node:assert/strict";
import test from "node:test";
import type { QsWorld } from "../src/querysample.js";
import type { QueryView } from "../src/queryview.js";

process.env["QY_REAL"] = "1"; const { W, device, later, say, tick, view } = await import("./query_cloud.js");
type P = { v: QueryView; w: QsWorld; keep: { v: string | null }; net: { on: boolean }; go: (site?: string) => Promise<string> };
const who = (me: string): P => { const d = device(me, ""); let v: QueryView | null = null; return { get v() { return v!; }, get w() { return d.link.world!; }, keep: d.keep, net: d.net, go: async (site) => { const r = await d.link.sync(site ?? null); if (d.link.world) { if (v) v.fresh(d.link.world); else v = view(d.link.world, d.link); } return r; } }; };
const at = (p: P, page: QueryView["page"]): string => { p.v.page = page; return p.v.draw(); }, ok = (p: P, a: string): void => { p.v.act(a); assert.equal(p.v.note?.ok, true, `${a}: ${p.v.note?.text}`); };
const ama = who("ama"), keza = who("keza"), cora = who("cora"), A = "hill-tea.example", B = "sun-shoes.example"; let code = "", tea = "", shoes = "";

test("two clients with a website each, and a website of the agency's own", async () => {
  await ama.go(); for (const n of ["Hill Tea", "Sun Shoes"]) { ama.v.f["client"] = n; ok(ama, "client"); } [tea, shoes] = [...ama.w.live.clients.keys()] as [string, string]; for (const [s, c] of [["agency.example", ""], [A, tea], [B, shoes]] as const) { ama.v.f["site"] = s; ama.v.f["of"] = c; ok(ama, "site"); }
  await ama.go(); assert.equal(ama.w.live.sites.size, 3); assert.equal(ama.w.live.sites.get(A)!.client, tea);
});
test("the code is shown once to who made it, works once, and only for that client", async () => {
  await keza.go(); assert.ok(!at(keza, "setup").includes('data-qy="gsdo:'), "staff invites nobody"); ok(ama, `gsdo:${tea}`); await ama.go(); const h = at(ama, "setup"); code = h.match(/search-research\/invited#([\w-]+)/)![1]!; assert.ok(code.length >= 40);
  assert.ok(!ama.keep.v!.includes(code), "never kept on the device"); ama.v.act("go:setup"); assert.ok(!ama.v.draw().includes(code), "shown once");
  assert.deepEqual(await say({ invited: code }), { business: "Bakery", client: "Hill Tea" }); assert.equal(await say({ invited: "x" }), null); assert.equal(await say({ accept: code, person: "keza" }), null, "a person of the business keeps the own role");
  assert.equal(await cora.go(), "closed"); assert.equal(await say({ accept: code, person: "cora" }), "m"); assert.equal(await say({ accept: code, person: "zed" }), null, "used once");
});
test("the client's person sees that client's website only, and changes nothing", async () => {
  assert.equal(await cora.go(), "fresh"); assert.equal(cora.w.live.me, "Cora"); assert.deepEqual([...cora.w.live.sites.keys()], [A]); const all = cora.keep.v! + ["home", "site", "words", "ranks", "links", "answers", "visitors"].map((p) => at(cora, p as QueryView["page"])).join(""); for (const x of [B, "agency.example", "Sun Shoes", "Joel", "Keza"]) assert.ok(!all.includes(x), x);
  assert.equal(await cora.go(B), "fresh"); assert.equal(cora.w.site, A, "another client's website never opens"); cora.v.act(`clout:${shoes}`); assert.equal(cora.v.note?.ok ?? false, false);
  await ama.go(); assert.ok(at(ama, "setup").includes("Cora"));
});
test("each month a report for each client waits for a person; another one is switched off", async () => {
  await say({ on: ["query-client-reports"] }); const sun = `clsend:${shoes}`; ok(ama, sun); await ama.go(); assert.equal(ama.w.live.clients.get(shoes)!.send, false); assert.deepEqual((await later(31, "monthly")).filter((x) => x === "query-client-reports").length, 1);
  await ama.go(); assert.deepEqual(ama.w.drafts.map((d) => [d.kind, d.name]), [["client_report", "Hill Tea"]]); const h = at(ama, "approve"); assert.ok(h.includes(W["qy_dr"]!) && h.includes("Hill Tea")); await keza.go(); assert.ok(at(keza, "approve").includes("dropen:") && !keza.v.draw().includes("dryes:"));
  ama.v.act(`dropen:${ama.w.drafts[0]!.id}`); await new Promise((r) => setTimeout(r, 300)); await ama.go(); assert.equal(ama.v.page, "report"); assert.equal(ama.w.site, A); ok(ama, `dryes:${ama.w.drafts[0]!.id}`); await ama.go(); assert.equal(ama.w.drafts.length, 0); await later(1, "monthly"); await ama.go(); assert.equal(ama.w.drafts.length, 0, "once a month");
});
test("a client leaves only when its websites are gone, and its person sees nothing from then on", async () => {
  ama.v.act(`clout:${tea}`); assert.equal(ama.v.note!.text, W["qy_why_has_sites"]); ok(ama, `gsout:${tea}:0`); await ama.go(); assert.equal(await cora.go(), "closed"); assert.equal(cora.keep.v, null, "nothing stays on that person's device");
  ok(ama, `gsdo:${shoes}`); await ama.go(); const late = at(ama, "setup").match(/invited#([\w-]+)/)![1]!; await later(8); await tick(1); assert.equal(await say({ invited: late }), null, "ended after seven days");
});
