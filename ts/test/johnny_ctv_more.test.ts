/** LynkCCTV's further tasks (claude/lynkomni-lynkcctv-beat-the-leaders.md, CTV-21 to CTV-40), on invented sites; each figure worked by hand. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveCameras } from "../src/camlive.js";
import { LiveCameraAlarms } from "../src/camalarmlive.js";
import { LiveCameraWatch } from "../src/camwatchlive.js";
import { LiveCameraCases } from "../src/camcaselive.js";
import { sha256, shaHex, shaUtf8 } from "../src/sha256.js";

const D = 86_400, T0 = 20_000 * D + 14 * 3600;
function world(names: string[], two = false) {
  let t = T0; const C = new LiveCameras([{ id: "o", role: "owner" }, { id: "m", role: "manager" }, { id: "g", role: "guard" }, { id: "x", role: "guard" }], "k", () => t), site = C.addSite({ name: "Market", two }, "o").id!, W = new LiveCameraWatch(new LiveCameraAlarms(C), "k"), Q = new LiveCameraCases(W);
  const r = C.addRecorder({ site, disk: 10 ** 12, room: 32 }, "o").id!, cam = Object.fromEntries(names.map((n) => [n, C.addCamera({ site, name: n, place: "public", kbps: 1000, recorder: r }, "o").id!]));
  C.give({ who: "g", live: true, recorded: true, export: false }, "o"); C.give({ who: "m", live: true, recorded: true, export: true }, "o");
  names.slice(1).forEach((n, i) => W.near.push({ a: cam[names[i]!]!, b: cam[n]!, least_s: 5, most_s: 120 }));
  for (const id of Object.values(cam)) for (let i = 0; i < 6; i += 1) assert.ok(C.piece({ camera: id, start: T0 - 3600 + i * 600, end: T0 - 3000 + i * 600, bytes: 1000, digest: shaHex(sha256(shaUtf8(`${id}${i}`))) }).ok);
  const saw = (id: string, n: string, at: number, kind: "person" | "vehicle", colour: string | null, x: object = {}) => assert.ok(W.add({ id, camera: cam[n]!, from: at, to: at + 10, kind, colour, at: [5000, 5000], ...x }).ok);
  return { C, W, Q, site, cam, saw, go: (s: number) => { t += s; } };
}

test("CTV-27: a lost child in a market is followed live by clothing, without any face matching", () => {
  const { C, W, Q, site, saw, go } = world(["gate", "fruit", "fish", "exit"]);
  saw("s1", "gate", T0 - 300, "person", "red"); const id = Q.start({ site, title: "Child in a red coat", seen: "s1" }, "g").id!;
  assert.deepEqual(Q.offers(id, "g"), []);
  go(60); saw("s2", "fruit", T0 - 230, "person", "red"); saw("s3", "fruit", T0 - 225, "person", "blue"); saw("s4", "fruit", T0 - 220, "person", "red");      // two in red and one in blue
  assert.deepEqual(Q.offers(id, "g").map((o) => o.id), ["s2", "s4"]);                                       // the blue one is never offered; the nearer in time first (60 and 70 seconds)
  assert.ok(Q.answer(id, "s2", false, "g").ok); assert.deepEqual(Q.offers(id, "g").map((o) => o.id), ["s4"]); assert.ok(Q.answer(id, "s4", true, "g").ok);
  go(60); saw("s5", "exit", T0 - 200, "person", "red"); assert.deepEqual(Q.offers(id, "g"), []);              // the exit is not beside the fruit stall
  saw("s6", "fish", T0 - 150, "person", null); assert.deepEqual(Q.offers(id, "g").map((o) => o.id), ["s6"]);   // the colour was not clear: still offered
  assert.ok(Q.answer(id, "s6", true, "g").ok); assert.deepEqual(Q.cases[0]!.trail, ["s1", "s4", "s6"]); assert.equal(W.faces.on, false);
  assert.ok(Q.back(id, "s4", "g").ok); assert.deepEqual(Q.cases[0]!.trail, ["s1"]);                             // it was another child after all
  assert.equal(Q.start({ site, title: "Mine", seen: "s1" }, "x").why, "not_allowed");                           // a guard with no right to the recordings
  assert.ok(C.log.some((l) => l.what === "looked" && l.by === "g"));
});

test("CTV-28: a theft across tills, a gate and six cameras becomes one case in ten minutes", () => {
  const { C, Q, site, cam, saw, go } = world(["door", "aisle", "till1", "till2", "yard", "gate"]), order = ["door", "aisle", "till1", "till2", "yard", "gate"];
  order.forEach((n, i) => saw(`p${i}`, n, T0 - 1200 + i * 60, "person", "black")); const began = C.now();
  Q.others = [{ kind: "sale", t: T0 - 1200 + 125, camera: cam["till1"]!, ref: "SALE-1" }, { kind: "sale", t: T0 - 1200 + 400, camera: cam["till1"]!, ref: "SALE-2" }, { kind: "gate", t: T0 - 1200 + 305, camera: cam["gate"]!, ref: "GATE-9" }];
  const id = Q.start({ site, title: "Two phones taken", seen: "p2" }, "m").id!;                                   // it begins in the middle, at the first till
  for (let i = 0; i < 5; i += 1) { go(60); const o = Q.offers(id, "m"); assert.ok(o.length); assert.ok(Q.answer(id, o[0]!.id, true, "m").ok); }
  assert.deepEqual(Q.cases[0]!.trail, ["p0", "p1", "p2", "p3", "p4", "p5"]);                                      // forward to the gate and back to the door
  assert.deepEqual(Q.around(id).map((o) => o.ref), ["SALE-1", "GATE-9"]);                                         // the later sale had nobody of this case beside it
  for (const o of Q.around(id)) assert.ok(Q.add(id, o, "m").ok); assert.ok(Q.note(id, "The cashier says two boxes were empty.", "m").ok); assert.ok(Q.person(id, { name: "Amina", part: "reported_by", note: "" }, "m").ok);
  assert.equal(Q.keep(id, "g").why, "not_allowed"); assert.ok(Q.keep(id, "m").ok); const p = C.packs[0]!;
  assert.deepEqual([p.cameras.length, p.start, p.end, p.missing.length, C.genuine(p)], [6, T0 - 1210, T0 - 880, 0, true]);      // ten seconds before the first and after the last (300 + 10)
  assert.deepEqual(Q.cases[0]!.facts.map((f) => f.kind), ["seen", "went", "went", "sale", "went", "went", "went", "gate", "note"]); assert.ok(C.now() - began <= 600);
});

test("CTV-29: the drafted story has one wrong sentence, and the person finds it from its clip", () => {
  const { Q, site, cam, saw } = world(["door", "aisle", "gate"], true); saw("a", "door", T0 - 600, "person", "white"); saw("b", "aisle", T0 - 560, "person", "white"); saw("c", "gate", T0 - 500, "person", "white");
  const id = Q.start({ site, title: "Broken window", seen: "a" }, "m").id!; Q.answer(id, "b", true, "m"); Q.answer(id, "c", true, "m"); assert.ok(Q.draft(id, "m").ok); const c = Q.cases[0]!, S = c.story!;
  assert.deepEqual(S.map((l) => [l.t, l.camera]), [[T0 - 600, cam["door"]], [T0 - 560, cam["aisle"]], [T0 - 500, cam["gate"]]]);      // each sentence opens its own moment
  assert.equal(Q.sign(id, "m", "o").why, "not_checked"); Q.check(id, S[0]!.fact, true, "", "m"); Q.check(id, S[2]!.fact, true, "", "m"); assert.equal(Q.check(id, S[1]!.fact, false, " ", "m").why, "reason_missing");
  assert.ok(Q.check(id, S[1]!.fact, false, "It was the cleaner in the aisle.", "m").ok); assert.equal(Q.sign(id, "g").why, "needs_manager"); assert.equal(Q.sign(id, "m").why, "needs_second"); assert.equal(Q.sign(id, "m", "m").why, "needs_second");
  assert.ok(Q.sign(id, "m", "o").ok); assert.ok(Q.genuine(id)); S[1]!.changed = "It was him."; assert.ok(!Q.genuine(id)); S[1]!.changed = "It was the cleaner in the aisle."; assert.ok(Q.genuine(id));
  Q.note(id, "One more thing", "m"); assert.equal(c.signed, null); assert.equal(c.story, null);                       // something new: the story is drafted and checked again
  assert.equal(Q.close(id, "solved", "", "m").why, "reason_missing"); assert.ok(Q.close(id, "solved", "The window was paid for.", "m").ok); assert.equal(Q.note(id, "later", "m").why, "closed");
});
