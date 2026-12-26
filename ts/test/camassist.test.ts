/** LynkAssist in LynkCCTV: only facts from the site's own records, worst first; a person who asked is looked for by clothes, never a face. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { ckColours } from "../src/camask.js";
import { caThem, caToday } from "../src/camassist.js";
import { camSample } from "../src/camsample.js";

test("the colours a person wrote, in their own language", () => {
  assert.deepEqual(ckColours("A yellow raincoat and a red bag", "en"), ["yellow", "red"]); assert.deepEqual(ckColours("Ein gelber Regenmantel und eine rote Tasche", "de"), ["yellow", "red"]); assert.deepEqual(ckColours("معطف مطر أصفر وحقيبة حمراء", "ar"), ["yellow", "red"]); assert.deepEqual(ckColours("黄色いレインコートと赤いバッグ", "ja"), ["yellow", "red"]); assert.deepEqual(ckColours("just a hat", "en"), []);
});
test("what needs somebody at the sample shop, worst first; a guard is told nothing about number plates they may not see", () => {
  const W = camSample("Left without paying", "A yellow raincoat"), L = caToday(W.alarms, W.watch, W.site, "m1"); assert.deepEqual(L.map((f) => f.what), ["camera", "plate", "request"]); assert.equal(L[0]!.source, W.cam["cars"]); assert.equal(L[2]!.n, 30);      // the parking camera has no line, a plate waits for a look, one answer is due in 30 days
  const r = W.cams.requests[0]!; r.due = W.cams.now() - 1; W.cams.recorders[0]!.used = 3_900_000_000_000; W.cams.recorders[0]!.beat = 0; assert.deepEqual(caToday(W.alarms, W.watch, W.site, "m1").map((f) => [f.what, f.n]), [["late", 0], ["camera", 0], ["recorder", 0], ["plate", 0], ["disk", 98]]);      // 3.9 of 4 TB is 97.5, said as 98
});
test("somebody who asked: the same place and time, the clothes that fit first, another colour never, an unclear one last", () => {
  const W = camSample("x", "Ein gelber Regenmantel"), r = W.cams.requests[0]!, add = (id: string, at: number, colour: string | null, camera = r.cameras[0]!): void => { assert.ok(W.watch.add({ id, camera, from: at, to: at + 5, kind: "person", colour, at: [5000, 8000] }).ok, id); };
  W.visit.asks[0]!.lang = "de"; W.watch.seen = []; add("a", r.start + 60, null); add("b", r.start + 120, "yellow"); add("c", r.start + 180, "blue"); add("d", r.end + 60, "yellow"); add("e", r.start + 90, "yellow", W.cam["till"]!);
  assert.deepEqual(caThem(W.watch, W.visit, r.id, "m1"), [{ id: "b", fits: true }, { id: "a", fits: false }]); const looks = W.cams.log.filter((l) => l.what === "looked").length; caThem(W.watch, W.visit, r.id, "m1"); assert.equal(W.cams.log.filter((l) => l.what === "looked").length, looks + 1);
  W.visit.takeBack("SAMP-LE00-CODE-1001"); assert.deepEqual(caThem(W.watch, W.visit, r.id, "m1"), []);
});
