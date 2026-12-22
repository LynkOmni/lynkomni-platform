/** Private tracking links and requests from the tracker (blueprint 72.3, 72.8): the port agrees with core/track_links.py. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { askChoiceProblem, askOffered, askWhyNot, linkState, takeCode, trackAsksHtml, type AskLook } from "../src/tracklinks.js";

type Case<I extends unknown[]> = { in: I; out: unknown };
const V = JSON.parse(readFileSync(`${process.cwd()}/../contract/vectors/track-links.v1.json`, "utf8")) as { why_not: Case<Parameters<typeof askWhyNot>>[]; offered: Case<Parameters<typeof askOffered>>[]; choice: Case<Parameters<typeof askChoiceProblem>>[]; state: Case<Parameters<typeof linkState>>[] };
test("every case of the reference gives the same answer", () => {
  for (const c of V.why_not) assert.equal(askWhyNot(...c.in), c.out, JSON.stringify(c.in));
  for (const c of V.offered) assert.deepEqual(askOffered(...c.in), c.out);
  for (const c of V.choice) assert.equal(askChoiceProblem(...c.in), c.out);
  for (const c of V.state) assert.equal(linkState(...c.in), c.out);
});
test("the code is read once and taken out of the address", () => {
  const code = "a".repeat(32), urls: string[] = [];
  const win = (hash: string) => ({ location: { hash, pathname: "/track/shared", search: "" }, history: { replaceState: (_: unknown, __: string, u: string) => { urls.push(u); } } });
  assert.equal(takeCode(win(`#${code}`)), code);
  assert.deepEqual(urls, ["/track/shared"]);
  assert.equal(takeCode(win("#<script>")), null);
});
test("a request that waits cannot be sent twice, and its answer is said in words", () => {
  const look: AskLook = { t: (k) => k, esc: (x) => x, icon: () => "", time: () => "", chip: (s) => `[${s}]`, btn: { primary: "p", secondary: "s" }, day: String, points: [], online: true };
  const d = { open: "problem", place: "", tried: null };
  assert.ok(trackAsksHtml(["problem"], [], d, look).includes("ask:send:problem:late"));
  const sent = trackAsksHtml(["problem"], [{ action: "problem", state: "sent" }], d, look);
  assert.ok(!sent.includes("ask:send") && sent.includes("[sent]") && sent.includes("tl_waiting"));
});
