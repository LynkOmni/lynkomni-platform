/** One week of a bakery on the whole platform (services/query_join.py): three people on their own devices, LynkFlow's clock, LynkMap,
 *  LynkMarket and the website's own script. Everything is done by buttons and boxes; the bakery and its website are made up. */
import assert from "node:assert/strict";
import test from "node:test";
import type { QsWorld } from "../src/querysample.js";
import type { QueryView } from "../src/queryview.js";

process.env["QY_REAL"] = "1"; const { W, device, later, say, tick, view } = await import("./query_cloud.js");
const S = "bakery.example", home = `<h1>Bakery</h1><a href="/rye">Rye</a><a href="/cakes">Cakes</a>`;
const pages = (mark = ""): Record<string, string> => ({ [`https://${S}/`]: `<!doctype html><html lang="en"><head>${mark}<title>Bakery in Kigali with fresh bread</title></head><body>${home}<p>${"Fresh bread every day. ".repeat(40)}</p></body></html>`, [`https://${S}/rye`]: `<!doctype html><html lang="en"><head></head><body><h1>Dark rye bread baked in Kigali every morning</h1><p>${"Rye bread baked in Kigali. ".repeat(40)}</p></body></html>`, [`https://${S}/cakes`]: `<!doctype html><html lang="en"><head><title>Birthday cakes in Kigali</title></head><body><h1>Birthday cakes</h1><p>${"Cakes for every party. ".repeat(40)}</p></body></html>` });
await say({ pages: pages() });
const who = (me: string): { v: QueryView; w: QsWorld; go: () => Promise<string>; net: { on: boolean } } => { const d = device(me, ""); let v: QueryView | null = null; return { get v() { return v!; }, get w() { return d.link.world!; }, net: d.net, go: async () => { const r = await d.link.sync(); if (d.link.world) { if (v) v.fresh(d.link.world); else v = view(d.link.world, d.link); } return r; } }; };
const ama = who("ama"), joel = who("joel"), keza = who("keza"), at = (p: { v: QueryView }, page: QueryView["page"]): string => { p.v.page = page; return p.v.draw(); }, ok = (p: { v: QueryView }, a: string): void => { p.v.act(a); assert.equal(p.v.note?.ok, true, `${a}: ${p.v.note?.text}`); };
const id = (h: string, k: string): string => { const m = h.match(new RegExp(`data-qy="${k}:([^"]+)"`)); assert.ok(m, k); return m[1]!; };
let key = "";

test("Monday: the owner sets up, proves the website and starts the first check", async () => {
  assert.equal(await ama.go(), "fresh"); assert.equal(ama.w.live.me, "Ama", "the platform says who somebody is, not the device"); ama.v.f["site"] = S; ok(ama, "site"); await ama.go(); const mark = ama.w.live.sites.get(S)!.mark!;
  await say({ pages: pages(`<meta name="lynkquery" content="${mark}">`) }); ok(ama, "prove"); await ama.go(); await tick(2); await ama.go(); assert.equal(ama.w.live.sites.get(S)!.proven, true);
  ok(ama, "counter:on"); ama.v.f["follow"] = "rye bread\nbirthday cake"; ok(ama, "follow"); ama.v.act("check"); await ama.go(); await tick(60); assert.equal(await ama.go(), "fresh"); assert.equal(ama.w.report.running, false); assert.ok(ama.w.findings.some((f) => f.page === "/rye" || f.page.endsWith("/rye")));
  key = ama.w.live.sites.get(S)!.key!; assert.ok(key); assert.ok(at(ama, "ranks").includes(W["qy_nb"]!));
});
test("Tuesday: one asks for a new title offline, another approves it, and it goes live", async () => {
  await later(1, "daily"); await keza.go(); keza.net.on = false; const h = at(keza, "site"), n = keza.w.findings.findIndex((f) => f.id.startsWith("title_missing") || f.id.includes("title")); assert.ok(n >= 0, JSON.stringify(keza.w.findings.map((f) => f.id))); assert.ok(h.includes(`askfix:${n}`));
  ok(keza, `askfix:${n}`); assert.equal(await keza.go(), "offline"); keza.net.on = true; await keza.go(); assert.ok(!at(keza, "approve").includes('data-qy="yes:'), "staff never approves");
  await joel.go(); const f = id(at(joel, "approve"), "yes"); ok(joel, `yes:${f}`); await joel.go(); ok(joel, `live:${id(at(joel, "approve"), "live")}`); await joel.go();
  const shown = (await say({ shown: key })) as Record<string, { title?: string }>; assert.ok(shown["/rye"]?.title);
});
test("Wednesday to Saturday: visitors are counted as totals, and nobody is told anything twice", async () => {
  const hit = (page: string, n: number): unknown[] => Array.from({ length: n }, () => ({ page, kind_of_source: "search", kind_of_device: "phone", first: true }));
  for (const d of [2, 3, 4, 5]) { await later(1, "daily"); await say({ key, origin: `https://${S}`, counted: [...hit("/rye", 3 + d), ...hit("/cakes", 4)] }); await tick(3); }
  // by hand: /rye 5 + 6 + 7 + 8 = 26, /cakes 4 x 4 = 16
  await ama.go(); const h = at(ama, "visitors"), row = (x: string): string => h.slice(h.indexOf(x), h.indexOf(x) + 200); assert.ok(row("/rye").includes("26"), row("/rye")); assert.ok(row("/cakes").includes("16"), row("/cakes")); const told = (await say({ told: 1 })) as string[]; assert.equal(told.length, new Set(told).size, told.join());
});
test("Sunday: the week's work runs by itself and every page opens for everybody", async () => {
  const ran = await later(1, "daily", "weekly", "monthly"); assert.ok(ran.includes("query-own-searches") && ran.includes("query-weekly-check"), ran.join()); await tick(60); await ama.go();
  ama.v.f["nearword"] = "bakery"; ama.v.act("near"); await ama.go(); const h = at(ama, "ranks"); assert.ok(h.includes("Ama's Bakery") || h.includes("Ama&#39;s Bakery"), "its place in LynkMap"); assert.deepEqual(ama.w.shop?.out, ["Rye bread"], "sold out in LynkMarket");
  assert.ok(at(ama, "words").includes("rye bread")); for (const p of [ama, joel, keza]) { await p.go(); for (const x of ["home", "site", "words", "ranks", "links", "answers", "visitors", "approve", "tools", "setup"] as const) { const h = at(p, x); assert.ok(h.length > 200, x); assert.ok(!/undefined|NaN|\[object/.test(h), x); } }
});
test("two months more: the website goes down for a day, comes back, visits fall, and each thing is told once", async () => {
  const hit = (n: number): unknown[] => Array.from({ length: n }, () => ({ page: "/cakes", kind_of_source: "search", kind_of_device: "phone", first: true })), day = async (d: number, n: number): Promise<void> => { await later(1, "daily", ...(d % 7 ? [] : ["weekly"]), ...(d % 30 ? [] : ["monthly"])); for (let i = 0; i < n; i += 20) { await say({ key, origin: `https://${S}`, counted: hit(Math.min(20, n - i)) }); await tick(1); } };
  const all = (await say({ told: 1 })) as string[]; await say({ pages: { [`https://${S}/`]: "" } }); await day(1, 0); await tick(90); const down = ((await say({ told: 1 })) as string[]).slice(all.length); assert.equal(down.filter((x) => x === "query_site_down").length, 1, down.join()); await ama.go(); assert.ok(at(ama, "home").includes(W["qy_c_page_broken"]!), "the screens say so too");
  await say({ pages: pages(`<meta name="lynkquery" content="x">`) }); await tick(10); await ama.go(); assert.ok(!at(ama, "home").includes(W["qy_c_page_broken"]!)); for (let d = 2; d <= 60; d++) await day(d, d < 31 ? 40 : 10);
  const told = ((await say({ told: 1 })) as string[]).slice(all.length); assert.equal(told.filter((x) => x === "query_site_down").length, 1); assert.ok(!told.includes("automation_limited")); assert.ok(told.length < 10, told.join()); await ama.go(); for (const x of ["home", "visitors", "approve"] as const) assert.ok(!/undefined|NaN/.test(at(ama, x)));
});
test("somebody who only reads from now on loses the buttons, and somebody who left sees nothing", async () => {
  await say({ who: "keza", role: "auditor" }); await keza.go(); keza.v.f["follow"] = "x"; keza.v.act("follow"); assert.ok(!keza.w.live.followed(S).includes("x")); assert.equal(keza.w.live.role("Keza"), "viewer"); assert.ok(!at(keza, "words").includes('data-qy="follow"')); const out = who("stranger"); assert.equal(await out.go(), "closed");
});
