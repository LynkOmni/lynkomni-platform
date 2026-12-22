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
test("the business sees what was asked in words, and only the owner or a manager gets the switches", async () => {
  const { trackRequestsHtml, trackTakeHtml } = await import("../src/tracklinks.js");
  const look = (mayChange: boolean, online = true) => ({ t: (k: string) => k, esc: (x: string) => x, icon: () => "", time: () => "", chip: () => "", btn: { primary: "p", secondary: "s" }, name: (_k: string, r: string) => `ORD-${r}`, day: (n: number) => `day${n}`, point: (id: string) => `point ${id}`, place: () => "the place", mayChange, online });
  const rows = [{ id: "a1", kind: "order", record: "7", action: "new_time", choice: "2:evening" }, { id: "a2", kind: "order", record: "8", action: "place", choice: "pii_ref" }];
  const html = trackRequestsHtml(rows, look(true));
  assert.ok(html.includes("ORD-7") && html.includes("day2 · tl_evening") && html.includes("the place") && !html.includes("pii_ref"));
  assert.ok(html.includes("tlk:answer:a1:yes") && html.includes("tlk:answer:a1:no"));
  assert.ok(trackRequestsHtml([], look(true)).includes("tl_asked_none"));
  assert.equal((trackRequestsHtml(rows, look(true, false)).match(/ disabled/g) ?? []).length, 4, "offline, nothing is answered");
  const take = trackTakeHtml({ cancel: true }, look(true));
  assert.ok(/aria-checked="true"[^>]*tlk:take:cancel/.test(take) && /aria-checked="false"[^>]*tlk:take:place/.test(take));
  assert.ok(!take.includes("tlk:take:problem") && take.includes("tl_always_on"), "reporting a problem has no switch");
  assert.equal((trackTakeHtml(null, look(false)).match(/ disabled/g) ?? []).length, 4);
});
