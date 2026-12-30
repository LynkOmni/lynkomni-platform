/** Johnny's twenty LynkMesh tasks, MSH-01 to MSH-20 (section 14, lane M4). Real devices, real rules, invented sample figures; every
 *  expected figure is worked by hand beside it. The leader's own names are in catalog/leaders.v1.json only. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test } from "node:test";
import { MESH } from "../src/mesh.generated.js";
import { meAskPieces, meIslands, meKeeper, mePieces, mePlanLinks } from "../src/mesh.js";
import type { MeArea, MeWay } from "../src/mesh.js";
import { LiveMesh, MeFile, meMeet } from "../src/meshlive.js";
import { SandboxMeshCloud } from "../src/meshsample.js";

const ALL: MeArea[] = ["sales", "kitchen", "stock", "queue", "tasks", "safety"], EVERY: MeWay[] = ["lan", "wifi_direct", "bluetooth"];
const setUp = () => {
  const c = { t: 1_800_000_000 }, cloud = new SandboxMeshCloud(() => c.t);
  const dev = (id: string, areas: MeArea[] = ALL, business = "shop", place = "p1", ways = EVERY): LiveMesh => { const pass = cloud.pass(id, business, place, areas); return new LiveMesh({ id, name: id, business, place, ways }, pass, cloud.keys(id), () => c.t); };
  return { c, cloud, dev };
};
const row = (d: LiveMesh, kind: string, key: string) => d.view().find((r) => r.kind === kind && r.key === key);

test("MSH-01 a sale reaches the cloud over seven devices in a row, and the answer comes back", () => {
  const { cloud, dev } = setUp(), d = Array.from({ length: 8 }, (_, i) => dev(`d${i}`)); d[0]!.batch("b1", "sale 12.50"); assert.equal(d[0]!.state("b1"), "queued");
  // a batch is copied by halves: 4, then 2, then 1, so a chain of record packets ends at the third device; a call for help goes on
  for (let i = 0; i < 7; i++) meMeet(d[i]!, d[i + 1]!, "bluetooth"); assert.equal(d.filter((x) => x.held.has("b1")).length, 3); assert.equal(d[0]!.state("b1"), "sent");
  assert.equal(d[2]!.upload("wifi", cloud.take), 1); for (let i = 2; i > 0; i--) meMeet(d[i]!, d[i - 1]!, "bluetooth"); assert.equal(d[0]!.state("b1"), "accepted"); assert.equal(cloud.got.length, 1); assert.ok(d.every((x) => !x.held.has("b1")) || !d[0]!.held.has("b1"));
});
test("MSH-02 a call for help passes eight devices and no further, and over a low battery", () => {
  const { dev } = setUp(), d = Array.from({ length: 10 }, (_, i) => dev(`d${i}`, ALL, i ? `other${i}` : "shop")); for (const x of d) { x.battery = 3; x.carry = false; } d[0]!.batch("s1", "help", "sos"); for (let i = 0; i < 9; i++) meMeet(d[i]!, d[i + 1]!, "bluetooth");
  assert.deepEqual(d.map((x) => x.held.has("s1")), [true, true, true, true, true, true, true, true, true, false]);   // eight hops: devices 1 to 8
});
test("MSH-03 the kitchen and the till show the same tickets with the internet down", () => {
  const { dev } = setUp(), till = dev("till", ["kitchen", "sales"]), cook = dev("cook", ["kitchen"]); till.write("TicketShared", "T1", "new"); till.write("TicketShared", "T2", "new"); meMeet(till, cook, "lan"); cook.write("TicketShared", "T1", "ready"); till.write("TicketShared", "T1", "cooking"); meMeet(cook, till, "lan");
  assert.equal(row(till, "TicketShared", "T1")!.value, "ready"); assert.equal(row(cook, "TicketShared", "T1")!.value, "ready", "a step never goes back"); assert.deepEqual(till.view(), cook.view());
});
test("MSH-04 three tills sell the same stock apart and agree to the unit", () => {
  const { dev } = setUp(), a = dev("a"), b = dev("b"), c = dev("c"); a.write("StockMoved", "bread", 100); meMeet(a, b, "lan"); meMeet(b, c, "lan"); a.write("StockMoved", "bread", -7); b.write("StockMoved", "bread", -12); c.write("StockMoved", "bread", -30); a.write("StockMoved", "bread", -1);
  assert.equal(row(a, "StockMoved", "bread")!.value, 92);   // 100 - 7 - 1
  meMeet(a, b, "bluetooth"); meMeet(b, c, "bluetooth"); meMeet(a, b, "bluetooth"); for (const x of [a, b, c]) assert.equal(row(x, "StockMoved", "bread")!.value, 50);   // 100 - 7 - 1 - 12 - 30
});
test("MSH-05 two people count the same shelf apart: the later shows, the other is kept for a person", () => {
  const { dev } = setUp(), a = dev("a"), b = dev("b"); a.write("StockCounted", "milk", 14); b.write("StockCounted", "tea", 3); b.write("StockCounted", "milk", 12); meMeet(a, b, "lan"); const r = row(a, "StockCounted", "milk")!; assert.equal(r.value, 12); assert.deepEqual(r.check, ["14"]); assert.deepEqual(row(b, "StockCounted", "milk"), r);
  a.write("StockCounted", "milk", 13); meMeet(a, b, "lan"); assert.deepEqual(row(b, "StockCounted", "milk"), { kind: "StockCounted", key: "milk", value: 13 }, "somebody who had seen both settled it");
});
test("MSH-06 a removed phone learns nothing more, although everybody is offline", () => {
  const { cloud, dev } = setUp(), a = dev("a"), b = dev("b"), lost = dev("lost"); a.write("TaskShared", "t1", "before"); meMeet(a, lost, "lan"); a.hear(cloud.remove("lost"), "cloud"); meMeet(a, b, "bluetooth"); a.write("TaskShared", "t2", "after"); meMeet(a, b, "bluetooth"); assert.equal(row(b, "TaskShared", "t2")!.value, "after", "the others got their new keys from each other");
  const n = lost.recs.size; meMeet(b, lost, "bluetooth"); assert.equal(lost.recs.size, n); assert.deepEqual(lost.view(), []); assert.ok(lost.out); assert.equal(lost.write("TaskShared", "t3", "x").why, "removed");
});
test("MSH-07 a stranger's device carries a sealed batch and can neither read nor change it", () => {
  const { cloud, dev } = setUp(), a = dev("a"), s = dev("s", ALL, "neighbour", "p9"); a.write("SaleShared", "s1", "secret"); a.batch("b1", "secret takings"); const m = meMeet(a, s, "bluetooth"); assert.equal(m.b.records, 0); assert.equal(m.b.packets, 1); assert.equal(s.recs.size, 0);
  const p = s.held.get("b1")!; p.body = `${p.body.slice(0, -4)}9}"}`; s.upload("wifi", cloud.take); assert.equal(cloud.got.length, 0, "a changed batch is refused"); meMeet(s, a, "lan"); assert.equal(a.state("b1"), "sent", "and the good one still counts"); a.upload("wifi", cloud.take); assert.equal(cloud.got.length, 1);
});
test("MSH-08 nobody but the cloud can say accepted", () => {
  const { dev } = setUp(), a = dev("a"), liar = dev("liar"); a.batch("b1", "x"); liar.answers.set("b1", { id: "b1", ok: true, at: 0, signed: { text: '{"id":"b1","ok":true,"at":0}', sig: "made up" } }); meMeet(a, liar, "lan"); assert.notEqual(a.state("b1"), "accepted");
});
test("MSH-09 a device that sends wrong packets is left out for fifteen minutes, and the owner is told without blame", () => {
  const { c, dev } = setUp(), a = dev("a"), broken = dev("broken"); for (let i = 0; i < 5; i++) broken.answers.set(`x${i}`, { id: `x${i}`, ok: true, at: 0, signed: { text: "{}", sig: "noise" } }); meMeet(a, broken, "lan"); assert.deepEqual(a.told, [{ what: "left_out", id: "broken" }]);
  broken.answers.clear(); broken.write("TaskShared", "t", "ok"); assert.equal(meMeet(a, broken, "lan").a.why, "left_out"); c.t += 900; assert.equal(meMeet(a, broken, "lan").a.records, 1);
});
test("MSH-10 two hundred batches, five carriers, one each in the cloud", () => {
  const { cloud, dev } = setUp(), a = dev("a"), s = Array.from({ length: 5 }, (_, i) => dev(`s${i}`, ALL, `o${i}`, "x")); for (let i = 0; i < 200; i++) a.batch(`b${String(i).padStart(3, "0")}`, `sale ${i}`); for (const x of s) meMeet(a, x, "wifi_direct", 1e7);
  // 200 packets in one meeting are under the 240 a minute; each carrier halves what is left: 4 -> 2 to the first, 1 to the second, none after
  assert.deepEqual(s.map((x) => x.held.size), [200, 200, 0, 0, 0]); for (const x of s) x.upload("wifi", cloud.take); a.upload("wifi", cloud.take); assert.equal(cloud.got.length, 200); assert.equal(new Set(cloud.got.map((g) => g.id)).size, 200); assert.equal(a.health().waiting, 0); assert.equal(cloud.seen, 600);   // 200 from each of two carriers and from the device itself
});
test("MSH-11 the shop's Wi-Fi goes and nobody is left alone", () => {
  const ids = Array.from({ length: 12 }, (_, i) => `d${String(i).padStart(2, "0")}`), dv = Object.fromEntries(ids.map((i) => [i, ["lan", "bluetooth"]])), all = (ws: string[]) => ids.flatMap((a, i) => ids.slice(i + 1).map((b) => [a, b, ws] as [string, string, string[]]));
  assert.equal(meIslands(ids, mePlanLinks(dv, all(["lan", "bluetooth"]))).length, 1); const l = mePlanLinks(dv, all(["bluetooth"])); assert.equal(meIslands(ids, l).length, 1); for (const i of ids) assert.ok(l.filter((k) => k.a === i || k.b === i).length <= 4, "Bluetooth holds four");
  assert.ok(ids.every((i) => l.filter((k) => k.a === i || k.b === i).length >= 2), "everybody keeps a second way");
});
test("MSH-12 only what is missing goes, never the whole again", () => {
  const { dev } = setUp(), a = dev("a"), b = dev("b"); for (let i = 0; i < 100; i++) a.write("StockMoved", "x", 1); assert.equal(meMeet(a, b, "lan").b.records, 100); a.write("StockMoved", "x", 1); const m = meMeet(a, b, "lan"); assert.equal(m.b.records, 1); assert.equal(meMeet(a, b, "lan").b.bytes, 0);
});
test("MSH-13 a meeting too short for everything: what matters first, the rest next time, nothing twice", () => {
  const { dev } = setUp(), a = dev("a"), b = dev("b"); for (let i = 0; i < 20; i++) a.write("TaskShared", `t${i}`, "x".repeat(300)); a.batch("big", "y".repeat(9000)); a.batch("sos", "help", "sos"); const one = a.recs.get("a|1")!.sealed.length, room = a.held.get("sos")!.size + one * 3 + 100; meMeet(a, b, "bluetooth", room);
  assert.ok(b.held.has("sos")); assert.ok(!b.held.has("big")); assert.equal(b.recs.size, 3); meMeet(a, b, "bluetooth"); assert.equal(b.recs.size, 20); assert.ok(b.held.has("big"));
});
test("MSH-14 carrying never costs the carrier more than the owner allowed", () => {
  const { c, cloud, dev } = setUp(), s = dev("s", ALL, "neighbour", "z"), d = Array.from({ length: 4 }, (_, i) => dev(`d${i}`)); d.forEach((x, i) => { x.batch(`b${i}`, "z".repeat(2_000_000)); s.held.set(`b${i}`, { ...x.held.get(`b${i}`)!, own: false, from: x.o.id }); }); s.batch("mine", "my own");
  s.upload("mobile", cloud.take); assert.equal(cloud.got.length, 3, "its own and two of two million: 6 million would pass 5,242,880"); assert.ok(cloud.got.some((g) => g.id === "mine")); c.t += 86_400; s.upload("mobile", cloud.take); assert.equal(cloud.got.length, 5); s.carry = false; d[0]!.batch("n", "x"); assert.equal(meMeet(d[0]!, s, "lan").b.packets, 0);
});
test("MSH-15 a photo of 700,000 bytes comes from two neighbours in pieces, one of them broken", () => {
  const text = Array.from({ length: 700_000 }, (_, i) => String.fromCharCode(97 + (i * 7) % 26)).join(""), n = mePieces(700_000)!; assert.equal(n, 11);   // ten of 65,536 are 655,360; 44,640 are left
  const { cloud, dev } = setUp(); dev("a"); const k = cloud.keys("a"), P = Array.from({ length: n }, (_, i) => text.slice(i * MESH.file.piece, (i + 1) * MESH.file.piece)), f = new MeFile(700_000, P.map((p) => k.print(p)), (p) => k.print(p)); const ask = meAskPieces(n, f.held(), { b: P.map((_, i) => i), c: [0, 1, 2, 3, 4, 5] });
  assert.equal(ask.filter(([, w]) => w === "b").length, 6); assert.equal(ask.filter(([, w]) => w === "c").length, 5); for (const [i, w] of ask) f.take(i, w === "c" && i === 0 ? "broken" : P[i]!); assert.equal(f.whole(), null); assert.deepEqual(meAskPieces(n, f.held(), { b: P.map((_, i) => i) }), [[Array.from({ length: n }, (_, i) => i).find((i) => !f.held().includes(i))!, "b"]].slice(0, 1)); for (const [i] of meAskPieces(n, f.held(), { b: P.map((_, i) => i) })) f.take(i, P[i]!); assert.equal(f.whole(), text);
});
test("MSH-16 a waiter's phone carries the stock records it may not read", () => {
  const { dev } = setUp(), store = dev("store", ["stock"]), waiter = dev("waiter", ["kitchen"]), office = dev("office", ["stock"]); store.write("StockMoved", "wine", 6); meMeet(store, waiter, "bluetooth"); assert.deepEqual(waiter.view(), []); assert.equal(waiter.recs.size, 1); assert.equal(waiter.write("StockMoved", "wine", 1).why, "area"); meMeet(waiter, office, "bluetooth"); assert.equal(row(office, "StockMoved", "wine")!.value, 6);
});
test("MSH-17 the device that keeps everything goes and the next takes over", () => {
  const d = [{ id: "phone", mains: false, ways: ["lan"], since: 1, on: true }, { id: "till", mains: true, ways: ["lan"], since: 9, on: true }, { id: "tablet", mains: true, ways: ["bluetooth"], since: 2, on: true }]; assert.equal(meKeeper(d), "till"); d[1]!.on = false; assert.equal(meKeeper(d), "tablet"); d[2]!.on = false; assert.equal(meKeeper(d), "phone"); d[0]!.on = false; assert.equal(meKeeper(d), null);
});
test("MSH-18 a card number or an order to pay never travels", () => {
  const { dev } = setUp(), a = dev("a"); assert.equal(a.write("TaskShared", "note", "card 4111 1111 1111 1111").why, "card"); assert.ok(a.write("TaskShared", "note", "order 4111 1111 1111 1112").ok, "no card has that number"); assert.equal(a.write("PaymentOrder" as never, "p", 5).why, "kind"); assert.equal(a.write("StockMoved", "x", 1.5).why, "whole");
});
test("MSH-19 two weeks without internet: the pass ends, the sales do not", () => {
  const { c, cloud, dev } = setUp(), a = dev("a"), b = dev("b"); a.batch("b1", "old sale"); meMeet(a, b, "lan"); c.t += 7 * 86_400; a.tidy(); b.tidy(); assert.ok(a.held.has("b1")); assert.ok(!b.held.has("b1"), "another device lets go after seven days"); c.t += 7 * 86_400; assert.equal(a.write("TaskShared", "t", "x").why, "area"); assert.equal(meMeet(a, b, "lan").b.records, 0); a.tidy(); a.upload("mobile", cloud.take); assert.equal(a.state("b1"), "accepted");
});
test("MSH-20 a market day: thirty devices of six shops, one with internet, everything arrives once and every shop sees only its own", () => {
  const { c, cloud, dev } = setUp(), d = Array.from({ length: 30 }, (_, i) => dev(`d${String(i).padStart(2, "0")}`, ALL, `shop${i % 6}`, "m")); d.forEach((x, i) => { x.batch(`b${i}`, `takings ${i}`); x.write("StockMoved", "apples", -(i + 1)); });
  d[29]!.online = true; let r = 7; const next = (n: number): number => (r = (r * 1103515245 + 12345) % 2147483648) && Math.floor(r / 65536) % n; for (let k = 0; k < 6000; k++) { const a = next(30), b = next(30); c.t += 2; if (a !== b) meMeet(d[a]!, d[b]!, "bluetooth"); if (k % 5 === 0) d[29]!.upload("wifi", cloud.take); if (k % 50 === 0) for (const x of d) x.tidy(); }
  assert.equal(new Set(cloud.got.map((g) => g.id)).size, cloud.got.length, "never twice"); assert.equal(cloud.got.length, 30); assert.ok(d.every((x, i) => x.state(`b${i}`) === "accepted"));
  for (let s = 0; s < 6; s++) for (const x of d.filter((_, i) => i % 6 === s)) assert.deepEqual(x.view(), [{ kind: "StockMoved", key: "apples", value: -(5 * (s + 1) + 60) }]);   // devices s, s+6 .. s+24 wrote s+1 .. s+25: 5(s+1) + 6+12+18+24
});
test("MSH-21 one phone of a long shop has internet: every sale goes out through it and every answer comes back", () => {
  const { c, cloud, dev } = setUp(), d = Array.from({ length: 8 }, (_, i) => dev(`d${i}`)); d.forEach((x, i) => x.batch(`b${i}`, `takings ${i}`)); d[7]!.online = true;
  const round = (): void => { c.t += 60; for (let i = 0; i < 7; i++) meMeet(d[i]!, d[i + 1]!, "bluetooth"); if (d[7]!.online) d[7]!.upload("wifi", cloud.take); };   // each hears only its neighbours
  for (let i = 0; i < 16; i++) round();
  assert.deepEqual(d.map((x) => x.toInternet()), [7, 6, 5, 4, 3, 2, 1, 0]); assert.equal(cloud.got.length, 8); assert.ok(d.every((x, i) => x.state(`b${i}`) === "accepted")); assert.ok(d.every((x) => x.held.size === 0), "nobody keeps a copy the cloud has answered");
  d[7]!.online = false; for (let i = 0; i < 20; i++) round(); assert.ok(d.every((x) => x.toInternet() === null), "a way that is gone is forgotten");
});
test("the days the phone apps are held to are current (tools/mesh_device_vectors.mjs)", () => {
  assert.match(execFileSync(process.execPath, [new URL("../../../tools/mesh_device_vectors.mjs", import.meta.url).pathname, "--check"], { encoding: "utf8" }), /current/);
});
test("the picture of who is joined to whom, ways switched off, and what a device may see", () => {
  const { cloud, c, dev } = setUp(), a = dev("a"), b = dev("b"), d = dev("d"), n = dev("n", ALL, "other");
  meMeet(b, d, "wifi_direct"); meMeet(b, n, "bluetooth"); meMeet(a, b, "lan");
  // a hears b; b says it is joined to d. The neighbour n that b hears is not a's business and is never told
  assert.deepEqual(a.picture(), { nodes: [{ id: "a", name: "a", me: true, same: true }, { id: "b", name: "b", me: false, same: true }, { id: "d", name: "d", me: false, same: true }], lines: [{ a: "a", b: "b", way: "lan" }, { a: "b", b: "d", way: "wifi_direct" }] });
  c.t += MESH.near.gone_s; assert.equal(a.picture().nodes.length, 1, "nobody heard for five minutes is drawn");
  b.wayOff.add("bluetooth"); assert.deepEqual(b.ways(), ["lan", "wifi_direct"]); assert.equal(meMeet(a, b, "bluetooth").a.why, "way"); assert.equal(meMeet(a, b, "lan").a.ok, true);
  assert.equal(a.write("StockMoved", "rice", -2).ok, true); meMeet(a, b, "lan"); assert.equal(row(b, "StockMoved", "rice")?.value, -2);
  // stock is taken away from b: what comes afterwards stays closed for it, and the others go on
  const w = cloud.change("b", ["sales", "tasks"]); a.hear(w, "cloud"); meMeet(a, b, "lan"); meMeet(a, d, "lan"); assert.deepEqual(b.areas(), ["sales", "tasks"]); assert.equal(b.out, false);
  a.write("StockMoved", "rice", -3); a.write("TaskShared", "clean", "done"); meMeet(a, b, "lan"); meMeet(b, d, "wifi_direct"); assert.equal(row(b, "StockMoved", "rice"), undefined); assert.equal(row(b, "TaskShared", "clean")?.value, "done"); assert.equal(b.write("StockMoved", "rice", 1).why, "area");
  assert.equal(row(d, "StockMoved", "rice")?.value, -5, "b carried it on without being able to open it");
});
test("a file goes between devices in checked pieces, over Wi-Fi only, to those who may see it", () => {
  const { dev } = setUp(), a = dev("a"), b = dev("b"), d = dev("d", ["sales"]), body = "x".repeat(MESH.file.piece * 2 + 10);
  assert.equal(a.shareFile("f1", "menu.pdf", "tasks", body).ok, true); assert.equal(a.shareFile("f2", "4111 1111 1111 1111", "tasks", "y").why, "name"); assert.equal(a.shareFile("f2", "e", "tasks", "").why, "size"); assert.equal(d.shareFile("f2", "e", "tasks", "y").why, "area");
  meMeet(a, b, "bluetooth"); assert.equal(b.fileList().length, 0);
  meMeet(a, b, "lan", MESH.file.piece + 4_000); assert.deepEqual(b.fileList().map((f) => [f.name, f.by, f.percent]), [["menu.pdf", "a", 66]], "two of three pieces fit: the first and the short last one"); assert.equal(b.openFile("f1"), null);
  meMeet(a, b, "lan"); assert.equal(b.openFile("f1"), body); meMeet(b, d, "lan"); assert.equal(d.files.size, 0, "d works with sales only");
  b.dropFile("f1"); meMeet(a, b, "lan"); assert.equal(b.fileList().length, 0, "it does not come back by itself"); assert.equal(a.fileList()[0]!.percent, 100);
});
test("two counts made apart: a person chooses, and every device stops asking", () => {
  const { dev } = setUp(), a = dev("a"), b = dev("b"); a.write("StockCounted", "tea", 40); b.write("StockCounted", "tea", 38); meMeet(a, b, "lan");
  const r = row(a, "StockCounted", "tea")!; assert.equal(r.value, 38); assert.deepEqual(r.check, ["40"]); assert.equal(a.settle("StockCounted", "tea", 39).why, "value"); assert.equal(a.settle("StockCounted", "tea", 40).ok, true); assert.equal(a.settle("StockCounted", "tea", 40).why, "nothing");
  meMeet(a, b, "lan"); assert.deepEqual(row(b, "StockCounted", "tea"), { kind: "StockCounted", key: "tea", value: 40 });
});
