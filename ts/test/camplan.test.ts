import test from "node:test";
import assert from "node:assert/strict";
import { camSample } from "../src/camsample.js";
import { LiveCameraDrawing, cdFar, cdSquares, cdIn, CD_M } from "../src/camplan.js";
import { LiveCameraLinks } from "../src/camlinks.js";
import { CamStick } from "../src/camstick.js";
import { LiveConnect, SandboxCameraDoor, ccNextHour } from "../src/camconnect.js";
import { ppHall } from "../src/placeplan.js";

const CODE = "0123456789abcdef01234567";
test("how far a camera sees comes from its angle and its pixels", () => {
  // 100 degrees wide: 2 x tan(50) = 2.3835 m wide at 1 m, so 2560 / 2.3835 = 1074 pixels on a metre at 1 m; 1074 / 125 = 8.6; 1074 / 25 = 42.96
  assert.equal(cdFar("wide", 125), 8); assert.equal(cdFar("wide", 25), 42);
  // 35 degrees: 2 x tan(17.5) = 0.6306; 2560 / 0.6306 = 4060; / 250 = 16.2
  assert.equal(cdFar("long", 250), 16);
  // all around: 2 x pi = 6.2832; 3840 / 6.2832 = 611; / 125 = 4.9
  assert.equal(cdFar("round", 125), 4);
});
test("a wall stops what a camera sees and a door does not", () => {
  const w = camSample("x"), D = new LiveCameraDrawing(w.cams), s = w.site; assert.equal(D.start(s, 20, 10, "g1").why, "not_allowed"); assert.equal(D.start(s, 1, 10, "o1").why, "not_whole"); assert.ok(D.start(s, 20, 10, "o1").ok);
  const q = cdSquares(D.at[s]!.box); assert.deepEqual([q.cols, q.rows], [10, 5]); assert.equal(D.door(s, 3, "o1").why, "no_wall"); assert.equal(D.room(s, 0, 44, " ", "o1").why, "name_missing");
  assert.ok(D.room(s, 0, 44, "Shop", "o1").ok); assert.ok(D.room(s, 5, 49, "Store", "o1").ok);                                                 // two rooms of 10 by 10 metres side by side
  const id = D.put(s, 21, { kind: "long", dir: 0 }, "o1").id!, spot = D.spot(s, id)!, wall = 10 * CD_M; assert.ok(D.sees(s, spot).every(([x]) => x <= wall + 10));       // it stands at 3 m and looks at the wall 7 m away
  assert.ok(D.door(s, 24, "o1").ok); const far = Math.max(...D.sees(s, spot).map(([x]) => x)); assert.ok(far > 15 * CD_M, String(far / CD_M)); assert.ok(D.covered(s) > 0 && D.covered(s) < 60);
  assert.ok(D.undo(s, "o1").ok); assert.ok(D.sees(s, D.spot(s, id)!).every(([x]) => x <= wall + 10));
});
test("cameras of the site on the drawing, moved, turned, and a planned one that hangs now", () => {
  const w = camSample("x"), D = new LiveCameraDrawing(w.cams), s = w.site; D.start(s, 20, 10, "o1"); const id = D.put(s, 0, { camera: w.cam["door"]!, kind: "wide" }, "o1").id!; assert.equal(D.put(s, 0, { camera: w.cam["dock"]!, kind: "wide" }, "o1").why, "no_camera");   // another site's camera
  const x = D.spot(s, id)!.x; D.change(s, id, { dx: 1, turn: 30 }, "o1"); assert.equal(D.spot(s, id)!.x, Math.round(x + CD_M / 2)); for (let i = 0; i < 50; i++) D.change(s, id, { dx: -1 }, "o1"); assert.equal(D.spot(s, id)!.x, 0);
  assert.equal(D.needs(s, 30).n, 0); const n = D.put(s, 9, { kind: "wide" }, "o1").id!; D.put(s, 19, { kind: "round" }, "o1");
  // 2000 kbit/s: 2000 x 1000 / 8 x 86400 = 21.6 GB a day; 4000: 43.2 GB; together 64.8 GB, in 30 days 1.944 TB
  assert.deepEqual(D.needs(s, 30), { kinds: [{ kind: "wide", n: 1 }, { kind: "round", n: 1 }], n: 2, bytes: 1_944_000_000_000, kbps: 6000 });
  assert.ok(D.change(s, n, { camera: w.cam["floor"]! }, "o1").ok); assert.equal(D.needs(s, 30).n, 1); assert.equal(D.change(s, n, { dx: 1 }, "g1").ok, false);
});
test("a layout made in LynkLayout, without its guests", () => {
  const w = camSample("x"), D = new LiveCameraDrawing(w.cams), P = ppHall("stage", [{ n: 6, price: 0 }]); P.b.guests.push({ id: "g9", name: "Ama", group: "", need: "" }); assert.ok(D.open(w.site, P.book, "o1").ok); assert.equal(D.at[w.site]!.P.guests.length, 0); assert.ok(D.at[w.site]!.box.w > 0);
  assert.ok(cdIn([[0, 0], [10, 0], [10, 10], [0, 10]], 5, 5)); assert.ok(!cdIn([[0, 0], [10, 0], [10, 10], [0, 10]], 15, 5));
});
test("a link to one camera or one alarm: who may, how long, and its end", () => {
  const w = camSample("x"), K = new LiveCameraLinks(w.alarms), yard = w.cam["yard"]!, base = { camera: yard, viewer: "Kofi", why: "Case 7", minutes: 30 }, t0 = w.cams.now(); let t = t0; w.cams.now = () => t;
  assert.equal(K.make(base, CODE, "g1").why, "not_allowed"); assert.equal(K.make({ ...base, viewer: "" }, CODE, "m1").why, "name_missing"); assert.equal(K.make({ ...base, why: " " }, CODE, "m1").why, "reason_missing"); assert.equal(K.make({ ...base, minutes: 31 }, CODE, "m1").why, "times"); assert.equal(K.make(base, "short", "m1").why, "code");
  const r = K.make(base, CODE, "m1"); assert.ok(r.ok); assert.ok(!JSON.stringify(K.all).includes(CODE)); assert.equal(K.all[0]!.clear, false); assert.equal(K.open("wrong"), null); assert.equal(K.open(CODE)!.viewer, "Kofi"); assert.equal(K.all[0]!.opened.length, 1);
  t = t0 + 30 * 60; assert.equal(K.open(CODE), null); assert.equal(K.running().length, 0); t = t0;
  const al = w.alarms.alarms.find((a) => a.camera === yard)!.id; assert.equal(K.make({ ...base, alarm: "none" }, CODE, "m1").why, "no_camera"); assert.equal(K.make({ ...base, alarm: al }, CODE, "m1").why, "times"); assert.ok(K.make({ ...base, alarm: al, minutes: 1440 }, `${CODE}b`, "m1").ok); assert.equal(K.stop(K.all[1]!.id, "g1").why, "not_allowed"); assert.ok(K.stop(K.all[1]!.id, "o1").ok); assert.equal(K.open(`${CODE}b`), null);
  assert.deepEqual(w.cams.log.filter((l) => l.what.startsWith("share")).map((l) => l.what), ["shared", "share_opened", "shared", "share_stopped"]);
});
test("a joystick moves again and again while it is held, and its buttons open cameras once", () => {
  const J = new CamStick(), no = [false, false, false]; assert.deepEqual(J.read({ axes: [0.1, 0, 0], buttons: no }, 1000), { move: "", camera: 0 }); assert.equal(J.read({ axes: [0.9, 0.2, 0], buttons: no }, 1100).move, "right"); assert.equal(J.read({ axes: [0.9, 0.2, 0], buttons: no }, 1300).move, ""); assert.equal(J.read({ axes: [0.9, 0.2, 0], buttons: no }, 1500).move, "right");
  assert.equal(J.read({ axes: [0, -1, 0], buttons: no }, 2000).move, "up"); J.read({ axes: [0, 0, 0], buttons: no }, 2100); assert.equal(J.read({ axes: [0, 0, 0.8], buttons: no }, 2150).move, "near"); assert.equal(J.read({ axes: [], buttons: [false, true] }, 2200).camera, 2); assert.equal(J.read({ axes: [], buttons: [false, true] }, 2300).camera, 0);
});
test("new software waits for its hour, and what a camera refused is not tried again", () => {
  assert.equal(ccNextHour(3, 1_000 * 86_400 + 7_200, 0), 1_000 * 86_400 + 10_800); assert.equal(ccNextHour(1, 1_000 * 86_400 + 7_200, 0), 1_001 * 86_400 + 3_600); assert.equal(ccNextHour(3, 1_000 * 86_400 + 7_200, 3_600), 1_001 * 86_400 + 7_200);   // the place is an hour ahead: 03:00 there was just now, so tomorrow
  const door = new SandboxCameraDoor(), L = new LiveConnect(door), print = "0f".repeat(32), go = (c: string, code = print): boolean => { L.begin(c); L.soft!.file = { name: "x.bin", bytes: 10, print }; return L.plan(code, 500, 100); };
  assert.equal(go("c1", "00"), false); assert.ok(go("c1")); assert.equal(L.soft, null); assert.deepEqual(L.due(499), []); assert.deepEqual(L.due(500), ["c1"]); assert.equal(L.later.length, 0); assert.ok(go("c2")); door.soft = "not_taken"; assert.deepEqual(L.due(600), []); door.soft = null; assert.deepEqual(L.due(700), []); assert.equal(L.later[0]!.said!.ok, false); L.drop("c2"); assert.equal(L.later.length, 0);
});
