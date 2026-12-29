import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LiveSwitches, swLookAgain, type SwAsk } from "../src/switches.js";
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/switches.v1.json", import.meta.url), "utf8")) as { staff: Record<string, string>; services: string[]; again: [number, number][]; cases: { steps: [string, ...unknown[]][]; out: unknown[] }[] };
test("the switches in the browser do exactly what the reference does, over 300 runs", () => {
  for (const [n, c] of V.cases.entries()) {
    let votes = 0; const s = new LiveSwitches(V.staff, V.services, (w) => (w === "open_votes" ? votes : 0));
    c.steps.forEach(([k, ...a], i) => {
      const q = a as never[], got = k === "votes" ? ((votes = a[0] as number), null) : k === "switch" ? s.switch(a[0] as SwAsk, a[1] as number) : k === "confirm" ? s.confirm(q[0]!, q[1]!, q[2]!) : k === "answer" ? s.answer(q[0]!, q[1]!, q[2]!, q[3]!) : k === "waiting" ? s.waiting(q[0]!) : k === "tell" ? s.ownerToTell(q[0]!) : k === "open" ? s.open(q[0]!, q[1]!, q[2]!, q[3]!, q[4]!, q[5]!) : k === "position" ? s.position(q[0]!, q[1]!, q[2]!) : k === "may" ? s.may(q[0]!, q[1]!, q[2]!, q[3]!, q[4]!) : s.page(q[0]!, q[1]!, q[2]!);
      assert.deepEqual(got, c.out[i], `run ${n}, step ${i}: ${k}`);
    });
  }
  for (const [c, x] of V.again) assert.equal(swLookAgain(c), x);
});
