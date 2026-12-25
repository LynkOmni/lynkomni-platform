import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dvAdd, dvKept, dvMayUse, dvMove, dvState, MyDevice } from "../src/mydevice.js";
import { lightMode, liteChoice, type LiteChoice, type LiteFacts } from "../src/lite.js";
const root = new URL("../../..", import.meta.url).pathname;

test("light mode agrees with the reference (contract/vectors/lite.v1.json)", () => {
  const v = JSON.parse(readFileSync(`${root}/contract/vectors/lite.v1.json`, "utf8")) as { light_mode: { a: [LiteFacts, LiteChoice]; expect: unknown }[] };
  assert.ok(v.light_mode.length > 40);
  for (const c of v.light_mode) assert.deepEqual(lightMode(...c.a), c.expect, JSON.stringify(c.a));
});
test("a kept choice that is not one of the three counts as automatic", () => { assert.equal(liteChoice("off"), "off"); assert.equal(liteChoice("fast"), "auto"); assert.equal(liteChoice(undefined), "auto"); });

test("services on this device and the data meter agree with the reference", () => {
  const v = JSON.parse(readFileSync(`${root}/contract/vectors/lite.v1.json`, "utf8")) as Record<string, { a: never[]; expect: unknown }[]>;
  const all: [string, (...a: never[]) => unknown][] = [["module_move", dvMove as never], ["meter_add", dvAdd as never], ["meter_state", dvState as never], ["may_use_data", dvMayUse as never]];
  for (const [k, f] of all) { assert.ok(v[k]!.length > 9, k); for (const c of v[k]!) assert.deepEqual(f(...c.a), c.expect, `${k} ${JSON.stringify(c.a)}`); }
});
test("this device: a service with something unsent stays, the limit holds a download back, and clearing keeps what waits", () => {
  let kept: string | null = null, cleared = 0; const late: (() => void)[] = [];
  const M = new MyDevice({ t: (k) => k, icon: () => "", lang: () => "en", today: () => "2026-12-25", prefix: "dv:", online: () => true, light: () => "auto", setLight: () => undefined, kept: () => ({ essential: 10, your_choice: 20, files: 1000 }), waiting: () => 3,
    clear: () => { cleared++; }, keep: (x) => { kept = x; }, read: () => kept, later: (f) => { late.push(f); }, draw: () => undefined },
    [{ id: "chat", name: "LynkChat", plain: "", bytes: 1000, state: "here", unsent: 2 }, { id: "vote", name: "LynkVote", plain: "", bytes: 2_000_000, state: "away", unsent: 0 }], { month: "2026-12", by: { pages: 40_000_000 }, wifi: 0 });
  M.act("dv:remove:chat"); assert.equal(M.services[0]!.state, "here"); assert.match(M.html(), /dv_unsent/);
  M.act("dv:open:vote"); assert.equal(M.services[1]!.state, "coming"); late[0]!(); assert.equal(M.services[1]!.state, "here"); assert.equal(M.meter!.by.pages, 42_000_000);
  M.act("dv:remove:vote"); assert.equal(M.services[1]!.state, "away"); M.input("dv:limit", "50"); assert.match(M.html(), /dv_near/);
  M.count("pictures", 9_000_000, false); assert.match(M.html(), /dv_reached/); M.act("dv:open:vote"); assert.equal(M.services[1]!.state, "away"); assert.match(M.html(), /dv_waits_wifi/);
  assert.equal(JSON.parse(kept!).limit, 50); M.act("dv:clear"); assert.equal(cleared, 1); assert.equal(M.limit, 0);
  assert.equal(dvKept("essential", () => [["lynk.draft.a", "xy"], ["other", "zzz"]]), 14);
});
