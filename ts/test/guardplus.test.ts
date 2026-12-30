import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveGuard } from "../src/guardlive.js";
import { LiveGuardPlus } from "../src/guardplus.js";
import type { LocKept } from "../src/location.js";

const T = Date.parse("2026-11-02T06:00:00Z") / 1000;
const make = () => { const c = { t: T }, g = new LiveGuard([{ id: "owe", role: "owner" }, { id: "dan", role: "driver" }], () => c.t); g.protect({ unit: "Van 1", kind: "vehicle", by: "owe" }); return { c, g, P: new LiveGuardPlus(g) }; };
const path = (rows: [number, boolean, number?][]): LocKept[] => rows.map(([t, inn, v], seq) => ({ device: "a", seq, t: T + t, lat: inn ? 0 : 100_000, lon: 0, acc_m: 5, state: "ok" as const, speed_mms: v ?? 0 }));
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), home = { shape: "circle" as const, lat: 0, lon: 0, radius_m: 200 };

test("an area with its own name tells arriving and leaving once, and nothing from before it was made", () => {
  const { c, P } = make(), k = path([[-120, false], [-60, false], [0, true], [60, true], [600, false], [660, false]]); assert.equal(P.addArea("dan", { name: "Home", zone: home, units: ["Van 1"], tell: ["arrives"] }).why, "not_allowed"); assert.equal(P.addArea("owe", { name: "Home", zone: home, units: ["Van 1"], tell: [] }).why, "tell"); const a = P.addArea("owe", { name: "Home", zone: home, units: ["Van 1"], tell: ["arrives", "leaves"] }).id!;
  assert.deepEqual(P.watch("Van 1", k).map((n) => [n.what, n.area, n.t - T]), [["arrives", a, 0], ["leaves", a, 600]]); assert.equal(P.watch("Van 1", k).length, 0); c.t = T + 300; P.addArea("owe", { name: "Shop", zone: home, units: ["Van 1"], tell: ["arrives"] }); assert.equal(P.watch("Van 1", k).length, 0, "it arrived before this area was made");
});
test("a speed limit counts only once every driver has read it, and two positions in a row", () => {
  const { c, P } = make(), fast = path([[100, false, 30_000], [160, false, 32_000], [220, false, 10_000], [280, false, 30_000]]); assert.equal(P.setSpeed("owe", "Van 1", 100, ["dan"]).why, "speed"); assert.ok(P.setSpeed("owe", "Van 1", 25_000, ["owe", "dan"]).ok); assert.equal(P.watch("Van 1", fast).length, 0, "Dan has not read it"); assert.equal(P.readSpeed("kim", "Van 1").why, "not_yours"); P.readSpeed("dan", "Van 1");
  assert.deepEqual(P.watch("Van 1", fast).map((n) => [n.what, n.value, n.t - T]), [["too_fast", 32_000, 100]]); c.t += 1; assert.ok(P.noSpeed("owe", "Van 1").ok);
});
test("the vehicle's battery is told as low after two readings, once until it is well again", () => {
  const { P } = make(); P.setBattery("owe", "Van 1", 12_000); assert.equal(P.battery("Van 1", 11_800, T), null); assert.equal(P.battery("Van 1", 11_700, T + 600)?.value, 11_700); assert.equal(P.battery("Van 1", 11_600, T + 1200), null); P.battery("Van 1", 12_600, T + 1800); P.battery("Van 1", 11_900, T + 2400); assert.ok(P.battery("Van 1", 11_900, T + 3000)); P.battery("Van 1", 12_600, T + 3600); P.battery("Van 1", 11_900, T + 4000); assert.equal(P.battery("Van 1", 11_900, T + 9000), null, "too far apart to count as two");
});
test("what the police know it by shows only while it is stolen; callers in order; a pack says what is missing", () => {
  const { g, P } = make(); assert.equal(P.setMarks("owe", "Van 1", { plate: "", colour: "", chassis: "" }).why, "marks"); assert.ok(P.setMarks("owe", "Van 1", { plate: "kda 123a", colour: "White", chassis: "jt-1234 5678" }).ok); assert.equal(P.marksFor("dan", "Van 1"), null); assert.equal(P.police("Van 1"), null); P.file("owe", "Van 1", { kind: "photo", name: "van.jpg", data: JPG, sha: "1" }); g.theft("Van 1", true, "owe"); assert.deepEqual([P.police("Van 1")!.plate, P.police("Van 1")!.chassis, !!P.police("Van 1")!.photo], ["KDA 123A", "JT12345678", true]); g.theft("Van 1", false, "owe"); assert.equal(P.police("Van 1"), null);
  assert.equal(P.setCallers("owe", "Van 1", [{ name: "Kim", contact: "0712345678" }]).why, "contact"); P.setCallers("owe", "Van 1", [{ name: "Kim", contact: "book" }, { name: "Lee", contact: "book" }]); assert.deepEqual(P.callers["Van 1"]!.map((c) => c.name), ["Kim", "Lee"]); assert.equal(P.file("owe", "Van 1", { kind: "photo", name: "x", data: new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]), sha: "2" }).why, "type");
  assert.deepEqual([P.pack("owe", "Van 1", "insurer")!.files.length, P.pack("owe", "Van 1", "insurer")!.missing], [1, ["registration", "insurance", "purchase"]]); assert.equal(P.pack("dan", "Van 1", "buyer"), null);
});
