/** The answers to a camera's alarm: called in order, taken, passed on, and closed only with what it was. Worked by hand. */
import assert from "node:assert/strict";
import test from "node:test";
import { LiveCameraAlarms } from "../src/camalarmlive.js";
import { LiveCameraAnswers, cnWord } from "../src/camanswer.js";
import { LiveCameras } from "../src/camlive.js";

function site() {
  let t = 1_000_000; const c = new LiveCameras([{ id: "o", role: "owner" }, { id: "m", role: "manager" }, { id: "g", role: "guard" }, { id: "h", role: "guard" }, { id: "x", role: "cashier" }], "k", () => t), s = c.addSite({ name: "Shop" }, "o").id!, cam = c.addCamera({ site: s, name: "Yard", place: "public", kbps: 1000 }, "o").id!;
  const a = new LiveCameraAlarms(c); a.answers[s] = ["g", "h", "m"]; return { a, n: new LiveCameraAnswers(a), s, cam, at: () => t, add: (x: number) => { t += x; } };
}
test("a panic is called in order until somebody takes it, and looking never closes it", () => {
  const w = site(), id = w.a.panic(w.s, "x", w.cam); assert.equal(cnWord(w.a.alarms[0]!), "urgent"); assert.deepEqual(w.n.state(id)!.call, ["g"]);
  assert.equal(w.n.step(id, "seen", "h"), ""); assert.equal(w.n.state(id)!.state, "open"); assert.equal(w.n.step(id, "going", "x"), "not_allowed"); assert.equal(w.n.step(id, "going", "g"), "");
  assert.deepEqual([w.n.state(id)!.who, w.n.state(id)!.call.length, w.a.alarms[0]!.going!.who], ["g", 0, "g"]);
  assert.equal(w.n.step(id, "pass", "g", { to: "x" }), "no_person"); assert.equal(w.n.step(id, "pass", "g", { to: "h" }), ""); assert.equal(w.n.step(id, "accept", "h"), ""); assert.equal(w.n.state(id)!.who, "h");
  assert.equal(w.n.step(id, "done", "g", { text: "x", outcome: "real" }), "not_yours"); assert.equal(w.n.step(id, "done", "h", { text: "", outcome: "real" }), "note_missing"); assert.equal(w.n.step(id, "done", "h", { text: "He is safe" }), "outcome_missing");
  w.add(60); assert.equal(w.n.step(id, "done", "h", { text: "He is safe", outcome: "real" }), ""); assert.deepEqual([w.n.state(id)!.state, w.n.state(id)!.waited, w.a.alarms[0]!.done!.what, w.n.open(w.s).length], ["done", 60, "real", 0]);
});
test("a silent alarm never shows on the site it came from, never calls who raised it, and only a manager closes it", () => {
  const w = site(), id = w.a.duress(w.s, "g"); assert.equal(w.n.open(w.s, true).length, 0); assert.equal(w.n.open(null).length, 1); assert.deepEqual(w.n.state(id)!.call, ["h"]);
  assert.equal(w.n.step(id, "going", "h"), ""); assert.equal(w.n.step(id, "done", "h", { text: "It was a mistake", outcome: "false" }), "needs_manager"); assert.equal(w.n.step(id, "done", "m", { text: "It was a mistake", outcome: "false" }), "");
});
test("a camera that needs care waits its turn behind people", () => {
  const w = site(); w.a.camera(w.cam, "offline"); w.a.panic(w.s, "x"); assert.deepEqual(w.n.open(w.s).map(cnWord), ["urgent", "take_care"]); assert.equal(w.n.state("nobody"), null);
});
