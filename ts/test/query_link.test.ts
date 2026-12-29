/** The page of a device against the real door of the cloud (services/query_door.py, run by tests/query_door_lines.py): what is done on the
 *  device arrives once, the page comes back from the business's own records, and without a connection everything stays and waits. */
import assert from "node:assert/strict";
import test from "node:test";
import { QyLink } from "../src/querylink.js";
import type { QyReply } from "../src/querylink.js";
import { qyDump, qyWorld } from "../src/queryload.js";
import type { QyScreen } from "../src/queryload.js";

import { C, W, clock as T, device, random, read, say, store, tick, view } from "./query_cloud.js";

test("what a device keeps is what the cloud sent, and opens as the same page", () => {
  const V = read("contract/vectors/query-screen.v1.json") as { now: number; cases: Record<string, QyScreen> };
  for (const [k, x] of Object.entries(V.cases)) { const w = qyWorld(structuredClone(x), () => V.now), back = qyDump(w, x.kept.who); assert.deepEqual(JSON.parse(JSON.stringify(back)), { kept: { ...x.kept, words: Object.fromEntries(Object.entries(x.kept.words).filter(([, l]) => l.length)) }, world: x.world }, k); }
});
test("from nothing to the first figures: website, proof, counter, words and the first check", async () => {
  const { link, keep } = device("Ama", "owner"); assert.equal(link.open(), null); assert.equal(await link.sync(), "fresh"); const v = view(link.world!, link), q = () => link.world!.live;
  assert.ok(v.draw().includes(W["qy_site_label"]!)); assert.ok(!v.draw().includes(W["qy_not_shared"]!)); v.f["site"] = "ama-cafe.example"; v.act("site"); assert.equal(v.page, "home"); assert.equal(await link.sync(), "fresh"); v.fresh(link.world!);
  assert.equal(link.world!.site, "ama-cafe.example"); const mark = q().sites.get("ama-cafe.example")!.mark!; assert.ok(v.draw().includes(mark));
  v.act("prove"); assert.equal(await link.sync(), "fresh"); v.fresh(link.world!); assert.ok(v.draw().includes(W["qy_sh_wait"]!)); await say({ line: `<meta name="lynkquery" content="${mark}">` }); await tick(10); await link.sync(); v.fresh(link.world!); assert.equal(q().sites.get("ama-cafe.example")!.proven, true);
  v.act("counter:on"); v.f["follow"] = "rye bread\nbirthday cake"; v.act("follow"); v.act("check"); assert.equal(await link.sync(), "fresh"); v.fresh(link.world!); assert.equal(link.world!.report.running, true); await tick(120); assert.equal(await link.sync(), "fresh"); v.fresh(link.world!);
  assert.ok(link.world!.health !== null); assert.ok(q().sites.get("ama-cafe.example")!.key); assert.deepEqual(q().followed("ama-cafe.example"), ["rye bread", "birthday cake"]); const h = v.draw(); assert.ok(h.includes("Done: 4 of 5")); assert.ok(h.includes(W["qy_three"]!)); assert.equal((h.match(/<ol class="qv-three">.*?<\/ol>/s)![0].match(/<li>/g) ?? []).length, 3, "three things, from the faults found, with no made-up money");
  assert.equal(await link.sync(), "same", "nothing new is not sent again"); assert.ok(keep.v);
  v.act("logkey"); assert.equal(await link.sync(), "fresh"); assert.ok(link.key.length > 20); assert.ok(!keep.v!.includes(link.key), "a key shown once is never kept");
});
test("without a connection everything opens, waits, and arrives once even when the answer is lost", async () => {
  const keep = store(), one = device("Keza", "staff", keep); await one.link.sync(); one.net.on = false; let v = view(one.link.world!, one.link); v.f["follow"] = "mandazi"; v.act("follow"); assert.equal(await one.link.sync(), "offline"); assert.ok(v.draw().includes("Figures of 20"));
  const two = device("Keza", "staff", keep); two.net.on = false; const w = two.link.open()!; v = view(w, two.link); assert.deepEqual(w.live.followed(w.site), ["rye bread", "birthday cake", "mandazi"], "the page opens with the work that waits"); assert.equal(two.link.waits, 1);
  v.act("check"); assert.equal(two.link.waits, 2); two.net.on = true; two.net.lose = 1; assert.equal(await two.link.sync(), "offline"); assert.equal(two.link.waits, 2); assert.equal(await two.link.sync(), "fresh"); assert.equal(two.link.waits, 0); assert.equal(two.net.calls[0]!.changes[0]!.seq, two.net.calls[1]!.changes[0]!.seq);
  const said = two.link.world!.live.log.filter((x) => x.who === "Keza" && x.what === "follow"); assert.equal(said.length, 1, "counted once");
  v.fresh(two.link.world!); v.f["follow"] = "scones"; v.act("follow"); assert.ok(two.link.world!.live.changes.at(-1)!.seq > 1, "numbers go on, never from the start"); await two.link.sync(); assert.ok(two.link.world!.live.followed(w.site).includes("scones"));
  assert.equal(device("Joel", "manager", keep).link.open(), null, "another person on this device never sees it"); assert.equal(keep.v, null);
});
test("a business too big to keep whole on a device: the work that waits is kept all the same, and the page list comes when asked", async () => {
  const keep = store(), a = device("Keza", "staff", keep); await a.link.sync(); const w = a.link.world!; w.voice = Array.from({ length: 200_000 }, (_, i) => ({ word: `word number ${i}`, mine: 1, all: 2 })); a.net.on = false;
  const v = view(w, a.link); v.f["follow"] = "crumpets"; v.act("follow"); assert.equal(await a.link.sync(), "offline"); assert.ok(keep.v!.length < 4_194_304); const b = device("Keza", "staff", keep), x = b.link.open()!; assert.equal(b.link.waits, 1); assert.deepEqual(x.voice, []);
  assert.equal(await b.link.sync(), "fresh", "the lists come back by themselves"); assert.ok(b.link.world!.live.followed(x.site).includes("crumpets"));
  const u = view(b.link.world!, b.link); u.act("wholelist"); assert.equal(u.note!.text, W["qy_moment"]); await b.link.sync(); assert.ok(b.link.world!.list!.includes("<urlset"));
});
test("many pages and words come side by side, asked offline, and again when the answer was lost", async () => {
  const d = device("Keza", "staff"); await d.link.sync(); d.net.on = false; let v = view(d.link.world!, d.link); v.page = "tools"; v.f["tbin"] = "/rye\nrye bread\nhttps://other.example/x"; v.act("table"); assert.equal(v.note!.text, W["qy_moment"]); assert.equal(await d.link.sync(), "offline");
  d.net.on = true; d.net.lose = 1; assert.equal(await d.link.sync(), "offline"); assert.equal(await d.link.sync(), "fresh"); assert.equal(d.link.world!.table!.length, 3); v = view(d.link.world!, d.link); v.page = "tools"; const h = v.draw();
  for (const x of ["/rye", "rye bread", W["qy_tb_b"]!, W["qy_why_not_yours"]!]) assert.ok(h.includes(x), x); assert.equal(d.link.world!.table, null); assert.ok(v.draw().includes(W["qy_why_not_yours"]!), "it stays until another list is asked for");
});
test("two pages come side by side, again when the answer was lost", async () => {
  const d = device("Keza", "staff"); await d.link.sync(); let v = view(d.link.world!, d.link); v.page = "tools"; v.draw(); const own = d.link.world!.pages.filter((p) => p.title).map((p) => new URL(p.address).pathname); assert.ok(own.length > 1); v.f["prmine"] = own[0]!; v.f["prother"] = own[1]!; v.act("pair"); assert.equal(v.note!.text, W["qy_moment"]);
  d.net.lose = 1; assert.equal(await d.link.sync(), "offline"); await d.link.sync(); assert.ok(d.link.world!.pair); v = view(d.link.world!, d.link); v.page = "tools"; const h = v.draw(); assert.ok(h.includes(W["qy_pr_words"]!)); assert.equal(d.link.world!.pair, null); assert.ok(v.draw().includes(W["qy_pr_words"]!));
});
test("the owner takes everything along, and removes a website only by typing its address", async () => {
  const codes: string[] = [], a = device("Ama", "owner", undefined, undefined, "desk-2", { take: (x) => { codes.push(x); } }); await a.link.sync(); const v = view(a.link.world!, a.link); v.page = "setup"; assert.ok(v.draw().includes(W["qy_lv_do"]!));
  v.act("everything"); assert.equal(v.note!.text, W["qy_moment"]); await a.link.sync(); assert.equal(codes.length, 1); assert.ok(codes[0]!.length > 40); v.fresh(a.link.world!);
  v.f["lvsite"] = "other.example"; v.act("siteout"); assert.equal(v.note!.text, W["qy_why_not_same"]); v.f["lvsite"] = " www.ama-cafe.example "; v.act("siteout"); assert.equal(v.note!.ok, true); await a.link.sync(); v.fresh(a.link.world!); assert.ok(v.draw().includes(W["qy_lv_keep"]!));
  v.act("sitekeep"); await a.link.sync(); v.fresh(a.link.world!); assert.ok(v.draw().includes(W["qy_lv_out"]!));
  const b = device("Joel", "manager", undefined, undefined, "desk-3"); await b.link.sync(); const u = view(b.link.world!, b.link); u.page = "setup"; assert.ok(!u.draw().includes(W["qy_lv_do"]!)); u.act("everything"); assert.equal(u.note!.text, W["qy_why_not_allowed"]);
});
test("work done while a round is on its way is never lost, and what the cloud refuses is said with its reason", async () => {
  const { link } = device("Joel", "manager"); await link.sync(); const v = view(link.world!, link), live = link.world!.live; v.f["follow"] = "bagels"; v.act("follow"); const going = link.sync(); v.f["follow"] = "pretzels"; v.act("follow"); assert.equal(await link.sync(), "waits"); assert.equal(await going, "fresh"); assert.ok(["bagels", "pretzels"].every((x) => link.world!.live.followed(link.world!.site).includes(x)));
  assert.notEqual(link.world!.live, live); link.world!.live.changes.push({ seq: ++link.world!.live.lastSeq, at: T(), kind: "counter", data: { site: link.world!.site, on: false }, state: "queued", why: null }); await link.sync(); v.fresh(link.world!); const h = v.draw(); assert.ok(h.includes(W["qy_not_taken"]!)); assert.ok(h.includes(W["qy_why_not_allowed"]!)); v.act("seen"); assert.ok(!v.draw().includes(W["qy_not_taken"]!));
});
test("somebody who may no longer look keeps nothing, and a strange answer changes nothing", async () => {
  const keep = store(), a = device("Keza", "staff", keep); await a.link.sync(); assert.ok(keep.v); const b = device("Keza", "gone", keep); b.link.open(); assert.equal(await b.link.sync(), "closed"); assert.equal(keep.v, null); assert.equal(b.link.world, null);
  for (const x of [null, "<html>", { state: "ok" }, { state: "ok", changes: 1, asks: [] }] as unknown[]) { const l = new QyLink("Ama", async () => x as QyReply, store(), T, random); assert.equal(await l.sync(), "offline"); assert.equal(l.world, null); }
  const broken = store(); broken.v = "{not"; const l = new QyLink("Ama", async () => null, broken, T, random); assert.equal(l.open(), null); assert.equal(broken.v, null);
});
test("another website opens on its own figures", async () => {
  const { link } = device("Ama", "owner", store(), { on: true, lose: 0, calls: [] }, "laptop"); await link.sync(); const v = view(link.world!, link); v.f["site"] = "good-oven.example"; v.act("site"); await link.sync(); assert.equal(link.world!.site, "ama-cafe.example"); v.fresh(link.world!); v.page = "home"; assert.ok(v.draw().includes('data-qy="open:good-oven.example"')); assert.equal(await link.sync("good-oven.example"), "fresh"); assert.equal(link.world!.site, "good-oven.example"); v.fresh(link.world!); assert.equal(link.world!.health, null); assert.ok(v.draw().includes(W["qy_no_data"]!));
});
test("switched off for maintenance: the page of before stays, the work waits and arrives once; look only shows and takes nothing", async () => {
  const keep = store(), a = device("Keza", "staff", keep, undefined, "desk-9"); await a.link.sync(); const v = view(a.link.world!, a.link), site = a.link.world!.site, live = (): string[] => a.link.world!.live.followed(site); await say({ switch: "off" });
  v.f["follow"] = "crackers"; v.act("follow"); v.act("check"); assert.equal(await a.link.sync(), "rests"); assert.deepEqual([a.link.rest!.position, a.link.rest!.why, a.link.rest!.back_at! > T(), a.link.rest!.try_again_s], ["off", "New storage", true, 3600]); assert.equal(a.link.waits, 2); assert.ok(live().includes("crackers"));
  assert.equal(a.link.due(), false, "nobody asks every few seconds meanwhile"); const again = device("Keza", "staff", keep, undefined, "desk-9"); again.link.open(); assert.equal(again.link.waits, 2, "kept on the device, also after closing it"); const first = device("Ama", "owner"); assert.equal(await first.link.sync(), "rests"); assert.equal(first.link.world, null); assert.equal(first.link.rest!.position, "off");
  await say({ switch: "on" }); await say({ switch: "look" }); assert.equal(await a.link.sync(), "rests"); assert.equal(a.link.waits, 2); assert.equal(await first.link.sync(), "rests"); assert.equal(first.link.world!.site, site); assert.ok(!first.link.world!.live.followed(site).includes("crackers")); assert.equal(first.link.world!.live.online, false);
  await say({ switch: "on" }); assert.equal(await a.link.sync(), "fresh"); assert.equal(a.link.rest, null); assert.equal(a.link.waits, 0); assert.ok(live().includes("crackers")); assert.equal(await first.link.sync(), "fresh"); assert.equal(first.link.world!.live.log.filter((x) => x.what === "follow" && x.about.includes("crackers")).length <= 1, true);
});
