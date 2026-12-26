/** CTV-38 (LynkCCTV, improvement 30): a visitor scans the sign and gets their own video, with everyone else blurred. An invented shop;
 *  every figure worked by hand. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveVisitor } from "../src/camvisitor.js";
import { CCTV_RULES } from "../src/cctv.generated.js";
import { LiveCameras } from "../src/camlive.js";
import { sha256, shaHex, shaUtf8 } from "../src/sha256.js";
const D = 86_400, T0 = 20_000 * D + 14 * 3600, CODE = "K7M2-QX9R-4TBN-8WHD";
function shop() {
  let t = T0, n = 0; const C = new LiveCameras([{ id: "o", role: "owner" }, { id: "m", role: "manager" }, { id: "g", role: "guard" }], "k", () => t), site = C.addSite({ name: "Shop" }, "o").id!, r = C.addRecorder({ site, disk: 10 ** 12, room: 32 }, "o").id!;
  const cam = Object.fromEntries(["door", "aisle", "till"].map((x) => [x, C.addCamera({ site, name: x, place: "public", kbps: 1000, recorder: r }, "o").id!])); C.give({ who: "m", live: true, recorded: true, export: true }, "o");
  for (const id of Object.values(cam)) for (let i = 0; i < 6; i += 1) assert.ok(C.piece({ camera: id, start: T0 - 3600 + i * 600, end: T0 - 3000 + i * 600, bytes: 1000, digest: shaHex(sha256(shaUtf8(`${id}${i}`))) }).ok);
  const V = new LiveVisitor(C, () => t, () => (n++ ? `K7M2QX9R4TBN8WH${n}` : CODE)); return { C, V, site, cam, go: (s: number) => { t += s; } };
}
test("CTV-38: a visitor scans the sign and gets their own video, with everyone else blurred", () => {
  const { C, V, site, cam, go } = shop(); assert.equal(V.sign(site), null); const words = { who: "Mama's Kitchen", why: "Against theft", contact: "the counter", places: [{ id: "in", name: "The entrance", cameras: [cam["door"]!] }, { id: "pay", name: "The counter", cameras: [cam["aisle"]!, cam["till"]!] }] };
  assert.equal(V.setSign(site, words, "g").why, "not_allowed"); assert.ok(V.setSign(site, words, "o").ok); const s = V.sign(site)!; assert.deepEqual([s.who, s.keep_days, s.answer_days, s.places], ["Mama's Kitchen", C.keepDays(site), 30, [{ id: "in", name: "The entrance" }, { id: "pay", name: "The counter" }]]); assert.ok(!JSON.stringify(s).includes(cam["door"]!), "the page never says which camera sees a place");
  const x = { kind: "see" as const, places: ["pay"], start: T0 - 3000, end: T0 - 2400, wear: "A yellow raincoat and a red bag" }; assert.equal(V.ask(site, { ...x, wear: "me" }).why, "wear"); assert.equal(V.ask(site, { ...x, end: x.start + 4 * 3600 + 1 }).why, "times"); assert.equal(V.ask(site, { ...x, start: T0 - 400 * D, end: T0 - 400 * D + 60 }).why, "deleted"); assert.equal(V.ask(site, { ...x, places: ["roof"] }).why, "no_camera");
  const a = V.ask(site, x); assert.equal(a.code, "K7M2QX9R4TBN8WHD"); assert.ok(!JSON.stringify(V.asks).includes("K7M2QX9R4TBN8WHD")); const look = V.look("k7m2 qx9r 4tbn 8whd")!; assert.deepEqual([look.state, look.due, look.video], ["asked", T0 + 30 * D, false]); assert.equal(V.look("K7M2-QX9R-4TBN-8WHX"), null);
  assert.deepEqual(V.open(site, "g"), []); assert.deepEqual(V.open(site, "m").map((o) => [o.wear, o.places]), [["A yellow raincoat and a red bag", ["The counter"]]]);
  go(2 * 3600); const P = (o: object): string => C.pack({ cameras: [cam["till"]!], start: T0 - 2900, end: T0 - 2500, reason: "Asked by the person", ...o }, "m").id!, R = a.id!;
  assert.equal(V.give(R, P({ clear_why: "quicker" }), "Here it is", "m").why, "others_seen"); assert.equal(V.give(R, P({}), "Here it is", "m").why, "nobody_picked"); assert.equal(V.give(R, P({ only: "yellow coat", end: T0 - 2300 }), "Here it is", "m").why, "more_than_asked"); assert.equal(V.give(R, P({ only: "yellow coat", cameras: [cam["door"]!] }), "Here it is", "m").why, "more_than_asked"); assert.equal(V.reply(R, true, "Yes", "m").why, "no_pack");
  const good = P({ only: "yellow coat" }); assert.equal(V.give(R, good, "Here it is", "g").why, "not_allowed"); assert.ok(V.give(R, good, "Here it is. Other people are blurred.", "m").ok);
  const done = V.look(CODE)!; assert.deepEqual([done.state, done.video, done.until, done.answer], ["done", true, T0 + 2 * 3600 + 7 * D, "Here it is. Other people are blurred."]); assert.deepEqual(V.watch(CODE), { ok: true, id: good }); assert.equal(V.asks[0]!.opened.length, 1);
  go(7 * D); assert.equal(V.watch(CODE).why, "ended"); assert.equal(V.look(CODE)!.video, false); assert.equal(V.tidy(), 0); go(23 * D); assert.equal(V.tidy(), 1); assert.equal(V.asks[0]!.wear, ""); assert.equal(V.look(CODE), null);      // 30 days after the answer: 7 + 23
});
test("the other answers: removed, not possible, late, and a request taken back", () => {
  const { C, V, site, cam, go } = shop(); V.setSign(site, { who: "Shop", why: "Against theft", contact: "the counter", places: [{ id: "in", name: "The entrance", cameras: [cam["door"]!] }] }, "o"); C.lock({ cameras: [cam["door"]!], start: T0 - 3000, end: T0 - 2400, days: 30, reason: "police" }, "m");
  const x = { kind: "remove" as const, places: ["in"], start: T0 - 3600, end: T0 - 1800, wear: "A blue suit and a hat" }, a = V.ask(site, x); assert.deepEqual(V.reply(a.id!, true, "Removed, but the police need ten minutes of it.", "m"), { ok: true, id: a.id!, left: 1 }); assert.equal(V.look(CODE)!.left, 1);      // three pieces of ten minutes, one is locked
  const b = V.ask(site, { ...x, kind: "see" }); assert.ok(V.takeBack(b.code!).ok); assert.equal(V.look(b.code!)!.state, "taken_back"); assert.equal(V.asks[1]!.wear, ""); assert.equal(V.reply(b.id!, false, "x", "m").why, "no_request"); assert.equal(V.takeBack(b.code!).why, "ended");
  const c = V.ask(site, { ...x, kind: "see" }); go(30 * D); assert.ok(C.late().includes(c.id!)); assert.ok(V.reply(c.id!, false, "Nobody like this was filmed.", "o").ok); assert.equal(V.look(c.code!)!.state, "refused");
});
