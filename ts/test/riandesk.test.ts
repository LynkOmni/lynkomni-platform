import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { RyCeiling, ryOff } from "../src/riandesk.js";
const V = JSON.parse(readFileSync(fileURLToPath(new URL("../../../contract/vectors/rian-desk.v1.json", import.meta.url)), "utf8")) as { steps: [[string, ...never[]], string | null, string, unknown][]; log: unknown; off: [string[], string[]][] };
test("the server's limit and the safety switches: the same as the Python reference", () => {
  const c = new RyCeiling(); for (const [[what, ...x], r, state, now] of V.steps) { const got = what === "set" ? c.set(...(x as unknown as [string, string, number, string])) : (c.spend(...(x as unknown as [string, number])), null); assert.equal(got, r); assert.equal(c.state("2027-01"), state); assert.deepEqual(c.now("2027-01"), now); }
  assert.deepEqual(c.log, V.log); for (const [a, b] of V.off) assert.deepEqual(ryOff(a), b);
});
