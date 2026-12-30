/** Your look gives the same answers in the app and in the cloud (contract/vectors/own-look.v1.json, tools/own_look_vectors.py). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { olAnswers, olBetter, olCheck, olColours, olFooter, olGreet, olLink, olLower, olPagePart, olWelcome, OwnLooks } from "../src/ownlook.js";
import type { OlNow, OlWhole } from "../src/ownlook.js";
import { spLook, spTaken } from "../src/supportplan.js";
import { sowMailAddress } from "../src/supportownview.js";
import type { SpTier } from "../src/supportplan.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/own-look.v1.json", import.meta.url), "utf8")) as { links: [string, boolean][]; pages: [string, boolean][]; mails: [string, string | null][]; names: [string, boolean][]; trials: [number, number, number, number, string][]; checks: { tier: SpTier; whole: OlWhole; proven: string[]; bad: unknown; look: string[]; lower: string; now: OlNow; lang: string; greet: unknown; welcome: string; said: Record<string, string>; answers: unknown; foot: unknown; colours: unknown }[]; walks: { tier: SpTier; first: OlWhole; steps: [string, unknown[], unknown][]; end: string }[] };
const sorted = (x: unknown): unknown => (Array.isArray(x) ? x.map(sorted) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, sorted(v)])) : x), print = (x: unknown): string => createHash("sha256").update(JSON.stringify(sorted(x))).digest("hex");
test("links, pages, names and trials", () => { for (const [x, y] of V.links) assert.equal(olLink(x), y, x); for (const [x, y] of V.pages) assert.equal(olPagePart(x), y, x); for (const [x, y] of V.mails) assert.equal(sowMailAddress(x), y, x); for (const [x, y] of V.names) assert.equal(spTaken(x, ["Equity Bank"]), y, x); for (const [a, b, c, d, y] of V.trials) assert.equal(olBetter({ a: { saw: a, asked: b }, b: { saw: c, asked: d } }), y); });
test("every look: its faults, its nearest one on the plan, its first words, answers, foot and colours", () => {
  V.checks.forEach((c, i) => { const { look, more } = c.whole, at = `look ${i}`; assert.deepEqual(olCheck(c.tier, more), c.bad, at); assert.deepEqual(spLook(c.tier, look, c.proven).bad, c.look, at); assert.equal(print(olLower(c.tier, c.whole)), c.lower, at); assert.deepEqual(olGreet(more, c.lang, c.now), c.greet, at); assert.equal(olWelcome(look, more, c.lang, c.now), c.welcome, at); assert.deepEqual(olAnswers(more, c.said), c.answers, at); assert.deepEqual(olFooter(look.name, more, "9 to 6", c.now.page), c.foot, at); assert.deepEqual(sorted(olColours(look, more, i % 2 ? "dark" : "light")), sorted(c.colours), at); });
});
test("the looks of a business through every change, kept and opened again on the way", () => {
  V.walks.forEach((w, n) => { const L = new OwnLooks(w.tier, [w.first]); w.steps.forEach(([op, args, want], i) => { const got = (L as unknown as Record<string, (...a: unknown[]) => unknown>)[op]!(...structuredClone(args)); assert.deepEqual(sorted(got ?? null), sorted(want), `business ${n}, step ${i}: ${op}`); assert.deepEqual(OwnLooks.opened(L.state()).state(), L.state()); }); assert.equal(print(L.state()), w.end, `business ${n} at the end`); });
});
