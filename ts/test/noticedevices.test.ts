import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { browserTooOld, browserVersion, giveAway, lightDay, nextStep, permissionLost, setupSteps } from "../src/noticedevices.js";
import type { Ending } from "../src/noticedevices.js";
import { mayCopyFrom, ringOrLight } from "../src/noticebeside.js";
import type { CounterPhone } from "../src/noticebeside.js";
import type { Allowed, InstallWay } from "../src/noticeout.js";

type Row = never[];
const V = JSON.parse(readFileSync(`${process.cwd()}/../contract/vectors/notice-device.v1.json`, "utf8")) as Record<string, Row[]> & { ending: Ending[]; own: string[] };

test("setting up, losing the permission, old browsers and giving away agree with the Python reference", () => {
  assert.ok(V.setup!.length === 192 && V.too_old!.length > 40);
  for (const r of V.setup!) { const [a, can, sounds, install, privacy, tested, steps, next] = r as unknown as [Allowed, boolean, boolean, InstallWay, boolean, boolean, unknown, unknown]; const got = setupSteps(a, { can, sounds, install, privacy, tested }); assert.deepEqual([got, nextStep(got)], [steps, next], JSON.stringify(r)); }
  for (const [a, b, out] of V.lost! as unknown as [Allowed, Allowed, boolean][]) assert.equal(permissionLost(a, b), out);
  for (const [b, v, d, said, out] of V.too_old! as unknown as [string, number | null, string, string | null, unknown][]) assert.deepEqual((v === 1 ? browserTooOld(b, v, d, said) : browserTooOld(b, v, d, said, V.ending)), out, `${b} ${v} ${d} ${said}`);
  for (const [n, on, out] of V.hand_on! as unknown as [number, boolean, [string, unknown]][]) { const g = giveAway(n, on); assert.deepEqual([g.now, g.now === "go" ? g.steps : g.unsent], out); }
});
test("phones side by side, copying and less data today agree with the Python reference", () => {
  for (const [c, k, out] of V.beside! as unknown as [CounterPhone[], string, string][]) assert.equal(ringOrLight("a", c, k, 100), out, k);
  for (const [k, what, value, w, pr, out] of V.copy! as unknown as [string, string, string, string, boolean, boolean][]) assert.equal(mayCopyFrom(k, what, value, { words: w, private: pr, own: V.own }), out, `${k} ${what} ${value}`);
  for (const [line, home, started, said, light, out] of V.day! as unknown as ["wifi" | "mobile" | null, boolean, string | null, string | null, boolean, unknown][]) assert.deepEqual(lightDay("2026-12-29", line, { home, started, said, light }), out);
});
test("the browser's family and version are read from what it says", () => {
  assert.deepEqual(browserVersion("Mozilla/5.0 (Linux; Android 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/109.0.0.0 Mobile Safari/537.36"), { browser: "chromium", version: 109 });
  assert.deepEqual(browserVersion("Mozilla/5.0 (iPhone; CPU iPhone OS 16_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.1 Mobile/15E148 Safari/604.1"), { browser: "safari", version: 16 });
  assert.deepEqual(browserVersion("Mozilla/5.0 (Windows NT 10.0; rv:115.0) Gecko/20100101 Firefox/115.0"), { browser: "firefox", version: 115 });
  assert.deepEqual(browserVersion("something else"), { browser: "safari", version: null }); assert.equal(browserTooOld("safari", null, "2027-06-01", null, V.ending), null);
});
