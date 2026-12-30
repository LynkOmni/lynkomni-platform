import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spAct, spCardHtml, spInput, spMinuteAt, spNew, spNewForm, spNow, spProblems, spTurn } from "../src/screenplan.js";
import type { ScreenPlan } from "../src/screenplan.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/shared-screens.v1.json", import.meta.url), "utf8")) as { plan: [ScreenPlan, number, boolean, string][]; plan_bad: [ScreenPlan, string[]][] };
const L = { t: (k: string): string => k, time: String, may: true };
test("the same view at the same minute on the device and in the cloud", () => { for (const [p, m, busy, want] of V.plan) assert.equal(spNow(p, m, busy), want, `${JSON.stringify(p)} ${m} ${busy}`); for (const [p, want] of V.plan_bad) assert.deepEqual(spProblems(p), want); });
test("the lock wins over how the device is held; without a lock the device leads", () => { const p = spNew(); assert.equal(spTurn(p, "sideways"), "sideways"); p.direction = "upright"; assert.equal(spTurn(p, "sideways"), "upright"); assert.equal(spTurn(p, "upright", true), "sideways", "a wall screen held tall is turned"); p.direction = "sideways"; assert.equal(spTurn(p, "sideways", true), "upright"); });
test("the minute is the place's own", () => { assert.equal(spMinuteAt(Date.UTC(2027, 0, 1, 22, 30), "Africa/Kigali"), 30); });
test("the owner adds a time, a wrong one is refused with its reason, and staff change nothing", () => {
  const p = spNew(), f = spNewForm(); spInput("sp:from", "12:00", p, f); spInput("sp:until", "08:00", p, f); spAct("sp:add", p, f, true); assert.deepEqual([p.slots.length, f.why], [0, ["end"]]); assert.match(spCardHtml(p, f, L), /sp_end/);
  spInput("sp:until", "14:00", p, f); spAct("sp:add", p, f, true); assert.deepEqual(p.slots, [{ view: "board", from: 720, until: 840 }]); spAct("sp:rest", p, f, true); assert.deepEqual(p.rest, [1320, 360]); spInput("sp:rfrom", "23:00", p, f); assert.equal(p.rest![0], 1380);
  assert.ok(spAct("sp:dir:sideways", p, f, false)); assert.equal(p.direction, "free"); assert.ok(!spCardHtml(p, f, { ...L, may: false }).includes("sp:add"));
});
