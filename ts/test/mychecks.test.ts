import test from "node:test";
import assert from "node:assert/strict";
import { MC_WORDS, MyChecks, mcMay, myChecksHtml, type McCheck } from "../src/mychecks.js";
import { readFileSync } from "node:fs";

const words = JSON.parse(readFileSync(new URL("../../../web/check/strings.en.json", import.meta.url), "utf-8")) as Record<string, string>;
const t = (k: string, v: Record<string, string | number> = {}): string => (words[k] ?? k).replace(/\{(\w+)\}/g, (_m, x: string) => String(v[x] ?? ""));
const L = { t, esc: (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;"), icon: () => "", day: (d: string) => d, usd: (c: number) => `$${(c / 100).toFixed(2)}`, prefix: "mc:" };
const mk = (o: Partial<McCheck> = {}): McCheck => ({ id: "a", name: "Shop <b>", handle: "shop", why: "New job", months: 12, fee: 132, steps: [{ step: "identity", result: "waiting" }], reuse: ["identity"], state: "asked", looked: 0, ...o });

test("nothing starts before the person's yes, and offline nothing changes", () => {
  const c = mk(), M = new MyChecks([c], () => "2027-01-04");
  assert.equal(M.act("yes", "a", false), false); assert.equal(c.state, "asked"); assert.match(myChecksHtml(M, L), /This needs the internet/);
  assert.equal(M.act("yes", "a", true), true); assert.equal(c.state, "running"); assert.equal(M.act("yes", "a", true), false);
});
test("a check already passed is used again and costs nothing", () => {
  const c = mk(), M = new MyChecks([c], () => ""); assert.match(myChecksHtml(M, L), /You pay \$1\.32/); M.act("reuse", "a", true); assert.match(myChecksHtml(M, L), /Free for you/); M.act("yes", "a", true); assert.equal(c.state, "passed");
});
test("stop, say it is wrong with a reason, and delete only after asking once more", () => {
  const c = mk({ state: "not_passed", steps: [{ step: "address", result: "not_passed", fix: "recent_paper" }] }), M = new MyChecks([c, mk({ id: "b", state: "passed" })], () => "2027-01-04", (x) => (x.id === "b" ? "2027-12-24" : null));
  assert.match(myChecksHtml(M, L), /Send a newer paper/); assert.equal(M.act("wrong", "a", true), false); M.act("write", "a", true); M.words = "Mine"; assert.equal(M.act("wrong", "a", true), true); assert.equal(c.state, "review"); assert.match(myChecksHtml(M, L), /answer by 2027-01-04/);
  assert.equal(M.act("delete", "a", true), false); M.act("stop", "a", true); assert.equal(c.state, "withdrawn"); M.act("delete", "a", true); assert.equal(M.list.length, 2); M.act("delete", "a", true); assert.equal(M.list.length, 1);
  M.act("delete", "b", true); M.act("keep", "b", true); M.act("delete", "b", true); assert.equal(M.list.length, 1); M.act("delete", "b", true); assert.equal(M.list[0]!.lawDay, "2027-12-24"); assert.equal(mcMay(M.list[0]!, "delete"), false);
});
test("a doubtful step is never shown as failed, names are escaped, and every word exists", () => {
  const h = myChecksHtml(new MyChecks([mk(), mk({ id: "r", state: "review", steps: [{ step: "background", result: "please_check" }] })], () => ""), L); assert.ok(!h.includes("<b>")); assert.ok(!h.includes("Not passed")); assert.match(h, /A person is looking/);
  for (const w of MC_WORDS) assert.ok(words[w], w); assert.match(myChecksHtml(new MyChecks([], () => ""), L), /No checks yet/);
});
