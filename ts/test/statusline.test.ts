/** The service line inside every service (ts/src/statusline.ts, statussay.ts; build section 6). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { statusLineHtml } from "../src/statusline.js";
import { SS_SAMPLES, ssSample, statusSay, statusShort } from "../src/statussay.js";
import { LiveStatus } from "../src/statuslive.js";

const EN = JSON.parse(readFileSync(new URL("../../../web/statusline/strings.en.json", import.meta.url).pathname, "utf8")) as Record<string, string>, t = (k: string): string => { assert.ok(EN[k], k); return EN[k]!; };
test("nothing is said while all is well, or when the problem is somewhere else", () => {
  assert.equal(statusSay([], t), null); assert.equal(statusSay(ssSample("", ["pos"], "RW"), t), null); assert.equal(statusShort(null), "");
  const S = new LiveStatus({ rui: "status_lead", yan: "engineer_on_call" }, 0), id = S.suggest("yan", { kind: "messages_late", state: "slow", services: ["chat"], countries: ["KE"], partner: "", at: 100 }).id!;
  assert.equal(statusSay(S.line(["chat"], "KE", 110), t), null);                          // nobody has confirmed it yet
  S.confirm("rui", id, 120); assert.equal(statusSay(S.line(["pos"], "KE", 130), t), null); assert.equal(statusSay(S.line(["chat"], "RW", 130), t), null); assert.equal(statusSay(S.line(["chat"], "KE", 130), t)!.head, "Messages are arriving late.");
  S.update("yan", id, "resolved", 140); assert.equal(statusSay(S.line(["chat"], "KE", 141), t), null);
});
test("the worst comes first, the same problem is told once, and only what works for all of them is promised", () => {
  const x = statusSay([{ service: "chat", state: "slow", kind: "messages_late", works: ["offline", "cash", "bell"] }, { service: "pos", state: "down", kind: "sign_in", works: ["offline", "cash", "signed_in"] }, { service: "inv", state: "down", kind: "sign_in", works: ["offline", "cash", "signed_in"] }], t)!;
  assert.equal(x.level, "down"); assert.equal(x.state, "Down"); assert.equal(x.head, "Some people cannot sign in."); assert.deepEqual(x.more, ["Messages are arriving late."]); assert.deepEqual(x.list, ["Selling offline", "Cash"]);
});
test("one quiet line, closed at first, in plain text", () => {
  for (const k of SS_SAMPLES) if (k) { const x = statusSay(ssSample(k, ["pos", "chat"], "RW"), t)!; assert.equal(x.level, k); const h = statusLineHtml(x); assert.ok(h.startsWith(`<details class="sl sl-${k}"`) && !h.includes(" open")); assert.ok(h.includes("status.lynkomni.com")); assert.ok(x.list.length >= 2); }
  assert.ok(statusLineHtml({ level: "slow", state: "<b>", head: "a & b", more: [], works: "w", list: [], address: "x" }).includes("&lt;b>"));
});
