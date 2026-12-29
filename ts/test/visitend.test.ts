import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { VisitEnd, veNow } from "../src/visitend.js";
import type { VeLook, VePlace } from "../src/visitend.js";
import { forgetVisit, keepValue, keptValue } from "../src/storage.js";
import { SHARED_SCREENS } from "../src/sharedscreens.generated.js";

const C = JSON.parse(readFileSync(new URL("../../../contract/vectors/shared-screens.v1.json", import.meta.url), "utf8"));
test("the same answers as the Python reference", () => { for (const [p, q, x, b, want] of C.now) assert.deepEqual(veNow(p, q, x, b), want, `${p} ${q} ${x} ${b}`); });
const L: VeLook = { t: (k) => k, num: String, icon: (i) => i, logo: "", touch: true, still: false, cards: [{ icon: "a", title: "One", text: "" }, { icon: "b", title: "Two", text: "" }] };
function make(place: VePlace = "visit") { const w = { now: 0, place, busy: false, ends: 0, draws: 0 }; const v = new VisitEnd({ now: () => w.now, place: () => w.place, busy: () => w.busy, end: () => { w.ends++; w.place = "start"; }, draw: () => { w.draws++; } }); const at = (s: number): void => { w.now = s * 1000; v.tick(); }; return { w, v, at }; }
test("asks after a minute, then ends and starts clean", () => {
  const { w, v, at } = make(); at(500); assert.equal(v.state, "live", "nobody has touched it yet"); v.touch(); at(559); assert.equal(v.state, "live"); at(560); assert.equal(v.state, "ask"); assert.equal(v.left, 30); assert.match(v.html(L), /ve_still/); const d = w.draws; at(570); assert.equal(v.left, 20); assert.equal(w.draws, d, "only the number changes");
  at(590); assert.deepEqual([w.ends, v.state, v.html(L)], [1, "live", ""]); at(634); assert.equal(v.state, "live"); at(635); assert.equal(v.state, "welcome"); assert.match(v.html(L), /One/); at(643); assert.match(v.html(L), /Two/); assert.ok(v.touch(), "the first touch only wakes the screen"); assert.equal(v.state, "live"); assert.equal(v.touch(), false);
});
test("yes goes on, more time is given as often as asked, and a waiting payment never ends", () => {
  const { w, v, at } = make(); v.touch(); at(70); assert.ok(v.act("ve:go")); at(129); assert.equal(v.state, "live"); at(130); assert.equal(v.state, "ask"); v.act("ve:more"); at(489); assert.equal(v.state, "live"); at(490); assert.equal(v.state, "ask"); v.act("ve:more"); at(1149); assert.equal(v.state, "live");
  w.busy = true; at(9000); assert.deepEqual([v.state, w.ends], ["live", 0]); w.busy = false; v.touch(); assert.ok(v.act("ve:end")); assert.equal(w.ends, 1); w.place = "finished"; v.touch(); at(9019); assert.equal(w.ends, 1); at(9020); assert.equal(w.ends, 2);
});
test("the end forgets the person and keeps the device's own settings", () => {
  keepValue("lynk.draft.kiosk", "my words"); keepValue("lynkomni.reading.v1", "1"); keepValue("not-registered", "x"); keepValue("lynkomni.sounds.v1", "off"); assert.equal(forgetVisit(SHARED_SCREENS.device_keeps), 3);
  assert.deepEqual(["lynk.draft.kiosk", "lynkomni.reading.v1", "not-registered", "lynkomni.sounds.v1"].map(keptValue), [null, null, null, "off"]); assert.ok(C.forgotten.includes("draft") && C.forgotten.includes("recent_searches") && !C.forgotten.includes("queue"));
});
